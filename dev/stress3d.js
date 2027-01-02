// The 3D roster under load (view3d/stress.html in headless Firefox): N mixed units walking, fighting, dying and
// coming back among B buildings at 1920 x 1080, for each N and quality setting, frame by frame with the GPU finished
// (a one-pixel readPixels) so the times are what a frame really costs. Prints a table: average, median and 99th
// percentile frame time, the CPU part (actors.update), triangles and draw calls per frame (every pass: shadow map,
// main, occlusion), and how the units fell across the LODs.
//   node dev/stress3d.js [--n 100,300,600] [--b 60] [--q high,medium] [--frames 300] [--port 9446]
//        [--base http://localhost:8311/] [--dist 62] [--shot out.jpg] [--json out.json] [--wait-idle [max %]]
// --wait-idle refuses to measure while the GPU is busy (other browsers, other tests): it samples nvidia-smi's
// utilisation for 5 s before each run and waits (up to --idle-timeout s, default 900) until the average is at most
// max % (default 10), then measures; if the GPU never quiets, it stops with exit code 3. The GPU utilisation and the
// CPU load average before each run are printed with its row either way.
// Settings: "high" = shadows (casters one LOD coarser) + GTAO; "high-noao" = shadows only; "medium" = shadows from
// LOD + 2, no GTAO, LOD bias 0.7; "low" = no shadows, LOD bias 0.45.
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), { execFileSync } = require("child_process");
const { launch } = require(path.join(__dirname, "ffx.js"));
const SET = {
  high: "q=high&shadows=1&ao=1", "high-noao": "q=high&shadows=1&ao=0", medium: "q=medium&shadows=1&ao=0", low: "q=low&shadows=0&ao=0",
};
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) {
    if (a[i] === "--wait-idle") { o["wait-idle"] = a[i + 1] !== undefined && !a[i + 1].startsWith("--") ? +a[++i] : 10; continue; }
    o[a[i].slice(2)] = a[i + 1]; i++;
  }
  // GPU utilisation (%), averaged over a few samples; null without nvidia-smi
  const gpuUtil = async (secs = 5) => {
    const v = [];
    for (let i = 0; i < secs * 2; i++) { try { v.push(+execFileSync("nvidia-smi", ["--query-gpu=utilization.gpu", "--format=csv,noheader,nounits"]).toString().split("\n")[0]); } catch (e) { return null; } await new Promise((r) => setTimeout(r, 500)); }
    return v.reduce((x, y) => x + y, 0) / v.length;
  };
  async function quiet() {
    const max = o["wait-idle"], until = Date.now() + 1000 * +(o["idle-timeout"] || 900);
    for (;;) {
      const u = await gpuUtil(), load = os.loadavg()[0];
      if (max === undefined || u === null || u <= max) return { gpuUtil: u, load };
      if (Date.now() > until) { console.log("GPU still busy (" + u.toFixed(0) + "% > " + max + "%, load " + load.toFixed(1) + "): not measuring"); process.exit(3); }
      console.log("  waiting: GPU " + u.toFixed(0) + "% busy (load " + load.toFixed(1) + ")");
      await new Promise((r) => setTimeout(r, 20000));
    }
  }
  const ns = (o.n || "100,300,600").split(",").map(Number), qs = (o.q || "high,high-noao,medium,low").split(","), B = +(o.b || 60);
  const base = o.base || "http://localhost:8311/", frames = +(o.frames || 300), rows = [];
  const b = await launch({ port: +(o.port || 9446), width: 1920, height: 1080 });
  try {
    for (const q of qs) for (const n of ns) {
      const url = base + "view3d/stress.html?bench=1&n=" + n + "&b=" + B + "&" + SET[q] + (o.dist ? "&dist=" + o.dist : "") + (o.models ? "&models=" + o.models : "") + (o.bld ? "&bld=" + o.bld : "");
      await b.goto(url);
      let st = null;
      for (let i = 0; i < 600 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { gpu: API.gpu, bake: API.bakeMs } : null"); }
      if (!st || st.err) { console.log("PAGE ERROR (" + q + ", " + n + "):", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; continue; }
      const env = await quiet();
      const r = await b.eval("API.run(" + JSON.stringify({ frames, warm: 60 }) + ")");
      Object.assign(r, env);
      if (rows.length === 0) console.log("GPU: " + st.gpu + "   (models baked in " + st.bake + " ms on the first page)");
      rows.push(Object.assign({ q, n, b: B }, r));
      console.log([q.padEnd(9), String(n).padStart(4) + " + " + B, "avg " + r.avg.toFixed(1).padStart(5) + " ms", "p50 " + r.p50.toFixed(1).padStart(5), "p99 " + r.p99.toFixed(1).padStart(5),
        "cpu " + r.cpuAvg.toFixed(2) + " (p99 " + r.cpuP99.toFixed(2) + ")", "tris " + (r.tris / 1e6).toFixed(2) + " M", "calls " + r.calls, "actors " + (r.actorTris / 1e6).toFixed(2) + " M / " + r.actorCalls,
        "shadow " + (r.shadowTris / 1e6).toFixed(2) + " M / " + r.shadowCalls, "LOD " + r.byLod.join("/"), "culled " + r.culled,
        "gpu busy " + (r.gpuUtil === null ? "?" : r.gpuUtil.toFixed(0) + "%"), "load " + r.load.toFixed(1)].join("  "));
      if (o.shot && n === ns[ns.length - 1] && q === qs[0]) { const u = await b.eval("API.shot()"); fs.writeFileSync(o.shot, Buffer.from(u.split(",")[1], "base64")); console.log("wrote " + o.shot); }
      for (const l of b.logs.splice(0)) if (/error|warn/i.test(l)) console.log("  console: " + l);
    }
  } finally { await b.close(); }
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(rows, null, 1));
})();
