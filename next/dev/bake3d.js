// Pre-bake the 3D models: every kind's model (view3d/models/<kind>.js) and a stand-in for every other kind in data.json,
// baked in headless Firefox (view3d/bake.html, the bakery's worker pool) and written as view3d/baked/<name>.bin. The
// game loads a baked file instead of baking when its hash matches the model's current sources (see view3d/bakery.js),
// so run this after changing a model, kit.js or rig.js, and commit the files.
//   node dev/bake3d.js [--only walker,stand-barracks] [--port 9441] [--base http://localhost:8311/] [--out view3d/baked]
//   node dev/bake3d.js --check [--only ...]: bakes nothing; lists the kinds whose baked file is missing or no longer
//     matches the sources' hash (exit 1 if any): run it after a merge. The hash covers what can change a bake: see
//     the head of view3d/bakery.js.
//   node dev/bake3d.js --bench [--only ...] [--urgent walker,rifleman] [--crash 1]: --urgent asks for those kinds again
//     on screen (prio 0) 200 ms in and prints when each was ready; --crash kills about one bake worker job in three
//     (bakeworker.js ?workercrash) to check that the pool replaces its workers and finishes every kind.
//   node dev/bake3d.js --bench --pauses: also every pause between frames over 50 ms, and which of the bakery's blocking
//     steps on the page fell inside it (unpack, pack, worker message, idb put, kindFromData, layers out, detail layers).
//   node dev/bake3d.js --bench [--only ...]: writes nothing; loads the kinds as a game does, three times in one browser:
//     cold (no baked files, empty cache: the worker pool), warm (IndexedDB), and from the baked files; prints the
//     time to the last kind ready and each kind's time.
// Needs the repository served over HTTP at --base (python3 -m http.server).
const fs = require("fs"), path = require("path");
const { launch } = require("./ffx.js");
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { if (a[i] === "--bench" || a[i] === "--verbose" || a[i] === "--check" || a[i] === "--pauses") { o[a[i].slice(2)] = true; continue; } o[a[i].slice(2)] = a[i + 1]; i++; }
  const base = o.base || "http://localhost:8311/", out = o.out || path.join(__dirname, "..", "view3d", "baked");
  fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: +(o.port || 9441), width: 400, height: 300 });
  if ("check" in o) {
    let stale = [];
    try {
      await b.goto(base + "view3d/bake.html?check" + (o.only ? "&only=" + o.only : ""));
      let st = null;
      for (let i = 0; i < 1200 && !st; i++) { await b.wait(250); st = await b.eval("window.ERR ? { err: window.ERR } : window.DONE ? { out: window.OUT } : null"); }
      if (!st || st.err) throw new Error(st ? st.err : "timed out");
      const v = Object.entries(st.out).sort();
      stale = v.filter(([, r]) => !r.fresh);
      for (const [n, r] of stale) console.log("stale " + n.padEnd(24) + (r.have ? "baked " + r.have + (r.v !== undefined ? " v" + r.v : "") + ", sources " + r.want : "no baked file"));
      console.log(v.length + " kinds: " + (v.length - stale.length) + " fresh, " + stale.length + " stale" + (stale.length ? "  (node dev/bake3d.js --only " + stale.map(([n]) => n).join(",") + ")" : ""));
    } finally { await b.close(); }
    process.exit(stale.length ? 1 : 0);
  }
  if ("bench" in o) {
    try {
      for (const [label, qs] of [["cold (workers)", "bench&nobin&fresh"], ["warm (IndexedDB)", "bench&nobin"], ["baked files", "bench&nocache"]]) {
        await b.goto(base + "view3d/bake.html?" + qs + (o.only ? "&only=" + o.only : "") + (o.urgent ? "&urgent=" + o.urgent : "") + (o.crash ? "&workercrash" : "") + (o.pauses ? "&trace" : ""));
        let st = null;
        for (let i = 0; i < 1800 && !st; i++) { await b.wait(250); st = await b.eval("window.ERR ? { err: window.ERR } : window.DONE ? { total: window.TOTAL, out: window.OUT, urgent: window.URGENT } : null"); }
        if (!st || st.err) throw new Error(st ? st.err : "timed out");
        if (o.urgent) console.log("  asked for on screen at 200 ms, ready at: " + JSON.stringify(st.urgent));
        const v = Object.entries(st.out), ms = v.map(([, r]) => r.ms).sort((x, y) => x - y), src = {};
        for (const [, r] of v) src[r.source] = (src[r.source] || 0) + 1;
        console.log(label.padEnd(18) + v.length + " kinds ready in " + st.total + " ms   per kind median " + ms[ms.length >> 1] + " ms, max " + ms[ms.length - 1] + " ms   from " + JSON.stringify(src));
        if (o.pauses) {
          // every pause between frames over 50 ms, and what the bakery did on the page within it (BAKE_TRACE)
          const P = await b.eval("JSON.stringify({ f: window.FRAMES || [], t: window.BAKE_TRACE || [] })").then(JSON.parse), by = {};
          for (const [w, , , ms] of P.t) { const k = w.replace(/ \d+\.\.\d+$/, ""), e = by[k] || (by[k] = { n: 0, ms: 0, max: 0 }); e.n++; e.ms += ms; e.max = Math.max(e.max, ms); }
          const gaps = []; for (let i = 1; i < P.f.length; i++) if (P.f[i] - P.f[i - 1] > 50) gaps.push([P.f[i - 1], P.f[i]]);
          let traced = 0, total = 0;
          console.log("  blocking steps on the page: " + Object.entries(by).sort((x, y) => y[1].ms - x[1].ms).map(([k, e]) => k + " " + e.n + "x, " + Math.round(e.ms) + " ms in all, longest " + Math.round(e.max)).join("; "));
          console.log("  pauses over 50 ms: " + gaps.length + "; the longest, with the steps inside each (ms):");
          for (const [g0, g1] of gaps) { const inn = P.t.filter((x) => x[2] >= g0 && x[2] < g1); const s = inn.reduce((t, x) => t + x[3], 0); traced += s; total += g1 - g0; }
          for (const [g0, g1] of gaps.slice().sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, 8)) {
            const inn = P.t.filter((x) => x[2] >= g0 && x[2] < g1), agg = {};
            for (const [w, n, , ms] of inn) { const k = w.replace(/ \d+\.\.\d+$/, ""); const e = agg[k] || (agg[k] = { ms: 0, kinds: [] }); e.ms += ms; if (n && ms > 5) e.kinds.push(n + " " + Math.round(ms)); }
            const s = inn.reduce((t, x) => t + x[3], 0);
            console.log("    " + Math.round(g1 - g0) + " ms at " + Math.round(g0) + ": traced " + Math.round(s) + " ms: " + Object.entries(agg).sort((x, y) => y[1].ms - x[1].ms).map(([k, e]) => k + " " + Math.round(e.ms) + (e.kinds.length ? " (" + e.kinds.slice(0, 6).join(", ") + ")" : "")).join("; "));
          }
          console.log("  in all " + Math.round(total) + " ms of pauses, " + Math.round(traced) + " ms of it traced to the bakery's steps");
        }
        if (o.verbose) for (const [n, r] of v) console.log("  " + n.padEnd(24) + String(r.ms).padStart(6) + " ms  " + r.source + (r.bake ? "  (bake " + r.bake + " ms)" : "") + (r.split ? "  " + JSON.stringify(r.split) : ""));
      }
    } finally { await b.close(); }
    return;
  }
  try {
    await b.goto(base + "view3d/bake.html" + (o.only ? "?only=" + o.only : ""));
    let st = null;
    for (let i = 0; i < 1800 && !st; i++) { await b.wait(500); st = await b.eval("window.ERR ? { err: window.ERR } : window.DONE ? { total: window.TOTAL, names: Object.keys(window.OUT) } : null"); }
    if (!st) throw new Error("timed out");
    if (st.err) throw new Error(st.err);
    let bytes = 0;
    for (const name of st.names.sort()) {
      const r = await b.eval("window.OUT[" + JSON.stringify(name) + "]"), buf = Buffer.from(r.b64, "base64");
      fs.writeFileSync(path.join(out, name + ".bin"), buf); bytes += buf.length;
      console.log(name.padEnd(24) + String(buf.length).padStart(8) + " bytes   bake " + String(r.bake).padStart(6) + " ms   tris " + r.tris.join("/") + (r.drawn && r.drawn.join() !== r.tris.join() ? " (drawn " + r.drawn.join("/") + ")" : "") + (r.layers ? "   layers " + r.layers.all.length + ", own pages " + r.layers.own.length + (r.layers.own.length > 4 ? " (OVER 4: " + r.layers.own.join(", ") + ")" : "") : "") + (r.issues.length ? "   ERRORS: " + r.issues.join("; ") : ""));
    }
    console.log(st.names.length + " kinds, " + (bytes / 1024).toFixed(0) + " KB, " + st.total + " ms in all");
  } finally { await b.close(); }
})().catch((e) => { console.error(e.message || e); process.exit(1); });
