// Crowd movement test bed: the behaviours good RTS movement is judged by, each as a scripted scenario with numbers
// (and, with --png, pictures of the paths), on a big flattened field or on real map sites. dev/bench.js covers the
// pass-through and melee details; this covers whole armies: chokes, ramps, bridges, crossing armies, arrival,
// formations, walls, surrounds, firing arcs, retreats, workers, aircraft, very large counts and tick cost.
//   node dev/crowd.js                              every scenario, this checkout
//   node dev/crowd.js . choke arrive               some scenarios ("quick" leaves out the 300-600 unit ones)
//   node dev/crowd.js /path/to/copy --seeds 3      another copy of the game, several seeds (means are printed)
//   node dev/crowd.js . choke --png /tmp/out       also write <scenario>.png (whole paths) and <scenario>_strip.png
//   node dev/crowd.js . --json out.json            also save the numbers (compare two runs with --diff a.json b.json)
// Numbers (movers are the units given the order the scenario measures; "never" = still going at the time limit):
//   last_s / t90_s   when the last (90% of the) movers finished their order      lag_s  last minus first arrival
//   unfin            movers that never finished                                  far    movers > 3 tiles from goal
//   path / pathMax   distance walked / shortest path on the bare terrain (mean / worst mover)
//   blk_s            seconds per mover with a move order but moving under 20% of its speed (turning on the spot is
//                    not counted)                                                blkMax_s  the worst mover
//   turn_ps          heading changes of more than 45 degrees from one tick to the next, per mover per second walking
//   creep            px per second per mover still moving after it arrived (jostling, sliding)
//   settle_s         from the last arrival until every mover stood still for a second
//   ov / ovMax       mean and largest body overlap of ground pairs (px); ovRel  largest overlap / smaller radius
//   inWall           unit-ticks with a centre on a blocked tile
//   pack             final radius of gyration / that of the same bodies packed at 80% density (1 = tight)
//   stretch          the longest the group got along its way, over its starting length
//   flow / flowEff   movers through the gap per second, and that over what the gap could carry (lanes x speed)
//   idleMax_t        how far idle bystanders were moved (tiles); back%: share back within a third of their body
//   hit% / fire90_s  attackers that struck at least once / when 90% had      up%  damage uptime: shots x cooldown
//                    over the time since each attacker first had a target     ring  attackers in contact / room round
//   ms / ms95        cost of one simulation tick (mean / 95th percentile; budget 33 ms; CPU time of this process)
//   start_s          how long movers stood before their first step (mean; startMax_s the worst)
//   slow / slowMax   time to finish over the time alone on the bare terrain (mean / worst mover)
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const SEEDS = Number(opt("--seeds", 1)), PNG = opt("--png", null), JSON_OUT = opt("--json", null), DIFF = opt("--diff", null);
// --vs <dir>: run every scenario on that copy too ("before") and paint both strips in one picture (--png <dir>/ba_<tag>_<name>.png)
const VS = opt("--vs", null), TAG = opt("--tag", "vs");
// --film: with --vs, also frames of before (left) and after (right) side by side under <png dir>/film_<tag>_<name>/,
// one per recorded frame (every 3 ticks), for ffmpeg
const FILM = argv.includes("--film") ? (argv.splice(argv.indexOf("--film"), 1), true) : false;
let dir = path.resolve(__dirname, "..");
if (argv.length && fs.existsSync(path.join(argv[0], "sim_bundle.js"))) dir = path.resolve(argv.shift());
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
const SRC = new Map();
let SIM_SRC = null;
function useSim(d) {
  if (!SRC.has(d)) SRC.set(d, fs.readFileSync(path.join(d, "sim_bundle.js"), "utf8"));
  SIM_SRC = SRC.get(d);
}
useSim(dir);
const T = GAME_DATA.tile, TICK = 30, DT = 1 / TICK;
const U = GAME_DATA.units;

// deterministic Math.random (the sim seeds its own `random` from it when loaded), reloaded for every run so a scenario
// doesn't depend on which ran before it
let seed = 1, runSeed = 0, Game = null, lastWorld = null;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function load() {
  seed = 4242 + 97 * runSeed;
  vm.runInThisContext(SIM_SRC, { filename: "sim_bundle.js" });
  Game = globalThis.SIM.Game;
  if (onLoad) onLoad(Game);
}
let onLoad = null;            // (profiling, debugging) called with each freshly loaded Game class
const rnd = () => Math.random();

// ------------------------------------------------------------------------------------------------------ worlds
// Players 0 and 2 allies (on maps with three seats or more), 1 the enemy. A real map, every unit removed; check_end off.
function world(map, three = false) {
  load();
  const slots = [["A", false, "concord", 0], ["B", false, "court", 1]];
  if (three) slots.push(["C", false, "court", 0]);
  const g = new Game(slots, () => {}, () => {}, 7, map);
  for (const e of [...g.ents.values()]) if (!e.is_res && !e.is_bld) g.ents.delete(e.id);
  g.check_end = () => {};
  g.Wd = Math.round(Math.sqrt(g.terrain.length));
  lastWorld = g;
  return g;
}

// a flat open square S tiles wide in the middle of the Sixfold Crown (176 tiles): one level, no rocks, buildings or
// resources on it or near it
function field(S = 64) {
  const g = world("HX", true), W = g.Wd;
  const fx = Math.floor(W / 2) - Math.floor(S / 2), fy = fx;
  let open = -1, lv = 0;
  for (let i = 0; i < W * W; i++) if (g.block[i] === 0 && g.terrain[i] !== 4 && g.terrain[i] !== 6) { open = g.terrain[i]; lv = g.level[i]; break; }
  for (const e of [...g.ents.values()]) {
    const ex = e.x / T, ey = e.y / T;
    if (ex > fx - 4 && ex < fx + S + 4 && ey > fy - 4 && ey < fy + S + 4) g.ents.delete(e.id);
  }
  for (let y = fy - 2; y < fy + S + 2; y++) for (let x = fx - 2; x < fx + S + 2; x++) {
    const i = y * W + x, edge = x < fx || y < fy || x >= fx + S || y >= fy + S;
    g.terrain[i] = edge ? 1 : open; g.level[i] = lv; g.block[i] = edge ? 1 : 0; g.base_block[i] = g.block[i];
  }
  g.fit_dirty = true;
  g.F = { x0: fx * T, y0: fy * T, x1: (fx + S) * T, y1: (fy + S) * T, cx: (fx + S / 2) * T, cy: (fy + S / 2) * T, S };
  return g;
}

// rock over the tiles of a rectangle (tile coordinates, inclusive)
function rock(g, tx0, ty0, tx1, ty1) {
  const W = g.Wd;
  for (let y = Math.min(ty0, ty1); y <= Math.max(ty0, ty1); y++) for (let x = Math.min(tx0, tx1); x <= Math.max(tx0, tx1); x++) {
    const i = y * W + x; g.terrain[i] = 1; g.block[i] = 1; g.base_block[i] = 1;
  }
  g.fit_dirty = true;
}
const tl = (px) => Math.floor(px / T);

