// Scripted human-like plans for dev/r2_match.js (round-2 design review). Each plan plays a seat: the seat's own hard
// AI keeps its economy, production and (unless the script takes them) its army, while the script changes the build plan,
// timing and behaviour, and drives squads of its own (units tagged with the AI role "script", which the AI leaves
// alone). Everything goes through handle_cmd, the same commands as a player.
// The scripts know where the enemy halls are (a human would have scouted them by then).
"use strict";
const T = 32;
const sec = (g) => g.tick / 30;
function AIof(ctx, i) { const a = ctx.g.ai[i]; a.tac_init(); return a; }
function cmd(ctx, i, m) { ctx.g.handle_cmd(i, m); }
function own(ctx, i, f) { const out = []; for (const e of ctx.g.ents.values()) if (e.owner === i && !e.dead && !e.is_res && (!f || f(e))) out.push(e); return out; }
function foe(ctx, i) { const g = ctx.g; for (const p of g.players) if (p.idx !== i && !g.allied(p.idx, i) && p.alive) return p.idx; return null; }
function hallsOf(ctx, i) { return own(ctx, i, (e) => e.is_bld && e.data.townhall); }
function isW(e) { return (e.data.tags || []).includes("worker"); }
function armed(e) { return !e.is_bld && !isW(e) && ((e.data.dmg || 0) > 0 || e.data.lightning || (e.data.weapons || []).length); }
function val(e) { const c = e.data.cost || [0, 0]; return (c[0] + c[1]) / (!e.is_bld && e.data.pack ? e.data.pack : 1); }
function centroid(us) { return [us.reduce((s, u) => s + u.x, 0) / us.length, us.reduce((s, u) => s + u.y, 0) / us.length]; }
function claim(ctx, i, u) { AIof(ctx, i).role.set(u.id, { r: "script", t: ctx.g.tick }); }
function release(ctx, i, u) { AIof(ctx, i).role.delete(u.id); }
function canHit(g, a, b) { return g.can_engage(a, b); }
function note(ctx, i, k, v) { const n = ctx.st[i].notes; n[k] = (n[k] || 0) + v; }
function noteSet(ctx, i, k, v) { const n = ctx.st[i].notes; if (n[k] == null) n[k] = v; }
function home(ctx, i) { const h = hallsOf(ctx, i).filter((x) => x.done); return h[0] || hallsOf(ctx, i)[0]; }
function mapW(g) { return Math.round(Math.sqrt(g.terrain.length)); }

// the enemy mining line with the most workers: the half-way point between its hall and the resources by it
function lineTarget(ctx, i, avoid) {
  const g = ctx.g, f = foe(ctx, i);
  if (f == null) return null;
  const ws = own(ctx, f, isW);
  let best = null, bn = -1;
  for (const h of hallsOf(ctx, f)) {
    if (avoid && avoid.has(h.id)) continue;
    const n = ws.filter((w) => Math.hypot(w.x - h.x, w.y - h.y) < 12 * T).length;
    if (n > bn) { bn = n; best = h; }
  }
  if (!best) return null;
  let sx = 0, sy = 0, n = 0;
  for (const e of g.ents.values()) if (e.is_res && Math.hypot(e.x - best.x, e.y - best.y) < 12 * T) { sx += e.x; sy += e.y; n++; }
  let tx = best.x, ty = best.y;
  if (n) { tx = (best.x + sx / n) / 2; ty = (best.y + sy / n) / 2; }
  if (g.nearest_free) { const [fx, fy] = g.nearest_free(Math.floor(tx / T), Math.floor(ty / T)); tx = (fx + 0.5) * T; ty = (fy + 0.5) * T; }
  return { hall: best, x: tx, y: ty, workers: bn };
}

// a way-point off to the side of the straight line from a to b (raiders come round the flank, not through the army)
function flank(ctx, ax, ay, bx, by, side, air) {
  const g = ctx.g, W = mapW(g);
  const mx = (ax + bx) / 2, my = (ay + by) / 2, d = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / d, ny = (bx - ax) / d;
  let fx = mx + nx * side * 0.35 * d, fy = my + ny * side * 0.35 * d;
  fx = Math.max(3 * T, Math.min(W * T - 3 * T, fx)); fy = Math.max(3 * T, Math.min(W * T - 3 * T, fy));
  if (!air && g.nearest_free) { const [tx, ty] = g.nearest_free(Math.floor(fx / T), Math.floor(fy / T)); fx = (tx + 0.5) * T; fy = (ty + 0.5) * T; }
  return [fx, fy];
}

