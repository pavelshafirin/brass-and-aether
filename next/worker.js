// Hosts the in-browser game server (JavaScript port of server.py + game.py + ai.py) for the single-page edition.
// Besides the page's own client (plain JSON strings both ways), it can host remote players for online games (as the
// lockstep relay; a guest's own copy of the game runs in the guest's own worker, LockstepClient in sim_bundle.js):
//   page -> worker: {open: key} · {close: key} · {to: key, d: jsonText}
//   worker -> page: {from: key, d: jsonText} · {text: jsonText, fv: Uint8Array} (a snapshot and the player's sight)
// When this page hosts an online game, this worker starts another copy of itself as the archivist: a second copy of
// the game, fed every turn, that serializes the whole game in its own thread when a guest needs it (rejoining, or
// after a desync), so the host's game never stops for it (send_state in sim_bundle.js's server.js section):
//   host -> archivist: {arch: "start", spec} · {arch: "log", log, K} · {arch: "turn", k, c} · {arch: "save", id}
//   archivist -> host: {arch_state: id, k, st: jsonText}
"use strict";
let ready = false;
const servers = new Map();          // key -> LocalServer; "" is the page's own client
const early = [];

function server(key) {
  let s = servers.get(key);
  if (!s) {
    // (a remote client is a guest in an online game: it runs its own copy of the game, so it gets turns, not snapshots)
    // (__raw: a message the server made as text already, the whole game for a guest)
    // (a guest's copy: what goes to the host (__host; __u: on the unreliable channel) is marked in front, "\u0001" +
    // "u" or "r" + when it left here (ms since the epoch) + "\u0002", so the page sends it on without reading it)
    s = key === "" ? new self.SIM.LocalServer((m) => {
      if (m.__host) {
        const u = m.__u ? "u" : "r";
        delete m.__host; delete m.__u;
        postMessage("\u0001" + u + (performance.timeOrigin + performance.now()).toFixed(1) + "\u0002" + JSON.stringify(m));
      } else if (m.__fv) {
        // a snapshot with the player's sight (fog_view in sim_bundle.js): the grid is moved to the page, not copied
        postMessage({ text: m.__raw || JSON.stringify(m), fv: m.__fv }, [m.__fv.buffer]);
      } else postMessage(m.__raw || JSON.stringify(m));
    })
      : new self.SIM.LocalServer((m) => {
        // (a turn carries when it left here, for the host page's measure of how long it waited for that thread)
        if (m.t === "ls") postMessage({ from: key, d: JSON.stringify(m), ts: performance.timeOrigin + performance.now() });
        else postMessage({ from: key, d: m.__raw || JSON.stringify(m) });
      }, { remote: true });
    servers.set(key, s);
  }
  return s;
}
function handle(d) {
  if (typeof d === "string") {
    let m;
    try { m = JSON.parse(d); } catch (e) { return; }
    try { server("").receive(m); } catch (e) { console.warn(e); }
  } else if (d && typeof d.open === "string") {
    server(d.open);
  } else if (d && typeof d.close === "string") {
    const s = servers.get(d.close);
    if (s) { servers.delete(d.close); s.close(); }
  } else if (d && typeof d.arch === "string") {
    archive(d);
  } else if (d && typeof d.to === "string" && typeof d.d === "string") {
    let m;
    try { m = JSON.parse(d.d); } catch (e) { return; }
    if (servers.has(d.to)) { try { servers.get(d.to).receive(m); } catch (e) { console.warn(e); } }
  }
}
// the archivist's side: one game, stepped as the host's turns come
let A = null;
function archive(d) {
  try {
    if (d.arch === "start") A = self.SIM.LocalServer.archive(d.spec);
    else if (!A) return;
    else if (d.arch === "turn") A.feed(d.k, d.c);
    else if (d.arch === "log") A.catchup(d.log, d.K);
    else if (d.arch === "save") { const s = A.save(); postMessage({ arch_state: d.id, k: s.k, st: s.st }); }
  } catch (e) { console.warn("archivist", e); }
}
// the host's side: the archivist's worker, started for each online game this page hosts
function archivist(spec) {
  const w = new Worker("worker.js", { name: self.name });
  const asked = new Map();
  let n = 0;
  w.onmessage = (ev) => { const d = ev.data; if (d && d.arch_state != null && asked.has(d.arch_state)) { const f = asked.get(d.arch_state); asked.delete(d.arch_state); f(d.k, d.st); } };
  w.onerror = (ev) => { console.warn("archivist failed", ev.message || ev); ev.preventDefault && ev.preventDefault(); };
  w.postMessage({ arch: "start", spec });
  return {
    feed: (k, c) => w.postMessage({ arch: "turn", k, c }),
    catchup: (log, K) => w.postMessage({ arch: "log", log, K }),
    save: (f) => { const id = ++n; asked.set(id, f); w.postMessage({ arch: "save", id }); },
    close: () => w.terminate(),
  };
}
onmessage = (ev) => { if (ready) handle(ev.data); else early.push(ev.data); };
fetch(self.name || "../data.json").then((r) => r.json()).then((d) => {
  self.GAME_DATA = d;
  importScripts("sim_bundle.js");
  if (typeof Worker === "function") self.SIM.LocalServer.archivist(archivist);
  server("");
  ready = true;
  postMessage("__ready");
  for (const m of early.splice(0)) handle(m);
});