// tile components of one terrain code (4 ramp, 6 bridge) of a real map: centre and the axis to cross along
function sites(g, code) {
  const W = g.Wd, out = [], seen = new Uint8Array(W * W);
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

// ------------------------------------------------------------------------------------------------------ armies
const kinds = (specs) => { const l = []; for (const [k, n] of specs) for (let i = 0; i < n; i++) l.push(k); return l; };

// An army in ranks across the axis (ax, ay), centred on (cx, cy), `width` px wide: kinds interleaved (a real army is
// mixed, not sorted), each rank as deep as its biggest body, `gap` px between bodies. Places only on free ground.
function army(g, specs, owner, cx, cy, o = {}) {
  const ax = o.ax ?? 1, ay = o.ay ?? 0, px = -ay, py = ax, gap = o.gap ?? 6;
  let list = kinds(specs);
  // interleave: deal the kinds out round-robin (deterministic)
  const by = new Map(); for (const k of list) { if (!by.has(k)) by.set(k, []); by.get(k).push(k); }
  list = []; while ([...by.values()].some((a) => a.length)) for (const a of by.values()) if (a.length) list.push(a.pop());
  const width = o.width ?? Math.max(4 * T, Math.sqrt(list.reduce((a, k) => a + (2 * U[k].radius * T + gap) ** 2, 0)) * (o.aspect ?? 1.4));
  const out = [];
  let i = 0, depth = 0;
  const ranks = [];
  while (i < list.length) {
    const rank = []; let w = 0, rmax = 0;
    while (i < list.length) {
      const d = 2 * U[list[i]].radius * T + gap;
      if (rank.length && w + d > width) break;
      rank.push(list[i]); w += d; rmax = Math.max(rmax, U[list[i]].radius * T); i++;
    }
    ranks.push({ rank, w, rmax });
  }
  const total = ranks.reduce((a, r) => a + 2 * r.rmax + gap, 0);
  depth = -total / 2;
  for (const { rank, w, rmax } of ranks) {
    depth += rmax + gap / 2;
    let s = -w / 2;
    for (const k of rank) {
      const r = U[k].radius * T;
      s += r + gap / 2;
      let x = cx + ax * depth + px * s, y = cy + ay * depth + py * s;
      if (o.jitter) { x += (rnd() - 0.5) * o.jitter; y += (rnd() - 0.5) * o.jitter; }
      if (U[k].tags.includes("air") || g.body_free(x, y, r, r >= 0.6 * T ? (r >= 1.2 * T ? 3 : 2) : 1)) {
        const u = g.spawn_unit(k, owner, x, y);
        if (o.harmless) u.data = Object.assign({}, u.data, { dmg: 0 });
        if (o.tough) u.hp = u.maxhp = 1e7;
        u._grp = o.grp ?? owner;
        out.push(u);
      }
      s += r + gap / 2;
    }
    depth += rmax + gap / 2;
  }
  return out;
}
const ids = (us) => us.map((u) => u.id);
const cmd = (g, p, m) => g.handle_cmd(p, m);

// shortest path length on the bare terrain (no units), as compute_path would walk it: A* by size class, string-pulled
function idealLen(g, u, gx, gy, fx = null, fy = null) {
  if (fx != null) { u = Object.create(u); u.x = fx; u.y = fy; }        // from another point, as u
  if (u.air) return Math.hypot(gx - u.x, gy - u.y);
  const k = g.size_class(u), body = k > 1 ? u : null;
  if (g.line_clear(u.x, u.y, gx, gy, body)) return Math.hypot(gx - u.x, gy - u.y);
  const tiles = g.astar(tl(u.x), tl(u.y), tl(gx), tl(gy), undefined, k, null);
  const pts = tiles.map(([tx, ty]) => g.fit_point(tx, ty, k));
  if (pts.length) pts[pts.length - 1] = [gx, gy];
  let cx = u.x, cy = u.y, i = 0, len = 0;
  while (i < pts.length) {
    let j = pts.length - 1;
    while (j > i && !g.line_clear(cx, cy, pts[j][0], pts[j][1], body)) j--;
    len += Math.hypot(pts[j][0] - cx, pts[j][1] - cy);
    [cx, cy] = pts[j]; i = j + 1;
  }
  return Math.max(len, 1);
}

// ------------------------------------------------------------------------------------------------------ tracker
// Runs the game and measures. o: movers (their current orders are measured), idle (bystanders), att (attackers whose
// damage uptime counts), secs (limit), after (seconds to keep running after the last mover finished), done(u) (has u
// finished? default: no move / amove / patrol order), gate {x, ax, ay} (a line across the way: flow through it).
function track(g, o) {
  const movers = o.movers, idle = o.idle || [], att = o.att || [];
  const limit = (o.secs ?? 40) * TICK, after = (o.after ?? 3) * TICK;
  const moving = (u) => u.order && (u.order.t === "move" || u.order.t === "patrol" || (u.order.t === "amove" && u.target == null));
  const done = o.done || ((u) => !u.order || !["move", "amove", "patrol"].includes(u.order.t));
  const M = movers.map((u) => {
    const gx = u.order ? u.order.x : u.x, gy = u.order ? u.order.y : u.y;
    // the time it would take alone on the bare terrain (shortest path at full speed)
    const it = gx != null && !o.noIdeal ? idealLen(g, u, gx, gy) / Math.max(1, g.stat_speed(u)) * TICK : null;
    return { u, gx, gy, x0: u.x, y0: u.y, it, walked: 0, blk: 0, turns: 0, mt: 0,
      hx: 0, hy: 0, fin: null, creep: 0, creepT: 0, px: u.x, py: u.y, gate: null };
  });
  const I = idle.map((u) => ({ u, hx: u.x, hy: u.y, max: 0 }));
  const shots = new Map(), first = new Map(), died = new Map();
  const fire0 = g.fire.bind(g), attSet = new Set(att.map((u) => u.id));
  g.fire = function (a, t, w) { if (attSet.has(a.id)) shots.set(a.id, (shots.get(a.id) || 0) + 1); return fire0(a, t, w); };
  // travel axis: from the movers' centroid to their goals' centroid
  const cen = (arr, fx, fy) => [arr.reduce((s, m) => s + fx(m), 0) / arr.length, arr.reduce((s, m) => s + fy(m), 0) / arr.length];
  const [c0x, c0y] = cen(M, (m) => m.x0, (m) => m.y0), [c1x, c1y] = cen(M, (m) => m.gx, (m) => m.gy);
  let axx = c1x - c0x, axy = c1y - c0y; const al = Math.hypot(axx, axy) || 1; axx /= al; axy /= al;
  const ext = () => { let lo = 1e9, hi = -1e9; for (const m of M) { if (m.u.dead) continue; const s = m.u.x * axx + m.u.y * axy; lo = Math.min(lo, s); hi = Math.max(hi, s); } return hi - lo; };
  const ext0 = Math.max(ext(), 2 * T);
  let stretch = 1;
  const ms = [], ov = { sum: 0, n: 0, max: 0, rel: 0 };
  let inWall = 0, lastFin = null, still = 0, settle = null;
  const rec = [];                                     // positions every 3 ticks, for the pictures
  const all = () => [...g.ents.values()].filter((e) => !e.is_bld && !e.is_res && !e.hidden && !e.dead && !e.inside);
  let t = 0;
  for (; t < limit + after; t++) {
    // CPU time, not wall clock (the machine is shared): user + system microseconds of this process
    const c0 = process.cpuUsage();
    g.step();
    const c1 = process.cpuUsage(c0);
    ms.push((c1.user + c1.system) / 1000);
    if (o.each) o.each(g, t);
    let anyMove = false;
    for (const m of M) {
      const u = m.u;
      const dx = u.x - m.px, dy = u.y - m.py, d = Math.hypot(dx, dy);
      m.px = u.x; m.py = u.y;
      if (u.dead) { if (m.fin === null) m.fin = -1; continue; }
      if (!u.air && !g.pos_free(u.x, u.y)) inWall++;
      const step = Math.max(g.stat_speed(u), 1) * DT;
      if (m.fin === null) {
        m.walked += d;
        if (moving(u) && u.turn_tick !== g.tick) { m.mt++; if (d < 0.2 * step) m.blk++; }
        if (d > 0.15 * step) {
          if ((m.hx || m.hy) && (dx * m.hx + dy * m.hy) < Math.cos(Math.PI / 4) * d * Math.hypot(m.hx, m.hy)) m.turns++;
          m.hx = dx; m.hy = dy; m.wt = (m.wt || 0) + 1;
        }
        if (done(u)) m.fin = t;
      } else if (m.fin >= 0) { m.creep += d; m.creepT++; }
      if (d > 0.3) anyMove = true;
      if (m.st == null && d > 0.3) m.st = t;
      if (o.gate && m.gate === null && (u.x - o.gate.x) * o.gate.ax + (u.y - o.gate.y) * o.gate.ay > 0) m.gate = t;
    }
    for (const b of I) { if (!b.u.dead) b.max = Math.max(b.max, Math.hypot(b.u.x - b.hx, b.u.y - b.hy)); }
    for (const u of att) if (u.dead && !died.has(u.id)) died.set(u.id, t);
    for (const u of att) if (!u.dead && !first.has(u.id) && (u.target != null || (u.order && u.order.t === "attack"))) first.set(u.id, t);
    if (lastFin === null && M.every((m) => m.fin !== null)) lastFin = t;
    if (lastFin !== null && settle === null) { still = anyMove ? 0 : still + 1; if (still >= TICK) settle = t - TICK - lastFin; }
    if (t % 3 === 0) {
      const A = all();
      if (!o.noOverlap) {
        // overlap of ground bodies (a hash on 96 px cells keeps this cheap for big crowds); aircraft against aircraft
        const cell = new Map();
        for (const e of A) { const k = (Math.floor(e.x / 96) + 512) * 2048 + Math.floor(e.y / 96) + 512 + (e.air ? 1 << 30 : 0); (cell.get(k) || cell.set(k, []).get(k)).push(e); }
        for (const e of A) {
          if (e.order && e.order.t === "gather") continue;
          const cx = Math.floor(e.x / 96), cy = Math.floor(e.y / 96);
          for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) {
            const l = cell.get((cx + xx + 512) * 2048 + cy + yy + 512 + (e.air ? 1 << 30 : 0)); if (!l) continue;
            for (const f of l) {
              if (f.id <= e.id || (f.order && f.order.t === "gather")) continue;
              const v = e.r + f.r - Math.hypot(e.x - f.x, e.y - f.y);
              if (v > 0.5) { ov.sum += v; ov.n++; ov.max = Math.max(ov.max, v); ov.rel = Math.max(ov.rel, v / Math.min(e.r, f.r)); }
            }
          }
        }
      }
      if (lastFin === null) stretch = Math.max(stretch, ext() / ext0);
      if (PNG && !o.noRec) rec.push({ t, p: A.map((e) => [e.x, e.y, e.r, e._grp ?? (e.owner + 10), e.air ? 1 : 0, e.order && e.order.t === "hold" ? 1 : 0, e.id]) });
    }
    if (lastFin === null && t >= limit) break;
    if (lastFin !== null && t >= lastFin + after) break;
  }
  g.fire = fire0;
  const fins = M.filter((m) => m.fin !== null && m.fin >= 0).map((m) => m.fin).sort((a, b) => a - b);
  const alive = M.filter((m) => !m.u.dead);
  const q = (arr, p) => arr.length ? arr[Math.min(arr.length - 1, Math.max(0, Math.ceil(p * arr.length) - 1))] : NaN;
  const mean = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN;
  // walked against the shortest way from where it started to where it ended up (a unit that stopped short of its
  // goal at the edge of the crowd isn't credited with a short path)
  const pr = alive.map((m) => (m.walked + m.creep) / Math.max(T, idealLen(g, m.u, m.u.x, m.u.y, m.x0, m.y0)));
  const r = {
    last_s: lastFin === null ? "never" : +(lastFin / TICK).toFixed(1),
    t90_s: fins.length >= Math.ceil(0.9 * M.length) ? +(fins[Math.ceil(0.9 * M.length) - 1] / TICK).toFixed(1) : "never",
    lag_s: fins.length > 1 ? +((fins[fins.length - 1] - fins[0]) / TICK).toFixed(1) : 0,
    unfin: M.filter((m) => m.fin === null).length,
    far: alive.filter((m) => Math.hypot(m.u.x - m.gx, m.u.y - m.gy) > 3 * T).length,
    path: +mean(pr).toFixed(2), pathMax: +Math.max(...pr).toFixed(2),
    blk_s: +(mean(M.map((m) => m.blk)) / TICK).toFixed(2), blkMax_s: +(Math.max(...M.map((m) => m.blk)) / TICK).toFixed(1),
    turn_ps: +(mean(M.filter((m) => m.wt > 10).map((m) => m.turns / (m.wt / TICK)))).toFixed(2),
    creep: +(mean(M.filter((m) => m.creepT > 0).map((m) => m.creep / (m.creepT / TICK))) || 0).toFixed(2),
    settle_s: settle === null ? "never" : +(settle / TICK).toFixed(1),
    ov: +(ov.sum / Math.max(1, ov.n)).toFixed(2), ovMax: +ov.max.toFixed(1), ovRel: +ov.rel.toFixed(2),
    inWall,
    stretch: +stretch.toFixed(2),
    ms: +mean(ms).toFixed(2), ms95: +q([...ms].sort((a, b) => a - b), 0.95).toFixed(2),
  };
  // final packing of the movers that ended near their goals
  // start: how long movers stood before taking their first step (waiting for a path, turning)
  const sts = M.map((m) => m.st ?? t);
  r.start_s = +(mean(sts) / TICK).toFixed(2); r.startMax_s = +(Math.max(...sts) / TICK).toFixed(2);
  // slow: time to finish over the time alone on the bare terrain (1 = nobody was in its way)
  const sl = M.filter((m) => m.fin !== null && m.fin >= 0 && m.it > TICK).map((m) => m.fin / m.it);
  if (sl.length) { r.slow = +mean(sl).toFixed(2); r.slowMax = +Math.max(...sl).toFixed(2); }
  // final packing, by group (two armies that swapped places are two blobs)
  const grps = new Map();
  for (const m of alive) { const k = m.u._grp ?? 0; if (!grps.has(k)) grps.set(k, []); grps.get(k).push(m); }
  const packs = [];
  for (const near of grps.values()) {
    if (near.length < 3) continue;
    const [mx, my] = cen(near, (m) => m.u.x, (m) => m.u.y);
    const rg = Math.sqrt(mean(near.map((m) => (m.u.x - mx) ** 2 + (m.u.y - my) ** 2)));
    const R = Math.sqrt(near.reduce((a, m) => a + m.u.r * m.u.r, 0) / 0.8);
    packs.push(rg / (R / Math.SQRT2));
  }
  if (packs.length) r.pack = +mean(packs).toFixed(2);
  if (I.length) {
    r.idleMax_t = +(Math.max(...I.map((b) => b.max)) / T).toFixed(2);
    r["back%"] = Math.round(100 * I.filter((b) => Math.hypot(b.u.x - b.hx, b.u.y - b.hy) <= Math.max(8, b.u.r / 3)).length / I.length);
  }
  if (o.gate) {
    const gs = M.map((m) => m.gate).filter((x) => x !== null).sort((a, b) => a - b);
    if (gs.length > 4) {
      const a = q(gs, 0.1), b = q(gs, 0.9), n = gs.filter((x) => x >= a && x <= b).length;
      const flow = (n - 1) / Math.max(1 / TICK, (b - a) / TICK);
      r.flow = +flow.toFixed(2);
      // what the gap could carry: lanes of the movers' mean body, each lane passing one body per body length
      const d = 2 * mean(M.map((m) => m.u.r)), sp = mean(M.map((m) => g.stat_speed(m.u)));
      r.flowEff = +(flow / (Math.max(1, Math.floor(o.gate.w / d)) * sp / d)).toFixed(2);
    }
  }
  if (att.length) {
    const end = t;
    let up = 0, win = 0, hit = 0;
    const firstShot = [];
    for (const u of att) {
      const s = shots.get(u.id) || 0, f = first.get(u.id);
      if (s) hit++;
      if (f == null) continue;
      const cd = (u.data.cd || 1) * TICK, w = Math.max(1, (died.get(u.id) ?? end) - f);
      up += Math.min(w, s * cd); win += w;
    }
    r["hit%"] = Math.round(100 * hit / att.length);
    r["up%"] = Math.round(100 * up / Math.max(1, win));
  }
  r._rec = rec; r._M = M;
  return r;
}

