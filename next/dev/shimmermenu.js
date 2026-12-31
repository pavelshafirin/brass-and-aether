// How much the menu screen's 3D scene flickers, measured (the method of dev/shimmer3d.js, made for the menu: see
// view3d/SMOOTH.md for what each number means). The menu is opened in headless Firefox, its own loop stopped
// (window.FILM), and its frames drawn one by one on a fixed clock and read back.
//
// Per camera stop (home, skirmish, online, coop, tutorial, codex, settings), hour (day, dusk, night) and tier:
//   pan    the picture slid diagonally by 1/16 of a pixel a frame, the clock stopped: the mean temporal second
//          difference |f(t+1) - 2 f(t) + f(t-1)| / 2 per pixel over 32 frames (crawl and shimmer while the camera
//          glides; smooth content changes each pixel steadily)
//   time   the clock running at 60 frames a second with the camera as the menu moves it (its slow breath): the same
//          second difference over 24 frames (flicker of windows, leaves in the wind, water, lamps)
//   hold   the same with the camera held exactly still (only the clock runs)
//   serr / shf / sacut   the view held still for a second against a supersampled reference (16 frames on a 4 x 4
//          grid of sub-pixel offsets, the temporal pass off): mean error, high-frequency energy over the
//          reference's (above 1 grain, below 1 blur) and edge acutance over the reference's (1: as sharp)
// In 8-bit luma levels of the picture as shown, over the frame and per class of thing under the pixel (found by
// hiding each class in turn): leaf (cut-out leaves anywhere), tree (the wood's trunks and boughs), bld (the town's
// and the wood's models), lights (whatever dims when night's lights are put out: lit panes, lamps), wire (lines and
// cable ribbons), rail (the railway: rails, sleepers, poles), furn (street furniture: kerbs, railings, fences),
// fig (figures, trains, carts: what moves), fx (smoke, glows, mist cards, sparks: see-through things), water, ground.
//
//   node dev/shimmermenu.js --base http://127.0.0.1:8358/menu_next/a/ --port 9545 [--size 1920x1080]
//        [--views home,skirmish,...] [--hours day,dusk,night] [--q high|medium] [--side concord|court]
//        [--tag name] [--out dir] [--pics 1] [--extra "&taa=0"] [--floor 1]
//   --floor 1 measures pan on supersampled frames without the pass (the ideal's flicker, the floor for every class).
//   --pics 1 writes per view the frame, the reference and heat maps (pan, time) at a fixed scale.
"use strict";
const fs = require("fs"), path = require("path");
const { launch } = require(path.join(__dirname, "ffx.js"));
const o = {};
{ const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1] !== undefined && !a[i + 1].startsWith("--") ? a[++i] : "1"; }
const OUT = o.out || "/tmp/shimmermenu", TAG = o.tag || "run", BASE = o.base || "http://127.0.0.1:8358/menu_next/a/";
const [W, H] = (o.size || "1920x1080").split("x").map(Number);
const VIEWS = (o.views || "home,skirmish,online,coop,tutorial,codex,settings").split(","), HOURS = (o.hours || "day,dusk,night").split(",");
fs.mkdirSync(OUT, { recursive: true });

