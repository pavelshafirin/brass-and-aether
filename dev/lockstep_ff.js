// Lockstep online play in real browsers: a host and a guest page in two headless Firefoxes (dev/ffx.js), joined
// through p2p.js over PeerJS and WebRTC as players are (needs the internet for PeerJS's introducer), with an
// Automaton in a third seat. Both pages click about (moves, attack-moves, training) for --secs seconds; then it
// checks the console and chat for errors and desyncs, fetches both replays and plays them back headless (each must
// come out at its own hash, and the guest's commands must be the host's), and reports the guest's input delay,
// turn buffer and round trip. ?netsim on the guest (--netsim RTT,JITTER,LOSS) adds artificial latency and loss.
// --lowfps: the pages draw four frames a second (see below).
// --cut S: S seconds in, the guest's page closes its WebRTC connections (a real disconnect); the page rejoins by
// itself and the test checks the seat comes back with the game as it is (--coop: in a mission, with the Automaton
// standing in meanwhile), how long it took, and the longest gap in the host's own snapshots around it.
//   node dev/lockstep_ff.js [--http 8313 | --base http://host:port/] [--ports 9462,9463] [--secs 90] [--cut 30] [--coop]
//                           [--netsim 150,30,0.03] [--map CF] [--shot /tmp/g.png] [--save /tmp/rp]  (rp-host.json, rp-guest.json)
//                           [--limit 1200]   (an overall time limit in seconds, counted from when both browsers are up; default --secs + 600)
// (--http: it serves the repository itself on that port; --base: a server that already does)
// If either page crashes (the content process segfaults now and then), both browsers are stopped at once, the line
// "TEST BROWSER CRASHED ..." is printed and the exit code is 75 (dev/retry.sh runs the check again on that). If the
// time limit runs out, both are stopped and the exit code is 124.
"use strict";
const fs = require("fs"), path = require("path"), http = require("http"), vm = require("vm");
const { launch, isCrash, crashExit } = require("./ffx.js");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const DIR = path.resolve(opt("dir", path.join(__dirname, "..")));
const HPORT = Number(opt("http", 8313)), [P1, P2] = opt("ports", "9462,9463").split(",").map(Number);
const SECS = Number(opt("secs", 90)), NETSIM = opt("netsim", null), MAP = opt("map", "CF");
const CUT = opt("cut", null) != null ? Number(opt("cut")) : null, COOP = argv.includes("--coop");
// what each page heard (messages, a mission's announcements) and when its snapshots came: the test reads these
const SPY = `(() => { if (window.__spy) return 1; window.__spy = { msgs: [], snaps: [] };
  const sm = showMsg; window.showMsg = (t, c) => { __spy.msgs.push([Math.round(performance.now()), String(t)]); return sm(t, c); };
  const ce = coopEvent; window.coopEvent = (ev) => { if (ev[1] === "say") __spy.msgs.push([Math.round(performance.now()), String(ev[2])]); return ce(ev); };
  const os = onSnap; window.onSnap = (m) => { __spy.snaps.push(Math.round(performance.now())); if (__spy.snaps.length > 4000) __spy.snaps.shift(); return os(m); };
  return 1; })()`;

