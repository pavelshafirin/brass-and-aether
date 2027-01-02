// Simulation profiler: reproducible heavy cases run headless, with the CPU time of every tick, its split over the
// phases of Game.step, garbage-collection pauses, allocation rate, the heap over time and the worst ticks explained.
//   node dev/prof.js [dir] <case> [options]          one case, printed as text (and --json FILE)
//   node dev/prof.js [dir] all [options]             every case in parallel child processes, then one table
// Cases: ai4 (Twinforge Front, 2v2 hard AIs), ai6 (Sixfold Crown, six hard AIs free-for-all), battle300, battle600
// (mixed Concord and Court armies attack-moved into each other on a flattened field), move600 (600 units of one player
// moved across a real map), coop (Nightrail Junction, hard, two allied hard AIs).
// Options: --minutes N (AI and co-op cases, default 30; the battles stop when one side is gone), --seed N (default 7),
//   --phases (wrap the phases of Game.step and the computer players' methods with timers; the per-tick totals then
//   include the timers' own cost, about 5-10 %), --fine (also time the hot small functions: query, acquire, line_clear,
//   orca_velocity, damage ...; costs more), --json FILE, --jobs N (for all), --worst N (default 20).
// Every tick is timed in process CPU time (process.cpuUsage: microsecond-exact on Linux, unlike threadCpuUsage, and
// it includes V8's helper threads: concurrent GC and the optimising compiler), so time the machine gives to other work
// does not count; with --reps N each tick's cost is its least over N identical replays. Phases use performance.now
// inside a tick (wall clock, read them as shares). The snapshot is built every other tick
// as the server does (it also drains the events) and timed apart from the tick. The wrappers never change results: the
// final state hash printed with each run is the same with and without --phases (check with both).
//   node dev/prof.js top FILE.cpuprofile [--n 40]  the dearest functions of a --cpu-prof profile (self and total time)
// Profiles: node --cpu-prof --cpu-prof-dir DIR dev/prof.js . ai6 --minutes 20
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), v8 = require("v8");
const { PerformanceObserver, performance } = require("perf_hooks");
const cp = require("child_process");

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const flag = (k) => argv.includes("--" + k);
const pos = argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--") && !["--phases", "--fine"].includes(argv[i - 1])));
const dir = path.resolve(pos.length > 1 ? pos[0] : path.join(__dirname, ".."));
const CASE = pos.length > 1 ? pos[1] : pos[0] || "ai4";
const CASES = ["ai4", "ai6", "battle300", "battle600", "move600", "coop"];