function PAGE() {
  if (window.SH) return 1;
  const st = STAGE, R = st.renderer, gl = R.getContext(), cam = st.camera, S = st.scene;
  const SH = window.SH = { jit: [0, 0], hold: null };
  FILM.start();
  // the sub-pixel pan and the held camera, put in after the menu has placed its camera (it sets its own view offset)
  const r0 = st._r0 || (st._r0 = st.render);
  st.render = function (t) {
    if (SH.hold) { cam.position.copy(SH.hold.p); cam.quaternion.copy(SH.hold.q); cam.updateMatrixWorld(); }
    const v = cam.view, j = SH.jit, k = st.W / gl.drawingBufferWidth;
    if (v && (j[0] || j[1])) { const ox = v.offsetX, oy = v.offsetY; cam.setViewOffset(v.fullWidth, v.fullHeight, ox + j[0] * k, oy + j[1] * k, v.width, v.height); r0.call(this, t); cam.setViewOffset(v.fullWidth, v.fullHeight, ox, oy, v.width, v.height); }
    else r0.call(this, t);
  };
  const Wd = () => gl.drawingBufferWidth, Hd = () => gl.drawingBufferHeight;
  let buf = null;
  SH.draw = (dt = 0, rgb = null) => {
    FILM.frame(dt);
    const w = Wd(), h = Hd(), n = w * h;
    if (!buf || buf.length !== n * 4) buf = new Uint8Array(n * 4);
    R.setRenderTarget(null); R.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const L = new Float32Array(n);
    for (let y = 0; y < h; y++) { const r = (h - 1 - y) * w * 4, o = y * w; for (let x = 0; x < w; x++) { const i = r + x * 4; L[o + x] = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]; } }
    if (rgb) for (let y = 0; y < h; y++) { const r = (h - 1 - y) * w * 4, o = y * w * 4; for (let x = 0; x < w * 4; x++) rgb[o + x] += buf[r + x]; }
    return L;
  };
  const taaOff = (f) => { const was = st.taa ? st.taaOn : null; if (was) st.setTAA(false); try { return f(); } finally { if (was) st.setTAA(true); } };
  // ---- classes, by the objects (each class's materials hidden in turn, the shadows held)
  SH.classes = () => {
    const C = {}, add = (k, x) => (C[k] || (C[k] = new Set())).add(x);
    const named = (n) => S.getObjectByName(n);
    const isLeafMat = (m) => m && (m.alphaTest > 0 || (m.transparent && /leaf/i.test(m.name || '')));
    S.traverse((x) => {
      if (!(x.isMesh || x.isLine || x.isPoints || x.isSprite) || !x.material) return;
      const ms = [].concat(x.material), anc = []; for (let p = x; p; p = p.parent) anc.push(p.name || '');
      const top = anc[anc.length - 2] || '', nm = x.name || '';
      let k;
      if (x.isLine || /wire|cable/i.test(nm) || ms.some((m) => m.userData && m.userData.wire)) k = 'wire';
      else if (x.isPoints || x.isSprite || ms.every((m) => m.transparent && !m.depthWrite)) k = 'fx';
      else if (ms.some(isLeafMat) || /cutout/.test(nm)) k = 'leaf';
      else if (top === 'forest') k = 'tree';
      else if (top === 'rail') k = 'rail';
      else if (top === 'furnish' || top === 'yards') k = 'furn';
      else if (/water|river/i.test(nm) || ms.some((m) => /water|river/i.test(m.name || ''))) k = 'water';
      else if (top === 'land' || /ground|terrain|land/i.test(nm)) k = 'ground';
      else if (top === 'life' || /walker|figure|train|car/i.test(top)) k = 'fig';
      else if (top === 'rigs' || top === 'town' || top === 'city' || top === 'court' || top === 'glades' || top === 'valley' || top === 'deadland' || top === 'watchers') k = 'bld';
      else k = 'other';
      for (const m of ms) add(k, m);
    });
    return C;
  };
  SH.classMap = () => taaOff(() => {
    const C = SH.classes(), names = Object.keys(C).concat(['lights']), w = Wd(), h = Hd(), n = w * h;
    const bl = st.bloom, blOn = bl && bl.enabled; if (bl) bl.enabled = false;
    // (each state drawn twice and the second kept: a chain that alternates between two targets frame by frame, as
    // the menu's did before 28 Dec, then compares like with like)
    const d2 = () => { SH.draw(0); return SH.draw(0); };
    const full = d2(); const sm = R.shadowMap, smr = sm.render; sm.render = () => {};
    const cls = new Uint8Array(n);
    const order = ['ground', 'water', 'other', 'furn', 'rail', 'bld', 'tree', 'leaf', 'fig', 'wire', 'fx'].filter((k) => C[k]);
    for (const k of order) {
      const saved = [...C[k]].map((m) => [m, m.colorWrite, m.depthWrite]); for (const m of C[k]) { m.colorWrite = false; m.depthWrite = false; }
      const L = d2(); for (const [m, c, d] of saved) { m.colorWrite = c; m.depthWrite = d; }
      const id = names.indexOf(k) + 1; for (let i = 0; i < n; i++) if (Math.abs(L[i] - full[i]) > 3) cls[i] = id;
    }
    // lit panes and lamps: what darkens with night's lights put out (the rigs' night glow, the lamps' strength)
    { const L0 = st.look, ln = L0.night, id = names.indexOf('lights') + 1; L0.night = 0; const L = d2(); L0.night = ln; for (let i = 0; i < n; i++) if (full[i] - L[i] > 6) cls[i] = id; }
    sm.render = smr; if (bl) bl.enabled = blOn;
    SH.cls = cls; SH.clsNames = names;
    const share = {}, cnt = new Float64Array(names.length + 1); for (let i = 0; i < n; i++) cnt[cls[i]]++;
    names.forEach((k, i) => { share[k] = +(cnt[i + 1] / n).toFixed(4); }); return share;
  });
  const lap = (L, w, h, out) => { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; out[i] = Math.abs(4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w]); } return out; };
  const grad = (L, w, h, out) => { for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; out[i] = Math.hypot(L[i + 1] - L[i - 1], L[i + w] - L[i - w]) * 0.5; } return out; };
  const perClass = (maps) => {
    const w = Wd(), h = Hd(), names = SH.clsNames || [], K = names.length + 1, res = {}, sums = {}, cnt = new Float64Array(K + 1);
    for (const m in maps) sums[m] = new Float64Array(K + 1);
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, c = SH.cls ? SH.cls[i] : 0; cnt[c]++; cnt[K]++; for (const m in maps) { const v = maps[m][i]; sums[m][c] += v; sums[m][K] += v; } }
    const row = (c) => { const r = { px: +(cnt[c] / ((w - 4) * (h - 4))).toFixed(4) }; for (const m in maps) r[m] = cnt[c] ? +(sums[m][c] / cnt[c]).toFixed(3) : 0; return r; };
    res.all = row(K); names.forEach((k, i) => { if (cnt[i + 1] > 600) res[k] = row(i + 1); }); return res;
  };
  SH.maps = {};
  // the camera held where it stands now (no breath), for pan and the still frames
  SH.freeze = () => { SH.hold = { p: cam.position.clone(), q: cam.quaternion.clone() }; };
  SH.pan = (N = 32) => {
    const w = Wd(), h = Hd(), n = w * h, flick = new Float32Array(n), R0 = new Float32Array(n), rgbF = new Float32Array(n * 4), rgbR = new Float32Array(n * 4);
    let a = null, b = null;
    for (let t = -48; t <= N; t++) {
      SH.jit = [t / 16, t / 16];
      if (t < -1) { FILM.frame(0); continue; }
      // (--floor 1: each frame the 4 x 4 supersampled picture without the pass, what an ideal anti-aliasing would
      // show: bright small things through the tone curve crawl a little even then, so this is the floor to compare with)
      const c = SH.floor ? taaOff(() => { const acc = new Float32Array(n); for (let m = 0; m < 4; m++) for (let q = 0; q < 4; q++) { SH.jit = [t / 16 + m / 4 - 3 / 8, t / 16 + q / 4 - 3 / 8]; const L = SH.draw(0); for (let i = 0; i < n; i++) acc[i] += L[i] / 16; } return acc; }) : SH.draw(0);
      if (a) for (let i = 0; i < n; i++) flick[i] += Math.abs(c[i] - 2 * b[i] + a[i]) / 2 / N;
      a = b; b = c;
    }
    SH.jit = [0, 0]; for (let k = 0; k < 60; k++) FILM.frame(0);
    const F1 = SH.draw(0, rgbF);
    taaOff(() => { for (let m = 0; m < 4; m++) for (let q = 0; q < 4; q++) { SH.jit = [m / 4 - 3 / 8, q / 4 - 3 / 8]; const L = SH.draw(0, rgbR); for (let i = 0; i < n; i++) R0[i] += L[i] / 16; } });
    SH.jit = [0, 0]; for (let k = 0; k < 60; k++) FILM.frame(0);
    const lS = lap(F1, w, h, new Float32Array(n)), lR = lap(R0, w, h, new Float32Array(n)), gS = grad(F1, w, h, new Float32Array(n)), gR = grad(R0, w, h, new Float32Array(n));
    const sorted = gR.slice().sort(), thr = sorted[Math.floor(n * 0.97)];
    const eS = new Float32Array(n), eR = new Float32Array(n), err = new Float32Array(n);
    for (let i = 0; i < n; i++) { err[i] = Math.abs(F1[i] - R0[i]); if (gR[i] >= thr && thr > 0) { eS[i] = gS[i]; eR[i] = gR[i]; } }
    const pc = perClass({ pan: flick, serr: err, lS, lR, eS, eR });
    for (const k in pc) { const r = pc[k]; r.shf = r.lR ? +(r.lS / r.lR).toFixed(3) : 0; r.sacut = r.eR ? +(r.eS / r.eR).toFixed(3) : 0; delete r.lS; delete r.lR; delete r.eS; delete r.eR; }
    SH.maps.pan = flick; SH.maps.err = err; for (let i = 0; i < n * 4; i++) rgbR[i] /= 16; SH.rgbF = rgbF; SH.rgbR = rgbR;
    return pc;
  };
  SH.time = (N = 24, held = false) => {
    const w = Wd(), h = Hd(), n = w * h, flick = new Float32Array(n);
    const hold = SH.hold; if (!held) SH.hold = null;
    for (let k = 0; k < 90; k++) FILM.frame(1 / 60);
    let a = SH.draw(1 / 60), b = SH.draw(1 / 60);
    for (let k = 0; k < N; k++) { const c = SH.draw(1 / 60); for (let i = 0; i < n; i++) flick[i] += Math.abs(c[i] - 2 * b[i] + a[i]) / 2 / N; a = b; b = c; }
    SH.hold = hold; SH.maps[held ? 'hold' : 'time'] = flick;
    return perClass({ f: flick });
  };
  // heat map (0..max levels: black to white through red) or the frame / reference, as a PNG data URL
  SH.pic = (what, max = 4) => {
    const w = Wd(), h = Hd(), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    if (what === 'frame' || what === 'ref') { const s = what === 'frame' ? SH.rgbF : SH.rgbR; for (let i = 0; i < w * h * 4; i++) im.data[i] = (i & 3) === 3 ? 255 : s[i]; }
    else { const m = SH.maps[what]; for (let i = 0; i < w * h; i++) { const v = Math.min(1, m[i] / max); im.data[i * 4] = 255 * Math.min(1, v * 2); im.data[i * 4 + 1] = 255 * Math.max(0, v * 2 - 1); im.data[i * 4 + 2] = 255 * Math.max(0, v * 2 - 1); im.data[i * 4 + 3] = 255; } }
    x.putImageData(im, 0, 0); return c.toDataURL('image/png');
  };
  return 1;
}