// threat around a point to the given units: armed enemy units and finished defensive buildings that can hit them
function danger(ctx, i, x, y, units, r = 9) {
  const g = ctx.g;
  let v = 0;
  for (const e of g.ents.values()) {
    if (e.owner < 0 || e.dead || e.is_res || e.owner === i || g.allied(e.owner, i)) continue;
    if (Math.hypot(e.x - x, e.y - y) > r * T) continue;
    if (e.is_bld) { if (e.done && (e.data.dmg || 0) > 0 && units.some((u) => canHit(g, e, u))) v += 250; continue; }
    if (!armed(e) || !units.some((u) => canHit(g, e, u))) continue;
    v += val(e) * e.hp / e.maxhp;
  }
  return v;
}

function huntWorkers(ctx, i, sq, c, r) {
  const g = ctx.g, f = foe(ctx, i);
  const ws = own(ctx, f, (e) => isW(e) && !e.hidden && Math.hypot(e.x - c[0], e.y - c[1]) < r * T && g.visible_to(i, e));
  if (!ws.length) return false;
  // split fire: each raider on the nearest worker to itself (a player spreads them so none is overkilled)
  const free = sq.filter((u) => { const o = u.order, tg = o && o.t === "attack" ? g.ents.get(o.id) : null; return !(tg && !tg.dead && isW(tg)); });
  for (const u of free) {
    let best = null, bd = 1e18;
    for (const w of ws) { if (!canHit(g, u, w)) continue; const d = Math.hypot(w.x - u.x, w.y - u.y); if (d < bd) { bd = d; best = w; } }
    if (best) cmd(ctx, i, { c: "attack", ids: [u.id], tid: best.id });
  }
  return true;
}

