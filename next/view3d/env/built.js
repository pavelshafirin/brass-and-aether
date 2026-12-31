// Built neutral things, nobody's and older than the war: bridges (timber trestle, stone arches, iron girders, by the
// theme's bridge style), the railway of the co-op maps (ballast, sleepers, rails, laid along any line by track(), and
// tunnel portals), fences and walls, milestones and signposts, ruins, lamp posts (lit at night), and the relics the
// 2D maps scatter: half-buried cogs, pipe, cart wheels, bones.
//
// Bridges are built along x for o.span tiles (default by variant) and o.width tiles across (default 6: the maps'
// bridges are 5.6-6.8 wide), deck top at y = 0.15, ends at x = +-span/2 resting on the banks (y = 0), piers and
// trestles down to the river bed at y = -1.3 (WORLD sinks the water's surface to about -0.35). The game spans the
// river only, bank to bank, and raises the ground past each end to the deck as an embanked road: so every bridge
// has abutments reaching back a tile and more into the banks (log cribs, or masonry with wing walls and end piers)
// to hold that embankment, and reads from above by its parapets or rails, kerbs and wheel runs.
import { THREE, BGU, TAU, Parts, envMat, tube, place, geo, clamp, lerp, smooth, rng, lin, mixc, theme, snowUniform } from './common.js';
import { bark, mottle, masonryTex, settsTex } from './tex.js';
import { chunk, rockMat, rockColor } from './rocks.js';
const V = THREE.Vector3;

const KINDS = {
  bridge_wood: { lift: 1.3, name: 'Timber trestle bridge (temperate, autumn, snow)', variants: 3, size: 13, themes: ['temperate', 'autumn', 'snow'] },
  bridge_stone: { lift: 1.3, name: 'Stone arch bridge (temperate, snow, desert)', variants: 3, size: 15, themes: ['temperate', 'snow', 'desert', 'autumn'] },
  bridge_iron: { lift: 1.3, name: 'Iron girder bridge (volcanic)', variants: 3, size: 17, themes: ['volcanic', 'snow'] },
  rail: { name: 'Railway track (straight, curve, on a deck)', variants: 3, size: 5 },
  tunnel: { name: 'Tunnel portal', variants: 3, size: 4 },
  fence: { name: 'Fence or wall (rail, picket, drystone)', variants: 3, size: 2.5 },
  milestone: { name: 'Milestone, signpost, cairn', variants: 3 },
  ruin: { name: 'Ruin', variants: 3, size: 3.5 },
  lamp: { name: 'Lamp post (standing, leaning, fallen)', variants: 3 },
  cog: { name: 'Half-buried cog', variants: 3 },
  pipe: { name: 'Buried pipe', variants: 3 },
  wheel: { name: 'Cart wheel', variants: 3 },
  bones: { name: 'Bones of a great beast', variants: 3, themes: ['desert', 'volcanic', 'snow', 'autumn'] },
};
export const meta = { family: 'built', kinds: KINDS };

const sn = (th) => theme(th).snow > 0;
const S = (th, lo) => ({ snow: sn(th), snowU: snowUniform(th), snowLo: lo === undefined ? 0.5 : lo });
const timberMat = (th) => { const b = bark('timber'); return envMat('timber:' + th, { map: b.map, roughness: 0.9 }, Object.assign({ bump: b.bump, bumpK: 1.5 }, S(th))); };
const stoneMat = (th) => { const t = masonryTex(); return envMat('masonry:' + th, { map: t.map, roughness: 0.9 }, Object.assign({ tri: true, bump: t.bump, bumpK: 2.2, triScale: 0.9 }, S(th, 0.45))); };
// the masonry without snow lying on it: a bridge's parapets and copings, swept by traffic, so that on a snow map they
// draw dark lines along the road instead of vanishing white into the white ground
const stoneBare = (th) => { const t = masonryTex(); return envMat('masonry-bare:' + th, { map: t.map, roughness: 0.9 }, { tri: true, bump: t.bump, bumpK: 2.2, triScale: 0.9 }); };
const ironMat = (th) => envMat('ironb:' + th, { color: 0xffffff, roughness: 0.6, metalness: 0.65, map: mottle() }, S(th, 0.6));
const brassMat = (th) => envMat('brass:' + th, { color: 0xffffff, roughness: 0.6, metalness: 0.75, map: mottle() }, S(th, 0.6));
const boneMat = (th) => envMat('bone:' + th, { color: 0xffffff, roughness: 0.75, map: mottle() }, S(th));
// stone tint per theme: pale limestone, grey granite in the snow, sandstone in the desert, dark basalt on ash
const stoneCol = (th) => ({ temperate: lin(0xb4ab98), autumn: lin(0xb0a490), snow: lin(0x9ea4ac), desert: lin(0xc89a6e), volcanic: lin(0x5c5654) })[th] || lin(0xb0a898);
// weathered timber: the theme's wood tone, mostly greyed by sun and rain
const woodCol = (th) => mixc(lin(theme(th).wood, 2.2), [0.5, 0.47, 0.42], 0.55);
const IRON = [0.24, 0.23, 0.23], RUST = [0.42, 0.2, 0.1];
const rusty = (k = 0.5) => (p, n) => { const r = smooth((Math.sin(p.x * 7.1 + p.z * 3.3) * Math.sin(p.y * 5.3 + p.x * 2.1) + 0.2) * 2) * k; return mixc(IRON, RUST, r * (0.5 + 0.5 * clamp(n.y + 0.5))); };
// age: darker low down where it is damp, a little variation along
const aged = (c, k = 0.3) => (p) => { const a = lerp(1 - k, 1, clamp(p.y + 1)) * (0.92 + 0.16 * Math.sin(p.x * 3.7 + p.z * 1.3)); return [c[0] * a, c[1] * a, c[2] * a]; };

// a squared timber from a to b, w wide and h deep (h along `up`), with the grain along its length
function beam(a, b, w, h, up = new V(0, 1, 0)) {
  const A = new V(...a), B = new V(...b), d = new V().subVectors(B, A), L = d.length(); d.normalize();
  let u = up.clone().sub(d.clone().multiplyScalar(up.dot(d))); if (u.lengthSq() < 1e-6) u = new V(1, 0, 0).sub(d.clone().multiplyScalar(d.x)); u.normalize();
  const s = new V().crossVectors(d, u).normalize();
  const pos = [], nor = [], uv = [], idx = [];
  const C = (i, j) => new V().addScaledVector(s, i * w / 2).addScaledVector(u, j * h / 2);
  const sides = [[[1, -1], [1, 1], s], [[1, 1], [-1, 1], u], [[-1, 1], [-1, -1], s.clone().negate()], [[-1, -1], [1, -1], u.clone().negate()]];
  const vr = L / 0.8;
  for (const [p0, p1, n] of sides) {
    const o = pos.length / 3, c0 = C(...p0), c1 = C(...p1);
    for (const [c, uu] of [[c0, 0], [c1, 1]]) for (const [P, vv] of [[A, 0], [B, vr]]) { const q = c.clone().add(P); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(uu * 0.25, vv); }
    idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
  }
  for (const [P, sg] of [[A, -1], [B, 1]]) { const o = pos.length / 3, n = d.clone().multiplyScalar(sg); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = C(i, j).add(P); pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); uv.push(0, 0); } if (sg > 0) idx.push(o, o + 1, o + 2, o, o + 2, o + 3); else idx.push(o, o + 2, o + 1, o, o + 3, o + 2); }
  const g = geo(pos, nor, uv, idx);
  // make each side face outward whatever the handedness of (s, u, d)
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, mid = A.clone().add(B).multiplyScalar(0.5);
  for (let t = 0; t < I.length; t += 3) {
    const a0 = new V().fromBufferAttribute(P, I[t]), b0 = new V().fromBufferAttribute(P, I[t + 1]), c0 = new V().fromBufferAttribute(P, I[t + 2]);
    const fn = new V().crossVectors(b0.clone().sub(a0), c0.clone().sub(a0)), nn = new V().fromBufferAttribute(N, I[t]);
    if (fn.dot(nn) < 0) { const x = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = x; }
  }
  void mid;
  return g;
}
const box = (w, h, d, at, r) => place(new THREE.BoxGeometry(w, h, d), { p: at, r });