if (CASE === "all") { runAll(); return; }
if (pos.includes("top")) { topFunctions(pos[pos.indexOf("top") + 1]); return; }
if (!CASES.includes(CASE)) { console.error("unknown case " + CASE + "; cases: " + CASES.join(" ") + " all"); process.exit(1); }
if (typeof global.gc !== "function") {
  // the heap is measured after a full collection: run again with --expose-gc (keeping any other node flags)
  const r = cp.spawnSync(process.execPath, [...process.execArgv, "--expose-gc", __filename, ...process.argv.slice(2)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}

const SEED = Number(opt("seed", 7)), MINUTES = Number(opt("minutes", 30)), PHASES = flag("phases") || flag("fine"), FINE = flag("fine");
const NWORST = Number(opt("worst", 20));

// ------------------------------------------------------------------------------------------------ loading the sim
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
const SRC = fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8");
let rseed = 0, Game, AI, CourtAI;
Math.random = () => { rseed = (rseed * 1664525 + 1013904223) >>> 0; return rseed / 4294967296; };
// a fresh copy of the sim for every repetition (it seeds its own random from Math.random when it loads), so each
// repetition plays exactly the same game
function load() {
  rseed = SEED * 7919 + 13;
  vm.runInThisContext(SRC, { filename: "sim_bundle.js" });
  ({ Game, AI, CourtAI } = globalThis.SIM);
}
const T = GAME_DATA.tile;

// ------------------------------------------------------------------------------------------------ phase timers
// Each wrapped function adds its own (exclusive) time to its phase: a child's time is taken off its caller, so A*
// run from inside update_unit counts as "paths", not "units".
const PH = ["ai", "cmds", "vision", "hash", "orca", "paths", "units", "target", "combat", "prod", "separate", "cleanup", "misc", "query", "coop", "step", "snapshot"];
const PHI = Object.fromEntries(PH.map((p, i) => [p, i]));
const GAME_PHASE = {
  step: "step",
  handle_cmd: "cmds", spread_goals: "cmds", give: "cmds", set_order: "cmds",
  update_vision: "vision",
  build_hash: "hash",
  orca_begin: "orca", orca_velocity: "orca", orca_yield: "orca", idle_home: "orca",
  process_paths: "paths", compute_path: "paths", astar: "paths", fit_map: "paths", field_soft: "paths", unit_wall_tiles: "paths",
  update_unit: "units", move_to: "units", try_move: "units", gather: "units", build: "units", repair: "units",
  acquire: "target", target_score: "target",
  fight: "combat", attack: "combat", fire: "combat", update_projectiles: "combat", damage: "combat", splash_at: "combat", cast: "combat",
  update_building: "prod", update_supply: "prod",
  separate: "separate",
  cleanup: "cleanup",
  update_bloom: "misc", count_gatherers: "misc", update_auras: "misc", update_clouds: "misc", update_storms: "misc",
  update_fields: "misc", update_tracks: "misc", check_end: "misc",
  snapshot: "snapshot", track_cells: "snapshot",
};
const FINE_PHASE = { query: "query", line_clear: "paths", body_free: "units", pos_free: "units", can_engage: "target", can_hit: "target",
  visible_to: "target", orca_share: "orca", steer: "units", stat_speed: "units", stat_range: "target", _effects: "units", arrived_by_contact: "orca" };

const FN = [];                  // per wrapped function: name, phase, calls, self ms, inclusive ms
let tickPh = new Float64Array(PH.length);
const childStack = [0];
let tickCalls = null;           // this tick's dearest single calls (worst-tick explanations)
function wrap(obj, name, phase, label, describe) {
  const f = obj[name];
  if (typeof f !== "function" || f.__prof) return;
  const r = { name: label + "." + name, phase, pi: PHI[phase], n: 0, self: 0, incl: 0 };
  FN.push(r);
  const w = function () {
    const t0 = performance.now();
    childStack.push(0);
    try { return f.apply(this, arguments); } finally {
      const dt = performance.now() - t0, ch = childStack.pop();
      r.n++; r.self += dt - ch; r.incl += dt;
      childStack[childStack.length - 1] += dt;
      tickPh[r.pi] += dt - ch;
      if (describe && dt > 0.25) tickCalls.push([dt, name + " " + describe(this, arguments)]);
    }
  };
  w.__prof = true;
  obj[name] = w;
}
const descUnit = (g, a) => { const u = a[0]; return `${u.kind}#${u.id} p${u.owner} ${u.order ? u.order.t : "idle"}`; };
const descAI = (ai) => `${ai.constructor.name} p${ai.pidx}`;
function instrumentGame() {
  const P = Game.prototype;
  for (const [k, ph] of Object.entries(GAME_PHASE)) {
    const d = k === "update_unit" || k === "compute_path" ? descUnit : k === "update_building" ? (g, a) => `${a[0].kind}#${a[0].id} p${a[0].owner}` : k === "handle_cmd" ? (g, a) => `cmd ${a[1].c} p${a[0]} n=${(a[1].ids || []).length}` : null;
    wrap(P, k, ph, "Game", d);
  }
  if (FINE) {
    for (const [k, ph] of Object.entries(FINE_PHASE)) wrap(P, k, ph, "Game", null);
    // the deterministic maths: counted only (a timer would cost more than the call), priced by dmBench below
    const DM = globalThis.SIM.DM;
    if (DM) for (const k of ["sin", "cos", "atan2", "hypot", "exp", "log", "pow"]) {
      const f = DM[k], r = { name: "DM." + k, phase: "dm", pi: -1, n: 0, self: 0, incl: 0, countOnly: true };
      FN.push(r);
      DM[k] = function (a, b) { r.n++; return f(a, b); };
    }
  }
}
// what one call of each DM function costs against Math's (ns), on angle-like and distance-like arguments
function dmBench() {
  const DM = globalThis.SIM.DM, out = {};
  const xs = Float64Array.from({ length: 4096 }, (_, i) => Math.sin(i * 12.9898) * 300), ys = Float64Array.from({ length: 4096 }, (_, i) => Math.cos(i * 78.233) * 300);
  const time = (fn) => { let s = 0; const n = 4e6; const a = performance.now(); for (let i = 0; i < n; i++) s += fn(xs[i & 4095], ys[i & 4095]); return [(performance.now() - a) * 1e6 / n, s]; };
  for (const [k, dm, m] of [["sin", (x) => DM.sin(x * 0.01), (x) => Math.sin(x * 0.01)], ["cos", (x) => DM.cos(x * 0.01), (x) => Math.cos(x * 0.01)],
    ["atan2", (x, y) => DM.atan2(y, x), (x, y) => Math.atan2(y, x)], ["hypot", (x, y) => DM.hypot(x, y), (x, y) => Math.hypot(x, y)], ["sqdist", (x, y) => x * x + y * y, (x, y) => x * x + y * y]]) {
    time(dm); time(m);
    out[k] = { dmNs: +time(dm)[0].toFixed(1), mathNs: +time(m)[0].toFixed(1) };
  }
  return out;
}
// computer players and the co-op director: every method on their prototype chains
function instrumentObj(o, phase, label) {
  for (let p = Object.getPrototypeOf(o); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const k of Object.getOwnPropertyNames(p)) {
      if (k === "constructor") continue;
      const dsc = Object.getOwnPropertyDescriptor(p, k);
      if (!dsc || typeof dsc.value !== "function") continue;
      wrap(p, k, phase, label || p.constructor.name, k === "think" || k === "coop_think" ? descAI : null);
    }
  }
}

// ------------------------------------------------------------------------------------------------ the cases
// the end of a game, said on stderr (a case that ends early says why)
const BC = (m) => { if (m && m.t === "over") console.error(`[${CASE}] game over: winner ${m.winner} after ${m.secs} s`); };
function aiGame(map, n, teams) {
  const facs = ["concord", "court", "concord", "court", "concord", "court"];
  const slots = [];
  for (let i = 0; i < n; i++) slots.push(["AI" + i, true, facs[i], teams ? (i < n / 2 ? 0 : 1) : null]);
  const g = new Game(slots, () => {}, BC, SEED, map, { rseed: SEED });
  g.ai = slots.map((s, i) => new (facs[i] === "court" ? CourtAI : AI)(g, i, "hard"));
  return { g, ticks: MINUTES * 60 * 30 };
}
function coopGame() {
  const g = new Game([["A", true, "concord"], ["B", true, "court"]], () => {}, BC, SEED, "CX", { rseed: SEED });
  g.coop.set_level("hard");
  g.ai = [0, 1].map((i) => g.coop.make_ai(i, ["concord", "court"][i], "hard"));
  return { g, ticks: MINUTES * 60 * 30 };
}
// a flattened open rectangle (fw x fh tiles) in the middle of the map, cleared of everything
function flatField(g, fw, fh) {
  const W = Math.round(Math.sqrt(g.terrain.length)), H = g.terrain.length / W;
  const fx = Math.floor(W / 2 - fw / 2), fy = Math.floor(H / 2 - fh / 2);
  let open = -1, lv = 0;
  for (let i = 0; i < W * H; i++) if (g.block[i] === 0) { open = g.terrain[i]; lv = g.level[i]; break; }
  for (const e of [...g.ents.values()]) {
    const ex = e.x / T, ey = e.y / T;
    if (ex > fx - 3 && ex < fx + fw + 3 && ey > fy - 3 && ey < fy + fh + 3) g.ents.delete(e.id);
  }
  for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
    const i = y * W + x; g.terrain[i] = open; g.level[i] = lv; g.block[i] = 0; g.base_block[i] = 0;
  }
  g.fit_dirty = true;
  return { fx, fy, W, H };
}
const MIX = {
  concord: [["rifleman", 30], ["flamer", 8], ["rocketeer", 12], ["surgeon", 4], ["sniper", 3], ["spider", 8], ["walker", 10], ["ironclad", 8], ["mortar", 4], ["gyro", 6]],
  court: [["archer", 30], ["sentinel", 14], ["stormcaller", 4], ["oracle", 3], ["wolf", 12], ["boar", 10], ["spitter", 10], ["swarm", 6], ["roc", 5], ["glimmerwing", 3]],
};
function army(g, owner, fac, n, x0, y0, cols) {
  const tot = MIX[fac].reduce((s, [, w]) => s + w, 0), ids = [];
  let k = 0;
  for (const [kind, w] of MIX[fac]) {
    const m = Math.round(n * w / tot);
    for (let j = 0; j < m && ids.length < n; j++, k++) ids.push(g.spawn_unit(kind, owner, x0 + (k % cols) * 1.15 * T, y0 + Math.floor(k / cols) * 1.15 * T).id);
  }
  while (ids.length < n) { ids.push(g.spawn_unit(MIX[fac][0][0], owner, x0 + (k % cols) * 1.15 * T, y0 + Math.floor(k / cols) * 1.15 * T).id); k++; }
  return ids;
}
function battleGame(n) {
  const g = new Game([["A", false, "concord", 0], ["B", false, "court", 1]], () => {}, BC, SEED, "HX", { rseed: SEED });
  const { fx, fy } = flatField(g, 110, 50);
  const per = n / 2, cols = 20, rows = Math.ceil(per / cols);
  const y0 = (fy + 25 - rows * 0.6) * T;
  const a = army(g, 0, "concord", per, (fx + 18) * T, y0, cols), b = army(g, 1, "court", per, (fx + 110 - 18 - 23) * T, y0, cols);
  g.handle_cmd(0, { c: "amove", ids: a, x: (fx + 95) * T, y: (fy + 25) * T });
  g.handle_cmd(1, { c: "amove", ids: b, x: (fx + 15) * T, y: (fy + 25) * T });
  // over when one side is gone, or nobody has been hurt for ten seconds (what is left can't reach the other side)
  let hpSum = -1, still = 0;
  const done = () => {
    if (!count(g, 0) || !count(g, 1)) return true;
    if (g.tick % 30) return false;
    let s = 0; for (const e of g.ents.values()) if (!e.is_res) s += e.hp;
    still = s === hpSum ? still + 1 : 0; hpSum = s;
    return still >= 10;
  };
  return { g, ticks: 150 * 30, done };
}
function moveGame() {
  const g = new Game([["A", false, "concord", 0], ["B", false, "court", 1]], () => {}, BC, SEED, "HX", { rseed: SEED });
  const { fx, fy } = flatField(g, 60, 40);
  const ids = army(g, 0, "concord", 600, (fx + 8) * T, (fy + 6) * T, 30);
  // to open ground well short of the other base (arriving there, the crowd would raze it and end the game)
  const hall = [...g.ents.values()].find((e) => e.is_bld && e.owner === 1);
  g.handle_cmd(0, { c: "move", ids, x: hall.x, y: hall.y - 24 * T });
  return { g, ticks: 90 * 30 };
}
function count(g, owner) { let n = 0; for (const e of g.ents.values()) if (e.owner === owner && !e.is_bld && !e.is_res && !e.dead) n++; return n; }
function units(g) { let n = 0; for (const e of g.ents.values()) if (!e.is_bld && !e.is_res && !e.dead) n++; return n; }

