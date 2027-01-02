// Pictures of one demo model from headless Firefox, for building it without a screen.
//   node view3d_demo/shot.js <id> [sheet|strip|one] [--out file.jpg] [--port 9411] [--anim walk|attack|idle] [--t 0.6]
//        [--az 35 --el 18 --k 0.6 --dy 0.2 --light day|dusk] [--n 6 --span 1.2] [--base http://localhost:8301/]
// sheet: six standard views (the default); strip: moments of an animation; one: a single large view.
// Prints the model's bounding size and any page error. Each concurrent user needs its own --port.
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "..", "dev", "ffx.js"));
(async () => {
  const a = process.argv.slice(2), id = a[0], mode = a[1] && !a[1].startsWith("--") ? a[1] : "sheet", o = {};
  for (let i = 1; i < a.length; i++) if (a[i].startsWith("--")) { const v = a[i + 1]; o[a[i].slice(2)] = v !== undefined && !isNaN(Number(v)) ? Number(v) : v; i++; }
  if (!id) { console.log("usage: node view3d_demo/shot.js <id> [sheet|strip|one] [--out f.jpg] [--port n] ..."); process.exit(1); }
  const base = o.base || "http://localhost:8301/", out = o.out || path.join(process.cwd(), id + "-" + mode + ".jpg");
  const b = await launch({ port: o.port || 9411, width: 800, height: 600 });
  try {
    await b.goto(base + "view3d_demo/view.html?m=" + id);
    let st = null;
    for (let i = 0; i < 150 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1, size: API.size, stats: API.stats } : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
    const url = await b.eval("API." + mode + "(" + JSON.stringify(o) + ")");
    fs.writeFileSync(out, Buffer.from(url.split(",")[1], "base64"));
    console.log("wrote " + out + "  size (x,y,z tiles): " + st.size.map((v) => v.toFixed(2)).join(" ") + "  triangles: " + st.stats.tris + "  draw calls: " + st.stats.calls);
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
    const e2 = await b.eval("window.ERR"); if (e2) console.log("PAGE ERROR:", e2);
  } finally { await b.close(); }
})();
