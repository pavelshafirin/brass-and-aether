// Plays the co-op mission in headless Firefox (dev/ffx.js) with Automatons driving both seats, and takes screenshots
// along the way: the room in co-op mode, the objective panel, a train passing, a wave arriving, the end screen.
// The repo must be served over http (python3 -m http.server 8105).
//   node dev/coop_shots.js --base http://localhost:8105/ --port 9315 --out /tmp/coop --level casual [--minutes 30] [--only lobby]
// Game time is real time, so a whole mission takes 20 to 30 minutes. Files: <out>/lobby.png, start.png, wave-N.png,
// train-N.png, courier-N.png, minute-NN.png (every other minute), over.png. Console errors are printed at the end.
"use strict";
const fs = require("fs"), path = require("path");
const { launch } = require("./ffx.js");
const a = process.argv.slice(2), o = { base: "http://localhost:8105/", port: "9315", out: "/tmp/coop", level: "casual", minutes: "32", size: "1440x900" };
for (let i = 0; i < a.length; i++) o[a[i].replace(/^--/, "")] = a[i + 1] && !a[i + 1].startsWith("--") ? a[++i] : true;

(async () => {
  fs.mkdirSync(o.out, { recursive: true });
  const [w, h] = o.size.split("x").map(Number);
  const b = await launch({ port: Number(o.port), width: w, height: h });
  let code = 0;
  const shot = (name) => b.shot(path.join(o.out, name + ".png"));
  try {
    await b.goto(o.base + "?lobby=old");          // (the root hands over to the new menu)
    await b.eval(`(document.getElementById("nameInput").value = "Tester", document.getElementById("connectBtn").click(), 1)`);
    await b.wait(800);
    await b.eval(`(document.getElementById("coopBtn").click(), 1)`);          // the title menu's Co-op Mission
    for (let i = 0; i < 50 && !(await b.eval(`!!(roomState && roomState.coop)`)); i++) await b.wait(200);
    await b.eval(`(send({ t: "addAI" }), 1)`);
    for (let i = 0; i < 50 && !(await b.eval(`roomState.slots.length === 2`)); i++) await b.wait(200);
    await b.eval(`(send({ t: "faction", i: 1, faction: "court" }), send({ t: "aiLevel", i: 1, level: "hard" }), send({ t: "difficulty", level: ${JSON.stringify(o.level)} }), 1)`);
    await b.wait(500);
    console.log("room:", JSON.stringify(await b.eval(`({ mode: !!roomState.coop, diff: roomState.coop && roomState.coop.diff, slots: roomState.slots.map((s) => s.name + "/" + s.faction), map: roomState.map })`)));
    await shot("lobby");
    if (o.only === "lobby") throw null;
    await b.eval(`(send({ t: "start", auto: true }), 1)`);
    for (let i = 0; i < 150; i++) { await b.wait(200); if (await b.eval(`!!(typeof G !== "undefined" && G && G.tick > 0)`)) break; }
    await b.wait(2500);
    await shot("start");
    const seen = { train: 0, wave: 0, courier: 0, minute: 0 };
    let lastWave = -1e9;
    const until = Date.now() + Number(o.minutes) * 60000;
    while (Date.now() < until) {
      await b.wait(1000);
      const st = await b.eval(`(() => { if (!G) return { gone: 1 }; const c = G.coop, s = c && c.st; if (!s) return { tick: G.tick, over: G.over };
        const tr = s.tr.map((t) => { const e = G.ents.get(t[0]); return e ? [Math.round(e.x), Math.round(e.y), Math.round(100 * e.hp / e.maxhp)] : null; }).filter(Boolean);
        const cu = s.b[2] != null && G.ents.get(s.b[2]) ? [G.ents.get(s.b[2]).x, G.ents.get(s.b[2]).y] : null;
        let foe = null, fd = 1e18; const hall = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld && D.buildings[e.kind].townhall);
        if (hall) for (const e of G.ents.values()) if (e.owner === c.info.foe && !e.isBld && !D.units[e.kind].rail) { const d = Math.hypot(e.x - hall.x, e.y - hall.y); if (d < fd) { fd = d; foe = [e.x, e.y]; } }
        return { tick: G.tick, over: G.over, d: s.d, x: s.x, tr, cu, foe, fd: Math.round(fd / 32) }; })()`);
      if (st.gone) break;
      if (st.over) { await b.wait(1500); await shot("over"); console.log("over at tick", st.tick, "destroyed", st.d, "escaped", st.x); break; }
      const min = Math.floor(st.tick / 1800);
      if (min >= seen.minute + 2) { seen.minute = min; await shot("minute-" + String(min).padStart(2, "0")); }
      // a train about a third of the way across, with the camera on it
      if (st.tr && st.tr.length && seen.trainAt !== st.d + st.x && st.tr[0][0] > 1100 && st.tr[0][0] < 3500) {
        seen.trainAt = st.d + st.x;
        await b.eval(`(centerOn(${st.tr[0][0]}, ${st.tr[0][1]}), 1)`); await b.wait(400);
        await shot("train-" + (++seen.train));
      }
      if (st.cu && seen.courierAt !== Math.floor(st.tick / 3000)) { seen.courierAt = Math.floor(st.tick / 3000); await b.eval(`(centerOn(${st.cu[0]}, ${st.cu[1]}), 1)`); await b.wait(400); await shot("courier-" + (++seen.courier)); }
      // raiders close to our base
      if (st.foe && st.fd < 13 && st.tick - lastWave > 2400) { lastWave = st.tick; await b.eval(`(centerOn(${st.foe[0]}, ${st.foe[1]}), 1)`); await b.wait(400); await shot("wave-" + (++seen.wave)); }
    }
  } catch (e) { if (e) { console.error(String(e && e.stack || e)); code = 1; } }
  const errs = b.logs.filter((l) => /^\[error\]/.test(l));
  console.log(errs.length ? "console errors:\n" + [...new Set(errs)].slice(0, 30).join("\n") : "no console errors");
  await b.close();
  setTimeout(() => process.exit(code), 500);
})();