// ---------------------------------------------------------------- bridges
// (BED: how deep piers and posts reach, below the deck; RISE: how far the deck stands above the banks (terrain.js
// raises the bridge by o.rise and the road ramps up to it), so what stands on the banks and the river reaches
// that much further down: set per build from o.rise)
const DECK = 0.15, BED0 = -1.3;
let BED = BED0, RISE = 0, WATER = -0.06;    // (WATER: the river's surface under the bridge, from o.water)
// each flank's parapet stretch along the span, [x0, x1] (z < 0 first), or null where the bank runs up beside the deck
// (o.sides, from terrain.js); without it both flanks the whole span
const sidesOf = (o, L) => o.sides || [[-L / 2, L / 2], [-L / 2, L / 2]];
function railing(parts, tm, wc, L, W, lod, R, broken, sides) {
  // posts every tile on both edges, a top rail and a mid rail; a few rails gone on an old bridge
  for (const [si, z] of [[0, -W / 2 + 0.06], [1, W / 2 - 0.06]]) {
    const ext = sides ? sides[si] : [-L / 2, L / 2];
    if (!ext) continue;
    const Ls = ext[1] - ext[0], xs = ext[0];
    const n = Math.max(1, Math.round(Ls / (lod === 2 ? 2 : 1)));            // far: a post every two tiles, one rail
    for (let i = 0; i <= n; i++) { const x = xs + i * Ls / n; parts.add(tm, beam([x, DECK - 0.2, z], [x, DECK + 0.5, z], 0.11, 0.11), { color: aged(wc) }); }
    // (rails heavy enough to draw a line along the deck at the game's distance; the top one is the palest, sun on it)
    for (const [y, k, c] of [[DECK + 0.47, 1, 1.12], [DECK + 0.25, lod ? 0 : 1, 1]]) {
      if (!k) continue;
      for (let i = 0; i < n; i++) { if (broken && lod < 2 && R() < 0.12) continue; const x0 = xs + i * Ls / n, x1 = x0 + Ls / n; parts.add(tm, beam([x0, y, z], [x1, y + (R() - 0.5) * 0.02, z], 0.09, 0.1), { color: (p) => aged(wc)(p).map((v) => v * c) }); }
    }
  }
}
function bridgeWood(parts, th, lod, R, v, o) {
  const L = o.span || [6, 9, 12][v], W = o.width || 6, tm = timberMat(th), wc = woodCol(th);
  // deck: planks across, one by one up close (worn, a hair uneven, a gap here and there), one slab further out
  // (every plank laid: a missing one let the water show through the deck as a row of bright dashes; R() still drawn
  // so the rest of the bridge keeps its look)
  if (lod === 0) { const n = Math.round(L / 0.26); for (let i = 0; i < n; i++) { R(); const x = -L / 2 + (i + 0.5) * L / n; parts.add(tm, beam([x, DECK - 0.04 + (R() - 0.5) * 0.012, -W / 2], [x, DECK - 0.04, W / 2], L / n * 0.92, 0.07), { color: (p) => aged(wc, 0.2)(p).map((c) => c * (0.85 + K2(i) * 0.3)) }); } }
  else parts.add(tm, beam([-L / 2, DECK - 0.04, 0], [L / 2, DECK - 0.04, 0], W, 0.08, new V(0, 1, 0)), { color: aged(wc) });
  // the outer stringers, deep and dark along both edges: the deck's thickness, seen from above as an edge in shade
  for (const z of [-W / 2 - 0.02, W / 2 + 0.02]) parts.add(tm, beam([-L / 2, DECK - 0.22, z], [L / 2, DECK - 0.22, z], 0.14, 0.34), { color: aged(wc, 0.5) });
  // stringers under the deck
  for (let k = 0; k < (lod === 2 ? 2 : 5); k++) { const z = -W / 2 + 0.4 + k * (W - 0.8) / (lod === 2 ? 1 : 4); parts.add(tm, beam([-L / 2, DECK - 0.2, z], [L / 2, DECK - 0.2, z], 0.16, 0.24), { color: aged(wc, 0.4) }); }
  // trestle bents every ~3 tiles: a cap, four posts battered out, X-bracing
  const nb = Math.max(1, Math.round(L / 3) - 1);
  for (let b = 1; b <= nb; b++) {
    const x = -L / 2 + b * L / (nb + 1);
    // (the cap and the outer posts stand out past the deck's edges, so that from the high camera each bent shows
    // beside the road as a pair of legs down to the water: kept under the deck, nothing said it stood over the river)
    parts.add(tm, beam([x, DECK - 0.38, -W / 2 - 0.45], [x, DECK - 0.38, W / 2 + 0.45], 0.2, 0.2), { color: aged(wc, 0.4) });
    const zs = lod === 2 ? [-W / 2 - 0.3, W / 2 + 0.3] : [-W / 2 - 0.3, -W / 6, W / 6, W / 2 + 0.3];
    for (const z of zs) parts.add(tm, beam([x, DECK - 0.4, z], [x + (R() - 0.5) * 0.05, BED, z * 1.12], 0.18, 0.18), { color: (p) => mixc([0.25, 0.27, 0.2], aged(wc, 0.5)(p), smooth((p.y + 0.7 + RISE) * 3)) });
    if (lod < 2) { parts.add(tm, beam([x + 0.1, DECK - 0.5, zs[0]], [x + 0.1, BED + 0.3, zs[zs.length - 1]], 0.06, 0.14, new V(1, 0, 0)), { color: aged(wc, 0.5) }); parts.add(tm, beam([x - 0.1, BED + 0.3, zs[0]], [x - 0.1, DECK - 0.5, zs[zs.length - 1]], 0.06, 0.14, new V(1, 0, 0)), { color: aged(wc, 0.5) }); }
  }
  railing(parts, tm, wc, L, W, lod, R, true, sidesOf(o, L));
  underShade(parts, th, L, W);
  // wheel runs: two lines of planks laid lengthwise over the cross planks, paler and worn smooth, and a kerb log
  // inside each rail
  // (a wide deck carries two lanes, each with its pair of runs, and a kerb log down the middle between them: laid
  // over corner to corner as one plank floor it read as a flat square)
  const runs = W > 6.5 ? [-W * 0.34, -W * 0.14, W * 0.14, W * 0.34] : [-W * 0.22, W * 0.22];
  for (const z of runs) parts.add(tm, beam([-L / 2, DECK + 0.012, z], [L / 2, DECK + 0.012, z], W > 6.5 ? 0.5 : 0.66, 0.035, new V(0, 1, 0)), { color: (p) => aged(wc, 0.15)(p).map((v) => v * 1.18) });
  if (W > 6.5) parts.add(tm, beam([-L / 2, DECK + 0.04, 0], [L / 2, DECK + 0.04, 0], 0.2, 0.09), { color: aged(wc, 0.35) });
  for (const z of [-W / 2 + 0.3, W / 2 - 0.3]) parts.add(tm, beam([-L / 2, DECK + 0.06, z], [L / 2, DECK + 0.06, z], 0.16, 0.13), { color: aged(wc, 0.35) });
  // the ends rest on log cribs built into the banks: logs across the face to the river, and logs along each side
  // reaching back under the embanked road, crossed at the corners, on a footing of stones
  for (const sx of [-1, 1]) {
    const xf = sx * (L / 2 + 0.1), back = 1.3, nl = lod === 2 ? 3 : 6;
    for (let k = 0; k < nl; k++) {
      const y = BED + 0.75 + k * (DECK - 0.12 - BED - 0.75) / (nl - 1);
      parts.add(tm, beam([xf, y, -W / 2 - 0.25], [xf, y, W / 2 + 0.25], 0.24, 0.22), { color: (p) => mixc([0.2, 0.22, 0.17], aged(wc, 0.5)(p), smooth((p.y + 0.5) * 2.5)) });
      for (const z of [-W / 2 - 0.12, W / 2 + 0.12]) parts.add(tm, beam([xf - sx * 0.1, y + 0.11, z], [xf + sx * back, y + 0.11, z], 0.22, 0.2), { color: (p) => mixc([0.2, 0.22, 0.17], aged(wc, 0.45)(p), smooth((p.y + 0.5) * 2.5)) });
    }
    // the deck's end beam, and a newel post at each corner, taller than the rails, capped
    parts.add(tm, beam([sx * L / 2, DECK - 0.08, -W / 2], [sx * L / 2, DECK - 0.08, W / 2], 0.26, 0.2), { color: aged(wc, 0.4) });
    // (at the ends of each flank's railing, not past them on the bank, where units walk beside the bridge)
    for (const [si, z] of [[0, -W / 2 + 0.06], [1, W / 2 - 0.06]]) {
      const ext = sidesOf(o, L)[si]; if (!ext) continue;
      const xn = (sx < 0 ? ext[0] : ext[1]) - sx * 0.08;
      parts.add(tm, beam([xn, BED + 0.8, z], [xn, DECK + 0.78, z], 0.2, 0.2), { color: aged(wc, 0.35) });
      parts.add(tm, box(0.27, 0.07, 0.27, [xn, DECK + 0.81, z]), { color: aged(wc, 0.1) });
    }
    if (lod < 2) for (let k = 0; k < 5; k++) { const z = (k / 4 - 0.5) * (W + 0.4); parts.add(stoneMat(th), box(0.5 + R() * 0.2, 0.35, 0.55 + R() * 0.2, [xf - sx * 0.05, BED + 0.6 + R() * 0.1, z], [R() * 0.3, R(), R() * 0.3]), { color: stoneCol(th).map((c) => c * (0.6 + R() * 0.2)) }); }
  }
}
const K2 = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;

