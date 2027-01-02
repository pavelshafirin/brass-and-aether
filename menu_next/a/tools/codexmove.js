// The Codex's camera between kinds, traced frame by frame in one headless Firefox (dev/ffx.js): a kind picked, then
// every frame its time since the pick (the page's own clock, and the wall clock), the camera's distance to the kind's
// middle, the kind's scale on the screen (its size over the distance and the lens), how far the camera still has to go
// to where it ends, the journey's progress (cams.progress), and whether the kind is drawn yet. Per pick it prints: the
// reversals of the distance or of the size larger than 2% of the final one (owner's note 193: "it zooms back and forth
// before settling the view"; must be 0), the largest overshoot past the final distance, the time until the view is
// within 2% of where it stays and stays there, the time until the kind is first drawn, and how many journeys the
// pick started (cams.go), and the late creep: how far the camera strays from where it stays once settled (from 1.5 s after
// the pick at the earliest). The distance is the camera's own place (cams.cur.p), not the view's with the slow breath
// cams.js adds (--view 1 for that). The final view is the one at the end of the pick's window (--secs of the wall clock; the page's own
// clock runs slower when frames take over a tenth of a second, main.js loop).
//   node menu_next/a/tools/codexmove.js [--base http://127.0.0.1:8540/] [--port 9670] [--sizes 2560x1440,1366x768]
//        [--cases first,repeat,side,step,all,drag,glitch,open] [--kinds a,b (with all)] [--hour day] [--secs 7] [--draw 0|1]
//        [--json out.json] [--rows dir] [--view 0|1] [--hitch 80] [--why 1] [--preload wait] [--q nopre (more of the page's address)]
// --draw 0 (the default): the page's loop stepped by the tool at up to 60 frames a second of the wall clock with the
// scene's picture not drawn (STAGE.render left out; the Codex's own measuring draws still happen), so the camera moves
// as on a machine that keeps up, whatever the headless browser's graphics card can draw at 2560 x 1440 (four to eight
// frames a second here, shared); models still load in real time. --draw 1: the page's own loop, drawing.
// Cases: first: first visits (Rifleman, Steam Walker, Ironclad, Town Hall, Roc on the other side, Briar Archer, Elder
// Dragon, Aerostat); repeat: the same again; step: six kinds 150 ms apart (only the last is judged); all: every kind of
// both sides on a first visit (a fresh page per size); side: Concord to Court and back on kinds seen before; glitch: the
// first pick after opening the Codex, a pick during a far move's dim, a pick while the view is turned by hand, the window
// resized during a move (each judged from its last event on; pop: the largest step of the camera in a frame).
// all: each kind says whether it was readied ahead when picked (warm), only loaded, or cold; --preload wait: every kind readied
// before the first pick (main.js preload). --why 1: per pick what its longest gap and its longest frame were spent on
// (programs, texture uploads and mipmaps with their megabytes, buffer uploads, waits, renders, the rigs' steps) and the
// kind's own making on the page (kd: rig.js kindFromData's times; slow: window.SLOW since the pick).
// open: (alone, --cases open: its first opening in the page) the Codex opened from the home page, then the Court's tab and the Concord's (each moment judged as a pick).
// drag: the Steam Walker and the Briar Archer picked, then turned by hand for four seconds and let go: the frames meanwhile.
// --motion reduced: every move a cut.
// Each pick's frames from the pick to a second after it settled (with --draw 0): the longest wall time between two frames
// (hitch), the longest a frame's own work took and what it spent reading back the Codex's outline renders, in
// muster.frame and in muster.orbitStop; a line "frames:" sums them up beside the page's ordinary frame at rest. Exit code 3
// if the 90th percentile of the picks' worst frames of their own work is over --hitch ms (80; see the summary's note).
"use strict";
const path = require("path"), fs = require("fs");
const { launch } = require(path.join(__dirname, "..", "..", "..", "dev", "ffx.js"));
const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) { o[a[i].slice(2)] = a[i + 1]; i++; }
const BASE = o.base || "http://127.0.0.1:8540/", sizes = (o.sizes || "2560x1440,1366x768").split(",").map((s) => s.split("x").map(Number));
const DRAW = o.draw === "1", cases = (o.cases || "first,repeat,side,step").split(","), SECS = +(o.secs || 7), HOUR = o.hour || "day";
const FIRST = ["rifleman", "walker", "ironclad", "hall", "roc", "archer", "dragon", "balloon"];

