// Determinism checks for lockstep play: every player's machine runs the simulation from the same commands, so it
// must give bit-identical results everywhere (see "Determinism" in AGENTS.md).
//   node dev/det.js lint                  forbidden calls in sim_bundle.js (Math.sin, Math.random, Date.now, ...)
//   node dev/det.js twice [--minutes 10]  every scenario twice in Node, once taking snapshots every tick and once
//                                         never (snapshots must not touch the game), hashes compared every tick
//   node dev/det.js ff [--minutes 10] [--every 30] [--port 9461] [--http 8313]
//                                         every scenario in Node (V8) and in headless Firefox (SpiderMonkey, in a Web
//                                         Worker like the game), hashes compared every --every ticks
//   node dev/det.js serial [--at 3] [--minutes 5]
//                                         save each scenario at --at minutes (Game.serialize), restore it in a fresh
//                                         process (Game.deserialize) and run both --minutes more: the restored copy's
//                                         hash must equal the original's at once and on every tick after
//   node dev/det.js [all]                 lint, twice, serial and ff
//   options: --only name,name (scenarios, see SCEN below) · --dir path (another copy of the game) · --jobs n
// On a mismatch it narrows down to the first tick that differs and prints which parts differ (the game's own fields,
// which entities, which computer player) and, field by field, how. Exit code 1 on any failure.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), http = require("http"), os = require("os");
const { spawn } = require("child_process");

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const DIR = path.resolve(opt("dir", path.join(__dirname, "..")));
const MINUTES = Number(opt("minutes", 10));
const EVERY = Number(opt("every", 30));
const ONLY = opt("only", null);
const JOBS = Number(opt("jobs", Math.max(2, Math.min(8, os.cpus().length - 2))));
const mode = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--"))) || "all";

// ------------------------------------------------------------------------------------------------ scenarios
// Games between computer players (they run inside the simulation, so they must be deterministic too): fixed and
// generated maps, two to six players, both factions, every level, teams, the co-op missions and the tutorial.
const slot = (name, faction, level, team = null) => ({ name, ai: true, faction, team, hc: 0, level });
const human = (name, faction) => ({ name, ai: false, faction, team: null, hc: 0, level: null });
const SCEN = {
  cf_1v1: { map: "CF", seed: null, rseed: 11, slots: [slot("A", "concord", "hard"), slot("B", "court", "hard")] },
  ie_court: { map: "IE", seed: null, rseed: 12, slots: [slot("A", "court", "normal"), slot("B", "court", "cheater")] },
  rg_concord: { map: "RG", seed: null, rseed: 13, slots: [slot("A", "concord", "easy"), slot("B", "concord", "hard")] },
  ts_3ffa: { map: "TS", seed: null, rseed: 14, slots: [slot("A", "court", "hard"), slot("B", "concord", "hard"), slot("C", "court", "normal")] },
  tf_2v2: { map: "TF", seed: null, rseed: 15, slots: [slot("A", "concord", "hard"), slot("B", "court", "hard"), slot("C", "court", "hard"), slot("D", "concord", "hard")] },
  fb_teams: { map: "FB", seed: null, rseed: 16, teams: true, slots: [slot("A", "concord", "hard", 0), slot("B", "court", "normal", 1), slot("C", "concord", "normal", 0), slot("D", "court", "hard", 1)] },
  hx_6ffa: { map: "HX", seed: null, rseed: 17, slots: ["concord", "court", "concord", "court", "court", "concord"].map((f, i) => slot("P" + i, f, i % 2 ? "hard" : "normal")) },
  wl_gen: { map: "WL", seed: 4242, rseed: 18, slots: [slot("A", "court", "hard"), slot("B", "concord", "hard")] },
  coop_cx: { map: "CX", seed: null, rseed: 19, coop: "normal", slots: [slot("A", "concord", "hard"), slot("B", "court", "normal")] },
  coop_cs: { map: "CS", seed: null, rseed: 20, coop: "hard", slots: [slot("A", "court", "hard"), slot("B", "concord", "hard")] },
  tutorial: { map: "TU", seed: null, rseed: 21, tutorial: true, slots: [human("Student", "concord"), slot("Verdant Outpost", "court", "normal")] },
};
const spec_of = (name) => Object.assign({ tutorial: false, coop: null, auto: false, teams: false }, SCEN[name]);
const scen_names = () => (ONLY ? ONLY.split(",") : Object.keys(SCEN)).filter((n) => {
  if (!SCEN[n]) { console.error("no scenario " + n); process.exit(2); }
  return true;
});

