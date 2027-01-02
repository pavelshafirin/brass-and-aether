// The four-legged rig (view3d/anim/quadruped.js) checked by numbers and by pictures.
//
//   node dev/anim_quadruped.js check [--preset wolf,boar] [--clip walk,gallop] [--json out.json]
//       numeric checks of every clip of every preset (no browser): foot slide while planted (tiles), lowest paw
//       (tiles above ground), legs that could not reach their paw, joint angles against a dog's anatomical range,
//       how much the head moves against the withers, the stride measured from the footprints against stride(),
//       loop seams (the pose at phase 1 against phase 0) and the duty factor measured from the contacts
//   node dev/anim_quadruped.js shot  --preset wolf --clip gallop --t 0.3 [--view quad|side|front|three|game] --out f.jpg
//   node dev/anim_quadruped.js strip --preset wolf --clip gallop [--view side --n 10 --cols 5] --out f.jpg
//   node dev/anim_quadruped.js video --preset wolf --clip gallop [--slow 4 --secs 3 --view quad] --out f.mp4
//   node dev/anim_quadruped.js all --out dir [--preset ..] [--clip ..] [--novideo]
//       strips (side and three-quarter) of every clip, and MP4s at real speed and at quarter speed
//   node dev/anim_quadruped.js film --model wolf --out dir [--light day|dusk --act fall --gap 0.65 --keep]   the L7 film (view3d/anim/film.html)
//   node dev/anim_quadruped.js beastfilm --preset boar --out dir [--light day --gap 0.72 --dist 10 --secs n --keep]   the motion film, blockout
//   node dev/anim_quadruped.js l5 [--preset wolf]   the L5 motion numbers of DESIGN.md section 9, from the pose functions
//   node dev/anim_quadruped.js outline --out dir   the black outline sheets of DESIGN.md L1 (view3d/anim/outline.html;
//                                                  --page behemoth_outline.html for the Behemoth's, toad_outline.html for the Bog Spitter's, boar_outline.html for the Thornback Boar's)
//   node dev/anim_quadruped.js coat --model wolf --out dir [--sheets game_day,game_dusk,near_day,grey,head,atlas] [--ds 1.3 --rds 1.5: class draw sizes]
//        the skin-and-paint sheets of a rebuilt creature (view3d/anim/coat.html)
//   node dev/anim_quadruped.js bake --model wolf,boar,spitter,behemoth [--target 0.04]
//       each baked clip's bake error (the linear blend between baked frames against the true pose, as a share of the
//       body's length), and with --target the fewest frames that keep it under that share
//   node dev/anim_quadruped.js family --ds 1,1.1,1.3,1.15 --out dir [--cams game,low --lights day --secs 7]
//       the Court's beasts moving as one mixed group (view3d/anim/family_film.html)
//   node dev/anim_quadruped.js lineup --m wolf,wolf_loft --ds 1.5,1.5 --out dir [--sheets rows_day,rows_dusk,rows_2x,pack_day,pack_2x]
//       kinds side by side at the game camera with a Rifleman and an Ironclad, or a pack of eight (view3d/anim/lineup.html)
//   node dev/anim_quadruped.js pack --model wolf --out dir [--cams game,low --lights day,dusk --secs 6 --keep]
//       a pack of five of a model running in and pulling up to stand (view3d/anim/pack_film.html), one MP4 each
// Pictures need a web server on the worktree root (--base, default http://localhost:8326/) and use headless Firefox
// through dev/ffx.js (--port, default 9505).
"use strict";
const path = require("path"), fs = require("fs"), { execFileSync } = require("child_process");
const ROOT = path.join(__dirname, "..");

function args() {
  const a = process.argv.slice(2), o = { _: [] };
  for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { const v = a[i + 1]; if (v === undefined || v.startsWith("--")) o[a[i].slice(2)] = true; else { o[a[i].slice(2)] = v; i++; } } else o._.push(a[i]);
  return o;
}

async function lib() { return import(path.join(ROOT, "view3d/anim/quadruped.js")); }