// (run in the page once: the tracer, a wrap round cams.update and cams.go, and a pick that clicks the kind's row, or
// opens its tab first when it is not in the list on show)
const HOOK = `(() => { if (window.TR) return 1;
  // (still: the idle sway held off, orbit.release each frame keeping its idle time at 0, so the final view is one view;
  // the sway turns the camera round the kind after a second and a half, and from another bearing it is framed anew)
  const TR = window.TR = { rows: [], on: false, goes: 0, frames: 0, still: true };
  const C = CAMS, up = C.update.bind(C), go = C.go.bind(C), cam = () => C.cur;
  // (the kind's middle: its model's bounding sphere where it stands, or its home before it has loaded; a flyer's at its
  // resting height, not where its bob has it this frame: the camera is judged, not the figure's own motion, and a Roc's
  // bob read as a camera still settling four to six seconds after the pick)
  const mid = (h, id) => { if (!h) return [0, 0, 0]; const K = RIGS.kinds.get('m:' + id);
    if (h.inst && K) { const ds = K.kind.drawScale || 1, y = h.air && h.own ? h.y + (h.lift || 0) : h.inst.y; return [+h.inst.x.toFixed(3), +(y + K.kind.bound.sphere.y * ds).toFixed(3), +h.inst.z.toFixed(3)]; }
    return [+h.x.toFixed(3), +(h.y + 0.5).toFixed(3), +h.z.toFixed(3)]; };
  // (where the kind's middle is on the screen, in the window's width and height: the idle sway turns the camera round it,
  // so this holds still where the camera's place does not)
  const scr = (c, m) => { if (!c) return [0, 0]; const q = c.position.clone().set(m[0], m[1], m[2]).project(c); return [+(q.x * 0.5 + 0.5).toFixed(4), +(0.5 - q.y * 0.5).toFixed(4)]; };
  C.go = (...a) => { if (TR.on) TR.goes++; return go(...a); };
  C.update = (t, dt) => { if (TR.on && TR.still) MUSTER.orbit.release(); const f = up(t, dt); TR.frames++;
    if (TR.on) { const id = String(window.CODEX_SEL || '').replace(/^b:/, ''), h = MUSTER.homes[id], c = window.STAGE ? STAGE.camera : null;
      const p = c ? c.position : cam().p, fov = c ? c.fov : cam().fov;
      TR.rows.push([+(t - TR.t0).toFixed(4), +((performance.now() - TR.w0) / 1000).toFixed(4), id, +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3), +fov.toFixed(3),
        ...mid(h, id), +cam().p.distanceTo(cam().t).toFixed(3),
        +C.progress(t).toFixed(3), h && h.inst && !h.inst.hidden && MUSTER.ready(id) ? 1 : 0, +f.toFixed(3), TR.goes, ...scr(c, mid(h, id)),
        +cam().p.x.toFixed(4), +cam().p.y.toFixed(4), +cam().p.z.toFixed(4)]); }
    return f; };
  // (what each frame cost: the tool's loop times its own call of the page's frame, and inside it the time spent reading
  // back the Codex's outline renders (readRenderTargetPixels: a synchronous wait for the graphics card), in muster.frame
  // and in muster.orbitStop; the wall time between frames less the frame's own is what ran between them, a model
  // unpacked or a kind readied)
  TR.fr = []; TR.c = { rp: 0, rpn: 0, fm: 0, ob: 0 };
  { const R = STAGE.renderer, M = MUSTER, tm = (o, k, c) => { const f = o[k]; if (typeof f !== 'function') return; o[k] = function (...a) { const s = performance.now(); try { return f.apply(this, a); } finally { TR.c[c] += performance.now() - s; if (c === 'rp') TR.c.rpn++; } }; };
    tm(R, 'readRenderTargetPixels', 'rp'); tm(M, 'frame', 'fm'); tm(M, 'orbitStop', 'ob'); }
  TR.step = (dt) => { const s = performance.now(); TR.c = { rp: 0, rpn: 0, fm: 0, ob: 0 }; FILM.frame(dt); const e = performance.now();
    if (TR.on) TR.fr.push([+((s - TR.w0) / 1000).toFixed(4), +(e - s).toFixed(1), TR.c.rpn, +TR.c.rp.toFixed(1), +TR.c.fm.toFixed(1), +TR.c.ob.toFixed(1), TR.nprog ? TR.nprog() : 0]);
    else { TR.rest = TR.rest || []; TR.rest.push(+(e - s).toFixed(1)); if (TR.rest.length > 600) TR.rest.shift(); } };
  TR.pick2 = (id) => { const el = document.querySelector('[data-' + (DATA_B(id) ? 'b' : 'u') + '="' + id + '"]'); if (el && el.offsetParent) el.click(); else UI.codexOpen(id); return 1; };
  TR.pick = (id) => { const b = DATA_B(id), el = document.querySelector('[data-' + (b ? 'b' : 'u') + '="' + id + '"]');
    TR.rows = []; TR.fr = []; if (TR.ev) TR.ev = []; TR.goes = 0; TR.t0 = FILM.now(); TR.w0 = performance.now(); TR.on = true;
    if (el && el.offsetParent) el.click(); else UI.codexOpen(id); return 1; };
  return 1; })()`;

