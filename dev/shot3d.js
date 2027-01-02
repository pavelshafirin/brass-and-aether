// Pictures of one 3D model through the real pipeline (view3d/viewer.html: baked, instanced, GPU-skinned), from
// headless Firefox.
//   node dev/shot3d.js <id> [sheet|strip|one|lods|walk] [--out file.jpg] [--port 9441] [--base http://localhost:8311/]
//        [--lod 0|1|2] [--clip walk|attack|idle|death] [--t 0.6] [--az 35 --el 18 --k 0.6 --dy 0.2 --light day|dusk]
//        [--n 6 --span 1.2] [--team rrggbb] [--aim 0.5] (any channel by name)
//        [--built 0.5 --damage 0.5 --state idle|work|research --variants a,b] (what the instance shows, each on its own: a
//        building's lights and smoke follow --state, by default its clip's; damage and built also set the variants of
//        their ranges) [--ent '{"extra":{"ch":4}}'] (a made-up entity run through actors.js INSTANCE: the game's values)
//        [--opts '{"carry":"low"}'] (bake-time model options, passed to build and pose as `options`) [--cutout a2c|dither|hard]
//        [--q medium|high|low] (the stage's tier: Medium by default) [--hero 1] (the hero level, lod -1, in LOD 0's place, for a model with meta.hero) [--clearcache 1] (empty the bake cache first)
//        [--covmips 0] (alpha-cut layers with the GPU's own mipmaps instead of coverage-keeping ones, to compare)
// sheet: six standard views; strip: moments of a clip; one: a single large view; lods: LOD 0 / 1 / 2 side by side
// from the game camera and close; walk: the walk over a ground that slides at the walking speed (foot sliding shows).
// Prints the model's size, bake time, triangles and draw calls per LOD, every issue the bake found, and any page
// error or warning. Each concurrent user needs its own --port.
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "ffx.js"));
(async () => {
  const a = process.argv.slice(2), id = a[0], mode = a[1] && !a[1].startsWith("--") ? a[1] : "sheet", o = {};
  for (let i = 1; i < a.length; i++) if (a[i].startsWith("--")) { const v = a[i + 1]; o[a[i].slice(2)] = v !== undefined && v !== "" && !isNaN(Number(v)) ? Number(v) : v; i++; }
  if (!id) { console.log("usage: node dev/shot3d.js <id> [sheet|strip|one|lods|walk] [--out f.jpg] [--port n] [--lod n] ..."); process.exit(1); }
  const base = o.base || "http://localhost:8311/", out = o.out || path.join(process.cwd(), id + "-" + mode + (o.lod !== undefined ? "-lod" + o.lod : "") + ".jpg");
  const qs = ["m=" + id]; if (o.team) qs.push("team=" + o.team); if (o.lod !== undefined) qs.push("lod=" + o.lod); if (o.opts) qs.push("opts=" + encodeURIComponent(o.opts)); if (o.cutout) qs.push("cutout=" + o.cutout); if (o.hero) qs.push("hero=1"); if (o.q) qs.push("q=" + o.q); if (o.clearcache) qs.push("clearcache"); if (o.covmips !== undefined) qs.push("covmips=" + o.covmips);
  const b = await launch({ port: o.port || 9441, width: 800, height: 600 });
  try {
    await b.goto(base + "view3d/viewer.html?" + qs.join("&"));
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1, size: API.size, stats: API.stats, bakeMs: API.bakeMs, timing: API.timing, issues: API.issues, bones: API.bones, clips: API.clips } : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
    const url = await b.eval("API." + mode + "(" + JSON.stringify(o) + ")");
    fs.writeFileSync(out, Buffer.from(url.split(",")[1], "base64"));
    console.log("wrote " + out);
    console.log("  size (x, y, z tiles): " + st.size.map((v) => v.toFixed(2)).join(" ") + "   bones " + st.bones + "   clips " + st.clips.join(", ") + "   bake " + st.bakeMs + " ms " + JSON.stringify(st.timing));
    st.stats.forEach((s, l) => console.log("  LOD " + l + ": " + s.tris + " triangles, " + s.verts + " vertices, " + s.calls + " draw call" + (s.calls > 1 ? "s" : "") + " per kind (main pass)"));
    for (const i of st.issues) console.log("  " + i.level.toUpperCase() + ": " + i.msg);
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log("  console: " + l);
    const e2 = await b.eval("window.ERR"); if (e2) console.log("PAGE ERROR:", e2);
  } finally { await b.close(); }
})();
