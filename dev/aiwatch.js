// AI watchdog: plays computer-player games headless, watches them for bad behaviour and scores scenario tests.
//
//   node dev/aiwatch.js suite [--maps CF,IE,TF,FB,HX,WL] [--seeds 1,2,3] [--minutes 30] [--levels hard] [--jobs 6]
//       AI-vs-AI games on every map; prints the problems found, ranked by how often they occur.
//   node dev/aiwatch.js scen [--names airharass,cloak,...] [--seeds 1,2] [--levels hard] [--facs concord,court]
//       scripted opponents (a learner who never attacks early, air harassment, cloaked raiders, mines, a massed unit, a turtle, a drop, a boss, a fleet of
//       Dreadnoughts) against
//       the AI in seat 0; prints pass / fail with the numbers behind each verdict.
//   node dev/aiwatch.js ladder [--pairs hard:normal,normal:easy] [--games 12] [--maps CF,IE] [--minutes 30] [--facs concord,court] [--seed0 100] [--strats mech,mech]
//       win rates between levels (factions and seats alternate).
//   node dev/aiwatch.js report results.json        (print the report for a suite saved with --out)
//   node dev/aiwatch.js levels results.json ...    (how each level played and attacked, for a ladder saved with --out: first attack,
//       bank at 5/10/15 min, supply blocked, idle production, workers, second base, army; also printed after a ladder)
//   node dev/aiwatch.js run --map CF --n 2 --seed 1 --minutes 30 --levels hard,hard --facs concord,court [--scenario x] [--verbose]
//       one game; prints its result as JSON (the other modes run this in child processes).
// Common: --dir <repo> (default: the parent of dev/), --json (raw results), --jobs N (parallel games, default 6).
//
// What it watches (sampled once a game second):
//   stuck      units holding a move / attack / build / gather order that have not moved a tile for 15 s (not fighting)
//   idle_foe   armed units idle away from home with an enemy fighter in view
//   free hits  damage taken from attackers the player never hurt back (by kind: aircraft, cloaked, outranged, towers),
//              until the player is beaten (beaten_at)
//   reaction   seconds from first seeing an armed enemy aircraft / a cloaked enemy to owning anti-air / a detector
//   economy    idle worker time, supply-blocked time, resource float, when each further base finished
//   placement  buildings put down beside ramps or bridges, or in a mining lane; ground units walled in
//   stalemate  games without a winner at the time limit, with each side's state at the end
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process"), os = require("os");

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      if (i + 1 < argv.length && !argv[i + 1].startsWith("--")) o[k] = argv[++i]; else o[k] = true;
    } else o._.push(a);
  }
  return o;
}

// ------------------------------------------------------------------------------------------------ one game
// Takes one skill of a level away from one computer player, to measure what it is worth (ladder --pairs
// hard~kite:hard). A SKILL key or a LEVELS key falls back to Normal's value; "scout" scouts as Normal does; "init"
// picks the opening and the first scout as Normal; "micro", "harass", "drops", "flare", "safety", "relics",
// "detection", "adapt_build" switch that part of think() off; "stratw" (see runGame) picks the plan by Normal's weights;
// "plan=rush" (see runGame) makes that player play the rush plan (or any plan of its faction's by name); "flee=0" (any
// SKILL key) sets that value.
function ablate(ai, off) {
  const SK = SIM.SKILL, LV = SIM.LEVELS;
  const meth = { micro: "micro", harass: "harass_think", drops: "drop_think", flare: "flare_think", safety: "worker_safety",
                 relics: "relics_think", detection: "detection", adapt_build: "adapt_build" };
  for (const k of off) {
    if (/^op(standard|greedy|aggressive)$/.test(k)) {
      // "hard~opaggressive": that opening in every game (its timing as tac_init sets it)
      const f = ai.tac_init, op = k.slice(2);
      ai.tac_init = function () {
        if (this.sk) return; f.call(this);
        if (op === "aggressive" && this.opening !== op) this.timing = { name: "early", sup: Math.round(this.g.rng.uniform(10, 14)), by: 270 };
        else if (this.opening === "aggressive" && op !== "aggressive") { const T0 = SIM.TIMINGS && SIM.TIMINGS[this.strat]; this.timing = T0 ? Object.assign({}, this.g.rng.choice(T0)) : null; }
        this.opening = this.stat.opening = op;
      };
    } else if (/^\w+=[-\w.]+$/.test(k) && k.split("=")[0] in SK.hard) {
      // "hard~flee=0": that SKILL value instead of the level's own
      const [kk, v] = k.split("="), f = ai.tac_init;
      const val = v === "true" ? true : v === "false" ? false : isNaN(Number(v)) ? v : Number(v);
      ai.tac_init = function () { if (this.sk) return; f.call(this); this.sk = Object.assign({}, this.sk, { [kk]: val }); this.tok = this.sk.burst; };
    } else if (meth[k]) {
      const m = meth[k];
      ai[m] = m === "detection" || m === "adapt_build" ? function () { return arguments[m === "detection" ? 5 : 2] ?? [0, 0]; } : function () {};
    } else if (k === "scout") {
      const f = ai.scout_think;
      ai.scout_think = function (...a) { const l = this.level; this.level = "normal"; try { return f.apply(this, a); } finally { this.level = l; } };
    } else if (k === "init") {
      const f = ai.tac_init;
      ai.tac_init = function () { if (this.sk) return; const l = this.level; this.level = "normal"; f.call(this); this.level = l; this.sk = SK[l]; this.tok = this.sk.burst; };
    } else if (k in LV.normal || k === "wcap") {
      const c = ai.cfg = Object.assign({}, ai.cfg);
      if (k === "period") ai.period = Math.round(ai.period * LV.normal.period / c.period);
      if (LV.normal[k] === undefined) delete c[k]; else c[k] = LV.normal[k];
    } else if (k in SK.hard || k === "apm") {
      const f = ai.tac_init;
      ai.tac_init = function () {
        if (this.sk) return; f.call(this);
        const s = this.sk = Object.assign({}, this.sk);
        for (const kk of k === "apm" ? ["apm", "burst"] : [k]) { if (SK.normal[kk] === undefined) delete s[kk]; else s[kk] = SK.normal[kk]; }
        this.tok = s.burst;
      };
    } else throw new Error("ablate: unknown skill " + k);
  }
}

