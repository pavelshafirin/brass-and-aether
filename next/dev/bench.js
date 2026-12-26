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
// deterministic Math.random for comparable runs (set before loading the sim, which seeds its own `random` from it)
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const SIM_SRC = fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8");
let Game;
const T = GAME_DATA.tile, TICK = 30;
// every scenario loads the sim afresh (its own `random` is seeded from Math.random at load), so results don't
// depend on which scenarios ran before
let runSeed = 0;
function reseed() {
  seed = 12345 + runSeed;
  vm.runInThisContext(SIM_SRC, { filename: "sim_bundle.js" });
  Game = globalThis.SIM.Game;
  if (onLoad) onLoad(Game);
}
let onLoad = null;            // (debugging) called with the freshly loaded Game class

function newGame() {
  reseed();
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

// ---------------------------------------------------------------------------------------------------- pass-through
// A group walks through a clump of idle units (friends, or enemies made harmless) on open ground, through a gap in a
// rock wall, over a real ramp or a real bridge of a fixed map. The numbers say how the walkers got through and what
// happened to the clump: did it step aside (yield) or was it shoved (separate), did it go back to its spots, did it
// dance about, did anyone end up off its level (pushed off a ramp) or inside a wall.
//   done_s      when the last walker finished its move ("never": still walking at the time limit)
//   t90_s       when 90% had finished       stuck   walkers more than 5 tiles short of the goal at the end
//   stall_s     walker-seconds spent with a move order but nearly standing (< 20% of its speed), per walker
//   detour      mean distance walked / straight-line distance
//   idleMax_t   the furthest any idle unit was moved (tiles)
//   step_px     how far idle units moved stepping aside (orca_yield), mean per unit
//   shove_px    how far they were shoved by bodies (separate), mean per unit; push% = shove / (shove + step)
//   endDisp_px  mean distance from their spots at the end; back%: share within 8 px (a third of a big body) of it
//   rev         idle direction reversals per idle unit (ping-pong); dance: idle px/unit/s in the last 3 s
//   ov / ovMax  mean and largest body overlap (px)    offLvl: idle units that ended on another level
//   inWall      unit-ticks with a centre on a blocked tile          enemyMax_px: how far idle enemies were moved
function mapGame(map) {
  reseed();
  const g = new Game([["A", false, "concord", 0], ["B", false, "concord", 1]], () => {}, () => {}, 7, map);
  for (const e of [...g.ents.values()]) if (!e.is_res && !e.is_bld) g.ents.delete(e.id);
  g.Wd = Math.round(Math.sqrt(g.terrain.length));
  return g;
}

// tile components of one terrain code (4 ramp, 6 bridge): centre, and the axis to cross it along
function sites(g, code) {
  const W = g.Wd ?? Math.round(Math.sqrt(g.terrain.length)), out = [], seen = new Uint8Array(W * W);
  for (let i = 0; i < W * W; i++) {
    if (g.terrain[i] !== code || seen[i]) continue;
    const comp = [], st = [i]; seen[i] = 1;
    while (st.length) {
      const j = st.pop(); comp.push(j); const x = j % W, y = (j / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = ny * W + nx;
        if (nx >= 0 && nx < W && ny >= 0 && ny < W && !seen[k] && g.terrain[k] === code) { seen[k] = 1; st.push(k); }
      }
    }
    let cx = 0, cy = 0;
    for (const j of comp) { cx += j % W + 0.5; cy += ((j / W) | 0) + 0.5; }
    cx /= comp.length; cy /= comp.length;
    let ax, ay;
    if (code === 4) {
      // a ramp: from the lower ground next to it to the higher
      let lx = 0, ly = 0, ln = 0, hx = 0, hy = 0, hn = 0;
      for (const j of comp) {
        const x = j % W, y = (j / W) | 0, L = g.level[j];
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const k = (y + dy) * W + x + dx;
          if (g.block[k] || g.terrain[k] === 4) continue;
          if (g.level[k] > L) { hx += x + dx; hy += y + dy; hn++; } else if (g.level[k] === L) { lx += x + dx; ly += y + dy; ln++; }
        }
      }
      ax = hx / hn - lx / ln; ay = hy / hn - ly / ln;
    } else {
      // a bridge: along its longer axis (the deck spans the water that way)
      let sxx = 0, syy = 0, sxy = 0;
      for (const j of comp) { const x = j % W + 0.5 - cx, y = ((j / W) | 0) + 0.5 - cy; sxx += x * x; syy += y * y; sxy += x * y; }
      const th = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      ax = Math.cos(th); ay = Math.sin(th);
    }
    const l = Math.hypot(ax, ay) || 1;
    out.push({ cx: cx * T, cy: cy * T, ax: ax / l, ay: ay / l, n: comp.length });
  }
  return out;
}