// ---------------------------------------------------------------- numeric checks
async function check(o) {
  const Q = await lib(), out = [];
  const presets = (o.preset ? String(o.preset).split(",") : Object.keys(Q.PRESETS));
  for (const id of presets) {
    const p = Q.PRESETS[id], lim = p.fore.foot === "pillar" ? Q.LIMITS_PILLAR : Q.LIMITS;
    const clips = o.clip ? String(o.clip).split(",").filter((c) => Q.clipsOf(p).includes(c)) : Q.clipsOf(p);
    console.log("\n" + p.name + " (" + id + ")");
    console.log("  clip          dur    stride  meas.   slide   minPaw  reach  head/withers  duty(meas) LF/LH  seam    joints out of range (deg)");
    for (const clip of clips) {
      const ci = Q.clipInfo(clip, p), gait = Q.CLIPS[clip].kind === "gait", turn = Q.CLIPS[clip].kind === "turn";
      // sample: 600 per cycle for gaits, 60 a second (at least 300) for the rest
      const N = gait || turn ? 600 : Math.max(300, Math.round(ci.dur * 60));
      let slide = 0, minPaw = 9, maxReach = 0, prev = null; const anchor = {};
      const hy = [], wy = [], down = { LF: 0, RF: 0, LH: 0, RH: 0 }, tds = { LF: [], RF: [], LH: [], RH: [] };
      const ang = {}, bad = {};
      const names = { F: ["shoulder", "elbow", "carpus"], H: ["hip", "stifle", "tarsus"] };
      const toWorld = (v, ph) => {
        // the root frame moves forward (gait) or turns (turn) with the phase; a planted paw must stay still in the world
        if (gait) return [v[0], v[1], v[2] + ci.stride * ph];
        if (turn) { const a = ci.turn * ph, c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }
        return v;
      };
      // gaits run two cycles, so each paw lands at least twice and its stride can be measured
      const cyc = gait || turn ? 2 : 1;
      for (let i = 0; i <= N * cyc; i++) {
        const ph = i / N, r = Q.solve(clip, ph, p, { seed: 1 });
        hy.push(r.world.head.p[1]); wy.push(r.world.chest.p[1]);
        for (const L of ["LF", "RF", "LH", "RH"]) {
          const f = r.feet[L], w = toWorld(f.tip, ph);
          // paw height: the tip and the ball (third joint) less the pad
          minPaw = Math.min(minPaw, f.joints[4][1] - p.pad * 0.999, f.joints[3][1] - p.pad * 0.999);
          if (f.contact) { maxReach = Math.max(maxReach, f.reach); if (i < N) down[L]++; }
          // slide: how far a planted paw has moved from where it was set down, over the whole stance
          if (f.contact && !(prev && prev.feet[L].contact)) anchor[L] = w;
          if (f.contact && anchor[L]) slide = Math.max(slide, Math.hypot(w[0] - anchor[L][0], w[1] - anchor[L][1], w[2] - anchor[L][2]));
          if (prev && f.contact && !prev.feet[L].contact) tds[L].push(w);
          const a = Q.jointAngles(r, p, L), nm = names[L[1]];
          a.forEach((v, k) => { const key = nm[k]; ang[key] = ang[key] || [999, -999]; ang[key][0] = Math.min(ang[key][0], v); ang[key][1] = Math.max(ang[key][1], v); });
        }
        const w = {}; for (const L of ["LF", "RF", "LH", "RH"]) w[L] = toWorld(r.feet[L].tip, ph);
        prev = { feet: r.feet, w };
      }
      // joints outside the dog's range (by more than 3 degrees), for the mammals
      if (id !== "toad") for (const [k, [a, b]] of Object.entries(ang)) { const L = lim[k]; if (a < L[0] - 3 || b > L[1] + 3) bad[k] = Math.round(a) + "-" + Math.round(b) + " (" + L[0] + "-" + L[1] + ")"; }
      const sd = (a) => { const m = a.reduce((s, v) => s + v, 0) / a.length; return Math.sqrt(a.reduce((s, v) => s + (v - m) * (v - m), 0) / a.length); };
      const headK = sd(wy) > 1e-5 ? sd(hy) / sd(wy) : 0;
      // the stride: distance between successive touchdowns of the same paw (whole cycles only)
      let meas = 0; if (gait) { const d = []; for (const L of Object.keys(tds)) { const a = tds[L]; for (let k = 1; k < a.length; k++) d.push(a[k][2] - a[k - 1][2]); } meas = d.length ? d.reduce((s, v) => s + v, 0) / d.length : NaN; }
      // a loop's seam: the largest joint position jump from phase 0.9999 to phase 0
      let seam = 0; if (ci.loop) { const a = Q.solve(clip, 0, p, { seed: 1 }), b = Q.solve(clip, 0.99999, p, { seed: 1 }); for (const k of Object.keys(a.world)) { const pa = a.world[k].p, pb = toWorld(b.world[k].p, 0.99999); const pa2 = gait ? [pa[0], pa[1], pa[2] + ci.stride] : turn ? toWorld(pa, 1) : pa; seam = Math.max(seam, Math.hypot(pa2[0] - pb[0], pa2[1] - pb[1], pa2[2] - pb[2])); } }
      const row = { preset: id, clip, dur: ci.dur, stride: ci.stride, measured: meas, slide, minPaw, reach: maxReach, headK, dutyLF: down.LF / N, dutyLH: down.LH / N, seam, angles: ang, bad };
      out.push(row);
      const f = (v, n = 3) => (v === undefined || isNaN(v) ? "-" : v.toFixed(n));
      console.log("  " + clip.padEnd(13) + f(ci.dur, 2).padStart(5) + "  " + (gait ? f(ci.stride) : "  -  ").padStart(6) + "  " + (gait ? f(meas) : "  -  ").padStart(6) + "  " + f(slide, 4).padStart(6) + "  " + f(minPaw, 4).padStart(7) + "  " + f(maxReach, 2).padStart(5) + "  " + f(headK, 2).padStart(8) + "      " + (f(down.LF / N, 2) + "/" + f(down.LH / N, 2)).padStart(9) + "  " + f(seam, 4).padStart(6) + "  " + (Object.entries(bad).map(([k, v]) => k + " " + v).join(", ") || "ok"));
    }
    const a = {}; for (const r of out.filter((r) => r.preset === id)) for (const [k, [lo, hi]] of Object.entries(r.angles)) { a[k] = a[k] || [999, -999]; a[k][0] = Math.min(a[k][0], lo); a[k][1] = Math.max(a[k][1], hi); }
    console.log("  joint ranges over all clips: " + Object.entries(a).map(([k, [lo, hi]]) => k + " " + Math.round(lo) + "-" + Math.round(hi)).join(", ") + (id === "toad" ? "  (toad: dog limits not applied)" : ""));
  }
  console.log("\n  slide: largest drift of a planted paw from where it was set down, over its stance (tiles); minPaw: lowest paw joint less the pad");
  console.log("  (below 0 = through the ground); reach: the planted legs' longest stretch, 1 = straight; head/withers: the head's");
  console.log("  vertical motion over the withers' (below 1 = the head is steadied); seam: jump across the loop point, tiles.");
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(out, null, 1));
  return out;
}

