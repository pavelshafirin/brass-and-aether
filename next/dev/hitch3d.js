// Freezes and memory of a real 3D game, measured: plays a game in headless Firefox (dev/play.js, the menu's launch
// door, an --auto seat so there is a real battle) with the page's hitch recorder on (?hitch: view3d/hitch.js), then
// prints the frame gaps over 50 ms ranked by cause, and memory over time.
//   node dev/hitch3d.js --base http://127.0.0.1:8361/ --port 9560 [--map CF] [--ais 1] [--faction concord|court] [--aifaction court]
//                      [--secs 600] [--fresh | --warm] [--size 1280x720] [--level hard] [--json out.json] [--tag name]
//   node dev/hitch3d.js --report out.json          reprint a saved run
//     --fresh    delete this port's browser profile first (a first visit: no bake or layer cache in IndexedDB); the
//                default. --warm keeps it (a second visit; run once fresh before)
//     --secs     game seconds after the clock starts (the countdown and loading are measured too, before it)
//     --head s   the "loading tail": the first s seconds after the clock starts, reported apart (default 60)
//     --burn n   n processes each spinning a core for the whole game (a busy machine)
//     --scenario a,b  instead of the camera's wandering, a player's actions (dev/hitch_scen.js: build, scroll, dragon,
//                flights: the Dragon landing and taking off one change at a time, firsts, events: other first-time
//                happenings and long camera jumps, jumps: corner-to-corner jumps, scrolling and dragging across the map,
//                the lamps at night, quality), each step labelled; gaps over --gap ms (default 33 with a scenario) are then also reported
//                by step. A --dev game; --dev alone makes one without a scenario
//     --stress   at game 120 s dusk, 180 s night, 300 s the quality step to low, 420 s back to high (what remakes programs)
//     --still    leave the camera where the game puts it (by default it scrolls or jumps every few seconds, as a player's)
// What is measured (see the head of view3d/hitch.js for the page's side):
//   gaps       every gap over 50 ms between two animation frames, with what ran in it (wrapped functions' own time,
//              WebGL uploads and compiles, worker and simulation messages, the bakery's trace); its cause is the part
//              with the most time of its own, or "outside the page's code" when what ran explains under 40% of the gap
//              (garbage collection, the GPU, the browser: see the GC log below)
//   memory     every 10 s: the browser's processes (proportional set size by process type, from /proc), the graphics
//              memory nvidia-smi gives the browser, and the page's own view (renderer counts, view3d/gpumem.js's
//              estimate, painted layer pixels kept on the page, the JS heap where the browser tells it)
//   GC         Firefox writes each collection to a log when MOZ_GCTIMER names a file (set here): count, pauses, heap
// One browser at a time (dev/ffx.js); about 15 minutes for a 10-minute game on a loaded machine.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os"), { execSync } = require("child_process");

const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i++) { const k = a[i].replace(/^--/, ""); if (k === "fresh" || k === "warm" || k === "still" || k === "stress" || k === "dev") o[k] = true; else o[k] = a[++i]; }
const port = +(o.port || 9560), secs = +(o.secs || 600), head = +(o.head || 60);

