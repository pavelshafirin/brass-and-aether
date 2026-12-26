// Graphics memory of the 3D pages, by tier: one viewer page (a model) and one stress page (N units and B buildings,
// as a match), from view3d/gpumem.js's estimate (render targets, detail layers, bone textures, geometry).
//   node dev/gpumem.js [--m walker] [--n 300] [--b 60] [--q high,medium,low] [--port 9441] [--base http://localhost:8311/]
// One test browser at a time (dev/ffx.js); each page is closed before the next.
const { launch } = require("./ffx.js");
const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
const base = o.base || "http://localhost:8311/", tiers = (o.q || "high,medium,low").split(",");
async function measure(b, url) {
  await b.goto(url);
  for (let i = 0; i < 1200; i++) { const r = await b.eval("window.READY || window.ERR || false"); if (r) { if (r !== true) throw new Error(r); break; } await b.wait(250); }
  await b.eval("window.API.run ? window.API.run({ frames: 5, warm: 5 }) : window.API.one({ w: 640, h: 480 })");
  return b.eval("window.API.gpuMem()");
}
(async () => {
  const b = await launch({ port: +(o.port || 9441), width: 1280, height: 720 });
  try {
    for (const q of tiers) {
      for (const [label, url] of [["viewer " + (o.m || "walker"), base + "view3d/viewer.html?m=" + (o.m || "walker") + "&q=" + q],
        ["stress " + (o.n || 300) + "+" + (o.b || 60) + " at 1920x1080", base + "view3d/stress.html?n=" + (o.n || 300) + "&b=" + (o.b || 60) + "&q=" + q]]) {
        const r = await measure(b, url);
        console.log(q.padEnd(7) + label.padEnd(32) + String(r.total).padStart(7) + " MB  " + Object.entries(r.groups).map(([k, v]) => k + " " + v).join(", "));
        if (o.verbose) for (const [n, v] of r.items) console.log("        " + n.padEnd(60) + v);
      }
    }
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
