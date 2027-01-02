// Starts a real game in headless Firefox (dev/ffx.js) and takes screenshots of it, for checking how the game looks
// and that the page runs without console errors. The repo must be served over http (python3 -m http.server).
//   node dev/play.js --base http://localhost:8000/ --map CF --ais 1 --faction concord --auto --secs 60 --shot /tmp/a.png
//     --base     the served repo root (default http://localhost:8000/)
//     --map      map id (CF, IE, FB, TF, HX, WL, ...)            --ais   how many computer players to add
//     --faction  concord | court (your seat)                      --auto  a hard computer player drives your seat too
//     --secs     how long to let the game run before the last screenshot (game seconds are real seconds)
//     --every s  also take a screenshot every s seconds (out-1.png, out-2.png, ...)
//     --eval js  run in the page as soon as the game has started (repeatable; prints the JSON result): an expression, or
//                statements such as "cmd({c: \"dev\", spawn: \"ironclad\", n: 3}); centerOn(1200, 900)"; G is the client's game state
//     --port     Firefox remote port (use your own when several run at once)   --size 1440x900
//     --dev      a development game: the "dev" command works (cmd({c: "dev", give: {coal, aether}}), {c: "dev", spawn:
//                kind, n, x, y, owner}, {c: "dev", research: id}); the server grants it only to a room with one human seat
//     --launch   start the game the way the new menu does: the game page with a launch descriptor (index.html#launch=,
//                launch.js), not the old lobby's buttons (--setup is not run then: the descriptor holds the seats)
//     --level    the computer players' level (easy, normal, hard, cheater; default normal)
//     --aifaction  the computer players' side with --launch (concord or court; default concord), or one per seat:
//                court,court,concord
//     --query    added to the page's address (e.g. "?view=3d"); without --launch, lobby=old is added to it, since
//                the site's root now hands over to the new menu
// As a module: const { startGame } = require("./play.js"); const b = await startGame({ base, map, ais, faction, auto, dev, port });
// then b.eval / b.shot / b.click as in ffx.js. Useful page globals: G (game state: G.ents, G.cam, G.me), send(msg),
// cmd({c: ...}) (a player command), R (render.js), SFX (audio.js), D (game data).
"use strict";
const { launch, isCrash, crashExit } = require("./ffx.js");

// a page address with more query parameters merged in ("?view=3d" + "lobby=old" -> "?view=3d&lobby=old")
function withQuery(q, more) { q = q || ""; return more ? (q ? q + (q.endsWith("?") || q.endsWith("&") ? "" : "&") : "?") + more : q; }

