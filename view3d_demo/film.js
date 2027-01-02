// Stills and the video of the demo film (view3d_demo/scene.html), from headless Firefox.
//   node view3d_demo/film.js still --t 3.5,12,20 --out dir [--size 1920x1080] [--port 9431]     # frames at those seconds
//   node view3d_demo/film.js video --out dir [--size 1920x1080] [--from 0 --to 9999] [--ffmpeg path]   # every frame, then an mp4
//   node view3d_demo/film.js bench [--size 1920x1080]                                                # milliseconds per frame, by shot
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const { launch } = require(path.join(__dirname, "..", "dev", "ffx.js"));
(async () => {
  const a = process.argv.slice(2), mode = a[0] || "still", o = {};
  for (let i = 1; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const [w, h] = (o.size || "1280x720").split("x").map(Number), out = o.out || process.cwd(), base = o.base || "http://localhost:8301/";
  fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: +o.port || 9431, width: 800, height: 600 });
  try {
    await b.goto(base + "view3d_demo/scene.html?still=1&w=" + w + "&h=" + h);
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1, frames: FILM.frames, dur: FILM.dur } : null"); }
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); process.exitCode = 2; return; }
    const save = (file, url) => fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
    if (mode === "bench") console.log(JSON.stringify(await b.eval("FILM.bench()"), null, 1));
    else if (mode === "still") for (const t of (o.t || "1").split(",")) { const f = path.join(out, "still-" + String(t).replace(".", "_") + ".jpg"); save(f, await b.eval("FILM.still(" + Number(t) + ")")); console.log("wrote " + f); }
    else {
      const from = +o.from || 0, to = Math.min(st.frames, o.to === undefined ? 1e9 : +o.to), t0 = Date.now();
      for (let i = from; i < to; i++) { save(path.join(out, "f" + String(i).padStart(5, "0") + ".jpg"), await b.eval("FILM.frame(" + i + ")")); if (i % 60 === 0) console.log("frame " + i + " / " + to + "  " + ((Date.now() - t0) / 1000).toFixed(0) + " s"); }
      const e2 = await b.eval("window.ERR"); if (e2) console.log("PAGE ERROR:", e2);
      const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg"), mp4 = path.join(out, "demo3d.mp4");
      execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", "30", "-start_number", String(from), "-i", path.join(out, "f%05d.jpg"), "-c:v", "libx264", "-preset", "slow", "-crf", o.crf || "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
      console.log("wrote " + mp4 + "  " + (fs.statSync(mp4).size / 1e6).toFixed(1) + " MB, " + (to - from) + " frames");
    }
  } finally { await b.close(); }
})();
