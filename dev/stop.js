// The Stop button, checked on every kind of shooter: after Stop a unit (or tower) halts, drops the target it was
// attacking by every field that remembers one (attack order, picked target, a gun firing on the move, the anti-air
// gun, a boss's mounts, the archers on a beast's back) and does not fire at it again for STOP_PASS seconds (6),
// unless that enemy hurts it or a friend near it; any other enemy in reach is fair game at once; an order given after
// the Stop (Hold Position, an attack) is obeyed at once. Small scripted scenes on a flat field, PASS / FAIL with numbers.
//   node dev/stop.js [dir] [--table]      --table: also print the per-kind table of shots after Stop
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const argv = process.argv.slice(2);
const table = argv.includes("--table");
const dir = path.resolve(argv.find((a) => !a.startsWith("--")) || path.join(__dirname, ".."));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game } = globalThis.SIM;
const D = GAME_DATA, U = D.units, B = D.buildings, T = D.tile, TICK = 30;
const PASS_S = 6;       // STOP_PASS in sim_bundle.js

function arena() {
  // an open flat map, two players (Concord 0, Court 1), nobody's base on it, nothing ends the game
  const g = new Game([["A", false, "concord", null], ["B", false, "court", null]], () => {}, () => {}, 7, "TU");
  const N = g.terrain.length, W = Math.round(Math.sqrt(N));
  let open = 0, lv = 0;
  for (let i = 0; i < N; i++) if (g.block[i] === 0) { open = g.terrain[i]; lv = g.level[i]; break; }
  g.ents.clear(); g.vents = [];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, edge = x < 1 || y < 1 || x >= W - 1 || y >= W - 1;
    g.terrain[i] = edge ? 1 : open; g.level[i] = lv; g.block[i] = edge ? 1 : 0; g.base_block[i] = edge ? 1 : 0;
    g.bloom[i] = 0; g.bloom_s[i] = 0;
  }
  g.bloom_tiles.clear(); g.fit_dirty = true; g.update_bloom = () => {}; g.check_end = () => {};
  for (const p of g.players) { p.coal = 0; p.aether = 0; p.cap = 200; }
  g.update_vision();
  return g;
}
// every shot (main weapon, anti-air gun, a boss's mounts): [tick, shooter, target]
const shots = [];
const P = Game.prototype, of = P.fire, obf = P.boss_fire;
P.fire = function (a, t, w = null) { shots.push([this.tick, a.id, t.id]); return of.call(this, a, t, w); };
P.boss_fire = function (u, w, tg, mx, my) { shots.push([this.tick, u.id, tg.id]); return obf.call(this, u, w, tg, mx, my); };
const run = (g, secs) => { for (let i = 0; i < Math.round(secs * TICK); i++) g.step(); };

function dummy(g, k, owner, x, y, armed = false) {
  // a target that lasts: huge health; unarmed ones stand on Hold Position with auto-attack off
  const d = g.spawn_unit(k, owner, x, y);
  d.hp = d.maxhp = 1e7;
  if (!armed) { d.noauto = true; g.set_order(d, { t: "hold" }); }
  return d;
}

