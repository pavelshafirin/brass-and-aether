// Many whole AI-vs-AI games in parallel, for balance and pacing: win rates by match-up, map and strategy, game
// length, economy and army over time, when tech buildings appear, and what each unit kind cost, lost and killed.
//   node dev/match.js . [--games 48] [--maps CF,IE,FB] [--matchups CF,CC,FF] [--minutes 30] [--level hard] [--jobs 8]
//                       [--json out.json] [--seed 1] [-v]
//   node dev/match.js . --report out.json           print the report for a saved run (the file is rewritten after
//                                                   every finished game, so a run that was cut short still counts)
// Match-up letters: C = Brass Concord, F = Verdant Court ("CF" = Concord against Court; seats alternate game by game).
// Everything is gathered by wrapping sim methods from here (damage, cleanup, spawn_unit); the sim is not changed.
// "killed" for a unit kind is the value of the damage it dealt (damage / target's health x target's price), so
// splash and finishing blows are counted fairly.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const argv = process.argv.slice(2);
const flags = {}, pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "-v") flags.v = true; else if (a.startsWith("--")) flags[a.slice(2)] = argv[++i]; else pos.push(a);
}
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));
const FAC = { C: "concord", F: "court" };

function playGame(job) {
  globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
  globalThis.self = globalThis;
  let seed = job.seed >>> 0;
  Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
  const { Game, AI, CourtAI } = globalThis.SIM;
  const U = GAME_DATA.units, B = GAME_DATA.buildings;
  const cost = (e) => { const d = e.data; return (d.cost ? d.cost[0] + d.cost[1] : 0) / (!e.is_bld && d.pack ? d.pack : 1); };
  let over = null;
  const g = new Game(job.facs.map((f, i) => ["AI" + i, true, f, null]), () => {}, (m) => { if (m.t === "over") over = m; }, job.seed, job.map);
  g.ai = job.facs.map((f, i) => new (f === "court" ? CourtAI : AI)(g, i, job.level, job.strats ? job.strats[i] : null));
  const st = job.facs.map((f, i) => ({ fac: f, strat: g.ai[i].strat, made: {}, lost: {}, dealt: {}, first: {}, samples: [], firstHit: null }));
  const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
  const damage = g.damage;
  g.damage = function (t, amount, src_owner, ap, attacker) {
    const before = t.hp;
    damage.call(this, t, amount, src_owner, ap, attacker);
    if (t.owner >= 0 && src_owner != null && src_owner >= 0 && src_owner !== t.owner && before > 0) {
      const d = before - Math.max(0, t.hp);
      if (d > 0) {
        add(st[src_owner].dealt, attacker && attacker.kind ? attacker.kind : "other", d / t.maxhp * cost(t));
        if (st[src_owner].firstHit == null && !t.is_bld && !(t.data.tags || []).includes("worker")) st[src_owner].firstHit = this.tick;
      }
    }
  };
  const cleanup = g.cleanup;
  g.cleanup = function () {
    for (const e of this.ents.values()) {
      if (e.hp != null && e.hp <= 0 && !e.is_res && e.owner >= 0 && !e.illusion && !e.dead) add(st[e.owner].lost, e.kind, cost(e));
    }
    cleanup.call(this);
  };
  const spawn_unit = g.spawn_unit;
  g.spawn_unit = function (kind, owner, x, y) {
    if (owner >= 0 && this.tick > 0) add(st[owner].made, kind, 1);
    return spawn_unit.call(this, kind, owner, x, y);
  };
  const limit = job.minutes * 60 * 30;
  while (g.tick < limit && !g.over) {
    g.step();
    if (g.tick % 30 === 0) {
      for (const e of g.ents.values()) {
        if (e.is_bld && e.done && e.owner >= 0 && st[e.owner].first[e.kind] == null) st[e.owner].first[e.kind] = Math.round(g.tick / 30);
      }
    }
    if (g.tick % 900 === 0) {
      for (const p of g.players) {
        const s = { t: g.tick / 30, workers: 0, army: 0, armySup: 0, bld: 0, coal: Math.round(p.coal), aether: Math.round(p.aether),
                    mined: p.mined.map(Math.round), sup: p.used, cap: p.cap, comp: {}, halls: 0 };
        for (const e of g.ents.values()) {
          if (e.owner !== p.idx || e.dead) continue;
          if (e.is_bld) { s.bld += cost(e); if (e.data.townhall && e.done) s.halls++; continue; }
          if ((e.data.tags || []).includes("worker")) { s.workers++; continue; }
          s.army += cost(e); s.armySup += e.data.supply; add(s.comp, e.kind, 1);
        }
        st[p.idx].samples.push(s);
      }
    }
  }
  const score = g.players.map((p) => { let v = 0; for (const e of g.ents.values()) if (e.owner === p.idx && !e.dead) v += cost(e) * (e.is_bld ? 1 : 1); return Math.round(v); });
  let winner = over ? over.winner : -1;
  const timeout = !over;
  return { map: job.map, facs: job.facs, seed: job.seed, secs: Math.round(g.tick / 30), winner, timeout, score,
           killed: g.players.map((p) => Math.round(p.killed)), lostv: g.players.map((p) => Math.round(p.lost)), st };
}

