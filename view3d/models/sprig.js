// The Sprig, the Verdant Court's worker (data.json: "Twig-and-moss sprite"; gathers coal and aether, turns into the
// buildings it plants, gives itself to the Bloom). A small creature by DESIGN.md section 9, not a person: a sprite of
// the wood, a touch eerie and plainly alive, that floats over the ground on a root-wisp with a faint light at its tip.
// Read from the game camera (drawn at 1.5, the small class, and a little larger again by meta.scale so that it reads
// beside the buildings): a hunched body of twisted roots and twigs with moss and a few leaves, under a cowl of
// bark-cloth soaked in the owner's dye (worn pale at the folds and edges, the deeper dye of its lining showing at the
// opening), creased down the back like a folded leaf, a knotted cord trailing from its crown; in the cowl's shadow a head of knotted bark
// with two deep hollows in which a faint light sits (dim by day, clearer at night) and no other face; long thin twig
// arms, jointed three times, with long twig fingers; a bone hook in the right hand; a woven basket on its back (its
// rim, a band of weavers and the straps dyed like the cowl), a little too big for it, that fills when it carries (coal as dark lumps in the 'carry' clip, aether as a glow: variant
// 'aether', as the Engineer's).
//
// (27 Dec: LOD 0, drawn only close, has the finer 'infantry-fine' budget: rounder lofts, a fourth root, a finer
// head, cowl and basket; LOD 1 and 2 as they were.)
// One skin for the body and the wisp (a loft along a curved spine, its rings ridged and twisted into five roots that
// braid into three in the wisp; skinned down a chain of wisp bones), three loose roots wound round it, the arms and
// fingers as twig lofts skinned from shoulder to fingertip, the head rigid on the head bone, the cowl skinned to the
// head (its cord on a bone chain of its own, which lags the head). One painted page (sprig.page, 512 square),
// each piece in its own rectangle of it.
//
// Clips: idle (a slow bob with the wisp swaying, the head turning to look about and cocking aside, the fingers
// flexing; the cord lagging), walk (leaning into the drift, the wisp and the cord
// streaming), carry (the same under the full basket, hands on the straps), attack (the hook's hack: wind-up, a quick
// cut, follow-through), work (quick precise picking, the fingers pinching), work_coal (short sharp blows of the hook at
// a seam), work_aether (hands cupped over the vent, the fingers fluttering, drawing it in), hit, death (the lights in
// the hollows go out and it falls into a heap of twigs and leaves that settles), sink (curls down into the ground: for
// a Sprig that becomes a building or gives itself to the Bloom).
//   viewer.html?m=sprig        opts={"outline":1}: flat black (DESIGN.md L1)
import * as SD from '../parts/skin_dress.js';

const PI = Math.PI, TAU = 2 * PI;
const L = (lod, a, b, c) => (lod === 0 ? a : lod === 1 ? b : c === undefined ? b : c);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;

// heights in tiles at rest, before meta.scale (the 0.61 Engineer for scale): it floats with the body's foot at LIFT,
// the cowl's crown at about 0.62
const LIFT = 0.2;
const J = {
  body: [0, LIFT, 0], torso: [0, 0.3, 0], head: [0, 0.44, 0.012], eyes: [0, 0.5, 0.03], cowl: [0, 0.545, -0.07],
  cord_1: [0, 0.545, -0.078], cord_2: [0.01, 0.497, -0.096],
  wisp_1: [0, 0.17, -0.025], wisp_2: [0, 0.11, -0.085], wisp_3: [0, 0.06, -0.14], wlight: [0, 0.02, -0.2],
  uarm_L: [0.075, 0.395, 0], farm_L: [0.128, 0.3, 0.018], hand_L: [0.152, 0.158, 0.05], fing_L: [0.152, 0.153, 0.052],
  uarm_R: [-0.075, 0.395, 0], farm_R: [-0.128, 0.3, 0.018], hand_R: [-0.152, 0.158, 0.05], fing_R: [-0.152, 0.153, 0.052],
  basket: [0, 0.325, -0.15], load_coal: [0, 0.385, -0.15],
};
const PARENT = { body: 'root', torso: 'body', head: 'torso', eyes: 'head', cowl: 'head', cord_1: 'cowl', cord_2: 'cord_1',
  wisp_1: 'body', wisp_2: 'wisp_1', wisp_3: 'wisp_2', wlight: 'wisp_3',
  uarm_L: 'torso', farm_L: 'uarm_L', hand_L: 'farm_L', fing_L: 'hand_L', uarm_R: 'torso', farm_R: 'uarm_R', hand_R: 'farm_R', fing_R: 'hand_R',
  basket: 'torso', load_coal: 'basket' };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export const meta = {
  id: 'sprig', name: 'Sprig', kind: 'unit', faction: 'court', class: 'infantry-fine', radius: 0.3, height: 0.72,
  stride: 1.0, speed: 2.9, scale: 1.15,
  variants: ['aether'],
  clips: {
    idle: { dur: 5, loop: true, fps: 6 },
    walk: { dur: 0.5, loop: true, frames: 8, dist: 1.0 },
    carry: { dur: 0.5, loop: true, frames: 8, dist: 1.0 },
    attack: { dur: 1.3, loop: true, fps: 12, hit: 0.29 },   // (the hook's cut, between 0.25 and 0.31 below)
    work: { dur: 1.2, loop: true, fps: 10 },
    work_coal: { dur: 1.0, loop: true, fps: 12 },
    work_aether: { dur: 2.0, loop: true, fps: 6 },
    hit: { dur: 0.35, loop: false, fps: 15 },
    death: { dur: 1.6, loop: false, fps: 10 },
    sink: { dur: 1.6, loop: false, fps: 8 },
  },
};

// ---- the page: rectangles [u0, v0, u1, v1]
const R = { body: [0, 0, 0.375, 1], head: [0.375, 0, 0.625, 0.5], cowl: [0.375, 0.5, 0.625, 0.85], lining: [0.375, 0.85, 0.625, 1],
  arm: [0.625, 0, 0.75, 1], basket: [0.75, 0, 1, 0.4], leaf: [0.75, 0.4, 0.875, 0.7], bone: [0.875, 0.4, 1, 0.55], cord: [0.875, 0.55, 1, 0.7], moss: [0.75, 0.7, 1, 1] };
