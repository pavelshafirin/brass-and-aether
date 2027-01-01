// A player's actions, scripted, for dev/hitch3d.js --scenario: what the owner does when he feels a freeze (placing
// buildings, scrolling and zooming, the Dragon taking off, every unit's first attack, cast and death), done through the
// page's own input (real mouse moves, keys and wheel through dev/ffx.js, and the commands game.js would send), each
// step labelled on the recorder (HITCH.mark), so a frame gap is reported with what the player was doing.
// A scenario is async (c) => {}, c = { b (the browser), ev (page JS -> value), mark, W, H, wait }; a --dev game.
"use strict";

// (the player's seat's worker and town hall, and his side)
const ME = `(() => { const mine = [...G.ents.values()].filter((e) => e.owner === G.me);
  const w = mine.find((e) => e.kind === "engineer" || e.kind === "sprig"), h = mine.find((e) => e.isBld && D.buildings[e.kind] && D.buildings[e.kind].townhall);
  return { w: w ? w.id : null, wx: w ? w.x : 0, wy: w ? w.y : 0, hx: h ? h.x : G.w * T / 2, hy: h ? h.y : G.h * T / 2, fac: w ? D.units[w.kind].faction : "concord", mw: G.w * T, mh: G.h * T }; })()`;

// a sweep of the mouse over the middle of the screen, n moves over about ms
async function sweep(c, n, ms) {
  for (let i = 0; i < n; i++) {
    const f = i / Math.max(1, n - 1), a = f * Math.PI * 3;
    await c.b.move(c.W * (0.5 + 0.35 * Math.cos(a) * (0.4 + 0.6 * f)), c.H * (0.42 + 0.25 * Math.sin(a * 1.3)));
    await c.wait(ms / n);
  }
}
// hold an arrow key (the game's own key state) for ms
async function hold(c, key, ms) { await c.ev(`(G.keys[${JSON.stringify(key)}] = true, 1)`); await c.wait(ms); await c.ev(`(G.keys[${JSON.stringify(key)}] = false, 1)`); }

const S = {};

