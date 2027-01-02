// Pictures, films and costs of the 3D effects (view3d/fx_gallery.html) from headless Firefox.
//   node dev/fx3d.js sheet [--light day] [--view game|close] [--cells 0-7] [--times 0.05,0.15,0.4,0.9,1.8] [--out dir]
//        contact sheets: one row per cell, one column per moment after the cell's effect fires
//   node dev/fx3d.js grid [--light day] [--t 6] [--out dir]           the whole grid at one moment
//   node dev/fx3d.js video [--view game|close|grid] [--cell n] [--light dusk] [--secs 8] [--stress 1] [--out dir]
//   node dev/fx3d.js measure [--size 1920x1080] [--n 90]               particles, overdraw, draw calls, uploads (load-independent)
//   node dev/fx3d.js bench [--size 1920x1080] [--n 90]                  frame cost and draw calls per tier, in the stress
//        test at the game camera, with the effects shown and hidden
// Options: --base http://localhost:8324/ --port 9495 --size 1280x720 --ffmpeg path. Each concurrent user needs its
// own --port. Sheets are tiled with ffmpeg (~/miniconda3/envs/ffmpeg/bin/ffmpeg by default).
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const { launch } = require(path.join(__dirname, "ffx.js"));
(async () => {
  const a = process.argv.slice(2), mode = a[0] || "sheet", o = {};
  for (let i = 1; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
  const base = o.base || "http://localhost:8324/", out = o.out || path.join(process.cwd(), "fx3d"), ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
  const [w, h] = (o.size || (mode === "sheet" ? "480x270" : "1280x720")).split("x").map(Number);
  fs.mkdirSync(out, { recursive: true });
  const b = await launch({ port: +o.port || 9495, width: 800, height: 600 });
  const save = (file, url) => fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
  try {
    const url = base + "view3d/fx_gallery.html?still=1&w=" + w + "&h=" + h + "&light=" + (o.light || "day") + "&tier=" + (o.tier || "high") + (o.view ? "&view=" + o.view : "");
    await b.goto(url);
    let st = null;
    for (let i = 0; i < 300 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1, cells: GAL.cells } : null"); }
    for (const l of b.logs) if (/error|warn/i.test(l)) console.log(l);
    if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); process.exitCode = 2; return; }
    const cells = st.cells;
    const pickCells = (s) => { if (!s) return cells.map((c) => c.i); const r = []; for (const p of s.split(",")) { const [x, y] = p.split("-").map(Number); for (let i = x; i <= (y === undefined ? x : y); i++) r.push(i); } return r.filter((i) => i < cells.length); };
    if (mode === "sheet") {
      const times = (o.times || "0.05,0.15,0.35,0.8,1.6,3").split(",").map(Number), list = pickCells(o.cells), tmp = path.join(out, "tmp-" + process.pid);
      fs.mkdirSync(tmp, { recursive: true });
      await b.eval(`GAL.set({ view: '${o.view || "game"}', labels: true })`);
      let k = 0;
      for (const i of list) {
        const c = cells[i], fire = c.every > 50 ? 3 : (await b.eval(`GAL.fireTimes(${i}, 6, 40)`))[0];
        await b.eval(`GAL.set({ cell: ${i}, solo: ${o.all ? -1 : i} })`);
        for (const dt of times) { await b.eval(`GAL.seek(${fire + dt})`); save(path.join(tmp, "f" + String(k++).padStart(4, "0") + ".jpg"), await b.eval("GAL.frame(0.88)")); }
        process.stdout.write(".");
      }
      const name = path.join(out, `sheet-${o.view || "game"}-${o.light || "day"}-${list[0]}-${list[list.length - 1]}.jpg`);
      execFileSync(ff, ["-y", "-loglevel", "error", "-i", path.join(tmp, "f%04d.jpg"), "-vf", `tile=${times.length}x${list.length}:padding=4:color=black`, "-frames:v", "1", "-q:v", "3", name]);
      for (const f of fs.readdirSync(tmp)) fs.unlinkSync(path.join(tmp, f)); fs.rmdirSync(tmp);
      console.log("\nwrote " + name + "  (columns: " + times.map((t) => "+" + t + "s").join(" ") + ")");
    } else if (mode === "grid") {
      await b.eval(`GAL.set({ view: 'grid' })`); await b.eval(`GAL.seek(${+o.t || 6})`);
      const f = path.join(out, `grid-${o.light || "day"}.jpg`); save(f, await b.eval("GAL.frame(0.9)")); console.log("wrote " + f);
    } else if (mode === "video") {
      const secs = +o.secs || 8, from = +o.from || 4, tmp = path.join(out, "vtmp");
      fs.mkdirSync(tmp, { recursive: true });
      await b.eval(`GAL.set({ view: '${o.view || "game"}', cell: ${+o.cell || 0}${o.stress ? ", stress: true" : ""} })`);
      await b.eval(`GAL.seek(${from})`);
      const n = Math.round(secs * 30);
      for (let i = 0; i < n; i++) { await b.eval(`GAL.seek(${from + i / 30})${o.view === "close" ? ", GAL.set({ az: " + (i * 0.2) + " })" : ""}`); save(path.join(tmp, "f" + String(i).padStart(5, "0") + ".jpg"), await b.eval("GAL.frame(0.92)")); }
      const name = path.join(out, `fx-${o.stress ? "stress" : (o.view || "game") + "-" + (+o.cell || 0)}-${o.light || "day"}.mp4`);
      execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join(tmp, "f%05d.jpg"), "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", name]);
      for (const f of fs.readdirSync(tmp)) fs.unlinkSync(path.join(tmp, f));
      console.log("wrote " + name + "  " + (fs.statSync(name).size / 1e6).toFixed(1) + " MB");
    } else if (mode === "measure") {
      // numbers that do not depend on machine load, in the stress battle at the game camera
      const n = +o.n || 90;
      for (const tier of ["high", "medium", "low"]) {
        await b.eval(`GAL.set({ tier: '${tier}', view: 'game', stress: true })`);
        const r = await b.eval(`GAL.measure(${n})`);
        console.log(`${tier.padEnd(6)} ${w}x${h}  particles alive ${r.particles}  overdraw ${r.overdraw} screens (peak ${r.overdrawMax})  effect draw calls ${r.drawCallsFx}  uploads ${r.uploadKB} KB per update  decals ${r.stats.decals}  debris ${r.stats.debris}`);
      }
    } else if (mode === "bench") {
      const n = +o.n || 90;
      for (const tier of ["high", "medium", "low"]) {
        await b.eval(`GAL.set({ tier: '${tier}', view: 'game', stress: true })`);
        const r = await b.eval(`GAL.bench(${n})`);
        console.log(`${tier.padEnd(6)} ${w}x${h}  frame ${r.on.ms} ms with effects, ${r.off.ms} ms without (effects ${r.fxMs} ms GPU+CPU, of which fx.update ${r.on.fxCpu} ms CPU)` +
          `  draw calls ${r.on.calls} vs ${r.off.calls} (+${r.on.calls - r.off.calls})  alive: particles ${r.stats.particles}/${r.stats.particleCap}, decals ${r.stats.decals}, debris ${r.stats.debris}`);
        const ab = await b.eval(`GAL.benchAB(${n})`);
        console.log(`       interleaved medians: render ${ab.on} ms with effects, ${ab.off} ms without: effects draw ${ab.fxGpuMs} ms`);
      }
      await b.eval(`GAL.set({ tier: 'high', view: 'grid', stress: false })`);
      const r = await b.eval(`GAL.bench(${n})`);
      console.log(`gallery grid (all cells firing), high: frame ${r.on.ms} ms with effects, ${r.off.ms} without (+${r.fxMs} ms), draw calls +${r.on.calls - r.off.calls}, particles ${r.stats.particles}`);
    }
    const e2 = await b.eval("window.ERR"); if (e2) console.log("PAGE ERROR:", e2);
    for (const l of b.logs) if (/error/i.test(l)) console.log(l);
  } finally { await b.close(); }
})();
