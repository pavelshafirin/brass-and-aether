// Brass & Aether, oblique view demos: lighting. A small battle by a Town Hall, a Gatling Tower, a Heart Grove and a
// Thornspitter, from noon to night, with four ways to light it. Light sources come from the art itself (every glow
// the buildings' art draws: lamps, the grove's door, fairy lights, rune-stones, the spitter's maw) plus a short
// per-kind list of windows and doors, the volcanic theme's lava, and the battle (muzzle flashes, shells, fires).
// LIT.post(c) is also how the construction and damage demos are lit at dusk and night (option C).
"use strict";
const LIT = (() => {
  const { T, S, C, TAU, clamp, smooth, lerp } = DM;
  const RED = CONS.RED, BLUE = CONS.BLUE;
  // windows, doors and lanterns the art paints (not as glows): [x, y, z] real px in the building's frame, radius
  // (map px), colour, strength
  const EXTRA = {
    hall: [[64, 126, 12, 46, "#ffc070", 1], [24, 118, 14, 26, "#ffb860", 0.6], [104, 118, 14, 26, "#ffb860", 0.6], [30, 124, 30, 22, "#ffc070", 0.45], [98, 124, 30, 22, "#ffc070", 0.45]],
    tower: [[32, 66, 10, 30, "#ffb060", 0.8], [32, 46, 60, 22, "#ffc070", 0.35]],
    heartgrove: [[64, 122, 14, 56, "#ffd890", 0.9], [20, 139, 4, 24, "#ffd080", 0.6], [108, 139, 4, 24, "#ffd080", 0.6]],
    thornspitter: [[32, 50, 40, 26, "#c0ff80", 0.5]],
  };
  // the static lights of a building: its art's glows and the extras above. Each { x, y (screen, map px), gy (the
  // ground under it), r, col, i }
  function staticLights(c, b) {
    const r = c.rec(b);
    if (!r.lights) {
      const out = [];
      for (const p of r.pieces) if (p.glow && p.glow.a > 0.25) {
        const x = (p.sx - r.ox) / r.k, y = (p.sy - r.oy) / r.k;
        out.push({ x, y, gy: y + p.z0 * C, r: Math.max(16, p.glow.r * 2.2), col: p.glow.col, i: Math.min(1, p.glow.a * 1.3) });
      }
      for (const [x, y, z, rr, col, i] of EXTRA[b.kind] || []) out.push({ x, y: y * S - z * C, gy: y * S, r: rr, col, i });
      r.lights = out;
    }
    return r.lights.map((l) => Object.assign({}, l, { x: l.x + b.ox * T, y: l.y + b.oy * T, gy: l.gy + b.oy * T }));
  }
  const luma = (a) => (a[0] * 0.3 + a[1] * 0.55 + a[2] * 0.15) / 255;

  // ---------------------------------------------------------------- the battle (deterministic in time)
  const WEAPON = { rifleman: ["rifle", 1.3], walker: ["auto", 0.55], ironclad: ["cannon", 2.2], gyro: ["mg", 0.7], archer: ["thorn", 0.95], glimmerwing: ["glimmer", 2.6] };
  function battleUnits(o) {
    const big = o && o.big, U = [];
    const add = (kind, x, y, col, face) => U.push({ kind, x, y, col, face, id: U.length, side: col === RED ? 0 : 1 });
    const reps = big ? [[0, 0], [0, 150], [-60, 75]] : [[0, 0]];
    for (const [dx, dy] of reps) {
      add("rifleman", 158 + dx, 112 + dy, RED, 0.1); add("rifleman", 170 + dx, 138 + dy, RED, 0); add("rifleman", 156 + dx, 162 + dy, RED, -0.1);
      add("walker", 192 + dx, 126 + dy, RED, 0); add("ironclad", 186 + dx, 178 + dy, RED, 0.15); add("gyro", 208 + dx, 96 + dy, RED, 0.2);
      add("archer", 262 - dx, 108 + dy, BLUE, Math.PI); add("archer", 270 - dx, 134 + dy, BLUE, Math.PI + 0.1); add("archer", 258 - dx, 160 + dy, BLUE, Math.PI - 0.1);
      add("wolf", 238 - dx, 146 + dy, BLUE, Math.PI); add("boar", 250 - dx, 188 + dy, BLUE, Math.PI); add("glimmerwing", 274 - dx, 84 + dy, BLUE, Math.PI + 0.2);
    }
    return U;
  }
  // when each unit last fired (card time) and at whom
  function battle(c, units) {
    const t = c.t, shots = [];
    for (const u of units) {
      const w = WEAPON[u.kind]; if (!w) continue;
      const ph = (u.id * 0.37) % w[1], n = Math.floor((t - ph) / w[1]);
      u.fireT = ph + n * w[1]; u.aiming = true;
      const foes = units.filter((v) => v.side !== u.side && Math.abs(v.y - u.y) < 90), tg = foes[(u.id + n) % Math.max(1, foes.length)];
      if (tg) shots.push({ u, tg, w: w[0], since: t - u.fireT });
    }
    return shots;
  }
  function drawShots(c, shots) {
    const g = c.g;
    for (const s of shots) {
      const r0 = s.u._r, r1 = s.tg._r; if (!r0 || !r1) continue;
      const [mx, my] = r0.muzzle, [hx, hy] = r1.hit, since = s.since;
      const col = { rifle: "#ffd27a", mg: "#ffd27a", auto: "#ffc060", cannon: "#ffb050", thorn: "#b8ff70", glimmer: "#d8a0ff" }[s.w];
      const big = s.w === "cannon" ? 2.2 : s.w === "auto" ? 1.3 : s.w === "glimmer" ? 1.4 : 1;
      if (since < 0.07 && s.w !== "thorn" && s.w !== "glimmer") {                       // muzzle flash
        const k = 1 - since / 0.07; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = k;
        g.drawImage(DM.lightSprite("#ffe0a0"), mx - 5 * big, my - 5 * big, 10 * big, 10 * big); g.restore();
        c.lights.push({ x: mx, y: my, gy: my + 10, r: 34 * big, col: "#ffc070", i: k * 1.1, dyn: true });
      }
      const fl = s.w === "cannon" ? 0.18 : s.w === "thorn" ? 0.22 : 0.1;
      if (since < fl && s.w !== "glimmer") {                                         // the shot in flight
        const u = since / fl, x = lerp(mx, hx, u), y = lerp(my, hy, u) - (s.w === "thorn" ? Math.sin(u * Math.PI) * 6 : 0), bx = lerp(mx, hx, Math.max(0, u - 0.25)), by = lerp(my, hy, Math.max(0, u - 0.25));
        g.save(); g.globalCompositeOperation = "lighter"; g.strokeStyle = col; g.lineWidth = 0.8 * big; g.lineCap = "round";
        g.beginPath(); g.moveTo(bx, by); g.lineTo(x, y); g.stroke(); g.restore();
        if (s.w !== "rifle" && s.w !== "mg") c.lights.push({ x, y, gy: y + 14, r: 18 * big, col, i: 0.6, dyn: true });
      }
      if (s.w === "glimmer" && since < 0.25) {                                       // a beam of light
        const k = 1 - since / 0.25; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = k; g.strokeStyle = col; g.lineWidth = 2.2;
        g.beginPath(); g.moveTo(mx, my); g.lineTo(hx, hy); g.stroke(); g.restore();
        c.lights.push({ x: (mx + hx) / 2, y: (my + hy) / 2, gy: (my + hy) / 2 + 20, r: 50, col, i: k * 0.8, dyn: true });
      }
      if (s.w === "cannon" && since >= fl && since < fl + 0.6) {                    // the shell bursts
        const k = (since - fl) / 0.6, rr = 6 + k * 12;
        g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 1 - k;
        g.drawImage(DM.lightSprite("#ffa040"), hx - rr, hy - rr, rr * 2, rr * 2); g.drawImage(DM.lightSprite("#fff0c0"), hx - rr * 0.4, hy - rr * 0.4, rr * 0.8, rr * 0.8); g.restore();
        g.globalAlpha = Math.min(1, 2 * k * (1 - k)); g.drawImage(DM.puff("#4a4440"), hx - rr, hy - rr * 1.4, rr * 2, rr * 2); g.globalAlpha = 1;
        c.lights.push({ x: hx, y: hy, gy: hy + 8, r: 90, col: "#ffa050", i: 1.4 * (1 - k), dyn: true });
      } else if (since >= fl && since < fl + 0.12 && s.w !== "glimmer") {            // a hit: a small spark
        const k = 1 - (since - fl) / 0.12; g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = k;
        g.drawImage(DM.lightSprite(col), hx - 4 * big, hy - 4 * big, 8 * big, 8 * big); g.restore();
        c.lights.push({ x: hx, y: hy, gy: hy + 8, r: 20 * big, col, i: 0.7 * k, dyn: true });
      }
    }
  }
  // a wreck burning on the ground
  function wreck(c, x, y) {
    const g = c.g;
    g.fillStyle = "rgba(20,16,12,.7)"; g.beginPath(); g.ellipse(x, y, 14, 7, 0, 0, TAU); g.fill();
    g.fillStyle = "#3a3430"; g.beginPath(); g.moveTo(x - 9, y + 1); g.lineTo(x - 4, y - 6); g.lineTo(x + 6, y - 4); g.lineTo(x + 10, y + 2); g.closePath(); g.fill();
    DM.flame(g, x - 2, y, 13, c.t, 1); DM.flame(g, x + 5, y + 1, 9, c.t, 2);
    const fl = 0.85 + 0.15 * Math.sin(c.t * 17) + 0.1 * Math.sin(c.t * 31);
    c.lights.push({ x, y: y - 8, gy: y, r: 70, col: "#ff9a40", i: 1.1 * fl, dyn: true });
    if (c.dt > 0 && Math.random() < c.dt * 5) c.parts.add({ type: "dsmoke", x: x + (Math.random() - 0.5) * 6, y: y - 12, vx: 6, vy: -16, r: 3, max: 2.4, a: 0.45 });
    if (c.dt > 0 && Math.random() < c.dt * 6) c.parts.add({ type: "ember", x, y: y - 6, vx: (Math.random() - 0.5) * 10, vy: -22, max: 1.2, r: 0.9 });
  }

  // ---------------------------------------------------------------- applying the light
  // every light of the scene now: buildings' static lights (scaled by how dark it is) and the frame's own lights
  function allLights(c, lampK, builtOnly) {
    const L = [];
    for (const b of c.sc.blds) {
      if (builtOnly && !builtOnly(b)) continue;
      if (!OB.BUILDINGS[b.kind] || b.fb) continue;
      const fade = b.lightK == null ? 1 : b.lightK;
      for (const l of staticLights(c, b)) L.push(Object.assign(l, { i: l.i * lampK * fade * (0.85 + 0.15 * Math.sin(c.t * 3 + l.x)) }));
    }
    for (const l of c.lights) L.push(Object.assign({ gy: l.y + 6 }, l, { i: l.i * (l.dyn ? 1 : Math.max(lampK, 0.3)) }));
    return L;
  }
  // the light map: ambient everywhere, each light as a pool on the ground under it and a smaller glow at its height
  // (which lights the wall or the unit it is on), the lava's own glow layer; multiplied over the world
  function lightMap(c, amb, L, terr) {
    const lb = c.card.lb, sc = c.sc;
    lb.begin(sc.x0, sc.y0, sc.vw, sc.vh, amb);
    for (const l of L) {
      if (l.i <= 0.02) continue;
      lb.add(l.x, l.gy, l.r, l.col, l.i, 0.62);
      lb.add(l.x, l.y, l.r * 0.55, l.col, l.i * 0.8);
    }
    if (terr && terr.glow) { const g = lb.g, gl = terr.glow; g.globalAlpha = 1; for (let i = 0; i < 2; i++) g.drawImage(gl, 0, 0, gl.width, gl.height, 0, 0, sc.w * T, sc.h * T); }
    lb.apply(c.g);
  }
  // emitters: the light sources themselves glow (additive), so a lamp reads as bright in the dark
  function glows(c, L, k) {
    const g = c.g; g.save(); g.globalCompositeOperation = "lighter";
    for (const l of L) { if (l.i <= 0.02 || l.dyn) continue; const s = Math.min(14, l.r * 0.28); g.globalAlpha = clamp(l.i * k, 0, 1); g.drawImage(DM.lightSprite(l.col), l.x - s, l.y - s, s * 2, s * 2); }
    g.restore();
  }
  function sky(c, tod) {
    const dusk = smooth(0.25, 0.55, tod) * (1 - smooth(0.6, 0.9, tod)), sc = c.sc, g = c.g;
    if (dusk <= 0) return;
    g.save(); g.globalCompositeOperation = "lighter";
    const gr = g.createLinearGradient(0, sc.y0, 0, sc.y0 + sc.vh); gr.addColorStop(0, `rgba(120,60,30,${0.22 * dusk})`); gr.addColorStop(0.5, "rgba(60,30,40,0)");
    g.fillStyle = gr; g.fillRect(sc.x0, sc.y0, sc.vw, sc.vh); g.restore();
  }
  // a rim of light on each unit's edge toward the strongest light near it (or toward the low sun at dusk)
  let rimCv = null;
  function rims(c, units, L, tod) {
    const g = c.g, sunK = smooth(0.2, 0.5, tod) * (1 - smooth(0.62, 0.85, tod));
    for (const u of units) {
      const r = u._r; if (!r || !r.sp) continue;
      let best = null, bi = 0;
      for (const l of L) { const d = Math.hypot(l.x - u.x, l.y - (u.y - 8)); if (d < l.r * 1.1) { const i = l.i * (1 - d / (l.r * 1.1)); if (i > bi) { bi = i; best = l; } } }
      let dx, dy, col, a;
      if (best && bi > 0.12) { const d = Math.hypot(best.x - u.x, best.y - (u.y - 8)) || 1; dx = (best.x - u.x) / d; dy = (best.y - (u.y - 8)) / d; col = best.col; a = clamp(bi * 1.6, 0, 1); }
      else if (sunK > 0.05) { dx = -0.95; dy = -0.3; col = "#ffb070"; a = 0.5 * sunK; }
      else continue;
      const sp = r.sp, w = sp.cv.width, h = sp.cv.height;
      if (!rimCv) rimCv = DM.canvas(256, 256);
      if (rimCv.width < w + 2 || rimCv.height < h + 2) { rimCv.width = Math.max(w + 2, rimCv.width); rimCv.height = Math.max(h + 2, rimCv.height); }
      const rg = rimCv.getContext("2d"); rg.setTransform(1, 0, 0, 1, 0, 0); rg.globalCompositeOperation = "source-over"; rg.clearRect(0, 0, w + 2, h + 2);
      rg.drawImage(sp.cv, 0, 0); rg.globalCompositeOperation = "source-in"; rg.fillStyle = col; rg.fillRect(0, 0, w, h);
      rg.globalCompositeOperation = "destination-out"; const off = 1.6 * sp.k; rg.drawImage(sp.cv, -dx * off, -dy * off);
      g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = a;
      g.drawImage(rimCv, 0, 0, w, h, r.x0, r.y0, w / sp.k, h / sp.k); g.restore();
    }
  }
  // the scene lit in one of the modes: "off", "grade", "pools", "map", "rim". draw(): the world (buildings, units,
  // effects) into c.g; the ground is already on c.g
  let layer = null, pools = null;
  function lit(c, mode, draw, units) {
    const tod = c.tod, amb = DM.ambient(tod), lampK = DM.lampK(tod), terr = DM.terrain(c.sc, c.theme);
    if (mode === "off" || !c.on) { draw(); return; }
    if (mode === "pools") {
      // ground pools: the world's sprites go to a layer; the pools are painted on the ground only (cut by the layer)
      const g0 = c.g, cv = g0.canvas;
      if (!layer || layer.width !== cv.width || layer.height !== cv.height) { layer = DM.canvas(cv.width, cv.height); pools = DM.canvas(cv.width, cv.height); }
      const lg = layer.getContext("2d"); lg.setTransform(1, 0, 0, 1, 0, 0); lg.clearRect(0, 0, cv.width, cv.height); lg.setTransform(g0.getTransform()); lg.lineJoin = "round";
      c.g = lg; draw(); c.g = g0;
      g0.save(); g0.setTransform(1, 0, 0, 1, 0, 0); g0.drawImage(layer, 0, 0); g0.globalCompositeOperation = "multiply"; g0.fillStyle = OB.css(amb); g0.fillRect(0, 0, cv.width, cv.height); g0.restore();
      const L = allLights(c, lampK), pg = pools.getContext("2d");
      pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = "source-over"; pg.clearRect(0, 0, cv.width, cv.height); pg.setTransform(g0.getTransform());
      const dk = 1 - luma(amb);
      for (const l of L) { if (l.i <= 0.02) continue; pg.globalAlpha = clamp(l.i * (0.35 + dk), 0, 1); pg.drawImage(DM.lightSprite(l.col), l.x - l.r, l.gy - l.r * 0.62, l.r * 2, l.r * 1.24); }
      pg.globalAlpha = 1; pg.setTransform(1, 0, 0, 1, 0, 0); pg.globalCompositeOperation = "destination-out"; pg.drawImage(layer, 0, 0);
      g0.save(); g0.setTransform(1, 0, 0, 1, 0, 0); g0.globalCompositeOperation = "lighter"; g0.globalAlpha = 0.8; g0.drawImage(pools, 0, 0); g0.restore();
      sky(c, tod); glows(c, L, 1);
      return;
    }
    draw();
    const L = allLights(c, lampK);
    if (mode === "grade") {
      const g = c.g; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = OB.css(amb); g.fillRect(0, 0, g.canvas.width, g.canvas.height); g.restore();
      sky(c, tod); glows(c, L, 1);
      return;
    }
    lightMap(c, amb, L, terr);
    sky(c, tod);
    glows(c, L, mode === "rim" ? 1.2 : 1);
    if (mode === "rim") rims(c, units, L, tod);
  }
  // the construction and damage demos at dusk and night: option C over whatever the card drew
  function post(c) {
    const amb = DM.ambient(c.tod), lampK = DM.lampK(c.tod);
    const built = c.card.topic.kind === "cons" ? (b) => c.mem.done && c.mem.done[b.key] != null : null;
    const L = allLights(c, lampK, built);
    lightMap(c, amb, L, DM.terrain(c.sc, c.theme));
    sky(c, c.tod); glows(c, L, 1);
  }

  // ---------------------------------------------------------------- the topic
  const SCENE = { id: "lt", w: 14, h: 8, x0: 0, y0: 4, vw: 440, vh: 248, seed: 3,
    ter: (ter) => { const w = 14; for (const [x, y] of [[0, 0], [1, 0], [2, 0], [0, 1], [3, 0]]) ter[y * w + x] = 5; for (const [x, y] of [[12, 7], [13, 7], [13, 6], [11, 7]]) ter[y * w + x] = 2; } };
  const BLDS = [{ kind: "hall", ox: 0.4, oy: 2.7, col: RED, key: "hall", dir: 3 }, { kind: "tower", ox: 4.5, oy: 5.6, col: RED, key: "tower", dir: 0 },
    { kind: "thornspitter", ox: 7.1, oy: 0.7, col: BLUE, key: "thornspitter", dir: 7 }, { kind: "heartgrove", ox: 9.3, oy: 2.0, col: BLUE, key: "heartgrove" }];
  let units1 = null;
  const scene = () => Object.assign({}, SCENE, { blds: BLDS, units: units1 || (units1 = battleUnits()) });
  // the busy scene for frame costs: about four times the area, 72 units, eight buildings, three fires
  let unitsB = null;
  const busy = () => {
    const blds = BLDS.concat(BLDS.map((b) => Object.assign({}, b, { ox: b.ox + 10.3, oy: b.oy + 8.5, key: b.key + "2" })));
    unitsB = unitsB || battleUnits({ big: true }).concat(battleUnits({ big: true }).map((u) => Object.assign({}, u, { x: u.x + 330, y: u.y + 40, id: u.id + 40 })));
    return { id: "ltb", w: 24, h: 17, x0: 0, y0: 0, vw: 768, vh: 544, seed: 3, blds, units: unitsB };
  };
  function drawWith(mode) {
    return (c) => {
      const units = c.sc.units, shots = battle(c, units);
      lit(c, mode, () => {
        DEMO.world(c, (b) => DM.building(c, b), (u) => DM.unit(c.g, u, c.t));
        wreck(c, 228, 236);
        if (c.sc.id === "ltb") { wreck(c, 520, 300); wreck(c, 360, 470); }
        drawShots(c, shots);
        c.parts.draw(c.g, null, c.lights);
      }, units);
    };
  }
  DEMO.topic({
    id: "lighting", tab: "Lighting", kind: "lighting", title: "Lighting: from noon to night",
    intro: "A skirmish by a Town Hall, a Gatling Tower, a Heart Grove and a Thornspitter, with a burning wreck. The slider (or Play) runs the time of day from <b>noon through dusk to night</b>; each card has its own on/off switch. Light sources come from the art itself (every glow the buildings draw: lamps, the grove's door and fairy lights, rune-stones, the spitter's maw) plus a few windows and doors per kind, the volcanic theme's lava, and the battle: muzzle flashes, shells bursting, the fire. A map would pick its time of day (or cycle slowly).",
    label: (v) => v < 0.2 ? "Noon" : v < 0.42 ? "Afternoon" : v < 0.66 ? "Dusk" : v < 0.85 ? "Twilight" : "Night",
    scene, busy, baseline: "off", warm: 0.6,
    sheet: [{ v: 0, tod: 0, on: false, label: "day, off" }, { v: 0, tod: 0, on: true, label: "day, on" }, { v: 0, tod: 0.55, on: true, label: "dusk, on" }, { v: 0, tod: 1, on: false, label: "night, off" }, { v: 0, tod: 1, on: true, label: "night, on" }],
    options: [
      { id: "off", tag: "NOW", current: true, off: true, name: "No lighting (the game today)", idea: "For comparison: the same scene as the game draws it now, whatever the time of day.", cost: "Nothing.", draw: drawWith("off") },
      { id: "a", name: "Time-of-day grade", idea: "The whole picture multiplied by the hour's light (warm afternoon, rose dusk, blue night) with a warm haze at dusk; lamps, windows, glows and muzzle flashes glow on top but light nothing around them.", cost: "<b>Cheapest</b>: one multiply over the screen plus a small sprite per light. Nothing per building.", draw: drawWith("grade") },
      { id: "b", name: "Ground pools", idea: "The grade, plus soft pools of light painted on the ground under every lamp, window, fire and flash. Walls and units are not lit by them (the pools stop at whatever stands on them).", cost: "<b>Cheap</b>: static pools can be baked into the terrain once per map; only flashes and fires per frame. Needs the sprites on their own layer to cut the pools (or the grade baked into the sprites).", draw: drawWith("pools") },
      { id: "c", name: "Light map", idea: "A low-resolution light buffer (a quarter of the map px): the hour's ambient light plus every light as a pool on the ground and a glow at its height, multiplied over everything, so a lamp lights the wall it hangs on, a fire lights the units beside it, a shell bursting lights the street for an instant, lava lights its banks.", cost: "<b>Moderate</b>: static lights baked into a cached buffer, flashes added per frame; one multiply of the buffer over the world. Nothing per building beyond a few window points.", draw: drawWith("map") },
      { id: "d", name: "Light map with rim light", idea: "C, plus a rim of light on each unit's edge toward the strongest light near it (a fire, a flash, a lamp), or toward the low sun at dusk; emitters glow a little stronger.", cost: "<b>Highest</b>: C plus a few draws per lit unit per frame (could be baked per facing for the sun; per-light rims stay per frame).", draw: drawWith("rim") },
    ],
  });
  return { post, lit, staticLights, allLights, battle, battleUnits, drawShots, wreck, EXTRA };
})();