// state hash: proves the wrappers change nothing
function stateHash(g) {
  let h = 0;
  const mix = (v) => { h = (Math.imul(h ^ (v | 0), 2654435761) + ((v * 1000) | 0)) | 0; };
  for (const e of g.ents.values()) { mix(e.id); mix(e.x); mix(e.y); mix(e.hp); }
  for (const p of g.players) { mix(p.coal || 0); mix(p.aether || 0); mix(p.used); }
  return (h >>> 0).toString(16) + "/" + g.ents.size + "/" + g.tick;
}

// sizes of the game's and the computer players' containers: what keeps growing over a long game
function sizes(g) {
  const out = {};
  const look = (o, pre) => {
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (Array.isArray(v) || ArrayBuffer.isView(v)) { if (!ArrayBuffer.isView(v)) out[pre + k] = v.length; }
      else if (v instanceof Map || v instanceof Set) out[pre + k] = v.size;
      else if (v && typeof v === "object" && v.constructor === Object && pre.split(".").length < 3) out[pre + k] = Object.keys(v).length;
    }
  };
  look(g, "g.");
  (g.ai || []).forEach((ai, i) => look(ai, "ai" + i + "."));
  if (g.coop) look(g.coop, "coop.");
  let dead = 0, pathPts = 0, ordQ = 0;
  for (const e of g.ents.values()) { if (e.dead) dead++; if (e.path) pathPts += e.path.length; if (e.oq) ordQ += e.oq.length; }
  out["ents.dead"] = dead; out["ents.pathPts"] = pathPts; out["ents.oq"] = ordQ;
  return out;
}

