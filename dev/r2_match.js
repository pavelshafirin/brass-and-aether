// Round-2 game-design review: whole games (AI v AI, or a scripted plan in a seat) with richer instrumentation than
// match.js: a 10 s timeline of army value, damage dealt (to army / workers / buildings), worker and building losses,
// a who-hurt-whom value matrix, research and building timings, first sight of each enemy kind (scouting), AI modes,
// ability use and the commands each seat issued. Scripted plans come from dev/r2_scripts.js.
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
    firstHit: null, modes: [], casts: {}, cmds: {}, notes: {} }));
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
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
        if (!t.is_bld) lastHit.set(t.id, [src_owner, ak]);
        if (st[src_owner].firstHit == null && !t.is_bld && !isW(t)) st[src_owner].firstHit = this.tick;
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
          if (lh) { add(st[lh[0]].wk, lh[1], 1); st[lh[0]].wkT.push(Math.round(this.tick / 30)); }
        }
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
  const handle_cmd = g.handle_cmd;
  g.handle_cmd = function (pidx, m) {
    if (pidx >= 0 && pidx < np && m && m.c) {
      add(st[pidx].cmds, m.c === "train" || m.c === "research" || m.c === "build" ? m.c + ":" + m.kind : m.c, 1);
    }
    return handle_cmd.call(this, pidx, m);
  };
  const ctx = { g, st, job, cost, isW, T: 32, notes: (i) => st[i].notes };
  scripts.forEach((s, i) => { if (s && s.setup) s.setup(ctx, i); });
  const limit = job.minutes * 60 * 30;
  while (g.tick < limit && !g.over) {
    g.step();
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
