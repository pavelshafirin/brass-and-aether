// Screenshots of a real game at any stage, fast: like play.js, but the simulation runs on the page (no worker) so it
// can be fast-forwarded and reached into. For checking how fights, bases, air units and bosses look in the mid and
// late game, and for measuring the draw loop's frame time with many units on screen.
//   node dev/scene.js --base http://localhost:8000/ --map CF --faction court --mins 9 --ff 12 --out /tmp/s
//     --mins    game minutes to fast-forward (computer players drive every seat)
//     --ff      game ticks per real tick while fast-forwarding (default 12)
//     --views   comma list of: fight, base, enemy, air, boss, wide (default fight,base,enemy,air)
//               each writes <out>-<view>.png with the camera moved there (fog stays as the viewer's seat sees it)
//     --army N  also spawn N units per side (each faction's own kinds) in the middle of the map and let them fight
//     --perf    measure the draw loop: average and 95th percentile ms per frame over ~3 s, with the unit count on screen
//               (the simulation is frozen meanwhile); --probe also splits it by art function (dev/perfprobe.js)
//     --reveal  lift the fog (the viewer sees everything)        --zoom z   camera zoom for the shots
//     --eval js run in the page before the shots
// Prints the page's console errors at the end.
"use strict";
const { launch } = require("./ffx.js");

