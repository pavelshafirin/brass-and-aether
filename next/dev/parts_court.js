// Contact sheets of the Verdant Court parts library (view3d/parts, COURT.md), through the real pipeline: each gallery
// model in view3d/parts/gallery goes through dev/shot3d.js (viewer.html, baked, instanced, skinned on the GPU), and
// the triangles per LOD and the bake's issues are printed as a table.
//   node dev/parts_court.js [names...] [--out dir] [--port 9531] [--base http://localhost:8332/] [--modes sheet,lods]
// names: animal wings fey archer bay trunk misc (default: all). Sheets: <out>/court_<name>_<mode>.jpg
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const a = process.argv.slice(2), o = {}, names = [];
for (let i = 0; i < a.length; i++) { if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; } else names.push(a[i]); }
const ALL = ["animal", "wings", "fey", "archer", "bay", "trunk", "misc"];
const out = o.out || path.join(process.cwd(), "court_sheets"), modes = (o.modes || "sheet,lods").split(",");
fs.mkdirSync(out, { recursive: true });
const rows = [];
for (const n of names.length ? names : ALL) {
  for (const m of modes) {
    const file = path.join(out, "court_" + n + "_" + m + ".jpg");
    let txt = "";
    try { txt = execFileSync(process.execPath, [path.join(__dirname, "shot3d.js"), "../parts/gallery/court_" + n, m, "--out", file, "--port", o.port || "9531", "--base", o.base || "http://localhost:8332/"], { encoding: "utf8", timeout: 300000 }); }
    catch (e) { txt = String(e.stdout || "") + String(e.message); }
    if (m !== modes[0]) continue;
    const t = [0, 1, 2].map((l) => { const r = txt.match(new RegExp("LOD " + l + ": (\\d+) triangles")); return r ? +r[1] : NaN; });
    const issues = txt.split("\n").filter((l) => /ERROR|PAGE ERROR/.test(l)).length;
    rows.push([n, ...t, issues]);
    console.log(txt.split("\n").filter((l) => /wrote|ERROR|WARN/.test(l)).map((l) => l.slice(0, 300)).join("\n"));
  }
}
console.log("\nmodel        LOD0    LOD1    LOD2  errors");
for (const r of rows) console.log(r[0].padEnd(10) + r.slice(1, 4).map((v) => String(v).padStart(8)).join("") + String(r[4]).padStart(8));