// One scene: shooter `kind` (a unit, or a building with opts.bld) of player 0 told to attack a durable enemy for 5 s,
// then Stop (opts.after: what is done then). Returns shot counts at the old target and at a second enemy.
function scene(kind, opts = {}) {
  const g = arena(); shots.length = 0;
  let a, rng, ar;
  if (opts.bld) { a = g.place_building(kind, 0, 29, 29, true); rng = B[kind].range; ar = B[kind].size / 2; }
  else {
    a = g.spawn_unit(kind, 0, 30 * T, 30 * T); rng = U[kind].range; ar = U[kind].radius; a.face = 0; a.tface = 0;
    a.hp = a.maxhp = 1e6;
  }
  for (const u of opts.ups || []) g.players[0].ups.add(u);
  const tk = opts.tk || "sentinel", tr = U[tk].radius;
  const edge = Math.min(rng * 0.6, opts.armed ? 3.5 : 99);
  const tg = dummy(g, tk, 1, a.x + (ar + tr + edge) * T, a.y, opts.armed);
  const o2 = opts.other ? dummy(g, tk, 1, a.x, a.y + (ar + tr + edge) * T) : null;
  const riders = [];
  if (opts.riders) {
    for (let i = 0; i < 2; i++) { const r = g.spawn_unit("archer", 0, a.x - 2 * T, a.y + i * T); r.hp = r.maxhp = 1e6; riders.push(r); }
    g.handle_cmd(0, { c: "board", ids: riders.map((r) => r.id), tid: a.id });
    run(g, 3);
  }
  let friend = null;
  if (opts.friend) { friend = g.spawn_unit("rifleman", 0, tg.x - T, a.y - 2.5 * T); friend.hp = friend.maxhp = 1e6; friend.noauto = true; g.set_order(friend, { t: "hold" }); }
  g.handle_cmd(0, { c: "attack", ids: [a.id], tid: tg.id });
  run(g, 5);
  const t0 = g.tick, x0 = a.x, y0 = a.y, before = shots.filter((s) => s[2] === tg.id && s[1] === a.id).length;
  g.handle_cmd(0, { c: "stop", ids: [a.id] });
  const marks = [a.target, a.fom_id, a.aa_tgt, ...(a.bs && a.bs.w ? a.bs.w.map((st) => st.tgt) : []), ...riders.map((r) => r.target)];
  const cleared = marks.every((m) => m == null);
  if (opts.friend) g.handle_cmd(1, { c: "attack", ids: [tg.id], tid: friend.id });       // the spared enemy turns on a friend
  if (opts.after === "hold") g.handle_cmd(0, { c: "hold", ids: [a.id] });
  if (opts.after === "attack") g.handle_cmd(0, { c: "attack", ids: [a.id], tid: tg.id });
  if (opts.after === "move") g.handle_cmd(0, { c: "move", ids: [a.id], x: a.x - 8 * T, y: a.y });
  let lx = a.x, ly = a.y;
  for (let i = 0; i < 8 * TICK; i++) { lx = a.x; ly = a.y; g.step(); }
  const mine = new Set([a.id, ...riders.map((r) => r.id)]);
  const r = { before, old: [0, 0, 0, 0], other: 0, first: null, ofirst: null, cleared };
  for (const s of shots) {
    if (s[0] < t0 || !mine.has(s[1])) continue;
    const dt = (s[0] - t0) / TICK;
    if (s[2] === tg.id) {
      if (dt < 1) r.old[0]++; if (dt < 3) r.old[1]++; if (dt < PASS_S - 0.1) r.old[2]++; r.old[3]++;
      if (r.first == null) r.first = dt;
    } else if (o2 && s[2] === o2.id) { r.other++; if (r.ofirst == null) r.ofirst = dt; }
  }
  r.moved = Math.hypot(a.x - x0, a.y - y0) / T;
  if (friend) r.fd = Math.hypot(friend.x - a.x, friend.y - a.y) / T;
  r.moving = Math.hypot(a.x - lx, a.y - ly) > 0.05;
  return r;
}

