// Snapshot deltas: does a page that gets deltas (the simulation's snap_delta, server.js section) see exactly what a
// page getting whole snapshots sees? Whole AI games are played headless; every snapshot goes to two copies of the
// page's own code (snapents.js): A gets it whole, B as a delta, both through JSON as over the wire. After every
// snapshot the two entity maps must be equal field for field (and in the same order), and between snapshots every
// entity must be drawn at the same point (place(), at points between this snapshot and the next, and with the next
// one late). The fog each copy uses is reckoned from its own entities, as on the page. Seat 0 also gets a
// transport now and then that loads its nearest units and unloads them elsewhere, so carried units vanish from the
// rows and come back. Part way through, B also loses a delta (it must ask for a whole one, hold still, then agree
// again), asks for a whole one, and starts over with an empty map (a new game's page, made whole from its rows).
//
//   node dev/snapdelta.js [dir] [--minutes 10] [--only name] [--jobs 4]
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path"), { spawn } = require("child_process");
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = path.resolve(args[0] && !args[0].startsWith("--") ? args[0] : path.join(__dirname, ".."));
const MIN = Number(opt("--minutes", 10)), ONLY = opt("--only", null), JOBS = Number(opt("--jobs", 4));

const SCEN = [
  { name: "hx_6ffa", map: "HX", n: 6, every: 1 },
  { name: "tf_2v2", map: "TF", n: 4, every: 1, teams: true },
  { name: "cf_alone", map: "CF", n: 2, every: 2 },      // (15 snapshots a second, as a game alone)
  { name: "coop_cx", map: "CX", n: 2, every: 1, coop: "hard" },
];

if (!ONLY) {
  // every scenario in its own process
  const todo = SCEN.slice(); let bad = 0, running = 0;
  const next = () => {
    while (running < JOBS && todo.length) {
      const s = todo.shift(); running++;
      const p = spawn(process.execPath, [__filename, dir, "--minutes", String(MIN), "--only", s.name], { stdio: ["ignore", "pipe", "inherit"] });
      let out = ""; p.stdout.on("data", (d) => out += d);
      p.on("exit", (code) => { process.stdout.write(out); if (code) bad++; running--; if (!todo.length && !running) { console.log(bad ? `snapshot deltas: ${bad} FAILED` : "snapshot deltas: all agree"); process.exit(bad ? 1 : 0); } next(); });
    }
  };
  next();
  return;
}

globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"));
const SNAP = require(path.join(dir, "snapents.js"));
const D = GAME_DATA, LS = SIM.LocalServer;
const sc = SCEN.find((s) => s.name === ONLY);
const facs = ["concord", "court"];
const spec = { map: sc.map, seed: 7, rseed: 11, tutorial: false, coop: sc.coop || null, auto: false, teams: !!sc.teams,
  slots: Array.from({ length: sc.n }, (_, i) => ({ name: "AI" + i, ai: true, faction: facs[i % 2], team: sc.teams ? (i < sc.n / 2 ? 0 : 1) : null, hc: 0, level: "hard" })) };
const g = LS.make_game(spec, () => {}, () => {});

// one copy of the page: its rows (snapents.js), its entity map, its fog
function page(name) {
  const P = { name, S: SNAP.make(), ents: new Map(), asked: 0, fog: new Set() };
  const info = (k) => D.units[k] || D.buildings[k] || null;
  // the fog: 4-tile cells within 9 tiles of one of seat 0's own entities (from this copy's own map)
  P.seeFog = () => {
    const f = new Set();
    for (const e of P.ents.values()) {
      if (e.owner !== 0) continue;
      const cx = Math.floor(e.tx / 128), cy = Math.floor(e.ty / 128);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) f.add((cx + dx) * 4096 + cy + dy);
    }
    P.fog = f;
  };
  P.ctx = { now: 0, hz: 30, me: 0, D, info, hpMul: () => 1, ownHit: new Set(), visible: (x, y) => P.fog.has(Math.floor(x / 128) * 4096 + Math.floor(y / 128)),
    attacked() {}, debris() {}, built() {}, refit() {}, anim: () => 0 };
  return P;
}
const A = page("whole"), B = page("delta"), sd = LS.new_snap_delta();
const errs = [];
const eq = (a, b) => {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).filter((k) => a[k] !== undefined), kb = Object.keys(b).filter((k) => b[k] !== undefined);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!eq(a[k], b[k])) return false;
  return true;
};
function compare(what, k) {
  if (errs.length > 8) return;
  const ia = [...A.ents.keys()], ib = [...B.ents.keys()];
  if (ia.join() !== ib.join()) {
    const onlyA = ia.filter((i) => !B.ents.has(i)), onlyB = ib.filter((i) => !A.ents.has(i));
    errs.push(`tick ${k} ${what}: entity lists differ (${ia.length} / ${ib.length}; only whole: ${onlyA.slice(0, 5)}, only delta: ${onlyB.slice(0, 5)}${!onlyA.length && !onlyB.length ? ", order" : ""})`);
    return;
  }
  for (const [id, a] of A.ents) {
    const b = B.ents.get(id);
    if (eq(a, b)) continue;
    const f = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((x) => !eq(a[x], b[x]));
    errs.push(`tick ${k} ${what}: entity ${id} (${a.kind}) differs in ${f.map((x) => `${x} ${JSON.stringify(a[x])} / ${JSON.stringify(b[x])}`).join(", ")}`);
    if (errs.length > 8) return;
  }
}
function placeAll(P, nq, kR) { for (const e of P.ents.values()) if (!e.isRes) P.S.place(e, nq, kR, 30, Math.PI * 2); }

