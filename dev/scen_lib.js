// Shared pieces for the scenario benches (dev/scen.js): load the simulation headless the same way dev/duel.js does,
// build a flat arena (optionally with walls, a choke or a plateau with a ramp), place armies, give researches, run
// the obvious ability script, and step the game with per-tick hooks for scripted micro. Nothing here changes the sim.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");

let seed = 12345;
function reseed(s) { seed = (s >>> 0) * 7919 + 13; }
// a patch (an object shaped like data.json, e.g. {units: {ironclad: {aa: {...}}}}) is merged into the data before the
// simulation reads it: prototypes of stat changes without touching the files (a null value deletes the key)
function merge(dst, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v === null) delete dst[k];
    else if (v && typeof v === "object" && !Array.isArray(v) && dst[k] && typeof dst[k] === "object" && !Array.isArray(dst[k])) merge(dst[k], v);
    else dst[k] = v;
  }
  return dst;
}
function load(dir, patch) {
  globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
  if (patch) merge(globalThis.GAME_DATA, patch);
  globalThis.self = globalThis;
  Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
  return globalThis.SIM;
}

const L = {};                 // filled by init(): Game, U, B, UP, T
function init(dir, patch) {
  const SIM = load(dir, patch);
  Object.assign(L, { SIM, Game: SIM.Game, U: GAME_DATA.units, B: GAME_DATA.buildings, UP: GAME_DATA.upgrades, T: GAME_DATA.tile });
  return L;
}
const unitCost = (k) => (L.U[k].cost[0] + L.U[k].cost[1]) / (L.U[k].pack || 1);
function bldCost(k) {
  const d = L.B[k];
  let c = d.cost[0] + d.cost[1];
  if (c && d.faction === "court" && d.buildable !== false) c += unitCost("sprig");
  if (!c) for (const o of Object.values(L.B)) if (o.convert && o.convert.to === k) c = bldCost(Object.keys(L.B).find((x) => L.B[x] === o)) + o.convert.cost[0] + o.convert.cost[1];
  return c;
}
const val = (e) => (e.is_bld ? bldCost(e.kind) : unitCost(e.kind));
const facOf = (k) => (L.U[k] || L.B[k]).faction;

// ---------------------------------------------------------------------------------------------- the arena
// map: "TU" (56 tiles) or "CF" (128 tiles) flattened to open ground; opt.bloom: list of player indices whose Bloom
// covers the whole field (Court units move 30% faster on it); opt.seeAll: every unit visible to both (no fog, no
// cloak); otherwise real fog and detection.
function arena(facA, facB, opt = {}) {
  const T = L.T;
  const g = new L.Game([["A", false, facA, null], ["B", false, facB, null]], () => {}, () => {}, 7, opt.map || "CF");
  const N = g.terrain.length, W = Math.round(Math.sqrt(N));
  let open = 0, lv = 0;
  for (let i = 0; i < N; i++) if (g.block[i] === 0) { open = g.terrain[i]; lv = g.level[i]; break; }
  g.ents.clear();
  g.vents = [];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, edge = x < 1 || y < 1 || x >= W - 1 || y >= W - 1;
    g.terrain[i] = edge ? 1 : open; g.level[i] = 0; g.block[i] = edge ? 1 : 0; g.base_block[i] = edge ? 1 : 0;
    g.bloom[i] = 0; g.bloom_s[i] = 0;
  }
  g._open = open; g._lv = lv;
  g.bloom_tiles.clear();
  if (opt.bloom && opt.bloom.length) {
    // one owner's Bloom everywhere (a field of it): Court units on it move faster, Behemoths regenerate
    for (let i = 0; i < N; i++) { g.bloom[i] = opt.bloom[0] + 1; g.bloom_s[i] = 255; }
  }
  g.fit_dirty = true;
  g.update_bloom = () => {};
  g.check_end = () => {};
  if (opt.seeAll) { g.detected_by = () => true; g.visible_to = () => true; }
  for (const p of g.players) { p.coal = 0; p.aether = 0; p.cap = 200; }
  g.update_supply = () => {};
  g.W = W;
  return g;
}
const GROUND = 0, ROCK = 1, CLIFF = 3, RAMP = 4;
// a block of rock (impassable) over tiles x0..x1, y0..y1 inclusive
function rock(g, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * g.W + x; g.terrain[i] = ROCK; g.block[i] = 1; g.base_block[i] = 1;
  }
  g.fit_dirty = true;
}
// a plateau one level up over x0..x1 (full height of the map), its rim a cliff, with a ramp `rw` tiles wide in the
// middle of the rim that faces -x (the lower side is x < x0)
function plateau(g, x0, x1, rw) {
  const W = g.W, mid = Math.floor(W / 2);
  for (let y = 1; y < W - 1; y++) for (let x = x0; x <= x1; x++) g.level[y * W + x] = 1;
  for (let y = 1; y < W - 1; y++) {
    const i = y * W + x0, ramp = Math.abs(y - mid) < rw / 2;
    g.terrain[i] = ramp ? RAMP : CLIFF; g.block[i] = ramp ? 0 : 1; g.base_block[i] = g.block[i];
    if (ramp) { g.terrain[i - 1] = RAMP; }
  }
  g.fit_dirty = true;
}

