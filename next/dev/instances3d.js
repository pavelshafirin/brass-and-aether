// Every instance the 3D view pushes is drawn: a real game in headless Firefox (dev/play.js), N of one kind spawned
// in view at once, then M more one at a time (each kind's batches start at 16 and grow by doubling), and after each
// step the actor layer's audit() (view3d/actors.js): per kind, instances pushed this frame against those the GPU is
// asked to draw (three.js clamps an instanced geometry's draws at a cached _maxInstanceCount: rig.js makeBatch must
// reset it on every regrow, or the 17th unit on shows its ring and bar with no figure). Exit code 1 on any shortfall.
//   node dev/instances3d.js [--kinds engineer,rifleman:concord,sprig:court] [--n 40] [--m 40]
//        [--base http://localhost:8311/] [--port 9481] [--shot dir]
"use strict";
const path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
(async () => {
  const a = process.argv.slice(2), o = {};
  for (let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, "")] = a[i + 1];
  const kinds = (o.kinds || "engineer:concord,sprig:court").split(","), N = +(o.n || 40), M = +(o.m || 40);
  const base = o.base || "http://localhost:8311/", port = +(o.port || 9481);
  let bad = 0;
  for (const spec of kinds) {
    const [kind, faction = "concord"] = spec.split(":");
    const b = await startGame({ base, query: "?view=3d", map: "CF", ais: 1, faction, dev: true, size: "1280x720", port });
    const ev = async (js) => JSON.parse(await b.eval(`JSON.stringify((() => { ${js} })())`));
    try {
      for (let i = 0; i < 300; i++) { if (await b.eval("!!(G && G.tick > 30 && V3B.mod && V3B.mod.S && V3B.mod.S.actors && V3B.mod.S.actors.audit)")) break; await b.wait(500); }
      // (boss: true lets the sim's dev spawn make a boss kind, the Dragon or the Landship; an ordinary kind ignores it)
      await ev(`const h = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld); window.H0 = h; G.cam.z = 0.8; centerOn(h.x + 200, h.y + 200);
        cmd({ c: 'dev', spawn: '${kind}', n: ${N}, x: h.x + 200, y: h.y + 150, boss: true }); return 1;`);
      const check = async (step) => {
        await b.wait(2500);
        const r = await ev(`const A = V3B.mod.S.actors.audit(); let live = 0; for (const e of G.ents.values()) if (e.kind === '${kind}') live++; return { live, a: A['${kind}'] || null, all: A };`);
        const short = Object.entries(r.all).filter(([, v]) => v.drawn < v.pushed || v.shadowDrawn < v.shadowPushed);
        console.log(`${kind} ${step}: ${r.live} alive, ${r.a ? `${r.a.inView} in view, ${r.a.pushed} pushed${r.a.see ? ` (${r.a.see} see-through)` : ""}, ${r.a.drawn} drawn (shadow ${r.a.shadowPushed} / ${r.a.shadowDrawn})` : "no batch"}` + (short.length ? "  NOT DRAWN: " + short.map(([k, v]) => `${k} ${v.drawn}/${v.pushed}`).join(", ") : "  ok"));
        if (short.length || !r.a) bad++;
        if (o.shot) await b.shot(path.join(o.shot, `${kind}-${step}.png`));
      };
      await check("after " + N);
      for (let i = 0; i < M; i++) { await ev(`cmd({ c: 'dev', spawn: '${kind}', n: 1, x: H0.x + 200 + ${(i % 8) * 20}, y: H0.y + 260 + ${Math.floor(i / 8) * 20}, boss: true }); return 1;`); await b.wait(200); }
      await check("after " + (N + M));
    } catch (err) { console.log(kind + " FAILED " + err.message); bad++; } finally { await b.close(); }
  }
  console.log(bad ? "FAIL" : "PASS");
  process.exit(bad ? 1 : 0);
})();
