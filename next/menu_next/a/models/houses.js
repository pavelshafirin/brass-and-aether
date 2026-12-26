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
function rowModel(id, o) {
  const n = o.n, W = o.w, D = o.d, st = o.storeys, H = GR + UP * (st - 1), L = n * W;
  const meta = { id, name: o.name, kind: 'building', faction: 'concord', class: 'building-huge', size: Math.ceil(L) + 1, radius: L / 2, height: H + 1,
    clips: { idle: { dur: 8, loop: true, frames: 2 } } };
  function build(K) {
    const lod = K.lod;
    K.bone('row');
    const R = K.rng(o.seed || 7), m = C.mats(K), T = K.THREE;
    // each house its own brick (red, brown, smoke-blackened, yellow stock): the wall builder's brick parts are tinted as
    // they are added, through K.mesh, swapped for one that puts the house's colour on them while that house's walls are built
    const TONES = [[1, 0.93, 0.88], [0.78, 0.66, 0.58], [0.58, 0.53, 0.5], [1.06, 0.96, 0.74], [0.92, 0.8, 0.72]];
    const bondM = K.M.custom({ name: 'brickMenu', color: 0xffffff, rough: 0.88, layer: menuBond(K), bump: 5 });
    // (the kit lays brick at twice life size for the game's distant view; close up the menu wants true courses, about
    // 28 to a door, so the brick's texture coordinates are doubled, once per geometry)
    const done = new WeakSet(), fine = (g) => { const uv = g && g.attributes && g.attributes.uv; if (uv && !done.has(g)) { done.add(g); for (let i = 0; i < uv.array.length; i++) uv.array[i] *= 2; uv.needsUpdate = true; } return g; };
    const mesh0 = K.mesh, tinted = (tone, f) => { const c = new T.Color(...tone).getHex(); K.mesh = (g, mat, op = {}) => mat === m.brick ? mesh0.call(K, fine(g), bondM, op.color === undefined ? Object.assign({}, op, { color: c }) : op) : mesh0.call(K, g, mat, op); try { f(); } finally { K.mesh = mesh0; } };
    // front: door and a ground window per house (shop rows: a wide window), one or two windows above per storey
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + W * (i + 0.5), flip = (i % 2) ? -1 : 1, ops = [];
      if (o.shop) { ops.push({ kind: 'door', x: -0.3 * flip * W / 1.1, y: 0 }); ops.push({ kind: 'window', x: 0.18 * flip * W / 1.1, y: 0.2, w: 0.5, h: 0.55, head: 'lintel' }); }
      else { ops.push({ kind: 'door', x: -0.24 * flip * W / 1.1, y: 0 }); ops.push({ kind: 'window', x: 0.24 * flip * W / 1.1, y: 0.28 }); }
      for (let s = 1; s < st; s++) for (const wx of (W > 1 ? [-0.26, 0.26] : [0])) ops.push({ kind: 'window', x: wx * W / 1.1, y: GR + UP * (s - 1) + 0.14, fill: { broken: R() < 0.03 ? 0.4 : 0 } });
      const tone = TONES[Math.floor(R() * TONES.length)];
      tinted(tone, () => C.wall(K, 'row', { w: W, h: H, kind: o.kind || 'brick', pos: [x, 0, D / 2], strings: [GR], quoins: i === 0 || i === n - 1, openings: ops }));
      // (the weather on the faces is laid over them on the page: furnish.js)
      // a cast-iron downpipe at the party wall, from the gutter to the ground
      if (lod < 2 && i < n - 1) K.mesh(K.cyl(0.016, 0.016, H, 5), m.black, { bone: 'row', pos: [x + W / 2, H / 2, D / 2 + 0.03] });
      // a shop's fascia board over its window, painted, its name in pale letters
      if (o.shop && lod < 2) { K.mesh(K.box(W * 0.94, 0.13, 0.03, 0), i % 3 ? m.paint : m.black, { bone: 'row', pos: [x, GR - 0.1, D / 2 + 0.03] });
        K.mesh(K.box(W * (0.4 + R() * 0.3), 0.04, 0.01, 0), m.cream, { bone: 'row', pos: [x, GR - 0.1, D / 2 + 0.05] }); }
      // back: windows only
      const bops = [{ kind: 'window', x: 0.2, y: 0.3 }];
      for (let s = 1; s < st; s++) bops.push({ kind: 'window', x: -0.2, y: GR + UP * (s - 1) + 0.14 });
      tinted(tone, () => C.wall(K, 'row', { w: W, h: H, pos: [x, 0, -D / 2], rot: [0, Math.PI, 0], quoins: false, cornice: lod < 2, openings: lod === 2 ? [] : bops }));
      if (lod < 2 && o.lamps && i % 2 === 0) C.lampG(K, 'row', { mount: 'wall', pos: [x - 0.48 * flip * W / 1.1, 0.72, D / 2 + 0.01] });
    }
    // gable ends
    for (const s of [-1, 1]) C.wall(K, 'row', { w: D, h: H, pos: [s * L / 2, 0, 0], rot: [0, s * Math.PI / 2, 0], quoins: false, openings: [] });
    // the roof and the stacks on the party walls
    C.roof(K, 'row', { type: o.roof || 'gable', w: L, d: D, pos: [0, H, 0], pitch: o.pitch || 35, tc: o.tc !== false, banded: !!o.banded, dormers: o.dormers || 0, gables: o.roof === 'gable' || !o.roof });
    const ridge = (D / 2) * Math.tan(((o.pitch || 35) * Math.PI) / 180) * (o.roof === 'mansard' ? 0.7 : 1);
    // the roof's age on a gabled row: moss in the damp lower courses and along the north slope, here and there a slate
    // slipped askew or gone (its dark gap), lead flashings mended in a lighter grey
    if (lod < 2 && (o.roof || 'gable') === 'gable') { const pa = ((o.pitch || 35) * Math.PI) / 180, moss = K.M.custom({ name: 'roofMoss', color: 0x3c4a26, rough: 1 }), gap = K.M.custom({ name: 'slateGap', color: 0x141416, rough: 1 });
      for (const sd of [1, -1]) for (let k = 0; k < n * (sd < 0 ? 3 : 2); k++) { const f = 0.05 + R() * (sd < 0 ? 0.8 : 0.35), x = -L / 2 + 0.1 + R() * (L - 0.2), z = sd * (D / 2) * (1 - f), y = H + ridge * f + 0.025;
        K.mesh(new T.PlaneGeometry(0.12 + R() * 0.25, 0.08 + R() * 0.12), moss, { bone: 'row', pos: [x, y, z], rot: [-(Math.PI / 2 - pa) * sd - (sd < 0 ? Math.PI : 0), sd < 0 ? Math.PI : 0, 0], shadow: false }); }
      for (let k = 0; k < n; k++) { if (R() < 0.4) continue; const f = 0.15 + R() * 0.7, x = -L / 2 + 0.1 + R() * (L - 0.2), z = (D / 2) * (1 - f), y = H + ridge * f + 0.03, slip = R() < 0.5;
        K.mesh(slip ? K.box(0.07, 0.006, 0.1, 0) : new T.PlaneGeometry(0.06, 0.08), slip ? m.slate : gap, { bone: 'row', pos: [x, y, z], rot: slip ? [pa, 0, (R() - 0.5) * 0.9] : [-(Math.PI / 2 - pa), 0, 0], shadow: false }); } }
    for (let i = 0; i <= n; i++) {
      if (o.stacks === 'ends' && i > 0 && i < n) continue;
      const x = -L / 2 + W * i + (i === 0 ? 0.12 : i === n ? -0.12 : 0);
      // stacks of different heights (one raised later against a downdraught), each with its own row of pots: plain, tall,
      // capped, one broken
      const sh = 0.42 + ridge * 0.5 + (R() < 0.25 ? 0.18 : (R() - 0.5) * 0.08);
      if (lod < 2) { C.stack(K, 'row', { type: 'S', height: sh, radius: 0.085, pos: [x, H + ridge * 0.45, 0] });
        const np = 1 + ((R() * 3) | 0); for (let q = 0; q < np; q++) { const ph = 0.06 + R() * 0.1, px = x + (q - (np - 1) / 2) * 0.055;
          K.mesh(K.cyl(0.018, 0.024, ph, 7), m.terracotta, { bone: 'row', pos: [px, H + ridge * 0.45 + sh + ph / 2, 0] });
          if (R() < 0.3) K.mesh(K.cyl(0.03, 0.022, 0.03, 7), m.black, { bone: 'row', pos: [px, H + ridge * 0.45 + sh + ph + 0.015, 0] }); } }
      else K.mesh(K.box(0.17, 0.42 + ridge * 0.5, 0.17, 0), K.M.brick(), { bone: 'row', pos: [x, H + ridge * 0.45 + (0.42 + ridge * 0.5) / 2, 0] });
      if (i % 2 === 0 || o.smoky) K.emit('smoke', { bone: 'row', pos: [x, H + ridge * 0.45 + 0.45 + ridge * 0.5, 0], rate: 0.25, life: 5, size: [0.06, 0.45] });
    }
  }
  return { meta, build, pose() {} };
}

export const terrace = rowModel('terrace', { name: 'Terrace of six', n: 6, w: 1.1, d: 1.25, storeys: 2, lamps: true, seed: 3 });
// (a second terrace of six, its own bricks and weather, so a street is not one row repeated)
export const terraceB = rowModel('terraceB', { name: 'Terrace of six, older', n: 6, w: 1.1, d: 1.25, storeys: 2, lamps: true, seed: 17, smoky: true });
export const terrace4 = rowModel('terrace4', { name: 'Terrace of four, grey slate', n: 4, w: 1.1, d: 1.25, storeys: 2, tc: false, seed: 5, smoky: true });
export const tenement = rowModel('tenement', { name: 'Tenement block', n: 3, w: 1.6, d: 1.6, storeys: 4, roof: 'mansard', dormers: 3, stacks: 'ends', lamps: true, seed: 9 });
export const shops = rowModel('shops', { name: 'Shops with rooms over', n: 4, w: 1.2, d: 1.4, storeys: 3, roof: 'hip', banded: true, shop: true, lamps: true, stacks: 'ends', seed: 11 });