function region(g, r) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * (r[2] - r[0]), r[1] + uv.getY(i) * (r[3] - r[1])); return g; }
function hash(x, y) { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
const fbm = (x, y) => 0.5 * vnoise(x, y) + 0.3 * vnoise(x * 2.1, y * 2.1) + 0.2 * vnoise(x * 4.3, y * 4.3);
// paint the page per texel: (u, v) local to each rectangle, v up (the texture's rows run down the canvas)
function paint(ctx, S, mode) {
  const img = ctx.createImageData(S, S), D = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const U = (x + 0.5) / S, V = 1 - (y + 0.5) / S;
    let name = 'moss'; for (const k in R) { const r = R[k]; if (U >= r[0] && U < r[2] && V >= r[1] && V < r[3]) { name = k; break; } }
    const r = R[name], u = (U - r[0]) / (r[2] - r[0]), v = (V - r[1]) / (r[3] - r[1]);
    const o = texel(name, u, v), i = (y * S + x) * 4;
    const c = mode === 'albedo' ? o.c : mode === 'team' ? [o.t * 255, o.t * 255, o.t * 255] : [128 + o.h * 90, 128 + o.h * 90, 128 + o.h * 90];
    D[i] = clamp(c[0], 0, 255); D[i + 1] = clamp(c[1], 0, 255); D[i + 2] = clamp(c[2], 0, 255); D[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const BARK = [118, 92, 64], BARK_D = [40, 30, 22], BARK_L = [150, 128, 98], MOSS = [96, 124, 52], MOSS_D = [50, 70, 30];
// the twist of the body's roots, shared by the loft (its rings' ridges) and the paint (the furrows between them):
// five roots braided round the body, three in the wisp, a smooth hand-over between them about the foot
const TW = (t) => sm((t - 0.3) / 0.1);
function ridgeOf(a, t) {
  const r5 = 0.5 + 0.5 * Math.cos(5 * a + 9 * t), r3 = 0.5 + 0.5 * Math.cos(3 * a + 16 * t);
  return lerp(r3, r5, TW(t));
}
// fibrous bark along a strand: fine grain along v, a few cracks across it
function fibre(u, v, su, sv) {
  const g = fbm(u * su, v * sv * 0.2), line = Math.abs(Math.sin((u * su + g * 1.8) * PI));
  let c = mix(BARK_D, BARK, 0.45 + 0.55 * Math.pow(line, 0.6)), h = line - 0.5;
  const crack = vnoise(u * su * 0.6 + 3, v * sv * 0.9); if (crack > 0.82) { c = mul(c, 0.55); h -= 0.5; }
  return { c, h };
}
function texel(name, u, v) {
  if (name === 'body') {
    // u round the body from the front (0) by one side (0.25) to the back (0.5); v from the wisp's tip (0) to the neck.
    // The roots: light ridges with their grain, dark deep furrows between them; moss down the shoulders and back,
    // grey lichen in spots, the wisp paler and greener toward its lit tip
    const rid = ridgeOf(u * TAU, v), back = 0.5 - 0.5 * Math.cos(u * TAU);
    let { c, h } = fibre(u * 5 + v * (TW(v) ? 1.43 : 2.55), v, 9, 40);
    const fur = sm((0.32 - rid) / 0.3);
    c = mix(c, BARK_D, 0.85 * fur); h -= fur * 0.8;
    c = mix(c, BARK_L, 0.35 * sm((rid - 0.75) / 0.25));
    const moss = sm((v - 0.66) / 0.1) * (0.4 + 0.6 * back) * sm((fbm(u * 20, v * 22) - 0.38) / 0.18) * (1 - fur * 0.5);
    c = mix(c, mix(MOSS_D, MOSS, fbm(u * 50, v * 50)), moss); h += moss * 0.5 * (fbm(u * 70, v * 70) - 0.3);
    const lich = sm((fbm(u * 30 + 9, v * 34) - 0.72) / 0.06) * (1 - moss); c = mix(c, [150, 156, 132], 0.6 * lich);
    if (v < 0.35) c = mix(c, [120, 128, 92], 0.5 * sm((0.35 - v) / 0.3));
    if (v < 0.05) c = mix(c, [220, 245, 170], sm((0.05 - v) / 0.04));
    // the basket's straps over the shoulders and down the back
    const st = Math.min(Math.abs(u - 0.4), Math.abs(u - 0.6)), strap = sm((0.024 - st) / 0.006) * sm((v - 0.62) / 0.02) * sm((0.97 - v) / 0.02);
    const stF = Math.min(Math.abs(u - 0.12), Math.abs(u - 0.88)), sF = sm((0.02 - stF) / 0.006) * sm((v - 0.78) / 0.02) * sm((0.97 - v) / 0.02);
    // (dyed bark-cloth bands, as the cowl: pale, with the owner's colour over them)
    const s = Math.max(strap, sF); if (s > 0) { c = mix(c, mix([170, 160, 146], [212, 204, 190], Math.abs(Math.sin(v * 160 + u * 40))), s); h = lerp(h, 0.5, s); }
    // painted shadow under the mantle and the arms
    c = mul(c, 1 - 0.45 * sm((v - 0.8) / 0.15));
    return { c, h, t: s };
  }
  if (name === 'head') {
    // the sphere's u: the front at 0.25; v from the bottom (0) to the crown (1). Old pale bark knotted round two knots,
    // furrowed downward over the face; the hollows black at the bottom (the light sits in them), shadow under the brow
    const du = u - 0.25, ad = Math.abs(du);
    const ring = (cu, cv, k) => { const d = Math.hypot((u - cu) * 2.2, v - cv); return { d, r: Math.abs(Math.sin(d * k)) }; };
    const k1 = ring(0.43, 0.7, 70), k2 = ring(0.06, 0.32, 60);
    const near = Math.min(k1.d, k2.d), kr = k1.d < k2.d ? k1.r : k2.r;
    const g = fbm(u * 14, v * 8), line = Math.abs(Math.sin((u * 18 + g * 3.5 + 2.5 * Math.exp(-near * near / 0.02)) * PI));
    let c = mix([52, 42, 32], [132, 114, 88], 0.3 + 0.7 * line * (0.6 + 0.4 * fbm(u * 9, v * 9))), h = line - 0.5;
    if (near < 0.2) { const kk = sm((0.2 - near) / 0.12); c = mix(c, mix([62, 48, 34], [150, 128, 96], kr), kk); h = lerp(h, kr - 0.5, kk); }
    if (near < 0.025) { c = mul(c, 0.4); h -= 0.6; }
    const eye = Math.hypot((ad - 0.07) / 0.06, (v - 0.55) / 0.1);
    if (eye < 1.3) { c = mix(c, [10, 8, 6], sm((1.3 - eye) / 0.7)); h -= 0.8 * clamp(1.3 - eye); }
    const brow = sm((0.18 - ad) / 0.06) * Math.exp(-(((v - 0.47) / 0.07) ** 2)); c = mul(c, 1 - 0.4 * brow);
    const cheek = sm((0.16 - ad) / 0.06) * sm((0.5 - v) / 0.25); c = mul(c, 1 - 0.4 * cheek);
    c = mul(c, lerp(0.6, 1, sm(v / 0.4)));
    return { c, h, t: 0 };
  }
  if (name === 'cowl' || name === 'lining') {
    // bark-cloth beaten from inner bark: crossing fibres and blots, soaked in the owner's dye (the team mask), worn
    // pale where it folds (the back's crease, the opening's edges, the crown) and frayed dark at the hem. u from one
    // edge of the opening round the back (0.5) to the other; v from the hem (0) to the crown (1). The lining: the
    // same cloth less worn, its dye deeper
    const fib = 0.9 + 0.1 * Math.sin(u * 420 + fbm(u * 30, v * 30) * 6) * Math.sin(v * 260 + fbm(v * 20, u * 20) * 5);
    const blot = fbm(u * 8, v * 7), lin = name === 'lining';
    const crease = Math.exp(-(((u - 0.5) / 0.03) ** 2)) * sm((v - 0.25) / 0.2), edge = sm((0.08 - Math.min(u, 1 - u)) / 0.07);
    const fold = 0.5 + 0.5 * Math.sin(u * TAU * 3.5 + 0.6), streak = sm((fbm(u * 14, v * 3) - 0.5) / 0.2) * (1 - v);
    const wear = lin ? 0.15 * blot : clamp(0.5 * crease + 0.45 * edge + 0.35 * sm((v - 0.85) / 0.15) + 0.5 * sm((blot - 0.5) / 0.25) + 0.35 * fold * (1 - v) + 0.4 * streak);
    const hem = sm((0.06 - v + 0.025 * vnoise(u * 60, 1)) / 0.02);
    let c = mul(mix([240, 230, 212], [196, 168, 128], wear), fib * (lin ? 0.72 : 0.95) * (lin ? 1 : 0.8 + 0.25 * fold * (1 - v * 0.6)));
    // a darned patch and its stitches on the back
    const pu = Math.abs(u - 0.62), pv = Math.abs(v - 0.42), patch = !lin && pu < 0.06 && pv < 0.08;
    if (patch) c = mul(c, 0.86); if (!lin && (Math.abs(pu - 0.06) < 0.006 && pv < 0.08 || Math.abs(pv - 0.08) < 0.006 && pu < 0.06) && Math.sin((u + v) * 500) > 0) c = [80, 60, 40];
    c = mix(c, [64, 48, 34], hem);
    // (sun-dried on the crown, where the light falls: the dye thinner there, a lighter, drier red)
    const dry = lin ? 0 : 0.35 * sm((v - 0.45) / 0.35) * (0.7 + 0.3 * blot);
    const t = clamp((1 - wear) * (1 - hem) * (1 - dry) * (patch ? 0.75 : 1));
    return { c, h: (fib - 0.9) * 5 + (blot - 0.5) * 0.4 - crease * 0.4, t };
  }
  if (name === 'arm') {
    // twig bark: grain along the twig, a dark ring at each knuckle (u round, v from the shoulder to the fingertips)
    let { c, h } = fibre(u, v, 6, 60); c = mul(c, 0.95);
    for (const k of [0.32, 0.6, 0.83]) { const d = Math.abs(v - k); if (d < 0.025) { c = mul(c, 0.55 + 0.45 * d / 0.025); h -= 0.4; } }
    c = mix(c, [128, 132, 108], 0.4 * sm((fbm(u * 8 + 4, v * 40) - 0.7) / 0.08));
    return { c, h, t: 0 };
  }
  if (name === 'basket') {
    // wicker: paired weavers over and under upright stakes, a braided rim, a darker inside (the lathe's v: outside 0
    // to about 0.55, the rim, the inside down to 1)
    const row = v * 34, wv = Math.sin(row * PI) * 0.5 + 0.5, col = u * 30, alt = (Math.floor(row) + Math.floor(col)) % 2;
    const stake = Math.abs((col % 1) - 0.5), over = alt ? wv : wv * 0.7;
    let c = mix([84, 60, 34], [184, 148, 92], over); c = mul(c, stake > 0.42 ? 0.55 : 1);
    c = mul(c, 0.85 + 0.3 * fbm(u * 40, v * 12));
    // (26 Dec, when the ring under units went: the basket is most of what the game camera sees of a Sprig, so the
    // owner's dye is woven into it: the braided rim and a broad band of dyed weavers round its belly, painted pale so
    // the colour laid over them stays bright)
    let t = 0;
    if (v > 0.24 && v < 0.4) { const e = sm((v - 0.24) / 0.015) * sm((0.4 - v) / 0.015); c = mix(c, mul([214, 204, 188], 0.75 + 0.25 * over), e); t = e; }
    if (v > 0.5 && v < 0.62) { const br = Math.abs(Math.sin((u * 60 + v * 30) * PI)); c = mix([150, 140, 126], [226, 218, 204], br); t = 1; }
    if (v >= 0.62) c = mul(c, 0.4);
    return { c, h: over - 0.5, t };
  }
  if (name === 'leaf') {
    // a leaf: the midrib pale, veins, darker edges; some turned brown (u across, v from the stalk to the tip)
    const rib = Math.abs(u - 0.5), vein = Math.abs(((v * 7 + rib * 3) % 1) - 0.5) < 0.06, f = fbm(u * 10, v * 10);
    let c = mix([58, 92, 36], [110, 142, 56], f); if (rib < 0.03) c = [150, 168, 100]; else if (vein) c = mul(c, 1.15);
    c = mix(c, [146, 104, 48], 0.6 * sm((v - 0.6) / 0.35) * fbm(u * 5, v * 5));
    return { c: mul(c, 1 - 0.3 * sm((rib - 0.3) / 0.2)), h: rib < 0.03 ? 0.5 : 0, t: 0 };
  }
  if (name === 'bone') {
    // old bone: off-white, stained ochre at the grip, a darker worn edge (u round, v along from the grip to the point)
    let c = mix([206, 196, 170], [232, 226, 206], fbm(u * 6, v * 30)); c = mix(c, [150, 120, 80], 0.5 * sm((0.3 - v) / 0.3));
    if (Math.abs(u - 0.25) < 0.05) c = mul(c, 0.8);
    return { c, h: fbm(u * 10, v * 50) - 0.5, t: 0 };
  }
  if (name === 'cord') {
    // twisted bark cord: diagonal strands
    const s = Math.abs(Math.sin((u * 3 + v * 40) * PI));
    return { c: mix([60, 44, 30], [138, 108, 72], s), h: s - 0.5, t: 0 };
  }
  // moss: clumped, light tips over dark hollows
  const f = fbm(u * 24, v * 24), g = fbm(u * 70 + 3, v * 70);
  return { c: mix(MOSS_D, [128, 152, 70], sm((f + 0.4 * g - 0.45) / 0.4)), h: f + g - 1, t: 0 };
}

// ---- a loft along a spine: rings of n points round a Catmull-Rom curve through pts, radius radf(t, a) (t along, a
// round from the front), u round the ring from the front, v along; returns the geometry and each vertex's t
function loft(THREE, pts, radf, n, rows, o = {}) {
  const C = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), P = [], UV = [], S = [], I = [];
  const ref = new THREE.Vector3(...(o.ref || [1, 0, 0])), fz = o.fz || 1, sx = o.sx || 1;
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, c = C.getPointAt(t), T = C.getTangentAt(t), N = new THREE.Vector3().crossVectors(T, ref).normalize(), Sd = new THREE.Vector3().crossVectors(N, T).normalize(), F = N.clone().negate();
    for (let k = 0; k <= n; k++) {
      const a = k / n * TAU, r = radf(t, a);
      const ca = Math.cos(a) * fz * r, sa = Math.sin(a) * sx * r;
      P.push(c.x + ca * F.x + sa * Sd.x, c.y + ca * F.y + sa * Sd.y, c.z + ca * F.z + sa * Sd.z);
      UV.push(k / n, t); S.push(t);
    }
  }
  for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k, b = a + n + 1; if (o.flip) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  g.computeVertexNormals();
  return { g, s: S, C };
}
// radii along a loft, as a list sampled evenly over t
const along = (radii) => (t) => { const f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f)); return lerp(radii[i], radii[i + 1], f - i); };
const norm4 = (w) => { let s = 0; for (const k in w) s += w[k]; for (const k in w) w[k] /= s || 1; return w; };
// the body column's bones by height: the wisp's chain below the foot, the body to the waist, the torso above
function columnW(y) {
  if (y > 0.33) return { torso: 1 };
  if (y > 0.25) { const k = sm((y - 0.25) / 0.08); return norm4({ torso: k, body: 1 - k }); }
  if (y > 0.19) return { body: 1 };
  if (y > 0.14) { const k = (y - 0.14) / 0.05; return norm4({ body: k, wisp_1: 1 - k }); }
  if (y > 0.085) { const k = (y - 0.085) / 0.055; return norm4({ wisp_1: k, wisp_2: 1 - k }); }
  const k = clamp((y - 0.03) / 0.055); return norm4({ wisp_2: k, wisp_3: 1 - k + 0.001 });
}

