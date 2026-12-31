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