// ------------------------------------------------------------------------------------------------ the run
// One repetition: plays the case and keeps, per tick, the wall time (performance.now, which only this thread's work
// and its pauses advance), the phases, and details for the dear ticks.
async function runOnce(rep) {
  load();
  FN.length = 0;
  const C = CASE === "ai4" ? aiGame("TF", 4, true) : CASE === "ai6" ? aiGame("HX", 6, false) : CASE === "coop" ? coopGame()
          : CASE === "battle300" ? battleGame(300) : CASE === "battle600" ? battleGame(600) : moveGame();
  const g = C.g;
  if (PHASES) {
    instrumentGame();
    for (const ai of g.ai || []) instrumentObj(ai, "ai");
    if (g.coop) instrumentObj(g.coop, "coop", "Coop");
  }
  const N = C.ticks;
  const R = { wall: new Float64Array(N), cpu: new Float64Array(N), snap: new Float64Array(N), units: new Uint16Array(N), alloc: new Float64Array(N),
              ph: PHASES ? new Float64Array(N * PH.length) : null, det: new Map(), detMin: 0, gcs: [], heap: [], snapSizes: [], ticks: 0 };
  const tStart = new Float64Array(N), tEnd = new Float64Array(N);
  const obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) R.gcs.push([e.startTime, e.duration, e.detail ? e.detail.kind : e.kind]); });
  obs.observe({ entryTypes: ["gc"] });
  const thinkers = (tk) => (g.ai || []).filter((ai) => ai.period && ((tk + ai.pidx * 7) % ai.period + ai.period) % ai.period === 0).map((ai) => ai.pidx);
  let allocPrev = v8.getHeapStatistics().total_allocated_bytes;
  const nextMin = [10, 20, 30, 40, 50, 60].map((m) => m * 1800);
  const cpu0 = process.cpuUsage();
  for (let t = 0; t < N; t++) {
    if (t % 300 === 0) await new Promise((r) => setImmediate(r));     // lets the GC observer deliver its entries
    tickPh.fill(0); tickCalls = [];
    const nCmd = g.cmds.length, pq = g.path_queue ? g.path_queue.length : 0;
    const c0 = process.cpuUsage(), a = performance.now();
    g.step();
    const b = performance.now(), c1 = process.cpuUsage(c0);
    tStart[t] = a; tEnd[t] = b;
    R.wall[t] = b - a;
    R.cpu[t] = (c1.user + c1.system) / 1000;
    const ab = v8.getHeapStatistics().total_allocated_bytes; R.alloc[t] = ab - allocPrev; allocPrev = ab;
    if (PHASES) R.ph.set(tickPh, t * PH.length);
    R.units[t] = t % 30 === 0 ? units(g) : R.units[t - 1];
    // details only for the dearest ticks so far (a bounded list: keeping every dear tick's would itself grow the
    // heap that is being measured)
    if (R.cpu[t] > 2 && (R.det.size < 4 * NWORST || R.cpu[t] > R.detMin)) {
      if (R.det.size >= 4 * NWORST) {
        let mt = -1; for (const k of R.det.keys()) if (mt < 0 || R.cpu[k] < R.cpu[mt]) mt = k;
        R.det.delete(mt);
      }
      R.det.set(t, { units: units(g), thinking: thinkers(g.tick), cmds: nCmd, pathQueue: pq, events: (g.events || []).length,
                     calls: tickCalls.sort((x, y) => y[0] - x[0]).slice(0, 6).map(([d, s]) => `${s} ${d.toFixed(2)}ms`) });
      if (R.det.size >= 4 * NWORST) { R.detMin = Infinity; for (const k of R.det.keys()) R.detMin = Math.min(R.detMin, R.cpu[k]); }
    }
    if (g.tick % 2 === 0) {
      const s0 = process.cpuUsage();
      const snap = g.snapshot();
      for (let i = 0; i < g.players.length; i++) { snap.you = i; snap.tr = g.track_cells ? g.track_cells(i) || undefined : undefined; }
      const s1 = process.cpuUsage(s0);
      R.snap[t] = (s1.user + s1.system) / 1000;
      if (g.tick % 300 === 0 && rep === 0) {
        // what goes over postMessage: the structured clone (v8.serialize is the same algorithm) and the JSON size
        const c0 = performance.now(); const ser = v8.serialize(snap); const c1 = performance.now();
        const parts = {};
        for (const k of Object.keys(snap)) parts[k] = JSON.stringify(snap[k] ?? null).length;
        R.snapSizes.push({ tick: g.tick, units: R.units[t], ents: snap.e ? snap.e.length : null, json: JSON.stringify(snap).length, clone: ser.length, cloneMs: c1 - c0, parts });
      }
    }
    R.ticks = t + 1;
    if (nextMin.length && g.tick >= nextMin[0]) {
      nextMin.shift();
      global.gc();
      // and what the lockstep state hash costs now (outside the tick timing)
      let hashMs = null;
      if (g.hash) { const h0 = process.cpuUsage(); g.hash(); const h1 = process.cpuUsage(h0); hashMs = +((h1.user + h1.system) / 1000).toFixed(2); }
      R.heap.push({ min: Math.round(g.tick / 1800), heapMB: +(v8.getHeapStatistics().used_heap_size / 1048576).toFixed(1), units: units(g), ents: g.ents.size, hashMs, sizes: sizes(g) });
    }
    if (g.over || g.winner != null || (C.done && C.done())) break;
  }
  const cu = process.cpuUsage(cpu0);
  R.cpuAllThreadsMs = (cu.user + cu.system) / 1000;
  await new Promise((r) => setImmediate(r));
  obs.disconnect();
  global.gc();
  R.heap.push({ min: +(g.tick / 1800).toFixed(1), heapMB: +(v8.getHeapStatistics().used_heap_size / 1048576).toFixed(1), units: units(g), ents: g.ents.size, sizes: sizes(g), end: true });
  // the GC pauses that fell inside each tick
  R.gcIn = new Float64Array(R.ticks);
  let j = 0;
  R.gcs.sort((x, y) => x[0] - y[0]);
  for (const [st, d] of R.gcs) {
    while (j < R.ticks - 1 && tEnd[j] < st) j++;
    if (st >= tStart[j] && st <= tEnd[j]) R.gcIn[j] += d;
  }
  R.hash = g.hash ? String(g.hash()) + "/" + g.tick : stateHash(g);
  R.fns = FN.map((f) => ({ ...f }));
  return R;
}

