// How much the 3D picture shimmers and how grainy it is, measured: a real game (dev/play.js, a development game) is
// held still (the page's own drawing loop stopped, the game paused) and its frames are drawn one by one under our
// control, then read back and compared.
//
// Per scene (a base, a wood, cliffs and a ramp, water, a fight) and per quality tier:
// * pan: the picture slid by 1/16 of a pixel a frame (the camera's projection offset, time stopped: a slow scroll).
//     pan   the mean temporal second difference |f(t+1) - 2 f(t) + f(t-1)| / 2 per pixel over 32 frames: content
//           sliding smoothly (as the supersampled picture does) changes each pixel steadily, while an aliased edge, a
//           sparkling texel or a rail thinner than a pixel jumps as it crosses a sample. This is crawl and shimmer
//           while the camera scrolls; blur does not lower it below the ideal, and it counts the temporal pass's own
//           residual wobble.
//   The first frame of the run against a supersampled reference of it (the mean of 16 frames on a 4 x 4 grid of
//   sub-pixel offsets inside the pixel, each multisampled as the tier draws it, no temporal pass: 16 to 64 samples):
//     err   the mean |frame - reference|: how far the frame is from the ideal picture (aliasing, noise, grain, blur)
//     hf    high-frequency energy (|Laplacian|) of the frame over that of the reference: above 1, the frame has
//           detail the ideal picture does not (grain, sparkle, stair-steps); below 1, it is blurrier
//     acut  edge acutance: the gradient on the reference's strongest edges, frame over reference (1 is as sharp as
//           the ideal picture; well below 1 is blur)
//   And the same view held still for a second (the temporal pass converged), against the same reference: still
//   err / hf / acut (without the temporal pass it is the first frame again).
// * time: the camera still, time running at 60 frames a second for 24 frames. flick is the mean of the temporal
//   second difference (as pan), which smooth motion (a walk, a sway) keeps small and frame-to-frame flicker makes
//   large; d1 the mean |f(t+1) - f(t)| (all change, real motion included).
// * frozen: the same frame drawn 6 times with nothing changed: anything above 0 is noise made fresh every frame.
// Numbers are in 8-bit luma levels (0..255, of the picture as shown, after tone mapping), per class of thing under
// the pixel and over the whole frame. Classes come from masks: each class hidden in turn (shadow map, occlusion and
// bloom held), the pixels that change are that class's.
//
//   node dev/shimmer3d.js --base http://127.0.0.1:8359/ --port 9550 [--map CF] [--faction concord|court]
//        [--size 1920x1080] [--scenes base,wood,cliff,water,fight] [--tiers high,medium,low] [--night 1]
//        [--out dir] [--tag name] [--pics 1] [--variant name=js;name2=js2] [--campitch deg] [--camyaw deg]
//   --variant: a named change made in the page before measuring (a switch to test a cause), each measured after the
//   plain run, e.g. --variant "noao=V3.S.stage.ao.enabled=false"
//   --pics 1: writes per scene and tier the frame, its reference, and heat maps (pan instability, time flicker, error),
//   all at the same fixed scale so runs compare; the table goes to <out>/<tag>.json and is printed.
//   --film scene [--speed 0.5] [--frames 180] [--crop x,y,w,h] [--dx --dy] [--ffmpeg path]: no measuring; frames of
//   a slow real scroll (map pixels a frame, the clock running) as PNGs, or with --ffmpeg a lossless film, for
//   side-by-side films.
// The game is staged with a fight in view (each side's kinds in blocks) so units and effects are in the pictures;
// the fog of war is off while measuring (a smooth grade, it changes nothing here and would hide half a scene).
"use strict";
const fs = require("fs"), path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
const o = {};
{ const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1] !== undefined && !a[i + 1].startsWith("--") ? a[++i] : "1"; }
const OUT = o.out || "/tmp/shimmer3d", TAG = o.tag || "run";
fs.mkdirSync(OUT, { recursive: true });