// ------------------------------------------------------------------------------------------------------ scenarios
const CONCORD = [["rifleman", 24], ["flamer", 8], ["rocketeer", 6], ["walker", 6], ["ironclad", 4], ["mortar", 2]];
const COURT = [["archer", 20], ["sentinel", 10], ["wolf", 8], ["boar", 6], ["spitter", 4], ["behemoth", 2]];
const MIX_S = [["rifleman", 12], ["flamer", 4], ["walker", 3], ["ironclad", 2], ["mortar", 1]];
const scale = (specs, f) => specs.map(([k, n]) => [k, Math.max(1, Math.round(n * f))]);
// a wall across the field at x = cx, from edge to edge, with a gap `gap` tiles wide at gy (tile)
function wallAcross(g, txc, gap, gyc) {
  const F = g.F, ty0 = tl(F.y0), ty1 = tl(F.y1) - 1, a = gyc - Math.floor(gap / 2), b = a + gap - 1;
  if (a > ty0) rock(g, txc, ty0, txc + 1, a - 1);
  if (b < ty1) rock(g, txc, b + 1, txc + 1, ty1);
}

const S = {
  // a mixed army of 50 through a 4-tile gap in a wall, 14 tiles on (chokes: lanes, queueing, big bodies wedging)
  choke() {
    const g = field(64), F = g.F;
    wallAcross(g, tl(F.cx), 4, tl(F.cy));
    const a = army(g, CONCORD, 0, F.cx - 12 * T, F.cy, { width: 9 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 12 * T, y: F.cy });
    return track(g, { movers: a, secs: 60, gate: { x: F.cx + T, y: F.cy, ax: 1, ay: 0, w: 4 * T } });
  },
  // the same for the Court (boars, behemoths, wolves: the biggest and the fastest bodies together)
  choke_court() {
    const g = field(64), F = g.F;
    wallAcross(g, tl(F.cx), 5, tl(F.cy));
    const a = army(g, COURT, 0, F.cx - 12 * T, F.cy, { width: 9 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 12 * T, y: F.cy });
    return track(g, { movers: a, secs: 60, gate: { x: F.cx + T, y: F.cy, ax: 1, ay: 0, w: 5 * T } });
  },
  // up Copperfen's main ramp, 40 units from 10 tiles below to 10 above
  ramp() {
    const g = world("CF"), s = sites(g, 4)[0];
    const a = army(g, scale(CONCORD, 0.6), 0, s.cx - s.ax * 10 * T, s.cy - s.ay * 10 * T, { ax: s.ax, ay: s.ay, width: 7 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: s.cx + s.ax * 10 * T, y: s.cy + s.ay * 10 * T });
    return track(g, { movers: a, secs: 60, gate: { x: s.cx, y: s.cy, ax: s.ax, ay: s.ay, w: 4 * T } });
  },
  // over Ironwood's longest bridge, one way, then both ways at once
  bridge() {
    const g = world("IE"), s = sites(g, 6).sort((p, q) => q.n - p.n)[0];
    const a = army(g, scale(CONCORD, 0.6), 0, s.cx - s.ax * 11 * T, s.cy - s.ay * 11 * T, { ax: s.ax, ay: s.ay, width: 6 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: s.cx + s.ax * 11 * T, y: s.cy + s.ay * 11 * T });
    return track(g, { movers: a, secs: 60, gate: { x: s.cx, y: s.cy, ax: s.ax, ay: s.ay, w: 5 * T } });
  },
  bridge2() {
    const g = world("IE"), s = sites(g, 6).sort((p, q) => q.n - p.n)[0];
    const a = army(g, scale(CONCORD, 0.4), 0, s.cx - s.ax * 11 * T, s.cy - s.ay * 11 * T, { ax: s.ax, ay: s.ay, width: 6 * T, grp: 0 });
    const b = army(g, scale(COURT, 0.4), 0, s.cx + s.ax * 11 * T, s.cy + s.ay * 11 * T, { ax: -s.ax, ay: -s.ay, width: 6 * T, grp: 1 });
    cmd(g, 0, { c: "move", ids: ids(a), x: s.cx + s.ax * 11 * T, y: s.cy + s.ay * 11 * T });
    cmd(g, 0, { c: "move", ids: ids(b), x: s.cx - s.ax * 11 * T, y: s.cy - s.ay * 11 * T });
    return track(g, { movers: a.concat(b), secs: 60 });
  },
  // two armies of one player swap places head on, 24 tiles apart
  cross_head() {
    const g = field(64), F = g.F;
    const a = army(g, MIX_S, 0, F.cx - 12 * T, F.cy, { grp: 0 }), b = army(g, MIX_S, 0, F.cx + 12 * T, F.cy, { ax: -1, grp: 1 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 12 * T, y: F.cy });
    cmd(g, 0, { c: "move", ids: ids(b), x: F.cx - 12 * T, y: F.cy });
    return track(g, { movers: a.concat(b), secs: 40 });
  },
  // the same between allies (two players)
  cross_ally() {
    const g = field(64), F = g.F;
    const a = army(g, MIX_S, 0, F.cx - 12 * T, F.cy, { grp: 0 }), b = army(g, scale(COURT, 0.5), 2, F.cx + 12 * T, F.cy, { ax: -1, grp: 1 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 12 * T, y: F.cy });
    cmd(g, 2, { c: "move", ids: ids(b), x: F.cx - 12 * T, y: F.cy });
    return track(g, { movers: a.concat(b), secs: 40 });
  },
  // two armies crossing at right angles
  cross_right() {
    const g = field(64), F = g.F;
    const a = army(g, MIX_S, 0, F.cx - 12 * T, F.cy, { grp: 0 }), b = army(g, MIX_S, 0, F.cx, F.cy - 12 * T, { ax: 0, ay: 1, grp: 1 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 12 * T, y: F.cy });
    cmd(g, 0, { c: "move", ids: ids(b), x: F.cx, y: F.cy + 12 * T });
    return track(g, { movers: a.concat(b), secs: 40 });
  },
  // fast light units ordered past slow heavy ones walking the same way (do the heavy act like rocks?), in the open
  // and in a corridor six tiles wide
  overtake() { return overtake(false); },
  overtake_lane() { return overtake(true); },
  // a mixed group through idle friends of each weight (light infantry, walkers, heavy tanks), who should make way
  // and go back to their spots
  idle_light() { return throughIdle([["rifleman", 30]]); },
  idle_mid() { return throughIdle([["walker", 10], ["spider", 6]]); },
  idle_heavy() { return throughIdle([["ironclad", 6], ["mortar", 3], ["behemoth", 2]]); },
  // small units streaming through the gaps between big ones standing about (idle), then holding position
  gaps() { return gaps(false); },
  gaps_hold() { return gaps(true); },
  // an army ordered to a point 24 tiles away, from a loose spread (the spiral packing) and from a tight block (the
  // formation is kept and squeezed): time to settle, final shape, creeping, slow units left behind
  arrive() {
    const g = field(64), F = g.F;
    const a = army(g, CONCORD, 0, F.cx - 14 * T, F.cy, { width: 14 * T, gap: 30, jitter: 20 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 10 * T, y: F.cy + 4 * T });
    return track(g, { movers: a, secs: 50, after: 5 });
  },
  arrive_box() {
    const g = field(64), F = g.F;
    const a = army(g, MIX_S, 0, F.cx - 14 * T, F.cy, { gap: 4 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 10 * T, y: F.cy + 4 * T });
    return track(g, { movers: a, secs: 50, after: 5 });
  },
  // a move far behind a cup-shaped wall open away from the army (the classic "goal behind a wall"): path quality,
  // hugging the corners, single file
  far_wall() {
    const g = field(64), F = g.F, cx = tl(F.cx), cy = tl(F.cy);
    rock(g, cx - 2, cy - 10, cx - 1, cy + 10);                // the cup's bottom, facing the army
    rock(g, cx - 2, cy - 10, cx + 8, cy - 9); rock(g, cx - 2, cy + 9, cx + 8, cy + 10);
    const a = army(g, MIX_S, 0, F.cx - 14 * T, F.cy, {});
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 4 * T, y: F.cy });
    return track(g, { movers: a, secs: 50 });
  },
  // the way on is round the end of a long wall: does the army round the corner in a broad column or a single file,
  // and do units scrape and stick on the corner
  corner() {
    const g = field(64), F = g.F, cx = tl(F.cx), cy = tl(F.cy);
    rock(g, cx - 1, tl(F.y0), cx, cy + 8);
    const a = army(g, CONCORD, 0, F.cx - 10 * T, F.cy - 6 * T, { width: 10 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 10 * T, y: F.cy - 6 * T });
    return track(g, { movers: a, secs: 60, gate: { x: F.cx, y: F.cy + 8 * T, ax: 0, ay: 1, w: 15 * T } });
  },
  // a corridor four tiles wide, 24 long: bodies from 0.25 to 1.45 tiles going both ways
  corridor() {
    const g = field(64), F = g.F, cx = tl(F.cx), cy = tl(F.cy);
    rock(g, cx - 12, cy - 8, cx + 12, cy - 3); rock(g, cx - 12, cy + 2, cx + 12, cy + 8);
    const a = army(g, [["mite", 6], ["rifleman", 6], ["wolf", 4], ["walker", 2], ["ironclad", 2], ["landship", 1]], 0, F.cx - 18 * T, F.cy - 0.5 * T, { width: 5 * T, grp: 0 });
    const b = army(g, [["archer", 8], ["boar", 3], ["behemoth", 1], ["spider", 3]], 0, F.cx + 18 * T, F.cy - 0.5 * T, { ax: -1, width: 5 * T, grp: 1 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 18 * T, y: F.cy });
    cmd(g, 0, { c: "move", ids: ids(b), x: F.cx - 18 * T, y: F.cy });
    return track(g, { movers: a.concat(b), secs: 60 });
  },
  // melee: 14 wolves on one big target (an Ironclad on Hold Position, harmless, unkillable); 20 wolves on a line of six
  // riflemen; 16 zergling-sized mites... (the Court has no mites: wolves and spiders stand in)
  surround1() {
    const g = field(48), F = g.F;
    const t = army(g, [["ironclad", 1]], 1, F.cx, F.cy, { harmless: true, tough: true });
    cmd(g, 1, { c: "hold", ids: ids(t) });
    const a = army(g, [["wolf", 14]], 0, F.cx - 10 * T, F.cy, { tough: true });
    cmd(g, 0, { c: "attack", ids: ids(a), tid: t[0].id });
    return surround(g, a, t, 10);
  },
  surround_line() {
    const g = field(48), F = g.F;
    const t = army(g, [["rifleman", 6]], 1, F.cx, F.cy, { ax: 1, width: 8 * T, harmless: true, tough: true });
    cmd(g, 1, { c: "hold", ids: ids(t) });
    const a = army(g, [["wolf", 12], ["spider", 8]], 0, F.cx - 10 * T, F.cy, { tough: true });
    cmd(g, 0, { c: "amove", ids: ids(a), x: F.cx + 6 * T, y: F.cy });
    return surround(g, a, t, 10);
  },
  // ranged: 30 riflemen attack-move onto six enemies standing in a line: do they fan out into a firing arc, or queue
  // behind each other out of range?
  arc() {
    const g = field(48), F = g.F;
    const t = army(g, [["sentinel", 6]], 1, F.cx + 4 * T, F.cy, { ax: 1, width: 6 * T, harmless: true, tough: true });
    cmd(g, 1, { c: "hold", ids: ids(t) });
    const a = army(g, [["rifleman", 30]], 0, F.cx - 12 * T, F.cy, { tough: true, width: 4 * T });
    cmd(g, 0, { c: "amove", ids: ids(a), x: F.cx + 8 * T, y: F.cy });
    return fightStats(g, a, t, 12);
  },
  arc_mixed() {
    const g = field(48), F = g.F;
    const t = army(g, [["sentinel", 4], ["boar", 2]], 1, F.cx + 4 * T, F.cy, { ax: 1, width: 6 * T, harmless: true, tough: true });
    cmd(g, 1, { c: "hold", ids: ids(t) });
    const a = army(g, [["rifleman", 20], ["walker", 6], ["ironclad", 3], ["rocketeer", 6]], 0, F.cx - 12 * T, F.cy, { tough: true, width: 5 * T });
    cmd(g, 0, { c: "amove", ids: ids(a), x: F.cx + 8 * T, y: F.cy });
    return fightStats(g, a, t, 12);
  },
  // a group retreating west through its own army advancing east
  retreat() {
    const g = field(64), F = g.F;
    const adv = army(g, MIX_S, 0, F.cx - 10 * T, F.cy, { grp: 0, width: 8 * T });
    const ret = army(g, [["rifleman", 10], ["walker", 3], ["ironclad", 1]], 0, F.cx + 2 * T, F.cy, { ax: -1, grp: 1, width: 6 * T });
    cmd(g, 0, { c: "move", ids: ids(adv), x: F.cx + 12 * T, y: F.cy });
    cmd(g, 0, { c: "move", ids: ids(ret), x: F.cx - 20 * T, y: F.cy });
    const r = track(g, { movers: ret.concat(adv), secs: 40, done: (u) => !u.order });
    // the retreating group alone (the ones that matter)
    const R = r._M.filter((m) => m.u._grp === 1);
    r.ret_last_s = Math.max(...R.map((m) => (m.fin ?? 40 * TICK) / TICK));
    r.ret_blk_s = +(R.reduce((a, m) => a + m.blk, 0) / R.length / TICK).toFixed(2);
    return r;
  },
  // workers on a mineral line: income with nobody in the way, then with an idle army standing in the line, then
  // with an army walking through it
  workers() {
    const out = {};
    for (const mode of ["alone", "army_idle", "army_walk"]) {
      const g = world("CF");
      const hall = [...g.ents.values()].find((e) => e.owner === 0 && e.is_bld);
      const coal = [...g.ents.values()].filter((e) => e.kind === "coal" && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T);
      const ws = [];
      for (let i = 0; i < 16; i++) ws.push(g.spawn_unit("engineer", 0, hall.x + (rnd() - 0.5) * 60, hall.y + 3.2 * T));
      g.assign_gather(ws, coal[0]);
      const mx = coal.reduce((a, c) => a + c.x, 0) / coal.length, my = coal.reduce((a, c) => a + c.y, 0) / coal.length;
      const ax = (mx + hall.x) / 2, ay = (my + hall.y) / 2;
      let arm = [];
      if (mode !== "alone") {
        arm = army(g, MIX_S, 0, mode === "army_idle" ? ax : ax - 10 * T, ay, { width: 5 * T, gap: 4 });
      }
      for (let t = 0; t < 20 * TICK; t++) g.step();
      if (mode === "army_walk") cmd(g, 0, { c: "move", ids: ids(arm), x: ax + 12 * T, y: ay });
      const p = g.players[0], m0 = p.mined[0];
      let ovT = 0;
      for (let t = 0; t < 60 * TICK; t++) {
        g.step();
        if (mode === "army_walk" && t === 20 * TICK) cmd(g, 0, { c: "move", ids: ids(arm), x: ax - 12 * T, y: ay });
        if (t % 3 === 0) for (const a of arm) for (const w of ws) if (Math.hypot(a.x - w.x, a.y - w.y) < a.r + w.r - 2) ovT++;
      }
      out[mode] = Math.round(p.mined[0] - m0);
      if (mode !== "alone") out[mode + "_ov"] = ovT;
    }
    out.note = "coal per minute, 16 engineers";
    return out;
  },
  // aircraft ordered to a point: do they stack, spread, and keep sliding about afterwards?
  air() {
    const g = field(48), F = g.F;
    const a = army(g, [["gyro", 16], ["roc", 6], ["dreadnought", 2], ["glimmerwing", 4]], 0, F.cx - 12 * T, F.cy, { width: 7 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 8 * T, y: F.cy });
    return track(g, { movers: a, secs: 30, after: 6 });
  },
  // a long march across a real map: 160 units from one main to the far side (paths of a hundred tiles and more, all
  // asked for in the same tick: how long until the last one sets off, and what the tick costs meanwhile)
  long_haul() {
    const g = world("TF"), b = g.bases;
    const hall = [...g.ents.values()].find((e) => e.owner === 0 && e.is_bld);
    const far = [...g.ents.values()].find((e) => e.owner === 1 && e.is_bld);
    const a = army(g, scale(CONCORD, 3.2), 0, hall.x + 7 * T, hall.y + 7 * T, { width: 12 * T, gap: 4 });
    // walk to the middle of the enemy's natural approach: the goal is a free tile 14 tiles short of the enemy hall
    const dx = far.x - hall.x, dy = far.y - hall.y, dl = Math.hypot(dx, dy);
    let gx = far.x - dx / dl * 14 * T, gy = far.y - dy / dl * 14 * T;
    const [tx, ty] = g.nearest_free(tl(gx), tl(gy)); gx = (tx + 0.5) * T; gy = (ty + 0.5) * T;
    const nodes = []; const pp = g.process_paths.bind(g);
    cmd(g, 0, { c: "move", ids: ids(a), x: gx, y: gy });
    const r = track(g, { movers: a, secs: 150 });
    r.n = a.length;
    return r;
  },
  // very large counts: 300 units across the field, 600 crossing head on, 150 against 150 in a real fight
  big300() {
    const g = field(96), F = g.F;
    const a = army(g, scale(CONCORD, 6.25), 0, F.cx - 25 * T, F.cy, { width: 30 * T });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 25 * T, y: F.cy });
    return track(g, { movers: a, secs: 90 });
  },
  big600() {
    const g = field(96), F = g.F;
    const a = army(g, scale(CONCORD, 6.25), 0, F.cx - 25 * T, F.cy, { width: 30 * T, grp: 0 });
    const b = army(g, scale(COURT, 6), 2, F.cx + 25 * T, F.cy, { ax: -1, width: 30 * T, grp: 1 });
    cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 25 * T, y: F.cy });
    cmd(g, 2, { c: "move", ids: ids(b), x: F.cx - 25 * T, y: F.cy });
    return track(g, { movers: a.concat(b), secs: 90 });
  },
  fight300() {
    const g = field(80), F = g.F;
    const a = army(g, scale(CONCORD, 3.1), 0, F.cx - 14 * T, F.cy, { width: 20 * T });
    const b = army(g, scale(COURT, 3), 1, F.cx + 14 * T, F.cy, { ax: -1, width: 20 * T });
    cmd(g, 0, { c: "amove", ids: ids(a), x: F.cx + 20 * T, y: F.cy });
    cmd(g, 1, { c: "amove", ids: ids(b), x: F.cx - 20 * T, y: F.cy });
    const r = track(g, { movers: a.concat(b), att: a.concat(b), secs: 45, after: 0, done: (u) => false });
    for (const k of ["last_s", "t90_s", "lag_s", "unfin", "settle_s", "creep", "pack", "stretch", "far", "path", "pathMax"]) delete r[k];
    r.alive = a.filter((u) => !u.dead).length + "/" + a.length + " v " + b.filter((u) => !u.dead).length + "/" + b.length;
    return r;
  },
};

