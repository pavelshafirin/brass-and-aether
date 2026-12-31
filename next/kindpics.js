// Pictures of units and buildings made from their 3D models, for the interface of the 3D view.
//
// In the 3D view every small picture of a unit or building (the command card's keys, the queue, the selection
// portrait and grid, the group tabs, the idle and army buttons, the Field Manual) is drawn from hud/kinds_L.webp and
// hud/kinds_S.webp, atlases that dev/portraits.js renders from the baked models with the game's own shader and light
// (see view3d/portraits.html). The 2D views keep render.js's drawings, which match their battlefield; research and
// command icons have no model and are R.icon's everywhere.
//
// It wraps R.icon, so no caller changes: R.icon(kind, colour, size) returns a size x size canvas from the atlas when the
// 3D view is chosen, the atlases are loaded and the kind has a picture, and R.icon's own drawing otherwise.
// Team colour: the atlases hold each kind painted in black team paint, and below it the light the team paint returns
// at each pixel (from a render in grey paint). A seat's colour is turned into paint by the same rule the model shader
// uses (teamPaint, after rig.js: held to a middling value, a yellow kept light) and added in linear light, so a picture
// shows its owner's colour as the model does on the battlefield, for any of the six seats.
// KPIC.onChange is called when the pictures in use change (loaded, or the view switched), so the page can redraw.
(function () {
  "use strict";
  const BASE = window.KPIC_BASE || "hud/";   // (a dev page in dev/ sets "../hud/")
  let idx = null, imgL = null, imgS = null, loading = null, failed = false, lastOn = null;
  const cells = new Map(), tinted = new Map(), out = new Map();
  const want = () => typeof V3B !== "undefined" && !!V3B.want;   // (V3B: view3d/boot.js, a global const, not on window)
  function load() {
    if (loading || failed) return loading;
    const img = (u) => new Promise((res, rej) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = () => rej(new Error("no " + u)); i.src = u; });
    loading = fetch(BASE + "kinds.json", { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("no kinds.json"); return r.json(); })
      .then((j) => Promise.all([img(BASE + "kinds_L." + j.ext + "?v=" + (j.stamp || j.v)), img(BASE + "kinds_S." + j.ext + "?v=" + (j.stamp || j.v))]).then(([L, S]) => {
        // (decoded now, off the page's thread, and kept decoded: drawn from the <img> itself, the large atlas (1600 x 2560)
        // was decoded on the page's thread at the first portrait, a 90-100 ms freeze the first time a worker or the
        // Dragon was selected: dev/hitch3d.js --scenario build, dragon)
        const bm = (i) => (typeof createImageBitmap === "function" ? createImageBitmap(i).catch(() => i) : Promise.resolve(i));
        return Promise.all([bm(L), bm(S)]).then(([bL, bS]) => { idx = j; imgL = bL; imgS = bS; });
      }))
      .then(() => { KPIC.ready = true; changed(); })
      .catch((e) => { failed = true; console.warn("[kindpics] " + (e && e.message || e) + ": the 2D pictures stay"); });
    return loading;
  }
  function changed() { cells.clear(); tinted.clear(); out.clear(); if (KPIC.onChange) try { KPIC.onChange(); } catch (e) { /* the page's own */ } }
  // sRGB bytes <-> linear light
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const ENC = new Uint8Array(4097); for (let i = 0; i <= 4096; i++) { const v = i / 4096; ENC[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)); }
  const enc = (v) => ENC[v <= 0 ? 0 : v >= 1 ? 4096 : (v * 4096) | 0];
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // A seat's colour as the shader paints it (rig.js, the team paint: luminance held to 0.15 and no channel above 0.45,
  // a yellow to 0.5 and 0.8 and nudged purer; then a little dulled toward grey, the mean of its weathering)
  function teamPaint(hex) {
    const n = parseInt(String(hex || "#999999").replace("#", ""), 16);
    let r = LIN[(n >> 16) & 255], g = LIN[(n >> 8) & 255], b = LIN[n & 255];
    const tx = Math.max(r, g, 1e-4);
    const y = smooth(0.25, 0.45, Math.min(r, g) / tx) * (1 - smooth(0.08, 0.25, b / tx)) * (r >= g ? 1 : 0);
    g = g + (Math.max(g, r * 0.68) - g) * y;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const k = Math.min(1, Math.min((0.15 + 0.35 * y) / Math.max(l, 1e-4), (0.45 + 0.35 * y) / Math.max(r, g, b, 1e-4)));
    r *= k; g *= k; b *= k;
    const L2 = 0.2126 * r + 0.7152 * g + 0.0722 * b, m = 0.925;
    return [L2 + (r - L2) * m, L2 + (g - L2) * m, L2 + (b - L2) * m];
  }
  // a kind's cell from one atlas: its colour and team light as pixel arrays
  function cell(kind, big) {
    const key = kind + (big ? "L" : "S");
    if (cells.has(key)) return cells.get(key);
    const n = big ? idx.L : idx.S, i = idx.kinds[kind], cx = (i % idx.cols) * n, cy = Math.floor(i / idx.cols) * n;
    const c = document.createElement("canvas"); c.width = n; c.height = n * 2;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(big ? imgL : imgS, cx, cy, n, n, 0, 0, n, n);
    x.drawImage(big ? imgL : imgS, cx, (idx.rows + Math.floor(i / idx.cols)) * n, n, n, 0, n, n, n);
    const d = x.getImageData(0, 0, n, n * 2).data, v = { n, col: d.subarray(0, n * n * 4), tm: d.subarray(n * n * 4) };
    cells.set(key, v);
    return v;
  }
  // the cell painted in a colour, at the cell's own size
  function tint(kind, col, big) {
    const key = kind + col + (big ? "L" : "S");
    if (tinted.has(key)) return tinted.get(key);
    const { n, col: C, tm: M } = cell(kind, big), P = teamPaint(col);
    const c = document.createElement("canvas"); c.width = c.height = n;
    const x = c.getContext("2d"), im = x.createImageData(n, n), o = im.data;
    for (let p = 0; p < n * n * 4; p += 4) {
      const a = C[p + 3]; if (!a) continue;
      // (the team light is stored as sqrt(light / 2))
      const mr = M[p] / 255, mg = M[p + 1] / 255, mb = M[p + 2] / 255;
      o[p] = enc(LIN[C[p]] + 2 * mr * mr * P[0]); o[p + 1] = enc(LIN[C[p + 1]] + 2 * mg * mg * P[1]); o[p + 2] = enc(LIN[C[p + 2]] + 2 * mb * mb * P[2]); o[p + 3] = a;
    }
    x.putImageData(im, 0, 0);
    tinted.set(key, c);
    return c;
  }
  // a size x size picture: the small atlas up to 64 px (framed tighter, with a thin outline), the large one above;
  // brought down in halving steps so a large cell does not alias when drawn small
  function pic(kind, col, size) {
    const key = kind + col + size;
    if (out.has(key)) return out.get(key);
    let src = tint(kind, col, size > 64);
    while (src.width >= size * 2.2) {
      const h = document.createElement("canvas"); h.width = h.height = Math.ceil(src.width / 2);
      const hx = h.getContext("2d"); hx.imageSmoothingQuality = "high"; hx.drawImage(src, 0, 0, h.width, h.height); src = h;
    }
    const c = document.createElement("canvas"); c.width = c.height = size;
    const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, size, size);
    out.set(key, c);
    return c;
  }
  const KPIC = window.KPIC = {
    ready: false, onChange: null, teamPaint,
    // whether the 3D pictures are what R.icon gives now
    on() { return want() && KPIC.ready; },
    has(kind) { return !!(idx && kind in idx.kinds); },
    // the picture, or null (no picture for the kind, or the atlases not loaded / not wanted)
    icon(kind, col, size) {
      if (!want()) return null;
      if (!KPIC.ready) { load(); return null; }
      if (!(kind in idx.kinds)) return null;
      try { return pic(kind, col || "#999999", size || 48); } catch (e) { failed = true; KPIC.ready = false; console.warn("[kindpics] " + e.message + ": the 2D pictures stay"); return null; }
    },
    load,
  };
  if (typeof R !== "undefined" && R.icon) {
    const orig = R.icon;
    R.icon = function (kind, col, size) { return KPIC.icon(kind, col, size) || orig(kind, col, size); };
  }
  // the view switched (Backslash, the menu): the pictures in use change
  setInterval(() => { const on = KPIC.on(); if (on !== lastOn) { const was = lastOn; lastOn = on; if (was !== null) changed(); } if (want() && !KPIC.ready) load(); }, 400);
  if (want()) load();
})();
