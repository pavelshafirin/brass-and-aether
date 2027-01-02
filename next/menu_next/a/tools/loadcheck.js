// The menu's opening, watched from outside (owner's note 196: a loading screen while the live scene is not ready, never
// the still picture first and then the live scene swapped in). The menu opened cold (the test profile's storage and
// caches emptied: no IndexedDB bakes, no cached modules) and then reloaded warm in the same browser, --runs times each.
// A sampler put in the page before its own scripts (every 100 ms, and at every class change of the body) records
// what is on show; the run fails if, with WebGL2:
//   - a still picture of the scene is ever visible (the old backdrop .stillbg, or a picture on the loading screen),
//   - the loading bar ever goes backwards,
//   - the loading screen is still up 2 s after the scene reports its first frame (window.BOOT 'first frame'),
//   - the interface shows while the loading screen is still opaque, or the page never goes live.
// It prints, per visit, the times from navigation: the data, the first frame, the reveal ('revealed', the interface
// interactive), and the medians at the end. --shots <dir> takes screenshots at fixed times from navigation (seconds,
// --times 0.1,0.3,...) on the first cold and the first warm visit.
// --battle: after the warm visit, a skirmish begun from the menu (Play, Begin battle) and, once it is on, Back to the
// menu (launch.js home()): the battle's loading screen is the menu's (loading.js), so the run also fails if
//   - the menu is left without its loading screen up (faded in over the scene) when the page goes,
//   - the game page's or the menu's first sample on the way back has no loading screen up (a frame of something else),
//   - a still picture shows on the game page, its bar goes backwards, or it never gets to the battle,
//   - the game page is left without its loading screen up.
// It prints the time from the click to the battle shown, the bar's longest stand, the freezes (over 250 ms; and every
// one over 100 ms with its time from the game page's opening and the bar's value then), those of the first 10 s of
// play after the screen went, and the way back.
//   node menu_next/a/tools/loadcheck.js --base http://127.0.0.1:8560/ --port 9690 [--runs 5] [--size 1920x1080]
//        [--q high] [--shots dir --times 0.1,0.3,0.6,1,2,3,5,8] [--url extra-query] [--json out.json] [--battle]
// A visit lost to a crash of the test browser (its content process segfaults now and then) is not a failed visit: the
// run prints which visit it was, then "TEST BROWSER CRASHED ..." and exits with 75 (dev/retry.sh runs it again).
"use strict";
const path = require("path"), fs = require("fs"), os = require("os");
const { launch, crashExit } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8560/"), PORT = +arg("port", 9690), RUNS = +arg("runs", 1), [W, H] = arg("size", "1920x1080").split("x").map(Number);
const Q = arg("q", ""), SHOTS = arg("shots", null), TIMES = arg("times", "0.1,0.3,0.6,1,2,3,5,8,12,16,20").split(",").map(Number), EXTRA = arg("url", "");
const URL_ = BASE + "menu_next/a/index.html" + ((Q || EXTRA) ? "?" + [Q ? "q=" + Q : "", EXTRA].filter(Boolean).join("&") : "");
const SECS = +arg("secs", 180);

// (the sampler, in every page the browser opens, before the page's scripts: performance.now() is the time from navigation)
const SAMPLER = `() => {
  const L = window.__LOAD = { s: [], done: false };
  const vis = (el) => { if (!el || !el.isConnected) return 0; const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return 0; return +cs.opacity; };
  const pic = (el) => { if (!el || !el.isConnected) return false; const b = getComputedStyle(el).backgroundImage || ''; return /url\\(/.test(b); };
  const one = () => { const d = document; if (!d.body) return;
    const st = d.querySelector('.stillbg'), v = d.querySelector('.loading'), pb = d.querySelector('[role=progressbar]'), ui = d.getElementById('ui');
    const B = window.BOOT || [], at = (n) => { const e = B.find((x) => x[0] === n); return e ? e[1] : null; };
    L.s.push({ t: Math.round(performance.now()), still: st ? +vis(st).toFixed(2) : 0, stillPic: pic(st), veil: v ? +vis(v).toFixed(2) : 0, veilPic: pic(v),
      bar: pb ? +pb.getAttribute('aria-valuenow') : null, ui: ui ? +vis(ui).toFixed(2) : 0, live: d.body.classList.contains('live'), still_mode: d.body.classList.contains('still'),
      first: at('first frame'), revealed: at('revealed'), data: at('data'), ready: !!window.READY, err: window.ERR || null }); };
  setInterval(one, 100);
  L.gaps = []; { let lf = performance.now(); const w = (t) => { if (t - lf > 100) L.gaps.push([Math.round(lf), Math.round(t - lf)]); lf = t; requestAnimationFrame(w); }; requestAnimationFrame(w); }
  const mo = new MutationObserver(one); const hook = () => { if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['class'] }); else setTimeout(hook, 5); }; hook();
}`;

