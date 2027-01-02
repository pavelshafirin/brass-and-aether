// Unit balance bench: armies of one unit kind (or a mix) against another on a flat field, attack-moved into each
// other, several repetitions. Reports who wins and what share of the winner's army value is left.
//   node dev/duel.js . table                          cost-efficiency table of every unit and defensive building
//   node dev/duel.js . duel rifleman archer [-v]      one match-up (a mix is written rifleman:8+surgeon:2)
//   node dev/duel.js . matrix                         every combat unit against every other, equal cost
//   node dev/duel.js . static                         armies against static defences, and time to kill key buildings
//   node dev/duel.js . roles                          the intended counters (ROLES below) at three army sizes, without
//                                                     and with upgrades: says which of them hold
// Options: --supply (equal supply instead of equal cost), --budget N (army value, default 1500; supply 24),
//   --ups 0|1|2 (0 none; 1 the unit's own researches + tier 1 weapons and armour; 2 everything, all tiers),
//   --reps N (default 4, sides swapped every other one), --jobs N (parallel processes, default 8),
//   --nodetect (cloaked units stay unseen), --json FILE (matrix results for later comparison),
//   --diff FILE (matrix: show cells that changed against an earlier --json), --secs N (time limit, default 150),
//   --no a,b (duel mode: leave these researches out, to see which one decides a match-up),
//   --only a,b (roles mode: only the rows with these kinds in them).
// Both sides get a simple script for abilities (lightning, roots, stomp, snipe, tonic, overdrive, inferno ...), casters
// start with full energy, and nobody kites: read the numbers as "a-move plus obvious spells".
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const argv = process.argv.slice(2);
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "-v") flags.v = true;
  else if (a.startsWith("--")) {
    const k = a.slice(2);
    if (["supply", "nodetect", "quiet"].includes(k)) flags[k] = true; else flags[k] = argv[++i];
  } else pos.push(a);
}
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));
const mode = pos[1] || "table";
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
let seed = 12345;
Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { Game } = globalThis.SIM;
const D = GAME_DATA, U = D.units, B = D.buildings, UP = D.upgrades, T = D.tile, TICK = 30;

const SUPPORT = ["engineer", "sprig", "surgeon", "oracle", "dropship", "duskowl", "balloon", "mite"];
const COMBAT = Object.keys(U).filter((k) => !SUPPORT.includes(k) && ["concord", "court"].includes(U[k].faction));
const SHORT = { rifleman: "rifle", flamer: "flame", rocketeer: "rockt", sniper: "marks", spider: "spidr", walker: "walkr", ironclad: "ironc",
  mortar: "mortr", gyro: "gyro", dreadnought: "dread", landship: "lands", archer: "archr", sentinel: "spear", veilblade: "veilb",
  stormcaller: "storm", glimmerwing: "glimm", wolf: "wolf", boar: "boar", spitter: "spitr", swarm: "swarm", roc: "roc", behemoth: "behem",
  thornweaver: "weavr", dragon: "dragn" };
const short = (k) => SHORT[k] || k.slice(0, 5);
const unitCost = (k) => (U[k].cost[0] + U[k].cost[1]) / (U[k].pack || 1);
// a building's price; one that another is converted into (Cannon Tower) costs the first plus the conversion, and a
// Court building also costs the Sprig that turns into it
function bldCost(k) {
  const d = B[k];
  let c = d.cost[0] + d.cost[1];
  if (c && d.faction === "court" && d.buildable !== false) c += unitCost(D.factions.court.worker);
  if (!c) for (const [bk, o] of Object.entries(B)) if (o.convert && o.convert.to === k) c = bldCost(bk) + o.convert.cost[0] + o.convert.cost[1];
  return c;
}

