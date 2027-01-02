// The menu tour as a video: the real page (index.html?film=1) stepped frame by frame on its own clock, each frame a
// screenshot of the whole page (scene and interface), then ffmpeg.
//   node menu_next/c/tools/film.js --out tour.mp4 [--fps 25] [--size 1920x1080] [--port 9491] [--frames dir]
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const { launch } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
// [time, js]: what happens when in the 20 seconds
const SCRIPT = [
  [2.5, "MENU.go('skirmish')"], [5.2, "MENU.go('coop')"], [9.6, "MENU.go('codex'); MENU.codex(7)"],
  [12.2, "MENU.go('home')"], [13.2, "MENU.side('court')"], [17.6, "MENU.go('skirmish')"],
];
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const fps = +(o.fps || 25), dur = +(o.dur || 20), [w, h] = (o.size || "1920x1080").split("x").map(Number);
  const dir = o.frames || fs.mkdtempSync("/tmp/claude-1000/s/470347171009/scratchpad/n/menu-c/film-");
  const b = await launch({ port: +o.port || 9491, width: w, height: h });
  try {
    await b.goto((o.base || "http://localhost:8323/") + "menu_next/c/index.html?film=1&q=" + (o.q || "high"));
    // the tour starts in the Concord whatever side this browser profile remembers
    await b.eval("(localStorage.setItem('ba_side', 'concord'), 1)");
    await b.goto((o.base || "http://localhost:8323/") + "menu_next/c/index.html?film=1&q=" + (o.q || "high"));
    for (let i = 0; i < 300; i++) { await b.wait(200); if (await b.eval("window.MENU && MENU.ready ? 1 : 0")) break; }
    const T0 = 30; let k = 0;
    for (let f = 0; f < fps * dur; f++) {
      const t = f / fps;
      while (k < SCRIPT.length && SCRIPT[k][0] <= t) { await b.eval(`(() => { MENU.frame(${T0 + t}); ${SCRIPT[k][1]}; return 1; })()`); k++; }
      await b.eval(`(() => { MENU.frame(${T0 + t}); return 1; })()`);
      await b.shot(path.join(dir, String(f).padStart(4, "0") + ".png"));
      if (f % 50 === 0) console.log("frame", f);
    }
  } finally { await b.close(); }
  const ff = process.env.FFMPEG || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
  execFileSync(ff, ["-loglevel", "error", "-y", "-framerate", String(fps), "-i", path.join(dir, "%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", o.crf || "22", "-preset", "slow", o.out || "tour.mp4"]);
  console.log("wrote", o.out || "tour.mp4", "frames in", dir);
})();
