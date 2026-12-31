// Co-op mission test: plays a mission headless with two allied computer players at each difficulty over several
// seeds, and reports win or loss, mission time, tick cost and NaNs, and the mission's own numbers: for the Nightrail
// (CX) trains destroyed and escaped and the bonus target; for the Siege of Bellwether (CS) each errand's outcome,
// what the final attack held, and how much of the Colossus and the Keep was left.
//   node dev/coop.js [--dir .] [--mission CX|CS] [--levels casual,normal,hard,brutal] [--seeds 4] [--seed0 1] [--ai hard]
//                    [--facs concord,court] [--minutes 40] [--jobs 8] [--log] [--one level seed] [--force all|none|half|110000]
//   --facs   the two commanders' factions; "mix" (default) varies them by seed
//   --log    with --one: print the mission's announcements and a line of state every minute
//   --force  (CS) decide every errand in advance: all spoiled, none spoiled (all carried out), every other one, or
//            a mask in errand order (1: spoiled, 0: carried out)
//            spoiled; the allied players then only build up and meet the final attack
// Each game runs in its own process (--jobs at once). A thrown error is reported with its stack and fails the run.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const a = process.argv.slice(2), o = { dir: path.join(__dirname, ".."), mission: "CX", levels: "casual,normal,hard,brutal", seeds: "4", seed0: "1", ai: "hard", facs: "mix", minutes: "40", jobs: "8" };
for (let i = 0; i < a.length; i++) {
  const k = a[i].replace(/^--/, "");
  if (k === "log") o.log = true; else if (k === "one") { o.one = [a[++i], Number(a[++i])]; } else o[k] = a[++i];
}
const MIX = [["concord", "court"], ["concord", "concord"], ["court", "court"], ["court", "concord"]];

