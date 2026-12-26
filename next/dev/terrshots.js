// Screenshots of the terrain bench (dev/terr.html) in one headless Firefox: a batch of views, one PNG each.
//   node dev/terrshots.js --base http://localhost:8101/ --out /tmp/shots --port 9311 [--size 1400x900] <spec> <spec> ...
// A spec is the bench's query string, optionally "name=" in front for the file name:
//   "id=CF&view=full"   "cf_snow_lake=id=CF&theme=snow&view=crop&cx=40&cy=52"
// Prints each picture's R.terrain time and any page errors.
"use strict";
const { launch } = require("./ffx.js"), path = require("path"), fs = require("fs");
(async () => {
  const a = process.argv.slice(2), o = { base: "http://localhost:8000/", out: ".", port: 9301, size: "1400x900" }, specs = [];
  for (let i = 0; i < a.length; i++) { if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; } else specs.push(a[i]); }
  const [w, h] = o.size.split("x").map(Number);
  fs.mkdirSync(o.out, { recursive: true });
  const b = await launch({ port: Number(o.port), width: w, height: h });
  let code = 0;
  try {
    for (const sp of specs) {
      const m = /^([\w.-]+)=((?:id|view|theme)=.*)$/.exec(sp), qs = m ? m[2] : sp;
      const name = m ? m[1] : qs.replace(/[^\w]+/g, "_");
      await b.goto(o.base + "dev/terr.html?" + qs);
      let r = null;
      for (let k = 0; k < 150; k++) { r = await b.eval("window.TERR"); if (r && (r.done || r.err)) break; await b.wait(200); }
      await b.wait(150);
      const file = path.join(o.out, name + ".png");
      await b.shot(file, { x: 0, y: 0, width: w, height: h });
      console.log(name + ".png", r && r.err ? "ERROR " + r.err : (r && r.ms != null ? Math.round(r.ms) + " ms" : "?"), o.prof && r && r.prof ? JSON.stringify(r.prof) : "");
      const errs = b.logs.filter((l) => l.startsWith("[error]")); if (errs.length) { console.log(errs.join("\n")); b.logs.length = 0; code = 1; }
    }
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  await b.close();
  setTimeout(() => process.exit(code), 500);
})();
