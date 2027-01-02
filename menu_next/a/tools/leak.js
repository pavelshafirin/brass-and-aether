// The leak check: flies the camera round every stop of both sides many times (the Codex's kinds opened on the way,
// the hour changed every lap) and reports graphics memory and the renderer's counts of geometries, textures and
// shader programs before and after. A count that grows lap after lap is a leak; one that settles after the first
// lap is the scene loading what it had not shown yet.
//   node menu_next/a/tools/leak.js [--laps 20] [--port 9481] [--base http://127.0.0.1:8322/] [--q q=medium] [--size 1280x720]
"use strict";
const path = require("path");
const { launch } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
const PAGES = ["home", "skirmish", "online", "coop", "tutorial", "codex", "settings"];
const KINDS = { concord: ["rifleman", "walker", "landship"], court: ["archer", "boar", "dragon"] };
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const laps = +o.laps || 20, [w, h] = (o.size || "1280x720").split("x").map(Number), t0 = Date.now();
  const log = (...x) => console.log(((Date.now() - t0) / 1000).toFixed(0) + "s", ...x);
  const b = await launch({ port: +o.port || 9481, width: w, height: h });
  try {
    await b.goto((o.base || "http://127.0.0.1:8322/") + "menu_next/a/index.html?motion=reduced" + (o.q ? "&" + o.q : ""));
    let st = null;
    for (let i = 0; i < 600 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? 1 : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); process.exitCode = 2; return; }
    await b.eval("Promise.race([RIGS.settled(), new Promise((r) => setTimeout(r, 55000))]).then(() => 1)");
    const snap = "(() => { const g = GPUMEM(), m = STAGE.renderer.info; return { mb: g.totalShared, geo: m.memory.geometries, tex: m.memory.textures, progs: m.programs ? m.programs.length : 0 }; })()";
    const rows = [["before", await b.eval(snap)]];
    log("before", JSON.stringify(rows[0][1]));
    for (let lap = 1; lap <= laps; lap++) {
      await b.eval(`SETHOUR && SETHOUR(['day', 'dusk', 'night'][${lap} % 3]), 1`);
      for (const side of ["concord", "court"]) {
        await b.eval(`UI.setSide('${side}'), 1`); await b.wait(400);
        for (const p of PAGES) { await b.eval(`UI.go('${p}'), 1`); await b.wait(700);
          if (p === "codex") for (const k of KINDS[side]) { await b.eval(`(document.querySelector('[data-u=${k}]') || { click() {} }).click(), 1`); await b.wait(700); } }
      }
      const s = await b.eval(snap); rows.push(["lap " + lap, s]); log("lap", lap, JSON.stringify(s));
    }
    const f = rows[1][1], l = rows[rows.length - 1][1];
    console.log("\nafter the first lap to after the last: " + ["mb", "geo", "tex", "progs"].map((k) => `${k} ${f[k]} -> ${l[k]} (${l[k] - f[k] >= 0 ? "+" : ""}${+(l[k] - f[k]).toFixed(1)})`).join(", "));
    const e = await b.eval("window.ERR"); if (e) console.log("ERR", e);
  } finally { await b.close(); }
})();
