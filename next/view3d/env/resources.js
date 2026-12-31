// The two map resources, drawn on their footprints (origin at the footprint's centre, x along the long side):
//   coal: a coal seam, 2 x 1 tiles: a small mine. A bank of pale country rock with the black seam standing out of
//     its face, a way into the seam (a drift, a big portal, a shaft under a headframe, or an open cut with a tipple),
//     tubs on rails, a heap of broken coal that shrinks as it is mined, a spoil tip that grows. variant % 4 = depletion
//     stage: 0 full (900-1200 left), 1 two thirds, 2 a third, 3 worked out (no heap, the mouth boarded up, a fallen
//     prop: WORLD shows it when the entity is gone or nearly so); (variant >> 2) % 4 the layout; variant 16-31 the
//     same mirrored end for end.
//   vent: an aether vent, 3 x 3 tiles. A mound of cracked slabs round a jagged fissure, crusted pale toward it; the
//     fissure and the cracks glow cyan (dim by day, bright at night through
//     ENV.uNight), clusters of large aether crystals (cyan and violet) fan out of the lips, and luminous vapour rises
//     in a slow animated column (unlit, additive, ENV.uTime) with motes of light drifting up through it. Three layouts
//     (variant % 3), each at three stages of what is left (variant / 3): 0 full; 1 running low (the glow dimmer, half
//     the small crystals gone, a thin vapour, few motes); 2 spent: cold and dead at a glance from the game camera (the
//     crystals broken off to grey stumps and shards, no glow, no vapour, the fissure a dark crack in a sooty crater).
//     The returned array carries .lights = [{ pos, color, intensity, distance }] for WORLD to place one point light
//     per vent (or one for a few) at dusk and night (none when spent).
import { THREE, BGU, TAU, Parts, envMat, tube, place, geo, clamp, lerp, smooth, rng, hash, lin, mixc, theme, snowUniform, ENV } from './common.js';
import { bark, mottle } from './tex.js';
import { chunk, rockMat, rockColor } from './rocks.js';
const V = THREE.Vector3;

const KINDS = {
  coal: { name: 'Coal seam (variant = depletion stage 0..3, + 4 x layout 0..3, + 16: mirrored)', variants: 32 },
  vent: { name: 'Aether vent (variant = layout 0..2, + 3 x stage: 0 full, 1 low, 2 spent)', variants: 9 },
};
export const meta = { family: 'resources', kinds: KINDS };