// The intended counters: each unit and the units an equal-value army of it should beat when both just attack-move
// (the "roles" mode checks them). Kept next to AGENTS.md's "Unit roles and counters".
const ROLES = {
  rifleman: "rocketeer sniper gyro swarm glimmerwing roc stormcaller",
  flamer: "rifleman archer sentinel wolf",
  rocketeer: "walker ironclad behemoth landship",
  sniper: "stormcaller veilblade thornweaver",
  spider: "sniper mortar stormcaller",
  walker: "flamer spider archer wolf gyro swarm roc glimmerwing",
  ironclad: "rifleman flamer walker archer sentinel boar wolf",
  gyro: "ironclad mortar flamer sentinel boar behemoth",
  dreadnought: "ironclad flamer sentinel boar behemoth",
  landship: "ironclad walker rifleman archer sentinel dragon",
  archer: "rocketeer gyro swarm roc glimmerwing wolf",
  sentinel: "spider walker wolf boar rocketeer",
  boar: "archer flamer spider rocketeer wolf",
  wolf: "rocketeer sniper mortar stormcaller",
  spitter: "gyro roc swarm flamer glimmerwing dreadnought",        // and Walkers and Ironclads once it has Venom Glands
  // stormcaller: none on its own. The owner decided (10 Dec) that storms are support inside a mixed army, so a
  // Stormcaller-only army is not expected to beat anything; the storm duels in the casters notes check it as support.
  swarm: "ironclad landship behemoth mortar",
  roc: "gyro dreadnought glimmerwing swarm",
  glimmerwing: "ironclad mortar flamer sentinel",
  behemoth: "rifleman archer sentinel flamer walker wolf",
  dragon: "rifleman archer roc gyro dreadnought",
};

// ------------------------------------------------------------------------------------------------ the field
function newField(facA, facB) {
  const g = new Game([["A", false, facA, null], ["B", false, facB, null]], () => {}, () => {}, 7, "TU");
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
  g.bloom_tiles.clear();
  g.fit_dirty = true;
  g.update_bloom = () => {};          // no Bloom in the arena (Court buildings placed by the bench sit on painted Bloom)
  g.check_end = () => {};
  if (!flags.nodetect) g.detected_by = () => true;
  for (const p of g.players) { p.coal = 0; p.aether = 0; p.cap = 200; }
  g.W = W;
  return g;
}

