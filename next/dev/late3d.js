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
// the scene was not staged: FAIL, after staging it twice more) and with it at least half as much (else FAIL).
// The page's own clock (performance.now, which the models' timers read) is held for the four draws too.
// Staging does not hang on fixed delays: spawned units are waited for, a fight is measured from its first 'shot'
// event, the quick shots (tracers, arrows, globs, gone in about a tenth of a second) as a burst of frames on the
// effects' clock from one shot's event on, judged on the frame showing most; the Mortars' scorch after three 'boom'
// events; a body's fade in the seconds after its 'die' event when it fades. Each scene has open ground of its own
// near the base, in sight (an Observation Tower beside it).
//   node dev/late3d.js [--base http://127.0.0.1:8000/] [--port 9550] [--quality high|medium|low] [--size 1280x720]
//                      [--shots dir] [--only name,name] [--dump dir: the four pictures of each scene's best frame]
//   LATE3D_DEBUG=1 prints each sample.
"use strict";
const path = require("path");
const { startGame } = require(path.join(__dirname, "play.js"));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const base = arg("base", "http://127.0.0.1:8000/"), port = +arg("port", 9550), quality = arg("quality", "high");
const size = arg("size", "1280x720"), shots = arg("shots", null), only = arg("only", null), dump = arg("dump", null);
const fs = require("fs");
if (dump) fs.mkdirSync(dump, { recursive: true });

const LOW_NONE = new Set(["a dying body's fade", "smoke and the Town Hall's working plume"]);