// a rock wall across the flat field (perpendicular to x) with a gap `gap` tiles wide at its middle
function rockWall(g, gap) {
  const W = Math.round(Math.sqrt(g.terrain.length)), F = g.field;
  const x = Math.floor(F.cx / T), y0 = Math.floor(F.y0 / T), y1 = y0 + 28, gc = Math.floor(F.cy / T);
  for (let y = y0; y < y1; y++) {
    if (y >= gc - Math.floor(gap / 2) && y < gc - Math.floor(gap / 2) + gap) continue;
    for (const xx of [x, x + 1]) { const i = y * W + xx; g.terrain[i] = 1; g.block[i] = 1; g.base_block[i] = 1; }
  }
  g.fit_dirty = true;
}

// Units of the given kinds packed round (cx, cy) as tightly as they fit (biggest first, each at the free spot nearest
// the centre), `gap` px apart; spread: how much farther the clump may reach across the axis (ax, ay) than along it.
function clump(g, specs, owner, cx, cy, gap = 4, opts = {}) {
  const ax = opts.ax ?? 1, ay = opts.ay ?? 0, spread = opts.spread ?? 1;
  if (runSeed) { cx += (Math.random() - 0.5) * 12; cy += (Math.random() - 0.5) * 12; }   // other seeds: a slightly other packing
  const list = [];
  for (const [kind, n] of specs) for (let i = 0; i < n; i++) list.push(kind);
  // interleave kinds of the same size class, biggest bodies first
  list.sort((a, b) => GAME_DATA.units[b].radius - GAME_DATA.units[a].radius);
  const placed = [], out = [];
  for (const kind of list) {
    const r = GAME_DATA.units[kind].radius * T;
    let best = null;
    for (let rad = 0; rad < 10 * T && !best; rad += 3) {
      const steps = Math.max(1, Math.round(2 * Math.PI * rad / 3));
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * 2 * Math.PI;
        // an ellipse: `spread` times as far across the axis as along it
        const along = Math.cos(a) * rad, across = Math.sin(a) * rad * spread;
        const x = cx + ax * along - ay * across, y = cy + ay * along + ax * across;
        if (!g.body_free(x, y, r, r >= 0.6 * T ? 2 : 1)) continue;
        if (placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < p[2] + r + gap)) continue;
        best = [x, y]; break;
      }
    }
    if (!best) throw new Error("no room for " + kind);
    placed.push([best[0], best[1], r]);
    out.push(spawn(g, kind, owner, best[0], best[1], opts));
  }
  return out;
}

