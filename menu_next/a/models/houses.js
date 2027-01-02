// The Concord town's dwellings, built from the Concord parts library (view3d/parts/CONCORD.md): walls in English bond
// with real openings, sash windows, panelled doors in the owner's colour, slate roofs and brick stacks. Each export is a
// model module (meta, build, pose) for view3d/rig.js: a whole row is one model, so a street is a handful of instances.
// Rows face +z; the middle of the front wall's foot is at z = d / 2.
import * as C from '../../../view3d/parts/concord.js';

const UP = 0.6, GR = 0.92;                 // storey heights (SPEC.storey)
// The menu's own brickwork, a variant of the kit's English bond (concord.bond, which the game's buildings keep): seen
// close under a low sun, bricks need worn rounded arrises, recessed mortar that is not a hard black line, chipped
// corners, the odd spalled face and burnt header, and colour that varies brick by brick; the height painter gives the
// relief the low sun rakes.
function menuBond(K) {
  const paint = (ctx, Sz, colour) => {
    const R = K.rng(91), h = Sz / 8, nz = K.noise2(41, 32);
    ctx.fillStyle = colour ? '#9a8f80' : '#3a3a3a'; ctx.fillRect(0, 0, Sz, Sz);
    if (colour) for (let i = 0; i < 1400; i++) { const g = 120 + R() * 60 | 0; ctx.fillStyle = `rgba(${g},${g - 8},${g - 18},0.35)`; ctx.fillRect(R() * Sz, R() * Sz, 2, 2); }
    for (let r = 0; r < 8; r++) {
      const n = r % 2 ? 8 : 4, w = Sz / n, off = r % 2 ? w / 2 : 0;
      for (let c = -1; c <= n; c++) {
        const x = c * w + off + (R() - 0.5) * 2, y = r * h + (R() - 0.5) * 1.5, k = 0.72 + R() * 0.38, burnt = r % 2 && R() < 0.22, spall = R() < 0.06;
        const col = burnt ? [96 * k, 52 * k, 44 * k] : [168 * k, (74 + R() * 26) * k, (52 + R() * 16) * k];
        // the bevel: three nested rectangles, the outer darker and lower, the face lighter and higher
        for (let s = 0; s < 3; s++) { const ins = 3 + s * 1.6, lv = [0.72, 0.88, 1][s];
          ctx.fillStyle = colour ? `rgb(${col[0] * lv | 0},${col[1] * lv | 0},${col[2] * lv | 0})` : `rgb(${(110 + s * 45 + R() * 20) | 0},${(110 + s * 45) | 0},${(110 + s * 45) | 0})`;
          ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x + ins, y + ins, w - 2 * ins, h - 2 * ins, 2.5 - s * 0.6); else ctx.rect(x + ins, y + ins, w - 2 * ins, h - 2 * ins); ctx.fill(); }
        // chipped corners and a spalled face, lower and darker
        for (let q = 0; q < 3; q++) if (R() < 0.45) { const cx = x + (R() < 0.5 ? 4 : w - 4), cy = y + (R() < 0.5 ? 4 : h - 4); ctx.fillStyle = colour ? 'rgba(70,50,40,0.8)' : '#4a4a4a'; ctx.beginPath(); ctx.arc(cx, cy, 1.5 + R() * 3, 0, 6.3); ctx.fill(); }
        if (spall) { ctx.fillStyle = colour ? 'rgba(120,70,52,0.9)' : '#6a6a6a'; ctx.beginPath(); ctx.ellipse(x + w * (0.3 + R() * 0.4), y + h / 2, w * 0.22, h * 0.3, R(), 0, 6.3); ctx.fill(); }
      }
    }
    if (colour) { const im = ctx.getImageData(0, 0, Sz, Sz), d = im.data; for (let i = 0; i < Sz * Sz; i++) { const k = 0.84 + nz((i % Sz) / 12, ((i / Sz) | 0) / 12) * 0.3; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; } ctx.putImageData(im, 0, 0); }
  };
  return K.layer('menu.bond', { albedo: (c, S) => paint(c, S, true), height: (c, S) => paint(c, S, false) });
}
// a small seeded random of the row's own (the row's plan is made once, outside the bake, so its height is known to meta)
function rand(seed) { let t = (seed * 2654435761) >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
// The fronts a house may have: brick in four tones (red, brown, smoke-dulled, yellow stock), rendered and painted
// (cream, ochre, stone grey, a faded green, whitewash, a dusty pink), or dressed stone; and its roof: Welsh slate, blue-
// black slate, a soot-dark one, red clay tile, a lighter grey slate. Tints on materials kept white, so one material serves
// every house and the row stays a few draw calls.
const BRICK = [[1, 0.9, 0.84], [0.8, 0.66, 0.58], [0.7, 0.62, 0.57], [0.98, 0.88, 0.7]];
const PAINT = [[0.86, 0.8, 0.68], [0.82, 0.7, 0.5], [0.72, 0.7, 0.65], [0.64, 0.68, 0.58], [0.9, 0.88, 0.82], [0.8, 0.66, 0.6]];
const STONE = [[0.76, 0.74, 0.7], [0.68, 0.66, 0.62], [0.6, 0.59, 0.57]];
const ROOF = [[0.75, 0.7, 0.68], [0.5, 0.53, 0.6], [0.42, 0.4, 0.4], [0.86, 0.5, 0.36], [0.82, 0.82, 0.84]];
// The row's plan: houses gathered in runs of one to three under one roof (built together by one builder), each run its
// own storeys (o.vary: the chance a run is a storey taller or lower than the street's), roof pitch and covering; each
// house its own front (o.render: the share rendered and painted, o.stone: the share in stone), a bay (o.bays) and a step.
function rowPlan(o) {
  const R = rand(o.seed || 7), n = o.n, st = o.storeys, out = [], runs = [];
  const roofs = o.roofs || [0, 1, 2, 3, 4], uniform = o.roof && o.roof !== 'gable';
  for (let i = 0; i < n;) {
    const len = uniform ? n : Math.min(n - i, 1 + Math.floor(R() * 3)), q = R();
    const s = uniform ? st : Math.max(1, st + (q < (o.vary || 0) / 2 ? 1 : q < (o.vary || 0) ? -1 : 0));
    const run = { i0: i, i1: i + len, st: s, H: GR + UP * (s - 1), pitch: (o.pitch || 35) + (uniform ? 0 : (R() - 0.5) * 12), roof: ROOF[roofs[Math.floor(R() * roofs.length)]], tc: o.tc !== false && R() < 0.4 };
    runs.push(run);
    for (let k = 0; k < len; k++, i++) { const f = R();
      const front = f < (o.stoneShare || 0) ? 'stone' : f < (o.stoneShare || 0) + (o.render || 0) ? 'render' : 'brick';
      out.push({ run, front, tone: front === 'stone' ? STONE[Math.floor(R() * 3)] : front === 'render' ? PAINT[Math.floor(R() * PAINT.length)] : BRICK[Math.floor(R() * BRICK.length)], bay: !o.shop && R() < (o.bays || 0) }); }
  }
  return { houses: out, runs, H: Math.max(...runs.map((r) => r.H)) };
}
function rowModel(id, o) {
  const n = o.n, W = o.w, D = o.d, L = n * W, PL = rowPlan(o);
  const meta = { id, name: o.name, kind: 'building', faction: 'concord', class: 'building-huge', size: Math.ceil(L) + 1, radius: L / 2, height: PL.H + 1,
    clips: { idle: { dur: 8, loop: true, frames: 2 } } };
  function build(K) {
    const lod = K.lod;
    K.bone('row');
    const R = K.rng(o.seed || 7), m = C.mats(K), T = K.THREE;
    const bondM = K.M.custom({ name: 'brickMenu', color: 0xffffff, rough: 0.88, layer: menuBond(K), bump: 5 });
    const renderM = K.M.stone({ color: 0xf4efe6, rough: 0.95 });
    const roofM = K.M.slate({ color: 0xc4b4a8, rough: 0.85 });
    // (the kit lays brick at twice life size for the game's distant view; close up the menu wants true courses, about
    // 28 to a door, so the brick's texture coordinates are doubled, once per geometry; the civic ashlar's blocks, cut
    // for a building seen from the game's height, four times)
    const done = new WeakSet(), fine = (g, k = 2) => { const uv = g && g.attributes && g.attributes.uv; if (uv && !done.has(g)) { done.add(g); for (let i = 0; i < uv.array.length; i++) uv.array[i] *= k; uv.needsUpdate = true; } return g; };
    // a house's walls built with its own front: the wall builder's brick (or ashlar) parts swapped, as they are added
    // through K.mesh, for the house's material and tint; a run's roof likewise takes its covering's tint
    const mesh0 = K.mesh, hex = (t) => new T.Color(...t).getHex();
    const dressed = (h, f) => { const c = hex(h.tone), mat = h.front === 'render' ? renderM : h.front === 'stone' ? m.ashlar : bondM;
      K.mesh = (g, mt, op = {}) => (mt === m.brick || mt === m.ashlar) && op.color === undefined ? mesh0.call(K, mat === bondM ? fine(g) : mat === m.ashlar ? fine(g, 4) : g, mat, Object.assign({}, op, { color: c })) : mesh0.call(K, g, mt, op);
      try { f(); } finally { K.mesh = mesh0; } };
    const covered = (run, f) => { const c = hex(run.roof); K.mesh = (g, mt, op = {}) => mt === m.roof && op.color === undefined ? mesh0.call(K, g, roofM, Object.assign({}, op, { color: c })) : mesh0.call(K, g, mt, op);
      try { f(); } finally { K.mesh = mesh0; } };
    const kindOf = (h) => (h.front === 'stone' ? 'ashlar' : 'brick');
    const ridgeOf = (run) => (D / 2) * Math.tan((run.pitch * Math.PI) / 180) * (o.roof === 'mansard' ? 0.7 : 1);
    PL.houses.forEach((h, i) => {
      const x = -L / 2 + W * (i + 0.5), flip = (i % 2) ? -1 : 1, ops = [], H = h.run.H, st = h.run.st, dx = -0.24 * flip * W / 1.1, wx = 0.24 * flip * W / 1.1;
      if (o.shop) { ops.push({ kind: 'door', x: -0.3 * flip * W / 1.1, y: 0 }); ops.push({ kind: 'window', x: 0.18 * flip * W / 1.1, y: 0.2, w: 0.5, h: 0.55, head: 'lintel' }); }
      else { ops.push({ kind: 'door', x: dx, y: 0, head: h.front === 'brick' ? 'gauged' : 'lintel' }); if (!h.bay) ops.push({ kind: 'window', x: wx, y: 0.28, head: h.front === 'brick' ? 'gauged' : 'lintel' }); }
      for (let s = 1; s < st; s++) for (const ux of (W > 1 ? [-0.26, 0.26] : [0])) ops.push({ kind: 'window', x: ux * W / 1.1, y: GR + UP * (s - 1) + 0.14, head: h.front === 'brick' ? 'gauged' : 'lintel', fill: { broken: R() < 0.03 ? 0.4 : 0 } });
      dressed(h, () => C.wall(K, 'row', { w: W, h: H, kind: kindOf(h), pos: [x, 0, D / 2], strings: h.front === 'render' ? [] : [GR], quoins: h.front !== 'render' && (i === 0 || i === n - 1), cornice: h.front === 'stone' ? true : 'eaves', openings: ops }));
      // a bay window on the ground floor (the better houses'), shallow, so the pavement keeps its width: its front a
      // short wall with a wide window, its cheeks and a lead roof
      if (h.bay) { const bw = 0.56, bd = 0.13, bh = 0.78;
        dressed(h, () => { C.wall(K, 'row', { w: bw, h: bh, kind: kindOf(h), t: 0.06, pos: [x + wx, 0, D / 2 + bd], quoins: false, strings: [], cornice: 'eaves', openings: [{ kind: 'window', x: 0, y: 0.22, w: 0.4, h: 0.46, head: 'lintel' }] });
          for (const s of [-1, 1]) K.mesh(K.box(0.05, bh, bd, 0), m.brick, { bone: 'row', pos: [x + wx + s * (bw / 2 - 0.025), bh / 2, D / 2 + bd / 2] }); });
        K.mesh(K.box(bw + 0.04, 0.05, bd + 0.05, 0), m.lead, { bone: 'row', pos: [x + wx, bh + 0.02, D / 2 + bd / 2] }); }
      // a stone step at the door (the shop's flush with its threshold)
      if (lod < 2 && !o.shop) K.mesh(K.box(0.32, 0.05, 0.09, 0), m.stone, { bone: 'row', pos: [x + dx, 0.025, D / 2 + 0.045] });
      // (the weather on the faces is laid over them on the page: furnish.js)
      // a cast-iron downpipe at the party wall, from the gutter to the ground
      if (lod < 2 && i < n - 1) K.mesh(K.cyl(0.016, 0.016, Math.min(H, PL.houses[i + 1].run.H), 5), m.black, { bone: 'row', pos: [x + W / 2, Math.min(H, PL.houses[i + 1].run.H) / 2, D / 2 + 0.03] });
      // a shop's fascia board over its window, painted, its name in pale letters
      if (o.shop && lod < 2) { K.mesh(K.box(W * 0.94, 0.13, 0.03, 0), i % 3 ? m.paint : m.black, { bone: 'row', pos: [x, GR - 0.1, D / 2 + 0.03] });
        K.mesh(K.box(W * (0.4 + R() * 0.3), 0.04, 0.01, 0), m.cream, { bone: 'row', pos: [x, GR - 0.1, D / 2 + 0.05] }); }
      // back: windows only, brick whatever the front (a rendered front was the street's show)
      const bops = [{ kind: 'window', x: 0.2, y: 0.3 }];
      for (let s = 1; s < st; s++) bops.push({ kind: 'window', x: -0.2, y: GR + UP * (s - 1) + 0.14 });
      dressed(h.front === 'render' ? Object.assign({}, h, { front: 'brick', tone: BRICK[i % 4] }) : h, () => C.wall(K, 'row', { w: W, h: H, kind: kindOf(h), pos: [x, 0, -D / 2], rot: [0, Math.PI, 0], quoins: false, cornice: lod < 2 ? 'eaves' : false, openings: lod === 2 ? [] : bops }));
      if (lod < 2 && o.lamps && i % 2 === 0) C.lampG(K, 'row', { mount: 'wall', pos: [x - 0.48 * flip * W / 1.1, 0.72, D / 2 + 0.01] });
    });
    // gable ends: the row's two, and a party gable where a run stands taller than its neighbour (its side above the
    // lower roof)
    const H0 = PL.runs[0].H, H1 = PL.runs[PL.runs.length - 1].H;
    dressed(PL.houses[0], () => C.wall(K, 'row', { w: D, h: H0, kind: kindOf(PL.houses[0]), pos: [-L / 2, 0, 0], rot: [0, -Math.PI / 2, 0], quoins: false, cornice: false, openings: [] }));
    dressed(PL.houses[n - 1], () => C.wall(K, 'row', { w: D, h: H1, kind: kindOf(PL.houses[n - 1]), pos: [L / 2, 0, 0], rot: [0, Math.PI / 2, 0], quoins: false, cornice: false, openings: [] }));
    for (let k = 1; k < PL.runs.length; k++) { const a = PL.runs[k - 1], b = PL.runs[k]; if (a.H === b.H) continue; const hi = a.H > b.H ? a : b, xb = -L / 2 + W * b.i0, h = PL.houses[hi === a ? a.i1 - 1 : b.i0];
      dressed(h, () => C.wall(K, 'row', { w: D, h: hi.H, kind: kindOf(h), pos: [xb + (hi === a ? 0.001 : -0.001), 0, 0], rot: [0, hi === a ? Math.PI / 2 : -Math.PI / 2, 0], quoins: false, cornice: false, plinth: false, openings: [] })); }
    // the roofs, one to a run, each its own pitch and covering
    for (const run of PL.runs) { const rl = (run.i1 - run.i0) * W, cx = -L / 2 + W * (run.i0 + run.i1) / 2;
      covered(run, () => C.roof(K, 'row', { type: o.roof || 'gable', w: rl, d: D, pos: [cx, run.H, 0], pitch: run.pitch, tc: run.tc, banded: !!o.banded, dormers: o.dormers || 0, gables: o.roof === 'gable' || !o.roof })); }
    // the roof's age on a gabled row: moss in the damp lower courses and along the north slope, here and there a slate
    // slipped askew or gone (its dark gap), lead flashings mended in a lighter grey
    if (lod < 2 && (o.roof || 'gable') === 'gable') { const moss = K.M.custom({ name: 'roofMoss', color: 0x3c4a26, rough: 1 }), gap = K.M.custom({ name: 'slateGap', color: 0x141416, rough: 1 });
      for (const run of PL.runs) { const pa = (run.pitch * Math.PI) / 180, ridge = ridgeOf(run), x0 = -L / 2 + W * run.i0 + 0.1, rl = (run.i1 - run.i0) * W - 0.2, nh = run.i1 - run.i0, mossy = run.roof !== ROOF[3] || R() < 0.5;
        if (mossy) for (const sd of [1, -1]) for (let k = 0; k < nh * (sd < 0 ? 3 : 2); k++) { const f = 0.05 + R() * (sd < 0 ? 0.8 : 0.35), x = x0 + R() * rl, z = sd * (D / 2) * (1 - f), y = run.H + ridge * f + 0.025;
          K.mesh(new T.PlaneGeometry(0.12 + R() * 0.25, 0.08 + R() * 0.12), moss, { bone: 'row', pos: [x, y, z], rot: [-(Math.PI / 2 - pa) * sd - (sd < 0 ? Math.PI : 0), sd < 0 ? Math.PI : 0, 0], shadow: false }); }
        for (let k = 0; k < nh; k++) { if (R() < 0.4) continue; const f = 0.15 + R() * 0.7, x = x0 + R() * rl, z = (D / 2) * (1 - f), y = run.H + ridge * f + 0.03, slip = R() < 0.5;
          K.mesh(slip ? K.box(0.07, 0.006, 0.1, 0) : new T.PlaneGeometry(0.06, 0.08), slip ? m.slate : gap, { bone: 'row', pos: [x, y, z], rot: slip ? [pa, 0, (R() - 0.5) * 0.9] : [-(Math.PI / 2 - pa), 0, 0], shadow: false }); } } }
    // the stacks on the party walls, standing on the taller side's ridge
    for (let i = 0; i <= n; i++) {
      if (o.stacks === 'ends' && i > 0 && i < n) continue;
      const runs = [PL.houses[Math.max(0, i - 1)].run, PL.houses[Math.min(n - 1, i)].run], run = runs[0].H + ridgeOf(runs[0]) >= runs[1].H + ridgeOf(runs[1]) ? runs[0] : runs[1];
      const H = run.H, ridge = ridgeOf(run), x = -L / 2 + W * i + (i === 0 ? 0.12 : i === n ? -0.12 : 0);
      // stacks of different heights (one raised later against a downdraught), each with its own row of pots: plain, tall,
      // capped, one broken
      const sh = 0.42 + ridge * 0.5 + (R() < 0.25 ? 0.18 : (R() - 0.5) * 0.08);
      if (lod < 2) { C.stack(K, 'row', { type: 'S', height: sh, radius: 0.085, pos: [x, H + ridge * 0.45, 0] });
        const np = 1 + ((R() * 3) | 0); for (let q = 0; q < np; q++) { const ph = 0.06 + R() * 0.1, px = x + (q - (np - 1) / 2) * 0.055;
          K.mesh(K.cyl(0.018, 0.024, ph, 7), m.terracotta, { bone: 'row', pos: [px, H + ridge * 0.45 + sh + ph / 2, 0] });
          if (R() < 0.3) K.mesh(K.cyl(0.03, 0.022, 0.03, 7), m.black, { bone: 'row', pos: [px, H + ridge * 0.45 + sh + ph + 0.015, 0] }); } }
      else K.mesh(K.box(0.17, 0.42 + ridge * 0.5, 0.17, 0), K.M.brick(), { bone: 'row', pos: [x, H + ridge * 0.45 + (0.42 + ridge * 0.5) / 2, 0] });
      // (every stack a source: the page lights a few of them, city.js)
      K.emit('smoke', { bone: 'row', pos: [x, H + ridge * 0.45 + sh + 0.1, 0], rate: 0.25, life: 5, size: [0.06, 0.45] });
    }
  }
  // (plan: each house's height, for the weather furnish.js lays over the faces)
  return { meta, build, pose() {}, plan: { w: W, heights: PL.houses.map((h) => h.run.H) } };
}

export const terrace = rowModel('terrace', { name: 'Terrace of six', n: 6, w: 1.1, d: 1.25, storeys: 2, lamps: true, seed: 3, vary: 0.25, render: 0.12, bays: 0.3, roofs: [0, 1, 3, 4] });
// (a second terrace of six, its own bricks and weather, so a street is not one row repeated: the older one, near the
// works, its roofs soot-dark)
export const terraceB = rowModel('terraceB', { name: 'Terrace of six, older', n: 6, w: 1.1, d: 1.25, storeys: 2, lamps: true, seed: 17, smoky: true, vary: 0.2, render: 0.05, roofs: [0, 2, 2, 1] });
export const terrace4 = rowModel('terrace4', { name: 'Terrace of four, grey slate', n: 4, w: 1.1, d: 1.25, storeys: 2, tc: false, seed: 5, smoky: true, vary: 0.3, render: 0.15, bays: 0.2, roofs: [0, 1, 4] });
export const tenement = rowModel('tenement', { name: 'Tenement block', n: 3, w: 1.6, d: 1.6, storeys: 4, roof: 'mansard', dormers: 3, stacks: 'ends', lamps: true, seed: 9, roofs: [1] });
export const shops = rowModel('shops', { name: 'Shops with rooms over', n: 4, w: 1.2, d: 1.4, storeys: 3, roof: 'hip', banded: true, shop: true, lamps: true, stacks: 'ends', seed: 11, render: 0.3, stoneShare: 0.15, roofs: [0] });
// (more of the town's variety: a taller terrace of three storeys, villas for the better streets under the ridge, and a
// lower row of shops with a gable roof)
export const terrace3 = rowModel('terrace3', { name: 'Terrace of five, three storeys', n: 5, w: 1.1, d: 1.4, storeys: 3, tc: false, seed: 29, smoky: true, lamps: true, vary: 0.3, render: 0.1, roofs: [0, 1, 2] });
export const villas = rowModel('villas', { name: 'Villas, three under a hipped roof', n: 3, w: 1.5, d: 1.6, storeys: 2, roof: 'hip', seed: 41, lamps: true, render: 0.4, stoneShare: 0.2, bays: 0.8, roofs: [1] });
export const shopsB = rowModel('shopsB', { name: 'Shops, a lower row', n: 3, w: 1.2, d: 1.4, storeys: 2, shop: true, seed: 53, lamps: true, smoky: true, vary: 0.3, render: 0.3, roofs: [0, 3, 1] });
// a rendered terrace of the better sort: painted stucco fronts, three storeys under a low slate roof, bays below
export const rendered = rowModel('rendered', { name: 'Stucco terrace', n: 4, w: 1.2, d: 1.4, storeys: 3, pitch: 24, tc: false, seed: 61, lamps: true, vary: 0.15, render: 0.85, stoneShare: 0.1, bays: 0.5, roofs: [1, 4, 0] });
// the old town's cottages by the river, older than the works: stone and whitewash, steep roofs of stone slate and
// pantile, a storey lower here and there
export const cottages = rowModel('cottages', { name: 'Old stone cottages', n: 3, w: 1.05, d: 1.1, storeys: 2, pitch: 44, tc: false, seed: 67, vary: 0.5, stoneShare: 0.65, render: 0.3, roofs: [2, 3, 0] });
// the square's grander fronts: dressed stone, three storeys, a hipped roof behind the cornice
export const grand = rowModel('grand', { name: 'Stone fronts on the square', n: 3, w: 1.6, d: 1.7, storeys: 3, roof: 'hip', pitch: 26, tc: false, seed: 71, lamps: true, stacks: 'ends', stoneShare: 1, roofs: [1] });
// A back kitchen (the outshut): the single-storey extension behind a terrace house, its scullery door and window to the
// yard, a lean-to roof falling away from the house, a stove's iron flue. Placed by the plan where the yard has room for it
// (plan.js OUTSHUT), paired across the party wall with the neighbour's. Its own +z faces the yard; the house is at -z.
export const outshut = { meta: { id: 'outshut', name: 'Back kitchen', kind: 'building', faction: 'concord', class: 'building-huge', size: 1, radius: 0.4, height: 1.2,
  clips: { idle: { dur: 8, loop: true, frames: 2 } } },
  build(K) {
    K.bone('row');
    const m = C.mats(K), w = 0.55, d = 0.5, h = 0.78;
    const bondM = K.M.custom({ name: 'brickMenu', color: 0xffffff, rough: 0.88, layer: menuBond(K), bump: 5 }), c = new K.THREE.Color(0.86, 0.74, 0.66).getHex();
    const mesh0 = K.mesh; K.mesh = (g, mt, op = {}) => mt === m.brick ? mesh0.call(K, g, bondM, Object.assign({}, op, { color: c })) : mesh0.call(K, g, mt, op);
    try {
      C.wall(K, 'row', { w, h, pos: [0, 0, d / 2], quoins: false, strings: [], cornice: 'eaves', openings: [{ kind: 'door', x: -0.12, y: 0, w: 0.2, h: 0.5 }, { kind: 'window', x: 0.14, y: 0.3, w: 0.18, h: 0.26, head: 'lintel' }] });
      for (const s of [-1, 1]) C.wall(K, 'row', { w: d, h, pos: [s * w / 2, 0, 0], rot: [0, s * Math.PI / 2, 0], quoins: false, strings: [], cornice: false, openings: [] });
    } finally { K.mesh = mesh0; }
    C.roof(K, 'row', { type: 'leanto', w, d, pos: [0, h, 0], pitch: 24, tc: false });
    if (K.lod < 2) K.mesh(K.cyl(0.02, 0.02, 0.5, 6), m.black, { bone: 'row', pos: [w / 2 - 0.1, h + 0.25 + 0.1, -d / 2 + 0.08] });
  },
  pose() {} };
// A burnt-out row of four (the war's one shell that reached the town, or a chip-pan fire: nobody has rebuilt): the end
// gables standing to the eaves, soot-black above the windows, the front's ground storey in jagged stumps, heaps of
// fallen brick and slate inside, charred joists leaning out of them, and a hoarding of boards along the pavement with
// the bills pasted on it. Same footprint as the terrace of four.
export const burnt = { meta: { id: 'burnt', name: 'A burnt-out row', kind: 'building', faction: 'concord', class: 'building-huge', size: 6, radius: 2.2, height: 2.2,
  clips: { idle: { dur: 8, loop: true, frames: 2 } } },
  build(K) {
    K.bone('row');
    const m = C.mats(K), T = K.THREE, R = K.rng(83), L = 4.4, D = 1.25, H = GR + UP;
    const bondM = K.M.custom({ name: 'brickMenu', color: 0xffffff, rough: 0.88, layer: menuBond(K), bump: 5 }), char = K.M.custom({ name: 'charBlack', color: 0x1a1714, rough: 1 });
    const mesh0 = K.mesh, sooty = (c, f) => { K.mesh = (g, mt, op = {}) => mt === m.brick ? mesh0.call(K, g, bondM, Object.assign({}, op, { color: c })) : mesh0.call(K, g, mt, op); try { f(); } finally { K.mesh = mesh0; } };
    const black = new T.Color(0.42, 0.36, 0.33).getHex(), brick = new T.Color(0.8, 0.66, 0.58).getHex();
    // the gables, with the flues of the lost hearths and the line of the roof on the neighbour's side
    for (const s of [-1, 1]) sooty(black, () => C.wall(K, 'row', { w: D, h: H, pos: [s * L / 2, 0, 0], rot: [0, s * Math.PI / 2, 0], quoins: false, cornice: false, openings: [] }));
    for (const s of [-1, 1]) sooty(black, () => C.stack(K, 'row', { type: 'S', height: 0.5, radius: 0.085, pos: [s * (L / 2 - 0.08), H, 0] }));
    // the front's stumps: piers between the openings, broken off at different heights; the window holes empty
    const piers = [[-2.2, -1.75, 0.9], [-1.45, -0.8, 1.3], [-0.5, -0.1, 0.55], [0.35, 0.75, 0.25], [1.05, 1.5, 1.15], [1.8, 2.2, 0.7]];
    for (const [a, b, h] of piers) sooty(brick, () => C.wall(K, 'row', { w: b - a, h, pos: [(a + b) / 2, 0, D / 2], quoins: false, strings: [], cornice: false, openings: [] }));
    for (const [a, b, h] of piers.slice(0, 4)) sooty(brick, () => C.wall(K, 'row', { w: b - a, h: h * 0.7, pos: [(a + b) / 2, 0, -D / 2], rot: [0, Math.PI, 0], quoins: false, strings: [], cornice: false, openings: [] }));
    // heaps of fallen brick and slate, black with char
    const heap = (x, z, r, h, c) => { const g = new T.IcosahedronGeometry(1, K.lod === 0 ? 1 : 0), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) * r * (0.8 + R() * 0.4), Math.max(-0.1, y) * h * (0.8 + R() * 0.4), p.getZ(i) * r * 0.6 * (0.8 + R() * 0.4)); }
      g.computeVertexNormals(); K.mesh(g, m.fieldstone, { bone: 'row', pos: [x, 0, z], color: c }); };
    for (let i = 0; i < 6; i++) heap(-1.8 + i * 0.72 + (R() - 0.5) * 0.3, (R() - 0.5) * 0.4, 0.45 + R() * 0.2, 0.25 + R() * 0.25, [0x6a4436, 0x3a302a, 0x7a5a48][i % 3]);
    // charred joists leaning out of the heaps
    for (let i = 0; i < 7; i++) { const l = 0.7 + R() * 0.6; K.mesh(K.box(0.05, l, 0.06, 0), char, { bone: 'row', pos: [-1.9 + R() * 3.8, l * 0.3, (R() - 0.5) * 0.7], rot: [(R() - 0.5) * 1.6, R() * 3, 0.9 + R() * 0.5] }); }
    // the hoarding along the pavement: posts and boards, bills pasted on, one board gone
    const HZ = D / 2 + 0.12;
    for (let x = -2.1; x <= 2.11; x += 0.7) K.mesh(K.box(0.05, 0.82, 0.05, 0), m.woodDark, { bone: 'row', pos: [x, 0.41, HZ - 0.03] });
    for (let x = -2.1 + 0.06; x < 2.1; x += 0.13) { if (Math.abs(x - 0.9) < 0.07) continue; const h = 0.74 + (R() - 0.5) * 0.04; K.mesh(K.box(0.12, h, 0.015, 0), m.wood, { bone: 'row', pos: [x, h / 2 + 0.02, HZ], color: new T.Color(0.75 + R() * 0.15, 0.7 + R() * 0.12, 0.62 + R() * 0.1).getHex() }); }
    const BILLS = [0xd8ccb0, 0xc8b890, 0x9a3a2c, 0x3a4a6a, 0xe0d8c4];
    for (let i = 0; i < 9; i++) K.mesh(new T.PlaneGeometry(0.2 + R() * 0.12, 0.26 + R() * 0.12), m.cream, { bone: 'row', pos: [-1.9 + i * 0.45 + (R() - 0.5) * 0.1, 0.42 + (R() - 0.5) * 0.12, HZ + 0.009], rot: [0, 0, (R() - 0.5) * 0.06], color: BILLS[(R() * BILLS.length) | 0], shadow: false });
  },
  pose() {} };
