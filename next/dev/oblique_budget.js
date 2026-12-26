// The oblique view's height budget, checked headless: opens dev/oblique_bench.html?show=budget in Firefox (dev/ffx.js)
// and prints, for every building, how far its oblique art rises above its footprint's back edge (tiles) against the
// limit (oblique/view.js BUDGET), the same for the top-down art still used as a fallback, the trees' heights, and
// the cliff check (cliff paint that leaks off the cliff tiles). Exits 1 when an oblique building is over its limit.
//   node dev/oblique_budget.js --base http://localhost:8000/ [--port 9301] [--json]
"use strict";
const { launch } = require("./ffx.js");

(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) o[a[i].replace(/^--/, "")] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : true;
  const b = await launch({ port: Number(o.port || 9301), width: 1200, height: 800 });
  let code = 0;
  try {
    await b.goto((o.base || "http://localhost:8000/") + "dev/oblique_bench.html?show=budget");
    let r = null;
    for (let i = 0; i < 100 && !(r && (r.done || r.error)); i++) { await new Promise((ok) => setTimeout(ok, 300)); r = await b.eval("window.BENCH"); }
    if (!r || r.error) throw new Error(r ? r.error : "the bench did not finish");
    const B = r.budget;
    if (o.json) console.log(JSON.stringify(B));
    else {
      console.log("building        drawn with     rises  limit");
      for (const [k, m] of Object.entries(B.buildings)) console.log(`${k.padEnd(15)} oblique        ${String(m.over).padStart(5)}  ${m.limit}${m.tall ? " (tall; outside the middle " + m.overSide + ")" : ""}  ${m.ok ? "ok" : "OVER"}`);
      for (const [k, m] of Object.entries(B.fallback)) console.log(`${k.padEnd(15)} top-down art   ${String(m.over).padStart(5)}  (fallback, not held to the budget)`);
      console.log("trees (tallest variant per species, tiles, before the terrain painter caps them):", JSON.stringify(B.trees));
      console.log("cliffs:", JSON.stringify(B.cliffs));
    }
    if (Object.values(B.buildings).some((m) => !m.ok)) code = 1;
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  await b.close();
  setTimeout(() => process.exit(code), 300);
})();