const sn = (th) => theme(th).snow > 0;
const timberMat = (th) => { const b = bark('timber'); return envMat('timber:' + th, { map: b.map, roughness: 0.9 }, { bump: b.bump, bumpK: 1.5, snow: sn(th), snowU: snowUniform(th) }); };
const ironMat = (th) => envMat('iron:' + th, { color: 0x4a4644, roughness: 0.55, metalness: 0.7, map: mottle() }, { snow: sn(th), snowU: snowUniform(th) });
// coal: its colour (warm charcoal, a few glinting facets) is all in the vertex colours (coalColor); rough and not
// metal, so it does not mirror the sky (glossy, the heaps turned sky blue on the desert's warm ground) (no snow on it: a worked heap is turned over and
// shovelled, and it must read as coal in every theme)
const coalMat = (th) => envMat('coal:' + th, { color: 0xffffff, roughness: 0.88, metalness: 0 });
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// What the player must read from the game camera (55 degrees down, 24 tiles away): coal here, and how much. So the
// seam is a small drift mine, built of value steps: a bank of pale country rock (the theme's rock warmed toward buff
// sandstone, so the coal shows on every map) with a turf or dust cap, the seam a thick black band across its steep
// face, a timbered adit into the seam with a lantern, rails out of the mouth to a tub, a heap of broken coal (small
// facets, a few glinting) and a tip of brown-grey spoil. The coal is a warm charcoal rather than black and only a
// little glossy: true black takes nothing but the blue sky's reflection, which is what made the first seams read as
// dark blue blobs, and large glossy facets flash white in the sun. Stage by stage the heap shrinks, the spoil grows and
// the tub empties; worked out, the seam is a grey scar, the adit boarded up and a prop down.
const COAL_CUT = [1, 0.72, 0.45, 0];
function coalColor(seed, lift = 1, glint = 0.1) {
  // per facet: warm charcoal at a few values, and about one small facet in ten facing up a glint. Warm enough that
  // under a blue sky (and the moon) it still reads as black, not blue: lit mostly by the sky, a neutral near-black
  // takes the sky's hue, which beside warm sand is plainly blue
  return (p, n, i) => {
    const t = Math.floor(i / 3), h = hash(t, seed), g = n.y > 0.3 && hash(t, seed + 7) < glint;
    if (g) return [0.17 * lift, 0.165 * lift, 0.155 * lift];
    const v = (0.018 + h * 0.022) * lift * lerp(0.65, 1, clamp(n.y * 0.5 + 0.5));
    // (warm, but less than it was: at 1.45 / 0.62 the heaps read from the game camera as brown earth)
    return [v * 1.2, v * 1.0, v * 0.78];
  };
}
// the bank's cross-section, front (+z) to back: ground, the floor's lip, the seam (row 1 to 2: its face leans back
// at 45 degrees, so the camera sees it whole), two beds of roof rock, the brow, the top, the back slope (steep, so the
// camera never sees it: lit from behind it was a black rim). Low and set back, so the heap in front of it is what the
// eye finds first. [z, y, band]:
// band 0 floor, 1 seam, 2 shale, 3 sandstone, 4 top, 5 back
const BANK = [[0.12, -0.03, 0], [0.09, 0.02, 1], [-0.03, 0.13, 2], [-0.06, 0.17, 3], [-0.12, 0.24, 4], [-0.23, 0.265, 4], [-0.31, 0.24, 5], [-0.37, 0.12, 5], [-0.41, -0.03, 5]];
// the bank as two flat-shaded geometries: the rock, coloured by the band each row lies in (so the seam's edges are
// crisp), and the seam's own strip, for the coal material (no snow lies on it, it keeps its sheen)
function coalBank(R, lod, AX, colors, seamColor, o = {}) {
  const xa = o.xa === undefined ? -0.98 : o.xa, xb = o.xb === undefined ? 0.98 : o.xb, hS = o.hS || 1;
  const nx = lod === 0 ? 26 : lod === 1 ? 14 : 6, Z0 = -0.25, ph = [R() * 9, R() * 9, R() * 9, R() * 9];
  const wob = (x, k) => Math.sin(x * 5.1 + ph[k]) * 0.5 + Math.sin(x * 11.3 + ph[(k + 1) % 4]) * 0.3 + Math.sin(x * 23.7 + ph[(k + 2) % 4]) * 0.2;
  // the grid of points: the height rises and falls along the bank (and over the adit at AX), the ends slope away over
  // half a tile with the plan drawn in toward the middle (a natural outcrop, not a block)
  const pt = [];
  for (let i = 0; i <= nx; i++) {
    // (each row kept above the one before it up to the brow, so the seam never folds over the roof at the ends)
    const x0 = xa + (xb - xa) * i / nx, e = smooth(clamp(Math.min(x0 - xa, xb - x0) / 0.5)), f = Math.min(1, e * 1.3), hk = 0.85 + wob(x0 * 0.8, 3) * 0.2 + 0.4 * Math.exp(-Math.pow((x0 - AX) / 0.22, 2)), row = [];
    BANK.forEach(([z, y], r) => {
      const ground = y < 0, dz = ground ? wob(x0 * 2, r % 4) * 0.03 : wob(x0 * 1.3, r % 4) * 0.04, dy = ground ? 0 : wob(x0 * 1.7 + r, (r + 1) % 4) * 0.02;
      let yy = ground ? y : -0.03 + (y + 0.03 + dy) * f * (r >= 4 ? hk : 1) * hS;
      if (r > 0 && r <= 4 && !ground) yy = Math.max(yy, row[r - 1][1] + 0.012 * f);
      row.push([x0 + (r > 0 && !ground ? wob(x0 + r, 2) * 0.015 : 0), yy, Z0 + (z - Z0 + dz) * (0.35 + 0.65 * e)]);
    });
    row.e = e;
    pt.push(row);
  }
  const out = [[[], []], [[], []]], A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  let ti = 0;
  const tri = (a, b, c, band, x) => {
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); N.crossVectors(A, B).normalize();
    const [pos, col] = out[band === 1 ? 1 : 0];
    for (const p of [a, b, c]) { pos.push(p[0], p[1], p[2]); const q = { x: p[0], y: p[1], z: p[2] }, k = band === 1 ? seamColor(q, N, ti * 3) : colors(band, q, N, x); col.push(k[0], k[1], k[2]); }
    ti++;
  };
  for (let i = 0; i < nx; i++) for (let r = 0; r < BANK.length - 1; r++) {
    // (the seam pinches out toward the ends: there its row is floor)
    const a = pt[i][r], b = pt[i + 1][r], c = pt[i][r + 1], d = pt[i + 1][r + 1], x = (a[0] + b[0]) / 2;
    const band = BANK[r][2] === 1 && Math.min(pt[i].e, pt[i + 1].e) < 0.45 ? 0 : BANK[r][2];
    tri(a, b, c, band, x); tri(b, d, c, band, x);
  }
  return out.map(([pos, col]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}
// Four layouts (variant >> 2), so the six seams of a base are not one picture repeated; each also mirrored end for end
// (variant & 16): 0 a low drift into a long bank, the heap beside the mouth; 1 a taller bank cut back to a face with a
// big timber portal, two tubs and a timber staithe tipping onto a tall heap; 2 a shaft under a timber headframe with
// its sheave wheel, the coal wound up and tipped down a chute onto the heap, the seam showing in a low outcrop behind;
// 3 an open cut, the seam bared across a stepped working with a timber tipple over the heap. In every layout the
// heap and the loaded tubs are what the camera finds first: broad, faceted, a little glinting.
function coal(parts, th, lod, R, stage, layout = 0) {
  const T = theme(th), cm = coalMat(th), tm = timberMat(th), sm = rockMat(th), im = ironMat(th), D = lod === 0 ? 2 : lod === 1 ? 1 : 0;
  const k = COAL_CUT[stage];
  // country rock: the theme's rock toward buff sandstone (more on volcanic maps, whose basalt is nearly as dark as coal)
  const country = mixc(lin(T.rock[1]), [0.3, 0.25, 0.185], th === 'volcanic' ? 0.65 : th === 'desert' ? 0.25 : 0.45);
  const shale = mixc(country, [0.07, 0.068, 0.066], 0.55), cap = th === 'snow' ? country : mixc(country, lin(T.grass[0]), th === 'desert' ? 0.2 : 0.35);
  const ground = lin(T.grass[th === 'desert' ? 1 : 2], 0.8), scar = [0.075, 0.068, 0.06], floor = [0.06, 0.052, 0.045];
  const spoilC = th === 'desert' ? [0.19, 0.145, 0.105] : th === 'volcanic' ? [0.15, 0.14, 0.13] : [0.13, 0.115, 0.098];
  const tc = [0.85, 0.78, 0.68], tcd = [0.6, 0.54, 0.46];
  const rockC = (p, n) => country.map((v) => v * lerp(0.6, 1.05, clamp(n.y * 0.5 + 0.5)));
  // the bank, its seam black (a dark scar once worked out)
  const bank = (AX, o) => {
    const [rock, seam] = coalBank(R, lod, AX, (band, p, n, x) => {
      const ao = lerp(0.7, 1.05, clamp(n.y * 0.5 + 0.5)), lit = 0.92 + hash(Math.floor(x * 20 + 40), band) * 0.16;
      // (the top lightly turfed or dusted, and the back slope grading into the ground round it)
      const c = band === 0 ? floor : band === 2 ? shale : band === 3 ? country : band === 4 ? mixc(country, cap, smooth((n.y - 0.55) * 3) * (0.5 + 0.5 * hash(Math.floor(x * 9 + 20), 3))) : mixc(cap, ground, clamp(1 - p.y / 0.3));
      return [c[0] * ao * lit, c[1] * ao * lit, c[2] * ao * lit];
    }, stage < 3 ? coalColor(5, 1.25, 0.05) : () => scar, o);
    parts.add(sm, rock); parts.add(stage < 3 ? cm : sm, seam);
    // coal standing proud in the seam (lumps that catch the light), fewer as it is worked
    const xa = o.xa === undefined ? -0.98 : o.xa, xb = o.xb === undefined ? 0.98 : o.xb;
    if (stage < 3) for (let i = 0, n = [lod ? 6 : 12, lod ? 4 : 9, lod ? 2 : 5][stage]; i < n; i++) {
      let x = xa + 0.28 + (xb - xa - 0.56) * R(); if (Math.abs(x - AX) < 0.2) x += 0.4 * Math.sign(x - AX || 1);
      if (x < xa + 0.25 || x > xb - 0.25) continue;
      const s = 0.03 + R() * 0.03, y = (0.04 + R() * 0.07) * (o.hS || 1), c = chunk(R, 0, s * 1.6, s * 0.7, s * 0.8, { cuts: 4, lump: 0.3, crease: 0.1, deep: true });
      place(c, { p: [x, y, 0.1 - (y - 0.02) * 1.09 / (o.hS || 1)], r: [-0.7, R() * 0.6, R() * 0.4] });
      parts.add(cm, c, { color: coalColor(60 + i, 1.4, 0.12) });
    }
    if (lod < 2) for (const sx of [xa + 0.12, xb - 0.12]) { const s = 0.08 + R() * 0.05, c = chunk(R, D, s * 1.3, s * 0.8, s, { cuts: 6, deep: true, box: 3 }); c.translate(sx + (R() - 0.5) * 0.08, s * 0.35, 0.05 + R() * 0.12); parts.add(sm, c, { color: rockC }); }
  };
  // a timbered adit at x: sets of legs and caps under lagging, its mouth dark, earth heaped back over the lagging;
  // boarded across when the seam is worked out. big: the tall portal (a lintel with a little gable over it)
  const adit = (AX, big = 1) => {
    const PZ0 = -0.04, PZ1 = 0.24, Hh = 0.25 * big, Wd = 0.2 * big;
    const mouth = box(Wd, Hh, PZ1 - PZ0 - 0.02); mouth.translate(AX, Hh / 2 - 0.01, (PZ0 + PZ1) / 2 - 0.02);
    parts.add(sm, mouth, { color: [0.005, 0.005, 0.005] });
    for (const z of lod === 2 ? [PZ1] : [PZ1, (PZ0 + PZ1) / 2]) {
      for (const s of [-1, 1]) parts.add(tm, place(box(0.042 * big, Hh + 0.02, 0.042 * big), { p: [AX + s * (Wd / 2 + 0.025), Hh / 2 - 0.005, z] }), { color: tc });
      parts.add(tm, place(box(Wd + 0.12, 0.05, 0.055), { p: [AX, Hh + 0.02, z], r: [0, 0, (R() - 0.5) * 0.05] }), { color: tc });
    }
    for (let i = 0; i < (lod === 2 ? 1 : 4); i++) parts.add(tm, place(box(lod === 2 ? Wd + 0.1 : 0.07 * big, 0.014, PZ1 - PZ0 + 0.02), { p: [lod === 2 ? AX : AX - (Wd / 2 + 0.01) + i * (Wd + 0.02) / 3, Hh + 0.052 + (i % 2) * 0.004, (PZ0 + PZ1) / 2], r: [0.08, 0, (R() - 0.5) * 0.06] }), { color: i % 2 ? tc : tcd });
    { const cv = chunk(R, D, 0.21 * big, 0.09 * big, 0.15, { cuts: 6, lump: 0.35, top: 0.6, deep: true, box: 3 }); cv.translate(AX, Hh + 0.05, (PZ0 + PZ1) / 2 - 0.05);
      parts.add(sm, cv, { color: (p, n) => { const c = mixc(country, cap, smooth((n.y - 0.5) * 3) * 0.7); const ao = lerp(0.65, 1.05, clamp(n.y * 0.5 + 0.5)); return [c[0] * ao, c[1] * ao, c[2] * ao]; } }); }
    for (const s of [-1, 1]) parts.add(tm, place(box(0.014, Hh - 0.03, PZ1 - PZ0 - 0.04), { p: [AX + s * (Wd / 2 + 0.05), Hh / 2 - 0.01, (PZ0 + PZ1) / 2 - 0.01] }), { color: tcd });
    if (big > 1 && lod < 2) for (const s of [-1, 1]) parts.add(tm, place(box(0.03, 0.2, 0.03), { p: [AX + s * 0.09, Hh + 0.13, PZ1 + 0.01], r: [0, 0, -s * 0.85] }), { color: tc });   // (the gable's rafters)
    if (stage === 3) for (const a of [0.45, -0.3]) parts.add(tm, place(box(Wd + 0.07, 0.04, 0.015), { p: [AX, Hh * 0.45 + a * 0.15, PZ1 + 0.03], r: [0, 0, a] }), { color: [0.72, 0.66, 0.58] });
    if (lod < 2 && stage < 3) {
      parts.add(envMat('lampglass', { color: 0x4a3a20, emissive: 0xffb050, emissiveIntensity: 1, roughness: 0.2, side: THREE.DoubleSide }, { glow: true, day: 0.15, night: 3.2, castShadow: false }),
        place(box(0.04, 0.055, 0.04), { p: [AX - Wd / 2 - 0.07, Hh * 0.8, PZ1 + 0.02] }), { color: [1, 1, 1] });
      parts.add(im, place(box(0.05, 0.012, 0.05), { p: [AX - Wd / 2 - 0.07, Hh * 0.8 + 0.032, PZ1 + 0.02] }), { color: [0.6, 0.58, 0.55] });
    }
  };
  // rails on sleepers from (x, z0) to (x, z1), with a tub at TZ (heaped while there is coal)
  const railsTub = (X, z0, z1, TZ, y0 = 0, tubs = [TZ]) => {
    for (let z = z0 + 0.04; z < z1; z += 0.085) parts.add(tm, place(box(0.17, 0.016, 0.032), { p: [X, y0 + 0.008, z], r: [0, (R() - 0.5) * 0.12, 0] }), { color: [0.6, 0.54, 0.48] });
    for (const s of [-1, 1]) { const r = box(0.013, 0.016, z1 - z0); r.translate(X + s * 0.055, y0 + 0.024, (z0 + z1) / 2); parts.add(im, r, { color: (p, n) => n.y > 0.5 ? [1.6, 1.55, 1.5] : [0.7, 0.66, 0.62] }); }
    for (const tz of tubs) tub(X, y0, tz);
  };
  const tub = (X, y0, TZ, ry = 0) => {
    const g0 = box(0.15, 0.1, 0.2); place(g0, { p: [X, y0 + 0.1, TZ], r: [0, ry, 0] }); parts.add(tm, g0, { color: (p, n) => n.y > 0.5 ? [0.3, 0.27, 0.24] : [0.66, 0.6, 0.53] });
    for (const z of [-0.085, 0.085]) { const b = box(0.158, 0.018, 0.012); place(b, { p: [X + Math.sin(ry) * z, y0 + 0.1, TZ + Math.cos(ry) * z], r: [0, ry, 0] }); parts.add(im, b, { color: [1, 1, 1] }); }
    { const u = box(0.1, 0.04, 0.17); place(u, { p: [X, y0 + 0.03, TZ], r: [0, ry, 0] }); parts.add(im, u, { color: [0.5, 0.48, 0.46] }); }
    if (stage < 3) { const c = chunk(R, 1, 0.08, 0.04 + 0.03 * k, 0.105, { cuts: 5, lump: 0.4, crease: 0.1, grit: 0.01 }); place(c, { p: [X, y0 + 0.15, TZ], r: [0, ry, 0] }); parts.add(cm, c, { color: coalColor(23, 1.5, 0.12) }); }
  };
  // the heap of broken coal: a mound of small facets under a scatter of glinting lumps, sized by what is left (sc: the
  // layout's scale, tall: a cone tipped from above rather than a spread)
  const heap = (HX, HZ, sc = 1, tall = 1) => {
    if (k <= 0) return;
    // (taller than wide-spread: from the game camera a low spread of coal read as a brown smear; within the footprint)
    const hr = (0.24 + 0.34 * k) * sc * 1.1, hh = (0.1 + 0.26 * k) * sc * tall, hd = (0.15 + 0.15 * k) * sc;
    for (const [mx, mz, mk] of [[0, 0, 1], [0.12 + R() * 0.08, 0.1, 0.55]]) {
      const mound = chunk(R, D + 1, hr * mk, hh * 0.8 * mk, hd * mk, { cuts: 8, lump: 0.5, crease: 0.05, grit: 0.025 });
      mound.translate(HX + mx * hr, -0.01, HZ + mz); parts.add(cm, mound, { color: coalColor(31, 1.25, 0.08) });
    }
    const n = Math.round((lod === 0 ? 70 : lod === 1 ? 34 : 6) * (0.35 + 0.65 * k) * sc);
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, d = Math.sqrt(R()) * 1.05, dx = Math.cos(a) * d, dz = Math.sin(a) * d, s = 0.04 + R() * 0.055;
      const c = chunk(R, 0, s * 1.2, s * 0.8, s, { cuts: 4, lump: 0.2, crease: 0.1, deep: true });
      place(c, { p: [HX + dx * hr * 0.92, Math.max(0, hh * 0.62 * Math.sqrt(Math.max(0, 1 - d * d))) + s * 0.3, HZ + dz * hd * 0.92], r: [R() * 3, R() * 3, R() * 3] });
      parts.add(cm, c, { color: coalColor(40 + i, 1.45, 0.22) });
    }
  };
  // spoil: a tip of brown-grey waste rock, growing as the seam is worked
  const spoil = (SX, SZ, sc = 1) => {
    const sp = (0.15 + stage * 0.045) * sc, tip = chunk(R, D + 1, sp * 1.3, sp * (0.5 + R() * 0.3), sp, { cuts: 5, lump: 0.4, top: 0.72, deep: true, grit: 0.02 });
    tip.translate(SX, -0.01, SZ - stage * 0.02);
    parts.add(sm, tip, { color: (p, n) => spoilC.map((c) => c * lerp(0.65, 1.1, clamp(n.y))) });
    if (lod < 2) for (let i = 0; i < (lod ? 4 : 10); i++) { const s = 0.022 + R() * 0.03, c = chunk(R, 0, s * 1.3, s * 0.7, s, { cuts: 4, deep: true }); place(c, { p: [SX - 0.23 + R() * 0.4, s * 0.25, SZ - 0.1 + R() * 0.35], r: [0, R() * 3, 0] }); parts.add(sm, c, { color: spoilC }); }
  };
  // coal dust trodden into the ground: a disc whose rim fades out (alpha in its vertex colours)
  const dust = (DX, DZ, sx = 1, sz = 0.42) => {
    const nA = lod ? 14 : 28, pos = [0, 0, 0], col = [1, 1, 1, 1], idx = [];
    for (let i = 0; i < nA; i++) { const a = i / nA * TAU, w = 1 + Math.sin(a * 3 + 1) * 0.12 + Math.sin(a * 7 + 2) * 0.07;
      for (const [r, al] of [[0.62, 0.85], [1, 0]]) { pos.push(Math.cos(a) * w * r, 0, Math.sin(a) * w * r); col.push(1, 1, 1, al); } }
    for (let i = 0; i < nA; i++) { const a = 1 + i * 2, b = 1 + ((i + 1) % nA) * 2; idx.push(0, b, a, a, b, b + 1, a, b + 1, a + 1); }
    const fan = new THREE.BufferGeometry(); fan.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); fan.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); fan.setIndex(idx);
    fan.computeVertexNormals(); fan.scale(sx, 1, sz); fan.translate(DX, 0.008, DZ);
    parts.add(envMat('coaldust', { color: 0x2a231d, roughness: 0.95, transparent: true, opacity: 0.7 - stage * 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, { castShadow: false }), fan);
  };
  const post = (x, z, h, r = 0.022, y0 = 0, tilt = [0, 0]) => parts.add(tm, place(new THREE.CylinderGeometry(r * 0.9, r, h, lod === 0 ? 6 : 5), { p: [x, y0 + h / 2, z], r: [tilt[0], 0, tilt[1]] }), { color: tc });
  const plank = (x, y, z, w, d, ry = 0, c = tc) => parts.add(tm, place(box(w, 0.018, d), { p: [x, y, z], r: [0, ry, 0] }), { color: c });

  if (layout === 0) {
    // a low drift: the long bank, the adit right of middle, rails out to a tub, the heap at the left, spoil at the right
    const AX = 0.32;
    bank(AX, { hS: 1.2 }); adit(AX, 1.3); railsTub(AX, 0.1, 0.56, stage === 3 ? 0.46 : 0.4);
    heap(-0.36, 0.22); spoil(0.78, 0.2); dust(-0.05, 0.25);
  } else if (layout === 1) {
    // a taller bank cut back to a face, a big portal at the left; a staithe (a trestle along the front) from which the
    // tubs are tipped onto a tall heap; spoil behind the far end
    const AX = -0.42;
    bank(AX, { xa: -0.98, xb: 0.7, hS: 1.55 }); adit(AX, 1.35);
    railsTub(AX, 0.12, 0.32, 0.26);
    const SY = 0.2;
    if (lod < 2) for (const x of [-0.18, 0.12, 0.42]) for (const z of [0.2, 0.36]) post(x, z, SY);
    for (let x = -0.3; x < 0.52; x += 0.07) plank(x, SY + 0.01, 0.28, 0.06, 0.24, (R() - 0.5) * 0.05, R() < 0.5 ? tc : tcd);
    for (const s of [-1, 1]) { const r = box(0.82, 0.016, 0.013); r.translate(0.11, SY + 0.03, 0.28 + s * 0.055); parts.add(im, r, { color: [1.2, 1.16, 1.1] }); }
    tub(0.36, SY + 0.02, 0.28, Math.PI / 2);
    heap(0.12, 0.24, 0.9, 1.6); spoil(0.82, -0.18, 0.8); dust(0.1, 0.3, 0.9, 0.3);
  } else if (layout === 2) {
    // a shaft: a low outcrop behind with the seam showing; a headframe over the shaft (two legs, back stays to the
    // winding house, the sheave wheel at the top), the tubs wound up and tipped down a chute onto the heap
    const SX = 0.2, SZ = 0.12, HF = 1.4;
    bank(0.65, { xa: -0.15, xb: 0.98, hS: 0.8 });
    // the collar: a square of timbers round a dark hole
    { const hole = box(0.2, 0.02, 0.2); hole.translate(SX, 0.005, SZ); parts.add(sm, hole, { color: [0.005, 0.005, 0.005] });
      for (const [dx, dz, w, d] of [[0, -0.12, 0.3, 0.05], [0, 0.12, 0.3, 0.05], [-0.12, 0, 0.05, 0.2], [0.12, 0, 0.05, 0.2]]) parts.add(tm, place(box(w, 0.05, d), { p: [SX + dx, 0.025, SZ + dz] }), { color: tcd }); }
    // the frame: four legs leaning in to the head, braced, the sheave on its axle at the top, stays back to the house
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) post(SX + sx * 0.14, SZ + sz * 0.12, HF + 0.02, lod === 0 ? 0.026 : 0.03, 0, [sz * 0.06, -sx * 0.085]);
    if (lod < 2) for (const y of [0.32, 0.66, 1.0]) for (const sz of [-1, 1]) plank(SX, y, SZ + sz * (0.12 - y * 0.04), 0.29 - y * 0.08, 0.03);
    if (lod < 2) for (const sx of [-1, 1]) parts.add(tm, place(box(0.035, HF * 0.8, 0.035), { p: [SX + sx * 0.08, HF * 0.5, SZ - 0.32], r: [-0.5, 0, 0] }), { color: tc });
    { const wheel = new THREE.TorusGeometry(0.13, 0.016, lod === 0 ? 6 : 4, lod === 0 ? 16 : 10); wheel.rotateY(Math.PI / 2); wheel.translate(SX, HF + 0.09, SZ); parts.add(im, wheel, { color: [0.75, 0.72, 0.68] });
      const ax = box(0.32, 0.03, 0.03); ax.translate(SX, HF + 0.09, SZ); parts.add(tm, ax, { color: tcd });
      const head = box(0.2, 0.045, 0.2); head.translate(SX, HF, SZ); parts.add(tm, head, { color: tc }); }
    // the winding house behind: a small timber shed with a pitched roof
    { const hx = SX, hz = -0.38, sh = box(0.32, 0.18, 0.16); sh.translate(hx, 0.09, hz); parts.add(tm, sh, { color: tcd });
      for (const s of [-1, 1]) parts.add(tm, place(box(0.36, 0.015, 0.11), { p: [hx, 0.215, hz + s * 0.045], r: [s * 0.55, 0, 0] }), { color: [0.42, 0.38, 0.34] }); }
    // the chute from the head down to the heap, and a tub on the bank at the top of it
    { const a = new V(SX - 0.12, HF * 0.62, SZ + 0.04), b = new V(-0.42, 0.2 + 0.12 * k, 0.14), L = a.distanceTo(b), ch = box(0.1, 0.014, L);
      for (const s of [-1, 1]) { const sd = box(0.012, 0.05, L); sd.translate(s * 0.05, 0.02, 0); ch.copy(BGU.mergeGeometries([ch, sd])); }
      ch.applyMatrix4(new THREE.Matrix4().lookAt(b, a, new V(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5))); parts.add(tm, ch, { color: tcd });
      if (lod < 2) post(-0.3, 0.12, 0.3 + 0.08 * k, 0.018); }
    tub(SX + 0.02, 0, SZ + 0.3, 0.2);
    heap(-0.55, 0.12, 1.0, 1.35); spoil(0.75, 0.3, 0.75); dust(-0.3, 0.15, 0.95, 0.45);
  } else {
    // an open cut: the ground dug back in steps to a low face across the back, the seam bared along it; a tipple (a
    // timber stage on posts) at the front, the tubs tipped through it onto the heap below
    bank(-0.1, { xa: -0.98, xb: 0.98, hS: 0.7 });
    { const bench = box(1.5, 0.03, 0.22); bench.translate(0, 0.0, 0.06); parts.add(sm, bench, { color: floor }); }
    const TX = 0.45, TZ = 0.16, TY = 0.4;
    if (lod < 2) for (const x of [TX - 0.16, TX + 0.16]) for (const z of [TZ - 0.12, TZ + 0.12]) post(x, z, TY);
    for (let i = 0; i < (lod === 2 ? 1 : 5); i++) plank(TX, TY + 0.01, TZ - 0.12 + i * 0.06, lod === 2 ? 0.38 : 0.38, lod === 2 ? 0.3 : 0.055, (R() - 0.5) * 0.04, i % 2 ? tc : tcd);
    tub(TX, TY + 0.02, TZ - 0.02, Math.PI / 2);
    railsTub(-0.35, 0.1, 0.4, 0.3);
    heap(TX, TZ + 0.06, 0.85, 1.7); spoil(-0.78, 0.2, 0.9); dust(0.2, 0.25, 1.0, 0.4);
  }
  // a fallen prop when worked out; a pick and a shovel close up
  if (stage === 3) parts.add(tm, place(new THREE.CylinderGeometry(0.024, 0.028, 0.34, 6), { p: [-0.1, 0.03, 0.32], r: [0, 0.6, Math.PI / 2] }), { color: [0.75, 0.7, 0.62] });
  if (lod === 0 && stage < 3) {
    parts.add(tm, place(new THREE.CylinderGeometry(0.012, 0.014, 0.36, 5), { p: [-0.62, 0.15, 0.38], r: [-0.4, 0, 0.12] }), { color: [0.85, 0.8, 0.7] });
    parts.add(im, place(new THREE.CylinderGeometry(0.006, 0.014, 0.2, 5), { p: [-0.62, 0.31, 0.31], r: [0, 0.2, Math.PI / 2] }), { color: [1, 1, 1] });
  }
}