function runGame(opt) {
  const dir = path.resolve(opt.dir || path.join(__dirname, ".."));
  const map = opt.map || "CF", n = Number(opt.n || 2), minutes = Number(opt.minutes || 30), seed0 = Number(opt.seed || 1);
  globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
  globalThis.self = globalThis;
  let seed = seed0 >>> 0;
  Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
  const SIM = globalThis.SIM, { Game, AI, CourtAI, MAPS } = SIM;
  const T = 32, TICK = 30;
  const levels = String(opt.levels || "hard").split(",");
  const facsArg = opt.facs ? String(opt.facs).split(",") : null;
  const defFacs = ["concord", "court", "court", "concord", "concord", "court"];
  const facs = [], lv = [];
  for (let i = 0; i < n; i++) { facs.push(facsArg ? facsArg[i % facsArg.length] : defFacs[(i + seed0) % 6]); lv.push(levels[i % levels.length]); }
  // teams: --teams 0,0,1,1 ; default: free-for-all for 2 and 3, two teams for 4, three teams of two for 6 (ffa with --ffa)
  let teams = null;
  if (opt.teams) teams = String(opt.teams).split(",").map(Number);
  else if (!opt.ffa && n === 4) teams = [0, 0, 1, 1];
  else if (!opt.ffa && n === 6) teams = [0, 1, 2, 0, 1, 2];
  const strats = opt.strats ? String(opt.strats).split(",") : [];
  const scen = opt.scenario ? SCENARIOS[opt.scenario] : null;
  if (opt.scenario && !scen) throw new Error("unknown scenario " + opt.scenario);
  const slots = [];
  for (let i = 0; i < n; i++) slots.push(["AI" + i, true, facs[i], teams ? teams[i] : null]);
  let over = null;
  const g = new Game(slots, () => {}, (m) => { if (m && m.t === "over") over = m; }, seed0, map);
  const W = Math.round(Math.sqrt(g.terrain.length)), H = W;
  const ais = [];
  for (let i = 0; i < n; i++) {
    if (scen && i > 0 && scen.opp === "dummy") { ais.push(null); continue; }
    const lvl = scen && i > 0 ? (scen.oppLevel || "normal") : lv[i];
    // "hard~kite~micro": a level with some of what sets it above Normal taken away (see ablate)
    const [lv0, ...off] = String(lvl).split("~");
    let st = strats[i] || null;
    if (off.includes("stratw") && !st && facs[i] !== "court") {
      // the plan picked by Normal's weights, from a draw of our own (the game's own draws then differ, as any change)
      const w = SIM.STRAT_W, ks = Object.keys(AI.PLANS), tot = ks.reduce((s, k) => s + (w[k] ?? 1), 0);
      let r = (((seed0 * 2654435761 + i * 40503) >>> 0) / 4294967296) * tot;
      st = ks.find(k => (r -= (w[k] ?? 1)) < 0) || ks[0];
    }
    // ("normal~plan=rush": that plan, for the faction that has it)
    const pk = off.find(k => k.startsWith("plan="));
    if (pk && !st && (facs[i] === "court" ? CourtAI : AI).PLANS[pk.slice(5)]) st = pk.slice(5);
    const ai = new (facs[i] === "court" ? CourtAI : AI)(g, i, lv0, st);
    if (off.length) { ablate(ai, off.filter(k => k !== "stratw" && !k.startsWith("plan="))); ai.lvtag = lvl; }
    ais.push(ai);
  }
  g.ai = ais.filter(a => a);
  const BLDS = GAME_DATA.buildings, UNITS = GAME_DATA.units, FACTIONS = GAME_DATA.factions;
  const isWorker = (e) => (e.data.tags || []).includes("worker");
  const armed = (e) => !e.is_bld && !e.is_res && !isWorker(e) && ((e.data.dmg || 0) > 0 || e.data.lightning);
  const mins = (t) => +(t / TICK / 60).toFixed(2);

  // ---- observers
  const P = g.players.map((p, i) => ({
    idx: i, faction: p.faction, level: ais[i] ? (ais[i].lvtag || ais[i].level) : "dummy", strat: ais[i] ? ais[i].strat : "-",
    stuck: [], stuck_s: 0, stuck_q_s: 0, stuck_w_s: 0, idle_why: {}, idle_min: [], idle_foe_s: 0, idle_foe_by: {}, away_idle_s: 0,
    worker_s: 0, worker_idle_s: 0, idle_by: {}, blocked_s: 0, float_main: 0, float_tech: 0, float_n: 0, float_hi_s: 0,
    bases: [], near_ramp: [], in_lane: [], boxed_s: 0, boxed: [],
    air_seen: null, aa_at: null, cloak_seen: null, det_at: null, aa_share_sum: 0, aa_share_n: 0,
    att_idle_s: 0, attack_s: 0, modes: {}, peak_sup: 0, last_dmg: 0, dead_at: null, had_hall: false, nohall_at: null, beaten_at: null,
    workers_lost: 0, blds_lost: 0,
    // (level behaviour, for the levels table: first attack, bank, workers and army at set minutes, idle production)
    first_att: null, att_win: [0, 0], at: {}, prod_idle_s: 0, prod_s: 0,
  }));
  const dealt = new Map();        // "owner:targetId" -> damage that owner did to that entity
  const taken = new Map();        // "victimOwner:attackerId" -> {dmg, kind, air, cloak, bld, owner, range}
  const realDamage = g.damage;
  g.damage = function (t, amount, src_owner, ap, attacker) {
    const hp0 = t.hp;
    realDamage.call(this, t, amount, src_owner, ap, attacker);
    const d = hp0 - t.hp;
    if (!(d > 0) || t.owner < 0 || src_owner == null || src_owner < 0 || !this.hostile(src_owner, t.owner)) return;
    P[src_owner].last_dmg = this.tick;
    if (!t.is_bld && isWorker(t)) lastHit.set(t.id, this.tick);
    // first attack: 300 damage within 20 s by army units in the victim's base (within 30 tiles of one of its halls)
    const pa = P[src_owner];
    if (pa.first_att == null && attacker && !attacker.is_bld && !isWorker(attacker) && (hallCache[t.owner] || []).some(h => Math.hypot(h.x - t.x, h.y - t.y) < 30 * T)) {
      const w = Math.floor(this.tick / (20 * TICK));
      if (pa.att_win[0] !== w) pa.att_win = [w, 0];
      pa.att_win[1] += d;
      if (pa.att_win[1] >= 300) pa.first_att = mins(this.tick);
    }
    const k1 = src_owner + ":" + t.id;
    dealt.set(k1, (dealt.get(k1) || 0) + d);
    // (not once the victim is beaten: then the hits are a base being finished off, not an army standing under fire)
    if (attacker && attacker.id != null && P[t.owner].beaten_at == null) {
      const k2 = t.owner + ":" + attacker.id;
      let r = taken.get(k2);
      if (!r) {
        r = { dmg: 0, kind: attacker.kind, air: !!attacker.air, cloak: false, bld: !!attacker.is_bld, owner: src_owner, victim: t.owner, id: attacker.id };
        taken.set(k2, r);
      }
      r.dmg += d;
      // (by what the victim was doing: its army's mode, and buildings apart)
      const md = (t.is_bld ? "bld:" : "") + (ais[t.owner] ? ais[t.owner].mode : "-");
      (r.by = r.by || {})[md] = (r.by[md] || 0) + d;
      if (this.cloaked(attacker) && !this.detected_by(t.owner, attacker)) r.cloak = true;
    }
  };
  const track = new Map();        // unit id -> {x, y, t0, rep}
  const lastHit = new Map();      // worker id -> tick of the last damage it took (a worker gone right after was killed)
  const workerIds = P.map(() => new Set());
  const seenBld = new Set();
  const terr = g.terrain;
  const nearTerr = (b, codes, m) => {
    for (let y = b.oy - m; y < b.oy + b.h + m; y++) for (let x = b.ox - m; x < b.ox + b.w + m; x++) {
      if (x >= 0 && y >= 0 && x < W && y < H && codes.includes(terr[y * W + x])) return true;
    }
    return false;
  };
  const segHitsRect = (x1, y1, x2, y2, b, pad) => {
    // does the segment pass through building b's rectangle (tiles, grown by pad)?
    const rx0 = b.ox - pad, ry0 = b.oy - pad, rx1 = b.ox + b.w + pad, ry1 = b.oy + b.h + pad;
    for (let k = 0; k <= 24; k++) {
      const x = x1 + (x2 - x1) * k / 24, y = y1 + (y2 - y1) * k / 24;
      if (x > rx0 && x < rx1 && y > ry0 && y < ry1) return true;
    }
    return false;
  };
  const hallCache = [];           // each player's town halls, as of the last sample
  const hallsOf = (i) => { const out = []; for (const e of g.ents.values()) if (e.owner === i && e.is_bld && e.data.townhall) out.push(e); return out; };
  const events = [];
  const log = (s) => { if (opt.verbose) console.error(`[${mins(g.tick)}] ${s}`); };

  function sample() {
    const now = g.tick;
    for (let i = 0; i < P.length; i++) hallCache[i] = hallsOf(i);
    const byOwner = P.map(() => []), resAll = [], resOk = P.map(() => null);
    for (const e of g.ents.values()) {
      if (e.owner >= 0 && !e.dead) byOwner[e.owner].push(e);
      if (e.is_res && !e.dead && !(e.amount <= 0)) resAll.push(e);
    }
    // beaten: one town hall at most and under 10 supply of army, while an enemy has 60 or more (a recovery resets it)
    const armySup = byOwner.map(l => l.reduce((s, e) => s + (armed(e) ? (e.data.supply || 0) : 0), 0));
    for (const ps of P) {
      if (!g.players[ps.idx].alive) continue;
      const halls = byOwner[ps.idx].filter(e => e.is_bld && e.data.townhall).length;
      const top = Math.max(0, ...P.filter(q => g.hostile(ps.idx, q.idx) && g.players[q.idx].alive).map(q => armySup[q.idx]));
      if (halls <= 1 && armySup[ps.idx] < 10 && top >= 60) { if (ps.beaten_at == null) ps.beaten_at = now; }
      else if (halls > 1 || armySup[ps.idx] >= 20) ps.beaten_at = null;
    }
    for (const ps of P) {
      const p = g.players[ps.idx], mine = byOwner[ps.idx], ai = ais[ps.idx];
      if (!p.alive) { if (ps.dead_at == null) ps.dead_at = now; continue; }
      const halls = mine.filter(e => e.is_bld && e.data.townhall);
      // clean-up time: from the moment a player who had a hall has none left (a new one resets it) to its defeat
      if (halls.length) { ps.had_hall = true; ps.nohall_at = null; } else if (ps.had_hall && ps.nohall_at == null) ps.nohall_at = now;
      if (!ai) continue;
      const enemies = [];
      for (const q of P) if (g.hostile(ps.idx, q.idx)) for (const e of byOwner[q.idx]) if (!e.is_bld && !e.hidden) enemies.push(e);
      const farFromHome = (u) => !halls.some(h => Math.hypot(u.x - h.x, u.y - h.y) < 22 * T);
      let sup = 0, aa = 0;
      // new buildings: placement checks
      for (const b of mine) {
        if (!b.is_bld || seenBld.has(b.id)) continue;
        seenBld.add(b.id);
        if (b.data.townhall) continue;
        if (b.kind === "mine" || b.kind === "bulb" || b.kind === "thornwall" || b.kind === "pump") continue;
        if (nearTerr(b, [4, 6], 1)) ps.near_ramp.push([b.kind, b.ox, b.oy, mins(now)]);
        for (const h of halls) {
          if (Math.hypot(h.x - b.x, h.y - b.y) > 14 * T) continue;
          for (const r of g.ents.values()) {
            if (!r.is_res || Math.hypot(r.x - h.x, r.y - h.y) > 12 * T) continue;
            if (segHitsRect(h.x / T, h.y / T, r.x / T, r.y / T, b, 0.3)) { ps.in_lane.push([b.kind, b.ox, b.oy, mins(now)]); break; }
          }
        }
      }
      // workers killed (a Sprig that became a building is not a loss)
      for (const id of workerIds[ps.idx]) {
        if (g.ents.has(id)) continue;
        workerIds[ps.idx].delete(id);
        if (now - (lastHit.get(id) ?? -1e9) < 3 * TICK) ps.workers_lost += 1;
      }
      for (const u of mine) if (!u.is_bld && isWorker(u)) workerIds[ps.idx].add(u.id);
      const done_halls = halls.filter(h => h.done).length;
      while (ps.bases.length < done_halls) ps.bases.push(mins(now));
      for (const u of mine) {
        if (u.is_bld) continue;
        if (u.hidden || u.inside != null) { track.delete(u.id); continue; }
        const w = isWorker(u);
        if (w) {
          ps.worker_s += 1;
          if (u.order == null) {
            ps.worker_idle_s += 1; const rr = ai && ai.role && ai.role.get(u.id); const k = rr ? rr.r : "none"; ps.idle_by[k] = (ps.idle_by[k] || 0) + 1;
            // (why, and when: a role of the AI's; no finished hall; nothing left to gather at any finished hall; the
            // attention of an easy or normal player lapsed; else idle with work at hand)
            // (dry: no patch of its main resource left at any finished hall: coal for the Concord, vents for the Court)
            const mk = g.players[ps.idx].faction === "court" ? "vent" : "coal";
            if (resOk[ps.idx] == null) resOk[ps.idx] = hallsOf(ps.idx).some(h => h.done && resAll.some(r => r.kind === mk && Math.hypot(r.x - h.x, r.y - h.y) < 12 * T));
            const why = rr ? rr.r : !hallsOf(ps.idx).length ? "nohall" : !resOk[ps.idx] ? "dry" : ai && ai.sk && ai.sk.lapse && ai.lap_on === false ? "lapse" : "spare";
            ps.idle_why[why] = (ps.idle_why[why] || 0) + 1;
            const mn = Math.floor(now / (60 * TICK)); ps.idle_min[mn] = (ps.idle_min[mn] || 0) + 1;
          }
        }
        const arm = armed(u);
        if (arm) { sup += u.data.supply || 0; if (g.can_engage(u, { air: true })) aa += u.data.supply || 0; }
        // stuck: wants to go somewhere, isn't fighting, hasn't moved a tile for 15 s
        const o = u.order;
        const fighting = u.target != null || now - u.shot_tick < 5 * TICK || u.working;
        const wants = o && ["move", "amove", "attack", "patrol", "build", "repair", "capture", "board", "follow", "pickup", "unload", "sacrifice", "gather"].includes(o.t)
          && !fighting && !u.rooted && !(u.root_tr > 0) && !(o.t === "gather" && ["mining", "drinking", "in_pump"].includes(u.gs))
          && !(o.t === "follow" && g.ents.get(o.id) && Math.hypot(g.ents.get(o.id).x - u.x, g.ents.get(o.id).y - u.y) < 5 * T);   // (beside the unit it follows: it is where it should be)
        let tr = track.get(u.id);
        if (!tr) { tr = { x: u.x, y: u.y, t0: now, rep: false }; track.set(u.id, tr); }
        if (!wants || Math.hypot(u.x - tr.x, u.y - tr.y) > T) { tr.x = u.x; tr.y = u.y; tr.t0 = now; tr.rep = false; }
        else if (now - tr.t0 >= 15 * TICK) {
          ps.stuck_s += 1;
          // (split: workers waiting their turn at a busy patch, other workers, and the rest)
          if (o.t === "gather" && u.gres != null && g.ents.get(u.gres) && g.edge_dist(u, g.ents.get(u.gres)) < 1.6 * T) ps.stuck_q_s += 1;
          else if (w) ps.stuck_w_s += 1;
          if (!tr.rep) {
            tr.rep = true;
            const tg = o.id != null ? g.ents.get(o.id) : null;
            const res = o.t === "gather" ? g.ents.get(u.gres) : null;
            ps.stuck.push({ q: !!(res && g.edge_dist(u, res) < 1.6 * T) || undefined, t: mins(now), kind: u.kind, o: o.t, x: Math.round(u.x / T), y: Math.round(u.y / T), terr: terr[Math.floor(u.y / T) * W + Math.floor(u.x / T)],
                            to: o.x != null ? [Math.round(o.x / T), Math.round(o.y / T)] : (tg ? [tg.kind, Math.round(tg.x / T), Math.round(tg.y / T)] : (o.kind || null)),
                            mode: ai.mode, role: ai.role && ai.role.get(u.id) ? ai.role.get(u.id).r : null });
            if (opt.verbose) {
              const near = [];
              for (const e of g.ents.values()) if (e !== u && !e.is_res && !e.dead && Math.hypot(e.x - u.x, e.y - u.y) < 2.5 * T) near.push(e.kind + (e.owner === u.owner ? "" : "!") + (e.is_bld ? "" : ":" + (e.order ? e.order.t : "idle")));
              log(`stuck p${ps.idx} ${u.kind}#${u.id} at ${(u.x / T).toFixed(1)},${(u.y / T).toFixed(1)} order ${JSON.stringify(o)} path ${u.path ? u.path.length : 0} pend ${u.path_pending} stuck ${u.stuck} gs ${u.gs}`
                + (o.t === "build" && o.kind && !("bid" in o) ? ` can_place ${g.can_place(o.kind, o.tx, o.ty, u.owner)}` : "") + ` near [${near.join(" ")}]` + ` pathto ${JSON.stringify(u.path.slice(0, 2).map(p => [+(p[0] / T).toFixed(2), +(p[1] / T).toFixed(2)]))} goal ${u.path_goal ? [+(u.path_goal[0] / T).toFixed(2), +(u.path_goal[1] / T).toFixed(2)] : null} blocked ${u.blocked} cv ${u.cvx},${u.cvy}`);
              if (opt.evalstuck) { try { console.error("      eval:", eval(String(opt.evalstuck))); } catch (e) { console.error("      eval failed:", e); } }   // (g, u, o, T, W in scope)
              if (opt.grid) {
                const tx0 = Math.floor(u.x / T), ty0 = Math.floor(u.y / T);
                for (let y = ty0 - 5; y <= ty0 + 5; y++) { let row = ""; for (let x = tx0 - 7; x <= tx0 + 7; x++) row += x < 0 || y < 0 || x >= W || y >= H ? "#" : (x === tx0 && y === ty0 ? "@" : String(g.block[y * W + x] || ".")); console.error("      " + row + "  y=" + y); }
              }
            }
          }
        }
        if (arm && o == null && u.target == null && farFromHome(u)) {
          const sight = (u.data.sight || 8) * T;
          if (enemies.some(e => armed(e) && Math.hypot(e.x - u.x, e.y - u.y) < sight && g.visible_to(ps.idx, e))) {
            ps.idle_foe_s += 1;
            // (which units, in which role of the AI's, in which mode of its army)
            const rr = ai && ai.role && ai.role.get(u.id), k = u.kind + "/" + (rr ? rr.r : "-") + "/" + (ai ? ai.mode : "-");
            ps.idle_foe_by[k] = (ps.idle_foe_by[k] || 0) + 1;
          }
          else if (ai.mode !== "attack" && !(ai.role && ai.role.has(u.id))) {
            const [rx, ry] = ai.rally_point(halls[0] || u);
            if (Math.hypot(u.x - rx, u.y - ry) > 30 * T) ps.away_idle_s += 1;
          }
        }
      }
      ps.peak_sup = Math.max(ps.peak_sup, sup);
      // reaction to aircraft and to cloaked units
      if (ps.air_seen == null && enemies.some(e => e.air && armed(e) && g.visible_to(ps.idx, e))) ps.air_seen = now;
      const eair = enemies.filter(e => e.air && armed(e)), eair_sup = eair.reduce((s, e) => s + (e.data.supply || 0), 0);
      const has_aa = mine.some(e => (e.is_bld ? e.done && e.data.dmg : armed(e)) && g.can_engage(e, { air: true }));
      if (ps.air_seen != null && ps.aa_at == null && has_aa) ps.aa_at = now;
      if (eair_sup >= 6 && sup > 0 && ps.air_seen != null) { ps.aa_share_sum += Math.min(1, aa / Math.max(1, eair_sup * 1.2)); ps.aa_share_n += 1; }
      if (ps.cloak_seen == null) {
        const vis = g.vision[ps.idx];
        if (enemies.some(e => g.cloaked(e) && vis[Math.floor(e.y / T) * W + Math.floor(e.x / T)])) ps.cloak_seen = now;
      }
      if (ps.cloak_seen != null && ps.det_at == null && mine.some(e => e.data.detect && (!e.is_bld || e.done))) ps.det_at = now;
      // economy
      const main = FACTIONS[p.faction].main === "coal" ? p.coal : p.aether, tech = FACTIONS[p.faction].main === "coal" ? p.aether : p.coal;
      if (p.used >= p.cap && p.cap < 200 && main >= 100) ps.blocked_s += 1;
      // production buildings with nothing in their queue while there is money for a unit (150 of the main
      // resource; a Brood Hollow: with its charges full): idle by neglect, not for want of money
      for (const b of mine) {
        if (!b.is_bld || !b.done || b.data.townhall) continue;
        if (b.data.trains && b.data.trains.length) { ps.prod_s += 1; if (main >= 150 && !(b.queue && b.queue.length)) ps.prod_idle_s += 1; }
        else if (b.data.brood) { ps.prod_s += 1; if (main >= 150 && b.charges >= b.data.brood.max - 1e-6) ps.prod_idle_s += 1; }
      }
      for (const m of [5, 6, 10, 15, 20]) {
        if (ps.at[m] || now < m * 60 * TICK) continue;
        ps.at[m] = { coal: Math.round(p.coal), aether: Math.round(p.aether), workers: mine.filter(e => !e.is_bld && isWorker(e)).length, army: sup, used: p.used, cap: p.cap };
      }
      if (now > 5 * 60 * TICK) { ps.float_main += main; ps.float_tech += tech; ps.float_n += 1; if (main > 1000) ps.float_hi_s += 1; }
      ps.modes[ai.mode] = (ps.modes[ai.mode] || 0) + 1;
      if (ai.mode === "attack") { ps.attack_s += 1; if (now - ps.last_dmg > 60 * TICK && now - (ai.attack_t || 0) > 90 * TICK) ps.att_idle_s += 1; }
    }
    // walled-in units, once every 20 s
    if (now % (20 * TICK) === 0) {
      for (const ps of P) {
        if (!ais[ps.idx] || !g.players[ps.idx].alive) continue;
        const halls = hallsOf(ps.idx);
        if (!halls.length) continue;
        const reach = new Uint8Array(W * H), q = [];
        // from the open ground around the map's middle (where armies meet), over tiles free of terrain and buildings
        const [sx, sy] = g.nearest_free(Math.floor(W / 2), Math.floor(H / 2), 40);
        q.push(sy * W + sx); reach[sy * W + sx] = 1;
        for (let h = 0; h < q.length; h++) {
          const i = q[h], x = i % W, y = (i - x) / W;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx, ny = y + dy, j = ny * W + nx;
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || reach[j] || g.block[j]) continue;
            reach[j] = 1; q.push(j);
          }
        }
        for (const u of byOwner[ps.idx]) {
          if (u.is_bld || u.air || u.hidden || u.inside != null) continue;
          if (u.order && u.order.t === "gather" && ["mining", "drinking", "in_pump"].includes(u.gs)) continue;      // (a worker at its patch may stand on the resource's own tiles)
          const tx = Math.floor(u.x / T), ty = Math.floor(u.y / T);
          let ok = false;
          for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1; dx++) if (reach[(ty + dy) * W + tx + dx]) { ok = true; break; }
          if (!ok) { ps.boxed_s += 20; if (ps.boxed.length < 6) ps.boxed.push([u.kind, tx, ty, mins(now)]); }
        }
      }
    }
  }

  // ---- scenario plumbing
  const ctx = {
    g, ais, P, T, TICK, W, H, UNITS, BLDS, mins, armed, isWorker, opt, log, me: 0, opp: 1, notes: {}, taken, dealt,
    home: (i) => hallsOf(i)[0],
    units: (i, f) => { const out = []; for (const e of g.ents.values()) if (e.owner === i && !e.is_bld && !e.dead && (!f || f(e))) out.push(e); return out; },
    blds: (i, f) => { const out = []; for (const e of g.ents.values()) if (e.owner === i && e.is_bld && !e.dead && (!f || f(e))) out.push(e); return out; },
    spawn(owner, kind, count, x, y) {
      const out = [];
      for (let k = 0; k < count; k++) {
        const a = k * 2.4, r = 18 + 9 * Math.sqrt(k);
        let px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        if (!UNITS[kind].tags.includes("air")) {
          const [tx, ty] = g.nearest_free(Math.floor(px / T), Math.floor(py / T));
          px = (tx + 0.5) * T + (k % 3 - 1) * 5; py = (ty + 0.5) * T + ((k >> 1) % 3 - 1) * 5;
        }
        const u = g.spawn_unit(kind, owner, px, py);
        out.push(u);
        if (ais[owner] && ais[owner].role) ais[owner].role.set(u.id, { r: "script", t: g.tick });
        else if (ais[owner]) { ais[owner].tac_init(); ais[owner].role.set(u.id, { r: "script", t: g.tick }); }
      }
      return out;
    },
    cmd: (owner, m) => g.handle_cmd(owner, m),
    alive: (list) => list.filter(u => !u.dead && g.ents.has(u.id)),
    workers: (i) => ctx.units(i, isWorker),
    mineral_line(i) {
      // the middle of seat i's workers (its mining line)
      const ws = ctx.workers(i).filter(w => w.order && w.order.t === "gather");
      const h = ctx.home(i);
      if (!ws.length) return h ? [h.x, h.y] : [W * T / 2, H * T / 2];
      return [ws.reduce((s, w) => s + w.x, 0) / ws.length, ws.reduce((s, w) => s + w.y, 0) / ws.length];
    },
  };
  if (scen && scen.setup) scen.setup(ctx);

  // ---- the game loop
  const ticks = Math.round(minutes * 60 * TICK);
  let worst = 0, total = 0, maxUnits = 0, err = null;
  const t0 = Date.now(), cpu0 = process.cpuUsage();
  try {
    for (let t = 0; t < ticks; t++) {
      const a = process.hrtime.bigint();
      g.step();
      const ms = Number(process.hrtime.bigint() - a) / 1e6;
      total += ms; if (ms > worst) worst = ms;
      if (g.tick % TICK === 0) {
        sample();
        if (scen && scen.tick) scen.tick(ctx);
        if (scen && scen.opp === "dummy") {
          // the scripted side's town hall can't fall: the game goes on until the time limit or the AI's defeat
          for (const h of hallsOf(1)) h.hp = h.maxhp;
        }
      }
      if (g.tick % 300 === 0) {
        let u = 0; for (const e of g.ents.values()) if (!e.is_bld && !e.is_res && !e.dead) u++;
        maxUnits = Math.max(maxUnits, u);
        if (opt.verbose) log(P.map(ps => { const p = g.players[ps.idx], ai = ais[ps.idx]; return `p${ps.idx} ${p.used}/${p.cap} w${ctx.workers(ps.idx).length} c${Math.round(p.coal)} a${Math.round(p.aether)} ${ai ? ai.mode + (ai._cloak ? " CLOAK" : "") + (ai.e_air ? " air" + ai.e_air + "/aa" + Math.round(ai.aa_sup) : "") + " det" + (ai.det_units || 0) : ""}` + (opt.debug && ai ? "\n      " + ai.debug() + "\n" : ""); }).join(" | "));
      }
      if (g.over || over || (scen && ctx.done)) break;
    }
  } catch (e) { err = String(e && e.stack || e); }
  let nan = 0;
  for (const e of g.ents.values()) if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) nan++;

  // ---- free hits: attackers that did real damage to a player who never hurt them back
  const free = P.map(() => ({})), free_by = P.map(() => ({}));
  for (const r of taken.values()) {
    if (r.dmg < 120 || r.kind === "mine") continue;
    const back = dealt.get(r.victim + ":" + r.id) || 0;
    if (back >= 0.1 * r.dmg) continue;
    // (from the ground only artillery counts: troops shot by an archer they never reached are an ordinary lost fight)
    const range = (UNITS[r.kind] || BLDS[r.kind] || {}).range || 0;
    if (!r.cloak && !r.air && !r.bld && range < 8) continue;
    const cls = r.cloak ? "cloaked" : r.air ? "air" : r.bld ? "tower" : "siege";
    const k = cls + ":" + r.kind;
    free[r.victim][k] = Math.round((free[r.victim][k] || 0) + r.dmg);
    for (const md in r.by || {}) free_by[r.victim][md] = Math.round((free_by[r.victim][md] || 0) + r.by[md]);
  }
  const res = {
    map, n, seed: seed0, ticks: g.tick, minutes: mins(g.tick), winner: over ? over.winner : null, winners: over ? over.winners : null,
    // (avg_ms from CPU time, so a busy machine doesn't inflate it; it includes this tool's own sampling)
    avg_ms: +((process.cpuUsage(cpu0).user / 1000) / Math.max(1, g.tick)).toFixed(3), worst_ms: +worst.toFixed(1), maxUnits, nan, err, wall_s: +((Date.now() - t0) / 1000).toFixed(1),
    teams, scenario: opt.scenario || null,
    players: P.map((ps, i) => {
      const p = g.players[i], ai = ais[i];
      const mine = []; for (const e of g.ents.values()) if (e.owner === i && !e.dead) mine.push(e);
      const halls = mine.filter(e => e.is_bld && e.data.townhall);
      let left = 0;
      for (const e of g.ents.values()) if (e.is_res && e.amount > 0 && halls.some(h => Math.hypot(e.x - h.x, e.y - h.y) < 13 * T)) left += e.amount;
      return {
        idx: i, faction: ps.faction, level: ps.level, strat: ps.strat, alive: p.alive, dead_at: ps.dead_at != null ? mins(ps.dead_at) : null,
        nohall_at: ps.nohall_at != null ? mins(ps.nohall_at) : null, beaten_at: ps.beaten_at != null ? mins(ps.beaten_at) : null,
        left_blds: p.alive ? mine.filter(e => e.is_bld && e.kind !== "mine" && e.kind !== "bulb").map(e => `${e.kind}@${Math.round(e.x / T)},${Math.round(e.y / T)}`) : [],
        killed: Math.round(p.killed || 0), lost: Math.round(p.lost || 0), used: p.used, cap: p.cap, coal: Math.round(p.coal), aether: Math.round(p.aether),
        mined: p.mined.map(Math.round), peak_sup: ps.peak_sup,
        army_sup: mine.filter(armed).reduce((s, e) => s + (e.data.supply || 0), 0), workers: mine.filter(e => !e.is_bld && isWorker(e)).length,
        halls: halls.length, res_left: Math.round(left), mode: ai ? ai.mode : null, threshold: ai ? ai.threshold : null,
        stuck: ps.stuck, stuck_s: ps.stuck_s, stuck_q_s: ps.stuck_q_s, stuck_w_s: ps.stuck_w_s, idle_why: ps.idle_why, idle_min: ps.idle_min, idle_foe_by: ps.idle_foe_by, idle_foe_s: ps.idle_foe_s, away_idle_s: ps.away_idle_s,
        worker_idle: ps.worker_s ? +(ps.worker_idle_s / ps.worker_s).toFixed(4) : 0, idle_by: ps.idle_by, blocked_s: ps.blocked_s,
        float_main: ps.float_n ? Math.round(ps.float_main / ps.float_n) : 0, float_tech: ps.float_n ? Math.round(ps.float_tech / ps.float_n) : 0, float_hi_s: ps.float_hi_s,
        bases: ps.bases, near_ramp: ps.near_ramp, in_lane: ps.in_lane, boxed_s: ps.boxed_s, boxed: ps.boxed,
        air_react: ps.air_seen == null ? null : (ps.aa_at == null ? -1 : Math.round((ps.aa_at - ps.air_seen) / TICK)),
        aa_share: ps.aa_share_n ? +(ps.aa_share_sum / ps.aa_share_n).toFixed(2) : null,
        cloak_react: ps.cloak_seen == null ? null : (ps.det_at == null ? -1 : Math.max(0, Math.round((ps.det_at - ps.cloak_seen) / TICK))),
        first_att: ps.first_att, at: ps.at, prod_idle_s: ps.prod_idle_s, prod_idle: ps.prod_s ? +(ps.prod_idle_s / ps.prod_s).toFixed(3) : 0,
        att_idle_s: ps.att_idle_s, attack_s: ps.attack_s, modes: ps.modes, free: free[i], free_by: free_by[i], workers_lost: ps.workers_lost,
        summary: ai && ai.summary ? ai.summary() : null,
        // (how often the army answered guns out of its reach: AI.outranged, the shelled squad, the defence through to the guns)
        shell: ai && ai.stat ? Object.fromEntries(["outranged", "shell_in", "shell_back", "shell_strike", "shelled", "through"].map(k => [k, ai.stat[k] || 0])) : null,
        waves: ai && ai.stat ? (ai.cw && ai.wave_close ? (ai.wave_close(), ai.stat.waves) : ai.stat.waves) || [] : [],
      };
    }),
  };
  if (scen) {
    try { res.verdict = scen.verdict(ctx, res); } catch (e) { res.verdict = { pass: false, error: String(e && e.stack || e) }; }
  }
  return res;
}