// a river of water over x0..x1 (full height of the map) with bridges: [[y0, y1], ...] tile rows that are deck
const WATER = 2, BRIDGE = 6;
function river(g, x0, x1, bridges) {
  const W = g.W;
  for (let y = 1; y < W - 1; y++) {
    const deck = bridges.some(([a, b]) => y >= a && y <= b);
    for (let x = x0; x <= x1; x++) {
      const i = y * W + x;
      g.terrain[i] = deck ? BRIDGE : WATER; g.block[i] = deck ? 0 : 1; g.base_block[i] = g.block[i];
    }
  }
  g.fit_dirty = true;
}

// ---------------------------------------------------------------------------------------------- researches
// level 1 = the unit's own one-off researches and tier 1 of the tag upgrades, 2 = every tier (as dev/duel.js);
// `skip`: research keys to leave out
function giveUps(g, pidx, kinds, level, skip = []) {
  const p = g.players[pidx];
  if (!level) return;
  // only researches some building of the side's own faction (or a shared one) offers
  const offered = new Set();
  for (const b of Object.values(L.B)) if (!b.faction || b.faction === p.faction) for (const r of b.research || []) offered.add(r);
  for (const [key, up] of Object.entries(L.UP)) {
    const eff = up.effect || {};
    let rel = false;
    for (const k of kinds) {
      const d = L.U[k]; if (!d) continue;
      if (eff.units && eff.units.includes(k)) rel = true;
      if (eff.tag && d.tags.includes(eff.tag) && !d.tags.includes(eff.exclude)) rel = true;
      if (eff.faction && d.faction === eff.faction) rel = true;
      for (const v of Object.values(d)) {
        if (v && typeof v === "object" && !Array.isArray(v)) {
          if (v.research === key || v.upgrade === key || v.airResearch === key || (v.apUp && v.apUp.upgrade === key)) rel = true;
        }
      }
      if (key === "tonic" && d.faction === "concord" && d.tags.includes("infantry") && !["surgeon", "sniper"].includes(k)) rel = true;
    }
    if (!rel || !offered.has(key) || skip.includes(key)) continue;
    if (up.tiers) p.lvl[key] = level >= 2 ? up.tiers : 1; else p.ups.add(key);
  }
}
function research(g, pidx, keys) { for (const k of keys) { const up = L.UP[k]; if (up.tiers) g.players[pidx].lvl[k] = up.tiers; else g.players[pidx].ups.add(k); } }

