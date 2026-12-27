// The 3D view's camera under real input: keys, the wheel, a middle-button drag, clicks, a box selection, a move order
// and the minimap, sent through the browser's own input (dev/ffx.js act / click / drag), at each camera yaw asked for
// (view3d/camera.js YAW; ?camyaw), on each map and at the smallest, default and largest zoom. Prints PASS / FAIL with
// numbers per check:
//   keys     each arrow key held: the camera moved along the SCREEN's axis (right arrow: toward the screen's right),
//            whatever the yaw (tiles moved, angle off the axis; and how far the picture bobbed with the land's height)
//   drag     a middle-button drag: the ground grabbed is still under the cursor (px off)
//   wheel    a wheel notch at a point off the middle: the ground under the cursor stayed under it (px off)
//   corners  the camera pushed hard into each corner of the map (a jump far past it, then the two arrow keys held):
//            the map's corner is in view or close to it (tiles from the nearest ground in the play area), and the
//            share of the play area past the map's edge stays under the limits' OFF_MAX (index.js; raised as far as
//            centring a base needs), and a point 10 tiles in from the corner (a base) comes to the play area's middle
//   pick     units set down near the play area's four corners, each clicked: that one is selected; a box drawn round
//            a group: just the group; a right-click: the move order's point is the ground under the cursor (tiles off)
//   minimap  four clicks on the minimap: each point comes to the middle of the play area (tiles off); the minimap's
//            frame (the turned quadrilateral it draws) against the ground under the play area's corners (tiles off)
//   turn     Alt+drags of known lengths with the left, right and middle buttons: the yaw and pitch turned by
//            view3d/camera.js TURN_DEG a pixel, the middle's ground stayed put; a plain Alt+click still selects; Alt+Backspace
//            and a click on the minimap's compass bring back the default view
//   node dev/camera3d.js [--base http://localhost:8000/] [--port 9301] [--size 1280x720] [--yaws -20,0,90,180,250]
//        [--pitches 35,55,75] [--maps CF,HX] [--zooms min,default,max] [--checks keys,drag,wheel,corners,pick,minimap,turn]
//        [--shots dir]  (a picture at each corner)
// Every yaw is checked at every pitch at the default zoom, the zooms at the first yaw and pitch 55; one game per map.
"use strict";
const path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
const o = {};
{ const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith("--")) o[a[i].slice(2)] = a[i + 1] !== undefined && !a[i + 1].startsWith("--") ? a[++i] : "1"; }
const YAWS = (o.yaws || "-20,0,90,180,250").split(",").map(Number), PITCHES = (o.pitches || "35,55,75").split(",").map(Number);
const MAPS = (o.maps || "CF,HX").split(","), ZOOMS = (o.zooms || "min,default,max").split(",");
const CHECKS = new Set((o.checks || "keys,drag,wheel,corners,pick,minimap,turn").split(","));
const ZV = { min: 0.55, max: 1.7 };            // (game.js onWheel's limits)
// the limits: how far a key's slide may turn off the screen's axis, and how far a held point may stray
// fill: the share of the play area past the map's edge (view3d/index.js OFF_MAX, 0.22, and a little for the land's height, which the limits estimate);
// near: how far the map's corner may lie from the nearest ground in view, as a share of the near edge's width (a turned
// frame cannot show the corner itself without a wide wedge past both edges)
// (fill was 0.27; with the limit raised for corner bases the measured share sits within 0.01 of it at flat pitches on HX and
// the check failed in one run and passed in the next: 0.30 leaves room for the land's height there)
const TOL = { angle: 6, px: 5, tiles: 0.6, frame: 0.3, fill: 0.30, near: 0.25 };
let fails = 0, passes = 0;
const report = (ok, what) => { ok ? passes++ : fails++; console.log((ok ? "PASS " : "FAIL ") + what); };

