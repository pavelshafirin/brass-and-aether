// Motion checks and films for the winged and crawling rigs (view3d/anim/winged.js, crawler.js).
//
//   node dev/anim_winged.js checks [--presets roc,owl]          numbers only (no browser): wingbeats, wing-tip paths and
//                                                               their left/right symmetry, body bob against the beat,
//                                                               the fold on the upstroke, head steadiness, foot slide,
//                                                               joint ranges, loop seams
//   node dev/anim_winged.js shots --out dir [--presets roc] [--clips cruise,dive] [--views side,game] [--n 10] [--sheet t]
//                                                               strips of n frames per cycle and a sheet of five views
//   node dev/anim_winged.js films --out dir [--presets ...] [--clips ...] [--quarter] [--size 1280x720]
//                                                               MP4s of each clip (and each sequence) at real speed and,
//                                                               with --quarter, at a quarter speed
//   node dev/anim_winged.js bake [--models roc,duskowl] [--target 4]
//                                                               each model's baked clips (meta.clips: frames or fps)
//                                                               against the rig between the baked frames: the largest
//                                                               distance of a joint from where the linear blend of the
//                                                               two neighbouring frames puts it, in tiles and in shares
//                                                               of the creature's size (its rest extent); over 8% is a
//                                                               pop. With --target, the lowest rate of each clip that
//                                                               stays under that share, and the frames it saves
//   options: --base http://localhost:8327/  --port 9511  --ffmpeg path
// The pages render any time t on demand (window.PREV), so frames are taken in any order.
//
// Sources behind the motion (the rigs' comments say how each is used):
//   Tobalske 2007, "Biomechanics of bird flight", J Exp Biol 210:3135 (downstroke / upstroke, wrist flexion on the
//     upstroke, flex-gait vs. tip-reversal); Pennycuick 2001, "Speeds and wingbeat frequencies of migrating birds
//     compared with calculated benchmarks", J Exp Biol 204:3283 (frequency falls with size, f ~ m^3/8 b^-23/24);
//   Park, Rosen & Hedenstrom 2001, J Exp Biol 204:2741 (downstroke ratio, wingbeat over speed);
//   Selim, Gowree et al. 2021 (AIAA J; arXiv 2008.03948): the peregrine's stoop, its teardrop and cupped wing shapes,
//     the hand extended in the pull-out; Cornell "golden eagle in a hunting stoop";
//   Jiang et al. 2020, J Econ Entomol 113:2063 (migratory moths' wingbeats: Saturniidae the slowest, ~8.5 Hz);
//   Spagna et al. 2011, J Arachnology 39:84 (spiders' alternating tetrapods, duty factor falling with speed, aerial
//     phases when fast); Wilson 1967 and later work on insect tripod gaits.
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync, spawn } = require("child_process");
const ROOT = path.join(__dirname, "..");

const args = process.argv.slice(2), mode = args[0] || "checks", o = {};
for (let i = 1; i < args.length; i++) if (args[i].startsWith("--")) { const v = args[i + 1]; if (v === undefined || v.startsWith("--")) o[args[i].slice(2)] = true; else { o[args[i].slice(2)] = v; i++; } }
const list = (s) => s ? String(s).split(",") : null;

(async () => {
  const W = await import(path.join(ROOT, "view3d/anim/winged.js"));
  let C = null; try { C = await import(path.join(ROOT, "view3d/anim/crawler.js")); } catch (e) { if (!/Cannot find/.test(e.message)) throw e; }
  if (mode === "checks") return checks(W, C);
  if (mode === "bake") return bake(W, C);
  return render(W, C);
})().catch((e) => { console.error(e); process.exit(1); });