// ---- the browser's processes: the main one has the profile in its command line, the rest are its descendants
function procs() {
  const all = new Map();
  for (const d of fs.readdirSync("/proc")) {
    if (!/^\d+$/.test(d)) continue;
    try {
      const st = fs.readFileSync("/proc/" + d + "/stat", "utf8"), pp = +st.slice(st.lastIndexOf(")") + 2).split(" ")[1];
      all.set(+d, { pid: +d, ppid: pp, cmd: fs.readFileSync("/proc/" + d + "/cmdline", "utf8").split("\0").join(" ") });
    } catch (e) { /* gone */ }
  }
  const main = [...all.values()].find((p) => p.cmd.includes("ba-ffx-" + port) && p.cmd.includes("--remote-debugging-port") && !p.cmd.includes("-contentproc"));
  if (!main) return [];
  const out = [main], seen = new Set([main.pid]);
  for (let grew = true; grew;) { grew = false; for (const p of all.values()) if (!seen.has(p.pid) && seen.has(p.ppid)) { seen.add(p.pid); out.push(p); grew = true; } }
  return out;
}
function kb(pid, file, key) { try { const m = new RegExp(key + ":\\s+(\\d+)").exec(fs.readFileSync("/proc/" + pid + "/" + file, "utf8")); return m ? +m[1] : 0; } catch (e) { return 0; } }
function procMem() {
  const ps = procs(), by = {};
  for (const p of ps) {
    const t = p.cmd.includes("-contentproc") ? ((/\b(tab|gpu|rdd|socket|utility|forkserver|vr|gmplugin)\s*$/.exec(p.cmd.trim()) || [])[1] || "child") : "main";
    by[t] = (by[t] || 0) + kb(p.pid, "smaps_rollup", "Pss") / 1024;
  }
  let gpu = 0;
  try {
    const pids = new Set(ps.map((p) => p.pid)), txt = execSync("nvidia-smi -q -d PIDS", { timeout: 5000, stdio: ["ignore", "pipe", "ignore"] }).toString();
    for (const m of txt.matchAll(/Process ID\s*:\s*(\d+)[\s\S]*?Used GPU Memory\s*:\s*(\d+) MiB/g)) if (pids.has(+m[1])) gpu += +m[2];
  } catch (e) { gpu = null; }
  const r = {}; for (const k in by) r[k] = Math.round(by[k]);
  return { pss: r, pssTotal: Math.round(Object.values(by).reduce((x, y) => x + y, 0)), gpuMB: gpu, n: ps.length };
}

// ---- Firefox's GC log (MOZ_GCTIMER): one record per collection; the lines differ between versions, so what is read
// is only what is plainly there: the longest pause (Max Pause), the total time, and the heap size where given
function gcLog(file) {
  let t = ""; try { t = fs.readFileSync(file, "utf8"); } catch (e) { return null; }
  const pauses = [], totals = [];
  for (const m of t.matchAll(/Max Pause:\s*([\d.]+)ms/g)) pauses.push(+m[1]);
  for (const m of t.matchAll(/Total Time:\s*([\d.]+)ms/g)) totals.push(+m[1]);
  const reasons = {}; for (const m of t.matchAll(/Reason:\s*(\w+)/g)) reasons[m[1]] = (reasons[m[1]] || 0) + 1;
  const ps = pauses.slice().sort((x, y) => y - x);
  return { n: pauses.length, over16: pauses.filter((p) => p > 16).length, over50: pauses.filter((p) => p > 50).length, over100: pauses.filter((p) => p > 100).length,
    maxPause: ps[0] || 0, top: ps.slice(0, 8), pauseSum: Math.round(pauses.reduce((x, y) => x + y, 0)), timeSum: Math.round(totals.reduce((x, y) => x + y, 0)), reasons, bytes: t.length };
}