// run a pass-through: `idle` stand, `groups` ([units, goal x, goal y]) are ordered off at once
let trace = null;             // (debugging) called every tick with (g, t, idle, movers)
function passRun(g, idle, groups, limit = 40, after = 8) {
  const movers = groups.flatMap((gr) => gr[0]);
  const all = idle.concat(movers);
  const W = Math.round(Math.sqrt(g.terrain.length));
  const lvl = (u) => g.level[Math.floor(u.y / T) * W + Math.floor(u.x / T)];
  // instrument: idle displacement by stepping aside vs by shoves
  const step = new Map(), shove = new Map();
  const isIdle = new Set(idle.map((u) => u.id));
  const wrap = (name, acc) => {
    const f = g[name].bind(g);
    g[name] = function () {
      const pos = idle.map((u) => [u.x, u.y]);
      f();
      idle.forEach((u, i) => acc.set(u.id, (acc.get(u.id) || 0) + Math.hypot(u.x - pos[i][0], u.y - pos[i][1])));
    };
  };
  wrap("orca_yield", step); wrap("separate", shove);
  run(g, 2 * TICK);                         // idle units settle in and take note of their spots
  const home = idle.map((u) => [u.x, u.y]), lv0 = idle.map(lvl);
  for (const u of idle) { step.set(u.id, 0); shove.set(u.id, 0); }
  for (const [us, gx, gy] of groups) cmd(g, 0, { c: "move", ids: us.map((u) => u.id), x: gx, y: gy });
  const goal = new Map(), start = new Map();
  for (const [us, gx, gy] of groups) for (const u of us) { goal.set(u.id, [u.order.x, u.order.y]); start.set(u.id, [u.x, u.y]); }
  const fin = new Map();
  let t = 0, doneAt = null, stall = 0, rev = 0, inWall = 0, idleMax = 0, danceD = 0, danceN = 0;
  const walked = new Map(), last = new Map(), prevP = new Map(all.map((u) => [u.id, [u.x, u.y]]));
  const ov = { sum: 0, n: 0, max: 0 };
  const total = (limit + after) * TICK;
  JERK.sum = 0; JERK.n = 0; JERK.pops = 0;
  for (; t < total; t++) {
    g.step();
    if (trace) trace(g, t, idle, movers);
    for (const u of all) {
      const p = prevP.get(u.id), dx = u.x - p[0], dy = u.y - p[1], d = Math.hypot(dx, dy);
      prevP.set(u.id, [u.x, u.y]);
      if (!g.pos_free(u.x, u.y)) inWall++;
      if (isIdle.has(u.id)) {
        const pv = last.get(u.id);
        if (pv && d > 0.5 && pv[2] > 0.5 && dx * pv[0] + dy * pv[1] < 0) rev++;
        if (d > 0.5 || !pv) last.set(u.id, [dx, dy, d]);
        const i = idle.indexOf(u);
        idleMax = Math.max(idleMax, Math.hypot(u.x - home[i][0], u.y - home[i][1]));
        if (doneAt !== null && t >= doneAt + (after - 3) * TICK) { danceD += d; danceN++; }
      } else {
        walked.set(u.id, (walked.get(u.id) || 0) + d);
        if (u.order && u.order.t === "move") { if (d < 0.2 * g.stat_speed(u) / TICK) stall++; }
        else if (!fin.has(u.id)) fin.set(u.id, t);
      }
    }
    if (t % 3 === 0) {
      const o = overlapStats(g);
      ov.sum += o.sum; ov.n += o.n; ov.max = Math.max(ov.max, o.max);
    }
    if (doneAt === null && movers.every((u) => !u.order || u.order.t !== "move")) doneAt = t;
    if (doneAt === null && t >= limit * TICK) break;        // still walking at the time limit
    if (doneAt !== null && t >= doneAt + after * TICK) break;
  }
  const times = movers.map((u) => fin.get(u.id) ?? Infinity).sort((a, b) => a - b);
  const t90 = times[Math.max(0, Math.ceil(0.9 * times.length) - 1)];
  const stuck = movers.filter((u) => Math.hypot(u.x - goal.get(u.id)[0], u.y - goal.get(u.id)[1]) > 5 * T).length;
  const det = movers.map((u) => walked.get(u.id) / Math.max(1, Math.hypot(goal.get(u.id)[0] - start.get(u.id)[0], goal.get(u.id)[1] - start.get(u.id)[1])));
  const disp = idle.map((u, i) => Math.hypot(u.x - home[i][0], u.y - home[i][1]));
  const n = Math.max(1, idle.length);
  const stepT = idle.reduce((a, u) => a + step.get(u.id), 0), shoveT = idle.reduce((a, u) => a + shove.get(u.id), 0);
  return {
    done_s: doneAt === null ? "never" : (doneAt / TICK).toFixed(1),
    t90_s: t90 === Infinity ? "never" : (t90 / TICK).toFixed(1),
    stuck,
    stall_s: (stall / TICK / movers.length).toFixed(2),
    detour: (det.reduce((a, b) => a + b, 0) / det.length).toFixed(2),
    idleMax_t: (idleMax / T).toFixed(2),
    step_px: (stepT / n).toFixed(1),
    shove_px: (shoveT / n).toFixed(1),
    "push%": stepT + shoveT > 1 ? Math.round(100 * shoveT / (stepT + shoveT)) : 0,
    endDisp_px: (disp.reduce((a, b) => a + b, 0) / n).toFixed(1),
    "back%": Math.round(100 * idle.filter((u, i) => disp[i] <= Math.max(8, 0.3 * u.r)).length / n),
    rev: (rev / n).toFixed(1),
    dance: danceN ? (danceD / danceN * TICK).toFixed(2) : "-",
    ov: (ov.sum / Math.max(1, ov.n)).toFixed(2),
    ovMax: ov.max.toFixed(1),
    offLvl: idle.filter((u, i) => lvl(u) !== lv0[i]).length,
    inWall,
  };
}

