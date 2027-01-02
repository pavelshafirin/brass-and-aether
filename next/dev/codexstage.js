// The Codex under check (each kind in its place in the menu's world, muster.js): the menu (menu_next/a) opened in headless Firefox at each window size, its Codex
// stepped through every unit and building of the two factions, and for each kind what the window really shows of it:
//   vis   the share of the model's silhouette seen (not hidden by anything of the scene, not under the interface)
//   dx dy its middle against the middle of the part of the window the interface leaves open, in that part's width and
//         height
//   fill  its height in that part's height, wide its width in that part's width; the larger of the two (its limiting
//         side, lim) is what the framing aims at: 0.7 for a unit, 0.8 for a building, less for a wide kind in a narrow part
//   sep   how plainly it stands out: along its outline, its edge pixels against the scene's a few pixels further out,
//         the mean difference in lightness and colour (0 the same, 1 black on white)
//   lum   how bright it is where seen (0..255), for the eye: not part of the verdict
//   ov    the share of its box (in every pose measured, its action's too) under the interface: the menu column, the
//         list's panel or the card in it (the card is inside the panel, so the panel's box bounds the card at any length
//         of text, folded or not); any overlap fails
// Each measured five times over two seconds (the subject sways, flaps, bobs): vis the worst, the rest the mean of the
// measures taken in its rest pose (its action, a lunge or a dive, only has to stay in the picture), and stray the
// furthest its middle went from the open part's middle.
// PASS: vis >= 0.95, |dx| and |dy| <= 0.10, lim >= 0.55, fill <= 0.82, wide <= 0.92, sep >= 0.10 and ov 0. Measured in the page (muster.js measure(): the scene
// drawn whole and again without the subject, and the subject alone). Writes a contact sheet per faction and size
// (every kind's window, with its open part outlined and its verdict) and prints PASS / FAIL per kind.
//   node dev/codexstage.js [--base http://127.0.0.1:8367/] [--port 9590] [--sizes 1024x640,1366x768,1920x1080,2560x1440]
//        [--kinds all|id,id] [--hour dusk|day|night|day,dusk,night] [--out dir] [--q high] [--thumb 400]
//   --orbit: instead, for each kind turn the view round it (muster.js orbit.set) to 12 bearings at two heights of the
//        eye (its first, and about 46 degrees) and print the worst over the turn: vis, |dx| |dy|, sep and ov, and the
//        range of fill; the contact sheet shows each kind at its worst bearing
//   --arcs: instead, for each kind turn the view through the whole circle (24 bearings, the eye at its lowest and at its
//        highest) with the arcs off, and print each kind's arc for layout.js ANCHORS: the run of bearings round its first
//        one where at least 0.9 of it is seen from both eyes (written to <out>/arcs.json); how far off the middle it
//        stood is printed beside (that is the framing's to answer, not the scenery's: --orbit checks it)
//        (--orbit then turns each kind through its arc only)
//   --idle: instead, for each unit kind step the clip it is shown with (its idle, or the one muster.js SHOW_CLIP names)
//        through its whole cycle (--steps, 24) and its action's too if the Codex plays one, holding each pose
//        (muster.js hold), and print per kind the range of lim, the worst centre and vis over the cycle, and the stretches
//        of the cycle where it shrinks under the framing's floor (lim under 0.9 of its median or under LIM.lo), leaves the
//        middle (|dx| or |dy| over 0.10), is hidden (vis under 0.95) or grows out of the open part (fill over 0.82, wide
//        over 0.92); a stretch the Codex skips (muster.js IDLE_SKIP) is marked and not counted (written to <out>/idle.json)
//   --search: instead, for each kind try a fan of camera bearings (muster.js search) and print the best as az, el
//        entries for muster.js (also written to <out>/views.json)
// Exit code 1 if any kind fails. Needs a web server at the repository root (python3 -m http.server).
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "ffx.js"));
// (after the view is turned, wait for the menu's own clock, not the wall's: what comes between fades out over a quarter
// of a second of it, and on a busy machine a frame took 200 ms, so 450 ms of the wall's could be two frames and a
// half-faded tree)
const settle = async (b, s = 0.7) => { const t0 = await b.eval("FILM.now()"), w0 = Date.now(); await b.wait(300); while (Date.now() - w0 < 8000 && (await b.eval("FILM.now()")) - t0 < s) await b.wait(150); };
const avg = (a, k) => a.reduce((t, x) => t + x[k], 0) / a.length;
// (the middle value of a measure: a kind whose idle holds an odd pose for a moment, the Thornspear lowering its spear
// across its body for an eighth of the cycle, read 0.38 there and 0.68 at every other moment, and a mean over five
// samples passed or failed by how many of them fell in that moment)
const med = (a, k) => { const v = a.map((x) => x[k]).sort((p, q) => p - q), n = v.length; return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2; };
// the interface's boxes in the window, in fractions of it (those shown)
const UI_JS = `(() => { const W = innerWidth, H = innerHeight, r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect();
  return b.width > 4 && b.height > 4 && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' ? [b.left / W, b.top / H, b.right / W, b.bottom / H] : null; };
  return { rail: r('.rail'), panel: r('.panel.codex'), card: r('.codexcard') }; })()`;
