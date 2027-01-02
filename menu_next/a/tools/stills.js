// The stills that stand behind the interface while the menu's scene is built (boot.js): the home view at each hour,
// without the interface, as stills/home-<hour>.webp. Run again after a change to the home view's look.
//   node menu_next/a/tools/stills.js [--base http://127.0.0.1:8367/] [--port 9590] [--size 1920x1080] [--hours day,dusk,night]
//        [--ffmpeg path] (ffmpeg with libwebp makes the webp from the screenshot)
"use strict";
const path = require("path"), fs = require("fs"), os = require("os"), { execFileSync } = require("child_process");
const { launch } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), [W, H] = arg("size", "1920x1080").split("x").map(Number);
const FF = arg("ffmpeg", "ffmpeg"), OUT = path.join(__dirname, "../stills");
(async () => {
  const b = await launch({ port: PORT, width: W, height: H });
  try {
    for (const hour of arg("hours", "day,dusk,night").split(",")) {
      await b.goto(BASE + `menu_next/a/index.html?time=${hour}&motion=reduced`);
      let st = null; const t0 = Date.now();
      while (Date.now() - t0 < 600000) { await b.wait(1000); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); if (st) break; }
      if (!st || st.err) throw new Error(hour + ": the menu did not come up: " + (st ? st.err : "timed out"));
      // (the smoke and the light settle; the interface and the boot still hidden for the picture)
      await b.wait(5000); await b.eval("(document.getElementById('ui').style.visibility = 'hidden', document.querySelectorAll('.stillbg, .bootbar, .loading').forEach((e) => e.remove()), 1)"); await b.wait(500);
      const png = path.join(os.tmpdir(), `menu-still-${hour}.png`), webp = path.join(OUT, `home-${hour}.webp`);
      await b.shot(png);
      execFileSync(FF, ["-loglevel", "error", "-y", "-i", png, "-vf", "scale=1600:-2", "-c:v", "libwebp", "-quality", "72", webp]);
      fs.unlinkSync(png); console.log(`${webp}: ${(fs.statSync(webp).size / 1024).toFixed(0)} KB`);
    }
  } finally { await b.close(); }
})();