// ---------------------------------------------------------------- the L5 numbers (view3d/DESIGN.md section 9)
// From the pose functions, no browser: the gallop's spine flex, flights (extended after the hind push, gathered after
// the fore) with how far apart the fore and hind paws are in each, head bob; how far the tail and ears lag the body;
// the attack's timing (wind-up, strike, overshoot, settle) from the head's travel; the idle's breathing in game-camera
// pixels and its fidgets. PX: pixels per tile at the game camera (55 degrees, 24 tiles, fov 30, 1080 rows).
const PX = 1080 / (2 * 24 * Math.tan(15 * Math.PI / 180));
async function l5(o) {
  const Q = await lib(), id = o.preset || "wolf", p = Q.PRESETS[id], D = 180 / Math.PI, f = (v, n = 1) => (isNaN(v) ? "-" : v.toFixed(n));
  const pitchOf = (q) => { const x = 2 * (q[0] * q[2] + q[3] * q[1]), y = 2 * (q[1] * q[2] - q[3] * q[0]), z = 1 - 2 * (q[0] * q[0] + q[1] * q[1]); void x; return Math.atan2(-y, z); };
  const rows = [];
  // an upright bone's lean back (radians): its rest axis turned by its world rotation, the angle from the vertical in
  // the y-z plane (rest rotations are the identity, so a world rotation turns the rest axis)
  const rot = (q, v) => { const [x, y, z, w] = q, ix = w * v[0] + y * v[2] - z * v[1], iy = w * v[1] + z * v[0] - x * v[2], iz = w * v[2] + x * v[1] - y * v[0], iw = -x * v[0] - y * v[1] - z * v[2]; return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
  const leanOf = (q, d) => { const v = rot(q, d); return Math.atan2(-v[2], v[1]); };
  const sk = Q.skeleton(p).bones.find((b) => b.name === "earL"), earDir = sk ? [sk.tail[0] - sk.head[0], sk.tail[1] - sk.head[1], sk.tail[2] - sk.head[2]] : [0, 1, 0];
  const say = (name, val, want, ok) => { rows.push([name, val, want, ok]); };
  // cross-correlation lag (s) of b behind a over a loop sampled n times in T seconds (searching 0..T/2)
  // (signed: b follows a, the same way round, k samples later)
  const lagOf = (a, b, T) => { const n = a.length, m = (v) => v.reduce((s, x) => s + x, 0) / n, A = a.map((x) => x - m(a)), B = b.map((x) => x - m(b)); let best = -Infinity, bk = 0; for (let k = 0; k < n / 2; k++) { let c = 0; for (let i = 0; i < n; i++) c += A[i] * B[(i + k) % n]; if (c > best) { best = c; bk = k; } } return bk * T / n; };
  // the running gaits; a kind that never runs (the Behemoth) is measured in its walks instead
  const runs = p.gaits.gallop || p.gaits.trot ? ["gallop", "trot"] : p.gaits.hop ? ["hop"] : Object.keys(p.gaits).reverse();
  const hasEars = !!Q.skeleton(p).bones.find((b) => b.name === "earL"), walker = !(p.gaits.gallop || p.gaits.trot || p.gaits.hop), hopper = !!p.gaits.hop;
  for (const clip of runs) {
    if (!p.gaits[clip]) continue;
    const ci = Q.clipInfo(clip, p), N = 400, T = ci.dur;
    const flex = [], hy = [], py = [], tail = [], ear = [], hdy = [], fl = [], spread = [];
    for (let i = 0; i < N; i++) {
      const r = Q.solve(clip, i / N, p, { seed: 1 }), W = r.world;
      flex.push((pitchOf(W.chest.q) - pitchOf(W.pelvis.q)) * D);
      hy.push(W.head.p[1]); py.push(W.pelvis.p[1]); hdy.push(W.head.p[1]);
      // world pitches: the tail's middle against the hips', the ear's against the head's
      tail.push(p.tail.n ? pitchOf(W["tail" + Math.min(2, p.tail.n - 1)].q) : 0); ear.push(W.earL ? leanOf(W.earL.q, earDir) : 0); py[py.length - 1] = pitchOf(W.pelvis.q); hdy[hdy.length - 1] = pitchOf(W.head.q);
      const c = r.feet; fl.push(!(c.LF.contact || c.RF.contact || c.LH.contact || c.RH.contact));
      spread.push((c.LF.tip[2] + c.RF.tip[2]) / 2 - (c.LH.tip[2] + c.RH.tip[2]) / 2);
    }
    // flights: runs of no contact; extended if the hind paws left last (they are behind), gathered if the fore did
    const fls = []; for (let i = 0; i < N; i++) if (fl[i] && !fl[(i - 1 + N) % N]) { let j = i; while (fl[j % N] && j < i + N) j++; const mid = Math.floor((i + j) / 2) % N; fls.push({ at: i / N, dur: (j - i) * T / N, spread: spread[mid] }); }
    const rng = (a) => Math.max(...a) - Math.min(...a);
    if (walker) {
      // (a shell on pillars neither flexes its back nor leaves the ground: what shows is the weight, each footfall
      // jolting the whole body down)
      say(clip + ": spine flex", "a rigid shell", "not a runner", true);
      let jolt = 0;
      const bodyY = []; for (let i = 0; i < N; i++) bodyY.push(Q.solve(clip, i / N, p, { seed: 1 }).world.body.p[1]);
      const wN = Math.max(1, Math.round(0.05 / T * N));
      for (let i = 0; i < N; i++) jolt = Math.max(jolt, bodyY[(i - wN + N) % N] - bodyY[i]);
      say(clip + ": footfall jolt (body drop in 50 ms)", f(jolt * PX, 1) + " px at the game camera", "visible (>= 1.5 px)", jolt * PX >= 1.5);
    } else {
    // (a toad's bound bends its back at the hips rather than its loins: the trunk's pitch through the hop)
    if (hopper) { const bp = []; for (let i = 0; i < N; i++) bp.push(pitchOf(Q.solve(clip, i / N, p, { seed: 1 }).world.chest.q) * D); say(clip + ": trunk pitch through the hop", f(rng(bp)) + " deg", ">= 15", rng(bp) >= 15); }
    else say(clip + ": spine flex (chest against pelvis)", f(rng(flex)) + " deg", ">= 15", rng(flex) >= 15);
    say(clip + ": flights", fls.map((x) => (x.spread > 0.3 ? "extended" : "gathered") + " at " + f(x.at, 2) + " for " + f(x.dur * 1000, 0) + " ms, paws " + f(x.spread, 2) + " apart").join("; ") || "none", "suspended phase", fls.length > 0);
    }
    if (clip === "gallop") say(clip + ": fore-hind paw spread, min..max", f(Math.min(...spread), 2) + " .. " + f(Math.max(...spread), 2) + " tiles", "gathered and extended", Math.min(...spread) < 0.15 && Math.max(...spread) > 0.45);
    say(clip + ": head bob", f(rng(hy), 3) + " tiles = " + f(rng(hy) * PX, 1) + " px at the game camera", "visible (>= 1.5 px)", rng(hy) * PX >= 1.5);
    if (p.tail.n) say(clip + ": tail lags the hips", f(lagOf(py, tail, T), 3) + " s", ">= 0.1", lagOf(py, tail, T) >= 0.1);
    // (the ears against the head's turning and its rise and fall, whichever they follow more)
    const eL = Math.max(lagOf(hdy, ear, T), lagOf(hy, ear, T));
    if (hasEars) say(clip + ": ears lag the head", f(eL, 3) + " s", ">= 0.1", eL >= 0.1);
  }
  // the attack, authored from its ready pose; the blow is at phase 0, so authored time t is phase (t - hit) / T.
  // What is measured is the striking part's travel: a bite thrusts the head forward (its z); a gore drives the
  // tusks forward and rips them up (the snout's tip, forward plus up); a slam brings the forefeet down
  // (p.attack.measure: 'z', 'gore' or 'slam')
  {
    const clip = p.attack.clip, ci = Q.clipInfo(clip, p), T = ci.dur, hit = (1 - ci.ready) * T, N = 300, z = [], jaw = [], cy = [], hz = [];
    const how = p.attack.measure || "z", hb = Q.skeleton(p).bones.find((b) => b.name === "head"), hd = hb.tail.map((v, k) => v - hb.head[k]);
    for (let i = 0; i <= N; i++) {
      const t = i / N * T, ph = (((t - hit) / T) % 1 + 1) % 1, r = Q.solve(clip, ph, p, { seed: 1 }), W = r.world;
      const tip = W.head.p.map((v, k) => v + rot(W.head.q, hd)[k]);
      // (the slam's blow is the body crashing down: the chest drawn up in the rear, then down past its rest)
      z.push(how === "gore" || how === "spit" ? tip[2] + tip[1] : how === "slam" ? -W.chest.p[1] : W.head.p[2]);
      hz.push(W.head.p[2] - W.chest.p[2]); cy.push(W.chest.p[1]);
      const qj = W.jaw.q, qh = W.head.q; jaw.push(Math.abs(pitchOf(qj) - pitchOf(qh)) * D);
    }
    const iHit = Math.round(hit / T * N), rest = z[0];
    let iMin = 0; for (let i = 0; i <= iHit; i++) if (z[i] < z[iMin]) iMin = i;
    let iStart = 0; for (let i = iMin; i >= 0; i--) if (z[i] > rest - 0.002) { iStart = i; break; }
    let iMax = iHit; for (let i = iHit; i <= N; i++) if (z[i] > z[iMax]) iMax = i;
    let iPeak = iMin; for (let i = iMin; i <= iMax; i++) if (z[i] >= z[iMin] + 0.9 * (z[iMax] - z[iMin])) { iPeak = i; break; }
    let iSettle = N; for (let i = N; i > iMax; i--) if (Math.abs(z[i] - rest) > 0.005) { iSettle = i; break; }
    const wind = (iMin - iStart) / N, strike = (iPeak - iMin) / N, reach = z[iMax] - rest, gape = Math.max(...jaw.slice(iMin, iHit + 1));
    say("attack: wind-up (" + (how === "z" ? "head drawn back" : how === "gore" ? "tusks drawn down and back" : how === "spit" ? "the gulp: head down and back" : "forequarters reared") + ")", f(wind * 100) + "% of the clip (" + f(wind * T * 1000, 0) + " ms), " + f((rest - z[iMin]) * 100, 1) + " cm back", "20-25%", wind >= 0.2 && wind <= 0.25);
    say("attack: strike (to 90% of the reach)", f(strike * 100) + "% (" + f(strike * T * 1000, 0) + " ms)", "< 10%", strike < 0.1);
    say("attack: travel of the " + (how === "z" ? "head" : how === "gore" ? "tusks (forward + up)" : how === "spit" ? "head thrown up and forward" : "body (its drop past rest on impact)"), f(reach, 3) + " tiles = " + f(reach * PX, 1) + " px at the game camera; head " + f(hz[iMax], 2) + " ahead of the chest (" + f(hz[0], 2) + " at ready)", "thrust", reach * PX > 6);
    if (clip === "attackBite") say("attack: gape before the bite", f(gape, 0) + " deg", ">= 30", gape >= 30);
    const after = z.slice(iMax), over = Math.max(...after) - Math.min(...after.slice(1, Math.round(N * 0.2)));
    say("attack: overshoot, then settle", "settled " + f((iSettle - iMax) / N * T * 1000, 0) + " ms after the reach; back-swing " + f((Math.min(...z.slice(iMax)) - rest) * 100, 1) + " cm", "overshoot and settle", over > 0 && iSettle < N);
    if (how === "gore") {
      // (the toss's throw across, seen from the game camera above and behind: the snout's swing to the side)
      let lo = 9, hi = -9; for (let i = 0; i <= N; i++) { const t = i / N * T, ph = (((t - hit) / T) % 1 + 1) % 1, W = Q.solve(clip, ph, p, { seed: 1 }).world, tip = W.head.p.map((v, k) => v + rot(W.head.q, hd)[k]); lo = Math.min(lo, tip[0]); hi = Math.max(hi, tip[0]); }
      say("attack: the toss across (snout's swing)", f(hi - lo, 2) + " tiles = " + f((hi - lo) * PX, 1) + " px at the game camera", "about a head's width (" + f(p.head.len, 2) + ")", hi - lo >= 0.8 * p.head.len);
    }
    say("attack: body lowered at the strike", f((cy[0] - Math.min(...cy)) * PX, 1) + " px", "low", true);
  }
  // idle: breathing (the chest's rise and fall away from the fidgets) and the fidgets of each variant
  {
    const T = Q.clipInfo("idle", p).dur, N = 600, cy = [];
    for (let i = 0; i < N; i++) { const r = Q.solve("idle", i / N, p, { seed: 0 }); cy.push(r.world.belly.p[1]); }
    // high-pass: the breathing is the part faster than 2 s
    const w = Math.round(N * 1.0 / T), hp = cy.map((v, i) => { let s = 0, n = 0; for (let k = -w; k <= w; k++) { s += cy[(i + k + N) % N]; n++; } return v - s / n; });
    const amp = Math.max(...hp) - Math.min(...hp);
    say("idle: breathing (belly, rise and fall)", f(amp * 100, 2) + " cm = " + f(amp * PX, 1) + " px at the game camera", "visible (>= 1 px)", amp * PX >= 1);
    for (let s = 0; s < 3; s++) { const pl = Q.idlePlan(p, s), distinct = new Set(pl.map((a) => a.act)); say("idle_" + (s ? "v" + s : "") + ": fidgets", pl.map((a) => a.act + " at " + f(a.t0, 1) + " s").join(", "), ">= 3 distinct", distinct.size >= 3); }
  }
  console.log("\n" + p.name + ": the L5 numbers (view3d/DESIGN.md section 9)\n");
  for (const [n, v, w, ok] of rows) console.log("  " + (ok ? "PASS" : "FAIL") + "  " + n.padEnd(44) + v + "   (want " + w + ")");
  return rows;
}

// ---------------------------------------------------------------- pictures
async function page(o) {
  const { launch } = require(path.join(__dirname, "ffx.js"));
  const b = await launch({ port: +o.port || 9505, width: 900, height: 700 });
  const base = o.base || "http://localhost:8326/";
  const open = async (preset, w, h) => {
    await b.goto(base + "view3d/anim/preview_quadruped.html?still=1&preset=" + preset + "&w=" + (w || 960) + "&h=" + (h || 600));
    let st = null;
    for (let i = 0; i < 150 && !st; i++) { await b.wait(200); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
    if (!st || st.err) throw new Error("page: " + (st ? st.err : "timed out") + "\n" + b.logs.join("\n"));
  };
  const save = (file, url) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(url.split(",")[1], "base64")); };
  return { b, open, save };
}
async function video(P, o, preset, clip, file) {
  const slow = +o.slow || 1, info = await P.b.eval("API.setClip(" + JSON.stringify(clip) + "), API.info()");
  const secs = +o.secs || Math.max(2.5, Math.min(info.loop ? 4 : info.dur + 1.2, info.dur * (info.loop ? 3 : 1) + (info.loop ? 0 : 1.2)));
  const fps = 30, n = Math.round(secs * slow * fps), dir = file.replace(/\.mp4$/, "_frames");
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < n; i++) save(P, path.join(dir, "f" + String(i).padStart(5, "0") + ".jpg"), await P.b.eval("API.frame(" + JSON.stringify({ t: i / fps / slow, view: o.view || "quad", clip, bones: !!o.bones }) + ")"));
  const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
  execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(dir, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-movflags", "+faststart", file]);
  fs.rmSync(dir, { recursive: true, force: true });
  console.log("wrote " + file + " (" + n + " frames)");
}
function save(P, file, url) { P.save(file, url); }

