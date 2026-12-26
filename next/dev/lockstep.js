// Lockstep online play under test, headless: one host and N guests, each a separate "machine" (its own copy of
// sim_bundle.js in its own V8 context, as each player's Web Worker is), wired together by a simulated network with
// latency, jitter, loss and reordering, on a virtual clock (so a 10-minute game takes as long as the CPU needs, and
// every run is the same). The wiring copies what p2p.js does between the host's worker and a guest's page and
// worker: turns go over both the reliable and the unreliable channel, everything else over the reliable one; a guest
// page's commands go through its own worker (which tags them with their tick) to the host.
// Each human seat is played by a bot that clicks about through its page's snapshots (moves, attack-moves, stops,
// training); the other seats are the game's own computer players. It checks that every machine's hash agrees with
// the host's at every second, that the host never reports a desync, and measures the delay from a click to the tick
// its command is applied on the clicker's own machine.
//   node dev/lockstep.js                       the suite: several network conditions and incidents (see SUITE)
//   node dev/lockstep.js --rtt 200 --jitter 40 --loss 0.05 --guests 2 --minutes 10 [--ais 2] [--map TF]
//                        [--desync 3000] [--stall 2000:8000] [--leave 1:5000] [--seed n]  one run
//   node dev/lockstep.js latency               command-to-effect delay at 0, 50, 100 and 200 ms round trip
//   node dev/lockstep.js traces                links that change over time (TRACES), with the input delay each second
// Exit code 1 on any failure.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const DIR = path.resolve(opt("dir", path.join(__dirname, "..")));
const SRC = fs.readFileSync(path.join(DIR, "sim_bundle.js"), "utf8");
const DATA = fs.readFileSync(path.join(DIR, "data.json"), "utf8");

