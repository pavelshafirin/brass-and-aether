// Brass & Aether, oblique view: light. The time of day comes from the map (OV.tod: "day", "dusk" or "night", see
// view.js); by day nothing here runs. At dusk and at night the world is lit by a light map (the owner's choice, option
// D of dev/oblique_demos.html): a low-resolution buffer in screen space filled with the hour's ambient light, every
// light of the frame added into it as a pool on the ground under it and a smaller glow at its own height (so a lamp
// lights the wall it hangs on and the units beside it), multiplied over the world in one draw. Over that: each light's
// source glows (additive, so a lamp reads bright in the dark), and every unit gets a rim of light on the edge facing
// the strongest light near it, or the low sun at dusk and the moon at night.
//
// Where the light comes from:
//   * the art: a building's, unit's or prop's `lights(st)` (README: Lights), gathered by view.js as they are drawn,
//     so only what is drawn (in sight, on screen) gives light: nothing behind the fog of war lights anything;
//   * the game: muzzle flashes, shells and orbs in flight, blasts, burning buildings and wrecks, lightning, the lava
//     of volcanic maps (game.js: LIGHT.add for this frame, LIGHT.flash for a light that fades by itself).
//
// The ground is lit a little darker than what stands on it (GRADE.gnd against GRADE.obj): buildings and units keep a
// moonlit fill all over the model at night, not only where a lamp reaches. That is one multiply of the ground before
// the depth-sorted pass (LIGHT.ground) and the light map's multiply after it (LIGHT.apply). Effects that make their own
// light (tracers, fire, sparks, flashes) are drawn after LIGHT.apply, so they stay bright.
//
// Cost (README: Light): two full-screen composites per frame, a few small draws per light into the buffer, one draw
// per unit for its rim (rims are baked per sprite, light direction and colour, and cached). Quality (the menu's
// "Lighting", localStorage "ba.light"): "auto" (full, falling to simple and then off when frames stay slow), "full"
// (all of the above), "simple" (no light map and no full-screen multiply: the ground is graded once into the terrain,
// buildings and units are drawn from copies of their sprites graded by the hour's ambient colour (LIGHT.sprite), and
// over them go small additive pools, the source glows, flashes and the rims) and "off" (the same grading, nothing
// drawn per frame, no lights gathered). By day none of it runs.
"use strict";
const LIGHT = (() => {
  const { S, C, TAU } = OB;
  // The hours: obj, the ambient light on what stands up (buildings, units, trees in front); gnd, on the ground;
  // lamp, how strongly the lamps that only show after dark (night: true) are lit; rim, the light that rims every unit
  // when no lamp is near (the low sun at dusk, the moon at night: dx, dy its direction on screen); sky, a warm haze
  // over the top of the screen at dusk; pool, how much brighter a light's pool on the ground is than its glow on walls
  // (the ground is lit darker, see above)
  const GRADE = {
    dusk: { obj: [240, 202, 178], gnd: [218, 168, 150], lamp: 0.55, rim: { dx: -0.96, dy: -0.28, col: "#ffb070", a: 0.42 }, sky: 0.16, pool: 1.25 },
    night: { obj: [142, 152, 192], gnd: [92, 104, 150], lamp: 1, rim: { dx: -0.6, dy: -0.8, col: "#a8c0ff", a: 0.3 }, sky: 0, pool: 1.5 },
  };
  const DIV = 4;                // the light map's size: a quarter of the screen
  const LEVELS = ["full", "simple", "off"], SETTINGS = ["auto", "full", "simple", "off"];
  let setting = "auto";
  try { setting = localStorage.getItem("ba.light") || "auto"; } catch (e) { /* storage blocked */ }
  if (!SETTINGS.includes(setting)) setting = "auto";     // (older values, "high" and the like, mean auto now)
  let autoLevel = 0;            // auto: index into LEVELS; only ever goes up within a game (no flicker)
  let slowSince = 0, slowAvg = -1;
  const level = () => setting === "auto" ? LEVELS[autoLevel] : setting;
  let gradeFor = null, onGrade = null;   // which ground grade the terrain was painted for (see begin)
  let collect = false;          // whether this frame gathers lights, glows and rims (not when off)

  let gr = null, frameNo = 0, nowMs = 0;
  const L = [];                 // this frame's lights: { x, y (screen, map px), gy (the ground under it), r, col, i, cone, own }
  const U = [];                 // units drawn this frame, for rims: { sp, x0, y0, w, h, cx, cy, own }
  const timed = [];             // lights that fade by themselves: { x, y, gy, r, col, i, t0, dur }
  const stats = { n: 0, ms: 0, lights: 0, rims: 0, rimBakes: 0, sum: 0, max: 0, part: [0, 0, 0, 0] };   // part: ms in map, multiply, glows, rims

  // ---------------------------------------------------------------- frame protocol (game.js)
  // begin(): at the start of a frame; whether the light runs this frame (the oblique view, not by day, not off)
  // (force: light even with the view top-down, for the bench's pictures)
  function begin(now, force) {
    frameNo++; nowMs = now || performance.now();
    gr = (OV.on || force) ? GRADE[OV.tod] || null : null;
    collect = !!gr && level() !== "off";
    // the ground is graded differently in full and in the lighter modes (groundRatio): the game repaints it when
    // that changes (the sprites that carry a grade are keyed by it)
    const gl = gr ? (level() === "full" ? "full" : "lite") : "";
    if (gr && gl !== gradeFor) { const first = gradeFor === null; gradeFor = gl; if (!first && onGrade) onGrade(); }
    L.length = 0; U.length = 0;
    return !!gr;
  }
  const active = () => !!gr;
  // the ground darker than what stands on it: gnd / obj, the colour the ground is multiplied by before the light map
  // goes over everything (null by day). The game grades its terrain canvas once when it paints it (and the trees the
  // depth-sorted pass draws again over things, through gradeSprite), so this costs nothing per frame; ground(ctx) does
  // it over a whole canvas at once (the bench).
  function groundRatio(tod) {
    const g = GRADE[tod || OV.tod];
    // (full: the light map's multiply brings it down by obj later; the lighter modes have no such multiply, so the
    // ground takes its whole colour here)
    return g ? g.gnd.map((v, i) => level() === "full" ? Math.min(255, 255 * v / g.obj[i]) : v) : null;
  }
  function ground(ctx) {
    const c = gr && groundRatio();
    if (!c) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 1;
    ctx.fillStyle = OB.css(c); ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore();
  }
  // a whole opaque canvas (the terrain) graded in place
  function gradeCanvas(cv, tod) {
    const c = groundRatio(tod);
    if (!c) return false;
    const g = cv.getContext("2d"); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "multiply"; g.globalAlpha = 1;
    g.fillStyle = OB.css(c); g.fillRect(0, 0, cv.width, cv.height); g.restore();
    return true;
  }
  // a sprite's canvas graded like the ground, its transparency kept (cached with the canvas)
  const graded = new WeakMap();
  function gradeSprite(cv) {
    const c = groundRatio();
    if (!c) return cv;
    const key = c.join(",");
    let m = graded.get(cv);
    if (m && m.key === key) return m.cv;
    const out = cvs(cv.width, cv.height), g = out.getContext("2d");
    g.drawImage(cv, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = OB.css(c); g.fillRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = "destination-in"; g.drawImage(cv, 0, 0);
    graded.set(cv, { key, cv: out });
    return out;
  }

  // a sprite as drawn in the lighter modes (simple, off), where there is no light map to dim it: a copy graded by the
  // hour's ambient colour on what stands up, made once and kept with the sprite; the full light gets the sprite itself
  const dimmed = new WeakMap();
  function sprite(cv) {
    if (!gr || level() === "full") return cv;
    const key = gr.obj.join(",");
    let m = dimmed.get(cv);
    if (m && m.key === key) return m.cv;
    const out = cvs(cv.width, cv.height), g = out.getContext("2d");
    g.drawImage(cv, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = OB.css(gr.obj); g.fillRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = "destination-in"; g.drawImage(cv, 0, 0);
    dimmed.set(cv, { key, cv: out });
    return out;
  }

  // ---------------------------------------------------------------- adding light
  // a light for this frame at map (x, y) on screen with gy the ground under it (map px), radius r (map px), colour,
  // strength i (0..1, more saturates); o: { cone: { yaw (real, world frame), spread, len }, own: an entity id (its own
  // rim ignores it), glow: false (no source glow) }
  function add(x, y, gy, r, col, i, o) {
    if (!collect || !(i > 0.02) || !(r > 0)) return;
    L.push({ x, y, gy: gy == null ? y : gy, r, col, i, cone: o && o.cone || null, own: o ? o.own : null, glow: !(o && o.glow === false), dyn: !!(o && o.dyn) });
  }
  // a light that fades out over dur ms (a muzzle flash, a blast); fades fast at first. Kept even by day (cheap), so a
  // blast just before the view turns oblique still shows.
  function flash(x, y, gy, r, col, i, dur) {
    if (timed.length > 300) timed.shift();
    timed.push({ x, y, gy: gy == null ? y : gy, r, col, i, t0: performance.now(), dur: dur || 120 });
  }
  // the lights an art def returns (in its local frame: x, y, z real px) put on the map. tf: { x, y (map px of the
  // local origin), yaw (real, the def's rotation), sc (scale), z0 (height added: an aircraft's altitude), own, bob }
  function addLocal(list, tf) {
    if (!collect || !list || !list.length) return;
    const c = Math.cos(tf.yaw || 0), s = Math.sin(tf.yaw || 0), k = tf.sc || 1;
    for (const l of list) {
      if (!l) continue;
      const a = (l.a == null ? 1 : l.a) * (l.night ? gr.lamp : 1);
      if (!(a > 0.02)) continue;
      const lx = (l.x || 0) * k, ly = (l.y || 0) * k, z = (l.z || 0) * k + (tf.z0 || 0);
      const rx = c * lx - s * ly, ry = s * lx + c * ly;
      const X = tf.x + rx, GY = tf.y + ry * S, Y = GY - z * C + (tf.bob || 0);
      const cone = l.cone ? { yaw: (l.cone.yaw || 0) + (tf.yaw || 0), spread: l.cone.spread || 0.4, len: (l.cone.len || 80) * k, h: z } : null;
      add(X, Y, GY, (l.r || 20) * k, l.col || "#ffc070", a, { cone, own: tf.own, glow: l.glow });
    }
  }
  // a unit as drawn this frame (its sprite and box), for its rim
  function unit(sp, x0, y0, w, h, cx, cy, own) { if (collect && sp && U.length < 400) U.push({ sp, x0, y0, w, h, cx, cy, own }); }
  // a guard so a thing drawn twice in a frame (a hit flash, a silhouette) gives its light once
  function once(o) { if (!collect || !o || o._lf === frameNo) return false; o._lf = frameNo; return true; }

  // ---------------------------------------------------------------- sprites
  const cvs = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const spriteCache = new Map();
  // a soft round light (64 px), full in the middle
  function lightSprite(col) {
    let cv = spriteCache.get(col);
    if (cv) return cv;
    cv = cvs(64, 64); const g = cv.getContext("2d"), c = OB.rgb(col), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, OB.css(c, 1)); q.addColorStop(0.3, OB.css(c, 0.55)); q.addColorStop(0.65, OB.css(c, 0.16)); q.addColorStop(1, OB.css(c, 0));
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    spriteCache.set(col, cv);
    return cv;
  }
  // the same doubled (added onto itself): a strong light's pool in one draw instead of two
  const hotCache = new Map();
  function hotSprite(col) {
    let cv = hotCache.get(col);
    if (cv) return cv;
    const b = lightSprite(col); cv = cvs(64, 64); const g = cv.getContext("2d");
    g.drawImage(b, 0, 0); g.globalCompositeOperation = "lighter"; g.drawImage(b, 0, 0);
    hotCache.set(col, cv);
    return cv;
  }
  // a spotlight's patch on the ground: a wedge from its apex (left middle) out to the right edge, half-angle atan(0.5),
  // brightest about two-thirds out, soft at the sides and the far end
  const coneCache = new Map();
  function coneSprite(col) {
    let cv = coneCache.get(col);
    if (cv) return cv;
    const W = 96, H = 96, c = OB.rgb(col);
    cv = cvs(W, H); const g = cv.getContext("2d"), im = g.createImageData(W, H), d = im.data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = (y - H / 2 + 0.5) / (H / 2), side = u > 0.01 ? Math.abs(v) / u : 9;
      if (side >= 1) continue;
      const along = Math.min(1, u / 0.66) * (u > 0.66 ? Math.max(0, 1 - (u - 0.66) / 0.34) : 1), a = along * (1 - side * side) * 0.9;
      const j = (y * W + x) * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = Math.round(255 * a);
    }
    g.putImageData(im, 0, 0);
    coneCache.set(col, cv);
    return cv;
  }

  // ---------------------------------------------------------------- the light map
  let lb = null, lg = null;
  // draw one light into g (in the world transform): its pool on the ground and its glow at its height
  function paint(g, l, gk) {
    const pool = Math.min(2, l.i * gk);
    if (l.cone) {
      const cn = l.cone, sp = coneSprite(l.col), len = cn.len, half = Math.tan(Math.min(1.2, cn.spread || 0.4)) * len;
      g.save(); g.translate(l.x, l.gy); g.transform(1, 0, 0, S, 0, 0); g.rotate(cn.yaw);
      g.globalAlpha = Math.min(1, pool); g.drawImage(sp, 0, -half, len, half * 2);
      if (pool > 1) { g.globalAlpha = Math.min(1, pool - 1); g.drawImage(sp, 0, -half, len, half * 2); }
      g.restore();
      g.globalAlpha = Math.min(1, l.i * 0.6); const r = l.r * 0.4; g.drawImage(lightSprite(l.col), l.x - r, l.y - r, r * 2, r * 2);
      return;
    }
    const s = lightSprite(l.col), r = l.r, ry = r * 0.72;
    if (pool > 1) { g.globalAlpha = pool / 2; g.drawImage(hotSprite(l.col), l.x - r, l.gy - ry, r * 2, ry * 2); }
    else { g.globalAlpha = pool; g.drawImage(s, l.x - r, l.gy - ry, r * 2, ry * 2); }
    if (l.y < l.gy - 3) { const r2 = r * 0.55; g.globalAlpha = Math.min(1, l.i * 0.8); g.drawImage(s, l.x - r2, l.y - r2, r2 * 2, r2 * 2); }
  }
  // the timed lights still burning, into this frame's list
  function timedNow() {
    let w = 0;
    for (let j = 0; j < timed.length; j++) {
      const t = timed[j], f = (nowMs - t.t0) / t.dur;
      if (f >= 1) continue;
      timed[w++] = t;
      if (f < 0 || !gr) continue;
      const k = (1 - f) * (1 - f);
      L.push({ x: t.x, y: t.y, gy: t.gy, r: t.r * (0.8 + 0.2 * (1 - f)), col: t.col, i: t.i * k, cone: null, own: null, glow: false, dyn: true });
    }
    timed.length = w;
  }
  // apply(ctx, o): the light map multiplied over everything drawn so far, then the sources' glows and the rims.
  // ctx is in the world transform. o: { glow (a canvas of the terrain's own light, as big as the map: lava), mapW,
  // mapH (map px), view: [x0, y0, w, h] (map px on screen) }
  function apply(ctx, o) {
    timedNow();
    if (!gr) return;
    const t0 = performance.now();
    o = o || {};
    if (!collect) return;
    const lv = level(), full = lv === "full";
    const cv = ctx.canvas, div = DIV, W = Math.ceil(cv.width / div), H = Math.ceil(cv.height / div);
    let painted = 0, t1 = t0, t2 = t0;
    if (full) {
    if (!lb) { lb = cvs(W, H); lg = lb.getContext("2d"); }
    if (lb.width !== W || lb.height !== H) { lb.width = W; lb.height = H; }
    lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = "source-over"; lg.globalAlpha = 1;
    lg.fillStyle = OB.css(gr.obj); lg.fillRect(0, 0, W, H);
    const m = ctx.getTransform();
    lg.setTransform(m.a / div, m.b / div, m.c / div, m.d / div, m.e / div, m.f / div);
    lg.globalCompositeOperation = "lighter"; lg.imageSmoothingEnabled = true;
    // the terrain's own light (lava): the glow layer, twice for strength
    if (o.glow && o.view) {
      const gl = o.glow, gs = gl.width / o.mapW, [x0, y0, w, h] = o.view, sx = Math.max(0, x0), sy = Math.max(0, y0);
      const sw = Math.min(o.mapW, x0 + w) - sx, sh = Math.min(o.mapH, y0 + h) - sy;
      if (sw > 0 && sh > 0) { lg.globalAlpha = 1; for (let k = 0; k < 2; k++) lg.drawImage(gl, sx * gs, sy * gs, sw * gs, sh * gs, sx, sy, sw, sh); }
    }
    // (lights whose pool and glow lie wholly off the screen are skipped: muzzle flashes and blasts out of view)
    const vw = o.view, vx0 = vw ? vw[0] : -1e9, vy0 = vw ? vw[1] : -1e9, vx1 = vw ? vw[0] + vw[2] : 1e9, vy1 = vw ? vw[1] + vw[3] : 1e9;
    for (const l of L) {
      const reach = l.cone ? l.cone.len + l.r : l.r;
      l.off = l.x + reach < vx0 || l.x - reach > vx1 || Math.max(l.gy, l.y) + reach < vy0 || Math.min(l.gy, l.y) - reach > vy1;
      if (l.off) continue;
      paint(lg, l, gr.pool); painted++;
    }
    lg.globalAlpha = 1;
    t1 = performance.now();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(lb, 0, 0, W, H, 0, 0, W * div, H * div);
    // dusk: a warm haze over the top of the screen, toward the low sun
    if (gr.sky) {
      ctx.globalCompositeOperation = "lighter";
      const q = ctx.createLinearGradient(0, 0, 0, cv.height * 0.5); q.addColorStop(0, `rgba(120,60,30,${gr.sky})`); q.addColorStop(1, "rgba(60,30,40,0)");
      ctx.fillStyle = q; ctx.fillRect(0, 0, cv.width, Math.ceil(cv.height * 0.5));
    }
    ctx.restore();
    t2 = performance.now();
    } else {
      // simple: no map, no multiply. Each light is a small additive pool on the ground under it, and the flashes
      // (muzzle, blast, bolt) a spot; both only where they are bright enough to matter
      const vw = o.view, vx0 = vw ? vw[0] : -1e9, vy0 = vw ? vw[1] : -1e9, vx1 = vw ? vw[0] + vw[2] : 1e9, vy1 = vw ? vw[1] + vw[3] : 1e9;
      ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.imageSmoothingEnabled = true;
      for (const l of L) {
        const reach = l.cone ? l.cone.len + l.r : l.r;
        l.off = l.x + reach < vx0 || l.x - reach > vx1 || Math.max(l.gy, l.y) + reach < vy0 || Math.min(l.gy, l.y) - reach > vy1;
        if (l.off || l.i < 0.12) continue;
        if (l.dyn) { const s = Math.max(6, Math.min(34, l.r * 0.4)); ctx.globalAlpha = Math.min(1, l.i * 0.7); ctx.drawImage(lightSprite(l.col), l.x - s, l.y - s, s * 2, s * 2); painted++; }
        else if (!l.cone && l.r >= 28) { const r = l.r * 0.8, ry = r * 0.72; ctx.globalAlpha = Math.min(0.5, l.i * 0.35); ctx.drawImage(lightSprite(l.col), l.x - r, l.gy - ry, r * 2, ry * 2); painted++; }
      }
      ctx.restore();
      t1 = t2 = performance.now();
    }
    // the sources themselves glow (lamps, windows, furnaces): small, added over the lit world
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const l of L) {
      if (!l.glow || l.dyn || l.off || l.i < 0.12) continue;
      const s = Math.max(2, Math.min(11, l.r * 0.2));
      ctx.globalAlpha = Math.min(1, l.i * 0.85); ctx.drawImage(lightSprite(l.col), l.x - s, l.y - s, s * 2, s * 2);
      // a spotlight high above the ground: its beam through the air, faint
      if (l.cone && l.cone.h > 24) beam(ctx, l);
    }
    ctx.restore();
    const t3 = performance.now();
    rims(ctx);
    const t4 = performance.now(), dt = t4 - t0, pt = stats.part;
    pt[0] += t1 - t0; pt[1] += t2 - t1; pt[2] += t3 - t2; pt[3] += t4 - t3;
    stats.n++; stats.sum += dt; stats.max = Math.max(stats.max, dt); stats.lights += painted; stats.rims += U.length;
  }
  // a spotlight's beam: a faint wedge from the lamp down to its pool
  function beam(ctx, l) {
    const cn = l.cone, ex = l.x + Math.cos(cn.yaw) * cn.len * 0.66, ey = l.gy + Math.sin(cn.yaw) * cn.len * 0.66 * S;
    const nx = -(ey - l.y), ny = ex - l.x, nl = Math.hypot(nx, ny) || 1, w = Math.tan(cn.spread || 0.4) * cn.len * 0.5;
    const q = ctx.createLinearGradient(l.x, l.y, ex, ey), c = OB.rgb(l.col);
    q.addColorStop(0, OB.css(c, 0.22 * Math.min(1, l.i))); q.addColorStop(1, OB.css(c, 0));
    ctx.globalAlpha = 1; ctx.fillStyle = q; ctx.beginPath();
    ctx.moveTo(l.x, l.y); ctx.lineTo(ex + nx / nl * w, ey + ny / nl * w); ctx.lineTo(ex - nx / nl * w, ey - ny / nl * w); ctx.closePath(); ctx.fill();
  }

  // ---------------------------------------------------------------- rims
  // A rim is the sprite's own silhouette in the light's colour, less the same silhouette moved away from the light:
  // only the edge toward the light is left. Baked per sprite, one of 8 directions and colour, and kept with the
  // sprite (a WeakMap: it goes when the sprite cache drops the sprite); a few bakes per frame at most.
  const rimCache = new WeakMap();
  let rimBakes = 0;
  function rimOf(sp, ang, col) {
    const q = ((Math.round(ang / (TAU / 8)) % 8) + 8) % 8, key = q + col;
    let m = rimCache.get(sp);
    if (!m) { m = new Map(); rimCache.set(sp, m); }
    let cv = m.get(key);
    if (cv) return cv;
    if (rimBakes >= 12) return null;
    rimBakes++; stats.rimBakes++;
    const a = q * TAU / 8, w = sp.cv.width, h = sp.cv.height;
    cv = cvs(w, h); const g = cv.getContext("2d");
    g.drawImage(sp.cv, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = col; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-out"; const off = Math.max(1.2, 1.5 * sp.k);
    g.drawImage(sp.cv, -Math.cos(a) * off, -Math.sin(a) * off);
    m.set(key, cv);
    return cv;
  }
  function rims(ctx) {
    rimBakes = 0;
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (const u of U) {
      let best = null, bi = 0;
      for (const l of L) {
        if (l.own != null && l.own === u.own) continue;
        const dx = l.x - u.cx, dy = l.y - u.cy, rr = l.r * 1.1;
        if (dx > rr || dx < -rr || dy > rr || dy < -rr) continue;
        const d = Math.hypot(dx, dy);
        if (d < rr) { const i = l.i * (1 - d / rr); if (i > bi) { bi = i; best = l; } }
      }
      let ang, col, a;
      if (best && bi > 0.15) { ang = Math.atan2(best.y - u.cy, best.x - u.cx); col = best.col; a = Math.min(1, bi * 1.4); }
      else if (gr.rim) { ang = Math.atan2(gr.rim.dy, gr.rim.dx); col = gr.rim.col; a = gr.rim.a; }
      else continue;
      const rim = rimOf(u.sp, ang, col);
      if (!rim) continue;
      ctx.globalAlpha = a;
      ctx.drawImage(rim, u.x0, u.y0, u.w, u.h);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- settings and numbers
  // the menu's setting: auto, full, simple or off
  function setQuality(q) {
    setting = SETTINGS.includes(q) ? q : "auto"; autoLevel = 0; slowSince = 0; slowAvg = -1;
    try { localStorage.setItem("ba.light", setting); } catch (e) { /* not kept */ }
    return setting;
  }
  const cycleQuality = () => setQuality(SETTINGS[(SETTINGS.indexOf(setting) + 1) % SETTINGS.length]);
  // the button's text
  const label = () => "Lighting: " + setting[0].toUpperCase() + setting.slice(1) + (setting === "auto" ? " (" + level()[0].toUpperCase() + level().slice(1) + ")" : "");
  // a new game starts auto at full again
  function reset() { autoLevel = 0; slowSince = 0; slowAvg = -1; }
  // auto: called after every frame with its steady time (less what it spent baking). Steady means a smoothed time
  // above 40 ms for 5 s on frames that lit anything and baked nothing: then one level down (full, simple, off), and
  // never back up within the game
  function watch(ms, bakeFrame, now) {
    if (setting !== "auto" || !gr || bakeFrame || autoLevel >= LEVELS.length - 1 || ms > 1000) return;
    slowAvg = slowAvg < 0 ? ms : slowAvg * 0.9 + ms * 0.1;
    if (slowAvg <= 40) { slowSince = 0; return; }
    if (!slowSince) { slowSince = now; return; }
    if (now - slowSince >= 5000) { autoLevel++; slowSince = 0; slowAvg = -1; if (typeof console !== "undefined") console.info("lighting: slow frames, now " + level()); }
  }
  function timing(reset) {
    const out = { tod: OV.tod, quality: setting, level: level(), frames: stats.n, avgMs: stats.n ? +(stats.sum / stats.n).toFixed(2) : 0, maxMs: +stats.max.toFixed(2),
      lights: stats.n ? Math.round(stats.lights / stats.n) : 0, rims: stats.n ? Math.round(stats.rims / stats.n) : 0, rimBakes: stats.rimBakes,
      part: stats.part.map((v) => stats.n ? +(v / stats.n).toFixed(2) : 0) };
    if (reset) { stats.part = [0, 0, 0, 0]; stats.n = 0; stats.sum = 0; stats.max = 0; stats.lights = 0; stats.rims = 0; stats.rimBakes = 0; }
    return out;
  }
  return {
    GRADE, begin, onGradeChange(f) { onGrade = f; }, gradeKey: () => level() === "full" ? "full" : "lite", active, sprite, setQuality, cycleQuality, label, reset, watch, collecting: () => collect, ground, groundRatio, gradeCanvas, gradeSprite, add, flash, addLocal, unit, once, apply, lightSprite, timing,
    get quality() { return setting; }, get level() { return level(); }, get frame() { return frameNo; }, get lights() { return L; },
  };
})();