// A raiding squad: units of `kinds` made by the seat are claimed; when `min` are home it sets out for the busiest
// enemy mining line round a flank, hunts workers, and comes back when the guard outweighs it, when it has lost
// half, or after `stay` seconds; then it regroups and goes again.
function raider(opts) {
  return function (ctx, i, S) {
    const g = ctx.g, t = sec(g), ai = AIof(ctx, i);
    S.ids = S.ids || new Set();
    if (t < (opts.from || 0)) return;
    for (const u of own(ctx, i, (e) => !e.is_bld && opts.kinds.includes(e.kind) && !e.inside)) {
      if (S.ids.has(u.id)) continue;
      if (ai.role.has(u.id) && ai.role.get(u.id).r !== "script") continue;
      if (opts.max && S.ids.size >= opts.max) break;
      S.ids.add(u.id); claim(ctx, i, u);
    }
    const units = [...S.ids].map((id) => g.ents.get(id)).filter((u) => u && !u.dead && u.owner === i);
    S.ids = new Set(units.map((u) => u.id));
    const h = home(ctx, i);
    if (!h) return;
    const [rx, ry] = ai.rally_point(h);
    if (Math.round(t * 2) % 2) return;        // orders once a second
    S.phase = S.phase || "gather";
    if (S.phase === "gather") {
      const ready = units.filter((u) => u.hp > u.maxhp * 0.6);
      if (ready.length >= opts.min) {
        const tg = (S.count % 2 ? lineTarget(ctx, i, new Set([S.lastHall])) : null) || lineTarget(ctx, i);
        if (!tg) return;
        S.tgt = tg; S.phase = "go"; S.t0 = t; S.count = (S.count || 0) + 1; S.lastHall = tg.hall.id;
        S.wp = flank(ctx, rx, ry, tg.x, tg.y, S.count % 2 ? 1 : -1, opts.air);
        S.v0 = ready.reduce((s, u) => s + val(u), 0);
        S.squad = new Set(ready.map((u) => u.id));
        cmd(ctx, i, { c: "move", ids: [...S.squad], x: S.wp[0], y: S.wp[1] });
        cmd(ctx, i, { c: "move", ids: [...S.squad], x: tg.x, y: tg.y, q: true });
        note(ctx, i, "raids", 1);
        noteSet(ctx, i, "first_raid", Math.round(t));
      } else {
        const idle = units.filter((u) => !u.order && Math.hypot(u.x - rx, u.y - ry) > 6 * T);
        if (idle.length) cmd(ctx, i, { c: "move", ids: idle.map((u) => u.id), x: rx, y: ry });
      }
      return;
    }
    const sq = units.filter((u) => S.squad.has(u.id));
    if (!sq.length) { S.phase = "gather"; note(ctx, i, "raids_wiped", 1); return; }
    const c = centroid(sq);
    if (S.phase === "go") {
      if (Math.hypot(c[0] - S.tgt.x, c[1] - S.tgt.y) < 10 * T) { S.phase = "hit"; S.hit0 = t; S.idle = null; }
      else if (t - S.t0 > 120) { S.phase = "back"; cmd(ctx, i, { c: "move", ids: sq.map((u) => u.id), x: rx, y: ry }); }
      else if (sq.some((u) => !u.order)) cmd(ctx, i, { c: "move", ids: sq.map((u) => u.id), x: S.tgt.x, y: S.tgt.y });
    }
    if (S.phase === "hit") {
      const sv = sq.reduce((s, u) => s + val(u) * u.hp / u.maxhp, 0);
      const dz = danger(ctx, i, c[0], c[1], sq);
      if (dz > sv * (opts.brave || 0.7) || sv < S.v0 * 0.45 || t - S.hit0 > (opts.stay || 60)) {
        S.phase = "back"; cmd(ctx, i, { c: "move", ids: sq.map((u) => u.id), x: rx, y: ry });
        note(ctx, i, "hit_s", t - S.hit0);
        return;
      }
      if (huntWorkers(ctx, i, sq, c, 12)) S.idle = null;
      else {
        if (S.idle == null) { S.idle = t; cmd(ctx, i, { c: "amove", ids: sq.map((u) => u.id), x: S.tgt.hall.x, y: S.tgt.hall.y }); }
        if (t - S.idle > 8) {
          const tg = lineTarget(ctx, i, new Set([S.tgt.hall.id]));
          if (tg && tg.workers > 2) { S.tgt = tg; S.phase = "go"; S.t0 = t; cmd(ctx, i, { c: "move", ids: sq.map((u) => u.id), x: tg.x, y: tg.y }); }
          else { S.phase = "back"; cmd(ctx, i, { c: "move", ids: sq.map((u) => u.id), x: rx, y: ry }); }
        }
      }
    }
    if (S.phase === "back") {
      if (Math.hypot(c[0] - rx, c[1] - ry) < 10 * T || sq.every((u) => !u.order)) S.phase = "gather";
      else if (sq.some((u) => !u.order)) cmd(ctx, i, { c: "move", ids: sq.map((u) => u.id), x: rx, y: ry });
    }
  };
}