function bridgeStone(parts, th, lod, R, v, o) {
  const L = o.span || [6, 10, 14][v], W = o.width || 6, sm = stoneMat(th), sc = stoneCol(th);
  // the side profile: the bridge's mass with its arches cut out, extruded across the width
  // (two arches at least once the river is 5 tiles wide: the maps' rivers are 5 to 7, and a single arch had no pier,
  // no cutwater and no refuge, so from the game's camera the bridge was a flat slab laid on the ice)
  const n = L >= 5 ? Math.max(2, Math.round(L / 3.6)) : 1, pier = 0.8, span = (L - (n - 1) * pier) / n, rise = Math.min(span * 0.5, DECK - BED - 0.45);
  const shp = new THREE.Shape(); shp.moveTo(-L / 2 - 0.5, BED - 0.05); shp.lineTo(L / 2 + 0.5, BED - 0.05); shp.lineTo(L / 2 + 0.5, DECK); shp.lineTo(-L / 2 - 0.5, DECK); shp.closePath();
  const seg = lod === 0 ? 20 : lod === 1 ? 10 : 6, arches = [];
  for (let i = 0; i < n; i++) {
    const x0 = -L / 2 + i * (span + pier), x1 = x0 + span, cx = (x0 + x1) / 2, spring = DECK - 0.35 - rise, h = new THREE.Path();
    h.moveTo(x0, BED); h.lineTo(x1, BED); h.lineTo(x1, spring);
    for (let k = 1; k <= seg; k++) { const a = k / seg * Math.PI; h.lineTo(cx + Math.cos(a) * span / 2, spring + Math.sin(a) * rise); }
    h.lineTo(x0, BED); shp.holes.push(h); arches.push([cx, spring, span, rise]);
  }
  const g = new THREE.ExtrudeGeometry(shp, { depth: W, bevelEnabled: false, curveSegments: seg }); g.translate(0, 0, -W / 2);
  parts.add(sm, g, { color: (p) => { const wet = smooth((-0.2 - RISE - p.y) * 2.5); return mixc(sc, mixc(sc, [0.2, 0.24, 0.16], 0.6), wet); } });
  // voussoirs: a ring of blocks standing proud round each arch, the keystone a little bigger
  if (lod < 2) for (const [cx, spring, span, rise] of arches) for (const z of [-W / 2 - 0.03, W / 2 + 0.03]) {
    const nv = lod === 0 ? 15 : 7;
    for (let k = 0; k < nv; k++) {
      const a = (k + 0.5) / nv * Math.PI, ca = Math.cos(a), sa = Math.sin(a), key = k === (nv >> 1), rr = 0.32 * (key ? 1.3 : 1);
      const x = cx + ca * (span / 2 + rr / 2), y = spring + sa * (rise + rr / 2);
      parts.add(sm, box(Math.PI * span / 2 / nv * 0.92, rr, 0.08 + (key ? 0.04 : 0), [x, y, z], [0, 0, a - Math.PI / 2]), { color: sc.map((c) => c * 0.94) });
    }
  }
  // cutwaters on the piers, both faces: a pointed prism up to the springing, standing well out from the bridge's face
  // so that from above the piers show beyond the parapets
  for (let i = 1; i < n; i++) {
    const x = -L / 2 + i * (span + pier) - pier / 2, top = arches[0][1] + 0.1;
    for (const sz of [-1, 1]) { const tri = new THREE.Shape([new THREE.Vector2(-pier / 2, 0), new THREE.Vector2(pier / 2, 0), new THREE.Vector2(0, pier * 1.25)]); const cg = new THREE.ExtrudeGeometry(tri, { depth: top - BED, bevelEnabled: false }); cg.rotateX(-Math.PI / 2); if (sz > 0) cg.rotateY(Math.PI); cg.translate(x, BED, sz * W / 2); parts.add(sm, cg, { color: (p) => mixc(sc, [0.18, 0.22, 0.15], smooth((-0.25 - p.y) * 2.5) * 0.6) }); }
  }
  // parapets with coping, carried out over each pier as a refuge (the cutwater's continuation, a bay in the wall)
  // (the parapets are what reads from the game's camera: high and broad enough to draw two pale lines along the road,
  // their coping the palest stone, in the sun; posts stand up out of them every tile and a half, so the line has a
  // rhythm and does not read as a kerb)
  // (they stand at the deck's very edge, 0.26 thick (terrain.js BR_INSET), and only over the river, L long: the deck
  // is drawn wider than the crossing's tiles so that no body walking it reaches them, and on past the river's ends
  // they stood on the bank, where units walk beside the bridge)
  const pm = stoneBare(th), sides = sidesOf(o, L);
  for (const [si, z] of [[0, -W / 2 + 0.13], [1, W / 2 - 0.13]]) {
    const ext = sides[si]; if (!ext) continue;
    const Ls = ext[1] - ext[0], xm = (ext[0] + ext[1]) / 2;
    parts.add(pm, box(Ls, 0.62, 0.26, [xm, DECK + 0.31, z]), { color: sc });
    parts.add(pm, box(Ls + 0.04, 0.1, 0.36, [xm, DECK + 0.67, z + Math.sign(z) * 0.05]), { color: sc.map((c) => Math.min(1, c * 1.22)) });
    const np = Math.max(2, Math.round(Ls / 1.5));
    if (lod < 2) for (let i = 0; i <= np; i++) parts.add(pm, box(0.42, 0.16, 0.42, [ext[0] + 0.21 + i * (Ls - 0.42) / np, DECK + 0.78, z + Math.sign(z) * 0.07]), { color: sc.map((c) => Math.min(1, c * 1.12)) });
  }
  for (let i = 1; i < n; i++) {
    const x = -L / 2 + i * (span + pier) - pier / 2;
    for (const sz of [-1, 1]) {
      const ext = sides[sz < 0 ? 0 : 1]; if (!ext || x < ext[0] + 0.3 || x > ext[1] - 0.3) continue;
      parts.add(pm, box(pier + 0.3, DECK + 0.62 - arches[0][1], 0.75, [x, (DECK + 0.62 + arches[0][1]) / 2, sz * (W / 2 + 0.3)]), { color: sc.map((c) => c * 0.97) });
      parts.add(pm, box(pier + 0.4, 0.1, 0.85, [x, DECK + 0.67, sz * (W / 2 + 0.27)]), { color: sc.map((c) => Math.min(1, c * 1.22)) });
    }
  }
  underShade(parts, th, L, W);
  // the road: setts between kerbs, worn darker in two wheel tracks and mottled; kept clear of snow by the traffic
  // (snowed over, it was a flat blue-grey sheet)
  // (laid in courses across the road, mapped by the road's own length and width, a course every eighth of a tile: the
  // texture in world space ran its courses along the map's axes, askew on a slanting bridge)
  const setts = envMat('setts:' + th, { map: settsTex().map, roughness: 0.9 }, { bump: settsTex().bump, bumpK: 1.4 });
  const road = new THREE.PlaneGeometry(L + 1, W - 0.56, Math.max(2, Math.round(L * 2)), 12); road.rotateX(-Math.PI / 2); road.translate(0, DECK + 0.005, 0);
  { const P = road.attributes.position, U = road.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getZ(i) * 1.0, P.getX(i) * 1.0); }
  const snowy = sn(th), rk = snowy ? 0.5 : 0.66;
  // (wheel tracks: one pair down the middle of a narrow road, a pair each side of a wide one)
  const lanes = W > 6.5 ? [-W * 0.24, W * 0.24] : [0];
  parts.add(setts, road, { color: (p) => { const rut = Math.max(...lanes.map((l) => Math.exp(-(((Math.abs(p.z - l) - 0.55) / 0.28) ** 2)))), m = 0.88 + 0.24 * (Math.sin(p.x * 2.3 + p.z * 1.1) * Math.sin(p.x * 0.9 - p.z * 2.7) * 0.5 + 0.5); return sc.map((c) => c * rk * m * (1 - 0.25 * rut)); } });
  for (const z of [-W / 2 + 0.36, W / 2 - 0.36]) parts.add(sm, box(L + 1, 0.06, 0.2, [0, DECK + 0.03, z]), { color: sc.map((c) => c * 0.9) });
  abutments(parts, th, L, W, lod, R);
}
// the river under a bridge, on its surface (WATER): dark straight under the deck, seen through the arches and between
// the trestles, and a shade fading out along both faces, so that from the high camera the road stands over the water
// and not on it. Ice takes it as colour (an opaque band from shadow-blue to the ice's own), water as a dark veil;
// lava stays bright under its iron bridge
// (over a frozen river the ice ran straight up to the parapet in one even white-blue, and nothing said the road stood
// over it)
function underShade(parts, th, L, W) {
  if (th === 'volcanic') return;
  const y = WATER + 0.05, ice = sn(th);
  const under = new THREE.PlaneGeometry(L + 0.6, W - 0.2, 1, 1); under.rotateX(-Math.PI / 2); under.translate(0, y, 0);
  parts.add(envMat('under-shade:' + (ice ? 'ice' : 'water'), { color: 0xffffff, roughness: 1 }, { castShadow: false }), under, { color: ice ? [0.05, 0.065, 0.09] : [0.012, 0.02, 0.022] });
  if (ice) {
    const shade = envMat('ice-shade:' + th, { color: 0xffffff, roughness: 0.35 }, { castShadow: false });
    for (const sz of [-1, 1]) {
      const band = new THREE.PlaneGeometry(L + 0.6, 1.3, 1, 4); band.rotateX(-Math.PI / 2); band.translate(0, y, sz * (W / 2 + 0.55));
      parts.add(shade, band, { color: (p) => mixc([0.08, 0.11, 0.16], [0.6, 0.74, 0.84], smooth((Math.abs(p.z) - W / 2 + 0.1) / 1.3)) });
    }
    return;
  }
  // (two veils, a wide faint one and a narrow one over it, for a shade that fades out from the face)
  for (const [wd, op] of [[1.4, 0.3], [0.6, 0.4]]) {
    const veil = envMat('water-veil:' + op, { color: 0x000000, roughness: 1, transparent: true, opacity: op, depthWrite: false }, { castShadow: false });
    for (const sz of [-1, 1]) { const band = new THREE.PlaneGeometry(L + 0.6, wd, 1, 1); band.rotateX(-Math.PI / 2); band.translate(0, y + 0.002, sz * (W / 2 - 0.1 + wd / 2)); parts.add(veil, band, { color: [0, 0, 0] }); }
  }
}
// masonry abutments' show above the ground: an end pier at each corner of the bridge, and wing walls splayed back
// along the embanked road from it, stepping down (stone and iron bridges)
// (all of it low, a kerb's height over the road at most: it stands on the banks beside the bridge's ends, where units
// walk, and a pier there a man's height tall, and wing walls to his chest, were walked through)
function abutments(parts, th, L, W, lod, R) {
  const sm = stoneMat(th), sc = stoneCol(th);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (L / 2 + 0.55), z = sz * (W / 2 - 0.05);
    parts.add(sm, box(0.62, DECK + 0.1 - BED, 0.62, [x, (DECK + 0.1 + BED) / 2, z]), { color: (p) => mixc(sc, [0.2, 0.22, 0.17], smooth((-0.25 - RISE - p.y) * 2.5) * 0.6) });
    parts.add(sm, box(0.7, 0.06, 0.7, [x, DECK + 0.13, z]), { color: sc.map((c) => c * 1.1) });
    void lod;
    // the wing wall: two lengths, each lower, angled out from the road
    let x0 = x + sx * 0.3, z0 = z + sz * 0.05, top = DECK + 0.05;
    for (let k = 0; k < 2; k++) {
      const len = 0.9, a = 0.38, x1 = x0 + sx * Math.cos(a) * len, z1 = z0 + sz * Math.sin(a) * len, hgt = top - (DECK - 0.7 - RISE);
      parts.add(sm, box(len + 0.08, hgt, 0.3, [(x0 + x1) / 2, top - hgt / 2, (z0 + z1) / 2], [0, -sx * sz * a, 0]), { color: sc.map((c) => c * 0.95) });
      parts.add(sm, box(len + 0.12, 0.07, 0.38, [(x0 + x1) / 2, top + 0.03, (z0 + z1) / 2], [0, -sx * sz * a, 0]), { color: sc.map((c) => c * 1.08) });
      x0 = x1; z0 = z1; top -= 0.28 + RISE * 0.3;
    }
  }
  void R;
}

