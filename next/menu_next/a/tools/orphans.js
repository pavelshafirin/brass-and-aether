// Nothing hangs in the air in the Codex (owner's note 195): what is carried by something else, a lamp's halo on a house
// or a lantern post, a lamp hung from a bough, a stack's smoke, is tied to its owner (fade.js shownOf, fx.js tie) and
// left out with it when the Codex's line of sight leaves the owner out, or puts a set piece away for the kind shown on
// its place. This checks that rule in the running menu, not by looking at pictures: for each kind of the Codex, at its
// first bearing and turned a quarter, a half and three quarters round it, every halo and smoke source still drawn that
// is not tied to anything yet stands on or in something left out (a figure or prop of rigs.js inside its model's
// box, a tree of the forest within its crown over its trunk) is an orphan, and so is a tied one still drawn whose
// owner is left out. Wisps and fireflies (they drift) are not carried by anything and are not counted.
//   node menu_next/a/tools/orphans.js [--base http://127.0.0.1:8367/] [--port 9590] [--kinds all|id,id] [--hour dusk]
//        [--size 1366x768]
// Prints each orphan found and a line per faction; exit code 1 if any.
"use strict";
const path = require("path");
const { launch } = require(path.join(__dirname, "../../../dev/ffx.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://127.0.0.1:8367/"), PORT = +arg("port", 9590), KINDS = arg("kinds", "all"), HOUR = arg("hour", "dusk");
const [W, H] = arg("size", "1366x768").split("x").map(Number);
// (after the view is turned: what comes between fades out over FADE_S (a quarter of a second) of the menu's own clock,
// and a halo or smoke tied to it fades with it, scaled by the same share in the same frame (fx.js untie runs after the
// forest and the figures are faded). Looked at after 900 ms of the wall's time, a slow machine had drawn two frames, the
// owners stood half faded with their halos drawn at the same half, and the check counted them as orphans: 15 at the
// Briar Archer's 90 degrees at 300 and 600 ms, none from the fourth frame on. So: at least six frames drawn and half a
// second of the menu's clock, whatever the wall's time)
const SETTLED = `new Promise((res) => { const t0 = FILM.now(); let n = 0; const f = () => { if (++n >= 6 && FILM.now() - t0 >= 0.5) res(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); })`;
// (in the page: what is left out now, and what of the halos and smoke stands on it)
const FIND = `(() => { const shown = MUSTER.homes[UI.S.codexSel], me = shown && shown.inst, out = [];
  const gone = (o) => o.gone || o.hidden || o.cx || (o.fade != null && o.fade < 0.5) || (o._fv != null && o._fv < 0.5);
  const rigs = RIGS.list.filter((a) => a !== me && gone(a)).map((a) => { const K = RIGS.kinds.get(a.key); if (!K) return null; const b = K.kind.bound, ds = K.kind.drawScale || 1;
    return { o: a, what: a.key, x: a.x, y: a.y, z: a.z, yaw: a.yaw || 0, box: b.box, ds, tree: false }; }).filter(Boolean);
  const trees = WOOD.trees.filter((t) => t.fam === 'trees' && gone(t)).map((t) => ({ o: t, what: 'tree ' + t.kind, x: t.x, y: HEIGHTAT(t.x, t.z), z: t.z, r: (t.elder ? 6 : 2.2) * t.s, h: (t.elder ? 14 : 6) * t.s, tree: true }));
  // (on a figure or prop: inside its model's box, turned and scaled as drawn, with a hand's breadth to spare; not merely
  // near it, as a street lamp on its own post by a house is)
  const inBox = (p, q) => { const dx = p.x - q.x, dz = p.z - q.z, c = Math.cos(q.yaw), s = Math.sin(q.yaw), lx = (dx * c - dz * s) / q.ds, lz = (dx * s + dz * c) / q.ds, ly = (p.y - q.y) / q.ds, m = 0.1 / q.ds;
    return lx > q.box.min.x - m && lx < q.box.max.x + m && ly > q.box.min.y - m && ly < q.box.max.y + m && lz > q.box.min.z - m && lz < q.box.max.z + m; };
  const on = (p, q) => q.tree ? Math.hypot(p.x - q.x, p.z - q.z) < q.r && p.y > q.y - 0.5 && p.y < q.y + q.h : inBox(p, q);
  // (a halo on the ground, a glowing cap or bud, stands on the ground whatever is left out beside it)
  const check = (p, what) => { if (!p.on || (!p.owner && p.y - HEIGHTAT(p.x, p.z) < 0.45)) return; if (p.owner) { if (gone(p.owner)) out.push(what + ' tied to a left-out owner still drawn at ' + [p.x, p.y, p.z].map((v) => v.toFixed(1))); return; }
    for (const q of rigs.concat(trees)) if (on(p, q)) { out.push(what + ' at ' + [p.x, p.y, p.z].map((v) => v.toFixed(1)) + ' on ' + q.what + ' (left out), not tied'); break; } };
  for (const p of GLOWS.points()) if (p.kind !== 2 && !p.stands) check(p, 'halo #' + p.i + ' kind ' + p.kind);
  for (const s of window.SMOKES || []) for (const p of s.sources()) check(p, 'smoke #' + p.i);
  return { out, left: rigs.length + trees.length }; })()`;
(async () => {
  const b = await launch({ port: PORT, width: W, height: H });
  let bad = 0;
  try {
    await b.goto(BASE + "menu_next/a/index.html?motion=reduced");
    let st = null; const t0 = Date.now();
    while (!st && Date.now() - t0 < 300000) { await b.wait(500); st = await b.eval("window.ERR ? { err: window.ERR } : window.READY ? { ok: 1 } : null"); }
    if (!st || st.err) throw new Error("the menu did not come up: " + (st ? st.err : "timed out"));
    await b.eval(`window.SETHOUR('${HOUR}')`);
    const all = await b.eval(`fetch('../../data.json').then((r) => r.json()).then((d) => ['concord', 'court'].map((f) => [f, ['units', 'buildings'].flatMap((t) => Object.keys(d[t]).filter((k) => d[t][k].faction === f))]))`);
    for (const [fac, ids] of all) {
      let n = 0, ks = 0;
      for (const k of ids) {
        if (KINDS !== "all" && !KINDS.split(",").includes(k)) continue; ks++;
        await b.eval(`UI.codexOpen('${k}')`);
        for (let i = 0; i < 40; i++) { if (await b.eval(`(() => { const h = MUSTER.homes['${k}']; return !!h && MUSTER.ready('${k}') && !!h.fitted; })()`)) break; await b.wait(500); }
        await b.eval(`MUSTER.orbit.unbound(true)`);
        for (const q of [0, 0.5, 1, 1.5]) {
          await b.eval(`MUSTER.orbit.set(${q * Math.PI}, 0)`); await b.eval(SETTLED);
          const r = await b.eval(FIND);
          for (const o of r.out) { console.log(`${k} at ${q * 180} degrees: ${o}`); n++; }
        }
        await b.eval(`MUSTER.orbit.set(0, 0)`); await b.eval(`MUSTER.orbit.free()`); await b.eval(`MUSTER.orbit.unbound(false)`);
      }
      if (ks) console.log(`${fac}: ${n} orphans over ${ks} kinds at four bearings`);
      bad += n;
    }
    const err = await b.eval("window.ERR"); if (err) { console.log("page error:", err); bad++; }
  } finally { await b.close(); }
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