// 1. building placement: a worker selected, the build menu open, each kind of the player's side picked in turn, its
// ghost moved across the ground (with the camera scrolled under it), then placed or cancelled
S.build = async (c) => {
  await c.ev(`(cmd({ c: "dev", give: { coal: 90000, aether: 90000 } }), cmd({ c: "dev", ai: false }), 1)`);
  const me = await c.ev(ME);
  const kinds = await c.ev(`Object.keys(D.buildings).filter((k) => D.buildings[k].faction === ${JSON.stringify(me.fac)} && !D.buildings[k].boss && !D.buildings[k].townhall)`);
  let i = 0;
  for (const k of kinds.concat(kinds.slice(0, 3))) {   // (then the first three again: a second use of a warmed kind)
    const again = i >= kinds.length;
    await c.ev(`(centerOn(${me.hx}, ${me.hy}), 1)`);
    await c.wait(600);
    c.mark("build:" + k + (again ? " (again)" : ""));
    await c.ev(`(setSel([${me.w}]), G.menu = "build", 1)`);
    await c.wait(250);
    await c.ev(`(G.mode = { type: "build", kind: ${JSON.stringify(k)} }, 1)`);
    await sweep(c, 24, 2400);
    // (the ghost carried while the screen scrolls under it, as when looking for room)
    await c.b.move(c.W * 0.6, c.H * 0.45);
    await hold(c, ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"][i % 4], 1200);
    await sweep(c, 10, 800);
    await c.ev(`(centerOn(${me.hx}, ${me.hy}), 1)`);
    await c.wait(300);
    if (i % 2 === 0) {
      // place it a few tiles off the hall (left click; may be refused: the ghost and the verdict are what is measured)
      const sx = c.W * (0.38 + 0.08 * (i % 4)), sy = c.H * (0.3 + 0.05 * (i % 3));
      await c.b.move(sx - 30, sy); await c.wait(150); await c.b.click(sx, sy);
    } else await c.b.key("");     // Escape: cancelled
    await c.wait(900);
    i++;
  }
  c.mark("build:done");
  await c.ev(`(G.mode = null, G.menu = "main", setSel([]), 1)`);
};

// 2. scrolling: arrow keys, the screen's edges, a middle-button drag, jumps to far corners (a minimap click), the wheel
S.scroll = async (c) => {
  const me = await c.ev(ME);
  c.mark("scroll:keys");
  for (const [k, ms] of [["ArrowRight", 3000], ["ArrowDown", 2500], ["ArrowLeft", 3500], ["ArrowUp", 3000], ["ArrowRight", 2000]]) await hold(c, k, ms);
  c.mark("scroll:edges");
  for (const [x, y] of [[c.W - 1, c.H * 0.4], [c.W * 0.5, 1], [1, c.H * 0.4], [c.W * 0.5, c.H - 1]]) { await c.b.move(x, y); await c.wait(2500); }
  await c.b.move(c.W / 2, c.H * 0.45);
  c.mark("scroll:drag");
  for (let i = 0; i < 8; i++) {
    const dx = (i % 2 ? -1 : 1) * c.W * 0.35, dy = (i % 3 - 1) * c.H * 0.2, x0 = c.W / 2, y0 = c.H * 0.45;
    await c.b.act([{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", x: Math.round(x0), y: Math.round(y0) }, { type: "pointerDown", button: 1 },
      { type: "pointerMove", x: Math.round(x0 + dx), y: Math.round(y0 + dy), duration: 600 }, { type: "pointerUp", button: 1 }] }]);
    await c.wait(200);
  }
  c.mark("scroll:jumps");
  for (const [fx, fy] of [[0.1, 0.1], [0.9, 0.9], [0.9, 0.1], [0.1, 0.9], [0.5, 0.5], [0.95, 0.5], [0.05, 0.5], [0.5, 0.05], [0.5, 0.95]]) {
    await c.ev(`(centerOn(${fx * me.mw}, ${fy * me.mh}), 1)`); await c.wait(900);
  }
  c.mark("scroll:zoom");
  await c.ev(`(centerOn(${me.hx}, ${me.hy}), 1)`);
  for (let i = 0; i < 16; i++) {
    await c.b.act([{ type: "wheel", id: "w", actions: [{ type: "scroll", x: Math.round(c.W * 0.5), y: Math.round(c.H * 0.45), deltaX: 0, deltaY: (Math.floor(i / 4) % 2 ? -1 : 1) * 240 }] }]);
    await c.wait(350);
  }
  c.mark("scroll:zoom+keys");
  for (let i = 0; i < 6; i++) {
    await c.b.act([{ type: "wheel", id: "w", actions: [{ type: "scroll", x: Math.round(c.W * 0.5), y: Math.round(c.H * 0.45), deltaX: 0, deltaY: (i % 2 ? -1 : 1) * 480 }] }]);
    await hold(c, ["ArrowRight", "ArrowDown", "ArrowLeft"][i % 3], 1500);
  }
  c.mark("scroll:done");
};

// 3. the Elder Dragon: spawned for the player, then take-off, flight, an attack, landing, a Roar and an Inferno Sweep,
// three times, the camera following it
S.dragon = async (c) => {
  const me = await c.ev(ME);
  await c.ev(`(cmd({ c: "dev", ai: false }), 1)`);
  c.mark("dragon:spawn");
  await c.ev(`(cmd({ c: "dev", spawn: "dragon", boss: true, x: ${me.hx + 260}, y: ${me.hy + 200} }), centerOn(${me.hx + 260}, ${me.hy + 200}), 1)`);
  await c.wait(3000);
  const id = await c.ev(`(() => { const d = [...G.ents.values()].find((e) => e.kind === "dragon" && e.owner === G.me); return d ? d.id : null; })()`);
  if (id == null) { c.mark("dragon:none"); return; }
  const follow = async (ms) => { for (let t = 0; t < ms; t += 250) { await c.ev(`(() => { const d = G.ents.get(${id}); if (d) centerOn(d.x, d.y); return 1; })()`); await c.wait(250); } };
  const enemy = await c.ev(`(() => { const e = [...G.ents.values()].find((e) => e.owner !== G.me && e.isBld && e.owner >= 0 && D.buildings[e.kind] && D.buildings[e.kind].townhall); return e ? [e.x, e.y, e.owner] : [${me.mw / 2}, ${me.mh / 2}, 1]; })()`);
  for (let r = 0; r < 3; r++) {
    const lab = (s) => c.mark("dragon:" + s + (r ? " #" + (r + 1) : ""));
    lab("land"); await c.ev(`(setSel([${id}]), cmd({ c: "flight", ids: [${id}] }), 1)`); await follow(5000);
    lab("roar"); await c.ev(`(cmd({ c: "roar", ids: [${id}] }), 1)`); await follow(3000);
    lab("takeoff"); await c.ev(`(cmd({ c: "flight", ids: [${id}] }), 1)`); await follow(5000);
    lab("fly"); { const tx = r % 2 ? me.hx : (me.hx + enemy[0]) / 2, ty = r % 2 ? me.hy : (me.hy + enemy[1]) / 2; await c.ev(`(cmd({ c: "move", ids: [${id}], x: ${tx}, y: ${ty} }), 1)`); }
    await follow(6000);
    lab("attack");
    await c.ev(`(() => { const d = G.ents.get(${id}); if (!d) return 0; cmd({ c: "dev", spawn: "rifleman", n: 12, owner: ${enemy[2]}, x: d.x + 160, y: d.y + 60 }); cmd({ c: "dev", spawn: "walker", n: 4, owner: ${enemy[2]}, x: d.x + 200, y: d.y - 60 }); cmd({ c: "amove", ids: [${id}], x: d.x + 180, y: d.y }); return 1; })()`);
    await follow(6000);
    lab("inferno"); await c.ev(`(() => { const d = G.ents.get(${id}); if (d) cmd({ c: "inferno", ids: [${id}], x: d.x + 200, y: d.y + 40 }); return 1; })()`); await follow(5000);
  }
  c.mark("dragon:done");
};