// ---------------------------------------------------------------------------------------------- armies
function parseArmy(s) {
  return s.split("+").map((x) => { const [k, n] = x.split(":"); if (!L.U[k] && !L.B[k]) throw new Error("unknown kind " + k); return [k, n ? Number(n) : null]; });
}
// fill open counts (null) so the army's value comes close to `budget`
function fill(list, budget) {
  const fixed = list.filter((e) => e[1] != null), open = list.filter((e) => e[1] == null);
  if (!open.length) return list;
  const left = budget - fixed.reduce((s, [k, n]) => s + (L.U[k] ? unitCost(k) : bldCost(k)) * n, 0);
  return list.map(([k, n]) => [k, n != null ? n : Math.max(1, Math.round(left / open.length / (L.U[k] ? unitCost(k) : bldCost(k))))]);
}
const armyValue = (list) => list.reduce((s, [k, n]) => s + (L.U[k] ? unitCost(k) : bldCost(k)) * n, 0);
const fmtArmy = (l) => l.map(([k, n]) => n + " " + k).join("+");

// ranks facing dirx (+1: facing +x), shortest range in front; `spread` multiplies the gap between units (1 = as
// dev/duel.js), `energy`: "max" (as duel.js) or "start" (as freshly trained)
function place(g, pidx, list, cx, cy, dirx, opt = {}) {
  const T = L.T, out = [];
  const spread = opt.spread || 1;
  const kinds = list.slice().sort((a, b) => ((L.U[a[0]] || {}).range || 0) - ((L.U[b[0]] || {}).range || 0));
  let depth = 0;
  for (const [k, n] of kinds) {
    if (L.B[k]) {
      const d = L.B[k], W = g.W;
      for (let i = 0; i < n; i++) {
        const ox = Math.round(cx / T - d.size / 2 - dirx * (depth / T)), oy = Math.round(cy / T - d.size / 2 + (i - (n - 1) / 2) * (d.size + 1));
        for (let y = oy - 1; y < oy + d.size + 1; y++) for (let x = ox - 1; x < ox + d.size + 1; x++) g.bloom[y * W + x] = pidx + 1;
        const b = g.place_building(k, pidx, ox, oy, true);
        b.hp = b.maxhp;
        out.push(b);
      }
      depth += (d.size + 1) * T;
      continue;
    }
    const d = L.U[k], gap = Math.max(d.radius * 2.3, 0.8) * T * spread;
    const rows = Math.max(1, Math.round(Math.sqrt(n / 2.5)));
    const cols = Math.ceil(n / rows);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const x = cx - dirx * (depth + r * gap), y = cy + (c - (cols - 1) / 2) * gap;
      const u = g.spawn_unit(k, pidx, x, Math.max(2 * T, Math.min((g.W - 2) * T, y)));
      u.face = u.tface = dirx > 0 ? 0 : Math.PI;
      if (d.energy && opt.energy !== "start") u.energy = d.energy.max;
      out.push(u);
    }
    depth += rows * gap + 0.3 * T;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- ability script
// (the same "obvious spells" script as dev/duel.js, so results compare)
function clump(foes, cx, cy, reach, radius, own, groundOnly, lead = 0) {
  const px = (e) => e.x + (e._vx || 0) * lead, py = (e) => e.y + (e._vy || 0) * lead;
  let best = null;
  for (const e of foes) {
    const ex = px(e), ey = py(e);
    if (e.is_bld || (groundOnly && e.air) || Math.hypot(ex - cx, ey - cy) > reach) continue;
    let v = 0, n = 0;
    for (const f of foes) if (!f.is_bld && !(groundOnly && f.air) && Math.hypot(px(f) - ex, py(f) - ey) <= radius) { v += unitCost(f.kind); n++; }
    if (own) for (const m of own) if (!m.air && Math.hypot(px(m) - ex, py(m) - ey) <= radius + 0.5 * L.T) v -= unitCost(m.kind) * 1.5;
    if (!best || v > best[0]) best = [v, ex, ey, n];
  }
  return best;
}
function abilities(g, pidx, opt = {}) {
  const T = L.T, TICK = 30, p = g.players[pidx];
  const mine = [], foes = [];
  for (const e of g.ents.values()) {
    if (e.dead || e.hidden || e.is_res) continue;
    if (e.owner === pidx) { if (!e.is_bld) mine.push(e); } else if (e.owner >= 0 && g.visible_to(pidx, e)) foes.push(e);
  }
  const fu = foes.filter((e) => !e.is_bld);
  for (const e of mine.concat(fu)) {
    if (e._lt != null && g.tick > e._lt) { e._vx = (e.x - e._lx) / (g.tick - e._lt) * TICK; e._vy = (e.y - e._ly) / (g.tick - e._lt) * TICK; }
    if (e._lt !== g.tick) { e._lx = e.x; e._ly = e.y; e._lt = g.tick; }
  }
  const cmd = (m) => g.handle_cmd(pidx, m);
  const casting = (u) => u.order && u.order.t === "cast";
  for (const u of mine) {
    const d = u.data;
    if (opt.noSpells && opt.noSpells.includes(u.kind)) continue;
    if (u.kind === "stormcaller" && !casting(u) && u.abil_cd <= 0 && u.energy >= d.lightning.energy) {
      // (not onto enemies a storm of ours is already over: storms don't stack)
      const open = g.storm_over ? fu.filter((e) => !g.storm_over(pidx, e.x, e.y)) : fu;
      const sp = d.lightning, best = clump(open, u.x, u.y, sp.range * T, sp.radius * T, mine, true, sp.delay);
      if (best && best[0] > 0) cmd({ c: "lightning", ids: [u.id], x: best[1], y: best[2] });
    } else if (u.kind === "thornweaver" && !casting(u) && u.abil_cd <= 0) {
      const rt = d.roots, bl = d.blight, airOk = !rt.airResearch || p.ups.has(rt.airResearch);
      const rootsOk = !opt.noRoots;
      const best = rootsOk && u.energy >= rt.energy ? clump(fu.filter((e) => !(e.root_t > 0)), u.x, u.y, rt.range * T, rt.radius * T, null, !airOk) : null;
      if (best && (best[3] >= 3 || best[0] >= 300)) cmd({ c: "roots", ids: [u.id], x: best[1], y: best[2] });
      else if (bl && (!bl.research || p.ups.has(bl.research)) && u.energy >= bl.energy) {
        const b2 = clump(fu, u.x, u.y, bl.range * T, bl.radius * T, null, true);
        if (b2 && (b2[3] >= 3 || b2[0] >= 300)) cmd({ c: "blight", ids: [u.id], x: b2[1], y: b2[2] });
      }
    } else if (u.kind === "oracle" && !casting(u) && u.abil_cd <= 0 && d.bloomheal && p.ups.has(d.bloomheal.research) && u.energy >= d.bloomheal.energy) {
      const hurt = mine.filter((f) => !f.air && f.hp < f.maxhp * 0.7 && Math.hypot(f.x - u.x, f.y - u.y) < 7 * T);
      if (hurt.length >= 3) cmd({ c: "bloomheal", ids: [u.id], x: hurt.reduce((s, f) => s + f.x, 0) / hurt.length, y: hurt.reduce((s, f) => s + f.y, 0) / hurt.length });
    } else if (d.stomp && u.abil_cd <= 0) {
      const r = d.stomp.radius * T, feet = fu.filter((e) => !e.air && Math.hypot(e.x - u.x, e.y - u.y) - e.r <= r);
      if (feet.length >= 3 || (feet.length && u.hp < u.maxhp * 0.5)) cmd({ c: "stomp", ids: [u.id] });
    } else if (u.kind === "sniper" && u.snipe_cd <= 0 && !(u.order && u.order.t === "snipe")) {
      const sp = d.snipe;
      let best = null, bv = 0;
      for (const e of fu) {
        if (g.edge_dist(u, e) > sp.range * T) continue;
        const v = unitCost(e.kind) * (e.hp <= sp.dmg ? 2 : 1) - e.hp * 0.2;
        if (v > bv) { bv = v; best = e; }
      }
      if (best && unitCost(best.kind) >= 100) cmd({ c: "snipe", ids: [u.id], tid: best.id });
    } else if (d.overdrive && u.target != null) {
      cmd({ c: "overdrive", ids: [u.id] });
    }
  }
  for (const u of mine) {
    if (u.data.dmg || !u.data.energy || casting(u)) continue;
    const reach = Math.max(...Object.values(u.data).filter((v) => v && typeof v === "object" && v.energy && v.range).map((v) => v.range)) * T;
    let near = null, nd = 1e9;
    for (const e of foes) { const dd = Math.hypot(e.x - u.x, e.y - u.y); if (dd < nd) { nd = dd; near = e; } }
    if (!near) continue;
    if (nd > reach - T) cmd({ c: "move", ids: [u.id], x: near.x, y: near.y });
    else if (nd < reach - 4 * T) cmd({ c: "move", ids: [u.id], x: u.x + (u.x - near.x) / nd * 3 * T, y: u.y + (u.y - near.y) / nd * 3 * T });
    else if (u.order) cmd({ c: "stop", ids: [u.id] });
  }
  if (p.ups.has("tonic")) {
    const ids = mine.filter((u) => u.target != null && u.stim <= 0 && u.hp > u.maxhp * 0.6 && u.data.tags.includes("infantry") && u.data.faction === "concord").map((u) => u.id);
    if (ids.length) cmd({ c: "tonic", ids });
  }
}

// ---------------------------------------------------------------------------------------------- running a fight
const alive = (s) => s.filter((e) => !e.dead && e.hp > 0);
const centre = (s) => { const l = alive(s); return [l.reduce((t, e) => t + e.x, 0) / l.length, l.reduce((t, e) => t + e.y, 0) / l.length]; };
// attack-move each side at the other's centre every 3 s (units already shooting keep their place), as dev/duel.js;
// `skip[i]`: a function(unit) -> true for units of side i the a-move should leave to a script
function amoveBoth(g, sides, skip = []) {
  for (const i of [0, 1]) {
    const ids = sides[i].filter((e) => !e.dead && !e.is_bld && !(skip[i] && skip[i](e))
      && (e.data.dmg || !e.data.energy || !sides[1 - i].some((f) => !f.dead && g.visible_to(i, f)))
      && !(e.order && ["cast", "snipe", "attack", "hold"].includes(e.order.t))
      && !(e.order && e.target != null)).map((e) => e.id);
    const foe = alive(sides[1 - i]);
    if (!ids.length || !foe.length) continue;
    const [x, y] = centre(sides[1 - i]);
    g.handle_cmd(i, { c: "amove", ids, x, y });
  }
}
// steps until one side is gone, nothing has changed for a while, or `secs`; hooks: {tick(t)} called every tick
// before g.step(). Returns the duel.js-style result: share of value left (health-weighted) per side and a winner.
function fight(g, sides, opt = {}) {
  const TICK = 30, limit = (opt.secs || 150) * TICK;
  const v0 = sides.map((s) => s.reduce((t, e) => t + val(e), 0));
  let t = 0, lastHp = -1, quiet = 0;
  for (; t < limit; t++) {
    if (opt.tick) opt.tick(t);
    g.step();
    if (t % 30 === 0) {
      const la = alive(sides[0]), lb = alive(sides[1]);
      if (!la.length || !lb.length) break;
      const hp = la.reduce((s, e) => s + e.hp, 0) + lb.reduce((s, e) => s + e.hp, 0);
      if (Math.abs(hp - lastHp) < 0.01) quiet++; else quiet = 0;
      lastHp = hp;
      if (quiet > (opt.quiet || 25) && !g.projectiles.length && !(g.storms || []).length) break;
    }
  }
  const left = sides.map((s, i) => alive(s).reduce((tt, e) => tt + val(e) * (e.hp / e.maxhp), 0) / v0[i]);
  const na = alive(sides[0]).length, nb = alive(sides[1]).length;
  let win = -1;
  if (na && !nb) win = 0; else if (nb && !na) win = 1;
  else if (na && nb) { if (left[0] > left[1] + 0.25) win = 0; else if (left[1] > left[0] + 0.25) win = 1; }
  return { win, left, score: left[0] - left[1], secs: t / TICK, value: v0 };
}
// ---------------------------------------------------------------------------------------------- kiting
// The kiter's script, every 3 ticks for each of its units: with the weapon ready, attack the nearest enemy (walking
// into range if need be); while reloading, if an enemy is closer than its own reach plus a margin, step away from the
// nearby enemies (sliding along the field's edge); otherwise stand. Units that fire on the move (Walkers) simply walk
// away while any enemy is closer than their own range minus a tile. `only(u)`: script just the units it accepts.
function kiteScript(g, pidx, mine, foes, only) {
  const W = g.W, T = L.T;
  for (const u of alive(mine)) {
    if (u.is_bld || (only && !only(u))) continue;
    const fs = alive(foes).filter((e) => g.visible_to(pidx, e) && g.can_hit(e, u) !== false);
    if (!fs.length) continue;
    let near = null, nd = 1e9;
    for (const e of fs) { const d = g.edge_dist(u, e); if (d < nd) { nd = d; near = e; } }
    const rng = g.stat_range(u);
    const threat = Math.max(...fs.filter((e) => g.edge_dist(u, e) < 12 * T).map((e) => (e.data.range || 0.5) * T), 0.5 * T);
    const run = () => {
      // away from the enemies within 8 tiles (weighted by nearness)
      let vx = 0, vy = 0;
      for (const e of fs) { const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < 8 * T && d > 1) { vx += (u.x - e.x) / d / d; vy += (u.y - e.y) / d / d; } }
      const m = Math.hypot(vx, vy) || 1; vx /= m; vy /= m;
      let tx = u.x + vx * 2.5 * T, ty = u.y + vy * 2.5 * T;
      const inb = (x, y) => x > 3 * T && y > 3 * T && x < (W - 3) * T && y < (W - 3) * T;
      if (!inb(tx, ty)) {       // at the edge: slide along it (whichever way turns least toward the enemy)
        const c1 = [u.x - vy * 2.5 * T, u.y + vx * 2.5 * T], c2 = [u.x + vy * 2.5 * T, u.y - vx * 2.5 * T];
        [tx, ty] = inb(...c1) ? c1 : c2;
      }
      g.handle_cmd(pidx, { c: "move", ids: [u.id], x: tx, y: ty });
    };
    if (u.data.fireOnMove) {
      if (nd < rng - T || nd < threat + 1.5 * T) run();
      else if (nd > rng) g.handle_cmd(pidx, { c: "amove", ids: [u.id], x: near.x, y: near.y });
      else if (u.order && u.order.t === "move") g.handle_cmd(pidx, { c: "stop", ids: [u.id] });
      continue;
    }
    const ready = u.cd <= 3 / 30;
    if (ready) {
      if (!(u.order && u.order.t === "attack" && u.order.id === near.id)) g.handle_cmd(pidx, { c: "attack", ids: [u.id], tid: near.id });
    } else if (nd < Math.max(threat + 2 * T, rng * 0.8)) run();
    else if (u.order && u.order.t === "move") g.handle_cmd(pidx, { c: "stop", ids: [u.id] });
  }
}

const pct = (v) => ((v >= 0 ? "+" : "-") + String(Math.round(Math.abs(v) * 100)).padStart(2, "0")).padStart(4);

module.exports = { kiteScript, init, merge, river, WATER, BRIDGE, L, reseed, unitCost, bldCost, val, facOf, arena, rock, plateau, giveUps, research, parseArmy, fill, armyValue,
  fmtArmy, place, abilities, clump, alive, centre, amoveBoth, fight, pct, GROUND, ROCK, CLIFF, RAMP };
