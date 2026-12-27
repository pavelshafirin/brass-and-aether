// The Brood Hollow (Verdant Court beast hatchery, size 3): a limestone crag two storeys high at the back with a cave
// in its face, where the Court's beasts are whelped and reared. The crag is real weathered limestone in beds, lichen
// on its tops, moss in the joints and on the ledges, rubble at its foot; an old oak grows from the top, its roots
// gripping and splitting the rock. The cave mouth faces the camera (0.95 wide, 0.9 high: a keeper walks in upright),
// dark but with depth: an earth floor, bedding of bracken and straw just inside, gnawed bones, and at times a pup at
// the lip or a glint of eyes further in. Water seeps down a seam to the right of the mouth, staining the rock to a
// small pool with ferns. Six whelping scrapes lie in the lee of a low ledge to the right: the six brood charges, a pup
// curled in each scrape that holds one (variant bits c1..c6, until the engine's per-instance count arrives). The
// keeper's lean-to of poles, hide and bark leans on the rock to the left of the mouth, a hide frame beside it and a
// hearth before it; a trodden path runs from the mouth to the front edge. The owner's colour: dyed hides hung across
// the mouth (a valance and two tied-back curtains), a banner on a withy pole by the path, the hide painted on the
// frame, a paw and claw mark painted on the rock by the mouth, the lean-to's cords.
//
// Clips: idle (pups breathe, a pup comes to the lip and goes back, eyes glint deep in the cave), work (the hearth
// flares, the pups stir), build (phase = progress: 0-50% the shared growth cocoon; then the crag heaves up out of the
// ground, the roots creep, the oak grows, the lean-to, frame and hearth go up, the scrapes are dug).
// Damage (0 whole .. 1 destroyed): 20% the frame's hides tear, stones fall; 35% the lean-to has burnt down and is
// still burning, half the oak's crown is gone and a bough lies broken, dust from the cracked rock; 60% the lintel
// slab has fallen across the mouth, the oak leans, the frame is down; 85% the oak is a broken snag with its top
// lying over the crag, the right flank collapsed into rubble, the scrapes empty, embers and heavy smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'hollow', name: 'Brood Hollow', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.4, height: 3.4,
  clips: {
    idle: { dur: 10, loop: true, fps: 8 },
    work: { dur: 3, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  drivers: [{ bone: 'tree', channel: 'damage', axis: [0, 0, 1], rate: 0.32 }],
  variants: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
const MX = 0.05, MW = 0.46, MH = 0.9, MZ = 0.12;                // the mouth: centre x, half width, height, the face's z
const TB = [-0.38, 1.6, -0.86];                                   // the oak's foot on the crag's top
const SCR = [[0.62, 0.62], [0.86, 0.56], [1.1, 0.66], [0.56, 0.9], [0.82, 0.86], [1.06, 0.96]];  // the six scrapes
const LT = [-0.82, 0.55];                                          // the lean-to: centre x, the rock's z behind it
const HEARTH = [-0.14, 0, 1.12];
const FR = [-0.62, 0, 1.0];                                        // the hide frame's foot, leaning back to face the sky
// how far into the cave a point is (0 outside, 1 deep), for darkening the rock round the mouth
const caveK = (x, y, z) => { const dx = (x - MX) / (MW + 0.05), dy = y / (MH + 0.05); if (dy > 1 || Math.abs(dx) > 1) return 0; const inside = 1 - dx * dx - Math.max(0, dy) ** 2 * 0.6; return clamp(inside * 1.6) * smooth((MZ + 0.05 - z) / 0.35); };
// the seep to the right of the mouth (0..1)
const seep = (x, y, z) => Math.exp(-Math.pow((x - 0.6 - 0.04 * Math.sin(y * 7)) / 0.08, 2)) * smooth((z + 0.3) / 0.3) * smooth((1.25 - y) / 0.2);

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(71), n3 = C.noise3(73);
  // ---- bones
  K.bone('ground');
  K.bone('crag');
  K.bone('cave', { parent: 'crag', pos: [MX, 0, MZ - 0.25] });
  K.bone('peek', { parent: 'cave', pos: [-0.05, 0, 0.12] });
  K.bone('eyes', { parent: 'cave', pos: [0.08, 0.2, -0.32] });
  K.bone('dam', { parent: 'cave', pos: [-0.16, 0.03, -0.3], rot: [0, 0.5, 0], scale: [1.9, 1.9, 1.9] });
  K.bone('roots', { parent: 'crag' });
  K.bone('tree', { parent: 'crag', pos: TB });
  K.bone('crown', { parent: 'tree' });
  K.bone('leanto', { pos: [LT[0], 0, LT[1]] });
  K.bone('frame', { pos: FR, rot: [0, -PI / 2 + 0.12, 0] });
  K.bone('frameT', { parent: 'frame', rot: [0, 0, 0.72] });
  K.bone('hearth', { pos: HEARTH });
  K.bone('scrapes');
  for (let i = 0; i < 6; i++) K.bone('pup' + i, { parent: 'scrapes', pos: [SCR[i][0], 0.02, SCR[i][1]], rot: [0, C.hash(i, 3) * TAU, 0] });
  const growth = C.growthCocoon(K, { w: 2.0, d: 1.8, h: 1.0, roots: L(10, 6, 0), seed: 75, lod: Math.min(2, lod + 1) }).growth;

  // ---- the crag: limestone blocks in beds, darkened into the cave, stained by the seep
  const crag = [];
  const shade = (x, y, z) => Math.max(seep(x, y, z) * 0.9, 0);
  const rock = (o) => { const r = C.limestone(K, Object.assign({ bone: 'crag', lod, stain: shade, beds: 0.16 }, o)); crag.push(r.geo); return r; };
  // (the cave darkens whatever rock lies inside its mouth: paint over the stain)
  const dk = C.col(K, 0x17130f);
  const caveDark = (g) => { const P = g.attributes.position, Cc = g.attributes.color; for (let i = 0; i < P.count; i++) { const k = caveK(P.getX(i), P.getY(i), P.getZ(i)); if (k > 0) { const c = new T.Color(Cc.getX(i), Cc.getY(i), Cc.getZ(i)).lerp(dk, k * 0.92); Cc.setXYZ(i, c.r, c.g, c.b); } } };
  const D3 = [3, 2, 1], D2 = [2, 1, 1];
  rock({ pos: [-0.12, 0.88, -0.88], size: [0.98, 0.95, 0.44], box: 3, top: 0.82, cuts: 5, seed: 1, detail: D3 });              // the back wall, two storeys
  rock({ pos: [0.78, 0.62, -0.78], size: [0.52, 0.66, 0.5], box: 3, top: 0.85, cuts: 5, seed: 2, detail: D3, unless: 'd85' });  // back right
  rock({ pos: [-0.9, 0.48, -0.2], size: [0.47, 0.52, 0.62], box: 2.6, top: 0.8, cuts: 6, seed: 3, detail: D3 });               // left of the mouth
  rock({ pos: [0.9, 0.4, -0.12], size: [0.44, 0.44, 0.52], box: 2.6, top: 0.8, cuts: 6, seed: 4, detail: D3, unless: 'd85' });  // right of the mouth
  rock({ pos: [MX, MH + 0.18, -0.3], size: [0.78, 0.19, 0.5], box: 3.5, top: 0.7, cuts: 4, beds: 0.1, seed: 5, detail: D3, unless: 'd60' });  // the lintel bed
  rock({ pos: [0.3, 1.32, -0.62], size: [0.62, 0.26, 0.42], box: 3, top: 0.7, cuts: 4, seed: 6, detail: D2 });                  // the middle tier
  rock({ pos: [-0.78, 0.14, 0.48], size: [0.32, 0.16, 0.26], box: 2.4, cuts: 5, seed: 7, detail: D2 });                         // a step at the lean-to
  rock({ pos: [1.0, 0.15, 0.32], size: [0.34, 0.16, 0.2], box: 2.4, cuts: 5, seed: 8, detail: D2 });                            // the ledge behind the scrapes
  // rubble at the foot, fallen from the faces
  const rub = [[-0.35, 0.3, 0.08], [0.5, 0.36, 0.07], [-1.25, 0.2, 0.09], [1.3, -0.2, 0.08], [1.25, 0.45, 0.06], [-0.55, -1.2, 0.08], [0.6, -1.25, 0.09], [-1.3, -0.65, 0.1], [0.42, 0.18, 0.05], [-0.45, 0.42, 0.05]];
  rub.slice(0, L(10, 6, 0)).forEach(([x, z, s], i) => rock({ pos: [x, s * 0.5, z], size: [s * 1.3, s, s * 1.1], rot: [0, i, 0.2], box: 2, cuts: 4, beds: 0, seed: 20 + i, detail: [1, 0, 0], moss: 0.3 }));
  for (const g of crag) caveDark(g);
  // the fallen lintel (60%): broken in two across the mouth, half blocking it
  rock({ pos: [MX - 0.25, 0.2, MZ + 0.05], size: [0.4, 0.17, 0.36], rot: [0.1, 0.3, 0.35], box: 3, cuts: 4, beds: 0.1, seed: 9, detail: D2, bit: 'd60' });
  rock({ pos: [MX + 0.32, 0.16, MZ + 0.14], size: [0.34, 0.15, 0.3], rot: [-0.2, -0.4, -0.25], box: 3, cuts: 4, beds: 0.1, seed: 10, detail: D2, bit: 'd60' });
  // the collapsed right flank (85%): a heap of broken beds where the two right blocks stood
  for (let i = 0; i < L(9, 6, 2); i++) { const a = C.hash(i, 9), b = C.hash(i, 10), s = 0.14 + C.hash(i, 11) * 0.14; rock({ pos: [0.55 + a * 0.6, s * 0.6 + (1 - Math.abs(a - 0.5) * 2) * 0.25 * b, -0.85 + b * 1.0], size: [s * 1.4, s * 0.8, s * 1.1], rot: [a, b * 3, 0.3], box: 2.5, cuts: 4, beds: 0, seed: 40 + i, detail: [1, 0, 0], moss: 0.2, bit: 'd85' }); }
  // surface queries on the crag (for moss, ferns, roots and paint): the highest rock at (x, z), the front-most at (x, y)
  const V = []; for (const g of crag) { const P = g.attributes.position; for (let i = 0; i < P.count; i += 1) V.push(P.getX(i), P.getY(i), P.getZ(i)); }
  const topY = (x, z, r = 0.09) => { let y = 0; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i] - x) < r && Math.abs(V[i + 2] - z) < r) y = Math.max(y, V[i + 1]); return y; };
  const frontZ = (x, y, r = 0.09) => { let z = -9; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i] - x) < r && Math.abs(V[i + 1] - y) < r) z = Math.max(z, V[i + 2]); return z; };
  const backZ = (x, y, r = 0.09) => { let z = 9; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i] - x) < r && Math.abs(V[i + 1] - y) < r) z = Math.min(z, V[i + 2]); return z; };
  const leftX = (y, z, r = 0.09) => { let x = 9; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i + 1] - y) < r && Math.abs(V[i + 2] - z) < r) x = Math.min(x, V[i]); return x; };
  // the crack the oak's roots have opened between the middle tier and the back right block (wider and dusty at 35%)
  {
    const pts = []; for (let k = 0; k <= 5; k++) { const y = lerp(1.45, 0.55, k / 5), x = 0.58 + Math.sin(k * 1.7) * 0.04; pts.push([x, y, frontZ(x, y, 0.07) + 0.006]); }
    K.mesh(C.strip(K, pts, 0.022, { side: [1, 0, 0], steps: 6 }), M.earth(), { bone: 'crag', color: C.col(K, 0x14110d), label: 'crack' });
  }
  // the seep: moss thick along it, a pool at its foot ringed by wet stones, ferns
  if (lod < 0) for (let k = 0; k < L(5, 3); k++) { const y = lerp(1.05, 0.15, k / (L(5, 3) - 1)), x = 0.6 + 0.04 * Math.sin(y * 7); C.mossCushion(K, { bone: 'crag', pos: [x, y - 0.03, frontZ(x, y) - 0.04], rot: [PI / 2 - 0.3, 0, 0], r: 0.09 + k * 0.012, seed: 80 + k, lod }); }
  {
    const pg = new T.CircleGeometry(0.2, L(16, 10, 6)).rotateX(-PI / 2); pg.scale(1.3, 1, 0.8);
    K.mesh(pg, K.M.custom({ name: 'hollow.water', color: 0x2c3a38, rough: 0.08, metal: 0.2 }), { bone: 'crag', pos: [0.62, 0.012, 0.42], label: 'pool' });
    for (let k = 0; k < L(7, 5, 0); k++) { const a = k / 7 * TAU; C.fieldstone(K, { bone: 'crag', pos: [0.62 + Math.cos(a) * 0.26, 0, 0.42 + Math.sin(a) * 0.17], size: [0.05, 0.03, 0.04], moss: 0.7, lichen: 0, seed: 90 + k, lod: lod + 1 }); }
  }
  // moss on the ledges and tops, ferns at the foot and in the joints, shelf fungi on the shaded left
  if (lod < 2) for (const [x, z, r] of [[-0.85, 0.15, 0.2], [-0.6, -0.55, 0.22], [0.3, -0.45, 0.2], [0.95, -0.35, 0.18], [-0.1, -0.5, 0.16], [0.1, -0.15, 0.18]].slice(0, L(6, 2))) C.mossCushion(K, { bone: 'crag', pos: [x, topY(x, z) - 0.04, z], r, seed: 100 + (x * 10 | 0), lod });
  if (lod < 2) for (const [x, z, l] of [[0.42, 0.5, 0.3], [0.84, 0.38, 0.26], [0.75, 0.2, 0.22], [-1.12, 0.3, 0.26], [-0.45, 0.32, 0.22], [1.18, 0.05, 0.2], [-1.1, -1.0, 0.26]].slice(0, L(7, 4))) C.fern(K, { bone: 'crag', pos: [x, 0, z], rot: [0, x * 3, 0], fronds: L(7, 5), length: l, seed: 110 + (x * 10 | 0), lod });
  if (lod < 1) C.bracketFungus(K, { bone: 'crag', pos: [-1.3, 0.45, -0.3], rot: [0, -PI / 2, 0], count: 3, size: 0.06, seed: 120, lod });

  // ---- the oak: a trunk from the crag's top leaning out over it, boughs, a crown in several masses; roots that grip
  // the rock and run down its faces into the soil (one into the crack it has opened)
  {
    C.barkLimb(K, { bone: 'tree', path: [[0, -0.04, 0], [0.04, 0.45, 0.06], [0.16, 0.9, 0.18], [0.3, 1.25, 0.26]], r: [0.2, 0.12], species: 'oak', knots: L(3, 2, 0), burls: L(2, 1, 0), moss: 0.45, lichen: 0.3, seed: 130, lod, unless: 'd85' });
    C.barkLimb(K, { bone: 'tree', path: [[0, -0.04, 0], [0.04, 0.45, 0.06], [0.1, 0.72, 0.12]], r: [0.2, 0.15], species: 'oak', knots: 1, burls: 0, moss: 0.45, stub: true, seed: 131, lod, bit: 'd85' });
    const boughs = [[[0.16, 0.9, 0.18], [-0.15, 1.25, 0.25], [-0.4, 1.45, 0.3]], [[0.22, 1.05, 0.22], [0.55, 1.3, 0.25], [0.85, 1.42, 0.35]], [[0.3, 1.2, 0.26], [0.35, 1.6, 0.45], [0.2, 1.85, 0.6]], [[0.1, 0.75, 0.14], [-0.2, 0.95, 0.45], [-0.45, 1.1, 0.7]]];
    boughs.slice(0, L(4, 4, 2)).forEach((p, i) => C.barkLimb(K, { bone: 'crown', path: p, r: [0.07, 0.03], species: 'oak', knots: 1, burls: 0, moss: 0.2, seed: 140 + i, lod, unless: i === 0 || i === 3 ? 'd35' : 'd85' }));
    // the crown: four masses round the bough ends, leaves biased to their outer shells
    const masses = [[-0.35, 1.55, 0.3, 0.45], [0.8, 1.5, 0.35, 0.46], [0.22, 1.95, 0.55, 0.55], [-0.25, 1.25, 0.8, 0.4], [0.2, 1.7, 0.2, 0.55]];
    const items = (keep) => { const out = []; masses.forEach(([cx, cy, cz, r], m) => { if (!keep(m)) return; const n = Math.round(r * r * 260); for (let i = 0; i < n; i++) { const u = C.hash(i, m * 7 + 1) * 2 - 1, a = C.hash(i, m * 7 + 2) * TAU, s = Math.sqrt(1 - u * u), k = Math.pow(C.hash(i, m * 7 + 3), 0.3); out.push({ p: [cx + Math.cos(a) * s * r * k, cy + u * r * 0.62 * k, cz + Math.sin(a) * s * r * k * 0.85], s: 0.42 + C.hash(i, m * 7 + 4) * 0.2 }); } }); return out; };
    C.leafCards(K, { bone: 'crown', items: items(() => true), species: 'broad', center: [0.1, 1.6, 0.3], radius: 1.1, seed: 150, lod, unless: 'd35' });
    // (35%: the left masses gone, what is left of the crown browning)
    C.leafCards(K, { bone: 'crown', items: items((m) => m === 1 || m === 2 || m === 4), species: 'broad', center: [0.4, 1.7, 0.3], radius: 0.9, damage: 0.55, seed: 151, lod, bit: 'd35', unless: 'd85' });
    // the broken bough (35%) on the ground at the left; the oak's top lying over the crag (85%)
    C.brokenBough(K, { bone: 'ground', pos: [-0.75, 0, -1.05], rot: [0, 0.15, 0], length: 0.8, r: 0.06, species: 'oak', leaves: L(10, 5, 0), seed: 160, lod, bit: 'd35' });
    C.brokenBough(K, { bone: 'crag', pos: [0.05, 1.62, -0.6], rot: [0, -0.9, -0.15], length: 1.15, r: 0.12, species: 'oak', leaves: L(14, 6, 0), seed: 161, lod, bit: 'd85' });
    // roots
    const rootPaths = [
      [[0, 0.05, 0.1], [-0.2, -0.05, 0.36], [-0.38, -0.5, 0.66], [-0.45, -0.75, 0.98], [-0.42, -1.1, 1.18], [-0.35, -1.55, 1.3]],
      [[-0.1, 0.05, -0.05], [-0.55, -0.2, 0.0], [-0.85, -0.85, 0.2], [-0.95, -1.55, 0.35]],
      [[0.05, 0.05, -0.12], [0.1, -0.3, -0.4], [0.2, -1.1, -0.47], [0.3, -1.58, -0.44]],
      [[0.1, 0.05, 0.05], [0.5, -0.02, 0.15], [0.85, -0.2, 0.3], [0.98, -0.45, 0.42]],
      [[0.08, 0.02, 0.12], [0.35, -0.1, 0.35], [0.55, -0.45, 0.62]],
    ];
    rootPaths.slice(0, L(5, 3, 1)).forEach((p, i) => {
      // pressed onto the rock: each point lifted to the surface where the rock is higher, or kept off a face
      const q = p.map(([x, y, z]) => { const wx = TB[0] + x, wz = TB[2] + z, wy = TB[1] + y, ty = topY(wx, wz, 0.07); return [x, (wy < ty + 0.03 && wy > ty - 0.25 ? ty + 0.025 : wy) - TB[1], z]; });
      C.barkLimb(K, { bone: 'tree', path: q, r: [i < 3 ? 0.075 : 0.05, 0.022], species: 'oak', knots: 0, burls: 0, moss: 0.55, lichen: 0.3, seed: 170 + i, lod: lod ? 2 : 0 });
    });
  }

  // ---- the little wood round the crag: a hazel stool at the back left, a holly at the back right, bramble at the foot,
  // ivy down the rock face beside the mouth, leaf litter drifted in the lee of the rocks
  {
    K.bone('wood');
    // hazel: a stool of straight grey-brown stems fanning up, a loose crown of round leaves
    const hz = [-0.86, 0, -0.98], hl = [];
    for (let i = 0; i < L(4, 3, 1); i++) { const a = i / 4 * TAU + 0.3, t = [hz[0] + Math.cos(a) * 0.2, 1.25 + C.hash(i, 1) * 0.35, hz[2] + Math.sin(a) * 0.2];
      C.barkLimb(K, { bone: 'wood', path: [[hz[0] + Math.cos(a) * 0.05, 0, hz[2] + Math.sin(a) * 0.05], [lerp(hz[0], t[0], 0.4), t[1] * 0.45, lerp(hz[2], t[2], 0.4)], t], r: [0.035, 0.015], species: 'birch', knots: 0, burls: 0, moss: 0.2, lichen: 0.5, seed: 300 + i, lod: Math.min(2, lod + 1) });
      hl.push([t[0], t[1] - 0.15, t[2]]); }
    { const items = []; hl.forEach(([x, y, z], m) => { for (let i = 0; i < 34; i++) { const u = C.hash(i, m + 20) * 2 - 1, a = C.hash(i, m + 40) * TAU, r = 0.22 * Math.pow(C.hash(i, m + 60), 0.4); items.push({ p: [x + Math.cos(a) * r, y + u * 0.25, z + Math.sin(a) * r * 0.8], s: 0.3, c: [0x7a9a48, 0x6a8a40, 0x88a450][i % 3] }); } });
      C.leafCards(K, { bone: 'wood', items, species: 'broad', center: [hz[0], 1.2, hz[2]], radius: 0.6, seed: 310, lod }); }
    // holly: a dark conical evergreen, a little bent from the rock
    const ho = [0.92, 0, -1.0];
    C.barkLimb(K, { bone: 'wood', path: [[ho[0], 0, ho[2]], [ho[0] - 0.03, 0.6, ho[2] + 0.02], [ho[0] - 0.08, 1.3, ho[2] + 0.06]], r: [0.06, 0.025], species: 'birch', knots: 1, burls: 0, moss: 0.3, lichen: 0.4, seed: 320, lod: Math.min(2, lod + 1) });
    { const items = []; for (let i = 0; i < 95; i++) { const t = C.hash(i, 3), a = C.hash(i, 4) * TAU, r = (1 - t) * 0.42 * Math.pow(C.hash(i, 5), 0.3) + 0.04; items.push({ p: [ho[0] - 0.05 + Math.cos(a) * r, 0.25 + t * 1.15, ho[2] + Math.sin(a) * r * 0.8], s: 0.28, c: [0x2e4a26, 0x3a5a2c, 0x26401e][i % 3] }); }
      C.leafCards(K, { bone: 'wood', items, species: 'broad', center: [ho[0], 0.8, ho[2]], radius: 0.6, seed: 321, lod }); }
    // bramble: arching canes at the foot, sparse dark leaves
    if (lod < 1) { const BB = new C.Batch(K), cane = C.col(K, 0x5a3a34), bl = [];
      for (const [cx, cz, n] of [[1.1, 0.3, 4], [-1.05, -0.6, 4], [-0.15, -1.1, 3], [0.6, -1.08, 3]]) for (let i = 0; i < L(n, 2); i++) { const a = C.hash(i, cx * 10 | 0) * TAU, l = 0.35 + C.hash(i, 7) * 0.25, e = [clamp(cx + Math.cos(a) * l, -1.3, 1.3), 0.02, clamp(cz + Math.sin(a) * l * 0.6, -1.3, 1.3)];
        BB.add(C.sweep(K, [[cx, 0, cz], [lerp(cx, e[0], 0.4), 0.32 + C.hash(i, 8) * 0.12, lerp(cz, e[2], 0.4)], e], 0.008, { seg: 3, steps: L(6, 4) }), M.bark('oak'), { color: cane });
        for (let k = 1; k < 4; k++) bl.push({ p: [lerp(cx, e[0], k / 4), 0.12 + Math.sin(k / 4 * PI) * 0.28, lerp(cz, e[2], k / 4)], s: 0.16, c: [0x3a5228, 0x46602e][k % 2] }); }
      BB.flush({ bone: 'wood', label: 'bramble' });
      C.leafCards(K, { bone: 'wood', items: bl, species: 'broad', center: [0, 0.2, 0], radius: 1.4, seed: 330, lod }); }
    // ivy: trails down the rock face left of the mouth and over the left mass, small dark leaves close to the stone
    { const items = [];
      for (const [x0, y0, x1, n] of [[-0.62, 1.55, -0.68, 22], [-1.05, 1.0, -1.18, 16], [-0.3, 1.62, -0.42, 14]]) for (let i = 0; i < n; i++) { const t = i / (n - 1), x = lerp(x0, x1, t) + Math.sin(t * 9) * 0.04, y = lerp(y0, 0.1, t); const fz = frontZ(x, y, 0.1); if (fz < -5) continue; items.push({ p: [x, y, fz + 0.03], s: 0.14, c: [0x2e4a24, 0x3a5a2a, 0x445e2e][i % 3] }); }
      C.leafCards(K, { bone: 'crag', items, species: 'broad', center: [-0.7, 0.8, 0.3], radius: 0.9, seed: 340, lod, unless: 'd85' }); }
    // ivy down the back and the left flank too (the wood has the whole crag, not only its face)
    { const items = [];
      for (const [x0, x1, y0, n] of [[-0.75, -0.7, 1.7, 18], [-0.2, -0.3, 1.75, 18], [0.35, 0.45, 1.45, 14], [0.85, 0.9, 1.2, 10]]) for (let i = 0; i < L(n, n * 0.45 | 0); i++) { const t = i / (n - 1), x = lerp(x0, x1, t) + Math.sin(t * 8 + x0) * 0.05, y = lerp(y0, 0.08, t); const bz = backZ(x, y, 0.1); if (bz > 5) continue; items.push({ p: [x, y, bz - 0.03], s: 0.15, c: [0x2e4a24, 0x3a5a2a, 0x445e2e][i % 3] }); }
      for (const [z0, z1, y0, n] of [[-0.55, -0.6, 1.1, 14], [0.05, 0.0, 0.95, 12]]) for (let i = 0; i < L(n, n * 0.45 | 0); i++) { const t = i / (n - 1), z = lerp(z0, z1, t) + Math.sin(t * 7) * 0.05, y = lerp(y0, 0.08, t); const lx = leftX(y, z, 0.1); if (lx > 5) continue; items.push({ p: [Math.max(lx - 0.02, -1.3), y, z], s: 0.13, c: [0x2e4a24, 0x3a5a2a, 0x445e2e][i % 3] }); }
      if (lod < 2) C.leafCards(K, { bone: 'crag', items, species: 'broad', center: [0, 0.9, -0.6], radius: 1.2, seed: 341, lod, unless: 'd85' }); }
    // a young birch on the crag's left shoulder, and holly and fern on the ledges: the wood grows on the rock as well
    // as round it, so from behind and from the left the crag is green to the top
    { const bf = [-0.95, topY(-0.95, -0.5, 0.12) - 0.03, -0.5];
      if (lod < 2) C.barkLimb(K, { bone: 'wood', path: [bf, [bf[0] - 0.05, bf[1] + 0.45, bf[2] - 0.03], [bf[0] - 0.02, bf[1] + 0.95, bf[2] + 0.02], [bf[0] - 0.08, bf[1] + 1.35, bf[2]]], r: [0.045, 0.012], species: 'birch', knots: 1, burls: 0, moss: 0.2, lichen: 0.3, seed: 360, lod: Math.min(2, lod + 1), unless: 'd85' });
      const items = []; for (let i = 0; i < L(64, 44, 30); i++) { const t = C.hash(i, 31), a = C.hash(i, 32) * TAU, r = (0.3 - t * 0.18) * Math.pow(C.hash(i, 33), 0.4); items.push({ p: [bf[0] - 0.05 + Math.cos(a) * r, bf[1] + 0.6 + t * 0.85, bf[2] + Math.sin(a) * r * 0.8], s: 0.2, c: [0x8aa850, 0x7a9a44, 0x98b05a][i % 3] }); }
      C.leafCards(K, { bone: 'wood', items, species: 'broad', center: [bf[0], bf[1] + 1, bf[2]], radius: 0.5, seed: 361, lod, unless: 'd85' }); }
    { const items = []; for (const [x, z, r, n] of [[0.82, -0.8, 0.26, 60], [-0.15, -1.05, 0.22, 40], [-1.0, 0.05, 0.18, 30]]) { const y0 = topY(x, z, 0.12); for (let i = 0; i < n; i++) { const t = C.hash(i, x * 10 + 50 | 0), a = C.hash(i, 34) * TAU, rr = (1 - t * 0.6) * r * Math.pow(C.hash(i, 35), 0.4); items.push({ p: [x + Math.cos(a) * rr, y0 + 0.05 + t * r * 1.6, z + Math.sin(a) * rr * 0.8], s: 0.2, c: [0x2e4a26, 0x3a5a2c, 0x26401e][i % 3] }); } }
      if (lod < 2) C.leafCards(K, { bone: 'wood', items: items.filter((_, i) => lod === 0 || i % 2 === 0), species: 'broad', center: [0, 1.2, -0.6], radius: 1.1, seed: 362, lod, unless: 'd85' }); }
    if (lod < 2) for (const [x, z] of [[-0.55, -0.95], [0.45, -0.95], [-0.85, -0.2]]) C.fern(K, { bone: 'wood', pos: [x, topY(x, z, 0.1) - 0.02, z], rot: [0, x * 4, 0], fronds: L(7, 5), length: 0.3, seed: 370 + (x * 10 | 0), lod });
    // leaf litter drifted against the rocks and the lean-to
    C.litter(K, { bone: 'wood', pos: [0, 0, -0.15], r: 1.1, count: L(22, 12, 3), seed: 350, lod });
  }
  // ---- the cave: an earth floor going dark inward, a back wall of dark rock, bedding, gnawed bones, a pup, eyes
  {
    const fl = new T.CircleGeometry(0.5, L(18, 10, 6)).rotateX(-PI / 2); fl.scale(1, 1, 1.1);
    const earth = C.col(K, C.CPAL.earth), cdk = C.col(K, 0x0e0b09);
    fl.scale(1.15, 1, 1.15); C.paintVC(K, fl, (x, y, z) => C.mixc(earth, cdk, Math.max(smooth((0.15 - z) / 0.5), smooth((Math.hypot(x, z) - 0.25) / 0.35))));
    K.mesh(fl, M.earth(), { bone: 'cave', pos: [0, 0.012, -0.05], label: 'cave floor' });
    // the inner shell: dark rock seen through the mouth (faces inward)
    const sh = new T.SphereGeometry(1, L(14, 9, 6), L(8, 6, 4), 0, TAU, 0, PI * 0.5); sh.scale(MW + 0.04, MH * 1.0, 0.55); sh.index && (() => { const I = sh.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 2]; I[i + 2] = t; } })();
    C.paintVC(K, sh, (x, y, z) => C.mixc(C.col(K, 0x2a2520), cdk, smooth((0.25 - z) / 0.6)));
    K.mesh(sh, M.rock(1), { bone: 'cave', pos: [0, 0.02, -0.12], label: 'cave' });
    if (lod < 2) {
      // bedding: a low heap of bracken and straw with a hollow pressed in it
      const bd = new T.SphereGeometry(0.2, L(12, 8), L(6, 4), 0, TAU, 0, PI / 2); bd.scale(1.3, 0.28, 1);
      { const P = bd.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), d = Math.hypot(x / 0.26, z / 0.2); P.setY(i, P.getY(i) * (0.5 + 0.5 * smooth((d - 0.2) / 0.5)) + (C.n3 ? 0 : 0)); } }
      C.paintVC(K, bd, (x, y, z) => C.mixc(C.col(K, C.CPAL.straw), C.col(K, C.CPAL.deadLeaf2), C.hash((x * 90 | 0) + 50, (z * 90 | 0) + 50)));
      bd.scale(1.5, 1, 1.4); K.mesh(bd, M.thatch(), { bone: 'cave', pos: [-0.14, 0.01, -0.22], label: 'bedding' });
      // gnawed bones: long bones and a rib or two
      const BB = new C.Batch(K);
      for (let i = 0; i < L(6, 3); i++) { const a = C.hash(i, 21) * PI, l = 0.12 + C.hash(i, 22) * 0.08, x = 0.15 + C.hash(i, 23) * 0.2, z = 0.12 + C.hash(i, 24) * 0.12; BB.add(longBone(K, l, 0.012, lod), M.bone(), { pos: [x, 0.02, z], rot: [0, a, PI / 2], color: C.col(K, C.CPAL.bone) }); }
      BB.flush({ bone: 'cave', label: 'bones' });
    }
    // the inner chamber: a rock wall further in, on the right, catching a little of the light from the mouth, and the
    // passage turning away behind it into the dark
    if (lod < 2) { const r = C.limestone(K, { bone: 'cave', pos: [0.24, 0.3, -0.42], size: [0.24, 0.3, 0.16], rot: [0, -0.5, 0], box: 2.6, cuts: 4, beds: 0.12, seed: 31, detail: [2, 1, 0], moss: 0, lichen: 0, lod });
      const P = r.geo.attributes.position, Cc = r.geo.attributes.color, lit = C.col(K, 0x6a5e50); for (let i = 0; i < P.count; i++) { const c = new T.Color(Cc.getX(i), Cc.getY(i), Cc.getZ(i)).multiplyScalar(0.35).lerp(lit, smooth((P.getZ(i) + 0.3) / 0.3) * smooth((0.38 - P.getX(i)) / 0.3) * 0.9); Cc.setXYZ(i, c.r, c.g, c.b); } }
    // the dam asleep on the bedding, a dark long shape with a pale ruff
    if (lod < 1) pup(K, 'dam', lod, 0x4a3c30);
    // the pup at the lip (comes and goes over the idle) and the glint of eyes deep in (a moment now and then)
    pup(K, 'peek', lod, 0x7a6450);
    const eyeM = K.M.custom({ name: 'hollow.eyes', color: 0x111111, emissive: 0xffe0a0, glow: 0.5, night: 1.4 });
    for (const s of [-1, 1]) K.mesh(new T.SphereGeometry(0.012, 5, 4), eyeM, { bone: 'eyes', pos: [s * 0.03, 0, 0], label: 'eyes', unless: 'd60' });
    // the keeper's lamp, dim and warm inside the mouth
    K.light({ bone: 'cave', pos: [0.1, 0.3, -0.2], color: 0xffb060, size: 0.35, day: 0.0, night: 0.45, flicker: 0.2, built: [1, 1], unless: 'd60' });
  }

  // ---- the painted mark on the rock left of the mouth: a paw and three claw strokes in the owner's colour
  {
    const x = MX - 0.05, y = MH + 0.17, z = frontZ(x, y, 0.1) + 0.02;
    // (painted as flat shapes laid on the stone: a pad, four toes, three claw strokes)
    const MB = new C.Batch(K), S = 0.44, sh = (g, u, v) => MB.add(g, K.M.paint(), { pos: [(u - 0.5) * S, (0.5 - v) * S, 0] });
    sh(new T.CircleGeometry(1, L(14, 8, 6)).scale(S * 0.15, S * 0.12, 1), 0.5, 0.62);
    for (const [dx, dy] of [[-0.16, -0.06], [-0.06, -0.14], [0.06, -0.14], [0.16, -0.06]]) sh(new T.CircleGeometry(S * 0.05, L(9, 5, 4)), 0.5 + dx, 0.42 + dy);
    for (let k = 0; k < 3; k++) sh(new T.PlaneGeometry(S * 0.04, S * 0.17).rotateZ(-0.35), 0.33 + k * 0.2, 0.875);
    MB.flush({ bone: 'crag', m: new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(-0.35, 0, 0)), new T.Vector3(1, 1, 1)), label: 'mark', unless: 'd60' });
  }

  // ---- the mouth hung with dyed hides in the owner's colour: a pole on two pegs across the top of the opening, a
  // valance with a scalloped foot along it and a curtain each side drawn back and tied, the opening left clear for the
  // keepers and the beasts (the big shape of the owner's colour the camera finds on the crag's face; the pole has
  // burnt through by 35%)
  {
    const dyeM = M.dye('hide', [2, 2]), x0 = MX - MW - 0.05, x1 = MX + MW + 0.05, y0 = MH + 0.04, zf = (x) => Math.max(MZ, frontZ(x, y0 - 0.05, 0.12)) + 0.05;
    const PB = new C.Batch(K);
    PB.add(C.sweep(K, [[x0 - 0.05, y0 + 0.02, zf(x0)], [MX, y0 + 0.01, zf(MX) + 0.02], [x1 + 0.05, y0 + 0.02, zf(x1)]], 0.017, { seg: L(6, 4, 3), steps: 2 }), M.wood(), { color: C.col(K, 0x7a6448) });
    if (lod < 2) for (const x of [x0 - 0.02, x1 + 0.02]) PB.add(new T.CylinderGeometry(0.014, 0.01, 0.12, 5).rotateX(PI / 2), M.wood(), { pos: [x, y0 + 0.02, zf(x) - 0.04], color: C.col(K, 0x5a4836) });
    PB.flush({ bone: 'crag', label: 'curtain pole', unless: 'd35' });
    // a hanging hide as a grid: rows from the pole down, each row's left and right edge given by edge(v), folds in z
    const hang = (nu, nv, edge, foot, seed) => { const pos = [], uv = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, [xa, xb, y] = edge(v), x = lerp(xa, xb, u), fold = Math.sin(u * PI * (2 + nu / 3) + seed) * 0.018 * (0.4 + v);
        pos.push(x, y + (j === nv ? foot(u) : 0), zf(x) + fold); uv.push(u, 1 - v); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      C.paintVC(K, g, (x, y) => C.col(K, 0xffffff).multiplyScalar(0.82 + 0.25 * smooth((y - 0.2) / 0.7)));
      return g; };
    const HB = new C.Batch(K);
    // the valance: the full width, its foot cut in scallops
    HB.add(hang(L(12, 8, 4), 1, (v) => [x0, x1, lerp(y0, y0 - 0.26, v)], (u) => -0.06 * Math.abs(Math.sin(u * PI * 5)), 1), dyeM, {});
    // the curtains: wide at the pole, gathered to a tie a third of the way up, flaring to the ground
    for (const sd of [-1, 1]) {
      const outer = sd < 0 ? x0 + 0.02 : x1 - 0.02, ex = (w) => outer - sd * w;
      HB.add(hang(L(5, 3, 2), L(8, 5, 2), (v) => { const w = v < 0.62 ? lerp(0.32, 0.09, smooth(v / 0.62)) : lerp(0.09, 0.2, smooth((v - 0.62) / 0.38)); const a = ex(0), b = ex(w); return sd < 0 ? [a, b, lerp(y0 - 0.02, 0.03, v)] : [b, a, lerp(y0 - 0.02, 0.03, v)]; }, () => 0, sd * 2), dyeM, {});
      if (lod < 2) HB.add(new T.TorusGeometry(0.045, 0.008, 4, L(10, 6)), M.cord(), { pos: [ex(0.035), lerp(y0 - 0.02, 0.03, 0.62), zf(ex(0.035)) + 0.01], scale: [1, 0.5, 1], color: C.col(K, C.CPAL.cord) });
    }
    HB.flush({ bone: 'crag', label: 'mouth hides', unless: 'd35' });
  }

  // ---- a banner of the owner's colour on a tall withy pole beside the path, where the den's ground meets the world
  const flags = [];
  {
    const BP = [0.4, 0, 1.22], ph = L(1.45, 1.45, 1.4), PB = new C.Batch(K);
    PB.add(C.sweep(K, [[BP[0], 0, BP[2]], [BP[0] + 0.01, ph * 0.5, BP[2]], [BP[0] - 0.005, ph, BP[2]]], 0.02, { seg: L(6, 4, 3), steps: 2 }), M.wood(), { color: C.col(K, C.CPAL.withy) });
    PB.add(C.sweep(K, [[BP[0] - 0.005, ph - 0.03, BP[2]], [BP[0] + 0.28, ph - 0.05, BP[2] + 0.02]], 0.011, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: C.col(K, C.CPAL.withy) });
    if (lod < 2) for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.3; PB.add(new T.IcosahedronGeometry(0.04, 0), M.rock(), { pos: [BP[0] + Math.cos(a) * 0.06, 0.02, BP[2] + Math.sin(a) * 0.06], rot: [k, k * 2, 0], color: C.col(K, 0x6a665e) }); }
    PB.flush({ bone: 'ground', label: 'banner pole', unless: 'd60' });
    flags.push(C.banner(K, { bone: 'ground', pos: [BP[0] + 0.15, ph - 0.05, BP[2] + 0.025], w: 0.24, h: 0.62, tail: 0.14, sigil: true, border: true, cords: false, seed: 214, lod, unless: 'd60' }).cloth);
  }

  // ---- the ground: a trodden path from the mouth, worn earth before the cave and round the scrapes and the hearth
  {
    const patch = (cx, cz, rx, rz, seed) => C.groundPatch(K, { bone: 'ground', pos: [cx, 0, cz], r: [rx * 1.25, rz * 1.25], color: C.CPAL.earth, seed: 500 + seed, lod });
    patch(MX, MZ + 0.35, 0.55, 0.35, 1); patch(0.84, 0.78, 0.48, 0.38, 2); patch(-0.62, 0.92, 0.45, 0.3, 3); patch(-0.95, 0.78, 0.32, 0.38, 4);
    C.groundTrail(K, { bone: 'ground', path: [[MX, MZ + 0.1], [MX + 0.06, 0.5], [0.18, 0.85], [0.24, 1.12], [0.26, 1.38]], w: (t) => 0.22 - 0.05 * t, color: 0x7a6448, seed: 505, lod });
  }

  // ---- the six whelping scrapes: hollows scraped in the earth, rimmed with bracken; a pup curled in each that holds a
  // charge (c1..c6)
  {
    // (each rim a broken, lumpy heap of dead bracken, rust-brown and uneven, not a neat ring: six neat straw rings read
    // as a honeycomb from the game camera)
    const SB = new C.Batch(K), rim = C.col(K, 0x5a3e26), hol = C.col(K, C.CPAL.earthDark);
    for (let i = 0; i < 6; i++) {
      const [x, z] = SCR[i], r = 0.095 + C.hash(i, 7) * 0.025;
      const hg = new T.CircleGeometry(1, L(8, 6, 5)).rotateX(-PI / 2), HQ = hg.attributes.position;
      for (let q = 1; q < HQ.count; q++) { const a = Math.atan2(HQ.getZ(q), HQ.getX(q)), k = r * (0.85 + 0.3 * C.hash(i * 31 + Math.round(a * 3), 2)); HQ.setX(q, Math.cos(a) * k * 1.15); HQ.setZ(q, Math.sin(a) * k); }
      SB.add(hg, M.earth(), { pos: [x, 0.016, z], rot: [0, C.hash(i, 9) * TAU, 0], color: hol });
      if (lod < 2) {
        const arc = TAU * (0.55 + 0.3 * C.hash(i, 4)), rg = new T.TorusGeometry(r + 0.01, 0.024, L(4, 3, 3), L(9, 5, 5), arc).rotateX(PI / 2), RQ = rg.attributes.position;
        for (let q = 0; q < RQ.count; q++) { const n = 0.7 + 0.6 * C.hash(Math.round(RQ.getX(q) * 60) + 7 * i, Math.round(RQ.getZ(q) * 60)); RQ.setY(q, RQ.getY(q) * n * 0.55); }
        rg.computeVertexNormals();
        SB.add(rg, M.thatch(), { pos: [x, 0.012, z], rot: [0, C.hash(i, 5) * TAU, 0], color: rim.clone().multiplyScalar(0.75 + C.hash(i, 2) * 0.4) });
      }
    }
    SB.flush({ bone: 'scrapes', label: 'scrapes' });
    for (let i = 0; i < 6; i++) pup(K, 'pup' + i, lod, [0x7a6450, 0x8a7258, 0x5e4c3e][i % 3], 'c' + (i + 1));
  }

  // ---- the keeper's lean-to: a ridge pole along the left block's flank on two forked posts, rafters down to the
  // ground on the left, a roof of two hides with bark slabs weighting it; its open end faces the front; cords in the
  // owner's colour at the joints; a bedroll and a pot inside. Burnt down from 35%.
  {
    const P = { bone: 'leanto', lod, unless: 'd35' }, LB = new C.Batch(K), wood = C.col(K, 0x6e5a44), d0 = -0.25, d1 = 0.35, rh = 0.62, out = -0.5;
    for (const z of [d0, d1]) LB.add(C.sweep(K, [[0, 0, z], [0.01, rh * 0.6, z], [0, rh, z]], 0.022, { seg: L(6, 4, 3), steps: 3 }), M.wood(), { color: wood });
    LB.add(C.sweep(K, [[0, rh, d0 - 0.08], [0.01, rh + 0.01, d1 + 0.1]], 0.02, { seg: L(6, 4, 3), steps: 1 }), M.wood(), { color: wood });
    for (let k = 0; k < L(4, 3, 2); k++) { const z = lerp(d0, d1, k / (L(4, 3, 2) - 1)); LB.add(C.sweep(K, [[0.1, rh + 0.13, z + 0.02], [out - 0.05, 0, z + 0.02]], 0.015, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: wood.clone().multiplyScalar(0.9) }); }
    // the roof: two hides, sagging between the rafters, the near one hanging a little lower at the open end
    const roof = (z0, z1, c) => { const g = new T.PlaneGeometry(1, 1, L(5, 3, 1), L(4, 2, 1)), Q = g.attributes.position; for (let i = 0; i < Q.count; i++) { const u = Q.getX(i) + 0.5, v = Q.getY(i) + 0.5; const edge = v < 0.01 ? 0.05 * Math.sin(u * 11 + z0 * 7) : 0; Q.setXYZ(i, lerp(out, 0.02, v) - Math.sin(v * PI) * 0.03 + edge * 0.5, lerp(0.02, rh + 0.05, v) - Math.sin(u * PI) * Math.sin(v * PI) * 0.07 + edge, lerp(z0, z1, u)); } g.computeVertexNormals(); return [g, c]; };
    for (const [g, c] of [roof(d0 - 0.1, 0.07, 0x6e5440), roof(0.03, d1 + 0.12, 0x5e4836)]) LB.add(g, M.leather(), { color: C.col(K, c) });
    if (lod < 0) for (let k = 0; k < 3; k++) { const z = lerp(d0, d1, (k + 0.5) / 3), v = 0.45 + C.hash(k, 3) * 0.3; LB.add(K.box(0.2, 0.012, 0.09, 0), M.bark('oak', [1, 1]), { pos: [lerp(out, 0, v), lerp(0.02, rh, v) + 0.03, z], rot: [0, 0, Math.atan2(rh, -out)], color: C.col(K, 0x5a4634) }); }
    if (lod < 2) { LB.add(new T.CylinderGeometry(0.055, 0.055, 0.3, L(8, 6)).rotateX(PI / 2), M.linen(), { pos: [-0.18, 0.055, 0.0], color: C.col(K, 0x8a7a62) }); LB.add(new T.SphereGeometry(0.055, L(8, 6), L(6, 4)), M.daub(), { pos: [-0.12, 0.05, 0.25], scale: [1, 0.85, 1], color: C.col(K, 0x6a4a34) }); }
    LB.flush(Object.assign({ label: 'lean-to' }, P));
    // cut bracken and leafy boughs thrown over the hides to weight them and shed the rain
    if (lod < 2) { const items = []; for (let i = 0; i < L(32, 22); i++) { const v = 0.15 + C.hash(i, 71) * 0.8, z = lerp(d0 - 0.08, d1 + 0.1, C.hash(i, 72)); items.push({ p: [lerp(out, 0.02, v) + 0.03, lerp(0.02, rh + 0.05, v) + 0.03, z], s: 0.17, c: [0x5a6a30, 0x6e7a38, 0x8a6a3a, 0x4a5a2a][i % 4] }); }
      C.leafCards(K, { bone: 'leanto', items, species: 'broad', center: [out * 0.5, rh * 0.6, (d0 + d1) / 2], radius: 0.5, seed: 380, lod, unless: 'd35' }); }
    if (lod < 1) { const CB = new C.Batch(K); for (const [x, y, z, ax] of [[0, rh, d0, 0], [0, rh, d1, 0], [0.02, rh + 0.02, 0.05, 1]]) for (let t = 0; t < 3; t++) CB.add(new T.TorusGeometry(0.026, 0.006, 4, 10), M.dye('cord'), { pos: [x, y + (ax ? 0 : (t - 1) * 0.014), z + (ax ? (t - 1) * 0.014 : 0)], rot: ax ? [0, 0, 0] : [PI / 2, 0, 0], color: C.col(K, 0xffffff) }); CB.flush({ bone: 'leanto', label: 'cords', unless: 'd35' }); }
    // a dyed cord with a hanging charm at the open end (readable from the game camera)
    if (lod < 2) { const CB = new C.Batch(K); CB.add(C.sweep(K, [[0, rh, d1 + 0.08], [-0.04, rh - 0.25, d1 + 0.1]], 0.006, { seg: 3, steps: 1 }), M.dye('cord'), { color: C.col(K, 0xffffff) }); CB.add(new T.PlaneGeometry(0.07, 0.16), M.dye('cloth'), { pos: [-0.04, rh - 0.33, d1 + 0.1], color: C.col(K, 0xffffff) }); CB.flush({ bone: 'leanto', label: 'charm', unless: 'd35' }); }
    // burnt (35%): charred poles fallen across the scorched ground, a slumped half-burnt hide
    const BB = new C.Batch(K), ch = C.col(K, 0x2a2420);
    for (let k = 0; k < 4; k++) BB.add(C.sweep(K, [[0.02, 0.03 + C.hash(k, 7) * 0.1, d0 + k * 0.18], [out + 0.05, 0.03, d0 + k * 0.17 + 0.1]], 0.02, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: ch });
    BB.add(new T.CircleGeometry(0.42, L(12, 8, 5)).rotateX(-PI / 2), M.earth(), { pos: [-0.25, 0.018, 0.05], scale: [0.8, 1, 1], color: C.col(K, 0x1c1814) });
    BB.add(new T.PlaneGeometry(0.3, 0.4, 2, 2).rotateX(-PI / 2 + 0.3), M.leather(), { pos: [-0.25, 0.08, 0.1], color: C.col(K, 0x3a2e24) });
    BB.flush({ bone: 'leanto', label: 'lean-to burnt', variant: 'd35' });
    if (lod < 2) C.embers(K, { bone: 'leanto', pos: [-0.25, 0.03, 0.05], count: L(6, 3, 0), seed: 200, bit: 'd35' });
  }

  // ---- the hide frame: two posts and two bars, a hide laced into it painted in the owner's colour, a plain one
  // drying on the top bar (both tear at 20%; the frame is down at 60%)
  const torn = [];
  {
    const FB = new C.Batch(K), wood = C.col(K, 0x7a6448), hgt = 0.7, half = 0.38;
    for (const s of [-1, 1]) FB.add(C.sweep(K, [[0, 0, s * half], [0.01, hgt * 0.5, s * half], [0, hgt + 0.04, s * half * 1.02]], 0.022, { seg: L(6, 4, 3), steps: 3 }), M.wood(), { color: wood });
    for (const y of [hgt, 0.16]) FB.add(C.sweep(K, [[0, y, -half - 0.04], [0, y, half + 0.04]], 0.016, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: wood });
    FB.flush({ bone: 'frameT', label: 'frame', unless: 'd60' });
    // two props behind holding it at its slant
    { const PB = new C.Batch(K), ta = 0.72; for (const sd of [-1, 1]) PB.add(C.sweep(K, [[-Math.sin(ta) * hgt, Math.cos(ta) * hgt, sd * half], [-Math.sin(ta) * hgt + 0.28, 0, sd * half * 0.9]], 0.016, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: wood }); PB.flush({ bone: 'frame', label: 'props', unless: 'd60' }); }
    // the painted hide, laced between the bars
    const lay = K.layer('hollow.hide', {
      albedo: (c, S) => { c.fillStyle = '#c8b090'; c.fillRect(0, 0, S, S); c.fillStyle = 'rgba(80,60,40,0.25)'; for (let k = 0; k < 40; k++) { c.beginPath(); c.arc(C.hash(k, 1) * S, C.hash(k, 2) * S, S * 0.05 * C.hash(k, 3), 0, TAU); c.fill(); } },
      team: (c, S) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(S * 0.5, S * 0.5, S * 0.42, S * 0.4, 0, 0, TAU); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.ellipse(S * 0.5, S * 0.58, S * 0.13, S * 0.11, 0, 0, TAU); c.fill(); for (let k = 0; k < 4; k++) { c.beginPath(); c.arc(S * (0.36 + k * 0.093), S * (k === 0 || k === 3 ? 0.42 : 0.37), S * 0.04, 0, TAU); c.fill(); } },
    });
    const hm = K.M.custom({ name: 'hollow.hide', layer: lay, team: 1, rough: 0.8, side: 'double', sheen: 0.2 });
    const g = new T.PlaneGeometry(1, 1, L(5, 3, 1), L(5, 3, 1)), Q = g.attributes.position;
    for (let i = 0; i < Q.count; i++) { const u = Q.getX(i) + 0.5, v = Q.getY(i) + 0.5, wv = 1 - 0.18 * Math.sin(v * PI); Q.setXYZ(i, 0.01 + Math.sin(u * PI) * Math.sin(v * PI) * 0.025, lerp(0.18, hgt - 0.03, v), (u - 0.5) * half * 1.9 * wv); }
    g.computeVertexNormals();
    K.mesh(g, hm, { bone: 'frameT', label: 'hide', unless: 'd20' });
    if (lod < 2) { const CB = new C.Batch(K); for (let k = 0; k < 6; k++) { const v = (k + 0.5) / 6, y = lerp(0.2, hgt - 0.05, v); for (const s of [-1, 1]) CB.add(C.sweep(K, [[0, y, s * half * 0.8], [0, y + 0.03, s * half]], 0.004, { seg: 3, steps: 1 }), M.cord(), { color: C.col(K, C.CPAL.cord) }); } CB.flush({ bone: 'frameT', label: 'lacing', unless: 'd60' }); }
    // the plain hide over the top bar
    const g2 = new T.PlaneGeometry(1, 1, L(4, 2, 1), L(4, 2, 1)), Q2 = g2.attributes.position;
    for (let i = 0; i < Q2.count; i++) { const u = Q2.getX(i) + 0.5, v = Q2.getY(i) + 0.5, a = v * PI; Q2.setXYZ(i, Math.sin(a) * 0.05 * (v < 0.5 ? -1 : 1) - 0.02, hgt + 0.02 - Math.abs(v - 0.5) * 0.7, (u - 0.5) * 0.5); }
    g2.computeVertexNormals();
    K.mesh(g2, M.leather(), { bone: 'frameT', pos: [0, 0, 0.05], color: C.col(K, 0x8a6e50), label: 'hide 2', unless: 'd20' });
    // torn (20%): rags of both hides, in the same colours (bones at every LOD)
    torn.push(C.tornCloth(K, { bone: 'frameT', pos: [0.01, hgt - 0.04, 0], rot: [0, PI / 2, 0], w: 0.5, h: 0.45, team: true, strips: 4, seed: 210, lod, bit: 'd20', unless: 'd60' }).cloth);
    // down (60%): the frame lying on the ground
    const DB = new C.Batch(K);
    for (const s of [-1, 1]) DB.add(C.sweep(K, [[-0.05 - s * 0.05, 0.025, -0.3 + s * 0.05], [-0.45 - s * 0.08, 0.03, 0.05 + s * 0.3]], 0.022, { seg: L(5, 4, 3), steps: 1 }), M.wood(), { color: C.col(K, 0x5a4836) });
    DB.add(new T.PlaneGeometry(0.4, 0.35, 2, 2).rotateX(-PI / 2), M.leather(), { pos: [-0.3, 0.02, 0.05], rot: [0, 0.5, 0], color: C.col(K, 0x6a5038) });
    DB.flush({ bone: 'frame', label: 'frame down', variant: 'd60' });
  }

  // ---- the hearth before the lean-to: a ring of stones, a fire, smoke; it flares with work
  {
    const HB = new C.Batch(K);
    for (let k = 0; k < L(8, 6, 4); k++) { const a = k / L(8, 6, 4) * TAU; HB.add(new T.IcosahedronGeometry(0.045, 0), M.rock(), { pos: [Math.cos(a) * 0.13, 0.025, Math.sin(a) * 0.13], rot: [k, k * 2, 0], color: C.col(K, 0x6a665e) }); }
    HB.add(new T.CircleGeometry(0.12, L(10, 6, 4)).rotateX(-PI / 2), M.earth(), { pos: [0, 0.02, 0], color: C.col(K, 0x1e1a16) });
    for (let k = 0; k < L(4, 3, 2); k++) { const a = k / 4 * TAU + 0.4; HB.add(C.sweep(K, [[Math.cos(a) * 0.1, 0.02, Math.sin(a) * 0.1], [Math.cos(a) * 0.01, 0.09, Math.sin(a) * 0.01]], 0.014, { seg: 4, steps: 1 }), M.wood(), { color: C.col(K, 0x3a2c22) }); }
    HB.flush({ bone: 'hearth', label: 'hearth' });
    K.emit('fire', { bone: 'hearth', pos: [0, 0.05, 0], rate: { idle: 6, work: 14 }, life: 0.6, size: [0.07, 0.02], speed: 0.25, spread: 0.04, built: [1, 1], unless: 'd60' });
    K.emit('smoke', { bone: 'hearth', pos: [0, 0.2, 0], rate: { idle: 1.0, work: 3.0 }, life: 2.6, size: [0.04, 0.2], speed: 0.1, rise: 0.14, alpha: 0.13, built: [1, 1], unless: 'd60' });
    // n-wing: while the brood hatches, spores drift up out of the mouth and the cave glows within
    K.emit('motes', { bone: 'cave', pos: [0, 0.4, 0.2], area: [0.4, 0.3, 0.2], rate: { work: 5, idle: 0 }, life: 3, speed: 0.08, spread: 0.4, rise: 0.15, size: [0.05, 0.03], color: 0xc8f080, color2: 0x80c040, built: [1, 1], unless: 'd60', label: 'spores' });
    K.light({ bone: 'cave', pos: [0, 0.35, 0.1], color: 0xb0e070, size: 0.9, day: 0.35, night: 0.9, when: 'work', built: [1, 1], unless: 'd60', label: 'brood glow' });
    K.light({ bone: 'hearth', pos: [0, 0.18, 0], color: 0xff9a40, size: 0.9, day: 0.12, night: 1.0, flicker: 0.4, built: [1, 1], unless: 'd60', curve: { work: [0.8, 1, 0.9, 1], default: [0.7, 0.8, 0.7, 0.75] } });
    K.light({ bone: 'hearth', pos: [0, 0.3, 0], color: 0xffa050, size: 0, range: 1.8, day: 0.2, night: 1.4, real: true, built: [1, 1], unless: 'd60' });
  }

  // ---- damage: falling stones (20%), the lean-to's fire and smoke (35%), dust from the crack, heavy smoke and embers
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.2], r: 1.1, count: L(12, 8, 4), seed: 220, lod, bit: 'd35' });
  K.emit('fire', { bone: 'leanto', pos: [0, 0.12, 0.3], area: [0.4, 0.05, 0.3], rate: 10, life: 0.7, size: [0.12, 0.03], speed: 0.35, spread: 0.08, damage: [0.35, 1] });
  K.light({ bone: 'leanto', pos: [0, 0.3, 0.3], color: 0xff7a2a, size: 1.1, day: 0.3, night: 1.3, flicker: 0.6, damage: [0.35, 1] });
  K.emit('hurtsmoke', { bone: 'leanto', pos: [0, 0.4, 0.3], rate: 1.5, life: 3.5, size: [0.15, 0.7], damage: [0.35, 1] });
  K.emit('smoke', { bone: 'crag', pos: [0.58, 1.0, 0.0], area: [0.05, 0.4, 0.05], rate: 1.2, life: 2, size: [0.06, 0.3], speed: 0.06, rise: -0.05, color: 0xb8b0a0, alpha: 0.3, damage: [0.35, 1] });
  K.emit('hurtsmoke', { bone: 'crag', pos: [0.8, 0.4, -0.3], rate: 2, life: 4, size: [0.2, 0.9], damage: [0.85, 1] });
  if (lod < 2) C.embers(K, { bone: 'crag', pos: [0.75, 0.15, -0.2], count: L(7, 4, 0), seed: 221, bit: 'd85' });
  K.emit('fire', { bone: 'crag', pos: [0.2, 1.65, -0.55], area: [0.5, 0.1, 0.2], rate: 7, life: 0.6, size: [0.1, 0.03], speed: 0.3, damage: [0.85, 1] });
  K.light({ bone: 'crag', pos: [0.2, 1.8, -0.4], color: 0xff7a2a, size: 1.2, day: 0.3, night: 1.2, flicker: 0.6, damage: [0.85, 1] });
  K.emit('fireflies', { bone: 'ground', pos: [0, 1.0, 0], area: [2.2, 1.0, 2.0], count: 10, rate: { idle: 1 }, size: [0.1, 0.14], color: 0xe0ffd0, color2: 0x9dffb0, night: true, built: [1, 1], damage: [0, 0.35] });
  K.socket('door', { bone: 'cave', pos: [0, 0.05, 0.35] });
  return { data: { growth, torn: torn.concat(flags) } };
}