// the researches that matter for a unit kind: level 1 = its own one-off researches and tier 1 of the tag upgrades,
// level 2 = every tier
function giveUps(g, pidx, kinds, level) {
  const p = g.players[pidx];
  if (!level) return;
  // only researches some building of the side's own faction (or a shared one) offers
  const offered = new Set();
  for (const b of Object.values(B)) if (!b.faction || b.faction === p.faction) for (const r of b.research || []) offered.add(r);
  const fac = p.faction;
  for (const [key, up] of Object.entries(UP)) {
    const eff = up.effect || {};
    let rel = false;
    for (const k of kinds) {
      const d = U[k]; if (!d) continue;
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
    if (!rel || !offered.has(key) || (flags.no || "").split(",").includes(key)) continue;
    if (up.tiers) p.lvl[key] = level >= 2 ? up.tiers : 1; else p.ups.add(key);
  }
  void fac;
}

// "rifleman" or "rifleman:8+surgeon:2" -> [[kind, n], ...] (n null = fill the budget)
function parseArmy(s) {
  return s.split("+").map((x) => { const [k, n] = x.split(":"); if (!U[k] && !B[k]) throw new Error("unknown kind " + k); return [k, n ? Number(n) : null]; });
}
function armyValue(list) { return list.reduce((s, [k, n]) => s + (U[k] ? unitCost(k) : bldCost(k)) * n, 0); }
function armySupply(list) { return list.reduce((s, [k, n]) => s + (U[k] ? U[k].supply : 0) * n, 0); }
function fill(list, budget, bySupply) {
  // counts for the open entries so the army comes as close to the budget as it can
  const fixed = list.filter((e) => e[1] != null), open = list.filter((e) => e[1] == null);
  if (!open.length) return list;
  const per = (k) => (bySupply ? Math.max(0.5, U[k].supply) : unitCost(k));
  const left = budget - fixed.reduce((s, [k, n]) => s + per(k) * n, 0);
  return list.map(([k, n]) => [k, n != null ? n : Math.max(1, Math.round(left / open.length / per(k)))]);
}

function place(g, pidx, list, cx, cy, dirx) {
  // ranks facing the enemy: short-ranged kinds in front, a wide front (about 2.5 times as wide as deep)
  const out = [];
  const kinds = list.slice().sort((a, b) => ((U[a[0]] || {}).range || 0) - ((U[b[0]] || {}).range || 0));
  let depth = 0;
  for (const [k, n] of kinds) {
    if (B[k]) {
      const d = B[k], W = g.W;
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
    const d = U[k], gap = Math.max(d.radius * 2.3, 0.8) * T;
    const rows = Math.max(1, Math.round(Math.sqrt(n / 2.5)));
    const cols = Math.ceil(n / rows);
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols), c = i % cols;
      const x = cx - dirx * (depth + r * gap), y = cy + (c - (cols - 1) / 2) * gap;
      const u = g.spawn_unit(k, pidx, x, Math.max(2 * T, Math.min((g.W - 2) * T, y)));
      u.face = u.tface = dirx > 0 ? 0 : Math.PI;
      if (d.energy) u.energy = d.energy.max;
      out.push(u);
    }
    depth += rows * gap + 0.3 * T;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ ability script
function clump(foes, cx, cy, reach, radius, own, groundOnly, lead = 0) {
  // the spot (on an enemy, led by `lead` seconds of its current movement) where an area effect catches the most value
  const px = (e) => e.x + (e._vx || 0) * lead, py = (e) => e.y + (e._vy || 0) * lead;
  let best = null;
  for (const e of foes) {
    const ex = px(e), ey = py(e);
    if (e.is_bld || (groundOnly && e.air) || Math.hypot(ex - cx, ey - cy) > reach) continue;
    let v = 0, n = 0;
    for (const f of foes) if (!f.is_bld && !(groundOnly && f.air) && Math.hypot(px(f) - ex, py(f) - ey) <= radius) { v += unitCost(f.kind); n++; }
    if (own) for (const m of own) if (!m.air && Math.hypot(px(m) - ex, py(m) - ey) <= radius + 0.5 * T) v -= unitCost(m.kind) * 1.5;
    if (!best || v > best[0]) best = [v, ex, ey, n];
  }
  return best;
}
function script(g, pidx) {
  const p = g.players[pidx];
  const mine = [], foes = [];
  for (const e of g.ents.values()) {
    if (e.dead || e.hidden || e.is_res) continue;
    if (e.owner === pidx) { if (!e.is_bld) mine.push(e); } else if (e.owner >= 0 && g.visible_to(pidx, e)) foes.push(e);
  }
  const fu = foes.filter((e) => !e.is_bld);
  for (const e of mine.concat(fu)) {            // velocity (px/s) since the last look, to lead delayed strikes
    if (e._lt != null && g.tick > e._lt) { e._vx = (e.x - e._lx) / (g.tick - e._lt) * TICK; e._vy = (e.y - e._ly) / (g.tick - e._lt) * TICK; }
    if (e._lt !== g.tick) { e._lx = e.x; e._ly = e.y; e._lt = g.tick; }
  }
  const cmd = (m) => g.handle_cmd(pidx, m);
  const casting = (u) => u.order && u.order.t === "cast";
  for (const u of mine) {
    const d = u.data;
    if (u.kind === "stormcaller" && !casting(u) && u.abil_cd <= 0 && u.energy >= d.lightning.energy) {
      // (not onto enemies a storm of ours is already over: storms don't stack)
      const open = g.storm_over ? fu.filter((e) => !g.storm_over(pidx, e.x, e.y)) : fu;
      const sp = d.lightning, best = clump(open, u.x, u.y, sp.range * T, sp.radius * T, mine, true, sp.delay);
      if (best && best[0] > 0) cmd({ c: "lightning", ids: [u.id], x: best[1], y: best[2] });
    } else if (u.kind === "thornweaver" && !casting(u) && u.abil_cd <= 0) {
      const rt = d.roots, bl = d.blight, airOk = !rt.airResearch || p.ups.has(rt.airResearch);
      const best = u.energy >= rt.energy ? clump(fu.filter((e) => !(e.root_t > 0)), u.x, u.y, rt.range * T, rt.radius * T, null, !airOk) : null;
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
    } else if (d.inferno && u.air && u.bs && u.bs.mode === "air" && !(u.bs.inferno_cd > 0)) {
      const best = clump(fu, u.x, u.y, 9 * T, 2 * T, null, true);
      if (best && best[3] >= 3) cmd({ c: "inferno", ids: [u.id], x: best[1], y: best[2] });
    }
  }
  // casters without a weapon keep near the edge of their reach instead of walking into the enemy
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

// ------------------------------------------------------------------------------------------------ one duel
function duel(specA, specB, opt = {}) {
  // spec: { army: [[kind, n], ...] }; returns { win: 0|1|-1, left: [shareA, shareB], secs, n: [..], value: [..] }
  seed = (opt.seed || 1) * 7919 + 13;
  const fa = (k) => (U[k] || B[k]).faction;
  const facA = fa(specA.army[0][0]), facB = fa(specB.army[0][0]);
  const g = newField(facA === "court" ? "court" : "concord", facB === "court" ? "court" : "concord");
  const ups = opt.ups || 0;
  giveUps(g, 0, specA.army.map((e) => e[0]), ups);
  giveUps(g, 1, specB.army.map((e) => e[0]), ups);
  const W = g.W, cy = (W / 2) * T, cx = (W / 2) * T, gap = (opt.gap || 20) * T;
  const flip = opt.flip ? -1 : 1;
  const a = place(g, 0, specA.army, cx - flip * gap / 2, cy, flip);
  const b = place(g, 1, specB.army, cx + flip * gap / 2, cy, -flip);
  const sides = [a, b];
  const val = (e) => (e.is_bld ? bldCost(e.kind) : unitCost(e.kind));
  const v0 = sides.map((s) => s.reduce((t, e) => t + val(e), 0));
  const hp0 = sides.map((s) => s.reduce((t, e) => t + e.hp, 0));
  g.update_supply = () => {};
  const centre = (s) => { const l = s.filter((e) => !e.dead); return [l.reduce((t, e) => t + e.x, 0) / l.length, l.reduce((t, e) => t + e.y, 0) / l.length]; };
  const order = () => {
    for (const i of [0, 1]) {
      const ids = sides[i].filter((e) => !e.dead && !e.is_bld && (e.data.dmg || !e.data.energy || !sides[1 - i].some((f) => !f.dead && g.visible_to(i, f)))
                                         && !(e.order && ["cast", "snipe", "attack"].includes(e.order.t))
                                         && !(e.order && e.target != null)).map((e) => e.id);      // (one that is shooting keeps its place)
      const foe = sides[1 - i].filter((e) => !e.dead);
      if (!ids.length || !foe.length) continue;
      const [x, y] = centre(sides[1 - i]);
      g.handle_cmd(i, { c: "amove", ids, x, y });
    }
  };
  const limit = (opt.secs || 150) * TICK;
  let t = 0, lastHp = hp0[0] + hp0[1], quiet = 0;
  const alive = (s) => s.filter((e) => !e.dead && e.hp > 0);
  const log = [];
  for (; t < limit; t++) {
    if (t % 90 === 0) order();
    if (t % 15 === 3) { script(g, 0); script(g, 1); }
    g.step();
    if (t % 30 === 0) {
      const la = alive(a), lb = alive(b);
      if (opt.verbose && t % 150 === 0) log.push(`  t=${(t / 30).toFixed(0).padStart(3)}s  A ${la.length} (${Math.round(la.reduce((s, e) => s + e.hp, 0))} hp)   B ${lb.length} (${Math.round(lb.reduce((s, e) => s + e.hp, 0))} hp)`);
      if (!la.length || !lb.length) break;
      const hp = la.reduce((s, e) => s + e.hp, 0) + lb.reduce((s, e) => s + e.hp, 0);
      if (Math.abs(hp - lastHp) < 0.01) quiet++; else quiet = 0;
      lastHp = hp;
      if (quiet > 25 && !g.projectiles.length && !(g.storms || []).length) break;       // nobody can (or will) hurt anybody any more
    }
  }
  const left = sides.map((s, i) => alive(s).reduce((tt, e) => tt + val(e) * (e.hp / e.maxhp), 0) / v0[i]);
  const na = alive(a).length, nb = alive(b).length;
  let win = -1;
  if (na && !nb) win = 0; else if (nb && !na) win = 1;
  else if (na && nb) {
    // time ran out or stalemate: the side that lost clearly less wins on points, otherwise a draw
    if (left[0] > left[1] + 0.25) win = 0; else if (left[1] > left[0] + 0.25) win = 1;
  }
  return { win, left, secs: t / TICK, n: [a.length, b.length], value: v0, stale: na > 0 && nb > 0, log };
}

function armies(ka, kb, opt) {
  // equal value (or supply): sizes chosen so both sides come as close to the budget, and to each other, as they can
  const bySupply = !!opt.supply;
  let A = parseArmy(ka), Bb = parseArmy(kb);
  const single = (l) => l.length === 1 && l[0][1] == null && U[l[0][0]];
  const per = (k) => (bySupply ? Math.max(0.5, U[k].supply) : unitCost(k));
  let budget = opt.budget || (bySupply ? 24 : 1500);
  if (single(A) && single(Bb)) {
    const pa = per(A[0][0]), pb = per(Bb[0][0]);
    budget = Math.max(budget, pa, pb);
    let best = null;
    for (let na = 1; na <= 80; na++) {
      const va = na * pa;
      if (va > budget * 1.25 && na > 1) break;
      const nb = Math.max(1, Math.round(va / pb)), vb = nb * pb;
      const score = Math.abs(va - vb) / Math.max(va, vb) * 3 + Math.abs(va - budget) / budget;
      if (!best || score < best[0]) best = [score, na, nb];
    }
    return [[[A[0][0], best[1]]], [[Bb[0][0], best[2]]]];
  }
  if (A.every((e) => e[1] != null) && !Bb.every((e) => e[1] != null)) budget = bySupply ? armySupply(A) : armyValue(A);
  if (Bb.every((e) => e[1] != null) && !A.every((e) => e[1] != null)) budget = bySupply ? armySupply(Bb) : armyValue(Bb);
  return [fill(A, budget, bySupply), fill(Bb, budget, bySupply)];
}

function matchup(ka, kb, opt) {
  const [A, Bb] = armies(ka, kb, opt);
  const reps = opt.reps || 4;
  const out = { a: ka, b: kb, A, B: Bb, wins: [0, 0, 0], left: [0, 0], secs: 0, value: [armyValue(A), armyValue(Bb)], supply: [armySupply(A), armySupply(Bb)], logs: [] };
  for (let r = 0; r < reps; r++) {
    const res = duel({ army: A }, { army: Bb }, { seed: r + 1, flip: r % 2 === 1, ups: opt.ups, secs: opt.secs, verbose: opt.verbose && r === 0, gap: opt.gap });
    out.wins[res.win < 0 ? 2 : res.win]++;
    out.left[0] += res.left[0] / reps; out.left[1] += res.left[1] / reps;
    out.secs += res.secs / reps;
    if (res.log.length) out.logs = res.log;
  }
  // one number: + means A wins, the size is the share of the winner's army value left (averaged over the reps)
  out.score = out.left[0] - out.left[1];
  return out;
}
const fmtArmy = (l) => l.map(([k, n]) => n + " " + ((U[k] || B[k]).name)).join(" + ");
function describe(r) {
  const w = r.wins[0] > r.wins[1] ? "A" : r.wins[1] > r.wins[0] ? "B" : "draw";
  return `${fmtArmy(r.A)} [${r.value[0]}c, ${r.supply[0]}s]  vs  ${fmtArmy(r.B)} [${r.value[1]}c, ${r.supply[1]}s]:  ` +
    `${w === "draw" ? "DRAW" : (w === "A" ? fmtArmy(r.A) : fmtArmy(r.B)) + " win"} ${r.wins[0]}-${r.wins[1]}${r.wins[2] ? " (" + r.wins[2] + " drawn)" : ""}, ` +
    `value left ${(r.left[0] * 100).toFixed(0)}% / ${(r.left[1] * 100).toFixed(0)}%, ${r.secs.toFixed(0)}s`;
}

// ------------------------------------------------------------------------------------------------ table
function table() {
  const armorMult = (armor, ap) => 1 / (1 + armor * 0.1 * (ap === "full" ? 0 : ap === "light" ? 0.5 : 1));    // as Game.armor_mult
  const rows = [];
  const line = (k, d, isB) => {
    const cost = isB ? bldCost(k) : unitCost(k);
    const cd = d.cd || 1, ap = d.ap || "none";
    const dps = (tag, armor) => d.dmg ? (d.dmg + ((d.bonus || {})[tag] || 0)) * armorMult(armor, ap) / cd : 0;
    const tg = d.targets || (d.dmg ? "both" : "-");
    const ehp = d.hp * (1 + (d.armor || 0) * 0.1);
    rows.push({
      k: (isB ? "*" : "") + k, fac: (d.faction || "").slice(0, 4), cost: `${d.cost[0]}/${d.cost[1]}` + (d.pack ? "x" + d.pack : ""), sup: d.supply ?? "", time: d.time,
      hp: d.hp, arm: d.armor || 0, spd: d.speed || 0, rng: d.range || 0, tg: tg === "both" ? "G+A" : tg === "ground" ? "G" : tg === "air" ? "A" : "-",
      dps: dps("x", 0).toFixed(1), dInf: dps("infantry", 0).toFixed(1), dArm: (d.dmg ? (d.dmg + ((d.bonus || {}).mech || 0) + ((d.bonus || {}).heavy || 0)) * armorMult(8, ap) / cd : 0).toFixed(1), dBld: (d.antiBuilding ? (d.dmg + ((d.bonus || {}).structure || 0)) / cd : dps("structure", 6)).toFixed(1),
      spl: d.splash || "", "dps/100c": cost ? (dps("x", 0) / cost * 100).toFixed(1) : "", "ehp/100c": cost ? (ehp / cost * 100).toFixed(0) : "",
      "dps/sup": d.supply ? (dps("x", 0) / d.supply).toFixed(1) : "", "ehp/sup": d.supply ? (ehp / d.supply).toFixed(0) : "",
      ap: ap === "none" ? "" : ap, req: (d.requires || []).join(","),
    });
  };
  for (const [k, d] of Object.entries(U)) line(k, d, false);
  for (const [k, d] of Object.entries(B)) if (d.dmg) line(k, d, true);
  const cols = Object.keys(rows[0]);
  const w = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c]).length)));
  console.log(cols.map((c, i) => c.padEnd(w[i])).join(" "));
  for (const r of rows) console.log(cols.map((c, i) => String(r[c]).padEnd(w[i])).join(" "));
  console.log("\ndps: against an unarmoured target with no bonus; dInf: against infantry; dArm: against a heavy machine with 8 armour (an Ironclad); dBld: against a building with 6 armour.");
  console.log("Abilities (snipe, lightning, stomp, roots ...), secondary guns and splash are not in these columns.");
}