// 3b. the Elder Dragon's flight changes one by one (the owner's note 70: "lots of lag when I made the dragon take off"):
// spawned on the wing and left to arrive, then its first landing and first take-off after load (by the F key on the
// selected Dragon, as a player does), a second landing and take-off, its breath on a crowd from the air and landed,
// a take-off among 150 units on screen, and one at night; the camera following it. Each step labelled "fl:..."
S.flights = async (c) => {
  const me = await c.ev(ME);
  await c.ev(`(cmd({ c: "dev", ai: false }), 1)`);
  const foe = await c.ev(`[...new Set([...G.ents.values()].filter((e) => e.owner >= 0 && e.owner !== G.me && e.isBld).map((e) => e.owner))][0] ?? 1`);
  // (a field toward the middle of the map, open ground, a little way out of our base)
  const fx = me.hx + (me.mw / 2 - me.hx) * 0.35, fy = me.hy + (me.mh / 2 - me.hy) * 0.35;
  c.mark("fl:spawn");
  await c.ev(`(cmd({ c: "dev", spawn: "dragon", boss: true, x: ${fx}, y: ${fy} }), centerOn(${fx}, ${fy}), 1)`);
  await c.wait(3000);
  const id = await c.ev(`(() => { const d = [...G.ents.values()].find((e) => e.kind === "dragon" && e.owner === G.me); return d ? d.id : null; })()`);
  if (id == null) { c.mark("fl:none"); return; }
  const follow = async (ms) => { for (let t = 0; t < ms; t += 250) { await c.ev(`(() => { const d = G.ents.get(${id}); if (d) centerOn(d.x, d.y); return 1; })()`); await c.wait(250); } };
  const landed = () => c.ev(`(() => { const d = G.ents.get(${id}); return !!(d && (d.fl & (1 << 23))); })()`);
  // the F key on the selected Dragon (game.js's command card: Land / Take Off)
  const flip = async (lab, want) => { if (!(await c.ev(`!!G.ents.get(${id})`))) { console.log("  " + lab + ": the Dragon is dead"); return; } await c.ev(`(setSel([${id}]), 1)`); await c.wait(300); c.mark(lab); await c.b.key("f"); await follow(5000);
    const ok = (await landed()) === want; if (!ok) { await c.ev(`(cmd({ c: "flight", ids: [${id}] }), 1)`); await follow(4000); }
    console.log("  " + lab + (ok ? ": done by the key" : ": the key missed, by the command: " + ((await landed()) === want ? "done" : "FAILED"))); };
  c.mark("fl:arrive"); await follow(8000);
  await flip("fl:land 1", true);
  await flip("fl:takeoff 1 (first)", false);
  c.mark("fl:fly"); await c.ev(`(cmd({ c: "move", ids: [${id}], x: ${fx + 200}, y: ${fy + 100} }), 1)`); await follow(5000);
  await flip("fl:land 2", true);
  await flip("fl:takeoff 2", false);
  // the breath on a crowd: from the air, then landed (its landed breath is another weapon). The crowd cannot shoot up
  // (Flame Troopers and Dire Wolves), so the Dragon lives through it and the take-offs after it are real ones
  const crowd = async (dx) => c.ev(`(() => { const d = G.ents.get(${id}); if (!d) return 0;
    cmd({ c: "dev", spawn: "flamer", n: 20, owner: ${foe}, x: d.x + ${dx}, y: d.y + 40 }); cmd({ c: "dev", spawn: "wolf", n: 20, owner: ${foe}, x: d.x + ${dx}, y: d.y - 40 }); return 1; })()`);
  c.mark("fl:crowd spawn"); await crowd(170); await c.ev(`cmd({ c: "dev", as: ${foe}, cmd: { c: "stop", ids: [...G.ents.values()].filter((e) => e.owner === ${foe} && !e.isBld).map((e) => e.id) } })`).catch(() => 0); await follow(1500);
  c.mark("fl:breath air"); await c.ev(`(() => { const d = G.ents.get(${id}); if (d) cmd({ c: "amove", ids: [${id}], x: d.x + 170, y: d.y }); return 1; })()`); await follow(7000);
  await flip("fl:land 3 (fight)", true);
  c.mark("fl:crowd spawn 2"); await crowd(110); await follow(1000);
  c.mark("fl:breath landed"); await c.ev(`(() => { const d = G.ents.get(${id}); if (d) cmd({ c: "amove", ids: [${id}], x: d.x + 110, y: d.y }); return 1; })()`); await follow(8000);
  // 150 units of ours round it, idle, both sides' kinds, then a take-off among them
  c.mark("fl:150 spawn");
  await c.ev(`(() => { const d = G.ents.get(${id}); if (!d) return 0; const ks = ["rifleman", "flamer", "walker", "spider", "ironclad", "archer", "sentinel", "wolf", "boar", "spitter"];
    ks.forEach((k, i) => { const a = i / ks.length * Math.PI * 2; cmd({ c: "dev", spawn: k, n: 15, x: d.x + Math.cos(a) * 190, y: d.y + Math.sin(a) * 150 }); }); return 1; })()`);
  await follow(6000);
  if (!(await landed())) await flip("fl:land 4 (crowd)", true);
  await flip("fl:takeoff 3 (150 units)", false);
  await flip("fl:land 5 (crowd)", true);
  await flip("fl:takeoff 4 (150 units)", false);
  // at night
  c.mark("fl:night"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("night") : 0, 1)`); await follow(5000);
  await flip("fl:land 6 (night)", true);
  await flip("fl:takeoff 5 (night)", false);
  c.mark("fl:day"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod(null) : 0, 1)`); await follow(4000);
  c.mark("fl:done");
};