// ---------------------------------------------------------------- bake error
// Each of a model's baked clips (meta.clips: its frame count) against the rig's true pose between the baked frames: the
// largest distance of a body joint (the cloth, fringe, pennants, plants and the tail's tip left out) from where the
// linear blend of the two neighbouring frames puts it, as a share of the body's length (nose to rump). A large share
// is a pop or a smear in the motion. With --target 0.04 it also gives the fewest frames that keep each clip under that
// share (the model's FPS table is where to put them). The model's clip table is its exported RIGCLIPS.
async function bake(o) {
  const Q = await lib(), pad = (x, n) => String(x).padEnd(n), target = +(o.target || 0), skip = /fringe|pennant|plant|streamer|tail[1-9]|howdah|seat|ear/;
  console.log(pad("model", 10) + pad("clip", 12) + pad("dur s", 7) + pad("frames", 8) + pad("err", 8) + "worst joint, time" + (target ? "      fewest frames under " + (target * 100) + "%" : ""));
  for (const m of String(o.model || "wolf,boar,spitter,behemoth").split(",")) {
    const M = await import(path.join(ROOT, "view3d/models", m + ".js")), CL = M.RIGCLIPS, P = Q.PRESETS[M.PRESET || ({ spitter: "toad" }[m] || m)];
    if (!CL || !P) { console.log(m + ": no RIGCLIPS / preset"); continue; }
    const S = Q.skeleton(P), zs = [];
    for (const b of S.bones) if (!skip.test(b.name) && !/tail/.test(b.name)) zs.push(b.head[2], b.tail[2]);
    const BL = Math.max(...zs) - Math.min(...zs);
    let total = 0, totalNew = 0;
    for (const [name, c] of Object.entries(M.meta.clips)) {
      const R = CL[name]; if (!R || R.hold !== undefined) { total += (c.frames || 2) + 1; totalNew += (c.frames || 2) + 1; continue; }
      const W = (u) => Q.solve(R.rig, R.reverse ? 1 - u : u, P, { seed: R.seed || 0, aimUp: R.aimUp || 0 }).world;
      const err = (n, fine = 6) => {
        const fr = []; for (let i = 0; i <= n; i++) fr.push(W(i / n));
        let worst = 0, wj = "", wt = 0;
        for (let i = 0; i < n; i++) for (let k = 1; k < fine; k++) {
          const x = k / fine, w = W((i + x) / n);
          for (const j of Object.keys(w)) {
            if (skip.test(j) || !fr[i][j] || j === "root") continue;
            const a = fr[i][j].p, b = fr[i + 1][j].p, e = Math.hypot(a[0] + (b[0] - a[0]) * x - w[j].p[0], a[1] + (b[1] - a[1]) * x - w[j].p[1], a[2] + (b[2] - a[2]) * x - w[j].p[2]);
            if (e > worst) { worst = e; wj = j; wt = (i + x) / n * c.dur; }
          }
        }
        return { e: worst / BL, wj, wt };
      };
      const r = err(c.frames);
      let best = "";
      if (target) {
        let lo = 3, hi = Math.max(c.frames, +o.max || 0); if (err(hi, 4).e > target) best = ">" + hi;
        else { while (lo < hi) { const mid = (lo + hi) >> 1; if (err(mid, 4).e <= target) hi = mid; else lo = mid + 1; } best = hi + " (" + (hi / c.dur).toFixed(1) + " fps)"; totalNew += hi + 1; }
        if (best[0] === ">") totalNew += c.frames + 1;
      }
      total += c.frames + 1;
      console.log(pad(m, 10) + pad(name, 12) + pad(c.dur.toFixed(2), 7) + pad(c.frames, 8) + pad((r.e * 100).toFixed(1) + "%", 8) + r.wj + " " + r.wt.toFixed(2) + "s" + (r.e > 0.08 ? "  <-- over 8%" : "") + (best ? "      " + best : ""));
    }
    console.log(pad(m, 10) + "all frames: " + total + (target ? "   at the target: " + totalNew : "") + "   (body length " + BL.toFixed(2) + " tiles)\n");
  }
}