// ------------------------------------------------------------------------------------------------ virtual time
let now = 0, evseq = 0;
const evq = [];                     // binary heap of [time, seq, fn]
function at(t, fn) {
  const it = [Math.max(t, now), evseq++, fn];
  evq.push(it);
  let i = evq.length - 1;
  while (i > 0) { const p = (i - 1) >> 1; if (less(evq[i], evq[p])) { [evq[i], evq[p]] = [evq[p], evq[i]]; i = p; } else break; }
  return it;
}
function less(a, b) { return a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]); }
function pop() {
  const top = evq[0], last = evq.pop();
  if (evq.length) {
    evq[0] = last; let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1; let m = i;
      if (l < evq.length && less(evq[l], evq[m])) m = l;
      if (r < evq.length && less(evq[r], evq[m])) m = r;
      if (m === i) break;
      [evq[i], evq[m]] = [evq[m], evq[i]]; i = m;
    }
  }
  return top;
}
function run_until(t, stop) {
  while (evq.length && evq[0][0] <= t) {
    const [tt, , fn] = pop();
    now = tt;
    if (fn.cancelled) continue;
    fn();
    if (stop && stop()) return;
  }
  now = t;
}
function lcg(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// One machine: a fresh copy of the simulation module (sim_bundle.js is one closure: loading it again gives a new
// set of module state, rooms and caches, as another player's worker has). All copies share this process's globals,
// whose clock and timers are the virtual ones. (A separate vm context per machine would be cleaner, but its global
// lookups are many times slower.)
const timers = new Map();
let tid = 1;
globalThis.performance = { now: () => now };
globalThis.setTimeout = (fn, ms) => { const id = tid++; const ev = at(now + Math.max(1, ms || 0), () => { timers.delete(id); fn(); }); timers.set(id, ev); return id; };
globalThis.clearTimeout = (id) => { const ev = timers.get(id); if (ev) { ev[2].cancelled = true; timers.delete(id); } };
globalThis.GAME_DATA = JSON.parse(DATA);
globalThis.self = globalThis;
function machine(name, seed) {
  const r = lcg(seed);
  Math.random = r;                    // (each machine's lobby stream: seeded, so runs repeat)
  vm.runInThisContext(SRC, { filename: name + "/sim_bundle.js" });
  const SIM = globalThis.SIM;
  // every machine records its own hash each second, and when each tagged command was applied (for the delay)
  const hashes = new Map(), applied = new Map(), applied_k = new Map();
  const G = SIM.Game.prototype, st = G.step_turn;
  G.step_turn = function (list) {
    st.call(this, list);
    for (const [, m] of list || []) if (m && m.n != null && !applied.has(m.n)) { applied.set(m.n, now); applied_k.set(m.n, this.tick); }
    if (this.tick % 30 === 0) hashes.set(this.tick, this.hash());
  };
  return { name, SIM, hashes, applied, applied_k };
}
let QUIET = !argv.includes("--verbose");

// a one-way link: the reliable channel keeps order (a lost packet holds up everything behind it until it is sent
// again), the unreliable one loses and reorders. The conditions can follow a trace over time (TRACES): the round
// trip, jitter and loss of the moment, and freezes (nothing gets through; what was sent arrives when it ends).
class Link {
  constructor(o, rnd) { this.o = o; this.rnd = rnd; this.last = 0; }
  net() { return this.o.trace ? TRACES[this.o.trace](now - 3200, this.o) : this.o; }
  delay(c) { const f = c.freeze ? c.freeze - now : 0; return f + c.rtt / 2 + c.jitter * this.rnd() + (this.rnd() < (c.spike || 0) ? c.rtt + 100 * this.rnd() : 0); }
  rel(fn) {
    const c = this.net();
    let t = now + this.delay(c);
    if (this.rnd() < c.loss) t += Math.max(200, c.rtt * 1.5);     // a retransmission
    this.last = t = Math.max(t, this.last);
    at(t, fn);
  }
  unrel(fn) {
    const c = this.net();
    if (this.rnd() < c.loss) return;
    at(now + this.delay(c), fn);
  }
}
// recorded-style link conditions over game time t (ms): {rtt, jitter, loss, freeze: end of a freeze in progress}
const TRACES = {
  // a mobile-ish link that swings between 80 and 300 ms over half a minute, with jitter that grows with it
  swing: (t) => { const a = 0.5 - 0.5 * Math.cos(t / 30000 * 2 * Math.PI), rtt = 80 + 220 * a * a; return { rtt, jitter: 15 + rtt / 8, loss: 0.01 }; },
  // 120 ms, and every 15 s a second and a half of bursty loss (half the packets)
  bursts: (t) => ({ rtt: 120, jitter: 25, loss: t % 15000 > 10000 && t % 15000 < 11500 ? 0.5 : 0.005 }),
  // 80 ms, and every 30 s the link freezes for a second (a Wi-Fi scan, a congested router): it all comes at once after
  freeze: (t) => { const p = t % 30000, f = p > 20000 && p < 21000 ? now + (21000 - p) : 0; return { rtt: 80, jitter: 15, loss: 0.005, freeze: f }; },
};

// ------------------------------------------------------------------------------------------------ one game
function play(o) {
  now = 0; evq.length = 0;
  const rnd = lcg(o.seed * 7919 + 1);
  const H = machine("host", o.seed);
  const res = { desync_msgs: [], fails: [], lat: { host: [], guest: [] }, stalls: 0, resyncs: 0, kicked: 0, due: new Map(), dtrace: [] };
  let cmdN = 0;
  const pages = [];
  // a page: what it holds (its latest snapshot, its seat) and a bot that plays its seat
  function page(name, sendFn) {
    const p = { name, snap: null, you: null, started: false, room: null, msgs: [], sendFn, left: false, sent: new Map(), lw: 0 };
    p.on = (m) => {
      if (m.t === "room") p.room = m;
      else if (m.t === "start") { p.started = true; p.you = m.you; p.sendFn({ t: "ready" }); }
      else if (m.t === "s") { p.snap = m; if (m.lw) p.lw++; }
      else if (m.t === "msg") { p.msgs.push(m.text); if (/^Desync/.test(m.text)) res.desync_msgs.push(`${name} @${Math.round(now)}: ${m.text}`); }
      else if (m.t === "desync") { if (m.report.side === "guest") res.resyncs++; }
      else if (m.t === "replay") p.replay = m.replay;
    };
    pages.push(p);
    return p;
  }
  function bot(p, who) {
    const brnd = lcg(o.seed * 31 + pages.indexOf(p) + 5);
    const tickle = () => {
      if (p.left) return;
      const s = p.snap;
      if (p.started && s && s.k > 0 && !s.cd && !s.wait && !s.pz) {
        const mine = s.e.filter((a) => a[2] === p.you);
        const units = mine.filter((a) => !/hall|grove|heart|foundry|barracks|depot|pump|house|tower|tenement|works|roost/.test(a[1]));
        const r = brnd(), n = ++cmdN;
        let m = null;
        if (units.length) {
          const pick = units.filter(() => brnd() < 0.3).map((a) => a[0]);
          const ids = pick.length ? pick : [units[0][0]];
          const ref = units[Math.floor(brnd() * units.length)];
          const x = ref[3] + (brnd() - 0.5) * 400, y = ref[4] + (brnd() - 0.5) * 400;
          if (r < 0.45) m = { c: "amove", ids, x, y };
          else if (r < 0.75) m = { c: "move", ids, x, y, q: brnd() < 0.2 };
          else if (r < 0.82) m = { c: "stop", ids };
          else if (r < 0.86) m = { c: "hold", ids };
        }
        if (!m) {
          const hall = mine.find((a) => /hall|grove/.test(a[1]));
          if (hall) m = { c: "train", ids: [hall[0]], kind: hall[1] === "hall" ? "engineer" : "sprig" };
        }
        if (m) { m.n = n; p.sent.set(n, { t: now, who }); p.sendFn(Object.assign({ t: "cmd" }, m)); }
      }
      at(now + o.click * (0.5 + brnd()), tickle);
    };
    at(now + 500, tickle);
  }

  // the host's archivist (worker.js): a copy of the game on a machine of its own, fed each turn, that serializes when a
  // guest needs the whole game; the host itself must never serialize (--no-arch: without one, as when the browser
  // has no nested workers)
  res.host_ser = 0; res.arch_ms = [];
  const hser = H.SIM.Game.prototype.serialize;
  H.SIM.Game.prototype.serialize = function () { res.host_ser++; return hser.call(this); };
  if (!argv.includes("--no-arch")) H.SIM.LocalServer.archivist((spec) => {
    const AM = machine("arch", o.seed + 7), A = AM.SIM.LocalServer.archive(spec);
    globalThis.SIM = H.SIM;
    let closed = false;
    return {
      feed: (k, c) => { const t = JSON.stringify(c); at(now, () => { if (!closed) A.feed(k, JSON.parse(t)); }); },
      catchup: (log, K) => { const t = JSON.stringify(log); at(now, () => { if (!closed) A.catchup(JSON.parse(t), K); }); },
      save: (f) => at(now, () => { if (closed) return; const t0 = Date.now(), s = A.save(); const ms = Date.now() - t0; res.arch_ms.push(ms); at(now + ms, () => f(s.k, s.st)); }),
      close: () => { closed = true; },
    };
  });
  // the host: its page and its worker's server
  let hostSrv;
  const hp = page("host", (m) => { const t = JSON.stringify(m); at(now, () => hostSrv.receive(JSON.parse(t))); });
  // (snapshots are handed over as they are: the page only reads them, and copying 60 a second costs the most here)
  hostSrv = new H.SIM.LocalServer((m) => { if (m.t === "s") { at(now, () => hp.on(m)); return; } const t = JSON.stringify(m); at(now, () => hp.on(JSON.parse(t))); });
  // the guests: a machine each, the host's server for them, two links
  const guests = [];
  for (let i = 0; i < o.guests; i++) {
    const M = machine("g" + i, o.seed + 100 + i);
    const g = { i, M, up: new Link(o, lcg(o.seed * 13 + i * 2 + 1)), down: new Link(o, lcg(o.seed * 17 + i * 2 + 2)), ls: false, frozen: false, rtt: 0 };
    // (g.epoch: a lost connection ends one; what was still on the way for it is lost with it)
    g.epoch = 0;
    const toHost = (m) => { const t = JSON.stringify(m), ep = g.epoch; g.up.rel(() => { if (g.gone || ep !== g.epoch) return; g.remote.receive(JSON.parse(t)); }); };
    // the guest's page: commands and replays go to its own worker once its game runs, the rest to the host
    g.page = page("g" + i, (m) => {
      if (g.ls && (m.t === "cmd" || m.t === "replay")) { const t = JSON.stringify(m); at(now, () => g.worker.receive(JSON.parse(t))); }
      else toHost(m);
    });
    // its own worker (the copy of the game): its output to its page, or (__host) to the host
    g.worker = new M.SIM.LocalServer((m) => {
      if (m.t === "s") { at(now, () => g.page.on(m)); return; }
      const t = JSON.stringify(m);
      at(now, () => {
        const x = JSON.parse(t);
        if (x.__host) {
          delete x.__host;
          if (x.t === "cmd" && x.n != null) res.due.set(x.n, x.k);
          // (__u: the unreliable channel, for the guest's heartbeats with its unacknowledged commands)
          if (x.__u) { delete x.__u; const ep = g.epoch; if (!g.gone) g.up.unrel(() => { if (!g.gone && ep === g.epoch) g.remote.receive(JSON.parse(JSON.stringify(x))); }); }
          else if (!g.gone) toHost(x);
        } else g.page.on(x);
      });
    });
    // what the host's worker sends this guest: turns on both channels, the rest on the reliable one
    const onHost = (m) => {
      if (g.gone) return;
      if (m.t === "start" && m.ls) { g.ls = true; g.worker.receive({ t: "ls_start", spec: m.ls.spec, you: m.you, D: m.ls.D }); g.page.on(m); }
      else if (/^(ls|lsst|lsstate|lsdesync)$/.test(m.t)) g.worker.receive(m);
      else if (m.t === "kicked") { res.kicked++; g.gone = true; g.worker.receive({ t: "ls_stop" }); }
      else g.page.on(m);
    };
    g.connect = () => {
      const ep = g.epoch;
      g.remote = new H.SIM.LocalServer((m) => {
        const t = m.__raw || JSON.stringify(m), deliver = () => { if (ep === g.epoch) onHost(JSON.parse(t)); };
        if (m.t === "ls") { g.down.rel(deliver); g.down.unrel(deliver); } else g.down.rel(deliver);
      }, { remote: true });
    };
    g.connect();
    // p2p.js's ping: a round trip each second, told to the worker
    const ping = () => {
      if (g.gone) return;
      const t0 = now;
      g.up.rel(() => g.down.rel(() => { g.rtt = now - t0; g.worker.receive({ t: "ls_rtt", ms: g.rtt }); }));
      at(now + 1000, ping);
    };
    at(1000, ping);
    guests.push(g);
  }

  // the lobby: the host makes a room and adds Automatons, the guests join, the host starts
  hp.sendFn({ t: "hello", name: "Host" });
  hp.sendFn({ t: "create", name: "Lockstep test" });
  run_until(50);
  const rid = hp.room.id;
  for (const g of guests) { g.page.sendFn({ t: "hello", name: "Guest" + g.i }); g.page.sendFn({ t: "join", id: rid }); }
  run_until(3000);
  for (let a = 0; a < o.ais; a++) hp.sendFn({ t: "addAI" });
  run_until(3100);
  const seats = hp.room.slots.length;
  hp.room.slots.forEach((s, i) => { if (i % 2) hp.sendFn({ t: "faction", i, faction: "court" }); });
  if (o.map) hp.sendFn({ t: "map", id: o.map });
  if (o.coopMode) hp.sendFn({ t: "mode", mode: "coop" });
  run_until(3200);
  hp.sendFn({ t: "start" });
  if (o.click > 0) for (const p of pages) bot(p, p === hp ? "host" : "guest");

  // incidents
  if (o.desync) at(3200 + o.desync, () => {
    // corrupt the first guest's copy: one of its own units loses a little health on that machine only
    const lsc = guests[0].worker.lsc, e = lsc && [...lsc.g.ents.values()].find((x) => !x.is_res && !x.is_bld && !x.dead);
    if (e) e.hp -= 3;
  });
  if (o.stall) {
    // the first guest's machine stops for a while (a hidden tab, a slow machine): its timers wait
    const [a, b] = o.stall;
    at(3200 + a, () => { const w = guests[0].worker.lsc; if (w) { w.stop(); at(3200 + b, () => { w.stopped = false; w.last = now; w.iter(); }); } });
  }
  if (o.leave) {
    const [gi, t] = o.leave;
    at(3200 + t, () => { guests[gi].page.sendFn({ t: "leave" }); guests[gi].left = true; guests[gi].page.left = true; at(now + 2000, () => { guests[gi].gone = true; guests[gi].worker.receive({ t: "ls_stop" }); }); });
  }
  if (o.drop) at(3200 + o.drop, () => hp.sendFn({ t: "drop" }));
  if (o.reconnect) {
    // the connection to a guest is lost (the host's p2p closes its server for it, the guest's page stops its copy);
    // later the guest comes back with the same name and joins the same room
    const [gi, a, b] = o.reconnect, g = guests[gi];
    at(3200 + a, () => { g.epoch++; g.remote.close(); g.ls = false; g.worker.receive({ t: "ls_stop" }); g.page.started = false; });
    at(3200 + b, () => { g.epoch++; g.connect(); g.page.sendFn({ t: "hello", name: "Guest" + gi }); g.page.sendFn({ t: "join", id: rid }); });
  }

  // the input delay over time, as the first guest has it (the host's), each second
  const sample = () => { const w = guests[0] && guests[0].worker.lsc; res.dtrace.push(w ? w.D : null); at(now + 1000, sample); };
  at(3200, sample);
  const end = 3200 + o.minutes * 60000;
  run_until(end, () => false);
  // the replays: the host's, and a guest's (from its own copy), must be the same commands and play back to the hash
  hp.sendFn({ t: "replay" });
  const g0 = guests.find((g) => !g.gone && g.worker.lsc);
  if (g0) g0.page.sendFn({ t: "replay" });
  run_until(end + 10);
  if (!hp.replay) res.fails.push("the host gave no replay");
  else {
    const R = machine("replay", 1), rp = JSON.parse(JSON.stringify(hp.replay)), turns = new Map(rp.log);
    const g = R.SIM.make_game(rp.spec, () => {}, () => {});
    while (g.tick < rp.ticks) g.step_turn(turns.get(g.tick + 1) || []);
    res.replay_ok = g.hash() === rp.hash;
    if (!res.replay_ok && !o.desync) res.fails.push("the host's replay does not play back to its hash");
    if (g0 && g0.page.replay) {
      const a = JSON.stringify(hp.replay.log.filter(([k]) => k <= g0.page.replay.ticks)), b = JSON.stringify(g0.page.replay.log);
      if (a !== b) res.fails.push("a guest's replay has other commands than the host's");
    }
  }
  // the verdict: every guest's hash at every second it reached against the host's, and no desync reported
  const hk = [...H.hashes.keys()];
  res.host_ticks = hk.length ? hk[hk.length - 1] : 0;
  for (const g of guests) {
    let n = 0, bad = null;
    for (const [k, h] of g.M.hashes) {
      if (!H.hashes.has(k)) continue;
      n++;
      if (H.hashes.get(k) !== h && bad == null) bad = k;
    }
    g.checked = n;
    if (bad != null && !o.desync) res.fails.push(`guest ${g.i}: hash differs from the host's at tick ${bad}`);
    // after a forced desync the resync must make them agree again by the end, and so after a reconnection
    if (o.desync || o.reconnect) {
      const ks = [...g.M.hashes.keys()].filter((k) => H.hashes.has(k)), last = ks[ks.length - 1];
      if (last == null || H.hashes.get(last) !== g.M.hashes.get(last)) res.fails.push(`guest ${g.i}: still differs at the end (tick ${last})`);
    }
    g.ticks = g.worker.lsc ? g.worker.lsc.g.tick : 0;
  }
  if (!o.desync && res.desync_msgs.length) res.fails.push("desync reported: " + res.desync_msgs[0]);
  if (o.desync && !res.desync_msgs.length) res.fails.push("the forced desync was not detected");
  if (o.desync && !res.resyncs) res.fails.push("the desynced guest got no report / resync");
  // the delay from a click to its command applied on the clicker's own machine
  for (const p of pages) {
    const M = p === hp ? H : guests[pages.indexOf(p) - 1]?.M;
    if (!M) continue;
    for (const [n, s] of p.sent) if (M.applied.has(n)) res.lat[s.who].push(M.applied.get(n) - s.t);
  }
  // guest commands applied after the tick they were due (too late for it)
  let due = 0, late = 0;
  for (const [n, k] of res.due) if (H.applied_k.has(n)) { due++; if (H.applied_k.get(n) > k) late++; }
  res.late = due ? late / due : 0;
  res.guests = guests.map((g) => ({ ticks: g.ticks, checked: g.checked, D: g.worker.lsc ? g.worker.lsc.D : null, B: g.worker.lsc ? g.worker.lsc.B : null }));
  res.lw = pages.map((p) => p.lw);
  res.seats = seats;
  return res;
}

// the delay trace, run-length: "5x12 6x3" is 5 ticks for 12 s, then 6 for 3 s
function dtrace_str(a) {
  const out = [];
  for (const d of a) { const l = out[out.length - 1]; if (l && l[0] === d) l[1]++; else out.push([d, 1]); }
  return out.map(([d, n]) => n > 1 ? d + "x" + n : String(d)).join(" ");
}
const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))]; };
const fmt = (a) => a.length ? `median ${pct(a, 0.5).toFixed(0)} ms, 90% ${pct(a, 0.9).toFixed(0)} ms (${a.length})` : "none";

