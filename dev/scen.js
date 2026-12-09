// Scenario benches for unit and faction design: the questions dev/duel.js (attack-move on a flat field) can't
// answer. Each mode prints a table and the exact command that made it.
//   node dev/scen.js . kite   [pairs]   a faster ranged unit stutter-steps (fire, step back while reloading) against
//                                       a slower or shorter-ranged one; compared with both sides attack-moving
//   node dev/scen.js . chase            speeds with every speed modifier, and who can catch whom
//   node dev/scen.js . harass [raiders] raiders sent at a worker line (16 workers mining in a real base on Copperfen),
//                                       with no answer, with workers pulled away, a tower, or a small army
//   node dev/scen.js . choke  [pairs]   attackers come through a 4-tile gap in a wall into the defenders, against
//                                       the same fight in the open
//   node dev/scen.js . ramp   [pairs]   defenders on a plateau with a 3-tile ramp (no vision up the cliff) against
//                                       the same fight on flat ground; also with a spotter for the attackers
//   node dev/scen.js . defend [pairs]   early defence: B (troops, towers) waits at home, A attack-moves in (as "choke"
//                                       on open ground; use --budget 500 for early-game sizes)
//   node dev/scen.js . splash [pairs]   splash units against a target army standing clumped, spread out, or walking in
//   node dev/scen.js . comp   [pairs]   mixed armies: a matrix of Concord compositions against Court ones
//   node dev/scen.js . caster [cases]   a front line with casters, against the same front line with the casters'
//                                       value in more front line; full energy (as duel.js) and fresh (start energy)
// Pairs are written A/B (each side an army spec like dev/duel.js: rifleman or rifleman:8+surgeon:2); with none a
// built-in list runs. Options: --ups 0|1|2 (researches as dev/duel.js), --budget N (default 1000), --reps N
// (default 4), --bloom (the Court side fights on its own Bloom), --guard courtKind,concordKind (harass: the
// defenders' troops, default archer,rifleman). Single-threaded; a full built-in list takes a few minutes.
"use strict";
const path = require("path");
const S = require("./scen_lib.js");
const argv = process.argv.slice(2);
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "-v") flags.v = true;
  else if (a.startsWith("--")) { const k = a.slice(2); if (["bloom", "quiet"].includes(k)) flags[k] = true; else flags[k] = argv[++i]; }
  else pos.push(a);
}
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));
const mode = pos[1] || "help";
const L = S.init(dir), U = L.U, T = L.T;
const UPS = Number(flags.ups || 0), BUDGET = Number(flags.budget || 1000), REPS = Number(flags.reps || 4);
console.log(`# node dev/scen.js ${argv.join(" ")}`);

