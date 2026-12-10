// The sample scene: one map (map px; 32 per tile) drawn in the oblique view, or in the game's current top-down art
// (R.terrain / R.building / R.unit from render.js) with the same units walking the same paths, or split between both.
"use strict";
const SVS = (() => {
  const { TAU, SIN, COS } = SV, T = 32;
  const RED = "#c0392b", BLUE = "#2e6fd8";
  const S = SVT.prepare({
    W: 34 * T, H: 24 * T, cliff: 44,
    plateau: [[-80, -80], [760, -80], [752, 60], [730, 150], [700, 240], [660, 300], [590, 338], [520, 348], [440, 344], [360, 340], [280, 344], [190, 336], [100, 344], [20, 336], [-80, 340]],
    ramp: { x0: 368, x1: 432, yb: 440, flare: 8 },
    lake: [[-80, 560], [60, 520], [170, 530], [262, 586], [300, 660], [290, 760], [270, 860], [-80, 860]],
    paths: [
      { pts: [[400, 440], [430, 500], [520, 560], [640, 660], [760, 720], [900, 740], [1100, 760]], w: 12 },
      { pts: [[400, 440], [350, 500], [300, 530]], w: 9 },
    ],
  });
  // buildings: kind, tile x, tile y, owner colour
  const BLD = [
    ["hall", 2, 4, RED], ["foundry", 9, 3, RED], ["tower", 14, 7.5, RED],
    ["heartgrove", 25, 14, BLUE], ["glade", 19, 17, BLUE], ["thornspitter", 21, 12.5, BLUE],
  ].map(([kind, tx, ty, col]) => ({ kind, x: tx * T, y: ty * T, col, K: SVB.KINDS[kind] }));
  // props: [kind, x, y, seed, scale]
  const PROPS = [
    ["tree", 54, 508, 3, 1.1], ["tree", 214, 520, 4, 0.95], ["tree", 330, 570, 6, 0.9], ["bush", 140, 530, 2],
    ["tree", 1000, 456, 8, 1.15, 2], ["tree", 1050, 560, 9, 1.0], ["tree", 560, 744, 10, 1.05], ["tree", 980, 740, 12, 1.1, 2], ["tree", 1060, 680, 14, 0.9],
    ["pine", 700, 90, 1, 1.1], ["pine", 728, 170, 2, 0.95], ["pine", 30, 110, 3, 1.0], ["pine", 46, 300, 4, 0.9], ["pine", 600, 64, 5, 1.2], ["pine", 220, 90, 6, 0.85],
    ["rock", 560, 520, 3, 1.0], ["rock", 1000, 330, 5, 1.2], ["rock", 760, 320, 7, 0.8], ["rock", 640, 280, 2, 0.7],
    ["bush", 450, 600, 5], ["bush", 860, 620, 6], ["bush", 610, 470, 7], ["bush", 300, 470, 8], ["bush", 980, 600, 9],
  ];
  // units: each follows a closed loop (or stands still); several on one loop walk at spacing `gap` behind each other
  const loop = (cx, cy, r, ry, n) => Array.from({ length: n || 32 }, (_, i) => { const a = i / (n || 32) * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * (ry || r)]; });
  const ROUTES = {
    ramp: smoothLoop([[372, 290], [384, 350], [384, 430], [420, 500], [500, 540], [580, 520], [590, 470], [540, 440], [440, 438], [420, 400], [420, 330], [430, 290], [402, 268]]),
    iron: loop(200, 440, 76, 44),
    walk2: loop(470, 650, 80, 60),
    archers: smoothLoop([[620, 690], [760, 700], [880, 690], [960, 640], [880, 620], [760, 650], [660, 660]]),
    boar: loop(1000, 380, 44, 34),
    gyro: loop(400, 330, 210, 150, 48),
    moth: loop(760, 440, 150, 120, 48),
  };
  const UNITS = [];
  const put = (kind, col, route, at, dir, extra) => UNITS.push(Object.assign({ kind, col, route, at, dir: dir || 1, K: SVU.KINDS[kind], seed: UNITS.length * 1.7 }, extra));
  for (let i = 0; i < 3; i++) put("rifleman", RED, "ramp", i * 22, 1, { sel: true });
  put("walker", RED, "ramp", 110, 1, { sel: true });
  put("ironclad", RED, "iron", 0, 1);
  put("gyro", RED, "gyro", 0, 1);
  put("gyro", RED, "gyro", 500, 1);
  for (let i = 0; i < 3; i++) put("archer", BLUE, "archers", i * 22, -1);
  put("wolf", BLUE, "walk2", 0, -1); put("wolf", BLUE, "walk2", 40, -1);
  put("boar", BLUE, "boar", 0, 1);
  put("glimmerwing", BLUE, "moth", 0, -1);
  // standing still: a guard by the Town Hall, an archer at the Glade's gate, a parked walker
  UNITS.push({ kind: "rifleman", col: RED, x: 120, y: 316, face: Math.PI / 2 + 0.2, K: SVU.KINDS.rifleman, seed: 50 });
  UNITS.push({ kind: "rifleman", col: RED, x: 152, y: 318, face: Math.PI / 2 - 0.3, K: SVU.KINDS.rifleman, seed: 51 });
  UNITS.push({ kind: "archer", col: BLUE, x: 640, y: 676, face: Math.PI * 0.6, K: SVU.KINDS.archer, seed: 52 });
  UNITS.push({ kind: "archer", col: BLUE, x: 676, y: 668, face: Math.PI * 0.35, K: SVU.KINDS.archer, seed: 53 });
  UNITS.push({ kind: "walker", col: RED, x: 600, y: 296, face: Math.PI * 0.85, K: SVU.KINDS.walker, seed: 54 });

  function smoothLoop(p) { for (let k = 0; k < 3; k++) { const q = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } p = q; } return p; }
  const routeLen = {};
  for (const [k, r] of Object.entries(ROUTES)) { let l = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; l += Math.hypot(b[0] - a[0], b[1] - a[1]); } routeLen[k] = l; }
  function along(route, d) {
    const r = ROUTES[route], L = routeLen[route]; d = ((d % L) + L) % L;
    for (let i = 0; i < r.length; i++) {
      const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= l) { const u = d / l; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(b[1] - a[1], b[0] - a[0])]; }
      d -= l;
    }
    return [r[0][0], r[0][1], 0];
  }
  // positions and facings at time t (map px; facing in map space)
  function place(t) {
    for (const u of UNITS) {
      if (!u.route) { u.mv = false; u.ph = 0; continue; }
      const d = (u.at + t * u.K.speed) * u.dir, p = along(u.route, d), q = along(u.route, d + 3 * u.dir);
      u.x = p[0]; u.y = p[1]; u.face = Math.atan2(q[1] - p[1], q[0] - p[0]); u.mv = true; u.ph = (t * u.K.speed / u.K.stride + u.seed * 0.13) % 1; u.dist = t * u.K.speed;
      // aircraft bank into the turn
      if (u.K.air) { const q2 = along(u.route, d + 30 * u.dir); let da = Math.atan2(q2[1] - q[1], q2[0] - q[0]) - u.face; da = Math.atan2(Math.sin(da), Math.cos(da)); u.bank = -da * 1.2; }
    }
  }

  // ---------------------------------------------------------------- caches (rebuilt when the zoom changes)
  let cacheZ = 0, terrainCv = null, flatCv = null;
  function buildingSprite(b, Z) {
    const n = b.K.n, padX = 50, padT = b.K.h * COS + 30;
    const cv = document.createElement("canvas");
    cv.width = Math.ceil((n * T + padX * 2) * Z); cv.height = Math.ceil((n * T + padT + 12) * Z);
    const p = new SV.Pen(cv.getContext("2d"), Z, padX * Z, padT * Z, "lit"); p.sort = false;
    b.K.f(p, { col: b.col, t: 0, mode: "static" });
    return { cv, ox: padX, oy: padT };
  }
  function rebuild(Z) {
    cacheZ = Z;
    const shadowsOf = (lev) => (sx) => {
      for (const b of BLD) if (SVT.level(S, b.x + b.K.n * T / 2, b.y + b.K.n * T * 0.8) === lev) {
        const p = new SV.Pen(sx, Z, b.x * Z, b.y * Z, "shadow"); b.K.f(p, { col: b.col, t: 0, mode: "all", face: 0 });
      }
      for (const pr of PROPS) if (SVT.level(S, pr[1], pr[2]) === lev) { const p = new SV.Pen(sx, Z, pr[1] * Z, pr[2] * Z, "shadow"); drawProp(p, pr); }
    };
    terrainCv = SVT.paint(S, Z, shadowsOf(0), shadowsOf(1));
    for (const b of BLD) b.spr = buildingSprite(b, Z);
    for (const pr of PROPS) pr.spr = null;
  }
  function drawProp(p, pr) {
    const [kind, , , seed, sc, pal] = pr;
    if (kind === "tree") SVT.tree(p, seed, sc, pal != null ? SVT.LEAF[pal] : null);
    else if (kind === "pine") SVT.pine(p, seed, sc);
    else if (kind === "rock") SVT.rock(p, seed, sc);
    else if (kind === "bush") SVT.bush(p, seed, sc || 1);
  }
  function propSprite(pr, Z) {
    const pad = 70, cv = document.createElement("canvas"); cv.width = cv.height = Math.ceil(pad * 2 * Z);
    const p = new SV.Pen(cv.getContext("2d"), Z, pad * Z, pad * 1.5 * Z, "lit"); drawProp(p, pr); p.flush();
    return { cv, ox: pad, oy: pad * 1.5 };
  }

  // the tile map for the top-down twin, from the same outlines
  function tileMap() {
    const w = S.W / T, h = S.H / T, ter = new Uint8Array(w * h), lev = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * T, y = (j + 0.5) * T, q = j * w + i;
      if (SVT.inside(S.lake, x, y)) { ter[q] = 2; continue; }
      if (SVT.inside(S.top, x, y)) lev[q] = 1;
      else if (SVT.inside(S.top, x, y - S.cliff)) { lev[q] = 1; ter[q] = 3; }
      if (x > S.ramp.x0 - 8 && x < S.ramp.x1 + 8 && y > 300 && y < S.ramp.yb) { ter[q] = 4; lev[q] = 1; }
    }
    for (const pr of PROPS) if (pr[0] === "tree" || pr[0] === "pine") { const i = Math.floor(pr[1] / T), j = Math.floor(pr[2] / T); if (i >= 0 && i < w && j >= 0 && j < h) ter[j * w + i] = 5; }
    for (const pr of PROPS) if (pr[0] === "rock") { const i = Math.floor(pr[1] / T), j = Math.floor(pr[2] / T); if (i >= 0 && i < w && j >= 0 && j < h) ter[j * w + i] = 1; }
    return { w, h, ter, lev };
  }

  // ---------------------------------------------------------------- camera
  const M = () => window.SVM;
  const cam = { x: 0, y: 0, z: 0 };
  function initCam() {
    const cv = M().cv, Q = M().Q;
    cam.z = Number(Q.get("z")) || cv.width / S.W;
    cam.x = Q.has("cx") ? Number(Q.get("cx")) : S.W / 2; cam.y = Q.has("cy") ? Number(Q.get("cy")) : S.H / 2 - 10;
    clampCam();
  }
  function clampCam() {
    const cv = M().cv, vw = cv.width / cam.z, vh = cv.height / cam.z;
    cam.x = vw >= S.W ? S.W / 2 : Math.max(vw / 2, Math.min(S.W - vw / 2, cam.x));
    cam.y = vh >= S.H + 120 ? S.H / 2 : Math.max(vh / 2 - 120, Math.min(S.H - vh / 2, cam.y));
  }

  // ---------------------------------------------------------------- drawing
  function drawOblique(ctx, t, Z, ox, oy) {
    if (cacheZ !== Z) rebuild(Z);
    const sctx = M().sctx;
    ctx.fillStyle = "#2a2618"; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(terrainCv, Math.round(-ox * Z), Math.round(-oy * Z));
    // live shadows: units on the ground and in the air
    const sx = (x) => (x - ox) * Z, sy = (y) => (y - oy) * Z;
    for (const u of UNITS) M().drawUnit(null, sctx, u.kind, sx(u.x), sy(u.y), Z, u.face, ust(u, t));
    M().shadowsDown(0.34);
    // lake glints
    ctx.save(); ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 24; i++) {
      const gx = 20 + (i * 97) % 260, gy = 560 + (i * 53) % 180, k = (t * 0.6 + i * 0.37) % 1;
      if (!SVT.inside(S.lake, gx, gy)) continue;
      ctx.fillStyle = `rgba(255,255,240,${0.5 * Math.sin(k * Math.PI)})`; ctx.fillRect(sx(gx), sy(gy), (4 + (i % 3) * 3) * Z, 0.9 * Z);
    }
    ctx.restore();
    // everything standing, sorted by the map y of its foot (buildings by their footprint's southern edge)
    const objs = [];
    for (const b of BLD) objs.push({ y: b.y + b.K.n * T - 6, f: () => {
      ctx.drawImage(b.spr.cv, Math.round(sx(b.x - b.spr.ox)), Math.round(sy(b.y - b.spr.oy)));
      const p = new SV.Pen(ctx, Z, sx(b.x), sy(b.y), "lit"); p.sort = false;
      b.K.f(p, { col: b.col, t, mode: "live", face: turretFace(b, t), firing: false });
    } });
    for (const pr of PROPS) objs.push({ y: pr[2], f: () => {
      if (!pr.spr) pr.spr = propSprite(pr, Z);
      ctx.drawImage(pr.spr.cv, Math.round(sx(pr[1] - pr.spr.ox)), Math.round(sy(pr[2] - pr.spr.oy)));
    } });
    for (const u of UNITS) if (!u.K.air) objs.push({ y: u.y, f: () => unitDraw(ctx, u, sx(u.x), sy(u.y), Z, t) });
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) o.f();
    for (const u of UNITS.filter((u) => u.K.air).sort((a, b) => a.y - b.y)) unitDraw(ctx, u, sx(u.x), sy(u.y), Z, t);
    // health bars over the selected
    for (const u of UNITS) if (u.sel) {
      const top = sy(u.y) - (u.K.top + (u.K.alt || 0)) * (u.K.sc || 1) * COS * Z - 8;
      R.hpBar(ctx, sx(u.x), top, Math.round(Math.max(18, Math.min(60, u.K.r * 2.3)) * Z / 1.5), 0.8 - (u.seed % 3) * 0.12, 100, 0, 3);
    }
  }
  function ust(u, t) { return { col: u.col, mv: u.mv, ph: u.ph || 0, t: t + u.seed, seed: u.seed, dist: u.dist, bank: u.bank || 0, aim: 0 }; }
  function unitDraw(ctx, u, x, y, Z, t) {
    if (u.sel && !u.K.air) {                                     // the selection ring lies on the ground round its feet
      ctx.save(); ctx.translate(x, y); ctx.scale(1, SIN);
      ctx.beginPath(); ctx.arc(0, 0, (u.K.r * (u.K.sc || 1) + 3) * Z, 0, TAU); ctx.strokeStyle = "rgba(0,0,0,.5)"; ctx.lineWidth = 3.4; ctx.stroke();
      ctx.strokeStyle = "#7dff6a"; ctx.lineWidth = 1.8; ctx.stroke(); ctx.restore();
    }
    M().drawUnit(ctx, null, u.kind, x, y, Z, u.face, ust(u, t));
  }
  function turretFace(b, t) {
    if (b.kind === "tower") return Math.atan2(Math.sin(t * 0.4) * 0.8 + 0.6, Math.cos(t * 0.4));
    if (b.kind === "thornspitter") return Math.PI * 0.55 + Math.sin(t * 0.5) * 0.7;
    return 0;
  }

  // the same scene in the game's current art
  function drawFlat(ctx, t, Z, ox, oy) {
    if (!flatCv) { const m = tileMap(); flatCv = R.terrain(m.w, m.h, T, m.ter, m.lev, 7, "temperate"); }
    ctx.fillStyle = "#2a2618"; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save(); ctx.setTransform(Z, 0, 0, Z, -ox * Z, -oy * Z);
    ctx.drawImage(flatCv, 0, 0);
    const D = window.GAME_DATA;
    const objs = [];
    for (const b of BLD) objs.push({ y: b.y + b.K.n * T, f: () => {
      ctx.save(); ctx.translate(b.x, b.y);
      R.building(ctx, b.kind, b.col, b.K.n * T, t, { face: turretFace(b, t), fl: 64 });
      ctx.restore();
    } });
    for (const u of UNITS) objs.push({ y: u.y + (u.K.air ? 1e4 : 0), f: () => {
      const e = { kind: u.kind, owner: 0, face: u.face, x: u.x, y: u.y, r: D.units[u.kind].radius * T, air: !!u.K.air, hp: 1, maxhp: 1, fl: u.mv ? 1 : 0, id: 7 };
      R.setShotAge(99);
      R.unitDecor(ctx, e, u.col, { sel: u.sel && !u.K.air ? "#7dff6a" : null });
      ctx.save(); ctx.translate(u.x, u.y + (u.K.air ? Math.sin(t * 1.6) * 1.5 : 0)); ctx.scale(1, R.TILT || 1); ctx.rotate(u.face);
      const sc = R.unitScale(u.kind); ctx.scale(sc, sc);
      R.unit(ctx, u.kind, u.col, (u.dist || 0) / 30 + u.seed, e.fl, t + u.seed, 0);
      ctx.restore();
    } });
    objs.sort((a, b) => a.y - b.y);
    for (const o of objs) o.f();
    for (const u of UNITS) if (u.sel) R.hpBar(ctx, u.x, u.y - u.K.r * 1.05 - 10, Math.round(Math.max(18, Math.min(60, u.K.r * 2.3))), 0.8 - (u.seed % 3) * 0.12, 100, 0, 3);
    ctx.restore();
  }

  let split = 0.5;
  function draw(view, t) {
    const ctx = M().ctx, cv = M().cv;
    if (!cam.z) initCam();
    place(t);
    const Z = cam.z, ox = cam.x - cv.width / 2 / Z, oy = cam.y - cv.height / 2 / Z;
    if (view === "bld") return drawBuildings(ctx, t);
    if (view === "flat") drawFlat(ctx, t, Z, ox, oy);
    else if (view === "split") {
      drawFlat(ctx, t, Z, ox, oy);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, cv.width * split, cv.height); ctx.clip(); drawOblique(ctx, t, Z, ox, oy); ctx.restore();
      ctx.fillStyle = "#ecd08a"; ctx.fillRect(cv.width * split - 1.5, 0, 3, cv.height);
      ctx.font = "bold 15px Georgia"; ctx.fillStyle = "#fff4d8"; ctx.shadowColor = "#000"; ctx.shadowBlur = 4;
      ctx.fillText("oblique", cv.width * split - 74, 22); ctx.fillText("current top-down", cv.width * split + 12, 22); ctx.shadowBlur = 0;
    } else drawOblique(ctx, t, Z, ox, oy);
    document.getElementById("cap").textContent = view === "flat" ? "Current art: R.terrain + R.building + R.unit on the same map (T: oblique)" : view === "split" ? "Drag the gold divider (shift-drag)" : `Oblique view, camera pitch ${Math.round(SV.PITCH * 180 / Math.PI)}°, ${M().dirsLabel()} facings, zoom ${Z.toFixed(2)} (T: current top-down)`;
  }

  // ---------------------------------------------------------------- buildings close up: oblique next to current
  const BCACHE = {};
  function drawBuildings(ctx, t) {
    const cv = M().cv, Q = M().Q, W = cv.width, H = cv.height;
    const list = Q.get("only") ? Q.get("only").split(",") : Object.keys(SVB.KINDS);
    ctx.fillStyle = "#4e5a30"; ctx.fillRect(0, 0, W, H);
    const cols = Math.min(3, list.length), rows = Math.ceil(list.length / cols), cw = W / cols, ch = H / rows;
    list.forEach((kind, i) => {
      const K = SVB.KINDS[kind], col = K.fac === "concord" ? RED : BLUE, gx = (i % cols) * cw, gy = Math.floor(i / cols) * ch;
      const n = K.n * T, totalH = n + K.h * COS + 20, z = Math.min((cw * 0.5) / (n + 50), (ch - 30) / totalH, 3.6);
      ctx.save(); ctx.beginPath(); ctx.rect(gx, gy, cw, ch); ctx.clip();
      ctx.fillStyle = (i % 2) ? "#56633a" : "#52603a"; ctx.fillRect(gx, gy, cw, ch);
      // oblique: shadow, static, live
      const bx = gx + 16 + 20 * z, by = gy + ch - 18 - n * z;
      const key = kind + z.toFixed(3);
      if (!BCACHE[key]) {
        const sh = document.createElement("canvas"); sh.width = Math.ceil((n + 260) * z); sh.height = Math.ceil((n + 140) * z);
        const p = new SV.Pen(sh.getContext("2d"), z, 20 * z, 20 * z, "shadow"); K.f(p, { col, t: 0, mode: "all", face: 0 });
        BCACHE[key] = { sh, spr: buildingSprite({ K, col }, z) };
      }
      const C = BCACHE[key];
      ctx.globalAlpha = 0.34; ctx.drawImage(C.sh, bx - 20 * z, by - 20 * z); ctx.globalAlpha = 1;
      ctx.drawImage(C.spr.cv, bx - C.spr.ox * z, by - C.spr.oy * z);
      const p = new SV.Pen(ctx, z, bx, by, "lit"); p.sort = false;
      K.f(p, { col, t, mode: "live", face: turretFace({ kind }, t) });
      // current top-down at the same scale, to the right
      const fz = Math.min(z, (cw - (bx - gx) - n * z - 30) / n), fx = gx + cw - n * fz - 14, fy = gy + ch - 18 - n * fz;
      ctx.save(); ctx.translate(fx, fy); ctx.scale(fz, fz); R.building(ctx, kind, col, n, t, { face: turretFace({ kind }, t), fl: 64 }); ctx.restore();
      ctx.font = "bold 14px Georgia"; ctx.fillStyle = "#fff4d8"; ctx.shadowColor = "#000"; ctx.shadowBlur = 3;
      ctx.fillText(K.name + " (" + K.n + "x" + K.n + ")", gx + 10, gy + 20);
      ctx.font = "11px Georgia"; ctx.fillStyle = "#e8dcc0"; ctx.fillText("current", fx, fy - 6); ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(255,255,255,.25)"; ctx.setLineDash([3, 3]); ctx.strokeRect(bx + 0.5, by + 0.5, n * z, n * z); ctx.setLineDash([]);
      ctx.restore();
    });
    document.getElementById("cap").textContent = "Buildings: oblique (footprint dashed) and the current top-down art, same footprint scale";
  }

  // ---------------------------------------------------------------- input
  let drag = null;
  addEventListener("mousedown", (e) => { if (e.target.id === "cv") drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, split: e.shiftKey || Math.abs(e.clientX - M().cv.width * split) < 10 }; });
  addEventListener("mousemove", (e) => {
    if (!drag) return;
    if (drag.split) { split = Math.max(0.05, Math.min(0.95, e.clientX / M().cv.width)); return; }
    cam.x = drag.cx - (e.clientX - drag.x) / cam.z; cam.y = drag.cy - (e.clientY - drag.y) / cam.z; clampCam();
  });
  addEventListener("mouseup", () => { drag = null; });
  addEventListener("wheel", (e) => { if (!cam.z) return; cam.z = Math.max(0.8, Math.min(5, cam.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); clampCam(); }, { passive: true });

  return { draw, S, UNITS, BLD, cam, rebuild };
})();
