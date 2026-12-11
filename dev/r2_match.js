// Round-2 game-design review: whole games (AI v AI, or a scripted plan in a seat) with richer instrumentation than
// match.js: a 10 s timeline of army value, damage dealt (to army / workers / buildings), worker and building losses,
// a who-hurt-whom value matrix, research and building timings, first sight of each enemy kind (scouting), AI modes,
// ability use and the commands each seat issued. Scripted plans come from dev/r2_scripts.js.
// Sustain and utility (stage 0 of the faction redesign, docs/faction_design_v2.md section 6B): health healed by source
// (as value) and the value saved by it (units healed from under 35% health still alive 60 s later), damage soaked by
// kind, enemy fire denied (rooted, walled off or slowed enemy units that would be fighting), base attacks and the time
// towers bought, fights (army value at the start, at the end and 30 s after, where they happened), Relic captures and
// income, cloak and detection timings, workers lost to cloaked killers and to small raids, scouting trips, and every
// ability that went off. dev/r2_report.js turns the output into the tables of section 6.
//   node dev/r2_match.js . --jobs-file jobs.json --out out.json [--jobs 6]
// jobs.json: [{map, facs:[..], strats:[..], scripts:[null|"name", ..], seed, minutes, level}]
// The sim is not changed; everything is gathered by wrapping its methods.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const argv = process.argv.slice(2);
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) flags[a.slice(2)] = argv[++i]; else pos.push(a);
}
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));