function play(level, seed) {
  const dir = path.resolve(o.dir);
  globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
  globalThis.self = globalThis;
  let sd = seed * 7919 + 13;
  Math.random = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296; };
  vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
  const { Game } = globalThis.SIM;
  const facs = o.facs === "mix" ? MIX[seed % MIX.length] : o.facs.split(",");
  let over = null;
  const g = new Game([["A", true, facs[0]], ["B", true, facs[1]]], () => {}, (m) => { if (m.t === "over") over = m; }, seed, o.mission);
  const co = g.coop, siege = o.mission === "CS";
  co.set_level(level);
  if (o.force) co.force = o.force;
  g.ai = [0, 1].map((i) => co.make_ai(i, facs[i], o.ai));
  const ticks = Number(o.minutes) * 60 * 30;
  let worst = 0, total = 0, maxUnits = 0, err = null, plan = null, colAt = 0, armies0 = null;
  const keepPct = () => { const k = g.ents.get(co.keep && co.keep.id); return k && !k.dead ? Math.round(100 * k.hp / k.maxhp) : 0; };
  const colPct = () => { const c = co.colossus && co.colossus(); return c ? Math.round(100 * c.hp / c.maxhp) : 0; };
  const tasks = [{}, {}];
  const army = (i) => { let n = 0; for (const e of g.ents.values()) if (e.owner === i && !e.is_bld && !g.is_worker(e)) n += e.data.supply || 0; return n; };
  const seenTr = new Map();
  for (let t = 0; t < ticks && !g.over; t++) {
    const t0 = process.hrtime.bigint();
    try { g.step(); } catch (e) { err = String(e && e.stack || e); break; }
    const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    total += ms; if (ms > worst) worst = ms;
    const snap = g.snapshot();           // as the server does: drains the events
    if (o.log) for (const ev of snap.ev) if (ev[0] === "coop" && (ev[1] === "say" || ev[1] === "voice")) console.log(`  ${clock(g.tick)} ${ev[1] === "voice" ? "Brack (" + ev[3] + "): " : ev[3] === "info" ? "" : "[" + ev[3] + "] "}${ev[2]}`);
    if (siege && co.assault && !plan) { plan = co.assault.plan; colAt = g.tick; armies0 = [army(0), army(1)]; }
    if (t % 30 === 0) g.ai.forEach((ai, i) => { const k = ai.co_task || "-"; tasks[i][k] = (tasks[i][k] || 0) + 1; });
    if (o.log && !siege) for (const tr of co.trains) {
      // a line per train: the armies when it came out and when it was decided, and how much of the engine was left
      if (!seenTr.has(tr.no)) seenTr.set(tr.no, { a0: [army(0), army(1)], st: "run", hp: tr.cars[0].hp, did: [{}, {}] });
      const rec = seenTr.get(tr.no);
      // what each commander was doing while it ran, in seconds (with the reason when it held back)
      if (rec.st === "run" && tr.st === "run" && t % 30 === 0) g.ai.forEach((ai, i) => { const k = (ai.co_task || "idle") + (ai.co_task ? "" : ai.co_note ? " [" + ai.co_note.replace(/^train \d+: /, "").replace(/\d+ points/g, "points") + "]" : ""); rec.did[i][k] = (rec.did[i][k] || 0) + 1; });
      if (rec.st === "run" && tr.st !== "run") {
        rec.st = tr.st;
        console.log(`  ${clock(g.tick)} train ${tr.no} (${co.tracks[tr.track].name} ${tr.dir > 0 ? "eastbound" : "westbound"}, engine ${rec.hp} hp, ${tr.cars.length - 1} wagons) ${tr.left == null ? "destroyed" : "escaped with " + Math.round(tr.left * 100) + "% left"} after ${Math.round((g.tick - tr.t0) / 30)} s; armies ${rec.a0.join("/")} -> ${army(0)}/${army(1)}; ${rec.did.map((d, i) => "P" + i + " " + Object.keys(d).sort((a, b) => d[b] - d[a]).slice(0, 3).map((k) => k + " " + d[k] + "s").join(", ")).join(" | ")}`);
      }
    }
    if (t % 300 === 0) {
      let u = 0; for (const e of g.ents.values()) if (!e.is_bld && !e.is_res && !e.dead) u++;
      maxUnits = Math.max(maxUnits, u);
    }
    if (o.log && g.tick % 1800 === 0) {
      const sup = g.players.map((p) => p.used), foe = [...g.ents.values()].filter((e) => e.owner === co.foe && !e.is_bld).length;
      const what = siege ? `errands ${co.objs.map((x) => x.st[0]).join("")}  keep ${keepPct()}%` + (co.assault ? `  colossus ${colPct()}% at ${Math.round(100 * co.assault.s / co.roads[0].len)}% of the way` : "")
                         : `trains ${co.destroyed} destroyed, ${co.escaped} escaped`;
      console.log(`  ${clock(g.tick)} supply ${sup[0]}/${sup[1]}  hostile units ${foe}  ${what}  tasks ${g.ai.map((x) => x.co_task || "-").join("/")}  threat ${co.threat.map((x) => x.sup).join("/")}`);
    }
  }
  let nan = 0;
  for (const e of g.ents.values()) if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || !Number.isFinite(e.hp)) nan++;
  const c = over && over.coop;
  if (siege) return { level, seed, facs: facs.map((f) => (f === "court" ? "Court" : "Concord")).join("+"), result: err ? "ERROR" : !over ? "unfinished" : c.won ? "WIN" : "loss", why: c ? c.why : "",
                      errands: co.objs.map((x) => ({ wait: ".", live: "?", won: "+", lost: "-" })[x.st]).join(""), plan, armies: armies0, colAt: clock(colAt),
                      fight: colAt ? Math.round((g.tick - colAt) / 30) : 0, col: colPct(), keep: keepPct(), time: clock(g.tick), secs: Math.round(g.tick / 30),
                      alive: g.players.slice(0, 2).map((p) => (p.alive ? 1 : 0)).join(""), supply: g.players.slice(0, 2).map((p) => p.used).join("/"),
                      avg_ms: +(total / Math.max(1, g.tick)).toFixed(2), worst_ms: +worst.toFixed(0), maxUnits, nan, err, tasks };
  return { level, seed, facs: facs.map((f) => (f === "court" ? "Court" : "Concord")).join("+"), result: err ? "ERROR" : !over ? "unfinished" : c.won ? "WIN" : "loss", why: c ? c.why : "",
           destroyed: co.destroyed, escaped: co.escaped, bonus: co.bonus.done, time: clock(g.tick), secs: Math.round(g.tick / 30),
           outposts: co.stat.outposts, alive: g.players.slice(0, 2).map((p) => (p.alive ? 1 : 0)).join(""), supply: g.players.slice(0, 2).map((p) => p.used).join("/"),
           avg_ms: +(total / Math.max(1, g.tick)).toFixed(2), worst_ms: +worst.toFixed(0), maxUnits, nan, err, tasks };
}
function clock(tick) { const s = Math.floor(tick / 30); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }

if (o.one) {
  const r = play(o.one[0], o.one[1]);
  if (process.send) process.send(r); else console.log(JSON.stringify(r));
  if (r.err) console.error(r.err);
} else {
  const jobs = [];
  for (const lv of o.levels.split(",")) for (let s = 0; s < Number(o.seeds); s++) jobs.push([lv, Number(o.seed0) + s]);
  const res = [];
  let next = 0, running = 0;
  const pass = a.filter((x, i) => !["--levels", "--seeds", "--seed0", "--jobs"].includes(x) && !["--levels", "--seeds", "--seed0", "--jobs"].includes(a[i - 1]));
  const done = () => {
    res.sort((x, y) => o.levels.split(",").indexOf(x.level) - o.levels.split(",").indexOf(y.level) || x.seed - y.seed);
    let bad = 0;
    for (const lv of o.levels.split(",")) {
      const rs = res.filter((r) => r.level === lv);
      for (const r of rs) {
        if (o.mission === "CS") {
          const P = r.plan;
          console.log(`${lv.padEnd(7)} seed ${String(r.seed).padStart(2)} ${r.facs}  ${r.result.padEnd(10)} errands ${r.errands || "?"}  ` +
                      (P ? `attack: modules ${(P.mods || []).join("+") || "none"} hull ${P.hp} armour ${P.armor} bands ${P.bands} escort ${P.escort}  armies ${r.armies.join("/")} at ${r.colAt}; fought ${r.fight}s, colossus ${r.col}% left, keep ${r.keep}%  `
                         : "no assault  ") + `time ${r.time}  alive ${r.alive}  tick ${r.avg_ms} ms (worst ${r.worst_ms})  units ${r.maxUnits}  nan ${r.nan}`);
          if (r.err) { console.log(r.err); bad++; }
          if (r.nan) bad++;
          continue;
        }
        console.log(`${lv.padEnd(7)} seed ${String(r.seed).padStart(2)} ${r.facs}  ${r.result.padEnd(10)} trains ${r.destroyed} destroyed / ${r.escaped} escaped  bonus ${r.bonus}/2  outposts ${r.outposts}  time ${r.time}  alive ${r.alive}  supply ${r.supply}  tick ${r.avg_ms} ms (worst ${r.worst_ms})  units ${r.maxUnits}  nan ${r.nan}`);
        if (r.err) { console.log(r.err); bad++; }
        if (r.nan) bad++;
      }
      const wins = rs.filter((r) => r.result === "WIN").length, avg = rs.reduce((s, r) => s + r.secs, 0) / Math.max(1, rs.length);
      console.log(`${lv.padEnd(7)} => ${wins}/${rs.length} won, average ${clock(avg * 30)}` + (o.mission === "CS" ? "" : `, bonus ${rs.reduce((s, r) => s + r.bonus, 0)}/${rs.length * 2}`));
    }
    process.exit(bad ? 1 : 0);
  };
  const pump = () => {
    while (running < Number(o.jobs) && next < jobs.length) {
      const [lv, seed] = jobs[next++];
      running++;
      const ch = cp.fork(__filename, pass.concat(["--one", lv, String(seed)]), { stdio: ["ignore", "ignore", "inherit", "ipc"] });
      let got = false;
      ch.on("message", (r) => { got = true; res.push(r); });
      // (a child that dies without a result: its stack, if it threw, is on stderr; the exit code and signal say whether it
      // was killed from outside, e.g. SIGKILL from the out-of-memory killer, rather than failing in the game)
      ch.on("exit", (code, sig) => { if (!got) res.push({ level: lv, seed, facs: "?", result: "ERROR", destroyed: 0, escaped: 0, bonus: 0, time: "?", secs: 0, outposts: 0, alive: "", supply: "", avg_ms: 0, worst_ms: 0, maxUnits: 0, nan: 0, err: `the game's process died (exit code ${code}, signal ${sig})` }); running--; if (next >= jobs.length && !running) done(); else pump(); });
    }
  };
  pump();
}