// ---------------------------------------------------------------------------------------------------------------- checks
function checks(W, C) {
  const libs = [["winged", W]]; if (C) libs.push(["crawler", C]);
  const only = list(o.presets);
  const fmt = (v, d = 3) => (v === undefined || v === null || Number.isNaN(v)) ? "-" : v.toFixed(d);
  let fails = 0;
  for (const [lname, L] of libs) for (const [kind, p] of Object.entries(L.PRESETS)) {
    if (only && !only.includes(kind)) continue;
    const sk = L.skeleton(p), clips = L.clips ? L.clips(p) : Object.keys(L.CLIPS[p.rig]);
    console.log("\n== " + kind + " (" + lname + ", rig " + p.rig + ", " + sk.bones.length + " bones)");
    // rest pose sanity: parents before children, no zero-length bones
    sk.bones.forEach((b, i) => { if (b.parent && sk.bones.findIndex((x) => x.name === b.parent) >= i) { console.log("  FAIL bone order: " + b.name); fails++; } });
    const report = L.checks ? L.checks(p) : null;
    if (report) for (const line of report) { console.log("  " + line.text + (line.fail ? "   <-- FAIL" : "")); if (line.fail) fails++; }
    // generic: NaNs, loop seams (the pose at phase 1 against phase 0 for looping clips), the largest turn of each bone
    const maxAng = {};
    for (const c of clips) {
      const D = L.clipDur(c, p), loop = L.CLIPS[p.rig][c].loop, n = Math.max(24, Math.min(400, Math.round(D * 30)));
      let nan = 0, seam = 0;
      for (let i = 0; i <= n; i++) {
        const ps = L.pose(c, i / n, p, { seed: 1 });
        for (const b in ps) { const a = L.qangle ? L.qangle(ps[b].q) : 0; if (Number.isNaN(a) || ps[b].t.some(Number.isNaN)) nan++; maxAng[b] = Math.max(maxAng[b] || 0, a); }
      }
      if (loop) {
        const a = L.fk(sk, L.pose(c, 0, p, { seed: 1 })), b = L.fk(sk, L.pose(c, 0.99999, p, { seed: 1 }));
        for (const k in a) seam = Math.max(seam, Math.hypot(...a[k].tail.map((v, j) => v - b[k].tail[j])));
      }
      const bad = nan > 0 || seam > 0.02;
      if (bad) fails++;
      console.log("  clip " + c.padEnd(9) + " " + fmt(D, 2).padStart(6) + " s" + (loop ? "  loop seam " + fmt(seam, 4) + " tiles" : "") + (nan ? "  NaN x" + nan : "") + (bad ? "   <-- FAIL" : ""));
    }
    const top = Object.entries(maxAng).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([b, a]) => b + " " + (a * 180 / Math.PI).toFixed(0) + "°");
    console.log("  largest joint turns over all clips: " + top.join(", "));
  }
  console.log("\n" + (fails ? fails + " check(s) FAILED" : "all checks passed"));
  process.exitCode = fails ? 1 : 0;
}

// ---------------------------------------------------------------------------------------------------------------- bake error
// The bone texture holds each clip at its own rate and the engine blends linearly between neighbouring frames, so a
// rate too low for the motion cuts corners (a wingbeat's turn flattened, a tip popping). The model's clip names map to
// the rig's as the models do: 'fly' is the rig's cruise where it has one, else its flap; meta.clips[name].rig overrides.
async function bake(W, C) {
  const libs = [W].concat(C ? [C] : []), MAX = 0.08, target = o.target ? +o.target / 100 : null;
  const models = list(o.models) || ["roc", "duskowl", "glimmerwing", "swarm"];
  const pad = (v, n) => String(v).padEnd(n), LADDER = [6, 8, 10, 12, 15, 20, 24, 30, 40, 50, 60];
  console.log(pad("model", 13) + pad("clip", 10) + pad("rig", 10) + pad("fps", 5) + pad("frames", 8) + pad("err tiles", 11) + pad("of size", 9) + "joint, time" + (target ? "   lowest fps under " + (target * 100) + "%" : ""));
  for (const id of models) {
    const M = await import(path.join(ROOT, "view3d/models", id + ".js")), L = libs.find((l) => l.PRESETS[id]);
    if (!L) { console.log(id + ": no preset of that name in the winged or crawler rigs"); continue; }
    const p = L.PRESETS[id], sk = L.skeleton(p), rigClips = L.CLIPS[p.rig];
    const rest = Object.values(L.fk(sk, L.pose(Object.keys(rigClips)[0], 0, p, { seed: 0 }))).flatMap((b) => [b.head, b.tail].filter(Boolean));
    // (the size: the rest extent, or the span where that is larger, as a wing may rest folded)
    const ext = [0, 1, 2].map((q) => Math.max(...rest.map((v) => v[q])) - Math.min(...rest.map((v) => v[q]))), size = Math.max(...ext, p.span || 0);
    let tot = 0, totNew = 0;
    for (const [name, c] of Object.entries(M.meta.clips)) {
      const rig = c.rig || (name === "fly" ? (rigClips.cruise ? "cruise" : "flap") : name);
      if (!rigClips[rig]) { console.log(pad(id, 13) + pad(name, 10) + "(no rig clip " + rig + ")"); continue; }
      const dur = c.dur || L.clipDur(rig, p), err = (fps) => {
        const n = Math.max(2, Math.min(480, c.frames || Math.round(dur * fps)));
        const at = (u) => L.fk(sk, L.pose(rig, u, p, { seed: 0 })), fr = [];
        for (let i = 0; i <= n; i++) fr.push(at(i / n));
        let worst = 0, wj = "", wt = 0;
        for (let i = 0; i < n; i++) for (let k = 1; k < 4; k++) {
          const x = k / 4, w = at((i + x) / n);
          for (const j in w) {
            // (the swarm's wing bones carry the blur fans, whose stroke is drawn as a blur: aliasing there is unseen)
            if (p.rig === 'swarm' && /^h\d+w[LR]$/.test(j)) continue;
            const a = fr[i][j].tail, b = fr[i + 1][j].tail, e = Math.hypot(...[0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * x - w[j].tail[q]));
            if (e > worst) { worst = e; wj = j; wt = (i + x) / n * dur; }
          }
        }
        return { n: n + 1, worst, wj, wt };
      };
      const e = err(c.fps || 30); tot += e.n;
      let best = "";
      if (target && !c.frames) {
        const f = LADDER.find((r) => err(r).worst / size <= target) || 60;
        best = "   " + f + " fps (" + err(f).n + " frames)"; totNew += err(f).n;
      }
      console.log(pad(id, 13) + pad(name, 10) + pad(rig, 10) + pad(c.fps || "-", 5) + pad(e.n, 8) + pad(e.worst.toFixed(4), 11) + pad((e.worst / size * 100).toFixed(1) + "%", 9) + e.wj + " " + e.wt.toFixed(2) + "s" + (e.worst / size > MAX ? "   <-- BAKE" : "") + best);
    }
    console.log(pad(id, 13) + "size " + size.toFixed(2) + " tiles, " + sk.bones.length + " bones, " + tot + " frames in all" + (target ? ", " + totNew + " at the lowest rates" : "") + "\n");
  }
}