// one pass-through on the flat field: the idle clump in the middle, the walkers 7 tiles west, the goal 7 tiles east
function passOpen(idleSpecs, moverSpecs, opts = {}) {
  const g = newGame(); const A = g.field;
  if (opts.wall) rockWall(g, opts.wall);
  const own = opts.enemy ? 1 : 0;
  const idle = clump(g, idleSpecs, own, A.cx, A.cy, opts.gap ?? 4, { harmless: opts.enemy, spread: opts.spread ?? 1 });
  const groups = [[clump(g, moverSpecs, 0, A.cx - 7 * T, A.cy, 4, { harmless: opts.enemy }), A.cx + 7 * T, A.cy]];
  if (opts.back) groups.push([clump(g, opts.back, 0, A.cx + 7 * T, A.cy, 4), A.cx - 7 * T, A.cy]);
  const s = passRun(g, idle, groups);
  if (opts.enemy) { s.enemyMax_px = (s.idleMax_t * T).toFixed(1); }
  return s;
}

// the same over a real ramp (up it, from its low side) or bridge of a fixed map
function passSite(map, code, pick, idleSpecs, moverSpecs, opts = {}) {
  const g = mapGame(map);
  const S = sites(g, code);
  const s0 = typeof pick === "function" ? pick(S) : S[pick];
  let { cx, cy, ax, ay } = s0;
  if (opts.down) { ax = -ax; ay = -ay; }
  const D = (opts.dist ?? 7) * T;
  const idle = idleSpecs.length ? clump(g, idleSpecs, 0, cx, cy, opts.gap ?? 4, { ax, ay, spread: opts.spread ?? 1.6 }) : [];
  const groups = [[clump(g, moverSpecs, 0, cx - ax * D, cy - ay * D, 4, { ax, ay }), cx + ax * D, cy + ay * D]];
  if (opts.back) groups.push([clump(g, opts.back, 0, cx + ax * D, cy + ay * D, 4, { ax, ay }), cx - ax * D, cy - ay * D]);
  return passRun(g, idle, groups);
}

