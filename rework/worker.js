// Hosts the in-browser game server (JavaScript port of server.py + game.py + ai.py) for the single-page edition.
// Besides the page's own client (plain JSON strings both ways), it can host remote players for online games:
//   page -> worker: {open: key} · {close: key} · {to: key, d: jsonText}
//   worker -> page: {from: key, d: jsonText}
"use strict";
let ready = false;
const servers = new Map();          // key -> LocalServer; "" is the page's own client
const early = [];

function server(key) {
  let s = servers.get(key);
  if (!s) {
    s = new self.SIM.LocalServer(key === "" ? (m) => postMessage(JSON.stringify(m)) : (m) => postMessage({ from: key, d: JSON.stringify(m) }));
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
  } else if (d && typeof d.to === "string" && typeof d.d === "string") {
    let m;
    try { m = JSON.parse(d.d); } catch (e) { return; }
    if (servers.has(d.to)) { try { servers.get(d.to).receive(m); } catch (e) { console.warn(e); } }
  }
}
onmessage = (ev) => { if (ready) handle(ev.data); else early.push(ev.data); };
fetch(self.name || "../data.json").then((r) => r.json()).then((d) => {
  self.GAME_DATA = d;
  importScripts("sim_bundle.js");
  server("");
  ready = true;
  postMessage("__ready");
  for (const m of early.splice(0)) handle(m);
});