(async () => {
  const o = args(), mode = o._[0] || "check";
  if (mode === "check") { await check(o); return; }
  if (mode === "l5") { await l5(o); return; }
  if (mode === "bake") { await bake(o); return; }
  const P = await page(o);
  try {
    const preset = o.preset || "wolf", clip = o.clip || "walk";
    if (mode === "shot") {
      await P.open(preset, +o.w || 1280, +o.h || 800);
      save(P, o.out || "shot.jpg", await P.b.eval("API.frame(" + JSON.stringify({ t: +o.t || 0, view: o.view || "quad", clip, bones: !!o.bones }) + ")"));
      console.log("wrote " + (o.out || "shot.jpg"));
    } else if (mode === "strip") {
      await P.open(preset, 400, 300);
      save(P, o.out || "strip.jpg", await P.b.eval("API.strip(" + JSON.stringify({ clip, n: +o.n || 10, cols: +o.cols || 5, view: o.view || "side", bones: !!o.bones, t0: +o.t0 || 0, cycles: +o.cycles || 1 }) + ")"));
      console.log("wrote " + (o.out || "strip.jpg"));
    } else if (mode === "video") {
      await P.open(preset, +o.w || 1280, +o.h || 800);
      await video(P, o, preset, clip, o.out || preset + "_" + clip + ".mp4");
    } else if (mode === "outline") {
      // the outline sheets of view3d/DESIGN.md L1 (view3d/anim/outline.html, or --page behemoth_outline.html): close
      // views, the game camera, thumbnails
      const dir = o.out || "outline_out";
      await P.b.goto((o.base || "http://localhost:8326/") + "view3d/anim/" + (o.page || "outline.html") + (o.only ? "?only=" + o.only : ""));
      let st = null;
      for (let i = 0; i < 300 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.tris() : null"); }
      if (!st || st.err) throw new Error("outline page: " + (st ? st.err : "timed out") + "\n" + P.b.logs.join("\n"));
      console.log("triangles: " + JSON.stringify(st));
      for (const s of String(o.sheets || "close,game,thumbs").split(",")) { save(P, path.join(dir, "outline_" + s + ".jpg"), await P.b.eval("API." + s + "()")); console.log("wrote " + path.join(dir, "outline_" + s + ".jpg")); }
    } else if (mode === "coat") {
      // the skin-and-paint sheets of a rebuilt creature (view3d/anim/coat.html): the game camera by day and dusk beside
      // a Rifleman, the 64 px grey check, the head close, the atlas pages
      const dir = o.out || "coat_out", id = o.model || "wolf";
      await P.b.goto((o.base || "http://localhost:8326/") + "view3d/anim/coat.html?model=" + id + (o.old ? "&old=" + encodeURIComponent(o.old) : "") + (o.ds ? "&ds=" + o.ds : "") + (o.rds ? "&rds=" + o.rds : ""));
      let st = null;
      for (let i = 0; i < 600 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.tris() : null"); }
      if (!st || st.err) throw new Error("coat page: " + (st ? st.err : "timed out") + "\n" + P.b.logs.join("\n"));
      if (st.tris) console.log("triangles by LOD: " + st.tris.join(" / "));
      for (const s of String(o.sheets || "game_day,game_dusk,near_day,grey,head,atlas").split(",")) { const f = path.join(dir, id + "_" + s + ".jpg"); save(P, f, await P.b.eval("API.sheet(" + JSON.stringify(s) + ")")); console.log("wrote " + f); }
    } else if (mode === "lineup") {
      // lineups at the game camera (view3d/anim/lineup.html): --m wolf,wolf_b --ds 1.5,1.5 --sheets rows_day,rows_2x,pack_day,pack_2x
      const dir = o.out || "lineup_out", m = o.m || "wolf";
      await P.b.goto((o.base || "http://localhost:8326/") + "view3d/anim/lineup.html?m=" + m + (o.ds ? "&ds=" + o.ds : "") + (o.ch ? "&ch=" + o.ch : ""));
      let st = null;
      for (let i = 0; i < 900 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.info : null"); }
      if (!st || st.err) throw new Error("lineup page: " + (st ? st.err : "timed out") + "\n" + P.b.logs.join("\n"));
      const tag = o.tag || m.replace(/,/g, "+");
      for (const s of String(o.sheets || "rows_day,rows_2x").split(",")) { const f = path.join(dir, tag + "_" + s + ".jpg"); save(P, f, await P.b.eval("API.sheet(" + JSON.stringify(s) + ")")); console.log("wrote " + f); }
    } else if (mode === "pack") {
      // a pack of five (models/<--model>.js) running in and pulling up to stand: one film per camera and light
      const id = o.model || "wolf", dir = o.out || "pack_out", secs = +o.secs || 6, fps = 30, w = +o.w || 1280, h = +o.h || 720;
      await P.b.goto((o.base || "http://localhost:8326/") + "view3d/anim/pack_film.html?m=" + id + "&w=" + w + "&h=" + h);
      let st = null;
      for (let i = 0; i < 300 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.info : null"); }
      if (!st || st.err) throw new Error("pack page: " + (st ? st.err : "timed out") + "\n" + P.b.logs.join("\n"));
      console.log("pack of " + id + ": LOD tris " + st.tris.join(" / ") + "; gaits " + st.gaits.map((g) => g.clip + "@" + g.speed).join(", ") + "; idles " + st.idles.join(", "));
      for (const cam of String(o.cams || "game,low").split(",")) for (const light of String(o.lights || "day,dusk").split(",")) {
        const fd = path.join(dir, id + "_pack_" + cam + "_" + light + "_frames"), file = path.join(dir, id + "_pack_" + cam + "_" + light + ".mp4");
        fs.mkdirSync(fd, { recursive: true });
        const n = Math.round(secs * fps);
        for (let i = 0; i < n; i++) save(P, path.join(fd, "f" + String(i).padStart(5, "0") + ".jpg"), await P.b.eval("API.frame(" + JSON.stringify({ t: i / fps, cam, light }) + ")"));
        const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
        execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(fd, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
        if (!o.keep) fs.rmSync(fd, { recursive: true, force: true });
        console.log("wrote " + file + " (" + n + " frames)");
      }
    } else if (mode === "family") {
      // the Court's beasts moving as one mixed group (view3d/anim/family_film.html): one film per camera and light; the
      // page is reloaded every 45 frames (a long run in one page wears the browser down)
      const dir = o.out || "family_out", secs = +o.secs || 7, fps = 30, w = +o.w || 1280, h = +o.h || 720, m = o.m || "wolf,boar,spitter,behemoth";
      const url = (o.base || "http://localhost:8326/") + "view3d/anim/family_film.html?m=" + m + (o.ds ? "&ds=" + o.ds : "") + "&w=" + w + "&h=" + h + (o.team ? "&team=" + o.team : "");
      const open = async () => { await P.b.goto(url); let st = null; for (let i = 0; i < 600 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.info : null"); } if (!st || st.err) throw new Error("family page: " + (st ? st.err : "timed out")); return st; };
      const st = await open(); console.log("family: " + st.kinds.join(", ") + ", " + st.n + " animals, all at their places at " + st.T + " s");
      for (const cam of String(o.cams || "game,low").split(",")) for (const light of String(o.lights || "day").split(",")) {
        const tag = "family_" + cam + "_" + light, fd = path.join(dir, tag + "_frames"), file = path.join(dir, tag + ".mp4");
        fs.mkdirSync(fd, { recursive: true });
        const n = Math.round(secs * fps);
        for (let i = 0; i < n; i++) { if (i && i % 45 === 0) await open(); save(P, path.join(fd, "f" + String(i).padStart(5, "0") + ".jpg"), await P.b.eval("API.frame(" + JSON.stringify({ t: i / fps, cam, light }) + ")")); }
        const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
        execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(fd, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
        if (!o.keep) fs.rmSync(fd, { recursive: true, force: true });
        console.log("wrote " + file + " (" + n + " frames)");
      }
    } else if (mode === "film") {
      // the L7 film (view3d/anim/film.html): 6 s at 1920x1080, 30 fps. The page is reloaded every 45 frames (a
      // fresh WebGL context: long runs of renders on one page have leaked graphics memory before)
      const id = o.model || "wolf", dir = o.out || "film_out", secs = +o.secs || 6, fps = 30, light = o.light || "day";
      const url = (o.base || "http://localhost:8326/") + "view3d/anim/film.html?m=" + id + (o.team ? "&team=" + o.team : "") + (o.act ? "&act=" + o.act : "") + (o.atk ? "&atk=" + o.atk : "") + (o.gap ? "&gap=" + o.gap : "") + (o.ds ? "&ds=" + o.ds : "") + (o.run ? "&run=" + o.run : "");
      const open = async () => { await P.b.goto(url); let st = null; for (let i = 0; i < 600 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.info : null"); } if (!st || st.err) throw new Error("film page: " + (st ? st.err : "timed out") + "\n" + P.b.logs.join("\n")); return st; };
      const tag = id + "_film_" + (o.act ? o.act + "_" : "") + (o.atk ? o.atk + "_" : "") + light, fd = path.join(dir, tag + "_frames"), file = path.join(dir, tag + ".mp4");
      fs.mkdirSync(fd, { recursive: true });
      const n = Math.round(secs * fps);
      for (let i = 0; i < n; i++) {
        if (i % 45 === 0) { const st = await open(); if (i === 0) console.log(id + ": LOD tris " + st.tris.join(" / ") + "; script " + JSON.stringify(st.script)); }
        save(P, path.join(fd, "f" + String(i).padStart(5, "0") + ".jpg"), await P.b.eval("API.frame(" + JSON.stringify({ t: i / fps, light }) + ")"));
      }
      const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
      execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(fd, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
      if (!o.keep) fs.rmSync(fd, { recursive: true, force: true });
      console.log("wrote " + file + " (" + n + " frames)");
    } else if (mode === "beastfilm") {
      // the motion film of a kind without a mesh (view3d/anim/beast_film.html): a flat-black blockout posed by the rig,
      // the whole script (its own length), 1920x1080, 30 fps, the page reloaded every 45 frames
      const id = o.preset || "boar", dir = o.out || "film_out", fps = 30, light = o.light || "day";
      const url = (o.base || "http://localhost:8326/") + "view3d/anim/beast_film.html?k=" + id + (o.gap ? "&gap=" + o.gap : "") + (o.dist ? "&dist=" + o.dist : "");
      const open = async () => { await P.b.goto(url); let st = null; for (let i = 0; i < 600 && !st; i++) { await P.b.wait(200); st = await P.b.eval("window.ERR ? { err: window.ERR } : window.READY ? API.info : null"); } if (!st || st.err) throw new Error("beast film page: " + (st ? st.err : "timed out") + "\n" + P.b.logs.join("\n")); return st; };
      const tag = id + "_motion_" + light, fd = path.join(dir, tag + "_frames"), file = path.join(dir, tag + ".mp4");
      fs.mkdirSync(fd, { recursive: true });
      const info = await open(), n = Math.round((+o.secs || info.end) * fps);
      console.log(id + ": " + info.parts + " blockout parts, " + (n / fps).toFixed(1) + " s");
      for (let i = 0; i < n; i++) {
        if (i % 45 === 0 && i) await open();
        save(P, path.join(fd, "f" + String(i).padStart(5, "0") + ".jpg"), await P.b.eval("API.frame(" + JSON.stringify({ t: i / fps, light }) + ")"));
      }
      const ff = o.ffmpeg || path.join(process.env.HOME, "miniconda3/envs/ffmpeg/bin/ffmpeg");
      execFileSync(ff, ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(fd, "f%05d.jpg"), "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", file]);
      if (!o.keep) fs.rmSync(fd, { recursive: true, force: true });
      console.log("wrote " + file + " (" + n + " frames)");
    } else if (mode === "all") {
      const Q = await lib(), dir = o.out || "anim_out";
      for (const id of (o.preset ? String(o.preset).split(",") : Object.keys(Q.PRESETS))) {
        const p = Q.PRESETS[id], clips = o.clip ? String(o.clip).split(",") : Q.clipsOf(p);
        for (const c of clips) {
          await P.open(id, 400, 300);
          const n = Q.CLIPS[c].loop ? 10 : 12;
          for (const v of ["side", "three"]) save(P, path.join(dir, id + "_" + c + "_strip_" + v + ".jpg"), await P.b.eval("API.strip(" + JSON.stringify({ clip: c, n, cols: 5, view: v }) + ")"));
          console.log("strips " + id + " " + c);
          if (!o.novideo) {
            await P.open(id, +o.w || 1280, +o.h || 800);
            await video(P, Object.assign({}, o, { slow: 1, secs: undefined }), id, c, path.join(dir, id + "_" + c + "_real.mp4"));
            await video(P, Object.assign({}, o, { slow: 4, secs: undefined }), id, c, path.join(dir, id + "_" + c + "_quarter.mp4"));
          }
        }
      }
    }
    const e = await P.b.eval("window.ERR"); if (e) console.log("PAGE ERROR:", e);
  } finally { await P.b.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