async function main() {
  const t0 = Date.now(), reps = Number(opt("reps", 1)), runs = [];
  for (let r = 0; r < reps; r++) runs.push(await runOnce(r));
  const R0 = runs[0], ticks = R0.ticks;
  for (const R of runs) if (R.hash !== R0.hash) console.log(`!! repetition gave another game: ${R.hash} vs ${R0.hash}`);
  // per tick, the cheapest of the repetitions: what the tick costs without the machine's other load
  const wall = Float64Array.from(R0.cpu.subarray(0, ticks), (x, t) => Math.min(...runs.map((R) => R.cpu[t])));
  const snapW = Float64Array.from(R0.snap.subarray(0, ticks), (x, t) => Math.min(...runs.map((R) => R.snap[t])));
  const ph = PHASES ? Float64Array.from(R0.ph.subarray(0, ticks * PH.length), (x, i) => Math.min(...runs.map((R) => R.ph[i]))) : null;
  const stats = (arr) => {
    const s = Array.from(arr).sort((a, b) => a - b), p = (q) => +s[Math.min(s.length - 1, Math.floor(q * s.length))].toFixed(3);
    return { mean: +(s.reduce((a, b) => a + b, 0) / s.length).toFixed(3), p50: p(0.5), p95: p(0.95), p99: p(0.99), max: +s[s.length - 1].toFixed(2) };
  };
  const lt = Math.floor(ticks * 2 / 3);
  const gcKinds = {};
  for (const [, d, k] of R0.gcs) {
    const kind = { 1: "scavenge", 2: "mark-compact", 4: "incremental", 8: "weak-cb", 16: "minor-mc" }[k] || String(k);
    const r = gcKinds[kind] || (gcKinds[kind] = { n: 0, ms: 0, max: 0 }); r.n++; r.ms += d; r.max = Math.max(r.max, d);
  }
  const order = Array.from(wall.keys()).sort((a, b) => wall[b] - wall[a]).slice(0, NWORST);
  const res = {
    case: CASE, seed: SEED, phases: PHASES, fine: FINE, reps, ticks, gameMin: +(ticks / 1800).toFixed(1), maxUnits: Math.max(...R0.units.subarray(0, ticks)), hash: R0.hash, wallS: (Date.now() - t0) / 1000,
    tick: { ...stats(wall), over4: wall.filter((x) => x > 4).length, over10: wall.filter((x) => x > 10).length },
    lateThird: stats(wall.subarray(lt)),
    firstRep: stats(R0.cpu.subarray(0, ticks)),
    wallFirstRep: stats(R0.wall.subarray(0, ticks)),
    cpuAllThreadsPerTick: +(R0.cpuAllThreadsMs / ticks).toFixed(3),
    snapshot: { ...stats(snapW.filter((x) => x > 0)), sizes: R0.snapSizes.filter((s, i) => i % Math.max(1, Math.floor(R0.snapSizes.length / 8)) === 0 || i === R0.snapSizes.length - 1) },
    alloc: { MBperSec: +(R0.alloc.subarray(0, ticks).reduce((s, x) => s + x, 0) / 1048576 / (ticks / 30)).toFixed(1), KBperTickLate: +(R0.alloc.subarray(lt, ticks).reduce((s, x) => s + x, 0) / 1024 / (ticks - lt)).toFixed(1) },
    gc: { n: R0.gcs.length, totalMs: +R0.gcs.reduce((s, x) => s + x[1], 0).toFixed(1), inTicksMs: +R0.gcIn.reduce((s, x) => s + x, 0).toFixed(1), maxMs: +Math.max(0, ...R0.gcs.map((x) => x[1])).toFixed(2),
          kinds: Object.fromEntries(Object.entries(gcKinds).map(([k, v]) => [k, { n: v.n, ms: +v.ms.toFixed(1), max: +v.max.toFixed(2) }])) },
    heap: R0.heap,
    worst: order.map((t) => {
      const d = runs.map((R) => R.det.get(t)).find((x) => x) || {};
      return { ms: +wall[t].toFixed(2), reps: runs.map((R) => +R.cpu[t].toFixed(1)), tick: t + 1, gcMs: +Math.min(...runs.map((R) => R.gcIn[t] || 0)).toFixed(2), ...d,
               phases: PHASES ? Object.fromEntries(PH.map((p, i) => [p, +ph[t * PH.length + i].toFixed(2)]).filter(([, v]) => v > 0.2).sort((a, b) => b[1] - a[1])) : null };
    }),
  };
  if (PHASES) {
    const tot = new Float64Array(PH.length), lateTot = new Float64Array(PH.length);
    for (let t = 0; t < ticks; t++) for (let i = 0; i < PH.length; i++) { tot[i] += ph[t * PH.length + i]; if (t >= lt) lateTot[i] += ph[t * PH.length + i]; }
    res.phaseMsPerTick = Object.fromEntries(PH.map((p, i) => [p, +(tot[i] / ticks).toFixed(3)]).sort((a, b) => b[1] - a[1]));
    res.phaseMsPerTickLate = Object.fromEntries(PH.map((p, i) => [p, +(lateTot[i] / (ticks - lt)).toFixed(3)]).sort((a, b) => b[1] - a[1]));
    res.phaseMax = Object.fromEntries(PH.map((p, i) => { let m = 0, at = 0; for (let t = 0; t < ticks; t++) if (ph[t * PH.length + i] > m) { m = ph[t * PH.length + i]; at = t; } return [p, { ms: +m.toFixed(2), tick: at + 1 }]; }).filter(([, v]) => v.ms > 0));
    // functions: the repetition with the least total time
    const fns = runs.map((R) => R.fns).sort((a, b) => a.reduce((s, f) => s + f.self, 0) - b.reduce((s, f) => s + f.self, 0))[0];
    res.dmCalls = Object.fromEntries(fns.filter((f) => f.countOnly).map((f) => [f.name, +(f.n / ticks).toFixed(0)]));
    if (FINE) res.dmNs = dmBench();
    res.functions = fns.filter((f) => f.n && !f.countOnly).sort((a, b) => b.self - a.self).slice(0, 40)
      .map((f) => ({ fn: f.name, phase: f.phase, callsPerTick: +(f.n / ticks).toFixed(1), selfMsPerTick: +(f.self / ticks).toFixed(3), inclMsPerTick: +(f.incl / ticks).toFixed(3), usPerCall: +(f.incl / f.n * 1000).toFixed(1) }));
  }
  if (opt("json")) fs.writeFileSync(opt("json"), JSON.stringify(res, null, 1));
  if (opt("ticks")) fs.writeFileSync(opt("ticks"), Buffer.from(wall.buffer));      // per-tick ms (Float64), for plots
  print(res);
}

