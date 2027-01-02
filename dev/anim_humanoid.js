// The humanoid rig (view3d/anim/humanoid.js) under test: numeric checks in Node, and pictures and films of the
// mannequin from view3d/anim/preview_humanoid.html through headless Firefox (dev/ffx.js).
//
//   node dev/anim_humanoid.js checks [--preset soldier,archer] [--clip walk,run] [--json out.json] [--model 1]
//     (--model 1: the presets are model ids, measured with the preset their model file builds, as drawn, and each of
//     the model's baked clips checked for what the linear blend between its baked frames loses: bake error; --bake 1
//     does the same for named presets, with the clips H.infantryClips would give them)
//   node dev/anim_humanoid.js shot  --preset soldier --clip walk --t 0.3 [--view grid|side|front|tq|game] --out f.jpg
//   node dev/anim_humanoid.js strip --preset soldier --clip walk [--n 10] [--view side] --out f.jpg
//   node dev/anim_humanoid.js video --preset soldier --clip walk [--slow 1|4] [--secs 3] [--view grid] --out f.mp4
//   node dev/anim_humanoid.js all --out dir [--preset ...] [--clip ...] [--videos 0]   # strips (side, tq, game), films, checks
// Common: --base http://localhost:8325/ (a server in the repo root), --port 9501 (ffx), --size 960x800, --seed n,
// --ffmpeg path. Presets may be preset names (soldier, heavy, ...) or unit kinds (rifleman, rocketeer, ...).
//
// The checks, per preset and clip (sampled finely through the clip):
//   slide   the most a foot's contact point moves over the ground while it is down (tiles; target < 0.005)
//   minY    the lowest any foot point goes (below 0 is through the ground)
//   knee    the knee's flexion range (deg; never below 0 = bent backward, at most about 150)
//   elbow   the elbow's flexion range (deg; 0..150)
//   wrist   the most the hand bends away from the forearm's line (deg)
//   grip    the off hand's (and the main hand's) largest distance from its grip on the weapon (tiles)
//   stride  for walk and run: the stride measured from the planted foot's travel against stride()
//   pop     the largest jump of any joint between two samples 1/240 of the clip apart, against the median (a pop)
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "..");
const args = process.argv.slice(2), mode = args[0] || "checks", o = {};
for (let i = 1; i < args.length; i++) if (args[i].startsWith("--")) { o[args[i].slice(2)] = args[i + 1]; i++; }
const FF = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
const BASE = o.base || "http://localhost:8325/";
const D = 180 / Math.PI;