// the body's spine and its radius (before the ridges) from the wisp's tip to the neck
const SPINE = [[0, 0.02, -0.2], [0, 0.05, -0.16], [0, 0.09, -0.11], [0, 0.13, -0.065], [0, 0.17, -0.03], [0, 0.21, -0.008], [0, 0.26, 0.004], [0, 0.31, 0.01], [0, 0.36, 0.008], [0, 0.4, 0.002], [0, 0.43, 0.006], [0, 0.455, 0.012]];
const SRAD = [0.003, 0.008, 0.014, 0.022, 0.034, 0.048, 0.06, 0.074, 0.08, 0.072, 0.046, 0.004];
// the body's radius at a height (for the loose roots wound round it)
function bodyAt(y) { for (let i = 0; i < SPINE.length - 1; i++) { const a = SPINE[i], b = SPINE[i + 1]; if (y >= a[1] && y <= b[1]) { const k = (y - a[1]) / (b[1] - a[1]); return { r: lerp(SRAD[i], SRAD[i + 1], k), z: lerp(a[2], b[2], k) }; } } return { r: 0.004, z: 0 }; }

// the cowl in the head bone's frame: a hood open at the face (the opening narrower toward the crown), its skirt a
// short mantle over the shoulders, a crease down the back like a folded leaf's, leaning back a little at the crown
// (no point to it: a pointed cap read as a gnome's). h from the hem (0) to the crown (1), a round the hood (0 and 1: the
// opening's edges, 0.5 the back)
const CPROF = [[0.1, -0.05], [0.092, -0.028], [0.086, -0.004], [0.079, 0.032], [0.077, 0.07], [0.07, 0.104], [0.056, 0.13], [0.036, 0.146], [0.016, 0.147], [0.002, 0.148]];
function cowlAt(h, a, inset = 0) {
  const f = h * (CPROF.length - 1), i = Math.min(CPROF.length - 2, Math.floor(f)), k = f - i;
  let r = lerp(CPROF[i][0], CPROF[i + 1][0], k) - inset, y = lerp(CPROF[i][1], CPROF[i + 1][1], k);
  const open = lerp(0.95, 0.15, sm(h / 0.85)), phi = open + a * (TAU - 2 * open);
  // the crease: the back drawn out a little to a keel; the hem ragged
  r += Math.exp(-(((a - 0.5) / 0.06) ** 2)) * 0.016 * sm((h - 0.15) / 0.3) * (1 - sm((h - 0.85) / 0.15));
  // folds falling from the crown to the hem, deeper toward the hem; the hem ragged and scalloped
  r *= 1 + 0.07 * Math.sin(a * TAU * 3.5 + 0.6) * (1 - sm(h / 0.7)) + 0.03 * Math.sin(a * TAU * 7.5) * (1 - sm(h / 0.4));
  if (h < 0.01) { const ti = Math.round(a * 24); y += (hash(ti, 3) - 0.5) * 0.03 - 0.022 * (hash(ti, 7) > 0.6 ? 1 : 0) + 0.012 * Math.sin(a * TAU * 3.5 + 0.6); r *= 1 + 0.08 * (hash(ti, 11) - 0.5); }
  // the mantle cut short in front, longest down the back
  y += 0.035 * (1 - sm(h / 0.3)) * Math.pow(Math.abs(Math.cos(a * PI)), 1.5) - 0.012 * (1 - sm(h / 0.3)) * Math.exp(-(((a - 0.5) / 0.2) ** 2));
  return [r * Math.sin(phi), y, r * Math.cos(phi) - 0.006 - 0.022 * sm((h - 0.45) / 0.55)];
}
export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  if (options.outline) SD.outline(K);
  const THREE = K.THREE, M = K.M;
  for (const b in J) K.bone(b, { parent: PARENT[b], pos: PARENT[b] === 'root' ? J[b] : sub(J[b], J[PARENT[b]]) });
  const LAY = K.layer('sprig.page', { albedo: (c, S) => paint(c, S, 'albedo'), team: (c, S) => paint(c, S, 'team'), height: (c, S) => paint(c, S, 'height') });
  const page = M.custom({ name: 'sprig.page', color: 0xffffff, layer: LAY, team: 1, rough: 0.9, bump: 1.4, ao: 0.6 });
  const page2 = M.custom({ name: 'sprig.page2', color: 0xffffff, layer: LAY, team: 1, rough: 0.95, bump: 1, ao: 0.6, side: 'double' });
  const flip = !!options.flip;

  // the body and the wisp: one skin from the wisp's tip to the neck, its rings ridged into the twisted roots
  {
    const base = along(SRAD), deep = L(lod, 0.32, 0.26, 0);
    const B = loft(THREE, SPINE, (t, a) => base(t) * (1 - deep + deep * Math.sqrt(ridgeOf(a, t))) * (1 + 0.05 * Math.sin(a * 2 + t * 30)), L(lod, 22, 10, 6), L(lod, 34, 10, 4), { fz: 0.88, flip });
    region(B.g, R.body);
    const P = B.g.attributes.position;
    K.skin(B.g, page, (i) => columnW(P.getY(i)), { label: 'body' });
  }
  // three loose roots (four at LOD 0) wound round the body from the shoulders, coming free below it and trailing beside the wisp
  for (let s = 0; s < L(lod, 4, 0, 0); s++) {
    const a0 = 0.9 + s * TAU / (lod === 0 ? 4 : 3), pts = [];
    for (let j = 0; j <= 7; j++) {
      const q = j / 7, y = lerp(0.39, 0.08, q), b = bodyAt(Math.max(0.03, y)), free = sm((0.2 - y) / 0.12);
      const a = a0 + 2.4 * q, rr = b.r * 0.95 + 0.006 + free * (0.035 + 0.02 * s);
      pts.push([Math.sin(a) * rr, y + free * 0.03, b.z + Math.cos(a) * rr - free * 0.04]);
    }
    const G = loft(THREE, pts, along([0.012, 0.011, 0.009, 0.007, 0.004, 0.0015]), L(lod, 6, 3), L(lod, 22, 8), { flip });
    region(G.g, R.arm); const P = G.g.attributes.position;
    K.skin(G.g, page, (i) => columnW(P.getY(i)), { label: 'roots' });
  }
  // moss on the shoulders under the mantle's edge and on the back, and leaves sprouting from the roots
  if (lod < 2) {
    const mg = region(new THREE.IcosahedronGeometry(1, 0), R.moss);
    for (const [p, sc] of [[[0.06, 0.37, -0.035], [0.03, 0.014, 0.026]], [[-0.055, 0.35, -0.05], [0.026, 0.013, 0.024]], [[0.02, 0.29, 0.07], [0.022, 0.012, 0.014]]].slice(0, lod === 0 ? 3 : 2))
      K.mesh(mg, page, { bone: 'torso', pos: sub(p, J.torso), scale: sc, label: 'moss' });
  }
  const leafGeo = () => {
    // a leaf folded along its midrib: tip at +y, stalk at the origin
    const P = [0, 0, 0, 0.5, 0.35, 0.005, 0, 1, 0, -0.5, 0.35, 0.005, 0, 0.4, -0.12], UV = [0.5, 0, 1, 0.35, 0.5, 1, 0, 0.35, 0.5, 0.4];
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setIndex([0, 1, 4, 4, 1, 2, 0, 4, 3, 4, 2, 3]); g.computeVertexNormals(); return region(g, R.leaf);
  };
  if (lod < 2) {
    const lg = leafGeo();
    const leaves = [['torso', [0.07, 0.31, 0.04], [0.3, 0.2, -1.1], 0.05], ['torso', [-0.068, 0.3, 0.035], [0.2, -0.3, 1.2], 0.045], ['body', [0.045, 0.22, 0.04], [0.9, 0.3, -1.6], 0.04],
      ['basket', [0.06, 0.41, -0.11], [-0.3, 0, -0.4], 0.055], ['basket', [-0.04, 0.42, -0.2], [-0.6, 0.4, 0.3], 0.05], ['wisp_1', [-0.03, 0.15, -0.05], [1.6, 0, 2.2], 0.035]];
    for (const [bn, p, r, s] of leaves.slice(0, lod === 0 ? 6 : 3)) K.mesh(lg, page2, { bone: bn, pos: sub(p, J[bn]), rot: r, scale: [s * 0.55, s, s], label: 'leaves' });
  }

  // the arms: long twigs from inside the shoulder, jointed at the elbow, again in the forearm and at the wrist, a knot
  // at each; four long twig fingers on each hand (three at LOD 1, a stub at LOD 2)
  for (const [s, side] of [[1, 'L'], [-1, 'R']]) {
    const a = J['uarm_' + side], e = J['farm_' + side], h = J['hand_' + side], kink = [s * 0.146, 0.23, 0.04];
    const pts = [[a[0] - s * 0.03, a[1] + 0.012, a[2]], a, e, kink, h];
    let len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])));
    const tE = len[2] / len[4], tK = len[3] / len[4];
    const knot = (t) => 0.004 * (Math.exp(-(((t - tE) / 0.035) ** 2)) + 0.7 * Math.exp(-(((t - tK) / 0.03) ** 2)) + 0.8 * Math.exp(-(((t - 1) / 0.04) ** 2)));
    const A = loft(THREE, pts, (t) => lerp(0.017, 0.0075, Math.sqrt(t)) + knot(t), L(lod, 8, 4, 3), L(lod, 26, 7, 3), { ref: [0, 0, 1], flip });
    region(A.g, R.arm);
    // (v along the arm to 0.83 of the arm's region; the fingers take the rest)
    { const uv = A.g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, R.arm[1] + (uv.getY(i) - R.arm[1]) * 0.83); }
    K.skin(A.g, page, (i) => {
      const t = A.s[i], u = 'uarm_' + side, f = 'farm_' + side, hd = 'hand_' + side;
      if (t < tE - 0.05) return { [u]: 1 };
      if (t < tE + 0.03) { const k = (t - tE + 0.05) / 0.08; return norm4({ [u]: 1 - k, [f]: k }); }
      if (t < 0.96) return { [f]: 1 };
      return norm4({ [f]: (1 - t) / 0.04, [hd]: (t - 0.96) / 0.04 + 0.001 });
    }, { label: 'arms' });
    const nf = L(lod, 4, 2, 0);
    for (let f = 0; f < nf; f++) {
      // spread round the wrist: three in front, a thumb inward; each bent twice, a little curled
      const th = nf === 4 && f === 3, sp = th ? 0 : nf === 4 ? (f - 1) * 0.5 : (f - 0.5) * 0.6, ln = th ? 0.034 : 0.05 + (f === 1 ? 0.008 : 0);
      const ox = th ? -s * 0.008 : Math.sin(sp) * 0.008 * s, oz = th ? 0.006 : 0.004 + Math.cos(sp) * 0.004;
      const p0 = [h[0] + ox, h[1] - 0.004, h[2] + oz], dx = th ? -s * 0.4 : Math.sin(sp) * 0.25 * s, dz = th ? 0.5 : 0.3;
      const p1 = [p0[0] + dx * ln * 0.45, p0[1] - ln * 0.45, p0[2] + dz * ln * 0.3], p2 = [p1[0] + dx * ln * 0.3, p1[1] - ln * 0.35, p1[2] + dz * ln * 0.5 + 0.006], p3 = [p2[0] + dx * ln * 0.1, p2[1] - ln * 0.2, p2[2] + ln * 0.3];
      const F = loft(THREE, [p0, p1, p2, p3], (t) => lerp(0.004, 0.0013, t) + 0.0012 * Math.exp(-(((t - 0.45) / 0.08) ** 2)), 3, L(lod, 5, 2), { ref: [0, 0, 1], flip });
      { const uv = F.g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), 0.83 + uv.getY(i) * 0.17); }
      region(F.g, R.arm);
      K.skin(F.g, page, (i) => { const t = F.s[i]; return t < 0.15 ? { ['hand_' + side]: 1 } : norm4({ ['hand_' + side]: Math.max(0, 0.4 - t), ['fing_' + side]: t }); }, { label: 'fingers' });
    }
    if (nf === 0) K.mesh(region(new THREE.ConeGeometry(0.01, 0.045, 3), R.arm), page, { bone: 'hand_' + side, pos: [0, -0.024, 0.006], rot: [PI, 0, 0], label: 'fingers' });
  }

  // the head: a knot of old bark, a little long and gnarled at the chin, the brow drawn forward over two deep hollows
  {
    const ws = L(lod, 24, 8, 6), hs = L(lod, 18, 6, 5), g = new THREE.SphereGeometry(1, ws, hs), P = g.attributes.position;
    const eyeD = (sx) => new THREE.Vector3(sx * Math.sin(0.44) * Math.cos(0.16), Math.sin(0.16), Math.cos(0.44) * Math.cos(0.16));
    const E = [eyeD(1), eyeD(-1)], browD = new THREE.Vector3(0, Math.sin(0.5), Math.cos(0.5)), v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) {
      v.set(P.getX(i), P.getY(i), P.getZ(i)).normalize();
      let r = 1 + 0.07 * (vnoise(v.x * 3 + 5, v.y * 3 + v.z * 2) - 0.5) * 2;
      for (const e of E) { const ang = Math.acos(clamp(v.dot(e), -1, 1)); r -= (lod === 2 ? 0.2 : 0.42) * Math.exp(-((ang / 0.31) ** 2)); }
      r += 0.1 * Math.exp(-((Math.acos(clamp(v.dot(browD), -1, 1)) / 0.35) ** 2)) * (1 - Math.abs(v.x) * 1.5);
      // knots: one high on the left of the crown, one low on the right cheek
      r += 0.16 * Math.exp(-((v.distanceTo(new THREE.Vector3(0.6, 0.55, -0.2).normalize()) / 0.3) ** 2)) + 0.12 * Math.exp(-((v.distanceTo(new THREE.Vector3(-0.75, -0.35, 0.4).normalize()) / 0.25) ** 2)) + 0.08 * Math.exp(-((v.distanceTo(new THREE.Vector3(0.45, -0.6, 0.6).normalize()) / 0.2) ** 2));
      let x = v.x * r * 0.054, y = v.y * r * 0.062, z = v.z * r * 0.058;
      if (y < 0 && z > 0) { y *= 1 + 0.35 * z / 0.058; z += 0.01 * (-y / 0.06); }
      P.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals(); region(g, R.head);
    K.mesh(g, page, { bone: 'head', pos: [0, 0.058, 0.018], label: 'head' });
    // the light in the hollows: faint by day, clearer at night (on the eyes bone, which the death and the sink close)
    const glow = M.glow(0xd6f590, 0.95, { night: 1.6 });
    for (const e of E) K.mesh(lod === 0 ? new THREE.IcosahedronGeometry(0.0072, 0) : new THREE.OctahedronGeometry(0.0072, 0), glow, { bone: 'eyes', pos: sub([e.x * 0.054 * 0.66, 0.44 + 0.058 + e.y * 0.062 * 0.66, 0.012 + 0.018 + e.z * 0.058 * 0.66], J.eyes), label: 'eyes' });
  }
  // the cowl: outside and lining, on the head
  {
    const n = L(lod, 22, 7, 5), rows = L(lod, 14, 5, 3), hb = J.head;
    for (const lin of lod === 2 ? [false] : [false, true]) {
      const P = [], UV = [], H = [], I = [];
      for (let j = 0; j <= rows; j++) for (let k = 0; k <= n; k++) {
        const h = j / rows, a = k / n, p = cowlAt(h, a, lin ? 0.003 : 0);
        P.push(p[0] + hb[0], p[1] + hb[1], p[2] + hb[2]); UV.push(a, h); H.push(h);
      }
      for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) { const a = j * (n + 1) + k, b = a + n + 1; if (lin !== flip) I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
      region(g, lin ? R.lining : R.cowl);
      // (at LOD 2 the outside alone, drawn on both sides)
      K.skin(g, lod === 2 ? page2 : page, () => ({ head: 1 }), { label: 'cowl' });
    }
    // the cord from the back of the crown, knotted, with a bead of wood at its end
    if (lod < 2) {
      const c1 = J.cord_1, c2 = J.cord_2, tip = [c2[0] + 0.008, c2[1] - 0.045, c2[2] - 0.012];
      const C = loft(THREE, [c1, c2, tip], () => 0.0035, 3, L(lod, 6, 3), { flip });
      region(C.g, R.cord);
      K.skin(C.g, page, (i) => { const t = C.s[i]; return t < 0.5 ? norm4({ cord_1: 1 - t, cord_2: t }) : { cord_2: 1 }; }, { label: 'cord' });
      K.mesh(region(new THREE.IcosahedronGeometry(0.009, 0), R.cord), page, { bone: 'cord_2', pos: sub(tip, c2), label: 'cord' });
    }
  }

  // the basket: woven wicker, a little too big for it, flattened against its back and tipped back; coal heaped in it
  // while it carries (load_coal is shown by the carry clip), the aether as a glowing bud in it (variant 'aether')
  {
    const prof = [[0.001, -0.072], [0.072, -0.076], [0.098, -0.05], [0.108, -0.005], [0.111, 0.04], [0.116, 0.068], [0.103, 0.072], [0.1, 0.04], [0.092, -0.02], [0.06, -0.062], [0.001, -0.064]];
    const pr = lod === 2 ? [prof[0], prof[3], prof[5], prof[6], prof[10]] : lod === 1 ? [prof[0], prof[2], prof[4], prof[5], prof[6], prof[8], prof[10]] : prof;
    const g = region(new THREE.LatheGeometry(pr.map((p) => new THREE.Vector2(p[0], p[1])), L(lod, 22, 8, 5)), R.basket);
    K.mesh(g, page, { bone: 'basket', rot: [0.22, 0, 0], scale: [1, 1, 0.82], label: 'basket' });
    const coal = M.custom({ name: 'sprig.coal', color: 0x1c1a1c, rough: 0.7, metal: 0.1 });
    for (let i = 0; i < L(lod, 7, 2, 0); i++) { const a = i * 2.4, r = i ? 0.05 : 0; K.mesh(new THREE.IcosahedronGeometry(0.03 - i * 0.0015, 0), coal, { bone: 'load_coal', pos: [Math.cos(a) * r, i ? 0.0 : 0.014, Math.sin(a) * r * 0.75], rot: [a, a * 0.7, 0], label: 'coal' }); }
    K.mesh(new THREE.IcosahedronGeometry(0.048, lod === 0 ? 1 : 0), M.glow(0x8ff0d8, 1.2, { night: 2.4 }), { bone: 'basket', pos: [0, 0.07, 0], scale: [1, 0.8, 0.85], variant: 'aether', label: 'aether' });
  }
  // the hook: a short handle bound in cord, a curved blade of old bone, in the right hand's fingers (26 Dec, the
  // owner: weapons and tools a little bigger and thicker so they read: a quarter larger about the grip, a third thicker)
  const HK = 1.25, HW = 1.3;
  if (lod < 2) {
    const hb = J.hand_R, hp = [hb[0], hb[1] - 0.035, hb[2]];
    const hd = loft(THREE, [[0, 0, -0.02], [0, 0.003, 0.03], [0, 0.006, 0.062]].map((p) => [p[0] * HK + hp[0], p[1] * HK + hp[1], p[2] * HK + hp[2]]), () => 0.0065 * HW, L(lod, 5, 4), 2, { ref: [1, 0, 0], flip });
    region(hd.g, R.cord); K.mesh(hd.g, page, { bone: 'hand_R', space: 'model', label: 'hook' });
    const bl = [[0, 0.006, 0.06], [0, 0.03, 0.09], [0, 0.062, 0.1], [0, 0.088, 0.088], [0, 0.098, 0.062], [0, 0.092, 0.042]].map((p) => [p[0] * HK + hp[0], p[1] * HK + hp[1], p[2] * HK + hp[2]]);
    const B = loft(THREE, bl, (t) => lerp(0.009 * HW, 0.0012 * HW, Math.pow(t, 0.8)), L(lod, 5, 3), L(lod, 10, 4), { ref: [1, 0, 0], sx: 0.35, flip });
    region(B.g, R.bone); K.mesh(B.g, page, { bone: 'hand_R', space: 'model', label: 'hook' });
  } else K.mesh(region(new THREE.TorusGeometry(0.045 * HK, 0.006 * HW, 3, 3, PI), R.bone), page, { bone: 'hand_R', pos: [0, 0.01, 0.08 * HK], rot: [0, PI / 2, 0], label: 'hook' });
  // the light at the wisp's tip
  if (lod < 2) K.mesh(new THREE.IcosahedronGeometry(0.012, 0), M.glow(0xd8ffb0, 1.4, { night: 2.6 }), { bone: 'wlight', label: 'wisp light' });
  return {};
}

