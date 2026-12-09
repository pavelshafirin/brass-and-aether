// Online games for the standalone edition (an ordinary web page, outside claude.ai): browsers connect directly with
// WebRTC. PeerJS's free public server introduces them (and relays through its TURN servers when a network won't
// allow a direct connection). Same interface as net.js, so game.js doesn't care which one is loaded.
//   The host gets a short game code (its peer id is "brassaether-" + code) and an invite link (#join=CODE).
//   A guest opens two data channels to it: "rel" (reliable, in order) for every message both ways, and "snap"
//   (unreliable) for snapshots, where a lost one is simply replaced by the next.
// Everything a guest sends goes through the host's server checks like any client's.
"use strict";
// ms per game tick (the client sets BA_STEP from the start message; 30 per second by default)
function STEP() { return window.BA_STEP || 1000 / 30; }
const NET = (() => {
  const PREFIX = "brassaether-";
  const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";     // no 0/O, 1/I/L
  const ok = typeof Peer === "function";
  const watchers = new Set();
  const newCode = () => Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join("");
  const cleanCode = (c) => String(c || "").toUpperCase().replace(/^BA-?/, "").replace(/[^A-Z0-9]/g, "").slice(0, 8);
  // Network addresses: Google's STUN lets most home networks connect directly. Strict networks need a TURN relay:
  // config.js (optional, next to the page) can set window.BA_ICE (a list of iceServers) or window.BA_TURN_API (a URL
  // returning that list, e.g. Metered.ca's credentials endpoint).
  let iceServers = Array.isArray(window.BA_ICE) ? window.BA_ICE : [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
  const iceReady = (typeof window.BA_TURN_API === "string" ? fetch(window.BA_TURN_API).then((r) => r.json()).then((l) => { if (Array.isArray(l)) iceServers = iceServers.concat(l); }).catch((e) => console.warn("TURN credentials", e)) : Promise.resolve());
  const peerOpts = () => ({ config: { iceServers } });

  // ---- packing big snapshots: JSON text -> deflate-raw -> base64
  const canZip = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
  async function zip(text) {
    const bytes = new Uint8Array(await new Response(new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function unzip(b64) {
    const bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()));
  }

  // ---- hosting
  let H = null;            // {peer, code, info, sock, guests: Map gid -> guest, open}
  function advertise(info, sock) {
    if (!ok) return;
    if (H) { H.info = info; return; }
    const h = H = { code: newCode(), info, sock, guests: new Map(), open: false, tries: 0 };
    const start = () => {
      h.peer = new Peer(PREFIX + h.code, peerOpts());
      h.peer.on("open", () => { h.open = true; for (const f of watchers) f(); });
      h.peer.on("error", (e) => {
        if (e && e.type === "unavailable-id" && h.tries++ < 5) { h.peer.destroy(); h.code = newCode(); start(); return; }
        console.warn("online hosting", e);
        if (api.onwarn) api.onwarn("Online play: " + ((e && (e.type || e.message)) || e));
      });
      h.peer.on("disconnected", () => { if (H === h && !h.peer.destroyed) h.peer.reconnect(); });   // the introducer only; games carry on
      h.peer.on("connection", (conn) => hostConn(h, conn));
    };
    iceReady.then(start);
  }
  function hostConn(h, conn) {
    const md = conn.metadata || {};
    const gid = typeof md.gid === "string" && /^[a-z0-9]{6,16}$/.test(md.gid) ? md.gid : null;
    if (!gid || H !== h) { conn.close(); return; }
    let g = h.guests.get(gid);
    if (!g) {
      if (h.guests.size >= 8) { conn.close(); return; }
      g = { gid, rel: null, snap: null, opened: false };
      h.guests.set(gid, g);
    }
    if (conn.label === "snap") g.snap = conn; else if (conn.label === "rel") g.rel = conn; else { conn.close(); return; }
    conn.on("open", () => {
      if (conn !== g.rel || g.opened) return;
      g.opened = true;
      h.sock.openRemote(gid, (text) => fromServer(h, g, text));
    });
    conn.on("data", (d) => {
      if (conn !== g.rel || typeof d !== "string" || d.length > 20000) return;
      if (d.startsWith('{"__ping"')) { conn.send(d.replace("__ping", "__pong")); return; }   // the guest timing its round trip
      h.sock.sendRemote(gid, d);
      // the guest's client says hello; seat it in our game straight away
      if (/^\{"t":"hello"/.test(d)) h.sock.sendRemote(gid, JSON.stringify({ t: "join", id: h.info.id }));
    });
    const gone = () => {
      if (conn !== g.rel || h.guests.get(gid) !== g) return;
      h.guests.delete(gid);
      if (g.opened) h.sock.closeRemote(gid);
      try { if (g.snap) g.snap.close(); } catch (e) { }
    };
    conn.on("close", gone);
    conn.on("error", gone);
  }
  function fromServer(h, g, text) {
    try {
      if (/^\{"t":"s","k":/.test(text) && g.snap && g.snap.open) {
        // snapshots on the unreliable channel; big ones deflated
        const dc = g.snap.dataChannel;
        if (dc && dc.bufferedAmount > 256 * 1024) return;      // backed up: skip this one, the next replaces it
        if (text.length < 4000 || !canZip) g.snap.send(text);
        else zip(text).then((b) => { if (g.snap.open) g.snap.send("z" + b); }).catch(() => { });
      } else if (g.rel && g.rel.open) {
        g.rel.send(text);
      }
    } catch (e) { console.warn("online send", e); }
  }
  function unadvertise() {
    const h = H;
    if (!h) return;
    H = null;
    for (const g of h.guests.values()) { if (g.opened) h.sock.closeRemote(g.gid); try { g.rel && g.rel.close(); } catch (e) { } }
    try { h.peer && h.peer.destroy(); } catch (e) { }
    for (const f of watchers) f();
  }

  // ---- joining
  class P2PSocket {
    constructor(gm, name) {
      this.remote = true;
      this.readyState = 0;
      this.onopen = this.onmessage = this.onclose = this.onstatus = null;
      this.gm = gm; this.code = cleanCode(gm.code);
      this.gid = Math.random().toString(36).slice(2, 12);
      this.you = null; this.closed = false;
      this.sbuf = []; this.lastK = -1; this.t0 = null; this.lead = 2; this.gaps = []; this.lastArr = 0; this.arrivals = [];
      this.rtts = []; this.stallLog = []; this.lastRel = 0;
      this.start();
    }
    start() {
      if (!ok) return setTimeout(() => this.drop("Online play couldn't load (the PeerJS library is missing)."), 0);
      this.status(`Looking for game ${this.code}…`);
      iceReady.then(() => this.open());
    }
    open() {
      if (this.closed) return;
      this.peer = new Peer(peerOpts());
      // the browsers found each other but couldn't make a connection: say so instead of waiting forever
      this.fail = setTimeout(() => {
        if (!this.readyState) this.drop(`Couldn't connect to game ${this.code}: your two networks don't allow a direct connection. ` +
          "Try another network, or play through the claude.ai link instead.");
      }, 20000);
      this.peer.on("error", (e) => {
        if (e && e.type === "peer-unavailable") this.drop(`No game with the code ${this.code} is open right now.`);
        else if (!this.readyState) this.drop("Couldn't connect: " + ((e && (e.type || e.message)) || e));
        else console.warn("online", e);
      });
      this.peer.on("open", () => {
        const md = { gid: this.gid };
        this.rel = this.peer.connect(PREFIX + this.code, { label: "rel", reliable: true, serialization: "raw", metadata: md });
        this.rel.on("open", () => {
          // the snapshot channel next (unreliable); until it opens, snapshots come over this one
          this.snap = this.peer.connect(PREFIX + this.code, { label: "snap", reliable: false, serialization: "raw", metadata: md });
          this.snap.on("data", (d) => this.onSnapData(d));
          this.readyState = 1;
          clearTimeout(this.fail);
          this.status(`Connected to game ${this.code} (direct link).`);
          if (this.onopen) this.onopen();
          this.ping = setInterval(() => { try { this.rel.send(JSON.stringify({ __ping: performance.now() })); } catch (e) { } }, 1000);
          this.pump = setInterval(() => this.release(), 8);
        });
        this.rel.on("data", (d) => this.onRelData(d));
        this.rel.on("close", () => this.drop("The host left the game."));
        this.rel.on("error", () => this.drop("Lost the connection to the host."));
      });
    }
    status(t) { if (this.onstatus) { try { this.onstatus(t); } catch (e) { } } }
    send(text) {
      if (this.closed || !this.rel || !this.rel.open) return;
      try { this.rel.send(text); } catch (e) { }
    }
    onRelData(d) {
      if (typeof d !== "string") return;
      if (d.startsWith('{"__pong"')) {
        try { this.rtts.push(performance.now() - JSON.parse(d).__pong); while (this.rtts.length > 10) this.rtts.shift(); } catch (e) { }
        return;
      }
      let m;
      try { m = JSON.parse(d); } catch (e) { return; }
      if (m && m.t === "s") { this.takeSnap(m); return; }        // a snapshot before the snap channel opened
      if (m && m.t === "start") this.you = m.you;
      if (this.onmessage) this.onmessage({ data: m });
    }
    onSnapData(d) {
      if (typeof d !== "string") return;
      if (d[0] === "z") unzip(d.slice(1)).then((t) => this.takeSnap(JSON.parse(t))).catch(() => { });
      else { try { this.takeSnap(JSON.parse(d)); } catch (e) { } }
    }
    // play snapshots at the game's own pace, just far enough behind to ride out the connection's usual unevenness
    takeSnap(s) {
      if (this.you == null || !s || !Number.isInteger(s.k) || s.k <= this.lastK) return;
      s.you = this.you;
      const now = performance.now();
      if (this.lastArr) {
        this.gaps.push(now - this.lastArr - (s.k - this.lastK) * STEP());
        if (this.gaps.length > 60) this.gaps.shift();
        const sorted = this.gaps.slice().sort((a, b) => a - b);
        this.lead = Math.max(1, Math.min(10, Math.ceil(Math.max(0, (sorted[Math.floor(sorted.length * 0.9)] || 0) - 20) / STEP()) + 1));   // jitter under 20 ms: one snapshot
      }
      this.lastArr = now;
      this.arrivals.push(now); while (this.arrivals.length && now - this.arrivals[0] > 2000) this.arrivals.shift();
      this.lastK = s.k;
      this.sbuf.push(s);
      const L = this.lead;
      if (this.t0 == null) this.t0 = now - (s.k - L) * STEP();
      const lead = s.k - (now - this.t0) / STEP();
      if (lead > L * 3 + 6 || lead < -L) this.t0 = now - (s.k - L) * STEP();
      else this.t0 -= (lead - L) * STEP() * 0.1;
    }
    release() {
      if (!this.sbuf.length || this.closed) return;
      const play = (performance.now() - this.t0) / STEP();
      while (this.sbuf.length && this.sbuf[0].k <= play) {
        const s = this.sbuf.shift(), now = performance.now();
        if (this.lastRel && now - this.lastRel > 300) this.stallLog.push([now, now - this.lastRel]);
        this.lastRel = now;
        if (this.onmessage) this.onmessage({ data: s });
      }
    }
    stats() {
      const now = performance.now();
      this.stallLog = this.stallLog.filter(([t]) => now - t < 30000);
      const avg = this.rtts.length ? this.rtts.reduce((a, b) => a + b, 0) / this.rtts.length : 0;
      return { direct: true, rtc: this.snap && this.snap.open ? "connected" : "connecting", rtt: Math.round(avg), ups: Math.round(this.arrivals.length / 2 * 10) / 10,
        buffer: Math.round(this.lead * STEP()), stalls: this.stallLog.length, worst: Math.round(Math.max(0, ...this.stallLog.map(([, d]) => d))) };
    }
    drop(reason) {
      if (this.closed) return;
      this.close();
      if (this.onclose) this.onclose({ reason });
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      clearInterval(this.ping); clearInterval(this.pump); clearTimeout(this.fail);
      try { this.peer && this.peer.destroy(); } catch (e) { }
    }
  }

  // an invite link opened: #join=CODE
  const hashJoin = (() => { const m = /[#&]join=([A-Za-z0-9-]+)/.exec(location.hash); return m ? cleanCode(m[1]) : null; })();

  const api = {
    p2p: true,
    onwarn: null,
    ready: Promise.resolve(ok),
    get available() { return ok; },
    games: () => [],
    onChange(f) { watchers.add(f); },
    advertise, unadvertise,
    update() { },
    get hosting() { return !!H; },
    get code() { return H && H.open ? H.code : null; },
    inviteLink() { return H && H.open ? location.href.split("#")[0] + "#join=" + H.code : null; },
    pendingJoin: hashJoin,
    hostStats() { return H ? { guests: H.guests.size, direct: H.guests.size, rtc: "direct", ups: 20, lanes: 0, kb: 0 } : null; },
    connect: (gm, name) => new P2PSocket(gm, name),
    cleanCode,
  };
  return api;
})();