// equal-value armies for a pair "A/B" (fixed counts win; open counts fill the budget, or the other side's value)
function armiesFor(spec, budget = BUDGET) {
  const [sa, sb] = spec.split("/");
  let A = S.parseArmy(sa), B = S.parseArmy(sb);
  const fixedA = A.every((e) => e[1] != null), fixedB = B.every((e) => e[1] != null);
  let bud = budget;
  if (fixedA && !fixedB) bud = S.armyValue(A); else if (fixedB && !fixedA) bud = S.armyValue(B);
  return [S.fill(A, bud), S.fill(B, bud)];
}
const facOfArmy = (l) => S.facOf(l[0][0]) === "court" ? "court" : "concord";
function setup(A, B, opt = {}) {
  const fa = facOfArmy(A), fb = facOfArmy(B);
  const bloomOwner = flags.bloom ? (fa === "court" ? 0 : fb === "court" ? 1 : -1) : -1;
  const g = S.arena(fa, fb, { map: opt.map || "CF", bloom: bloomOwner >= 0 ? [bloomOwner] : [], seeAll: opt.seeAll !== false });
  S.giveUps(g, 0, A.map((e) => e[0]), opt.ups ?? UPS);
  S.giveUps(g, 1, B.map((e) => e[0]), opt.ups ?? UPS);
  return g;
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const out = (s) => console.log(s);

// ============================================================================================== kite
// The kiter's script, every 3 ticks for each of its units: with the weapon ready, attack the nearest enemy (walking
// into range if need be); while reloading, if an enemy is closer than its own reach plus a margin, step away from the
// nearby enemies (sliding along the field's edge); otherwise stand. Units that fire on the move (Walkers) simply walk
// away while any enemy is closer than their own range minus a tile.
function kiteScript(g, pidx, mine, foes) {
  const W = g.W;
  for (const u of S.alive(mine)) {
    if (u.is_bld) continue;
    const fs = S.alive(foes).filter((e) => g.visible_to(pidx, e) && g.can_hit(e, u) !== false);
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
function kiteOne(A, B, micro, rep) {
  S.reseed(rep + 1);
  const g = setup(A, B);
  const cy = (g.W / 2) * T, cx = (g.W / 2) * T, gap = 14 * T;
  const a = S.place(g, 0, A, cx - gap / 2, cy, 1), b = S.place(g, 1, B, cx + gap / 2, cy, -1);
  const sides = [a, b];
  return S.fight(g, sides, {
    secs: 180, quiet: 40,
    tick: (t) => {
      if (t % 90 === 0) S.amoveBoth(g, sides, [micro ? () => true : null, null]);
      if (micro && t % 3 === 1) kiteScript(g, 0, a, b);
      if (t % 15 === 3) { S.abilities(g, 0); S.abilities(g, 1); }
    },
  });
}
const KITE_PAIRS = [
  "rifleman/flamer", "rifleman/sentinel", "rifleman/boar", "rifleman/wolf", "archer/sentinel", "archer/flamer", "archer/spider",
  "archer/rifleman", "rocketeer/walker", "rocketeer/ironclad", "walker/sentinel", "walker/boar", "walker/wolf", "walker/spitter",
  "spitter/sentinel", "spitter/boar", "sniper/sentinel", "sniper/boar", "gyro/rifleman", "glimmerwing/rifleman", "glimmerwing/walker",
  "stormcaller/rifleman",
];
function kite() {
  const pairs = pos.slice(2).length ? pos.slice(2) : KITE_PAIRS;
  out(`Kiting: side A stutter-steps (fire, step back while reloading) or attack-moves; side B attack-moves. Equal value ${BUDGET}, ups ${UPS}${flags.bloom ? ", Court on its own Bloom" : ""}, ${REPS} reps.`);
  out(`score: + = A wins, the number is the share of its army value left (as dev/duel.js); A spd/rng vs B spd/rng in tiles.`);
  out("pair".padEnd(34) + "a-move".padStart(8) + "kite".padStart(8) + "   gain   A left(kite)  secs");
  for (const p of pairs) {
    const [A, B] = armiesFor(p);
    const r0 = [], r1 = [];
    for (let r = 0; r < REPS; r++) { r0.push(kiteOne(A, B, false, r)); r1.push(kiteOne(A, B, true, r)); }
    const s0 = avg(r0.map((r) => r.score)), s1 = avg(r1.map((r) => r.score));
    const ua = U[A[0][0]], ub = U[B[0][0]];
    out(`${(S.fmtArmy(A) + " v " + S.fmtArmy(B)).padEnd(34)}${S.pct(s0).padStart(8)}${S.pct(s1).padStart(8)}   ${S.pct(s1 - s0)}   ${(avg(r1.map((r) => r.left[0])) * 100).toFixed(0).padStart(5)}%   ${avg(r1.map((r) => r.secs)).toFixed(0).padStart(4)}    (${ua.speed}/${ua.range} v ${ub.speed}/${ub.range})`);
  }
}

// ============================================================================================== chase
function chase() {
  // every unit's top speed with the modifiers that exist: researches, Court Bloom, Tonic, Charge, Afterburner ...
  const ups = { concord: { mech: ["governors", 20] }, court: { beast: ["packInstinct", 15] } };
  const rows = [];
  for (const [k, u] of Object.entries(U)) {
    if (!["concord", "court"].includes(u.faction) || !u.speed || ["mite"].includes(k)) continue;
    const tags = u.tags || [];
    let up = 1, note = [];
    for (const [tag, [key, p]] of Object.entries(ups[u.faction])) if (tags.includes(tag)) { up *= 1 + p / 100; note.push(key); }
    for (const [key, x] of Object.entries(L.UP)) if (x.effect && x.effect.units && x.effect.units.includes(k) && x.effect.speedPct) { up *= 1 + x.effect.speedPct / 100; note.push(key); }
    const bloom = u.faction === "court" && !tags.includes("air") ? 1.3 : 1;
    let burst = "";
    if (u.faction === "concord" && tags.includes("infantry") && !["surgeon", "sniper", "engineer"].includes(k)) burst = `tonic ${(u.speed * up * 1.5).toFixed(2)}`;
    if (u.charge) burst = `charge ${(u.speed * up * bloom * 2.2).toFixed(2)}`;
    if (u.boost) burst = `afterburner ${(u.speed * u.boost.mult).toFixed(2)}`;
    if (u.mirror) burst = `blink ${u.mirror.range} tiles / ${u.mirror.cooldown}s`;
    rows.push([k, u.faction.slice(0, 4), u.speed, +(u.speed * up).toFixed(2), +(u.speed * up * bloom).toFixed(2), u.range || 0, tags.includes("air") ? "air" : "", note.join(","), burst]);
  }
  rows.sort((a, b) => b[4] - a[4]);
  out("Top speed in tiles/s: base, with speed research, with research on the Court's own Bloom; range; bursts.");
  out("unit".padEnd(13) + "fac  " + "base".padStart(6) + "  +res".padStart(7) + " +bloom".padStart(8) + "  range  air  research / burst");
  for (const r of rows) out(`${r[0].padEnd(13)}${r[1]} ${String(r[2]).padStart(6)} ${String(r[3]).padStart(6)} ${String(r[4]).padStart(7)}  ${String(r[5]).padStart(5)}  ${r[6].padEnd(4)} ${r[7]} ${r[8]}`);
  // who can run down whom: a chaser that is faster catches; a ranged chaser only needs to stay within range
  out("\nCan the chaser catch the runner (open ground, off Bloom / on the Court's Bloom), no research:");
  const raid = ["spider", "wolf", "boar", "veilblade", "archer", "rifleman", "sentinel", "flamer", "walker", "rocketeer", "spitter", "ironclad"];
  out("runner \\ chaser".padEnd(16) + raid.map((k) => k.slice(0, 6).padStart(8)).join(""));
  for (const r of raid) {
    const ur = U[r];
    out(r.padEnd(16) + raid.map((c) => {
      const uc = U[c];
      const sp = (u, bl) => u.speed * (bl && u.faction === "court" ? 1.3 : 1);
      const f = (bl) => (sp(uc, bl) > sp(ur, bl) + 0.05 ? "Y" : Math.abs(sp(uc, bl) - sp(ur, bl)) <= 0.05 ? "=" : "n");
      return (f(false) + "/" + f(true)).padStart(8);
    }).join(""));
  }
}

// ============================================================================================== harass
// A real Copperfen base (no computer players): the defender's hall and 16 workers mining their main resource. The
// raiders appear 26 tiles away toward the map centre and hunt workers (attack the nearest worker every second; with
// none in sight, attack-move to the hall). Answers: none (workers keep mining), pull (workers run behind the hall
// whenever a raider is within 7 tiles, and go back after), tower (one tower of the defender's at the worker line: a
// Gatling Tower / Thornspitter, against aircraft a Gatling Tower / Quillspire), guard (300 of the defender's basic
// ranged troops, Riflemen / Briar Archers, already standing at the worker line), army (the same 300 walk over from 12
// tiles away once the raiders are seen, i.e. a rally from production). 60 seconds.
// the defender's troops for "guard" and "army": --guard court-kind,concord-kind (default archer,rifleman)
const dk0 = (fac) => { const [f, c] = (flags.guard || "archer,rifleman").split(","); return fac === "court" ? f : c; };
function harassOne(defFac, raid, answer, rep) {
  S.reseed(rep + 1);
  const atkFac = S.facOf(raid[0][0]) === "court" ? "court" : "concord";
  const g = new L.Game([["A", false, atkFac, null], ["D", false, defFac, null]], () => {}, () => {}, 7, "CF");
  g.check_end = () => {};
  g.W = Math.round(Math.sqrt(g.terrain.length));
  const hall = [...g.ents.values()].find((e) => e.is_bld && e.owner === 1 && e.data.townhall);
  const enemyHall = [...g.ents.values()].find((e) => e.is_bld && e.owner === 0 && e.data.townhall);
  const wk = defFac === "court" ? "sprig" : "engineer";
  // 16 workers on the main resource (the six from the start plus ten more), and give everyone plenty of supply
  for (const p of g.players) p.cap = 200;
  const ws = [...g.ents.values()].filter((e) => e.owner === 1 && e.kind === wk);
  for (let i = 0; i < 10; i++) ws.push(g.spawn_unit(wk, 1, hall.x + (i % 5 - 2) * 14, hall.y + (i < 5 ? -1 : 1) * 3 * T));
  const resKind = defFac === "court" ? "vent" : "coal";
  const res = [...g.ents.values()].filter((e) => e.kind === resKind && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T);
  if (defFac === "court") {
    // three Sprigs to a vent, the rest on coal (with Coal Roots grown)
    hall.addon = true;
    const vents = res, coal = [...g.ents.values()].filter((e) => e.kind === "coal" && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T);
    let k = 0;
    for (const v of vents) { g.assign_gather(ws.slice(k, k + 3), v); k += 3; }
    if (coal.length && k < ws.length) g.assign_gather(ws.slice(k), coal[0]);
  } else {
    g.assign_gather(ws, res[0]);
  }
  // let the economy settle for 20 s, then count from here
  for (let t = 0; t < 600; t++) g.step();
  const p1 = g.players[1];
  const bank0 = p1.coal + p1.aether;
  // where the workers are, on average: the raiders come from the map centre toward it
  const wx = S.centre(ws)[0], wy = S.centre(ws)[1];
  const mx = g.W / 2 * T, my = g.W / 2 * T, dd = Math.hypot(mx - wx, my - wy);
  let sx = wx + (mx - wx) / dd * 26 * T, sy = wy + (my - wy) / dd * 26 * T;
  { const [fx, fy] = g.nearest_free(Math.floor(sx / T), Math.floor(sy / T), 12); sx = (fx + 0.5) * T; sy = (fy + 0.5) * T; }
  const raiders = S.place(g, 0, raid, sx, sy, (wx > sx ? 1 : -1));
  S.giveUps(g, 0, raid.map((e) => e[0]), UPS);
  const defenders = [];
  let armyOut = false;
  const airRaid = raid.every(([k]) => (U[k].tags || []).includes("air"));
  if (answer === "tower") {
    const tk = defFac === "court" ? (airRaid ? "watcher" : "thornspitter") : "tower";
    const tx = Math.round((wx + (sx - wx) * 0.12) / T) - 1, ty = Math.round((wy + (sy - wy) * 0.12) / T) - 1;
    let spot = null;
    for (let r = 0; r < 8 && !spot; r++) for (let dy = -r; dy <= r && !spot; dy++) for (let dx = -r; dx <= r && !spot; dx++) {
      const x = tx + dx, y = ty + dy;
      let ok = true;
      for (let yy = y; yy < y + 2; yy++) for (let xx = x; xx < x + 2; xx++) if (!g.tile_free(xx, yy)) ok = false;
      if (ok) spot = [x, y];
    }
    if (defFac === "court") for (let yy = spot[1] - 1; yy < spot[1] + 3; yy++) for (let xx = spot[0] - 1; xx < spot[0] + 3; xx++) g.bloom[yy * g.W + xx] = 2;
    defenders.push(g.place_building(tk, 1, spot[0], spot[1], true));
  }
  const dk = dk0(defFac);
  const pulled = new Map();
  const workers0 = ws.filter((w) => !w.dead).length;
  const v0 = raiders.reduce((s, e) => s + S.val(e), 0);
  let firstSeen = null, lost20 = null;
  const lostNow = () => workers0 - ws.filter((w) => !w.dead && w.hp > 0).length;
  if (answer === "guard") {
    // 300 of basic troops already standing at the worker line, between it and the raiders' approach
    const n = Math.round(300 / S.unitCost(dk0(defFac)));
    const arm = S.place(g, 1, [[dk0(defFac), n]], wx + (sx - wx) / 26 * 3, wy + (sy - wy) / 26 * 3, sx > wx ? 1 : -1);
    S.giveUps(g, 1, [dk0(defFac)], UPS);
    defenders.push(...arm);
    armyOut = true;
  }
  for (let t = 0; t < 60 * 30; t++) {
    if (t === 20 * 30) lost20 = lostNow();
    const live = S.alive(raiders);
    if (!live.length) break;
    if (t % 30 === 0) {
      // the raiders: the nearest worker they can see, otherwise on to the hall
      for (const u of live) {
        const vis = S.alive(ws).filter((w) => g.visible_to(0, w));
        if (vis.length) {
          const w = vis.reduce((a, b) => (Math.hypot(a.x - u.x, a.y - u.y) < Math.hypot(b.x - u.x, b.y - u.y) ? a : b));
          if (!(u.order && u.order.t === "attack" && u.order.id === w.id)) g.handle_cmd(0, { c: "attack", ids: [u.id], tid: w.id });
        } else g.handle_cmd(0, { c: "amove", ids: [u.id], x: hall.x, y: hall.y });
      }
    }
    if (t % 10 === 0) {
      const seen = live.some((u) => g.visible_to(1, u) && Math.hypot(u.x - wx, u.y - wy) < 12 * T);
      if (seen && firstSeen == null) firstSeen = t;
      if (answer === "army" && seen && !armyOut) {
        armyOut = true;
        // 300 of basic troops, 12 tiles behind the workers (away from the raiders), attack-moving to the worker line
        const n = Math.round(300 / S.unitCost(dk));
        const bx = wx - (sx - wx) / 26 * 12, by = wy - (sy - wy) / 26 * 12;
        const arm = S.place(g, 1, [[dk, n]], bx, by, sx > wx ? 1 : -1);
        S.giveUps(g, 1, [dk], UPS);
        defenders.push(...arm);
        g.handle_cmd(1, { c: "amove", ids: arm.map((e) => e.id), x: wx, y: wy });
      }
      if (armyOut && t % 60 === 0) {
        const vis = live.filter((u) => g.visible_to(1, u));
        const ids = S.alive(defenders).filter((e) => !e.is_bld).map((e) => e.id);
        if (vis.length && ids.length) { const [cx, cy] = S.centre(vis); g.handle_cmd(1, { c: "amove", ids, x: cx, y: cy }); }
      }
      if (answer === "pull") {
        for (const w of S.alive(ws)) {
          const danger = live.some((u) => g.visible_to(1, u) && Math.hypot(u.x - w.x, u.y - w.y) < 7 * T);
          if (danger && !pulled.has(w.id)) {
            pulled.set(w.id, w.order ? w.order.id : null);
            g.handle_cmd(1, { c: "move", ids: [w.id], x: hall.x - (sx - hall.x) / 26 * 9, y: hall.y - (sy - hall.y) / 26 * 9 });
          } else if (!danger && pulled.has(w.id) && !live.some((u) => g.visible_to(1, u) && Math.hypot(u.x - w.x, u.y - w.y) < 11 * T)) {
            const rid = pulled.get(w.id); pulled.delete(w.id);
            const r = rid != null && g.ents.get(rid);
            if (r) g.handle_cmd(1, { c: "gather", ids: [w.id], tid: r.id });
          }
        }
      }
    }
    g.step();
  }
  // whatever still stands after 60 s; a raid that is still alive keeps the rest of its value
  const lostW = lostNow();
  if (lost20 == null) lost20 = lostW;
  const left = S.alive(raiders).reduce((s, e) => s + S.val(e) * e.hp / e.maxhp, 0);
  const defLost = defenders.reduce((s, e) => s + (e.dead || e.hp <= 0 ? S.val(e) : S.val(e) * (1 - e.hp / e.maxhp)), 0);
  return { lostW, lost20, lostWv: lostW * S.unitCost(wk), raidLost: v0 - left, mined: p1.coal + p1.aether - bank0, defLost, v0 };
}
const HARASS = ["wolf:10", "spider:4", "boar:2", "veilblade:2", "gyro:2", "swarm:4", "roc:1", "rifleman:6", "archer:6", "flamer:3", "sentinel:4", "walker:2"];
function harass() {
  const raids = pos.slice(2).length ? pos.slice(2) : HARASS;
  out(`Harassment of a 16-worker line on Copperfen for 60 s (ups ${UPS}, ${REPS} reps). Workers lost (of 16), raid value lost, defender's`);
  out(`lost value (tower or army), and income in the window (a quiet base makes about the "none" income of an unharassed line).`);
  out("raid".padEnd(14) + "value  vs     " + ["none", "pull", "tower", "guard", "army"].map((a) => a.padStart(22)).join(""));
  for (const spec of raids) {
    const raid = S.parseArmy(spec);
    const atk = S.facOf(raid[0][0]);
    const def = atk === "court" ? "concord" : "court";
    const cells = [];
    for (const ans of ["none", "pull", "tower", "guard", "army"]) {
      const rs = [];
      for (let r = 0; r < REPS; r++) rs.push(harassOne(def, raid, ans, r));
      cells.push(`${avg(rs.map((r) => r.lost20)).toFixed(0)}/${avg(rs.map((r) => r.lostW)).toFixed(0)}w ${avg(rs.map((r) => r.raidLost)).toFixed(0)}r ${avg(rs.map((r) => r.defLost)).toFixed(0)}d ${avg(rs.map((r) => r.mined)).toFixed(0)}$`.padStart(22));
    }
    out(`${spec.padEnd(14)}${String(S.armyValue(raid)).padStart(5)}  ${def.slice(0, 6).padEnd(6)}` + cells.join(""));
  }
  out("cells: workers killed by 20 s / by 60 s (w), raid value lost (r), defender's tower/army value lost (d), resources mined in the 60 s ($).");
  out("Baseline income in 60 s with no raid: " + ["concord", "court"].map((f) => f + " " + baseIncome(f)).join(", "));
}
function baseIncome(fac) {
  S.reseed(1);
  const g = new L.Game([["A", false, fac === "court" ? "concord" : "court", null], ["D", false, fac, null]], () => {}, () => {}, 7, "CF");
  g.check_end = () => {};
  const hall = [...g.ents.values()].find((e) => e.is_bld && e.owner === 1 && e.data.townhall);
  const wk = fac === "court" ? "sprig" : "engineer";
  for (const p of g.players) p.cap = 200;
  const ws = [...g.ents.values()].filter((e) => e.owner === 1 && e.kind === wk);
  for (let i = 0; i < 10; i++) ws.push(g.spawn_unit(wk, 1, hall.x + (i % 5 - 2) * 14, hall.y + (i < 5 ? -1 : 1) * 3 * T));
  if (fac === "court") {
    hall.addon = true;
    const vents = [...g.ents.values()].filter((e) => e.kind === "vent" && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T);
    const coal = [...g.ents.values()].filter((e) => e.kind === "coal" && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T);
    let k = 0;
    for (const v of vents) { g.assign_gather(ws.slice(k, k + 3), v); k += 3; }
    if (coal.length && k < ws.length) g.assign_gather(ws.slice(k), coal[0]);
  } else g.assign_gather(ws, [...g.ents.values()].filter((e) => e.kind === "coal" && Math.hypot(e.x - hall.x, e.y - hall.y) < 14 * T)[0]);
  for (let t = 0; t < 600; t++) g.step();
  const p1 = g.players[1], b0 = p1.coal + p1.aether;
  for (let t = 0; t < 1800; t++) g.step();
  return Math.round(p1.coal + p1.aether - b0);
}

// ============================================================================================== choke / ramp / open
// The defenders (B) stand in their ranks 6 tiles behind the line (the front rank about 4); the attackers (A) start 16 tiles in
// front of it and attack-move into them. "choke": a wall of rock across the field at the line with a 4-tile gap;
// "ramp": B on a plateau whose cliff runs along the line, a 3-tile ramp up (the attackers can't see up the cliff,
// so they only shoot what comes down or what they reach on top); "ramp+spot": the same with one detector
// aircraft (Aerostat / Dusk Owl) for the attackers hovering over the defenders.
function terrainOne(A, B, terr, rep) {
  S.reseed(rep + 1);
  const seeAll = terr === "open" || terr === "choke";
  const g = setup(A, B, { seeAll });
  const W = g.W, mid = Math.floor(W / 2), lineX = mid;
  if (terr === "choke") { S.rock(g, lineX, 1, lineX + 1, mid - 3); S.rock(g, lineX, mid + 2, lineX + 1, W - 2); }
  if (terr.startsWith("ramp")) S.plateau(g, lineX, W - 2, 3);
  const cy = mid * T;
  const b = S.place(g, 1, B, (lineX + 6) * T, cy, -1);
  const a = S.place(g, 0, A, (lineX - 16) * T, cy, 1);
  const sides = [a, b];
  if (terr === "ramp+spot") {
    const sp = g.spawn_unit(facOfArmy(A) === "court" ? "duskowl" : "balloon", 0, (lineX + 4) * T, cy);
    sp.hp = sp.maxhp = 1e6;          // a spotter that does not die, so it does not count either way
  }
  // B keeps its position (idle units still shoot, and chase a little, what comes into reach) until half of A's
  // units are through the gap / up the ramp, or 75 s have passed; then it attack-moves like A
  let woke = false;
  return S.fight(g, sides, {
    secs: 150,
    tick: (t) => {
      if (!woke && t % 10 === 0) {
        const la = S.alive(a);
        if (la.filter((u) => u.x > (lineX + 1.5) * T).length * 2 >= la.length || t > 75 * 30) woke = true;
      }
      if (t % 90 === 0) S.amoveBoth(g, sides, [null, woke ? null : () => true]);
      if (t % 15 === 3) { S.abilities(g, 0); S.abilities(g, 1); }
    },
  });
}
const CHOKE_PAIRS = ["rifleman/flamer", "archer/flamer", "sentinel/flamer", "wolf/flamer", "rifleman/ironclad", "boar/ironclad",
  "rifleman/stormcaller:2+sentinel", "archer/rifleman", "rifleman/archer", "sentinel/rifleman", "boar/rifleman", "rifleman/behemoth",
  "archer/mortar:2+rifleman", "rifleman/mortar:2+walker", "rifleman/thornweaver:2+sentinel", "walker/sentinel"];
function terrainMode(kinds) {
  const pairs = pos.slice(2).length ? pos.slice(2) : (kinds.includes("choke") ? CHOKE_PAIRS : ["rifleman/rifleman", "archer/archer", "rifleman/archer", "archer/rifleman", "sentinel/rifleman", "boar/archer", "walker/archer", "rifleman/flamer", "archer/stormcaller:2+sentinel"]);
  out(`Attackers (A) attack-move into defenders (B) who wait in place. Equal value ${BUDGET}, ups ${UPS}, ${REPS} reps. + = attackers win.`);
  out("pair".padEnd(40) + kinds.map((k) => k.padStart(11)).join(""));
  for (const p of pairs) {
    const [A, B] = armiesFor(p);
    const cells = kinds.map((k) => { const rs = []; for (let r = 0; r < REPS; r++) rs.push(terrainOne(A, B, k, r)); return S.pct(avg(rs.map((x) => x.score))).padStart(11); });
    out(`${(S.fmtArmy(A) + " -> " + S.fmtArmy(B)).padEnd(40)}${cells.join("")}`);
  }
}

// ============================================================================================== splash vs spread
// Splash armies (A) against a target army (B) that either stands still clumped (as placed by dev/duel.js), stands
// still spread out (2.5 times the gap), or attack-moves in (as in dev/duel.js; it bunches up while walking).
function splashOne(A, B, form, rep) {
  S.reseed(rep + 1);
  const g = setup(A, B);
  const cy = (g.W / 2) * T, cx = (g.W / 2) * T, gap = 16 * T;
  const a = S.place(g, 0, A, cx - gap / 2, cy, 1);
  const b = S.place(g, 1, B, cx + gap / 2, cy, -1, { spread: form === "spread" ? 2.5 : 1 });
  const sides = [a, b];
  return S.fight(g, sides, {
    secs: 150,
    tick: (t) => {
      if (t % 90 === 0) S.amoveBoth(g, sides, [null, form === "walk" ? null : () => true]);
      if (form !== "walk" && t === 0) g.handle_cmd(1, { c: "hold", ids: b.map((e) => e.id) });
      if (t % 15 === 3) { S.abilities(g, 0); S.abilities(g, 1); }
    },
  });
}
const SPLASH_PAIRS = ["mortar:3+rifleman:6/rifleman", "mortar:3+rifleman:6/archer", "mortar:3+rifleman:6/sentinel", "ironclad/rifleman", "ironclad/archer",
  "flamer/rifleman", "flamer/archer", "stormcaller:3+sentinel/rifleman", "stormcaller:3+sentinel/archer", "glimmerwing/rifleman", "glimmerwing/sentinel",
  "behemoth/rifleman", "dreadnought/rifleman", "dreadnought/sentinel", "rifleman/archer", "archer/rifleman"];
function splash() {
  const pairs = pos.slice(2).length ? pos.slice(2) : SPLASH_PAIRS;
  out(`Splash (A) against targets (B) standing clumped, standing spread out (x2.5 gaps), or walking in. Equal value ${BUDGET}, ups ${UPS}, ${REPS} reps. + = A wins.`);
  out("pair".padEnd(40) + ["clumped", "spread", "walk-in"].map((k) => k.padStart(10)).join(""));
  for (const p of pairs) {
    const [A, B] = armiesFor(p);
    const cells = ["clump", "spread", "walk"].map((f) => { const rs = []; for (let r = 0; r < REPS; r++) rs.push(splashOne(A, B, f, r)); return S.pct(avg(rs.map((x) => x.score))).padStart(10); });
    out(`${(S.fmtArmy(A) + " v " + S.fmtArmy(B)).padEnd(40)}${cells.join("")}`);
  }
}

// ============================================================================================== casters
// A front line plus casters (A) against an enemy army (B); the same front line with the casters' value spent on more
// of it instead (A'); casters at full energy (as dev/duel.js) and at their real starting energy. Researches: the
// casters' own (Blightbloom, Deep Roots, Heartwood Sap, Bloomsong) are given at every --ups level, so the spells exist.
const CASTER_CASES = [
  // [front line, caster, n casters, enemy]
  ["archer:8+sentinel:6", "stormcaller", 2, "rifleman:12+flamer:4+surgeon:2"],
  ["archer:8+sentinel:6", "thornweaver", 2, "rifleman:12+flamer:4+surgeon:2"],
  ["archer:8+sentinel:6", "stormcaller", 2, "walker:5+rifleman:6"],
  ["archer:8+sentinel:6", "thornweaver", 2, "walker:5+rifleman:6"],
  ["archer:8+sentinel:6", "stormcaller", 2, "ironclad:2+rifleman:8"],
  ["archer:8+sentinel:6", "thornweaver", 2, "ironclad:2+rifleman:8"],
  ["boar:4+spitter:4", "stormcaller", 2, "rifleman:12+flamer:4+surgeon:2"],
  ["boar:4+spitter:4", "thornweaver", 2, "rifleman:12+flamer:4+surgeon:2"],
  ["archer:10", "thornweaver", 2, "gyro:6"],
  ["archer:8+sentinel:6", "oracle", 2, "rifleman:12+flamer:4+surgeon:2"],
  ["rifleman:12+rocketeer:3", "sniper", 2, "archer:8+sentinel:4+stormcaller:2"],
  ["rifleman:12+rocketeer:3", "sniper", 2, "archer:8+sentinel:4+thornweaver:2"],
  ["rifleman:14", "surgeon", 2, "archer:12+sentinel:4"],
];
function casterOne(armyA, armyB, energy, rep) {
  S.reseed(rep + 1);
  const g = setup(armyA, armyB);
  for (const pi of [0, 1]) S.research(g, pi, ["blightbloom", "graspingRoots", "heartwoodSap", "wispLanterns", "bloomsong"].filter((k) => L.UP[k]));
  const cy = (g.W / 2) * T, cx = (g.W / 2) * T, gap = 18 * T;
  const a = S.place(g, 0, armyA, cx - gap / 2, cy, 1, { energy }), b = S.place(g, 1, armyB, cx + gap / 2, cy, -1, { energy });
  const sides = [a, b];
  return S.fight(g, sides, { secs: 150, tick: (t) => { if (t % 90 === 0) S.amoveBoth(g, sides); if (t % 15 === 3) { S.abilities(g, 0); S.abilities(g, 1); } } });
}
function caster() {
  out(`Casters in a real army. A = front line + casters, A' = front line + the casters' value in more front line (split evenly),`);
  out(`against the same enemy B. Score + = A side wins. ups ${UPS}, ${REPS} reps. "full" = full energy (dev/duel.js), "start" = as trained.`);
  out("front + casters".padEnd(44) + "enemy".padEnd(36) + "  full  start   A'(no casters)");
  for (const [front, ck, n, enemy] of CASTER_CASES) {
    const A = S.parseArmy(front + "+" + ck + ":" + n), B = S.parseArmy(enemy);
    // A' : the front line plus the casters' value spread over its kinds
    const F = S.parseArmy(front), extra = S.unitCost(ck) * n, per = extra / F.length;
    const A2 = F.map(([k, c]) => [k, c + Math.round(per / S.unitCost(k))]);
    const vB = S.armyValue(B), vA = S.armyValue(A);
    const run = (army, en) => { const rs = []; for (let r = 0; r < REPS; r++) rs.push(casterOne(army, B, en, r)); return avg(rs.map((x) => x.score)); };
    out(`${(S.fmtArmy(A) + ` [${vA}]`).padEnd(44)}${(S.fmtArmy(B) + ` [${vB}]`).padEnd(36)}${S.pct(run(A, "max")).padStart(6)}${S.pct(run(A, "start")).padStart(7)}${S.pct(run(A2, "start")).padStart(9)}  [${S.armyValue(A2)}]`);
  }
}


// ============================================================================================== compositions
// A small matrix of mixed armies, Concord rows against Court columns, at equal value (--budget, default here 1500; a
// row with every count fixed sets the value for its column armies instead),
// both sides attack-moving with the obvious spells (as dev/duel.js). Pairs given on the command line (A/B) run
// one by one instead.
const COMP_C = ["rifleman", "rifleman:12+rocketeer", "rifleman:12+flamer:6+surgeon:2", "rifleman:12+walker", "rifleman:13+ironclad:2",
  "rifleman:16+mortar:2", "walker:4+ironclad:2", "walker:3+ironclad:2+mortar:1", "rifleman:10+gyro", "rifleman:10+ironclad:1+walker:2+rocketeer:2"];
const COMP_F = ["archer", "archer:12+sentinel", "archer:10+sentinel:6+stormcaller", "archer:8+sentinel:5+thornweaver:2", "archer:10+spitter",
  "archer:10+boar", "boar:4+spitter", "wolf:12+boar:3+spitter", "archer:8+behemoth", "spitter:6+swarm"];
function comp() {
  const budget = Number(flags.budget || 1500);
  const one = (A, B) => { const rs = []; for (let r = 0; r < REPS; r++) rs.push(kiteOne(A, B, false, r)); return avg(rs.map((x) => x.score)); };
  if (pos.slice(2).length) {
    out(`Mixed armies, equal value ${budget}, ups ${UPS}, ${REPS} reps. + = A wins.`);
    for (const p of pos.slice(2)) { const [A, B] = armiesFor(p, budget); out(`${(S.fmtArmy(A) + " v " + S.fmtArmy(B)).padEnd(60)}${S.pct(one(A, B))}`); }
    return;
  }
  out(`Composition matrix: Concord rows v Court columns, equal value ${budget}, ups ${UPS}${flags.bloom ? ", Court on its Bloom" : ""}, ${REPS} reps. + = the Concord row wins.`);
  const cols = COMP_F.map((f, j) => "F" + j);
  out("".padEnd(6) + cols.map((c) => c.padStart(6)).join("") + "   avg");
  const res = [];
  for (let i = 0; i < COMP_C.length; i++) {
    const row = [];
    for (let j = 0; j < COMP_F.length; j++) { const [A, B] = armiesFor(COMP_C[i] + "/" + COMP_F[j], budget); row.push(one(A, B)); }
    res.push(row);
    out(("C" + i).padEnd(6) + row.map((v) => S.pct(v).padStart(6)).join("") + S.pct(avg(row)).padStart(6));
  }
  out("avg".padEnd(6) + COMP_F.map((_, j) => S.pct(avg(res.map((r) => r[j]))).padStart(6)).join(""));
  COMP_C.forEach((c, i) => out(`  C${i}: ${S.fmtArmy(armiesFor(c + "/archer", budget)[0])}`));
  COMP_F.forEach((f, j) => out(`  F${j}: ${S.fmtArmy(armiesFor("rifleman/" + f, budget)[1])}`));
}

if (mode === "kite") kite();
else if (mode === "comp") comp();
else if (mode === "chase") chase();
else if (mode === "harass") harass();
else if (mode === "choke") terrainMode(["open", "choke"]);
else if (mode === "defend") terrainMode(["open"]);
else if (mode === "ramp") terrainMode(["open", "ramp", "ramp+spot"]);
else if (mode === "splash") splash();
else if (mode === "caster") caster();
else out("modes: kite | chase | harass | choke | ramp | splash | caster   (see the comment at the top of dev/scen.js)");