// a long bone: a shaft with knobbed ends, along y
function longBone(K, l, r, lod) {
  const T = K.THREE, pr = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8, e = Math.min(t, 1 - t); pr.push(new T.Vector2(r * (1 + 1.3 * Math.exp(-e * 22)), (t - 0.5) * l)); }
  return new T.LatheGeometry(pr, C.L(lod, 6, 4, 3));
}
// a pup curled asleep (a body, the head tucked on the flank, ears, a tail round the nose), on the bone's ground
function pup(K, bone, lod, color, variant) {
  const T = K.THREE, M = C.mats(K), B = new C.Batch(K), c = C.col(K, color), pale = c.clone().lerp(C.col(K, C.CPAL.furPale), 0.55), fur = K.M.fur({ color: 0xffffff });
  if (lod >= 1) { if (lod === 1) B.add(new T.IcosahedronGeometry(0.045, 0), fur, { pos: [0.075, 0.075, 0.045], color: pale }); B.add(new T.IcosahedronGeometry(0.1, 0), fur, { pos: [0.01, 0.05, 0.01], scale: [1.1, 0.55, 0.9], color: c }); B.flush({ bone, label: 'pups', variant, unless: variant ? 'd85' : undefined }); return; }
  B.add(new T.SphereGeometry(0.1, C.L(lod, 10, 6), C.L(lod, 7, 4)), fur, { pos: [0, 0.055, 0], scale: [1, 0.55, 0.78], color: c });
  B.add(new T.SphereGeometry(0.045, C.L(lod, 8, 5), C.L(lod, 6, 4)), fur, { pos: [0.075, 0.075, 0.045], scale: [1.15, 0.85, 0.95], color: pale });
  for (const [x, z, rx, rz] of [[0.06, 0.025, 0.2, -0.5], [0.085, 0.07, 0.5, -0.3]]) B.add(new T.ConeGeometry(0.02, 0.05, 4).translate(0, 0.025, 0), fur, { pos: [x, 0.1, z], rot: [rx, 0, rz], color: c });
  if (lod === 0) B.add(new T.SphereGeometry(0.009, 4, 3), M.horn(), { pos: [0.128, 0.072, 0.058], color: C.col(K, 0x2a2420) });
  if (lod === 0) B.add(C.sweep(K, [[-0.09, 0.04, -0.02], [-0.05, 0.035, 0.07], [0.04, 0.03, 0.09], [0.1, 0.035, 0.09]], 0.018, { seg: 5, steps: 6 }), fur, { color: c.clone().multiplyScalar(0.85) });
  B.flush({ bone, label: 'pups', variant, unless: variant ? 'd85' : undefined });
}