if (pos[1] === "_game") {
  let inp = "";
  process.stdin.on("data", (d) => { inp += d; });
  process.stdin.on("end", () => { process.stdout.write(JSON.stringify(playGame(JSON.parse(inp)))); });
} else if (flags.report) {
  const all = JSON.parse(fs.readFileSync(flags.report, "utf8"));
  report(all.filter((r) => !r.error), all.filter((r) => r.error));
} else {
  const maps = (flags.maps || "CF,IE,FB").split(","), mus = (flags.matchups || "CF").split(",");
  const games = Number(flags.games || 24), minutes = Number(flags.minutes || 30), level = flags.level || "hard";
  const S = { concord: ["bio", "mech", "air", "rush"], court: ["fey", "beast", "mixed"] };
  const jobs = [];
  for (let i = 0; i < games; i++) {
    const mu = mus[i % mus.length];
    let facs = [FAC[mu[0]], FAC[mu[1]]];
    const k = Math.floor(i / mus.length);
    // every strategy pairing comes up in turn; seats swap every other game so a map's seats can't favour a faction
    let strats = [S[facs[0]][k % S[facs[0]].length], S[facs[1]][Math.floor(k / S[facs[0]].length + k) % S[facs[1]].length]];
    if (k % 2 === 1) { facs = [facs[1], facs[0]]; strats = [strats[1], strats[0]]; }
    jobs.push({ map: maps[Math.floor(i / mus.length) % maps.length], facs, strats: flags.randstrat ? null : strats, seed: Number(flags.seed || 1) * 1000 + i * 37 + 11, minutes, level });
  }
  const res = [];
  let next = 0, running = 0;
  const nj = Math.min(Number(flags.jobs || 8), jobs.length);
  const launch = () => {
    while (running < nj && next < jobs.length) {
      const job = jobs[next++]; running++;
      const child = cp.spawn(process.execPath, [__filename, dir, "_game"], { stdio: ["pipe", "pipe", "inherit"] });
      let buf = "";
      child.stdout.on("data", (d) => { buf += d; });
      child.on("close", (code) => {
        running--;
        if (code === 0 && buf) res.push(JSON.parse(buf)); else res.push({ error: true, job });
        if (flags.json) fs.writeFileSync(flags.json, JSON.stringify(res));
        process.stderr.write(`\r${res.length}/${jobs.length}  `);
        if (res.length === jobs.length) { process.stderr.write("\n"); report(res.filter((r) => !r.error), res.filter((r) => r.error)); } else launch();
      });
      child.stdin.end(JSON.stringify(job));
    }
  };
  launch();
}

