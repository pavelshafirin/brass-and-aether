// node dev/sides3d.js [ids] [--port 9545] [--base http://127.0.0.1:8358/]: every kind with a model in the game's viewer (view3d/viewer.html), its six-view sheet drawn as the
// kit draws it (one-sided opaque parts) and again with every part two-sided: a part whose outside is wound inward
// shows its inside one-sided (the far half seen through the missing near half), so the two sheets differ. Prints the
// share of the sheet's pixels that change, worst first (30 Dec: the Dirigible 6.6 and the Aerostat 3.9 before their
// envelopes were turned, 0.1 after; the rest under 1, the Bog Spitter's saddle cloth 1.6). --save dir writes both sheets.
"use strict";
const fs = require("fs"), path = require("path"), { launch } = require(path.join(__dirname, "ffx.js"));
const o = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[++i]; else o._ = a[i]; }
const ROOT = path.join(__dirname, ".."), D = JSON.parse(fs.readFileSync(path.join(ROOT, "data.json"), "utf8"));
const all = fs.readdirSync(path.join(ROOT, "view3d/models")).map((f) => f.replace(/\.js$/, "")).filter((id) => (D.units && D.units[id]) || (D.buildings && D.buildings[id]));
const ids = o._ ? o._.split(",") : all, BASE = o.base || "http://127.0.0.1:8358/";
const PAGE = `(async () => {
  const RIG = await import(new URL('rig.js', location.href).href);
  const px = async (url) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; };
  const ua = API.sheet({ w: 320, h: 240 }), a = await px(ua);
  const mats = RIG.kindMaterials(API.kind); for (const k of ['opaque']) { const m = mats[k]; if (m) { m.side = 2; m.needsUpdate = true; } }
  const ub = API.sheet({ w: 320, h: 240 }), b = await px(ub); window.SHEETS = [ua, ub];
  let n = 0, d = 0; for (let i = 0; i < a.length; i += 4) { n++; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) d++; }
  return +(100 * d / n).toFixed(2);
})()`;
(async () => {
  const b = await launch({ port: +(o.port || 9545), width: 1280, height: 720 });
  const res = [];
  try {
    for (const id of ids) {
      await b.goto(BASE + "view3d/viewer.html?m=" + id);
      let st = null; for (let i = 0; i < 600 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: String(window.ERR).slice(0, 120) } : window.READY ? 1 : null"); }
      if (st !== 1) { res.push([id, -1, JSON.stringify(st)]); continue; }
      try { const v = await b.eval(PAGE); res.push([id, v]); if (o.save) { const u = await b.eval('window.SHEETS'); u.forEach((x, k) => fs.writeFileSync(path.join(o.save, id + (k ? '-two' : '-one') + '.jpg'), Buffer.from(x.split(',')[1], 'base64'))); } } catch (e) { res.push([id, -2, String(e).slice(0, 100)]); }
    }
  } finally { await b.close(); }
  res.sort((x, y) => y[1] - x[1]);
  for (const r of res) console.log(r.join("  "));
})();