const results = [];
function check(name, ok, line) { results.push([name, ok]); console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(30)} ${line}`); }
const f2 = (v) => (v == null ? "-" : v.toFixed(2));

// every kind of shooter: riflemen and archers (wind-up), the Walker, the Ironclad (fires on the move, turret), the
// Dreadnought (slow body, flak turret), the Gyrocopter (Sky Rockets), the Landship and the Dragon (bosses with
// mounts), the Behemoth with archers on its back, the Roc (diving passes), the Mortar, the Bog Spitter, towers
const KINDS = [
  ["rifleman"], ["archer"], ["walker"], ["ironclad"], ["dreadnought"], ["gyro"], ["landship"], ["dragon"],
  ["gyro", { tk: "glimmerwing", ups: ["skyRockets"], label: "gyro sky rockets" }],
  ["dreadnought", { tk: "glimmerwing", ups: ["flakTurret"], label: "dreadnought flak" }],
  ["behemoth"], ["behemoth", { riders: true, label: "behemoth + riders" }], ["roc"], ["mortar"], ["spitter"],
  ["cannontower", { bld: true }], ["tower", { bld: true }], ["thornspitter", { bld: true }],
];
if (table) console.log("kind               before | old target after Stop: <1s <3s <6s <8s | 1st s | moved | 2nd enemy: old <8s, other <8s, 1st s");
for (const [k, o = {}] of KINDS) {
  const name = o.label || k;
  const a = scene(k, o), b = scene(k, Object.assign({ other: true }, o));
  if (table) console.log(`${name.padEnd(18)} ${String(a.before).padStart(6)} | ${a.old.map((v) => String(v).padStart(4)).join("")}${"".padStart(18)} | ${f2(a.first).padStart(5)} | ${a.moved.toFixed(2).padStart(5)} | ${b.old[3]}, ${b.other}, ${f2(b.ofirst)}`);
  // the glider (Roc) finishes its pass and circles: it is not standing still, by design
  const still = U[k] && U[k].glide ? true : a.moved < 0.3;
  check(name + ": holds fire", a.before > 0 && a.cleared && a.old[2] === 0 && still,
        `shots before Stop ${a.before}; at the old target in the ${PASS_S} s after ${a.old[2]}; marks cleared ${a.cleared}; moved ${a.moved.toFixed(2)} tiles`);
  check(name + ": then defends itself", a.old[3] > 0, `shots at the old target once the ${PASS_S} s are over: ${a.old[3]} (first at ${f2(a.first)} s)`);
  const cd = U[k] ? U[k].cd : B[k].cd;
  check(name + ": other enemy at once", b.old[2] === 0 && b.other > 0 && b.ofirst <= cd + 1.5,
        `second enemy in reach: shots at it ${b.other}, first after ${f2(b.ofirst)} s (reload ${cd} s); at the old target ${b.old[2]}`);
}
// the spared enemy fights back, at the unit itself or at a friend beside it: fair game again at once
for (const [k, o = {}] of [["rifleman"], ["ironclad"], ["dreadnought"], ["cannontower", { bld: true }], ["behemoth", { riders: true, label: "behemoth + riders" }]]) {
  const name = o.label || k;
  const a = scene(k, Object.assign({ tk: "archer", armed: true }, o));
  check(name + ": shot at, shoots back", a.first != null && a.first < 3.5, `the old target shoots at it: first shot back after ${f2(a.first)} s`);
}
{
  const a = scene("rifleman", { friend: true });
  check("rifleman: friend shot at", a.first != null && a.first < 3.5, `the old target turns on a Rifleman beside it, ${f2(a.fd)} tiles from the stopped one: first shot back after ${f2(a.first)} s`);
}
// orders after the Stop are obeyed as ever
for (const k of ["rifleman", "ironclad", "dreadnought"]) {
  for (const after of ["hold", "attack"]) {
    const a = scene(k, { after });
    check(`${k}: ${after} after Stop`, a.first != null && a.first <= U[k].cd + 1, `first shot at the old target after ${f2(a.first)} s (reload ${U[k].cd} s)`);
  }
}
// a move order after Stop: the Ironclad, which fires on the move, picks its targets as it drives, but not the one it
// was told to stop shooting (a move says nothing of whom to shoot, so the pass-over goes on)
{
  const a = scene("ironclad", { after: "move" });
  check("ironclad: move after Stop", a.old[2] === 0 && a.moved > 3, `driving off ${a.moved.toFixed(1)} tiles: shots at the old target in the ${PASS_S} s after ${a.old[2]}`);
}
const bad = results.filter((r) => !r[1]);
console.log(`\n${results.length - bad.length} of ${results.length} PASS${bad.length ? "; FAIL: " + bad.map((r) => r[0]).join(", ") : ""}`);
process.exitCode = bad.length ? 1 : 0;