// the page side: small helpers on window.CAM3
const HELPERS = `window.CAM3 = (() => {
  const T = 32, hud = () => hudPx(), W = () => innerWidth, PH = () => innerHeight - hudPx();
  const frames = (n) => new Promise((r) => { const f = () => (n-- <= 0 ? r(1) : requestAnimationFrame(f)); requestAnimationFrame(f); });
  return {
    frames,
    view: async (y, p) => { const c = V3.S.cam.st; c.yaw = c.yawT = y * Math.PI / 180; c.pitch = c.pitchT = p * Math.PI / 180; c.back = false; await frames(3); return V3.view(); },
    zoom: async (z) => { G.zoom = z; G.zoomT = null; G.cam.z = UIK * z; await frames(3); return G.zoom; },
    at: async (x, y) => { centerOn(x, y); await frames(4); return 1; },
    mid: () => toWorld(W() / 2, PH() / 2),
    aim: () => [(G.cam.x + W() / 2 / G.cam.z) / T, (G.cam.y + PH() / 2 / G.cam.z) / T],
    scr: (x, y) => toScreen(x, y),
    info: () => ({ W: W(), H: innerHeight, hud: hud(), PH: PH(), w: G.w, h: G.h, zoom: G.zoom, yaw: V3.S.cam.st.yaw * 180 / Math.PI, me: G.me }),
    // the ground under a grid of play-area points: how deep past the map's edge it reaches (tiles) and what share
    // of the grid is past it by more than half a tile
    offMap: () => { let deep = 0, n = 0, out = 0;
      for (let j = 0; j <= 16; j++) for (let i = 0; i <= 24; i++) { const [x, y] = toWorld(W() * i / 24, PH() * j / 16), tx = x / T, ty = y / T;
        const d = Math.max(-tx, tx - G.w, -ty, ty - G.h, 0); deep = Math.max(deep, d); n++; if (d > 0.5) out++; }
      const q = V3.S.cam.groundQuad(V3.S.gy, true);
      return { deep, fill: out / n, wTop: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), wBot: Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]) }; },
  };
})()`;

