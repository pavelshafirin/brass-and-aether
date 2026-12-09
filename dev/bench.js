// Headless movement bench for the simulation (sim_bundle.js): scripted crowd scenarios on a flattened field, with
// numbers for arrival, overlap, smoothness and who got pushed. Compare a change against the previous commit.
//   node dev/bench.js                      all scenarios, this checkout
//   node dev/bench.js . blob follow        some scenarios
//   node dev/bench.js /path/to/other/copy  another copy of the game (e.g. a git worktree of the previous commit)
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const dir = path.resolve(process.argv[2] || path.join(__dirname, ".."));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game } = globalThis.SIM;
const T = GAME_DATA.tile, TICK = 30;

// deterministic Math.random for comparable runs
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

function newGame() {
  seed = 12345;
  const g = new Game([["A", false, "concord", 0], ["B", false, "concord", 1]], () => {}, () => {}, 7, "IE");
  // clear everything but the terrain so scenarios run on open ground
  for (const e of [...g.ents.values()]) if (!e.is_res && !e.is_bld) g.ents.delete(e.id);
  // flatten a 28x28-tile field in the middle of the map (open ground, one level, no resources/buildings)
  const W = Math.round(Math.sqrt(g.terrain.length)), H = W;
  const fx = Math.floor(W / 2) - 14, fy = Math.floor(H / 2) - 14;
  let open = -1, lv = 0;
  for (let i = 0; i < W * H; i++) if (g.block[i] === 0) { open = g.terrain[i]; lv = g.level[i]; break; }
  for (const e of [...g.ents.values()]) {
    const ex = e.x / T, ey = e.y / T;
    if (ex > fx - 3 && ex < fx + 31 && ey > fy - 3 && ey < fy + 31) g.ents.delete(e.id);
  }
  for (let y = fy; y < fy + 28; y++) for (let x = fx; x < fx + 28; x++) {
    const i = y * W + x; g.terrain[i] = open; g.level[i] = lv; g.block[i] = 0; g.base_block[i] = 0;
  }
  g.fit_dirty = true;
  g.field = { x0: fx * T, y0: fy * T, cx: (fx + 14) * T, cy: (fy + 14) * T };
  return g;
}

// find a big open square (k x k tiles) far from buildings
function openArea(g, k) {
  if (g.field) return g.field;
  const W = g.W ?? Math.round(Math.sqrt(g.terrain.length)), H = g.terrain.length / W;
  let best = null;
  for (let ty = 2; ty + k < H - 2; ty += 2) for (let tx = 2; tx + k < W - 2; tx += 2) {
    let ok = true;
    for (let y = ty; y < ty + k && ok; y++) for (let x = tx; x < tx + k && ok; x++) if (!g.pos_free((x + .5) * T, (y + .5) * T)) ok = false;
    if (ok) {
      // prefer away from ents
      let near = 1e9;
      for (const e of g.ents.values()) near = Math.min(near, Math.hypot(e.x - (tx + k / 2) * T, e.y - (ty + k / 2) * T));
      if (!best || near > best.near) best = { tx, ty, near };
    }
  }
  if (!best) throw new Error("no open area " + k);
  return { x0: best.tx * T, y0: best.ty * T, cx: (best.tx + k / 2) * T, cy: (best.ty + k / 2) * T, k };
}

function spawn(g, kind, owner, x, y, opts = {}) {
  const u = g.spawn_unit(kind, owner, x, y);
  if (opts.harmless) u.data = Object.assign({}, u.data, { dmg: 0 });
  return u;
}
const cmd = (g, pidx, m) => g.handle_cmd(pidx, m);

function grid(g, kind, owner, cx, cy, n, cols, gap, opts) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    out.push(spawn(g, kind, owner, cx + (c - (cols - 1) / 2) * gap, cy + (r - (Math.ceil(n / cols) - 1) / 2) * gap, opts));
  }
  return out;
}

function overlapStats(g) {
  const us = [...g.ents.values()].filter((e) => !e.is_bld && !e.is_res && !e.air && !e.hidden && !e.dead);
  let sum = 0, max = 0, n = 0;
  for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
    const a = us[i], b = us[j];
    const ov = a.r + b.r - Math.hypot(a.x - b.x, a.y - b.y);
    if (ov > 0.5) { sum += ov; n++; if (ov > max) max = ov; }
  }
  return { sum, max, n };
}