function overtake(lane) {
  const g = field(64), F = g.F, cx = tl(F.cx), cy = tl(F.cy);
  if (lane) { rock(g, cx - 20, cy - 8, cx + 16, cy - 4); rock(g, cx - 20, cy + 3, cx + 16, cy + 7); }
  const heavy = army(g, [["ironclad", 3], ["mortar", 2], ["walker", 3]], 0, F.cx - 14 * T, F.cy - 0.5 * T, { width: 5 * T, grp: 1 });
  cmd(g, 0, { c: "move", ids: ids(heavy), x: F.cx + 22 * T, y: F.cy });
  for (let t = 0; t < 2 * TICK; t++) g.step();
  const fast = army(g, [["rifleman", 12], ["wolf", 8]], 0, F.cx - 22 * T, F.cy - 0.5 * T, { width: 5 * T, grp: 0 });
  cmd(g, 0, { c: "move", ids: ids(fast), x: F.cx + 20 * T, y: F.cy });
  const r = track(g, { movers: fast, secs: 40 });
  r.heavyDone = heavy.filter((u) => !u.order).length + "/" + heavy.length;
  return r;
}

function throughIdle(idleSpecs) {
  const g = field(48), F = g.F;
  const idle = army(g, idleSpecs, 0, F.cx, F.cy, { ax: 0, ay: 1, width: 7 * T, gap: 8, grp: 7 });
  for (let t = 0; t < 2 * TICK; t++) g.step();
  const a = army(g, [["rifleman", 10], ["walker", 2], ["ironclad", 2], ["wolf", 4]], 0, F.cx - 10 * T, F.cy, { width: 5 * T });
  cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 10 * T, y: F.cy });
  return track(g, { movers: a, idle, secs: 40, after: 6 });
}