function wipe() {
  // (ffx.js keeps one profile per port: a cold visit finds it emptied of everything the menu stores or caches)
  const snapDir = path.join(os.homedir(), "snap/firefox/common"), prof = path.join(fs.existsSync(snapDir) ? snapDir : os.tmpdir(), "ba-ffx-" + PORT);
  for (const sub of ["storage", "cache2", "startupCache", "shader-cache"]) fs.rmSync(path.join(prof, sub), { recursive: true, force: true });
}
// (the longest time the bar stood still while the loading screen was up, and at what value)
const stall = (S) => { let best = [0, 0], from = null, v = null; for (const s of S) { if (s.veil < 0.5 || s.bar == null) { from = null; continue; }
  if (s.bar !== v) { v = s.bar; from = s.t; } else if (s.t - from > best[0]) best = [s.t - from, v]; } return best; };
const med = (a) => { a = a.filter((x) => x != null).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };

async function visit(b, kind, run, shots) {
  const o0 = await b.eval(`performance.timeOrigin`).catch(() => 0);
  const t0 = Date.now(), taken = [];
  await b.eval(kind === "cold" ? `(setTimeout(() => location.assign(${JSON.stringify(URL_)}), 0), 1)` : `(setTimeout(() => location.reload(), 0), 1)`);
  const times = shots ? TIMES.slice() : [];
  let st = null;
  for (;;) {
    const el = (Date.now() - t0) / 1000;
    if (times.length && el >= times[0] - 0.02) { const tt = times.shift(), f = path.join(shots, `${kind}-${String(tt).replace('.', 'p')}s.png`);
      try { await b.shot(f); taken.push([tt, +((Date.now() - t0) / 1000).toFixed(2), f]); } catch (e) { } continue; }
    // (the new document's, not the one it replaces: a reload's first answers can still come from the old page)
    st = await b.eval(`performance.timeOrigin !== ${o0} && window.__LOAD ? { n: window.__LOAD.s.length, last: window.__LOAD.s[window.__LOAD.s.length - 1] || null } : null`).catch(() => null);
    const last = st && st.last;
    if (last && (last.err || (last.ready && last.ui > 0.99 && last.veil < 0.01 && !times.length))) break;
    if (el > SECS) { break; }
    await b.wait(times.length ? Math.max(10, Math.min(100, (times[0] - el) * 1000 - 20)) : 250);
  }
  await b.wait(3200);
  const S = await b.eval(`window.__LOAD.s`).catch(() => []);
  const boot = await b.eval(`(window.BOOT || []).map((x) => [x[0].split(' {')[0], x[1]])`).catch(() => []);
  // (the page's freezes over 50 ms (boot.js GAPS) in the first second after the reveal: a hitch the player would see)
  // (and, to compare, in the third second after it, when the view has long settled)
  const gapsIn = (a, z) => b.eval(`(() => { const r = (window.BOOT || []).find((x) => x[0] === 'revealed'); return r ? (window.GAPS || []).filter((g) => g[0] + g[1] > r[1] + ${a} && g[0] < r[1] + ${z}).map((g) => g[1]) : null; })()`).catch(() => null);
  const kept = await b.eval(`JSON.parse(localStorage.getItem('ba_menu_load') || 'null')`).catch(() => null);
  const hitch = await gapsIn(0, 1000), later = await gapsIn(2000, 3000);
  const gl2 = await b.eval(`!document.body.classList.contains('still')`).catch(() => true);
  const last = S[S.length - 1] || {}, first = last.first, rev = last.revealed;
  const uiT = (S.find((s) => s.ui > 0.99) || {}).t, veilGone = (S.find((s, i) => i > 0 && s.veil < 0.01 && S[i - 1].veil >= 0.01) || {}).t;
  const fails = [];
  if (last.err) fails.push("error: " + String(last.err).slice(0, 200));
  if (gl2) {
    const sv = S.find((s) => (s.still > 0.01 && s.stillPic) || (s.veil > 0.01 && s.veilPic));
    if (sv) fails.push(`still picture visible at ${sv.t} ms (backdrop ${sv.still}, loading screen ${sv.veilPic ? 'with a picture' : 'plain'} ${sv.veil})`);
    let hi = -1; for (const s of S) if (s.bar != null) { if (s.bar < hi) { fails.push(`bar went back from ${hi} to ${s.bar} at ${s.t} ms`); break; } hi = s.bar; }
    if (first == null) fails.push("never reported its first frame");
    else { const up = S.find((s) => s.t > first + 2000 && s.veil > 0.01); if (up) fails.push(`loading screen still up (${up.veil}) at ${up.t} ms, ${up.t - first} ms after the first frame`); }
    const early = S.find((s) => s.ui > 0.05 && s.veil > 0.95 && s.t > 0);
    if (early && S.some((s) => s.veil > 0.95)) { /* (the interface under an opaque screen is harmless but for focus: reported) */ if (!rev || early.t < rev - 50) fails.push(`interface shown under the loading screen at ${early.t} ms`); }
    if (!S.some((s) => s.live)) fails.push("never went live");
  }
  const veilUp = S.find((s) => s.veil > 0.01);
  return { kind, run, gl2, data: last.data, first, revealed: rev, uiVisible: uiT, veilGone, veilFirstUp: veilUp ? veilUp.t : null, samples: S.length,
    maxBar: Math.max(0, ...S.map((s) => s.bar || 0)), stall: stall(S), hitch, later, boot, kept, fails, shots: taken };
}