function run(g, ticks, watch, every) {
  const st = { ovSum: 0, ovMax: 0, ovPairs: 0, samples: 0 };
  const last = new Map();
  for (let t = 0; t < ticks; t++) {
    const before = new Map();
    for (const e of g.ents.values()) if (!e.is_bld && !e.is_res && !e.air) before.set(e.id, [e.x, e.y]);
    g.step();
    for (const e of g.ents.values()) {
      const b = before.get(e.id); if (!b) continue;
      const dx = e.x - b[0], dy = e.y - b[1];
      const pv = last.get(e.id);
      if (pv) { const j = Math.hypot(dx - pv[0], dy - pv[1]); if (dx || dy || pv[0] || pv[1]) { JERK.sum += j; JERK.n++; } }
      last.set(e.id, [dx, dy]);
      if (!e.order && Math.hypot(dx, dy) > g.stat_speed(e) / TICK * 1.15) JERK.pops++;
    }
    if (t % 3 === 0) {
      const o = overlapStats(g);
      st.ovSum += o.sum; st.ovPairs += o.n; st.ovMax = Math.max(st.ovMax, o.max); st.samples++;
    }
    if (every) every(t);
  }
  return st;
}

const scenarios = {
  // two friendly groups swap places
  crossing() {
    const g = newGame(); const A = openArea(g, 22);
    const L = grid(g, "rifleman", 0, A.cx - 7 * T, A.cy, 20, 4, 24);
    const R = grid(g, "rifleman", 0, A.cx + 7 * T, A.cy, 20, 4, 24);
    cmd(g, 0, { c: "move", ids: L.map((u) => u.id), x: A.cx + 7 * T, y: A.cy });
    cmd(g, 0, { c: "move", ids: R.map((u) => u.id), x: A.cx - 7 * T, y: A.cy });
    return finishStats(g, L.concat(R), 30 * TICK);
  },
  // one big blob to a single point (arrival consistency)
  blob() {
    const g = newGame(); const A = openArea(g, 22);
    const us = grid(g, "rifleman", 0, A.cx - 7 * T, A.cy, 36, 6, 22).concat(grid(g, "ironclad", 0, A.cx - 7 * T, A.cy + 5 * T, 4, 4, 60));
    cmd(g, 0, { c: "move", ids: us.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    return finishStats(g, us, 30 * TICK);
  },
  // walk through a friendly line holding position
  holdline() {
    const g = newGame(); const A = openArea(g, 22);
    const hold = [];
    for (let i = 0; i < 7; i++) hold.push(spawn(g, "rifleman", 0, A.cx, A.cy + (i - 3) * 30));
    cmd(g, 0, { c: "hold", ids: hold.map((u) => u.id) });
    const start = hold.map((u) => [u.x, u.y]);
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24);
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    const s = finishStats(g, mv, 30 * TICK);
    s.holdMaxDisp = Math.max(...hold.map((u, i) => Math.hypot(u.x - start[i][0], u.y - start[i][1]))).toFixed(1);
    return s;
  },
  // walk through a line of idle enemies (made harmless so nobody fights)
  enemyline() {
    const g = newGame(); const A = openArea(g, 22);
    const en = [];
    for (let i = 0; i < 7; i++) en.push(spawn(g, "rifleman", 1, A.cx, A.cy + (i - 3) * 30, { harmless: true }));
    const start = en.map((u) => [u.x, u.y]);
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24, { harmless: true });
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    const s = finishStats(g, mv, 30 * TICK);
    s.enemyMaxDisp = Math.max(...en.map((u, i) => Math.hypot(u.x - start[i][0], u.y - start[i][1]))).toFixed(1);
    return s;
  },
  // a packed blob on hold, a column walks straight at it
  holdblob() {
    const g = newGame(); const A = openArea(g, 22);
    const hold = grid(g, "rifleman", 0, A.cx, A.cy, 16, 4, 19);
    cmd(g, 0, { c: "hold", ids: hold.map((u) => u.id) });
    const start = hold.map((u) => [u.x, u.y]);
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24).concat(grid(g, "ironclad", 0, A.cx - 6 * T, A.cy + 4 * T, 2, 2, 64));
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    let maxStep = 0; const prev = hold.map((u) => [u.x, u.y]);
    const s = finishStats(g, mv, 30 * TICK);
    s.holdMaxDisp = Math.max(...hold.map((u, i) => Math.hypot(u.x - start[i][0], u.y - start[i][1]))).toFixed(1);
    return s;
  },
  // holders fighting: enemy melee charges into them
  holdfight() {
    const g = newGame(); const A = openArea(g, 22);
    const hold = grid(g, "rifleman", 0, A.cx, A.cy, 12, 3, 22);
    cmd(g, 0, { c: "hold", ids: hold.map((u) => u.id) });
    const start = hold.map((u) => [u.x, u.y]);
    for (const u of hold) { u.hp = u.maxhp = 1e6; }
    const en = grid(g, "boar", 1, A.cx + 6 * T, A.cy, 10, 5, 34);
    for (const u of en) { u.hp = u.maxhp = 1e6; }
    cmd(g, 1, { c: "amove", ids: en.map((u) => u.id), x: A.cx - 6 * T, y: A.cy });
    run(g, 15 * TICK);
    return { holdMaxDisp: Math.max(...hold.map((u, i) => Math.hypot(u.x - start[i][0], u.y - start[i][1]))).toFixed(1) };
  },
  // a crowd ordered to follow one unit that then stands still, and later walks off
  follow() {
    const g = newGame(); const A = openArea(g, 22);
    const lead = spawn(g, "rifleman", 0, A.cx, A.cy);
    const fol = grid(g, "rifleman", 0, A.cx - 5 * T, A.cy, 16, 4, 24).concat(grid(g, "ironclad", 0, A.cx - 5 * T, A.cy + 4 * T, 2, 2, 64));
    cmd(g, 0, { c: "move", ids: fol.map((u) => u.id), x: lead.x, y: lead.y, tid: lead.id });
    const x0 = lead.x, y0 = lead.y;
    let maxD = 0, path = 0, px = lead.x, py = lead.y;
    run(g, 10 * TICK, null, () => { maxD = Math.max(maxD, Math.hypot(lead.x - x0, lead.y - y0)); path += Math.hypot(lead.x - px, lead.y - py); px = lead.x; py = lead.y; });
    // settled? count followers still walking over the last second
    let walking = 0; const pv = new Map(fol.map((u) => [u.id, [u.x, u.y]]));
    run(g, TICK); for (const u of fol) if (Math.hypot(u.x - pv.get(u.id)[0], u.y - pv.get(u.id)[1]) > 3) walking++;
    // the leader walks off: followers come along, never shove it off its line
    cmd(g, 0, { c: "move", ids: [lead.id], x: A.cx + 8 * T, y: A.cy });
    let t0 = g.tick; run(g, 8 * TICK, null, () => {});
    const leadDone = !lead.order;
    return { leadMaxDisp_idle: maxD.toFixed(1), leadPath_idle: path.toFixed(1), followersStillWalking: walking, leadArrived: leadDone,
      leadGoalDist: (Math.hypot(lead.x - A.cx - 8 * T, lead.y - A.cy) / T).toFixed(2), jerk_px: (JERK.sum / Math.max(1, JERK.n)).toFixed(3) };
  },
  // walk through idle friends: they should step aside, then settle
  idlefriends() {
    const g = newGame(); const A = openArea(g, 22);
    const idle = [];
    for (let i = 0; i < 7; i++) idle.push(spawn(g, "rifleman", 0, A.cx, A.cy + (i - 3) * 26));
    const start = idle.map((u) => [u.x, u.y]);
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24);
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    const s = finishStats(g, mv, 30 * TICK);
    s.idleMeanDisp = (idle.reduce((a, u, i) => a + Math.hypot(u.x - start[i][0], u.y - start[i][1]), 0) / idle.length).toFixed(1);
    return s;
  },
  // a long wall of holders (too tight to slip between) across the way: walk round an end, don't press into it
  holdwall() {
    const g = newGame(); const A = openArea(g, 22);
    const hold = [];
    for (let i = 0; i < 15; i++) hold.push(spawn(g, "rifleman", 0, A.cx, A.cy + (i - 7) * 26));
    cmd(g, 0, { c: "hold", ids: hold.map((u) => u.id) });
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24).concat(grid(g, "ironclad", 0, A.cx - 6 * T, A.cy + 4 * T, 2, 2, 64));
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    const s = wallStats(g, mv, hold, 30 * TICK);
    return s;
  },
  // the same wall with a gap (three holders missing) off to one side: go through the gap
  holdgap() {
    const g = newGame(); const A = openArea(g, 22);
    const hold = [];
    for (let i = 0; i < 15; i++) if (i < 2 || i > 4) hold.push(spawn(g, "rifleman", 0, A.cx, A.cy + (i - 7) * 26));
    cmd(g, 0, { c: "hold", ids: hold.map((u) => u.id) });
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24);
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    return wallStats(g, mv, hold, 30 * TICK);
  },
  // idle friends a column walked through: once it has gone, do they go back to where they stood?
  pushreturn() {
    const g = newGame(); const A = openArea(g, 22);
    const idle = grid(g, "rifleman", 0, A.cx, A.cy, 9, 3, 28);
    run(g, TICK);                      // settle, then remember where they stand
    const start = idle.map((u) => [u.x, u.y]);
    const mv = grid(g, "rifleman", 0, A.cx - 6 * T, A.cy, 16, 4, 24);
    cmd(g, 0, { c: "move", ids: mv.map((u) => u.id), x: A.cx + 6 * T, y: A.cy });
    let maxDisp = 0;
    const s = finishStats(g, mv, 12 * TICK);
    run(g, 6 * TICK, null, () => { for (let i = 0; i < idle.length; i++) maxDisp = Math.max(maxDisp, Math.hypot(idle[i].x - start[i][0], idle[i].y - start[i][1])); });
    const disp = idle.map((u, i) => Math.hypot(u.x - start[i][0], u.y - start[i][1]));
    s.pushedMax_px = maxDisp.toFixed(1);
    s.idleEndMeanDisp_px = (disp.reduce((a, b) => a + b, 0) / disp.length).toFixed(1);
    s.idleEndMaxDisp_px = Math.max(...disp).toFixed(1);
    return s;
  },
  // tanks and infantry heading opposite ways through each other
  mixed() {
    const g = newGame(); const A = openArea(g, 22);
    const L = grid(g, "ironclad", 0, A.cx - 7 * T, A.cy, 6, 2, 64);
    const R = grid(g, "rifleman", 0, A.cx + 7 * T, A.cy, 24, 4, 24);
    cmd(g, 0, { c: "move", ids: L.map((u) => u.id), x: A.cx + 7 * T, y: A.cy });
    cmd(g, 0, { c: "move", ids: R.map((u) => u.id), x: A.cx - 7 * T, y: A.cy });
    return finishStats(g, L.concat(R), 30 * TICK);
  },
};