function report(res, errors) {
  const D = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8")), U = D.units, B = D.buildings;
  if (errors.length) console.log(`!! ${errors.length} games crashed: ` + errors.map((e) => JSON.stringify(e.job)).join(" "));
  const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  const mmss = (s) => (Number.isFinite(s) ? Math.floor(s / 60) + ":" + String(Math.round(s % 60)).padStart(2, "0") : "  -  ");
  const pct = (a, b) => (b ? Math.round(a / b * 100) + "%" : "-");
  // a game that ran out of time goes to the side with clearly more left (units + buildings), else it is a draw
  const outcome = (r) => (!r.timeout ? r.winner : r.score[0] > r.score[1] * 1.5 ? 0 : r.score[1] > r.score[0] * 1.5 ? 1 : -1);
  console.log(`${res.length} games, ${res.filter((r) => r.timeout).length} ran out of time (${flags.minutes || 30} min).`);
  const tally = (label, keyf) => {
    const t = {};
    for (const r of res) {
      const w = outcome(r);
      for (const i of [0, 1]) {
        const k = keyf(r, i); if (k == null) continue;
        t[k] = t[k] || { n: 0, w: 0, d: 0 };
        t[k].n++; if (w === i) t[k].w++; else if (w < 0) t[k].d++;
      }
    }
    console.log("\n" + label);
    for (const k of Object.keys(t).sort()) console.log(`  ${k.padEnd(28)} ${String(t[k].w).padStart(3)} won of ${String(t[k].n).padStart(3)}${t[k].d ? " (" + t[k].d + " drawn)" : ""}   ${pct(t[k].w + t[k].d / 2, t[k].n)}`);
  };
  const mixed = (r) => r.facs[0] !== r.facs[1];
  tally("Win rate by faction (Concord v Court games only):", (r, i) => (mixed(r) ? r.facs[i] : null));
  tally("... by map:", (r, i) => (mixed(r) ? r.map + " " + r.facs[i] : null));
  tally("... by strategy (all games):", (r, i) => r.facs[i] + " " + r.st[i].strat);
  tally("... by seat (all games):", (r, i) => r.map + " seat " + i);
  const len = res.filter((r) => !r.timeout).map((r) => r.secs);
  console.log(`\nGame length (decided games): median ${mmss(med(len))}, shortest ${mmss(Math.min(...len))}, longest ${mmss(Math.max(...len))}; ` +
    `under 10 min ${pct(len.filter((s) => s < 600).length, res.length)}, 10-20 min ${pct(len.filter((s) => s >= 600 && s < 1200).length, res.length)}, over 20 min or undecided ${pct(res.length - len.filter((s) => s < 1200).length, res.length)}`);
  const fh = res.flatMap((r) => r.st.map((s) => s.firstHit).filter((x) => x != null)).map((t) => t / 30);
  console.log(`First blood (first damage to an enemy army unit or building): median ${mmss(med(fh))}`);
  // economy and army over time, by faction
  console.log("\nTimeline (median over all players of a faction still in the game):");
  for (const fac of ["concord", "court"]) {
    console.log(`  ${fac}:  min | workers  halls  supply  army value | bank coal/aeth | income/min coal/aeth`);
    for (const m of [2, 4, 6, 8, 10, 12, 15, 20]) {
      const rows = [];
      for (const r of res) for (const s of r.st) {
        if (s.fac !== fac) continue;
        const a = s.samples.find((x) => x.t === m * 60), b = s.samples.find((x) => x.t === (m - 2) * 60);
        if (a) rows.push([a.workers, a.halls, a.sup, a.army, a.coal, a.aether, (a.mined[0] - (b ? b.mined[0] : 0)) / 2, (a.mined[1] - (b ? b.mined[1] : 0)) / 2]);
      }
      if (rows.length < 2) continue;
      const c = (i) => Math.round(med(rows.map((x) => x[i])));
      console.log(`         ${String(m).padStart(4)} | ${String(c(0)).padStart(5)} ${String(c(1)).padStart(6)} ${String(c(2)).padStart(7)} ${String(c(3)).padStart(10)}  | ${String(c(4)).padStart(6)}/${String(c(5)).padEnd(6)} | ${String(c(6)).padStart(6)}/${String(c(7)).padEnd(6)}   (${rows.length} players)`);
    }
  }
  console.log("\nFirst finished building of each kind (median time, share of players who built one):");
  for (const fac of ["concord", "court"]) {
    const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
    if (!ps.length) continue;
    const kinds = Object.keys(B).filter((k) => B[k].faction === fac && ps.some((s) => s.first[k] != null));
    kinds.sort((a, b) => med(ps.map((s) => s.first[a]).filter((x) => x != null)) - med(ps.map((s) => s.first[b]).filter((x) => x != null)));
    console.log("  " + fac + ": " + kinds.map((k) => { const ts = ps.map((s) => s.first[k]).filter((x) => x != null); return `${k} ${mmss(med(ts))} (${pct(ts.length, ps.length)})`; }).join(", "));
  }
  console.log("\nUnits (per player-game of the faction): made, value made, value lost, damage value dealt, dealt / made value:");
  for (const fac of ["concord", "court"]) {
    const ps = res.flatMap((r) => r.st.filter((s) => s.fac === fac));
    if (!ps.length) continue;
    console.log("  " + fac);
    const rows = [];
    for (const k of Object.keys(U).concat(Object.keys(B).filter((b) => B[b].dmg))) {
      const d = U[k] || B[k];
      if (d.faction !== fac) continue;
      const c = (d.cost[0] + d.cost[1]) / (d.pack || 1);
      const made = ps.reduce((s, p) => s + (p.made[k] || 0), 0) / ps.length;
      const lost = ps.reduce((s, p) => s + (p.lost[k] || 0), 0) / ps.length;
      const dealt = ps.reduce((s, p) => s + (p.dealt[k] || 0), 0) / ps.length;
      if (!made && !dealt && !lost) { rows.push(`    ${k.padEnd(13)} never built`); continue; }
      rows.push(`    ${k.padEnd(13)} ${made.toFixed(1).padStart(6)} ${String(Math.round(made * c)).padStart(7)} ${String(Math.round(lost)).padStart(7)} ${String(Math.round(dealt)).padStart(7)}   ${made * c ? (dealt / (made * c)).toFixed(2) : "  - "}`);
    }
    console.log(rows.join("\n"));
  }
  if (flags.v) {
    console.log("\nGames:");
    for (const r of res) console.log(`  ${r.map} ${r.facs[0]}/${r.st[0].strat} v ${r.facs[1]}/${r.st[1].strat}: ${r.timeout ? "timeout" : "won by " + r.facs[r.winner] + " (seat " + r.winner + ")"} at ${mmss(r.secs)}, killed ${r.killed.join("/")}, left ${r.score.join("/")}`);
  }
}