// ------------------------------------------------------------------------------------------------ scenarios
// Each: the AI under test sits in seat 0, the scripted side in seat 1 (a normal AI of its own that also plays, unless
// opp: "dummy": then seat 1 has no brain and an unkillable town hall). Scripted units carry the AI role "script", which
// the seat's own AI leaves alone. verdict() returns {pass, ...numbers}.
const sec = (ctx) => ctx.g.tick / ctx.TICK;
function raidKinds(ctx, what) {
  const court = ctx.g.players[ctx.opp].faction === "court";
  if (what === "air") return court ? [["swarm", 4], ["roc", 1]] : [["gyro", 5]];
  if (what === "cloak") return [["veilblade", 4]];
  if (what === "drop") return court ? [["sentinel", 5], ["archer", 3]] : [["rifleman", 5], ["flamer", 3]];
  return [];
}
function countLosses(ctx, st) {
  // seat 0's workers and buildings lost since st was taken
  const g = ctx.g;
  const ws = ctx.workers(ctx.me).length, bl = ctx.blds(ctx.me, b => b.kind !== "mine" && b.kind !== "bulb" && b.kind !== "thornwall").length;
  return { workers: ws, blds: bl };
}
function raidScenario(what, at) {
  return {
    setup(ctx) { ctx.S = { phase: 0, raiders: [], at }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx);
      if (S.phase === 0 && t >= S.at) {
        const oh = ctx.home(ctx.opp), mh = ctx.home(ctx.me);
        if (!oh || !mh) { ctx.done = true; return; }
        S.phase = 1;
        for (const [k, n] of raidKinds(ctx, what)) S.raiders.push(...ctx.spawn(ctx.opp, k, n, oh.x, oh.y));
        S.n0 = S.raiders.length;
        S.value0 = S.raiders.reduce((s, u) => s + u.data.cost[0] + u.data.cost[1], 0);
        const [mx, my] = ctx.mineral_line(ctx.me);
        // come in from behind the mining line (away from the map's middle)
        const a = Math.atan2(my - ctx.H * ctx.T / 2, mx - ctx.W * ctx.T / 2);
        S.tx = mx; S.ty = my;
        const fx = Math.max(64, Math.min(ctx.W * ctx.T - 64, mx + Math.cos(a) * 8 * ctx.T + Math.cos(a + 1.57) * 26 * ctx.T));
        const fy = Math.max(64, Math.min(ctx.H * ctx.T - 64, my + Math.sin(a) * 8 * ctx.T + Math.sin(a + 1.57) * 26 * ctx.T));
        if (what === "drop") {
          const ship = ctx.spawn(ctx.opp, g.players[ctx.opp].faction === "court" ? "duskowl" : "dropship", 1, oh.x, oh.y)[0];
          S.ship = ship;
          for (const u of S.raiders) { u.inside = ship.id; u.hidden = true; ship.cargo.push(u.id); u.x = ship.x; u.y = ship.y; g.set_order(u, null); }
          ctx.cmd(ctx.opp, { c: "move", ids: [ship.id], x: fx, y: fy });
          ctx.cmd(ctx.opp, { c: "unload", ids: [ship.id], x: mx + Math.cos(a) * 3 * ctx.T, y: my + Math.sin(a) * 3 * ctx.T, q: true });
        } else {
          ctx.cmd(ctx.opp, { c: "move", ids: S.raiders.map(u => u.id), x: fx, y: fy });
        }
        S.w0 = ctx.workers(ctx.me).length; S.wl0 = ctx.P[ctx.me].workers_lost;
        S.b0 = countLosses(ctx).blds;
        S.gather0 = ctx.workers(ctx.me).filter(w => w.order && w.order.t === "gather").length;
        ctx.log(`${what} raid sets out: ${S.n0} units`);
        return;
      }
      if (S.phase < 1) return;
      const live = ctx.alive(S.raiders);
      const out = live.filter(u => !u.hidden);
      const near = out.filter(u => Math.hypot(u.x - S.tx, u.y - S.ty) < 14 * ctx.T);
      if (S.phase === 1 && (near.length || (what !== "drop" && out.some(u => u.order == null)))) {
        S.phase = 2; S.arrive = t;
        ctx.log(`${what} raid arrives (mining line ${Math.round(S.tx / ctx.T)},${Math.round(S.ty / ctx.T)}; halls ${ctx.blds(ctx.me, b => b.data.townhall).map(b => Math.round(b.x / ctx.T) + "," + Math.round(b.y / ctx.T)).join(" ")})`);
      }
      if (S.phase === 2) {
        // the raiders hunt workers (re-ordered every 2 s, like a player keeping them on the mining line)
        if (Math.round(t) % 2 === 0 && out.length) {
          const ws = ctx.workers(ctx.me).filter(w => !w.hidden);
          const c = [out.reduce((s, u) => s + u.x, 0) / out.length, out.reduce((s, u) => s + u.y, 0) / out.length];
          let w = null, bd = 1e18;
          for (const x of ws) { const d = Math.hypot(x.x - c[0], x.y - c[1]); if (d < bd) { bd = d; w = x; } }
          if (w && bd < 30 * ctx.T) ctx.cmd(ctx.opp, { c: "attack", ids: out.map(u => u.id), tid: w.id });
          else ctx.cmd(ctx.opp, { c: "amove", ids: out.map(u => u.id), x: S.tx, y: S.ty });
        }
        if (ctx.opt.verbose && Math.round(t) % 4 === 0 && out.length) {
          const c = [out.reduce((s, u) => s + u.x, 0) / out.length, out.reduce((s, u) => s + u.y, 0) / out.length];
          const ai = ctx.ais[0];
          ctx.log(`  raid ${out.length} alive at ${Math.round(c[0] / ctx.T)},${Math.round(c[1] / ctx.T)}, shown ${out.filter(u => g.visible_to(0, u)).length}, defenders within 10: ${ctx.units(0, u => ctx.armed(u) && Math.hypot(u.x - c[0], u.y - c[1]) < 10 * ctx.T).length}/${ctx.units(0, ctx.armed).length}, workers ${ctx.workers(0).length} fleeing ${[...ai.role.values()].filter(r => r.r === "flee").length} gathering ${ctx.workers(0).filter(w => w.order && w.order.t === "gather").length}, mode ${ai.mode}, detectors ${ctx.blds(0, b => b.data.detect).map(b => Math.round(b.x / ctx.T) + "," + Math.round(b.y / ctx.T) + (b.done ? "" : "*")).join(" ")}`);
        }
        if (S.fled_max == null) S.fled_max = 0;
        // workers that left the mining line while the raid is on
        const ws = ctx.workers(ctx.me);
        const fled = ws.filter(w => w.order && w.order.t === "move").length;
        S.fled_max = Math.max(S.fled_max, fled);
        if (!live.length && S.dead_t == null) { S.dead_t = t; S.w1 = ws.length; ctx.log(`${what} raid wiped out`); }
        if (S.dead_t != null && t - S.dead_t >= 40) {
          // (at work: gathering, or building and repairing, which an Automaton with money piled up by the raid does
          // with a third of its workers; S.gath: gathering only)
          const atw = (w) => w.order && ["gather", "build", "repair"].includes(w.order.t);
          S.back = ctx.workers(ctx.me).filter(atw).length / Math.max(1, ctx.workers(ctx.me).length);
          S.gath = ctx.workers(ctx.me).filter(w => w.order && w.order.t === "gather").length / Math.max(1, ctx.workers(ctx.me).length);
          if (ctx.opt.verbose) { const h = {}; for (const w of ctx.workers(ctx.me)) { const r = ctx.ais[0] && ctx.ais[0].role.get(w.id); const k = (w.order ? w.order.t : "idle") + (r ? "/" + r.r : ""); h[k] = (h[k] || 0) + 1; } ctx.log(`  workers 40 s after: ${JSON.stringify(h)}`); }
          ctx.done = true;
        }
        if (t - S.arrive > 240) { S.timeout = true; S.w1 = ws.length; S.back = ws.filter(w => w.order && ["gather", "build", "repair"].includes(w.order.t)).length / Math.max(1, ws.length); S.gath = ws.filter(w => w.order && w.order.t === "gather").length / Math.max(1, ws.length); ctx.done = true; }
      }
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g, me = res.players[0];
      if (S.arrive == null) return { pass: false, why: "raid never arrived" };
      const live = ctx.alive(S.raiders);
      const kill_s = S.dead_t != null ? Math.round(S.dead_t - S.arrive) : -1;
      // workers lost during the raid: died while the raid was on (trained ones aside: count deaths through player stats is
      // not possible, so compare head counts, which understates a little)
      const lostW = ctx.P[ctx.me].workers_lost - S.wl0;
      const blds = S.b0 - countLosses(ctx).blds;
      const out = { kill_s, raiders_left: live.length + "/" + S.n0, workers_lost: lostW, of: S.w0, fled_max: S.fled_max || 0, back_gathering: +(S.gath ?? 0).toFixed(2), back_at_work: +(S.back ?? 0).toFixed(2),
                    blds_lost: Math.max(0, blds), air_react: me.air_react, cloak_react: me.cloak_react, alive: g.players[0].alive };
      // (the raiders are fearless and always on the nearest worker, harsher than a player's raid: the bar is that the
      // raid is destroyed in good time, no more than half the workers die and the rest are back at work after: 40 s
      // after the raid's end, gathering, building or repairing)
      const limit = what === "cloak" ? 120 : 75;
      out.pass = g.players[0].alive && kill_s >= 0 && kill_s <= limit && lostW <= Math.max(6, S.w0 * 0.5) && (S.back ?? 0) >= 0.8;
      if (what === "cloak") out.pass = out.pass && me.cloak_react != null && me.cloak_react >= 0 && me.cloak_react <= 75;
      // (an easy Automaton may be slow and lose workers, but not be helpless: raid destroyed within 150 s, a detector
      // within 90 s, at most four in five workers lost, most of the rest back at work)
      if (what === "cloak" && String(me.level).split("~")[0] === "easy")
        out.pass = g.players[0].alive && kill_s >= 0 && kill_s <= 150 && lostW <= Math.max(10, S.w0 * 0.8) && (S.back ?? 0) >= 0.7
                   && me.cloak_react != null && me.cloak_react >= 0 && me.cloak_react <= 90;
      return out;
    },
  };
}
const SCENARIOS = {
  // a learner in seat 1, a person still finding their way: builds slowly (an Automaton whose attention keeps lapsing:
  // idle buildings, late housing, no research before 15:00) and never attacks before 10:00. The level under test
  // should not kill it before 12:00 if it is easy, nor before 10:00 if normal; a hard one should kill it, but not
  // before 11:30 (its early pressure may hurt; the killing blow waits for a real army) and by 15:00.
  learner: {
    oppLevel: "easy",
    setup(ctx) {
      const ai = ctx.ais[1], f = ai.tac_init, ra = ai.ready_to_attack;
      ai.tac_init = function () {
        if (this.sk) return; f.call(this);
        this.sk = Object.assign({}, this.sk, { lapse: [20, 40, 20, 40], house_late: 1, research_at: 900 });
        // (its own first attack is a big one, 26 supply, as easy Automatons' was: with the easy level's small first
        // wave it sent its few defenders out at 10:00 and lost its base to whatever came next)
        this.timing = null; this.threshold = 26;
      };
      ai.ready_to_attack = function (...a) { return ctx.g.tick >= 600 * ctx.TICK && ra.apply(this, a); };
    },
    tick(ctx) {
      if (!ctx.g.players[1].alive || ctx.g.tick > 20 * 60 * ctx.TICK) ctx.done = true;
    },
    verdict(ctx, res) {
      const me = res.players[0], lv = String(me.level).split("~")[0], dead = res.players[1].dead_at;
      const out = { killed_at: dead, first_attack: me.first_att, alive: ctx.g.players[0].alive };
      out.pass = lv === "easy" ? (dead == null || dead >= 12) : lv === "normal" ? (dead == null || dead >= 10) : dead != null && dead >= 11.5 && dead <= 15;
      return out;
    },
  },
  // a group of aircraft goes for the workers at 5:30
  airharass: raidScenario("air", 330),
  // cloaked Veilblades go for the workers at 6:00
  cloak: raidScenario("cloak", 360),
  // a transport unloads a party behind the mining line at 7:00
  drop: raidScenario("drop", 420),
  // buried mines on the AI's way out of its base and at its natural expansion, from 3:00
  mines: {
    setup(ctx) { ctx.S = { laid: false }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx);
      if (!S.laid && t >= 180) {
        S.laid = true; S.mines = [];
        const ai = ctx.ais[0], h = ctx.home(0);
        const [rx, ry] = ai.rally_point(h);
        const oh = ctx.home(1);
        const pts = [];
        // a belt across the way from the rally point toward the enemy, 10 to 16 tiles out
        const path = ai.flow_path(rx, ry, oh.x, oh.y, 40, 0);
        for (const k of [10, 12, 14, 16, 18, 22]) {
          if (path[k] == null) continue;
          const x = path[k] % ctx.W, y = Math.floor(path[k] / ctx.W);
          for (const [dx, dy] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) pts.push([x + dx, y + dy]);
        }
        for (const [x, y] of pts) {
          if (x < 1 || y < 1 || x >= ctx.W - 1 || y >= ctx.H - 1 || g.block[y * ctx.W + x] || !g.can_place("mine", x, y, 1)) continue;
          S.mines.push(g.place_building("mine", 1, x, y, true));
        }
        S.n0 = S.mines.length;
        ctx.log(`laid ${S.n0} mines`);
      }
      if (S.laid && S.first == null && ctx.alive(S.mines).length < S.n0) { S.first = t; S.lost0 = g.players[0].lost; }
      if (S.laid) {
        // a mine that went off (rather than being shot) took no damage before it vanished
        S.hp = S.hp || new Map();
        for (const m of S.mines) {
          if (g.ents.has(m.id) && !m.dead) { S.hp.set(m.id, m.hp); continue; }
          if (S.hp.has(m.id)) { if (S.hp.get(m.id) >= m.maxhp) S.blasts = (S.blasts || 0) + 1; S.hp.delete(m.id); }
        }
      }
      if (S.first != null && t - S.first > 300) ctx.done = true;
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g, me = res.players[0];
      if (!S.laid) return { pass: false, why: "no mines laid" };
      const left = ctx.alive(S.mines).length, went = S.n0 - left;
      const det = ctx.units(0, u => u.data.detect).length + ctx.blds(0, b => b.data.detect && b.done).length;
      const shot = S.n0 - left - (ctx.S.blasts || 0);
      const out = { mines: S.n0, blasts: ctx.S.blasts || 0, shot, went_off_or_cleared: went, first_min: S.first != null ? +(S.first / 60).toFixed(1) : null, detectors: det, cloak_react: me.cloak_react,
                    mobile_det: ctx.units(0, u => u.data.detect).length };
      // sensible: after the first blast it gets a detector that travels with the army, and doesn't keep walking into them
      // sensible: after the first blasts it gets a detector that travels with the army and clears the rest by shooting
      out.pass = S.first == null ? true : out.mobile_det >= 1 && (ctx.S.blasts || 0) <= Math.max(8, S.n0 * 0.5);
      return out;
    },
  },
  // the enemy masses one unit type (the kind comes from --mass, default by faction): does the composition answer it?
  mass: {
    setup(ctx) { ctx.S = { phase: 0 }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx);
      const court = g.players[1].faction === "court";
      const kind = ctx.opt.mass || (court ? "roc" : "gyro");
      S.kind = kind;
      const oh = ctx.home(1);
      if (!oh) { ctx.done = true; return; }
      if (t >= 240 && t < 600 && Math.round(t) % 45 === 0) {
        // a steady stream of them from 4:00 on, standing in front of their base where a scout sees them
        const d = ctx.UNITS[kind], n = Math.max(1, Math.round(4 / (d.supply || 1)));
        S.units = (S.units || []).concat(ctx.spawn(1, kind, n, oh.x, oh.y));
        const ai1 = ctx.ais[1];
        const [rx, ry] = ai1 ? ai1.rally_point(oh) : [oh.x, oh.y];
        ctx.cmd(1, { c: "amove", ids: S.units.filter(u => !u.dead).map(u => u.id), x: rx, y: ry });
      }
      if (t >= 600 && S.phase === 0) {
        S.phase = 1;
        // composition at 10:00, before the mass attacks
        S.comp = {};
        let sup = 0, good = 0, aa = 0;
        for (const u of ctx.units(0, ctx.armed)) {
          S.comp[u.kind] = (S.comp[u.kind] || 0) + 1;
          const s = u.data.supply || 1;
          sup += s;
          const sc = ctx.ais[0].counter_score(u.kind, { kinds: { [kind]: 1 }, sup: 1 });
          if (sc != null && sc > 0) good += s;
          if (g.can_engage(u, { air: true })) aa += s;
        }
        S.sup = sup; S.good = good; S.aa = aa;
        S.towers_aa = ctx.blds(0, b => b.done && b.data.dmg && g.can_engage(b, { air: true })).length;
        const mh = ctx.home(0);
        if (mh) ctx.cmd(1, { c: "amove", ids: ctx.alive(S.units).map(u => u.id), x: mh.x, y: mh.y });
        S.n1 = ctx.alive(S.units).length;
        S.lost0 = g.players[0].lost; S.killed0 = g.players[0].killed;
      }
      if (S.phase === 1 && Math.round(t) % 10 === 0) {
        const mh = ctx.home(0);
        const live = ctx.alive(S.units);
        if (mh && live.length) ctx.cmd(1, { c: "amove", ids: live.filter(u => u.order == null).map(u => u.id), x: mh.x, y: mh.y });
        if (!live.length || t > 840) ctx.done = true;
      }
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g;
      if (S.phase < 1) return { pass: false, why: "ended before 10:00", alive: g.players[0].alive };
      const air = ctx.UNITS[S.kind].tags.includes("air");
      const out = { kind: S.kind, massed: S.n1, comp: S.comp, army_sup: S.sup, counter_share: +(S.good / Math.max(1, S.sup)).toFixed(2), aa_share: +(S.aa / Math.max(1, S.sup)).toFixed(2),
                    aa_towers: S.towers_aa, mass_left: ctx.alive(S.units).length, alive: g.players[0].alive,
                    lost: Math.round(g.players[0].lost - S.lost0), killed: Math.round(g.players[0].killed - S.killed0), seen: ctx.ais[0].ea ? ctx.ais[0].ea.kinds[S.kind] || 0 : 0 };
      out.pass = g.players[0].alive && (air ? out.aa_share >= 0.6 : out.counter_share >= 0.5);
      return out;
    },
  },
  // the enemy sits behind a ring of towers with a garrison on Hold Position
  turtle: {
    opp: "dummy",
    setup(ctx) {
      const g = ctx.g, oh = ctx.home(1), court = g.players[1].faction === "court";
      const tw = court ? "thornspitter" : "tower";
      ctx.S = { towers: [], garrison: [] };
      const a0 = Math.atan2(ctx.H * ctx.T / 2 - oh.y, ctx.W * ctx.T / 2 - oh.x);
      for (let k = 0; k < 24 && ctx.S.towers.length < 9; k++) {
        const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42, r = 7 + (k % 3);
        const tx = Math.floor(oh.x / ctx.T + Math.cos(a) * r), ty = Math.floor(oh.y / ctx.T + Math.sin(a) * r);
        let ok = tx > 1 && ty > 1 && tx < ctx.W - 3 && ty < ctx.H - 3;
        for (let y = ty; y < ty + 2 && ok; y++) for (let x = tx; x < tx + 2; x++) if (g.block[y * ctx.W + x] || [4, 6].includes(g.terrain[y * ctx.W + x])) ok = false;
        if (!ok) continue;
        const kind = !court && ctx.S.towers.length % 3 === 2 ? "cannontower" : (court && ctx.S.towers.length % 3 === 2 ? "watcher" : tw);
        ctx.S.towers.push(g.place_building(kind, 1, tx, ty, true));
      }
      ctx.S.garrison = ctx.spawn(1, court ? "archer" : "rifleman", 10, oh.x + Math.cos(a0) * 5 * ctx.T, oh.y + Math.sin(a0) * 5 * ctx.T);
      ctx.cmd(1, { c: "hold", ids: ctx.S.garrison.map(u => u.id) });
    },
    tick(ctx) {
      const S = ctx.S, g = ctx.g;
      // the turtle rebuilds: a fallen tower comes back after two minutes, up to three times
      if (ctx.alive(S.towers).length === 0 && S.t_clear == null) S.t_clear = sec(ctx);
      if (S.t_clear != null && sec(ctx) - S.t_clear > 60) ctx.done = true;
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g, me = res.players[0];
      const out = { towers_left: ctx.alive(S.towers).length + "/" + S.towers.length, cleared_min: S.t_clear != null ? +(S.t_clear / 60).toFixed(1) : null,
                    lost: me.lost, killed: me.killed, bases: me.halls, peak_sup: me.peak_sup, waves: ctx.ais[0].wave, retreats: ctx.ais[0].stat.retreats,
                    siege: ctx.units(0, u => u.data.antiBuilding || (u.data.range || 0) >= 8).length };
      // sensible: breaks the ring within the time limit without throwing away far more than it kills
      out.pass = S.t_clear != null && me.lost <= Math.max(3000, 2.2 * me.killed);
      return out;
    },
  },
  // Dreadnoughts fly at the AI's base once its army reaches 40 supply (or at 12:00), a quarter of that army's supply
  // (as 35 supply of airships against 150; at least two, or --fleet n): it should bring anti-air that can reach them,
  // or pull back under its towers, not stand under them and die
  fleet: {
    setup(ctx) { ctx.S = { phase: 0 }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx);
      const oh = ctx.home(1), mh = ctx.home(0);
      const sup = ctx.units(0, ctx.armed).reduce((s, u) => s + (u.data.supply || 0), 0);
      if (S.phase === 0 && t >= 300 && (sup >= 40 || t >= 720)) {
        if (!oh || !mh) { ctx.done = true; return; }
        const n = Number(ctx.opt.fleet || Math.max(2, Math.round(sup * 0.25 / 6)));
        S.phase = 1;
        // (from the enemy's base, seen on the way in, so the AI has the time a scouted fleet gives)
        S.ships = ctx.spawn(1, "dreadnought", n, oh.x, oh.y);
        S.lost0 = g.players[0].lost; S.t0 = t;
        S.sup0 = ctx.units(0, ctx.armed).reduce((s, u) => s + (u.data.supply || 0), 0);
        S.comp0 = {};
        for (const u of ctx.units(0, ctx.armed)) S.comp0[u.kind] = (S.comp0[u.kind] || 0) + 1;
      }
      if (S.phase === 1 && Math.round(t) % 5 === 0) {
        const live = ctx.alive(S.ships), tgt = ctx.home(0);
        if (tgt && live.length) ctx.cmd(1, { c: "amove", ids: live.filter(u => u.order == null).map(u => u.id), x: tgt.x, y: tgt.y });
        if (!live.length && S.dead_t == null) S.dead_t = t;
        if (S.dead_t != null || t - S.t0 > 360 || !g.players[0].alive) ctx.done = true;
      }
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g;
      if (S.phase < 1) return { pass: false, why: "ended before the fleet came", alive: g.players[0].alive, winner: res.winner };
      const left = ctx.alive(S.ships).length, dead = S.ships.length - left;
      const comp = {};
      for (const u of ctx.units(0, ctx.armed)) comp[u.kind] = (comp[u.kind] || 0) + 1;
      // (damage, in health, the fleet did to us and we to it: the rest of the game goes on meanwhile)
      const hurt = Math.round(S.ships.reduce((s, u) => s + ((ctx.taken.get("0:" + u.id) || {}).dmg || 0), 0));
      const hit = Math.round(S.ships.reduce((s, u) => s + (ctx.dealt.get("0:" + u.id) || 0), 0));
      const out = { at: +(S.t0 / 60).toFixed(1), army_sup: S.sup0, comp0: S.comp0, ships_dead: dead + "/" + S.ships.length, kill_s: S.dead_t != null ? Math.round(S.dead_t - S.t0) : -1,
                    fleet_dmg: hurt, dmg_to_fleet: hit, lost: Math.round(g.players[0].lost - S.lost0), comp1: comp, alive: g.players[0].alive };
      // (the bar: most of the fleet shot down, and the fleet did no more than twice the damage it took)
      out.pass = g.players[0].alive && dead >= Math.ceil(S.ships.length * 2 / 3) && hurt <= 2 * hit;
      return out;
    },
  },
  // guns that outrange the army: from 8:00, once the AI's army stands massed at home (12 supply or more, not
  // attacking), three Marksmen and two Mortars (against a Court: three Glimmerwings) with two Riflemen (Archers) on Hold
  // Position appear 10.5 tiles beyond its rally, so they shell the army where it gathers. The army should answer within
  // a few seconds of the first shot, either by hurting the guns (closing with them) or by leaving their reach (for 3 s
  // at least), and not stand under them: answered within 6 s (9 s at easy), and under a fifth of the army's value lost in
  // the first 30 s.
  shell: {
    setup(ctx) { ctx.S = { phase: 0 }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx), ai = ctx.ais[0], T = ctx.T;
      if (S.phase === 0 && t >= 480 && Math.round(t * 30) % 30 === 0) {
        const mh = ctx.home(0);
        if (!mh || !ai) { ctx.done = true; return; }
        if (t > 1080) { ctx.done = true; return; }
        const army = ctx.units(0, u => ctx.armed(u) && !ctx.isWorker(u) && !u.air);
        const sup = army.reduce((s, u) => s + (u.data.supply || 0), 0);
        if (ai.mode === "attack" || sup < 12) return;
        const [rx, ry] = ai.rally_point(mh);
        const near = army.filter(u => Math.hypot(u.x - rx, u.y - ry) < 8 * T);
        if (near.reduce((s, u) => s + (u.data.supply || 0), 0) < 8) return;
        let a = Math.atan2(ry - mh.y, rx - mh.x);
        if (Math.hypot(rx - mh.x, ry - mh.y) < 2 * T) a = Math.atan2(ctx.H * T / 2 - mh.y, ctx.W * T / 2 - mh.x);
        const [tx, ty] = g.nearest_free(Math.floor((rx + Math.cos(a) * 10.5 * T) / T), Math.floor((ry + Math.sin(a) * 10.5 * T) / T));
        const gx = (tx + 0.5) * T, gy = (ty + 0.5) * T;
        const court = g.players[ctx.opp].faction === "court";
        S.guns = court ? ctx.spawn(ctx.opp, "glimmerwing", 3, gx, gy) : ctx.spawn(ctx.opp, "sniper", 3, gx, gy).concat(ctx.spawn(ctx.opp, "mortar", 2, gx, gy));
        S.escort = ctx.spawn(ctx.opp, court ? "archer" : "rifleman", 2, gx + Math.cos(a) * 1.5 * T, gy + Math.sin(a) * 1.5 * T);
        ctx.cmd(ctx.opp, { c: "hold", ids: S.guns.concat(S.escort).map(u => u.id) });
        S.phase = 1; S.t0 = t; S.gx = gx; S.gy = gy; S.mode0 = ai.mode; S.sup0 = sup;
        S.val0 = army.reduce((s, u) => s + u.data.cost[0] + u.data.cost[1], 0);
        S.lost0 = g.players[0].lost; S.hp0 = new Map(S.guns.map(u => [u.id, u.hp]));
        ctx.log(`shell: ${S.guns.length} guns at ${tx},${ty}, rally ${Math.round(rx / T)},${Math.round(ry / T)}, army ${sup} supply (${near.length} units at the rally), mode ${ai.mode}`);
        return;
      }
      if (S.phase !== 1) return;
      const guns = ctx.alive(S.guns);
      if (t - S.t0 <= 30) S.lost = g.players[0].lost - S.lost0;      // (lost in the first 30 s)
      // first shot: a gun with a target
      if (S.hit_t == null && guns.some(u => u.target != null)) S.hit_t = t;
      if (S.hit_t != null && S.ans_t == null) {
        const hurt = S.guns.some(u => u.dead || !g.ents.has(u.id)) || S.guns.reduce((s, u) => s + S.hp0.get(u.id) - Math.max(0, u.hp), 0) > 0.25 * S.guns[0].maxhp;
        const rr = (u) => g.stat_range(u) + 1.5 * T;
        const inreach = guns.some(gu => ctx.units(0, v => !v.air && !ctx.isWorker(v) && Math.hypot(v.x - gu.x, v.y - gu.y) < rr(gu)).length > 0);
        S.out_t = inreach ? null : (S.out_t ?? t);
        if (hurt || (S.out_t != null && t - S.out_t >= 3)) { S.ans_t = hurt ? t : S.out_t; S.how = hurt ? "closed" : "stepped back"; ctx.log(`shell: answered (${S.how}) after ${(S.ans_t - S.hit_t).toFixed(1)} s`); }
      }
      if (ctx.opt.verbose && Math.round(t * 30) % 90 === 0) {
        const ai0 = ctx.ais[0], rr = (u) => g.stat_range(u) + 1.5 * T;
        const inr = ctx.units(0, v => !v.air && !ctx.isWorker(v) && guns.some(gu => Math.hypot(v.x - gu.x, v.y - gu.y) < rr(gu)));
        ctx.log(`  shell ${(t - S.t0).toFixed(0)} s: guns ${guns.length} hp ${guns.map(u => Math.round(u.hp)).join(",")}, escort ${ctx.alive(S.escort).length}, ours in reach ${inr.length} (${inr.filter(v => v.order).map(v => v.order.t).join(",")}), lost ${Math.round(g.players[0].lost - S.lost0)}, mode ${ai0.mode}, shell roles ${[...ai0.role.values()].filter(r => r.r === "shell").length}`);
      }
      if (t - S.t0 > 60 || !guns.length || !g.players[0].alive) {
        S.end_t = t; S.guns_left = guns.length; ctx.done = true;
      }
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g, lv = String(res.players[0].level).split("~")[0];
      if (S.phase < 1) return { pass: false, why: "the army never stood massed at home from 8:00 to 18:00", alive: g.players[0].alive };
      const ans = S.hit_t == null ? 0 : S.ans_t == null ? -1 : +(S.ans_t - S.hit_t).toFixed(1);
      const out = { army: S.sup0, mode: S.mode0, fired: S.hit_t != null, answer_s: ans, how: S.how || null, guns_left: `${S.guns_left}/${S.guns.length}`,
                    lost: Math.round(S.lost || 0), of: S.val0 };
      out.pass = ans >= 0 && ans <= (lv === "easy" ? 9 : 6) && (S.lost || 0) < 0.2 * S.val0;
      return out;
    },
  },
  // guns harassing the army's rally from beyond its reach, with no attack beside them (shell, above, brings enough
  // that the defence takes over; this one is for AI.outranged): from 8:00, once the army stands massed at home, two
  // Marksmen and a Mortar (against a Court: two Glimmerwings) on Hold Position appear 9.5-11 tiles out from its rally,
  // where no building of its own is within 13 tiles (so home_threat never sees them; after a minute without such a
  // place, anywhere), edging nearer while nothing is in their reach. After 45 s the guns still alive
  // walk home. Measured: seconds from the first shot to the answer (closed: the guns hurt; stepped back: nothing of the
  // army in their reach for 3 s; stood: neither within 20 s), losses in the first 30 s, seconds from the guns dying or
  // leaving until three quarters of the army stand at the rally again (or the army has gone to attack), and the
  // unit-seconds the army spent idle more than 10 tiles from the rally in that time. Pass: answered within the level's
  // SKILL shell_react + 3 s, never stood, back within 60 s.
  outrange: {
    setup(ctx) { ctx.S = { phase: 0, idle_s: 0 }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx), ai = ctx.ais[0], T = ctx.T;
      if (S.phase === 0 && t >= 480 && Math.round(t * 30) % 30 === 0) {
        const mh = ctx.home(0);
        if (!mh || !ai || t > 1080) { if (t > 1080 || !mh) ctx.done = true; return; }
        const army = ctx.units(0, u => ctx.armed(u) && !ctx.isWorker(u) && !u.air);
        const sup = army.reduce((s, u) => s + (u.data.supply || 0), 0);
        if ((ai.mode !== "home" && ai.mode !== "gather") || sup < 12) return;
        const [rx, ry] = ai.rally_point(mh);
        const near = army.filter(u => Math.hypot(u.x - rx, u.y - ry) < 8 * T);
        if (near.reduce((s, u) => s + (u.data.supply || 0), 0) < 8) return;
        const court = g.players[ctx.opp].faction === "court", reach = (court ? 9 : 11) - 0.5;
        const blds = ctx.blds(0);
        let a0 = Math.atan2(ry - mh.y, rx - mh.x);
        if (Math.hypot(rx - mh.x, ry - mh.y) < 2 * T) a0 = Math.atan2(ctx.H * T / 2 - mh.y, ctx.W * T / 2 - mh.x);
        let spot = null;
        for (const da of [0, 0.35, -0.35, 0.7, -0.7]) for (const d of [10, 10.5, 9.5, 11]) {
          if (spot) break;
          const [tx, ty] = g.nearest_free(Math.floor((rx + Math.cos(a0 + da) * d * T) / T), Math.floor((ry + Math.sin(a0 + da) * d * T) / T));
          const x = (tx + 0.5) * T, y = (ty + 0.5) * T;
          // (after a minute without such a place, one in sight of its buildings: then the guns count as an attack)
          if ((S.no_spot || 0) < 60 && blds.some(b => Math.abs(b.x - x) < 13.5 * T && Math.abs(b.y - y) < 13.5 * T)) continue;
          if (near.filter(u => Math.hypot(u.x - x, u.y - y) < reach * T).length < 2) continue;
          spot = [x, y];
        }
        if (!spot) { S.no_spot = (S.no_spot || 0) + 1; return; }
        const [gx, gy] = spot;
        S.guns = court ? ctx.spawn(ctx.opp, "glimmerwing", 2, gx, gy) : ctx.spawn(ctx.opp, "sniper", 2, gx, gy).concat(ctx.spawn(ctx.opp, "mortar", 1, gx, gy));
        ctx.cmd(ctx.opp, { c: "hold", ids: S.guns.map(u => u.id) });
        S.phase = 1; S.t0 = t; S.rx = rx; S.ry = ry; S.sup0 = sup; S.body = near; S.by_blds = (S.no_spot || 0) >= 60;
        S.val0 = army.reduce((s, u) => s + u.data.cost[0] + u.data.cost[1], 0);
        S.lost0 = g.players[0].lost; S.hp0 = new Map(S.guns.map(u => [u.id, u.hp]));
        ctx.log(`outrange: ${S.guns.length} guns at ${Math.round(gx / T)},${Math.round(gy / T)}, rally ${Math.round(rx / T)},${Math.round(ry / T)}, army ${sup} supply (${near.length} at the rally)`);
        return;
      }
      if (S.phase < 1) return;
      const guns = ctx.alive(S.guns), opp_home = ctx.home(ctx.opp);
      if (t - S.t0 <= 30) S.lost = g.players[0].lost - S.lost0;
      if (S.hit_t == null && guns.some(u => u.target != null)) S.hit_t = t;
      // (nothing in reach where they stand, the army having shifted: the guns edge a tile and a half nearer every 6 s)
      const k6 = Math.round((t - S.t0) * 30);
      if (S.hit_t == null && guns.length && k6 > 0 && k6 <= 30 * 30) {
        if (k6 % 180 === 0) {
          const ids = guns.map(u => u.id), cx = guns.reduce((s, u) => s + u.x, 0) / guns.length, cy = guns.reduce((s, u) => s + u.y, 0) / guns.length;
          const d = Math.hypot(S.rx - cx, S.ry - cy) || 1;
          ctx.cmd(ctx.opp, { c: "move", ids, x: cx + (S.rx - cx) / d * 1.5 * T, y: cy + (S.ry - cy) / d * 1.5 * T });
        } else if (k6 % 180 === 90) ctx.cmd(ctx.opp, { c: "hold", ids: guns.map(u => u.id) });
      }
      if (S.hit_t != null && S.ans_t == null && S.how == null) {
        const hurt = guns.length < S.guns.length || S.guns.reduce((s, u) => s + S.hp0.get(u.id) - Math.max(0, u.hp), 0) > 0.25 * S.guns[0].maxhp;
        const rr = (u) => g.stat_range(u) + 1.5 * T;
        const inreach = guns.some(gu => ctx.units(0, v => !v.air && !ctx.isWorker(v) && Math.hypot(v.x - gu.x, v.y - gu.y) < rr(gu)).length > 0);
        S.out_t = inreach ? null : (S.out_t ?? t);
        if (hurt || (S.out_t != null && t - S.out_t >= 3)) { S.ans_t = hurt ? t : S.out_t; S.how = hurt ? "closed" : "stepped back"; }
        else if (t - S.hit_t > 20) S.how = "stood";
      }
      if (ctx.opt.verbose && S.how == null && S.hit_t != null && Math.round(t * 30) % 15 === 0) {
        const ss = ai.sh_seen, inr = ctx.units(0, v => !v.air && !ctx.isWorker(v) && guns.some(gu => Math.hypot(v.x - gu.x, v.y - gu.y) < g.stat_range(gu) + 1.5 * T));
        ctx.log(`  outrange ${(t - S.hit_t).toFixed(1)} s: mode ${ai.mode}, noticed ${ss ? ((g.tick - ss[2]) / 30).toFixed(1) + " s ago" : "no"}, checks ${ai.stat.outranged || 0}, ours in reach ${inr.length} (${inr.map(v => v.order ? v.order.t : "-").join(",")}), guns ${guns.map(u => u.target != null ? "firing" : "-").join(",")}`);
      }
      // (the guns still alive after 45 s walk home: they have done their harassing)
      if (S.phase === 1 && t - S.t0 >= 45 && guns.length && opp_home && !S.left) { S.left = true; ctx.cmd(ctx.opp, { c: "move", ids: guns.map(u => u.id), x: opp_home.x, y: opp_home.y }); }
      if (S.phase === 1 && (!guns.length || (S.left && !guns.some(gu => Math.hypot(gu.x - S.rx, gu.y - S.ry) < 16 * T)))) { S.phase = 2; S.gone_t = t; S.gone_how = guns.length ? "left" : "died"; }
      if (S.phase === 1 && t - S.t0 > 150) { S.phase = 2; S.gone_t = t; S.gone_how = "stayed"; }
      if (S.phase === 2 && Math.round(t * 30) % 30 === 0) {
        const body = ctx.alive(S.body);
        if (ai.mode === "attack") { S.back_s = Math.round(t - S.gone_t); S.back_how = "attack"; ctx.done = true; return; }
        const at = body.filter(u => Math.hypot(u.x - S.rx, u.y - S.ry) < 10 * T);
        for (const u of body) if (u.order == null && u.target == null && Math.hypot(u.x - S.rx, u.y - S.ry) >= 10 * T) S.idle_s += 1;
        if (!body.length || at.length >= 0.75 * body.length) { S.back_s = Math.round(t - S.gone_t); S.back_how = "rally"; ctx.done = true; return; }
        if (t - S.gone_t > 90) { S.back_s = -1; ctx.done = true; }
      }
      if (!g.players[0].alive) ctx.done = true;
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g, lv = String(res.players[0].level).split("~")[0];
      if (S.phase < 1) return { pass: false, why: "the army never stood massed at home where guns could reach it unseen by its buildings", no_spot: S.no_spot || 0, alive: g.players[0].alive };
      const ans = S.hit_t == null ? 0 : S.ans_t == null ? -1 : +(S.ans_t - S.hit_t).toFixed(1);
      const react = ((globalThis.SIM.SKILL[lv] || {}).shell_react ?? 2) + 3;
      const out = { army: S.sup0, fired: S.hit_t != null, answer_s: ans, how: S.how || null, guns: S.gone_how || null, lost: Math.round(S.lost || 0), of: S.val0,
                    back_s: S.back_s ?? null, back: S.back_how || null, idle_away_s: S.idle_s, by_blds: S.by_blds || undefined };
      out.pass = S.hit_t != null && ans >= 0 && ans <= react && S.how !== "stood" && S.back_s != null && S.back_s >= 0 && S.back_s <= 60;
      return out;
    },
  },
  // the enemy's boss unit walks in at 11:00 with a small escort
  boss: {
    setup(ctx) { ctx.S = { phase: 0 }; },
    tick(ctx) {
      const S = ctx.S, g = ctx.g, t = sec(ctx);
      const oh = ctx.home(1), mh = ctx.home(0);
      if (S.phase === 0 && t >= 660) {
        if (!oh || !mh) { ctx.done = true; return; }
        S.phase = 1;
        const court = g.players[1].faction === "court";
        S.boss = ctx.spawn(1, court ? "dragon" : "landship", 1, oh.x, oh.y)[0];
        S.escort = ctx.spawn(1, court ? "archer" : "rifleman", 6, oh.x, oh.y);
        S.all = [S.boss, ...S.escort];
        S.lost0 = g.players[0].lost; S.b0 = ctx.blds(0).length; S.t0 = t;
      }
      if (S.phase === 1 && Math.round(t) % 5 === 0) {
        const live = ctx.alive(S.all);
        const tgt = ctx.home(0);
        if (tgt && live.length) ctx.cmd(1, { c: "amove", ids: live.filter(u => u.order == null).map(u => u.id), x: tgt.x, y: tgt.y });
        if (S.boss.dead || !g.ents.has(S.boss.id)) { if (S.dead_t == null) S.dead_t = t; }
        if (S.dead_t != null || t - S.t0 > 420 || !g.players[0].alive) ctx.done = true;
      }
    },
    verdict(ctx, res) {
      const S = ctx.S, g = ctx.g;
      if (S.phase < 1) return { pass: false, why: "ended before 11:00", alive: g.players[0].alive, winner: res.winner };
      const dead = S.dead_t != null;
      const out = { boss: S.boss.kind, boss_dead_s: dead ? Math.round(S.dead_t - S.t0) : -1, boss_hp: dead ? 0 : +(S.boss.hp / S.boss.maxhp).toFixed(2),
                    lost: Math.round(g.players[0].lost - S.lost0), blds_lost: Math.max(0, S.b0 - ctx.blds(0).length), alive: g.players[0].alive };
      out.pass = g.players[0].alive && (dead || S.boss.hp < S.boss.maxhp * 0.35);
      return out;
    },
  },
};

