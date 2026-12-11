// Court caster checks: the Stormcaller's storms (pulses, never stacking) and the Lumen Oracle's Thornwall force field
// (blocks ground units, pushes out whoever stands there, broken by massive units, ignored by aircraft, walked round).
// Small scripted scenes on a flat field, each printed with its numbers and PASS / FAIL.
//   node dev/casters.js [dir] [names...]        names: storm, stack, stagger, walkout, walkin, block, choke, pushout,
//                                               massive, air, path (default: all of them that the sim supports)
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const argv = process.argv.slice(2);
const dir = path.resolve(argv[0] && !/^[a-z]+$/.test(argv[0]) ? argv.shift() : path.join(__dirname, ".."));
const only = argv;
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
let seed = 4242;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game } = globalThis.SIM;
const D = GAME_DATA, U = D.units, T = D.tile, TICK = 30;

// ------------------------------------------------------------------------------------------------ the field
function arena(walls = []) {
  // an open flat map (the edge blocked) with optional blocked rectangles [tx, ty, w, h]; two players, Court (0) and
  // Concord (1), nobody's base on it, nothing ends the game
  const g = new Game([["A", false, "court", null], ["B", false, "concord", null]], () => {}, () => {}, 7, "TU");
  const N = g.terrain.length, W = Math.round(Math.sqrt(N));
  let open = 0, lv = 0;
  for (let i = 0; i < N; i++) if (g.block[i] === 0) { open = g.terrain[i]; lv = g.level[i]; break; }
  g.ents.clear();
  g.vents = [];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, edge = x < 1 || y < 1 || x >= W - 1 || y >= W - 1;
    g.terrain[i] = edge ? 1 : open; g.level[i] = lv; g.block[i] = edge ? 1 : 0; g.base_block[i] = edge ? 1 : 0;
    g.bloom[i] = 0; g.bloom_s[i] = 0;
  }
  for (const [tx, ty, w, h] of walls) for (let y = ty; y < ty + h; y++) for (let x = tx; x < tx + w; x++) { g.block[y * W + x] = 1; g.base_block[y * W + x] = 1; }
  g.bloom_tiles.clear();
  g.fit_dirty = true;
  g.update_bloom = () => {};
  g.check_end = () => {};
  g.detected_by = () => true;
  for (const p of g.players) { p.coal = 0; p.aether = 0; p.cap = 200; }
  g.W = W;
  g.update_vision();
  return g;
}
const spawn = (g, k, pidx, tx, ty) => { const u = g.spawn_unit(k, pidx, tx * T, ty * T); if (U[k].energy) u.energy = U[k].energy.max; return u; };
function block(g, k, pidx, cx, cy, n, gap = 0.75) {
  // n units of kind k in a square block round tile (cx, cy)
  const out = [], s = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) out.push(spawn(g, k, pidx, cx + ((i % s) - (s - 1) / 2) * gap, cy + (Math.floor(i / s) - (s - 1) / 2) * gap));
  return out;
}
const run = (g, secs, each) => { for (let i = 0; i < secs * TICK; i++) { g.step(); if (each) each(i); } };
const cmd = (g, pidx, m) => g.handle_cmd(pidx, m);
const lost = (us) => us.map((u) => u.maxhp - Math.max(0, u.dead ? 0 : u.hp));
const sum = (a) => a.reduce((s, v) => s + v, 0);
const fmt = (a) => a.map((v) => Math.round(v)).join(" ");
const results = [];
function check(name, ok, line) {
  results.push([name, ok]);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(9)} ${line}`);
}

// ------------------------------------------------------------------------------------------------ storms
const SP = U.stormcaller.lightning;
const total = SP.dmg;                                // the whole storm, by data
function stormScene(casts, after) {
  // nine Riflemen on Hold Position in a tight block at (30, 30); Stormcallers at 22 tiles west cast at the block's
  // middle: casts = [[seconds after the start, caster index], ...]; after(g, rifles) may give orders when the storm breaks
  const g = arena();
  const rifles = block(g, "rifleman", 1, 30, 30, 9, 0.7);
  cmd(g, 1, { c: "hold", ids: rifles.map((u) => u.id) });
  const callers = [0, 1, 2].map((i) => spawn(g, "stormcaller", 0, 22, 28 + i * 2));
  const pending = casts.slice();
  for (let t = 0; t < 8 * TICK; t++) {
    for (const c of pending.filter((c) => Math.round(c[0] * TICK) === t)) cmd(g, 0, { c: "lightning", ids: [callers[c[1]].id], x: 30 * T, y: 30 * T });
    if (after) after(g, rifles, t);
    g.step();
  }
  return { g, rifles, lost: lost(rifles) };
}
const SCENES = {};
SCENES.storm = () => {
  const r = stormScene([[0, 0]]);
  const inner = r.lost.filter((v) => v > 0);
  check("storm", Math.max(...r.lost) <= total + 0.5 && Math.max(...r.lost) >= total * 0.9,
        `one storm on 9 Riflemen holding: lost per unit ${fmt(r.lost)} (whole storm ${total}; ${inner.length} struck), sum ${Math.round(sum(r.lost))}`);
  return r;
};
SCENES.stack = () => {
  const one = stormScene([[0, 0]]), two = stormScene([[0, 0], [0, 1]]), three = stormScene([[0, 0], [0, 1], [0, 2]]);
  check("stack", sum(two.lost) <= sum(one.lost) + 0.5 && sum(three.lost) <= sum(one.lost) + 0.5,
        `same spot, same moment: 1 storm ${Math.round(sum(one.lost))}, 2 storms ${Math.round(sum(two.lost))}, 3 storms ${Math.round(sum(three.lost))} lost in all; worst unit ${Math.round(Math.max(...three.lost))}`);
};
SCENES.stagger = () => {
  // a second storm on the same spot 0.7 s later: while the two overlap a unit is struck once a pulse; it only lasts longer
  const one = stormScene([[0, 0]]), two = stormScene([[0, 0], [0.7, 1]]);
  const pulse = total / SP.pulses, extra = Math.ceil(0.7 / SP.every) + 1;
  check("stagger", Math.max(...two.lost) <= total + extra * pulse + 0.5,
        `second storm 0.7 s later: worst unit ${Math.round(Math.max(...two.lost))} (one storm ${Math.round(Math.max(...one.lost))}, two storms stacked would be ${2 * total}); in all ${Math.round(sum(two.lost))} v ${Math.round(sum(one.lost))}`);
};
SCENES.walkout = () => {
  // the Riflemen walk out east as the first pulse lands
  const land = Math.round(SP.delay * TICK) + 1;
  const r = stormScene([[0, 0]], (g, rifles, t) => { if (t === land) cmd(g, 1, { c: "move", ids: rifles.filter((u) => !u.dead).map((u) => u.id), x: 40 * T, y: 30 * T }); });
  const still = stormScene([[0, 0]]);
  check("walkout", sum(r.lost) < sum(still.lost) * 0.75,
        `walking out when it breaks: lost ${Math.round(sum(r.lost))} in all, worst ${Math.round(Math.max(...r.lost))} (standing: ${Math.round(sum(still.lost))}, worst ${Math.round(Math.max(...still.lost))})`);
};
SCENES.walkin = () => {
  // a Rifleman 5 tiles west walks through the middle of the storm once it is breaking
  const land = Math.round(SP.delay * TICK) + 1;
  const g = arena();
  const caller = spawn(g, "stormcaller", 0, 22, 30);
  const r = spawn(g, "rifleman", 1, 30, 36);
  cmd(g, 0, { c: "lightning", ids: [caller.id], x: 30 * T, y: 30 * T });
  for (let t = 0; t < 8 * TICK; t++) { if (t === land) cmd(g, 1, { c: "move", ids: [r.id], x: 30 * T, y: 24 * T }); g.step(); }
  const l = r.maxhp - r.hp;
  check("walkin", l > 0 && l < total, `walking through the storm after it broke: lost ${Math.round(l)} of a whole storm's ${total}`);
};

// ------------------------------------------------------------------------------------------------ run
const ALL = Object.keys(SCENES);
const want = only.length ? only : ALL;
for (const k of want) {
  if (!SCENES[k]) { console.log(`(no scene ${k})`); continue; }
  try { SCENES[k](); } catch (err) { check(k, false, "threw " + (err && err.stack || err)); }
}
const bad = results.filter((r) => !r[1]);
console.log(`${results.length - bad.length} of ${results.length} pass`);
process.exitCode = bad.length ? 1 : 0;