// A drop: a transport is trained, cargo units are claimed and boarded, the ship flies round a flank, unloads on the
// busiest mining line and the party hunts workers to the end (2 min at most); the ship goes home for the next load.
function dropper(opts) {
  return function (ctx, i, S) {
    const g = ctx.g, t = sec(g), ai = AIof(ctx, i);
    if (t < opts.from) return;
    if (Math.round(t * 2) % 2) return;
    const h = home(ctx, i);
    if (!h) return;
    const [rx, ry] = ai.rally_point(h);
    S.phase = S.phase || "ship";
    S.drops = S.drops || 0;
    // the party on the ground
    if (S.hunt) {
      const party = [...S.hunt].map((id) => g.ents.get(id)).filter((u) => u && !u.dead);
      if (!party.length || t - S.hunt0 > 120) {
        for (const u of party) release(ctx, i, u);
        note(ctx, i, "drop_s", t - S.hunt0); S.hunt = null;
      } else {
        const c = centroid(party);
        if (!huntWorkers(ctx, i, party, c, 14) && party.some((u) => !u.order)) cmd(ctx, i, { c: "amove", ids: party.map((u) => u.id), x: S.tgt.hall.x, y: S.tgt.hall.y });
      }
    }
    let ship = S.ship != null ? g.ents.get(S.ship) : null;
    if (ship && ship.dead) ship = null;
    if (!ship) {
      if (S.ship != null) { note(ctx, i, "ships_lost", 1); S.ship = null; S.phase = "ship"; }
      if (S.drops >= (opts.maxDrops || 3)) return;
      const s = own(ctx, i, (e) => e.kind === opts.ship && !e.is_bld && !(ai.role.has(e.id) && ai.role.get(e.id).r !== "script"))[0];
      if (s) { S.ship = s.id; claim(ctx, i, s); ship = s; }
      else {
        if (S.ordered && t - S.ordered < 8) return;
        const b = own(ctx, i, (e) => e.is_bld && e.done && (e.data.trains || []).includes(opts.ship))[0];
        if (b && b.queue.some((q) => q.k === opts.ship)) return;
        const pc = g.players[i], sc = (globalThis.GAME_DATA.units[opts.ship] || {}).cost || [0, 0];
        if (pc.coal < sc[0] || pc.aether < sc[1]) return;
        if (b) { cmd(ctx, i, { c: "train", ids: [b.id], kind: opts.ship }); S.ordered = t; note(ctx, i, "ship_orders", 1); }
        else if (opts.hatchShip) {
          const hb = own(ctx, i, (e) => e.is_bld && e.done && e.kind === "hollow")[0];
          if (hb && g.has_building(i, "eyrie")) { cmd(ctx, i, { c: "hatch", ids: [hb.id], kind: opts.ship }); S.ordered = t; note(ctx, i, "ship_orders", 1); }
        }
        return;
      }
    }
    if (S.phase === "ship") {
      if (S.drops >= (opts.maxDrops || 3)) return;
      S.cargo = S.cargo || new Set();
      for (const id of [...S.cargo]) { const u = g.ents.get(id); if (!u || u.dead) S.cargo.delete(id); }
      let have = 0;
      for (const id of S.cargo) have += g.ents.get(id).data.supply;
      const cands = own(ctx, i, (e) => !e.is_bld && opts.cargo.includes(e.kind) && !S.cargo.has(e.id) && !(S.hunt && S.hunt.has(e.id)) && !ai.role.has(e.id))
        .sort((a, b) => Math.hypot(a.x - ship.x, a.y - ship.y) - Math.hypot(b.x - ship.x, b.y - ship.y));
      for (const u of cands) {
        if (have + u.data.supply > 8) continue;
        S.cargo.add(u.id); claim(ctx, i, u); have += u.data.supply;
      }
      if (have < opts.minLoad) return;
      const out = [...S.cargo].map((id) => g.ents.get(id)).filter((u) => !u.inside);
      if (out.length) {
        if (out.some((u) => !(u.order && u.order.t === "board"))) cmd(ctx, i, { c: "board", ids: out.map((u) => u.id), tid: ship.id });
        return;
      }
      const tg = lineTarget(ctx, i);
      if (!tg) return;
      S.tgt = tg; S.phase = "fly"; S.t0 = t; S.drops++;
      const [fx, fy] = flank(ctx, rx, ry, tg.x, tg.y, S.drops % 2 ? 1 : -1, true);
      cmd(ctx, i, { c: "move", ids: [ship.id], x: fx, y: fy });
      cmd(ctx, i, { c: "unload", ids: [ship.id], x: tg.x, y: tg.y, q: true });
      note(ctx, i, "drops", 1); noteSet(ctx, i, "first_drop", Math.round(t));
      return;
    }
    if (S.phase === "fly") {
      if (!ship.cargo.length) {
        S.hunt = new Set(S.cargo); S.cargo = new Set(); S.hunt0 = t; S.phase = "ship";
        cmd(ctx, i, { c: "move", ids: [ship.id], x: rx, y: ry });
      } else if (t - S.t0 > 150) { S.phase = "ship"; cmd(ctx, i, { c: "unload", ids: [ship.id], x: rx, y: ry }); }
    }
  };
}

// make the seat's AI never fall back from a push (an all-in), and set its timing
function allin(ai, sup, by) {
  ai.sk = Object.assign({}, ai.sk, { retreat: 0 });
  ai.timing = { name: "allin", sup, by };
  ai.threshold = Math.max(6, Math.round(sup * 0.5));
}