// ---- vapour: a few vertical cards turned round the column, each an unlit shader: soft noise scrolling up, fading
// at the edges and the top. Cheap (6-12 triangles), never casts a shadow, drawn after the opaque scene.
let vapourMat = null;
export function vapour() {
  if (vapourMat) return vapourMat;
  vapourMat = new THREE.ShaderMaterial({
    uniforms: { uTime: ENV.uTime, uNight: ENV.uNight },
    vertexShader: `attribute vec3 color; varying vec2 vUv; varying vec3 vC; varying float vSeed;
      void main() { vUv = uv; vC = color; vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p; vSeed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61;
        #else
        vSeed = 0.0;
        #endif
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * p; }`,
    fragmentShader: `uniform float uTime, uNight; varying vec2 vUv; varying vec3 vC; varying float vSeed;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 q = vec2(vUv.x * 3.0 + vSeed, vUv.y * 2.5 - uTime * 0.35 + vSeed);
        float f = n(q) * 0.6 + n(q * 2.3 + 5.0) * 0.4;
        float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x) * smoothstep(0.0, 0.08, vUv.y) * pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.4);
        // colour g = 1: a level card (seen from above), faded round its middle instead of along its height
        edge = mix(edge, smoothstep(1.0, 0.25, length(vUv - 0.5) * 2.0) * 0.8, vC.g);
        float a = clamp(f * 1.6 - 0.45, 0.0, 1.0) * edge * vC.r;
        vec3 c = mix(vec3(0.45, 0.95, 1.0), vec3(0.75, 0.6, 1.0), smoothstep(0.4, 1.0, vUv.y));
        gl_FragColor = vec4(c * a * mix(0.35, 1.1, uNight), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  vapourMat.userData.castShadow = false;
  vapourMat.userData.spec = { special: 'vapour' };
  return vapourMat;
}

// a crystal of aether: a hexagonal prism with a pointed termination, flat-faceted, dark blue at its root and pale at
// the tip (so a cluster shows its form and catches the light at every facet), h tall, r across
// (broken: snapped off, a stump with a flat, slanted top instead of the point)
function prism(h, r, lod, broken = false) {
  const n = 6, g = broken ? new THREE.CylinderGeometry(r * 0.96, r * 0.92, h, n, 1, false).translate(0, h / 2, 0) : BGU.mergeGeometries([new THREE.CylinderGeometry(r, r * 0.92, h, n, 1, true).translate(0, h / 2, 0), new THREE.ConeGeometry(r, r * 2.2, n, 1, true).translate(0, h + r * 1.1, 0)]);
  if (broken) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) if (P.getY(i) > h * 0.99) P.setY(i, h + P.getX(i) * 0.9); }
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  return ng;
}
// ---- motes: small specks of light drifting up out of a vent and fading, each a camera-facing quad whose four corners
// share one point (uv says which corner): the vertex shader lifts the point along its own rise by the time and its
// phase (colour r), sways it a little and opens the quad to the screen, so one static geometry animates on the GPU.
let motesMat = null;
export function motes() {
  if (motesMat) return motesMat;
  motesMat = new THREE.ShaderMaterial({
    uniforms: { uTime: ENV.uTime, uNight: ENV.uNight },
    vertexShader: `attribute vec3 color; uniform float uTime; varying vec2 vUv; varying float vA;
      void main() { vUv = uv; vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        p = modelMatrix * p;
        float t = fract(uTime * (0.18 + color.g * 0.2) + color.r), H = 0.6 + color.b * 1.2;
        p.y += t * H; p.x += sin(uTime * 1.3 + color.r * 40.0) * 0.06 * t; p.z += cos(uTime * 1.1 + color.r * 30.0) * 0.06 * t;
        vA = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.55, 1.0, t));
        vec4 v = viewMatrix * p; v.xy += (uv - 0.5) * (0.07 + 0.03 * color.g); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uNight; varying vec2 vUv; varying float vA;
      void main() { float d = length(vUv - 0.5) * 2.0, a = pow(clamp(1.0 - d, 0.0, 1.0), 2.0) * vA;
        gl_FragColor = vec4(vec3(0.55, 0.95, 1.0) * a * mix(0.6, 1.6, uNight), 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  motesMat.userData.castShadow = false;
  motesMat.userData.spec = { special: 'motes' };
  return motesMat;
}
function vent(parts, th, lod, R, lay, lights, stage = 0) {
  const rm = rockMat(th), D = lod === 0 ? 2 : lod === 1 ? 1 : 0;
  // (every stage of a layout draws the same random numbers in the same order, so a vent running down keeps its shape
  // and only loses what it loses)
  const low = stage === 1, dead = stage === 2;
  // the fissure: a jagged line across the middle (along x, bent), its glowing floor below the lips
  const bend = (R() - 0.5) * 0.5, L = 1.15, pts = [];
  const fz = (t) => Math.sin(t * 2 + lay) * 0.12 + t * bend * 0.3;
  for (let i = 0; i <= 8; i++) { const t = i / 8 * 2 - 1; pts.push([t * L, 0, fz(t)]); }
  // the rock: the theme's own away from the vent; toward the fissure crusted with pale sinter the aether leaves as it
  // cools, stained cyan at the lips (the light mass round the glow, so the vent reads on dark ground and pale alike).
  // Spent, the crust is a dull ash grey and the stain gone: soot round a dead crack.
  const sinter = dead ? [0.3, 0.3, 0.3] : [0.46, 0.52, 0.53], stain = dead ? [0.07, 0.07, 0.075] : low ? [0.24, 0.36, 0.4] : [0.2, 0.42, 0.48];
  const crust = (p, n) => { const t = clamp(p.x / L, -1, 1), d = Math.hypot(Math.max(0, Math.abs(p.x) - L) * 1.2, p.z - fz(t)); const c = rockColor(th, lay, 0.5, { lichen: 0 })(p, n);
    const k = smooth(1 - (d - 0.3) / 0.6) * lerp(0.55, 1, clamp(n.y)); return mixc(mixc(c, sinter, k * (dead ? 0.6 : 0.85)), stain, smooth(1 - (d - 0.18) / 0.2) * (dead ? 0.8 : 0.6)); };
  // (low: the glow at a third of its strength; spent: the split's floor a dark, cold crack)
  const glow = dead ? envMat('ventdead', { color: 0x060607, roughness: 1 }, { castShadow: false })
    : envMat(low ? 'ventglow:low' : 'ventglow', { color: 0x000000, emissive: low ? 0x48b8d0 : 0x5ee8ff, emissiveIntensity: 1, roughness: 1 }, { glow: true, day: low ? 0.35 : 0.9, night: low ? 0.9 : 2.6, castShadow: false });
  // the glowing floor of the split, widest at its middle, and only between the lips (drawn out to the fissure's ends
  // it lay on the open ground as flat cyan blades)
  const floor = [], fi = [];
  for (let i = 0; i <= 8; i++) { const [x, , z] = pts[i], s = Math.sin((i / 8) * Math.PI), w = (0.08 * s + 0.04 * Math.pow(s, 6)) * (dead ? 1.4 : 1); floor.push(x * 0.72, 0.03, z - w, x * 0.72, 0.03, z + w); if (i) { const a = (i - 1) * 2; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  parts.add(glow, geo(floor, null, null, fi), { color: [1, 1, 1] });
  // the slabs: tilted plates round the fissure, lifted at the lips as if the ground had been pushed up and split
  const n = lod === 0 ? 26 : lod === 1 ? 14 : 6;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1, t = (i / n) * 2 - 1 + (R() - 0.5) * 0.15, x = t * 1.2, z0 = fz(t);
    const out = R() < 0.35, z = z0 + side * (out ? 0.7 + R() * 0.35 : 0.27 + R() * 0.2), s = out ? 0.2 + R() * 0.12 : 0.24 + R() * 0.14;
    const c = chunk(R, D, s * 1.3, 0.1 + R() * 0.06, s, { cuts: 5, top: 0.7, box: 4, deep: true, lump: 0.2 });
    // lips pushed up and tipped back from the split, the outer ring lower and flatter (spent: sunk, the crater fallen in)
    place(c, { p: [x * (out ? 1.05 : 1), (out ? 0.03 : 0.1 + R() * 0.06) - (dead ? 0.05 : 0), z], r: [side * (out ? 0.12 : 0.35 + R() * 0.25) * (dead ? 0.6 : 1), R() * 0.6, (R() - 0.5) * 0.2] });
    parts.add(rm, c, { color: crust });
  }
  // the ground round it darkened by the vent's heat, fading out at a ragged rim (alpha in its vertex colours);
  // spent, a wider, blacker crater of soot and ash
  { const nA = lod ? 12 : 24, pos = [0, 0, 0], col = [1, 1, 1, 1], idx = [], rk = dead ? 1.25 : 1;
    for (let i = 0; i < nA; i++) { const a = i / nA * TAU, w = 1 + Math.sin(a * 3 + lay) * 0.1 + Math.sin(a * 5 + 1) * 0.06;
      for (const [r, al] of [[0.75 * rk, 0.9], [1.45 * rk, 0]]) { pos.push(Math.cos(a) * w * r, 0, Math.sin(a) * w * r * 0.85); col.push(1, 1, 1, al); } }
    for (let i = 0; i < nA; i++) { const a = 1 + i * 2, b = 1 + ((i + 1) % nA) * 2; idx.push(0, b, a, a, b, b + 1, a, b + 1, a + 1); }
    const sc = new THREE.BufferGeometry(); sc.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sc.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); sc.setIndex(idx);
    sc.computeVertexNormals(); sc.translate(0, 0.006, 0);
    parts.add(envMat(dead ? 'scorch:dead' : 'scorch', { color: dead ? 0x0c0b0b : 0x141214, roughness: 0.95, transparent: true, opacity: dead ? 0.82 : 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, { castShadow: false }), sc); }
  // glowing cracks running out across the slabs: thin emissive strips lying just on the ground (spent: dark cracks,
  // wider, the crater's crazing)
  if (lod < 2) for (let i = 0; i < (lod ? 4 : 9); i++) {
    const a = R() * TAU, r0 = 0.25, r1 = 0.6 + R() * 0.4, cp = [];
    for (let k = 0; k <= 4; k++) { const r = lerp(r0, r1, k / 4) * (dead ? 1.2 : 1), aa = a + (R() - 0.5) * 0.3; cp.push([Math.cos(aa) * r, 0.03 + (k ? 0.0 : 0.02), Math.sin(aa) * r * 0.8]); }
    parts.add(glow, tube(cp, dead ? [0.024, 0.02, 0.016, 0.01, 0.002] : [0.014, 0.011, 0.008, 0.005, 0.001], { seg: 3 }), { color: dead ? [1, 1, 1] : [0.55, 0.55, 0.55] });
  }
  // crystals: clusters of large hexagonal prisms rooted in the lips, fanning out and up away from the split, cyan (a
  // third of them violet), faintly lit from within; one tall cluster on each side gives the vent its silhouette.
  // Low: the light in them half gone and their colour greyed, and about half the small ones gone. Spent: dull grey
  // stone, the big ones snapped off to stumps, most small ones gone, a few shards fallen flat round them.
  const cr = dead ? envMat('crystal:dead', { color: 0xb4b6b8, roughness: 0.8, metalness: 0 }, {})
    : envMat(low ? 'crystal:low' : 'crystal', { color: low ? 0x88b4c4 : 0x9fe8ff, emissive: low ? 0x2a7a96 : 0x3ab8e0, emissiveIntensity: 1, roughness: low ? 0.3 : 0.12, metalness: 0.1 }, { glow: true, day: low ? 0.1 : 0.25, night: low ? 0.55 : 1.4 });
  const cl = lod === 2 ? 3 : 4 + (R() * 2 | 0);
  for (let c = 0; c < cl; c++) {
    const t = c < 2 ? (c ? 0.35 : -0.45) + (R() - 0.5) * 0.2 : (R() * 2 - 1) * 0.85, side = c % 2 ? 1 : -1, bx = t * L, bz = fz(t) + side * (0.2 + R() * 0.06);
    const big = c < 2 ? 0.95 + R() * 0.25 : 0.4 + R() * 0.3, m = lod === 0 ? 7 + (R() * 3 | 0) : lod === 1 ? 5 : 2, violet = R() < 0.3;
    const tint = violet ? [0.75, 0.55, 1.05] : [0.7, 0.95, 1.05], root = violet ? [0.2, 0.12, 0.35] : [0.08, 0.22, 0.36];
    // (dead stone: dark at the root, lighter grey toward the break, a trace of the old violet in some)
    const dTint = violet ? [0.7, 0.66, 0.74] : [0.7, 0.72, 0.73], dRoot = [0.3, 0.3, 0.31];
    const lTint = violet ? [0.6, 0.5, 0.78] : [0.55, 0.72, 0.8];
    for (let k = 0; k < m; k++) {
      // (a prism and its point as two open shapes: collapsing a cap into a point leaves zero-area faces, whose NaN
      // normals the bloom pass spreads over the whole screen)
      const h0 = big * (k ? 0.3 + R() * 0.45 : 1), r = h0 * (k ? 0.12 : 0.1) + 0.012;
      const az = R() * TAU, out = side * (0.25 + R() * 0.45), jx = (R() - 0.5) * 0.14, jz = (R() - 0.5) * 0.1, gone = R();
      if (k && ((low && gone < 0.5) || (dead && gone < 0.55))) continue;
      // spent: the big ones snapped to a third or half their height; of the small ones left, some lie broken on the ground
      const fallen = dead && k && gone > 0.85, h = dead ? h0 * (fallen ? 0.7 : k ? 0.5 : 0.42 + gone * 0.2) : h0;
      const g = prism(h, r, lod, dead);
      if (fallen) place(g, { p: [bx + jx * 3 + Math.cos(az) * 0.25, r * 0.7, bz + jz * 3 + Math.sin(az) * 0.25], r: [Math.PI / 2 - 0.08, az, 0], order: 'YXZ' });
      else place(g, { p: [bx + jx, -0.04, bz + jz], r: [out + Math.cos(az) * 0.25 * (k ? 1 : 0.3), az, Math.sin(az) * 0.3 * (k ? 1 : 0.3)], order: 'YXZ' });
      const H = h + (dead ? 0 : r * 2.2);
      parts.add(cr, g, { color: (p) => mixc(dead ? dRoot : root, dead ? dTint : low ? lTint : tint, smooth(clamp((p.y + 0.02) / (H * 0.9)))) });
    }
  }
  // the vapour column: crossed cards over the fissure, 1.2-1.7 tall (low: thinner and shorter; spent: none)
  const vm = vapour(), H = (1.2 + R() * 0.5) * (low ? 0.7 : 1), cards = lod === 0 ? 4 : lod === 1 ? 3 : 2;
  for (let i = 0; i < cards; i++) {
    const a = i / cards * Math.PI, w = 0.6 + R() * 0.2, cx = (R() - 0.5) * 0.4;
    if (dead) continue;
    const pg = new THREE.PlaneGeometry(w, H, 1, 1); pg.translate(0, H / 2, 0); place(pg, { p: [cx, 0, 0], r: [0, a, 0] });
    parts.add(vm, pg, { color: [low ? 0.3 : 0.6, 0, 0.6] });
  }
  // and level cards through the column, so from straight above it is a glowing haze, not a few thin lines
  for (let i = 0; i < (lod === 2 ? 1 : 2); i++) { const y = H * (0.25 + i * 0.35), w = 0.9 + i * 0.35, ry = R() * TAU; if (dead) continue; const pg = new THREE.PlaneGeometry(w, w * 0.8); pg.rotateX(-Math.PI / 2); pg.rotateY(ry); pg.translate(0, y, 0); parts.add(vm, pg, { color: [low ? 0.22 : 0.45, 1, 0.45] }); }
  // motes of light rising out of the split (low: a few; spent: none)
  if (!dead && lod < 2) {
    const nm = (lod === 0 ? 22 : 14) >> (low ? 2 : 0), mp = [], mu = [], mc = [], mi = [];
    for (let i = 0; i < nm; i++) {
      const t = (R() * 2 - 1) * 0.8, x = t * L, z = fz(t) + (R() - 0.5) * 0.25, ph = R(), sp = R(), hh = R();
      for (const [u, w] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { mp.push(x, 0.05, z); mu.push(u, w); mc.push(ph, sp, hh); }
      const a = i * 4; mi.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3)); mg.setAttribute('uv', new THREE.Float32BufferAttribute(mu, 2));
    mg.setAttribute('normal', new THREE.Float32BufferAttribute(mp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); mg.setIndex(mi);
    mg.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3)); parts.add(motes(), mg);
  }
  if (!dead) lights.push({ pos: [0, 0.4, 0], color: 0x6ae8ff, intensity: low ? 1.2 : 3, distance: low ? 3.5 : 4.5 });
}

const built = new Map();
export function reset() { built.clear(); }
export function build(K, o = {}) {
  const kind = o.kind || 'coal', lod = o.lod === undefined ? 1 : Math.min(2, o.lod), v = (o.variant || 0) % KINDS[kind].variants, th = o.theme || 'temperate', seed = o.seed === undefined ? 1 : o.seed;
  const key = [kind, lod, v, th, seed].join('|');
  if (built.has(key)) return built.get(key);
  // (a seam's or vent's stages share its layout's random draws, so only what is used up changes from stage to stage)
  const R = rng(seed * 7919 + (kind === 'coal' ? (v >> 2) : v % 3) * 313 + kind.length), parts = new Parts(), lights = [];
  if (kind === 'coal') coal(parts, th, lod, R, v % 4, (v >> 2) % 4); else vent(parts, th, lod, R, v % 3, lights, (v / 3) | 0);
  const out = parts.finish();
  // each layout also mirrored end for end (the mouth and the heap change sides)
  if (kind === 'coal' && v >= 16) for (const p of out) {
    const g = p.geometry; g.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
    const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; }
    g.computeBoundingBox(); g.computeBoundingSphere();
  }
  out.lights = lights;
  built.set(key, out);
  return out;
}
