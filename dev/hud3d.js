// Renders the HUD's console (dev/hud3d_scene.js) in headless Firefox and writes the PNGs.
//   node dev/hud3d.js --base http://localhost:8000/ --port 9301 --out dir [--fac concord,court] [--s 1.08] [--what left,right,deck,bar,frame,sprites]
// With --pack 1 (and --s2 2.16 --q 0.9) it writes the page's images instead (see API.pack in hud3d_scene.js).
// Otherwise it writes <what>_<fac>_<s>.png for each piece (the minimap's frame, the command housing, a period of the
// deck, the top bar, the portrait's frame) and the two-state sprites lamp<0|1>_<fac>_<s>.png and dial<0|1>_<fac>_<s>.png.
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "ffx.js"));
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, "")] = a[i + 1];
  const base = o.base || "http://localhost:8000/", out = o.out || "hud3d_out", facs = (o.fac || "concord,court").split(","), s = +(o.s || 1.08), whats = (o.what || "left,right,deck,bar,frame,sprites").split(",");
  const meta = {};
  fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: +(o.port || 9301), width: 1200, height: 800 });
  try {
    await b.goto(base + "dev/hud3d.html");
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
    if (o.pack) {
      // the page's images: hud/<what>_<fac>@<1|2>.<webp|png> and hud/meta.json
      const all = {};
      for (const f of facs) {
        const t0 = Date.now();
        const r = JSON.parse(await b.eval(`(() => { try { return JSON.stringify(API.pack(${JSON.stringify(f)}, { s: ${+(o.s2 || 2.16)}, q: ${+(o.q || 0.9)} })); } catch (e) { return JSON.stringify({ err: String(e.stack || e) }); } })()`));
        if (r.err) { console.log(f, "ERROR", r.err); process.exitCode = 2; continue; }
        for (const [n, url] of Object.entries(r.files)) {
          const [what, sc] = n.split("@"), ext = url.startsWith("data:image/png") ? "png" : "webp", file = path.join(out, `${what}_${f}@${sc}.${ext}`);
          const buf = Buffer.from(url.split(",")[1], "base64"); fs.writeFileSync(file, buf);
          console.log("wrote", file, (buf.length / 1024).toFixed(0) + " KB");
        }
        all[f] = r.meta; console.log(f, ((Date.now() - t0) / 1000).toFixed(1) + " s");
      }
      fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(all, null, 1));
      return;
    }
    const jobs = [];
    for (const f of facs) for (const what of whats) {
      if (what === "sprites") for (const [n, v] of [["lamp0", 0], ["lamp1", 1], ["dial0", 0.4], ["dial1", 0.95]]) jobs.push([f, n, `API.sprite(${JSON.stringify(f)}, ${JSON.stringify(n.slice(0, 4))}, ${v}, { s: ${s} })`]);
      else jobs.push([f, what, `API.console(${JSON.stringify(f)}, { s: ${s}, what: ${JSON.stringify(what)} })`]);
    }
    for (const [f, what, call] of jobs) {
      const t0 = Date.now();
      const r = await b.eval(`(() => { try { const r = ${call}; return JSON.stringify(r); } catch (e) { return JSON.stringify({ err: String(e.stack || e) }); } })()`);
      const R = JSON.parse(r);
      if (R.err) { console.log(f, what, "ERROR", R.err); continue; }
      const file = path.join(out, `${what}_${f}_${s}.png`);
      fs.writeFileSync(file, Buffer.from(R.png.split(",")[1], "base64"));
      delete R.png; delete R.L; delete R.B; meta[`${what}_${f}`] = R; console.log("wrote", file, ((Date.now() - t0) / 1000).toFixed(1) + " s", JSON.stringify(R).slice(0, 400));
    }
    fs.writeFileSync(path.join(out, `meta_${s}.json`), JSON.stringify(meta, null, 1));
    const errs = b.logs.filter((l) => /^\[error\]/.test(l)); if (errs.length) console.log(errs.slice(0, 10).join("\n"));
  } finally { await b.close(); }
})();