function base(o) {
  return Object.assign({ rtt: 60, jitter: 10, loss: 0, spike: 0, guests: 2, ais: 2, minutes: 10, click: 400, seed: 1, map: null,
                         desync: 0, stall: null, leave: null, drop: 0, reconnect: null }, o);
}
function report(name, o, r, wall) {
  const ok = !r.fails.length;
  console.log(`${ok ? "ok  " : "FAIL"} ${name.padEnd(26)} ${o.trace ? "trace " + o.trace : `rtt ${o.rtt} jitter ${o.jitter} loss ${o.loss}`}  ${o.guests} guests + ${o.ais} AI  ` +
    `host tick ${r.host_ticks}, guests ${r.guests.map((g) => g.ticks + "/" + g.checked + "h D" + g.D + " B" + g.B).join(", ")}  ` +
    `click->effect guest ${fmt(r.lat.guest)}; host ${fmt(r.lat.host)}` + (r.resyncs ? `  resyncs ${r.resyncs}` : "") + (r.kicked ? `  dropped ${r.kicked}` : "") +
    (o.stall ? `  waiting shown ${r.lw.join("/")} snapshots` : "") + `  late ${(100 * r.late).toFixed(1)}%` +
    (r.arch_ms.length || r.host_ser ? `  whole game sent ${r.arch_ms.length + r.host_ser}x (archivist ${r.arch_ms.map((x) => x + " ms").join(", ") || "-"}, host serialized ${r.host_ser}x)` : "") + `  (${wall.toFixed(0)} s)`);
  if (o.trace || argv.includes("--dtrace")) console.log("     delay each second: " + dtrace_str(r.dtrace));
  for (const f of r.fails) console.log("     " + f);
  return ok;
}