// ---- the page's side, installed once (window.SH)
function PAGE() {
  if (window.SH) return 1;
  const S = V3.S, st = S.stage, R = st.renderer, gl = R.getContext(), cam = S.cam, THREE = st.THREE;
  const SH = window.SH = { t: performance.now(), jit: [0, 0] };
  // stop the page's own drawing loop: from now on a frame is drawn only when SH.draw() asks
  const raf0 = window._raf0 || (window._raf0 = window.requestAnimationFrame); SH.raf0 = raf0; window.requestAnimationFrame = () => 0;
  // (a quality chosen in play changes the battle's profile on the page's next animation frames, behind a veil
  // (index.js setQuality), and those frames are held here: the profile is changed at once instead, as setQuality
  // does; its programs compile on the first frame drawn. Builds without profiles: setQuality as before)
  SH.quality = (q) => {
    const s = V3.S, st = s.stage;
    if (!st.fixProfile) { V3.setQuality(q); return; }
    s.quality = q; s.probe = null;
    if (st.profile && st.profile.name === q) st.setTier(q);
    else { s.reprofile = true; st.fixProfile(q); s.reprofile = false; st.detailTier = st.tierName; }
    s.W = 0;
    const v = document.getElementById('v3d-applying'); if (v) v.remove();
  };
  // the projection offset by a fraction of a pixel after the camera has been placed (a sub-pixel pan in screen space)
  const upd = cam._upd0 || (cam._upd0 = cam.update);   // (installed again: the camera's own, not our wrapper)
  cam.update = function (...a) { upd.apply(this, a); const j = SH.jit; if (j[0] || j[1]) { const c = cam.camera, v = c.view, k = innerWidth / gl.drawingBufferWidth; c.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX + j[0] * k, v.offsetY + j[1] * k, v.width, v.height); c.updateMatrixWorld(); } };
  const W = () => gl.drawingBufferWidth, H = () => gl.drawingBufferHeight;
  let buf = null;
  // draw one frame at the clock SH.t (dt: how far time moved), read it back: luma (Float32) and, if asked, RGB
  SH.draw = (dt = 0, rgb = null) => {
    V3.frame(SH.t, dt);
    const w = W(), h = H(), n = w * h;
    if (!buf || buf.length !== n * 4) buf = new Uint8Array(n * 4);
    R.setRenderTarget(null); R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);   // (three.js leaves its last resolve's framebuffer bound for reading)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const L = new Float32Array(n);
    // (rows come bottom-up: flipped here, so index y * w + x is the screen's)
    for (let y = 0; y < h; y++) { const r = (h - 1 - y) * w * 4, o = y * w; for (let x = 0; x < w; x++) { const i = r + x * 4; L[o + x] = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]; } }
    if (rgb) for (let y = 0; y < h; y++) { const r = (h - 1 - y) * w * 4, o = y * w * 4; for (let x = 0; x < w * 4; x++) rgb[o + x] += buf[r + x]; }
    return L;
  };
  // ---- classes: each class hidden in turn, with the shadow map, occlusion and bloom held still
  const isBld = (k) => !!(GAME_DATA.buildings && GAME_DATA.buildings[k]);
  SH.classes = () => {
    const C = {}, add = (k, o) => (C[k] || (C[k] = [])).push(o);
    const act = st.scene.getObjectByName('actors'), scen = st.scene.getObjectByName('scenery'), ter = st.scene.getObjectByName('terrain'), fx = st.scene.getObjectByName('fx');
    if (act) for (const g of act.children) { const kind = g.name.split('/')[0]; for (const m of g.children) add((isBld(kind) ? 'bld' : 'unit') + (/cutout/.test(m.name) ? 'Cut' : ''), m); }
    if (scen) scen.traverse((m) => { if (!m.isMesh || !m.visible && !m.parent.visible) return; const n = m.name || '';
      add(/^merged:(leaf|bleaf)/.test(n) ? 'leaf' : /^merged:gc/.test(n) ? 'grass' : /^merged:(bark|ubark|endgrain)/.test(n) ? 'bark' : /resources/.test(m.parent.name) ? 'rocks' : 'prop', m); });
    if (ter) for (const m of ter.children) { if (m.isMesh) add(m.material && m.material.transparent ? 'water' : 'ground', m); else if (m.isGroup) add('bridge', m); }
    if (fx) add('fx', fx);
    return C;
  };
  SH.classMap = () => {
    const C = SH.classes(), names = Object.keys(C), w = W(), h = H(), n = w * h;
    const sm = R.shadowMap, smr = sm.render; const aoOn = st.ao.enabled, bl = st.bloom, blOn = bl && bl.enabled;
    st.ao.enabled = false; if (bl) bl.enabled = false;
    const tw = !!(st.taa && st.setTAA); if (tw) st.setTAA(false);     // (each frame of the temporal pass differs)
    const full = SH.draw(0); sm.render = () => {};
    const cls = new Uint8Array(n);     // 0: none; else 1 + index in names, the nearest class (the first found that changes the pixel, in order below)
    const order = ['unitCut', 'unit', 'fx', 'bldCut', 'bld', 'leaf', 'bark', 'grass', 'rocks', 'prop', 'bridge', 'water', 'ground'].filter((k) => C[k]);
    // (from the farthest back to the front: a nearer class written later wins the pixel)
    for (const k of order.slice().reverse()) {
      // (hidden through their materials: actors.js and scenery.js set their meshes' visibility every frame)
      const mats = new Set(); for (const o of C[k]) o.traverse((m) => { if (m.material) for (const x of [].concat(m.material)) mats.add(x); });
      const saved = [...mats].map((m) => [m, m.colorWrite, m.depthWrite]); for (const m of mats) { m.colorWrite = false; m.depthWrite = false; }
      const L = SH.draw(0); for (const [m, c, d] of saved) { m.colorWrite = c; m.depthWrite = d; }
      const id = names.indexOf(k) + 1;
      for (let i = 0; i < n; i++) if (Math.abs(L[i] - full[i]) > 3) cls[i] = id;
    }
    sm.render = smr; st.ao.enabled = aoOn; if (bl) bl.enabled = blOn; if (tw) st.setTAA(true);
    SH.cls = cls; SH.clsNames = names;
    const share = {}; const cnt = new Float64Array(names.length + 1); for (let i = 0; i < n; i++) cnt[cls[i]]++;
    names.forEach((k, i) => { share[k] = +(cnt[i + 1] / n).toFixed(4); });
    return share;
  };
  // ---- the measures
  const lap = (L, w, h, out) => { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; out[i] = Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w]); } return out; };
  const grad = (L, w, h, out) => { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; out[i] = Math.hypot(L[i + 1] - L[i - 1], L[i + w] - L[i - w]) * 0.5; } return out; };
  // per class (and 'all'): the mean of each named per-pixel map
  const perClass = (maps) => {
    const w = W(), h = H(), n = w * h, names = SH.clsNames || [], K = names.length + 1, res = {};
    const sums = {}, cnt = new Float64Array(K + 1);
    for (const m in maps) sums[m] = new Float64Array(K + 1);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, c = SH.cls ? SH.cls[i] : 0; cnt[c]++; cnt[K]++; for (const m in maps) { const v = maps[m][i]; sums[m][c] += v; sums[m][K] += v; } }
    const row = (c) => { const r = { px: +(cnt[c] / ((w - 4) * (h - 4))).toFixed(4) }; for (const m in maps) r[m] = cnt[c] ? +(sums[m][c] / cnt[c]).toFixed(3) : 0; return r; };
    res.all = row(K); names.forEach((k, i) => { if (cnt[i + 1] > 2000) res[k] = row(i + 1); });
    return res;
  };
  SH.maps = {};
  // pan: the picture slid diagonally by 1/16 of a pixel a frame (the camera's projection offset; time stopped) over
  // a 48-frame run-up and 32 measured frames (two pixels). flick: the mean |f(t+1) - 2 f(t) + f(t-1)| / 2 of each
  // pixel over the run: content that slides smoothly (as the supersampled picture does) changes each pixel steadily,
  // while an aliased edge, a sparkling texel or a sub-pixel rail jumps as it crosses a sample. Then the first measured
  // frame against its reference (the mean of 16 frames on the 4 x 4 grid of offsets inside the pixel, each drawn as
  // the tier draws it, without the temporal pass): err, hf, acut (see the top of the file).
  SH.pan = (N = 32) => {
    const w = W(), h = H(), n = w * h, flick = new Float32Array(n), R0 = new Float32Array(n);
    const rgbF = new Float32Array(n * 4), rgbR = new Float32Array(n * 4);
    let a = null, b = null, F0 = null;
    for (let t = -48; t <= N; t++) {
      SH.jit = [t / 16, t / 16];
      if (t < -1) { V3.frame(SH.t, 0); continue; }
      const c = SH.draw(0, t === 0 ? rgbF : null);
      if (t === 0) F0 = c;
      if (a) for (let i = 0; i < n; i++) flick[i] += Math.abs(c[i] - 2 * b[i] + a[i]) / 2 / N;
      a = b; b = c;
    }
    // and the same view held still for a second (the temporal pass converged): F1, against the same reference
    SH.jit = [0, 0]; for (let k = 0; k < 60; k++) V3.frame(SH.t, 0);
    const F1 = SH.draw(0);
    const temporal = !!(st.taa && st.setTAA); if (temporal) st.setTAA(false);
    for (let m = 0; m < 4; m++) for (let q = 0; q < 4; q++) {
      SH.jit = [m / 4 - 3 / 8, q / 4 - 3 / 8];
      const L = SH.draw(0, rgbR); for (let i = 0; i < n; i++) R0[i] += L[i] / 16;
    }
    SH.jit = [0, 0]; if (temporal) st.setTAA(true);
    const err = new Float32Array(n); for (let i = 0; i < n; i++) err[i] = Math.abs(F0[i] - R0[i]);
    const lF = lap(F0, w, h, new Float32Array(n)), lR = lap(R0, w, h, new Float32Array(n));
    const gF = grad(F0, w, h, new Float32Array(n)), gR = grad(R0, w, h, new Float32Array(n));
    // the reference's strongest edges: the top 3% of its gradient
    const sorted = gR.slice().sort(); const thr = sorted[Math.floor(n * 0.97)];
    const eF = new Float32Array(n), eR = new Float32Array(n), eM = new Float32Array(n);
    for (let i = 0; i < n; i++) if (gR[i] >= thr && thr > 0) { eF[i] = gF[i]; eR[i] = gR[i]; eM[i] = 1; }
    const pc = perClass({ flick, err, lF, lR, eF, eR, eM });
    for (const k in pc) { const r = pc[k]; r.hf = r.lR ? +(r.lF / r.lR).toFixed(3) : 0; r.acut = r.eR ? +(r.eF / r.eR).toFixed(3) : 0; delete r.lF; delete r.lR; delete r.eF; delete r.eR; delete r.eM; }
    const errS = new Float32Array(n); for (let i = 0; i < n; i++) errS[i] = Math.abs(F1[i] - R0[i]);
    const lS = lap(F1, w, h, new Float32Array(n)), gS = grad(F1, w, h, new Float32Array(n)), eS = new Float32Array(n);
    for (let i = 0; i < n; i++) if (eM[i]) eS[i] = gS[i];
    const ps = perClass({ flick: errS, err: errS, lF: lS, lR, eF: eS, eR, eM });
    // (still: err, hf and acut of the held view)
    for (const k in pc) if (ps[k]) { const r = ps[k]; pc[k].serr = +r.err.toFixed(3); pc[k].shf = r.lR ? +(r.lF / r.lR).toFixed(3) : 0; pc[k].sacut = r.eR ? +(r.eF / r.eR).toFixed(3) : 0; }
    SH.maps.pan = flick; SH.maps.err = err;
    SH.rgbF = rgbF; for (let i = 0; i < n * 4; i++) rgbR[i] /= 16; SH.rgbR = rgbR;
    return pc;
  };
  // time: the camera still, the clock running at 60 frames a second
  SH.time = (N = 24) => {
    const w = W(), h = H(), n = w * h, flick = new Float32Array(n), d1 = new Float32Array(n);
    // (three seconds of the clock first, as in play: the first second or two after the paused clock starts again
    // flickered at cliff and rock edges under the temporal pass, and never again)
    for (let k = 0; k < 180; k++) { SH.t += 1000 / 60; V3.frame(SH.t, 1 / 60); }
    let a = SH.draw(1 / 60); SH.t += 1000 / 60; let b = SH.draw(1 / 60);
    for (let k = 0; k < N; k++) {
      SH.t += 1000 / 60; const c = SH.draw(1 / 60);
      for (let i = 0; i < n; i++) { flick[i] += Math.abs(c[i] - 2 * b[i] + a[i]) / 2 / N; d1[i] += Math.abs(c[i] - b[i]) / N; }
      a = b; b = c;
    }
    SH.maps.flick = flick;
    return perClass({ flick, d1 });
  };
  SH.frozen = (N = 6) => {
    const n = W() * H(), d = new Float32Array(n);
    for (let k = 0; k < 60; k++) V3.frame(SH.t, 0);
    let a = SH.draw(0);
    for (let k = 0; k < N; k++) { const b = SH.draw(0); for (let i = 0; i < n; i++) d[i] += Math.abs(b[i] - a[i]) / N; a = b; }
    SH.maps.frozen = d; return perClass({ d });
  };
  // ---- pictures: a heat map (0..max luma levels, black-red-yellow-white) over the frame in dim grey
  const toPng = (fill) => { const w = W(), h = H(), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); fill(im.data); x.putImageData(im, 0, 0); return c.toDataURL('image/png'); };
  SH.heat = (name, max) => {
    const M = SH.maps[name], F = SH.rgbF;
    return toPng((d) => { for (let i = 0, n = M.length; i < n; i++) {
      const v = Math.min(1, M[i] / max), g = (0.2126 * F[i * 4] + 0.7152 * F[i * 4 + 1] + 0.0722 * F[i * 4 + 2]) * 0.3;
      const r = Math.min(1, v * 3), gg = Math.min(1, Math.max(0, v * 3 - 1)), bb = Math.min(1, Math.max(0, v * 3 - 2)), al = Math.min(1, v * 4);
      d[i * 4] = g * (1 - al) + 255 * r * al; d[i * 4 + 1] = g * (1 - al) + 255 * gg * al; d[i * 4 + 2] = g * (1 - al) + 255 * bb * al; d[i * 4 + 3] = 255; } });
  };
  SH.rgbPng = (which) => { const F = which === 'ref' ? SH.rgbR : SH.rgbF; return toPng((d) => { for (let i = 0; i < F.length; i++) d[i] = (i & 3) === 3 ? 255 : F[i]; }); };
  SH.clsPng = () => { const pal = [[0, 0, 0], [230, 60, 60], [60, 200, 90], [70, 110, 230], [230, 200, 60], [200, 80, 220], [60, 210, 220], [240, 140, 40], [150, 150, 150], [120, 70, 30], [255, 255, 255], [90, 160, 60], [40, 60, 140], [180, 120, 200], [100, 100, 40]];
    return toPng((d) => { for (let i = 0; i < SH.cls.length; i++) { const p = pal[SH.cls[i] % pal.length]; d[i * 4] = p[0]; d[i * 4 + 1] = p[1]; d[i * 4 + 2] = p[2]; d[i * 4 + 3] = 255; } }); };
  // ---- scenes: where to look
  SH.find = (what) => {
    const T = 32, w = G.w, h = G.h, ter = G.terrain;
    const mine = [...G.ents.values()].filter((e) => e.isBld && e.owner === G.me);
    const hall = mine.sort((a, b) => (b.w || 0) - (a.w || 0))[0];
    if (what === 'base' || what === 'fight') return hall ? [hall.x, hall.y + (what === 'fight' ? 0 : 2 * T)] : [w * T / 2, h * T / 2];
    const score = { wood: (c) => (c === 5 ? 1 : 0), cliff: (c) => (c === 3 ? 1 : c === 4 ? 4 : 0), water: (c) => (c === 2 ? 1 : c === 6 ? 3 : 0) }[what];
    let best = null, bs = -1;
    for (let cy = 9; cy < h - 9; cy += 3) for (let cx = 15; cx < w - 15; cx += 3) {
      let s = 0; for (let y = cy - 8; y < cy + 8; y += 2) for (let x = cx - 14; x < cx + 14; x += 2) s += score(ter[y * w + x]);
      // (mixed: a scene all of one thing says little; a wood with some ground, water with its banks)
      const frac = s / (8 * 14); const v = what === 'wood' ? frac * (1 - frac * 0.6) : s;
      const dist = hall ? Math.hypot(cx * T - hall.x, cy * T - hall.y) / T : 0;
      const sc = v - dist * 0.002;
      if (sc > bs) { bs = sc; best = [cx * T, cy * T]; }
    }
    return best;
  };
  // the fog of war off (so every scene is lit as if seen; the tool's --fog 1 keeps it)
  SH.fog = (on) => st.setFog(on ? S.fog.tex : null, G.w, G.h, G.blind);
  // a film frame: the camera moved by (dx, dy) map pixels from where SH.look put it (a real scroll, not an offset),
  // time run on by one 60th of a second, the frame drawn and the crop returned as a PNG
  SH.filmFrame = (dx, dy, crop) => {
    G.cam.x = SH.at0[0] + dx; G.cam.y = SH.at0[1] + dy; SH.t += 1000 / 60;
    V3.frame(SH.t, 1 / 60);
    const [x0, y0, cw, ch] = crop, w = W(), h = H(), px = new Uint8Array(cw * ch * 4);
    R.setRenderTarget(null); R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(x0, h - y0 - ch, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d'), im = x.createImageData(cw, ch);
    for (let y = 0; y < ch; y++) im.data.set(px.subarray((ch - 1 - y) * cw * 4, (ch - y) * cw * 4), y * cw * 4);
    for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255;
    x.putImageData(im, 0, 0); return c.toDataURL('image/png');
  };
  SH.look = (x, y) => { centerOn(x, y); G.cam.x = Math.round(G.cam.x); G.cam.y = Math.round(G.cam.y); SH.at0 = [G.cam.x, G.cam.y]; };
  return 1;
}