const MIXC = [["rifleman", 6], ["walker", 2], ["mortar", 1], ["ironclad", 1]];      // a Concord army standing about
const passScenarios = {
  // open ground
  p_rifle_iron()   { return passOpen([["ironclad", 6]], [["rifleman", 12]]); },              // light through heavy
  p_archer_behem() { return passOpen([["behemoth", 5]], [["archer", 12]]); },
  p_rifle_walker() { return passOpen([["walker", 10]], [["rifleman", 12]]); },
  p_archer_boar()  { return passOpen([["boar", 10]], [["archer", 12]]); },
  p_rifle_mortar() { return passOpen([["mortar", 8]], [["rifleman", 10]]); },
  p_iron_rifle()   { return passOpen([["rifleman", 20]], [["ironclad", 4]]); },              // heavy through light
  p_behem_court()  { return passOpen([["sentinel", 10], ["spitter", 4]], [["behemoth", 3]]); },
  p_mix_mix()      { return passOpen(MIXC, [["rifleman", 8], ["ironclad", 2], ["walker", 2]]); },
  p_court_mix()    { return passOpen([["sentinel", 8], ["boar", 4], ["spitter", 3], ["behemoth", 2]], [["archer", 8], ["boar", 3], ["behemoth", 1]]); },
  p_one_rifle()    { return passOpen(MIXC.concat([["rifleman", 10], ["ironclad", 2]]), [["rifleman", 1]]); },   // one unit through a blob
  p_one_iron()     { return passOpen([["rifleman", 24]], [["ironclad", 1]]); },
  p_workers_army() { return passOpen(MIXC.concat([["flamer", 4]]), [["engineer", 8]], { spread: 2 }); },  // a worker line through an army
  p_dense_heavy()  { return passOpen([["ironclad", 4], ["behemoth", 3], ["mortar", 4]], [["rifleman", 10], ["spider", 4]], { gap: 1 }); },
  p_enemy_heavy()  { return passOpen([["ironclad", 4], ["rifleman", 6]], [["rifleman", 12]], { enemy: true }); },   // must not give way
  // a gap three tiles wide in a rock wall, idle units standing in it
  c_rifle_iron()   { return passOpen([["ironclad", 2], ["rifleman", 4]], [["rifleman", 12]], { wall: 3 }); },
  c_iron_rifle()   { return passOpen([["rifleman", 10]], [["ironclad", 3]], { wall: 3 }); },
  c_archer_behem() { return passOpen([["behemoth", 2], ["boar", 2]], [["archer", 12]], { wall: 4 }); },
  c_twoway()       { return passOpen([], [["rifleman", 12], ["ironclad", 2]], { wall: 3, back: [["archer", 12], ["behemoth", 1]] }); },
  c_twoway_idle()  { return passOpen([["walker", 3]], [["rifleman", 10]], { wall: 4, back: [["archer", 10]] }); },
  // real ramps (Copperfen's main ramp, Ironwood's narrow back-door ramp, a Rimeglass gorge ramp)
  r_cf_main_mix()  { return passSite("CF", 4, 0, [["rifleman", 4], ["walker", 2], ["ironclad", 1]], [["rifleman", 10], ["walker", 2]]); },
  r_cf_main_heavy(){ return passSite("CF", 4, 0, [["ironclad", 2], ["mortar", 2]], [["rifleman", 12]], { down: true }); },
  r_ie_narrow()    { return passSite("IE", 4, (S) => S.filter((s) => s.n <= 3)[0], [["rifleman", 3], ["walker", 1]], [["rifleman", 8]], { spread: 0.6, dist: 6 }); },
  r_rg_court()     { return passSite("RG", 4, 2, [["sentinel", 4], ["boar", 2], ["behemoth", 1]], [["archer", 10], ["wolf", 4]]); },
  r_rg_twoway()    { return passSite("RG", 4, 2, [], [["rifleman", 10], ["walker", 2]], { back: [["archer", 10], ["boar", 2]] }); },
  // real bridges
  b_ie_mid_mix()   { return passSite("IE", 6, (S) => S.sort((a, b) => b.n - a.n)[0], [["walker", 3], ["rifleman", 6], ["ironclad", 1]], [["rifleman", 10], ["ironclad", 2]], { dist: 8 }); },
  b_cf_behem()     { return passSite("CF", 6, 2, [["behemoth", 2], ["boar", 3]], [["archer", 12]], { dist: 8 }); },
  b_tf_twoway()    { return passSite("TF", 6, 0, [], [["rifleman", 12], ["ironclad", 2]], { dist: 8, back: [["archer", 12], ["behemoth", 1]] }); },
};
Object.assign(scenarios, passScenarios);