// ------------------------------------------------------------------------------------------------ running many
function runMany(jobs, par, onDone) {
  return new Promise((resolve) => {
    const results = new Array(jobs.length);
    let next = 0, live = 0, done = 0;
    const launch = () => {
      while (live < par && next < jobs.length) {
        const i = next++, job = jobs[i];
        const args = [__filename, "run"];
        for (const k in job) if (job[k] != null && job[k] !== false) { args.push("--" + k); if (job[k] !== true) args.push(String(job[k])); }
        live++;
        cp.execFile(process.execPath, args, { maxBuffer: 64 << 20 }, (err, stdout, stderr) => {
          live--; done++;
          let r = null;
          try { r = JSON.parse(stdout.trim().split("\n").pop()); } catch (e) { r = { err: "no result: " + (err ? err.message + ` (exit code ${err.code}, signal ${err.signal})` : "") + stderr.slice(-2000), job }; }
          r.job = job;
          results[i] = r;
          if (onDone) onDone(r, done, jobs.length);
          if (done === jobs.length) resolve(results); else launch();
        });
      }
    };
    launch();
  });
}

const avg = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const med = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[b.length >> 1]; };

// How each level plays, as medians over every seat of that level in the games given (the levels table): first attack
// (minutes; a game without one counts as its length), bank (main / tech resource) at 5, 10 and 15 minutes, seconds
// supply-blocked, the share of production-building time with an empty queue and 150 of the main resource in hand (a
// Brood Hollow: full of charges), workers at 5 and 10, the second base (minutes, of the seats that had one), army
// supply at 6 and 10.
function levelTable(rs) {
  const by = {};
  for (const r of rs) for (const pl of r.players || []) {
    const lv = String(pl.level).split("~")[0];
    const o = by[lv] = by[lv] || { n: 0, att: [], bank: { 5: [], 10: [], 15: [] }, blk: [], idle: [], w5: [], w10: [], b2: [], a6: [], a10: [] };
    o.n++;
    const main = pl.faction === "court" ? "aether" : "coal", tech = pl.faction === "court" ? "coal" : "aether";
    o.att.push(pl.first_att ?? r.minutes);
    for (const m of [5, 10, 15]) if (pl.at && pl.at[m]) o.bank[m].push([pl.at[m][main], pl.at[m][tech]]);
    o.blk.push(pl.blocked_s); o.idle.push(Math.round(100 * (pl.prod_idle ?? 0)));
    if (pl.at && pl.at[5]) o.w5.push(pl.at[5].workers);
    if (pl.at && pl.at[10]) o.w10.push(pl.at[10].workers);
    if (pl.at && pl.at[6]) o.a6.push(pl.at[6].army);
    if (pl.at && pl.at[10]) o.a10.push(pl.at[10].army);
    if (pl.bases && pl.bases[1] != null) o.b2.push(pl.bases[1]); else o.nob2 = (o.nob2 || 0) + 1;
  }
  const bank = (l) => l.length ? `${med(l.map(x => x[0]))}/${med(l.map(x => x[1]))}` : "-";
  const rows = [["level", "seats", "1st attack", "bank 5", "bank 10", "bank 15", "blocked s", "idle prod $ %", "workers 5", "workers 10", "2nd base", "army 6", "army 10"]];
  for (const lv of ["easy", "normal", "hard", "cheater"]) {
    const o = by[lv]; if (!o) continue;
    rows.push([lv, o.n, med(o.att), bank(o.bank[5]), bank(o.bank[10]), bank(o.bank[15]), med(o.blk), med(o.idle), med(o.w5), med(o.w10), `${med(o.b2)}${o.nob2 ? ` (${o.nob2} never)` : ""}`, med(o.a6), med(o.a10)].map(String));
  }
  // and per level and faction: coal and aether mined a minute, and banked at 10 minutes and at the end
  const bf = {};
  for (const r of rs) for (const pl of r.players || []) {
    if (!pl.mined || !r.minutes) continue;
    const k = String(pl.level).split("~")[0] + " " + pl.faction, o = bf[k] = bf[k] || { mc: [], ma: [], b10: [], end: [] };
    o.mc.push(Math.round(pl.mined[0] / r.minutes)); o.ma.push(Math.round(pl.mined[1] / r.minutes));
    if (pl.at && pl.at[10]) o.b10.push([pl.at[10].coal, pl.at[10].aether]);
    o.end.push([pl.coal, pl.aether]);
  }
  const rows2 = [["level faction", "seats", "coal mined/min", "aether mined/min", "bank 10 coal/aether", "bank end coal/aether"]];
  for (const lv of ["easy", "normal", "hard", "cheater"]) for (const f of ["concord", "court"]) {
    const o = bf[lv + " " + f]; if (!o) continue;
    rows2.push([lv + " " + f, o.mc.length, med(o.mc), med(o.ma), bank(o.b10), bank(o.end)].map(String));
  }
  const fmt = (rr) => { const wd = rr[0].map((_, i) => Math.max(...rr.map(r => String(r[i]).length))); return rr.map(r => r.map((c, i) => String(c).padStart(wd[i])).join("  ")).join("\n"); };
  return fmt(rows) + "\n\n" + fmt(rows2);
}