(async () => {
  const [w, h] = (o.size || "1920x1080").split("x").map(Number);
  const b = await startGame({ base: o.base || "http://localhost:8000/", query: "?view=3d" + (o.campitch ? "&campitch=" + o.campitch : "") + (o.camyaw ? "&camyaw=" + o.camyaw : ""), map: o.map || "CF", ais: 1,
    faction: o.faction || "concord", dev: true, size: w + "x" + h, port: +(o.port || 9550) });
  const ev = async (js) => { const r = await b.eval(`(() => { const r = (() => { ${js} })(); return JSON.stringify(r === undefined ? null : r); })()`); return JSON.parse(r); };
  const png = async (js, file) => { const d = await b.eval(js); fs.writeFileSync(file, Buffer.from(d.slice(d.indexOf(",") + 1), "base64")); };
  const result = { opts: o, gpu: null, scenes: {} };
  try {
    for (let i = 0, ok = 0; i < 900 && ok < 4; i++) { ok = (await b.eval("!!(G && G.tick > 30 && window.V3 && V3.S && V3.S.actors)")) ? ok + 1 : 0; await b.wait(500); }
    result.gpu = await ev(`const gl = V3.S.stage.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);`);
    if (o.night === "1") await ev(`for (let i = 0; i < 4 && OV.tod !== 'night'; i++) OV.cycleTod(); return OV.tod;`);
    const scenes = (o.scenes || "base,wood,cliff,water,fight").split(",");
    // the fight: two mixed armies of 50 set down in front of our base (and every kind loaded first)
    if (scenes.includes("fight")) {
      const ARMY = { concord: ["rifleman", "rifleman", "flamer", "rocketeer", "surgeon", "sniper", "spider", "walker", "ironclad", "mortar", "gyro"],
        court: ["archer", "archer", "sentinel", "oracle", "stormcaller", "wolf", "boar", "spitter", "behemoth", "roc", "swarm"] };
      const all = [...new Set([].concat(...Object.values(ARMY)))];
      await b.eval(`(V3.S.actors.preload(${JSON.stringify(all)}), 1)`);
      for (let i = 0; i < 360; i++) { if (await b.eval(`${JSON.stringify(all)}.every((k) => V3.S.actors.kinds.has(k))`)) break; await b.wait(500); }
      await ev(`const T = 32, hall = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld), cx = hall.x, cy = hall.y + 12 * T, army = ${JSON.stringify(ARMY)};
        window.FIGHT = [cx, cy];
        const side = (fac, owner, sx) => army[fac].forEach((k, j) => cmd({ c: 'dev', spawn: k, n: 5, owner, x: cx + sx * T * (2 + 3 * (j % 2)), y: cy + T * 3 * (Math.floor(j / 2) - 2.5) }));
        side(${JSON.stringify(o.faction === "court" ? "court" : "concord")}, G.me, -1); side(${JSON.stringify(o.faction === "court" ? "concord" : "court")}, 1 - G.me, 1); return 1;`);
      await b.wait(2500);
    }
    // models for every kind on the map in, then the game paused (positions held), the page's loop stopped
    for (let i = 0; i < 240; i++) { if (await b.eval(`!!(V3.S && V3.S.load.done && !(V3.S.actors.waiting && V3.S.actors.waiting().size))`)) break; await b.wait(500); }
    await b.eval(`(send({ t: "pause" }), 1)`); await b.wait(800);
    await b.eval(`(${PAGE.toString()})()`);
    if (o.fog !== "1") await b.eval(`(SH.fog(false), 1)`);
    // --film scene: frames of a slow scroll (--speed map px a frame, --frames, --crop x,y,w,h in drawn pixels) as
    // PNGs in <out>/<tag>-<scene>-<tier>/, for side-by-side films; no measuring
    if (o.film) {
      const at = o.film === "fight" ? await ev(`return FIGHT;`) : await ev(`return SH.find(${JSON.stringify(o.film)});`);
      const tier = (o.tiers || "high").split(",")[0], sp = +(o.speed || 0.5), nF = +(o.frames || 180), crop = (o.crop || `0,0,${w},${h}`).split(",").map(Number);
      const dir = path.join(OUT, `${TAG}-${o.film}-${tier}`); fs.mkdirSync(dir, { recursive: true });
      await ev(`SH.quality(${JSON.stringify(tier)}); SH.look(${at[0]} + ${+(o.dx || 0)}, ${at[1]} + ${+(o.dy || 0)}); return 1;`);
      await ev(`for (let i = 0; i < 60; i++) { SH.t += 16; V3.frame(SH.t, 1 / 60); } return 1;`); await b.wait(1500);
      await ev(`for (let i = 0; i < 60; i++) { SH.t += 1000 / 60; V3.frame(SH.t, 1 / 60); } return 1;`);
      // (--ffmpeg path: the frames go straight into a lossless film, <dir>.mkv, instead of a folder of PNGs)
      const enc = o.ffmpeg ? require("child_process").spawn(o.ffmpeg, ["-y", "-loglevel", "error", "-framerate", "60", "-f", "image2pipe", "-c:v", "png", "-i", "-", "-c:v", "libx264", "-qp", "0", "-pix_fmt", "yuv444p", dir + ".mkv"], { stdio: ["pipe", "inherit", "inherit"] }) : null;
      for (let f = 0; f < nF; f++) {
        const js = `SH.filmFrame(${f * sp}, ${f * sp * +(o.vy || 0)}, ${JSON.stringify(crop)})`;
        if (enc) { const d = await b.eval(js); const buf = Buffer.from(d.slice(d.indexOf(",") + 1), "base64"); if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once("drain", r)); }
        else await png(js, path.join(dir, String(f).padStart(4, "0") + ".png"));
      }
      if (enc) { enc.stdin.end(); await new Promise((r) => enc.on("close", r)); fs.rmdirSync(dir); }
      console.log("film: " + (enc ? dir + ".mkv" : dir));
      return;
    }
    const tiers = (o.tiers || "high").split(",");
    const variants = [["plain", ""]].concat((o.variant || "").split(";").filter(Boolean).map((s) => [s.slice(0, s.indexOf("=")), s.slice(s.indexOf("=") + 1)]));
    for (const sc of scenes) {
      const at = sc === "fight" ? await ev(`return FIGHT;`) : await ev(`return SH.find(${JSON.stringify(sc)});`);
      if (!at) { console.log(sc + ": not on this map"); continue; }
      for (const tier of tiers) {
        await ev(`SH.quality(${JSON.stringify(tier)}); SH.look(${at[0]}, ${at[1]}); return 1;`);
        // (a few frames for the tier's targets, the LOD choices and the fog's easing to settle; the props stream in)
        await ev(`for (let i = 0; i < 40; i++) { SH.t += 16; V3.frame(SH.t, 1 / 60); } return 1;`); await b.wait(1500);
        await ev(`for (let i = 0; i < 20; i++) { SH.t += 16; V3.frame(SH.t, 1 / 60); } return 1;`);
        const share = await ev(`return SH.classMap();`);
        for (const [vn, vjs] of variants) {
          if (vjs) await ev(`${vjs}; for (let i = 0; i < 6; i++) { SH.t += 16; V3.frame(SH.t, 1 / 60); } return 1;`);
          const t0 = Date.now();
          const pan = await ev(`return SH.pan();`), time = await ev(`return SH.time();`), frozen = await ev(`return SH.frozen();`);
          const key = `${sc}/${tier}/${vn}`;
          result.scenes[key] = { at, share, pan, time, frozen: frozen.all.d, info: await ev(`return { calls: V3.S.stage.stats.calls, tris: V3.S.stage.stats.tris, tier: V3.tier(), ms: V3.timing ? V3.timing().avg : null };`) };
          const a = pan.all;
          console.log(`${key.padEnd(26)} pan ${a.flick.toFixed(3)}  err ${a.err.toFixed(2)}  hf ${a.hf}  acut ${a.acut}  still ${a.serr.toFixed(2)}/${a.shf}/${a.sacut}  time ${time.all.flick.toFixed(3)}  d1 ${time.all.d1.toFixed(2)}  frozen ${frozen.all.d.toFixed(3)}  (${((Date.now() - t0) / 1000) | 0} s)`);
          for (const k of Object.keys(pan).filter((k) => k !== "all")) console.log(`    ${k.padEnd(8)} ${(pan[k].px * 100).toFixed(1).padStart(5)}%  pan ${pan[k].flick.toFixed(3)}  err ${pan[k].err.toFixed(2)}  hf ${pan[k].hf}  acut ${pan[k].acut}  still ${pan[k].serr.toFixed(2)}/${pan[k].shf}/${pan[k].sacut}  time ${time[k] ? time[k].flick.toFixed(3) : "-"}`);
          if (o.pics === "1") {
            const base = path.join(OUT, `${TAG}-${sc}-${tier}-${vn}`);
            await png(`SH.rgbPng('frame')`, base + "-frame.png");
            await png(`SH.rgbPng('ref')`, base + "-ref.png");
            await png(`SH.heat('pan', 4)`, base + "-pan.png");
            await png(`SH.heat('err', 24)`, base + "-err.png");
            await png(`SH.heat('flick', 4)`, base + "-time.png");
            if (vn === "plain") await png(`SH.clsPng()`, base + "-classes.png");
          }
          // (undo the variant: the next one starts from the plain state)
          if (vjs) { await ev(`SH.quality('low'); return 1;`); await ev(`SH.quality(${JSON.stringify(tier)}); return 1;`); }
          fs.writeFileSync(path.join(OUT, TAG + ".json"), JSON.stringify(result, null, 1));
        }
      }
    }
    const errs = b.logs.filter((l) => /error|warn/i.test(l));
    if (errs.length) console.log("console:\n" + errs.slice(0, 20).join("\n"));
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