// 4. everything first used in play: each combat kind of both sides spawned for both seats facing each other (its
// first sight, walk, attack, hit and death), the casters' abilities, a big fight, the time of day turned
S.firsts = async (c) => {
  const me = await c.ev(ME);
  await c.ev(`(cmd({ c: "dev", ai: false }), cmd({ c: "dev", give: { coal: 90000, aether: 90000 } }), 1)`);
  const foe = await c.ev(`[...new Set([...G.ents.values()].filter((e) => e.owner >= 0 && e.owner !== G.me && e.isBld).map((e) => e.owner))][0] ?? 1`);
  const kinds = await c.ev(`Object.keys(D.units).filter((k) => ["concord", "court"].includes(D.units[k].faction) && !D.units[k].boss && k !== "mite")`);
  // a field between the bases, toward ours
  const fx = me.hx + (me.mw / 2 - me.hx) * 0.5, fy = me.hy + (me.mh / 2 - me.hy) * 0.5;
  await c.ev(`(Object.keys(D.upgrades).forEach((r) => cmd({ c: "dev", research: r })), 1)`);
  for (const k of kinds) {
    c.mark("firsts:" + k);
    await c.ev(`(centerOn(${fx}, ${fy}), cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: 3, x: ${fx - 120}, y: ${fy} }), cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: 3, owner: ${foe}, x: ${fx + 120}, y: ${fy} }), 1)`);
    await c.wait(700);
    await c.ev(`(() => { const a = [...G.ents.values()].filter((e) => !e.isBld && e.kind === ${JSON.stringify(k)} && Math.hypot(e.x - ${fx}, e.y - ${fy}) < 400);
      const m = a.filter((e) => e.owner === G.me).map((e) => e.id), t = a.filter((e) => e.owner !== G.me).map((e) => e.id);
      if (m.length) cmd({ c: "amove", ids: m, x: ${fx + 140}, y: ${fy} }); if (t.length) cmd({ c: "dev", as: ${foe}, cmd: { c: "amove", ids: t, x: ${fx - 140}, y: ${fy} } }); return 1; })()`);
    await c.wait(3800);
  }
  // the casters' abilities, at the enemy's side of the field
  c.mark("firsts:casts");
  for (const [k, ab] of [["oracle", "thornwall"], ["oracle", "bloomheal"], ["stormcaller", "lightning"], ["thornweaver", "roots"], ["thornweaver", "blight"], ["thornweaver", "entangle"], ["veilblade", "mirror"], ["sprig", "bloomseed"]]) {
    c.mark("firsts:cast " + ab);
    await c.ev(`(() => { cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: 2, x: ${fx - 60}, y: ${fy + 80} }); return 1; })()`);
    await c.wait(500);
    await c.ev(`(() => { const ids = [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === ${JSON.stringify(k)}).map((e) => e.id); cmd({ c: ${JSON.stringify(ab)}, ids, x: ${fx + 100}, y: ${fy + 40} }); return 1; })()`);
    await c.wait(2500);
  }
  for (const [k, ab] of [["sniper", "camo"], ["behemoth", "stomp"], ["sniper", "snipe"], ["landship", "overdrive"]]) {
    c.mark("firsts:cast " + ab);
    await c.ev(`(() => { cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: 1, boss: true, x: ${fx - 60}, y: ${fy - 80} }); return 1; })()`);
    await c.wait(600);
    await c.ev(`(() => { const ids = [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === ${JSON.stringify(k)}).map((e) => e.id); const t = [...G.ents.values()].find((e) => e.owner !== G.me && e.owner >= 0 && !e.isBld);
      cmd({ c: ${JSON.stringify(ab)}, ids, x: t ? t.x : ${fx + 100}, y: t ? t.y : ${fy}, tid: t ? t.id : null }); return 1; })()`);
    await c.wait(2500);
  }
  c.mark("firsts:battle");
  for (const k of kinds.slice(0, 12)) await c.ev(`(cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: 4, owner: ${foe}, x: ${fx + 200}, y: ${fy + 40} }), 1)`);
  await c.ev(`(() => { const a = [...G.ents.values()].filter((e) => !e.isBld && e.owner >= 0 && Math.hypot(e.x - ${fx}, e.y - ${fy}) < 700);
    cmd({ c: "amove", ids: a.filter((e) => e.owner === G.me).map((e) => e.id), x: ${fx + 200}, y: ${fy} }); cmd({ c: "dev", as: ${foe}, cmd: { c: "amove", ids: a.filter((e) => e.owner !== G.me).map((e) => e.id), x: ${fx - 200}, y: ${fy} } }); return 1; })()`);
  await c.wait(15000);
  c.mark("firsts:dusk"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("dusk") : 0, 1)`); await c.wait(5000);
  c.mark("firsts:night"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("night") : 0, 1)`); await c.wait(5000);
  c.mark("firsts:day"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod(null) : 0, 1)`); await c.wait(5000);
  c.mark("firsts:done");
};

// 4b. other things done for the first time in a game, one at a time with a quiet moment between (each step labelled
// "ev:..."): the Landship's first shot, a Dreadnought's death, a Thornwall, a storm, a Stomp, a building's collapse,
// enemy tracks in the snow (on a snow map), the lamps lit at night, and long camera jumps to each corner of the map (the
// far scenery coming into view at that quality). Nothing of these kinds is on the field before its step.
S.events = async (c) => {
  const me = await c.ev(ME);
  await c.ev(`(cmd({ c: "dev", ai: false }), cmd({ c: "dev", give: { coal: 90000, aether: 90000 } }), 1)`);
  const foe = await c.ev(`[...new Set([...G.ents.values()].filter((e) => e.owner >= 0 && e.owner !== G.me && e.isBld).map((e) => e.owner))][0] ?? 1`);
  const fx = me.hx + (me.mw / 2 - me.hx) * 0.4, fy = me.hy + (me.mh / 2 - me.hy) * 0.4;
  const at = (x, y) => c.ev(`(centerOn(${x}, ${y}), 1)`);
  const mine = (k) => `[...G.ents.values()].filter((e) => e.owner === G.me && e.kind === ${JSON.stringify(k)}).map((e) => e.id)`;
  const theirs = (k) => `[...G.ents.values()].filter((e) => e.owner === ${foe} && e.kind === ${JSON.stringify(k)}).map((e) => e.id)`;
  const spawn = (k, n, owner, x, y, boss) => c.ev(`(cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: ${n}, owner: ${owner}, x: ${x}, y: ${y}${boss ? ", boss: true" : ""} }), 1)`);
  // (the field cleared of everything spawned so far: the next step's kinds alone on it; killed by a heavy spawn of
  // the other side would add deaths to the step, so each step uses a new patch of ground instead)
  // (a house put up now by our workers, for the collapse step later: a game starts with the town hall alone)
  await c.ev(`(() => { const ws = [...G.ents.values()].filter((e) => e.owner === G.me && (e.kind === "engineer" || e.kind === "sprig")), k = ${JSON.stringify(me.fac)} === "court" ? "lanternshroom" : "tenement";
    const hx = Math.floor(${me.hx} / T), hy = Math.floor(${me.hy} / T); ws.slice(0, 6).forEach((w, i) => { const a = i * 1.05; cmd({ c: "build", ids: [w.id], kind: k, tx: hx + Math.round(Math.cos(a) * 7), ty: hy + Math.round(Math.sin(a) * 7) }); }); return 1; })()`);
  let step = 0; const patch = () => { const k = step++, a = k * 2.1; return [fx + Math.cos(a) * 180 * (1 + k * 0.15), fy + Math.sin(a) * 140 * (1 + k * 0.15)]; };
  await at(fx, fy); await c.wait(4000);
  { const [x, y] = patch(); await at(x, y); c.mark("ev:landship spawn"); await spawn("landship", 1, "G.me", x - 140, y, true); await c.wait(6000);
    await spawn("ironclad", 4, foe, x + 220, y, false); await c.wait(500);
    c.mark("ev:landship first shot"); await c.ev(`(cmd({ c: "amove", ids: ${mine("landship")}, x: ${x + 220}, y: ${y} }), cmd({ c: "dev", as: ${foe}, cmd: { c: "stop", ids: ${theirs("ironclad")} } }), 1)`); await c.wait(9000); }
  { const [x, y] = patch(); await at(x, y); c.mark("ev:dreadnought spawn"); await spawn("dreadnought", 1, foe, x + 60, y, false); await spawn("walker", 12, "G.me", x - 120, y, false); await spawn("rifleman", 25, "G.me", x - 120, y + 80, false); await c.wait(5000);
    c.mark("ev:dreadnought death"); await c.ev(`(cmd({ c: "attack", ids: ${mine("walker")}.concat(${mine("rifleman")}), tid: ${theirs("dreadnought")}[0] }), 1)`); await c.wait(14000); }
  { const [x, y] = patch(); await at(x, y); c.mark("ev:casters spawn"); await spawn("oracle", 1, "G.me", x - 60, y, false); await spawn("stormcaller", 2, "G.me", x - 60, y + 60, false); await spawn("behemoth", 1, "G.me", x - 60, y - 70, false); await spawn("rifleman", 12, foe, x + 150, y, false); await c.wait(5000);
    await c.ev(`(cmd({ c: "dev", as: ${foe}, cmd: { c: "stop", ids: ${theirs("rifleman")} } }), 1)`);
    c.mark("ev:thornwall"); await c.ev(`(cmd({ c: "thornwall", ids: ${mine("oracle")}, x: ${x + 70}, y: ${y} }), 1)`); await c.wait(4000);
    c.mark("ev:storm"); await c.ev(`(cmd({ c: "lightning", ids: ${mine("stormcaller")}, x: ${x + 150}, y: ${y} }), 1)`); await c.wait(5000);
    c.mark("ev:stomp"); await c.ev(`(() => { const t = [...G.ents.values()].find((e) => e.owner === ${foe} && !e.isBld); cmd({ c: "stomp", ids: ${mine("behemoth")}, x: t ? t.x : ${x + 150}, y: t ? t.y : ${y}, tid: t ? t.id : null }); return 1; })()`); await c.wait(6000); }
  { // a building of ours brought down by the other side's rocketeers (the smallest one we have)
    const b = await c.ev(`(() => { const bs = [...G.ents.values()].filter((e) => e.owner === G.me && e.isBld && !(D.buildings[e.kind] || {}).townhall).sort((a, b) => a.maxhp - b.maxhp); const e = bs[0]; return e ? [e.id, e.x, e.y] : null; })()`);
    if (b) { await at(b[1], b[2]); c.mark("ev:collapse spawn"); await spawn("rocketeer", 30, foe, b[1] + 160, b[2], false); await c.wait(2000);
      c.mark("ev:building collapse"); await c.ev(`(cmd({ c: "dev", as: ${foe}, cmd: { c: "attack", ids: ${theirs("rocketeer")}, tid: ${b[0]} } }), 1)`); await c.wait(16000); } }
  { // the other side's units walking across ground we see (enemy tracks in the snow, snapshot tr, on a snow map)
    const [x, y] = patch(); await at(x, y); await spawn("ironclad", 6, foe, x + 200, y - 100, false); await spawn("wolf", 10, foe, x + 200, y + 60, false); await c.wait(2500);
    c.mark("ev:enemy tracks"); await c.ev(`(cmd({ c: "dev", as: ${foe}, cmd: { c: "move", ids: ${theirs("ironclad")}.concat(${theirs("wolf")}), x: ${x - 250}, y: ${y} } }), 1)`); await c.wait(9000); }
  c.mark("ev:dusk"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("dusk") : 0, 1)`); await c.wait(5000);
  c.mark("ev:night lamps"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("night") : 0, 1)`); await c.wait(6000);
  c.mark("ev:day"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod(null) : 0, 1)`); await c.wait(4000);
  // long jumps: each corner of the map, then the middle, then home (a minimap click's jump)
  const m = 6 * 32;
  for (const [nm, x, y] of [["NW", m, m], ["NE", me.mw - m, m], ["SE", me.mw - m, me.mh - m], ["SW", m, me.mh - m], ["middle", me.mw / 2, me.mh / 2], ["home", me.hx, me.hy]]) {
    c.mark("ev:jump " + nm); await at(x, y); await c.wait(4000);
  }
  c.mark("ev:done");
};