// the AI's boss gates (8-10 min, 50-60 supply) lifted from minute `from`: its boss_think is run with the clock and
// the supply shown past them (cap raised by as much, so the free-supply check is unchanged)
function bossRush(ai, from) {
  const orig = Object.getPrototypeOf(ai).boss_think;
  ai.boss_think = function (mine, home, reserve) {
    const g = this.g, p = g.players[this.pidx], t0 = g.tick, u0 = p.used, c0 = p.cap;
    if (t0 < from * 60 * 30) return orig.call(this, mine, home, reserve);
    const fake = Math.max(0, 61 - u0);
    g.tick = Math.max(t0, 601 * 30); p.used = u0 + fake; p.cap = c0 + fake;
    try { return orig.call(this, mine, home, reserve); } finally { g.tick = t0; p.used = u0; p.cap = c0; }
  };
}

// Concord plans ------------------------------------------------------------------------------------------------
const C_RIFLE_ALLIN = {
  build: [["barracks", 8], ["barracks", 10], ["barracks", 12], ["academy", 15], ["barracks", 18]],
  research: ["tonic", "infWeapons"],
  expand: 10, mix: { barracks: [["rifleman", 8], ["flamer", 1]] },
};
const C_SPIDER = {
  build: [["barracks", 9], ["pump", 10], ["foundry", 12], ["pump", 13], ["barracks", 15], ["tower", 18], ["academy", 21], ["works", 28], ["barracks", 30], ["foundry", 36]],
  research: ["infWeapons", "tonic", "mechWeapons", "infArmor", "shapedCharges"],
  expand: 0.8, mix: { barracks: [["rifleman", 5], ["flamer", 1], ["rocketeer", 2]], foundry: [["spider", 3], ["walker", 1]] },
};
const C_GYRO = {
  build: [["barracks", 9], ["pump", 10], ["foundry", 12], ["pump", 13], ["aerodrome", 15], ["barracks", 17], ["tower", 19], ["academy", 24], ["works", 30], ["aerodrome", 34]],
  research: ["mechWeapons", "skyRockets", "infWeapons", "mechArmor"],
  expand: 0.8, mix: { barracks: [["rifleman", 3], ["rocketeer", 1]], aerodrome: [["gyro", 6]] },
};
const C_DROP = {
  build: [["barracks", 9], ["pump", 11], ["barracks", 12], ["pump", 14], ["foundry", 15], ["academy", 17], ["aerodrome", 20], ["tower", 22], ["works", 30], ["barracks", 32]],
  research: ["tonic", "infWeapons", "infArmor", "greekFire"],
  expand: 0.8, mix: { barracks: [["rifleman", 4], ["flamer", 2], ["rocketeer", 1]], foundry: [["walker", 1]] },
};
const C_AIR = {
  build: [["barracks", 9], ["pump", 10], ["foundry", 11], ["aerodrome", 14], ["pump", 15], ["works", 18], ["aerodrome", 20], ["tower", 22], ["dock", 26], ["academy", 34]],
  research: ["mechWeapons", "skyRockets", "flakTurret", "mechArmor"],
  expand: 0.8, mix: { barracks: [["rifleman", 3]], aerodrome: [["gyro", 3], ["dreadnought", 3]] },
};
const C_LANDSHIP = {
  build: [["barracks", 9], ["barracks", 12], ["pump", 12], ["foundry", 14], ["tower", 16], ["works", 18], ["slipway", 22], ["academy", 30]],
  research: ["infWeapons", "mechWeapons", "tonic"],
  expand: 0.8, mix: { barracks: [["rifleman", 5], ["rocketeer", 2]], foundry: [["walker", 2]] },
};
const C_TURTLE = {
  build: [["barracks", 9], ["tower", 11], ["pump", 12], ["tower", 14], ["academy", 16], ["foundry", 18], ["tower", 20], ["works", 24], ["tower", 26],
          ["foundry", 30], ["tower", 34], ["barracks", 38], ["tower", 40]],
  research: ["mechWeapons", "infWeapons", "mechArmor", "infArmor", "governors", "shrapnel", "tonic"],
  expand: 0.8, mix: { barracks: [["rifleman", 4], ["rocketeer", 2]], foundry: [["walker", 2], ["ironclad", 3], ["mortar", 1.5]] },
};
// Court plans --------------------------------------------------------------------------------------------------
const F_WOLF_ALLIN = {
  build: [["hollow", 8], ["hollow", 10], ["hollow", 12], ["den", 16]],
  research: ["boarCharge", "beastWeapons"],
  expand: 10, mix: {}, hatch: [["wolf", 5], ["boar", 2]],
};
const F_ARCHER_ALLIN = {
  build: [["glade", 8], ["glade", 10], ["glade", 12], ["sanctum", 16]],
  research: ["feyWeapons", "patientHunter"],
  expand: 10, mix: { glade: [["archer", 5], ["sentinel", 2]] }, hatch: [],
};
const F_WOLF_HARASS = {
  build: [["hollow", 9], ["glade", 12], ["hollow", 14], ["thornspitter", 18], ["sanctum", 21], ["den", 23], ["glade", 26], ["watcher", 28]],
  research: ["feyWeapons", "packInstinct", "patientHunter", "beastWeapons", "feyArmor"],
  expand: 0.8, mix: { glade: [["archer", 4], ["sentinel", 2]] }, hatch: [["wolf", 3], ["spitter", 1]],
};
const F_VEIL = {
  build: [["glade", 9], ["glade", 12], ["nightbower", 14], ["thornspitter", 18], ["sanctum", 21], ["moonwell", 24], ["glade", 27], ["watcher", 29]],
  research: ["shadowdance", "feyWeapons", "patientHunter", "feyArmor"],
  expand: 0.8, mix: { glade: [["archer", 4], ["sentinel", 2]], nightbower: [["veilblade", 3]] }, hatch: [],
};
const F_DROP = {
  build: [["glade", 9], ["hollow", 11], ["glade", 13], ["thornspitter", 17], ["eyrie", 19], ["sanctum", 22], ["den", 24], ["watcher", 28]],
  research: ["feyWeapons", "patientHunter", "feyArmor"],
  expand: 0.8, mix: { glade: [["archer", 3], ["sentinel", 3]] }, hatch: [["wolf", 1], ["spitter", 1]],
};
const F_AIR = {
  build: [["hollow", 9], ["den", 11], ["glade", 13], ["eyrie", 15], ["hollow", 18], ["thornspitter", 20], ["hollow", 24], ["watcher", 26], ["sanctum", 30]],
  research: ["beastWeapons", "beastArmor", "feyWeapons"],
  expand: 0.8, mix: { glade: [["archer", 3]] }, hatch: [["roc", 3], ["swarm", 3], ["wolf", 0.5]],
};
const F_BEHEMOTH = {
  build: [["glade", 9], ["hollow", 11], ["thornspitter", 14], ["sanctum", 15], ["den", 17], ["shrine", 20], ["hollow", 26], ["glade", 30], ["watcher", 32]],
  research: ["beastWeapons", "feyWeapons", "beastArmor"],
  expand: 0.8, mix: { glade: [["archer", 4], ["sentinel", 1]] }, hatch: [["behemoth", 4], ["spitter", 1]],
};
const F_DRAGON = {
  build: [["glade", 9], ["hollow", 11], ["thornspitter", 14], ["sanctum", 16], ["eyrie", 18], ["shrine", 20], ["glade", 26], ["watcher", 28]],
  research: ["feyWeapons", "patientHunter", "feyArmor"],
  expand: 0.8, mix: { glade: [["archer", 4], ["sentinel", 2]] }, hatch: [["spitter", 1]],
};
const F_TURTLE = {
  build: [["glade", 9], ["thornspitter", 11], ["thornspitter", 13], ["watcher", 15], ["sanctum", 16], ["moonwell", 18], ["thornspitter", 20], ["glade", 22],
          ["shrine", 26], ["thornspitter", 28], ["watcher", 30], ["hollow", 32], ["den", 34], ["thornspitter", 36]],
  research: ["feyWeapons", "feyArmor", "patientHunter", "wispLanterns", "bloomsong", "graspingRoots", "blightbloom"],
  expand: 0.8, mix: { glade: [["archer", 4], ["sentinel", 3]], moonwell: [["stormcaller", 2], ["thornweaver", 1]] }, hatch: [["behemoth", 2]],
};