// ---- motion: every bone from rest, by clip
// a curve through keys [[phase, value], ...] (smooth between them, wrapping when loop)
function key(K, u, loop = true) {
  if (loop) u = ((u % 1) + 1) % 1;
  if (u <= K[0][0]) return K[0][1];
  for (let i = 0; i < K.length - 1; i++) if (u <= K[i + 1][0]) return lerp(K[i][1], K[i + 1][1], sm((u - K[i][0]) / (K[i + 1][0] - K[i][0])));
  return K[K.length - 1][1];
}
// the head's look round in the idle (yaw, and a cock of the head aside), and its lag in the cord
const LOOK = [[0, 0], [0.12, 0], [0.2, 0.65], [0.36, 0.6], [0.44, -0.55], [0.6, -0.5], [0.66, 0.1], [0.84, 0.15], [0.94, 0], [1, 0]];
const COCK = [[0, 0], [0.62, 0], [0.7, 0.38], [0.84, 0.34], [0.92, 0], [1, 0]];
export function pose(P, clip, phase) {
  const B = P.B, w = phase * TAU, u = phase;
  const set = (n, rx = 0, ry = 0, rz = 0, d = [0, 0, 0], s = 1) => { const b = B[n]; if (!b) return; b.rotation.set(rx, ry, rz); b.position.set(b.userData.p0.x + d[0], b.userData.p0.y + d[1], b.userData.p0.z + d[2]); b.scale.setScalar(s); };
  for (const n in J) set(n);
  // the wisp trails: each bone a little behind the one above
  const wisp = (k, sway, lift = 0) => { set('wisp_1', 0.12 * k + lift, 0, sway * Math.sin(w)); set('wisp_2', 0.18 * k + lift * 0.8, 0, sway * 1.3 * Math.sin(w - 0.9)); set('wisp_3', 0.22 * k + lift * 0.6, 0, sway * 1.6 * Math.sin(w - 1.8)); };
  // the cord: streaming back by lift, swung aside by yaw, bobbing
  const tail = (lift, yaw, bob = 0) => { set('cowl', 0, yaw * 0.5, 0); set('cord_1', lift + bob, 0, yaw * 1.2); set('cord_2', lift * 0.6 + bob * 1.6, 0, yaw * 1.5); };
  const fing = (l, r) => { set('fing_L', l); set('fing_R', r); };
  set('load_coal', 0, 0, 0, [0, 0, 0], clip === 'carry' ? 1 : 0.0001);
  if (clip === 'walk' || clip === 'carry') {
    const c = clip === 'carry', bob = Math.sin(2 * w);
    set('body', c ? 0.18 : 0.34, 0, 0.05 * Math.sin(w), [0, 0.012 * bob + 0.01, 0]);
    set('torso', c ? 0.02 : 0.06, 0.08 * Math.sin(w), 0);
    set('head', c ? -0.12 : -0.32, 0.06 * Math.sin(w - 0.5), 0);
    tail(0.35 + 0.1 * bob, 0.15 * Math.sin(w - 1), 0);
    if (c) { set('uarm_L', -0.45, 0, -0.3); set('farm_L', -1.2, 0, 0); set('hand_L', -0.3); set('uarm_R', -0.45, 0, 0.3); set('farm_R', -1.2, 0, 0); set('hand_R', -0.3); fing(-1.0, -1.0); }
    else { set('uarm_L', 0.5 + 0.22 * Math.sin(w), 0, 0.22); set('farm_L', -0.25 + 0.1 * Math.sin(w - 0.6), 0, 0); set('hand_L', 0.3 + 0.15 * Math.sin(w - 1.2)); set('uarm_R', 0.5 - 0.22 * Math.sin(w), 0, -0.22); set('farm_R', -0.35 - 0.1 * Math.sin(w - 0.6), 0, 0); set('hand_R', 0.15 - 0.1 * Math.sin(w - 1.2)); fing(0.25, -0.5); }
    wisp(1, 0.2, c ? 0.5 : 0.8);
    return;
  }
  if (clip === 'attack') {
    // wind-up to 0.25 (the hook raised high and back), the cut by 0.31, follow-through and overshoot, settled by 0.8
    const up = u < 0.25 ? sm(u / 0.25) : u < 0.31 ? 1 - 2.2 * sm((u - 0.25) / 0.06) : -1.2 + 1.2 * sm((u - 0.31) / 0.49);
    const cut = Math.max(0, -up), raise = Math.max(0, up);
    set('body', 0.1 - 0.12 * raise + 0.35 * cut, 0.35 * raise - 0.45 * cut, 0, [0, 0.01 * raise, 0.06 * cut]);
    set('torso', -0.1 * raise + 0.2 * cut, 0.25 * raise - 0.3 * cut, 0);
    set('head', -0.15 + 0.1 * raise, -0.2 * raise + 0.2 * cut, 0);
    tail(-0.1 * raise + 0.3 * cut, -0.3 * raise + 0.4 * cut);
    set('uarm_R', -2.4 * raise - 0.4 * cut, 0, -0.3 - 0.4 * raise + 0.6 * cut); set('farm_R', -0.9 * raise - 0.2, 0, 0); set('hand_R', 0.4 * raise - 0.5 * cut);
    set('uarm_L', 0.3 * raise - 0.6 * cut, 0, 0.45); set('farm_L', -0.6, 0, 0); set('hand_L', -0.2);
    fing(-0.4 - 0.4 * cut, -1.1);
    wisp(1, 0.1, 0.25 * cut);
    return;
  }
  if (clip === 'work_coal') {
    // two short sharp blows a loop at a seam low in front: a slow lift, a quick strike, a little recoil; the left
    // hand braced on the seam
    const q = (u * 2) % 1, lift = q < 0.6 ? sm(q / 0.6) : q < 0.72 ? 1 - sm((q - 0.6) / 0.12) : -0.15 * Math.sin((q - 0.72) / 0.28 * PI), down = q >= 0.66 && q < 0.85 ? 1 : 0;
    set('body', 0.48 + 0.08 * down, 0, 0, [0, -0.03 - 0.012 * down, 0]);
    set('torso', 0.12 + 0.12 * (1 - lift), -0.1 + 0.08 * lift, 0); set('head', -0.05, 0.1 * lift, 0);
    tail(0.2, 0.05 * Math.sin(w * 2), -0.2 * down);
    set('uarm_R', -0.5 - 1.3 * lift, 0, -0.25); set('farm_R', -0.3 - 0.7 * lift, 0, 0); set('hand_R', 0.3 - 0.6 * lift);
    set('uarm_L', -0.95, 0, 0.2); set('farm_L', -0.45, 0, 0); set('hand_L', 0.3); fing(-0.6 - 0.15 * down, -1.1);
    wisp(0.6, 0.12, 0.2);
    return;
  }
  if (clip === 'work_aether') {
    // hands cupped over the vent, circling slowly and drawing it in, the fingers fluttering; the body rising and
    // sinking with it
    const c = Math.sin(w), s = Math.cos(w);
    set('body', 0.35, 0, 0.05 * c, [0, 0.02 * s - 0.01, 0]);
    set('torso', 0.1, 0.05 * c, 0); set('head', 0.15 + 0.05 * s, 0.1 * c, 0); tail(0.05 * s, -0.08 * c, 0);
    set('uarm_L', -1.1 + 0.15 * s, 0, 0.3 + 0.12 * c); set('farm_L', -0.6 + 0.2 * c, 0, 0); set('hand_L', -0.3, 0, 0.4);
    set('uarm_R', -1.1 - 0.15 * s, 0, -0.3 + 0.12 * c); set('farm_R', -0.6 - 0.2 * c, 0, 0); set('hand_R', -0.3, 0, -0.4);
    fing(-0.5 + 0.25 * Math.sin(w * 6), -0.5 + 0.25 * Math.sin(w * 6 + 1.5));
    wisp(0.4, 0.2, 0);
    return;
  }
  if (clip === 'work') {
    // quick precise picking: each hand darts down in turn, pinches (the fingers closing) and draws back; the head
    // bent over the work, following the hands
    const pk = (q) => { q = ((q % 1) + 1) % 1; return q < 0.25 ? sm(q / 0.25) : q < 0.4 ? 1 : 1 - sm((q - 0.4) / 0.2); };
    const a = pk(u * 2), b = pk(u * 2 + 0.5), pa = ((u * 2) % 1) > 0.25 && ((u * 2) % 1) < 0.45 ? 1 : 0, pb = ((u * 2 + 0.5) % 1) > 0.25 && ((u * 2 + 0.5) % 1) < 0.45 ? 1 : 0;
    set('body', 0.5, 0.12 * (a - b), 0, [0, -0.03 + 0.008 * (a + b), 0]);
    set('torso', 0.15, 0.1 * (a - b), 0); set('head', 0.05, 0.2 * (a - b), 0); tail(0.05, -0.12 * (a - b), 0);
    set('uarm_L', -0.5 - 0.6 * a, 0, 0.2); set('farm_L', -0.3 - 0.4 * a, 0, 0); set('hand_L', 0.2 + 0.3 * a);
    set('uarm_R', -0.5 - 0.6 * b, 0, -0.2); set('farm_R', -0.3 - 0.4 * b, 0, 0); set('hand_R', 0.2 + 0.3 * b);
    fing(-0.2 - 0.9 * pa, -0.6 - 0.5 * pb);
    wisp(0.6, 0.15, 0.15);
    return;
  }
  if (clip === 'hit') {
    const k = Math.sin(clamp(u / 0.4) * PI) * (1 - u * 0.5);
    set('body', -0.35 * k, 0, 0.15 * k, [0, 0.015 * k, -0.04 * k]); set('torso', -0.15 * k); set('head', -0.3 * k); tail(-0.5 * k, 0);
    set('uarm_L', 0.4 * k, 0, 0.4 * k); set('farm_L', -0.3); set('uarm_R', 0.4 * k, 0, -0.4 * k); set('farm_R', -0.3); fing(0.4 * k, -1.0);
    set('eyes', 0, 0, 0, [0, 0, 0], 1 - 0.5 * k);
    wisp(1, 0.05, 0.3 * k);
    return;
  }
  if (clip === 'death') {
    // a jolt, the lights in the hollows flicker and go out, then it drops out of the air and comes apart into a heap
    // of twigs and leaves: the body folds forward onto the ground squashed, the head rolls off, the arms splay like
    // dropped twigs, the basket tips over, the wisp coils under it; a small bounce and it settles
    const j = Math.sin(clamp(u / 0.15) * PI), f = sm((u - 0.12) / 0.4), g = sm((u - 0.35) / 0.35), bn = Math.sin(clamp((u - 0.52) / 0.2) * PI) * 0.5;
    const eye = u < 0.1 ? 1 : u < 0.3 ? (Math.sin(u * 140) > 0 ? 0.6 : 0.2) * (1 - (u - 0.1) / 0.2) : 0.0001;
    set('eyes', 0, 0, 0, [0, 0, 0], eye); set('wlight', 0, 0, 0, [0, 0, 0], Math.max(0.0001, 1 - sm((u - 0.2) / 0.4)));
    set('body', 1.35 * f - 0.1 * bn, 0.3 * f, 0.15 * f, [0, 0.03 * j - (LIFT - 0.06) * f + 0.015 * bn, -0.04 * f], 1 - 0.2 * f);
    set('torso', 0.15 * g, 0, -0.2 * g, [0, 0, 0], 1 - 0.1 * g);
    set('head', -0.2 * g, 0.3 * g, 0.9 * g, [0.02 * g, 0, 0.01 * g]);
    tail(0.3 * g, 0.4 * g);
    set('uarm_L', -0.4 * j + 0.3 * f, 0, 0.3 + 1.2 * g); set('farm_L', -0.7 * g, 0, 0.5 * g); set('hand_L', 0.5 * g);
    set('uarm_R', -0.4 * j + 0.5 * f, 0, -0.3 - 1.3 * g); set('farm_R', -0.6 * g, 0, -0.4 * g); set('hand_R', 0.4 * g);
    fing(0.6 * g, 0.3 * g);
    set('basket', 0.2 * g, 0, 0.5 * g, [0.02 * g, 0, 0.01 * g]);
    set('wisp_1', -0.6 * f, 0, 0.8 * g); set('wisp_2', -1.0 * f, 0, 0.9 * g); set('wisp_3', -1.2 * f, 0, 1.0 * g);
    return;
  }
  if (clip === 'sink') {
    // it curls round itself (the arms wrapping in, the head bowed, the lights dimming) and sinks, turning, into the
    // ground where it gives itself
    const c = sm(u / 0.5), d = sm((u - 0.2) / 0.8);
    set('eyes', 0, 0, 0, [0, 0, 0], Math.max(0.0001, 1 - sm((u - 0.3) / 0.4))); set('wlight', 0, 0, 0, [0, 0, 0], Math.max(0.0001, 1 - sm((u - 0.2) / 0.4)));
    set('body', 0.4 * c, TAU * 0.5 * d, 0, [0, -0.62 * d, 0], 1 - 0.4 * d);
    set('torso', 0.3 * c); set('head', 0.7 * c); tail(0.3 * c, 0);
    set('uarm_L', -1.0 * c, 0, -0.5 * c); set('farm_L', -1.4 * c); set('uarm_R', -1.0 * c, 0, 0.5 * c); set('farm_R', -1.4 * c); fing(-1.2 * c, -1.2 * c);
    set('wisp_1', -0.4 * c, 0, 0.6 * c); set('wisp_2', -0.8 * c, 0, 0.6 * c); set('wisp_3', -1.0 * c, 0, 0.6 * c);
    return;
  }
  // idle: the float's slow bob and sway; the head turning to look about (left, a hold, right, a hold) and cocking
  // aside; the fingers flexing slowly with a quick twitch; the cord and the wisp lagging
  const bob = Math.sin(w * 2), look = key(LOOK, u), lag = key(LOOK, u - 0.05) - look, cock = key(COCK, u);
  set('body', 0.07 + 0.03 * Math.sin(w * 2 + 0.5), 0.08 * look, 0.04 * Math.sin(w), [0, 0.016 * bob, 0]);
  set('torso', 0.03 * bob, 0.15 * look, 0.02 * Math.sin(w));
  set('head', -0.04 + 0.05 * Math.sin(w * 2 - 0.4), 0.6 * look, 0.05 * look + 0.4 * cock);
  tail(0.05 * Math.sin(w * 2 - 1.2), 1.2 * lag, 0.08 * Math.sin(w * 2 - 1.6));
  set('uarm_L', 0.06 + 0.06 * Math.sin(w * 2 - 0.6), 0, 0.12); set('farm_L', -0.25, 0, 0); set('hand_L', 0.1 + 0.08 * Math.sin(w * 2 - 1.0));
  set('uarm_R', 0.02 + 0.06 * Math.sin(w * 2 - 0.3), 0, -0.14); set('farm_R', -0.35, 0, 0); set('hand_R', 0.05);
  const tw = Math.exp(-(((u - 0.52) / 0.02) ** 2));
  fing(-0.25 - 0.2 * Math.sin(w * 2) - 0.5 * tw, -0.9);
  wisp(0.4, 0.22, 0.05 * bob);
}