// --why 1: what each frame and each gap between frames was spent on, for the account of a long one: every call to the
// graphics context timed on the page (programs: compile, link and the waits on them; textures: their storage, uploads
// and mipmaps, with bytes; buffers: vertex and index uploads, with bytes; waits: read-backs and other calls that wait for
// the graphics card), every outline or other render (renderer.render), the muster's and the rigs' steps reached from
// outside (ensure, need0, drop0), and the programs the renderer holds (a new one is a program made on the pick). What is
// left of a gap after all of these is the collector, a model's unpacking continued on the page, or the browser itself.
const WHY = `(() => { if (TR.why) return 1; TR.why = true; TR.ev = [];
  const gl = STAGE.renderer.getContext(), R = STAGE.renderer, cat = {
    compileShader: 'prog', linkProgram: 'prog', getProgramParameter: 'prog', getShaderParameter: 'prog', getProgramInfoLog: 'prog', getShaderInfoLog: 'prog',
    texImage2D: 'tex', texImage3D: 'tex', texSubImage2D: 'tex', texSubImage3D: 'tex', texStorage2D: 'tex', texStorage3D: 'tex', generateMipmap: 'mip', compressedTexImage2D: 'tex', compressedTexSubImage2D: 'tex',
    bufferData: 'buf', bufferSubData: 'buf', readPixels: 'wait', getBufferSubData: 'wait', fenceSync: 'wait', getError: 'wait', clientWaitSync: 'wait', finish: 'wait' };
  const bytes = (k, a) => { for (const x of a) if (x && x.byteLength != null) return x.byteLength; return 0; };
  for (const k in cat) { const f = gl[k]; if (typeof f !== 'function') continue; gl[k] = function (...a) { const s = performance.now(); try { return f.apply(gl, a); } finally { if (TR.on) TR.ev.push([+((s - TR.w0) / 1000).toFixed(4), cat[k], +(performance.now() - s).toFixed(2), bytes(k, a), k]); } }; }
  const wrap = (o, k, c) => { const f = o[k]; if (typeof f !== 'function') return; o[k] = function (...a) { const s = performance.now(); try { return f.apply(this, a); } finally { if (TR.on) TR.ev.push([+((s - TR.w0) / 1000).toFixed(4), c, +(performance.now() - s).toFixed(2), 0, String(a[0] && a[0].name != null ? a[0].name : a[0]).slice(0, 24)]); } }; };
  wrap(R, 'render', 'render'); wrap(RIGS, 'need0', 'need0'); wrap(RIGS, 'drop0', 'drop0'); wrap(R, 'compile', 'compile');
  TR.nprog = () => (R.info.programs ? R.info.programs.length : 0);
  return 1; })()`;

// the page's data: buildings by id (the pick needs to know which row attribute)
const PRE = `(window.DATA_B = (id) => { const d = window.MENU_BOOT.DATA; return !!(d.buildings && d.buildings[id] && !(d.units && d.units[id])); }, 1)`;

