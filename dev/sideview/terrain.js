// Terrain for the oblique view sample: low ground, a lake, a raised plateau whose cliff faces show toward the
// viewer, a ramp, worn paths and ground detail, painted once into a canvas at the current zoom; plus props (trees,
// boulders) drawn with the 3D pen. Map coordinates are what the sim uses; the cliff face hangs below the plateau's
// southern rim over map rows that are unwalkable (as StarCraft's cliffs do), so nothing about pathing changes.
"use strict";
const SVT = (() => {
  const { TAU, SIN, COS, L, SHX, SHY, fbm, vnoise, rng, css, mix, lit, Pen } = SV;

  // a closed outline, densified to `step` px with a little ragged noise along it
  function densify(poly, step, jit, seed) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < n; j++) {
        const t = j / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
        const nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny) || 1;
        const d = (fbm(x * 0.03, y * 0.03, seed) - 0.5) * jit + (vnoise(x * 0.25, y * 0.25, seed + 3) - 0.5) * jit * 0.25;
        out.push([x + nx / l * d, y + ny / l * d]);
      }
    }
    return out;
  }
  // smooth a closed polyline (Chaikin)
  function smooth(p, it) {
    for (let k = 0; k < it; k++) { const q = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } p = q; }
    return p;
  }
  function inside(p, x, y) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
  function path(ctx, p) { ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.closePath(); }
  function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; }
  function distTo(p, x, y) {
    let d = 1e9;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)), ex = a[0] + dx * t - x, ey = a[1] + dy * t - y;
      d = Math.min(d, ex * ex + ey * ey);
    }
    return Math.sqrt(d);
  }
  function bounds(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [Math.floor(a), Math.floor(b), Math.ceil(c), Math.ceil(d)]; }

  // palettes
  const LOW = { base: [84, 112, 50], lush: [58, 92, 40], dry: [124, 128, 64], earth: [112, 92, 60] };
  const HIGH = { base: [146, 132, 78], lush: [116, 118, 62], dry: [170, 150, 96], earth: [150, 124, 86] };
  const ROCK = [138, 120, 100];

  // builds the scene's outlines (map px) once
  function prepare(S) {
    const top = smooth(densify(S.plateau, 10, 16, 5), 2);
    if (area(top) < 0) top.reverse();
    const lake = smooth(densify(S.lake, 12, 22, 9), 2);
    if (area(lake) < 0) lake.reverse();
    return Object.assign(S, { top, lake });
  }
  function level(S, x, y) { return inside(S.top, x, y) ? 1 : 0; }

  // ---------------------------------------------------------------- painting
  function paint(S, k, shadowsLow, shadowsHigh) {
    const W = S.W, H = S.H, cv = document.createElement("canvas");
    cv.width = Math.ceil(W * k); cv.height = Math.ceil(H * k);
    const ctx = cv.getContext("2d");
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const R = rng(77);
    const Hs = S.cliff, Hreal = Hs / COS;

    // -- ground colour fields (low and high palettes), half resolution, smoothed up
    const gs = 0.5 * k, gw = Math.ceil(W * gs), gh = Math.ceil(H * gs);
    const mk = () => { const c = document.createElement("canvas"); c.width = gw; c.height = gh; const x = c.getContext("2d"); return [c, x, x.createImageData(gw, gh)]; };
    const [gcv, gctx, img] = mk(), [gcv2, g2, img2] = mk(), d = img.data, d2 = img2.data;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = i / gs, y = j / gs, q = (j * gw + i) * 4;
      for (const [P, dd, s0] of [[LOW, d, 1], [HIGH, d2, 21]]) {
        const n1 = fbm(x * 0.006, y * 0.006, s0), n2 = fbm(x * 0.02, y * 0.02, s0 + 5), n3 = vnoise(x * 0.12, y * 0.12, s0 + 9);
        let c = mix(P.base, P.lush, Math.max(0, Math.min(1, (n1 - 0.42) * 3)));
        c = mix(c, P.dry, Math.max(0, Math.min(1, (n2 - 0.58) * 3.5)) * 0.8);
        const e = Math.max(0, Math.min(1, (fbm(x * 0.013, y * 0.013, s0 + 40) - 0.66) * 6));
        c = mix(c, P.earth, e * 0.75);
        const v = 0.93 + n3 * 0.12;
        dd[q] = c[0] * v; dd[q + 1] = c[1] * v; dd[q + 2] = c[2] * v; dd[q + 3] = 255;
      }
    }
    gctx.putImageData(img, 0, 0); g2.putImageData(img2, 0, 0);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = "high"; ctx.drawImage(gcv, 0, 0, cv.width, cv.height); ctx.restore();

    // -- worn paths (low ground)
    for (const pth of S.paths) {
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); pth.pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
      ctx.strokeStyle = "rgba(112,90,58,.35)"; ctx.lineWidth = pth.w + 10; ctx.stroke();
      ctx.strokeStyle = "rgba(128,104,68,.7)"; ctx.lineWidth = pth.w; ctx.stroke();
      ctx.strokeStyle = "rgba(90,70,44,.35)"; ctx.lineWidth = 2; ctx.setLineDash([9, 7]);
      for (const o of [-pth.w * 0.22, pth.w * 0.22]) { ctx.save(); ctx.translate(0, o); ctx.stroke(); ctx.restore(); }
      ctx.setLineDash([]);
    }
    groundDetail(ctx, S, R, 0);

    // -- the lake
    lakePaint(ctx, S, R);

    // -- shadows on the low ground: the plateau's (its foot swept along the light) and the props' and buildings'
    const shc = document.createElement("canvas"); shc.width = cv.width; shc.height = cv.height;
    const sx = shc.getContext("2d"); sx.setTransform(k, 0, 0, k, 0, 0); sx.fillStyle = "#000";
    const dsh = [SHX * Hreal, SHY * Hreal * SIN];
    for (let i = 0; i < S.top.length; i++) {
      const a = S.top[i], b = S.top[(i + 1) % S.top.length], ay = a[1] + Hs, by = b[1] + Hs;
      sx.beginPath(); sx.moveTo(a[0], ay); sx.lineTo(b[0], by); sx.lineTo(b[0] + dsh[0], by + dsh[1]); sx.lineTo(a[0] + dsh[0], ay + dsh[1]); sx.closePath(); sx.fill();
    }
    if (shadowsLow) { sx.setTransform(1, 0, 0, 1, 0, 0); shadowsLow(sx); }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.34; ctx.drawImage(shc, 0, 0); ctx.restore();

    // -- the cliff faces under every south-facing stretch of the rim, the ramp, then the high ground
    cliffPaint(ctx, S, R);
    rampPaint(ctx, S, R);
    ctx.save(); path(ctx, S.top); ctx.clip();
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(gcv2, 0, 0, cv.width, cv.height); ctx.restore();
    groundDetail(ctx, S, R, 1);
    ctx.lineJoin = "round";
    for (const [w, c] of [[7, "rgba(190,170,110,.25)"], [3, "rgba(214,194,134,.5)"]]) { ctx.lineWidth = w; ctx.strokeStyle = c; path(ctx, S.top); ctx.stroke(); }
    ctx.restore();
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, shc.width, shc.height);
    if (shadowsHigh) { shadowsHigh(sx); ctx.save(); path(ctx, S.top); ctx.clip(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.34; ctx.drawImage(shc, 0, 0); ctx.restore(); }
    rimFringe(ctx, S, R);
    return cv;
  }

  function groundDetail(ctx, S, R, lev) {
    const W = S.W, H = S.H, n = Math.round(W * H / 70);
    const blades = lev ? ["rgba(200,180,110,.55)", "rgba(120,104,60,.5)", "rgba(226,206,140,.5)"] : ["rgba(130,160,70,.55)", "rgba(40,66,26,.5)", "rgba(160,180,90,.45)"];
    for (let i = 0; i < n; i++) {
      const x = R() * W, y = R() * H;
      if (inside(S.top, x, y) !== !!lev || inside(S.lake, x, y)) continue;
      if (R() > fbm(x * 0.02, y * 0.02, 70 + lev) * 1.4) continue;
      // a tuft: blades standing up (they show the view's angle)
      const h = 2 + R() * 3.5;
      ctx.strokeStyle = blades[(R() * 3) | 0]; ctx.lineWidth = 0.7; ctx.beginPath();
      for (let b = 0; b < 4; b++) { const ox = (b - 1.5) * 0.9; ctx.moveTo(x + ox, y); ctx.lineTo(x + ox + (b - 1.5) * 0.7, y - h * (0.7 + R() * 0.4)); }
      ctx.stroke();
    }
    for (let i = 0; i < n / 5; i++) {
      const x = R() * W, y = R() * H;
      if (inside(S.top, x, y) !== !!lev || inside(S.lake, x, y)) continue;
      const r = R();
      if (r < 0.3 && fbm(x * 0.01, y * 0.01, 90 + lev) > 0.55) {
        const c = lev ? ["#f2e6b0", "#e8a050", "#c8b0e0"][(R() * 3) | 0] : ["#f4f0e0", "#f0d860", "#b8a0e8", "#e88080"][(R() * 4) | 0];
        for (let j = 0; j < 4; j++) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + (R() - 0.5) * 6, y + (R() - 0.5) * 4, 0.9, 0, TAU); ctx.fill(); }
      } else if (r > 0.7) {
        const s = 1 + R() * 1.8;
        ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x + s * 0.5, y + s * 0.3, s * 1.1, s * 0.6, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = lev ? "#b0a490" : "#8e8a7c"; ctx.beginPath(); ctx.ellipse(x, y - s * 0.3, s, s * 0.7, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.3)"; ctx.beginPath(); ctx.ellipse(x - s * 0.3, y - s * 0.6, s * 0.45, s * 0.28, 0, 0, TAU); ctx.fill();
      }
    }
  }

  function lakePaint(ctx, S, R) {
    const lk = S.lake;
    ctx.save(); path(ctx, lk); ctx.clip();
    const b = bounds(lk), st = 4;
    for (let y = b[1]; y < b[3]; y += st) for (let x = b[0]; x < b[2]; x += st) {
      if (!inside(lk, x + st / 2, y + st / 2) && distTo(lk, x, y) > st * 2) continue;
      const dd = distTo(lk, x + st / 2, y + st / 2), t = Math.min(1, dd / 70), n = fbm(x * 0.02, y * 0.02, 33) * 0.2;
      ctx.fillStyle = css(mix([78, 128, 112], [24, 58, 76], Math.min(1, t + n - 0.1))); ctx.fillRect(x, y, st + 0.6, st + 0.6);
    }
    const g = ctx.createLinearGradient(0, b[1], 0, b[3]); g.addColorStop(0, "rgba(190,220,230,.18)"); g.addColorStop(1, "rgba(0,10,30,.15)");
    ctx.fillStyle = g; ctx.fillRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
    ctx.strokeStyle = "rgba(210,235,240,.18)"; ctx.lineWidth = 1;
    for (let i = 0; i < 70; i++) { const x = b[0] + R() * (b[2] - b[0]), y = b[1] + R() * (b[3] - b[1]), l = 6 + R() * 14; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l, y - l * 0.08); ctx.stroke(); }
    // the bank: along the north shore the land stands a little above the water, its face toward us
    const bankH = 6;
    for (let i = 0; i < lk.length; i++) {
      const a = lk[i], c = lk[(i + 1) % lk.length], ex = c[0] - a[0], ey = c[1] - a[1], l = Math.hypot(ex, ey) || 1;
      if (-ex / l > -0.25) continue;                         // the outward normal (ey, -ex)/l must point north
      const gg = ctx.createLinearGradient(0, Math.min(a[1], c[1]), 0, Math.min(a[1], c[1]) + bankH);
      gg.addColorStop(0, "#7a6040"); gg.addColorStop(0.5, "#54402a"); gg.addColorStop(1, "rgba(40,30,20,0)");
      ctx.fillStyle = gg; ctx.beginPath(); ctx.moveTo(a[0], a[1] - 0.5); ctx.lineTo(c[0], c[1] - 0.5); ctx.lineTo(c[0], c[1] + bankH); ctx.lineTo(a[0], a[1] + bankH); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.lineJoin = "round";
    path(ctx, lk); ctx.strokeStyle = "rgba(96,80,52,.55)"; ctx.lineWidth = 5; ctx.stroke();
    path(ctx, lk); ctx.strokeStyle = "rgba(230,240,235,.45)"; ctx.lineWidth = 1.2; ctx.setLineDash([5, 3, 2, 4]); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < lk.length; i += 2) {
      const [x, y] = lk[i];
      if (R() < 0.45) {
        const n = 3 + (R() * 4 | 0);
        for (let j = 0; j < n; j++) {
          const rx = x + (R() - 0.5) * 8, ry = y + (R() - 0.3) * 5, h = 6 + R() * 8, lean = (R() - 0.5) * 3;
          ctx.strokeStyle = j % 2 ? "#5e7a34" : "#7a9440"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(rx, ry); ctx.quadraticCurveTo(rx + lean * 0.3, ry - h * 0.6, rx + lean, ry - h); ctx.stroke();
          if (R() < 0.3) { ctx.fillStyle = "#6a4a2a"; ctx.beginPath(); ctx.ellipse(rx + lean * 0.8, ry - h * 0.85, 0.9, 2.2, 0, 0, TAU); ctx.fill(); }
        }
      }
    }
    for (let i = 0; i < 40; i++) {
      const p = lk[(R() * lk.length) | 0], x = p[0] + (R() - 0.5) * 60, y = p[1] + (R() - 0.5) * 30;
      if (!inside(lk, x, y) || distTo(lk, x, y) < 6 || distTo(lk, x, y) > 40) continue;
      const r = 2.5 + R() * 2.5, a = R() * TAU;
      ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x + 1, y + 1, r, r * 0.6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = "#4e7a36"; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, a, a + TAU - 0.6); ctx.lineTo(x, y); ctx.fill();
      if (R() < 0.3) { ctx.fillStyle = "#f0d8e8"; ctx.beginPath(); ctx.arc(x, y - 1, 1.1, 0, TAU); ctx.fill(); }
    }
  }

  // the visible cliff faces: for each south-facing piece of the rim, a vertical face Hs map px tall below it
  function faceSegs(S) {
    if (S._segs) return S._segs;
    const segs = [], T = S.top, Hs = S.cliff;
    for (let i = 0; i < T.length; i++) {
      const a = T[i], b = T[(i + 1) % T.length];
      const ex = b[0] - a[0], ey = b[1] - a[1], l = Math.hypot(ex, ey) || 1, nx = ey / l, ny = -ex / l;
      if (ny <= 0.02) continue;
      if (S.ramp && a[0] > S.ramp.x0 + 2 && b[0] < S.ramp.x1 - 2) continue;
      const rn = SV.norm([nx, ny * SIN, 0]), lam = rn[0] * L[0] + rn[1] * L[1];
      segs.push({ a, b, A: [a[0], a[1] + Hs], B: [b[0], b[1] + Hs], lam, nx, ny });
    }
    return (S._segs = segs);
  }
  function cliffPaint(ctx, S, R) {
    const Hs = S.cliff, segs = faceSegs(S);
    const facePath = () => { ctx.beginPath(); for (const s of segs) { ctx.moveTo(s.a[0], s.a[1]); ctx.lineTo(s.b[0], s.b[1]); ctx.lineTo(s.B[0], s.B[1] + 0.5); ctx.lineTo(s.A[0], s.A[1] + 0.5); ctx.closePath(); } };
    for (const s of segs) {                                                           // scree at the foot
      ctx.fillStyle = "rgba(96,82,64,.55)"; ctx.beginPath(); ctx.moveTo(s.A[0], s.A[1] - 1); ctx.lineTo(s.B[0], s.B[1] - 1); ctx.lineTo(s.B[0], s.B[1] + 7); ctx.lineTo(s.A[0], s.A[1] + 7); ctx.closePath(); ctx.fill();
    }
    for (const s of segs) {                                                           // each facet lit by its own direction
      ctx.fillStyle = lit(ROCK, s.lam + 0.12); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(s.a[0], s.a[1]); ctx.lineTo(s.b[0], s.b[1]); ctx.lineTo(s.B[0], s.B[1]); ctx.lineTo(s.A[0], s.A[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.save(); facePath(); ctx.clip();
    for (let j = 2; j < Hs; j += 2) {                                                // strata following the rim
      const tone = vnoise(j * 0.35, 1, 3), dk = j / Hs;
      ctx.strokeStyle = tone > 0.55 ? `rgba(220,200,170,${0.13 + 0.1 * (1 - dk)})` : `rgba(40,30,22,${0.1 + 0.18 * tone})`;
      ctx.lineWidth = 0.8 + tone * 1.6;
      ctx.beginPath();
      segs.forEach((s, i) => { const w = Math.sin(s.a[0] * 0.05 + j) * 1.2 + (vnoise(s.a[0] * 0.08, j, 5) - 0.5) * 2.5; if (i === 0 || segs[i - 1].b !== s.a) ctx.moveTo(s.a[0], s.a[1] + j + w); else ctx.lineTo(s.a[0], s.a[1] + j + w); });
      ctx.stroke();
    }
    for (const s of segs) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      for (let q = 0; q < len; q += 7) {                                             // blocky outcrops
        if (R() > 0.55) continue;
        const t = q / len, x = s.a[0] + (s.b[0] - s.a[0]) * t, y = s.a[1] + (s.b[1] - s.a[1]) * t + 4 + R() * (Hs - 12), w = 5 + R() * 9, h = 3 + R() * 7;
        ctx.fillStyle = `rgba(30,22,16,${0.25 + R() * 0.15})`; ctx.fillRect(x - w / 2 + 1, y + h - 1, w, 1.6);
        ctx.fillStyle = `rgba(255,236,200,${0.12 + R() * 0.12})`; ctx.fillRect(x - w / 2, y, w, 1.2); ctx.fillRect(x - w / 2, y, 1.1, h);
        ctx.fillStyle = `rgba(20,14,10,${0.12 + R() * 0.12})`; ctx.fillRect(x + w / 2 - 1, y, 1.2, h);
      }
      for (let q = 0; q < len; q += 9) {                                             // cracks
        if (R() > 0.4) continue;
        const t = q / len; let x = s.a[0] + (s.b[0] - s.a[0]) * t, y = s.a[1] + (s.b[1] - s.a[1]) * t + R() * 6;
        ctx.strokeStyle = "rgba(25,18,12,.45)"; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(x, y);
        const yl = y + 8 + R() * (Hs - 10); while (y < yl) { y += 3 + R() * 4; x += (R() - 0.5) * 3; ctx.lineTo(x, Math.min(y, yl)); }
        ctx.stroke();
      }
    }
    for (const s of segs) {                                                           // darker toward the foot, lit at the brow
      const g = ctx.createLinearGradient(0, s.a[1], 0, s.A[1]);
      g.addColorStop(0, "rgba(255,240,210,.18)"); g.addColorStop(0.12, "rgba(0,0,0,0)"); g.addColorStop(0.7, "rgba(16,12,20,.08)"); g.addColorStop(1, "rgba(16,12,20,.42)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(s.a[0], s.a[1]); ctx.lineTo(s.b[0], s.b[1]); ctx.lineTo(s.B[0], s.B[1] + 1); ctx.lineTo(s.A[0], s.A[1] + 1); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(30,22,14,.55)"; ctx.lineWidth = 1.6; ctx.beginPath();
    segs.forEach((s, i) => { if (i === 0 || segs[i - 1].b !== s.a) ctx.moveTo(s.A[0], s.A[1]); ctx.lineTo(s.B[0], s.B[1]); }); ctx.stroke();
    for (const s of segs) {                                                           // boulders fallen at the foot
      if (R() > 0.45) continue;
      const t = R(), x = s.A[0] + (s.B[0] - s.A[0]) * t, y = s.A[1] + (s.B[1] - s.A[1]) * t + 1 + R() * 5;
      const p = new Pen(ctx, 1, x, y, "lit"); p.sort = false;
      const r = 1.8 + R() * 3.2;
      p.ell(0, 0, r * 0.5, r * 1.2, r, r * 0.8, ROCK, { lw: 0.6 });
    }
  }
  // the ramp: a slope from the rim down to the low ground between kerbs of rough stone, with cart ruts
  function rampPaint(ctx, S, R) {
    const r = S.ramp; if (!r) return;
    const yTop = (x) => { let best = null; for (let i = 0; i < S.top.length; i++) { const a = S.top[i], b = S.top[(i + 1) % S.top.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) { const y = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); if (y > 150 && (best == null || y > best)) best = y; } } return best; };
    const tl = [r.x0, yTop(r.x0) - 3], tr = [r.x1, yTop(r.x1) - 3], bl = [r.x0 - r.flare, r.yb], br = [r.x1 + r.flare, r.yb];
    r.quad = [tl, tr, br, bl];
    const g = ctx.createLinearGradient(0, tl[1], 0, bl[1]);
    g.addColorStop(0, "#a08660"); g.addColorStop(0.5, "#8c7252"); g.addColorStop(1, "#7e6848");
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(...tl); ctx.lineTo(...tr); ctx.lineTo(...br); ctx.lineTo(...bl); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    for (let i = 1; i < 12; i++) {                                                     // packed-earth steps read the slope
      const t = i / 12, y = tl[1] + (bl[1] - tl[1]) * t, xl = tl[0] + (bl[0] - tl[0]) * t, xr = tr[0] + (br[0] - tr[0]) * t;
      ctx.strokeStyle = `rgba(50,36,22,${0.18 + 0.12 * (i % 2)})`; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(xl, y); ctx.lineTo(xr, y); ctx.stroke();
      ctx.strokeStyle = "rgba(230,210,170,.14)"; ctx.beginPath(); ctx.moveTo(xl, y - 1.3); ctx.lineTo(xr, y - 1.3); ctx.stroke();
    }
    for (const f of [0.33, 0.67]) {
      ctx.strokeStyle = "rgba(60,44,26,.35)"; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(tl[0] + (tr[0] - tl[0]) * f, tl[1]); ctx.lineTo(bl[0] + (br[0] - bl[0]) * f, bl[1]); ctx.stroke();
    }
    const g2 = ctx.createLinearGradient(0, tl[1], 0, bl[1]); g2.addColorStop(0, "rgba(255,236,190,.22)"); g2.addColorStop(0.2, "rgba(0,0,0,0)"); g2.addColorStop(1, "rgba(20,14,10,.2)");
    ctx.fillStyle = g2; ctx.fillRect(bl[0], tl[1], br[0] - bl[0], bl[1] - tl[1]);
    ctx.restore();
    for (const [a, b] of [[tl, bl], [tr, br]]) {                                      // kerbs, bigger where the cut is deeper
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, s = 4.5 - t * 2.4 + R();
        const p = new Pen(ctx, 1, x, y + 2, "lit"); p.sort = false;
        p.ell(0, 0, s * 0.6, s * 1.1, s * 0.9, s * 0.9, i % 3 ? ROCK : [150, 134, 112], { lw: 0.6 });
      }
    }
  }
  function rimFringe(ctx, S, R) {                                                      // grass hanging over the rim
    for (const s of faceSegs(S)) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      for (let q = 0; q < len; q += 2.2) {
        const t = q / len, x = s.a[0] + (s.b[0] - s.a[0]) * t, y = s.a[1] + (s.b[1] - s.a[1]) * t, h = 1.5 + R() * 3.5;
        ctx.strokeStyle = R() < 0.5 ? "rgba(150,140,70,.85)" : "rgba(110,110,50,.85)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, y - 1); ctx.lineTo(x + (R() - 0.5) * 2, y + h); ctx.stroke();
      }
    }
  }

  // ---------------------------------------------------------------- props (3D, sorted with units)
  // a ball of leaves: a shaded sphere broken into dabs of leaf lit by where they sit on it
  function foliage(p, x, y, z, r, pal, seed) {
    if (p.shadow) { p.ball(x, y, z, r * 0.95, "#000"); return; }
    p.at(x, y, z, (ctx) => {
      const R = rng(seed);
      const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.05);
      g.addColorStop(0, pal[3]); g.addColorStop(0.5, pal[1]); g.addColorStop(1, pal[0]);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
      const dabs = [];
      for (let i = 0; i < r * 5; i++) {
        const u = R() * 2 - 1, a = R() * TAU, sq = Math.sqrt(1 - u * u), n = [sq * Math.cos(a), sq * Math.sin(a), u];
        const dv = n[1] * COS + n[2] * SIN; if (dv < -0.1) continue;
        dabs.push([dv, n[0] * r, (n[1] * SIN - n[2] * COS) * r, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]]);
      }
      dabs.sort((a, b) => a[0] - b[0]);
      for (const [, sx, sy, lam] of dabs) {
        const c = lam > 0.55 ? pal[4] : lam > 0.25 ? pal[3] : lam > -0.1 ? pal[2] : pal[1], s = r * (0.16 + R() * 0.1);
        ctx.fillStyle = "rgba(10,20,6,.35)"; ctx.beginPath(); ctx.ellipse(sx + s * 0.25, sy + s * 0.35, s, s * 0.7, R() * 3, 0, TAU); ctx.fill();
        ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(sx, sy, s, s * 0.72, R() * 3, 0, TAU); ctx.fill();
      }
    });
  }
  const LEAF = [["#1e3214", "#2e4a1c", "#3e6224", "#5a8030", "#7ea040"], ["#24361a", "#34502a", "#466a32", "#62883c", "#88a84c"],
    ["#2a2a14", "#46401c", "#6a5a26", "#94782e", "#c09a3c"]];
  function tree(p, seed, sc, pal) {
    const R = rng(seed); sc = sc || 1;
    p.cap(0, 0, 0, 0.6, 0.4, 22 * sc, 3.2 * sc, "#5a4030", { r1: 2.0 * sc });
    for (const sd of [-1, 1]) p.cap(0, 0, 1.2, sd * 5 * sc, 1.5, -0.3, 1.4 * sc, "#4a3424", { r1: 0.5 });
    const blobs = [];
    for (let i = 0; i < 7; i++) {
      const a = R() * TAU, d = (i === 0 ? 0 : 6 + R() * 6) * sc;
      blobs.push([Math.cos(a) * d, Math.sin(a) * d * 0.8, (26 + R() * 10 + (i === 0 ? 6 : 0)) * sc, (8 + R() * 4) * sc]);
    }
    for (const [x, y, z, r] of blobs) foliage(p, x, y, z, r, pal || LEAF[seed % 2], seed * 13 + (x * 7 | 0));
  }
  function pine(p, seed, sc) {
    sc = sc || 1;
    p.cap(0, 0, 0, 0, 0, 10 * sc, 2.2 * sc, "#4a3424", { r1: 1.6 * sc });
    for (let i = 0; i < 4; i++) p.cone(0, 0, (7 + i * 8) * sc, (22 + i * 8) * sc, (12 - i * 2.4) * sc, ["#2c4a2a", "#335230", "#3a5a36", "#426440"][i], { ol: "rgba(16,30,14,.8)" });
  }
  function rock(p, seed, sc) {
    const R = rng(seed); sc = sc || 1;
    const n = 2 + (R() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const r = (i === 0 ? 9 : 4 + R() * 4) * sc, a = R() * TAU, d = i === 0 ? 0 : 8 * sc;
      p.ell(Math.cos(a) * d, Math.sin(a) * d * 0.7, r * 0.45, r * 1.1, r * 0.9, r * 0.75, i % 2 ? "#8a8070" : "#9a9080", { lw: 0.8 });
      if (i === 0) p.ell(-r * 0.2, -r * 0.1, r * 0.95, r * 0.6, r * 0.5, r * 0.2, "#5e7a34", { db: 1, a: 0.85 });
    }
  }
  function bush(p, seed, sc, pal) {
    const R = rng(seed); sc = sc || 1;
    for (let i = 0; i < 4; i++) foliage(p, (R() - 0.5) * 10 * sc, (R() - 0.5) * 6 * sc, (4 + R() * 3) * sc, (4 + R() * 2.5) * sc, pal || LEAF[1], seed + i * 5);
  }

  return { prepare, paint, level, inside, distTo, faceSegs, foliage, tree, pine, rock, bush, LEAF, path, bounds };
})();