// the battle from the menu and back (--battle): the browser on the live menu
async function battle(b, run) {
  const fails = [], r = { kind: "battle", run, fails };
  const waitFor = async (expr, secs) => { const t = Date.now(); while (Date.now() - t < secs * 1000) { const v = await b.eval(expr).catch(() => null); if (v) return v; await b.wait(100); } return null; };
  await b.eval("(UI.go('skirmish'), 1)"); await b.wait(2500);
  const o0 = await b.eval("performance.timeOrigin");
  const t0 = Date.now();
  await b.eval("(document.querySelector('.panel.skirmish .primary').click(), 1)");
  // (the menu's screen over the scene until the page goes: its highest opacity seen)
  let cover = 0;
  for (;;) { const v = await b.eval(`performance.timeOrigin === ${o0} ? +getComputedStyle(document.querySelector('.loading')).opacity : -1`).catch(() => -1); if (v < 0) break; cover = Math.max(cover, v); if (Date.now() - t0 > 5000) break; await b.wait(15); }
  r.menuCover = cover; if (cover < 0.9) fails.push(`the menu was left with its loading screen at ${cover}`);
  const on = await waitFor("window.LAUNCH_READY && typeof G !== 'undefined' && G && G.tick > 0 ? performance.now() : 0", SECS);
  r.clickToBattle = on ? Date.now() - t0 : null;
  if (!on) fails.push("the battle never showed");
  const S = (await b.eval("window.__LOAD ? window.__LOAD.s : []").catch(() => [])) || [];
  r.gameShown = on; r.gameFirst = S[0] || null;
  if (!S.length || S[0].veil < 0.99) fails.push(`game page: first sample at ${S[0] && S[0].t} ms with the loading screen at ${S[0] && S[0].veil}`);
  const sv = S.find((s) => s.veil > 0.01 && s.veilPic) || null; if (sv) fails.push(`game page: a picture on the loading screen at ${sv.t} ms`);
  const pics = await b.eval("[...document.querySelectorAll('#launch *')].filter((e) => /url\\(/.test(getComputedStyle(e).backgroundImage)).length").catch(() => 0); if (pics) fails.push("game page: a still picture in the front door");
  let hi = -1; for (const s of S) if (s.bar != null && s.veil > 0.01) { if (s.bar < hi) { fails.push(`game page: bar went back from ${hi} to ${s.bar} at ${s.t} ms`); break; } hi = s.bar; }
  r.stall = stall(S);
  // (every freeze over 100 ms from the page's opening to the battle shown, with the bar's value at it; then those of the
  // countdown and the first 10 s of play, the loading's tail)
  const ready = await b.eval("window.LAUNCH_READY || 0").catch(() => 0);
  const barAt = (t) => { let v = null; for (const s of S) { if (s.t > t) break; v = s.bar; } return v; };
  r.gapsAll = (await b.eval("window.__LOAD.gaps").catch(() => [])).filter((g) => g[0] < ready).map((g) => [g[0], g[1], barAt(g[0])]);
  r.gaps = r.gapsAll.filter((g) => g[1] > 250);
  r.loadMs = ready; r.over100 = r.gapsAll.length; r.worst = r.gapsAll.reduce((a, g) => Math.max(a, g[1]), 0);
  r.steps = await b.eval("JSON.parse(localStorage.getItem('ba_battle_load') || 'null')").catch(() => null);
  await b.wait(14000);
  r.tail = (await b.eval("window.__LOAD.gaps").catch(() => [])).filter((g) => g[0] >= ready && g[0] < ready + 14000).map((g) => [g[0] - Math.round(ready), g[1]]);
  const errsGame = b.logs.filter((l) => l.startsWith("[error]")).length;
  // back to the menu
  const o1 = await b.eval("performance.timeOrigin"), t1 = Date.now();
  await b.eval("(LAUNCH.home(), 1)");
  let cover2 = 0;
  for (;;) { const v = await b.eval(`performance.timeOrigin === ${o1} ? +getComputedStyle(document.querySelector('.loading')).opacity : -1`).catch(() => -1); if (v < 0) break; cover2 = Math.max(cover2, v); if (Date.now() - t1 > 8000) break; await b.wait(15); }
  r.gameCover = cover2; if (cover2 < 0.9) fails.push(`the game page was left with its loading screen at ${cover2}`);
  const back = await waitFor("window.READY && location.pathname.includes('menu_next') ? 1 : 0", SECS);
  r.homeToMenu = back ? Date.now() - t1 : null; if (!back) fails.push("the menu never came back");
  const M = (await b.eval("window.__LOAD ? window.__LOAD.s : []").catch(() => [])) || [];
  if (!M.length || M[0].veil < 0.99) fails.push(`menu on the way back: first sample at ${M[0] && M[0].t} ms with the loading screen at ${M[0] && M[0].veil}`);
  let hm = -1; for (const s of M) if (s.bar != null && s.veil > 0.01) { if (s.bar < hm) { fails.push(`menu on the way back: bar went back from ${hm} to ${s.bar} at ${s.t} ms`); break; } hm = s.bar; }
  r.errors = errsGame;
  return r;
}

