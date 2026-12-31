// Attack-cycle checks: every kind with a wind-up (data pre) pays the whole of it before each blow or shot, also after a
// wind-up was broken off, and breaking one off never brings the next blow sooner than the cooldown allows; and a unit
// stands still from the start of its wind-up to the end of its recovery (data post).
// For each kind: attack a dummy, break the wind-up off at 25 / 50 / 90 % of it (a move order, a stop, the target
// stepping out of reach), attack again, and measure the ticks from the new wind event to the shot or blow.
//   node dev/windup.js [dir] [kinds...]          prints a row per kind and case, PASS / FAIL, and a summary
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
const D = GAME_DATA, U = D.units, T = D.tile, TICK = 30, DT = 1 / TICK;

function arena() {
  // an open flat map, two players (Court 0, Concord 1), nobody's base, nothing ends the game (as dev/casters.js)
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
  g.bloom_tiles.clear();
  g.fit_dirty = true;
  g.update_bloom = () => {};
  g.check_end = () => {};
  g.detected_by = () => true;
  for (const p of g.players) { p.coal = 0; p.aether = 0; p.cap = 200; }
  g.update_vision();
  return g;
}

// the kinds a player (or a mission) fields that attack with a wind-up
const kinds = Object.keys(U).filter((k) => (U[k].dmg ?? 0) > 0 && (U[k].pre ?? 0) > 0 && !U[k].fireOnMove && (!only.length || only.includes(k)));

function dummyFor(k) {
  // something the attacker can hit and that never fights back: a sturdy ground unit, or an aircraft for air-only kinds
  const d = U[k];
  // (the Roc winds up only against aircraft: at ground prey it dives, glide_attack, striking as it passes)
  return d.targets === "air" || d.hits === "air" || d.glide ? (d.glide ? "balloon" : "dreadnought") : "behemoth";
}

function scene(k, frac, how) {
  // returns { pre, gaps: [ticks from each wind event to its shot], early: first shot after the break-off came sooner
  // than the cooldown allows, moved: px the attacker moved in ticks it began and ended winding up or recovering, shots }
  const g = arena();
  const a = g.spawn_unit(k, 0, 20 * T, 20 * T), dk = dummyFor(k);
  const rng = (U[k].range ?? 1) * T;
  const t = g.spawn_unit(dk, 1, 20 * T + a.r + rng * 0.6 + 2 * T * 0 + (U[dk].radius ?? 0.5) * T, 20 * T);
  if (U[k].air) a.x -= 0;
  const keepAlive = () => { t.hp = t.maxhp; t.cd = 99; t.cd2 = 99; a.hp = a.maxhp; };
  if (U[k].energy) a.energy = U[k].energy.max;
  const pre = Math.round(U[k].pre * TICK), cd = Math.round(U[k].cd * TICK);
  const winds = [], shots = [];
  let unwinds = 0;          // the page is told of each wind-up called off (atk_off's "unwind")
  let moved = 0, broke = -1, broken = false, px = a.x, py = a.y;
  let ph0 = 0;
  const step = () => {
    ph0 = a.atk_ph;
    keepAlive();
    g.step();
    for (const ev of g.events) {
      if (ev[1] !== a.id) continue;
      if (ev[0] === "wind") winds.push(g.tick);
      else if (ev[0] === "unwind") unwinds++;
      else if (ev[0] === "shot" || ev[0] === "melee" || ev[0] === "bite") shots.push(g.tick);
    }
    g.events = [];             // (the snapshot clears them in a game)
    if (ph0 > 0 && a.atk_ph > 0 && !a.air) moved += Math.hypot(a.x - px, a.y - py);
    px = a.x; py = a.y;
  };
  // let it come to rest, then attack
  // (the dummy waits out of sight meanwhile: an idle attacker would take it on by itself)
  g.handle_cmd(1, { c: "hold", ids: [t.id] });
  const tx = t.x; t.x = 60 * T;
  for (let i = 0; i < 10; i++) step();
  t.x = tx; winds.length = 0; shots.length = 0;
  g.handle_cmd(0, { c: "attack", ids: [a.id], tid: t.id });
  for (let i = 0; i < 12 * TICK && !winds.length; i++) step();
  if (!winds.length) return { pre, err: "never wound up" };
  if (frac != null) {
    // break off at frac of the wind-up
    const at = winds[0] + Math.max(1, Math.round(frac * pre)) - 1;
    while (g.tick < at) step();
    if (shots.length) return { pre, err: `shot before the break-off (wind ${winds}, shots ${shots})` };
    if (how === "move") g.handle_cmd(0, { c: "move", ids: [a.id], x: a.x - 0.5 * T, y: a.y + 0.5 * T });
    else if (how === "stop") g.handle_cmd(0, { c: "stop", ids: [a.id] });
    else if (how === "leave") { t.x += rng + 3 * T; }        // the target is out of reach at once (a blink)
    broke = g.tick;
    step();
    if (how === "leave") { const ox = t.x - rng - 3 * T - a.x, oy = t.y - a.y; for (let i = 0; i < pre + 2; i++) step(); t.x = a.x + ox; t.y = a.y + oy; }   // (back beside it as it stood, wherever it closed in to)
    else for (let i = 0; i < 3; i++) step();
    broken = !shots.length && unwinds > 0;
    if (how !== "leave") g.handle_cmd(0, { c: "attack", ids: [a.id], tid: t.id });
  }
  for (let i = 0; i < 8 * TICK && shots.length < 3; i++) step();
  // each shot pairs with the last wind event before it
  const gaps = shots.map((s) => { let w = -1; for (const x of winds) if (x <= s) w = x; return s - w; });
  const s1 = shots[0], s0 = winds[0];
  return { pre, cd, gaps, winds: winds.length, shots, broke, broken, moved, early: s1 != null && broke >= 0 && s1 - s0 < cd - 1 && s1 - broke < pre };
}

