// Single-page edition: the game server runs inside the browser (a Web Worker hosting the JavaScript port of the
// simulation), and LocalSocket stands in for the WebSocket the client normally uses. Loaded before game.js.
// For online games (net.js) the same server also hosts remote players: openRemote / sendRemote / closeRemote.
"use strict";
window.LOCAL_SIM = true;
// dev only: ?mockroom stands in for the artifact runtime's live room across tabs of one browser
if (/[?&]mockroom\b/.test(location.search)) document.write('<script src="sim/mockroom.js"><\/script>');

class LocalSocket {
  static hops = [];
  constructor() {
    this.readyState = 0;
    this.onopen = this.onmessage = this.onclose = null;
    this.remotes = new Map();                 // key -> deliver(jsonText)
    const deliver = (data) => {
      if (typeof data === "string") { if (this.onmessage) this.onmessage({ data }); }
      else if (data && data.fv) { if (this.onmessage) this.onmessage({ data: data.text, fv: data.fv }); }   // a snapshot and its sight grid
      else if (data && this.remotes.has(data.from)) {
        // how long the host's turns waited for this page's main thread (ms; p2p.js's host panel reads it)
        if (data.ts) { const h = LocalSocket.hops; h.push(performance.timeOrigin + performance.now() - data.ts); if (h.length > 300) h.shift(); }
        this.remotes.get(data.from)(data.d);
      }
    };
    const opened = () => { this.readyState = 1; if (this.onopen) this.onopen(); };
    try {
      // the simulation files live in sim/ (or next to the page, in the flat standalone build); the worker is told
      // where data.json is through its name
      const dir = window.SIM_DIR ?? "sim/";
      this.worker = new Worker(dir + "worker.js", { name: dir ? "../data.json" : "data.json" });
      this.worker.onmessage = (ev) => { if (ev.data === "__ready") opened(); else deliver(ev.data); };
      this.worker.onerror = (ev) => { console.error("simulation worker failed", ev.message || ev); ev.preventDefault && ev.preventDefault(); if (this.readyState === 0) this.fallback(deliver, opened); };
    } catch (e) {
      console.warn("Web Worker unavailable, running the simulation on the page", e);
      this.fallback(deliver, opened);
    }
  }
  // no worker: run the bundled server on the main thread instead
  fallback(deliver, opened) {
    if (this.server || this.loading) return;
    this.loading = true;
    if (this.worker) { try { this.worker.terminate(); } catch (e) { } this.worker = null; }
    this.servers = new Map();
    const start = () => {
      const s = document.createElement("script");
      s.src = (window.SIM_DIR ?? "sim/") + "sim_bundle.js";
      s.onload = () => { this.server = new window.SIM.LocalServer((m) => { const text = m.__raw || JSON.stringify(m); deliver(m.__fv ? { text, fv: m.__fv } : text); }); opened(); };
      document.head.appendChild(s);
    };
    if (window.GAME_DATA) start(); else fetch("data.json").then((r) => r.json()).then((d) => { window.GAME_DATA = d; start(); });
  }
  send(text) {
    if (this.worker) this.worker.postMessage(text);
    // (handed over after this call returns, as a worker would: a page that sends and then notes what it is waiting
    // for, launch.js's first(), would otherwise get the answer before it notes it)
    else if (this.server) queueMicrotask(() => { try { this.server.receive(JSON.parse(text)); } catch (e) { console.warn(e); } });
  }
  // remote players hosted by this page's server (online games)
  openRemote(key, deliver) {
    this.remotes.set(key, deliver);
    if (this.worker) this.worker.postMessage({ open: key });
    else if (this.server) this.servers.set(key, new window.SIM.LocalServer((m) => deliver(m.__raw || JSON.stringify(m)), { remote: true }));
  }
  sendRemote(key, text) {
    if (this.worker) this.worker.postMessage({ to: key, d: text });
    else if (this.servers && this.servers.has(key)) { try { this.servers.get(key).receive(JSON.parse(text)); } catch (e) { console.warn(e); } }
  }
  closeRemote(key) {
    this.remotes.delete(key);
    if (this.worker) this.worker.postMessage({ close: key });
    else if (this.servers && this.servers.has(key)) { this.servers.get(key).close(); this.servers.delete(key); }
  }
  close() { if (this.worker) this.worker.terminate(); }
}

document.addEventListener("DOMContentLoaded", () => {
  const net = document.querySelector("#roomPanel .roomNote");
  const p2p = typeof NET !== "undefined" && NET.p2p;
  if (net) net.textContent = p2p
    ? "Up to six commanders, Automatons or friends: send friends your game code or invite link (above, once your game is open). Keep this tab open while you host."
    : "Up to six commanders, Automatons or friends: anyone who opens this same page sees your game under Open Engagements and can join. Keep this tab open and visible while you host.";
  const sub = document.querySelector("#connect h2");
  if (sub) sub.textContent = "Present Your Card";
});
