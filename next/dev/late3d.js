// The see-through things under the temporal pass, checked by their pixels. Under the pass they are drawn after it,
// from their own layer (view3d/stage.js, makeTAA's late draw); a mistake there loses them all silently: the picture
// still looks whole, only emptier (on 28 Dec a shadow hook left that draw a camera seeing no layer, and with the pass
// on a player's own cloaked units, shots, arrows, smoke and glows were gone).
//
// A development game (headless Firefox) stages each kind of see-through thing in a spot of its own, and each time
// draws one frame four ways with the game's clock held (V3.frame with the same time, dt 0, the pass's jitter index
// held): without the pass and with it, each with the thing and without it (its objects hidden for that draw, or for
// marks painted on the ground, the selection or aiming switched off). What the thing adds to the picture in its
// region (pixels changed by more than 18 levels, summed over several frames) must be there without the pass (else
// the scene was not staged: FAIL) and with it at least half as much (else FAIL).
//   node dev/late3d.js [--base http://127.0.0.1:8000/] [--port 9550] [--quality high|medium|low] [--size 1280x720]
//                      [--shots dir] [--only name,name]
"use strict";
const path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("base", "http://127.0.0.1:8000/"), port = +arg("port", 9550), quality = arg("quality", "high");
const size = arg("size", "1280x720"), shots = arg("shots", null), only = arg("only", null);

const LOW_NONE = new Set(["a dying body's fade", "smoke and the Town Hall's working plume"]);

// in the page: the frame drawn four ways, and what the staged thing changes in a region of it
const PAGE = `window.LATE3D = (() => {
  const M = V3B.mod, S = M.S, s = S.stage, r = s.renderer, gl = r.getContext(), A = S.actors;
  const L = { now: 0, hold: false };
  // (the game's own frames are held while a measure draws its four: the same clock for all of them)
  const f0 = M.frame; M.frame = function (n, dt) { if (L.hold) return; L.now = n; return f0.call(M, n, dt); };
  // what a filter hides: 'see' the units' see-through batches (cloaked, a body or a building fading), 'ghost' the
  // placement ghost's, 'fx' the effects' see-through objects, 'late' every see-through object (stage.js markLate's rule)
  const seeOf = (o) => { const m = o.material; return o.isPoints || o.isSprite || o.isLine || !!(m && (Array.isArray(m) ? m.some((x) => x.transparent || !x.colorWrite) : m.transparent || !m.colorWrite)); };
  const batches = (role) => { const out = []; for (const K of A.kinds.values()) if (K[role]) for (const b of K[role]) out.push(b.group); return out; };
  function hideSet(f) {
    if (f === 'see' || f === 'ghost') return batches(f);
    const out = [], root = f === 'fx' ? s.scene.getObjectByName('fx') : s.scene;
    const visit = (o) => { if (o.name === 'terrain' && o.parent === s.scene) return; if (o !== root && seeOf(o)) out.push(o); else for (const c of o.children) visit(c); };
    if (root) visit(root);
    return out;
  }
  let hidden = null;
  const r0 = s.render; s.render = function () { const h = hidden || []; for (const o of h) { o.userData.l3v = o.visible; o.visible = false; } try { return r0.apply(this, arguments); } finally { for (const o of h) o.visible = o.userData.l3v; } };
  L.measure = (pts, pad, filter, onJs, offJs) => {
    const cv = r.domElement, kx = gl.drawingBufferWidth / cv.clientWidth, ky = gl.drawingBufferHeight / cv.clientHeight;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { const p = M.toScreen(x, y); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    x0 = Math.max(0, Math.round((x0 - pad) * kx)); x1 = Math.min(gl.drawingBufferWidth, Math.round((x1 + pad) * kx));
    y0 = Math.max(0, Math.round((y0 - pad * 1.6) * ky)); y1 = Math.min(gl.drawingBufferHeight, Math.round((y1 + pad * 0.6) * ky));
    const w = x1 - x0, h = y1 - y0; if (w < 4 || h < 4) return null;
    const was = !!s.taa, pics = [], n0 = s.taa ? s.taa.n : 0, ao = s.ao.enabled;
    // (the ambient occlusion off for all four: without the pass it is laid on after the see-through things' depth, and
    // shades the ground round a cloaked unit or a fading body; with it, before them. That shading is not the thing.)
    L.hold = true; s.ao.enabled = false;
    try {
      for (const on of [false, true]) {
        s.setTAA(on);
        for (const hide of [false, true]) {
          if (offJs) { (0, eval)(hide ? offJs : onJs); hidden = null; } else hidden = hide ? hideSet(filter) : null;
          if (s.taa) { s.taa.n = n0; s.taa.valid = false; }
          f0.call(M, L.now, 0);
          r.setRenderTarget(null); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);   // (three.js leaves its last resolve's framebuffer bound for reading)
          const px = new Uint8Array(w * h * 4); gl.readPixels(x0, gl.drawingBufferHeight - y1, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); pics.push(px);
        }
      }
    } finally { hidden = null; if (offJs) (0, eval)(onJs); s.setTAA(was); s.ao.enabled = ao; L.hold = false; }
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 18) n++; return n; };
    return { off: diff(pics[0], pics[1]), on: diff(pics[2], pics[3]), w, h };
  };
  return L;
})();`;