function raidPlan(name, fac, plan, opts) {
  const r = raider(opts);
  return { name, fac, plan, tick(ctx, i) { ctx.S = ctx.S || {}; const S = ctx.S[i] || (ctx.S[i] = {}); r(ctx, i, S); } };
}
function dropPlan(name, fac, plan, opts) {
  const r = dropper(opts);
  return { name, fac, plan, tick(ctx, i) { ctx.S = ctx.S || {}; const S = ctx.S[i] || (ctx.S[i] = {}); r(ctx, i, S); } };
}

// contain: the army goes out at `sup` supply and holds a spot `dist` tiles out from the enemy main along the way to
// ours, fighting whatever comes (it never falls back), while the seat expands behind it; at 16 min or 120 supply it
// goes for the kill
function containPlan(name, fac, plan, sup, dist) {
  return { name, fac, plan, tick(ctx, i) {
    const g = ctx.g, ai = AIof(ctx, i);
    if (!ai._contain) {
      ai._contain = true;
      ai.sk = Object.assign({}, ai.sk, { retreat: 0, harass: false });
      ai.timing = { name: "contain", sup, by: 540 };
      const orig = ai.attack_target.bind(ai);
      ai.attack_target = function (cx, cy) {
        const f = foe(ctx, i);
        const eh = f != null ? hallsOf(ctx, f).sort((a, b) => a.id - b.id)[0] : null, mh = home(ctx, i);
        if (!eh || !mh || ctx.st[i].notes.release) return orig(cx, cy);
        if (!ai._cpt || ai._cpt_h !== eh.id) {
          const W = mapW(g);
          const path = ai.flow_path(eh.x, eh.y, mh.x, mh.y, 200, 0);
          const k = path[Math.min(path.length - 1, dist)];
          ai._cpt = { x: (k % W + 0.5) * T, y: (Math.floor(k / W) + 0.5) * T }; ai._cpt_h = eh.id;
        }
        return ai._cpt;
      };
    }
    if (!ctx.st[i].notes.release && (sec(g) > 960 || g.players[i].used >= 120)) ctx.st[i].notes.release = Math.round(sec(g));
    if (ai.mode === "attack" && ai._cpt && !ctx.st[i].notes.release) {
      const near = own(ctx, i, (e) => armed(e) && Math.hypot(e.x - ai._cpt.x, e.y - ai._cpt.y) < 10 * T).length;
      if (near >= 6) note(ctx, i, "contain_s", 0.5);
    }
  } };
}