// 6. the camera moved far at once and across the whole map (owner's notes 60 and 72: freezes "moving screen around"):
// jumps corner to corner (a minimap click, a hotkey: each corner first seen, then seen again), steady scrolling with an
// arrow key from one side of the map to the other and back, middle-button drags across it, then night falling (the
// lamps coming on) and a jump at night. Each step labelled "jumps:..."; dev/hitch3d.js prints per step the frames over
// 33 / 50 / 100 ms, the worst, the largest upload in one frame and the scenery's longest update.
S.jumps = async (c) => {
  const me = await c.ev(ME);
  await c.ev(`(cmd({ c: "dev", ai: false }), 1)`);
  const at = (x, y) => c.ev(`(centerOn(${x}, ${y}), 1)`);
  const cam = () => c.ev(`[G.cam.x, G.cam.y]`);
  const m = 6 * 32, W = me.mw, H = me.mh;
  await at(me.hx, me.hy); await c.wait(3000);
  const P = { NW: [m, m], NE: [W - m, m], SE: [W - m, H - m], SW: [m, H - m], mid: [W / 2, H / 2], N: [W / 2, m], S: [W / 2, H - m], E: [W - m, H / 2], Wst: [m, H / 2] };
  // (corner to corner across the diagonals first: the farthest jumps, every corner new; then the same again, seen before)
  for (const [round, list] of [["", ["NW", "SE", "NE", "SW", "mid", "N", "S", "E", "Wst"]], [" again", ["NW", "SE", "NE", "SW"]]]) {
    for (const k of list) { c.mark("jumps:jump" + round + " " + k); await at(...P[k]); await c.wait(2500); }
  }
  c.mark("jumps:jump home"); await at(me.hx, me.hy); await c.wait(2500);
  // steady scrolling with an arrow key from the west edge to the east and back, along the middle and a third down
  for (const [y, lab] of [[H / 2, "middle"], [H / 3, "third"]]) {
    c.mark("jumps:settle"); await at(m, y); await c.wait(2000);
    for (const [k, dir] of [["ArrowRight", 1], ["ArrowLeft", -1]]) {
      c.mark("jumps:scroll " + (dir > 0 ? "east" : "west") + " " + lab);
      await c.ev(`(G.keys[${JSON.stringify(k)}] = true, 1)`);
      let last = null;
      for (let i = 0; i < 120; i++) { await c.wait(250); const p = await cam(); if (last && Math.abs(p[0] - last[0]) < 1) break; last = p; }
      await c.ev(`(G.keys[${JSON.stringify(k)}] = false, 1)`);
    }
  }
  // middle-button drags across the map, back to back, west to east and back
  c.mark("jumps:settle"); await at(m, H * 0.6); await c.wait(2000);
  for (const dir of [1, -1]) {
    c.mark("jumps:drag " + (dir > 0 ? "east" : "west"));
    let last = null;
    for (let i = 0; i < 60; i++) {
      const x0 = c.W * (dir > 0 ? 0.85 : 0.15), x1 = c.W * (dir > 0 ? 0.15 : 0.85), y0 = c.H * 0.45;
      await c.b.act([{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", x: Math.round(x0), y: Math.round(y0) }, { type: "pointerDown", button: 1 },
        { type: "pointerMove", x: Math.round(x1), y: Math.round(y0), duration: 700 }, { type: "pointerUp", button: 1 }] }]);
      const p = await cam(); if (last && Math.abs(p[0] - last[0]) < 1) break; last = p;
    }
  }
  // night: the lamps coming on, then a jump at night (the lights placed anew) and back to day
  c.mark("jumps:settle"); await at(me.hx, me.hy); await c.wait(2000);
  c.mark("jumps:dusk"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("dusk") : 0, 1)`); await c.wait(4000);
  c.mark("jumps:night lamps"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod("night") : 0, 1)`); await c.wait(5000);
  c.mark("jumps:jump at night"); await at(...P.SE); await c.wait(2500); await at(...P.NW); await c.wait(2500);
  c.mark("jumps:day"); await c.ev(`(typeof OV !== "undefined" && OV.setTod ? OV.setTod(null) : 0, 1)`); await c.wait(3000);
  c.mark("jumps:done");
};