// ------------------------------------------------------------------------------------------------ running in Node
let loaded = false;
function load() {
  if (loaded) return;
  globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8"));
  globalThis.self = globalThis;
  vm.runInThisContext(fs.readFileSync(path.join(DIR, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, "det_run.js"), "utf8"), { filename: "det_run.js" });
  loaded = true;
}
const node_run = (name, o) => { load(); return globalThis.DET.run(spec_of(name), o); };

// a run in a child process (so several scenarios go at once); resolves with DET.run's result
function child_run(name, o) {
  return new Promise((res, rej) => {
    const p = spawn(process.execPath, [__filename, "__child", "--dir", DIR], { stdio: ["pipe", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d) => { out += d; });
    p.on("exit", (code) => { try { res(JSON.parse(out)); } catch (e) { rej(new Error(`${name}: child failed (${code}) ${out.slice(0, 300)}`)); } });
    p.stdin.end(JSON.stringify({ name, o }));
  });
}
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (k < items.length) { const i = k++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// ------------------------------------------------------------------------------------------------ comparing
function first_diff(ha, hb) {
  const mb = new Map(hb);
  for (const [t, h] of ha) if (mb.has(t) && mb.get(t) !== h) return t;
  return null;
}
// what differs between two dumps of one thing (field paths and both values), at most n lines
function diff_dump(a, b, pre = "", out = [], n = 30) {
  if (out.length >= n) return out;
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff_dump(a[k], b[k], pre ? pre + "." + k : k, out, n);
  } else if (JSON.stringify(a) !== JSON.stringify(b)) {
    out.push(`    ${pre}: ${JSON.stringify(a)?.slice(0, 120)}  vs  ${JSON.stringify(b)?.slice(0, 120)}`);
  }
  return out;
}
// Two runners (each: (name, opt) -> promise of DET.run's result) part ways somewhere in (lo, hi]: find the tick, and
// report the parts and fields that differ there.
async function explain(name, ra, rb, lo, hi, la, lb) {
  const o = { ticks: hi, every: 1e9, from: lo, to: hi };
  const [a, b] = await Promise.all([ra(name, o), rb(name, o)]);
  const t = first_diff(a.fine, b.fine);
  if (t == null) return `  (could not reproduce the difference between ticks ${lo} and ${hi})`;
  const [pa, pb] = await Promise.all([ra(name, { ticks: t, every: 1e9, parts: [t - 1, t] }), rb(name, { ticks: t, every: 1e9, parts: [t - 1, t] })]);
  const A = pa.parts[t], B = pb.parts[t];
  const what = [];
  if (A.core !== B.core) what.push(null);
  for (const id of new Set([...Object.keys(A.ents), ...Object.keys(B.ents)])) if (A.ents[id] !== B.ents[id]) what.push(Number(id));
  if (A.ai.some((h, i) => h !== B.ai[i])) what.push("ai");
  if (A.coop !== B.coop) what.push("coop");
  const lines = [`  first differing tick: ${t} (${(t / 30).toFixed(1)} s). Parts that differ: ` +
    what.map((w) => (w === null ? "game fields" : typeof w === "number" ? "entity #" + w : w)).slice(0, 20).join(", ") + (what.length > 20 ? ` and ${what.length - 20} more` : "")];
  const ids = what.slice(0, 6);
  const [da, db] = await Promise.all([ra(name, { ticks: t, every: 1e9, dump: { [t]: ids } }), rb(name, { ticks: t, every: 1e9, dump: { [t]: ids } })]);
  for (let i = 0; i < ids.length; i++) {
    const w = ids[i];
    lines.push(`  ${w === null ? "game fields" : typeof w === "number" ? "entity #" + w + " (" + (da.dumps[t][i][1]?.kind ?? db.dumps[t][i][1]?.kind) + ")" : w}, ${la} vs ${lb}:`);
    lines.push(...diff_dump(da.dumps[t][i][1], db.dumps[t][i][1]));
  }
  return lines.join("\n");
}

// ------------------------------------------------------------------------------------------------ lint
// Forbidden in the simulation: anything whose result can differ between machines or browsers. Allowed only where
// listed here (section, a pattern of the line, why).
const FORBID = [
  [/\bMath\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|hypot|cbrt)\s*\(/, "engine-dependent maths: use DM"],
  [/\*\*/, "the ** operator is Math.pow: use DM.pow"],
  [/\bMath\.random\b/, "unseeded randomness: draw from the game's rng"],
  [/(^|[^.\w])random\.(random|uniform|randint|randrange|choice|choices|shuffle)\b/, "the lobby's unseeded stream: draw from the game's rng (this.rng, this.g.rng)"],
  [/\bDate\.now\b|\bnew Date\b|\bperformance\.now\b/, "the clock: only for measuring, never for state"],
  [/\b(localeCompare|toLocaleString|toLocaleUpperCase|toLocaleLowerCase|Intl\.)/, "locale-dependent"],
  [/\bcrypto\.|\bgetRandomValues\b/, "unseeded randomness"],
  [/\b(setTimeout|setInterval|requestAnimationFrame)\b/, "timers: the game advances only by step()"],
  [/\bWeakRef\b|\bFinalizationRegistry\b/, "depends on the garbage collector"],
];
const ALLOW = [
  ["helpers.js", /^function Rand\(seed\)|Math\.random\(\) \* 4294967296/, "Rand without a seed (the lobby's stream)"],
  ["helpers.js", /^const random = new Rand\(\);/, "the lobby's stream itself"],
  ["hand-designed", /this\.rseed = opts && opts\.rseed != null/, "a game built without a given random seed draws one (tests, sandbox)"],
  ["hand-designed", /this\.seed = seed != null \? seed : random\.randrange/, "a map seed when none is given (the host's choice, sent to all)"],
  ["server.js", /performance\.now|setTimeout|clearTimeout|Date\.now/, "the lobby's clock and the guests' turn loop (outside the simulation), a replay's date"],
  ["server.js", /random\.(choice|randrange)\(/, "the lobby settles random factions and seeds before the game is built"],
];
function lint() {
  const src = fs.readFileSync(path.join(DIR, "sim_bundle.js"), "utf8").split("\n");
  let section = "?";
  const bad = [];
  src.forEach((line, i) => {
    const m = /^\/\/ ---- (\S+)/.exec(line);
    if (m) section = m[1];
    // code only: drop a trailing // comment and string contents (roughly: enough for this file's style)
    const code = line.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g, '""').replace(/(^|\s)\/\/.*$/, "");
    for (const [re, why] of FORBID) {
      if (!re.test(code)) continue;
      if (ALLOW.some(([s, p]) => s === section && p.test(line.trim()))) continue;
      bad.push(`  sim_bundle.js:${i + 1} [${section}] ${why}\n      ${line.trim().slice(0, 140)}`);
    }
  });
  console.log(bad.length ? `lint: ${bad.length} forbidden call(s)\n` + bad.join("\n") : "lint: clean");
  return bad.length === 0;
}

// ------------------------------------------------------------------------------------------------ twice
async function twice() {
  const ticks = Math.round(MINUTES * 60 * 30);
  let ok = true;
  const names = scen_names();
  await pool(names, JOBS, async (name) => {
    // A takes no snapshots, B a snapshot (and the snow tracks for every player) every tick
    const [a, b] = await Promise.all([child_run(name, { ticks, every: 1 }), child_run(name, { ticks, every: 1, snap: 1 })]);
    const t = first_diff(a.hashes, b.hashes) ?? (a.ticks !== b.ticks ? Math.min(a.ticks, b.ticks) : null);
    const line = `twice ${name.padEnd(11)} ticks ${String(a.ticks).padStart(5)}${a.over ? " (over)" : ""}  units<=${a.units}  ` +
      `tick ${(a.ms / a.ticks).toFixed(2)} ms  hash ${(a.hash_ms / a.hashes.length).toFixed(3)} ms`;
    if (t == null) { console.log(line + "  identical"); return; }
    ok = false;
    const lo = a.hashes.filter(([k]) => k < t).length ? t - 1 : 0;
    // (how the two runs differed, for a difference that a rerun does not show again: how many of the compared ticks
    // differ and until when, so a state that parted for good is told from one wrong hash, and which of the two runs
    // the rerun agrees with at that tick, so the odd one out is known)
    const mb = new Map(b.hashes), bad = a.hashes.filter(([k, h]) => mb.has(k) && mb.get(k) !== h).map(([k]) => k);
    const re = await child_run(name, { ticks: t, every: 1e9, from: t, to: t }), rh = re.fine.length ? re.fine[0][1] : null;
    const ha = new Map(a.hashes).get(t), hb = mb.get(t);
    const who = rh == null ? "no rerun hash" : rh === ha && rh !== hb ? "a rerun agrees with the run without snapshots: the run with snapshots was the odd one" :
      rh === hb && rh !== ha ? "a rerun agrees with the run with snapshots: the run without was the odd one" : rh === ha ? "a rerun agrees with both" : "a rerun agrees with neither";
    console.log(line + `  DIFFER\n  first at tick ${t}; ${bad.length} of ${a.hashes.length} compared ticks differ, the last at ${bad[bad.length - 1]}; ${who}\n` +
      await explain(name, (n, o) => child_run(n, o), (n, o) => child_run(n, Object.assign({ snap: 1 }, o)), lo, t, "no snapshots", "snapshots"));
  });
  return ok;
}

// ------------------------------------------------------------------------------------------------ serial
async function serial() {
  const at = Math.round(Number(opt("at", 3)) * 60 * 30), more = Math.round(MINUTES * 60 * 30);
  let ok = true;
  await pool(scen_names(), JOBS, async (name) => {
    const a = await child_run(name, { ticks: at + more, every: 1, save: at });
    if (!a.saved) { console.log(`serial ${name.padEnd(11)} game over before tick ${at}: skipped`); return; }
    const b = await child_run(name, { ticks: at + more, every: 1, load: a.saved });
    const t = first_diff(a.hashes, b.hashes) ?? (a.ticks !== b.ticks ? Math.min(a.ticks, b.ticks) : null);
    const same0 = b.loaded_hash === a.saved_hash;
    const line = `serial ${name.padEnd(11)} at ${at}  ${(a.saved.length / 1024).toFixed(0)} kB JSON  serialize ${a.save_ms.toFixed(1)} ms + ` +
      `stringify ${a.json_ms.toFixed(1)} ms, restore ${b.load_ms.toFixed(1)} ms  then ${b.hashes.length} ticks`;
    if (same0 && t == null) { console.log(line + "  identical"); return; }
    ok = false;
    console.log(line + `  DIFFER (${same0 ? "same hash when restored, " : "a different hash when restored, "}first differing tick ${t})`);
  });
  return ok;
}

// ------------------------------------------------------------------------------------------------ Node vs Firefox
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json" };
function serve(port) {
  const srv = http.createServer((req, res) => {
    const p = path.join(DIR, decodeURIComponent(req.url.split("?")[0]));
    if (!p.startsWith(DIR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": MIME[path.extname(p)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((res) => srv.listen(port, "127.0.0.1", () => res(srv)));
}
async function firefox() {
  const ticks = Math.round(MINUTES * 60 * 30);
  const port = Number(opt("port", 9461)), hport = Number(opt("http", 8313));
  // dev/det.js may run from another copy (--dir): the page and worker come from that copy, det_run.js too
  for (const f of ["det.html", "det_worker.js", "det_run.js"]) {
    const dst = path.join(DIR, "dev", f);
    if (path.resolve(dst) !== path.join(__dirname, f)) fs.copyFileSync(path.join(__dirname, f), dst);
  }
  const srv = await serve(hport);
  const { launch } = require("./ffx.js");
  const b = await launch({ port, width: 800, height: 600 });
  let ok = true;
  try {
    await b.goto(`http://127.0.0.1:${hport}/dev/det.html`);
    const ua = await b.eval("navigator.userAgent");
    console.log(`Node ${process.version} (V8) against ${ua.replace(/^.*\) /, "")} (SpiderMonkey)`);
    const ff_run = (name, o) => b.eval(`detRun(${JSON.stringify(spec_of(name))}, ${JSON.stringify(o)})`);
    const names = scen_names();
    await pool(names, JOBS, async (name) => {
      const o = { ticks, every: EVERY };
      const [a, f] = await Promise.all([child_run(name, o), ff_run(name, o)]);
      const t = first_diff(a.hashes, f.hashes) ?? (a.ticks !== f.ticks ? Math.min(a.ticks, f.ticks) : null);
      const line = `ff    ${name.padEnd(11)} ticks ${String(a.ticks).padStart(5)}${a.over ? " (over)" : ""}  units<=${a.units}  ` +
        `${a.hashes.length} hashes  tick V8 ${(a.ms / a.ticks).toFixed(2)} ms, SpiderMonkey ${(f.ms / f.ticks).toFixed(2)} ms`;
      if (t == null && a.final === f.final) { console.log(line + "  identical"); return; }
      ok = false;
      const tt = t ?? a.ticks;
      console.log(line + "  DIFFER\n" + await explain(name, (n, o2) => child_run(n, o2), ff_run, Math.max(0, tt - EVERY), tt, "V8", "SpiderMonkey"));
    });
  } finally {
    await b.close();
    srv.close();
  }
  return ok;
}

// ------------------------------------------------------------------------------------------------ main
(async () => {
  if (mode === "__child") {
    let inp = "";
    process.stdin.on("data", (d) => { inp += d; });
    process.stdin.on("end", () => { const { name, o } = JSON.parse(inp); process.stdout.write(JSON.stringify(node_run(name, o))); });
    return;
  }
  let ok = true;
  if (mode === "lint" || mode === "all") ok = lint() && ok;
  if (mode === "twice" || mode === "all") ok = (await twice()) && ok;
  if (mode === "serial" || mode === "all") ok = (await serial()) && ok;
  if (mode === "ff" || mode === "all") ok = (await firefox()) && ok;
  if (!["lint", "twice", "serial", "ff", "all"].includes(mode)) { console.error("modes: lint, twice, serial, ff, all"); process.exit(2); }
  console.log(ok ? "determinism: all checks passed" : "determinism: FAILED");
  process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