// a preset by name, or with --model 1 (or a name "model:rifleman") the one the model file view3d/models/<name>.js builds
// its clips from (humanoid.js MODEL_PRESETS): the drawn figure's own proportions
async function presetOf(H, pn) {
  const m = pn.startsWith("model:") ? pn.slice(6) : o.model === "1" ? pn : null;
  if (!m) return H.preset(pn);
  await import(path.join(ROOT, "view3d/models", m + ".js"));
  if (!H.MODEL_PRESETS[m]) throw new Error("view3d/models/" + m + ".js builds no clips through H.infantryClips");
  return H.MODEL_PRESETS[m];
}
// with --model 1: each of the model's baked clips (meta.clips: its frame count or rate) against the rig's pose between
// the baked frames: the largest distance of a body joint (props, cloth and strings left out) from where the linear blend
// of the two neighbouring frames puts it, in drawn tiles and in shares of the height. A large figure at the clip's own
// rate is a pop in the motion; one that falls at a higher rate is the rate being too low for the motion
async function bakeErrors(H, presets, clips) {
  const pad = (s, n) => String(s).padEnd(n);
  const ALIAS = { carry: "run_carry", work: "work_build", cast_snipe: "snipe" };
  console.log("\n" + pad("model", 12) + pad("clip", 14) + pad("frames", 8) + pad("err tiles", 11) + pad("of H", 7) + "joint, time");
  for (const m of presets) {
    // a model's own clips, or (a named preset, --bake 1) the clips H.infantryClips would give a model built on it
    let P, map, list;
    if (o.model === "1") { const M = await import(path.join(ROOT, "view3d/models", m + ".js")); P = H.MODEL_PRESETS[m]; map = H.MODEL_MAPS[m] || {}; list = M.meta.clips; }
    else { P = H.preset(m); const IC = H.infantryClips(P, { id: "_bake_" + m }); map = IC.map; list = IC.clips; }
    const S = H.skeleton(P), ds = H.drawScale(P);
    for (const [name, c] of Object.entries(list)) {
      if (clips && !clips.includes(name)) continue;
      const rig = map[name] || ALIAS[name] || name, info = H.clipInfo(rig, P), n = Math.max(2, Math.min(480, c.frames || Math.round((c.dur || info.dur) * (c.fps || 30))));
      const W = (u) => H.fk(S, H.pose(rig, u, P, {})), fr = [];
      for (let i = 0; i <= n; i++) fr.push(W(i / n));
      let worst = 0, wj = "", wt = 0;
      for (let i = 0; i < n; i++) for (let k = 1; k < 6; k++) {
        const x = k / 6, w = W((i + x) / n);
        for (const j of Object.keys(w)) {
          if (/prop|string|gun|action|lever|arrow|tank|pack|skirt|cloak|tail|hood|scarf|pennant|lantern/.test(j) || !fr[i][j]) continue;
          const a = fr[i][j].p, b = fr[i + 1][j].p, e = Math.hypot(...[0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * x - w[j].p[q]));
          if (e > worst) { worst = e; wj = j; wt = (i + x) / n * info.dur; }
        }
      }
      console.log(pad(m, 12) + pad(name, 14) + pad(String(n + 1), 8) + pad((worst * ds).toFixed(4), 11) + pad((worst / P.h * 100).toFixed(1) + "%", 7) + wj + " " + wt.toFixed(2) + "s" + (worst / P.h > 0.08 ? "   <-- BAKE" : ""));
    }
  }
}
async function lib() { return import(path.join(ROOT, "view3d/anim/humanoid.js")); }