// ------------------------------------------------------------------------------------------------ parallel runner
function runJobs(jobs, opt, done) {
  const n = Math.max(1, Math.min(Number(flags.jobs || 8), jobs.length));
  const res = new Array(jobs.length);
  let next = 0, running = 0, finished = 0;
  const chunk = Math.max(1, Math.ceil(jobs.length / (n * 4)));
  const launch = () => {
    while (running < n && next < jobs.length) {
      const from = next, part = jobs.slice(from, from + chunk);
      next += part.length; running++;
      const child = cp.spawn(process.execPath, [__filename, dir, "_worker"], { stdio: ["pipe", "pipe", "inherit"] });
      let buf = "";
      child.stdout.on("data", (d) => { buf += d; });
      child.on("close", () => {
        const r = JSON.parse(buf);
        r.forEach((x, i) => { res[from + i] = x; });
        running--; finished += part.length;
        if (!flags.quiet) process.stderr.write(`\r${finished}/${jobs.length}   `);
        if (finished === jobs.length) { if (!flags.quiet) process.stderr.write("\n"); done(res); } else launch();
      });
      child.stdin.end(JSON.stringify({ jobs: part, opt }));
    }
  };
  launch();
}

const opt = { supply: !!flags.supply, budget: flags.budget ? Number(flags.budget) : 0, ups: Number(flags.ups || 0), reps: Number(flags.reps || 4), secs: Number(flags.secs || 150), verbose: !!flags.v, gap: flags.gap ? Number(flags.gap) : 0 };