// ---------------------------------------------------------------- the motion
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the crag heaves up out of the ground; the roots creep; the oak grows; the camp goes up; the scrapes are dug
    const heave = smooth((k - 0.45) / 0.25);
    B.crag.position.y = -1.2 * (1 - heave); B.crag.scale.set(0.8 + 0.2 * heave, Math.max(tiny, heave), 0.8 + 0.2 * heave);
    B.ground.scale.set(s(0.5, 0.65), 1, s(0.5, 0.65));
    B.roots.scale.setScalar(s(0.66, 0.78));
    B.tree.scale.setScalar(s(0.7, 0.88)); B.crown.scale.setScalar(s(0.76, 0.92)); B.wood.scale.setScalar(s(0.6, 0.8));
    B.leanto.scale.setScalar(s(0.8, 0.88)); B.frame.scale.setScalar(s(0.84, 0.9)); B.hearth.scale.setScalar(s(0.88, 0.92));
    B.scrapes.scale.setScalar(s(0.9, 0.98));
    // (lights on bones scaled to nothing still glow: the cave and the eyes wait under the ground until the crag stands)
    if (k < 0.66) { B.cave.position.y = -3; B.eyes.scale.setScalar(tiny); }
    B.peek.scale.setScalar(tiny);
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const work = clip === 'work';
  // the pups breathe, out of step; at work they stir
  for (let i = 0; i < 6; i++) { const b = B['pup' + i], br = 1 + 0.04 * Math.sin(w * (work ? 8 : 5) + i * 1.9); b.scale.set(1, br, 1); b.rotation.y = C.hash(i, 3) * TAU + (work ? 0.15 * Math.sin(w * 2 + i) : 0); }
  // a pup comes to the lip, looks out and goes back in (idle, the middle of the cycle)
  const out = smooth((phase - 0.3) / 0.12) * (1 - smooth((phase - 0.62) / 0.12));
  B.peek.position.z = 0.12 + 0.32 * out - 0.2 * (1 - out); B.peek.scale.setScalar(out > 0.02 ? 1 : tiny); B.peek.rotation.y = -PI / 2 + 0.6 * Math.sin(w * 3) * out;
  // the eyes: a glint now and then deep in the dark
  const g = (phase > 0.08 && phase < 0.2) || (phase > 0.78 && phase < 0.86);
  B.eyes.scale.setScalar(g ? 1 : tiny);
  for (const c of d.torn) C.clothPose(P, c, phase, 0.5);
}
