// Every death in sight plays in the 3D view: a real game in headless Firefox (dev/play.js), six of our buildings put
// up in view, then a mixed enemy army (machines, soldiers, beasts, aircraft: 30 units) set on a stronger one of ours
// beside them, and enemy siege on the buildings. For each 'die' event the page handles in sight, the actor layer is
// watched frame by frame: whether there was a model to die (the actor existed or was brought back), how far its
// death clip got (cPhase of death / deathLanded / sink) or, for a model without one, whether it stayed for the effects
// layer's timing. Exit code 1 if any death in sight popped (its model gone before its death played to the end).
// A death during which the page drew no frame for over a second (the headless browser waits on a shared graphics
// card) cannot be judged and is counted apart; more than a quarter of them so is a failure too.
//   node dev/deaths3d.js [--base http://localhost:8311/] [--port 9481] [--secs 70] [--shots dir] [--late-die ms]
// --late-die: the 3D view gets each 'die' event that many ms late (after its entity has left the list), as when a
// kill lands between ticks or a message is split: the view must still play the death (VANISH_GRACE, revival).
// --shots: frames of a machine, a soldier, a beast, an aircraft and a building at about 0, 0.3 and 1 s after death.
"use strict";
const path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, "")] = a[i + 1];
  const base = o.base || "http://localhost:8311/", port = +(o.port || 9481), secs = +(o.secs || 70), late = +(o["late-die"] || 0);
  const b = await startGame({ base, query: "?view=3d", map: "CF", ais: 1, faction: "concord", dev: true, size: "1280x720", port });
  const ev = async (js) => JSON.parse(await b.eval(`JSON.stringify((() => { ${js} })())`));
  let bad = 0;
  try {
    // (the 3D view up and staying up: a few checks in a row)
    for (let i = 0, ok = 0; i < 600 && ok < 4; i++) { ok = (await b.eval("!!(G && G.tick > 30 && V3B.mod && V3B.mod.S && V3B.mod.S.actors)")) ? ok + 1 : 0; await b.wait(500); }
    // the watch: every 'die' the 3D view handles, then each frame what its actor does until it is gone
    await ev(`const M = V3B.mod, A = M.S.actors; window.DW = new Map(); window.SHOTQ = [];
      // (the trace: which snapshot message took each entity out of G.ents, by its tick m.k, and which carried its 'die')
      window.LEFT = new Map(); window.MSG = { k: -1, n: 0 }; const p0 = SNAPENTS.patch;
      SNAPENTS.patch = function (ents, m) { MSG.k = m.k; MSG.n++; MSG.d = !!m.d; const g = p0.apply(this, arguments); for (const [id] of g) LEFT.set(id, { k: m.k, n: MSG.n, d: !!m.d, rm: !!(m.rm && m.rm.includes(id)) }); return g; };
      // (--late-die: the view is handed each 'die' that much later)
      const late = ${late}, e1 = M.event;
      M.event = function (e) { if (e[0] !== 'die') return e1.call(M, e); if (late) setTimeout(() => handle(e), late); else handle(e); };
      const handle = (e) => { const r = e1.call(M, e);
        if (e[0] === 'die' && (isVisible(e[3], e[4]) || e[5] === G.me)) DW.set(e[1], { id: e[1], kind: e[2], bld: !!D.buildings[e[2]], owner: e[5], t: performance.now(), had: !!A.actor(e[1]), left: LEFT.get(e[1]) || null, dieK: MSG.k, dieN: MSG.n, loaded: !!(A.actor(e[1]) && A.actor(e[1]).K), clips: {}, max: 0, dur: 0, lastT: 0, timing: null, end: 0, gap: 0, off: 0 });
        return r; };
      // (FG: the page's frames, for its stalls: a frame drawn more than a second after the one before)
      window.FG = { n: 0, last: 0, max: 0, stalls: 0 };
      const u0 = A.update; A.update = function () { const r = u0.apply(this, arguments); const pn = performance.now();
        if (FG.last) { const g = pn - FG.last; FG.max = Math.max(FG.max, g); if (g > 1000) FG.stalls++; } FG.last = pn; FG.n++;
        for (const w of DW.values()) { if (w.end) continue; const x = A.actor(w.id);
          // (gap: the longest the page went without a frame while this death played; off: frames with the actor out
          // of the camera's and the sun's view, when the actor layer does not work out its clip and phase)
          if (w.lastT) w.gap = Math.max(w.gap, pn - w.lastT);
          if (!x) { w.end = pn; continue; }
          if (!x.inView && !x.inShadow) w.off++;
          w.lastT = pn; if (x.death) w.timing = x.death; if (x.cClip) w.clips[x.cClip] = 1;
          if (/^(death|deathLanded|sink)$/.test(x.cClip)) { w.max = Math.max(w.max, x.cPhase); w.dur = x.K ? x.K.kind.clips[x.cClip].dur : 0; } }
        return r; }; return 1;`);
    // (the kinds spawned here, loaded first: a real game has both sides' models ready before it starts, but the
    // computer player here may be of either faction)
    await b.eval(`(window.PRE = 0, Promise.all(['rifleman', 'walker', 'ironclad', 'wolf', 'boar', 'archer', 'gyro', 'sentinel', 'rocketeer', 'mortar', 'tenement', 'watchtower'].map((k) => V3B.mod.S.actors.preload([k]))).then(() => { window.PRE = 1; }), 1)`);
    for (let i = 0; i < 240 && !(await b.eval("window.PRE")); i++) await b.wait(500);
    // six buildings of ours in view
    const site = await ev(`cmd({ c: 'dev', give: { coal: 90000, aether: 90000 } }); const h = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld && D.buildings[e.kind].townhall); window.H0 = h;
      cmd({ c: 'dev', spawn: 'engineer', n: 12, x: h.x + 160, y: h.y }); return { x: h.x, y: h.y };`);
    await b.wait(2500);
    const placed = await ev(`const ws = [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === 'engineer'), hx = Math.floor(H0.x / 32), hy = Math.floor(H0.y / 32), got = [];
      const want = ['tenement', 'tenement', 'watchtower', 'tenement', 'watchtower', 'tenement'];
      const used = []; for (const kind of want) { let s = null;
        for (let r = 5; r < 12 && !s; r++) for (let k = 0; k < 24 && !s; k++) { const an = k / 24 * 6.283, tx = Math.round(hx + 6 + Math.cos(an) * r), ty = Math.round(hy + Math.sin(an) * r); if (canPlace(kind, tx, ty) && !used.some(([x, y]) => Math.abs(x - tx) < 4 && Math.abs(y - ty) < 4)) s = [tx, ty]; }
        if (s) { used.push(s); const two = ws.splice(0, 2).map((e) => e.id); cmd({ c: 'build', ids: two, kind, tx: s[0], ty: s[1] }); got.push([kind, s]); } }
      return got;`);
    console.log("building", placed.map((p) => p[0]).join(", "));
    for (let i = 0; i < 80; i++) { await b.wait(1000); const n = await b.eval(`[...G.ents.values()].filter((e) => e.owner === G.me && (e.kind === 'tenement' || e.kind === 'watchtower') && !(e.extra && e.extra.p != null && e.extra.p < 100)).length`); if (n >= placed.length) break; }
    // the fight: ours (strong) beside the buildings, theirs (30) coming in; their siege on the buildings
    const fight = await ev(`const bs = [...G.ents.values()].filter((e) => e.owner === G.me && (e.kind === 'tenement' || e.kind === 'watchtower'));
      const cx = bs.reduce((s, e) => s + e.x, 0) / bs.length, cy = bs.reduce((s, e) => s + e.y, 0) / bs.length; window.CX = [cx, cy];
      G.cam.z = 0.75; centerOn(cx, cy + 40);
      for (const [k, n] of [['ironclad', 8], ['rifleman', 12], ['walker', 4]]) cmd({ c: 'dev', spawn: k, n, x: cx - 120, y: cy + 140 });
      const foe = 1 - G.me;
      for (const [k, n] of [['rifleman', 6], ['walker', 3], ['ironclad', 2], ['wolf', 6], ['boar', 3], ['archer', 4], ['sentinel', 2]]) cmd({ c: 'dev', spawn: k, n, owner: foe, x: cx + 60, y: cy + 260 });
      cmd({ c: 'dev', spawn: 'gyro', n: 4, owner: foe, x: cx - 100, y: cy + 180 });
      for (const [k, n] of [['rocketeer', 10], ['mortar', 4]]) cmd({ c: 'dev', spawn: k, n, owner: foe, x: cx + 260, y: cy - 60 });
      return { cx, cy, bs: bs.length };`);
    console.log("fight", JSON.stringify(fight));
    // The computer player pulls its units out of a fight it judges lost, and this one it would: so it stands down
    // (dev: ai false) and its units here are sent in as their own side (dev: as), attack-move onto the buildings.
    await b.wait(1500);
    const sent = await ev(`const foe = 1 - G.me; cmd({ c: 'dev', ai: false });
      const ids = [...G.ents.values()].filter((e) => e.owner === foe && !e.isBld && !e.isRes && Math.hypot(e.x - CX[0], e.y - CX[1]) < 700).map((e) => e.id);
      cmd({ c: 'dev', as: foe, cmd: { c: 'amove', ids, x: CX[0], y: CX[1] } }); return ids.length;`);
    console.log("sent in", sent);
    const shotWant = o.shots ? { machine: /^(ironclad|walker)$/, soldier: /^(rifleman|archer|sentinel|rocketeer)$/, beast: /^(wolf|boar)$/, flyer: /^(gyro)$/, building: /^(tenement|watchtower)$/ } : {};
    const taken = new Set(), t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
      if (o.shots && taken.size < 5) {
        const fresh = await ev(`const pn = performance.now(); return [...DW.values()].filter((w) => pn - w.t < 120 && !w.end).map((w) => [w.id, w.kind, Math.round(pn - w.t)]);`);
        for (const [id, kind] of fresh) {
          const cat = Object.keys(shotWant).find((c) => !taken.has(c) && shotWant[c].test(kind)); if (!cat) continue;
          taken.add(cat);
          await ev(`const w = DW.get(${id}), x = V3B.mod.S.actors.actor(${id}); G.cam.z = 1.8; if (x) centerOn(x.e.x, x.e.y); return 1;`);
          for (const at of [0, 300, 1000]) {
            const el = await ev(`return Math.round(performance.now() - DW.get(${id}).t);`);
            if (el < at) await b.wait(at - el);
            const real = await ev(`return Math.round(performance.now() - DW.get(${id}).t);`);
            await b.shot(path.join(o.shots, `death-${cat}-${kind}-${at}ms.png`)); console.log(`  frame ${cat} ${kind} at ${real} ms`);
          }
          await ev(`G.cam.z = 0.75; centerOn(CX[0], CX[1] + 40); return 1;`);
          break;
        }
      }
      await b.wait(100);
    }
    await b.wait(4000);
    const W = await ev(`return [...DW.values()];`);
    const by = {}; let stalled = 0;
    const fg = await ev(`return FG;`);
    console.log(`page frames: ${fg.n}, the longest ${Math.round(fg.max)} ms, stalls over 1 s: ${fg.stalls}`);
    for (const w of W) {
      // played to the end: the death clip reached its end, or (none) the model stayed while the effects layer's
      // timing ran (a fade, sink or fall), or at least the clip-less hold of a second
      const tm = w.timing, need = tm ? ((tm.fade || tm.sink || tm.fall || [0, 0])[0] + Math.min(1.5, (tm.fade || tm.sink || tm.fall || [0, 0])[1])) : 1;
      // (a death clip whose phase was not followed to the end because the model was off screen part of the time
      // played to the end if the model was kept for the clip's whole length)
      const life = ((w.end || w.lastT) - w.t) / 1000, ok = w.dur ? w.max >= 0.97 || (w.off > 0 && life >= w.dur * 0.97) : life >= Math.min(need, 1.5) - 0.05;
      const r = by[w.kind] || (by[w.kind] = { n: 0, ok: 0, popped: [], unloaded: 0, stalled: 0 }); r.n++;
      // (a kind whose model had not finished loading when it died had no figure to lose: counted apart)
      if (w.had && !w.loaded) { r.unloaded++; continue; }
      // (nor can a death be judged while the page drew nothing for over a second: the first frame after such a
      // stall rightly shows the death as far as it has got, or over. The headless browser shares the machine's
      // graphics card with others, and stalls of several seconds happen there; counted apart, and too many fail)
      if (!ok && w.gap > 1000) { r.stalled++; stalled++; continue; }
      if (ok) r.ok++; else { r.popped.push({ id: w.id, had: w.had, left: w.left && { msgsBefore: w.dieN - w.left.n, ticksBefore: w.dieK - w.left.k, delta: w.left.d, rm: w.left.rm }, clips: Object.keys(w.clips), phase: +w.max.toFixed(2), off: w.off, gap: Math.round(w.gap), life: +life.toFixed(2), timing: tm }); bad++; }
    }
    // where entity and event came apart: the 'die' came in a later message than the one that removed the entity
    const split = W.filter((w) => w.left && w.dieN > w.left.n);
    console.log(`'die' after the message that removed its entity: ${split.length} of ${W.length}` + (split.length ? ` (messages later: ${[...new Set(split.map((w) => w.dieN - w.left.n))].join(",")}; ticks later: ${[...new Set(split.map((w) => w.dieK - w.left.k))].join(",")}; removed by a delta: ${split.filter((w) => w.left.d).length}, listed in m.rm: ${split.filter((w) => w.left.rm).length})` : ""));
    let units = 0, blds = 0; for (const w of W) if (w.bld) blds++; else units++;
    console.log(`deaths in sight: ${units} units, ${blds} buildings`);
    for (const [k, r] of Object.entries(by).sort()) console.log(`  ${k.padEnd(12)} ${r.ok}/${r.n - r.unloaded}` + (r.unloaded ? ` (${r.unloaded} more died before its model had loaded)` : "") + (r.stalled ? ` (${r.stalled} more not judged: the page stalled)` : "") + (r.popped.length ? "  POPPED " + JSON.stringify(r.popped) : ""));
    if (stalled > W.length / 4) { console.log(`too many deaths not judged for the page's stalls: ${stalled} of ${W.length}`); bad++; }
    if (units < 20 || blds < 3) { console.log("too few deaths to judge (want 20 units and 3 buildings)"); bad++; }
    for (const l of b.logs) if (/error/i.test(l) && !/\[model\]/.test(l)) console.log("console: " + l.slice(0, 240));
  } catch (err) { console.log("FAILED " + err.message); for (const l of b.logs) if (/error|3D view/i.test(l)) console.log("console: " + l.slice(0, 300)); bad++; } finally { await b.close(); }
  console.log(bad ? "FAIL" : "PASS");
  process.exit(bad ? 1 : 0);
})();