const SUITE = [
  ["lan", { rtt: 2, jitter: 1 }],
  ["good 50 ms", { rtt: 50, jitter: 8 }],
  ["poor 200 ms, jitter, loss", { rtt: 200, jitter: 60, loss: 0.05, spike: 0.02 }],
  ["three guests, 120 ms", { rtt: 120, jitter: 30, loss: 0.02, guests: 3, ais: 1, map: "TF" }],
  ["six seats, 80 ms", { rtt: 80, jitter: 20, loss: 0.02, guests: 3, ais: 2, map: "HX", minutes: 6 }],
  ["heavy loss and reorder", { rtt: 100, jitter: 90, loss: 0.15, spike: 0.05, minutes: 6 }],
  ["forced desync, resync", { rtt: 80, jitter: 10, desync: 90000, minutes: 5 }],
  ["guest stalls 6 s", { rtt: 60, jitter: 10, stall: [60000, 66000], minutes: 4 }],
  ["guest stalls, dropped", { rtt: 60, jitter: 10, stall: [60000, 200000], drop: 85000, minutes: 4 }],
  ["guest reconnects after 20 s", { rtt: 80, jitter: 15, reconnect: [0, 60000, 80000], minutes: 4 }],
  ["co-op guest reconnects", { rtt: 80, jitter: 15, guests: 1, ais: 0, coop: true, reconnect: [0, 60000, 80000], minutes: 4 }],
  ["trace: swing 80-300 ms", { trace: "swing", rtt: 0, jitter: 0, minutes: 2 }],
  ["trace: loss bursts", { trace: "bursts", rtt: 0, jitter: 0, minutes: 2 }],
  ["trace: one-second freezes", { trace: "freeze", rtt: 0, jitter: 0, minutes: 2 }],
  ["guest leaves (co-op)", { rtt: 60, jitter: 10, guests: 1, ais: 0, map: null, coop: true, leave: [0, 120000], minutes: 5 }],
];