const S = {};
function reg(s) { S[s.name] = s; }
reg({ name: "c_rifle_allin", fac: "concord", plan: C_RIFLE_ALLIN, tick(ctx, i) { const ai = AIof(ctx, i); if (!ai._ai) { ai._ai = 1; allin(ai, 14, 225); } } });
reg({ name: "f_wolf_allin", fac: "court", plan: F_WOLF_ALLIN, tick(ctx, i) { const ai = AIof(ctx, i); if (!ai._ai) { ai._ai = 1; allin(ai, 12, 200); } } });
reg({ name: "f_archer_allin", fac: "court", plan: F_ARCHER_ALLIN, tick(ctx, i) { const ai = AIof(ctx, i); if (!ai._ai) { ai._ai = 1; allin(ai, 14, 225); } } });
reg(raidPlan("c_spider_harass", "concord", C_SPIDER, { kinds: ["spider"], min: 4, max: 8, from: 120, brave: 0.8, stay: 50 }));
reg(raidPlan("c_gyro_harass", "concord", C_GYRO, { kinds: ["gyro"], min: 4, max: 8, from: 150, air: true, brave: 0.8, stay: 50 }));
reg(raidPlan("f_wolf_harass", "court", F_WOLF_HARASS, { kinds: ["wolf"], min: 8, max: 14, from: 120, brave: 0.8, stay: 45 }));
reg(raidPlan("f_veil_harass", "court", F_VEIL, { kinds: ["veilblade"], min: 2, max: 5, from: 150, brave: 2.5, stay: 70 }));
reg(dropPlan("c_drop", "concord", C_DROP, { from: 300, ship: "dropship", cargo: ["flamer", "rifleman"], minLoad: 8, maxDrops: 4 }));
reg(dropPlan("f_owl_drop", "court", F_DROP, { from: 300, ship: "duskowl", cargo: ["sentinel", "archer"], minLoad: 8, maxDrops: 4, hatchShip: true }));
reg({ name: "c_air", fac: "concord", plan: C_AIR });
reg({ name: "f_air", fac: "court", plan: F_AIR });
reg({ name: "c_landship", fac: "concord", plan: C_LANDSHIP, tick(ctx, i) { const ai = AIof(ctx, i); if (!ai._b) { ai._b = 1; bossRush(ai, 3); } } });
reg({ name: "f_dragon", fac: "court", plan: F_DRAGON, tick(ctx, i) { const ai = AIof(ctx, i); if (!ai._b) { ai._b = 1; bossRush(ai, 3); } } });
reg({ name: "f_behemoth", fac: "court", plan: F_BEHEMOTH });
reg({ name: "c_turtle", fac: "concord", plan: C_TURTLE, tick(ctx, i) {
  const ai = AIof(ctx, i), g = ctx.g;
  if (!ai._t) { ai._t = 1; ai.timing = null; ai.threshold = 150; ai.sk = Object.assign({}, ai.sk, { harass: false }); }
  // towers become Cannon Towers once the Academy or the Works stands
  if (g.tick % 150 === 0 && (g.has_building(i, "academy") || g.has_building(i, "works"))) {
    const tw = own(ctx, i, (e) => e.is_bld && e.done && e.kind === "tower" && !e.queue.length);
    const p = g.players[i];
    if (tw.length && p.coal > 250 && p.aether > 150) { cmd(ctx, i, { c: "convert", ids: [tw[0].id] }); note(ctx, i, "cannon_orders", 1); }
  }
} });
reg({ name: "f_turtle", fac: "court", plan: F_TURTLE, tick(ctx, i) { const ai = AIof(ctx, i); if (!ai._t) { ai._t = 1; ai.timing = null; ai.threshold = 150; ai.sk = Object.assign({}, ai.sk, { harass: false }); } } });
reg(containPlan("c_contain", "concord", { build: [["barracks", 9], ["barracks", 12], ["pump", 13], ["tower", 17], ["academy", 19], ["foundry", 24], ["barracks", 28], ["works", 34], ["lodge", 48]],
  research: ["infWeapons", "tonic", "infArmor", "shapedCharges", "longRifles", "breechLoaders"], expand: 0.6,
  mix: { barracks: [["rifleman", 5], ["flamer", 1.5], ["rocketeer", 2], ["sniper", 0.6]], foundry: [["walker", 2], ["ironclad", 1], ["mortar", 1]] } }, 26, 28));