(async () => {
  const out = [];
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  for (let r = 0; r < RUNS; r++) {
    wipe();
    const b = await launch({ port: PORT, width: W, height: H });
    try {
      // (the visit's own calls swallow errors to tolerate a page that is mid-reload; a dead page must not pass as "never
      // reported its first frame", so the crash ends the run from here, whatever is awaiting)
      let where = "before the first visit";
      b.onCrash((e) => { console.log(`run ${r + 1}, ${where}: LOST TO A CRASH OF THE TEST BROWSER (not a result; ${out.length} visits finished before it)`); crashExit(e); });
      await b.preload(SAMPLER);
      for (const kind of ["cold", "warm"]) {
        where = kind + " visit";
        const v = await visit(b, kind, r + 1, SHOTS && r === 0 ? SHOTS : null); out.push(v);
        console.log(`${kind} ${r + 1}: data ${v.data} ms, first frame ${v.first} ms, revealed ${v.revealed} ms, interface ${v.uiVisible} ms, loading screen up ${v.veilFirstUp} .. ${v.veilGone} ms, bar to ${v.maxBar}, ${v.samples} samples${v.hitch ? ', freezes over 50 ms in the second after: ' + (v.hitch.join(',') || 'none') + ' (third second: ' + ((v.later || []).join(',') || 'none') + ')' : ''}, bar longest still ${v.stall[0]} ms at ${v.stall[1]}%${v.fails.length ? "  FAIL: " + v.fails.join("; ") : "  ok"}`);
      }
      if (arg("battle", null) !== null || process.argv.includes("--battle")) {
        where = "battle"; const v = await battle(b, r + 1); out.push(v);
        console.log(`battle ${r + 1}: menu covered ${v.menuCover}, game page's first sample ${v.gameFirst ? v.gameFirst.t + " ms at " + v.gameFirst.veil : "none"}, click to battle ${v.clickToBattle} ms, bar longest still ${v.stall[0]} ms at ${v.stall[1]}%, freezes over 250 ms ${v.gaps.map((g) => g[1]).join(",") || "none"}; over 100 ms ${v.over100}, worst ${v.worst} ms (at ms/bar%: ${v.gapsAll.map((g) => g[0] + ":" + g[1] + "@" + g[2]).join(" ") || "none"}); countdown and first 10 s of play: ${v.tail.map((g) => g[0] + ":" + g[1]).join(" ") || "none over 100 ms"}, game page covered when left ${v.gameCover}, back to the live menu ${v.homeToMenu} ms${v.fails.length ? "  FAIL: " + v.fails.join("; ") : "  ok"}`);
      }
      const errs = b.logs.filter((l) => l.startsWith("[error]")); if (errs.length) console.log("console errors: " + errs.slice(0, 5).join(" | ").slice(0, 600));
    } finally { await b.close(); }
  }
  { const o = out.filter((v) => v.kind === "battle"); if (o.length) console.log(`battle medians of ${o.length}: click to battle ${med(o.map((v) => v.clickToBattle))} ms, back to the live menu ${med(o.map((v) => v.homeToMenu))} ms`); }
  for (const kind of ["cold", "warm"]) { const o = out.filter((v) => v.kind === kind);
    console.log(`${kind} medians of ${o.length}: first frame ${med(o.map((v) => v.first))} ms, interface ${med(o.map((v) => v.uiVisible))} ms, revealed ${med(o.map((v) => v.revealed))} ms`); }
  const bad = out.filter((v) => v.fails.length).length;
  console.log(`loadcheck: ${out.length - bad} of ${out.length} visits pass`);
  if (arg("json", null)) fs.writeFileSync(arg("json"), JSON.stringify(out, null, 1));
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 2; });