const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2" };
function serve(port) {
  const srv = http.createServer((req, res) => {
    let p = path.join(DIR, decodeURIComponent(req.url.split("?")[0]));
    if (p.endsWith("/")) p += "index.html";
    if (!p.startsWith(DIR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((res) => srv.listen(port, "127.0.0.1", () => res(srv)));
}
// a bot in the page: every 0.4 s or so a click with the page's own cmd() (moves, attack-moves, stop, training)
const BOT = `(() => { if (window.__bot) return 1;
  window.__ft = []; let last = performance.now(); const fr = () => { const t = performance.now(); window.__ft.push(t - last); if (window.__ft.length > 300) window.__ft.shift(); last = t; requestAnimationFrame(fr); }; requestAnimationFrame(fr);
  window.__bot = setInterval(() => {
  if (typeof G === "undefined" || !G || !(G.tick > 0) || G.countdown || G.paused) return;
  const mine = [...G.ents.values()].filter((e) => e.owner === G.me);
  const units = mine.filter((e) => !e.isBld && D.units[e.kind]), r = Math.random();
  if (units.length && r < 0.85) {
    const ids = units.filter(() => Math.random() < 0.3).map((e) => e.id), u = units[Math.floor(Math.random() * units.length)];
    const x = u.x + (Math.random() - 0.5) * 400, y = u.y + (Math.random() - 0.5) * 400;
    cmd(r < 0.45 ? { c: "amove", ids: ids.length ? ids : [u.id], x, y } : r < 0.78 ? { c: "move", ids: ids.length ? ids : [u.id], x, y } : { c: "stop", ids: [u.id] });
  } else {
    const hall = mine.find((e) => e.kind === "hall" || e.kind === "grove");
    if (hall) cmd({ c: "train", ids: [hall.id], kind: hall.kind === "hall" ? "engineer" : "sprig" });
  }
}, 300 + Math.random() * 200); return 1; })()`;

(async () => {
  const srv = opt("base", null) ? null : await serve(HPORT);
  const base = opt("base", `http://127.0.0.1:${HPORT}/`);
  let A, B, code = 0;
  try {
    [A, B] = await Promise.all([launch({ port: P1, width: 1200, height: 800 }), launch({ port: P2, width: 1200, height: 800 })]);
    // a crash of either page ends everything now (the exit handler of ffx.js kills both browsers), and so does the limit:
    // before this a dead host left the guest waiting for a game that was gone, up to the outer 30-minute timeout
    for (const b of [A, B]) b.onCrash((e) => { console.log("lockstep in Firefox: FAILED (browser crashed)"); crashExit(e); });
    const LIMIT = Number(opt("limit", SECS + 600));
    setTimeout(() => { console.error("lockstep in Firefox: TIMED OUT after " + LIMIT + " s (limit counted from when both browsers were up)"); process.exit(124); }, LIMIT * 1000).unref();
    const until = async (b, expr, what, n = 300) => { for (let i = 0; i < n; i++) { if (await b.eval(expr)) return; await b.wait(200); } throw new Error("timed out waiting for " + what); };
    const shown = (id) => `!document.getElementById("${id}").classList.contains("hidden")`;
    await A.goto(base + "?lobby=old");          // (the root hands over to the new menu)
    await until(A, `typeof send === "function" && typeof NET !== "undefined" && NET.available`, "the host page and PeerJS");
    await A.eval(`(document.getElementById("nameInput").value = "Hostess", document.getElementById("connectBtn").click(), 1)`);
    await until(A, shown("browser") + " && me.id != null", "the host's lobby");     // (connected: the panel shows before)
    // (asked again while no room shows: on a loaded machine the first click can come before the page is ready for it)
    for (let i = 0; i < 12 && !(await A.eval(`!!roomState`)); i++) { await A.eval(`(document.getElementById("createBtn").click(), 1)`); await A.wait(2500); }
    await until(A, `!!roomState && !!NET.code`, "the host's game code", 150);
    const gameCode = await A.eval(`NET.code`);
    console.log("host's game code", gameCode);
    await B.goto(base + "?lobby=old" + (NETSIM ? "&netsim=" + NETSIM : "") + "#join=" + gameCode);
    await until(B, `typeof send === "function" && typeof NET !== "undefined" && NET.available`, "the guest page");
    // (a page that remembers a name connects by itself as it loads and then follows the invite link; a click on
    // Connect after that would take it back to its own lobby and drop the join, so click only if it has not connected)
    await B.eval(`(document.getElementById("nameInput").value = "Guest", (typeof ws === "undefined" || !ws) && document.getElementById("connectBtn").click(), 1)`);
    await until(A, `roomState && roomState.slots.length >= 2`, "the guest in the host's room", 300);
    console.log("the guest has joined");
    if (COOP) {
      await A.eval(`(send({ t: "mode", mode: "coop" }), send({ t: "faction", i: 1, faction: "court" }), 1)`);
      await until(A, `!!roomState.coop`, "co-op mode");
    } else {
      await A.eval(`(send({ t: "map", id: ${JSON.stringify(MAP)} }), send({ t: "addAI" }), send({ t: "faction", i: 1, faction: "court" }), 1)`);
      await until(A, `roomState.slots.length >= 3`, "the automaton");
    }
    await A.wait(500);
    await A.eval(`(send({ t: "start" }), 1)`);
    await until(B, `typeof G !== "undefined" && !!G && G.tick > 0`, "the guest's game to begin", 300);
    await until(A, `typeof G !== "undefined" && !!G && G.tick > 0`, "the host's game to begin", 100);
    console.log("the game is running on both");
    await A.eval(BOT); await B.eval(BOT); await A.eval(SPY); await B.eval(SPY);
    // --lowfps: draw four frames a second, so a machine without a graphics card (software rendering, a busy test
    // box) shows what the link does rather than how long its frames take (every message passes the main thread)
    if (argv.includes("--lowfps")) for (const b of [A, B]) await b.eval(`(window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 250), 1)`);
    const t0 = Date.now(), samples = [];
    let cut = null;
    while (Date.now() - t0 < SECS * 1000) {
      await A.wait(5000);
      if (CUT != null && !cut && Date.now() - t0 >= CUT * 1000) {
        // a real disconnect: the guest's page closes the peer connections under its data channels
        const tc = await A.eval(`Math.round(performance.now())`);
        const how = await B.eval(`(() => { const r = []; for (const c of [ws.rel, ws.snap]) { if (c && c.peerConnection) { c.peerConnection.close(); r.push(c.label); } } return r.join(","); })()`);
        console.log(`  cut the guest's connection (${how})`);
        const w0 = Date.now();
        await until(A, `__spy.msgs.some(([, t]) => /rejoined the game/.test(t))`, "the guest to rejoin", 300);
        await until(B, `typeof G !== "undefined" && !!G && G.tick > 0`, "the guest's game to run again", 300);
        const back = Date.now() - w0;
        await A.wait(3000);
        const [ma, gap] = await Promise.all([A.eval(`__spy.msgs.filter(([t]) => t >= ${tc}).map(([, x]) => x)`),
          A.eval(`(() => { const gap = (a, b) => { const s = __spy.snaps.filter((t) => t >= a && t < b); let g = 0; for (let i = 1; i < s.length; i++) g = Math.max(g, s[i] - s[i - 1]); return g; };
            return [gap(${tc}, 1e12), gap(${tc} - 10000, ${tc})]; })()`)]);
        cut = { back, gap: gap[0], before: gap[1], msgs: ma };
        console.log(`  the guest was back in ${(back / 1000).toFixed(1)} s; the host's longest gap between its own snapshots meanwhile: ${gap[0]} ms (in the 10 s before: ${gap[1]} ms)`);
        console.log("  host heard: " + ma.join(" | "));
      }
      const ft = `(() => { const a = (window.__ft || []).slice().sort((x, y) => x - y); return a.length ? [Math.round(a[a.length >> 1]), Math.round(a[Math.floor(a.length * 0.95)])] : null; })()`;
      const [ta, tb, st, fa, fb, hs] = await Promise.all([A.eval(`G ? G.tick : -1`), B.eval(`G ? G.tick : -1`), B.eval(`ws && ws.stats ? ws.stats() : null`), A.eval(ft), B.eval(ft), A.eval(`NET.hostStats()`)]);
      samples.push({ ta, tb, st });
      console.log(`  ${Math.round((Date.now() - t0) / 1000)} s: host tick ${ta}, guest tick ${tb}` + (st ? `, guest rtt ${st.rtt} ms, input delay ${st.delay} ticks, turn buffer ${st.turnBuffer}` : "") +
        `; frame ms (median/95%) host ${fa}, guest ${fb}; wait for the main thread ms (median/95%) host ${hs && hs.hop}, guest ${st && st.hop}` + `; load ${require("os").loadavg()[0].toFixed(1)}`);
      samples[samples.length - 1].hop = [hs && hs.hop, st && st.hop];
    }
    if (opt("shot", null)) { await B.shot(opt("shot")); console.log("guest screenshot", opt("shot")); }
    // the replays, and the chat for desyncs
    const grab = `new Promise((res) => { NETX.onReplay = (m) => res(m.replay); send({ t: "replay" }); setTimeout(() => res(null), 8000); })`;
    const [ra, rb] = await Promise.all([A.eval(grab), B.eval(grab)]);
    const chats = await Promise.all([A, B].map((b) => b.eval(`[...document.querySelectorAll("#chatlog div, #msgs div, .msg")].map((d) => d.textContent).join("\\n")`)));
    const desync = chats.join("\n").match(/Desync[^\n]*/g) || [];
    // (WebRTC's own complaint about the length of config.js's server list is not ours)
    const errs = [A, B].flatMap((b, i) => b.logs.filter((l) => /^\[error\]/.test(l) && !/five or more STUN/.test(l)).map((l) => (i ? "guest " : "host ") + l));
    // play both back headless
    globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8")); globalThis.self = globalThis;
    const check = (rp) => {
      vm.runInThisContext(fs.readFileSync(path.join(DIR, "sim_bundle.js"), "utf8"));
      const turns = new Map(rp.log), g = globalThis.SIM.make_game(rp.spec, () => {}, () => {});
      while (g.tick < rp.ticks) g.step_turn(turns.get(g.tick + 1) || []);
      return g.hash() === rp.hash;
    };
    const okA = ra && check(ra), okB = rb && check(rb);
    const same = ra && rb && JSON.stringify(ra.log.filter(([k]) => k <= rb.ticks)) === JSON.stringify(rb.log.filter(([k]) => k <= ra.ticks));
    const cmds = ra ? ra.log.reduce((n, [, l]) => n + l.length, 0) : 0;
    console.log(`host replay: ${ra ? ra.ticks + " ticks, " + cmds + " commands, " + (okA ? "plays back to its hash" : "DOES NOT play back") : "none"}`);
    console.log(`guest replay: ${rb ? rb.ticks + " ticks, " + (okB ? "plays back to its hash" : "DOES NOT play back") : "none"}; same commands as the host's: ${same}`);
    console.log(desync.length ? "DESYNC reported:\n  " + desync.join("\n  ") : "no desync reported");
    console.log(errs.length ? "console errors:\n  " + errs.slice(0, 20).join("\n  ") : "no console errors");
    if (opt("save", null)) { fs.writeFileSync(opt("save") + "-host.json", JSON.stringify(ra)); fs.writeFileSync(opt("save") + "-guest.json", JSON.stringify(rb)); }
    if (CUT != null) {
      const m = cut ? cut.msgs.join("\n") : "";
      const standIn = !COOP || (/An Automaton takes over/.test(m) && /takes command again/.test(m));
      console.log(cut ? `disconnect: rejoined in ${(cut.back / 1000).toFixed(1)} s, host's longest snapshot gap ${cut.gap} ms (${cut.before} ms in the 10 s before)` + (COOP ? `, co-op stand-in ${standIn ? "took over and stepped down" : "NOT SEEN"}` : "") : "disconnect: NOT DONE");
      if (!cut || !standIn) code = 1;
    }
    if (!okA || !okB || !same || desync.length || errs.length) code = 1;
  } catch (e) {
    if (isCrash(e)) crashExit(e);
    console.error(String(e && e.stack || e)); code = 1;
    for (const [n, b] of [["host", A], ["guest", B]]) if (b) {
      console.error(n + " console:\n  " + b.logs.slice(-15).join("\n  "));
      try { console.error(n + " state: " + JSON.stringify(await b.eval(`({ G: typeof G !== "undefined" && G ? G.tick : null, room: typeof roomState !== "undefined" && roomState ? { started: roomState.started, slots: roomState.slots.length, mode: roomState.mode } : null, net: (document.getElementById("netStatus") || {}).textContent, conn: (document.getElementById("connStatus") || {}).textContent, panels: [...document.querySelectorAll(".panel:not(.hidden), [id$=Panel]:not(.hidden)")].map((e) => e.id) })`))); } catch (e) { }
    }
  }
  if (A) await A.close();
  if (B) await B.close();
  if (srv) srv.close();
  console.log(code ? "lockstep in Firefox: FAILED" : "lockstep in Firefox: passed");
  setTimeout(() => process.exit(code), 500);
})();