async function startGame(o = {}) {
  const [w, h] = (o.size || "1440x900").split("x").map(Number);
  const b = await launch({ port: o.port || 9301, width: w, height: h });
  if (o.preload) await b.preload(o.preload);      // (a module caller's script run before the page's own, as dev/film3d.js)
  // wait on conditions, not fixed times: a loaded machine can take seconds over each step
  const until = async (expr, what) => { for (let i = 0; i < 450; i++) { if (await b.eval(expr)) return; await b.wait(200); } throw new Error("timed out waiting for " + what); };
  if (o.launch) {
    // as the menu does it: the seats, map and side in a launch descriptor; launch.js on the game page sets the room up
    const d = { mode: "skirmish", name: "Tester", side: o.faction || "concord", map: o.map || null, auto: !!o.auto, dev: !!o.dev,
      ai: Array.from({ length: o.ais ?? 1 }, (_, i) => ({ faction: String(o.aiFaction || "concord").split(",")[i] || String(o.aiFaction || "concord").split(",")[0], level: o.level || "normal" })) };
    await b.goto((o.base || "http://localhost:8000/") + "index.html" + (o.query || "") + "#launch=" + encodeURIComponent(JSON.stringify(d)));
    await until(`typeof LAUNCH !== "undefined" && (LAUNCH.state === "game" || LAUNCH.state === "failed")`, "the game to start");
    if (await b.eval(`LAUNCH.state === "failed"`)) throw new Error("the game page refused: " + await b.eval(`document.querySelector("#launch .lx-err").textContent`));
    for (let i = 0; i < 400; i++) { await b.wait(200); if (await b.eval(`!!(typeof G !== "undefined" && G && G.tick > 0)`)) break; }
    return b;
  }
  await b.goto((o.base || "http://localhost:8000/") + withQuery(o.query, "lobby=old"));
  const shown = (id) => `!document.getElementById("${id}").classList.contains("hidden")`;
  await until(`typeof send === "function" && !!document.getElementById("connectBtn")`, "the page");
  await b.eval(`(document.getElementById("nameInput").value = "Tester", document.getElementById("connectBtn").click(), 1)`);
  await until(shown("browser"), "the lobby");
  // the lobby shows before the page's connection to the game server is open, and a click sent then is lost: wait for
  // the connection, then click again every ten seconds until the room opens
  await until(`typeof ws !== "undefined" && ws && ws.readyState === 1`, "the connection to the game server");
  for (let i = 0; ; i++) {
    await b.eval(`(document.getElementById("createBtn").click(), 1)`);
    let open = false;
    for (let k = 0; k < 50 && !open; k++) { open = await b.eval(shown("roomPanel") + " && !!roomState"); if (!open) await b.wait(200); }
    if (open) break;
    if (i >= 5) throw new Error("timed out waiting for the room");
  }
  if (o.faction) await b.eval(`(send({ t: "faction", i: 0, faction: ${JSON.stringify(o.faction)} }), 1)`);
  if (o.map) { await b.eval(`(send({ t: "map", id: ${JSON.stringify(o.map)} }), 1)`); await until(`roomState.map === ${JSON.stringify(o.map)}`, "the map choice"); }
  const n = o.ais ?? 1;
  for (let i = 0; i < n; i++) { await b.eval(`(send({ t: "addAI" }), 1)`); await until(`roomState.slots.length >= ${i + 2}`, "automaton " + (i + 1)); }
  if (o.setup) await b.eval(o.setup);
  await b.wait(200);
  await b.eval(`(send({ t: "start", auto: ${o.auto ? "true" : "false"}, dev: ${o.dev ? "true" : "false"} }), 1)`);
  // loading, then the 3-second countdown
  for (let i = 0; i < 400; i++) { await b.wait(200); if (await b.eval(`!!(typeof G !== "undefined" && G && G.tick > 0)`)) break; }
  return b;
}
module.exports = { startGame, withQuery };

if (require.main === module) (async () => {
  const a = process.argv.slice(2), o = { evals: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i].replace(/^--/, "");
    if (k === "auto") o.auto = true; else if (k === "dev") o.dev = true; else if (k === "launch") o.launch = true; else if (k === "eval") o.evals.push(a[++i]); else o[k] = a[++i];
  }
  if (o.aifaction) o.aiFaction = o.aifaction;
  if (o.ais != null) o.ais = Number(o.ais);
  if (o.port) o.port = Number(o.port);
  let b, code = 0;
  try {
    b = await startGame(o);
    // --eval runs as soon as the game has started, so what it stages is in the screenshot; an expression's value is
    // printed, and statements (cmd({...}); cmd({...})) are run as a function body when they are not an expression
    for (const e of o.evals) {
      let v;
      try { v = await b.eval(e); } catch (x) { if (!/SyntaxError/.test(String(x))) throw x; v = await b.eval(`(() => { ${e}\n})()`); }
      console.log(JSON.stringify(v ?? null));
    }
    const secs = Number(o.secs || 10), every = Number(o.every || 0);
    let n = 0;
    for (let t = 0; t < secs; t++) {
      await b.wait(1000);
      if (every && o.shot && (t + 1) % every === 0 && t + 1 < secs) await b.shot(o.shot.replace(/\.png$/, "-" + (++n) + ".png"));
    }
    if (o.shot) await b.shot(o.shot);
    const errs = b.logs.filter((l) => /^\[error\]/.test(l));
    console.log(errs.length ? "console errors:\n" + errs.join("\n") : "no console errors");
  // (a crashed test browser is its own exit code, 75, so a check run can tell it from a fault of the game and run again:
  // dev/retry.sh)
  } catch (e) { if (isCrash(e)) crashExit(e); console.error(String(e && e.stack || e)); code = 1; }
  if (b) await b.close();
  setTimeout(() => process.exit(code), 500);
})();