// how much of box a is under box b, as a share of a's area (1 px of slack in a window W x H)
const under = (a, b, W, H) => { if (!a || !b) return 0; const ix = Math.min(a[2], b[2]) - Math.max(a[0], b[0]) - 1 / W, iy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]) - 1 / H;
  return ix > 0 && iy > 0 ? ix * iy / Math.max(1e-6, (a[2] - a[0]) * (a[3] - a[1])) : 0; };
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), SIZES = arg("sizes", "1024x640,1366x768,1920x1080,2560x1440").split(",");
const HOURS = arg("hour", "dusk").split(","), OUT = arg("out", path.join(require("os").tmpdir(), "codexstage")), Q = arg("q", ""), THUMB = +arg("thumb", 400);
// (turning, what is seen is held to the arcs' measure, 0.9: a bearing seen less is outside the kind's arc)
const ORB_VIS = 0.9;
const LIM = { vis: 0.95, c: 0.10, lo: 0.55, hi: 0.82, wide: 0.92, sep: 0.10 };
const IDLE = process.argv.includes("--idle"), STEPS = +arg("steps", 24), idles = {};
const SEARCH = process.argv.includes("--search"), ORBIT = process.argv.includes("--orbit"), ARCS = process.argv.includes("--arcs"), views = {}, arcs = {};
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
      for (const HOUR of HOURS) {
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
          // (framed the second time too, a second after the first (muster.js show: settled): on a busy machine the camera
          // had stood still for a moment on the first fit, made before the kind was drawn as it will be, and the Roc was
          // measured on it, a seventh too close, its wings under both panels, in one run of three)
          let m = null, last = null, still = 0; const t1 = Date.now();
          while (Date.now() - t1 < 60000) {
            await b.wait(300);
            const s = await b.eval(`(() => { const h = MUSTER.homes['${k}'], p = STAGE.camera.position; return { ok: MUSTER.ready('${k}') && !!h.fitted && (!!h.settled || !!h.view || performance.now() - (h.fitT || 0) > 2500), p: [p.x, p.y, p.z] }; })()`);
            if (s.ok && last && Math.hypot(s.p[0] - last[0], s.p[1] - last[1], s.p[2] - last[2]) < 0.002) still++; else still = 0;
            last = s.p; if (still >= 3) break;
          }
          if (SEARCH) {
            const r = await b.eval(`MUSTER.search('${k}', FILM.now())`);
            if (!r || !r.length) { console.log(`${k}: no search result`); continue; }
            views[k] = [r[0].az, r[0].el];
            console.log(`${size} ${fac} ${k}: best ${JSON.stringify(r[0])} | ${r.slice(1, 4).map((x) => JSON.stringify(x)).join(" ")}`);
            await b.eval(`UI.codexOpen('${k}')`); await b.wait(400);
            continue;
          }
          if (ARCS) {
            const N = 24, ok = [], rows = []; let cmax = 0;
            await b.eval(`MUSTER.orbit.unbound(true)`);
            for (let ai = 0; ai < N; ai++) {
              const daz = (ai <= N / 2 ? ai : ai - N) * Math.PI * 2 / N; let pass = true; const r = [];
              for (const pi of [0, 1]) {
                await b.eval(`MUSTER.orbit.set(${daz}, ${pi ? "1.0 - MUSTER.bearingOf('" + k + "').el" : -0.1})`); await settle(b);
                const x = await b.eval(`MUSTER.measure(STAGE.camera, FILM.now())`);
                const good = !x.err && x.vis >= 0.9; pass = pass && good; r.push(x.err ? "err" : x.vis.toFixed(2)); if (!x.err) cmax = Math.max(cmax, Math.abs(x.dx), Math.abs(x.dy));
              }
              ok[ai] = pass; rows.push(r.join("/"));
            }
            await b.eval(`MUSTER.orbit.set(0, 0)`); await b.eval(`MUSTER.orbit.free()`); await b.eval(`MUSTER.orbit.unbound(false)`);
            // (the run round the first bearing: out both ways until a bearing fails)
            let hi = 0, lo = 0; const step = Math.PI * 2 / N;
            if (ok.every(Boolean)) arcs[k] = null;
            else { if (ok[0]) { while (hi < N && ok[(hi + 1) % N]) hi++; while (lo < N && ok[(N - lo - 1) % N]) lo++; } arcs[k] = [+(-lo * step).toFixed(3), +(hi * step).toFixed(3)]; }
            console.log(`${size} ${HOUR} ${fac} ${k}: ${arcs[k] ? "arc " + Math.round(-lo * 15) + " to " + Math.round(hi * 15) + " deg (" + Math.round((hi + lo) * 15) + ")" : "full circle"} | off the middle at most ${cmax.toFixed(2)} | vis low/high by 15 deg: ${rows.join(" ")}`);
            continue;
          }
          if (IDLE) {
            const info = await b.eval(`(() => { const h = MUSTER.homes['${k}']; return h && h.inst ? { building: !!h.building, air: !!h.air, clip: h.clip0, skip: (MUSTER.idleSkip || {})['${k}'] || null, act: MUSTER.actOf ? MUSTER.actOf('${k}') : null } : null; })()`);
            if (!info || info.building) continue;
            const clips = [[info.clip, "rest"]].concat(info.act ? [[info.act, "act"]] : []), out = { clip: info.clip, act: info.act, skip: info.skip, rows: [] };
            for (const [clip, role] of clips) for (let si = 0; si < STEPS; si++) {
              const ph = si / STEPS; await b.eval(`MUSTER.homes['${k}'].hold = ['${clip}', ${ph}], 1`); await b.wait(160);
              const x = await b.eval(`MUSTER.measure(STAGE.camera, FILM.now())`); if (x.err) { out.rows.push({ role, ph, err: x.err }); continue; }
              const skip = role === "rest" && info.skip && ph >= info.skip[0] && ph <= info.skip[1];
              out.rows.push({ role, ph, skip, vis: +x.vis.toFixed(3), dx: +x.dx.toFixed(3), dy: +x.dy.toFixed(3), fill: +x.fill.toFixed(3), wide: +x.wide.toFixed(3), lim: +Math.max(x.fill, x.wide).toFixed(3) });
            }
            await b.eval(`MUSTER.homes['${k}'].hold = null, 1`);
            const R = out.rows.filter((r) => !r.err && r.role === "rest" && !r.skip), A = out.rows.filter((r) => !r.err && r.role === "act");
            const medLim = med(R, "lim"), bad = (r) => [r.lim < Math.min(LIM.lo, medLim * 0.9) || r.lim < medLim * 0.9 ? "small" : "", Math.max(Math.abs(r.dx), Math.abs(r.dy)) > LIM.c ? "off" : "", r.vis < LIM.vis ? "hid" : "", r.fill > LIM.hi || r.wide > LIM.wide ? "big" : ""].filter(Boolean);
            // (the stretches: runs of steps that fail, by phase)
            const runs = []; for (const r of R) { const w = bad(r); if (w.length) { const last = runs[runs.length - 1]; if (last && Math.abs(last.to + 1 / STEPS - r.ph) < 1e-6) { last.to = r.ph; w.forEach((q) => last.why.add(q)); } else runs.push({ from: r.ph, to: r.ph, why: new Set(w) }); } }
            const actOut = A.filter((r) => r.vis < 0.9 || r.fill > 0.95 || r.wide > 1).length;
            out.medLim = medLim; out.runs = runs.map((r) => ({ from: r.from, to: r.to, why: [...r.why] })); out.actOut = actOut; idles[k] = out;
            const mn = (a, f) => Math.min(...a.map(f)), mx = (a, f) => Math.max(...a.map(f));
            const ok = !runs.length; if (!ok) fails++;
            console.log(`${size} ${HOUR} ${fac} ${ok ? "PASS" : "FAIL"} ${k} (${info.clip}${info.skip ? ", skips " + info.skip.join("-") : ""}${info.act ? ", act " + info.act : ""}): lim ${mn(R, (r) => r.lim).toFixed(2)}-${mx(R, (r) => r.lim).toFixed(2)} (median ${medLim.toFixed(2)}) centre ${mx(R, (r) => Math.max(Math.abs(r.dx), Math.abs(r.dy))).toFixed(3)} vis ${mn(R, (r) => r.vis).toFixed(3)}` +
              (runs.length ? ` | stretches: ${out.runs.map((r) => `${r.from.toFixed(2)}-${(r.to + 1 / STEPS).toFixed(2)} ${r.why.join("+")}`).join(", ")}` : "") + (A.length ? ` | act: lim ${mn(A, (r) => r.lim).toFixed(2)}-${mx(A, (r) => r.lim).toFixed(2)}, out of the picture at ${actOut} of ${A.length}` : ""));
            if (arg("detail")) console.log(`    lim ${R.map((r) => (r.lim * 100).toFixed(0)).join(" ")} | dy ${R.map((r) => (r.dy * 100).toFixed(0)).join(" ")}`);
            continue;
          }
          if (ORBIT) {
            let w = null; const rows = [];
            // (through the kind's arc only, if it has one: ends included)
            const arc = await b.eval(`MUSTER.orbit.arcOf('${k}')`);
            for (const pi of [0, 1]) for (let ai = 0; ai < 12; ai++) {
              const daz = arc ? arc[0] + (arc[1] - arc[0]) * ai / 11 : ai * Math.PI * 2 / 12;
              await b.eval(`MUSTER.orbit.set(${daz}, ${pi ? "Math.max(0, 0.8 - (MUSTER.bearingOf('" + k + "').el))" : 0})`); await settle(b);
              const x = await b.eval(`MUSTER.measure(STAGE.camera, FILM.now())`); if (x.err) { rows.push({ ai, pi, err: x.err }); continue; }
              const ub = await b.eval(UI_JS); x.ov = Math.max(under(x.box, ub.rail, W, Hh), under(x.box, ub.panel, W, Hh), under(x.box, ub.card, W, Hh));
              x.ai = ai; x.pi = pi; rows.push(x);
              const bad = (x.vis < ORB_VIS) + (Math.max(Math.abs(x.dx), Math.abs(x.dy)) > LIM.c) + (x.sep < LIM.sep) + (x.ov > 0);
              const sc = bad * 10 + (1 - x.vis) * 5 + Math.max(0, LIM.sep - x.sep) * 5; if (!w || sc > w.sc) { w = x; w.sc = sc; await b.shot(path.join(OUT, "worst.png")); }
            }
            await b.eval(`MUSTER.orbit.set(0, 0)`); await b.eval(`MUSTER.orbit.free()`);
            const R = rows.filter((x) => !x.err), mn = (f) => Math.min(...R.map(f)), mx = (f) => Math.max(...R.map(f));
            const r = R.length ? { vis: mn((x) => x.vis), c: mx((x) => Math.max(Math.abs(x.dx), Math.abs(x.dy))), sep: mn((x) => x.sep), ov: mx((x) => x.ov), f0: mn((x) => Math.max(x.fill, x.wide)), f1: mx((x) => Math.max(x.fill, x.wide)),
              nv: R.filter((x) => x.vis < ORB_VIS).length, ns: R.filter((x) => x.sep < LIM.sep).length } : null;
            const ok = r && rows.length === R.length && r.vis >= ORB_VIS && r.c <= LIM.c && r.sep >= LIM.sep && r.ov === 0;
            if (!ok) fails++;
            const line = r ? `${k}: orbit of ${R.length}: worst vis ${r.vis.toFixed(3)} (${r.nv} under) centre ${r.c.toFixed(3)} sep ${r.sep.toFixed(3)} (${r.ns} under) ov ${r.ov.toFixed(3)} lim ${r.f0.toFixed(2)}-${r.f1.toFixed(2)}; worst at ${Math.round((arc ? arc[0] + (arc[1] - arc[0]) * w.ai / 11 : w.ai * Math.PI / 6) * 180 / Math.PI)} deg${w.pi ? " high" : ""}` : `${k}: no measures`;
            console.log(`${size} ${HOUR} ${fac} ${ok ? "PASS" : "FAIL"} ${line}`); all.push({ size, hour: HOUR, fac, k, ok, orbit: r, rows: rows.map((x) => ({ ai: x.ai, pi: x.pi, vis: x.vis, sep: x.sep, dx: x.dx, dy: x.dy, ov: x.ov })) });
            if (arg("detail")) for (const pi of [0, 1]) console.log(`    ${pi ? "high" : "low "} vis ${rows.filter((x) => x.pi === pi).map((x) => (x.vis * 100).toFixed(0)).join(" ")} | sep ${rows.filter((x) => x.pi === pi).map((x) => (x.sep * 100).toFixed(0)).join(" ")}`);
            if (w) { const url = "data:image/png;base64," + fs.readFileSync(path.join(OUT, "worst.png")).toString("base64");
              await b.eval(`SHEET.add(${JSON.stringify(url)}, ${i}, ${cols}, ${THUMB}, ${th}, ${JSON.stringify(`${k} ${ok ? "PASS" : "FAIL"} worst ${Math.round((arc ? arc[0] + (arc[1] - arc[0]) * w.ai / 11 : w.ai * Math.PI / 6) * 180 / Math.PI)}${w.pi ? "h" : ""}: vis ${w.vis.toFixed(2)} sep ${w.sep.toFixed(2)} dx ${w.dx.toFixed(2)} dy ${w.dy.toFixed(2)}`)}, ${ok}, ${JSON.stringify(w.free || null)}, ${JSON.stringify(w.box || null)})`); }
            continue;
          }
          // (five measures half a second apart, over the subject's sway, wingbeat or bob: what is seen is the worst of them, the
          // middle and the fill their middle value (med, above), the furthest the middle strays printed beside)
          const ms = [];
          for (let j = 0; j < 5; j++) { if (j) await b.wait(500); ms.push(await b.eval(`MUSTER.measure(STAGE.camera, FILM.now())`)); }
          const ub = await b.eval(UI_JS), ov = Math.max(0, ...ms.filter((x) => x.box).map((x) => Math.max(under(x.box, ub.rail, W, Hh), under(x.box, ub.panel, W, Hh), under(x.box, ub.card, W, Hh))));
          const rest = ms.filter((x) => !x.act).length ? ms.filter((x) => !x.act) : ms;
          m = ms.find((x) => x.err) || Object.assign({}, ms[0], { vis: Math.min(...ms.map((x) => x.vis)), lum: avg(ms, "lum"), dx: med(rest, "dx"), dy: med(rest, "dy"), fill: med(rest, "fill"), wide: med(rest, "wide"),
            stray: Math.max(...rest.map((x) => Math.hypot(x.dx, x.dy))), acts: ms.length - rest.length, sep: avg(ms, "sep"), ov, card: ub.card });
          if (!m.err) m.lim = Math.max(m.fill, m.wide);
          // (a kind whose anchor asks for a smaller fill, the Aerostat's wide view with the scene under it, is held to that
          // instead: at least four fifths of it)
          const want = await b.eval(`((MUSTER.homes['${k}'] || {}).anchor || {}).fill || 0`), lo = want ? Math.min(LIM.lo, want * 0.8) : LIM.lo;
          const ok = !m.err && m.vis >= LIM.vis && Math.abs(m.dx) <= LIM.c && Math.abs(m.dy) <= LIM.c && m.lim >= lo && m.fill <= LIM.hi && m.wide <= LIM.wide && m.sep >= LIM.sep && m.ov === 0;
          if (!ok) fails++;
          const line = m.err ? `${k}: ${m.err}` : `${k}: vis ${m.vis.toFixed(3)} dx ${m.dx.toFixed(3)} dy ${m.dy.toFixed(3)} fill ${m.fill.toFixed(2)} wide ${m.wide.toFixed(2)} lim ${m.lim.toFixed(2)} sep ${m.sep.toFixed(3)} ov ${m.ov.toFixed(3)} lum ${m.lum.toFixed(0)} stray ${m.stray.toFixed(2)}${m.acts ? " acts " + m.acts : ""}`;
          console.log(`${size} ${HOUR} ${fac} ${ok ? "PASS" : "FAIL"} ${line}`); all.push({ size, hour: HOUR, fac, k, ok, m });
          const shot = path.join(OUT, `${size}-${HOUR}-${k}.png`); await b.shot(shot);
          const url = "data:image/png;base64," + fs.readFileSync(shot).toString("base64");
          await b.eval(`SHEET.add(${JSON.stringify(url)}, ${i}, ${cols}, ${THUMB}, ${th}, ${JSON.stringify(`${k}  ${ok ? "PASS" : "FAIL"}  ` + (m.err ? m.err : `vis ${m.vis.toFixed(2)} sep ${m.sep.toFixed(2)} fill ${m.fill.toFixed(2)} dx ${m.dx.toFixed(2)} dy ${m.dy.toFixed(2)}`))}, ${ok}, ${JSON.stringify(m.free || null)}, ${JSON.stringify(m.box || null)})`);
          if (!arg("keep")) fs.unlinkSync(shot);
        }
        if (SEARCH || ARCS || IDLE) continue;
        const png = await b.eval(`SHEET.png()`); const f = path.join(OUT, `sheet-${fac}-${size}-${HOUR}${ORBIT ? "-orbit" : ""}.png`); fs.writeFileSync(f, Buffer.from(png, "base64")); console.log("wrote " + f);
      }
      }
      const err = await b.eval("window.ERR"); if (err) { console.log(size, "page error:", err); fails++; }
    } finally { await b.close(); }
  }
  if (IDLE) { fs.writeFileSync(path.join(OUT, "idle.json"), JSON.stringify(idles, null, 1)); console.log(`${Object.values(idles).filter((q) => !q.runs.length).length} of ${Object.keys(idles).length} whole through their cycle`); process.exitCode = fails ? 1 : 0; return; }
  if (ARCS) { fs.writeFileSync(path.join(OUT, "arcs.json"), JSON.stringify(arcs)); console.log(JSON.stringify(arcs)); return; }
  if (SEARCH) { fs.writeFileSync(path.join(OUT, "views.json"), JSON.stringify(views)); console.log("const VIEWS = {\n" + Object.entries(views).map(([k, v]) => `  ${k}: [${v[0]}, ${v[1]}],`).join("\n") + "\n};"); return; }
  fs.writeFileSync(path.join(OUT, `results-${HOURS.join("-")}.json`), JSON.stringify(all, null, 1));
  console.log(`${all.filter((r) => r.ok).length} of ${all.length} PASS` + (fails ? `, ${fails} failures` : ""));
  process.exitCode = fails ? 1 : 0;
})();