function gaps(hold) {
  const g = field(48), F = g.F, big = [];
  // Ironclads (2.2 tiles across) 3.3 tiles apart, centre to centre: a 1.1-tile gap between hulls, wide enough for
  // a rifleman or a wolf (0.64 / 0.8 across) but not for another Ironclad
  for (let i = -4; i <= 4; i++) { const u = g.spawn_unit("ironclad", 0, F.cx, F.cy + i * 3.3 * T); u._grp = 7; big.push(u); }
  if (hold) cmd(g, 0, { c: "hold", ids: ids(big) });
  for (let t = 0; t < 2 * TICK; t++) g.step();
  const a = army(g, [["rifleman", 16], ["wolf", 8]], 0, F.cx - 10 * T, F.cy, { width: 8 * T });
  cmd(g, 0, { c: "move", ids: ids(a), x: F.cx + 10 * T, y: F.cy });
  return track(g, { movers: a, idle: big, secs: 40, after: 6 });
}

// melee contact: attackers within reach of a target, against how many fit round it; sectors (of 12) round each target
// with an attacker in contact
function surround(g, a, tg, secs) {
  const r = fightStats(g, a, tg, secs);
  let contact = 0, room = 0, sectors = 0;
  for (const t of tg) {
    const near = a.filter((u) => !u.dead && Math.hypot(u.x - t.x, u.y - t.y) - u.r - t.r < 0.5 * T);
    contact += near.length;
    const ar = a[0].r;
    room += Math.floor(Math.PI * (t.r + ar) / ar);
    const sec = new Set(near.map((u) => Math.floor(((Math.atan2(u.y - t.y, u.x - t.x) + Math.PI) / (2 * Math.PI)) * 12) % 12));
    sectors += sec.size;
  }
  r.contact = contact;
  r.ring = +(contact / Math.max(1, Math.min(room, a.length))).toFixed(2);
  r.sectors = +(sectors / tg.length).toFixed(1);
  return r;
}