function bridgeIron(parts, th, lod, R, v, o) {
  const L = o.span || [8, 12, 16][v], W = o.width || 6, im = ironMat(th), sm = stoneMat(th), sc = stoneCol(th);
  // deck plate on cross girders
  parts.add(envMat('ironplate:' + th, { color: 0xffffff, roughness: 0.85, metalness: 0.2, map: mottle() }, S(th, 0.3)), box(L, 0.08, W, [0, DECK - 0.04, 0]), { color: (p, n) => mixc([0.2, 0.19, 0.18], [0.3, 0.17, 0.1], 0.4) });
  // the road over the plate: dark setts in courses across it, wheel tracks worn in (a bare plate read from above as a
  // pale grey slab)
  { const road = new THREE.PlaneGeometry(L, W - 0.36, Math.max(2, Math.round(L * 2)), 8); road.rotateX(-Math.PI / 2); road.translate(0, DECK + 0.004, 0);
    const P = road.attributes.position, U = road.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getZ(i), P.getX(i));
    const lanes = W > 6.5 ? [-W * 0.24, W * 0.24] : [0], c0 = th === 'volcanic' ? [0.16, 0.15, 0.15] : [0.3, 0.3, 0.32];
    parts.add(envMat('setts:' + th, { map: settsTex().map, roughness: 0.9 }, { bump: settsTex().bump, bumpK: 1.4 }), road, { color: (p) => { const rut = Math.max(...lanes.map((l) => Math.exp(-(((Math.abs(p.z - l) - 0.55) / 0.28) ** 2)))); return c0.map((c) => c * (1 - 0.25 * rut)); } }); }
  const nx = Math.round(L / (lod ? 2 : 1));
  if (lod < 2) for (let i = 0; i <= nx; i++) parts.add(im, box(0.1, 0.22, W, [-L / 2 + i * L / nx, DECK - 0.19, 0]), { color: rusty(0.6) });
  // two Warren trusses as the sides: top and bottom chords, diagonals and verticals
  // (each flank's truss only over its own stretch: sidesOf)
  const H = 0.85, sides = sidesOf(o, L);
  for (const [si, z] of [[0, -W / 2], [1, W / 2]]) {
    const ext = sides[si]; if (!ext) continue;
    const Ls = ext[1] - ext[0], xs = ext[0], xm0 = (ext[0] + ext[1]) / 2, panels = Math.max(2, Math.round(Ls / (lod === 2 ? 2.8 : 1.4)));       // far: half the panels
    parts.add(im, box(Ls, 0.14, 0.16, [xm0, DECK + 0.02, z]), { color: rusty(0.5) });
    parts.add(im, box(Ls - 0.6, 0.12, 0.2, [xm0, DECK + H, z]), { color: rusty(0.4) });
    for (let i = 0; i < panels; i++) {
      const x0 = xs + 0.3 + i * (Ls - 0.6) / panels, x1 = x0 + (Ls - 0.6) / panels, xm = (x0 + x1) / 2;
      const d1 = beam([x0, DECK + 0.05, z], [xm, DECK + H, z], 0.1, 0.07, new V(0, 0, 1)), d2 = beam([xm, DECK + H, z], [x1, DECK + 0.05, z], 0.1, 0.07, new V(0, 0, 1));
      parts.add(im, d1, { color: rusty(0.5) }); parts.add(im, d2, { color: rusty(0.5) });
      if (lod === 0) parts.add(im, beam([xm, DECK + 0.05, z], [xm, DECK + H, z], 0.05, 0.05), { color: rusty(0.5) });
    }
    // the end posts slope down to the deck
    if (lod < 2) parts.add(im, beam([ext[0], DECK + 0.05, z], [ext[0] + 0.3, DECK + H, z], 0.14, 0.12, new V(0, 0, 1)), { color: rusty(0.4) });
    if (lod < 2) parts.add(im, beam([ext[1], DECK + 0.05, z], [ext[1] - 0.3, DECK + H, z], 0.14, 0.12, new V(0, 0, 1)), { color: rusty(0.4) });
  }
  // overhead bracing between the top chords (high enough for every unit: 1.0 above the deck), where both flanks have one
  const panels = Math.max(3, Math.round(L / (lod === 2 ? 2.8 : 1.4)));
  if (lod < 2 && sides[0] && sides[1]) for (let i = 1; i < panels; i += 2) { const x = -L / 2 + 0.3 + i * (L - 0.6) / panels; if (x < Math.max(sides[0][0], sides[1][0]) + 0.3 || x > Math.min(sides[0][1], sides[1][1]) - 0.3) continue; parts.add(im, box(0.08, 0.08, W, [x, DECK + H, 0]), { color: rusty(0.4) }); }
  underShade(parts, th, L, W);
  // masonry piers under long spans, and abutments
  const np = Math.max(0, Math.round(L / 8) - 1);
  for (let i = 1; i <= np; i++) { const x = -L / 2 + i * L / (np + 1); parts.add(sm, box(1.0, DECK - 0.3 - BED, W * 0.8, [x, (DECK - 0.3 + BED) / 2, 0]), { color: (p) => mixc(sc, [0.12, 0.12, 0.12], smooth((-0.3 - RISE - p.y) * 2) * 0.5) }); }
  for (const sx of [-1, 1]) parts.add(sm, box(0.8, DECK - 0.1 - BED, W + 0.4, [sx * (L / 2 + 0.2), (DECK - 0.1 + BED) / 2, 0]), { color: sc });
  abutments(parts, th, L, W, lod, R);
}

