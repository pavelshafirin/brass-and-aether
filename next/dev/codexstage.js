// The Codex's stages under check: the menu (menu_next/a) opened in headless Firefox at each window size, its Codex
// stepped through every unit and building of the two factions, and for each kind what the window really shows of it:
//   vis   the share of the model's silhouette seen (not hidden by anything of the scene, not under the interface)
//   dx dy its middle against the middle of the part of the window the interface leaves open, in that part's width and
//         height
//   fill  its height in that part's height, wide its width in that part's width; the larger of the two (its limiting
//         side, lim) is what the framing aims at: 0.7 for a unit, 0.8 for a building, less for a wide kind in a narrow part
//   lum   how bright it is where seen (0..255), for the eye: not part of the verdict
// Each measured five times over two seconds (the subject sways, flaps, bobs): vis the worst, the rest the mean of the
// measures taken in its rest pose (its action, a lunge or a dive, only has to stay in the picture), and stray the
// furthest its middle went from the open part's middle.
// PASS: vis >= 0.95, |dx| and |dy| <= 0.10, lim >= 0.50, fill <= 0.90 and wide <= 0.97. Measured in the page (muster.js measure(): the scene
// drawn whole and again without the subject, and the subject alone). Writes a contact sheet per faction and size
// (every kind's window, with its open part outlined and its verdict) and prints PASS / FAIL per kind.
//   node dev/codexstage.js [--base http://127.0.0.1:8367/] [--port 9590] [--sizes 1366x768,1920x1080,2560x1440]
//        [--kinds all|id,id] [--hour dusk|day|night] [--out dir] [--q high] [--thumb 400]
// Exit code 1 if any kind fails. Needs a web server at the repository root (python3 -m http.server).
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "ffx.js"));
const avg = (a, k) => a.reduce((t, x) => t + x[k], 0) / a.length;
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), SIZES = arg("sizes", "1366x768,1920x1080,2560x1440").split(",");
const HOUR = arg("hour", "dusk"), OUT = arg("out", path.join(require("os").tmpdir(), "codexstage")), Q = arg("q", ""), THUMB = +arg("thumb", 400);
const LIM = { vis: 0.95, c: 0.10, lo: 0.50, hi: 0.90, wide: 0.97 };
fs.mkdirSync(OUT, { recursive: true });

// the contact sheet, composed in the page: each window's picture drawn small with its open part, its subject's box and
// its verdict over it
const SHEET_JS = `(window.SHEET = { c: null, n: 0, add(url, i, cols, tw, th, label, ok, fr, box) { return new Promise((res) => {
  if (!this.c) { this.c = document.createElement('canvas'); }
  const im = new Image(); im.onload = () => { const g = this.c.getContext('2d'), x = (i % cols) * tw, y = Math.floor(i / cols) * (th + 22);
    g.drawImage(im, x, y + 22, tw, th); g.fillStyle = ok ? '#1c3a20' : '#5a1a1a'; g.fillRect(x, y, tw, 22); g.fillStyle = '#fff'; g.font = '13px sans-serif'; g.fillText(label, x + 6, y + 15);
    if (fr) { g.strokeStyle = 'rgba(255,255,255,0.6)'; g.setLineDash([4, 3]); g.strokeRect(x + fr.x0 * tw, y + 22 + fr.y0 * th, (fr.x1 - fr.x0) * tw, (fr.y1 - fr.y0) * th); g.setLineDash([]); }
    if (box) { g.strokeStyle = ok ? '#7f7' : '#f77'; g.strokeRect(x + box[0] * tw, y + 22 + box[1] * th, (box[2] - box[0]) * tw, (box[3] - box[1]) * th); }
    res(1); }; im.src = url; }); },
  start(w, h) { this.c = document.createElement('canvas'); this.c.width = w; this.c.height = h; const g = this.c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, w, h); },
  png() { return this.c.toDataURL('image/png').split(',')[1]; } }, 1)`;