// 7. the first sight of every kind either side of this game can field (the players' factions, as the 3D view's
// loading prepares them: view3d/index.js more()), one at a time beside the camera, each step "kinds:<kind>": what
// went up to the GPU for it shows in the per-step table (largest upload in a frame)
S.kinds = async (c) => {
  const me = await c.ev(ME);
  await c.ev(`(cmd({ c: "dev", ai: false }), 1)`);
  const kinds = await c.ev(`(() => { const fs = new Set(G.players.map((p) => p && p.faction).filter(Boolean));
    return Object.keys(D.units).filter((k) => fs.has(D.units[k].faction) && !D.units[k].boss).concat(Object.keys(D.units).filter((k) => fs.has(D.units[k].faction) && D.units[k].boss)); })()`);
  const x = me.hx + (me.mw / 2 - me.hx) * 0.3, y = me.hy + (me.mh / 2 - me.hy) * 0.3;
  await c.ev(`(centerOn(${x}, ${y}), 1)`); await c.wait(3000);
  let i = 0;
  for (const k of kinds) {
    const a = i++ * 0.9, px = x + Math.cos(a) * 120, py = y + Math.sin(a) * 90;
    c.mark("kinds:" + k); await c.ev(`(cmd({ c: "dev", spawn: ${JSON.stringify(k)}, n: 1, owner: G.me, x: ${px}, y: ${py}, boss: !!D.units[${JSON.stringify(k)}].boss }), 1)`); await c.wait(1500);
  }
  c.mark("kinds:done");
};

// 5. a quality change in Settings during a battle (behind its veil): down to low, back to high
S.quality = async (c) => {
  for (const q of ["low", "high", "medium", "high"]) {
    c.mark("quality:" + q);
    await c.ev(`(V3B.setQuality(${JSON.stringify(q)}), 1)`);
    for (let i = 0; i < 120; i++) { await c.wait(250); if (!(await c.ev(`!!(V3 && V3.S && V3.S.applying)`).catch(() => false))) break; }
    c.mark("quality:" + q + " done"); await c.wait(3000);
  }
};

module.exports = S;