function print(r) {
  const L = console.log;
  L(`== ${r.case} seed ${r.seed}${r.phases ? " (phases" + (r.fine ? ", fine" : "") + ")" : ""}: ${r.ticks} ticks (${r.gameMin} game min), up to ${r.maxUnits} units, state ${r.hash}, ${r.wallS.toFixed(0)} s`);
  L(`tick CPU ms   mean ${r.tick.mean}  p50 ${r.tick.p50}  p95 ${r.tick.p95}  p99 ${r.tick.p99}  max ${r.tick.max}   (>4 ms: ${r.tick.over4}, >10 ms: ${r.tick.over10})`);
  L(`last third    mean ${r.lateThird.mean}  p50 ${r.lateThird.p50}  p95 ${r.lateThird.p95}  p99 ${r.lateThird.p99}  max ${r.lateThird.max}`);
  if (r.snapshot) {
    L(`snapshot      mean ${r.snapshot.mean}  p95 ${r.snapshot.p95}  max ${r.snapshot.max} ms (every other tick)`);
    for (const s of r.snapshot.sizes) L(`   t${s.tick}: ${s.units} units, json ${(s.json / 1024).toFixed(1)} KB, clone ${(s.clone / 1024).toFixed(1)} KB in ${s.cloneMs.toFixed(2)} ms; ${Object.entries(s.parts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => k + " " + (v / 1024).toFixed(1) + "K").join(", ")}`);
  }
  L(`alloc ${r.alloc.MBperSec} MB per game second (late: ${r.alloc.KBperTickLate} KB a tick); gc ${r.gc.n} pauses, ${r.gc.totalMs} ms total, worst ${r.gc.maxMs} ms; ${Object.entries(r.gc.kinds).map(([k, v]) => `${k} ${v.n}x ${v.ms}ms max ${v.max}`).join(", ")}`);
  for (const h of r.heap) L(`heap at ${h.min} min: ${h.heapMB} MB, ${h.units} units, ${h.ents} ents${h.hashMs != null ? ", Game.hash() " + h.hashMs + " ms" : ""}`);
  if (r.heap.length > 1) {
    // containers that grew more than units did
    const a = r.heap[0].sizes, b = r.heap[r.heap.length - 1].sizes;
    const grew = Object.keys(b).filter((k) => (b[k] || 0) > 50 && (b[k] || 0) > 1.5 * (a[k] || 0)).map((k) => `${k} ${a[k] || 0}->${b[k]}`);
    L(`   grew: ${grew.join(", ") || "nothing notable"}`);
  }
  if (r.phaseMsPerTick) {
    L(`phases ms/tick: ${Object.entries(r.phaseMsPerTick).filter(([, v]) => v > 0.001).map(([k, v]) => k + " " + v).join(", ")}`);
    L(`  late third:   ${Object.entries(r.phaseMsPerTickLate).filter(([, v]) => v > 0.001).map(([k, v]) => k + " " + v).join(", ")}`);
    L(`  phase worst:  ${Object.entries(r.phaseMax).sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => `${k} ${v.ms}@${v.tick}`).join(", ")}`);
    if (r.dmCalls && Object.keys(r.dmCalls).length) L(`DM calls/tick: ${JSON.stringify(r.dmCalls)}  ns/call DM vs Math: ${JSON.stringify(r.dmNs)}`);
    L("functions (self ms/tick, calls/tick, us/call incl):");
    for (const f of r.functions.slice(0, 25)) L(`   ${f.fn.padEnd(34)} ${String(f.selfMsPerTick).padStart(7)} ${String(f.callsPerTick).padStart(8)} ${String(f.usPerCall).padStart(8)}  [${f.phase}]`);
  }
  L(`worst ticks:`);
  for (const w of r.worst) L(`   ${String(w.ms).padStart(6)} ms  tick ${w.tick}  units ${w.units}  think ${JSON.stringify(w.thinking)}  cmds ${w.cmds}  pq ${w.pathQueue}  gc ${w.gcMs ?? "?"}  ${w.phases ? JSON.stringify(w.phases) : ""}  ${w.calls.join("; ")}`);
}