// ------------------------------------------------------------------------------------------------------- melee
// Melee attackers (owner 1) attack-move into defenders (owner 0). Enemies never give way to each other, so the
// defenders should stay where they stand however hard they are pressed (unless they walk themselves, to fight); and
// the attackers must still get at them. Everyone has a huge pool of hit points so the fight lasts.
//   pushMax_px    how far the worst-pushed defender was moved by enemy bodies (separate, enemy pairs), over the fight
//   pushMean_px   the same, mean per defender (both must be 0)
//   dispMax_px / dispMean_px: distance from their spots (largest during, mean at the end), their own moves included
//   holdMax_px    defenders on Hold Position: the furthest any moved (must be 0)
//   hit%          attackers that landed at least one blow          dmg: damage dealt by attackers per second
function meleeRun(defSpecs, attSpecs, opts = {}) {
  const g = newGame(); const A = g.field;
  if (opts.ups) for (const u of opts.ups) g.players[1].ups.add(u);
  const def = clump(g, defSpecs, 0, A.cx, A.cy, opts.gap ?? 4, { spread: opts.spread ?? 1 });
  const att = clump(g, attSpecs, 1, A.cx + (opts.dist ?? 8) * T, A.cy, 4, {});
  if (opts.defAtt) for (const u of clump(g, opts.defAtt, 0, A.cx - 3 * T, A.cy, 4, {})) def.push(u);
  for (const u of def.concat(att)) { u.maxhp = u.hp = 1e7; }
  if (opts.hold) cmd(g, 0, { c: "hold", ids: def.map((u) => u.id) });
  run(g, TICK);
  const home = def.map((u) => [u.x, u.y]);
  // separate() weighs each overlapping pair with push_mass(a), push_mass(b) just before it moves them: note the pair,
  // and count a defender's moves made while it is paired with an enemy
  const push = new Map(def.map((u) => [u.id, 0])), isDef = new Set(def.map((u) => u.id));
  const pm = g.push_mass.bind(g), tm = g.try_move.bind(g);
  let pair = [null, null], inSep = false;
  g.push_mass = function (u) { pair = [pair[1], u]; return pm(u); };
  g.try_move = function (u, x, y) {
    // (a defender that walked or stepped into the enemy this tick, or was shoved into it by a friend, and is put back
    // doesn't count)
    if (!inSep || !isDef.has(u.id) || !pair[0] || !pair[1] || pair[0].owner === pair[1].owner || (u !== pair[0] && u !== pair[1])
        || u.moved || u.steer_tick === g.tick || u.yield_tick === g.tick || u.mv_tick >= 2 * g.tick) return tm(u, x, y);
    const x0 = u.x, y0 = u.y; tm(u, x, y);
    push.set(u.id, push.get(u.id) + Math.hypot(u.x - x0, u.y - y0));
  };
  const sep = g.separate.bind(g);
  g.separate = function () { inSep = true; pair = [null, null]; sep(); inSep = false; };
  const hp0 = def.reduce((a, u) => a + u.hp, 0);
  const hit = new Set();
  const fire = g.fire.bind(g);
  g.fire = function (a, t, w) { if (a.owner === 1 && t && t.owner === 0) hit.add(a.id); return fire(a, t, w); };
  cmd(g, 1, { c: "amove", ids: att.map((u) => u.id), x: A.cx, y: A.cy });
  const secs = opts.secs ?? 12;
  let dispMax = 0;
  run(g, secs * TICK, null, () => { def.forEach((u, i) => { dispMax = Math.max(dispMax, Math.hypot(u.x - home[i][0], u.y - home[i][1])); }); });
  const disp = def.map((u, i) => Math.hypot(u.x - home[i][0], u.y - home[i][1]));
  const pv = [...push.values()];
  return {
    pushMax_px: Math.max(...pv).toFixed(1),
    pushMean_px: (pv.reduce((a, b) => a + b, 0) / pv.length).toFixed(1),
    dispMax_px: dispMax.toFixed(1),
    dispMean_px: (disp.reduce((a, b) => a + b, 0) / disp.length).toFixed(1),
    "hit%": Math.round(100 * hit.size / att.length),
    dmg: Math.round((hp0 - def.reduce((a, u) => a + u.hp, 0)) / secs),
    ovMax: overlapStats(g).max.toFixed(1),
  };
}
const meleeScenarios = {
  m_wolf_rifle()   { return meleeRun([["rifleman", 9]], [["wolf", 10]]); },
  m_wolf_hold()    { return meleeRun([["rifleman", 9]], [["wolf", 10]], { hold: true }); },
  m_wolf_line()    { return meleeRun([["rifleman", 8]], [["wolf", 12]], { spread: 4 }); },        // a thin line
  m_spider_clump() { return meleeRun([["rifleman", 6], ["flamer", 3], ["rocketeer", 3]], [["spider", 8]]); },
  m_boar_charge()  { return meleeRun([["rifleman", 6], ["walker", 2]], [["boar", 6]], { ups: ["boarCharge"] }); },
  m_wolf_heavy()   { return meleeRun([["ironclad", 2], ["mortar", 2]], [["wolf", 12]]); },
  m_spider_wolf()  { return meleeRun([["spider", 8]], [["wolf", 10]]); },                          // melee against melee
  m_behem_line()   { return meleeRun([["rifleman", 8], ["walker", 2]], [["behemoth", 2], ["wolf", 6]], { spread: 2 }); },
};
Object.assign(scenarios, meleeScenarios);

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

