// Starts a real game in headless Firefox (dev/ffx.js) and takes screenshots of it, for checking how the game looks
// and that the page runs without console errors. The repo must be served over http (python3 -m http.server).
//   node dev/play.js --base http://localhost:8000/ --map CF --ais 1 --faction concord --auto --secs 60 --shot /tmp/a.png
//     --base     the served repo root (default http://localhost:8000/)
//     --map      map id (CF, IE, FB, TF, HX, WL, ...)            --ais   how many computer players to add
//     --faction  concord | court (your seat)                      --auto  a hard computer player drives your seat too
//     --secs     how long to let the game run before the last screenshot (game seconds are real seconds)
//     --every s  also take a screenshot every s seconds (out-1.png, out-2.png, ...)
//     --eval js  run in the page before the final screenshot (prints the JSON result); G is the client's game state
//     --port     Firefox remote port (use your own when several run at once)   --size 1440x900
// As a module: const { startGame } = require("./play.js"); const b = await startGame({ base, map, ais, faction, auto, port });
// then b.eval / b.shot / b.click as in ffx.js. Useful page globals: G (game state: G.ents, G.cam, G.me), send(msg),
// cmd({c: ...}) (a player command), R (render.js), SFX (audio.js), D (game data).
"use strict";
const { launch } = require("./ffx.js");

async function startGame(o = {}) {
  const [w, h] = (o.size || "1440x900").split("x").map(Number);
  const b = await launch({ port: o.port || 9301, width: w, height: h });
  await b.goto((o.base || "http://localhost:8000/") + (o.query || ""));
  // wait on conditions, not fixed times: a loaded machine can take seconds over each step
  const until = async (expr, what) => { for (let i = 0; i < 150; i++) { if (await b.eval(expr)) return; await b.wait(200); } throw new Error("timed out waiting for " + what); };
  const shown = (id) => `!document.getElementById("${id}").classList.contains("hidden")`;
  await until(`typeof send === "function" && !!document.getElementById("connectBtn")`, "the page");
  await b.eval(`(document.getElementById("nameInput").value = "Tester", document.getElementById("connectBtn").click(), 1)`);
  await until(shown("browser"), "the lobby");
  await b.eval(`(document.getElementById("createBtn").click(), 1)`);
  await until(shown("roomPanel") + " && !!roomState", "the room");
  if (o.faction) await b.eval(`(send({ t: "faction", i: 0, faction: ${JSON.stringify(o.faction)} }), 1)`);
  if (o.map) { await b.eval(`(send({ t: "map", id: ${JSON.stringify(o.map)} }), 1)`); await until(`roomState.map === ${JSON.stringify(o.map)}`, "the map choice"); }
  const n = o.ais ?? 1;
  for (let i = 0; i < n; i++) { await b.eval(`(send({ t: "addAI" }), 1)`); await until(`roomState.slots.length >= ${i + 2}`, "automaton " + (i + 1)); }
  if (o.setup) await b.eval(o.setup);
  await b.wait(200);
  await b.eval(`(send({ t: "start", auto: ${o.auto ? "true" : "false"} }), 1)`);
  // loading, then the 3-second countdown
  for (let i = 0; i < 400; i++) { await b.wait(200); if (await b.eval(`!!(typeof G !== "undefined" && G && G.tick > 0)`)) break; }
  return b;
}
module.exports = { startGame };

if (require.main === module) (async () => {
  const a = process.argv.slice(2), o = { evals: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i].replace(/^--/, "");
    if (k === "auto") o.auto = true; else if (k === "eval") o.evals.push(a[++i]); else o[k] = a[++i];
  }
  if (o.ais != null) o.ais = Number(o.ais);
  if (o.port) o.port = Number(o.port);
  let b, code = 0;
  try {
    b = await startGame(o);
    const secs = Number(o.secs || 10), every = Number(o.every || 0);
    let n = 0;
    for (let t = 0; t < secs; t++) {
      await b.wait(1000);
      if (every && o.shot && (t + 1) % every === 0 && t + 1 < secs) await b.shot(o.shot.replace(/\.png$/, "-" + (++n) + ".png"));
    }
    for (const e of o.evals) console.log(JSON.stringify(await b.eval(e)));
    if (o.shot) await b.shot(o.shot);
    const errs = b.logs.filter((l) => /^\[error\]/.test(l));
    console.log(errs.length ? "console errors:\n" + errs.join("\n") : "no console errors");
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  if (b) await b.close();
  setTimeout(() => process.exit(code), 500);
})();
