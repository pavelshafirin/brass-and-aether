// Contact sheets and the triangle table of the Brass Concord parts library (view3d/parts/), from headless Firefox.
//   node dev/parts_concord.js [--base http://localhost:8331/] [--port 9525] [--out dir] [--sheets a,b] [--light day|dusk|both]
//        [--table] [--no-sheets] [--one id --lod 0 --az 35 --el 22 --k 1 --game 1 --w 1000 --h 750]
// Writes <out>/parts_<sheet>_<light>.jpg for each sheet (rows of parts: LOD 0, 1, 2 close, then LOD 1 from the game
// camera), and with --table prints each part's triangles and draw calls per LOD and the budget checks (a Steam Walker
// and a Barracks assembled from LOD 1 parts). Each concurrent user needs its own --port.
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "ffx.js"));
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { const v = a[i + 1]; if (v === undefined || v.startsWith("--")) o[a[i].slice(2)] = true; else { o[a[i].slice(2)] = isNaN(Number(v)) ? v : Number(v); i++; } }
  const base = o.base || "http://localhost:8331/", out = o.out || path.join(process.cwd(), "parts_sheets");
  fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: o.port || 9525, width: 1500, height: 1000 });
  try {
    await b.goto(base + "view3d/parts/gallery_concord.html");
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1, sheets: API.sheets } : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
    const write = (file, url) => { fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64")); console.log("wrote " + file); };
    if (o.one) {
      const opt = { lod: o.lod || 0, az: o.az, el: o.el, k: o.k, dy: o.dy, game: !!o.game, w: o.w, h: o.h, light: o.light === "dusk" ? "dusk" : "day", px: o.px };
      write(path.join(out, "one_" + o.one + "_l" + (o.lod || 0) + (o.game ? "_game" : "") + (opt.light === "dusk" ? "_dusk" : "") + ".jpg"), await b.eval("API.one(" + JSON.stringify(o.one) + "," + JSON.stringify(opt) + ")"));
    } else if (!o["no-sheets"]) {
      const sheets = o.sheets ? String(o.sheets).split(",") : st.sheets, lights = o.light === "both" ? ["day", "dusk"] : [o.light || "day"];
      for (const s of sheets) for (const l of lights) {
        const t0 = Date.now(), url = await b.eval("API.sheet(" + JSON.stringify(s) + ",{light:" + JSON.stringify(l) + "})");
        write(path.join(out, "parts_" + s + "_" + l + ".jpg"), url);
        if (Date.now() - t0 > 60000) console.log("  (slow: " + ((Date.now() - t0) / 1000).toFixed(0) + " s)");
      }
    }
    if (o.table) {
      const rows = await b.eval("API.table()");
      const pad = (s, n) => String(s).padEnd(n), num = (v, n = 7) => String(v).padStart(n);
      console.log("\n" + pad("part", 26) + pad("sheet", 10) + num("LOD0") + num("LOD1") + num("LOD2") + "   calls (0/1/2)");
      let sheet = "";
      for (const r of rows) {
        if (r.sheet !== sheet) { sheet = r.sheet; console.log("-- " + sheet); }
        console.log(pad(r.id, 26) + pad(r.sheet, 10) + num(r.l0) + num(r.l1) + num(r.l2) + "   " + r.c0 + "/" + r.c1 + "/" + r.c2);
        for (const i of r.issues || []) console.log("    " + i);
      }
      const by = Object.fromEntries(rows.map((r) => [r.id, r]));
      const sum = (ids, l) => ids.reduce((s, [id, n]) => s + (by[id] ? by[id]["l" + l] * n : 0), 0);
      // what a Steam Walker and a Barracks cost when assembled from these parts at LOD 1 (the parts only: the
      // walker's hull, legs and the barracks' walls of its own are on top)
      for (const [name, ids, budget] of [
        ["Steam Walker parts", [["autocannon", 2], ["ram_s", 4], ["stack_F", 1], ["lampB", 2], ["gauge", 1], ["valve", 1], ["pipe_veh", 2]], 2500],
        ["Barracks parts", [["window_sash", 14], ["door_double", 1], ["door_panel", 1], ["lampG", 2], ["roof_gable", 2], ["wall_bay", 4], ["stack_S", 1], ["railing", 2], ["banner", 2], ["yard", 1]], 8000],
      ]) {
        const missing = ids.filter(([id]) => !by[id]).map(([id]) => id);
        console.log(pad(name, 26) + pad("", 10) + num(sum(ids, 0)) + num(sum(ids, 1)) + num(sum(ids, 2)) + "   LOD 1 budget " + budget + (missing.length ? "  (not in the table: " + missing.join(", ") + ")" : ""));
      }
      if (o.json) fs.writeFileSync(o.json, JSON.stringify(rows, null, 1));
    }
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
    const e2 = await b.eval("window.ERR"); if (e2) { console.log("PAGE ERROR:", e2); process.exitCode = 2; }
  } finally { await b.close(); }
})();