if (mode === "_worker") {
  let inp = "";
  process.stdin.on("data", (d) => { inp += d; });
  process.stdin.on("end", () => {
    const { jobs, opt: o } = JSON.parse(inp);
    if (o.nodetect) flags.nodetect = true;
    process.stdout.write(JSON.stringify(jobs.map(([a, b, extra]) => matchup(a, b, Object.assign({}, o, extra || {})))));
  });
} else if (mode === "table") {
  table();
} else if (mode === "duel") {
  const r = matchup(pos[2], pos[3], opt);
  for (const l of r.logs) console.log(l);
  console.log(describe(r));
} else if (mode === "matrix") {
  const kinds = flags.kinds ? flags.kinds.split(",") : COMBAT;
  const jobs = [];
  for (let i = 0; i < kinds.length; i++) for (let j = i + 1; j < kinds.length; j++) {
    const boss = U[kinds[i]].boss || U[kinds[j]].boss;
    jobs.push([kinds[i], kinds[j], boss && !opt.supply ? { budget: Math.max(unitCost(kinds[i]), unitCost(kinds[j])) } : null]);
  }
  runJobs(jobs, Object.assign({ nodetect: !!flags.nodetect }, opt), (res) => {
    const M = {};
    for (const k of kinds) M[k] = {};
    for (const r of res) { M[r.a][r.b] = r.score; M[r.b][r.a] = -r.score; }
    const cell = (v) => (v == null ? "  . " : (v >= 0 ? "+" : "-") + String(Math.round(Math.abs(v) * 100)).padStart(2, "0") + " ").padStart(6);
    console.log(`Equal ${opt.supply ? "supply" : "cost"} duels, upgrades level ${opt.ups}: + = the row's army wins, the number is the share (%) of army value the winner keeps.`);
    console.log("".padEnd(7) + kinds.map((k) => short(k).padStart(6)).join(""));
    for (const a of kinds) console.log(short(a).padEnd(7) + kinds.map((b) => (a === b ? "   -- " : cell(M[a][b]))).join(""));
    console.log("\nPer unit (a win or loss counts from 10% of army value left):");
    for (const a of kinds) {
      const beats = kinds.filter((b) => b !== a && M[a][b] > 0.1), loses = kinds.filter((b) => b !== a && M[a][b] < -0.1);
      console.log(`${U[a].name.padEnd(20)} beats ${String(beats.length).padStart(2)}, loses to ${String(loses.length).padStart(2)}.  Loses to: ${loses.map(short).join(" ")}`);
    }
    if (flags.json) fs.writeFileSync(flags.json, JSON.stringify({ opt, kinds, M }));
    if (flags.diff) {
      const old = JSON.parse(fs.readFileSync(flags.diff, "utf8")).M;
      console.log("\nChanged by more than 25 points against " + flags.diff + ":");
      for (let i = 0; i < kinds.length; i++) for (let j = i + 1; j < kinds.length; j++) {
        const a = kinds[i], b = kinds[j];
        if (old[a] && old[a][b] != null && Math.abs(old[a][b] - M[a][b]) > 0.25) console.log(`  ${U[a].name} v ${U[b].name}: ${cell(old[a][b]).trim()} -> ${cell(M[a][b]).trim()}`);
      }
    }
  });
} else if (mode === "static") {
  // equal-value armies against groups of towers, then the time armies take to raze key buildings
  const towers = [["tower", 4], ["cannontower", 2], ["thornspitter", 4], ["watcher", 4]];
  const tcost = bldCost;
  const jobs = [];
  for (const [tk, n] of towers) for (const k of COMBAT) {
    if (U[k].boss) continue;
    const value = tcost(tk) * n;
    jobs.push([k + ":" + Math.max(1, Math.round(value / unitCost(k))), tk + ":" + n, { secs: 120 }]);
  }
  const blds = ["hall", "barracks", "tower", "heartgrove", "glade", "thornspitter"];
  for (const bk of blds) for (const k of COMBAT) {
    if (U[k].boss) continue;
    jobs.push([k + ":" + Math.max(1, Math.round(1000 / unitCost(k))), bk + ":1", { secs: 240, reps: 1, gap: 12 }]);
  }
  runJobs(jobs, opt, (res) => {
    let i = 0;
    console.log("Armies against static defence of the same value: + = the army wins, % of its value left; - = the towers hold, % of theirs left.");
    console.log("".padEnd(8) + towers.map(([tk, n]) => (n + " " + tk).padStart(15)).join(""));
    const rows = {};
    for (const [tk] of towers) for (const k of COMBAT) { if (U[k].boss) continue; (rows[k] = rows[k] || {})[tk] = res[i++]; }
    for (const k of Object.keys(rows)) {
      console.log(short(k).padEnd(8) + towers.map(([tk]) => { const r = rows[k][tk]; return ((r.score >= 0 ? "+" : "-") + Math.round(Math.abs(r.score) * 100) + (r.left[0] > 0.02 && r.left[1] > 0.02 ? "~" : "")).padStart(15); }).join(""));
    }
    console.log("\nSeconds for 1000 resources of one unit to raze a building (walking 12 tiles first; - = can't in 4 minutes; a tower shoots back):");
    console.log("".padEnd(8) + blds.map((b) => b.padStart(13)).join(""));
    const rb = {};
    for (const bk of blds) for (const k of COMBAT) { if (U[k].boss) continue; (rb[k] = rb[k] || {})[bk] = res[i++]; }
    for (const k of Object.keys(rb)) console.log(short(k).padEnd(8) + blds.map((bk) => { const r = rb[k][bk]; return (r.wins[0] ? r.secs.toFixed(0) : "-").padStart(13); }).join(""));
  });
} else if (mode === "roles") {
  // every intended counter at 1000, 1500 and 2500 of army value (a boss: its own price), upgrade levels 0 and 1
  const jobs = [], rows = [];
  const onlyK = flags.only ? flags.only.split(",") : null;      // --only a,b: just the rows with these kinds in them
  for (const [w, losers] of Object.entries(ROLES)) for (const l of losers.split(" ")) {
    if (onlyK && !onlyK.includes(w) && !onlyK.includes(l)) continue;
    const boss = U[w].boss || U[l].boss;
    const row = { w, l, at: [] };
    for (const ups of [0, 1]) for (const budget of boss ? [Math.max(unitCost(w), unitCost(l))] : [1000, 1500, 2500]) {
      row.at.push(jobs.length);
      jobs.push([w, l, { ups, budget }]);
    }
    rows.push(row);
  }
  runJobs(jobs, opt, (res) => {
    let bad = 0;
    console.log("Intended counters: winner > loser, score at each army size (upgrades 0 | upgrades 1); ! = does not hold (average under +10)");
    for (const r of rows) {
      const sc = r.at.map((i) => res[i].score), half = sc.length / 2;
      const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
      const a0 = avg(sc.slice(0, half)), a1 = avg(sc.slice(half));
      const f = (v) => ((v >= 0 ? "+" : "-") + String(Math.round(Math.abs(v) * 100)).padStart(2, "0")).padStart(4);
      const fail = (a0 < 0.1 ? "!" : " ") + (a1 < 0.1 ? "!" : " ");
      if (fail.trim()) bad++;
      console.log(`${fail} ${U[r.w].name.padEnd(20)} > ${U[r.l].name.padEnd(20)} ${sc.slice(0, half).map(f).join(" ")}  | ${sc.slice(half).map(f).join(" ")}    avg ${f(a0)} | ${f(a1)}`);
    }
    console.log(`${rows.length - bad} of ${rows.length} hold at both upgrade levels.`);
  });
} else {
  console.log("modes: table | duel A B | matrix | static   (see the comment at the top of dev/duel.js)");
}