function fightStats(g, a, tg, secs) {
  let fire90 = null;
  const fired = new Set(), f0 = g.fire.bind(g), aset = new Set(ids(a));
  g.fire = function (u, t, w) { if (aset.has(u.id)) fired.add(u.id); return f0(u, t, w); };
  const r = track(g, {
    movers: a, att: a, secs, after: 0, done: () => false,
    each(g, t) { if (fire90 === null && fired.size >= 0.9 * a.length) fire90 = t; },
  });
  g.fire = f0;
  r.fire90_s = fire90 === null ? "never" : +(fire90 / TICK).toFixed(1);
  // spread of the attackers round the targets' centre at the end (degrees of arc they cover)
  const cx = tg.reduce((s, u) => s + u.x, 0) / tg.length, cy = tg.reduce((s, u) => s + u.y, 0) / tg.length;
  const angs = a.filter((u) => !u.dead).map((u) => Math.atan2(u.y - cy, u.x - cx)).sort((p, q) => p - q);
  let gap = 0; for (let i = 0; i < angs.length; i++) gap = Math.max(gap, (angs[(i + 1) % angs.length] - angs[i] + 2 * Math.PI) % (2 * Math.PI));
  r.arc_deg = Math.round(360 - gap * 180 / Math.PI);
  r.inRange = a.filter((u) => !u.dead && tg.some((t) => g.edge_dist(u, t) <= g.stat_range(u) + 2)).length + "/" + a.length;
  for (const k of ["last_s", "t90_s", "lag_s", "unfin", "settle_s", "creep", "pack", "stretch", "far"]) delete r[k];
  return r;
}