function runAll() {
  const jobs = Number(opt("jobs", 6)), extra = argv.filter((a) => a !== "all" && path.resolve(a) !== dir);
  const outDir = opt("out", fs.mkdtempSync(path.join(require("os").tmpdir(), "prof-")));
  const queue = CASES.slice(), results = {};
  let running = 0;
  const next = () => {
    if (!queue.length) { if (!running) done(); return; }
    const c = queue.shift(); running++;
    const out = path.join(outDir, c + ".json");
    const ch = cp.spawn(process.execPath, ["--expose-gc", __filename, dir, c, ...extra.filter((a, i) => a !== "--out" && extra[i - 1] !== "--out" && a !== "--json" && extra[i - 1] !== "--json"), "--json", out], { stdio: ["ignore", "pipe", "inherit"] });
    let txt = ""; ch.stdout.on("data", (d) => txt += d);
    ch.on("exit", () => { running--; process.stdout.write(txt); try { results[c] = JSON.parse(fs.readFileSync(out, "utf8")); } catch (e) {} next(); });
  };
  const done = () => {
    console.log(`\n${"case".padEnd(10)} ${"units".padStart(5)} ${"mean".padStart(7)} ${"p50".padStart(7)} ${"p95".padStart(7)} ${"p99".padStart(7)} ${"max".padStart(7)}  late mean/p99/max     snap ms  gc max   heap MB`);
    for (const c of CASES) {
      const r = results[c]; if (!r) { console.log(c.padEnd(10) + " (failed)"); continue; }
      const f = (x) => String(x).padStart(7);
      console.log(`${c.padEnd(10)} ${String(r.maxUnits).padStart(5)} ${f(r.tick.mean)} ${f(r.tick.p50)} ${f(r.tick.p95)} ${f(r.tick.p99)} ${f(r.tick.max)}  ${r.lateThird.mean}/${r.lateThird.p99}/${r.lateThird.max}`.padEnd(80) + `${r.snapshot ? r.snapshot.mean : "-"}  ${r.gc.maxMs}  ${r.heap.map((h) => h.heapMB).join(" ")}`);
    }
    console.log("json in " + outDir);
  };
  for (let i = 0; i < jobs; i++) next();
}