(async () => {
  const mode = argv[0] && !argv[0].startsWith("--") ? argv[0] : (argv.some((a) => a.startsWith("--")) ? "one" : "suite");
  let ok = true;
  if (mode === "suite") {
    // each case in a process of its own, several at once (--jobs)
    const only = opt("only", null), jobs = Number(opt("jobs", 6)), { spawn } = require("child_process");
    const cases = SUITE.map((c, i) => i).filter((i) => !only || SUITE[i][0].includes(only));
    let k = 0;
    await Promise.all(Array.from({ length: Math.min(jobs, cases.length) }, async () => {
      while (k < cases.length) {
        const i = cases[k++];
        const out = await new Promise((res) => {
          const p = spawn(process.execPath, [__filename, "__case", String(i), "--dir", DIR], { stdio: ["ignore", "pipe", "inherit"] });
          let t = ""; p.stdout.on("data", (d) => { t += d; }); p.on("exit", (code) => res([code, t]));
        });
        process.stdout.write(out[1].split("\n").filter((l) => !/^lockstep: /.test(l)).join("\n"));
        if (out[0] !== 0) ok = false;
      }
    }));
  } else if (mode === "__case") {
    const [name, o0] = SUITE[Number(argv[1])], o = base(o0);
    if (o.coop) o.map = null;
    const t = Date.now(), r = o.coop ? play_coop(o) : play(o);
    ok = report(name, o, r, (Date.now() - t) / 1000);
  } else if (mode === "traces") {
    for (const [name, o0] of SUITE.filter(([n]) => n.startsWith("trace"))) {
      const o = base(o0), t = Date.now();
      ok = report(name, o, play(o), (Date.now() - t) / 1000) && ok;
    }
  } else if (mode === "latency") {
    for (const rtt of [0, 50, 100, 200]) {
      const o = base({ rtt, jitter: rtt / 10, guests: 1, ais: 1, minutes: Number(opt("minutes", 3)), click: 300 });
      const t = Date.now(), r = play(o);
      ok = report("latency rtt " + rtt, o, r, (Date.now() - t) / 1000) && ok;
    }
  } else {
    const o = base({ rtt: Number(opt("rtt", 60)), jitter: Number(opt("jitter", 10)), loss: Number(opt("loss", 0)), spike: Number(opt("spike", 0)),
                     guests: Number(opt("guests", 2)), ais: Number(opt("ais", 2)), minutes: Number(opt("minutes", 10)), seed: Number(opt("seed", 1)),
                     map: opt("map", null), desync: Number(opt("desync", 0)), drop: Number(opt("drop", 0)),
                     stall: opt("stall", null) ? opt("stall").split(":").map(Number) : null, leave: opt("leave", null) ? opt("leave").split(":").map(Number) : null,
                     reconnect: opt("reconnect", null) ? opt("reconnect").split(":").map(Number) : null, trace: opt("trace", null) });
    const t = Date.now();
    ok = report("run", o, play(o), (Date.now() - t) / 1000);
  }
  console.log(ok ? "lockstep: all passed" : "lockstep: FAILED");
  process.exit(ok ? 0 : 1);
})();

// a co-op mission with one guest: the same wiring, the room put in co-op mode first
function play_coop(o) {
  const orig = play;
  return orig(Object.assign({}, o, { coopMode: true }));
}