// ---------------------------------------------------------------- numeric checks
async function checks(H, presets, clips) {
  const { Q, V } = H._internal, rows = [];
  for (const pn of presets) {
    const P = await presetOf(H, pn), S = H.skeleton(P), d = P.dim, list = clips || H.clipsFor(P).concat(["death:1", "death:2", "idle:1", "idle:2"]);
    for (const clip of list) {
      const base = clip.split(":")[0], info = H.clipInfo(clip, P), loco = base === "walk" || base === "run" || base === "jog" || base.startsWith("run_");
      const N = 480, str = H.stride(base === "run_carry" ? "carry" : base.startsWith("run_") ? "run" : base, P);
      const r = { preset: pn, clip, dur: +info.dur.toFixed(3), slide: 0, minY: 9, knee: [999, -999], elbow: [999, -999], wrist: 0, grip: 0, gripR: 0, pop: 0, stride: null };
      const contact = { L: null, R: null }, travel = { L: [], R: [] };
      let prev = null;
      const steps = [];
      for (let i = 0; i <= N; i++) {
        const ph = i / N, out = H.pose(clip, ph, P, { seed: 0 }), W = H.fk(S, out);
        // feet: heel, ball, toe tip; their ground-frame position (the body moves +z by ph x stride)
        for (const Sd of ["L", "R"]) {
          const f = W["foot_" + Sd], t = W["toe_" + Sd];
          const pts = [V.add(f.p, Q.rot(f.q, [0, -d.ah, -d.hb])), V.add(f.p, Q.rot(f.q, [0, -d.ah + d.ballY, d.bb])), V.add(t.p, Q.rot(t.q, [0, -d.ballY, d.tt - d.bb]))];
          for (const p of pts) r.minY = Math.min(r.minY, p[1]);
          // the contact point: the lowest of them when it is within 1 mm of the ground
          const low = pts.reduce((a, b) => (b[1] < a[1] ? b : a));
          const gz = loco ? low[2] + ph * str : low[2];
          if (low[1] < 0.0015 && base !== "death") {
            // which point is down decides what must stay put: track the lowest point's ground position
            const key = pts.indexOf(low);
            const c = contact[Sd];
            if (c && c.key === key && i - c.i === 1) { r.slide = Math.max(r.slide, Math.hypot(low[0] - c.x0, gz - c.z0)); c.i = i; }
            else if (c && i - c.i === 1) { contact[Sd] = { key, x0: low[0], z0: gz, i }; }
            else contact[Sd] = { key, x0: low[0], z0: gz, i };
            if (loco && key === 0) travel[Sd].push([ph, low[2]]);
          } else contact[Sd] = null;
        }
        // knees and elbows: flexion from the two segments, signed by the joint's own forward axis
        for (const Sd of ["L", "R"]) {
          const hip = W["thigh_" + Sd].p, kn = W["shin_" + Sd].p, an = W["foot_" + Sd].p;
          const a = V.norm(V.sub(kn, hip)), b = V.norm(V.sub(an, kn)), ang = Math.acos(Math.max(-1, Math.min(1, V.dot(a, b)))) * D;
          const fwd = Q.rot(W["thigh_" + Sd].q, [0, 0, 1]), sign = V.dot(V.cross(a, b), V.cross(a, fwd)) >= 0 ? 1 : -1;
          // a knee bent the right way moves the ankle back from the thigh's line, against the thigh's forward
          const back = V.dot(V.sub(b, V.mul(a, V.dot(a, b))), fwd) <= 1e-6 ? 1 : -1;
          const k = ang * back; r.knee[0] = Math.min(r.knee[0], k); r.knee[1] = Math.max(r.knee[1], k);
          const sh = W["uarm_" + Sd].p, el = W["farm_" + Sd].p, wr = W["hand_" + Sd].p;
          const ua = V.norm(V.sub(el, sh)), fa = V.norm(V.sub(wr, el)), ea = Math.acos(Math.max(-1, Math.min(1, V.dot(ua, fa)))) * D;
          const ufwd = Q.rot(W["uarm_" + Sd].q, [0, 0, 1]), eb = V.dot(V.sub(fa, V.mul(ua, V.dot(ua, fa))), ufwd) >= -1e-6 ? 1 : -1;
          const e = ea * eb; r.elbow[0] = Math.min(r.elbow[0], e); r.elbow[1] = Math.max(r.elbow[1], e);
          const hd = Q.rot(W["hand_" + Sd].q, [0, -1, 0]), wa = Math.acos(Math.max(-1, Math.min(1, V.dot(hd, fa)))) * D;
          r.wrist = Math.max(r.wrist, wa);
        }
        // the hands on the weapon: palm centre to grip point
        const g = H.gripError ? H.gripError(clip, ph, P, out, W) : null;
        if (g) { if (g.L !== undefined) r.grip = Math.max(r.grip, g.L); if (g.R !== undefined) r.gripR = Math.max(r.gripR, g.R); }
        // pops: the largest joint jump between neighbouring samples
        const js = ["pelvis", "chest", "head", "hand_L", "hand_R", "foot_L", "foot_R", "shin_L", "shin_R", "farm_L", "farm_R", "gun"].map((n) => W[n].p);
        if (prev) { let m = 0; for (let j = 0; j < js.length; j++) m = Math.max(m, V.dist(js[j], prev[j])); steps.push(m); }
        prev = js;
      }
      if (steps.length) { const s = steps.slice().sort((a, b) => a - b), med = s[s.length >> 1] || 1e-9; r.pop = +(s[s.length - 1] / Math.max(med, 1e-4)).toFixed(1); r.popMax = +s[s.length - 1].toFixed(4); }
      if (loco) {
        // the planted heel's backward speed over the ground, per cycle: what stride() claims
        const sp = [];
        for (const Sd of ["L", "R"]) { const t = travel[Sd]; for (let i = 1; i < t.length; i++) if (t[i][0] - t[i - 1][0] < 2.5 / N) sp.push(-(t[i][1] - t[i - 1][1]) / (t[i][0] - t[i - 1][0])); }
        if (sp.length) r.stride = [+(sp.reduce((a, b) => a + b, 0) / sp.length).toFixed(4), +str.toFixed(4)];
      }
      r.slide = +r.slide.toFixed(5); r.minY = +r.minY.toFixed(4); r.wrist = +r.wrist.toFixed(0); r.grip = +r.grip.toFixed(4); r.gripR = +r.gripR.toFixed(4);
      r.knee = r.knee.map((v) => +v.toFixed(0)); r.elbow = r.elbow.map((v) => +v.toFixed(0));
      rows.push(r);
    }
  }
  return rows;
}
function printChecks(rows) {
  const pad = (s, n) => String(s).padEnd(n);
  console.log(pad("preset", 12) + pad("clip", 11) + pad("dur", 7) + pad("slide", 9) + pad("minY", 8) + pad("knee", 11) + pad("elbow", 11) + pad("wrist", 6) + pad("gripL", 8) + pad("gripR", 8) + pad("pop", 12) + "stride (measured / stride())");
  for (const r of rows) {
    const bad = [];
    if (r.slide > 0.005) bad.push("SLIDE"); if (r.minY < -0.002) bad.push("GROUND"); if (r.knee[0] < -2 || r.knee[1] > 155) bad.push("KNEE");
    if (r.elbow[0] < -2 || r.elbow[1] > 155) bad.push("ELBOW"); if (r.grip > 0.003) bad.push("GRIP"); if (r.wrist > 75) bad.push("WRIST");
    if (r.stride && Math.abs(r.stride[0] / r.stride[1] - 1) > 0.02) bad.push("STRIDE");
    console.log(pad(r.preset, 12) + pad(r.clip, 11) + pad(r.dur, 7) + pad(r.slide, 9) + pad(r.minY, 8) + pad(r.knee.join(".."), 11) + pad(r.elbow.join(".."), 11) + pad(r.wrist, 6) + pad(r.grip, 8) + pad(r.gripR, 8) +
      pad(r.pop + "x " + (r.popMax || ""), 12) + (r.stride ? r.stride.join(" / ") : "") + (bad.length ? "   <-- " + bad.join(" ") : ""));
  }
}