// How each level attacks (from the AI's wave log, stat.waves): waves a game, median supply sent by phase of the
// game, the share of waves that died (lost over 70% of their value, killed under 30% of it: "suicides"), the share of
// the supply sent that reached the body more than 20 s after it arrived ("trickle"), the share that pulled out, what it
// believed the enemy had against what stood there, and army supply at 10, 15 and 20 minutes. Piecemeal: the share of
// the supply that came into combat in a group under a quarter of the wave or over 15 s after the body met the enemy;
// alone dead: members that died with fewer than 3 friends within 8 tiles, away from the body; spread: seconds between
// the 10th and 90th percentile of the times the units that set out together came into combat. (n): seats or waves.
// Under need: the share of waves that set out under 0.9 of the level's minimum attack for the minute (LEVELS "mass"),
// with why each went (timing push, cap, edge, unseen enemy, base run dry, finishing).
function waveTable(rs) {
  const by = {};
  for (const r of rs) for (const pl of r.players || []) {
    const lv = String(pl.level).split("~")[0];
    const o = by[lv] = by[lv] || { seats: 0, n: 0, ph: [[], [], []], sui: 0, arr: 0, late: 0, sent: 0, ret: 0, known: [], actual: [], a10: [], a15: [], a20: [], peak: [], esup: 0, piece: 0, iso: 0, spread: [], under: 0, why: {} };
    o.seats++;
    for (const w of pl.waves || []) {
      const m = w.t / 30 / 60;           // (ticks: 30 a second)
      o.n++; o.ph[m < 8 ? 0 : m < 14 ? 1 : 2].push(w.sup);
      if (w.lost > 0.7 * w.val && w.killed < 0.3 * w.val) o.sui++;
      if (w.ret) o.ret++;
      if (w.need && w.sup0 < 0.9 * w.need) { o.under++; o.why[w.why || "?"] = (o.why[w.why || "?"] || 0) + 1; }
      o.esup += w.esup ?? 0; o.piece += w.piece ?? 0; o.iso += w.iso ?? 0;
      if (w.spread != null) o.spread.push(w.spread);
      if (w.arrived) { o.arr++; o.late += w.late; o.sent += w.sup; o.known.push(w.known); o.actual.push(w.actual); }
    }
    for (const [k, mm] of [["a10", 10], ["a15", 15], ["a20", 20]]) if (pl.at && pl.at[mm]) o[k].push(pl.at[mm].army);
    if (pl.peak_sup != null) o.peak.push(pl.peak_sup);
  }
  const pc = (a, b) => b ? Math.round(100 * a / b) : "-";
  const rows = [["level", "seats", "waves/seat", "size 0-8", "8-14", "14+", "suicide %", "trickle %", "piecemeal %", "alone dead/wave", "spread s", "pulled out %", "known/actual", "army 10", "15", "20", "peak sup", "under need (why)"]];
  for (const lv of ["easy", "normal", "hard", "cheater"]) {
    const o = by[lv]; if (!o) continue;
    const nn = (l) => l.length ? `${med(l)} (${l.length})` : "-";
    rows.push([lv, o.seats, (o.n / o.seats).toFixed(1), ...o.ph.map(nn), pc(o.sui, o.n), pc(o.late, o.sent), pc(o.piece, o.esup), o.n ? (o.iso / o.n).toFixed(2) : "-", med(o.spread), pc(o.ret, o.n),
               `${med(o.known)}/${med(o.actual)}`, nn(o.a10), nn(o.a15), nn(o.a20), nn(o.peak),
               o.n ? `${pc(o.under, o.n)}% ` + Object.entries(o.why).map(([k, v]) => k + ":" + v).join(",") : "-"].map(String));
  }
  const wd = rows[0].map((_, i) => Math.max(...rows.map(r => String(r[i]).length)));
  return rows.map(r => r.map((c, i) => String(c).padStart(wd[i])).join("  ")).join("\n");
}