function playGame(job) {
  globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(job.dataDir || dir, "data.json"), "utf8"));
  globalThis.self = globalThis;
  let seed = job.seed >>> 0;
  Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  vm.runInThisContext(fs.readFileSync(path.join(job.simDir || dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
  const { Game, AI, CourtAI } = globalThis.SIM;
  const SCRIPTS = (job.scripts || []).some((x) => x) ? require(job.scriptsFile || "./r2_scripts.js") : {};
  const scripts = (job.scripts || []).map((n) => (n ? SCRIPTS[n] : null));
  // a script may bring its own build plan: installed as a strategy of that name
  for (const s of scripts) if (s && s.plan) { (s.fac === "court" ? CourtAI : AI).PLANS[s.name] = s.plan }
  const strats = job.facs.map((f, i) => (scripts[i] && scripts[i].plan ? scripts[i].name : (job.strats ? job.strats[i] : null)));
  const U = GAME_DATA.units;
  const cost = (e) => { const d = e.data; return (d.cost ? d.cost[0] + d.cost[1] : 0) / (!e.is_bld && d.pack ? d.pack : 1); };
  const isW = (e) => (e.data.tags || []).includes("worker");
  let over = null;
  const g = new Game(job.facs.map((f, i) => ["AI" + i, true, f, null]), () => {}, (m) => { if (m.t === "over") over = m; }, job.seed, job.map);
  g.ai = job.facs.map((f, i) => new (f === "court" ? CourtAI : AI)(g, i, job.level || "hard", strats[i]));
  const np = job.facs.length;
  const st = job.facs.map((f, i) => ({ fac: f, strat: g.ai[i].strat, script: job.scripts ? job.scripts[i] : null,
    made: {}, lost: {}, dealt: {}, vk: {}, first: {}, ups: {}, seenU: {}, seenB: {}, samples: [], bins: [], wk: {}, wkT: [], bl: [],
    firstHit: null, modes: [], casts: {}, cmds: {}, notes: {},
    // sustain and utility (section 6B)
    taken: {}, healed: {}, healedHp: {}, saved: {}, savedN: {}, denied: {}, fights: [], raids: [],
    relic: { caps: 0, lost: 0, income: 0, secs: 0 }, det: { cloak: null, first: null, after: null }, wkCloak: 0, wkCloakBlind: 0,
    wkRaid: 0, wkArmy: 0, lost5: { army: 0, w: 0 }, scouts: [], stim: 0 }));
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const ARMED = (e) => !e.is_bld && !e.is_res && !isW(e) && ((e.data.dmg || 0) > 0 || e.data.lightning || (e.data.weapons || []).length > 0);
  const hostileTo = (i) => { const o = []; for (let j = 0; j < np; j++) if (j !== i && !g.allied(i, j)) o.push(j); return o; };
  // damage taken by each player's army in the current second, and where (for fights)
  const takenSec = new Array(np).fill(0), takenX = new Array(np).fill(0), takenY = new Array(np).fill(0);
  const hasDet = new Array(np).fill(false);
  const BIN = 300;   // 10 s
  const bin = (i) => { const b = Math.floor(g.tick / BIN); const a = st[i].bins; while (a.length <= b) a.push([0, 0, 0]); return a[b]; };
  const damage = g.damage;
  const lastHit = new Map();
  g.damage = function (t, amount, src_owner, ap, attacker) {
    const before = t.hp;
    damage.call(this, t, amount, src_owner, ap, attacker);
    if (t.owner >= 0 && src_owner != null && src_owner >= 0 && src_owner < np && src_owner !== t.owner && before > 0) {
      const d = before - Math.max(0, t.hp);
      if (d > 0) {
        const v = d / t.maxhp * cost(t), ak = attacker && attacker.kind ? attacker.kind : "other";
        add(st[src_owner].dealt, ak, v);
        const row = st[src_owner].vk[ak] || (st[src_owner].vk[ak] = {});
        add(row, t.kind, v);
        bin(src_owner)[t.is_bld ? 2 : isW(t) ? 1 : 0] += v;
        if (!t.is_bld) lastHit.set(t.id, [src_owner, ak, !!(attacker && attacker.data && this.cloaked(attacker))]);
        if (st[src_owner].firstHit == null && !t.is_bld && !isW(t)) st[src_owner].firstHit = this.tick;
        if (t.owner < np) {
          add(st[t.owner].taken, t.kind, v);
          if (!t.is_bld && !isW(t)) { takenSec[t.owner] += v; takenX[t.owner] += v * t.x; takenY[t.owner] += v * t.y; }
        }
      }
    }
  };
  const cleanup = g.cleanup;
  g.cleanup = function () {
    for (const e of this.ents.values()) {
      if (e.hp != null && e.hp <= 0 && !e.is_res && e.owner >= 0 && e.owner < np && !e.illusion && !e.dead) {
        add(st[e.owner].lost, e.kind, cost(e));
        if (isW(e) && this.tick > 0) {
          const lh = lastHit.get(e.id);
          if (lh) {
            add(st[lh[0]].wk, lh[1], 1); st[lh[0]].wkT.push(Math.round(this.tick / 30));
            // cloaked killers (and whether the victim's side had any detector then); a raid is a kill with at most
            // 10 supply of the killer's armed units within 12 tiles
            if (lh[2]) { st[e.owner].wkCloak++; if (!hasDet[e.owner]) st[e.owner].wkCloakBlind++; }
            let sup = 0;
            for (const f of this.query(e.x, e.y, 12 * 32)) if (f.owner === lh[0] && ARMED(f) && !f.dead) sup += f.data.supply || 0;
            if (sup <= 10) st[e.owner].wkRaid++; else st[e.owner].wkArmy++;
          }
        }
        if (this.tick < 9000) { if (isW(e)) st[e.owner].lost5.w++; else if (!e.is_bld && ARMED(e)) st[e.owner].lost5.army += cost(e); }
        if (e.is_bld && e.kind !== "mine" && e.kind !== "bulb" && e.kind !== "thornwall") st[e.owner].bl.push([Math.round(this.tick / 30), e.kind, e.done ? 1 : 0]);
      }
    }
    cleanup.call(this);
  };
  const spawn_unit = g.spawn_unit;
  g.spawn_unit = function (kind, owner, x, y) {
    if (owner >= 0 && owner < np && this.tick > 0) add(st[owner].made, kind, 1);
    return spawn_unit.call(this, kind, owner, x, y);
  };
  const cast = g.cast;
  g.cast = function (u, o) {
    const cd0 = u.abil_cd, en0 = u.energy;
    cast.call(this, u, o);
    if (u.owner >= 0 && u.owner < np && ((cd0 <= 0 && u.abil_cd > 0) || (en0 != null && u.energy < en0 - 0.5))) add(st[u.owner].casts, u.kind + ":" + o.ab, 1);
  };
  const stomp = g.stomp;
  g.stomp = function (u) {
    if (u.owner >= 0 && u.owner < np) add(st[u.owner].casts, u.kind + ":stomp", 1);
    return stomp.call(this, u);
  };
  // abilities given as commands that go off at once: compare the units before and after the command
  const INSTANT = { tonic: (u) => u.stim, camo: (u) => u.camo_cd, boost: (u) => u.boost_t, veil: (u) => u.veil_t,
                    selfdestruct: (u) => (u.fuse == null ? -1 : 1e9 - u.fuse), drop: (u) => -(u.mites || 0) };
  const handle_cmd = g.handle_cmd;
  g.handle_cmd = function (pidx, m) {
    if (pidx >= 0 && pidx < np && m && m.c) {
      add(st[pidx].cmds, m.c === "train" || m.c === "research" || m.c === "build" ? m.c + ":" + m.kind : m.c, 1);
    }
    const f = pidx >= 0 && pidx < np && m && INSTANT[m.c];
    if (!f || !Array.isArray(m.ids)) return handle_cmd.call(this, pidx, m);
    const us = m.ids.map((id) => this.ents.get(id)).filter((u) => u && u.owner === pidx);
    const b4 = us.map(f);
    const r = handle_cmd.call(this, pidx, m);
    let n = 0, kind = null;
    us.forEach((u, k) => { if ((f(u) ?? 0) > (b4[k] ?? 0)) { n++; kind = kind || u.kind; } });
    if (n) { add(st[pidx].casts, (m.c === "tonic" ? "infantry" : kind) + ":" + m.c, 1); if (m.c === "tonic") st[pidx].stim += n; }
    return r;
  };
  const ctx = { g, st, job, cost, isW, T: 32, notes: (i) => st[i].notes };
  scripts.forEach((s, i) => { if (s && s.setup) s.setup(ctx, i); });
  const limit = job.minutes * 60 * 30;
  // --- sustain and utility trackers
  const hpPrev = new Map();            // unit id -> [hp, maxhp] at the end of the last tick
  const pendSave = new Map();          // unit id -> [owner, source, tick, value]: healed below 35% health, alive 60 s later?
  const relicCtrl = new Map();
  const fight = new Array(np).fill(null), win5 = [...Array(np)].map(() => []), snaps = [...Array(np)].map(() => []);
  const recov = [];                    // [player, fight record, ids map, tick to look again]
  const atk = new Array(np).fill(null);
  const scoutSeen = [...Array(np)].map(() => new Set());
  const vrat = (u) => cost(u) / Math.max(1, u.maxhp);
  const relics = () => [...g.ents.values()].filter((e) => e.data && e.data.relic);
  let RELICS = null;
  function healTick() {
    // health gained since the last tick is healing; the source is found from who is mending the unit now
    const surg = new Map(), rep = new Map();
    for (const e of g.ents.values()) {
      if (e.is_bld || e.is_res || e.dead) continue;
      if (e.data.heal && e.working && e.target != null) surg.set(e.target, e.kind);
      else if (e.order && e.order.t === "repair" && e.working) rep.set(e.order.id, "repair");
    }
    for (const e of g.ents.values()) {
      if (e.is_bld || e.is_res || e.owner < 0 || e.owner >= np || e.dead || e.illusion) continue;
      const pv = hpPrev.get(e.id);
      hpPrev.set(e.id, [e.hp, e.maxhp]);
      if (!pv || pv[1] !== e.maxhp || !(e.hp > pv[0] + 1e-6)) continue;
      const d = e.hp - pv[0];
      let src = surg.get(e.id) || rep.get(e.id);
      if (!src) {
        for (const z of g.zones) if (z.hps && z.owner === e.owner && Math.hypot(e.x - z.x, e.y - z.y) <= z.r) { src = "bloomheal"; break; }
      }
      if (!src && e.data.regen) {
        const i = Math.floor(e.y / 32) * g.W + Math.floor(e.x / 32);
        if (g.bloom[i] === e.owner + 1) src = "regen";
      }
      if (!src) src = "other";
      const s = st[e.owner];
      add(s.healed, src, d / e.maxhp * cost(e)); add(s.healedHp, src, d);
      if (pv[0] < 0.35 * e.maxhp && !pendSave.has(e.id)) pendSave.set(e.id, [e.owner, src, g.tick, cost(e)]);
    }
    if (g.tick % 30 === 0) {
      for (const [id, r] of pendSave) {
        if (g.tick - r[2] < 1800) continue;
        const e = g.ents.get(id);
        if (e && !e.dead && e.hp > 0) { add(st[r[0]].saved, r[1], r[3]); add(st[r[0]].savedN, r[1], 1); }
        pendSave.delete(id);
      }
      for (const id of hpPrev.keys()) if (!g.ents.has(id)) hpPrev.delete(id);
    }
  }
  function armyVals(i) { const m = new Map(); for (const e of g.ents.values()) if (e.owner === i && !e.dead && ARMED(e)) m.set(e.id, cost(e) * Math.max(0, e.hp) / e.maxhp); return m; }
  function valOf(ids) { let v = 0; for (const id of ids.keys()) { const e = g.ents.get(id); if (e && !e.dead && e.hp > 0) v += cost(e) * e.hp / e.maxhp; } return v; }
  function secondTick(sec) {
    if (!RELICS) RELICS = relics();
    // detectors, cloak near our things
    for (let i = 0; i < np; i++) {
      let det = false;
      for (const e of g.ents.values()) if (e.owner === i && !e.dead && e.data.detect && (!e.is_bld || e.done)) { det = true; break; }
      hasDet[i] = det;
      const d = st[i].det;
      if (det && d.first == null) d.first = sec;
      if (det && d.cloak != null && d.after == null) d.after = sec;
    }
    for (const e of g.ents.values()) {
      if (e.is_bld || e.is_res || e.dead || e.owner < 0 || e.owner >= np || !ARMED(e) || !g.cloaked(e)) continue;
      for (const j of hostileTo(e.owner)) {
        const d = st[j].det;
        if (d.cloak != null) continue;
        for (const f of g.query(e.x, e.y, 16 * 32)) if (f.owner === j && !f.dead) { d.cloak = sec; if (hasDet[j] && d.after == null) d.after = sec; break; }
      }
    }
    // enemy fire denied: units rooted, walled off by a Thornwall or slowed, with an enemy within 12 tiles and no target in reach
    for (const e of g.ents.values()) {
      if (e.is_bld || e.is_res || e.dead || e.owner < 0 || e.owner >= np || !ARMED(e)) continue;
      const rooted = e.root_t > 0, slowed = e.slow_t > 0;
      let walled = false;
      // (a Thornwall is a force field in g.fields, not an entity: next to one raised by another player)
      if (!rooted && !e.air) for (const w of g.fields || []) if (w.owner !== e.owner && Math.hypot(w.x - e.x, w.y - e.y) < w.r + e.r + 0.6 * 32) { walled = true; break; }
      if (!rooted && !walled && !slowed) continue;
      const tg = e.target != null ? g.ents.get(e.target) : null;
      if (tg && !tg.dead && g.edge_dist(e, tg) <= g.stat_range(e) + 4) continue;     // it is shooting anyway
      const foes = hostileTo(e.owner);
      if (!foes.length) continue;
      let near = false;
      for (const f of g.query(e.x, e.y, 12 * 32)) if (foes.includes(f.owner) && !f.dead && !f.is_res) { near = true; break; }
      if (!near) continue;
      const dps = (e.data.dmg || 0) > 0 ? g.stat_dmg(e) / Math.max(0.2, g.stat_cd(e)) : (e.data.lightning ? 6 : 0);
      const cause = rooted ? "roots" : walled ? "thornwall" : "slow";
      for (const j of foes) add(st[j].denied, cause, dps * vrat(e) / foes.length);
    }
    // Relic Engines: captures, income, time held
    for (const r of RELICS) {
      const was = relicCtrl.get(r.id) ?? null;
      if (r.ctrl !== was) {
        if (r.ctrl != null && r.ctrl < np) st[r.ctrl].relic.caps++;
        if (was != null && was < np) st[was].relic.lost++;
        relicCtrl.set(r.id, r.ctrl);
      }
      if (r.ctrl != null && r.ctrl < np) { const rl = r.data.relic; st[r.ctrl].relic.income += rl.income / rl.every * (g.players[r.ctrl].mult || 1); st[r.ctrl].relic.secs++; }
    }
    // fights: a run of seconds in which a player's army takes damage; its army value (health-weighted) when it began,
    // when it ended, and 30 s later (healing between fights); where it happened (for Relic fights)
    for (let i = 0; i < np; i++) {
      const w = win5[i];
      w.push([takenSec[i], takenX[i], takenY[i]]); if (w.length > 10) w.shift();
      takenSec[i] = takenX[i] = takenY[i] = 0;
      if (sec % 5 === 0) { snaps[i].push(armyVals(i)); if (snaps[i].length > 2) snaps[i].shift(); }
      const last5 = w.slice(-5).reduce((a, x) => a + x[0], 0), last10 = w.reduce((a, x) => a + x[0], 0);
      const f = fight[i];
      if (!f && last5 >= 60 && snaps[i].length) {
        const base = snaps[i][0];
        fight[i] = { t0: sec - 5, base, start: [...base.values()].reduce((a, v) => a + v, 0), taken: last5,
                     x: w.slice(-5).reduce((a, q) => a + q[1], 0), y: w.slice(-5).reduce((a, q) => a + q[2], 0) };
      } else if (f) {
        const cur = w[w.length - 1];
        f.taken += cur[0]; f.x += cur[1]; f.y += cur[2];
        if (last10 < 15 || sec - f.t0 > 240) {
          const rec = { t0: f.t0, t1: sec, start: Math.round(f.start), end: Math.round(valOf(f.base)), taken: Math.round(f.taken),
                        x: Math.round(f.x / Math.max(1, f.taken) / 32), y: Math.round(f.y / Math.max(1, f.taken) / 32), after: null, relic: 0 };
          for (const r of RELICS) if (Math.hypot(r.x / 32 - rec.x, r.y / 32 - rec.y) < 10) rec.relic = 1;
          if (rec.start >= 400 && rec.taken >= 150) { st[i].fights.push(rec); recov.push([rec, f.base, sec + 30]); }
          fight[i] = null;
        }
      }
    }
    for (let k = recov.length - 1; k >= 0; k--) if (sec >= recov[k][2]) { recov[k][0].after = Math.round(valOf(recov[k][1])); recov.splice(k, 1); }
    // attacks on a base: enemy armed units (3+ supply) within 12 tiles of a building; how long, what was lost, and
    // how much the towers fought
    for (let i = 0; i < np; i++) {
      const foes = hostileTo(i);
      let sup = 0;
      const blds = [];
      for (const e of g.ents.values()) if (e.owner === i && e.is_bld && !e.dead && e.kind !== "mine" && e.kind !== "thornwall" && e.kind !== "bulb") blds.push(e);
      const seenIds = new Set();
      for (const b of blds) {
        for (const f of g.query(b.x, b.y, 12 * 32)) {
          if (seenIds.has(f.id) || !foes.includes(f.owner) || f.dead || !ARMED(f)) continue;
          seenIds.add(f.id); sup += f.data.supply || 0;
        }
      }
      const towers = blds.filter((b) => b.done && (b.data.dmg || 0) > 0);
      const firing = towers.filter((b) => b.target != null).length;
      let a = atk[i];
      if (sup >= 3) {
        if (!a) a = atk[i] = { t0: sec, last: sec, sup: 0, towers: towers.length, tsecs: 0, lost0: s_lost(i), wl0: s_wl(i) };
        a.last = sec; a.sup = Math.max(a.sup, sup); a.tsecs += firing;
      } else if (a && sec - a.last > 8) {
        st[i].raids.push({ t0: a.t0, t1: a.last, sup: a.sup, towers: a.towers, tsecs: a.tsecs, lost: Math.round(s_lost(i) - a.lost0), w: s_wl(i) - a.wl0 });
        atk[i] = null;
      }
    }
    // scouting trips: units the computer player sends out with the role "scout"
    for (let i = 0; i < np; i++) {
      const ai = g.ai[i];
      if (!ai || !ai.role) continue;
      for (const [id, r] of ai.role) if (r.r === "scout" && !scoutSeen[i].has(id)) { scoutSeen[i].add(id); const u = g.ents.get(id); st[i].scouts.push([sec, u ? u.kind : "?"]); }
    }
  }
  function s_lost(i) { return Object.values(st[i].lost).reduce((a, b) => a + b, 0); }
  function s_wl(i) { let n = 0; for (const k in st[i].lost) if ((U[k] && (U[k].tags || []).includes("worker"))) n += st[i].lost[k] / cost({ data: U[k], is_bld: false }); return Math.round(n); }
  while (g.tick < limit && !g.over) {
    g.step();
    // ability events (the page would get them in snapshots; headless they are read here and cleared)
    for (const ev of g.events) {
      const k = ev[0];
      if (k === "shot" && ev[2] === "snipe") { const u = g.ents.get(ev[1]); if (u && u.owner < np) add(st[u.owner].casts, "sniper:snipe", 1); }
      else if (k === "roar" || k === "inferno" || k === "overdrive" || k === "flight" || k === "flare") { const u = g.ents.get(ev[1]); if (u && u.owner >= 0 && u.owner < np) add(st[u.owner].casts, u.kind + ":" + k, 1); }
    }
    g.events = [];
    healTick();
    if (g.tick % 30 === 0) secondTick(Math.round(g.tick / 30));
    if (g.tick % 15 === 0) scripts.forEach((s, i) => { if (s && s.tick) s.tick(ctx, i); });
    if (g.tick % 30 === 0) {
      const sec = Math.round(g.tick / 30);
      for (const e of g.ents.values()) {
        if (e.is_bld && e.done && e.owner >= 0 && e.owner < np && st[e.owner].first[e.kind] == null) st[e.owner].first[e.kind] = sec;
      }
      for (let i = 0; i < np; i++) {
        const p = g.players[i], s = st[i];
        for (const u of p.ups) if (s.ups[u] == null) s.ups[u] = sec;
        for (const k in p.lvl) { const kk = k + ":" + p.lvl[k]; if (s.ups[kk] == null) s.ups[kk] = sec; }
        const ai = g.ai[i];
        if (ai && ai.mode && (!s.modes.length || s.modes[s.modes.length - 1][1] !== ai.mode)) s.modes.push([sec, ai.mode]);
      }
      if (g.tick % 60 === 0 && g.vision) {
        for (const e of g.ents.values()) {
          if (e.owner < 0 || e.owner >= np || e.dead || e.hidden) continue;
          for (let i = 0; i < np; i++) {
            if (i === e.owner || g.allied(i, e.owner)) continue;
            const tab = e.is_bld ? st[i].seenB : st[i].seenU;
            if (tab[e.kind] != null) continue;
            if (e.is_bld && !e.done) { if (g.visible_to(i, e)) st[i].seenB[e.kind + "*"] = st[i].seenB[e.kind + "*"] ?? sec; continue; }
            if (g.visible_to(i, e)) tab[e.kind] = sec;
          }
        }
      }
    }
    if (g.tick % 300 === 0) {
      for (const p of g.players) {
        if (p.idx >= np) continue;
        const s = { t: g.tick / 30, w: 0, army: 0, sup: 0, bld: 0, halls: 0, coal: Math.round(p.coal), ae: Math.round(p.aether),
                    mined: p.mined.map(Math.round), used: p.used, cap: p.cap, air: 0 };
        const full = g.tick % 1800 === 0;
        if (full) s.comp = {};
        for (const e of g.ents.values()) {
          if (e.owner !== p.idx || e.dead) continue;
          if (e.is_bld) { s.bld += cost(e); if (e.data.townhall && e.done) s.halls++; continue; }
          if (isW(e)) { s.w++; continue; }
          s.army += cost(e); s.sup += e.data.supply || 0; if (e.air) s.air += cost(e);
          if (full) add(s.comp, e.kind, 1);
        }
        s.army = Math.round(s.army);
        st[p.idx].samples.push(s);
      }
    }
  }
  for (let i = 0; i < np; i++) {
    const a = atk[i];
    if (a) st[i].raids.push({ t0: a.t0, t1: a.last, sup: a.sup, towers: a.towers, tsecs: a.tsecs, lost: Math.round(s_lost(i) - a.lost0), w: s_wl(i) - a.wl0, open: 1 });
  }
  const score = g.players.slice(0, np).map((p) => { let v = 0; for (const e of g.ents.values()) if (e.owner === p.idx && !e.dead) v += cost(e); return Math.round(v); });
  for (let i = 0; i < np; i++) {
    const ai = g.ai[i];
    if (ai && ai.stat) st[i].aistat = ai.stat;
    if (ai && ai.timing) st[i].timing = ai.timing.name;
  }
  scripts.forEach((s, i) => { if (s && s.done) s.done(ctx, i); });
  return { map: job.map, facs: job.facs, seed: job.seed, secs: Math.round(g.tick / 30), winner: over ? over.winner : -1,
           timeout: !over, score, killed: g.players.slice(0, np).map((p) => Math.round(p.killed)),
           lostv: g.players.slice(0, np).map((p) => Math.round(p.lost)), mined: g.players.slice(0, np).map((p) => p.mined.map(Math.round)), st, tag: job.tag };
}

if (pos[1] === "_game") {
  let inp = "";
  process.stdin.on("data", (d) => { inp += d; });
  process.stdin.on("end", () => {
    const job = JSON.parse(inp);
    let r;
    try { r = playGame(job); } catch (e) { r = { error: String(e && e.stack || e), job }; }
    process.stdout.write(JSON.stringify(r));
  });
} else {
  const jobs = JSON.parse(fs.readFileSync(flags["jobs-file"], "utf8"));
  const out = flags.out;
  let res = [];
  // resume: skip jobs already in the output file
  if (fs.existsSync(out) && flags.resume) res = JSON.parse(fs.readFileSync(out, "utf8"));
  const doneKey = new Set(res.map((r) => JSON.stringify([r.map, r.facs, r.seed, r.tag])));
  const todo = jobs.filter((j) => !doneKey.has(JSON.stringify([j.map, j.facs, j.seed, j.tag])));
  let next = 0, running = 0, fin = 0;
  const nj = Math.min(Number(flags.jobs || 6), todo.length);
  const t0 = Date.now();
  const launch = () => {
    while (running < nj && next < todo.length) {
      const job = todo[next++]; running++;
      const child = cp.spawn(process.execPath, [__filename, dir, "_game"], { stdio: ["pipe", "pipe", "inherit"] });
      let buf = "";
      child.stdout.on("data", (d) => { buf += d; });
      child.on("close", (code) => {
        running--; fin++;
        let r;
        try { r = JSON.parse(buf); } catch (e) { r = { error: "exit " + code, job }; }
        res.push(r);
        fs.writeFileSync(out, JSON.stringify(res));
        process.stderr.write(`\r${fin}/${todo.length} ${Math.round((Date.now() - t0) / 1000)}s  `);
        if (fin === todo.length) process.stderr.write("\ndone\n"); else launch();
      });
      child.stdin.end(JSON.stringify(job));
    }
  };
  launch();
}