let fails = 0, rows = 0;
const out = [];
for (const k of kinds) {
  const cases = [[null, "none"]];
  for (const f of [0.25, 0.5, 0.9]) for (const how of ["move", "stop", "leave"]) cases.push([f, how]);
  for (const [f, how] of cases) {
    const r = scene(k, f, how);
    rows++;
    let ok = !r.err && r.gaps.length > 0 && r.gaps.every((x) => x >= r.pre) && !r.early && r.moved < 1;
    if (f != null && !r.err) ok = ok && r.broken;
    if (!ok) fails++;
    if (!ok || only.length) out.push(`${ok ? "PASS" : "FAIL"}  ${k.padEnd(12)} ${(f == null ? "plain" : `${Math.round(f * 100)}% ${how}`).padEnd(10)} pre ${r.pre}t  ` +
      (r.err ? r.err : `wind→shot ${r.gaps.join(",")}t  winds ${r.winds}  moved ${r.moved.toFixed(1)}px${f != null && !r.broken ? "  NOT BROKEN" : ""}${r.early ? "  EARLY" : ""}`));
  }
}
// the Behemoth's Stomp: it stands from the order to the end of its settling, the knock lands data stomp.delay s after
// the order, and the thrown units slide (no tick's step over KNOCK_MAX px), end apart from walls, and heavy ones stay
if (!only.length || only.includes("stomp")) {
  const KNOCK_MAX = 14;
  const g = arena(), sp = U.behemoth.stomp;
  const b = g.spawn_unit("behemoth", 0, 30 * T, 30 * T);
  // a wall of blocked tiles just behind some of the victims: they must stop at it, not inside it
  const N = g.terrain.length, W = Math.round(Math.sqrt(N));
  for (let y = 26; y < 35; y++) { const i = y * W + 34; g.block[i] = 1; g.base_block[i] = 1; }
  g.fit_dirty = true;
  const vs = [["wolf", 31.6, 30], ["rifleman", 28.4, 30.4], ["archer", 30, 31.8], ["spider", 32.6, 31], ["ironclad", 30.2, 27.6]].map(([k, x, y]) => g.spawn_unit(k, 1, x * T, y * T));
  for (const v of vs) { v.cd = 99; }
  g.handle_cmd(1, { c: "hold", ids: vs.map((v) => v.id) });
  g.step(); g.events = [];
  const b0 = [b.x, b.y], p0 = vs.map((v) => [v.x, v.y]);
  g.handle_cmd(0, { c: "stomp", ids: [b.id] });
  g.handle_cmd(0, { c: "move", ids: [b.id], x: 40 * T, y: 30 * T });     // a move order given at once waits for the Stomp
  let cast = -1, land = -1, free = -1, maxStep = 0, bmove = 0;
  const pv = vs.map((v) => [v.x, v.y]);
  for (let i = 0; i < 3 * TICK; i++) {
    for (const v of vs) { v.cd = 99; v.hp = v.maxhp; }
    const bx = b.x, by = b.y;
    g.step();
    for (const ev of g.events) { if (ev[0] === "cast" && ev[1] === b.id) cast = g.tick; if (ev[0] === "stomp") land = g.tick; }
    g.events = [];
    if (free < 0 && land > 0 && Math.hypot(b.x - bx, b.y - by) > 0.01) free = g.tick;
    if (free < 0) bmove += Math.hypot(b.x - bx, b.y - by);
    vs.forEach((v, j) => { maxStep = Math.max(maxStep, Math.hypot(v.x - pv[j][0], v.y - pv[j][1])); pv[j] = [v.x, v.y]; });
  }
  const moved = vs.map((v, j) => Math.hypot(v.x - p0[j][0], v.y - p0[j][1]));
  const inside = vs.filter((v) => !g.pos_free(v.x, v.y)).length;
  const heavy = vs.findIndex((v) => (v.data.tags ?? []).includes("heavy"));
  const want = Math.round(sp.delay * TICK), wpost = Math.round(sp.post * TICK);
  const ok = cast >= 0 && land - cast === want && free - land >= wpost && bmove < 1 && maxStep <= KNOCK_MAX && inside === 0 && moved[heavy] < 1 && moved.filter((m, j) => j !== heavy).every((m) => m > 0.8 * T);
  rows++; if (!ok) fails++;
  out.push(`${ok ? "PASS" : "FAIL"}  stomp        cast→knock ${land - cast}t (want ${want})  walks again ${free - land}t after (≥ ${wpost})  moved meanwhile ${bmove.toFixed(1)}px  ` +
    `victims thrown ${moved.map((m) => (m / T).toFixed(2)).join(" ")} tiles (the ironclad heavy)  biggest step a tick ${maxStep.toFixed(1)}px (≤ ${KNOCK_MAX})  inside something ${inside}`);
}
// a striker that arrives walking settles first (data settle): it stops, stands settle seconds, and only then winds up
// (the wind event) for its whole pre; it does not move from the stop to the blow
for (const k of Object.keys(U).filter((k) => U[k].settle && (!only.length || only.includes(k) || only.includes("settle")))) {
  const g = arena();
  const a = g.spawn_unit(k, 0, 20 * T, 20 * T), t = g.spawn_unit(dummyFor(k), 1, 27 * T, 20 * T);
  g.handle_cmd(1, { c: "hold", ids: [t.id] });
  g.handle_cmd(0, { c: "attack", ids: [a.id], tid: t.id });
  let stop = -1, wind = -1, blow = -1, drift = 0, px = a.x, py = a.y;
  for (let i = 0; i < 10 * TICK && blow < 0; i++) {
    t.hp = t.maxhp; t.cd = 99;
    g.step();
    const mv = Math.hypot(a.x - px, a.y - py); px = a.x; py = a.y;
    if (wind < 0 && mv > 0.01) stop = -1; else if (stop < 0 && mv <= 0.01) stop = g.tick;
    if (stop >= 0 && wind >= 0) drift += mv;
    for (const ev of g.events) if (ev[1] === a.id) { if (ev[0] === "wind" && wind < 0) wind = g.tick; else if ((ev[0] === "melee" || ev[0] === "shot") && wind >= 0) blow = g.tick; }
    g.events = [];
  }
  const st = Math.round(U[k].settle * TICK), pre = Math.round(U[k].pre * TICK);
  const ok = stop >= 0 && wind - stop >= st - 1 && blow - wind === pre && drift < 1;
  rows++; if (!ok) fails++;
  out.push(`${ok ? "PASS" : "FAIL"}  ${k.padEnd(12)} settle     stops ${stop}, winds up ${wind - stop}t later (settle ${st}t), blow ${blow - wind}t after (pre ${pre}t), moved meanwhile ${drift.toFixed(1)}px`);
}
// Patient Hunter's long shot: with her empowered arrow nocked an Archer looses it from data empower.range tiles past her
// normal reach, on her own (idle, on Hold) and on an attack order; her normal arrows keep the normal reach, and she never
// walks back and forth over the gap. Four cases against a dummy standing between the two reaches:
//   attack    the long shot from where she stands, then she closes in and the next arrows fly at the normal reach;
//             her distance to the dummy never grows (no dithering)
//   idle      the same on her own (an idle unit takes on what it sees, walking up to it, as today)
//   hold      on Hold Position: the long shot, then she stands, and the next one flies when her arrow is nocked again
//   noresearch without the research her first arrow flies from the normal reach
if (!only.length || only.includes("longshot")) {
  const em = U.archer.empower, norm = U.archer.range * T, far = (U.archer.range + (em.range ?? 0)) * T;
  for (const how of ["idle", "hold", "attack", "noresearch"]) {
    const g = arena();
    if (how !== "noresearch") g.players[0].ups.add(em.research);
    const a = g.spawn_unit("archer", 0, 20 * T, 20 * T);
    const t = g.spawn_unit("rifleman", 1, 20 * T, 20 * T);
    const gap = (norm + far) / 2;                       // edge to edge, between the two reaches
    t.x = 60 * T;
    g.handle_cmd(1, { c: "hold", ids: [t.id] });
    if (how === "hold") g.handle_cmd(0, { c: "hold", ids: [a.id] });
    for (let i = 0; i < 4 * TICK; i++) { t.cd = 99; g.step(); g.events = []; }      // her arrow comes ready meanwhile
    t.x = a.x + a.r + t.r + gap;
    if (how === "attack") g.handle_cmd(0, { c: "attack", ids: [a.id], tid: t.id });
    const shots = [];          // [tick, edge distance, damage dealt]
    let away = 0, last = g.edge_dist(a, t), walked = 0;
    const ax = a.x, ay = a.y;
    for (let i = 0; i < 6 * TICK; i++) {
      t.cd = 99; t.cd2 = 99;
      const hp = t.hp;
      g.step();
      for (const ev of g.events) if (ev[1] === a.id && ev[0] === "shot") shots.push([g.tick, g.edge_dist(a, t), hp - t.hp]);
      g.events = [];
      if (t.hp < t.maxhp * 0.3) t.hp = t.maxhp;
      const d = g.edge_dist(a, t);
      if (d > last + 0.5) away++;
      last = d;
      walked = Math.max(walked, Math.hypot(a.x - ax, a.y - ay));
    }
    const s0 = shots[0], base = U.archer.dmg / (1 + 0.1 * (U.rifleman.armor ?? 0));
    let ok, why;
    if (how === "noresearch") { ok = !!s0 && s0[1] <= norm + 1 && s0[2] < base * 1.05 && away === 0; why = `first shot at ${s0 ? (s0[1] / T).toFixed(2) + "t/" + s0[2].toFixed(1) : "-"}`; }
    else {
      ok = !!s0 && s0[1] > norm && s0[1] <= far + 1 && s0[2] > base * (em.mult - 0.05) && away === 0;
      if (how !== "hold") ok = ok && shots.length >= 3 && shots.slice(1).every((x) => x[1] <= norm + 1);
      else ok = ok && walked < 1 && shots.slice(1).every((x) => x[1] > norm && x[0] - s0[0] >= Math.round(em.idleCd * U.archer.cd * TICK));
      why = `shots at ${shots.map((x) => (x[1] / T).toFixed(2) + "t/" + x[2].toFixed(1)).join(" ")}  walked ${(walked / T).toFixed(2)} tiles  stepped back ${away}x`;
    }
    rows++; if (!ok) fails++;
    out.push(`${ok ? "PASS" : "FAIL"}  longshot     ${how.padEnd(10)} reach ${(norm / T).toFixed(2)} / long ${(far / T).toFixed(2)} tiles, dummy at ${(gap / T).toFixed(2)}  ${why}`);
  }
}
for (const l of out) console.log(l);
console.log(`${rows - fails} of ${rows} cases pass over ${kinds.length} kinds (${kinds.join(" ")})`);
process.exitCode = fails ? 1 : 0;