// ---------------------------------------------------------------- the railway
// track(points, { theme, lod, deck }): ballast, sleepers and two rails along a polyline of [x, z] points (tiles), on
// the ground (or on a bridge deck at y = deck, with no ballast: the sleepers sit on the deck's beams). The same
// numbers as R.rails in the 2D game: rails 0.47 apart, ballast 0.84 wide, sleepers 0.78 long every 0.375.
export function track(points, o = {}) {
  const th = o.theme || 'temperate', lod = o.lod || 0, parts = new Parts(); layTrack(parts, points, th, lod, o.deck);
  return parts.finish();
}
function layTrack(parts, points, th, lod, deck) {
  const y0 = deck === undefined ? 0 : deck, tm = timberMat(th), im = ironMat(th);
  // resample the line every sleeper
  const P = points.map(([x, z]) => new V(x, 0, z)), seg = [];
  let tot = 0; for (let i = 1; i < P.length; i++) { const l = P[i].distanceTo(P[i - 1]); seg.push(l); tot += l; }
  const at = (s) => { let i = 0; while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; } const t = clamp(s / seg[i]); const p = P[i].clone().lerp(P[i + 1], t), d = P[i + 1].clone().sub(P[i]).normalize(); return [p, d]; };
  // far: the line sampled every 1.5 tiles, no sleepers (a dark ballast instead), each rail one flat strip
  const step = lod === 2 ? 1.5 : 0.375, n = Math.max(1, Math.floor(tot / step)), line = [];
  for (let k = 0; k <= n; k++) line.push(at(k * step + (tot - n * step) / 2));
  // ballast: a low trapezoid ribbon
  if (deck === undefined) {
    const pos = [], idx = [], prof = [[-0.62, -0.02], [-0.42, 0.07], [0.42, 0.07], [0.62, -0.02]];
    line.forEach(([p, d], k) => { const s = new V(-d.z, 0, d.x); for (const [w, h] of prof) pos.push(p.x + s.x * w, y0 + h, p.z + s.z * w); if (k) { const a = (k - 1) * 4; for (let j = 0; j < 3; j++) idx.push(a + j, a + j + 4, a + j + 1, a + j + 1, a + j + 4, a + j + 5); } });
    parts.add(envMat('ballast:' + th, { color: 0xffffff, roughness: 0.95, map: mottle() }, S(th, 0.3)), geo(pos, null, null, idx), { color: (th === 'volcanic' ? [0.3, 0.28, 0.28] : [0.5, 0.48, 0.45]).map((c) => c * (lod === 2 ? 0.7 : 1)) });
  }
  // sleepers
  if (lod < 2) line.forEach(([p, d], k) => { const s = new V(-d.z, 0, d.x); parts.add(tm, beam([p.x - s.x * 0.39, y0 + 0.08, p.z - s.z * 0.39], [p.x + s.x * 0.39, y0 + 0.08, p.z + s.z * 0.39], 0.13, 0.05), { color: aged(lin(0x5a4a3c)) }); });
  // rails: two thin I-ish ribbons, a head that catches the light
  for (const side of [-0.234, 0.234]) {
    const pts = line.map(([p, d]) => { const s = new V(-d.z, 0, d.x); return [p.x + s.x * side, y0 + 0.135, p.z + s.z * side]; });
    const prof = lod === 2 ? [[-0.025, 0.0, 0, 1], [0.025, 0.0, 0, 1]] : [[-0.018, -0.03, -1, 0], [-0.018, 0.0, -0.7, 0.7], [0.018, 0.0, 0.7, 0.7], [0.018, -0.03, 1, 0]], np = prof.length, pos = [], nor = [], idx = [];
    pts.forEach((q, k) => { const d = line[k][1], s = new V(-d.z, 0, d.x); for (const [w, h, nx, ny] of prof) { pos.push(q[0] + s.x * w, q[1] + h, q[2] + s.z * w); nor.push(s.x * nx, ny, s.z * nx); } if (k) { const a = (k - 1) * np; for (let j = 0; j < np - 1; j++) idx.push(a + j, a + j + 1, a + j + np, a + j + 1, a + j + np + 1, a + j + np); } });
    parts.add(envMat('rail:' + th, { color: 0xb0aaa4, roughness: 0.35, metalness: 0.85 }, S(th, 0.6)), geo(pos, nor, null, idx), { color: (p, n) => n.y > 0.5 ? [1.1, 1.1, 1.1] : [0.45, 0.32, 0.25] });
    void im;
  }
}
function rail(parts, th, lod, R, v) {
  if (v === 0) layTrack(parts, [[-2, 0], [2, 0]], th, lod);
  else if (v === 1) { const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; pts.push([-2 + Math.sin(a) * 4, -2 + 4 - Math.cos(a) * 4]); } layTrack(parts, pts.map(([x, z]) => [x, z - 0.5]), th, lod); }
  else { const tm = timberMat(th); parts.add(tm, beam([-2, 0.1, 0], [2, 0.1, 0], 1.3, 0.1), { color: aged(woodCol(th)) }); for (const z of [-0.5, 0.5]) parts.add(tm, beam([-2, -0.1, z], [2, -0.1, z], 0.2, 0.3), { color: aged(woodCol(th)) }); layTrack(parts, [[-2, 0], [2, 0]], th, lod, 0.08); }
}
// a tunnel portal: a face of masonry against the hill with wing walls, a keyed arch over a dark bore (ring of
// voussoirs, a string course, a datestone); the bore 1.5 wide and 1.4 high, enough for a train
function tunnel(parts, th, lod, R, v) {
  const sm = stoneMat(th), sc = stoneCol(th), w = 1.5, h = 1.4, seg = lod === 0 ? 16 : 8, r = w / 2, spring = h - r;
  const face = new THREE.Shape(); face.moveTo(-1.6, -0.05); face.lineTo(1.6, -0.05); face.lineTo(1.6, 1.95); face.lineTo(-1.6, 1.95); face.closePath();
  const hole = new THREE.Path(); hole.moveTo(-r, 0); hole.lineTo(r, 0); hole.lineTo(r, spring); for (let k = 1; k <= seg; k++) { const a = k / seg * Math.PI; hole.lineTo(Math.cos(a) * r, spring + Math.sin(a) * r); } hole.lineTo(-r, 0); face.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(face, { depth: 0.4, bevelEnabled: false }); g.translate(0, 0, -0.4);
  parts.add(sm, g, { color: aged(sc, 0.25) });
  // the bore: a dark barrel going in, its far end black
  const bore = new THREE.CylinderGeometry(r, r, 2.5, seg * 2, 1, true, Math.PI / 2, Math.PI); bore.rotateX(Math.PI / 2); bore.translate(0, spring, -1.65);
  parts.add(sm, bore, { color: (p) => { const k = smooth((p.z + 2.9) / 2.5) * 0.35; return sc.map((c) => c * k); } });
  for (const sx of [-1, 1]) parts.add(sm, box(0.02, spring, 2.5, [sx * r, spring / 2, -1.65]), { color: (p) => sc.map((c) => c * smooth((p.z + 2.9) / 2.5) * 0.35) });
  parts.add(envMat('void', { color: 0x050505, roughness: 1 }), place(new THREE.PlaneGeometry(w, h), { p: [0, h / 2, -2.85] }), { color: [1, 1, 1] });
  // voussoirs and keystone, a string course, wing walls stepping down
  const nv = lod === 0 ? 13 : 7;
  for (let k = 0; k < nv; k++) { const a = (k + 0.5) / nv * Math.PI, key = k === (nv >> 1), rr = key ? 0.36 : 0.28; parts.add(sm, box(Math.PI * r / nv * 0.9, rr, 0.06 + (key ? 0.05 : 0), [Math.cos(a) * (r + rr / 2), spring + Math.sin(a) * (r + rr / 2), 0.03], [0, 0, a - Math.PI / 2]), { color: sc.map((c) => c * (key ? 1.08 : 0.95)) }); }
  parts.add(sm, box(3.3, 0.1, 0.12, [0, 1.95, 0.02]), { color: sc.map((c) => c * 1.05) });
  if (v !== 1) parts.add(sm, box(0.4, 0.22, 0.05, [0, 1.72, 0.02]), { color: sc.map((c) => c * 1.12) });
  for (const sx of [-1, 1]) {
    const wing = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.4, 0), new THREE.Vector2(1.4, 0.4), new THREE.Vector2(0, 1.8)]);
    const wg = new THREE.ExtrudeGeometry(wing, { depth: 0.3, bevelEnabled: false }); wg.translate(0, -0.05, -0.15); wg.rotateY(sx > 0 ? -0.5 : Math.PI + 0.5); wg.translate(sx * 1.55, 0, -0.2);
    parts.add(sm, wg, { color: aged(sc, 0.25) });
  }
  // the hill it goes into: a rocky mound over and behind the portal (WORLD's terrain usually provides it; kept low)
  if (v === 2) { const hm = chunk(R, lod ? 1 : 3, 2.0, 1.2, 1.4, { cuts: 6, box: 3, deep: true, lump: 0.3 }); hm.translate(0, 1.2, -1.7); parts.add(rockMat(th, { strata: true }), hm, { color: rockColor(th, 0, 2.2) }); }
}

