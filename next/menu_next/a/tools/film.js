// The tour film: the menu driven by a script on its own clock, every frame captured from headless Firefox with the
// interface on it, then made into an mp4.
//   node menu_next/a/tools/film.js --out dir [--script tour|day40|night15] [--fps 24] [--size 1920x1080] [--port 9483]
//     [--base http://localhost:8321/] [--from 0 --to n] [--q time=night]
// Frames are written as fNNNNN.png and kept, so an interrupted run can go on with --from.
"use strict";
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { launch } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
// what happens when, in seconds: each line is run in the page at that moment (UI is the interface, FILM.now() its clock)
const SCRIPT = [
  [0.0, "UI.go('home', { force: 1, noFocus: 1 }), ['walker', 'rifleman', 'archer', 'wolf'].forEach((k) => MUSTER.ensure(k))"],
  [1.4, "document.querySelector('.dest [data-go=skirmish]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))"],
  [2.4, "UI.go('skirmish', { noFocus: 1 })"],
  [4.6, "document.querySelector('[data-map=IE]').click()"],
  [6.0, "UI.codexOpen('walker')"],
  [8.6, "UI.codexOpen('rifleman')"],
  [11.0, "UI.setSide('court'), UI.codexOpen('archer')"],
  [13.6, "UI.codexOpen('wolf')"],
  [16.2, "UI.go('home', { noFocus: 1 })"],
  [19.0, "UI.setSide('concord')"],
];
// the menu's two showreels (--script day40 | night15): by day home, Skirmish, Online, the Codex, Settings, then over to
// the Court, its home and the Moonwell; by night the Telegraph Office, the Moonwell and the War-Glade with their lights
const SCRIPTS = {
  tour: [SCRIPT, 20.5],
  day40: [[
    [0.0, "UI.go('home', { force: 1, noFocus: 1 }), ['walker', 'landship'].forEach((k) => MUSTER.ensure(k))"],
    [2.2, "document.querySelector('.dest [data-go=skirmish]').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))"],
    [3.2, "UI.go('skirmish', { noFocus: 1 })"],
    [9.0, "UI.go('online', { noFocus: 1 })"],
    [15.0, "UI.codexOpen('walker')"],
    [19.0, "UI.codexOpen('landship')"],
    [23.0, "UI.go('settings', { noFocus: 1 })"],
    [28.0, "UI.setSide('court')"],
    [31.5, "UI.go('home', { noFocus: 1 })"],
    [35.5, "UI.go('online', { noFocus: 1 })"],
  ], 40],
  night15: [[
    [0.0, "UI.go('home', { force: 1, noFocus: 1 })"],
    [2.0, "UI.go('online', { noFocus: 1 })"],
    [6.5, "UI.setSide('court')"],
    [10.5, "UI.go('skirmish', { noFocus: 1 })"],
  ], 15],
};
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const [SC, DUR] = SCRIPTS[o.script || 'tour'];
  const [w, h] = (o.size || "1920x1080").split("x").map(Number), fps = +o.fps || 24, out = o.out || ".", N = Math.round(DUR * fps);
  fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: +o.port || 9483, width: w, height: h });
  try {
    await b.goto((o.base || "http://localhost:8321/") + "menu_next/a/index.html?film=1&motion=full" + (o.q ? "&" + o.q : ""));
    let st = null;
    for (let i = 0; i < 1200 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? 1 : null"); }
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); process.exitCode = 2; return; }
    // start from the same state every time: Concord, the first map, the Concord tab, nothing typed
    await b.eval("(localStorage.removeItem('ba_menu_next'), UI.setSide('concord'), UI.S.map = 'CF', UI.S.codexTab = 'concord', FILM.start(), 1)");
    const from = +o.from || 0, to = Math.min(N, o.to === undefined ? N : +o.to), t0 = Date.now();
    let si = 0;
    // run the clock silently up to the first frame wanted (the script's steps on the way included)
    for (let i = 0; i < to; i++) {
      const t = i / fps;
      while (si < SC.length && SC[si][0] <= t + 1e-6) await b.eval(SC[si++][1]);
      await b.eval("FILM.frame(" + (i ? 1 / fps : 0.0001) + ")");
      if (i < from) continue;
      await b.wait(30);            // (lets the page lay out its panels before the picture)
      await b.shot(path.join(out, "f" + String(i).padStart(5, "0") + ".png"));
      if (i % 24 === 0) console.log("frame " + i + " / " + to + "  " + Math.round((Date.now() - t0) / 1000) + " s");
    }
    if (to === N) {
      const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg"), mp4 = path.join(out, (o.script || "tour") + ".mp4");
      execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(out, "f%05d.png"), "-c:v", "libx264", "-preset", "slow", "-crf", o.crf || "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
      console.log("wrote " + mp4 + "  " + (fs.statSync(mp4).size / 1e6).toFixed(1) + " MB");
    }
  } finally { await b.close(); }
})();