(async () => {
  const b = await launch({ port: +(o.port || 9545), width: W, height: H });
  const res = {}; const t00 = Date.now();
  try {
    await b.goto(BASE + "index.html?motion=full" + (o.q ? "&q=" + o.q : "") + (o.extra || ""));
    let st = null; const t0 = Date.now();
    while (Date.now() - t0 < 400000) { await b.wait(1000); st = await b.eval("window.ERR ? { err: String(window.ERR) } : window.READY ? { ok: 1 } : null"); if (st) break; }
    if (!st || st.err) throw new Error("boot: " + JSON.stringify(st));
    await b.eval("(document.getElementById('ui').style.visibility = 'hidden', 1)");
    await b.eval("(" + PAGE.toString() + ")()");
    if (o.floor) await b.eval("(SH.floor = 1, 1)");
    for (const hour of HOURS) for (const view of VIEWS) {
      const key = hour + "-" + view, t1 = Date.now();
      await b.eval(`(SH.hold = null, SETHOUR('${hour}'), UI.setSide('${o.side || "concord"}'), UI.go('${view}'), 1)`);
      // the camera's journey and the light's change, on the film clock
      await b.eval("(() => { for (let k = 0; k < 360; k++) FILM.frame(1 / 60); return 1; })()");
      const share = await b.eval("JSON.stringify(SH.classMap())");
      const time = await b.eval("JSON.stringify(SH.time(24, false))");
      await b.eval("(SH.freeze(), 1)");
      const hold = await b.eval("JSON.stringify(SH.time(24, true))");
      const pan = await b.eval("JSON.stringify(SH.pan(32))");
      const T = JSON.parse(time), Hd = JSON.parse(hold), P = JSON.parse(pan), row = {};
      for (const k in P) row[k] = Object.assign({}, P[k], { time: T[k] ? T[k].f : null, hold: Hd[k] ? Hd[k].f : null });
      res[key] = { share: JSON.parse(share), cls: row };
      const a = row.all; console.log(key, "pan", a.pan, "time", a.time, "hold", a.hold, "serr", a.serr, "shf", a.shf, "sacut", a.sacut, ((Date.now() - t1) / 1000).toFixed(0) + "s");
      for (const k of ["leaf", "lights", "wire", "bld", "tree", "rail", "furn", "water", "fx", "fig"]) if (row[k]) console.log("   ", k.padEnd(6), "px", row[k].px, "pan", row[k].pan, "time", row[k].time, "hold", row[k].hold, "serr", row[k].serr, "sacut", row[k].sacut);
      if (o.pics) for (const [w, m] of [["frame"], ["ref"], ["pan", 6], ["time", 6], ["hold", 6]]) {
        const u = await b.eval(`SH.pic('${w}', ${m || 0})`); fs.writeFileSync(path.join(OUT, `${TAG}-${key}-${w}.png`), Buffer.from(u.split(",")[1], "base64"));
      }
      fs.writeFileSync(path.join(OUT, TAG + ".json"), JSON.stringify(res, null, 1));
    }
  } finally { await b.close(); console.log("total", ((Date.now() - t00) / 1000).toFixed(0) + "s"); }
})();