// in the page: the frame drawn four ways, and what the staged thing changes in a region of it
const PAGE = `window.LATE3D = (() => {
  const M = V3B.mod, S = M.S, s = S.stage, r = s.renderer, gl = r.getContext(), A = S.actors;
  const L = { now: 0, hold: false };
  // (the game's own frames are held while a measure draws its four: the same clock for all of them)
  const f0 = M.frame; M.frame = function (n, dt) { if (L.hold) return; L.now = n; return f0.call(M, n, dt); };
  // the effect events as the effects layer gets them: [page ms, effects clock s, type, first field, x, y] (a shot's
  // flash and tracer, a shell's blast, a body's fall are written whole at the effects clock of their event, so a frame
  // drawn with that clock set a little after it shows them whatever moment the check itself reached the page)
  L.evs = []; L.seq = 0;
  const fe0 = S.fx.event; S.fx.event = function (ev) { L.evs.push([++L.seq, performance.now(), S.gameT, ev[0], ev[1], ev[2], ev[3]]); if (L.evs.length > 6000) L.evs.splice(0, 3000); return fe0.apply(this, arguments); };
  // the events of a type after seq, by the first field (an entity id) or within r px of x, y (a blast's place)
  L.since = (seq, type, ids, x, y, r) => L.evs.filter((e) => e[0] > seq && e[3] === type && (ids ? ids.includes(e[4]) : Math.hypot(e[4] - x, e[5] - y) < r));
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
  L.measure = (pts, pad, filter, onJs, offJs, fxT, dump) => {
    const cv = r.domElement, kx = gl.drawingBufferWidth / cv.clientWidth, ky = gl.drawingBufferHeight / cv.clientHeight;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of pts) { const p = M.toScreen(x, y); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    x0 = Math.max(0, Math.round((x0 - pad) * kx)); x1 = Math.min(gl.drawingBufferWidth, Math.round((x1 + pad) * kx));
    y0 = Math.max(0, Math.round((y0 - pad * 1.6) * ky)); y1 = Math.min(gl.drawingBufferHeight, Math.round((y1 + pad * 0.6) * ky));
    const w = x1 - x0, h = y1 - y0; if (w < 4 || h < 4) return null;
    const was = !!s.taa, pics = [], n0 = s.taa ? s.taa.n : 0, ao = s.ao.enabled, gT = S.gameT;
    // (the ambient occlusion off for all four: without the pass it is laid on after the see-through things' depth, and
    // shades the ground round a cloaked unit or a fading body; with it, before them. That shading is not the thing.)
    // (and the page's own clock: the models' timers (a death's fade, a muzzle's glow for 0.06 s after a shot) read
    // performance.now(), which ran on between the four draws, so a glow seen in the first was gone by the third)
    const pnow = performance.now, pt = pnow.call(performance);
    L.hold = true; s.ao.enabled = false; performance.now = () => pt;
    try {
      for (const on of [false, true]) {
        s.setTAA(on);
        for (const hide of [false, true]) {
          if (offJs) { (0, eval)(hide ? offJs : onJs); hidden = null; } else hidden = hide ? hideSet(filter) : null;
          if (s.taa) { s.taa.n = n0; s.taa.valid = false; }
          if (fxT != null) S.gameT = fxT;
          f0.call(M, L.now, 0);
          r.setRenderTarget(null); r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);   // (three.js leaves its last resolve's framebuffer bound for reading)
          const px = new Uint8Array(w * h * 4); gl.readPixels(x0, gl.drawingBufferHeight - y1, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); pics.push(px);
        }
      }
    } finally { hidden = null; if (offJs) (0, eval)(onJs); s.setTAA(was); s.ao.enabled = ao; S.gameT = gT; L.hold = false; delete performance.now; if (performance.now !== pnow) performance.now = pnow; }
    const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 18) n++; return n; };
    const res = { off: diff(pics[0], pics[1]), on: diff(pics[2], pics[3]), w, h };
    // (--dump: the four pictures as one PNG, without the pass above, with it below, the thing on the left)
    if (dump) {
      const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x2 = c.getContext('2d');
      pics.forEach((px, k) => { const im = x2.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x2.putImageData(im, (k & 1) * w, (k >> 1) * h); });
      res.png = c.toDataURL('image/png');
    }
    return res;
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
    // a building of ours to knock down later (a Tenement put up by a worker at the start, beside the base)
    const eng = await J(`return [...G.ents.values()].filter((e) => e.owner === G.me && e.kind === 'engineer').map((e) => e.id).slice(0, 2)`);
    const tx0 = Math.floor(hx / 32) + dir[0] * 7, ty0 = Math.floor(hy / 32) - dir[1] * 3;
    for (let k = 0; k < 6; k++) await ev(`cmd({c:'build', ids:${JSON.stringify(eng)}, kind:'tenement', tx:${tx0 + dir[0] * (k % 3) * 3}, ty:${ty0 - dir[1] * Math.floor(k / 3) * 3}}); 1`);
    // the spots: open level ground round the base, 10 tiles out and more, each 15 x 7 tiles clear of the others, of
    // the Tenements' corner and of anything that blocks (the scenes set units down up to 6 tiles either side). They were
    // a line towards the map's middle, which from one of the two starts ran into the wood: units set down far from
    // their spot and fought out of the region or in the fog, and different scenes were "not staged" on different runs.
    const spots = await J(`const B = G.blocked, Lv = G.levels, W = G.w, H = G.h, cx0 = Math.floor(${hx} / 32), cy0 = Math.floor(${hy} / 32), out = [];
      const tn = [${tx0 + dir[0] * 3}, ${ty0 - dir[1] * 2}];
      // (the share of a 15 x 7 tile box that is open and level with its middle; the best boxes first, as near the base
      // as they come, with less open ones taken only if the map has too few)
      const open = (cx, cy) => { if (Math.abs(cx - tn[0]) < 12 && Math.abs(cy - tn[1]) < 8) return 0; let n = 0;
        for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 7; x <= cx + 7; x++) { if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue; const i = y * W + x; if (!B[i] && !(Lv && Lv[i] !== Lv[cy * W + cx])) n++; }
        return B[cy * W + cx] ? 0 : n / 105; };
      for (const need of [1, 0.9, 0.8, 0.7, 0.6]) for (let r = 10; r < 70 && out.length < 12; r++) for (let k = 0, m = r * 8; k < m && out.length < 12; k++) {
        const a = k / m * 2 * Math.PI, cx = Math.round(cx0 + Math.cos(a) * r), cy = Math.round(cy0 + Math.sin(a) * r);
        if (out.every(([x, y]) => Math.abs(x - cx) > 15 || Math.abs(y - cy) > 7) && open(cx, cy) >= need) out.push([cx, cy]); }
      return out.map(([x, y]) => [x * 32 + 16, y * 32 + 16]);`);
    if (spots.length < 11) throw new Error(`only ${spots.length} open spots round the base`);
    // each spot in our sight: an Observation Tower (sight 16 tiles) set down beside it, out of the regions measured.
    // (a scene in the fog was drawn darker without the pass, whose see-through things go under the fog pass, than with
    // it, whose go over it: the two could not be compared; the old spots ran into the fog from the fifth on)
    for (const [x, y] of spots) {
      for (const [dx, dy] of [[0, -7], [-9, -6], [9, -6], [-10, 0], [10, 0], [0, 8]]) {
        await ev(`cmd({c:'dev', place:'watchtower', owner:G.me, x:${x + dx * 32}, y:${y + dy * 32}}); 1`);
        let got = false;
        for (let i = 0; i < 15 && !got; i++) { await b.wait(200); got = await J(`return [...G.ents.values()].some((e) => e.kind === 'watchtower' && e.owner === G.me && Math.hypot(e.x - ${x + dx * 32}, e.y - ${y + dy * 32}) < 64)`); }
        if (got) break;
      }
    }
    await b.wait(1500);
    if (process.env.LATE3D_DEBUG) console.log(`  hall ${hx},${hy}; spots ${JSON.stringify(spots.map(([x, y]) => [x >> 5, y >> 5]))}`);
    const spawn = (kind, cnt, owner, x, y) => ev(`cmd({c:'dev', spawn:'${kind}', n:${cnt}, owner:${owner}, x:${Math.round(x)}, y:${Math.round(y)}}); 1`);
    const ids = (kind, owner, x, y, rr = 400) => J(`return [...G.ents.values()].filter((e) => e.kind === '${kind}' && e.owner === ${owner} && Math.hypot(e.x - ${Math.round(x)}, e.y - ${Math.round(y)}) < ${rr}).map((e) => e.id)`);
    // (units just spawned reach the page a snapshot or more later, later still on a busy machine: looked for until
    // there, instead of after a fixed wait that sometimes found none and ordered nobody, so nothing was staged)
    const waitIds = async (kind, owner, x, y, want, rr = 400) => { let r = []; for (let i = 0; i < 60 && r.length < want; i++) { r = await ids(kind, owner, x, y, rr); if (r.length < want) await b.wait(200); } return r; };
    const seqNow = () => J(`return LATE3D.seq`);
    // the first event of a type after seq (by ids, or near x, y), waited for up to ms: its [seq, page ms, effects s], or null
    const waitEv = async (seq, type, idl, ms, x = 0, y = 0, r = 0, n = 1) => {
      for (let t0 = Date.now(); Date.now() - t0 < ms; await b.wait(100)) {
        const e = await J(`return LATE3D.since(${seq}, '${type}', ${idl ? JSON.stringify(idl) : null}, ${Math.round(x)}, ${Math.round(y)}, ${r})`);
        if (e.length >= n) return e[n - 1];
      }
      return null;
    };
    const as1 = (c) => ev(`cmd({c:'dev', as:1, cmd:${JSON.stringify(c)}}); 1`);
    const look = (x, y) => ev(`centerOn(${Math.round(x)}, ${Math.round(y)}); 1`);
    // each scene: [name, filter, stage(at) -> [region points, opts], samples, gap ms]; opts.on / opts.off: page
    // JavaScript putting the thing on and off (for marks painted on the ground), opts.undo after it
    // a fight: our attackers on enemy Haulers; staged once the first shot is fired (its event), and for the quick
    // effects (burst: a flash, a tracer or a streak that lives about a tenth of a second) each sample is a burst of
    // frames drawn from one shot's event on, judged on the frame where the effect shows most
    const fight = (atk, cnt, burst, after = 0) => async ([x, y]) => {
      await spawn("hauler", 3, 1, x + 150, y); await spawn(atk, cnt, 0, x - 60, y);
      const a = await waitIds(atk, 0, x - 60, y, cnt), t = await waitIds("hauler", 1, x + 150, y, 1);
      const seq = await seqNow();
      if (t.length) await ev(`cmd({c:'attack', ids:${JSON.stringify(a)}, tid:${t[0]}}); 1`);
      const e = await waitEv(seq, "shot", a, 10000);
      await b.wait(after);
      return [[[x - 100, y - 40], [x + 190, y + 40]], { shots: burst && e ? a : null, fired: !!e }];
    };
    const BURST = [0, 0.015, 0.03, 0.045, 0.06, 0.08, 0.1, 0.13];
    const scenes = [
      ["own cloaked Veilblades", "see", async ([x, y]) => { await spawn("veilblade", 5, 0, x, y); await waitIds("veilblade", 0, x, y, 5, 200); await b.wait(2500); return [[[x - 50, y - 50], [x + 50, y + 50]]]; }, 4, 300],
      // (the bodies lie 7 s and more before they fade over 2 s (fx.js died): sampled from then, by the 'die' events)
      ["a dying body's fade", "see", async ([x, y]) => {
        await spawn("engineer", 6, 1, x + 30, y); const v = await waitIds("engineer", 1, x + 30, y, 6, 200);
        const seq = await seqNow(); await spawn("spider", 10, 0, x - 30, y);
        return [[[x - 60, y - 50], [x + 90, y + 50]], { dies: v, seq }]; }, 14, 300],
      ["the placement ghost", "ghost", async ([x, y]) => { await ev(`(() => { const p = toScreen(${Math.round(x)}, ${Math.round(y)}); G.mode = {type:'build', kind:'barracks'}; G.mouse.in = true; G.mouse.canvas = true; G.mouse.x = p[0]; G.mouse.y = p[1]; })(); 1`); await b.wait(1500); return [[[x - 60, y - 60], [x + 60, y + 60]], { undo: "G.mode = null" }]; }, 3, 300],
      ["smoke and the Town Hall's working plume", "fx", async () => { await ev(`cmd({c:'train', ids:[${hall[2]}], kind:'engineer'}); cmd({c:'train', ids:[${hall[2]}], kind:'engineer'}); 1`); await b.wait(3000); return [[[hx - 80, hy - 110], [hx + 80, hy + 40]]]; }, 6, 300, true],
      ["muzzle flash and rifle tracers", "fx", fight("rifleman", 8, true), 10, 0],
      ["arrows in flight", "fx", fight("archer", 8, true), 10, 0],
      ["Bog Spitter globs", "fx", fight("spitter", 6, true), 8, 0],
      ["fire (Flame Troopers)", "fx", fight("flamer", 6, false, 500), 12, 200],
      ["a Call Lightning bolt", "fx", async ([x, y]) => {
        await spawn("stormcaller", 2, 0, x - 120, y); await spawn("hauler", 2, 1, x + 60, y);
        const c = await waitIds("stormcaller", 0, x - 120, y, 2);
        await ev(`cmd({c:'lightning', ids:${JSON.stringify(c)}, x:${Math.round(x + 60)}, y:${Math.round(y)}}); 1`); await b.wait(1300);
        return [[[x + 10, y - 60], [x + 110, y + 40]]]; }, 16, 120],
      ["shells and a scorch (Mortars)", "late", async ([x, y]) => {
        await spawn("mortar", 3, 0, x - 200, y);
        const m = await waitIds("mortar", 0, x - 200, y, 3), seq = await seqNow();
        // (until three shells have burst there, by their 'boom' events, rather than for a fixed 9 s)
        await ev(`cmd({c:'ground', ids:${JSON.stringify(m)}, x:${Math.round(x + 80)}, y:${Math.round(y)}}); 1`);
        await waitEv(seq, "boom", null, 25000, x + 80, y, 120, 3);
        await ev(`cmd({c:'stop', ids:${JSON.stringify(m)}}); 1`); await b.wait(2500);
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
        await spawn("mortar", 4, 0, x, y);
        const a = await waitIds("mortar", 0, x, y, 4);
        await ev(`cmd({c:'move', ids:${JSON.stringify(a)}, x:${Math.round(x + 40)}, y:${Math.round(y + 200)}}); cmd({c:'move', ids:${JSON.stringify(a)}, x:${Math.round(x + 200)}, y:${Math.round(y + 200)}, q:1}); 1`);
        await b.wait(400);
        const on = `G.sel = new Set(${JSON.stringify(a)}); (() => { const p = toScreen(${Math.round(x + 150)}, ${Math.round(y - 60)}); G.mode = {type:'target', cmd:'ground'}; G.mouse.in = true; G.mouse.canvas = true; G.mouse.x = p[0]; G.mouse.y = p[1]; })()`;
        await ev(on + "; 1"); await b.wait(500);
        return [[[x - 30, y - 100], [x + 210, y + 210]], { on, off: "G.sel = new Set(); G.mode = null", undo: "G.sel = new Set(); G.mode = null" }]; }, 3, 300],
      // (the Stinger Swarm's wing blur, the one blended part of a unit's own model: forty faint fans over the cloud, which
      // flies at 3 tiles, so the region reaches up the screen from the spot)
      ["the Stinger Swarm's wing blur", "late", async ([x, y]) => { await spawn("swarm", 3, 0, x, y); await waitIds("swarm", 0, x, y, 3, 200); await b.wait(2500); return [[[x - 60, y - 150], [x + 60, y + 10]]]; }, 4, 300],
      ["lamps and hearth glows at night", "late", async () => {
        await ev(`for (let i = 0; i < 4 && OV.tod !== 'night'; i++) OV.cycleTod(); 1`); await b.wait(2500);
        return [[[hx - 160, hy - 160], [hx + 160, hy + 120]], { undo: "for (let i = 0; i < 4 && OV.tod !== 'day'; i++) OV.cycleTod()" }]; }, 4, 300, true],
    ];
    console.log(`late3d: quality ${quality} (tier ${tier}); pixels each thing changes in its region, summed: without the pass / with it`);
    let k = 0, used = 0;
    for (const [name, filter, stage, samples, gap, atBase] of scenes) {
      // (a spot of its own for each scene away from the base)
      const at = atBase ? [hx, hy] : spots[used++]; k++;
      if (only && !only.split(",").some((s) => name.includes(s))) continue;
      n++;
      // (a scene not seen even without the pass is staged again, twice at most, before it counts as not staged)
      let off = 0, on = 0, w = 0, h = 0, o = {}, tries = 0, best = null;
      for (; tries < (quality === "low" && LOW_NONE.has(name) ? 1 : 3) && off < 30; tries++) {
        await look(atBase ? hx : at[0] + 40, atBase ? hy : at[1]);
        await b.wait(400);
        const [pts, o1 = {}] = await stage(at); o = o1;
        await look((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
        const M = (t) => ev(`JSON.stringify(LATE3D.measure(${JSON.stringify(pts)}, 24, ${JSON.stringify(filter)}, ${JSON.stringify(o.on || null)}, ${JSON.stringify(o.off || null)}, ${t}, ${!!dump}))`).then(JSON.parse);
        off = 0; on = 0;
        let seq = 0;
        for (let i = 0; i < samples; i++) {
          let r = null;
          if (o.shots) {
            // the newest shot of ours since the last burst: frames from its event on, the one showing most kept
            const e = await waitEv(seq, "shot", o.shots, 4000);
            if (!e) break;
            const last = await J(`const l = LATE3D.since(${e[0] - 1}, 'shot', ${JSON.stringify(o.shots)}); return l[l.length - 1]`);
            seq = last[0];
            for (const d of BURST) { const q = await M(last[2] + d); if (q && (!r || q.off > r.off)) r = q; }
          } else if (o.dies) {
            // (only while a body may be fading: from 6.5 to 10.5 s after its 'die' event; waited for, up to 30 s for the
            // first death)
            let go = false;
            for (const t0 = Date.now(); Date.now() - t0 < 30000;) {
              const st = await J(`const now = performance.now(), d = LATE3D.since(${o.seq}, 'die', ${JSON.stringify(o.dies)}).map((e) => (now - e[1]) / 1000);
                return [d.some((a) => a >= 6.5 && a <= 10.5), d.some((a) => a < 6.5) ? 6.5 - Math.max(...d.filter((a) => a < 6.5)) : 0, d.length]`);
              if (st[0]) { go = true; break; }
              if (st[2] && st[1] === 0) break;                    // (every body seen has faded)
              await b.wait(st[2] ? Math.min(st[1] * 1000, 3000) : 200);
            }
            if (!go) break;
            r = await M(null);
          } else r = await M(null);
          if (process.env.LATE3D_DEBUG) console.log(`    sample ${i}: ${r ? r.off + " / " + r.on : "-"}`);
          if (r) { off += r.off; on += r.on; w = r.w; h = r.h; if (r.png && (!best || r.off > best.off)) best = r; }
          await b.wait(gap);
        }
        if (off < 30 && o.undo) await ev(o.undo + "; 1");
      }
      if (best) fs.writeFileSync(path.join(dump, `late3d-${quality}-${k - 1}.png`), Buffer.from(best.png.split(",")[1], "base64"));
      if (shots) await b.shot(path.join(shots, `late3d-${quality}-${k - 1}.png`));
      if (o.undo) await ev(o.undo + "; 1");
      const staged = off >= 30, ok = staged && on >= 0.5 * off;
      // (on Low the models' own effects are off (actors.js QUALITY low fx: false), and a body's fade is not drawn
      // see-through there: nothing to stage is not a failure there, a lost late draw (with it far less than without) is)
      if (!staged && quality === "low" && LOW_NONE.has(name)) { console.log(`  n/a  ${name}: ${off} / ${on} (not drawn see-through on Low)`); n--; continue; }
      if (!ok) fails++;
      console.log(`  ${ok ? "PASS" : "FAIL"} ${name}: ${off} / ${on} (${w}x${h} px)${tries > 1 ? ` (staged ${tries} times)` : ""}${staged ? "" : " (not seen without the pass either: not staged)"}`);
    }
    const bad = b.logs.filter((l) => /^\[(error|warn)\]/.test(l) && !/deprecated with r150|Multiple instances of Three|\[model\]/.test(l));
    console.log(`  console errors/warnings: ${bad.length}`); for (const l of bad.slice(0, 6)) console.log("    " + l.slice(0, 200));
    console.log(fails ? `FAIL: ${fails} of ${n}` : `PASS: ${n} of ${n}`);
  } finally { await b.close(); }
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