// ---------------------------------------------------------------- fences, markers, ruins
function fence(parts, th, lod, R, v) {
  const L = 2, tm = timberMat(th), wc = woodCol(th);
  if (v === 0) {           // split-rail: three posts, two rails between each, one rail slipped
    for (let i = 0; i <= 2; i++) parts.add(tm, beam([-1 + i, -0.05, 0], [-1 + i + (R() - 0.5) * 0.04, 0.6, 0], 0.08, 0.08), { color: aged(wc) });
    for (let i = 0; i < 2; i++) for (const y of [0.25, 0.5]) { const slip = i === 1 && y === 0.25 && v === 0 ? -0.18 : 0; parts.add(tm, beam([-1 + i, y, 0.05], [i, y + slip, 0.05], 0.05, 0.07), { color: aged(wc) }); }
  } else if (v === 1) {    // picket fence: posts, two rails, pointed pales
    for (let i = 0; i <= 2; i++) parts.add(tm, beam([-1 + i, -0.05, 0], [-1 + i, 0.55, 0], 0.07, 0.07), { color: aged(wc) });
    for (const y of [0.15, 0.42]) parts.add(tm, beam([-1, y, 0.05], [1, y, 0.05], 0.04, 0.06), { color: aged(wc) });
    const np = lod === 2 ? 6 : 14;
    for (let i = 0; i < np; i++) { if (R() < 0.08) continue; const x = -0.95 + (i + 0.5) * 1.9 / np, g = beam([x, 0.0, 0.09], [x, 0.52 + (R() - 0.5) * 0.03, 0.09], 0.07, 0.015, new V(0, 0, 1)); parts.add(tm, g, { color: aged(wc.map((c) => c * 1.15)) }); }
  } else {                 // drystone wall: courses of rough stones, a capping of upright stones
    const m = rockMat(th), n = lod === 0 ? 3 : 2, per = lod === 0 ? 9 : 4;
    for (let r = 0; r < n; r++) for (let i = 0; i < per; i++) { const s = 2 / per, c = chunk(R, 0, s * 0.6, 0.11, 0.2 - r * 0.02, { cuts: 4, box: 3, deep: true, lump: 0.2 }); c.translate(-1 + (i + 0.5 + (r % 2) * 0.5) * s * 0.98 - (r % 2 ? s / 2 : 0), 0.08 + r * 0.17, (R() - 0.5) * 0.04); parts.add(m, c, { color: rockColor(th, i, 0.6, { lichen: 0.8 }) }); }
    if (lod < 2) for (let i = 0; i < 12; i++) { const c = chunk(R, 0, 0.06, 0.1, 0.1, { cuts: 3, box: 3 }); c.translate(-0.92 + i * 0.167, 0.12 + n * 0.17, 0); parts.add(m, c, { color: rockColor(th, i, 0.6, { lichen: 1 }) }); }
  }
}
function milestone(parts, th, lod, R, v) {
  const sm = stoneMat(th), sc = stoneCol(th);
  if (v === 0) { const g = new THREE.CylinderGeometry(0.2, 0.2, 0.12, lod ? 8 : 16, 1, false, 0, Math.PI); g.rotateX(Math.PI / 2); g.translate(0, 0.5, 0); const body = BGU.mergeGeometries([box(0.4, 0.5, 0.12, [0, 0.25, 0]).toNonIndexed(), g.toNonIndexed()]); parts.add(sm, body, { color: aged(sc) }); parts.add(envMat('ink', { color: 0x2a2622, roughness: 0.9 }), place(new THREE.PlaneGeometry(0.22, 0.12), { p: [0, 0.42, 0.061] }), { color: [1, 1, 1] }); }
  else if (v === 1) { const tm = timberMat(th), wc = woodCol(th); parts.add(tm, beam([0, -0.05, 0], [0, 1.1, 0], 0.08, 0.08), { color: aged(wc) }); for (const [y, a] of [[0.95, 0.4], [0.78, -1.9], [0.6, 2.6]]) { const d = new V(Math.cos(a), 0, Math.sin(a)); parts.add(tm, beam([d.x * 0.05, y, d.z * 0.05], [d.x * 0.5, y + 0.02, d.z * 0.5], 0.03, 0.12, new V(0, 1, 0)), { color: aged(wc.map((c) => c * 1.1)) }); } }
  else { const m = rockMat(th); let y = 0; for (let i = 0; i < 6; i++) { const s = 0.24 - i * 0.03, c = chunk(R, 1, s, s * 0.55, s * 0.9, { cuts: 4, box: 2.5, deep: true }); c.translate((R() - 0.5) * 0.04, y + s * 0.4, (R() - 0.5) * 0.04); y += s * 0.8; parts.add(m, c, { color: rockColor(th, i, 1, { lichen: 0.6 }) }); } }
}
function ruin(parts, th, lod, R, v) {
  const sm = stoneMat(th), sc = stoneCol(th), dam = (c) => (p) => aged(c, 0.3)(p).map((x, i) => x * (i === 1 ? 1.0 : 0.98));
  // a wall broken off along a ragged top: a stack of courses, each shorter than the one below at the broken end
  const wall = (x0, z0, ang, len, hgt, win) => {
    const c = Math.cos(ang), s = Math.sin(ang), courses = Math.round(hgt / 0.25);
    for (let k = 0; k < courses; k++) {
      const top = len * (1 - Math.max(0, (k - courses * 0.35) / courses) * (0.6 + R() * 0.5));
      const segs = win && k >= 2 && k <= 5 ? [[0, len * 0.38], [len * 0.62, top]] : [[0, top]];
      for (const [a, b] of segs) { if (b - a < 0.1) continue; const m = (a + b) / 2; parts.add(sm, box(b - a, 0.25, 0.4, [x0 + c * m, 0.125 + k * 0.25, z0 + s * m], [0, -ang, 0]), { color: dam(sc) }); }
    }
    if (win) { const lintel = box(len * 0.34, 0.18, 0.42, [x0 + c * len * 0.5, 0.125 + 6 * 0.25 - 0.05, z0 + s * len * 0.5], [0, -ang, 0]); parts.add(sm, lintel, { color: sc.map((x) => x * 1.05) }); }
  };
  if (v === 0) { wall(-1.4, -1, 0, 2.6, 1.8, true); wall(-1.4, -1, Math.PI / 2, 2.0, 1.2, false); }
  else if (v === 1) {
    // an arch left standing between two piers
    for (const sx of [-1, 1]) parts.add(sm, box(0.5, 1.3, 0.5, [sx * 0.9, 0.65, 0]), { color: dam(sc) });
    const nv = lod === 0 ? 11 : 6; for (let k = 0; k < nv; k++) { const a = (k + 0.5) / nv * Math.PI; parts.add(sm, box(0.24, 0.32, 0.45, [Math.cos(a) * 0.82, 1.3 + Math.sin(a) * 0.82, 0], [0, 0, a - Math.PI / 2]), { color: sc.map((x) => x * (0.92 + K2(k) * 0.15)) }); }
  } else {
    // column stubs of a colonnade, a fallen drum
    for (let i = 0; i < 4; i++) { const hh = 0.4 + R() * 1.3; parts.add(sm, place(new THREE.CylinderGeometry(0.2, 0.22, hh, lod ? 8 : 16), { p: [-1.2 + i * 0.8, hh / 2, 0] }), { color: dam(sc) }); parts.add(sm, box(0.55, 0.12, 0.55, [-1.2 + i * 0.8, 0.06, 0]), { color: sc }); }
    parts.add(sm, place(new THREE.CylinderGeometry(0.2, 0.2, 0.6, lod ? 8 : 16), { p: [0.2, 0.2, 0.8], r: [0, 0.6, Math.PI / 2] }), { color: dam(sc) });
  }
  // fallen blocks round about, half in the grass
  if (lod < 2) for (let i = 0; i < (lod ? 3 : 7); i++) parts.add(sm, box(0.3 + R() * 0.2, 0.22, 0.38, [(R() - 0.5) * 3, 0.06, 0.6 + R() * 0.8], [(R() - 0.5) * 0.4, R() * 3, (R() - 0.5) * 0.3]), { color: aged(sc, 0.35) });
}