(async () => {
  const b = await startGame({ base, query: "?view=3d&quality=" + quality, map: "CF", ais: 1, faction: "concord", dev: true, size, port, launch: true });
  // (statements and all: the last one's value, as the console gives it)
  const ev = (js) => b.eval(`(0, eval)(${JSON.stringify(js)})`);
  const J = async (js) => JSON.parse(await b.eval(`JSON.stringify((() => { ${js} })())`));
  let fails = 0, n = 0;
  try {
    for (let i = 0, ok = 0; i < 900 && ok < 4; i++) { ok = (await ev("!!(window.G && G.tick > 30 && V3B.mod && V3B.mod.S && V3B.mod.S.actors && V3B.mod.S.stage.T)")) ? ok + 1 : 0; await b.wait(500); }
    await J(PAGE + ";cmd({c:'dev', ai:false}); cmd({c:'dev', give:{coal:20000, aether:20000}}); return 1");
    const tier = await ev("V3B.mod.S.stage.tierName");
    const hall = await J(`const h = [...G.ents.values()].find((e) => e.owner === G.me && isTownHall(e)); return [h.x, h.y, h.id]`);
    const [hx, hy] = hall;
    const mid = await J(`return [G.w * 16, G.h * 16]`);
    const dir = [Math.sign(mid[0] - hx) || 1, Math.sign(mid[1] - hy) || 1];
    // the spots: a line from the base towards the map's middle, 7 tiles apart
    const spot = (k) => [hx + dir[0] * (300 + 150 * k), hy + dir[1] * (260 + 150 * k)];
    const spawn = (kind, cnt, owner, x, y) => ev(`cmd({c:'dev', spawn:'${kind}', n:${cnt}, owner:${owner}, x:${Math.round(x)}, y:${Math.round(y)}}); 1`);
    const ids = (kind, owner, x, y, rr = 400) => J(`return [...G.ents.values()].filter((e) => e.kind === '${kind}' && e.owner === ${owner} && Math.hypot(e.x - ${Math.round(x)}, e.y - ${Math.round(y)}) < ${rr}).map((e) => e.id)`);
    const as1 = (c) => ev(`cmd({c:'dev', as:1, cmd:${JSON.stringify(c)}}); 1`);
    const look = (x, y) => ev(`centerOn(${Math.round(x)}, ${Math.round(y)}); 1`);
    // a building of ours to knock down later (a Tenement put up by a worker at the start, beside the base)
    const eng = await J(`return [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === 'engineer').map((e) => e.id).slice(0, 2)`);
    const tx0 = Math.floor(hx / 32) + dir[0] * 7, ty0 = Math.floor(hy / 32) - dir[1] * 3;
    for (let k = 0; k < 6; k++) await ev(`cmd({c:'build', ids:${JSON.stringify(eng)}, kind:'tenement', tx:${tx0 + dir[0] * (k % 3) * 3}, ty:${ty0 - dir[1] * Math.floor(k / 3) * 3}}); 1`);

    // each scene: [name, filter, stage(at) -> [region points, opts], samples, gap ms]; opts.on / opts.off: page
    // JavaScript putting the thing on and off (for marks painted on the ground), opts.undo after it
    const fight = (atk, k, cnt) => async ([x, y]) => {
      await spawn("hauler", 3, 1, x + 150, y); await spawn(atk, cnt, 0, x - 60, y); await b.wait(300);
      const a = await ids(atk, 0, x - 60, y), t = await ids("hauler", 1, x + 150, y);
      if (t.length) await ev(`cmd({c:'attack', ids:${JSON.stringify(a)}, tid:${t[0]}}); 1`);
      await b.wait(k);
      return [[[x - 100, y - 40], [x + 190, y + 40]]];
    };
    const scenes = [
      ["own cloaked Veilblades", "see", async ([x, y]) => { await spawn("veilblade", 5, 0, x, y); await b.wait(2500); return [[[x - 50, y - 50], [x + 50, y + 50]]]; }, 4, 300],
      ["a dying body's fade", "see", async ([x, y]) => { await spawn("engineer", 6, 1, x + 30, y); await spawn("spider", 10, 0, x - 30, y); await b.wait(3500); return [[[x - 60, y - 50], [x + 90, y + 50]]]; }, 14, 300],
      ["the placement ghost", "ghost", async ([x, y]) => { await ev(`(() => { const p = toScreen(${Math.round(x)}, ${Math.round(y)}); G.mode = {type:'build', kind:'barracks'}; G.mouse.in = true; G.mouse.canvas = true; G.mouse.x = p[0]; G.mouse.y = p[1]; })(); 1`); await b.wait(1500); return [[[x - 60, y - 60], [x + 60, y + 60]], { undo: "G.mode = null" }]; }, 3, 300],
      ["smoke and the Town Hall's working plume", "fx", async () => { await ev(`cmd({c:'train', ids:[${hall[2]}], kind:'engineer'}); cmd({c:'train', ids:[${hall[2]}], kind:'engineer'}); 1`); await b.wait(3000); return [[[hx - 80, hy - 110], [hx + 80, hy + 40]]]; }, 6, 300, true],
      ["muzzle flash and rifle tracers", "fx", fight("rifleman", 1200, 8), 40, 100],
      ["arrows in flight", "fx", fight("archer", 1200, 8), 40, 100],
      ["Bog Spitter globs", "fx", fight("spitter", 1200, 6), 16, 150],
      ["fire (Flame Troopers)", "fx", fight("flamer", 1500, 6), 12, 200],
      ["a Call Lightning bolt", "fx", async ([x, y]) => {
        await spawn("stormcaller", 2, 0, x - 120, y); await spawn("hauler", 2, 1, x + 60, y); await b.wait(800);
        const c = await ids("stormcaller", 0, x - 120, y);
        await ev(`cmd({c:'lightning', ids:${JSON.stringify(c)}, x:${Math.round(x + 60)}, y:${Math.round(y)}}); 1`); await b.wait(1300);
        return [[[x + 10, y - 60], [x + 110, y + 40]]]; }, 16, 120],
      ["shells and a scorch (Mortars)", "late", async ([x, y]) => {
        await spawn("mortar", 3, 0, x - 200, y); await b.wait(500);
        const m = await ids("mortar", 0, x - 200, y);
        await ev(`cmd({c:'ground', ids:${JSON.stringify(m)}, x:${Math.round(x + 80)}, y:${Math.round(y)}}); 1`); await b.wait(9000);
        await ev(`cmd({c:'stop', ids:${JSON.stringify(m)}}); 1`); await b.wait(4000);
        return [[[x + 30, y - 50], [x + 130, y + 50]]]; }, 4, 300],
      ["a collapsing building", "late", async () => {
        const t = await J(`return [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === 'tenement').map((e) => [e.id, e.x, e.y])`);
        if (!t.length) return [[[hx, hy], [hx, hy]]];
        const [id, x, y] = t[0];
        await look(x, y); await spawn("ironclad", 8, 1, x + 120, y);
        const ic = await ids("ironclad", 1, x + 120, y);
        await as1({ c: "attack", ids: ic, tid: id });
        for (let i = 0; i < 60 && (await ev(`!!G.ents.get(${id})`)); i++) await b.wait(250);
        await as1({ c: "stop", ids: ic }); await b.wait(600);
        return [[[x - 50, y - 60], [x + 50, y + 40]]]; }, 12, 300, true],
      ["order lines, selection rings, an aiming circle", null, async ([x, y]) => {
        await spawn("mortar", 4, 0, x, y); await b.wait(700);
        const a = await ids("mortar", 0, x, y);
        await ev(`cmd({c:'move', ids:${JSON.stringify(a)}, x:${Math.round(x + 40)}, y:${Math.round(y + 200)}}); cmd({c:'move', ids:${JSON.stringify(a)}, x:${Math.round(x + 200)}, y:${Math.round(y + 200)}, q:1}); 1`);
        await b.wait(400);
        const on = `G.sel = new Set(${JSON.stringify(a)}); (() => { const p = toScreen(${Math.round(x + 150)}, ${Math.round(y - 60)}); G.mode = {type:'target', cmd:'ground'}; G.mouse.in = true; G.mouse.canvas = true; G.mouse.x = p[0]; G.mouse.y = p[1]; })()`;
        await ev(on + "; 1"); await b.wait(500);
        return [[[x - 30, y - 100], [x + 210, y + 210]], { on, off: "G.sel = new Set(); G.mode = null", undo: "G.sel = new Set(); G.mode = null" }]; }, 3, 300],
      // (the Stinger Swarm's wing blur, the one blended part of a unit's own model: forty faint fans over the cloud, which
      // flies at 3 tiles, so the region reaches up the screen from the spot)
      ["the Stinger Swarm's wing blur", "late", async ([x, y]) => { await spawn("swarm", 3, 0, x, y); await b.wait(2500); return [[[x - 60, y - 150], [x + 60, y + 10]]]; }, 4, 300],
      ["lamps and hearth glows at night", "late", async () => {
        await ev(`for (let i = 0; i < 4 && OV.tod !== 'night'; i++) OV.cycleTod(); 1`); await b.wait(2500);
        return [[[hx - 160, hy - 160], [hx + 160, hy + 120]], { undo: "for (let i = 0; i < 4 && OV.tod !== 'day'; i++) OV.cycleTod()" }]; }, 4, 300, true],
    ];
    console.log(`late3d: quality ${quality} (tier ${tier}); pixels each thing changes in its region, summed: without the pass / with it`);
    let k = 0;
    for (const [name, filter, stage, samples, gap, atBase] of scenes) {
      const at = spot(k++);
      if (only && !only.split(",").some((s) => name.includes(s))) continue;
      n++;
      await look(atBase ? hx : at[0] + 40, atBase ? hy : at[1]);
      await b.wait(400);
      const [pts, o = {}] = await stage(at);
      await look((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
      let off = 0, on = 0, w = 0, h = 0;
      for (let i = 0; i < samples; i++) {
        const r = JSON.parse(await ev(`JSON.stringify(LATE3D.measure(${JSON.stringify(pts)}, 24, ${JSON.stringify(filter)}, ${JSON.stringify(o.on || null)}, ${JSON.stringify(o.off || null)}))`));
        if (r) { off += r.off; on += r.on; w = r.w; h = r.h; }
        await b.wait(gap);
      }
      if (shots) await b.shot(path.join(shots, `late3d-${quality}-${k - 1}.png`));
      if (o.undo) await ev(o.undo + "; 1");
      const staged = off >= 30, ok = staged && on >= 0.5 * off;
      // (on Low the models' own effects are off (actors.js QUALITY low fx: false), and a body's fade is not drawn
      // see-through there: nothing to stage is not a failure there, a lost late draw (with it far less than without) is)
      if (!staged && quality === "low" && LOW_NONE.has(name)) { console.log(`  n/a  ${name}: ${off} / ${on} (not drawn see-through on Low)`); n--; continue; }
      if (!ok) fails++;
      console.log(`  ${ok ? "PASS" : "FAIL"} ${name}: ${off} / ${on} (${w}x${h} px)${staged ? "" : " (not seen without the pass either: not staged)"}`);
    }
    const bad = b.logs.filter((l) => /^\[(error|warn)\]/.test(l) && !/deprecated with r150|Multiple instances of Three|\[model\]/.test(l));
    console.log(`  console errors/warnings: ${bad.length}`); for (const l of bad.slice(0, 6)) console.log("    " + l.slice(0, 200));
    console.log(fails ? `FAIL: ${fails} of ${n}` : `PASS: ${n} of ${n}`);
  } finally { await b.close(); }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