// ---------------------------------------------------------------- pictures
async function browser() {
  const { launch } = require(path.join(__dirname, "ffx.js"));
  const [w, h] = (o.size || "960x800").split("x").map(Number);
  const b = await launch({ port: +o.port || 9501, width: 1000, height: 900 });
  await b.goto(BASE + "view3d/anim/preview_humanoid.html?still=1&w=" + w + "&h=" + h);
  let st = null;
  for (let i = 0; i < 200 && !st; i++) { await b.wait(150); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
  if (!st || st.err) { console.log("PAGE ERROR:", st ? st.err : "timed out"); for (const l of b.logs) console.log(l); await b.close(); process.exit(2); }
  return b;
}
const save = (file, url) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64")); };
async function set(b, preset, clip, extra = {}) {
  const info = await b.eval("API.set(" + JSON.stringify({ preset, clip, seed: +(o.seed || 0), view: o.view || "grid", ...extra }) + ")");
  const e = await b.eval("window.ERR"); if (e) throw new Error(e);
  return info;
}
async function video(b, preset, clip, file, slow = 1, secs = null) {
  const info = await set(b, preset, clip, { slow });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const dir = fs.mkdtempSync(path.join(path.dirname(file), ".frames-"));
  // real time: two cycles (or the clip plus a second's hold); slow: one cycle stretched
  const cyc = info.loop ? info.dur : info.dur + 0.8;
  const length = secs ? +secs : slow > 1 ? cyc : Math.max(cyc * (info.loop ? 2 : 1), Math.min(4, cyc * 3));
  const n = Math.round(length * slow * 30);
  for (let i = 0; i < n; i++) save(path.join(dir, "f" + String(i).padStart(5, "0") + ".jpg"), await b.eval("API.frame(" + (i / 30 / slow) + ", 0.88)"));
  execFileSync(FF, ["-y", "-loglevel", "error", "-framerate", "30", "-i", path.join(dir, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
  fs.rmSync(dir, { recursive: true, force: true });
  return n;
}

(async () => {
  const H = await lib();
  const presets = (o.preset || "soldier,rocketeer,surgeon,heavy,engineer,marksman,archer,spearman,caster,stormcaller,assassin").split(",");
  const clips = o.clip ? o.clip.split(",") : null;
  if (mode === "checks") {
    const rows = await checks(H, presets, clips);
    printChecks(rows);
    if (o.model === "1" || o.bake === "1") await bakeErrors(H, presets, clips);
    if (o.json) fs.writeFileSync(o.json, JSON.stringify(rows, null, 1));
    return;
  }
  const b = await browser();
  try {
    if (mode === "shot") {
      await set(b, presets[0], (clips || ["walk"])[0], { bones: o.bones === "1", aimYaw: +(o.aimYaw || 0), aimPitch: +(o.aimPitch || 0) });
      for (const t of (o.t || "0").split(",")) { const f = (o.out || "/tmp/shot.jpg").replace(/(\.jpg)?$/, (o.t || "0").includes(",") ? "-" + t + ".jpg" : ".jpg"); save(f, await b.eval("API.frame(" + Number(t) + ")")); console.log("wrote " + f); }
    } else if (mode === "strip") {
      await set(b, presets[0], (clips || ["walk"])[0], { bones: o.bones === "1" });
      save(o.out, await b.eval("API.strip(" + (+o.n || 10) + ", " + JSON.stringify(o.view || "side") + ")")); console.log("wrote " + o.out);
    } else if (mode === "video") {
      const n = await video(b, presets[0], (clips || ["walk"])[0], o.out, +o.slow || 1, o.secs);
      console.log("wrote " + o.out + " (" + n + " frames)");
    } else if (mode === "all") {
      const out = o.out || "anim_out";
      for (const pn of presets) {
        const P = H.preset(pn), list = clips || H.clipsFor(P).concat(["death:1", "death:2"]);
        for (const clip of list) {
          const nm = pn + "_" + clip.replace(":", "-");
          await set(b, pn, clip, { view: "grid" });
          for (const v of (o.views || "side,tq,game").split(",")) save(path.join(out, "strips", nm + "_" + v + ".jpg"), await b.eval("API.strip(" + (+o.n || 10) + ", " + JSON.stringify(v) + ")"));
          if (o.videos !== "0") {
            await video(b, pn, clip, path.join(out, "mp4", nm + "_real.mp4"), 1);
            const base = clip.split(":")[0];
            if (o.slow !== "0" && ["walk", "run", "attack", "death", "turn_l", "hit"].includes(base) || (H.clipsFor(P).indexOf(base) > 8 && o.slow !== "0")) await video(b, pn, clip, path.join(out, "mp4", nm + "_quarter.mp4"), 4);
          }
          console.log("done " + nm);
        }
      }
      const rows = await checks(H, presets, clips);
      printChecks(rows);
      fs.writeFileSync(path.join(out, "checks.json"), JSON.stringify(rows, null, 1));
    }
    for (const l of b.logs) if (/error/i.test(l)) console.log(l);
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