// The frames of a pick's move and of the second after it (from the pick to a second after it settled, at least two
// seconds): the longest wall time between two frames (hitch), the longest a frame's own work took (work) and what that
// frame spent reading back outline renders (rp: how many, how long), in muster.frame (fit) and in muster.orbitStop (orbit);
// what ran between frames is the rest of a hitch (a model unpacked, a kind readied, the collector).
function hitches(fr, rows, settle) {
  if (!fr || fr.length < 2) return null;
  const at = rows.find((r) => r[0] >= settle), end = Math.max(2, (at ? at[1] : rows[rows.length - 1][1]) + 1);
  const win = fr.filter((f) => f[0] <= end);
  let gap = 0, gi = 0; for (let i = 1; i < win.length; i++) { const g = (win[i][0] - win[i - 1][0]) * 1000; if (g > gap) { gap = g; gi = i - 1; } }
  const w = win.reduce((m, f) => (f[1] > m[1] ? f : m), win[0]);
  return { gT: win[gi][0], wT: w[0], hitch: +gap.toFixed(0), hitchAt: +win[gi][0].toFixed(2), hitchWork: win[gi][1], work: w[1], workAt: +w[0].toFixed(2), rpn: w[2], rp: w[3], fit: w[4], orbit: w[5],
    rpAll: +win.reduce((q, f) => q + f[3], 0).toFixed(0), rpnAll: win.reduce((q, f) => q + f[2], 0) };
}
// (--why: what the window [a, b] of the wall clock, in seconds since the pick, was spent on, by category, in ms; with the
// bytes of the uploads)
function spent(ev, a, b) {
  const o = {}; for (const e of ev || []) if (e[0] >= a && e[0] < b) { o[e[1]] = (o[e[1]] || 0) + e[2]; if (e[3]) o[e[1] + 'MB'] = (o[e[1] + 'MB'] || 0) + e[3] / 1048576; }
  // (outline renders hold the uploads and waits made inside them: they are not counted twice in 'other')
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(1)]));
}
function why(fr, ev, rows, hz) {
  if (!hz || !ev) return null;
  const i = fr.findIndex((f) => f[0] === hz.gT), wi = fr.findIndex((f) => f[0] === hz.wT);
  const mv = rows.find((r) => r[11] >= 1), moveEnd = mv ? mv[1] : null;
  const g = i >= 0 && fr[i + 1] ? { inFrame: spent(ev, fr[i][0], fr[i][0] + fr[i][1] / 1000), between: spent(ev, fr[i][0] + fr[i][1] / 1000, fr[i + 1][0]), betweenMs: +((fr[i + 1][0] - fr[i][0]) * 1000 - fr[i][1]).toFixed(0) } : null;
  const w = wi >= 0 ? spent(ev, fr[wi][0], fr[wi][0] + fr[wi][1] / 1000) : null;
  const progs = fr.length ? fr[fr.length - 1][6] - fr[0][6] : 0;
  return { gap: g, work: w, moveEnd, inMove: moveEnd != null ? hz.gT <= moveEnd : null, workInMove: moveEnd != null ? hz.wT <= moveEnd : null, progs, all: spent(ev, 0, 99) };
}
function analyse(rows, judgeFrom = 0, fr = null, ev = null) {
  // rows: [t, wall, id, px, py, pz, fov, mx, my, mz, aim distance, prog, drawn, fade, goes, screen x, screen y, camera x, y, z]
  const last = rows[rows.length - 1], id = last[2];
  const rs = rows.filter((r) => r[2] === id && r[0] >= judgeFrom);
  // (the kind's middle where it stands at the end: before its model came, only its home was known)
  const mid = () => [last[7], last[8], last[9]];
  // (the camera's own place, cams.cur.p, without the breath cams.js adds to the view: --view 1 judges the view's camera,
  // breath and all)
  const VIEW = o.view === "1", at = (r) => (VIEW || r[17] == null ? [r[3], r[4], r[5]] : [r[17], r[18], r[19]]);
  const dist = (r) => { const m = mid(r), q = at(r); return Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]); };
  const vdist = (r) => { const m = mid(r); return Math.hypot(r[3] - m[0], r[4] - m[1], r[5] - m[2]); };
  const scale = (r) => 1 / (dist(r) * Math.tan(r[6] * Math.PI / 360));
  // (the final view: the mean of the last quarter second, before the idle sway starts at 1.5 s of standing)
  const tail = rs.filter((r) => r[0] >= last[0] - 0.25), D = tail.reduce((s, r) => s + dist(r), 0) / tail.length, S = tail.reduce((s, r) => s + scale(r), 0) / tail.length;
  const P = [0, 1, 2].map((k) => tail.reduce((s, r) => s + r[3 + k], 0) / tail.length);
  // reversals: a change of direction by more than 2% of the final value from the last turning point
  const rev = (vals, fin) => { let n = 0, dir = 0, ext = vals[0]; const thr = 0.02 * fin; for (const v of vals) {
    if (!dir) { if (v - ext > thr) { dir = 1; ext = v; } else if (ext - v > thr) { dir = -1; ext = v; } }
    else if (dir > 0) { if (v > ext) ext = v; else if (ext - v > thr) { n++; dir = -1; ext = v; } }
    else if (v < ext) ext = v; else if (v - ext > thr) { n++; dir = 1; ext = v; } }
    return n; };
  const ds = rs.map(dist), ss = rs.map(scale);
  const inward = ds[0] > D, over = inward ? Math.max(0, (D - Math.min(...ds)) / D) : Math.max(0, (Math.max(...ds) - D) / D);
  // settled: the distance, and the camera's place, within 2% of the final distance from then on
  // (and the kind's middle on the screen within 2% of the window's height of where it ends: the idle sway turns the
  // camera round the kind, so its place is not a measure of settling but this is)
  const X = tail.reduce((s, r) => s + r[15], 0) / tail.length, Y = tail.reduce((s, r) => s + r[16], 0) / tail.length, asp = +(o.aspect || 16 / 9);
  let settle = 0; for (const r of rs) { const e = Math.max(Math.abs(dist(r) / D - 1), Math.hypot((r[15] - X) * asp, r[16] - Y)); if (e > 0.02) settle = r[0]; }
  const drawn = rs.find((r) => r[12]);
  // a pop: the largest step of the camera in one frame, in its distance from the kind then, over the frame's time at 60 a
  // second (a quick move from twenty times as far steps about a tenth of it a frame; a jump is several times that); the
  // dim's cut excepted
  const pop = Math.max(0, ...rs.slice(1).map((r, i) => { const q = rs[i], a = at(r), b = at(q); if (r[13] > 0.5 || q[13] > 0.5) return 0;
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / Math.max(1e-3, dist(q)) / Math.max(1, (r[1] - q[1]) * 60); }));
  // late creep: from half a second after it settled (and no earlier than 1.5 s after the pick) to the end of the window,
  // the furthest the camera's distance strays from the final one; and the view's, breath and all
  const late = rs.filter((r) => r[0] >= Math.max(settle + 0.5, 1.5)), VD = tail.reduce((q, r) => q + vdist(r), 0) / tail.length;
  const creep = late.length ? Math.max(...late.map((r) => Math.abs(dist(r) / D - 1))) : 0, vcreep = late.length ? Math.max(...late.map((r) => Math.abs(vdist(r) / VD - 1))) : 0;
  const dt = rs.slice(1).map((r, i) => r[1] - rs[i][1]).sort((x, y) => x - y);
  return { id, frames: rs.length, fps: dt.length ? +(1 / dt[dt.length >> 1]).toFixed(1) : 0, worstFrame: dt.length ? +(dt[dt.length - 1] * 1000).toFixed(0) : 0,
    revD: rev(ds, D), revS: rev(ss, S), over: +(over * 100).toFixed(1), pop: +(pop * 100).toFixed(1), creep: +(creep * 100).toFixed(2), vcreep: +(vcreep * 100).toFixed(2), settle: +settle.toFixed(2), drawn: drawn ? +drawn[0].toFixed(2) : null, goes: last[14], D: +D.toFixed(3), P: P.map((v) => +v.toFixed(3)),
    hz: hitches(fr, rs, settle), why: null, start: +(ds[0] / D).toFixed(3), wallPerPage: +((last[1] - rs[0][1]) / Math.max(1e-3, last[0] - rs[0][0])).toFixed(2) };
}
const line = (tag, r) => `${tag.padEnd(34)} ${r.id.padEnd(11)} rev ${r.revD}/${r.revS}  over ${String(r.over).padStart(5)}%  settle ${r.settle.toFixed(2).padStart(5)} s  drawn ${r.drawn == null ? '  -  ' : r.drawn.toFixed(2).padStart(5)} s  journeys ${r.goes}  pop ${r.pop}%  creep ${r.creep}% (view ${r.vcreep}%)  start/final ${r.start}  ${r.fps} fps (worst ${r.worstFrame} ms)` +
  (r.hz ? `  hitch ${r.hz.hitch} ms at ${r.hz.hitchAt} s (its work ${r.hz.hitchWork}); work worst ${r.hz.work} ms at ${r.hz.workAt} s (readback ${r.hz.rpn}/${r.hz.rp} ms, fit ${r.hz.fit}, orbit ${r.hz.orbit}); readbacks ${r.hz.rpnAll}/${r.hz.rpAll} ms` : '');