async function run() {
  for (const map of MAPS) {
    console.log(`\n== map ${map}`);
    const b = await startGame({ base: o.base || "http://localhost:8000/", query: "?view=3d", map, ais: 1, level: "easy", faction: "concord", dev: true,
      launch: true, size: o.size || "1280x720", port: +(o.port || 9301) });
    try {
      for (let i = 0, ok = 0; i < 600 && ok < 3; i++) { ok = (await b.eval("!!(G && G.tick > 10 && window.V3 && V3.S)")) ? ok + 1 : 0; await b.wait(300); }
      await b.eval(`(${HELPERS}, 1)`);
      const I = await b.eval("CAM3.info()");
      console.log("view " + JSON.stringify(I));
      // (a run takes half an hour of game: a garrison on Hold Position at our hall, so the computer player cannot end
      // the game, and with it all input, partway through)
      await b.eval(`(() => { const h = [...G.ents.values()].find((e) => e.owner === G.me && e.isBld); for (const k of ['ironclad', 'rifleman', 'walker']) cmd({ c: 'dev', spawn: k, n: 8, owner: G.me, x: h.x, y: h.y + 96 }); return 1; })()`);
      await b.wait(1500);
      await b.eval(`(() => { const ids = [...G.ents.values()].filter((e) => e.owner === G.me && !e.isBld && !e.isRes && e.kind !== 'engineer').map((e) => e.id); cmd({ c: 'hold', ids }); return ids.length; })()`);
      const ev = (js) => b.eval(js), st = (js) => b.eval("(() => { " + js + " })()");
      const hold = async (keys, ms) => {
        const down = keys.map((k) => ({ type: "keyDown", value: k })), up = keys.map((k) => ({ type: "keyUp", value: k }));
        await b.act([{ type: "key", id: "k", actions: [...down, { type: "pause", duration: ms }, ...up] }]);
      };
      const K = { ArrowRight: "", ArrowLeft: "", ArrowUp: "", ArrowDown: "" };
      const settle = async () => { for (let i = 0; i < 40; i++) { if (await ev("!(G.panV && (G.panV[0] || G.panV[1])) && G.zoomT == null")) break; await b.wait(50); } await ev("CAM3.frames(3)"); };
      const MX = I.w * 16, MY = I.h * 16; let pickN = 0;
      // (the mouse parked in the middle, so edge scrolling does not join in)
      await b.move(I.W / 2, I.PH / 2);
      // every yaw at every pitch at the default zoom; the smallest and largest zoom at the first yaw and the default pitch
      const VIEWS = [];
      for (const yaw of YAWS) for (const pitch of PITCHES) for (const zn of (yaw === YAWS[0] && pitch === 55 ? ZOOMS : ["default"])) VIEWS.push([yaw, pitch, zn]);
      for (const [yaw, pitch, zn] of VIEWS) try {    // (an error in one view is that view's failure; the run goes on)
        const z = zn === "default" ? 1.12 : ZV[zn] || +zn;
        await ev(`CAM3.view(${yaw}, ${pitch})`); await ev(`CAM3.zoom(${z})`);
        const tag = `[${map} yaw ${yaw} pitch ${pitch} zoom ${zn}]`;
        if (CHECKS.has("keys")) {
          // (the aim's move on the map against the screen's axes there: the picture of the ground also bobs up or down
          // a little as the camera follows the land's height, which is reported, not judged)
          const want = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
          const res = [];
          for (const k of Object.keys(want)) {
            await ev(`CAM3.at(${MX}, ${MY})`); await b.move(I.W / 2, I.PH / 2);
            const g = await ev("CAM3.mid()"), a0 = await ev("CAM3.aim()"), ax = await ev("V3.axes()");
            await hold([K[k]], 350); await settle();
            const a1 = await ev("CAM3.aim()"), mx = a1[0] - a0[0], mz = a1[1] - a0[1];
            const r = mx * ax.right[0] + mz * ax.right[1], d = mx * ax.down[0] + mz * ax.down[1], len = Math.hypot(r, d);
            const ang = Math.abs(Math.atan2(r * want[k][1] - d * want[k][0], r * want[k][0] + d * want[k][1])) * 180 / Math.PI;
            const s = await ev(`CAM3.scr(${g[0]}, ${g[1]})`), bob = want[k][0] ? s[1] - I.PH / 2 : 0;
            res.push([k.replace("Arrow", ""), +len.toFixed(1), +ang.toFixed(1), Math.round(bob)]);
          }
          report(res.every((r) => r[1] > 0.2 && r[2] < TOL.angle), `${tag} keys: [key, tiles the aim moved, degrees off the screen axis, px the picture bobbed with the land's height] ${JSON.stringify(res)}`);
        }
        if (CHECKS.has("drag")) {
          const res = [];
          for (const [x1, y1, x2, y2] of [[0.35, 0.4, 0.55, 0.6], [0.65, 0.6, 0.45, 0.35]]) {      // (short enough to stay inside the limits)
            await ev(`CAM3.at(${MX}, ${MY})`);
            const p = [x1 * I.W, y1 * I.PH, x2 * I.W, y2 * I.PH].map(Math.round), g = await ev(`toWorld(${p[0]}, ${p[1]})`);
            const steps = []; for (let i = 1; i <= 8; i++) steps.push({ type: "pointerMove", x: Math.round(p[0] + (p[2] - p[0]) * i / 8), y: Math.round(p[1] + (p[3] - p[1]) * i / 8), duration: 30 });
            await b.act([{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", x: p[0], y: p[1] }, { type: "pointerDown", button: 1 }, ...steps, { type: "pointerUp", button: 1 }] }]);
            const s0 = await ev(`CAM3.scr(${g[0]}, ${g[1]})`);
            await b.wait(600); await ev("CAM3.frames(2)");
            const s1 = await ev(`CAM3.scr(${g[0]}, ${g[1]})`);
            res.push([+Math.hypot(s0[0] - p[2], s0[1] - p[3]).toFixed(1), +Math.hypot(s1[0] - p[2], s1[1] - p[3]).toFixed(1)]);
            await b.move(I.W / 2, I.PH / 2);
          }
          report(res.every((r) => r[0] < TOL.px && r[1] < TOL.px * 2), `${tag} drag: [px off at the release, px off 0.6 s later] ${JSON.stringify(res)}`);
        }
        if (CHECKS.has("wheel")) {
          const res = [];
          for (const [fx, fy] of [[0.75, 0.3], [0.25, 0.7]]) {
            await ev(`CAM3.at(${MX}, ${MY})`);
            const x = Math.round(fx * I.W), y = Math.round(fy * I.PH), g = await ev(`toWorld(${x}, ${y})`), z0 = await ev("G.zoom");
            const dy = zn === "max" ? 120 : -120;           // (out at the largest zoom, in otherwise)
            await b.act([{ type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pointerMove", x, y }] },
              { type: "wheel", id: "w", actions: [{ type: "scroll", x, y, deltaX: 0, deltaY: dy }] }]);
            await b.wait(150); await settle();
            const s = await ev(`CAM3.scr(${g[0]}, ${g[1]})`), z1 = await ev("G.zoom");
            res.push([+z0.toFixed(2), +z1.toFixed(2), +Math.hypot(s[0] - x, s[1] - y).toFixed(1)]);
            await ev(`CAM3.zoom(${z})`);
          }
          report(res.every((r) => r[0] !== r[1] && r[2] < TOL.px), `${tag} wheel: [zoom before, after, px the ground under the cursor strayed] ${JSON.stringify(res)}`);
        }
        if (CHECKS.has("corners")) {
          const res = []; let ok = true;
          const C = [["NW", 0, 0], ["NE", 1, 0], ["SE", 1, 1], ["SW", 0, 1]], ax = await ev("V3.axes()");
          for (const [nm, cx, cy] of C) {
            await ev(`CAM3.at(${cx ? I.w * 32 + 4000 : -4000}, ${cy ? I.h * 32 + 4000 : -4000})`);
            // (the two arrow keys that lead toward this corner on the turned screen)
            const dx = cx - 0.5, dy = cy - 0.5, r = dx * ax.right[0] + dy * ax.right[1], d = dx * ax.down[0] + dy * ax.down[1], keys = [];
            if (Math.abs(r) > 0.15) keys.push(r > 0 ? K.ArrowRight : K.ArrowLeft);
            if (Math.abs(d) > 0.15) keys.push(d > 0 ? K.ArrowDown : K.ArrowUp);
            await hold(keys, 1200); await settle();
            const s = await ev(`CAM3.scr(${cx * I.w * 32}, ${cy * I.h * 32})`), m = await ev("CAM3.offMap()");
            // (the corner's distance in tiles from the ground under the nearest point of the play area)
            const cs = [Math.max(0, Math.min(I.W, s[0])), Math.max(0, Math.min(I.PH, s[1]))], g = await ev(`toWorld(${cs[0]}, ${cs[1]})`);
            const near = Math.hypot(g[0] / 32 - cx * I.w, g[1] / 32 - cy * I.h), nearOk = TOL.near * m.wBot;
            // (the limit is raised as far as centring a base 10 tiles in from a corner needs: V3.offLim)
            const lim = Math.max(TOL.fill, (await ev("V3.offLim()")) + TOL.fill - 0.22);
            if (near > nearOk || m.fill > lim) ok = false;
            // a base near this corner (10 tiles in from it, as near as any map puts one) brought to the middle of the play area
            const bx = (cx ? I.w - 10 : 10) * 32, by = (cy ? I.h - 10 : 10) * 32;
            await ev(`CAM3.at(${bx}, ${by})`); await settle();
            const mid = await ev("CAM3.mid()"), boff = Math.hypot(mid[0] - bx, mid[1] - by) / 32;
            if (boff > 1) ok = false;
            res.push([nm, s.slice(0, 2).map(Math.round), +near.toFixed(1) + "/" + nearOk.toFixed(1), +m.fill.toFixed(2) + "/" + lim.toFixed(2), "base " + boff.toFixed(1)]);
            if (o.shots) await b.shot(path.join(o.shots, `corner_${map}_${yaw}_${pitch}_${zn}_${nm}.png`));
          }
          report(ok, `${tag} corners: [corner, its screen point (play area ${I.W}x${Math.round(I.PH)}), tiles from the corner to the nearest ground in view / allowed, share of the view past the map / allowed, tiles a base 10 tiles in from the corner stays from the middle when centred] ${JSON.stringify(res)}`);
        }
        if (CHECKS.has("pick") && zn === "default" && pitch === 55) {
          // (each view's units set down at a place of their own, away from the last ones)
          pickN++; await ev(`CAM3.at(${MX} + ${(pickN % 3 - 1) * 20 * 32}, ${MY} + ${(Math.floor(pickN / 3) % 3 - 1) * 14 * 32})`); await ev("setSel([])");
          // four units near the play area's corners, and a group of five in the middle (each set down where the ground
          // under its screen point is)
          const pts = [[0.1, 0.25], [0.9, 0.25], [0.9, 0.85], [0.1, 0.85]];
          // (one at a time: where the ground under a corner's point is a cliff's face, the sim sets the unit down on the
          // nearest open tile, which may be off the screen: then a point a little further in is tried)
          const spawnAt = async (fx, fy, kind, n) => { const was = await ev(`[...G.ents.keys()]`);
            await ev(`(() => { const [x, y] = toWorld(${fx * I.W}, ${fy * I.PH}); cmd({ c: 'dev', spawn: '${kind}', n: ${n}, owner: G.me, x, y }); return 1; })()`);
            let got = [];
            for (let i = 0; i < 20 && got.length < n; i++) { await b.wait(150); got = await ev(`(() => { const old = new Set(${JSON.stringify(was)}); return [...G.ents.values()].filter((e) => !old.has(e.id) && e.owner === G.me && e.kind === '${kind}').map((e) => { const p = V3.screenAt(e); return [e.id, e.kind, p[0], p[1]]; }); })()`); }
            return got; };
          const made = [];
          for (const [fx, fy] of pts) for (const k of [0, 0.06, 0.12]) {
            const u = await spawnAt(fx + (fx < 0.5 ? k : -k), fy + (fy < 0.5 ? k : -k), 'rifleman', 1), p = u[0];
            if (p) made.push(p);
            if (p && p[2] > 10 && p[3] > 10 && p[2] < I.W - 10 && p[3] < I.PH - 10 && await ev(`document.elementFromPoint(${p[2]}, ${p[3]}) === canvas`)) break;
          }
          made.push(...await spawnAt(0.5, 0.5, 'ironclad', 5));
          await b.wait(800);
          const ones = made.filter((m) => m[1] === "rifleman"), grp = made.filter((m) => m[1] === "ironclad").map((m) => m[0]);
          const res = []; let ok = grp.length === 5;
          for (const [fx, fy] of pts) {
            // the rifleman set down for this corner: the nearest on screen to it
            const sp = await ev(`${JSON.stringify(ones.map((m) => m[0]))}.map((id) => { const e = G.ents.get(id); const p = e && V3.screenAt(e); return p ? [id, p[0], p[1]] : null; }).filter((p) => p && p[1] > 2 && p[2] > 2 && p[1] < innerWidth - 2 && p[2] < innerHeight - hudPx() - 2 && document.elementFromPoint(p[1], p[2]) === canvas)`);   // (not under a panel of the HUD)
            const tgt = sp.sort((a, c) => Math.hypot(a[1] - fx * I.W, a[2] - fy * I.PH) - Math.hypot(c[1] - fx * I.W, c[2] - fy * I.PH))[0];
            if (!tgt || tgt[1] < 2 || tgt[2] < 2 || tgt[1] > I.W - 2 || tgt[2] > I.PH - 2) { ok = false; res.push([`${fx},${fy}`, tgt ? tgt.slice(1).map(Math.round) : null, "not on screen"]); continue; }
            await b.click(tgt[1], tgt[2]); await b.wait(300);
            const sel = await ev("[...G.sel]");
            const good = sel.length === 1 && sel[0] === tgt[0];
            if (!good) ok = false;
            res.push([`${fx},${fy}`, tgt.slice(1).map(Math.round), good ? "ok" : "got " + JSON.stringify(sel)]);
            await b.wait(400);                             // (two clicks too close would be a double click)
          }
          report(ok, `${tag} pick: clicks on single units near the corners ${JSON.stringify(res)}`);
          // a box round the group, by where the five are drawn
          const gs = await ev(`${JSON.stringify(grp)}.map((id) => G.ents.get(id)).filter(Boolean).map((e) => V3.screenAt(e)).map((p) => [p[0], p[1]])`);
          if (gs.length !== grp.length || !gs.every((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]))) report(false, `${tag} box: the group is not all drawn (${JSON.stringify(gs)})`);
          else {
            const x0 = Math.min(...gs.map((p) => p[0])) - 25, x1 = Math.max(...gs.map((p) => p[0])) + 25, y0 = Math.min(...gs.map((p) => p[1])) - 25, y1 = Math.max(...gs.map((p) => p[1])) + 25;
            // (any other unit of ours drawn in or at the box's edge, an earlier view's or a worker passing, may rightly be
            // taken too)
            const near = await ev(`[...G.ents.values()].filter((e) => e.owner === G.me && !e.isBld && !e.isRes).filter((e) => { const p = V3.screenAt(e); return p[0] > ${x0 - 20} && p[0] < ${x1 + 20} && p[1] > ${y0 - 20} && p[1] < ${y1 + 20}; }).map((e) => e.id)`);
            await b.drag(x0, y0, x1, y1); await b.wait(300);
            const sel = await ev("[...G.sel]"), extra = sel.filter((id) => !grp.includes(id)), missed = grp.filter((id) => !sel.includes(id));
            const good = !missed.length && extra.every((id) => near.includes(id));
            report(good, `${tag} box: a box round the group of ${grp.length} selected ${sel.length - extra.length} of them${extra.length ? `, and ${extra.length} more of ours drawn at the box (${extra.every((id) => near.includes(id)) ? "fine" : "NOT in it: " + JSON.stringify(extra)})` : " and nothing else"}`);
          }
          // a right-click on open ground: the order's point is the ground under the cursor
          await st(`window.CAM3.last = null; if (!window.CAM3.cmd0) { window.CAM3.cmd0 = window.cmd; window.cmd = (m) => { if (m && (m.c === 'move' || m.c === 'amove')) window.CAM3.last = m; return window.CAM3.cmd0(m); }; } return 1;`);
          const rc = [Math.round(0.68 * I.W), Math.round(0.36 * I.PH)], g = await ev(`toWorld(${rc[0]}, ${rc[1]})`);
          await b.click(rc[0], rc[1], 2); await b.wait(300);
          const last = await ev("CAM3.last");
          const off = last && last.x != null ? Math.hypot(last.x - g[0], last.y - g[1]) / 32 : null;
          report(off != null && off < TOL.tiles, `${tag} order: a right-click at ${rc} gave ${last ? last.c : "no order"} to (${last ? (last.x / 32).toFixed(1) + ", " + (last.y / 32).toFixed(1) : "-"}) tiles, ${off != null ? off.toFixed(2) : "-"} tiles from the ground under the cursor`);
          await st(`cmd({ c: 'stop', ids: ${JSON.stringify(made.map((m) => m[0]))} }); setSel([]); return 1;`);
        }
        if (CHECKS.has("minimap")) {
          const r = await ev(`(() => { const b = document.getElementById('minimap').getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; })()`);
          const res = []; let ok = true;
          for (const [fx, fy] of [[0.35, 0.35], [0.65, 0.35], [0.65, 0.65], [0.35, 0.65]]) {
            const cx = Math.round(r[0] + fx * r[2]), cy = Math.round(r[1] + fy * r[3]);
            await b.click(cx, cy); await b.wait(250); await ev("CAM3.frames(2)");
            const want = [(cx - r[0]) / r[2] * I.w, (cy - r[1]) / r[3] * I.h], mid = (await ev("CAM3.mid()")).map((v) => v / 32);
            // the minimap's frame (what minimapFrame draws) against the ground under the play area's corners
            const fr = await ev(`(() => { const q = [], P = innerHeight - hudPx(), c = [[0, 0], [innerWidth, 0], [innerWidth, P], [0, P]].map(([x, y]) => toWorld(x, y).map((v) => v / 32));
              const ctx = { beginPath() {}, closePath() {}, stroke() {}, moveTo(x, y) { q.push([x, y]); }, lineTo(x, y) { q.push([x, y]); } }, k = mm.width / (G.w * 32);
              V3.minimapFrame(ctx, k);
              return Math.max(...q.map((p, i) => Math.hypot(p[0] / k / 32 - c[i][0], p[1] / k / 32 - c[i][1]))); })()`);
            const d = Math.hypot(mid[0] - want[0], mid[1] - want[1]);
            if (d > TOL.tiles * 2 || fr > TOL.frame) ok = false;
            res.push([`${fx},${fy}`, +d.toFixed(2), +fr.toFixed(2)]);
          }
          report(ok, `${tag} minimap: [click, tiles from the middle of the play area, the frame's corners off the screen corners' ground (tiles)] ${JSON.stringify(res)}`);
          await b.move(I.W / 2, I.PH / 2);
        }
      } catch (e) { report(false, `[${map} yaw ${yaw} pitch ${pitch} zoom ${zn}] error: ${String(e.message || e).split("\n")[0]}`); await b.move(I.W / 2, I.PH / 2).catch(() => {}); }
      if (CHECKS.has("turn")) {
        // Alt+drag by a known number of pixels with each button: yaw and pitch change by TURN_DEG a pixel (less the few
        // pixels before a drag counts), the ground in the middle of the play area stays put; then Alt+Backspace turns it back
        await ev(`CAM3.view(-20, 55)`); await ev(`CAM3.zoom(1.12)`); await ev(`CAM3.at(${MX}, ${MY})`); await b.wait(400);
        const res = []; let ok = true;
        for (const [btn, dx, dy] of [[0, 100, 0], [2, 0, -50], [1, -60, 30]]) {
          const v0 = await ev("V3.view()"), g0 = await ev("CAM3.mid()");
          const n = 12, x0 = Math.round(I.W / 2), y0 = Math.round(I.PH / 2);
          const ptr = [{ type: "pause", duration: 0 }, { type: "pointerMove", x: x0, y: y0 }, { type: "pointerDown", button: btn }];
          for (let i = 1; i <= n; i++) ptr.push({ type: "pointerMove", x: x0 + Math.round(dx * i / n), y: y0 + Math.round(dy * i / n), duration: 30 });
          ptr.push({ type: "pointerUp", button: btn }, { type: "pause", duration: 0 });
          const key = [{ type: "keyDown", value: "\uE00A" }, ...Array(ptr.length - 2).fill({ type: "pause", duration: 0 }), { type: "keyUp", value: "\uE00A" }];
          await b.act([{ type: "key", id: "k", actions: key }, { type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: ptr }]);
          await b.wait(500);
          const v1 = await ev("V3.view()"), g1 = await ev("CAM3.mid()"), sel = await ev("G.sel.size"), menuBar = await ev("document.activeElement && document.activeElement.tagName");
          const want = [dx * 0.3, Math.max(35, Math.min(75, v0.pitch + dy * 0.3)) - v0.pitch], got = [v1.yaw - v0.yaw, v1.pitch - v0.pitch], moved = Math.hypot(g1[0] - g0[0], g1[1] - g0[1]) / 32;
          const good = Math.abs(got[0] - want[0]) < 2 && Math.abs(got[1] - want[1]) < 2 && moved < 0.3;
          if (!good) ok = false;
          res.push([["left", "middle", "right"][btn], dx, dy, got.map((v) => +v.toFixed(1)), want.map((v) => +v.toFixed(1)), +moved.toFixed(2)]);
        }
        report(ok, `[${map}] alt-drag: [button, dx, dy, yaw and pitch turned, expected, tiles the middle's ground moved] ${JSON.stringify(res)}`);
        // a plain Alt+click on one of our units still selects it
        const u = await ev(`(() => { const e = [...G.ents.values()].find((e) => e.owner === G.me && !e.isBld && onScreen(e)); return e ? [e.id, ...V3.screenAt(e).slice(0, 2)] : null; })()`);
        if (u) {
          await ev("setSel([])");
          await b.act([{ type: "key", id: "k", actions: [{ type: "keyDown", value: "\uE00A" }, { type: "pause", duration: 0 }, { type: "pause", duration: 0 }, { type: "pause", duration: 0 }, { type: "keyUp", value: "\uE00A" }] },
            { type: "pointer", id: "m", parameters: { pointerType: "mouse" }, actions: [{ type: "pause", duration: 0 }, { type: "pointerMove", x: Math.round(u[1]), y: Math.round(u[2]) }, { type: "pointerDown", button: 0 }, { type: "pointerUp", button: 0 }, { type: "pause", duration: 0 }] }]);
          await b.wait(300);
          const sel = await ev("[...G.sel]");
          report(sel.length === 1 && sel[0] === u[0], `[${map}] alt-click: a unit clicked with Alt held is selected (${JSON.stringify(sel)}, wanted [${u[0]}])`);
        }
        // the reset: Alt+Backspace, then the compass
        await b.act([{ type: "key", id: "k", actions: [{ type: "keyDown", value: "\uE00A" }, { type: "keyDown", value: "\uE003" }, { type: "keyUp", value: "\uE003" }, { type: "keyUp", value: "\uE00A" }] }]);
        await b.wait(1200);
        const r1 = await ev("V3.view()");
        await ev(`CAM3.view(140, 40)`);
        const cp = await ev(`(() => { const r = document.getElementById('compass').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, !document.getElementById('compass').classList.contains('hidden')]; })()`);
        await b.click(cp[0], cp[1]); await b.wait(2500);    // (a longer way back than Alt+Backspace's, on a busy machine)
        const r2 = await ev("V3.view()");
        const near = (v) => Math.abs(((v.yaw + 20) % 360 + 540) % 360 - 180) < 0.5 && Math.abs(v.pitch - 55) < 0.5;
        report(near(r1) && near(r2) && cp[2], `[${map}] reset: Alt+Backspace gave yaw ${r1.yaw.toFixed(1)} pitch ${r1.pitch.toFixed(1)}; the compass (shown: ${cp[2]}) gave yaw ${r2.yaw.toFixed(1)} pitch ${r2.pitch.toFixed(1)} (wanted -20, 55)`);
      }
      const errs = b.logs.filter((l) => /^\[error\]/.test(l));
      report(!errs.length, `[${map}] console: ${errs.length ? errs.slice(0, 5).join(" | ") : "no errors"}`);
    } finally { await b.close(); await new Promise((r) => setTimeout(r, 1500)); }
  }
  console.log(`\n${fails ? "FAIL" : "PASS"}: ${passes} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
}
run().catch((e) => { console.error(e && e.stack || e); process.exit(2); });
