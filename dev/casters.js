// Court caster checks: the Stormcaller's storms (pulses, never stacking) and the Lumen Oracle's Thornwall force field
// (blocks ground units, pushes out whoever stands there, broken by massive units, ignored by aircraft, walked round).
// Small scripted scenes on a flat field, each printed with its numbers and PASS / FAIL.
//   node dev/casters.js [dir] [names...]        names: storm, stack, stagger, walkout, walkin, block, walkround, path,
//                                               pushout, massive, air, ground, aicast, snap, dragonfly, inferno,
//                                               aiinferno (default: all)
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

// ------------------------------------------------------------------------------------------------ Thornwall
const TW = U.oracle.thornwall;
function raise(g, x, y, pidx = 0) {
  // an Oracle a few tiles off raises a Thornwall at (x, y) tiles; returns the field (or null) a tick after the cast
  const o = spawn(g, "oracle", pidx, x - 5, y - 4);
  cmd(g, pidx, { c: "thornwall", ids: [o.id], x: x * T, y: y * T });
  for (let i = 0; i < 3 && !g.fields.length; i++) g.step();
  return g.fields[g.fields.length - 1] || null;
}
function inside(g, us) {
  // the deepest any of us stands inside a field (px past the edge of body and field), 0 when none does
  let worst = 0;
  for (const f of g.fields) for (const u of us) if (!u.dead && !u.air && !u.data.massive) worst = Math.max(worst, f.r + u.r - Math.hypot(u.x - f.x, u.y - f.y));
  return worst;
}
if (U.oracle.thornwall && U.oracle.thornwall.radius) {
  SCENES.block = () => {
    // a wall of rock from edge to edge with one gap 3 tiles wide (tiles 29-31 at x 28-33); a Thornwall in the gap; 8
    // Riflemen west of it are sent east through it: none may cross while it stands, all must once it withers
    const H = 64, walls = [[28, 1, 6, 28], [28, 32, 6, H - 33]];
    const g = arena(walls);
    const f = raise(g, 31, 30.5, 0);
    const rs = block(g, "rifleman", 1, 22, 30.5, 8);
    cmd(g, 1, { c: "move", ids: rs.map((u) => u.id), x: 40 * T, y: 30.5 * T });
    let crossed = 0, deep = 0, t = 0;
    const life = f ? f.t : 0;
    for (; t < (life - 0.3) * TICK; t++) { g.step(); deep = Math.max(deep, inside(g, rs)); }
    crossed = rs.filter((u) => u.x > f.x).length;
    const nearBy = rs.filter((u) => Math.hypot(u.x - f.x, u.y - f.y) < f.r + 3 * T).length;
    run(g, 12);
    const through = rs.filter((u) => u.x > 34 * T).length;
    check("block", !!f && crossed === 0 && deep <= 1 && through === rs.length,
          `gap 3 tiles, field r ${TW.radius} for ${TW.duration}s: crossed while it stood ${crossed}/8 (waiting at it ${nearBy}), deepest in it ${deep.toFixed(1)} px; through once it withered ${through}/8`);
  };
  SCENES.walkround = () => {
    // open ground: 8 Riflemen walk east straight at a standing field; they must go round, not through, and arrive
    // about as soon as without it
    const go = (withField) => {
      const g = arena();
      const f = withField ? raise(g, 32, 30, 0) : null;
      const rs = block(g, "rifleman", 1, 24, 30, 8);
      cmd(g, 1, { c: "move", ids: rs.map((u) => u.id), x: 41 * T, y: 30 * T });
      let deep = 0, t = 0;
      for (; t < 20 * TICK; t++) { g.step(); deep = Math.max(deep, inside(g, rs)); if (rs.every((u) => Math.hypot(u.x - 41 * T, u.y - 30 * T) < 2.5 * T)) break; }
      return { t: t / TICK, deep, f };
    };
    const a = go(false), b = go(true);
    check("walkround", !!b.f && b.deep <= 1 && b.t < a.t + 3,
          `8 Riflemen walking 17 tiles through where a field stands: there in ${b.t.toFixed(1)}s (no field ${a.t.toFixed(1)}s), deepest in it ${b.deep.toFixed(1)} px`);
  };
  SCENES.path = () => {
    // one Rifleman sent to a spot right behind a field: its path goes round, and it never steps in
    const g = arena();
    const f = raise(g, 32, 30, 0);
    const r = spawn(g, "rifleman", 1, 26, 30);
    cmd(g, 1, { c: "move", ids: [r.id], x: 36 * T, y: 30 * T });
    let deep = 0, t = 0, walked = 0, px = r.x, py = r.y;
    for (; t < 12 * TICK; t++) { g.step(); deep = Math.max(deep, inside(g, [r])); walked += Math.hypot(r.x - px, r.y - py); px = r.x; py = r.y; if (Math.hypot(r.x - 36 * T, r.y - 30 * T) < 6) break; }
    const there = Math.hypot(r.x - 36 * T, r.y - 30 * T) < 6;
    check("path", !!f && there && deep <= 1 && t / TICK < f.d,
          `to a spot behind it: there in ${(t / TICK).toFixed(1)}s ${there ? "" : "(NOT there) "}walking ${(walked / T).toFixed(1)} tiles (straight: 10), deepest in it ${deep.toFixed(1)} px`);
  };
  SCENES.pushout = () => {
    // Riflemen (enemies) and Archers (ours) standing where it rises are all put out, each on its own side
    const g = arena();
    const us = [];
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * 6.283, d = 0.3 + (i % 3) * 0.45;
      us.push(spawn(g, i % 2 ? "rifleman" : "archer", i % 2, 32 + Math.cos(a) * d, 30 + Math.sin(a) * d));
    }
    const before = us.map((u) => [u.x - 32 * T, u.y - 30 * T]);
    const f = raise(g, 32, 30, 0);
    // they are shoved out over a third of a second (the knock-back's slide, knock_step), never a jump
    let step = 0, pv = us.map((u) => [u.x, u.y]);
    for (let t = 0; t < 12; t++) { g.step(); us.forEach((u, i) => { step = Math.max(step, Math.hypot(u.x - pv[i][0], u.y - pv[i][1])); pv[i] = [u.x, u.y]; }); }
    const deep = inside(g, us);
    let same = 0;
    us.forEach((u, i) => { const [bx, by] = before[i]; if ((u.x - f.x) * bx + (u.y - f.y) * by > 0) same++; });
    run(g, 1);
    check("pushout", !!f && deep <= 0.01 && same === us.length && inside(g, us) <= 1 && step <= 14,
          `12 units (6 ours, 6 enemies) where it rose: all out in 0.4 s (deepest ${deep.toFixed(1)} px), sliding (biggest step a tick ${step.toFixed(1)} px), ${same}/12 on their own side; no "Can't raise"`);
  };
  SCENES.massive = () => {
    // a Behemoth, a Landship and a landed Dragon walk into an enemy field and break it; an airborne Dragon flies over
    const one = (k, land) => {
      const g = arena();
      const f = raise(g, 32, 30, 1);
      const u = spawn(g, k, 0, 32 - TW.radius - U[k].radius - 1.5, 30);       // a tile and a half short of it
      if (land) { u.bs = g.boss_new_state(u); g.boss_set_mode(u, "ground"); }
      cmd(g, 0, { c: "move", ids: [u.id], x: 38 * T, y: 30 * T });
      let t = 0;
      for (; t < 7 * TICK && g.fields.length; t++) g.step();
      return { broke: g.events.some((ev) => ev[0] === "fieldbreak"), t: t / TICK, x: u.x / T };
    };
    const b = one("behemoth"), l = one("landship"), d = one("dragon", true), a = one("dragon", false);
    check("massive", b.broke && l.broke && d.broke && !a.broke,
          `trampled by: Behemoth ${b.broke ? "yes" : "NO"} (${b.t.toFixed(1)}s), Landship ${l.broke ? "yes" : "NO"} (${l.t.toFixed(1)}s), landed Dragon ${d.broke ? "yes" : "NO"} (${d.t.toFixed(1)}s); a flying Dragon ${a.broke ? "BROKE it" : "flew over"}`);
  };
  SCENES.air = () => {
    // a Gyrocopter and a Roc fly straight across the field's middle; it stays up
    const g = arena();
    const f = raise(g, 32, 30, 0);
    const gy = spawn(g, "gyro", 1, 26, 30), roc = spawn(g, "roc", 0, 26, 31);
    cmd(g, 1, { c: "move", ids: [gy.id], x: 38 * T, y: 30 * T });
    cmd(g, 0, { c: "move", ids: [roc.id], x: 38 * T, y: 31 * T });
    let minD = 1e9;
    for (let t = 0; t < 6 * TICK; t++) { g.step(); minD = Math.min(minD, Math.hypot(gy.x - f.x, gy.y - f.y)); }
    check("air", g.fields.length === 1 && gy.x > 37 * T && roc.x > 37 * T,
          `Gyrocopter and Roc across its middle: closest ${(minD / T).toFixed(2)} tiles from the centre, both over (x ${(gy.x / T).toFixed(1)}, ${(roc.x / T).toFixed(1)}), field ${g.fields.length ? "still up" : "GONE"}`);
  };
  SCENES.ground = () => {
    // where it may be raised: over rock with only a sliver of open ground it can't; half on rock, half open it can,
    // and nobody ends up inside the rock
    const g1 = arena([[30, 28, 5, 5]]);           // rock round (32, 30) up to 1.5 tiles: under a 1.6-tile field almost all rock
    const f1 = raise(g1, 32.5, 30.5, 0);
    const g2 = arena([[32, 20, 10, 20]]);         // rock east of x = 32: the field half on it
    const r = spawn(g2, "rifleman", 1, 31.4, 30);
    const f2 = raise(g2, 32, 30, 0);
    for (let t = 0; t < 12; t++) g2.step();          // (shoved out over a third of a second)
    check("ground", !f1 && !!f2 && g2.pos_free(r.x, r.y) && inside(g2, [r]) <= 0.01,
          `on rock: ${f1 ? "RAISED" : "refused"}; half on rock: ${f2 ? "raised" : "REFUSED"}, the Rifleman standing there put at (${(r.x / T).toFixed(1)}, ${(r.y / T).toFixed(1)}) on open ground`);
  };
  SCENES.aicast = () => {
    // the Court AI's own cast code (CourtAI.casts) on a line of Archers with two Oracles and two Stormcallers:
    // (1) 10 Clockwork Spiders charge it: a Thornwall goes up in their way, catching none of ours inside it, and the
    // storms never fall twice on one spot at once; (2) the army falls back with Riflemen chasing: a Thornwall goes up
    // behind it; (3) a Behemoth among the chasers: no Thornwall in front of it
    const play = (foeKind, n, retreat, extra) => {
      const g = arena();
      const ai = new SIM.CourtAI(g, 0, "hard"); ai.tac_init();
      const ours = [...block(g, "archer", 0, 30, 30, 8, 0.8), spawn(g, "oracle", 0, 28.5, 29), spawn(g, "oracle", 0, 28.5, 31),
                    spawn(g, "stormcaller", 0, 28, 28), spawn(g, "stormcaller", 0, 28, 32)];
      const fx = retreat ? 35 : 40;                  // chasers start close behind a retreat
      const foes = block(g, foeKind, 1, fx, 30, n, 0.8);
      // (the extra one already on the chase, facing west: a unit is put down facing anywhere, and a Behemoth, which
      // turns at its own rate, data turn, stood turning for up to 1.3 s and fell behind the chase it is meant to lead)
      if (extra) { const x = spawn(g, extra, 1, fx + 1, 30); x.face = Math.PI; foes.push(x); }
      cmd(g, 1, { c: "amove", ids: foes.map((u) => u.id), x: 20 * T, y: 30 * T });
      if (retreat) { cmd(g, 0, { c: "move", ids: ours.map((u) => u.id), x: 12 * T, y: 30 * T }); ai.retreat_t = g.tick; }
      const home = { x: 10 * T, y: 30 * T };
      let walls = 0, caught = 0, before = 0, stacked = 0, storms = 0;
      const oh = g.handle_cmd.bind(g);
      g.handle_cmd = (pi, m) => {
        if (pi === 0 && m.c === "thornwall") {
          walls++;
          const r = U.oracle.thornwall.radius * T;
          caught += ours.filter((u) => !u.dead && Math.hypot(u.x - m.x, u.y - m.y) < r + u.r).length;
          before += foes.filter((e) => !e.dead && (e.x - m.x) * -1 > 0).length;     // foes already past its middle (west of it)
        }
        if (pi === 0 && m.c === "lightning") { storms++; if (g.storm_over(0, m.x, m.y)) stacked++; }
        return oh(pi, m);
      };
      for (let t = 0; t < 10 * TICK; t++) {
        if (t % 6 === 0) { ai.tok = 3; ai.casts(ours.filter((u) => !u.dead), [...g.ents.values()].filter((e) => e.owner === 1 && !e.dead), home); }
        if (retreat && t % 30 === 0) ai.retreat_t = g.tick;
        g.step();
      }
      return { walls, caught, before, stacked, storms, raised: g.fields.length + 0 };
    };
    const a = play("spider", 10, false), b = play("rifleman", 8, true), c = play("rifleman", 2, true, "behemoth");
    check("aicast", a.walls >= 1 && a.caught === 0 && a.stacked === 0 && b.walls >= 1 && c.walls === 0,
          `Spider charge: ${a.walls} Thornwall(s), ours caught ${a.caught}, ${a.storms} storms, ${a.stacked} on a storm; retreat from Riflemen: ${b.walls} Thornwall(s), caught ${b.caught}; a Behemoth leading: ${c.walls}`);
  };
  SCENES.snap = () => {
    // the page's copy: snapshot.fd only when the list changes (and every 2 s while any stand)
    const g = arena();
    let sent = 0, bytes = 0, n = 0;
    const take = () => { const s = g.snapshot(); n++; if (s.fd) { sent++; bytes += JSON.stringify(s.fd).length; } };
    raise(g, 32, 30, 0); take();
    for (let t = 0; t < (TW.duration + 1) * TICK; t++) { g.step(); take(); }
    check("snap", sent >= 2 && sent <= TW.duration / 2 + 3 && g.fields.length === 0,
          `one field over ${TW.duration + 1}s of snapshots: fd sent in ${sent} of ${n}, ${bytes} bytes in all`);
  };
}