(async () => {
  const out = [], all = cases.includes("all"), rest = [], dragged = [];
  for (const [W, H] of sizes) {
    const b = await launch({ port: +o.port || 9670, width: W, height: H });
    try {
      await b.goto(BASE + "menu_next/a/index.html?time=" + HOUR + "&motion=" + (o.motion || "full") + (o.q ? "&" + o.q : ""));
      let st = null;
      for (let i = 0; i < 2400 && !(st && st.live); i++) { await b.wait(250); st = await b.eval("window.ERR ? { err: window.ERR } : { live: document.body.classList.contains('live') && !!window.CAMS && !!window.FILM }"); if (st.err) break; }
      if (!st || !st.live) { console.log("PAGE ERROR:", st && st.err || "the scene never came up"); process.exitCode = 2; return; }
      await b.eval(PRE); await b.eval(HOOK); if (o.why === '1') await b.eval(WHY);
      // (the tool's own loop: each frame the wall time since the last, at most a tenth of a second as main.js's loop
      // takes it, a frame at most every 1/60 s; the page's picture not drawn)
      if (!DRAW) await b.eval(`(() => { FILM.start(); STAGE.render = () => {}; let last = performance.now();
        const step = () => { const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; TR.step(dt); setTimeout(step, Math.max(0, 1000 / 60 - (performance.now() - n))); };
        step(); return 1; })()`);
      // (the Codex opened on the Steam Walker's neighbour in the list, the Flame Trooper, and left to settle)
      // (not with --cases open alone: that case opens the Codex for the first time itself)
      if (cases.join() !== "open") { await b.eval("(UI.setSide('concord'), UI.codexOpen('flamer'), 1)"); await b.wait(6000); }
      else { await b.eval("(UI.setSide('concord'), 1)"); await b.wait(6000); }
      // (the page's ordinary frame at rest, the Codex open and settled: the last two seconds' own work, median)
      if (!DRAW) { await b.eval("(TR.rest = [], 1)"); await b.wait(2000); const v = JSON.parse(await b.eval("JSON.stringify(TR.rest || [])")).sort((x, y) => x - y); rest.push(v.length ? v[v.length >> 1] : 0); console.log(`${W}x${H} at rest: a frame's own work ${rest[rest.length - 1]} ms (median of ${v.length}), the loop's pace ${(1000 / 60).toFixed(1)} ms`); }
      const pick = async (id, secs = SECS) => { await b.eval(`TR.pick('${id}')`); await b.wait(secs * 1000); await b.eval("(TR.on = false, 1)"); return JSON.parse(await b.eval("JSON.stringify(TR.rows)")); };
      const frames = async () => JSON.parse(await b.eval("JSON.stringify(TR.fr)"));
      const run = async (tag, id) => { const pre = await b.eval(`(() => { const h = MUSTER.homes['${id}']; return h ? (h.warm ? 'warm' : h.inst ? 'loaded' : 'cold') : '-'; })()`); const rows = await pick(id), fr0 = await frames(); const r = analyse(rows, 0, fr0); if (o.why === '1') { const ev = JSON.parse(await b.eval('JSON.stringify(TR.ev || [])')); r.why = why(fr0, ev, rows, r.hz);
          // (and the kind's own making on the page: kindFromData's time (page) and the layers it registered there (reg), and
          // every piece of the rigs' work over 30 ms since the pick, window.SLOW)
          if (r.why) Object.assign(r.why, JSON.parse(await b.eval(`JSON.stringify({ kd: ((RIGS.kinds.get('m:${id}') || {}).kind || {}).timing || null, slow: (window.SLOW || []).filter((q) => q[1] >= TR.w0).map((q) => [q[0], +((q[1] - TR.w0) / 1000).toFixed(2), q[2]]) })`))); } r.tag = tag; r.pre = pre; r.size = W + "x" + H; out.push(r); console.log(line(`${W}x${H} ${tag} (${pre})`, r)); if (r.why) console.log('  why ' + JSON.stringify(r.why)); if (o.rows) fs.writeFileSync(path.join(o.rows, `${W}x${H}-${tag.replace(/\W+/g, '_')}-${id}.json`), JSON.stringify(rows)); return r; };
      if (all) {
        // (every kind of the two sides but those the vale itself draws, life.js: whether it had been readied ahead by the
        // time it was picked (main.js preload) is printed with each, ready)
        const ids = JSON.parse(await b.eval("JSON.stringify(Object.keys(MUSTER.homes).filter((k) => { const d = MENU_BOOT.DATA.units[k] || MENU_BOOT.DATA.buildings[k]; return d && (d.faction === 'concord' || d.faction === 'court') && !MUSTER.homes[k].live; }))"));
        // (--preload wait: every kind readied before the first pick, at most three minutes)
        if (o.preload === "wait") { const t = Date.now(); let p = null; while (Date.now() - t < 180000) { p = await b.eval("window.PRELOAD ? [PRELOAD.done, PRELOAD.of, Math.round(PRELOAD.ms)] : null"); if (!p || (p[1] && p[0] >= p[1])) break; await b.wait(1000); }
          console.log(`preload: ${p ? p[0] + ' of ' + p[1] + ' kinds readied in ' + p[2] + ' ms of steps, ' + ((Date.now() - t) / 1000).toFixed(0) + ' s waited' : 'none on this build'}`); }
        for (const id of ids) if (!o.kinds || o.kinds.split(",").includes(id)) await run("all first", id);
      } else {
        if (cases.includes("first")) for (const id of FIRST) await run("first", id);
        if (cases.includes("repeat")) for (const id of FIRST) await run("repeat", id);
        if (cases.includes("side")) for (const id of ["rifleman", "archer", "hall", "roc", "walker"]) await run("side (seen)", id);
        // what else the owner could call glitchy (owner's note 193): the first pick after opening the Codex from the home
        // page; a pick during the dim of a far move; a pick while the view is being turned by hand (held, then let go);
        // the window made narrower in the middle of a move (the open part and the card change shape)
        if (cases.includes("glitch")) {
          await b.eval("(UI.go('home'), 1)"); await b.wait(3000); await b.eval("(UI.go('codex'), 1)"); await b.wait(1500);
          await run("open, first pick", "spider");
          await b.eval("(UI.setSide('concord'), 1)"); await b.eval(`(TR.pick('dreadnought'), setTimeout(() => TR.pick2('behemoth'), 90), 1)`); await b.wait(SECS * 1000 + 100); await b.eval("(TR.on = false, 1)");
          { const rows = JSON.parse(await b.eval("JSON.stringify(TR.rows)")), r = analyse(rows, 0.09); r.tag = "pick in a dim"; r.size = W + "x" + H; out.push(r); console.log(line(`${W}x${H} pick in a dim (last)`, r)); }
          await b.eval("(TR.still = false, MUSTER.orbit.grab(), MUSTER.orbit.drag(0.05, 0, 0.1), 1)"); await b.wait(150);
          await b.eval(`(TR.pick('wolf'), [1, 2, 3, 4].forEach((i) => setTimeout(() => MUSTER.orbit.drag(0.03, 0, 0.05), 50 * i)), setTimeout(() => { MUSTER.orbit.release(); MUSTER.orbit.reset(); TR.still = true; }, 300), 1)`);
          await b.wait(SECS * 1000); await b.eval("(TR.on = false, 1)");
          { const rows = JSON.parse(await b.eval("JSON.stringify(TR.rows)")), r = analyse(rows, 0.3); r.tag = "pick while turning"; r.size = W + "x" + H; out.push(r); console.log(line(`${W}x${H} pick while turning (from let go)`, r)); }
          await b.eval("(TR.pick('oracle'), 1)"); await b.wait(250); await b.viewport(Math.round(W * 0.8), H); await b.wait(SECS * 1000); await b.eval("(TR.on = false, 1)");
          { const rows = JSON.parse(await b.eval("JSON.stringify(TR.rows)")), r = analyse(rows, 0.25); r.tag = "resized in a move"; r.size = W + "x" + H; out.push(r); console.log(line(`${W}x${H} resized in a move (from resize)`, r)); }
          await b.viewport(W, H); await b.wait(1500);
        }
        // drag: the view turned by hand round a kind seen a moment ago, four seconds of dragging at a steady pace (a turn
        // and a quarter) and two after it is let go: the frames while the orbit's fits round the kind are made
        if (cases.includes("drag")) for (const id of ["walker", "archer"]) {
          await run("drag: first", id);
          await b.eval("(TR.still = false, TR.fr = [], TR.w0 = performance.now(), TR.on = true, MUSTER.orbit.grab(), TR.dragT = setInterval(() => MUSTER.orbit.drag(-0.012, 0.0015, 0.033), 33), setTimeout(() => { clearInterval(TR.dragT); MUSTER.orbit.release(); }, 4000), 1)");
          await b.wait(6000); await b.eval("(TR.on = false, TR.still = true, MUSTER.orbit.reset(), 1)");
          const fr = await frames(), gaps = fr.slice(1).map((f, i) => (f[0] - fr[i][0]) * 1000).sort((x, y) => x - y), work = fr.map((f) => f[1]).sort((x, y) => x - y);
          const r = { id, tag: "drag", size: W + "x" + H, drag: { frames: fr.length, gapMed: +gaps[gaps.length >> 1].toFixed(0), gap90: +gaps[Math.floor(gaps.length * 0.9)].toFixed(0), gapMax: +gaps[gaps.length - 1].toFixed(0), workMax: work[work.length - 1], readbacks: fr.reduce((q, f) => q + f[2], 0) } };
          dragged.push(r); console.log(`${W}x${H} drag ${id.padEnd(11)} ${r.drag.frames} frames, between frames median ${r.drag.gapMed} ms, 90th ${r.drag.gap90}, worst ${r.drag.gapMax}; a frame's own work worst ${r.drag.workMax} ms; waited read-backs ${r.drag.readbacks}`);
          await b.wait(1500);
        }
        // open: the Codex opened from the home page (its first opening in the page), then its side's tab switched to the
        // Court's and back to the Concord's: each moment's frames as a pick's (the Codex's tab opens on a kind of its own)
        if (cases.includes("open")) {
          const moment = async (tag, js) => { await b.eval(`(TR.rows = [], TR.fr = [], TR.ev && (TR.ev = []), TR.goes = 0, TR.t0 = FILM.now(), TR.w0 = performance.now(), TR.on = true, ${js}, 1)`);
            await b.wait(SECS * 1000); await b.eval("(TR.on = false, 1)"); const rows = JSON.parse(await b.eval("JSON.stringify(TR.rows)")), fr0 = await frames();
            if (!rows.length) { console.log(`${W}x${H} ${tag}: no frames traced`); return; }
            const r = analyse(rows, 0, fr0); r.tag = tag; r.size = W + "x" + H; out.push(r); console.log(line(`${W}x${H} ${tag}`, r));
            if (o.why === '1') { const ev = JSON.parse(await b.eval('JSON.stringify(TR.ev || [])')), w = why(fr0, ev, rows, r.hz); if (w) console.log('  why ' + JSON.stringify(w)); } };
          await b.eval("(UI.go('home'), 1)"); await b.wait(4000);
          await moment("open the Codex", "UI.go('codex')");
          await moment("tab: Court", "document.querySelector('[data-tab=\"court\"]').click()");
          await moment("tab: Concord", "document.querySelector('[data-tab=\"concord\"]').click()");
        }
        if (cases.includes("step")) {
          // six kinds 150 ms apart, in the page's own timers (not over the socket): only the last one is judged, from the
          // last pick on; every pick is checked for journeys started and the camera's path for reversals after it
          const seq = ["surgeon", "rocketeer", "spider", "sniper", "mortar", "engineer"];
          await b.eval(`(TR.pick('${seq[0]}'), ${JSON.stringify(seq.slice(1))}.forEach((id, i) => setTimeout(() => { const d = document.querySelector('[data-u="' + id + '"]'); if (d) d.click(); else UI.codexOpen(id); }, 150 * (i + 1))), 1)`);
          await b.wait(150 * seq.length + SECS * 1000); await b.eval("(TR.on = false, 1)");
          const rows = JSON.parse(await b.eval("JSON.stringify(TR.rows)")), r = analyse(rows, 0.15 * (seq.length - 1)); r.tag = "step x6 @150ms"; r.size = W + "x" + H; out.push(r);
          console.log(line(`${W}x${H} step x6 @150ms (last)`, r));
          if (o.rows) fs.writeFileSync(path.join(o.rows, `${W}x${H}-step.json`), JSON.stringify(rows));
        }
      }
      const e = await b.eval("window.ERR || null"); if (e) console.log("page error: " + e);
      for (const l of b.logs) if (/error/i.test(l)) console.log("console: " + l.slice(0, 200));
    } finally { await b.close(); }
  }
  // the summary: reversals, overshoot, settle time (median and worst), first drawn
  const med = (v) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  const rv = out.filter((r) => r.revD || r.revS), st = out.map((r) => r.settle), dr = out.filter((r) => r.drawn != null).map((r) => r.drawn);
  const wc = out.reduce((w, r) => (r.creep > w.creep ? r : w), { creep: 0 }), wo = out.reduce((w, r) => (r.over > w.over ? r : w), { over: 0 });
  console.log(`summary: ${out.length} picks, ${rv.length} with a reversal over 2% (${rv.map((r) => r.size + ' ' + r.id).join(', ') || 'none'}); overshoot worst ${wo.over}% (${wo.id || '-'}); late creep worst ${wc.creep}% (${wc.id || '-'}), view's with its breath ${Math.max(0, ...out.map((r) => r.vcreep))}%; ` +
    `settle median ${med(st).toFixed(2)} s, worst ${Math.max(0, ...st).toFixed(2)} s (${(out.find((r) => r.settle === Math.max(...st)) || {}).id}); drawn median ${med(dr).toFixed(2)} s, worst ${Math.max(0, ...dr).toFixed(2)} s; journeys per pick up to ${Math.max(0, ...out.map((r) => r.goes))}`);
  const hz = out.filter((r) => r.hz), pc = (v, q) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };
  if (hz.length) { const hv = hz.map((r) => r.hz.hitch), wv = hz.map((r) => r.hz.work), worst = hz.reduce((m, r) => (r.hz.hitch > m.hz.hitch ? r : m), hz[0]);
    console.log(`frames: hitch (longest wall time between two frames of a move and the second after it) median ${pc(hv, 0.5)} ms, 90th percentile ${pc(hv, 0.9)}, worst ${worst.hz.hitch} (${worst.size} ${worst.id}); a frame's own work median ${pc(wv, 0.5)} ms, 90th ${pc(wv, 0.9)}, worst ${Math.max(...wv)}; ` +
      `readbacks per pick median ${pc(hz.map((r) => r.hz.rpnAll), 0.5)} (${pc(hz.map((r) => r.hz.rpAll), 0.5)} ms); at rest ${rest.join(', ')} ms a frame`); }
  // (a hitch fails the run: the 90th percentile of the picks' worst frame of their own work over HITCH ms, 80 unless
  // --hitch says otherwise. Their own work, not the wall time between frames: what ran between them is a model unpacked
  // or the collector, and on this machine at a load of 10 to 15 that alone is 100 to 200 ms now and then; and the 90th
  // percentile, not the worst, since a kind's first draw uploads its model to the graphics card in whichever frame draws
  // it first (with --draw 0 an outline render; the Mortar's, 0.7 to 1 s, before and after). Measured on 2 Jan at a load of
  // 10: 32 ms with the fits in slices, 196 before the second round's fits, 519 after them.)
  const HITCH = +(o.hitch || 80), wv = hz.map((r) => r.hz.work), w90 = pc(wv, 0.9);
  if (hz.length && w90 > HITCH) { console.log(`HITCH: the picks' worst frames of their own work, 90th percentile ${w90} ms, over ${HITCH}`); process.exitCode = process.exitCode || 3; }
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(out.concat(dragged), null, 1));
  if (rv.length) process.exitCode = 1;
})();