(async () => {
  let fails = 0; const all = [];
  for (const size of SIZES) {
    const [W, Hh] = size.split("x").map(Number);
    const b = await launch({ port: PORT, width: W, height: Hh });
    try {
      await b.goto(BASE + "menu_next/a/index.html?motion=reduced" + (Q ? "&q=" + Q : ""));
      let st = null; const t0 = Date.now();
      while (!st && Date.now() - t0 < 300000) { await b.wait(500); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
      if (!st || st.err) { console.log(size, "menu did not come up:", st ? st.err : "timed out"); fails++; continue; }
      await b.eval(`window.SETHOUR('${HOUR}')`);
      const kinds = await b.eval(`fetch('../../data.json').then((r) => r.json()).then((d) => ['concord', 'court'].flatMap((f) => Object.keys(d.units).filter((k) => d.units[k].faction === f).map((k) => [k, f, 'unit']).concat(Object.keys(d.buildings).filter((k) => d.buildings[k].faction === f).map((k) => [k, f, 'building']))))`);
      const want = arg("kinds", "all"), list = want === "all" ? kinds : kinds.filter(([k]) => want.split(",").includes(k));
      await b.eval(SHEET_JS);
      const th = Math.round(THUMB * Hh / W), cols = 6;
      for (const fac of ["concord", "court"]) {
        const L = list.filter((q) => q[1] === fac); if (!L.length) continue;
        await b.eval(`SHEET.start(${cols * THUMB}, ${Math.ceil(L.length / cols) * (th + 22)})`);
        for (let i = 0; i < L.length; i++) {
          const [k] = L[i];
          await b.eval(`UI.codexOpen('${k}')`);
          // wait for the kind to come and be framed, and the camera to stand still
          let m = null, last = null, still = 0; const t1 = Date.now();
          while (Date.now() - t1 < 60000) {
            await b.wait(300);
            const s = await b.eval(`(() => { const h = MUSTER.homes['${k}'], p = STAGE.camera.position; return { ok: MUSTER.ready('${k}') && !!h.fitted, p: [p.x, p.y, p.z] }; })()`);
            if (s.ok && last && Math.hypot(s.p[0] - last[0], s.p[1] - last[1], s.p[2] - last[2]) < 0.002) still++; else still = 0;
            last = s.p; if (still >= 3) break;
          }
          // (five measures half a second apart, over the subject's sway, wingbeat or bob: what is seen is the worst of them, the
          // middle and the fill their mean, the furthest the middle strays printed beside)
          const ms = [];
          for (let j = 0; j < 5; j++) { if (j) await b.wait(500); ms.push(await b.eval(`MUSTER.measure(STAGE.camera, FILM.now())`)); }
          const rest = ms.filter((x) => !x.act).length ? ms.filter((x) => !x.act) : ms;
          m = ms.find((x) => x.err) || Object.assign({}, ms[0], { vis: Math.min(...ms.map((x) => x.vis)), lum: avg(ms, "lum"), dx: avg(rest, "dx"), dy: avg(rest, "dy"), fill: avg(rest, "fill"), wide: avg(rest, "wide"),
            stray: Math.max(...rest.map((x) => Math.hypot(x.dx, x.dy))), acts: ms.length - rest.length });
          if (!m.err) m.lim = Math.max(m.fill, m.wide);
          const ok = !m.err && m.vis >= LIM.vis && Math.abs(m.dx) <= LIM.c && Math.abs(m.dy) <= LIM.c && m.lim >= LIM.lo && m.fill <= LIM.hi && m.wide <= LIM.wide;
          if (!ok) fails++;
          const line = m.err ? `${k}: ${m.err}` : `${k}: vis ${m.vis.toFixed(3)} dx ${m.dx.toFixed(3)} dy ${m.dy.toFixed(3)} fill ${m.fill.toFixed(2)} wide ${m.wide.toFixed(2)} lim ${m.lim.toFixed(2)} lum ${m.lum.toFixed(0)} stray ${m.stray.toFixed(2)}${m.acts ? " acts " + m.acts : ""}`;
          console.log(`${size} ${fac} ${ok ? "PASS" : "FAIL"} ${line}`); all.push({ size, fac, k, ok, m });
          const shot = path.join(OUT, `${size}-${k}.png`); await b.shot(shot);
          const url = "data:image/png;base64," + fs.readFileSync(shot).toString("base64");
          await b.eval(`SHEET.add(${JSON.stringify(url)}, ${i}, ${cols}, ${THUMB}, ${th}, ${JSON.stringify(`${k}  ${ok ? "PASS" : "FAIL"}  ` + (m.err ? m.err : `vis ${m.vis.toFixed(2)} fill ${m.fill.toFixed(2)} dx ${m.dx.toFixed(2)} dy ${m.dy.toFixed(2)}`))}, ${ok}, ${JSON.stringify(m.free || null)}, ${JSON.stringify(m.box || null)})`);
          if (!arg("keep")) fs.unlinkSync(shot);
        }
        const png = await b.eval(`SHEET.png()`); const f = path.join(OUT, `sheet-${fac}-${size}-${HOUR}.png`); fs.writeFileSync(f, Buffer.from(png, "base64")); console.log("wrote " + f);
      }
      const err = await b.eval("window.ERR"); if (err) { console.log(size, "page error:", err); fails++; }
    } finally { await b.close(); }
  }
  fs.writeFileSync(path.join(OUT, `results-${HOUR}.json`), JSON.stringify(all, null, 1));
  console.log(`${all.filter((r) => r.ok).length} of ${all.length} PASS` + (fails ? `, ${fails} failures` : ""));
  process.exitCode = fails ? 1 : 0;
})();