// ---------------------------------------------------------------------------------------------------------------- pictures
async function render(W, C) {
  const { launch } = require(path.join(ROOT, "dev", "ffx.js"));
  const base = o.base || "http://localhost:8327/", out = o.out || path.join(process.cwd(), "anim_out");
  fs.mkdirSync(out, { recursive: true });
  const [w, h] = (o.size || "1280x720").split("x").map(Number);
  const pages = [["winged", W, "view3d/anim/preview_winged.html"]]; if (C) pages.push(["crawler", C, "view3d/anim/preview_crawler.html"]);
  const only = list(o.presets), onlyClips = list(o.clips), views = list(o.views) || ["side", "game", "q34"];
  const b = await launch({ port: +o.port || 9511, width: 800, height: 600 });
  const save = (file, url) => { fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64")); };
  const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
  try {
    for (const [lname, L, page] of pages) {
      const kinds = Object.keys(L.PRESETS).filter((k) => !only || only.includes(k));
      if (!kinds.length) continue;
      await b.goto(base + page + "?still=1&preset=" + kinds[0]);
      let st = null;
      for (let i = 0; i < 200 && !st; i++) { await b.wait(150); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? PREV.info : null"); }
      if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); process.exitCode = 2; return; }
      for (const kind of kinds) {
        const info = await b.eval("PREV.set({ preset: " + JSON.stringify(kind) + ", bones: " + (o.bones ? 1 : 0) + ", seq: '' })");
        const items = info.clips.filter((c) => !onlyClips || onlyClips.includes(c)).map((c) => ({ clip: c, dur: info.dur[c], seq: "" }));
        for (const s of info.seqs) if (!onlyClips || onlyClips.includes(s)) items.push({ clip: s, dur: info.seqDur[s], seq: s });
        console.log(kind + ": " + info.tris + " triangles, " + info.bones + " bones");
        for (const it of items) {
          await b.eval("PREV.set({ clip: " + JSON.stringify(it.seq ? info.clips[0] : it.clip) + ", seq: " + JSON.stringify(it.seq) + " })");
          const name = kind + "_" + it.clip;
          if (mode === "shots") {
            const n = +o.n || (it.dur > 4 ? 12 : 10);
            for (const v of views) { const f = path.join(out, name + "_strip_" + v + ".jpg"); save(f, await b.eval("PREV.strip({ view: '" + v + "', n: " + n + ", cols: " + (n > 10 ? 6 : 5) + (it.seq ? "" : ", span: " + (info.cycle[it.clip] || it.dur)) + " })")); }
            const t = o.sheet !== undefined ? +o.sheet : it.dur * 0.3;
            save(path.join(out, name + "_sheet.jpg"), await b.eval("PREV.sheet(" + t + ")"));
            console.log("  " + name + " (" + it.dur.toFixed(2) + " s)");
          } else {
            for (const sp of o.quarter ? [1, 0.25] : [1]) {
              if (sp < 1 && it.dur > 6) continue;               // long idles are not worth a slow-motion copy
              const total = Math.max(it.dur, sp === 1 ? Math.min(2 * it.dur, Math.max(it.dur, 3)) : it.dur) / sp, nF = Math.round(total * 30);
              const dir = path.join(out, "frames_" + name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
              for (let i = 0; i < nF; i++) save(path.join(dir, "f" + String(i).padStart(5, "0") + ".jpg"), await b.eval("PREV.sheet(" + (i / 30 * sp) + ", { w: " + w + ", h: " + h + ", note: '" + (sp === 1 ? "real speed" : "quarter speed") + "' })"));
              const mp4 = path.join(out, name + (sp === 1 ? "_x1" : "_x025") + ".mp4");
              execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join(dir, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-pix_fmt", "yuv420p", "-movflags", "+faststart", mp4]);
              fs.rmSync(dir, { recursive: true, force: true });
              console.log("  wrote " + mp4 + " (" + nF + " frames)");
            }
          }
          const e = await b.eval("window.ERR"); if (e) { console.log("PAGE ERROR:", e); process.exitCode = 2; }
        }
      }
    }
    for (const l of b.logs) if (/error/i.test(l)) console.log(l);
  } finally { await b.close(); }
}
void spawn;