// self and total (inclusive, each function counted once per sample however deep its recursion) time per function
function topFunctions(file) {
  const p = JSON.parse(fs.readFileSync(file, "utf8")), byId = new Map(), parent = new Map();
  for (const n of p.nodes) { byId.set(n.id, n); for (const c of n.children || []) parent.set(c, n.id); }
  const key = (n) => { const f = n.callFrame; return `${f.functionName || "(anon)"} ${path.basename(f.url || "")}:${f.lineNumber + 1}`; };
  const self = new Map(), total = new Map(), dt = p.timeDeltas;
  let all = 0;
  for (let i = 0; i < p.samples.length; i++) {
    const d = (dt[i + 1] ?? dt[i]) / 1000; all += d;
    let n = byId.get(p.samples[i]);
    const k0 = key(n); self.set(k0, (self.get(k0) || 0) + d);
    const seen = new Set();
    for (; n; n = byId.get(parent.get(n.id))) { const k = key(n); if (!seen.has(k)) { seen.add(k); total.set(k, (total.get(k) || 0) + d); } }
  }
  const N = Number(opt("n", 40)), pc = (x) => (100 * x / all).toFixed(1).padStart(5) + "%";
  console.log(`${file}: ${(all / 1000).toFixed(1)} s sampled`);
  console.log("self:");
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, N)) console.log(`  ${pc(v)}  ${pc(total.get(k))} total  ${k}`);
  console.log("total (sim functions):");
  for (const [k, v] of [...total].filter(([k]) => /sim_bundle/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, N)) console.log(`  ${pc(v)}  ${k}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
