// Pictures and numbers for the 3D environment props (view3d/env), through headless Firefox and the gallery's API.
//   node dev/env3d.js sheets [--themes temperate,snow] [--families trees,rocks] [--lods 0,1,2] [--light day]
//        contact sheets: every kind and variant of a family in a theme at one LOD, with triangles per variant
//   node dev/env3d.js lod [--themes ...] [--families trees] [--kinds oak,spruce] [--cols 1:24,0:16] [--ty 0.2]
//        LOD comparisons: each LOD at the distance it is used, from the game camera, at real pixel size (shown 2x)
//   node dev/env3d.js forest [--themes ...] [--eye] [--light dusk]
//        the 300-tree forest at 1920x1080: a picture and the frame's cost (ms with and without post-processing),
//        draw calls and triangles
//   node dev/env3d.js load [--themes ...]
//        the time to prepare every prop of a theme as the game does, cold: painting, impostor baking, geometry
//   node dev/env3d.js prepare [--themes ...] [--modes cold,cache,files]
//        the props of a theme made ready in workers: cold, from IndexedDB, from view3d/env/baked/
//   node dev/env3d.js prebake    writes the textures and impostors of every theme to view3d/env/baked/
//   node dev/env3d.js giants [--views menu,game,lods] [--light dusk] [--theme autumn]
//        the Court's elders beside a Heart Grove and Riflemen (view3d/env/giants.html), with triangles per LOD
//   node dev/env3d.js all       everything above for every theme
//   node dev/env3d.js --check   no browser: whether view3d/env/baked/manifest.json is current, the version the game
//        works out from its sources (view3d/env/prepare.js version(): tex.js, trees.js, common.js) and every file it
//        lists present; exits 1 naming what is stale (a stale manifest makes every first visit paint and bake every
//        prop texture and impostor in its workers instead of loading the files: unseen for four days in December)
// Common options: --base http://localhost:8328/ (a server in the repository root) --port 9515 (ffx) --out dir
// Prints a table of triangles per variant and LOD, and any page error.
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "ffx.js"));
const a = process.argv.slice(2), mode = a[0] && !a[0].startsWith("--") ? a[0] : "sheets", o = {};
for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { const v = a[i + 1]; if (v === undefined || v.startsWith("--")) o[a[i].slice(2)] = true; else { o[a[i].slice(2)] = v; i++; } }
if (o.check || mode === "check") {
  // (the same hash as prepare.js version(): FNV-1a over the UTF-16 code units of each source's text, in this order)
  const env = path.join(__dirname, "../view3d/env"), SRC = ["tex.js", "trees.js", "common.js"];
  let h = 0x811c9dc5;
  for (const f of SRC) { const t = fs.readFileSync(path.join(env, f), "utf8"); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } }
  const want = (h >>> 0).toString(36), mf = path.join(env, "baked/manifest.json");
  let man = null; try { man = JSON.parse(fs.readFileSync(mf, "utf8")); } catch (e) { /* */ }
  const bad = [];
  if (!man) bad.push("no manifest: view3d/env/baked/manifest.json missing or unreadable");
  else {
    if (man.version !== want) {
      // (which sources changed since the manifest was last written, by git, when it can tell)
      let why = "";
      try {
        const { execSync } = require("child_process"), git = (c) => execSync("git " + c, { cwd: env, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
        const at = git("log -1 --format=%H -- baked/manifest.json");
        const ch = SRC.filter((f) => git("diff --name-only " + at + " -- " + f) || git("status --porcelain -- " + f));
        why = ch.length ? "; changed since the manifest was written (" + git("log -1 --format=%h -- baked/manifest.json") + "): " + ch.join(", ") : "";
      } catch (e) { /* not a git checkout */ }
      bad.push("manifest version " + man.version + ", sources " + want + why);
    }
    const files = new Set();
    for (const v of Object.values(man.tex || {})) for (const f of JSON.stringify(v).match(/[\w.-]+\.(?:jpg|png|webp|bin)/g) || []) files.add(f);
    const miss = [...files].filter((f) => !fs.existsSync(path.join(env, "baked", f)));
    if (miss.length) bad.push(miss.length + " listed files missing: " + miss.slice(0, 8).join(", ") + (miss.length > 8 ? " ..." : ""));
    if (!bad.length) console.log("env baked: fresh (version " + want + ", " + Object.keys(man.tex || {}).length + " textures, " + files.size + " files)");
  }
  for (const b of bad) console.log("stale env baked: " + b);
  if (bad.length) console.log("  (regenerate: node dev/env3d.js prebake --base <server> --port <ffx>)");
  process.exit(bad.length ? 1 : 0);
}
const base = o.base || "http://localhost:8328/", out = o.out || path.join(process.cwd(), "env3d-out");
const THEMES = (o.themes || "temperate,autumn,snow,desert,volcanic").split(",");
fs.mkdirSync(out, { recursive: true });
const save = (name, url) => { const f = path.join(out, name); fs.writeFileSync(f, Buffer.from(url.split(",")[1], "base64")); console.log("wrote " + f); };

(async () => {
  const b = await launch({ port: +(o.port || 9515), width: 1280, height: 720 });
  try {
    if (mode === "giants") {
      // the Court's elders beside a Heart Grove and Riflemen: across the wood, from the game camera, each at its LODs
      await b.goto(base + "view3d/env/giants.html?q=" + (o.tier || "high") + (o.light ? "&light=" + o.light : "") + (o.theme ? "&theme=" + o.theme : ""));
      let st = null;
      for (let i = 0; i < 900 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
      if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
      for (const view of (o.views || "menu,game,lods").split(",")) {
        const r = await b.eval(`API.shot(${JSON.stringify({ view, w: view === "lods" ? 1440 : 1280, h: view === "lods" ? 1200 : 720 })})`);
        save(`giants-${view}${o.light ? "-" + o.light : ""}.jpg`, r.url);
        if (view === "lods") for (const [k, c] of Object.entries(r.cost)) console.log(`  ${k.padEnd(24)} ${String(c.tris).padStart(7)} tris  ${c.calls} calls  built in ${c.ms} ms`);
      }
      const e = await b.eval("window.ERR"); if (e) console.log("PAGE ERROR:", e);
      for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
      return;
    }
    await b.goto(base + "view3d/env/gallery.html?api=1&w=640&h=480" + (o.q ? "&" + o.q : ""));
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
    const fams = await b.eval("API.families()");
    const families = (o.families || Object.keys(fams).join(",")).split(",");
    const lods = (o.lods || "0,1,2").split(",").map(Number);
    const check = async () => { const e = await b.eval("window.ERR"); if (e) { console.log("PAGE ERROR:", e); process.exitCode = 2; } };
    if (mode === "prebake") {
      // the atlases and impostors as files the game loads instead of painting and baking
      const dir = path.join(__dirname, "../view3d/env/baked");
      fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      // (the menu's wood, menu_next/a/forest.js: bare trees, crimson ones and the four elders stand in its temperate valley)
      const extra = [{ theme: "temperate", items: ["bare", "crimson", "elder_buttress", "elder_split", "elder_leaning", "elder_ghost"].flatMap((kind) => [0, 1].flatMap((variant) => [0, 1, 2].map((lod) => ({ family: "trees", o: { kind, variant, lod, theme: "temperate", seed: 1 } })))) }];
      const r = await b.eval(`API.prebake(${JSON.stringify({ themes: THEMES, extra })})`);
      let bytes = 0;
      for (const [f, b64] of r.files) { const buf = Buffer.from(b64, "base64"); fs.writeFileSync(path.join(dir, f), buf); bytes += buf.length; }
      fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(r.manifest));
      console.log(`prebake: ${Object.keys(r.manifest.tex).length} textures in ${r.files.length} files, ${(bytes / 1048576).toFixed(2)} MB, version ${r.manifest.version}`);
    }
    if (mode === "prepare") {
      // the workers' way, per theme in fresh pages: cold (painting and baking), then from IndexedDB, then from files
      const modes = (o.modes || "cold,cache" + (fs.existsSync(path.join(__dirname, "../view3d/env/baked/manifest.json")) ? ",files" : "")).split(",");
      for (const th of THEMES) for (const m of modes) {
        await b.goto(base + "view3d/env/gallery.html?api=1&w=640&h=480");
        for (let i = 0; i < 300; i++) { await b.wait(100); if (await b.eval("!!window.READY")) break; }
        const r = await b.eval(`API.prepare(${JSON.stringify({ theme: th, mode: m, workers: o.workers ? +o.workers : undefined })})`);
        if (!r) { await check(); continue; }
        const ms = r.ms;
        console.log(`prepare ${th} ${m}: ${r.items} props ready in ${ms.total.toFixed(0)} ms with ${r.workers} workers (geometry ${ms.build.toFixed(0)}, textures by ${ms.textures.toFixed(0)}, impostors by ${ms.impostors.toFixed(0)}, page ${ms.page.toFixed(0)}); painted ${r.painted}, baked ${r.baked}, from cache ${r.fromCache}, from files ${r.fromFiles}; builds after: ${ms.lookups.toFixed(1)} ms`);
        await check();
      }
    }
    if (mode === "load") {
      // each theme in a fresh page, so nothing is cached from the one before
      for (const th of THEMES) {
        await b.goto(base + "view3d/env/gallery.html?api=1&w=640&h=480" + (o.q ? "&" + o.q : ""));
        for (let i = 0; i < 300; i++) { await b.wait(100); if (await b.eval("!!window.READY")) break; }
        const r = await b.eval(`API.load(${JSON.stringify({ theme: th })})`);
        if (!r) { await check(); continue; }
        console.log(`load ${th}: ${r.builds} builds in ${r.ms.toFixed(0)} ms: painting ${r.paint.toFixed(0)}, ${r.bakes} impostor bakes ${r.bake.toFixed(0)}, geometry ${(r.ms - r.paint - r.bake).toFixed(0)}`);
        console.log("   slowest textures: " + r.top.join(", "));
      }
    }
    if (mode === "sheets" || mode === "all") {
      const table = {};
      for (const th of THEMES) for (const fam of families) for (const lod of lods) {
        const r = await b.eval(`API.sheet(${JSON.stringify({ family: fam, theme: th, lod, light: o.light || "day", kinds: o.kinds ? o.kinds.split(",") : undefined, el: o.el ? +o.el : undefined, prepare: !!o.prepare })})`);
        if (!r) { await check(); continue; }
        save(`sheet-${fam}-${th}-L${lod}.jpg`, r.url);
        for (const [k, t] of Object.entries(r.tris)) { const key = fam + "/" + k; table[key] = table[key] || [[], [], []]; table[key][lod] = t; }
        await check();
      }
      console.log("\ntriangles per variant (LOD 0 | LOD 1 | LOD 2):");
      for (const [k, t] of Object.entries(table)) console.log("  " + k.padEnd(28) + t.map((x) => (x || []).join(" ").padEnd(26)).join(" | "));
    }
    if (mode === "lod" || mode === "all") {
      for (const th of THEMES) for (const fam of (o.families || "trees").split(",")) {
        const kinds = o.kinds ? o.kinds.split(",") : Object.entries(fams[fam]).filter(([k, d]) => !d.themes || d.themes.includes(th)).map(([k]) => k);
        for (const kind of kinds) { const r = await b.eval(`API.lodSheet(${JSON.stringify({ family: fam, theme: th, kind, light: o.light || "day", ty: o.ty ? +o.ty : undefined, cols: o.cols ? o.cols.split(",").map((c) => c.split(":").map(Number)) : undefined })})`); if (r) save(`lod-${fam}-${th}-${kind}.jpg`, r.url); await check(); }
      }
    }
    if (mode === "forest" || mode === "all") {
      for (const th of THEMES) {
        const r = await b.eval(`API.forest(${JSON.stringify({ theme: th, eye: !!o.eye, light: o.light || "day", frames: 30, batch: o.batch !== "0", dist: o.dist ? +o.dist : undefined })})`);
        if (!r) { await check(); continue; }
        save(`forest-${th}${o.eye ? "-eye" : ""}${o.light ? "-" + o.light : ""}${o.batch === "0" ? "-nobatch" : ""}${o.dist ? "-d" + o.dist : ""}.jpg`, r.url);
        console.log(`forest ${th}: ${r.plan.trees} trees, ${r.plan.under} undergrowth, meshes by LOD ${r.plan.meshes}, impostor rows ${r.plan.impostorRows}; frame ${r.ms.toFixed(2)} ms (props without post ${r.msRaw.toFixed(2)} ms), ${r.info.calls} calls, ${(r.info.tris / 1000).toFixed(0)}k triangles (shadows included), on ${r.info.gpu}`);
        await check();
      }
    }
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
  } finally { await b.close(); }
})();
