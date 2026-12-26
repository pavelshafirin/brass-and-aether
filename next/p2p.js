// Online games for the standalone edition (an ordinary web page, outside claude.ai): browsers connect directly with
// WebRTC. PeerJS's free public server introduces them (and relays through its TURN servers when a network won't
// allow a direct connection). Same interface as net.js, so game.js doesn't care which one is loaded.
//   The host gets a short game code (its peer id is "brassaether-" + code) and an invite link (#join=CODE).
//   A guest opens two data channels to it: "rel" (reliable, in order) for every message both ways, and "snap"
//   (unreliable) for the turns and the guest's heartbeats, which carry its commands again: what matters for the
//   delay goes on both, repeated in the next few messages, so one lost on the unreliable channel costs nothing and
//   the reliable copy fills any longer gap.
// Games are lockstep (see the top of the server.js section of sim_bundle.js): every player's machine runs the game.
// The host's worker is the relay and clock; a guest gets the start with the game's settings, starts its own worker
// (a LocalSocket, as for a game of one's own) and feeds it the host's turns; that worker makes the guest page's
// snapshots and tags the page's commands with their tick before they go to the host. Only commands, turns, hash
// checks and room messages cross the network; a desync resync sends the host's whole game once (deflated, in pieces).
// Everything a guest sends goes through the host's server checks like any client's.
// For tests, ?netsim=RTT,JITTER,LOSS (ms, ms, 0..1) in the page's address holds back what this page sends by half the
// round trip plus up to JITTER, loses LOSS of the unreliable messages, and delays as many reliable ones by a resend.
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

  // ---- the test switch: artificial latency, jitter and loss on what this page sends (see the top)
  const NETSIM = (() => {
    const m = /[?&]netsim=([\d.]+),?([\d.]*),?([\d.]*)/.exec(location.search);
    return m ? { rtt: +m[1], jitter: +(m[2] || 0), loss: +(m[3] || 0) } : null;
  })();
  if (NETSIM) console.warn("netsim: sending with", NETSIM);
  const relLast = new WeakMap();
  // send on a channel, through the test switch when it is on (reliable: in order, a lost one costs a resend)
  function chSend(ch, text, reliable) {
    if (!NETSIM) { ch.send(text); return; }
    let d = NETSIM.rtt / 2 + NETSIM.jitter * Math.random();
    if (Math.random() < NETSIM.loss) { if (!reliable) return; d += Math.max(200, NETSIM.rtt * 1.5); }
    let t = performance.now() + d;
    if (reliable) { t = Math.max(t, relLast.get(ch) || 0); relLast.set(ch, t); }
    setTimeout(() => { try { if (ch.open !== false) ch.send(text); } catch (e) { } }, t - performance.now());
  }
  // a big message on the reliable channel: deflated and in pieces ({"__part": id, i, n, z}), put together on arrival
  const PART = 16000;
  let partId = 0;
  async function sendBig(ch, text) {
    const b = canZip ? await zip(text) : null, body = b || text, id = ++partId, n = Math.ceil(body.length / PART);
    for (let i = 0; i < n; i++) chSend(ch, JSON.stringify({ __part: id, i, n, z: !!b, d: body.slice(i * PART, (i + 1) * PART) }), true);
  }
  function takePart(store, m, done) {
    let p = store.get(m.__part);
    if (!p) store.set(m.__part, p = { got: 0, parts: new Array(m.n) });
    if (p.parts[m.i] == null) { p.parts[m.i] = m.d; p.got++; }
    if (p.got < m.n) return;
    store.delete(m.__part);
    const body = p.parts.join("");
    (m.z ? unzip(body) : Promise.resolve(body)).then(done).catch((e) => console.warn("online: a big message failed", e));
  }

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
      // on the unreliable channel, only a guest's heartbeats (with its commands not yet acknowledged)
      if (conn === g.snap && g.opened && typeof d === "string" && d.length < 20000 && d.startsWith('{"t":"lsh"')) { h.sock.sendRemote(gid, d); return; }
      if (conn !== g.rel || typeof d !== "string" || d.length > 20000) return;
      if (d.startsWith('{"__ping"')) { chSend(conn, d.replace("__ping", "__pong"), true); return; }   // the guest timing its round trip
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
      if (!g.rel || !g.rel.open) return;
      if (text.startsWith('{"t":"ls",')) {
        // a turn: on both channels (the unreliable one is quicker past a lost packet, the reliable one never misses)
        const dc = g.snap && g.snap.open && g.snap.dataChannel;
        if (dc && dc.bufferedAmount < 64 * 1024) chSend(g.snap, text, false);
        chSend(g.rel, text, true);
      } else if (text.length > PART) {
        sendBig(g.rel, text);                       // (a whole game, for a resync)
      } else {
        chSend(g.rel, text, true);
        // dropped by the host for falling behind: let the message go, then close
        if (text.startsWith('{"t":"kicked"')) setTimeout(() => { try { g.rel.close(); } catch (e) { } }, 1500);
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
      this.sim = null; this.simQ = null; this.ld = null; this.parts = new Map(); this.hops = [];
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
          this.ping = setInterval(() => { try { chSend(this.rel, JSON.stringify({ __ping: performance.now() }), true); } catch (e) { } }, 1000);
          this.pump = setInterval(() => this.release(), 8);
        });
        this.rel.on("data", (d) => this.onRelData(d));
        this.rel.on("close", () => this.drop("The host left the game."));
        this.rel.on("error", () => this.drop("Lost the connection to the host."));
      });
    }
    status(t) { if (this.onstatus) { try { this.onstatus(t); } catch (e) { } } }
    send(text) {
      if (this.closed) return;
      // in a game, commands (and the replay) go to our own copy of it first: it tags them with their tick (and it
      // makes this page's snapshots: snapd asks for them as deltas)
      if (this.sim && /^\{"t":"(cmd|replay|snapd)"/.test(text)) { this.toSim(text); return; }
      this.toHost(text);
    }
    toHost(text) {
      if (this.closed || !this.rel || !this.rel.open) return;
      try { chSend(this.rel, text, true); } catch (e) { }
    }
    onRelData(d) {
      if (typeof d !== "string") return;
      // the game's own traffic (turns, the room's state, a resync) straight on to our copy, unread: the page's main
      // thread is shared with drawing, and every millisecond here is one the next turn waits
      if (this.sim && d.startsWith('{"t":"ls')) { this.toSim(d); return; }
      if (d.startsWith('{"__pong"')) {
        try {
          this.rtts.push(performance.now() - JSON.parse(d).__pong); while (this.rtts.length > 10) this.rtts.shift();
          if (this.sim) this.toSim(JSON.stringify({ t: "ls_rtt", ms: this.rtts.reduce((a, b) => a + b, 0) / this.rtts.length }));
        } catch (e) { }
        return;
      }
      let m;
      try { m = JSON.parse(d); } catch (e) { return; }
      if (m && m.__part) { takePart(this.parts, m, (t) => this.onRelData(t)); return; }
      this.fromHost(m, d);
    }
    onSnapData(d) {
      if (typeof d !== "string") return;
      if (d[0] === "z") { unzip(d.slice(1)).then((t) => this.takeSnap(JSON.parse(t))).catch(() => { }); return; }
      if (d.startsWith('{"t":"ls')) { if (this.sim) this.toSim(d); return; }
      let m;
      try { m = JSON.parse(d); } catch (e) { return; }
      this.takeSnap(m);
    }
    // what the host sends: the game's start (and with it our own copy of the game), turns and the room's state for
    // that copy, the rest for the page
    fromHost(m, text) {
      if (!m) return;
      if (m.t === "s") { this.takeSnap(m); return; }        // (a host that still sends snapshots)
      if (m.t === "start") {
        this.you = m.you;
        if (m.ls) this.startSim(m);
      }
      if (/^(ls|lsst|lsstate|lsdesync)$/.test(m.t)) { if (this.sim) this.toSim(text); return; }
      if (m.t === "kicked") { this.drop(m.text || "The host dropped you from the game."); return; }
      if (m.t === "room" && !m.started) this.stopSim();      // back in the room: the game is over
      if (this.onmessage) this.onmessage({ data: m });
    }
    // our own copy of the game: a worker like the one a game of our own runs in (LocalSocket, local.js)
    startSim(m) {
      this.stopSim();
      const sim = this.sim = new LocalSocket();
      this.simQ = [JSON.stringify({ t: "ls_start", spec: m.ls.spec, you: m.you, D: m.ls.D })];
      sim.onopen = () => { if (this.sim !== sim) return; const q = this.simQ; this.simQ = null; for (const t of q) sim.send(t); };
      sim.onmessage = (ev) => { if (this.sim === sim) this.fromSim(ev.data, ev.fv); };
    }
    stopSim() {
      if (!this.sim) return;
      try { this.sim.close(); } catch (e) { }
      this.sim = null; this.simQ = null;
    }
    toSim(text) { if (this.simQ) this.simQ.push(text); else if (this.sim) this.sim.send(text); }
    fromSim(text, fv) {
      if (text.charCodeAt(0) === 1) {
        // for the host, marked by our worker (worker.js): sent on as it is; how long it waited for this thread is
        // kept for the connection panel (hop)
        const s = text.indexOf("\u0002"), body = text.slice(s + 1);
        this.hops.push(performance.timeOrigin + performance.now() - Number(text.slice(2, s)));
        if (this.hops.length > 300) this.hops.shift();
        if (text[1] === "u" && this.snap && this.snap.open) { try { chSend(this.snap, body, false); } catch (e) { } }
        else this.toHost(body);
        return;
      }
      let m;
      try { m = JSON.parse(text); } catch (e) { return; }
      if (m.__host) {
        delete m.__host;
        // a heartbeat goes on the unreliable channel (quicker past a lost packet; the next one repeats it)
        if (m.__u) { delete m.__u; if (this.snap && this.snap.open) { try { chSend(this.snap, JSON.stringify(m), false); } catch (e) { } } else this.toHost(JSON.stringify(m)); return; }
        this.toHost(JSON.stringify(m));
        return;
      }
      if (m.t === "s" && m.ld) this.ld = m.ld;
      if (fv && m.fv) m.fv.g = fv;                 // the player's sight grid, beside the snapshot (local.js)
      if (this.onmessage) this.onmessage({ data: m });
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
      // in a lockstep game: the input delay and the turn buffer (ticks) stand for the snapshot buffer
      const buffer = this.ld ? Math.round(this.ld[0] * STEP()) : Math.round(this.lead * STEP());
      return { direct: true, lockstep: !!this.ld, rtc: this.snap && this.snap.open ? "connected" : "connecting", rtt: Math.round(avg), ups: Math.round(this.arrivals.length / 2 * 10) / 10,
        buffer, delay: this.ld ? this.ld[0] : null, turnBuffer: this.ld ? this.ld[1] : null,
        // ms our worker's messages waited for this page's main thread (median, 95%): drawing holds them up
        hop: this.hops.length ? (() => { const a = this.hops.slice().sort((x, y) => x - y); return [Math.round(a[a.length >> 1]), Math.round(a[Math.floor(a.length * 0.95)])]; })() : null,
        stalls: this.stallLog.length, worst: Math.round(Math.max(0, ...this.stallLog.map(([, d]) => d))) };
    }
    drop(reason) {
      if (this.closed) return;
      this.close();
      if (this.onclose) this.onclose({ reason });
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.stopSim();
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
    hostStats() {
      if (!H) return null;
      const a = (typeof LocalSocket === "function" && LocalSocket.hops ? LocalSocket.hops : []).slice().sort((x, y) => x - y);
      return { guests: H.guests.size, direct: H.guests.size, rtc: "direct", ups: 20, lanes: 0, kb: 0,
               hop: a.length ? [Math.round(a[a.length >> 1]), Math.round(a[Math.floor(a.length * 0.95)])] : null };   // (turns' wait for this thread, ms)
    },
    connect: (gm, name) => new P2PSocket(gm, name),
    cleanCode,
  };
  return api;
})();
