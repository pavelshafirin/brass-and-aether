// Plays a real game in headless Firefox in both views and compares them: screenshots of the same moment top-down and
// oblique, the world layer's frame time in each (OV.timing(): average, median, 95th percentile, sprite bakes), and
// the console errors. The repo must be served over http (python3 -m http.server).
//   node dev/oblique_play.js --base http://localhost:8000/ --map CF --ais 3 --secs 120 --out /tmp/ob [--port 9301]
//     --secs     game seconds to let the computer players build up before measuring (your seat plays itself)
//     --coop [casual|normal|hard]  the co-op mission (map CX) instead of a versus game
//     --measure  seconds to measure each view (default 8)       --zoom z  the camera zoom while measuring (default 1)
//     --at x,y   where to look (map px; default: the busiest spot, most units within 10 tiles)
// Writes <out>-topdown.png, <out>-oblique.png and prints one JSON line with the numbers.
"use strict";
const { startGame } = require("./play.js");

// --coop [level]: the co-op mission instead (the room through the title menu's Co-op Mission, a Court ally, as in
// dev/coop_shots.js), your seat driven by a computer player
async function coopGame(o) {
  const { launch } = require("./ffx.js");
  const [w, h] = (o.size || "1440x900").split("x").map(Number);
  const b = await launch({ port: Number(o.port || 9301), width: w, height: h });
  await b.goto((o.base || "http://localhost:8000/") + "?lobby=old");          // (the root hands over to the new menu)
  await b.eval(`(localStorage.setItem("ba.view", "topdown"), document.getElementById("nameInput").value = "Tester", document.getElementById("connectBtn").click(), 1)`);
  await b.wait(800);
  await b.eval(`(document.getElementById("coopBtn").click(), 1)`);
  for (let i = 0; i < 50 && !(await b.eval(`!!(roomState && roomState.coop)`)); i++) await b.wait(200);
  await b.eval(`(send({ t: "addAI" }), 1)`);
  for (let i = 0; i < 50 && !(await b.eval(`roomState.slots.length === 2`)); i++) await b.wait(200);
  await b.eval(`(send({ t: "faction", i: 1, faction: "court" }), send({ t: "difficulty", level: ${JSON.stringify(o.coop === true ? "normal" : o.coop)} }), 1)`);
  await b.wait(500);
  await b.eval(`(send({ t: "start", auto: true }), 1)`);
  for (let i = 0; i < 400; i++) { await b.wait(200); if (await b.eval(`!!(typeof G !== "undefined" && G && G.tick > 0)`)) break; }
  return b;
}

(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) o[a[i].replace(/^--/, "")] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : true;
  const out = o.out || "/tmp/oblique", secs = Number(o.secs || 60), meas = Number(o.measure || 8);
  let b, code = 0;
  try {
    if (o.coop) b = await coopGame(o);
    else b = await startGame({ base: o.base, map: o.map || "CF", ais: Number(o.ais || 1), auto: true, port: Number(o.port || 9301), size: o.size, faction: o.faction,
      setup: `(localStorage.setItem("ba.view", "topdown"), 1)` });
    await b.wait(secs * 1000);
    // the busiest spot (or the one asked for), zoomed as asked
    const at = o.at ? o.at.split(",").map(Number) : await b.eval(`(() => {
      const us = [...G.ents.values()].filter((e) => !e.isBld && !e.isRes && entVisible(e));      // (what you can see, not the fog)
      let best = null, bn = -1;
      for (const u of us) { let n = 0; for (const v of us) if (Math.hypot(u.x - v.x, u.y - v.y) < 320) n++; if (n > bn) { bn = n; best = u; } }
      return best ? [best.x, best.y] : [G.w * 16, G.h * 16];
    })()`);
    const look = `(G.zoom = ${Number(o.zoom || 1)}, G.zoomT = null, G.cam.z = UIK * G.zoom, centerOn(${at[0]}, ${at[1]}), G.camInit = true, 1)`;
    const res = { map: o.map || "CF", ais: Number(o.ais || 1), secs, at, units: await b.eval(`[...G.ents.values()].filter((e) => !e.isBld && !e.isRes).length`) };
    // top-down, oblique, top-down again: the machine's load drifts, so the two top-down runs bracket the oblique one
    for (const [view, key] of [["topdown", "topdown"], ["oblique", "oblique"], ["topdown", "topdown2"]]) {
      await b.eval(`(OV.on = ${view === "oblique"}, 1)`);
      await b.eval(look);
      await b.wait(1500);                                    // the first bakes settle
      await b.eval(`(OV.timing(true), 1)`);
      await b.wait(meas * 1000);
      res[key] = await b.eval(`OV.timing()`);
      if (key === "topdown2") break;
      await b.eval(look);
      await b.wait(300);
      await b.shot(out + "-" + view + ".png");
    }
    const errs = b.logs.filter((l) => /^\[error\]/.test(l));
    res.errors = errs.length;
    console.log(JSON.stringify(res));
    if (errs.length) console.log("console errors:\n" + errs.slice(0, 20).join("\n"));
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  if (b) await b.close();
  setTimeout(() => process.exit(code), 500);
})();