// ---- what caused a gap
const CONTAINERS = new Set(["page.frame", "v3.frame", "page.frameScreen", "sim snapshot", "sim message", "page.onMsg"]);
function causeOf(g) {
  let best = null, bs = 0;
  for (const [k, v] of Object.entries(g.ph || {})) { const self = v[2] != null ? v[2] : v[0]; if (self > bs) { bs = self; best = k; } }
  const gl = g.gl || {}, glMs = (gl.upMs || 0) + (gl.linkMs || 0) + (gl.statusMs || 0) + (gl.mipMs || 0);
  let c = best || "nothing wrapped";
  // (time inside a wrapped call that went to the GL: uploads, compiles: said as such)
  if (gl.statusMs > 20 || gl.linkMs > 20 || g.prog > 0) c = "shader compile (" + (g.prog || 0) + " new programs, " + Math.round((gl.statusMs || 0) + (gl.linkMs || 0)) + " ms waiting) in " + c;
  else if (gl.upMs > 20 && gl.upMs > bs * 0.5) c = "GPU upload (" + (gl.up / 1048576).toFixed(1) + " MB, " + Math.round(gl.upMs) + " ms) in " + c;
  if ((g.acc || 0) < g.gap * 0.4 && g.gap - (g.acc || 0) > 40) c = (g.gc ? "a garbage collection ran (" + g.gc + ")" : "outside the page's code (GPU, browser)") + (bs > 10 ? "; most of the rest " + best : "");
  else if (g.gc) c += " + a garbage collection";
  return { cause: c, self: Math.round(bs), glMs: Math.round(glMs) };
}
function summarize(R, label, filt) {
  const gaps = R.gaps.filter(filt);
  const by = new Map();
  for (const g of gaps) {
    const { cause } = causeOf(g), k = cause.replace(/\([^)]*\)/g, "(..)");
    const b = by.get(k) || { n: 0, over: 0, max: 0, sum: 0, ex: null }; b.n++; b.over += g.gap > 100 ? 1 : 0; b.sum += g.gap; if (g.gap > b.max) { b.max = g.gap; b.ex = g; } by.set(k, b);
  }
  const L = [];
  L.push(`  ${label}: ${gaps.length} gaps over 50 ms (${gaps.filter((g) => g.gap > 100).length} over 100, ${gaps.filter((g) => g.gap > 200).length} over 200, ${gaps.filter((g) => g.gap > 500).length} over 500)`);
  for (const [k, b] of [...by.entries()].sort((x, y) => y[1].sum - x[1].sum).slice(0, 14)) {
    L.push(`    ${String(b.n).padStart(4)} gaps, ${String(b.over).padStart(3)} >100, worst ${String(b.max).padStart(5)} ms, sum ${String(b.sum).padStart(6)} ms  ${k}`);
    const e = b.ex, ph = Object.entries(e.ph || {}).sort((x, y) => (y[1][2] ?? y[1][0]) - (x[1][2] ?? x[1][0])).slice(0, 5).map(([n, v]) => n + " " + (v[2] ?? v[0]) + (v[1] > 1 ? "x" + v[1] : ""));
    L.push(`         worst at ${(e.at / 1000).toFixed(1)} s (tick ${e.tick}): accounted ${e.acc} ms; ${ph.join(", ")}` + (e.gl && Object.keys(e.gl).length ? "; gl " + JSON.stringify(e.gl) : "") + (e.bake && e.bake.length ? "; bake " + e.bake.slice(0, 4).map((b) => b[0] + " " + b[1] + " " + b[2]).join(", ") : "") + (e.heapDrop ? "; heap drop " + (e.heapDrop / 1048576).toFixed(0) + " MB" : ""));
  }
  return L.join("\n");
}
function print(res) {
  const R = res.page, L = [];
  const hz = 30, clockTick = (g) => g.tick == null ? -1 : g.tick;
  L.push(`hitch3d: ${res.tag || ""} map ${res.opt.map} ${res.opt.ais} AI, ${res.opt.faction}, ${res.opt.fresh ? "first visit (fresh profile)" : "second visit (warm profile)"}, ${res.opt.size}, ${res.opt.secs} s; ${R.frames} frames, ${(R.ua || "").replace(/.*(Firefox\/[\d.]+|Chrome\/[\d.]+).*/, "$1")}`);
  L.push(`  clock started ${(res.clockAt / 1000).toFixed(1)} s after the view loaded; frame gaps <20 ${R.hist[0]}, 20-34 ${R.hist[1]}, 34-50 ${R.hist[2]}, 50-100 ${R.hist[3]}, 100-200 ${R.hist[4]}, >200 ${R.hist[5]}`);
  L.push(summarize(R, "before the clock (loading, countdown)", (g) => clockTick(g) <= 0));
  // a scenario's steps (dev/hitch_scen.js): the gaps in each, with the worst's cause
  if (res.opt.scenario) {
    const by = new Map();
    for (const g of R.gaps) { if (clockTick(g) <= 0 || !g.label) continue; const b = by.get(g.label) || []; b.push(g); by.set(g.label, b); }
    L.push("  by the player's action (gaps over 33 / 50 / 100 ms, worst, its cause):");
    for (const [k, gs] of by) {
      const w = gs.reduce((x, y) => (y.gap > x.gap ? y : x)), c = causeOf(w);
      const ph = Object.entries(w.ph || {}).sort((x, y) => (y[1][2] ?? y[1][0]) - (x[1][2] ?? x[1][0])).slice(0, 4).map(([n, v]) => n + " " + (v[2] ?? v[0])).join(", ");
      L.push(`    ${k.padEnd(26)} ${String(gs.filter((g) => g.gap > 33).length).padStart(3)} ${String(gs.filter((g) => g.gap > 50).length).padStart(3)} ${String(gs.filter((g) => g.gap > 100).length).padStart(3)}  worst ${String(w.gap).padStart(4)} ms: ${c.cause.slice(0, 120)} [${ph}]` + (w.gl && w.gl.up ? ` up ${(w.gl.up / 1048576).toFixed(1)} MB` : "") + (w.prog ? ` ${w.prog} progs` : ""));
    }
  }
  // (every frame of each step, from the page's own count: the largest upload in one frame and the scenery's longest
  // update hold on a busy machine, where the times do not)
  if (R.byLabel && Object.keys(R.byLabel).length) {
    L.push("  every frame by step: frames, over 33 / 50 / 100 ms, worst ms, largest upload in a frame KB, uploads MB, scenery's longest update ms (its parts' longest)");
    for (const [k, e] of Object.entries(R.byLabel)) {
      const parts = Object.entries(e.scParts || {}).filter(([, v]) => v >= 2).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([n, v]) => n + " " + v).join(", ");
      L.push(`    ${k.padEnd(26)} ${String(e.n).padStart(5)} ${String(e.o33).padStart(4)} ${String(e.o50).padStart(4)} ${String(e.o100).padStart(4)} ${String(e.worst).padStart(5)} ${String(Math.round(e.upMax / 1024)).padStart(7)} ${(e.up / 1048576).toFixed(1).padStart(7)} ${String(e.scMax).padStart(6)}${parts ? "  (" + parts + ")" : ""}`);
    }
  }
  L.push(summarize(R, `the first ${head} s of play (loading tail)`, (g) => clockTick(g) > 0 && clockTick(g) < head * hz));
  L.push(summarize(R, `after ${head} s`, (g) => clockTick(g) >= head * hz));
  // the parts' totals, by their own time
  L.push("  where the page's time went (own time, ms; calls; worst single call):");
  for (const t of R.totals.slice().sort((x, y) => y[4] - x[4]).slice(0, 22)) L.push(`    ${t[0].padEnd(28)} ${String(t[4]).padStart(7)} own, ${String(t[1]).padStart(7)} total, ${String(t[2]).padStart(7)} calls, worst ${t[3]}`);
  L.push("  WebGL calls (count, MB, ms on this thread): " + Object.entries(R.gl).map(([k, v]) => `${k} ${v[0]}${v[1] ? " " + (v[1] / 1048576).toFixed(0) + " MB" : ""} ${Math.round(v[2])} ms`).join(", "));
  if (R.bufBy) L.push("  buffer uploads by array (count, MB): " + Object.entries(R.bufBy).sort((x, y) => y[1][1] - x[1][1]).slice(0, 12).map(([k, v]) => `${k} ${v[0]} ${(v[1] / 1048576).toFixed(0)} MB`).join("; "));
  if (R.marked) L.push("  big buffers marked for upload (count, MB) by caller: " + Object.entries(R.marked).sort((x, y) => y[1][1] - x[1][1]).slice(0, 8).map(([k, v]) => `${k}: ${v[0]} ${(v[1] / 1048576).toFixed(0)} MB`).join("; "));
  if (R.disposed) L.push("  geometries disposed (count, MB) by caller: " + Object.entries(R.disposed).sort((x, y) => y[1][1] - x[1][1]).slice(0, 8).map(([k, v]) => `${k}: ${v[0]} ${(v[1] / 1048576).toFixed(0)} MB`).join("; "));
  if (R.upTop) { const playS = Math.max(1, (res.opt.secs || 1)); L.push(`  uploads after the clock: ${(R.upPlay / 1048576).toFixed(0)} MB, ${(R.upPlay / 1048576 / (playS / 60)).toFixed(1)} MB a minute; largest frames: ` + R.upTop.map((u) => `${(u[0] / 1048576).toFixed(2)} MB at tick ${u[1]} (${u[2]})`).join("; ")); }
  if (R.glBy) L.push("  uploads by where they came from (count, MB, ms): " + Object.entries(R.glBy).sort((x, y) => y[1][2] - x[1][2]).slice(0, 12).map(([k, v]) => `${k} ${v[0]} ${(v[1] / 1048576).toFixed(0)} MB ${Math.round(v[2])} ms`).join("; "));
  L.push("  messages (count, MB, handler ms, largest kB): " + Object.entries(R.msgs).map(([k, v]) => `${k} ${v[0]} ${(v[1] / 1048576).toFixed(1)} MB ${Math.round(v[2])} ms ${(v[3] / 1024).toFixed(0)} kB`).join("; "));
  // (the time between two snapshots reaching the page: late ones are the simulation's slow ticks or this page's long frames)
  for (const [lab, f] of [["before the clock", (k) => k <= 0], [`first ${head} s`, (k) => k > 0 && k < head * hz], [`after ${head} s`, (k) => k >= head * hz]]) {
    const sg = R.snapGaps.filter((p) => Array.isArray(p) ? f(p[0]) : true).map((p) => Array.isArray(p) ? p[1] : p).sort((x, y) => x - y);
    if (sg.length) L.push(`  snapshots ${lab}: ${sg.length}, gap median ${sg[sg.length >> 1]} ms, 99th ${sg[Math.floor(sg.length * 0.99)]} ms, over 100 ms ${sg.filter((x) => x > 100).length}, over 200 ms ${sg.filter((x) => x > 200).length}, worst ${sg[sg.length - 1]}`);
  }
  // a snapshot late by over 150 ms while the page drew its frames on time (no frame gap over half as long ending in that
  // wait): the simulation's worker was late, not this page
  const late = R.snapGaps.filter((p) => Array.isArray(p) && p.length > 2 && p[0] > 0 && p[1] > 150);
  const simLate = late.filter(([, g, t]) => !R.gaps.some((f) => f.at > t - g && f.at - f.gap < t && f.gap > g * 0.5));
  if (late.length) L.push(`  snapshots late by over 150 ms in play: ${late.length}, of which the page was drawing on time for ${simLate.length} (the worker's tick): worst ${simLate.map((p) => p[1]).sort((x, y) => y - x).slice(0, 6).join(", ") || "-"} ms`);
  const pq = (a) => { if (!a || !a.length) return "none"; const x = a.slice().sort((p, q) => p - q); return `median ${x[x.length >> 1].toFixed(1)}, 90th ${x[Math.floor(x.length * 0.9)].toFixed(1)}, 99th ${x[Math.floor(x.length * 0.99)].toFixed(1)}, worst ${x[x.length - 1].toFixed(1)} ms (${x.length})`; };
  if (R.pointer) L.push(`  mouse moves: waiting for the page ${pq(R.pointer.queue)}; to the next frame ${pq(R.pointer.toFrame)}`);
  if (R.progList) { const late = R.progList.filter((p) => p[1] > 0); L.push(`  shader programs made after the clock started: ${late.length} of ${R.progList.length}` + (late.length ? ": " + late.map((p) => `${p[2] || "?"} at tick ${p[1]}`).join(", ") : ""));
    // (what each late one is: the uniforms its own code declares and its defines, view3d/hitch.js progSig)
    for (const p of late.slice(0, 60)) if (p[4] != null) L.push(`      tick ${p[1]}: ${p[2] || "?"}: ${p[4]}`); }
  L.push(`  programs ${R.programs}; long tasks ${R.longtaskOn ? R.longtasks.length + " (over 50 ms)" : "not reported by this browser"}`);
  if (res.gc) L.push(`  GC (Firefox log): ${res.gc.n} collections, pauses over 16 ms ${res.gc.over16}, over 50 ms ${res.gc.over50}, over 100 ms ${res.gc.over100}; worst ${res.gc.top.join(", ")} ms; pause sum ${res.gc.pauseSum} ms; reasons ${JSON.stringify(res.gc.reasons)}`);
  else L.push("  GC: no log (MOZ_GCTIMER not honoured by this browser)");
  L.push("  memory over time (game s: browser PSS MB by process, graphics MB per nvidia-smi; page: gpumem estimate MB, textures, geometries, programs, layer pixels MB, ents):");
  for (const m of res.mem) {
    const p = m.page || {};
    L.push(`    ${String(m.gameS).padStart(5)} s  PSS ${String(m.proc.pssTotal).padStart(5)} (${Object.entries(m.proc.pss).map(([k, v]) => k + " " + v).join(", ")})  GPU ${m.proc.gpuMB}  | est ${p.gpuMB ?? "-"} tex ${p.tex ?? "-"} geo ${p.geo ?? "-"} prog ${p.progs ?? "-"} px ${p.pixelsMB ?? "-"} (${p.pixelsN ?? "-"}) det ${p.detLayers ?? "-"} heap ${p.heap ?? "-"} (allocated ${p.allocMB ?? "-"}, GCs ${p.gcN ?? "-"}) ents ${p.ents ?? "-"} tier ${p.tier ?? "-"}` + (p.sceneGeo != null ? ` sceneGeo ${p.sceneGeo}` : "") + (p.res ? ` resFills ${p.res.fills} (new ${p.res.added}, gone ${p.res.gone}, stage ${p.res.stage}, view ${p.res.view})` : ""));
  }
  const last = res.mem[res.mem.length - 1];
  if (last && last.page && last.page.scene) L.push("  scene objects with a geometry by group at the end: " + JSON.stringify(last.page.scene));
  if (last && last.page && last.page.gpu) L.push("  graphics memory estimate by group (MB): " + JSON.stringify(last.page.gpu));
  if (res.stress) L.push("  forced: " + Object.entries(res.stress).map(([k, v]) => `${k} at tick ${v.tick} (${v.r})`).join("; "));
  if (res.burn) L.push(`  run with ${res.burn} processes spinning a core each (--burn)`);
  if (res.tiers) L.push("  quality steps: " + (res.tiers.length ? res.tiers.map((l) => l.replace(/^.*quality probe /, "")).join("; ") : "none"));
  return L.join("\n");
}