// ---------------------------------------------------------------- lamp posts and relics
function lamp(parts, th, lod, R, v, lights) {
  const im = ironMat(th), seg = lod === 0 ? 12 : 6, col = [0.16, 0.16, 0.17];
  const p = new THREE.Group();
  const add = (g, c = col) => parts.add(im, g, { color: c });
  const geos = [];
  // base, fluted column, collar, ladder bar, lantern, cap and finial (1.5 tall)
  geos.push([new THREE.CylinderGeometry(0.1, 0.14, 0.25, seg), [0, 0.125, 0]]);
  geos.push([new THREE.CylinderGeometry(0.04, 0.055, 1.05, seg), [0, 0.75, 0]]);
  geos.push([new THREE.CylinderGeometry(0.07, 0.06, 0.05, seg), [0, 0.3, 0]]);
  geos.push([new THREE.CylinderGeometry(0.06, 0.04, 0.06, seg), [0, 1.27, 0]]);
  if (lod < 2) geos.push([new THREE.BoxGeometry(0.34, 0.025, 0.025), [0, 1.18, 0]]);
  geos.push([new THREE.ConeGeometry(0.16, 0.12, 4), [0, 1.57, 0], [0, Math.PI / 4, 0]]);
  geos.push([new THREE.CylinderGeometry(0.06, 0.08, 0.04, 4), [0, 1.31, 0], [0, Math.PI / 4, 0]]);
  if (lod === 0) geos.push([new THREE.SphereGeometry(0.025, 6, 4), [0, 1.65, 0]]);
  const glass = new THREE.CylinderGeometry(0.12, 0.08, 0.2, 4, 1, true); glass.rotateY(Math.PI / 4); glass.translate(0, 1.42, 0);
  const tilt = v === 1 ? [0.22, 0, 0.12] : v === 2 ? [Math.PI / 2 - 0.08, 0.4, 0] : [0, 0, 0], lift = v === 2 ? [0, 0.12, 0] : [0, 0, 0];
  const M = new THREE.Matrix4().compose(new V(...lift), new THREE.Quaternion().setFromEuler(new THREE.Euler(...tilt)), new V(1, 1, 1));
  for (const [g, at, r] of geos) { place(g, { p: at, r }); g.applyMatrix4(M); add(g); }
  glass.applyMatrix4(M);
  // the glass: warm gaslight at night; the fallen one is broken and dark
  const lit = v !== 2;
  parts.add(lit ? envMat('lampglass', { color: 0x4a3a20, emissive: 0xffb050, emissiveIntensity: 1, roughness: 0.2, side: THREE.DoubleSide }, { glow: true, day: 0.15, night: 3.2, castShadow: false })
    : envMat('lampglass_dead', { color: 0x30302c, roughness: 0.2, side: THREE.DoubleSide }, { castShadow: false }), glass, { color: [1, 1, 1] });
  if (lit) { const lp = new V(0, 1.42, 0).applyMatrix4(M); lights.push({ pos: lp.toArray(), color: 0xffb060, intensity: 2, distance: 4 }); }
  void p;
}
function gearShape(r, teeth, depth) {
  const s = new THREE.Shape(), n = teeth * 4;
  for (let i = 0; i <= n; i++) { const a = i / n * TAU, rr = (i % 4 === 1 || i % 4 === 2) ? r : r - depth; if (i) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  return s;
}
function cog(parts, th, lod, R, v) {
  const m = v === 1 ? ironMat(th) : brassMat(th), r = [0.7, 0.5, 0.9][v], teeth = [16, 12, 20][v];
  const s = gearShape(r, teeth, 0.09); const hub = new THREE.Path(); hub.absarc(0, 0, r * 0.22, 0, TAU, true); s.holes.push(hub);
  // spokes: windows cut between rim and hub
  if (lod < 2) for (let k = 0; k < 5; k++) { const a0 = k / 5 * TAU + 0.15, a1 = a0 + TAU / 5 - 0.3, h = new THREE.Path(); h.absarc(0, 0, r * 0.75, a0, a1, false); h.absarc(0, 0, r * 0.35, a1, a0, true); h.closePath(); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false, curveSegments: lod ? 4 : 8 });
  place(g, { p: [0, r * 0.35, 0], r: [0.25 + R() * 0.2, R() * TAU, 0], order: 'YXZ' });
  // half buried: tarnished brass going green, or rust
  parts.add(m, g, { color: v === 1 ? rusty(0.7) : (p, n) => mixc([0.7, 0.5, 0.22], [0.25, 0.42, 0.32], smooth((0.25 - p.y) * 3) * 0.7 + 0.15) });
}
function pipe(parts, th, lod, R, v) {
  const im = ironMat(th), seg = lod === 0 ? 16 : 8, r = 0.22, L = [2.2, 1.6, 2.8][v];
  // a pipe run coming out of the ground and going back in, flanged and bolted, one joint burst
  const g = new THREE.CylinderGeometry(r, r, L, seg, 1, true); g.rotateZ(Math.PI / 2); g.translate(0, r * 0.25, 0); parts.add(im, g, { color: rusty(0.8) });
  for (const x of [-L / 4, L / 4]) { const f = new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.06, seg); f.rotateZ(Math.PI / 2); f.translate(x, r * 0.25, 0); parts.add(im, f, { color: rusty(0.6) }); if (lod === 0) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; parts.add(im, place(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 5), { p: [x, r * 0.25 + Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15], r: [0, 0, Math.PI / 2] }), { color: IRON }); } }
  if (v !== 1) { const elb = new THREE.TorusGeometry(0.45, r, lod ? 5 : 8, lod ? 5 : 10, Math.PI / 2); elb.translate(-0.45, 0, 0); elb.rotateY(Math.PI); elb.translate(L / 2, r * 0.25, 0); parts.add(im, elb, { color: rusty(0.8) }); }
  const inner = new THREE.CircleGeometry(r * 0.95, seg); inner.rotateY(-Math.PI / 2); inner.translate(-L / 2 + 0.01, r * 0.25, 0); parts.add(envMat('void', { color: 0x050505, roughness: 1 }), inner, { color: [1, 1, 1] });
}
function wheel(parts, th, lod, R, v) {
  const tm = timberMat(th), im = ironMat(th), wc = woodCol(th), r = 0.45, seg = lod === 0 ? 24 : 12, spokes = lod === 2 ? 6 : 12;
  const grp = [];
  const rim = new THREE.TorusGeometry(r, 0.04, 5, seg); grp.push([rim, tm, wc]);
  const tyre = new THREE.TorusGeometry(r + 0.03, 0.018, 4, seg); grp.push([tyre, im, rusty(0.6)]);
  const hub = new THREE.CylinderGeometry(0.07, 0.08, 0.14, 10); hub.rotateX(Math.PI / 2); grp.push([hub, tm, wc]);
  for (let k = 0; k < spokes; k++) { if (v === 2 && (k === 3 || k === 4)) continue; const a = k / spokes * TAU; grp.push([beam([Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.03, 0.03, new V(0, 0, 1)), tm, wc]); }
  // lying on its side, or leant up on its edge, half sunk; v 2 broken (two spokes gone)
  const tilt = v === 0 ? [Math.PI / 2 - 0.1, 0, 0] : [0.35, R() * 3, 0], at = v === 0 ? [0, 0.06, 0] : [0, r * 0.88, 0];
  for (const [g, m, c] of grp) { place(g, { p: at, r: tilt, order: 'YXZ' }); parts.add(m, g, { color: Array.isArray(c) ? aged(c) : c }); }
}
function bones(parts, th, lod, R, v) {
  const bm = boneMat(th), seg = lod === 0 ? 7 : 4, bc = th === 'volcanic' ? [0.55, 0.5, 0.45] : [0.78, 0.74, 0.64];
  const col = (p) => bc.map((c) => c * lerp(0.7, 1, clamp(p.y * 2 + 0.3)));
  // a spine along x, ribs arching up from it (half sunk), a skull at the front: a beast some four tiles long
  const len = [3.2, 2.2, 3.8][v], nRib = lod === 2 ? 4 : [9, 7, 11][v];
  // a carcass lying on its belly: the spine a ridge, the ribs arching out and down from it to the ground, some gone
  const H = (t) => 0.12 + Math.sin(t * Math.PI) * [0.42, 0.32, 0.5][v];
  const spine = []; for (let i = 0; i <= 8; i++) { const t = i / 8; spine.push([(t - 0.5) * len, H(t), Math.sin(t * 4) * 0.06]); }
  parts.add(bm, tube(spine, spine.map((_, i) => 0.05 - i * 0.003), { seg }), { color: col });
  if (lod === 0) for (let i = 1; i < 16; i++) { const t = i / 16; parts.add(bm, place(new THREE.SphereGeometry(0.06, 6, 4), { p: [(t - 0.5) * len, H(t) + 0.04, Math.sin(t * 4) * 0.06], s: [0.6, 1.1, 0.8] }), { color: col }); }
  for (let i = 0; i < nRib; i++) for (const sd of [-1, 1]) {
    if (R() < 0.15) continue;
    const t = 0.22 + i / nRib * 0.56, x = (t - 0.5) * len, y0 = H(t), w = y0 * (0.9 + R() * 0.25), fall = R() < 0.2 ? 0.55 : 1;
    const pts = []; for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI / 2 * 1.08; pts.push([x - k * 0.025, Math.max(0.0, y0 * Math.cos(a) * fall + 0.02), Math.sin(t * 4) * 0.06 + sd * Math.sin(a) * w]); }
    parts.add(bm, tube(pts, [0.03, 0.03, 0.027, 0.024, 0.02, 0.016, 0.012], { seg: lod ? 4 : 5 }), { color: col });
  }
  // the skull: a long cranium with eye sockets and a separate jaw lying askew
  const sx = len / 2 + 0.25;
  const sk = new THREE.SphereGeometry(0.22, seg + 4, seg); { const P = sk.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i); P.setY(i, P.getY(i) * (1 - Math.max(0, x) * 2.2)); P.setZ(i, P.getZ(i) * (1 - Math.max(0, x) * 1.6)); } } sk.scale(1.7, 0.7, 0.85); sk.translate(sx, 0.14, 0.05); parts.add(bm, sk, { color: col });
  for (const sd of [-1, 1]) parts.add(envMat('void', { color: 0x050505, roughness: 1 }), place(new THREE.SphereGeometry(0.045, 6, 4), { p: [sx + 0.05, 0.2, 0.05 + sd * 0.155], s: [1.3, 0.7, 0.45] }), { color: [1, 1, 1] });
  if (lod < 2) { const j = tube([[sx - 0.2, 0.03, 0.25], [sx + 0.1, 0.04, 0.33], [sx + 0.38, 0.03, 0.3]], [0.04, 0.035, 0.02], { seg: 5 }); parts.add(bm, j, { color: col }); }
  // a horn or tusk
  if (v !== 1) { const pts = []; for (let k = 0; k <= 5; k++) { const a = k / 5; pts.push([sx - 0.1 - a * 0.3, 0.25 + a * 0.35, 0.18 + a * 0.15 - a * a * 0.3]); } parts.add(bm, tube(pts, [0.05, 0.045, 0.038, 0.028, 0.017, 0.005], { seg: 5 }), { color: bc.map((c) => c * 0.85) }); }
}