// ------------------------------------------------------------------------------------------------------ pictures
// A tiny PNG writer (RGB) and a painter: blocked ground dark, ramps and bridges tinted, every unit's path as a thin
// line in its group's colour, bodies as discs. strip: frames side by side, each with the last second's trails.
const PAL = [[37, 99, 235], [234, 88, 12], [22, 163, 74], [147, 51, 234], [220, 38, 38], [8, 145, 178], [202, 138, 4], [100, 116, 139],
  [37, 99, 235], [234, 88, 12], [37, 99, 235], [220, 38, 38], [22, 163, 74]];
function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.b = Buffer.alloc(w * h * 3, 246); }
  px(x, y, c, a = 1) {
    x |= 0; y |= 0; if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 3;
    for (let k = 0; k < 3; k++) this.b[i + k] = Math.round(this.b[i + k] * (1 - a) + c[k] * a);
  }
  rect(x0, y0, w, h, c, a = 1) { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.px(x, y, c, a); }
  line(x0, y0, x1, y1, c, a) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) this.px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c, a);
  }
  disc(cx, cy, r, c, a = 1, ring = null) {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= r) this.px(x, y, ring && d > r - 1.2 ? ring : c, ring && d > r - 1.2 ? 1 : a);
    }
  }
  // 3x5 digits for time labels
  text(x, y, s, c, k = 2) {
    const F = { 0: "111101101101111", 1: "010110010010111", 2: "111001111100111", 3: "111001111001111", 4: "101101111001001", 5: "111100111001111",
      6: "111100111101111", 7: "111001001001001", 8: "111101111101111", 9: "111101111001111", ".": "000000000000010", s: "000011110011110", " ": "000000000000000",
      B: "110101110101110", E: "111100110100111", F: "111100110100100", O: "111101101101111", R: "110101110101101", A: "010101111101101", T: "111010010010010" };
    for (const ch of s) { const f = F[ch] || F[" "]; for (let i = 0; i < 15; i++) if (f[i] === "1") this.rect(x + (i % 3) * k, y + Math.floor(i / 3) * k, k, k, c); x += 4 * k; }
  }
}
function bounds(g, rec) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const f of rec) for (const p of f.p) { x0 = Math.min(x0, p[0] - p[2]); y0 = Math.min(y0, p[1] - p[2]); x1 = Math.max(x1, p[0] + p[2]); y1 = Math.max(y1, p[1] + p[2]); }
  const m = 2 * T;
  return [x0 - m, y0 - m, x1 + m, y1 + m];
}
function ground(cv, g, bx, by, sc) {
  const W = g.Wd;
  for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) {
    const tx = Math.floor((bx + (x + 0.5) / sc) / T), ty = Math.floor((by + (y + 0.5) / sc) / T);
    if (tx < 0 || ty < 0 || tx >= W || ty >= W) { cv.px(x, y, [60, 60, 60]); continue; }
    const i = ty * W + tx, tr = g.terrain[i];
    if (g.block[i]) cv.px(x, y, [88, 84, 80]);
    else if (tr === 4) cv.px(x, y, [226, 214, 180]);
    else if (tr === 6) cv.px(x, y, [205, 190, 160]);
    else { const lv = g.level[i] || 0; cv.px(x, y, [246 - 14 * lv, 246 - 14 * lv, 240 - 14 * lv]); }
  }
}
function paint(name, g, rec) {
  if (!rec.length) return;
  fs.mkdirSync(PNG, { recursive: true });
  const [bx, by, ex, ey] = bounds(g, rec);
  const sc = Math.min(4, 900 / (ex - bx), 700 / (ey - by)) * 1;
  const w = Math.ceil((ex - bx) * sc), h = Math.ceil((ey - by) * sc);
  // whole paths
  const cv = new Canvas(w, h);
  ground(cv, g, bx, by, sc);
  const tracks = new Map();
  for (const f of rec) for (const p of f.p) { if (!tracks.has(p[6])) tracks.set(p[6], []); tracks.get(p[6]).push(p); }
  for (const [, tr] of tracks) for (let i = 1; i < tr.length; i++) {
    const c = PAL[tr[i][3] % PAL.length];
    cv.line((tr[i - 1][0] - bx) * sc, (tr[i - 1][1] - by) * sc, (tr[i][0] - bx) * sc, (tr[i][1] - by) * sc, c, 0.35);
  }
  const lastF = rec[rec.length - 1];
  for (const p of lastF.p) {
    const c = PAL[p[3] % PAL.length];
    cv.disc((p[0] - bx) * sc, (p[1] - by) * sc, Math.max(1.5, p[2] * sc), c, p[4] ? 0.35 : 0.75, p[5] ? [0, 0, 0] : c.map((v) => v * 0.6));
  }
  fs.writeFileSync(path.join(PNG, name + ".png"), png(w, h, cv.b));
  const n = Math.min(6, rec.length);
  const sv = strip(g, rec, [bx, by, ex, ey], Array.from({ length: n }, (_, k) => rec[Math.round(k * (rec.length - 1) / Math.max(1, n - 1))].t));
  fs.writeFileSync(path.join(PNG, name + "_strip.png"), png(sv.w, sv.h, sv.b));
}

// frames at the given ticks (the nearest recorded frame at or before each; the last one when the run ended sooner),
// 3 to a row, each with its last second of trails
function strip(g, rec, bd, times, label = null) {
  const [bx, by, ex, ey] = bd;
  const sc = Math.min(4, 900 / (ex - bx), 700 / (ey - by));
  const w = Math.ceil((ex - bx) * sc);
  const n = times.length, cols = 3, rows = Math.ceil(n / cols);
  const ps = Math.min(1, 420 / w);
  const fw = Math.ceil(w * ps), fh = Math.ceil((ey - by) * sc * ps);
  const sv = new Canvas(cols * (fw + 6), rows * (fh + 6));
  sv.b.fill(255);
  for (let k = 0; k < n; k++) {
    let fi = 0;
    while (fi + 1 < rec.length && rec[fi + 1].t <= times[k]) fi++;
    const f = rec[fi];
    const ox = (k % cols) * (fw + 6), oy = Math.floor(k / cols) * (fh + 6), s2 = sc * ps;
    const sub = new Canvas(fw, fh); ground(sub, g, bx, by, s2);
    // the last second of trails
    for (let j = Math.max(1, fi - 10); j <= fi; j++) {
      const A = new Map(rec[j - 1].p.map((p) => [p[6], p]));
      for (const p of rec[j].p) { const q = A.get(p[6]); if (q) sub.line((q[0] - bx) * s2, (q[1] - by) * s2, (p[0] - bx) * s2, (p[1] - by) * s2, PAL[p[3] % PAL.length], 0.5); }
    }
    for (const p of f.p) {
      const c = PAL[p[3] % PAL.length];
      sub.disc((p[0] - bx) * s2, (p[1] - by) * s2, Math.max(1.2, p[2] * s2), c, p[4] ? 0.35 : 0.8, p[5] ? [0, 0, 0] : null);
    }
    sub.text(4, 4, (times[k] / TICK).toFixed(1) + "s", [0, 0, 0]);
    if (label && k === 0) sub.text(4, 18, label, label === "BEFORE" ? [190, 30, 30] : [20, 130, 40]);
    for (let y = 0; y < fh; y++) sub.b.copy(sv.b, ((oy + y) * sv.w + ox) * 3, y * fw * 3, (y + 1) * fw * 3);
  }
  return sv;
}