if (o.report) { console.log(print(JSON.parse(fs.readFileSync(o.report, "utf8")))); process.exit(0); }

(async () => {
  const snapDir = path.join(os.homedir(), "snap/firefox/common");
  const profDir = fs.existsSync(snapDir) ? snapDir : os.tmpdir();
  const fresh = !o.warm;
  // (a first visit: every site's stored data goes, the bake and layer caches in IndexedDB with it; the profile itself is
  // kept, as a brand-new one made Firefox refuse the first address it was sent to; dev/ffx.js turns the HTTP cache off)
  if (fresh) for (const d of [path.join(profDir, "ba-ffx-" + port), path.join(os.tmpdir(), "ba-ffx-" + port)]) for (const sub of ["storage", "cache2", "startupCache"]) fs.rmSync(path.join(d, sub), { recursive: true, force: true });
  // (the snap's Firefox can write only inside its own folders)
  const gcFile = path.join(profDir, "ba-hitch-gc-" + port + ".txt");
  try { fs.rmSync(gcFile, { force: true }); } catch (e) { /* */ }
  if (o.gclog) process.env.MOZ_GCTIMER = gcFile;     // (Firefox 158 then refused the game's address: off by default)
  // the GC heap's size and collection count on the page (performance.mozMemory.gc: view3d/hitch.js)
  process.env.FFX_PREFS = JSON.stringify(Object.assign({}, (() => { try { return JSON.parse(process.env.FFX_PREFS || "{}"); } catch (e) { return {}; } })(), { "dom.enable_memory_stats": true }));
  const { startGame } = require("./play.js");
  const opt = { base: o.base || "http://127.0.0.1:8361/", map: o.map || "CF", ais: +(o.ais ?? 1), faction: o.faction || "concord", aiFaction: o.aifaction, auto: true, launch: true,
    level: o.level || "hard", port, size: o.size || "1280x720", dev: !!(o.dev || o.scenario),
    query: "?hitch" + ((o.gap || o.scenario) ? "&hitchgap=" + (o.gap || 33) : "") + (o.query ? "&" + o.query : "") };
  // (a scripted player drives the seat: no computer player in it)
  if (o.scenario) opt.auto = false;
  const t0 = Date.now();
  const b = await startGame(opt);
  // --burn n: n processes spinning a core each at normal priority while the game plays (a busy machine), started here
  // and stopped by their own PIDs at the end
  const burners = [];
  for (let i = 0; i < +(o.burn || 0); i++) burners.push(require("child_process").spawn(process.execPath, ["-e", "for(;;){}"], { stdio: "ignore" }));
  const unburn = () => { for (const c of burners) try { process.kill(c.pid); } catch (e) { /* */ } };
  process.on("exit", unburn);
  const res = { tag: o.tag || "", opt: Object.assign({}, opt, { fresh, secs, scenario: o.scenario || null }), mem: [] };
  let code = 0;
  try {
    for (let i = 0; i < 100; i++) { if (await b.eval("!!window.HITCH")) break; await b.wait(300); }
    if (!(await b.eval("!!window.HITCH"))) throw new Error("no hitch recorder on the page (?hitch, view3d/hitch.js): is the 3D view on?");
    await b.eval("(HITCH.markStart(), 1)");
    res.clockAt = await b.eval("HITCH.R.clock");
    const tick = () => b.eval("typeof G !== 'undefined' && G ? G.tick : -1");
    if (o.scenario) {
      const SC = require("./hitch_scen.js"), [W, Hh] = opt.size.split("x").map(Number);
      const c = { b, W, H: Hh, wait: (ms) => b.wait(ms), ev: (js) => b.eval(js), mark: (l) => { b.eval(`HITCH.mark(${JSON.stringify(l)})`).catch(() => 0); } };
      res.mem.push({ gameS: Math.round((await tick()) / 30), wall: Math.round((Date.now() - t0) / 1000), proc: procMem(), page: null });
      // (the loading tail first: the scenario starts --head s into play, as a player would act after the first minute)
      c.mark("settle"); while ((await tick()) / 30 < +(o.settle ?? 20)) await b.wait(1000);
      for (const n of o.scenario.split(",")) { if (!SC[n]) throw new Error("no scenario " + n); await SC[n](c); }
      c.mark("end"); await b.wait(2000);
      res.mem.push({ gameS: Math.round((await tick()) / 30), wall: Math.round((Date.now() - t0) / 1000), proc: procMem(), page: await b.eval("(HITCH.sample(), HITCH.R.samples[HITCH.R.samples.length - 1])").catch(() => null) });
    }
    for (let lastMem = -1e9, step = 0; !o.scenario;) {

      const tk = await tick(), s = tk / 30;
      if (s - lastMem >= 10 || tk < 0) {
        lastMem = s;
        const page = await b.eval("(HITCH.sample(), HITCH.R.samples[HITCH.R.samples.length - 1])").catch(() => null);
        res.mem.push({ gameS: Math.round(s), wall: Math.round((Date.now() - t0) / 1000), proc: procMem(), page });
      }
      if (tk < 0 || s >= secs) break;
      if (await b.eval("!!(typeof G !== 'undefined' && G && G.over)")) { res.over = true; break; }
      // --stress: the changes that remake shader programs, at fixed game times (dusk, night, a quality step down and back)
      if (o.stress) for (const [at, js, what] of [[120, "OV.setTod ? OV.setTod('dusk') : (OV.cycleTod(), OV.cycleTod())", "dusk"], [180, "OV.setTod ? OV.setTod('night') : OV.cycleTod()", "night"],
        [300, "HITCH.setTier('low')", "tier low"], [420, "HITCH.setTier('high')", "tier high"]]) {
        if (s >= at && !(res.stress = res.stress || {})[what]) { res.stress[what] = { tick: tk, r: await b.eval(`(() => { try { return String(${js}); } catch (e) { return "err " + e; } })()`).catch((e) => "err " + e) }; }
      }
      // a player's camera: a scroll along an arrow key for a second or two, or a jump to one of our units or buildings
      // (a minimap click, a hotkey), so the scenery's chunks, grass and ground under the camera are built as in play;
      // the same sequence every run (seeded by the loop's count)
      if (!o.still) await b.eval(`(() => { const r = ${((++step) * 7919 + 13) % 997} / 997, ks = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];
        if (r < 0.55) { const k = ks[Math.floor(r * 7.3) % 4]; G.keys[k] = true; setTimeout(() => { G.keys[k] = false; }, 900 + r * 1500); }
        else { const mine = [...G.ents.values()].filter((e) => e.owner === G.me); const e = mine[Math.floor(r * 1e4) % Math.max(1, mine.length)]; if (e) centerOn(e.x, e.y); }
        return 1; })()`).catch(() => 0);
      // (a few mouse moves over the middle of the screen, for the pointer's waits: view3d/hitch.js)
      const [W, Hh] = opt.size.split("x").map(Number);
      for (let k = 0; k < 6; k++) { await b.move(W * (0.3 + 0.4 * Math.random()), Hh * (0.25 + 0.35 * Math.random())); await b.wait(120); }
      await b.wait(1200);
    }
    res.page = await b.eval("HITCH.report()");
    res.errors = b.logs.filter((l) => /^\[error\]/.test(l)).slice(0, 20);
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  unburn();
  res.burn = +(o.burn || 0);
  // (the quality probe's steps: index.js says each on the console)
  res.tiers = b.logs.filter((l) => /quality probe/.test(l)).slice(0, 40);
  // (where the loading went: index.js says it on the console, as do the environment's prepare and a quality change)
  res.loadLines = b.logs.filter((l) => /3D view: (everything loaded|environment props ready|ground up|quality \w+:)/.test(l)).slice(0, 10);
  res.loadAvg = fs.readFileSync("/proc/loadavg", "utf8").split(" ").slice(0, 3).join(" ");
  await b.close();
  res.gc = gcLog(gcFile);
  try { fs.rmSync(gcFile, { force: true }); } catch (e) { /* */ }
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(res));
  if (res.page) console.log(print(res));
  if (res.loadLines && res.loadLines.length) console.log("  loading:\n    " + res.loadLines.join("\n    "));
  if (res.loadAvg) console.log("  load average at the end: " + res.loadAvg);
  if (res.errors && res.errors.length) console.log("  console errors:\n    " + res.errors.join("\n    "));
  setTimeout(() => process.exit(code), 500);
})().catch((e) => { console.error(e); process.exit(1); });