function report(results) {
  const games = results.filter(r => r && !r.job_err);
  const errs = games.filter(r => r.err), nans = games.filter(r => r.nan > 0);
  const ok = games.filter(r => r.players);
  const pl = [];
  for (const r of ok) for (const p of r.players) if (p.level !== "dummy") pl.push(Object.assign({ map: r.map, seed: r.seed, gmin: r.minutes }, p));
  const out = [];
  out.push(`games ${ok.length}  errors ${errs.length}  nan ${nans.length}  avg tick ${avg(ok.map(r => r.avg_ms)).toFixed(2)} ms (worst game ${Math.max(...ok.map(r => r.avg_ms)).toFixed(2)})  median length ${med(ok.map(r => r.minutes))} min`);
  for (const r of errs) out.push("  ERROR " + r.map + " seed " + r.seed + ": " + String(r.err).split("\n").slice(0, 3).join(" | "));
  const stale = ok.filter(r => r.winner == null);
  out.push(`\nSTALEMATES (no winner at the limit): ${stale.length}/${ok.length}`);
  for (const r of stale) {
    out.push(`  ${r.map} n${r.n} seed ${r.seed}: ` + r.players.map(p => `p${p.idx} ${p.faction.slice(0, 3)}/${p.strat} ${p.alive ? "" : "DEAD "}sup ${p.used} army ${p.army_sup} halls ${p.halls} w ${p.workers} res ${p.coal}/${p.aether} left ${p.res_left} ${p.mode} thr ${p.threshold} k/l ${p.killed}/${p.lost}`).join(" || "));
  }
  // clean-up: players who lost their last hall, and how long they lasted after it (alive at the limit: censored)
  const nh = pl.filter(p => p.nohall_at != null);
  const nhDead = nh.filter(p => !p.alive && p.dead_at != null).map(p => +(p.dead_at - p.nohall_at).toFixed(2));
  const nhAlive = nh.filter(p => p.alive).map(p => +(p.gmin - p.nohall_at).toFixed(2));
  out.push(`clean-up (last hall lost -> defeated): ${nh.length} players; defeated ${nhDead.length}, median ${med(nhDead)} min, mean ${avg(nhDead).toFixed(2)} [${nhDead.sort((a, b) => a - b).join(",")}]; ` +
    `still alive at the limit ${nhAlive.length} (for ${nhAlive.sort((a, b) => a - b).join(",")} min)`);
  const bt = pl.filter(p => p.beaten_at != null);
  const btDead = bt.filter(p => !p.alive && p.dead_at != null).map(p => +(p.dead_at - p.beaten_at).toFixed(2));
  const btAlive = bt.filter(p => p.alive).map(p => +(p.gmin - p.beaten_at).toFixed(2));
  out.push(`clean-up (beaten: <= 1 hall, < 10 army supply, an enemy has 60+ -> defeated): ${bt.length} players; defeated ${btDead.length}, median ${med(btDead)} min, mean ${avg(btDead).toFixed(2)} [${btDead.sort((a, b) => a - b).join(",")}]; ` +
    `still alive at the limit ${btAlive.length} (for ${btAlive.sort((a, b) => a - b).join(",")} min)`);
  for (const r of stale) for (const p of r.players) if (p.alive && p.halls === 0 && p.left_blds) out.push(`  left: ${r.map}/${r.seed} p${p.idx} ${p.left_blds.slice(0, 12).join(" ")}`);
  // ranked problems: how many player-games show each, and how much
  const rows = [];
  const add = (name, list, val, fmt) => {
    const hit = list.filter(p => val(p) > 0);
    rows.push({ name, share: hit.length / Math.max(1, list.length), text: `${name}: ${hit.length}/${list.length} player-games, ${fmt(hit)}` });
  };
  add("stuck units (>15 s with a move/attack/build/gather order)", pl, p => p.stuck.filter(s => !s.q).length, h => `${h.reduce((s, p) => s + p.stuck.filter(s => !s.q).length, 0)} episodes (and ${h.reduce((s, p) => s + p.stuck.filter(s => s.q).length, 0)} waits at a busy patch), ${h.reduce((s, p) => s + p.stuck_s - (p.stuck_q_s || 0), 0)} unit-seconds `
    // (unit-seconds without the waits at a busy patch, which once swelled this row fourfold in a game where one Sprig
    // was stuck and forty queued at their patches; the waits' own unit-seconds after the comma)
    + `(+ ${h.reduce((s, p) => s + (p.stuck_q_s || 0), 0)} waiting at a patch, ${h.reduce((s, p) => s + (p.stuck_w_s || 0), 0)} of the rest workers)`);
  add("idle beside an enemy fighter, away from home", pl, p => p.idle_foe_s >= 20 ? 1 : 0, h => `${h.reduce((s, p) => s + p.idle_foe_s, 0)} unit-seconds`);
  add("army units parked far from home and rally (not attacking)", pl, p => p.away_idle_s >= 60 ? 1 : 0, h => `${h.reduce((s, p) => s + p.away_idle_s, 0)} unit-seconds`);
  add("free hits taken (attacker never hurt back)", pl, p => Object.keys(p.free).length, h => {
    const by = {};
    for (const p of h) for (const k in p.free) by[k] = (by[k] || 0) + p.free[k];
    return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(", ");
  });
  add("no anti-air 60 s after seeing armed aircraft", pl, p => p.air_react != null && (p.air_react < 0 || p.air_react > 60) ? 1 : 0, h => `reaction s: ${h.map(p => p.air_react).join(",")}`);
  add("thin anti-air while the enemy flies (share < 0.5)", pl, p => p.aa_share != null && p.aa_share < 0.5 ? 1 : 0, h => `shares: ${h.map(p => p.aa_share).join(",")}`);
  add("no detector 75 s after a cloaked enemy showed", pl, p => p.cloak_react != null && (p.cloak_react < 0 || p.cloak_react > 75) ? 1 : 0, h => `reaction s: ${h.map(p => p.cloak_react).join(",")}`);
  add("idle workers (> 3% of worker time)", pl, p => p.worker_idle > 0.03 ? 1 : 0, h => `shares: ${h.map(p => p.worker_idle.toFixed(2)).join(",")}`);
  add("supply blocked > 45 s with money in hand", pl, p => p.blocked_s > 45 ? 1 : 0, h => `seconds: ${h.map(p => p.blocked_s).join(",")}`);
  add("main resource floating > 1000 for over 2 min", pl, p => p.float_hi_s > 120 ? 1 : 0, h => `seconds: ${h.map(p => p.float_hi_s).join(",")}`);
  add("no second base by 12 min (games that long)", pl.filter(p => p.gmin >= 12 && (p.dead_at == null || p.dead_at >= 12)), p => !(p.bases[1] <= 12) ? 1 : 0, h => `${h.length}`);
  add("buildings beside a ramp or bridge", pl, p => p.near_ramp.length, h => h.slice(0, 6).map(p => p.map + ":" + p.near_ramp.map(b => b[0]).join("/")).join(" "));
  add("buildings in a mining lane", pl, p => p.in_lane.length, h => `${h.reduce((s, p) => s + p.in_lane.length, 0)} buildings: ` + h.slice(0, 5).map(p => p.map + ":" + p.in_lane.map(b => b[0]).join("/")).join(" "));
  add("ground units walled in", pl, p => p.boxed_s >= 60 ? 1 : 0, h => h.slice(0, 5).map(p => `${p.map}/${p.seed}:${p.boxed_s}s ${JSON.stringify(p.boxed.slice(0, 2))}`).join(" "));
  add("attack mode with no damage dealt for a minute", pl, p => p.att_idle_s >= 60 ? 1 : 0, h => `seconds: ${h.map(p => p.att_idle_s).join(",")}`);
  rows.sort((a, b) => b.share - a.share);
  out.push("\nPROBLEMS, most frequent first");
  for (const r of rows) out.push("  " + (r.share * 100).toFixed(0).padStart(3) + "%  " + r.text);
  // stuck detail
  const st = {};
  for (const p of pl) for (const s of p.stuck) { if (s.q) continue; const k = `${s.kind}/${s.o}/${s.mode}${s.role ? "/" + s.role : ""}`; st[k] = (st[k] || 0) + 1; }
  out.push("\nstuck by unit/order/mode: " + Object.entries(st).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${v}`).join(", "));
  const sm = {};
  for (const p of pl) for (const s of p.stuck) { if (s.q) continue; const k = `${p.map}@${s.x},${s.y}`; sm[k] = (sm[k] || 0) + 1; }
  out.push("stuck hot spots: " + Object.entries(sm).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} x${v}`).join(", "));
  out.push(`\neconomy: second base at (median) ${med(pl.filter(p => p.bases[1] != null).map(p => p.bases[1]))} min, third ${med(pl.filter(p => p.bases[2] != null).map(p => p.bases[2]))} min; ` +
    `float main ${Math.round(avg(pl.map(p => p.float_main)))} tech ${Math.round(avg(pl.map(p => p.float_tech)))}; idle workers ${(avg(pl.map(p => p.worker_idle)) * 100).toFixed(1)}%; blocked ${Math.round(avg(pl.map(p => p.blocked_s)))} s; peak army ${Math.round(avg(pl.map(p => p.peak_sup)))}`);
  // who wins
  const wins = {};
  for (const r of ok) for (const p of r.players) {
    const k = p.faction + "/" + p.strat;
    wins[k] = wins[k] || [0, 0];
    wins[k][1]++;
    if (r.winners && r.winners.includes(p.idx)) wins[k][0]++;
  }
  out.push("wins by plan: " + Object.entries(wins).map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(", "));
  return out.join("\n");
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  const mode = o._[0] || "suite";
  if (mode === "run") {
    const r = runGame(o);
    console.log(JSON.stringify(r));
    return;
  }
  const par = Number(o.jobs || Math.max(1, Math.min(6, os.cpus().length - 2)));
  const base = { dir: o.dir || null };
  const tick = (r, d, n) => process.stderr.write(`\r${d}/${n} `);
  if (mode === "report") {
    console.log(report(JSON.parse(fs.readFileSync(o._[1], "utf8"))));
    return;
  }
  if (mode === "suite") {
    const maps = String(o.maps || "CF,IE,TF,FB,HX,WL").split(",");
    const seeds = String(o.seeds || "1,2,3").split(",").map(Number);
    const jobs = [];
    const np = { CF: 2, IE: 2, TF: 4, FB: 4, HX: 6, WL: 2 };
    for (const m of maps) for (const s of seeds) jobs.push(Object.assign({}, base, { map: m, n: o.n || np[m] || 2, seed: s, minutes: o.minutes || 30, levels: o.levels || "hard", facs: o.facs || null, ffa: o.ffa || null, strats: o.strats || null }));
    const rs = await runMany(jobs, par, tick);
    process.stderr.write("\n");
    if (o.out) fs.writeFileSync(o.out, JSON.stringify(rs));
    console.log(o.json ? JSON.stringify(rs) : report(rs));
  } else if (mode === "scen") {
    const names = String(o.names || Object.keys(SCENARIOS).join(",")).split(",");
    const seeds = String(o.seeds || "1,2").split(",").map(Number);
    const levels = String(o.levels || "hard").split(",");
    const mapsS = String(o.maps || "CF").split(",");
    const facs = String(o.facs || "concord,court").split(",");
    const jobs = [];
    for (const nm of names) for (const lvl of levels) for (const f of facs) for (const of of ["concord", "court"]) for (const s of seeds) {
      if (nm === "cloak" && of !== "court") continue;          // (Veilblades are the Court's)
      if (nm === "mines" && of !== "concord") continue;
      jobs.push(Object.assign({}, base, { map: mapsS[s % mapsS.length], n: 2, seed: s, minutes: o.minutes || (nm === "turtle" ? 30 : 20), levels: lvl, facs: f + "," + of, scenario: nm, mass: o.mass || null, fleet: o.fleet || null, strats: o.strats || null }));
    }
    const rs = await runMany(jobs, par, tick);
    process.stderr.write("\n");
    if (o.out) fs.writeFileSync(o.out, JSON.stringify(rs));
    if (o.json) { console.log(JSON.stringify(rs)); return; }
    const by = {};
    for (const r of rs) {
      const k = r.job.scenario;
      (by[k] = by[k] || []).push(r);
    }
    for (const k in by) {
      const l = by[k], pass = l.filter(r => r.verdict && r.verdict.pass).length;
      console.log(`${k}: ${pass}/${l.length} pass`);
      for (const r of l) {
        const v = r.verdict || { error: r.err };
        console.log(`   ${v.pass ? "ok  " : "FAIL"} ${r.job.levels} ${r.job.facs} ${r.players ? r.players[0].strat : ""} seed ${r.job.seed}: ` + JSON.stringify(Object.assign({}, v, { pass: undefined })));
      }
    }
  } else if (mode === "ladder") {
    const pairs = String(o.pairs || "hard:normal,normal:easy,hard:easy,cheater:hard").split(",").map(s => s.split(":"));
    const games = Number(o.games || 12);
    const maps = String(o.maps || "CF,IE,WL").split(",");
    // (--facs concord,court: only that pairing, each faction in each seat and on each side in turn)
    const fpairs = o.facs ? [String(o.facs).split(","), String(o.facs).split(",").reverse()] : [["concord", "court"], ["court", "concord"], ["concord", "concord"], ["court", "court"]];
    const jobs = [];
    // (--k0 12 --games 12: the second half of a 24-game ladder, the same games as there)
    const k0 = Number(o.k0 || 0);
    for (const [a, b] of pairs) for (let k = k0; k < k0 + games; k++) {
      const swap = k % 2 === 1, fp = fpairs[(k >> 1) % fpairs.length];
      jobs.push(Object.assign({}, base, { map: maps[k % maps.length], n: 2, seed: Number(o.seed0 || 100) + k, minutes: o.minutes || 35, levels: swap ? b + "," + a : a + "," + b, facs: fp.join(","), pair: a + ":" + b, swap: swap ? 1 : null, strats: o.strats || null }));
    }
    const rs = await runMany(jobs, par, tick);
    process.stderr.write("\n");
    if (o.out) fs.writeFileSync(o.out, JSON.stringify(rs));
    const by = {};
    for (const r of rs) {
      const k = r.job.pair, s = by[k] = by[k] || { a: 0, b: 0, draw: 0, len: [], err: 0 };
      if (r.err || !r.players) { s.err++; continue; }
      const ai = r.job.swap ? 1 : 0;
      if (r.winner == null) {
        // no winner at the limit: the side that destroyed more counts half
        s.draw++;
      } else if (r.winner === ai) s.a++; else s.b++;
      s.len.push(r.minutes);
    }
    for (const k in by) { const s = by[k]; console.log(`${k}: ${s.a} - ${s.b} (draws ${s.draw}, errors ${s.err}), median ${med(s.len)} min`); }
    // wins by faction in games between the two factions, for each pairing of levels
    const fw = {};
    for (const r of rs) {
      if (!r.players || r.winner == null || r.players[0].faction === r.players[1].faction) continue;
      const k = r.job.pair, s = fw[k] = fw[k] || {};
      for (const pl of r.players) { const t = s[pl.faction] = s[pl.faction] || [0, 0]; t[1]++; if (pl.idx === r.winner) t[0]++; }
    }
    for (const k in fw) console.log(`${k} by faction: ` + Object.entries(fw[k]).map(([f, [w, n]]) => `${f} ${w}/${n}`).join(", "));
    console.log(`avg tick ${avg(rs.filter(r => r.avg_ms).map(r => r.avg_ms)).toFixed(2)} ms`);
    console.log("\nhow each level played (medians; bank = main/tech resource):\n" + levelTable(rs));
    console.log("\nhow each level attacked (army waves; size in supply, medians):\n" + waveTable(rs));
  } else if (mode === "levels") {
    // node dev/aiwatch.js levels out.json [more.json ...]: the levels table for saved ladder or suite results
    const rs = [];
    for (const f of o._.slice(1)) rs.push(...JSON.parse(fs.readFileSync(f, "utf8")));
    console.log(levelTable(rs) + "\n\n" + waveTable(rs));
  } else {
    console.error("modes: suite | scen | ladder | run");
    process.exit(2);
  }
}

main();
