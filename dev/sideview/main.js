"use strict";
(() => {
  const Q = new URLSearchParams(location.search), TAU = SV.TAU;
  const cv = document.getElementById("cv"), ctx = cv.getContext("2d");
  const shc = document.createElement("canvas"), sctx = shc.getContext("2d");
  let view = Q.get("view") || "scene", DIRS = Q.has("dirs") ? +Q.get("dirs") : 16, FREEZE = Q.has("t") ? +Q.get("t") : null;
  let walkTurn = Q.get("walk") === "1";
  const RED = "#c0392b", BLUE = "#2e6fd8";
  function resize() { cv.width = innerWidth; cv.height = innerHeight - 34; shc.width = cv.width; shc.height = cv.height; }
  resize(); addEventListener("resize", resize);

  function yawOf(face) {
    if (DIRS) face = Math.round(face / (TAU / DIRS)) * (TAU / DIRS);
    return Math.atan2(Math.sin(face) / SV.SIN, Math.cos(face));
  }
  // one unit: its shadow into the shadow layer, then the body
  function drawUnit(lctx, shctx, kind, sx, sy, k, face, st) {
    const K = SVU.KINDS[kind], yaw = yawOf(face); k *= K.sc || 1; const alt = K.alt ? K.alt + Math.sin(st.t * 1.7 + (st.seed || 0)) * 2 : 0;
    st = Object.assign({}, st);
    if (DIRS && st.mv) st.ph = Math.floor(st.ph * 8) / 8;
    if (shctx) { const sp = new SV.Pen(shctx, k, sx, sy, "shadow"); sp.tr(0, 0, alt); sp.rz(yaw); K.f(sp, st); }
    if (lctx) { const p = new SV.Pen(lctx, k, sx, sy, "lit"); p.tr(0, 0, alt); p.rz(yaw); K.f(p, st); p.flush(); }
    return alt;
  }
  function shadowsDown(a) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = a || 0.32; ctx.drawImage(shc, 0, 0); ctx.restore(); sctx.clearRect(0, 0, shc.width, shc.height); }

  // ---------------------------------------------------------------- turnarounds
  const TURN = Q.get("only") ? Q.get("only").split(",") : ["rifleman", "archer", "walker", "wolf", "ironclad", "boar", "gyro", "glimmerwing"];
  function drawTurn(t) {
    const W = cv.width, H = cv.height, n = DIRS || 16, k = Number(Q.get("z")) || Math.min((H - 20) / TURN.length / 58, (W - 150) / n / 30);
    ctx.fillStyle = "#5a6b3a"; ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(255,240,200,.06)"); g.addColorStop(1, "rgba(0,0,0,.18)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const cw = (W - 150) / n, rows = TURN.length, rh = (H - 20) / rows;
    ctx.font = "bold 13px Georgia"; ctx.textBaseline = "middle";
    TURN.forEach((kind, r) => {
      const K = SVU.KINDS[kind], y0 = 14 + r * rh, gy = y0 + rh * 0.78;
      ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(0, y0 + rh * 0.5, W, rh * 0.5);
      ctx.fillStyle = "#f4e6c0"; ctx.fillText(K.name, 10, y0 + rh * 0.5);
      ctx.fillStyle = "#c8b890"; ctx.font = "11px Georgia"; ctx.fillText(walkTurn ? "walking" : "standing", 10, y0 + rh * 0.5 + 15); ctx.font = "bold 13px Georgia";
      const items = [];
      for (let i = 0; i < n; i++) {
        const face = i / n * TAU + Math.PI / 2, x = 150 + cw * (i + 0.5);
        items.push([x, gy, face]);
      }
      const col = K.fac === "concord" ? RED : BLUE, sc = K.air ? 0.85 : kind === "ironclad" || kind === "boar" || kind === "walker" ? 0.9 : 1;
      for (const [x, y, face] of items) drawUnit(null, sctx, kind, x, y, k * sc, face, { col, mv: walkTurn, ph: (t * K.speed / K.stride) % 1, t: t + x * 0.01, seed: x, dist: t * K.speed }) || 0;
      shadowsDown();
      for (const [x, y, face] of items) drawUnit(ctx, null, kind, x, y, k * sc, face, { col, mv: walkTurn, ph: (t * K.speed / K.stride) % 1, t: t + x * 0.01, seed: x, dist: t * K.speed });
    });
  }

  // ---------------------------------------------------------------- loop
  const t0 = performance.now();
  let paused = false, tp = 0;
  function frame(now) {
    const t = FREEZE != null ? FREEZE : paused ? tp : (tp = (now - t0) / 1000 + 1);
    if (view === "turn") drawTurn(t);
    else SVS.draw(view, t);
    if (FREEZE == null) requestAnimationFrame(frame);
    window.SV_FRAMES = (window.SV_FRAMES || 0) + 1;
  }
  window.SVM = { drawUnit, yawOf, dirsLabel: () => DIRS || "free", shadowsDown, ctx, sctx, cv, shc, RED, BLUE, Q };
  document.querySelectorAll("#bar button[data-v]").forEach((b) => { b.classList.toggle("on", b.dataset.v === view); b.onclick = () => { view = b.dataset.v; document.querySelectorAll("#bar button[data-v]").forEach((x) => x.classList.toggle("on", x === b)); if (FREEZE != null) requestAnimationFrame(frame); }; });
  const db = document.getElementById("dirs"); const dl = () => { db.textContent = "facings: " + (DIRS || "free"); }; dl();
  db.onclick = () => { DIRS = DIRS === 16 ? 8 : DIRS === 8 ? 0 : 16; dl(); };
  addEventListener("keydown", (e) => {
    if (e.key >= "1" && e.key <= "5") document.querySelectorAll("#bar button[data-v]")[+e.key - 1].click();
    if (e.key === "t" || e.key === "T") { view = view === "flat" ? "scene" : "flat"; document.querySelectorAll("#bar button[data-v]").forEach((x) => x.classList.toggle("on", x.dataset.v === view)); }
    if (e.key === "d" || e.key === "D") db.onclick();
    if (e.key === "w" || e.key === "W") walkTurn = !walkTurn;
    if (e.key === " ") paused = !paused;
  });
  requestAnimationFrame(frame);
  window.SV_READY = true;
})();
