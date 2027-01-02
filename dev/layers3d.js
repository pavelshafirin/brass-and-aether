// Ship the 3D models' painted detail layers ready-made: every layer the roster's kinds register (kit.js's own and the
// models' K.layer()s: albedo, height, roughness and team maps of 512 x 512) painted in headless Firefox
// (view3d/layers.html, the bakery's bake workers, as a game paints them) and written as WebP files to
// view3d/baked/layers/ with a manifest. The game decodes a shipped layer instead of painting it when the layer's
// painters and every file they may depend on still match (see the shipped layers' part of view3d/bakery.js), so a
// first visit paints nothing; a stale or missing entry is painted as before, never drawn wrong.
//   node dev/layers3d.js [--only wolf.skin,metal] [--port 9441] [--base http://localhost:8311/]
//     paints and writes the layers (all of them, or those named: the rest of the manifest is kept); prints each
//     layer's bytes and the error of its decoded pixels against the painted ones
//   node dev/layers3d.js --check [--port ...] [--base ...]: paints nothing; lists the layers whose shipped files are
//     missing or stale (a painter, or a module or data file the layer's kinds load, changed since they were written)
//     and the entries no kind registers any more, then exits 1 if there are any: run it after a merge, once
//     `node dev/bake3d.js --check` is all fresh (the kinds are loaded from their baked files; a stale one stops the
//     tool with the bake3d command to run), and write what it names with --only (it prints the command; a name no
//     kind registers is dropped from the manifest).
//   node dev/layers3d.js --trials 0.8,0.85,0.9,0.95: the albedo's size and error at those WebP qualities, writes nothing
//   --enc '{"c":1,"m":1,"al":1}': WebP quality of the colour, maps and alpha files (1, the default: lossless). Measured
//     on the 146 layers of Dec 2026: everything lossless is 16.5 MB and decodes to the painted pixels exactly; a lossy
//     colour (0.9) would save 8 MB, but its worst layers come back at 32 dB with single pixels off by up to 186
//     levels (sharp edges and fine colour), so the files stay lossless.
// A layer is checked against: the signature of each of its painters (KIT.canvasSig, without the order the page
// registered it in), whether it has alpha, and the hash of every file all its kinds load (modules without their
// whole-line comments, data files by their bytes). Needs the repository served over HTTP at --base.
"use strict";
const fs = require("fs"), path = require("path");
const { launch } = require("./ffx.js");
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { if (a[i] === "--check") { o.check = true; continue; } o[a[i].slice(2)] = a[i + 1]; i++; }
  const base = o.base || "http://localhost:8311/", out = o.out || path.join(__dirname, "..", "view3d", "baked", "layers");
  const manPath = path.join(out, "manifest.json");
  const b = await launch({ port: +(o.port || 9441), width: 400, height: 300 });
  const run = async (qs, limitS) => {
    // (the time limit starts once the browser is up and the page is open)
    await b.goto(base + "view3d/layers.html" + qs);
    let st = null, last = "";
    for (let i = 0; i < limitS * 4 && !st; i++) {
      await b.wait(250); st = await b.eval("window.ERR ? { err: window.ERR } : window.DONE ? { ok: 1 } : null");
      if (!st && i % 40 === 0) { const p = await b.eval("window.PROGRESS"); if (p && p !== last && o.verbose) console.log("  " + p); last = p; }
    }
    if (!st) throw new Error("timed out (" + last + ")");
    if (st.err) throw new Error(st.err);
  };
  let code = 0;
  try {
    if (o.check) {
      await run("?check", 600);
      const r = await b.eval("window.OUT"), bad = [];
      if (r.noManifest) console.log("no manifest at " + manPath);
      for (const [n, e] of Object.entries(r.layers).sort()) {
        const lost = (e.files || []).filter((f) => !fs.existsSync(path.join(out, f)));
        const why = e.fresh ? (lost.length ? "file missing: " + lost.join(", ") : null) : e.why;
        if (why) { bad.push(n); console.log("stale " + n.padEnd(28) + why); }
      }
      for (const n of r.orphans) console.log("orphan " + n.padEnd(27) + "no kind registers it now (any write drops it)");
      const n = Object.keys(r.layers).length;
      console.log(n + " layers: " + (n - bad.length) + " fresh, " + bad.length + " stale" + (r.orphans.length ? ", " + r.orphans.length + " orphaned" : "") + (bad.length || r.orphans.length ? "  (node dev/layers3d.js --only " + bad.concat(r.orphans).join(",") + ")" : ""));
      code = bad.length || r.orphans.length ? 1 : 0;
      return;
    }
    if (o.trials) {
      await run("?trials=" + o.trials + (o.only ? "&only=" + o.only : ""), 1800);
      const r = await b.eval("window.OUT");
      console.log("painted in " + r.paintMs + " ms");
      for (const [qq, t] of Object.entries(r.trials)) console.log("albedo quality " + qq + ": " + (t.bytes / 1048576).toFixed(2) + " MB for " + t.n + " layers, PSNR mean " + t.meanPsnr + " dB, worst " + t.worstPsnr + " dB, largest error " + t.maxErr);
      return;
    }
    await run("?x" + (o.only ? "&only=" + o.only : "") + (o.enc ? "&enc=" + encodeURIComponent(o.enc) : ""), 1800);
    const r = await b.eval("({ entries: window.OUT.entries, stats: window.OUT.stats, paintMs: window.OUT.paintMs, onPage: window.OUT.onPage, ts: window.OUT.ts, enc: window.OUT.enc, layers: window.OUT.layers, nFiles: window.OUT.files.length })");
    fs.mkdirSync(out, { recursive: true });
    // the manifest kept as entries with their dependencies by name ({ path: hash }) while it is put together
    const old = fs.existsSync(manPath) ? JSON.parse(fs.readFileSync(manPath, "utf8")) : null, layers = {};
    if (o.only && old && old.ts === r.ts) for (const [n, e] of Object.entries(old.layers)) layers[n] = Object.assign({}, e, { deps: Object.fromEntries(e.deps.map((i) => old.files[i])) });
    Object.assign(layers, r.entries);
    // (every write keeps only the layers the roster registers now)
    for (const n of Object.keys(layers)) if (!r.layers.includes(n)) delete layers[n];
    for (const n of (o.only || "").split(",").filter(Boolean)) if (!r.layers.includes(n)) console.log(n + ": no kind registers this layer (dropped from the manifest if it was there)");
    let bytes = 0;
    for (let i = 0; i < r.nFiles; i++) {
      const [f, b64] = await b.eval("window.OUT.files[" + i + "]"), buf = Buffer.from(b64, "base64");
      fs.writeFileSync(path.join(out, f), buf); bytes += buf.length;
    }
    // the files table: each (path, hash) pair once, the entries pointing into it
    const pairs = new Map();
    for (const e of Object.values(layers)) for (const [p, h] of Object.entries(e.deps)) pairs.set(p + "\n" + h, [p, h]);
    const files = [...pairs.values()].sort((x, y) => (x[0] + x[1] < y[0] + y[1] ? -1 : 1)), idx = new Map(files.map((f, i) => [f[0] + "\n" + f[1], i]));
    const man = { v: 1, ts: r.ts, enc: r.enc, files, layers: {} };
    for (const n of Object.keys(layers).sort()) { const e = layers[n]; man.layers[n] = Object.assign({}, e, { deps: Object.entries(e.deps).map(([p, h]) => idx.get(p + "\n" + h)).sort((x, y) => x - y) }); }
    fs.writeFileSync(manPath, JSON.stringify(man));
    // files no entry names any more go
    const keep = new Set(["manifest.json"]); for (const e of Object.values(man.layers)) for (const f of [e.c, e.m, e.al]) if (f) keep.add(f);
    let dropped = 0; for (const f of fs.readdirSync(out)) if (!keep.has(f)) { fs.rmSync(path.join(out, f)); dropped++; }
    // each layer written, with its bytes and the worst error of its decoded maps (max | PSNR)
    for (const [n, s] of Object.entries(r.stats).sort()) console.log(n.padEnd(28) + String(s.bytes).padStart(8) + " bytes   " + Object.entries(s.err).map(([k, e]) => k + " " + e.max + "|" + e.psnr).join("  "));
    let total = 0; for (const f of keep) if (f !== "manifest.json") total += fs.statSync(path.join(out, f)).size;
    console.log(Object.keys(r.entries).length + " layers painted in " + r.paintMs + " ms and written (" + (bytes / 1048576).toFixed(2) + " MB)" + (r.onPage.length ? "; painted on the page: " + r.onPage.join(", ") : "") + "; the shipped layers now: " + Object.keys(man.layers).length + " layers, " + (total / 1048576).toFixed(2) + " MB, manifest " + (fs.statSync(manPath).size / 1024).toFixed(0) + " KB" + (dropped ? "; " + dropped + " old files removed" : ""));
  } finally { await b.close(); }
  process.exit(code);
})().catch((e) => { console.error(e.message || e); process.exit(1); });