const built = new Map();
export function reset() { built.clear(); }
export function build(K, o = {}) {
  const kind = o.kind || 'fence', lod = o.lod === undefined ? 1 : Math.min(2, o.lod), v = (o.variant || 0) % KINDS[kind].variants, th = o.theme || 'temperate', seed = o.seed === undefined ? 1 : o.seed;
  const key = [kind, lod, v, th, seed, o.span || 0, o.width || 0, o.rise || 0, o.water === undefined ? '' : o.water.toFixed(2), o.sides ? JSON.stringify(o.sides.map((v) => v && v.map((x) => +x.toFixed(2)))) : ''].join('|');
  if (built.has(key)) return built.get(key);
  const R = rng(seed * 4447 + v * 389 + kind.length * 7 + kind.charCodeAt(0)), parts = new Parts(), lights = [];
  RISE = kind.startsWith('bridge') ? o.rise || 0 : 0; BED = BED0 - RISE; WATER = o.water === undefined ? -0.06 - RISE : o.water;
  ({ bridge_wood: bridgeWood, bridge_stone: bridgeStone, bridge_iron: bridgeIron, rail, tunnel, fence, milestone, ruin, lamp, cog, pipe, wheel, bones })[kind](parts, th, lod, R, v, kind === 'lamp' ? lights : o);
  const out = parts.finish();
  out.lights = lights;
  built.set(key, out);
  return out;
}