const want = process.argv.slice(3).filter((a, i, all) => a !== "--seeds" && all[i - 1] !== "--seeds");
// "pass" stands for every pass-through scenario, "melee" for the melee ones, "old" for the others
const names = (want.length ? want : Object.keys(scenarios)).flatMap((n) => n === "pass" ? Object.keys(passScenarios)
  : n === "melee" ? Object.keys(meleeScenarios)
  : n === "old" ? Object.keys(scenarios).filter((k) => !(k in passScenarios) && !(k in meleeScenarios)) : [n]);
// required as a module (scratch debugging scripts): the scenarios and helpers, nothing run
if (require.main !== module) {
  module.exports = { setSeed(k) { runSeed = k; }, setTrace(f) { trace = f; }, setOnLoad(f) { onLoad = f; }, scenarios, passScenarios, newGame, mapGame, sites, clump, passRun, passOpen, passSite, rockWall, spawn, run, get Game() { return Game; }, T, TICK };
  return;
}
// pass-through and melee scenarios run with several seeds (--seeds n, default 3) and print the mean of each number ("never"
// counts as the time limit and is tallied in `never`)
const si = process.argv.indexOf("--seeds"), SEEDS = si > 0 ? Number(process.argv[si + 1]) : 3;
for (const n of names) {
  const t0 = Date.now();
  let r;
  if (n in passScenarios || n in meleeScenarios) {
    const rs = [];
    for (let k = 0; k < SEEDS; k++) { runSeed = k; JERK.sum = 0; JERK.n = 0; JERK.pops = 0; rs.push(scenarios[n]()); }
    runSeed = 0;
    r = {};
    for (const key of Object.keys(rs[0])) {
      const vals = rs.map((x) => x[key]);
      if (key === "done_s" || key === "t90_s") {
        const nv = vals.filter((v) => v === "never").length;
        r[key] = (vals.reduce((a, v) => a + (v === "never" ? 40 : Number(v)), 0) / vals.length).toFixed(1) + (nv ? "!" + nv : "");
      } else if (vals.every((v) => v !== "-" && !Number.isNaN(Number(v)))) {
        const m = vals.reduce((a, v) => a + Number(v), 0) / vals.length;
        r[key] = Number.isInteger(m) ? m : Number(m.toFixed(2));
      } else r[key] = vals[0];
    }
  } else {
    JERK.sum = 0; JERK.n = 0; JERK.pops = 0;
    r = scenarios[n]();
  }
  r.ms = Date.now() - t0;
  console.log(n.padEnd(12), JSON.stringify(r));
}