// ------------------------------------------------------------------------------------------------ the Dragon
{
  const INF = U.dragon.inferno;
  const dragon = (g, pidx, tx, ty) => { const d = spawn(g, "dragon", pidx, tx, ty); d.face = 0; d.tface = 0; return d; };
  SCENES.dragonfly = () => {
    // the Dragon in the air flies like the other big aircraft: no run-up, no coasting past where it is sent, and it
    // stands still the tick it is told to stop (it used to fly with momentum: a run-up of 2 s and a glide past the goal)
    const g = arena(), d = dragon(g, 0, 20, 30), sp = g.stat_speed(d);
    cmd(g, 0, { c: "move", ids: [d.id], x: 40 * T, y: 30 * T });
    const x0 = d.x; run(g, 1); const first = (d.x - x0) / sp;            // share of a second's full-speed flight made in the first second
    let past = 0; run(g, 8, () => { past = Math.max(past, d.x - 40 * T); });
    const off = Math.hypot(d.x - 40 * T, d.y - 30 * T);
    cmd(g, 0, { c: "move", ids: [d.id], x: 10 * T, y: 30 * T }); run(g, 1);
    cmd(g, 0, { c: "stop", ids: [d.id] }); const sx = d.x, sy = d.y; run(g, 2);
    const drift = Math.hypot(d.x - sx, d.y - sy);
    check("dragonfly", first > 0.9 && past <= 2 && off <= 0.6 * T && drift <= 0.5,
          `first second ${Math.round(first * 100)}% of full speed, ${(past / T).toFixed(2)} tiles past the goal, stopped ${(off / T).toFixed(2)} tiles from it; after Stop it moved ${(drift / T).toFixed(2)} tiles`);
  };
  // the fire's own damage: hp lost inside update_clouds only (no one else is armed here or the fight is held off)
  const burnOnly = (g) => { const lost = new Map(), oc = g.update_clouds.bind(g);
    g.update_clouds = () => { const hp = new Map(); for (const e of g.ents.values()) hp.set(e.id, e.hp); oc();
      for (const e of g.ents.values()) { const h = hp.get(e.id); if (h != null && e.hp < h) lost.set(e.id, (lost.get(e.id) || 0) + h - e.hp); } };
    return lost; };
  SCENES.inferno = () => {
    // Inferno Sweep burns every ground unit in its line, the Dragon's own side's as hard as the enemy's: not aircraft,
    // not buildings, not the Dragon that breathed it (landed in its own fire), and a unit where two patches overlap
    // burns once a pulse
    const g = arena(), d = dragon(g, 0, 18, 30);             // (the line: 8 tiles, 18 to 26)
    const own = block(g, "sentinel", 0, 23, 30, 2, 0.6), foe = block(g, "sentinel", 1, 25.5, 30, 2, 0.6);
    const roc = spawn(g, "roc", 0, 24, 30), bld = g.place_building("watcher", 0, 20, 29, true);
    for (const e of [...own, ...foe, roc, bld]) { e.hp = e.maxhp = 5000; }
    cmd(g, 0, { c: "hold", ids: [...own, roc].map((u) => u.id) }); cmd(g, 1, { c: "hold", ids: foe.map((u) => u.id) });
    for (const e of [...own, ...foe, roc]) e.data = Object.assign({}, e.data, { dmg: 0 });       // (no one shoots: only the fire hurts)
    d.data = Object.assign({}, d.data, { dmg: 0 }); g.boss_weapons = () => {};          // (nor the Dragon, landed or not)
    const lost = burnOnly(g);
    cmd(g, 0, { c: "inferno", ids: [d.id], x: 34 * T, y: 30 * T });
    let landed = false;
    run(g, 2.5, (i) => { if (!landed && !d.bs.sweep && i > 5) { landed = true; cmd(g, 0, { c: "move", ids: [d.id], x: 21.5 * T, y: 30 * T }); } });
    cmd(g, 0, { c: "flight", ids: [d.id] }); run(g, INF.duration);
    const o = own.map((u) => lost.get(u.id) || 0), f = foe.map((u) => lost.get(u.id) || 0);
    const one = INF.dps * 0.5;                          // a pulse's burn before armour
    const pulses = Math.max(...f) / (one * g.armor_mult(foe[0], INF.ap ?? "none", null));
    check("inferno", Math.min(...o) > 0 && Math.abs(sum(o) - sum(f)) <= 0.05 * sum(f) && !(lost.get(roc.id) > 0) && !(lost.get(bld.id) > 0)
          && !(lost.get(d.id) > 0) && pulses <= INF.duration * 2 + 1,
          `own Thornspears lost ${fmt(o)}, enemy ${fmt(f)}; own Roc ${Math.round(lost.get(roc.id) || 0)}, own Quillspire ${Math.round(lost.get(bld.id) || 0)}, the Dragon (landed in it: ${d.bs.mode}) ${Math.round(lost.get(d.id) || 0)}; most burnt: ${pulses.toFixed(1)} pulses in ${INF.duration}s (patches overlap, ${INF.duration * 2} pulses at most)`);
  };
  // (and a computer player whose army is burnt by its own side's or an ally's fire next to an enemy long-range gun it
  // cannot reach does not take the fire for shelling from that gun (AI.outranged), while a wound from the enemy there
  // is taken so: the burn is a wound whose last_by is not hostile, as a pulse of update_clouds gives)
  const SC0 = SCENES.inferno;
  SCENES.inferno = () => {
    SC0();
    const g = arena(), ai = new SIM.CourtAI(g, 0, "hard"); ai.tac_init();
    const ours = block(g, "sentinel", 0, 24, 30, 4, 0.7), gun = spawn(g, "sniper", 1, 33, 30);
    ai.foes = [gun];
    const look = () => ai.outranged(ours, () => false, 20 * T, 30 * T, false, ours);
    look(); for (const u of ours) g.damage(u, INF.dps * 0.5, 0, INF.ap ?? "none"); look(); look();
    const burnt = ai.sh_seen, hp = Math.round(sum(ours.map((u) => u.maxhp - u.hp)));
    g.damage(ours[0], 10, 1, "none"); look();
    check("inferno", burnt == null && ai.sh_seen != null,
          `burnt ${hp} hp in all beside an enemy Marksman 9 tiles off: taken for shelling ${burnt ? "yes" : "no"}; one wound from the enemy: ${ai.sh_seen ? "yes" : "no"}`);
  };
  SCENES.aiinferno = () => {
    // the Court AI's Dragon: with its own army between it and the enemy it does not sweep through its own; with the
    // line clear it does, and none of ours is burnt
    const play = (ownInLine) => {
      const g = arena(), d = dragon(g, 0, 20, 30);
      const ai = new SIM.CourtAI(g, 0, "hard"); ai.tac_init(); ai.foes = [];
      const foes = block(g, "rifleman", 1, 27, 30, 9, 0.7);
      const ours = ownInLine ? block(g, "sentinel", 0, 24.5, 30, 6, 0.7) : block(g, "sentinel", 0, 24.5, 24, 6, 0.7);
      for (const e of [...foes, ...ours]) e.data = Object.assign({}, e.data, { dmg: 0 });
      cmd(g, 0, { c: "hold", ids: ours.map((u) => u.id) }); cmd(g, 1, { c: "hold", ids: foes.map((u) => u.id) });
      const lost = burnOnly(g);
      let casts = 0; const oh = g.handle_cmd.bind(g); g.handle_cmd = (pi, m) => { if (pi === 0 && m.c === "inferno") casts++; return oh(pi, m); };
      for (let t = 0; t < 6 * TICK; t++) { if (t % 10 === 0) { ai.foes = foes.filter((e) => !e.dead); ai.boss_abilities(d); } g.step(); }
      return { casts, ours: sum(ours.map((u) => lost.get(u.id) || 0)), foes: sum(foes.map((u) => lost.get(u.id) || 0)) };
    };
    const a = play(true), b = play(false);
    check("aiinferno", a.casts === 0 && b.casts >= 1 && b.ours === 0 && b.foes > 0,
          `own Thornspears in the line: ${a.casts} sweep(s), ours burnt ${Math.round(a.ours)}; line clear: ${b.casts} sweep(s), enemy burnt ${Math.round(b.foes)}, ours ${Math.round(b.ours)}`);
  };
}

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