reg(containPlan("f_contain", "court", { build: [["glade", 9], ["glade", 13], ["thornspitter", 18], ["sanctum", 21], ["moonwell", 23], ["glade", 26], ["watcher", 28], ["hollow", 32], ["den", 34]],
  research: ["feyWeapons", "patientHunter", "wispLanterns", "feyArmor", "bloomsong"], expand: 0.6,
  mix: { glade: [["archer", 4], ["sentinel", 2]], moonwell: [["oracle", 1], ["stormcaller", 2]] }, hatch: [["spitter", 1]] }, 26, 28));
// tech switches at 7:00 (a player who scouted the enemy army and changes what he makes)
const AIP = () => globalThis.SIM.AI.PLANS, CP = () => globalThis.SIM.CourtAI.PLANS;
function sw(name, fac, from, to) {
  return { name, fac, get plan() { return (fac === "court" ? CP() : AIP())[from]; }, tick(ctx, i) {
    const ai = AIof(ctx, i);
    if (!ctx.st[i].notes.switched && sec(ctx.g) >= 420) { ai.plan = (fac === "court" ? CP() : AIP())[to]; ctx.st[i].notes.switched = 420; }
  } };
}
reg(sw("c_bio2mech", "concord", "bio", "mech"));
reg(sw("c_bio2air", "concord", "bio", "air"));
reg(sw("f_fey2beast", "court", "fey", "beast"));
reg(sw("f_beast2fey", "court", "beast", "fey"));
module.exports = S;