(async () => {
  const a = process.argv.slice(2), o = { evals: [] };
  for (let i = 0; i < a.length; i++) {
    const k = a[i].replace(/^--/, "");
    if (k === "perf" || k === "reveal" || k === "probe") o[k] = true; else if (k === "eval") o.evals.push(a[++i]); else o[k] = a[++i];
  }
  const [w, h] = (o.size || "1440x900").split("x").map(Number);
  const b = await launch({ port: Number(o.port || 9301), width: w, height: h });
  let code = 0;
  try {
    await b.goto((o.base || "http://localhost:8000/") + "?lobby=old");          // (the root hands over to the new menu)
    // no worker: LocalSocket falls back to the simulation on the page, whose Game we can then speed up and reach
    await b.eval(`(window.Worker = undefined, 1)`);
    await b.eval(`(document.getElementById("nameInput").value = "Tester", document.getElementById("connectBtn").click(), 1)`);
    for (let i = 0; i < 50; i++) { await b.wait(200); if (await b.eval(`!!(window.SIM && window.SIM.Game)`)) break; }
    await b.eval(`(() => {
      const P = SIM.Game.prototype, step = P.step;
      window.FF = 1;
      P.step = function () { window.SIMG = this; for (let i = 0; i < window.FF; i++) { step.call(this); if (this.over) break; } };
      return 1; })()`);
    await b.eval(`(document.getElementById("createBtn").click(), 1)`);
    await b.wait(400);
    if (o.faction) await b.eval(`(send({ t: "faction", i: 0, faction: ${JSON.stringify(o.faction)} }), 1)`);
    await b.eval(`(send({ t: "addAI" }), 1)`); await b.wait(150);
    if (o.enemy) await b.eval(`(send({ t: "faction", i: 1, faction: ${JSON.stringify(o.enemy)} }), 1)`);
    if (o.map) await b.eval(`(send({ t: "map", id: ${JSON.stringify(o.map)} }), 1)`);
    await b.wait(300);
    await b.eval(`(send({ t: "start", auto: true }), 1)`);
    for (let i = 0; i < 100; i++) { await b.wait(200); if (await b.eval(`!!(typeof G !== "undefined" && G && G.tick > 0)`)) break; }
    const mins = Number(o.mins || 0), ff = Number(o.ff || 12);
    if (mins > 0) {
      // the page stops drawing while the game runs ahead (the drawing would share the thread with the simulation)
      await b.eval(`(window.FF = ${ff}, window.__frame = frame, frame = function () { requestAnimationFrame(frame); }, 1)`);
      const t0 = Date.now();
      for (let i = 0; i < 2000; i++) {
        await b.wait(2000);
        const tk = await b.eval(`SIMG ? SIMG.tick : 0`);
        if (i % 15 === 14) console.log("  game time " + (tk / 1800).toFixed(1) + " min after " + Math.round((Date.now() - t0) / 1000) + " s");
        if (tk >= mins * 60 * 30 || await b.eval(`!!(SIMG && SIMG.over)`)) break;
      }
      await b.eval(`(window.FF = 1, frame = window.__frame, 1)`);
      await b.wait(1500);
    }
    if (o.army) {
      const n = Number(o.army);
      await b.eval(`(() => {
        const g = SIMG, cx = G.w * 32 / 2, cy = G.h * 32 / 2, D = GAME_DATA;
        for (let side = 0; side < 2; side++) {
          const f = g.players[side].faction;
          const kinds = Object.keys(D.units).filter((k) => D.units[k].faction === f && !D.units[k].boss && !D.units[k].tags.includes("worker") && k !== "mite");
          for (let i = 0; i < ${n}; i++) {
            const k = kinds[i % kinds.length], col = i % 20, row = Math.floor(i / 20);
            const u = g.spawn_unit(k, side, cx + (col - 10) * 26, cy + (side ? 1 : -1) * (120 + row * 26));
          }
        }
        return 1; })()`);
      await b.eval(`(G.cam.z = ${Number(o.zoom || 1)}, centerOn(G.w * 16, G.h * 16), 1)`);
      await b.wait(2500);
    }
    if (o.reveal) await b.eval(`(() => { const g = SIMG; for (const p of g.players) if (p.reveal !== undefined) p.reveal = true; window.REVEAL = 1; G.explored && G.explored.fill(1); return 1; })()`);
    for (const e of o.evals) console.log(JSON.stringify(await b.eval(e)));
    const out = o.out || "/tmp/scene";
    const views = (o.views || (o.army ? "" : "fight,base,enemy,air")).split(",").filter(Boolean);
    for (const v of views) {
      const ok = await b.eval(`(() => {
        const ents = [...G.ents.values()], me = G.me, vis = (e) => entVisible(e);
        let pick = null;
        if (${JSON.stringify(v)} === "base") pick = ents.find((e) => e.owner === me && e.isBld && D.buildings[e.kind].townhall);
        else if (${JSON.stringify(v)} === "enemy") pick = ents.find((e) => e.owner !== me && e.owner >= 0 && e.isBld && D.buildings[e.kind].townhall && G.explored[e.oy * G.w + e.ox]) || ents.find((e) => e.owner !== me && e.owner >= 0 && e.isBld && vis(e));
        else if (${JSON.stringify(v)} === "boss") pick = ents.find((e) => !e.isBld && D.units[e.kind] && D.units[e.kind].boss);
        else if (${JSON.stringify(v)} === "air") {
          let best = 0; for (const e of ents) if (e.air && vis(e)) { const n = ents.filter((f) => f.air && Math.hypot(f.x - e.x, f.y - e.y) < 300).length; if (n > best) { best = n; pick = e; } }
        } else if (${JSON.stringify(v)} === "fight") {
          // where most units of both sides are close together
          let best = 0; for (const e of ents) { if (e.isBld || e.isRes || e.owner < 0 || !vis(e)) continue;
            let mine = 0, foe = 0; for (const f of ents) if (!f.isBld && !f.isRes && f.owner >= 0 && Math.abs(f.x - e.x) < 350 && Math.abs(f.y - e.y) < 250) { if (isAlly(f.owner)) mine++; else foe++; }
            const s = Math.min(mine, foe) * 3 + mine + foe; if (s > best) { best = s; pick = e; } }
        } else if (${JSON.stringify(v)} === "wide") { G.cam.z = 0.6; pick = ents.find((e) => e.owner === me && e.isBld && D.buildings[e.kind].townhall); }
        if (!pick) return false;
        ${o.zoom ? `G.cam.z = ${Number(o.zoom)};` : ""}
        centerOn(pick.x, pick.y); return true; })()`);
      if (!ok) { console.log("no " + v + " to look at"); continue; }
      await b.wait(700);
      await b.shot(out + "-" + v + ".png");
      console.log("wrote " + out + "-" + v + ".png");
    }
    if (o.army && !views.length) { await b.shot(out + "-army.png"); console.log("wrote " + out + "-army.png"); }
    if (o.perf) {
      // the simulation is frozen while measuring (it shares the page's thread here), so only drawing is timed
      await b.eval(`(window.FF = 0, 1)`);
      if (o.probe) console.log("probe " + JSON.stringify(await b.eval(require("fs").readFileSync(require("path").join(__dirname, "perfprobe.js"), "utf8"))));
      const r = await b.eval(`new Promise((res) => {
        const times = []; const orig = frame;
        frame = function (now) { const t0 = performance.now(); orig(now); times.push(performance.now() - t0); };
        setTimeout(() => { frame = orig; times.sort((x, y) => x - y);
          const onScreen = [...G.ents.values()].filter((e) => !e.isBld && !e.isRes && onScreen_(e)).length;
          res({ frames: times.length, avg: +(times.reduce((s, x) => s + x, 0) / times.length).toFixed(2), p95: +times[Math.floor(times.length * 0.95)].toFixed(2), unitsOnScreen: onScreen, particles: G.particles.length }); }, 3000);
        function onScreen_(e) { return e.x > G.cam.x && e.x < G.cam.x + viewW() && e.y > G.cam.y && e.y < G.cam.y + viewH(); }
      })`);
      console.log("perf " + JSON.stringify(r));
    }
    const errs = b.logs.filter((l) => /^\[error\]/.test(l));
    console.log(errs.length ? "console errors:\n" + errs.join("\n") : "no console errors");
  } catch (e) { console.error(String(e && e.stack || e)); code = 1; }
  await b.close();
  setTimeout(() => process.exit(code), 500);
})();