// seat 0's transport runs: a new transport by its main base every 40 s, loading up to four of its nearest ground
// units, then unloading 12 tiles away 15 s later
let ship = null;
function transports(list) {
  const t = g.tick;
  if (t % (40 * 30) === 0) {
    const hall = [...g.ents.values()].find((e) => e.owner === 0 && e.is_bld && e.data.townhall);
    if (!hall) return;
    ship = g.spawn_unit(g.players[0].faction === "court" ? "duskowl" : "dropship", 0, hall.x + 64, hall.y + 64);
    const near = [...g.ents.values()].filter((e) => e.owner === 0 && !e.is_bld && !e.is_res && !e.air && !e.data.worker && e.id !== ship.id)
      .sort((a, b) => Math.hypot(a.x - hall.x, a.y - hall.y) - Math.hypot(b.x - hall.x, b.y - hall.y)).slice(0, 4);
    if (near.length) list.push([0, { c: "board", ids: near.map((e) => e.id), tid: ship.id }]);
  }
  if (ship && t % (40 * 30) === 15 * 30 && !ship.dead) list.push([0, { c: "unload", ids: [ship.id], x: ship.x + 12 * 32, y: ship.y }]);
}

const ticks = MIN * 60 * 30, events = { carried: 0, died: 0, whole: 0, deltas: 0, rows: 0, all: 0, bytesW: 0, bytesD: 0 };
let prevA = null, prevB = null, lost = null, lostDone = false, whole = 0;
const t0 = Date.now();
for (let k = 1; k <= ticks && !g.over; k++) {
  const list = []; transports(list);
  g.step_turn(list);
  if (k % sc.every) continue;
  const snap = g.snapshot();
  snap.you = 0;
  // the page's two copies get it as text, as from the worker
  const tw = JSON.stringify(snap), dm = LS.snap_delta(sd, snap);
  events.bytesW += tw.length; events.bytesD += dm.__raw.length;
  const mA = JSON.parse(tw);
  let mB = JSON.parse(dm.__raw);
  if (mB.d) { events.deltas++; events.rows += mB.e.length; events.all += snap.e.length; } else events.whole++;
  for (const a of snap.e) if (a[7] & (0xf << 9)) events.carried = Math.max(events.carried, (a[7] >> 9) & 15);
  for (const ev of snap.ev) if (ev[0] === "die") events.died++;
  // the trials part way through: a lost delta, a whole one asked for, a fresh map
  const third = Math.floor(ticks / 3 / sc.every) * sc.every;
  let skipB = false;
  // (this one never reaches B: one followed by a delta, not by the regular whole one)
  if (!lostDone && k >= third && mB.d && k + sc.every - sd.whole_k < 150) { lost = k; lostDone = true; skipB = true; }
  if (k === 2 * third) sd.want = true;
  const fresh = k === 2 * third + 30 * sc.every;
  // between the last snapshot applied and this one: every entity drawn at the same points
  const dk = snap.k - (prevA ? prevA.k : snap.k);
  A.S.take(mA, () => {});
  if (!skipB) B.S.take(mB, () => { B.asked++; sd.want = true; });
  if (prevA && !lost) {
    for (const f of [0.3, 0.8]) {
      placeAll(A, mA, prevA.k + dk * f); placeAll(B, skipB ? null : mB, prevA.k + dk * f);
      compare(`drawn at ${f} of the way`, k);
    }
    placeAll(A, null, prevA.k + 1.5); placeAll(B, null, prevA.k + 1.5);
    compare("drawn with the next snapshot late", k);
  }
  if (fresh) { A.ents = new Map(); B.ents = new Map(); mB = B.S.whole(mB); }   // (both start over: A from a whole one, B from its rows)
  A.seeFog(); B.seeFog();
  A.ctx.ownHit = new Set(mA.ev.filter((e) => e[0] === "ff").map((e) => e[1])); B.ctx.ownHit = A.ctx.ownHit;
  A.S.patch(A.ents, mA, A.ctx);
  if (!skipB) B.S.patch(B.ents, mB, B.ctx);
  // after the lost one B holds still until the whole one it asked for, and agrees again from the one after it (the
  // velocities come from the last two rows: one of them was lost, as when a whole snapshot is lost)
  if (lost && !skipB && k > lost) { if (whole) lost = null; else if (!mB.d) whole = k; }
  if (!lost) compare("after the snapshot", k);
  prevA = mA; prevB = mB;
  if (errs.length > 8) break;
}
const sec = ((Date.now() - t0) / 1000).toFixed(0);
const ok = !errs.length && !lost && B.asked === 1;
console.log(`${ok ? "ok  " : "FAIL"} ${sc.name.padEnd(9)} ticks ${g.tick}  entities ${g.ents.size}  snapshots ${events.whole + events.deltas} (${events.whole} whole)  ` +
  `rows in a delta ${(100 * events.rows / Math.max(1, events.all)).toFixed(0)}% of the whole  text ${(events.bytesD / Math.max(1, events.bytesW) * 100).toFixed(0)}% of the whole  ` +
  `deaths ${events.died}  most carried ${events.carried}  lost delta asked for a whole one ${B.asked}x${lost ? " (never came)" : ""}  (${sec} s)`);
for (const e of errs) console.log("     " + e);
process.exit(ok ? 0 : 1);