// a film: before | after, frame by frame (the run that ended sooner holds its last frame)
function paintFilm(name, gA, recA, gB, recB) {
  const a = bounds(gA, recA), b = bounds(gB, recB);
  const [bx, by, ex, ey] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const sc = Math.min(3, 640 / (ex - bx), 720 / (ey - by));
  const w = Math.ceil((ex - bx) * sc) & ~1, h = Math.ceil((ey - by) * sc) & ~1;
  const out = path.join(PNG, `film_${TAG}_${name}`);
  fs.mkdirSync(out, { recursive: true });
  const baseA = new Canvas(w, h), baseB = new Canvas(w, h);
  ground(baseA, gA, bx, by, sc); ground(baseB, gB, bx, by, sc);
  const n = Math.max(recA.length, recB.length);
  const W2 = 2 * w + 8;
  for (let k = 0; k < n; k++) {
    const cv = new Canvas(W2, h);
    cv.b.fill(255);
    [[recA, baseA, 0, "BEFORE", [190, 30, 30]], [recB, baseB, w + 8, "AFTER", [20, 130, 40]]].forEach(([rec, base, ox, label, lc]) => {
      const fi = Math.min(k, rec.length - 1), sub = new Canvas(w, h);
      base.b.copy(sub.b);
      for (let j = Math.max(1, fi - 10); j <= fi; j++) {
        const A = new Map(rec[j - 1].p.map((p) => [p[6], p]));
        for (const p of rec[j].p) { const q = A.get(p[6]); if (q) sub.line((q[0] - bx) * sc, (q[1] - by) * sc, (p[0] - bx) * sc, (p[1] - by) * sc, PAL[p[3] % PAL.length], 0.5); }
      }
      for (const p of rec[fi].p) {
        const c = PAL[p[3] % PAL.length];
        sub.disc((p[0] - bx) * sc, (p[1] - by) * sc, Math.max(1.2, p[2] * sc), c, p[4] ? 0.35 : 0.85, p[5] ? [0, 0, 0] : c.map((v) => v * 0.6));
      }
      sub.text(6, 6, ((rec[Math.min(k, rec.length - 1)].t) / TICK).toFixed(1) + "s", [0, 0, 0], 3);
      sub.text(6, 26, label, lc, 3);
      for (let y = 0; y < h; y++) sub.b.copy(cv.b, (y * W2 + ox) * 3, y * w * 3, (y + 1) * w * 3);
    });
    fs.writeFileSync(path.join(out, "f" + String(k).padStart(4, "0") + ".png"), png(W2, h, cv.b));
  }
}

// before (another copy) above after (this one): same bounds, same times
function paintVs(name, gA, recA, gB, recB) {
  fs.mkdirSync(PNG, { recursive: true });
  const a = bounds(gA, recA), b = bounds(gB, recB);
  const bd = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  const end = Math.max(recA[recA.length - 1].t, recB[recB.length - 1].t);
  const times = Array.from({ length: 6 }, (_, k) => Math.round(k * end / 5));
  const A = strip(gA, recA, bd, times, "BEFORE"), B = strip(gB, recB, bd, times, "AFTER");
  const cv = new Canvas(A.w, A.h + 12 + B.h);
  cv.b.fill(255);
  A.b.copy(cv.b, 0); B.b.copy(cv.b, (A.h + 12) * cv.w * 3);
  cv.rect(0, A.h + 4, cv.w, 4, [40, 40, 40]);
  fs.writeFileSync(path.join(PNG, `ba_${TAG}_${name}.png`), png(cv.w, cv.h, cv.b));
}

// ------------------------------------------------------------------------------------------------------ main
// required as a module (scratch scripts, profiling): the scenarios and helpers, nothing run
if (require.main !== module) {
  module.exports = { S, track, field, world, army, rock, sites, ids, cmd, idealLen, paint, setSeed(k) { runSeed = k; }, setOnLoad(f) { onLoad = f; }, get Game() { return Game; }, get lastWorld() { return lastWorld; }, T, TICK };
} else main();
function main() {
if (DIFF) {
  const a = JSON.parse(fs.readFileSync(DIFF, "utf8")), b = JSON.parse(fs.readFileSync(argv[0], "utf8"));
  for (const n of Object.keys(b)) {
    if (!a[n]) continue;
    const parts = [];
    for (const k of Object.keys(b[n])) if (a[n][k] !== b[n][k]) parts.push(`${k} ${a[n][k]} -> ${b[n][k]}`);
    console.log(n.padEnd(14), parts.join(", ") || "same");
  }
  return;
}
const BIG = ["big300", "big600", "fight300"];
let names = argv.length ? argv : Object.keys(S);
names = names.flatMap((n) => n === "quick" ? Object.keys(S).filter((k) => !BIG.includes(k)) : [n]);
const out = {};
for (const n of names) {
  if (!S[n]) { console.log("no scenario", n); continue; }
  const t0 = Date.now();
  let before = null;
  if (VS) {
    useSim(path.resolve(VS));
    before = runSeeds(n, false);
    useSim(dir);
    console.log((n + " (vs)").padEnd(14), JSON.stringify(summarise(before.rs)));
  }
  const now = runSeeds(n, PNG && !VS);
  if (VS && PNG && before.rec && now.rec) paintVs(n, before.g, before.rec, now.g, now.rec);
  if (VS && PNG && FILM && before.rec && now.rec) paintFilm(n, before.g, before.rec, now.g, now.rec);
  const r = summarise(now.rs);
  r.wall_s = +((Date.now() - t0) / 1000).toFixed(1);
  out[n] = r;
  console.log(n.padEnd(14), JSON.stringify(r));
}
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(out, null, 1));
}

// every seed of one scenario on the loaded copy; the first seed's recording and world kept for pictures
function runSeeds(n, pic) {
  const rs = [];
  let rec = null, g = null;
  for (let k = 0; k < SEEDS; k++) {
    runSeed = k;
    const r = S[n]();
    if (k === 0) { rec = r._rec; g = lastWorld; if (pic && rec) paint(n, g, rec); }
    delete r._rec; delete r._M;
    rs.push(r);
  }
  return { rs, rec, g };
}
function summarise(rs) {
  const r = {};
  for (const key of Object.keys(rs[0])) {
    const vals = rs.map((x) => x[key]);
    if (vals.every((v) => typeof v === "number")) { const m = vals.reduce((a, v) => a + v, 0) / vals.length; r[key] = Number.isInteger(m) ? m : +m.toFixed(2); }
    else if (vals.some((v) => v === "never") && vals.every((v) => v === "never" || typeof v === "number")) r[key] = vals.filter((v) => v === "never").length + "/" + vals.length + " never";
    else r[key] = vals[0];
  }
  return r;
}
