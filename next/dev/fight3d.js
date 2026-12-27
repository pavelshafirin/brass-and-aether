// A big fight in the 3D view, timed: a real game (dev/play.js, a development game) on an open map, two mixed armies
// of --n units each set down facing each other in view at the default game zoom and attack-moved into each other,
// then measured in alternating windows with the triangle budget (view3d/actors.js QUALITY triBudget, the
// level-of-detail push) off and on. Per window: frame interval (average, median, 95th and 99th percentile, the share
// of frames over 17 and 33 ms), the 3D pass time as V3.timing() gives it, triangles and draw calls of the main pass
// (its shadows included, as the stage counts them), units in view and how they fell across the LODs, the push. Then a
// table of triangles by kind from the heaviest frame with the budget off: instances, LOD counts, one instance's
// triangles at each LOD, and a flag on a kind whose LOD 1 keeps more than LOD1_FLAG of LOD 0 (its model's author's
// to fix: the budget can only push it to LOD 2).
//   node dev/fight3d.js [--base http://localhost:8000/] [--port 9301] [--size 1280x720] [--n 100] [--map CF]
//        [--night 1] [--secs 2] [--windows 6] [--rounds 2] [--quality high|medium|low|auto]
// Also per mode: every draw call by pass (main, shadow, post) and owner (the object's ancestor under the scene: the
// actors' root 'actors', the ground, the trees ...), with triangles, and the shadow pass's CPU time.
//        [--modes off,on,lod2,hide] (what alternates: the budget off / on, every model at its coarsest level, no models)
//        [--budget 1.0e6]  (a triangle budget other than the quality's own, to see the push at work at a small size) [--json out.json] [--shot out.png]
//        [--query "a=1&b=2"]  (more of the page's address, e.g. ventlamps=0)
//        [--yaw degrees] [--pitch degrees]  (the camera's turn, view3d/camera.js ?camyaw ?campitch: yaw 0 looks due north;
//        the game's own when left out)
// Pass at --size 1920x1080 for the target (60 frames a second with 200 units in view on a GTX 1080 class GPU).
"use strict";
const fs = require("fs"), path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
const LOD1_FLAG = 0.6;
const ARMY = {
  concord: ["rifleman", "rifleman", "flamer", "rocketeer", "surgeon", "sniper", "spider", "walker", "ironclad", "mortar", "gyro"],
  court: ["archer", "archer", "sentinel", "oracle", "stormcaller", "wolf", "boar", "spitter", "behemoth", "roc", "swarm"],
};
const o = {};
{ const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1] !== undefined && !a[i + 1].startsWith("--") ? a[++i] : "1"; }
const N = +(o.n || 100), SECS = +(o.secs || 2), ROUNDS = +(o.rounds || 2), WINDOWS = +(o.windows || 6);
const pct = (v, p) => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };

(async () => {
  const b = await startGame({ base: o.base || "http://localhost:8000/", query: "?view=3d" + (o.yaw != null ? "&camyaw=" + o.yaw : "") + (o.pitch != null ? "&campitch=" + o.pitch : "") + (o.query ? "&" + o.query : ""), map: o.map || "CF", ais: 1,
    faction: "concord", dev: true, size: o.size || "1280x720", port: +(o.port || 9301) });
  const ev = async (js) => JSON.parse(await b.eval(`JSON.stringify((() => { ${js} })())`));
  const out = { opts: o, windows: [], kinds: null };
  try {
    for (let i = 0, ok = 0; i < 900 && ok < 4; i++) { ok = (await b.eval("!!(G && G.tick > 30 && window.V3 && V3.S && V3.S.actors)")) ? ok + 1 : 0; await b.wait(500); }
    await b.eval(`(V3.setQuality(${JSON.stringify(o.quality || "high")}), 1)`); await b.wait(1000);
    if (o.night !== "0") await ev(`for (let i = 0; i < 4 && OV.tod !== 'night'; i++) OV.cycleTod(); return OV.tod;`);
    // Each round's fight is staged there afresh: the armies set down 6 tiles apart, inside each other's sight, each
    // kind in its own block, and ours attack-moved into theirs.
    // (the field: the open ground nearest our town hall with a box of 26 x 16 tiles all on one level, of the commonest
    // ground, and no building within 4 tiles of it)
    await ev(`const T = 32, w = G.w, h = G.h, hall = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld), cnt = new Map();
      for (const t of G.terrain) cnt.set(t, (cnt.get(t) || 0) + 1);
      const ground = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0][0], blds = [...G.ents.values()].filter((e) => e.isBld || e.isRes);
      let best = null, bd = Infinity;
      for (let cy = 10; cy < h - 10; cy += 2) for (let cx = 15; cx < w - 15; cx += 2) {
        const d = Math.hypot(cx * T - hall.x, cy * T - hall.y); if (d >= bd) continue;
        const L = G.levels[cy * w + cx]; let ok = true;
        for (let y = cy - 8; y < cy + 8 && ok; y++) for (let x = cx - 13; x < cx + 13 && ok; x++) { const i = y * w + x; if (G.terrain[i] !== ground || G.levels[i] !== L) ok = false; }
        if (ok && blds.some((e) => Math.abs(e.x / T - cx) < 17 && Math.abs(e.y / T - cy) < 12)) ok = false;
        if (ok) { best = [cx * T, cy * T]; bd = d; }
      }
      window.FC = best || [hall.x + 12 * T, hall.y]; centerOn(FC[0], FC[1]); return FC;`);
    const stage = () => ev(`const T = 32, [cx, cy] = FC, me = G.me, foe = 1 - G.me, army = ${JSON.stringify(ARMY)}, N = ${N};
      const side = (fac, owner, sx) => { const ks = army[fac]; let left = N, j = 0;
        while (left > 0) { const k = ks[j % ks.length], n = Math.min(left, Math.ceil(N / ks.length)); left -= n;
          cmd({ c: 'dev', spawn: k, n, owner, x: cx + sx * T * (3 + 5 * (j % 2)), y: cy + T * 5 * (Math.floor(j / 2) - (ks.length - 1) / 4) }); j++; } };
      side('concord', me, -1); side('court', foe, 1); centerOn(cx, cy); return 1;`);
    // (ours attack-moved at where theirs are now, the computer player may lead them off; the camera on the middle of both)
    const charge = () => ev(`const T = 32, u = [...G.ents.values()].filter((e) => !e.isBld && !e.isRes && e.kind !== 'engineer' && Math.hypot(e.x - FC[0], e.y - FC[1]) < 30 * T);
      const mine = u.filter((e) => e.owner === G.me), foe = u.filter((e) => e.owner >= 0 && e.owner !== G.me), mid = (l) => l.length ? [l.reduce((t, e) => t + e.x, 0) / l.length, l.reduce((t, e) => t + e.y, 0) / l.length] : FC;
      const f = mid(foe), m = mid(mine); if (mine.length) cmd({ c: 'amove', ids: mine.map((e) => e.id), x: f[0], y: f[1] }); centerOn((f[0] + m[0]) / 2, (f[1] + m[1]) / 2); return [mine.length, foe.length];`);
    // every model loaded before the armies are set down (a kind still baking draws nothing, and the fight would be
    // over before it came)
    const all = [...new Set([].concat(...Object.values(ARMY)))];
    await b.eval(`(V3.S.actors.preload(${JSON.stringify(all)}), 1)`);
    for (let i = 0; i < 360; i++) { if (await b.eval(`${JSON.stringify(all)}.every((k) => V3.S.actors.kinds.has(k))`)) break; await b.wait(500); }
    await stage();
    await b.wait(1500);
    console.log("staged: " + JSON.stringify(await ev(`const u = [...G.ents.values()].filter((e) => !e.isBld); const foe = u.filter((e) => !e.isRes && e.owner >= 0 && e.owner !== G.me); return { ours: u.filter((e) => e.owner === G.me).length, theirs: foe.length, theirsNear: foe.filter((e) => Math.hypot(e.x - FC[0], e.y - FC[1]) < 20 * 32).length, seen: foe.filter((e) => entVisible(e)).length, foeAt: foe.slice(-3).map((e) => [e.kind, e.x | 0, e.y | 0]), at: FC.map((v) => v | 0), cam: [G.cam.x | 0, G.cam.y | 0, +G.cam.z.toFixed(2)], view: [innerWidth, innerHeight], tod: OV.tod, tier: V3.tier() };`)));
    // a window: rAF intervals, and per frame the stage's and the actors' counts and CPU times
    // (modes: off, the budget off; on, the budget on; lod2, every model forced to its coarsest level; hide, no models
    // drawn at all: what the models cost the frame, against the ground, trees and effects)
    const measure = async (mode) => {
      await ev(`const A = V3.S.actors, q = A.quality; if (q.triBudget0 == null) { q.triBudget0 = ${o.budget ? +o.budget : 'q.triBudget'}; q.lodBias0 = q.lodBias; }
        q.triBudget = ${JSON.stringify(mode)} === 'on' ? q.triBudget0 : 0; q.lodBias = ${JSON.stringify(mode)} === 'lod2' ? 1e-4 : q.lodBias0; A.root.visible = ${JSON.stringify(mode)} !== 'hide'; return 1;`);
      await charge(); await b.wait(500);    // (the push settles, or falls back to 0: not timed)
      return JSON.parse(await b.eval(`new Promise((res) => { const fr = [], tris = [], calls = [], push = [], view = [], cpuA = [], cpuV = [], lods = [0, 0, 0]; let last = 0, heavy = null, hT = 0;
        const t0 = performance.now(); for (const k in PARTS) PARTS[k] = 0; for (const k in DRAWS) delete DRAWS[k];
        (function f(t) { if (last) { fr.push(t - last); const s = V3.S.stage.stats || {}, a = V3.S.actors.stats(); tris.push(s.tris || 0); calls.push(s.calls || 0); push.push(a.lodPush || 0); view.push(a.drawn || 0);
            cpuA.push(a.ms || 0); cpuV.push(V3.S.times[V3.S.times.length - 1] || 0);
            for (let i = 0; i < 3; i++) lods[i] += (a.byLod && a.byLod[i]) || 0; if ((s.tris || 0) > hT) { hT = s.tris; heavy = V3.S.actors.audit(); } }
          last = t; if (t - t0 < ${SECS * 1000}) requestAnimationFrame(f); else res(JSON.stringify({ draws: Object.fromEntries(Object.entries(DRAWS).map(([k, v]) => [k, [v[0] / Math.max(1, fr.length), v[1] / Math.max(1, fr.length)]])), parts: Object.fromEntries(Object.entries(PARTS).map(([k, v]) => [k, v / Math.max(1, fr.length)])), seen: [...G.ents.values()].filter((e) => !e.isBld && !e.isRes && e.owner !== G.me && e.owner >= 0 && (typeof entVisible !== 'function' || entVisible(e))).length, fr, tris, calls, push, view, cpuA, cpuV, lods, heavy, units: [...G.ents.values()].filter((e) => !e.isBld).length })); })(0); })`));
    };
    // each round: a fresh fight (after the last one has nearly ended), then windows alternating budget off and on, so
    // both see the same stages of the battle
    // the 3D frame's CPU time by part: each call wrapped with a timer (accumulated per window)
    await ev(`const S = V3.S, P = window.PARTS = {}, wrap = (o, k, name) => { const f = o[k]; if (typeof f !== 'function') return; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { P[name] = (P[name] || 0) + performance.now() - t; } }; };
      wrap(S.actors, 'sync', 'actors.sync'); wrap(S.actors, 'update', 'actors.update'); if (S.fx) { wrap(S.fx, 'sync', 'fx.sync'); wrap(S.fx, 'update', 'fx.update'); }
      wrap(S.scenery, 'update', 'scenery'); wrap(S.overlay, 'update', 'overlay.update'); wrap(S.overlay, 'drawScreen', 'overlay.draw'); wrap(S.fog, 'update', 'fog');
      wrap(S.stage, 'render', 'render'); wrap(S.stage, 'fitShadow', 'fitShadow');
      // (the page's own frame round the 3D view: game.js's rAF callback whole, and its parts that cost; the snapshots
      // come between frames, so 'page.snapIn' is a frame's share of them)
      wrap(window, 'frame', 'page.frame'); wrap(V3B.mod, 'frame', 'V3.frame'); for (const k of ['frameScreen', 'drawMinimap', 'renderCard', 'walked', 'entAt', 'snapIn']) wrap(window, k, 'page.' + k);
      wrap(SNAPENTS, 'place', 'page.place');
      const R = S.stage.renderer; wrap(R, 'render', 'three.render'); wrap(R.shadowMap, 'render', 'shadow pass');
      // every draw call by pass (shadow: three's shadow map, no scene; main: the stage's scene; post: the composer's
      // full-screen passes) and owner (the object's ancestor just under the scene: its name, else its type)
      const D = window.DRAWS = {}, rbd = R.renderBufferDirect, scene = S.stage.scene;
      R.renderBufferDirect = function (camera, sc, geo, mat, obj, group) {
        const pass = sc === null ? 'shadow' : sc === scene ? 'main' : 'post';
        const nm = (o) => o.name || (o.isInstancedMesh ? 'InstancedMesh' : o.type) + (o.material && o.material.name ? ':' + o.material.name : '');
        let top = obj, sub = null; while (top && top.parent && top.parent !== sc && top.parent !== scene) { sub = top; top = top.parent; }
        // (two levels: the owner under the scene, and which of its children: scenery/trees, scenery/rocks ...)
        const owner = pass === 'post' ? (mat && (mat.name || mat.type)) || 'pass' : top ? nm(top) + (sub && sub !== top && top.name !== 'actors' && top.name !== 'actor-shadows' ? '/' + nm(sub) : '') : '?';
        let n = geo.index ? geo.index.count : geo.attributes.position ? geo.attributes.position.count : 0;
        if (group) n = Math.min(n, group.count); n = Math.min(n, geo.drawRange.count);
        const inst = obj && obj.isInstancedMesh ? obj.count : geo.isInstancedBufferGeometry ? (geo.instanceCount === Infinity ? 1 : geo._maxInstanceCount != null ? Math.min(geo.instanceCount, geo._maxInstanceCount) : geo.instanceCount) : 1;
        const k = pass + '|' + owner, r = D[k] || (D[k] = [0, 0]); r[0]++; r[1] += (n / 3) * inst;
        return rbd.call(this, camera, sc, geo, mat, obj, group);
      };
      return Object.keys(P).length;`);
    const MODES = (o.modes || "off,on").split(","), acc = {}; for (const md of MODES) acc[md] = [];
    for (let r = 0; r < ROUNDS; r++) {
      if (r) for (let i = 0; i < 60; i++) { if (await b.eval(`[...G.ents.values()].filter((e) => !e.isBld && e.kind !== 'engineer').length < 30`)) break; await b.wait(1000); }
      if (r) await stage();
      await b.wait(1000); await charge(); await b.wait(1500);
      for (let k = 0; k < WINDOWS; k++) {
        const on = MODES[(k + r) % MODES.length], m = await measure(on);
        acc[on].push(m);
        const tm = m.tris.reduce((x, y) => x + y, 0) / m.tris.length;
        console.log(`  round ${r + 1} window ${k + 1}: ${on.padEnd(4)}  ${m.fr.length} frames  avg ${(m.fr.reduce((x, y) => x + y, 0) / m.fr.length).toFixed(1)} ms  p95 ${pct(m.fr, 0.95).toFixed(1)}  tris ${(tm / 1e6).toFixed(2)} M  drawn ${(m.view.reduce((x, y) => x + y, 0) / m.view.length).toFixed(0)} (enemies seen ${m.seen})  push ${Math.max(...m.push).toFixed(2)}`);
        if (on === 'off' && m.heavy && (!out.kinds || Math.max(...m.tris) > out.kindsAt)) { out.kinds = m.heavy; out.kindsAt = Math.max(...m.tris); }
      }
    }
    await ev(`const A = V3.S.actors, q = A.quality; q.triBudget = q.triBudget0; q.lodBias = q.lodBias0; A.root.visible = true; return 1;`);
    for (const on of MODES) {
      const ms = acc[on]; if (!ms.length) continue;
      const cat = (k) => [].concat(...ms.map((m) => m[k])), fr = cat("fr"), tr = cat("tris"), n = fr.length, lods = [0, 1, 2].map((i) => ms.reduce((t, m) => t + m.lods[i], 0)), L = lods.reduce((x, y) => x + y, 0) || 1;
      const avg = (v) => v.reduce((x, y) => x + y, 0) / Math.max(1, v.length);
      const w = { mode: on, frames: n, avg: avg(fr), p50: pct(fr, 0.5), p95: pct(fr, 0.95), p99: pct(fr, 0.99), over17: fr.filter((x) => x > 17.5).length / n, over33: fr.filter((x) => x > 34).length / n,
        cpuActors: avg(cat("cpuA")), cpuView: avg(cat("cpuV")), cpuViewP95: pct(cat("cpuV"), 0.95), tris: avg(tr), trisMax: Math.max(...tr), calls: avg(cat("calls")), push: Math.max(...cat("push")),
        parts: Object.fromEntries(Object.keys(ms[0].parts || {}).map((k) => [k, avg(ms.map((m) => m.parts[k]))])), drawn: avg(cat("view")), lodShare: lods.map((x) => x / L) };
      out.windows.push(w);
      const dk = new Set([].concat(...ms.map((m) => Object.keys(m.draws || {})))), draws = [...dk].map((k) => [k, avg(ms.map((m) => (m.draws[k] || [0, 0])[0])), avg(ms.map((m) => (m.draws[k] || [0, 0])[1]))]).sort((a, b) => b[2] - a[2]);
      w.draws = Object.fromEntries(draws.map(([k, c, t]) => [k, { calls: c, tris: t }]));
      const byPass = {}; for (const [k, c, t] of draws) { const p = k.split('|')[0], b = byPass[p] || (byPass[p] = [0, 0]); b[0] += c; b[1] += t; }
      const TC = draws.reduce((x, d) => x + d[1], 0), TT = draws.reduce((x, d) => x + d[2], 0);
      console.log(`      draw calls by pass: ` + Object.entries(byPass).map(([p, [c, t]]) => `${p} ${c.toFixed(0)} calls (${(100 * c / TC).toFixed(0)}%), ${(t / 1e6).toFixed(2)} M tris (${(100 * t / TT).toFixed(0)}%)`).join("; "));
      console.log(`      by pass and owner (calls, triangles a frame):\n` + draws.filter((d) => d[1] >= 0.5).map(([k, c, t]) => `        ${k.padEnd(40)} ${c.toFixed(1).padStart(6)}  ${(t / 1e3).toFixed(0).padStart(6)} k`).join("\n"));
      console.log(`      CPU per frame by part (ms): ` + Object.entries(w.parts).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + " " + v.toFixed(2)).join(", "));
      console.log(`${on.padEnd(4)}  ${String(n).padStart(4)} frames  avg ${w.avg.toFixed(1)} ms (${(1000 / w.avg).toFixed(0)} fps)  p50 ${w.p50.toFixed(1)}  p95 ${w.p95.toFixed(1)}  p99 ${w.p99.toFixed(1)}  >17ms ${(100 * w.over17).toFixed(0)}%  >33ms ${(100 * w.over33).toFixed(0)}%  ` +
        `CPU: 3D frame ${w.cpuView.toFixed(1)} (p95 ${w.cpuViewP95.toFixed(1)}) ms, of it actors ${w.cpuActors.toFixed(1)}  tris ${(w.tris / 1e6).toFixed(2)} M (max ${(w.trisMax / 1e6).toFixed(2)})  calls ${w.calls.toFixed(0)}  models drawn ${w.drawn.toFixed(0)}  LOD ${w.lodShare.map((x) => (100 * x).toFixed(0)).join("/")}%  push max ${w.push.toFixed(2)}`);
    }
    if (out.kinds) {
      console.log(`\ntriangles by kind, heaviest frame with the budget off (${(out.kindsAt / 1e6).toFixed(2)} M in all; units' main pass + shadow casters):`);
      const rows = Object.entries(out.kinds).map(([k, v]) => ({ k, ...v })).sort((x, y) => (y.tris + y.shadowTris) - (x.tris + x.shadowTris));
      console.log("  kind           n   main tris  shadow tris  at LOD 0/1/2   one at LOD 0 / 1 / 2       LOD1/LOD0");
      for (const r of rows) {
        const lt = r.lodTris || [], k1 = lt[0] ? lt[1] / lt[0] : 0;
        console.log(`  ${r.k.padEnd(13)} ${String(r.inView).padStart(3)}  ${String(r.tris).padStart(9)}  ${String(r.shadowTris).padStart(11)}  ${(r.lods || []).join("/").padEnd(12)}  ${lt.join(" / ").padEnd(25)}  ${k1.toFixed(2)}${k1 > LOD1_FLAG ? "  <- LOD 1 too close to LOD 0" : ""}`);
      }
    }
    if (o.shot) await b.shot(o.shot);
    for (const l of b.logs) if (/error/i.test(l) && !/\[model\]/.test(l)) console.log("console: " + l.slice(0, 300));
    if (o.json) fs.writeFileSync(o.json, JSON.stringify(out, null, 1));
  } catch (err) { console.log("FAILED", err.message); process.exitCode = 2; } finally { await b.close(); }
})();
