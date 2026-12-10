// Brass & Aether, oblique view demos: damage. Buildings (two with oblique art, one still top-down) and machines
// from full health down to 10%, four ways, for each faction. Damage spots are found generically on the finished
// sprite (its opaque top and walls), so nothing is drawn per building; option C uses the art's pieces.
"use strict";
(() => {
  const { T, C, TAU, clamp } = DM;
  const { RED, BLUE } = CONS;
  const SCN = {
    concord: { id: "dc", w: 12, h: 8, x0: 0, y0: 6, vw: 380, vh: 238, seed: 21,
      blds: [{ kind: "hall", ox: 0.5, oy: 2.5, col: RED, key: "hall", dir: 3, id: 1 }, { kind: "tower", ox: 5.2, oy: 4.6, col: RED, key: "tower", dir: 2, id: 2 }, { kind: "barracks", ox: 8.2, oy: 2.2, col: RED, key: "barracks", fb: true, id: 3 }],
      units: [{ kind: "walker", x: 214, y: 120, face: 0.4, col: RED, id: 4, machine: true }, { kind: "ironclad", x: 300, y: 228, face: 2.9, col: RED, id: 5, machine: true }] },
    court: { id: "dk", w: 12, h: 8, x0: 0, y0: 6, vw: 380, vh: 238, seed: 23,
      blds: [{ kind: "heartgrove", ox: 0.5, oy: 2.4, col: BLUE, key: "heartgrove", id: 1 }, { kind: "thornspitter", ox: 5.3, oy: 4.6, col: BLUE, key: "thornspitter", dir: 6, id: 2 }, { kind: "den", ox: 8.2, oy: 2.2, col: BLUE, key: "den", fb: true, id: 3 }],
      units: [{ kind: "boar", x: 214, y: 120, face: 0.4, col: BLUE, id: 4 }, { kind: "glimmerwing", x: 300, y: 214, face: 2.9, col: BLUE, id: 5 }] },
  };
  const scene = (st) => SCN[st.faction || "concord"];
  const court = (b) => DM.GD.buildings[b.kind].faction === "court";

  // damage spots: points on the finished sprite (canvas px of its recording), on the roof line and on the walls,
  // fixed per kind (seeded), in the order they catch fire
  function spots(r) {
    if (r.spots) return r.spots;
    const pr = DM.profile(r), R = OB.rng(r.kind.length * 31 + 7), out = [], x0 = Math.round(r.pl * r.k), w = Math.round(r.n * r.k);
    for (let j = 0; j < 60 && out.length < 8; j++) {
      const x = x0 + Math.round(w * (0.14 + 0.72 * R())), top = pr.top[x], bot = pr.bot[x];
      if (top < 0) continue;
      const roof = out.length % 2 === 0, y = top + (bot - top) * (roof ? 0.06 + 0.12 * R() : 0.3 + 0.3 * R());
      if (!DM.opaque(r, x, y + 2)) continue;
      if (out.some((q) => Math.hypot(q.x - x, q.y - y) < r.n * r.k * 0.18)) continue;
      out.push({ x, y, roof, s: R() });
    }
    return (r.spots = out);
  }
  // how fierce the damage is, by health: 0 above two-thirds .. 4 at 10%
  const level = (hf) => hf >= 0.66 ? 0 : 1 + (0.66 - hf) / 0.56 * 3;
  const mp = (b, r, q) => DM.cpt(b, r, q.x, q.y);
  function each(c, fb, fu) {
    const hf = clamp(c.v, 0.05, 1);
    for (const b of c.sc.blds) b.lightK = null;
    DEMO.world(c, (b) => fb(b, c.rec(b), hf), (u) => { const r = DM.unit(c.g, u, c.t); if (fu) fu(u, r, hf); return r; });
    c.parts.draw(c.g, null, c.lights);
  }
  const wind = 9;
  function smokeAt(c, x, y, k, dark) {
    if (c.dt <= 0 || k <= 0) return;
    if (Math.random() < c.dt * (2 + k * 7)) c.parts.add({ type: dark ? "dsmoke" : "smoke", x: x + (Math.random() - 0.5) * 3, y: y - 2, vx: wind * (0.6 + Math.random() * 0.5), vy: -14 - k * 6, ax: 2, r: 2 + k * 1.6, grow: 2.4 + k * 0.4, max: 1.8 + k * 0.9, a: dark ? 0.32 + k * 0.1 : 0.3, drag: 0.25 });
  }

  // ---------------------------------------------------------------- now: the game's current overlay
  function drawNow(c) {
    each(c, (b, r, hf) => {
      DM.building(c, b, { hp: hf });
      if (hf >= 0.66) return;
      const g = c.g, s = r.n, n = hf < 0.25 ? 3 : hf < 0.45 ? 2 : 1, sp = R.scorchSprite(b.id);
      g.globalAlpha = Math.min(0.85, (0.66 - hf) * 2.2);
      for (let i = 0; i < n; i++) { const fx = b.ox * T + s * (0.25 + 0.5 * ((b.id * 0.37 + i * 0.41) % 1)), fy = b.oy * T + s * (0.35 + 0.4 * ((b.id * 0.61 + i * 0.29) % 1)), rr = s * 0.22; g.drawImage(sp, fx - rr, fy - rr, rr * 2, rr * 1.6); }
      g.globalAlpha = 1;
      for (let i = 0; i < n; i++) {
        const fx = b.ox * T + s * (0.25 + 0.5 * ((b.id * 0.37 + i * 0.41) % 1)), fy = b.oy * T + s * (0.35 + 0.4 * ((b.id * 0.61 + i * 0.29) % 1)) - s * 0.25;
        if (c.dt > 0 && Math.random() < c.dt * (hf < 0.5 ? 4 : 1.5)) c.parts.add({ type: hf < 0.5 ? "dsmoke" : "smoke", x: fx, y: fy - 6, vx: 3, vy: -16, r: 2.5 + (0.66 - hf) * 4, max: 1.6, a: 0.4 });
        if (hf < 0.5 && c.dt > 0 && Math.random() < c.dt * (hf < 0.25 ? 14 : 6)) c.parts.add({ type: "oldfire", x: fx + (Math.random() - 0.5) * 6, y: fy - 4, vx: (Math.random() - 0.5) * 6, vy: -24, max: 0.45 + Math.random() * 0.3, r: hf < 0.25 ? 5 : 3.5 });
        if (hf < 0.5) c.lights.push({ x: fx, y: fy - 4, gy: fy + 10, r: 40, col: "#ff9040", i: 0.7, dyn: true });
      }
      // the old fire particles: plain orange circles
      for (const p of c.parts.a) if (p.type === "oldfire") { const f = p.life / p.max; g.fillStyle = `rgba(255,${150 + (p.x * 7 | 0) % 80},60,${0.7 * (1 - f)})`; g.beginPath(); g.arc(p.x, p.y, p.r * (1 - f * 0.5), 0, TAU); g.fill(); }
    });
  }

  // ---------------------------------------------------------------- A: flames and smoke plumes
  // flames that lick from the roof line and the windows at fixed spots (smoke only below two-thirds health, up to
  // five fires at 10%), a smoke column per fire that thickens and darkens with damage and leans with the wind,
  // embers; machines trail smoke
  function flamesAt(c, b, r, hf, o) {
    const L = level(hf); if (L <= 0) return;
    const sp = spots(r), n = Math.min(sp.length, Math.ceil(L * 1.25)), g = c.g;
    for (let i = 0; i < n; i++) {
      const q = sp[i], [x, y] = mp(b, r, q), k = clamp(L - i * 0.8, 0, 1.6), hot = hf < 0.5;
      if (i === 0 && hf >= 0.5) { smokeAt(c, x, y, 0.4, false); continue; }
      if (hot && k > 0) {
        const h = (4 + k * 6) * (r.n > 80 ? 1.15 : 0.85);
        g.fillStyle = "rgba(20,12,8,.45)"; g.beginPath(); g.ellipse(x, y + 1, h * 0.5, h * 0.18, 0, 0, TAU); g.fill();
        DM.flame(g, x, y + 1, h, c.t, q.s * 10 + i, { n: k > 1 ? 3 : 2, wind: 0.25 });
        c.lights.push({ x, y: y - h * 0.5, gy: y + 18, r: 30 + k * 22, col: "#ff9a40", i: 0.75 + 0.2 * Math.sin(c.t * 15 + i), dyn: true });
        if (c.dt > 0 && Math.random() < c.dt * 3 * k) c.parts.add({ type: "ember", x, y: y - h * 0.6, vx: (Math.random() - 0.3) * 12, vy: -24 - Math.random() * 12, max: 1 + Math.random(), r: 0.8 });
      }
      smokeAt(c, x, y - (hot ? 8 : 2), Math.min(1.5, k), hot);
    }
    if (o && o.court && hf < 0.5 && c.dt > 0 && Math.random() < c.dt * 2) leafFall(c, b, r);
  }
  function unitSmoke(c, u, rr, hf) {
    if (!u.machine || hf >= 0.66) return;
    const k = (0.66 - hf) * 2;
    if (c.dt > 0 && Math.random() < c.dt * (2 + k * 6)) c.parts.add({ type: hf < 0.4 ? "dsmoke" : "smoke", x: u.x + (Math.random() - 0.5) * 4, y: rr.top + 4, vx: wind, vy: -12, r: 1.6 + k, max: 1.4, a: 0.4 });
    if (hf < 0.33) { DM.flame(c.g, u.x + 2, rr.top + 6, 5 + k * 2, c.t, u.id, { n: 2 }); c.lights.push({ x: u.x, y: rr.top + 2, gy: u.y, r: 28, col: "#ff9a40", i: 0.7, dyn: true }); }
  }
  function drawA(c) {
    each(c, (b, r, hf) => { DM.building(c, b, { hp: hf }); flamesAt(c, b, r, hf, { court: court(b) }); }, (u, rr, hf) => unitSmoke(c, u, rr, hf));
  }

  // ---------------------------------------------------------------- B: wear on the building (baked)
  // soot streaks above the damage spots and a char rising from the base, cracks, chunks of roof broken away showing
  // charred beams inside, rubble at the foot; the Court's version browns and greys the foliage, splits the bark and
  // drops leaf litter. Baked at a few health steps, so it costs nothing at run time; a thin smoke and a falling
  // chip or leaf now and then keep it alive.
  function worn(r, hf, isCourt) {
    const step = Math.round(clamp((0.7 - hf) / 0.6, 0, 1) * 6);                    // 7 stages
    r.worn = r.worn || {};
    if (r.worn[step]) return r.worn[step];
    const base = DM.full(r), sol = DM.solid(r), w = base.width, h = base.height, k = r.k, d = step / 6;
    const out = DM.canvas(w, h), g = out.getContext("2d");
    g.drawImage(base, 0, 0);
    if (step === 0) return (r.worn[step] = out);
    const E = DM.canvas(w, h), e = E.getContext("2d"), R = OB.rng(r.kind.length * 17 + 3), pr = DM.profile(r), sp = spots(r);
    if (isCourt) {
      // wilting: grey and brown the whole plant, more with damage
      e.drawImage(sol, 0, 0); e.globalCompositeOperation = "source-in"; e.fillStyle = `rgba(150,110,50,${0.18 + 0.4 * d})`; e.fillRect(0, 0, w, h);
      g.save(); g.globalCompositeOperation = "saturation"; g.globalAlpha = 0.5 * d; g.drawImage(E, 0, 0); g.restore();
      g.save(); g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.6; g.drawImage(E, 0, 0); g.restore();
      e.globalCompositeOperation = "source-over"; e.clearRect(0, 0, w, h);
    }
    // soot (Concord) or rot (Court): dark streaks rising from the spots, a char from the base
    const nSoot = Math.ceil(1 + d * (sp.length - 1));
    for (let i = 0; i < nSoot && i < sp.length; i++) {
      const q = sp[i], hh = (12 + 20 * d) * k, gr = e.createLinearGradient(0, q.y + 4 * k, 0, q.y - hh);
      gr.addColorStop(0, isCourt ? "rgba(40,26,12,.6)" : "rgba(14,10,8,.62)"); gr.addColorStop(1, "rgba(14,10,8,0)");
      e.fillStyle = gr; e.beginPath(); e.ellipse(q.x, q.y - hh * 0.4, (5 + 5 * d) * k, hh * 0.6, 0, 0, TAU); e.fill();
    }
    const gb = e.createLinearGradient(0, h, 0, h - 60 * k); gb.addColorStop(0, `rgba(16,12,10,${0.55 * d})`); gb.addColorStop(1, "rgba(16,12,10,0)");
    e.fillStyle = gb; e.fillRect(0, 0, w, h);
    // cracks
    e.strokeStyle = isCourt ? "rgba(36,22,10,.85)" : "rgba(20,14,10,.85)"; e.lineWidth = 0.7 * k; e.lineJoin = "miter";
    for (let i = 0; i < Math.round(2 + d * 7); i++) {
      let x = r.pl * k + r.n * k * (0.1 + 0.8 * R()); const col = Math.round(x); if (pr.top[col] < 0) continue;
      let y = pr.top[col] + (pr.bot[col] - pr.top[col]) * (0.25 + 0.6 * R());
      e.beginPath(); e.moveTo(x, y);
      for (let j = 0; j < 5; j++) { x += (R() - 0.5) * 6 * k; y += (2 + R() * 4) * k * (R() < 0.3 ? -1 : 1); e.lineTo(x, y); }
      e.stroke();
    }
    e.globalCompositeOperation = "destination-in"; e.drawImage(sol, 0, 0);
    g.drawImage(E, 0, 0);
    // chunks broken away from the roof line (from a third of health): the inside shows dark, with charred beams
    // (Concord) or bare twigs (Court)
    const nBite = step >= 3 ? step - 2 : 0;
    for (let i = 0; i < nBite; i++) {
      const q = sp[(i * 2) % sp.length], col = Math.round(q.x), top = pr.top[col]; if (top < 0) continue;
      const sm = r.n > 80 ? 1 : 0.6, bw = (8 + 6 * d) * k * (r.n > 80 ? 1.3 : 0.6), bh = (7 + 7 * d) * k * sm, cx = q.x, cy = top;
      const pts = []; for (let j = 0; j <= 8; j++) { const a = Math.PI * j / 8; pts.push([cx - Math.cos(a) * bw * (0.7 + 0.5 * R()), cy + Math.sin(a) * bh * (0.6 + 0.7 * R())]); }
      g.save(); g.beginPath(); g.moveTo(cx - bw * 1.3, cy - 2 * k); pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(cx + bw * 1.3, cy - 2 * k); g.closePath(); g.clip();
      g.globalCompositeOperation = "source-atop"; g.fillStyle = isCourt ? "#2a2014" : "#1a120c"; g.fillRect(0, 0, w, h);
      g.lineCap = "round";
      if (isCourt) { g.strokeStyle = "#5a4430"; g.lineWidth = 0.8 * k; for (let j = 0; j < 5; j++) { g.beginPath(); g.moveTo(cx + (R() - 0.5) * bw, cy + bh); g.lineTo(cx + (R() - 0.5) * bw * 2, cy - bh * 0.3); g.stroke(); } }
      else { g.strokeStyle = "#4a3020"; g.lineWidth = 1.4 * k; for (let j = 0; j < 3; j++) { const yy = cy + bh * (0.2 + j * 0.25); g.beginPath(); g.moveTo(cx - bw * 1.2, yy + (R() - 0.5) * 3 * k); g.lineTo(cx + bw * (0.2 + R() * 0.8), yy - R() * 4 * k); g.stroke(); } g.fillStyle = "rgba(255,110,30,.3)"; g.beginPath(); g.ellipse(cx, cy + bh * 0.75, bw * 0.3, bh * 0.15, 0, 0, TAU); g.fill(); }
      g.restore();
      // the gap at the top: cut out of the silhouette, what stands behind shows through
      g.save(); g.globalCompositeOperation = "destination-out"; g.beginPath(); g.moveTo(cx - bw, cy - 3 * k);
      for (let j = 0; j <= 6; j++) { const a = Math.PI * j / 6; g.lineTo(cx - Math.cos(a) * bw * 0.8, cy + Math.sin(a) * bh * 0.35 * (0.5 + R())); }
      g.lineTo(cx + bw, cy - 3 * k); g.closePath(); g.fill(); g.restore();
    }
    return (r.worn[step] = out);
  }
  function rubble(c, b, r, hf, isCourt) {
    const L = level(hf); if (L <= 0) return;
    const g = c.g, R = OB.rng(b.id * 13 + 5), n = Math.round(L * (r.n > 80 ? 9 : 5)), x0 = b.ox * T, y1 = b.oy * T + r.n;
    for (let i = 0; i < n; i++) {
      const x = x0 + r.n * (0.05 + 0.9 * R()), y = y1 + 1 + R() * 6, s = 1 + R() * 1.6;
      g.fillStyle = isCourt ? ["#6a5a2a", "#8a6a30", "#5a4a24", "#a08040"][i % 4] : ["#6a5a50", "#8a4a34", "#4a4440", "#9a8a78"][i % 4];
      if (isCourt) { g.beginPath(); g.ellipse(x, y, s * 1.2, s * 0.6, R() * 3, 0, TAU); g.fill(); } else g.fillRect(x - s, y - s * 0.6, s * 2, s * 1.2);
    }
  }
  function leafFall(c, b, r) {
    const pr = DM.profile(r), x = r.pl * r.k + r.n * r.k * Math.random(), top = pr.top[Math.round(x)]; if (top < 0) return;
    const [mx, my] = DM.cpt(b, r, x, top + 10 * r.k);
    c.parts.add({ type: "leaf", x: mx, y: my, vx: 4 + Math.random() * 4, vy: 8, max: 2.2, r: 1.6, rot: Math.random() * 3, col: ["#a08a3a", "#8a6a2a", "#c0a050"][Math.random() * 3 | 0], floor: b.oy * T + r.n + 4 });
  }
  function drawB(c) {
    each(c, (b, r, hf) => {
      const isC = court(b);
      rubble(c, b, r, hf, isC);
      DM.put(c.g, b, r, worn(r, hf, isC));
      if (isC) b.lightK = 0.35 + 0.65 * hf;
      if (r.oblique) DM.live(c.g, b, r, c.t, { hp: hf, a: isC ? 0.35 + 0.65 * hf : 1 });
      if (hf < 0.66) { const q = spots(r)[0], [x, y] = mp(b, r, q); smokeAt(c, x, y - 2, 0.3, false); }
      if (hf < 0.5 && c.dt > 0) {
        if (isC) { if (Math.random() < c.dt * 2) leafFall(c, b, r); }
        else if (Math.random() < c.dt * 0.8) { const q = spots(r)[1] || spots(r)[0], [x, y] = mp(b, r, q); c.parts.add({ type: "chip", x, y, vx: (Math.random() - 0.5) * 20, vy: -10, ay: 120, max: 1.2, r: 1.1, rot: 0, floor: b.oy * T + r.n + 3 }); }
      }
    });
  }

  // ---------------------------------------------------------------- C: breaking apart, piece by piece
  // from the art's pieces: the tall small features (flag, finial, chimney pots, merlons, the gun) are knocked
  // askew and then fall off as health drops, the rest chars; the Court's crown browns, droops and thins blob by
  // blob, its glows dim. Baked per health step (cached here per 5%).
  function broken(c, b, r, hf, isCourt) {
    const slot = c.slot(b), key = Math.round(hf * 20);
    if (slot.key === key && slot.cv) { DM.put(c.g, b, r, slot.cv); return; }
    slot.key = key;
    const m = CONS.mass(r), R = OB.rng(r.kind.length * 7 + 1), thr = r.pieces.map(() => 0.15 + 0.5 * R()), sgn = r.pieces.map(() => (R() < 0.5 ? -1 : 1) * (0.5 + R()));
    const big = { hip: 1, walls: 1, poly: 1, gable: 1 };
    const feature = (pc) => pc.z0 > m * 0.55 && !big[pc.prim] && (pc.z1 - pc.z0 < 30 || pc.grp === "turret");
    const vis = (pc) => {
      const d = clamp((thr[pc.i] - hf) / 0.3, 0, 1);
      if (pc.glow) return hf > 0.5 ? true : { a: hf * 1.6 };
      if (d <= 0) return true;
      if (isCourt && pc.leafy) { if (d > 0.85 && pc.i % 5 < 2) return false; return { tint: [110, 80, 30, 0.55 * d], dy: d * 3 * r.k }; }
      if (feature(pc)) { if (d > 0.8) return false; return { rot: sgn[pc.i] * d * 0.35, tint: [20, 14, 10, 0.4 * d] }; }
      if (pc.prim === "hip" || pc.prim === "gable") return { tint: [18, 12, 8, 0.55 * d], dy: d * d * 4 * r.k };      // a roof sagging
      return { tint: isCourt ? [60, 40, 20, 0.45 * d] : [18, 12, 8, 0.55 * d] };
    };
    DM.render(r, slot, { vis });
    DM.put(c.g, b, r, slot.cv);
  }
  function drawC(c) {
    each(c, (b, r, hf) => {
      const isC = court(b);
      rubble(c, b, r, hf, isC);
      if (!r.oblique) { DM.put(c.g, b, r, worn(r, hf, isC)); return; }               // top-down art: B's wear instead
      broken(c, b, r, hf, isC);
      if (isC) b.lightK = 0.35 + 0.65 * hf;
      if (hf < 0.66) { const q = spots(r)[0], [x, y] = mp(b, r, q); smokeAt(c, x, y - 2, 0.35, hf < 0.4); }
    });
  }

  // ---------------------------------------------------------------- D: faction details
  // Concord: steam jets hissing from burst pipes in bursts, showers of sparks, lamps flickering, smoking machines;
  // Court: glowing amber sap bleeding down the bark, leaves and petals falling, glows dimming and guttering
  function drawD(c) {
    each(c, (b, r, hf) => {
      const isC = court(b), L = level(hf), sp = spots(r), g = c.g;
      DM.put(c.g, b, r, DM.full(r));
      const flick = hf < 0.5 ? (Math.sin(c.t * 23 + b.id) > 0.6 - hf ? 0.25 : 1) : 1;
      const lk = isC ? clamp(hf * 1.4, 0.2, 1) * (0.7 + 0.3 * Math.sin(c.t * 9)) : flick;
      if (r.oblique) DM.live(c.g, b, r, c.t, { hp: hf, a: lk });
      b.lightK = lk;
      if (L <= 0) return;
      const n = Math.min(sp.length, Math.ceil(L * 1.2));
      for (let i = 0; i < n; i++) {
        const [x, y] = mp(b, r, sp[i]);
        if (isC) { g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.5; g.drawImage(DM.lightSprite("#ffb030"), x - 3, y - 3, 6, 9); g.restore(); c.lights.push({ x, y, gy: y + 20, r: 18, col: "#ffb030", i: 0.5 }); }
        if (c.dt <= 0) continue;
        if (!isC) {
          const burst = Math.sin(c.t * 1.7 + i * 2.3) > 0.2;                         // steam in hissing bursts
          if (burst && Math.random() < c.dt * 18) c.parts.add({ type: "steam", x, y, vx: (i % 2 ? 1 : -1) * (30 + Math.random() * 20), vy: -12 - Math.random() * 10, drag: 2.5, r: 1.5, grow: 3, max: 0.7 + Math.random() * 0.3, a: 0.6 });
          if (hf < 0.45 && Math.random() < c.dt * 2.5) for (let j = 0; j < 6; j++) c.parts.add({ type: "spark", x, y, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 40, ay: 170, max: 0.4 + Math.random() * 0.3, floor: b.oy * T + r.n });
        } else {
          if (Math.random() < c.dt * (1 + L)) c.parts.add({ type: "sap", x: x + (Math.random() - 0.5) * 3, y, vx: 0, vy: 4, ay: 26, max: 1.4, r: 1.1, lit: true, col: "#ffb030", floor: b.oy * T + r.n + 2 });
          if (Math.random() < c.dt * 1.5) leafFall(c, b, r);
          if (Math.random() < c.dt * 0.8) c.parts.add({ type: "petal", x: x + (Math.random() - 0.5) * 20, y: y - 10, vx: 6, vy: 6, max: 2, r: 1.4, rot: 0, col: "#d8b8f0", floor: b.oy * T + r.n + 4 });
        }
      }
    }, (u, rr, hf) => {
      if (hf >= 0.66 || c.dt <= 0) return;
      if (u.machine) {
        unitSmoke(c, u, rr, hf);
        if (Math.random() < c.dt * (hf < 0.4 ? 3 : 1)) for (let j = 0; j < 4; j++) c.parts.add({ type: "spark", x: u.x + (Math.random() - 0.5) * 8, y: rr.top + 8, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 30, ay: 160, max: 0.35, floor: u.y });
      } else if (Math.random() < c.dt * (hf < 0.4 ? 3 : 1.2)) c.parts.add({ type: "sap", x: u.x + (Math.random() - 0.5) * 6, y: rr.top + 8, vx: 0, vy: 6, ay: 30, max: 1, r: 0.9, lit: true, col: "#ffb030", floor: u.y + 2 });
    });
  }

  DEMO.topic({
    id: "damage", tab: "Damage", kind: "damage", factions: true, title: "Damage: buildings and machines from 100% to 10% health",
    intro: "Each faction's Town Hall / Heart Grove (4x4) and Gatling Tower / Thornspitter (2x2) with oblique art, a Barracks / Primal Den (3x3) still in top-down art, and two units. The slider runs health from <b>100% down to 10%</b>. Damage spots are found on the finished sprite (its roof line and walls), so <b>no option needs per-building art</b>; C uses the art's own pieces (top-down art falls back to B there). Try Night: fires light their surroundings.",
    label: (v) => "Health " + Math.round(clamp(v, 0.05, 1) * 100) + "%",
    loop: { from: 1, to: 0.1, dur: 9, hold: 2.5 }, start: 1, range: [0.05, 1], scene, warm: 3,
    sheet: [1, 0.66, 0.33, 0.1].map((v) => ({ v: v === 0.66 ? 0.6 : v, label: Math.round(v * 100) + "%" })),
    busy: (st) => {
      const s = scene(st), blds = [], units = [];
      for (let i = 0; i < 4; i++) for (const b of s.blds) blds.push(Object.assign({}, b, { ox: b.ox + (i % 2) * 12, oy: b.oy + Math.floor(i / 2) * 8.5, key: b.key + i, id: b.id + i * 10 }));
      for (let i = 0; i < 5; i++) for (const u of s.units) units.push(Object.assign({}, u, { x: u.x + (i % 2) * 380 + i * 12, y: u.y + Math.floor(i / 2) * 120, id: u.id + i * 10 }));
      return { id: s.id + "b", w: 24, h: 17, x0: 0, y0: 0, vw: 768, vh: 544, seed: s.seed, blds, units };
    },
    baseline: "none",
    options: [
      { id: "none", tag: "100", hide: true, name: "Undamaged (frame-cost baseline)", idea: "", cost: "", draw: (c) => each(c, (b) => DM.building(c, b)) },
      { id: "now", tag: "NOW", current: true, name: "Current: scorch blots and orange circles", idea: "For comparison: soot blots on the footprint, smoke, and fire as small orange circles below half health.", cost: "Already in the game.", draw: drawNow },
      { id: "a", name: "Flames and smoke plumes", idea: "Flames that lick from the roof line and windows at fixed spots (smoke only below two-thirds, one fire below half, up to five at 10%), each with a smoke column that thickens, darkens and leans with the wind, embers and a char at its base; machines trail smoke and catch fire.", cost: "<b>Generic</b> (spots found on the sprite). Per frame: a few flame shapes and smoke sprites per burning building. At night the fires light their surroundings. <b>Smoke rises above the height budget</b> (it is see-through).", draw: drawA },
      { id: "b", name: "Wear: soot, cracks, broken roof", idea: "The building itself shows it: soot streaks above the damage spots and a char from the base, cracks, chunks of roof broken away showing charred beams (or bare twigs), rubble or leaf litter at the foot; the Court's foliage browns and greys, its glows dim.", cost: "<b>Generic and nearly free at run time</b>: baked onto the finished sprite at 6 health steps (per kind and colour, only once a building is hurt). Works on top-down art too.", draw: drawB },
      { id: "c", name: "Breaking apart, piece by piece", idea: "From the art's own pieces: the tall small features (flag, finial, chimney pots, merlons, the gun) are knocked askew and then fall off, the rest chars; the Court's crown browns, droops and thins blob by blob and its glows dim.", cost: "<b>Generic</b> for oblique art (uses the recorded pieces; baked per 5% step); top-down art falls back to B.", draw: drawC },
      { id: "d", name: "Faction details: steam, sparks, sap", idea: "Concord: steam jets hissing from burst pipes, showers of sparks, lamps flickering, machines smoking and sparking. Court: glowing amber sap bleeding down the bark, leaves and petals falling, glows guttering; hurt beasts drip sap-light.", cost: "<b>Generic</b>, particles only (cheap). Best as seasoning on top of A or B.", draw: drawD },
    ],
  });
})();