const JERK = { sum: 0, n: 0, pops: 0 };
// a walk past a wall of holders: the usual numbers, plus how long walkers spent pressed against a holder and how far
// they walked (a good path round is short and doesn't press)
function wallStats(g, us, hold, ticks) {
  let press = 0, walked = 0;
  const prev = new Map(us.map((u) => [u.id, [u.x, u.y]]));
  const start = hold.map((u) => [u.x, u.y]);
  const watch = () => {
    for (const u of us) {
      const p = prev.get(u.id); walked += Math.hypot(u.x - p[0], u.y - p[1]); prev.set(u.id, [u.x, u.y]);
      if (u.order && hold.some((h) => Math.hypot(h.x - u.x, h.y - u.y) <= h.r + u.r + 2)) press++;
    }
  };
  const goal = new Map(us.map((u) => [u.id, [u.order.x, u.order.y]]));
  const s = finishStatsWith(g, us, ticks, watch, goal);
  s.pressed_unit_s = (press / TICK).toFixed(1);
  s.meanWalked_tiles = (walked / us.length / T).toFixed(1);
  s.holdMaxDisp = Math.max(...hold.map((u, i) => Math.hypot(u.x - start[i][0], u.y - start[i][1]))).toFixed(1);
  return s;
}
function finishStats(g, us, ticks) {
  return finishStatsWith(g, us, ticks, null, new Map(us.map((u) => [u.id, [u.order.x, u.order.y]])));
}
function finishStatsWith(g, us, ticks, watch, goal) {
  let doneAt = null, settleAt = null;
  let jitter = 0, after = 0;
  const prev = new Map(us.map((u) => [u.id, [u.x, u.y]]));
  const st = run(g, ticks, null, (t) => {
    if (watch) watch(t);
    const busy = us.filter((u) => !u.dead && u.order && (u.order.t === "move"));
    if (doneAt === null && !busy.length) doneAt = t;
    let moving = 0;
    for (const u of us) {
      const p = prev.get(u.id), d = Math.hypot(u.x - p[0], u.y - p[1]);
      if (doneAt !== null) { jitter += d; }
      if (d > 0.3) moving++;
      prev.set(u.id, [u.x, u.y]);
    }
    if (doneAt !== null) after++;
    if (settleAt === null && doneAt !== null && moving === 0) settleAt = t;
  });
  const dist = us.map((u) => Math.hypot(u.x - goal.get(u.id)[0], u.y - goal.get(u.id)[1]));
  return {
    allOrdersDone_s: doneAt === null ? "never" : (doneAt / TICK).toFixed(1),
    stillMoving_s: settleAt === null ? "never" : (settleAt / TICK).toFixed(1),
    jitterAfterDone_px_per_unit_s: after ? (jitter / us.length / (after / TICK)).toFixed(2) : "-",
    meanGoalDist_tiles: (dist.reduce((a, b) => a + b, 0) / dist.length / T).toFixed(2),
    maxGoalDist_tiles: (Math.max(...dist) / T).toFixed(2),
    meanOverlap_px: (st.ovSum / Math.max(1, st.ovPairs)).toFixed(2),
    overlapPairsPerSample: (st.ovPairs / st.samples).toFixed(1),
    maxOverlap_px: st.ovMax.toFixed(1),
    jerk_px: (JERK.sum / Math.max(1, JERK.n)).toFixed(3),
    idlePops: JERK.pops,
  };
}

const want = process.argv.slice(3);
const names = want.length ? want : Object.keys(scenarios);
for (const n of names) {
  const t0 = Date.now();
  JERK.sum = 0; JERK.n = 0; JERK.pops = 0;
  const r = scenarios[n]();
  r.ms = Date.now() - t0;
  console.log(n.padEnd(12), JSON.stringify(r));
}
