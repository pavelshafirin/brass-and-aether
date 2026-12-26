// Coats and wings: body fur, fur lock cards, feathered wings and tails, body plumage, insect wings and the dragon's
// membrane wing, as parts of a model (court_base.js: part(K, o) -> { sockets, bones, ... }). COURT.md lists each.
//
// Moving sub-parts are bones the part makes; the part returns their names (and what its pose helper needs), the model
// keeps that in build()'s `data` and calls the helper from pose(): featherWingPose(P, wing, k), featherTailPose,
// insectWingPose, membraneWingPose. Each helper turns the bones from their rest (bones start each sample at rest).
// Soft parts (a body's coat, the dragon's membrane) are skins: give o.weights(x, y, z) -> { bone: w } in model
// space (the body's own weights, so the coat bends with it), or o.bone for a rigid part.
import { TAU, PI, clamp, lerp, smooth, rng, hash, noise3, fbm3, L, CPAL, Batch, begin, pivot, inParent, sweep, strip, col, mixc, paintVC, ringPath, skinGeo, geom } from './court_base.js';
import { mats } from './court_mat.js';
import { featherUV } from './court_tex.js';

// turn a bone from its rest by Euler angles (in its rest frame); order as THREE.Euler's
export function turn(P, bone, x = 0, y = 0, z = 0, order = 'XYZ') {
  const T = P.K.THREE, q = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, order));
  P.B[bone].quaternion.multiply(q);
}
// record a batch as a rigid part on the part's bone, or as a skin when o.weights is given (model space)
function put(B, Pt, o, label, shadow = true) {
  if (o.weights) B.skin(Pt, (i, x, y, z) => o.weights(x, y, z), { label, shadow });
  else B.flush(Pt, { label, shadow });
}

// ---------------------------------------------------------------- coat colours
// A coat pattern is fn(x, y, z, nx, ny, nz) -> THREE.Color for vertex colours. coat(K, 'wolf' | 'boar' | 'mantle' |
// 'moth', { tone, seed, saddle, belly }) makes one from the kit's fur colours: agouti grey, a dark saddle down the
// spine (where the normal points up), pale underparts and legs, mottling so no two hands-breadths match.
export function coat(K, kind = 'wolf', o = {}) {
  const C = (h) => col(K, h), n3 = noise3(o.seed || 5);
  const P = {
    wolf: { mid: 0x958a7c, dark: 0x2e2a27, pale: 0xece4d2, warm: 0xb39672 },
    grey: { mid: 0x8a8a88, dark: 0x3c3c3e, pale: 0xd6d6d2, warm: 0x9a948a },
    brown: { mid: 0x7a6048, dark: 0x30241a, pale: 0xc8b090, warm: 0x8a6440 },
    boar: { mid: 0x4e4036, dark: 0x241c16, pale: 0x8a7a66, warm: 0x5e4630 },
    mantle: { mid: 0x6e665c, dark: 0x2e2a26, pale: 0xc2b8a4, warm: 0x8a7458 },
    moth: { mid: 0xb0a890, dark: 0x5a5444, pale: 0xe8e2d0, warm: 0xc0a880 },
  }[kind] || {};
  const mid = C(P.mid), dark = C(P.dark), pale = C(P.pale), warm = C(P.warm);
  const saddle = o.saddle ?? 0.75, belly = o.belly ?? 0.9, tone = o.tone ?? 1;
  return (x, y, z, nx, ny, nz) => {
    const m = fbm3(n3, x * 9, y * 9, z * 9, 3), m2 = n3(x * 30 + 3, y * 30, z * 30);
    let c = mixc(mid, warm, smooth((m - 0.45) * 3) * 0.6);
    c = mixc(c, dark, smooth((ny - 0.45) / 0.4) * saddle * (0.7 + m * 0.6));           // the saddle along the top
    c = mixc(c, pale, smooth((-ny - 0.15) / 0.5) * belly);                                // pale underside
    if (o.legsPale !== false && o.legY !== undefined) c = mixc(c, pale, smooth((o.legY - y) / 0.08) * 0.7);
    if (o.extra) c = o.extra(c, x, y, z, nx, ny, nz);
    return c.multiplyScalar(tone * (0.88 + m2 * 0.24));
  };
}
// furBody(K, { bone | weights, rings, coat: fn | name, coatOpt, rep, seg, steps, up, pos, rot }): the body skin with
// the painted coat (hair running along the rings' path, from the first ring to the last) and a vertex colour
// pattern. Rings are in the part's frame. Returns { path, sockets: {}, bones: {} }.
export function furBody(K, o = {}) {
  const Pt = begin(K, o, 'furBody'), lod = Pt.lod, M = mats(K), B = new Batch(K), nr = o.rings.length;
  const rep = o.rep || [3, 5];
  const g = skinGeo(K, o.rings, { seg: o.seg || L(lod, 22, 12, 7), steps: o.steps || L(lod, nr * 5, nr * 2, nr), uRep: rep[0], vRep: rep[1], up: o.up });
  paintVC(K, g, typeof o.coat === 'function' ? o.coat : coat(K, o.coat || 'wolf', o.coatOpt));
  B.raw(g, M.fur());
  put(B, Pt, o, Pt.label);
  return { path: g.userData.path, sockets: {}, bones: {} };
}

// ---------------------------------------------------------------- shell fur
// furCoat(K, o): the coat's depth and soft outline: copies of the body's surface pushed out along the normal, each
// alpha-tested against a strand-density layer that thins with height (court.shell0..3), so the outline is fuzzy and
// the coat has depth. Each shell leans back along the flow (toward the rings' end, or o.flow) and droops a little with
// height, and is darker at the roots and lighter at the tips. Options: as furBody's (rings, bone | weights, coat,
// coatOpt, up, s: [s0, s1]) and shells (8 / 3 / 0 by LOD), length (tiles, 0.022), lean (0.8: how far the tips lie
// back, in lengths), droop (0.3), rep ([u, v] strand tiles round and along), seg, steps.
// The rig cuts cutouts at a fixed alpha 0.42 without alpha-to-coverage, so the thinning is done by the four layers'
// own thresholds; with coverage (asked of the rig) the strands would also soften at their edges.
export function furCoat(K, o = {}) {
  const T = K.THREE, Pt = begin(K, o, 'furCoat'), lod = Pt.lod, M = mats(K), B = new Batch(K), nr = o.rings.length;
  // the four density layers are registered in every build, LOD 2 included: the page's layer set is the union of what
  // the builds register, and a layer missing from one of them draws plain
  for (let k = 0; k < 4; k++) M.shell(k, [1, 1]);
  const n = o.shells ?? L(lod, 6, 3, 0); if (!n) return { sockets: {}, bones: {} };
  const under = col(K, o.under ?? 0xd6c8ae), tipDark = o.tipDark ?? 0.5;
  const len = o.length ?? 0.022, lean = o.lean ?? 1.5, droop = o.droop ?? 0.35, rep = o.rep || [8, 12];
  const steps = o.steps || L(lod, nr * 2, nr, nr), seg = o.seg || L(lod, 12, 8, 6);
  const base = skinGeo(K, o.rings, { seg, steps, uRep: rep[0], vRep: rep[1], up: o.up, s: o.s });
  const path = base.userData.path, [s0, s1] = o.s || [0, 1], P = base.attributes.position, N = base.attributes.normal, n0 = P.count;
  const cf = typeof o.coat === 'function' ? o.coat : coat(K, o.coat || 'wolf', o.coatOpt);
  const fl = []; for (let i = 0; i <= steps; i++) { const t = path.at(lerp(s0, s1, i / steps)).t; fl.push(o.flow === 'back' ? t.clone().negate() : Array.isArray(o.flow) ? new T.Vector3(...o.flow) : t); }
  const cols = []; for (let v = 0; v < n0; v++) cols.push(cf(P.getX(v), P.getY(v), P.getZ(v), N.getX(v), N.getY(v), N.getZ(v)));
  for (let k = 1; k <= n; k++) {
    const t = k / n, g = base.clone(), Q = g.attributes.position, C = new Float32Array(n0 * 3), lenK = len * t;
    for (let v = 0; v < n0; v++) {
      const row = Math.floor(v / (seg + 1)), f = fl[row], nx = N.getX(v), ny = N.getY(v), nz = N.getZ(v), d = f.x * nx + f.y * ny + f.z * nz;
      const lx = f.x - nx * d, ly = f.y - ny * d, lz = f.z - nz * d;
      Q.setXYZ(v, P.getX(v) + nx * lenK + lx * lenK * lean, P.getY(v) + ny * lenK + ly * lenK * lean - droop * lenK * t, P.getZ(v) + nz * lenK + lz * lenK * lean);
      // agouti down the hair: pale warm underfur at the roots, the coat's colour along, dark guard-hair tips where the
      // coat is dark (the saddle), a little darker in the depth
      const c = mixc(under, cols[v], smooth(t * 1.7 - 0.1)), dk = tipDark * smooth((t - 0.7) / 0.3) * clamp(1.2 - (c.r + c.g + c.b) * 1.1);
      const sh = lerp(0.7, 1.08, t) * (1 - dk);
      C[v * 3] = c.r * sh; C[v * 3 + 1] = c.g * sh; C[v * 3 + 2] = c.b * sh;
    }
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.userData.keepNormals = true;
    B.raw(g, M.shell(Math.min(3, Math.floor((k - 1) / n * 4)), [1, 1]));
  }
  // the shells cast no shadow: in the shadow map they would cover the skin and every shell under them
  put(B, Pt, o, Pt.label, false);
  return { sockets: {}, bones: {} };
}

// ---------------------------------------------------------------- fur locks
// furShell(K, o): layered lock cards that break a coat's silhouette where it is long (ruff, hackles, mane, breeches,
// belly fringe, tail brush). The locks grow from a surface round a path (the body's rings, or a bare path with a
// radius), lie along the flow and lift off it, and carry the surface's normal, so they are lit like the skin under
// them and melt into it instead of reading as grass. Options:
//   bone | weights (as furBody; give the body's weights so the locks bend with it), pos, rot
//   rings (locks grow from that surface) or path ([[x,y,z]...]) + radius (number | fn(t))
//   s: [s0, s1] the stretch of the path (0..1) that grows locks; around: [a0, a1] angles round the path
//     (0 = side +x, PI/2 = up, PI = side -x, -PI/2 = down)
//   layers (3), length (tiles, number | fn(s, a)), width (lock half width, tiles), lift (0 flat .. 1 standing out),
//   flow: 'path' (toward the path's end) | 'back' (toward its start) | [x,y,z]; droop (tips bend down),
//   rows / cols (locks along and round at LOD 0), color: hex | coat fn, tone (per layer darkening), seed
// LOD 1 keeps half the locks (two layers, wider), LOD 2 a third (one layer). Returns { cards, sockets, bones }.
export function furShell(K, o = {}) {
  const T = K.THREE, V = T.Vector3, Pt = begin(K, o, 'furShell'), lod = Pt.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 11);
  const path = o.rings ? ringPath(K, o.rings, o.up) : null;
  const curve = path ? null : new T.CatmullRomCurve3(o.path.map((p) => new V(...p)));
  const radius = typeof o.radius === 'function' ? o.radius : () => (o.radius ?? 0.05);
  const upv = new V(...(o.up || [0, 1, 0]));
  const surf = (s, a) => {
    if (path) return path.surf(s, a);
    const p = curve.getPoint(s), t = curve.getTangent(s), side = new V().crossVectors(upv, t); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
    const up = new V().crossVectors(t, side).normalize(), n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a)).normalize();
    return { p: p.addScaledVector(n, radius(s)), n, t };
  };
  const [s0, s1] = o.s || [0, 1], [a0, a1] = o.around || [-PI, PI];
  const layers = o.layers ?? 3, rows0 = o.rows || 10, cols0 = o.cols || 8;
  const thin = L(lod, 0.6, 0.45, 0.3), rows = Math.max(2, Math.round(rows0 * thin)), cols = Math.max(1, Math.round(cols0 * thin)), nl = L(lod, layers, Math.min(layers, 2), 1);
  const steps = L(lod, 3, 2, 1);
  const lenf = typeof o.length === 'function' ? o.length : () => (o.length ?? 0.06);
  const colf = typeof o.color === 'function' ? o.color : null, base = col(K, o.color ?? CPAL.furGrey);
  const lift = o.lift ?? 0.35, droop = o.droop ?? 0.25, wid = (o.width ?? 0.03) * L(lod, 1, 1.3, 1.5);
  const A = { pos: [], nor: [], uv: [], cl: [], idx: [] };
  for (let l = 0; l < nl; l++) for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const s = lerp(s0, s1, (i + 0.5 + (R() - 0.5) * 0.8) / rows), a = lerp(a0, a1, (j + 0.5 + (l % 2) * 0.5 + (R() - 0.5) * 0.6) / cols);
    const q = surf(clamp(s), a), n = q.n, tg = q.t.clone();
    const fl = o.flow === 'back' ? tg.clone().negate() : Array.isArray(o.flow) ? new V(...o.flow) : tg.clone();
    fl.addScaledVector(n, -fl.dot(n)).normalize();
    const lk = 1 + l * 0.22, len = lenf(s, a) * lk * (0.8 + R() * 0.4) * (lod === 2 ? 1.15 : 1), w = wid * (0.8 + R() * 0.4);
    const dir = fl.clone().multiplyScalar(1 - lift).addScaledVector(n, lift + l * 0.08).normalize();
    const across = new V().crossVectors(n, fl).normalize();
    const root0 = q.p.clone().addScaledVector(n, -0.004 + l * 0.004).addScaledVector(fl, -len * 0.08);
    const tuft = Math.floor(R() * 4), u0 = tuft / 4 + 0.004, u1 = (tuft + 1) / 4 - 0.004;
    const c = colf ? colf(root0.x, root0.y, root0.z, n.x, n.y, n.z) : base.clone();
    c.multiplyScalar((1 - l * (o.tone ?? 0.06)) * (0.9 + R() * 0.2));
    const st = A.pos.length / 3;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, p = root0.clone().addScaledVector(dir, len * t);
      p.y -= droop * len * t * t;                              // gravity bends the tip down
      p.addScaledVector(n, Math.sin(t * PI) * len * 0.06);      // and the lock arches a little off the skin
      for (const sd of [-1, 1]) {
        const ww = w * (1 - t * 0.25);
        A.pos.push(p.x + across.x * ww * sd, p.y + across.y * ww * sd, p.z + across.z * ww * sd);
        A.nor.push(n.x, n.y, n.z); A.uv.push(sd < 0 ? u0 : u1, t * 0.98 + 0.01); A.cl.push(c.r, c.g, c.b);
      }
    }
    // wound so the card's front faces out of the skin (the side the rig lights with the given normal)
    for (let k = 0; k < steps; k++) { const a = st + k * 2; A.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = geom(K, A);
  B.raw(g, M.tuft());
  put(B, Pt, o, Pt.label);
  return { cards: A.pos.length / 12 / (steps + 1) * 2, sockets: {}, bones: {} };
}

// One feather card: a cambered strip from root to tip along `dir`, lying in the plane with normal `n`, mirrored for
// the left wing (flip). Pushes into the arrays; returns nothing. type: an atlas cell (court_tex FEATHER).
function featherCard(A, type, owl, root, dir, n, len, o = {}) {
  const { V } = A, cell = featherUV(type, owl), shape = { primary: 0.96, outer: 0.98, secondary: 0.78, tertial: 0.66, covert: 0.52, lesser: 0.34, tail: 0.92, body: 0.30 }[type];
  const cardLen = len / shape, w = cardLen * 0.125 * (o.wk || 1), steps = o.steps || 2;
  const across = new V().crossVectors(n, dir).normalize();
  if (o.flip) across.negate();
  const st = A.pos.length / 3, c = o.color;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps, p = root.clone().addScaledVector(dir, cardLen * t).addScaledVector(n, (o.curl || 0) * cardLen * t * t + (o.lift || 0) * t);
    for (const sd of [-1, 1]) {
      const cup = (o.cup ?? 0.08) * w;                     // vanes curve down a little at their edges (camber)
      A.pos.push(p.x + across.x * w * sd - n.x * cup, p.y + across.y * w * sd - n.y * cup, p.z + across.z * w * sd - n.z * cup);
      A.nor.push(n.x, n.y, n.z); A.uv.push(sd < 0 ? cell[0] + 0.002 : cell[2] - 0.002, lerp(cell[1], cell[3], t * 0.995 + 0.002)); A.cl.push(c.r, c.g, c.b);
      if (A.fan) A.fan.push(o.fan || 0);
    }
  }
  for (let k = 0; k < steps; k++) { const a = st + k * 2; A.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
}
// the feathers' material for a group: o.mat (a material, or fn(group) -> material), else the atlas (o.grey: in grey,
// for a tint of any colour), dyed in the owner's colour where o.dye = { groups: [...], amount } names the group
function featherMat(M, o, group) {
  if (o.mat) return typeof o.mat === 'function' ? o.mat(group) : o.mat;
  const dyed = o.dye && (o.dye.groups || []).includes(group);
  return M.feather({ grey: o.grey, team: dyed ? (o.dye.amount ?? 1) : 0 });
}
function cardArrays(K) { return { V: K.THREE.Vector3, pos: [], nor: [], uv: [], cl: [], idx: [], fan: [] }; }
// weights of a vertex between fan bones placed at xs (ascending |x|): the two that bracket x, linearly
function between(names, xs, x) {
  const n = xs.length; if (n === 1) return { [names[0]]: 1 };
  if (x <= xs[0]) return { [names[0]]: 1 }; if (x >= xs[n - 1]) return { [names[n - 1]]: 1 };
  let j = 0; while (x > xs[j + 1]) j++;
  const w = (x - xs[j]) / (xs[j + 1] - xs[j]); return { [names[j]]: 1 - w, [names[j + 1]]: w };
}
// featherWing(K, o): a bird's wing of feather cards, folding like a real one.
//   bone (the shoulder's parent bone), pos, rot: where the shoulder is; name: bone prefix
//   variant: 'eagle' (long, fingered primaries, dark) | 'owl' (broad, rounded, soft, barred)
//   side: 1 right (+x) | -1 left; arm: [humerus, forearm, hand] lengths (tiles); chord: wing depth at the
//   secondaries; primaries, secondaries (counts at LOD 0); tint (multiplies the painted feathers)
//   mat (a material for every feather, or fn(group)), grey (the grey atlas: tint gives the colour), dye: { groups,
//   amount } (groups dyed in the owner's colour: 'primaries', 'pcoverts', 'secondaries', 'coverts', 'tertials',
//   'scapulars'); pRest: five rest yaws (radians, about y) for the primary fan bones, so the hand's feathers can
//   fan out as fingers at rest (the feathers are laid along their bones' turned direction); under (the lining's
//   colour); lining: a material for it; underColor: the under-coverts' colour (grey feathers, times tint; default
//   cream on an owl, dark brown on an eagle)
// Besides the flight feathers and three covert rows (the coverts cross the wrist, each overlapping its neighbours by
// about a third), with closed: true it builds the underwing lining (a sheet from the body's side to the middle of the hand, its front
// on the arm bones and its back on the fan bones, so it folds with them), scapulars and tertials over the whole
// humerus, and filler feathers over the wrist where the two fans meet (off by default only so that wings which still
// make these themselves, as view3d/anim/bird_model.js did, do not get them twice).
// The wing is built spread (its rest pose) in the part's xz plane, y up, leading edge toward +z, the shoulder at the
// origin. Bones: humerus, forearm, hand (each turns about its y to fold), and fan bones the feathers swing on:
// five along the hand (primaries and their coverts), four along the forearm (secondaries and coverts), one for the
// tertials. Every feather is skinned between the two fan bones that bracket its root, so the fan closes smoothly.
// Returns { sockets: { shoulder, elbow, wrist, tip }, bones: { humerus, forearm, hand, primaries: [..], secondaries:
// [..], tertials }, wing (what featherWingPose needs: keep it in build()'s data) }.
export function featherWing(K, o = {}) {
  const T = K.THREE, V = T.Vector3, owl = o.variant === 'owl', sd = o.side ?? 1;
  const Pt = begin(K, o, 'featherWing'), lod = Pt.lod, M = mats(K), R = rng(o.seed || (owl ? 21 : 23));
  const [h, f, m] = o.arm || (owl ? [0.22, 0.32, 0.28] : [0.26, 0.38, 0.34]);
  const chord = o.chord || (owl ? 0.42 : 0.36);
  const nP = L(lod, o.primaries || 10, owl ? 9 : 10, 6), nS = L(lod, o.secondaries || (owl ? 14 : 12), 8, 4), nT = L(lod, 4, 3, 0);
  const tint = col(K, o.tint ?? 0xffffff), steps = L(lod, 3, 1, 1), up = new V(0, 1, 0);
  const hum = pivot(K, Pt, [0, 0, 0], 'humerus'), fore = pivot(K, hum, [h * sd, 0, 0], 'forearm'), hand = pivot(K, fore, [f * sd, 0, 0], 'hand');
  // fan bones: where they sit along their arm bone (|x|), fixed so every LOD has the same skeleton
  const pX = [0, 1, 2, 3, 4].map((j) => lerp(0.02, m * 0.98, Math.pow(j / 4, 0.85)));
  const sX = [0, 1, 2, 3].map((j) => lerp(0.03, f * 0.98, j / 3));
  const pR = o.pRest || [0, 0, 0, 0, 0], pB = pX.map((x, j) => pivot(K, hand, [x * sd, 0, 0], 'p' + j, [0, pR[j], 0]).bone), sB = sX.map((x, j) => pivot(K, fore, [x * sd, 0, 0], 's' + j).bone);
  const tB = pivot(K, hum, [h * 0.75 * sd, 0, 0], 't0').bone;
  const groups = [];
  const group = (arm, name, bones, xs) => { const A = cardArrays(K); Object.assign(A, { name, arm, bones, xs, wt: [] }); groups.push(A); return A; };
  const gP = group(hand, 'primaries', pB, pX), gH = group(hand, 'pcoverts', pB, pX), gS = group(fore, 'secondaries', sB, sX), gC = group(fore, 'coverts', sB, sX), gT = group(hum, 'tertials', [tB], [0]);
  const brown = (k) => tint.clone().multiplyScalar(k);
  // a feather in its arm bone's frame: root at x along the bone, pointing back (-z) when spread
  function add(A, type, x, len, fan, o2 = {}) {
    // o2.jit: how irregular (0..1): each feather's root a little forward or back, its length, width, turn and tone a
    // little off its neighbours', so a row overlaps the next by a varying amount and no two tiles repeat exactly
    const j = o2.jit || 0, rz = j ? (R() - 0.5) * 0.1 * chord * j : 0, rl = j ? 1 + (R() - 0.5) * 0.24 * j : 1, rw = j ? 1 + (R() - 0.5) * 0.3 * j : 1, ry = j ? (R() - 0.5) * 0.16 * j : 0;
    const rootP = new V(x * sd, o2.y || 0, (o2.z || 0) + rz), st = A.pos.length / 3, w0 = between(A.bones, A.xs, x);
    // (on the hand, along the direction its fan bones are turned to at rest)
    let yaw = ry * sd; if (A.bones === pB && !o2.noYaw) for (const b in w0) yaw += w0[b] * pR[pB.indexOf(b)];
    featherCard(A, type, owl, rootP, new V(-Math.sin(yaw), 0, -Math.cos(yaw)), up, len * rl, { flip: sd < 0, steps: o2.steps || steps, color: brown((o2.k || 1) * (0.88 + R() * (0.12 + 0.1 * j)) * (o2.rowK || 1)), cup: 0.1, curl: o2.curl ?? -0.02, wk: (owl ? 1.12 : 1) * rw, fan });
    for (let v = st; v < A.pos.length / 3; v++) A.wt[v] = w0;
  }
  // primaries: from the wrist to the hand's tip, the outer ones longest on an eagle (fingered), rounded on an owl
  for (let i = 0; i < nP; i++) {
    const k = i / Math.max(1, nP - 1), x = lerp(0.02, m * 0.98, Math.pow(k, 0.85));
    const len = chord * (owl ? lerp(1.05, 1.2, Math.sin(k * PI * 0.8)) : lerp(1.05, 1.45, Math.sin(k * PI * 0.62)));
    add(gP, k > 0.62 && !owl ? 'primary' : k > 0.85 ? 'outer' : 'primary', x, len, k, { y: -0.004 * i, z: chord * 0.04, k: owl ? 0.95 : lerp(1, 0.8, k) });
  }
  // secondaries along the forearm, all much the same length; tertials over the elbow
  for (let i = 0; i < nS; i++) { const k = i / Math.max(1, nS - 1), x = lerp(f * 0.98, 0.03, k); add(gS, 'secondary', x, chord * (0.92 + 0.06 * Math.sin(k * PI)), k, { y: 0.004 * i, z: chord * 0.08, jit: 0.35 }); }
  for (let i = 0; i < nT; i++) { const k = i / Math.max(1, nT - 1); add(gT, 'tertial', lerp(h * 0.95, h * 0.55, k), chord * lerp(0.85, 0.65, k), k, { y: 0.03 + 0.004 * i, z: chord * 0.02, jit: 0.5 }); }
  // coverts in rows over the secondaries and primaries (greater, median, lesser): each row shorter, higher, forward
  const rowsC = L(lod, 3, 2, 1);
  for (let r = 0; r < rowsC; r++) {
    // spaced at two thirds of a covert's width so each overlaps its neighbours by a third; the forearm's rows run
    // out over the wrist and the hand's begin back over the forearm's end, so the two fans' coverts cross the join
    const len = chord * [0.52, 0.36, 0.22][r] * (0.94 + R() * 0.12), rowK = [1, 1.05, 0.95][r] * (0.96 + R() * 0.08), y = 0.02 + r * 0.012, z = chord * (0.1 + r * 0.08), wd = len / (r < 2 ? 0.52 : 0.34) * 0.25 * (owl ? 1.12 : 1), sp = wd * 2 / 3;
    const nn = Math.max(L(lod, 4, 3, 3), Math.ceil(f * 1.04 / sp) + 1);
    for (let i = 0; i < nn; i++) { const k = i / Math.max(1, nn - 1); add(gC, r < 2 ? 'covert' : 'lesser', lerp(f * 1.04, 0.0, k), len * (0.92 + R() * 0.16), k, { y: y + 0.002 * i, z, steps: L(lod, 2, 1, 1), k: owl ? 1 : 1.05 + r * 0.08, jit: 1, rowK }); }
    const nh = Math.max(3, Math.ceil(m * 0.8 / sp) + 1);
    if (r < 2) for (let i = 0; i < nh; i++) { const k = i / Math.max(1, nh - 1); add(gH, 'covert', lerp(-f * 0.06, m * 0.75, k), len * 0.95, k, { y: y + 0.003 + 0.002 * i, z, steps: L(lod, 2, 1, 1), k: 1.05, jit: 1, rowK }); }
  }
  // the arm under the feathers: a padded leading edge along the three bones
  // (a closed wing's tube shows above in front and below between the rows: a tone between the two sides)
  const armR = chord * 0.08, armC = col(K, o.grey || o.mat ? 0x6a6a6a : owl ? 0x9a7650 : 0x3a2a1e).lerp(col(K, o.closed ? (o.underColor ?? (owl ? 0xc8b08a : 0x6a5038)) : 0x6a6a6a), o.closed ? 0.4 : 0).multiply(tint), B = new Batch(K);
  // marginal coverts: one row of small feathers over the leading edge, so the arm's tube shows only as a rounded
  // edge in front (forearm and hand here; the humerus's with the scapulars below)
  const mLen = chord * 0.2, mSp = mLen / 0.34 * 0.25 * (owl ? 1.12 : 1) * 2 / 3, mOn = lod < 2;
  if (mOn) {
    const nf = Math.ceil(f * 1.02 / mSp) + 1, nh = Math.ceil(m * 0.86 / mSp) + 1;
    for (let i = 0; i < nf; i++) { const k = i / Math.max(1, nf - 1); add(gC, 'lesser', lerp(f * 1.02, 0, k), mLen * (0.9 + R() * 0.2), k, { y: armR * 1.1 + 0.012, z: chord * 0.27, steps: 1, k: 1.1, jit: 0.6 }); }
    for (let i = 0; i < nh; i++) { const k = i / Math.max(1, nh - 1); add(gH, 'lesser', lerp(-0.01, m * 0.86, k), mLen * lerp(0.95, 0.6, k), k, { y: armR * 0.9 + 0.01, z: chord * lerp(0.24, 0.16, k), steps: 1, k: 1.1, noYaw: true, jit: 0.6 }); }
  }
  const armSeg = { seg: L(lod, 8, 6, 4), steps: L(lod, 6, 3, 2), flat: 0.55 };
  B.add(sweep(K, [[0, 0.01, 0.0], [h * sd * 0.5, 0.012, chord * 0.12], [h * sd, 0.01, chord * 0.16]], (t) => armR * (1.4 - t * 0.3), armSeg), M.leather(), { color: armC }); B.flush(hum);
  B.add(sweep(K, [[0, 0.01, chord * 0.16], [f * sd * 0.5, 0.012, chord * 0.18], [f * sd, 0.01, chord * 0.14]], (t) => armR * (1.2 - t * 0.3), armSeg), M.leather(), { color: armC }); B.flush(fore);
  B.add(sweep(K, [[0, 0.01, chord * 0.14], [m * sd * 0.5, 0.008, chord * 0.1], [m * sd * 0.85, 0.006, chord * 0.06]], (t) => armR * (0.9 - t * 0.5), Object.assign({}, armSeg, { flat: 0.6 })), M.leather(), { color: armC }); B.flush(hand);
  // the underwing lining: stations along the span, each from the leading edge (on its arm bone) back under the
  // flight feathers (on the fan bones), in the humerus's frame (the shoulder at the origin)
  if (o.closed) {
    const st = [], nu = L(lod, [4, 7, 4], [2, 4, 2], [1, 2, 1]), nv = L(lod, 3, 2, 1), pos = [], uv = [], idx = [], wts = [];
    for (let i = 0; i <= nu[0]; i++) { const x = -0.04 + (h + 0.04) * i / nu[0]; st.push([0, hum.bone, x, { [tB]: 0.6, [hum.bone]: 0.4 }, 0.06 + 0.04 * i / nu[0], -0.5]); }
    for (let i = 1; i <= nu[1]; i++) { const x = f * i / nu[1]; st.push([h, fore.bone, x, between(sB, sX, x), 0.1, -0.55]); }
    for (let i = 1; i <= nu[2]; i++) { const x = m * 0.6 * i / nu[2]; st.push([h + f, hand.bone, x, between(pB, pX, x), 0.08 - 0.08 * i / nu[2], lerp(-0.55, -0.3, i / nu[2])]); }
    st.forEach(([x0, bone, x, back, zf, zb], i) => {
      for (let j = 0; j <= nv; j++) {
        const v = j / nv, z = chord * (zf + (zb - zf) * v), y = -0.045 - 0.012 * Math.sin(v * PI * 0.8);
        pos.push((x0 + x) * sd, y, z); uv.push(i / (st.length - 1) * 3, v);
        const wv = { [bone]: 1 - v }; for (const n in back) wv[n] = (wv[n] || 0) + back[n] * v; wts.push(wv);
        if (i && j < nv) { const a = (i - 1) * (nv + 1) + j, b = i * (nv + 1) + j; sd > 0 ? idx.push(a, a + 1, b, a + 1, b + 1, b) : idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
    });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // (wound to face down: it is seen from below; its edge is the under-coverts' outline, laid in gU below)
    const Bl = new Batch(K); Bl.add(g, o.lining || M.leather(), { color: col(K, o.under ?? (owl ? 0xc8b08a : 0x6a5038)).multiply(tint) }); Bl.skin(hum, (i) => wts[i], { label: Pt.label });
  }
  // scapulars and tertials over the whole humerus, lying back over the lining; filler feathers over the wrist
  const gX = group(hum, 'scapulars', [], []);
  const addW = (type, x0, y, z, dir, len, wt, o2 = {}) => { const st = gX.pos.length / 3; featherCard(gX, type, owl, new V(x0 * sd, y, z), new V(dir[0] * sd, dir[1], dir[2]).normalize(), up, len, { flip: sd < 0, steps: o2.steps || steps, color: brown(0.9 + R() * 0.15), cup: 0.1, curl: -0.02, wk: o2.wk || (owl ? 1.12 : 1) }); for (let v = st; v < gX.pos.length / 3; v++) gX.wt[v] = wt; };
  const nt = o.closed ? L(lod, 7, 4, 2) : 0, nw = o.closed ? L(lod, 4, 2, 1) : 0;
  // the under-coverts: three rows of feathers facing down under the lining, as a bird's underwing is feathered (lesser
  // ones under the arm, covering its tube, median ones across the middle, greater ones over the lining's back edge
  // and in among the flight feathers' roots, so there is no hard rim); each row bends up toward the rear with the
  // wing's camber, and every card swings between the arm bone and the fan bones by how far back it lies
  if (o.closed && lod < 2) {
    const gU = group(hum, 'undercoverts', [], []), span = h + f + m * 0.58, uCol = col(K, o.underColor ?? (owl ? 0xc8b08a : 0x6a5038)).multiply(tint);
    const back = (x) => x < h + f ? (x < h ? -0.5 : -0.55) : lerp(-0.55, -0.3, Math.min(1, (x - h - f) / (m * 0.6)));
    const wtAt = (x, v) => {
      const [arm, rear] = x < h ? [hum.bone, { [tB]: 0.6, [hum.bone]: 0.4 }] : x < h + f ? [fore.bone, between(sB, sX, x - h)] : [hand.bone, between(pB, pX, x - h - f)];
      const w = { [arm]: 1 - v }; for (const n in rear) w[n] = (w[n] || 0) + rear[n] * v; return w;
    };
    // rows: [where the roots lie (0 front .. 1 the lining's back edge), length (chords), type, depth, darkness]
    const rows = [[0, 0.36, 'lesser', -0.05, 1.06], [0.45, 0.4, 'covert', -0.068, 1], [1, 0.32, 'covert', -0.058, 0.94]];
    rows.forEach(([v, ln, type, y, dk], r) => {
      if (lod && r === 1) return;   // (LOD 1: the front and back rows only)
      const len = chord * ln, wd = len / (type === 'lesser' ? 0.34 : 0.52) * 0.25 * (owl ? 1.12 : 1), n = Math.ceil(span / (wd * (lod ? 1 : 0.68))) + 1;
      for (let i = 0; i < n; i++) {
        const x = lerp(r === 0 ? -0.02 : 0, span * (r === 2 ? 1 : 0.94), (i + (r % 2) * 0.5) / n), zr = lerp(0.2, back(x) + 0.12, v);   // (the front row's roots under the arm, not ahead of it)
        const sg = gU.pos.length / 3;
        featherCard(gU, type, owl, new V(x * sd, y, chord * zr), new V(0.04 * sd * (r - 1), 0, -1).normalize(), new V(0, -1, 0), len * (0.88 + R() * 0.24) * (x > h + f ? lerp(1, 0.7, (x - h - f) / (m * 0.58)) : x < h ? lerp(0.55, 0.9, x / h) : 1),
          { flip: sd > 0, steps: lod ? 1 : 2, color: uCol.clone().multiplyScalar(dk * (0.92 + R() * 0.14)), cup: 0.12, curl: -0.05, wk: owl ? 1.12 : 1 });
        const wt = wtAt(Math.max(0, x), Math.min(1, v + 0.25));
        for (let k = sg; k < gU.pos.length / 3; k++) gU.wt[k] = wt;
      }
    });
  }
  if (mOn) { const nm = Math.ceil(h / mSp) + 1; for (let i = 0; i < nm; i++) { const k = i / Math.max(1, nm - 1); addW('lesser', lerp(h, 0.02, k), armR * 1.2 + 0.014, chord * lerp(0.27, 0.2, k), [0, 0, -1], mLen, { [hum.bone]: 1 }, { steps: 1 }); } }
  for (let i = 0; i < nt; i++) { const x = -0.03 + h * 0.75 * i / Math.max(1, nt - 1), len = chord * (0.95 - 0.25 * i / nt); addW('tertial', x, 0.022 + 0.004 * (nt - i), chord * 0.1, [0.05, -0.02, -1], len, { [hum.bone]: 0.5, [tB]: 0.5 }, { wk: 1.36 }); }
  for (let i = 0; i < nw; i++) { const x = -0.03 + m * 0.22 * i / Math.max(1, nw - 1); addW('secondary', h + f + x, 0.004 - 0.002 * i, chord * 0.07, [0.08 + 0.1 * i / nw, 0, -1], chord * 1.02, x < 0 ? { [sB[3]]: 1 } : between(pB, pX, x), { wk: 1.04 }); }
  for (const A of groups) {
    if (!A.pos.length) continue;
    const g = geom(K, A), Bg = new Batch(K); Bg.raw(g, A.name === 'undercoverts' && typeof o.mat !== 'function' ? M.feather({ grey: true }) : featherMat(M, o, A.name)); Bg.skin(A.arm, (i) => A.wt[i], { label: Pt.label });
  }
  const wing = { side: sd, owl, humerus: hum.bone, forearm: fore.bone, hand: hand.bone, primaries: pB, secondaries: sB, tertials: tB };
  return {
    sockets: { shoulder: inParent(Pt, [0, 0, 0]), elbow: inParent(Pt, [h * sd, 0, 0]), wrist: inParent(Pt, [(h + f) * sd, 0, 0]), tip: inParent(Pt, [(h + f + m) * sd, 0, -chord]) },
    bones: { humerus: hum.bone, forearm: fore.bone, hand: hand.bone, primaries: pB, secondaries: sB, tertials: tB }, wing,
  };
}
// Folding: bone angles (about y, + sweeps back) from spread to folded, and how far each fan bone swings its feathers
// (inner .. outer bone): the secondaries turn back along the folded forearm, the primaries in along the hand, the
// tertials over them; the folded wing rolls down against the flank. k: 0 folded .. 1 spread; flap: -1..1 raises
// (+) or lowers the whole wing about the shoulder (z), for a wingbeat.
const ANG = { hum: [0.06, 1.3], fore: [-0.04, -2.9], hand: [0.12, 3.0], roll: 1.15 };
const SW = { primaries: [[0.04, -0.36], [-1.5, -1.6]], secondaries: [[0, 0.05], [1.45, 1.6]], tertials: [[0.05, 0.05], [-1.1, -1.1]] };
const DY = { primaries: -0.016, secondaries: -0.006, tertials: 0.012 };
export function featherWingPose(P, w, k, flap = 0) {
  const fold = 1 - clamp(k), sd = w.side;
  turn(P, w.humerus, 0, sd * lerp(ANG.hum[0], ANG.hum[1], fold), -sd * lerp(0, ANG.roll, fold) + sd * flap * 0.9, 'ZYX');
  turn(P, w.forearm, 0, sd * lerp(ANG.fore[0], ANG.fore[1], fold), -sd * flap * 0.25);
  turn(P, w.hand, 0, sd * lerp(ANG.hand[0], ANG.hand[1], fold), -sd * flap * 0.2);
  for (const g of ['primaries', 'secondaries', 'tertials']) {
    const bs = Array.isArray(w[g]) ? w[g] : [w[g]], sw = SW[g];
    bs.forEach((b, j) => {
      const fan = bs.length > 1 ? j / (bs.length - 1) : 0;
      turn(P, b, 0, sd * lerp(lerp(sw[0][0], sw[0][1], fan), lerp(sw[1][0], sw[1][1], fan), fold), 0);
      P.B[b].position.y += DY[g] * fold;
    });
  }
}
// featherTail(K, { bone, pos, rot, variant, length, feathers, tint, mat | grey | dye (as featherWing's, group 'tail'), seed }): a fan of tail feathers pointing back
// (-z) from the origin (the pygostyle), built half spread. Bones: five fan bones across it. Returns { sockets: { base },
// bones: { fan: [..] }, tail } ; featherTailPose(P, tail, k) closes (0) or fans (1) it, lift raises it (radians).
export function featherTail(K, o = {}) {
  const V = K.THREE.Vector3, owl = o.variant === 'owl', Pt = begin(K, o, 'featherTail'), lod = Pt.lod, M = mats(K), R = rng(o.seed || 31);
  const n = L(lod, o.feathers || 12, 8, 4), len = o.length || (owl ? 0.26 : 0.4), tint = col(K, o.tint ?? 0xffffff), A = cardArrays(K);
  const base = pivot(K, Pt, [0, 0, 0], 'base'), xs = [0, 1, 2, 3, 4].map((j) => (j / 4 - 0.5) * 0.06);
  const fan = xs.map((x, j) => pivot(K, base, [x, 0, 0], 'f' + j).bone), wt = [];
  for (let i = 0; i < n; i++) {
    const k = n === 1 ? 0.5 : i / (n - 1), centre = 1 - Math.abs(k - 0.5) * 2, rootP = new V((k - 0.5) * 0.06, 0.004 * centre, 0), st = A.pos.length / 3;
    // spread at rest: half open
    const a = (k - 0.5) * 0.8, dir = new V(-Math.sin(a), 0, -Math.cos(a));
    featherCard(A, 'tail', owl, rootP, dir, new V(0, 1, 0), len * (0.92 + centre * 0.08), { steps: L(lod, 3, 2, 1), color: tint.clone().multiplyScalar(0.9 + R() * 0.15), fan: k, flip: k < 0.5, wk: owl ? 1.1 : 1 });
    const w = between(fan, xs, rootP.x); for (let v = st; v < A.pos.length / 3; v++) wt[v] = w;
  }
  const B = new Batch(K); B.raw(geom(K, A), featherMat(M, o, 'tail')); B.skin(base, (i) => wt[i], { label: Pt.label });
  return { sockets: { base: inParent(Pt, [0, 0, 0]) }, bones: { base: base.bone, fan }, tail: { base: base.bone, fan, owl } };
}
export function featherTailPose(P, t, k, lift = 0) {
  const spread = lerp(0.18, t.owl ? 1.1 : 1.4, clamp(k)) - 0.8;          // relative to the rest (0.8 across)
  turn(P, t.base, lift, 0, 0);
  t.fan.forEach((b, j) => turn(P, b, 0, -(j / 4 - 0.5) * spread, 0));
}
// plumage(K, { bone | weights, rings, s: [s0, s1], around: [a0, a1], rows, cols, size, variant, tint (hex | coat fn),
// lift, flow ('back' default | 'forward'), mat | grey | dye (as featherWing's, group 'body') }): body feathers laid like roof tiles over a body's surface (the body skin's
// rings), each pointing back along the path, the rows overlapping, so a bird's body has a feathered edge.
export function plumage(K, o = {}) {
  const Pt = begin(K, o, 'plumage'), lod = Pt.lod, owl = o.variant === 'owl', M = mats(K), R = rng(o.seed || 41);
  const path = ringPath(K, o.rings, o.up), [s0, s1] = o.s || [0, 1], [a0, a1] = o.around || [-PI, PI];
  const k = L(lod, 1, 0.5, 0.25), rows = Math.max(2, Math.round((o.rows || 14) * k)), cols = Math.max(3, Math.round((o.cols || 14) * k)), size = (o.size || 0.07) / Math.sqrt(k);
  const tint = typeof o.tint === 'function' ? o.tint : (() => { const c = col(K, o.tint ?? 0xffffff); return () => c; })();
  const A = cardArrays(K);
  // from the tail end forward, so the rows nearer the head lie over the ones behind them
  for (let i = rows - 1; i >= 0; i--) for (let j = 0; j < cols; j++) {
    const s = lerp(s0, s1, (i + 0.5 + (R() - 0.5) * 0.5) / rows), a = lerp(a0, a1, (j + 0.5 + (i % 2) * 0.5 + (R() - 0.5) * 0.4) / cols), q = path.surf(s, a);
    const dir = q.t.clone().negate(); dir.addScaledVector(q.n, -dir.dot(q.n)).normalize();
    if (o.flow === 'forward') dir.negate();
    const rootP = q.p.clone().addScaledVector(q.n, -0.003).addScaledVector(dir, -size * 0.15), c = tint(q.p.x, q.p.y, q.p.z, q.n.x, q.n.y, q.n.z).clone().multiplyScalar(0.9 + R() * 0.2);
    featherCard(A, 'body', owl, rootP, dir.clone().addScaledVector(q.n, o.lift ?? 0.12).normalize(), q.n, size * (0.85 + R() * 0.3), { steps: L(lod, 2, 1, 1), color: c, wk: 1.6, cup: 0.12 });
  }
  const B = new Batch(K); B.raw(geom(K, A), featherMat(M, o, 'body')); put(B, Pt, o, Pt.label);
  return { sockets: {}, bones: {} };
}

// ---------------------------------------------------------------- insect wings
// insectWing(K, { bone, pos, rot, kind: 'moth' | 'hornet', span (tiles, one side), side, tint }): wings in the part's
// xz plane from the root out toward +x * side. The moth has a fore and a hind wing (bones fore, hind), the hornet
// one clear wing (bone wing). insectWingPose(P, w, beat) beats them (beat -1..1, about the root's z axis).
export function insectWing(K, o = {}) {
  const sd = o.side ?? 1, Pt = begin(K, o, 'insectWing'), lod = Pt.lod, M = mats(K), tint = col(K, o.tint ?? 0xffffff);
  const span = o.span || (o.kind === 'hornet' ? 0.12 : 0.9);
  const sheet = (u0, u1, w, h, z0, steps, droop) => {
    const cols = L(lod, 6, 3, 1), A = { pos: [], nor: [], uv: [], cl: [], idx: [] };
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= steps; j++) {
      const a = i / cols, b = j / steps, x = a * w * sd, z = z0 + (0.5 - b) * h, y = -Math.sin(a * PI * 0.5) * w * (droop || 0.04) + Math.sin(b * PI) * h * 0.04;
      A.pos.push(x, y, z); A.nor.push(0, 1, 0); A.uv.push(lerp(u0, u1, a), 1 - b); A.cl.push(tint.r, tint.g, tint.b);
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < steps; j++) { const a = i * (steps + 1) + j, b = a + steps + 1; sd > 0 ? A.idx.push(a, a + 1, b, b, a + 1, b + 1) : A.idx.push(a, b, a + 1, b, b + 1, a + 1); }
    return geom(K, A);
  };
  const w = { side: sd, kind: o.kind || 'moth' };
  if (o.kind === 'hornet') {
    const pv = pivot(K, Pt, [0, 0, 0], 'wing'), B = new Batch(K);
    B.raw(sheet(0, 1, span, span * 0.45, -span * 0.1, 1), M.hornet()); B.flush(pv, { shadow: false });
    w.bones = [pv.bone];
  } else {
    const fore = pivot(K, Pt, [0, 0.004, 0.02], 'fore', [0, sd * 0.12, 0]), hind = pivot(K, Pt, [0, 0, -0.04], 'hind', [0, -sd * 0.18, 0]);
    const B = new Batch(K); B.raw(sheet(0.0, 0.5, span, span * 0.55, span * 0.12, L(lod, 4, 2, 1), 0.05), M.moth()); B.flush(fore);
    B.raw(sheet(0.5, 1.0, span * 0.78, span * 0.62, -span * 0.24, L(lod, 4, 2, 1), 0.05), M.moth()); B.flush(hind);
    w.bones = [fore.bone, hind.bone];
  }
  return { sockets: { root: inParent(Pt, [0, 0, 0]), tip: inParent(Pt, [span * sd, 0, 0]) }, bones: w.kind === 'hornet' ? { wing: w.bones[0] } : { fore: w.bones[0], hind: w.bones[1] }, wing: w };
}
export function insectWingPose(P, w, beat) {
  w.bones.forEach((b, i) => turn(P, b, 0, 0, w.side * beat * (w.kind === 'hornet' ? 1.1 : 0.9) * (i ? 0.85 : 1)));
}

// ---------------------------------------------------------------- the dragon's wing
// membraneWing(K, { bone, pos, rot, side, span (one side, tiles), chord, fingers (4), tint (membrane hex), boneColor }):
// a bat-like wing: humerus and forearm, a clawed thumb at the wrist and long finger bones fanning out, the membrane
// stretched between them with a scalloped trailing edge, built spread (its rest pose). The membrane is one soft part:
// each vertex weighted between the bones that bound its panel, so it folds with them. Bones: humerus, forearm,
// finger0..n-1. Returns { sockets: { shoulder, wrist, thumb, tips: [..] }, bones, wing }; membraneWingPose(P, wing,
// k, flap) folds (k 0) or spreads (1) it and beats it (flap -1..1).
export function membraneWing(K, o = {}) {
  const T = K.THREE, V = T.Vector3, sd = o.side ?? 1, Pt = begin(K, o, 'membraneWing'), lod = Pt.lod, M = mats(K);
  const span = o.span || 2.4, chord = o.chord || 1.1, nF = o.fingers || 4;
  const hL = span * 0.22, fL = span * 0.3, tint = col(K, o.tint ?? 0x6a3a30), boneC = col(K, o.boneColor ?? 0x4a3026);
  const SPREAD = [0.05, 0.42, 0.85, 1.3], fLen = [span * 0.5, span * 0.52, span * 0.46, span * 0.36];
  const base = pivot(K, Pt, [0, 0, 0], 'base'), hum = pivot(K, base, [0, 0, 0], 'humerus'), fore = pivot(K, hum, [hL * sd, 0, 0], 'forearm');
  const fingers = [], tips = [], wrist = new V((hL + fL) * sd, 0, 0), seg = L(lod, 8, 5, 4);
  const B = new Batch(K);
  B.add(sweep(K, [[0, 0, 0], [hL * 0.5 * sd, 0.02, 0.02], [hL * sd, 0, 0]], [0.07, 0.05], { seg, steps: L(lod, 8, 4, 2), rough: 0.08 }), M.leather(), { color: boneC }); B.flush(hum);
  B.add(sweep(K, [[0, 0, 0], [fL * 0.5 * sd, 0.015, 0.01], [fL * sd, 0, 0]], [0.05, 0.035], { seg, steps: L(lod, 8, 4, 2), rough: 0.08 }), M.leather(), { color: boneC });
  B.add(sweep(K, [[fL * sd, 0, 0], [(fL + 0.08) * sd, 0.03, 0.1], [(fL + 0.1) * sd, 0.0, 0.16]], [0.025, 0.002], { seg: 6, steps: L(lod, 6, 3, 2) }), M.horn(), { color: 0x2a2420 });
  B.flush(fore);
  for (let i = 0; i < nF; i++) {
    const sp = SPREAD[i] ?? i * 0.4, len = fLen[i] || span * 0.3, pv = pivot(K, fore, [fL * sd, 0, 0], 'finger' + i, [0, sd * sp, 0]);
    B.add(sweep(K, [[0, 0, 0], [len * 0.5 * sd, 0.01, -0.01], [len * sd, 0, 0]], [0.028, 0.008], { seg: L(lod, 6, 4, 3), steps: L(lod, 8, 4, 2), rough: 0.06 }), M.leather(), { color: boneC });
    B.flush(pv);
    fingers.push(pv.bone); tips.push(new V(len * sd, 0, 0).applyAxisAngle(new V(0, 1, 0), sd * sp).add(wrist));
  }
  // the membrane, in the part's frame at rest: panel 0 from the arm and flank back to the last finger, then one panel
  // between each pair of fingers; rows run from one bounding bone to the other
  const rowsP = L(lod, 6, 3, 2), colsP = L(lod, 6, 3, 2), A = { pos: [], uv: [], cl: [], idx: [] }, wt = [];
  const spine0 = new V(0, 0, 0), spine1 = new V(0, 0, -chord * 0.9), elbow = new V(hL * sd, 0, 0);
  const edges = [null]; for (let i = nF - 1; i >= 0; i--) edges.push(i);
  for (let p = 0; p < edges.length - 1; p++) {
    const st = A.pos.length / 3;
    for (let i = 0; i <= colsP; i++) for (let j = 0; j <= rowsP; j++) {
      const u = i / colsP, v = j / rowsP; let P, w;
      if (p === 0) {
        const lead = u < 0.5 ? new V().lerpVectors(spine0, elbow, u * 2) : new V().lerpVectors(elbow, wrist, u * 2 - 1);
        const back = new V().lerpVectors(spine1, tips[nF - 1], u);
        P = new V().lerpVectors(lead, back, v);
        P.lerp(new V().lerpVectors(spine1, elbow, 0.5), Math.sin(u * PI) * v * v * 0.18);     // the free edge curves in
        const lb = u < 0.5 ? { [base.bone]: 1 - u * 2, [hum.bone]: u * 2 } : { [hum.bone]: 2 - u * 2, [fore.bone]: u * 2 - 1 };
        w = {}; for (const b in lb) w[b] = (w[b] || 0) + lb[b] * (1 - v);
        w[base.bone] = (w[base.bone] || 0) + (1 - u) * v; w[fingers[nF - 1]] = (w[fingers[nF - 1]] || 0) + u * v;
      } else {
        const a = edges[p], b = edges[p + 1];
        P = new V().lerpVectors(new V().lerpVectors(wrist, tips[a], u), new V().lerpVectors(wrist, tips[b], u), v);
        P.lerp(wrist, Math.sin(v * PI) * Math.pow(u, 3) * 0.22);
        w = { [fingers[a]]: 1 - v, [fingers[b]]: v };
      }
      P.y -= Math.sin(u * PI) * Math.sin(v * PI) * chord * 0.06;                               // the sheet bellies down
      A.pos.push(P.x, P.y, P.z); A.uv.push(u * 2 + p, v * 2);
      const c = tint.clone().multiplyScalar(0.85 + 0.15 * Math.sin(v * PI)); A.cl.push(c.r, c.g, c.b);
      wt.push(w);
    }
    for (let i = 0; i < colsP; i++) for (let j = 0; j < rowsP; j++) { const a = st + i * (rowsP + 1) + j, b = a + rowsP + 1; A.idx.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const g = geom(K, A), Bm = new Batch(K); Bm.raw(g, M.membrane()); Bm.skin(Pt, (i) => wt[i], { label: Pt.label });
  const wing = { side: sd, humerus: hum.bone, forearm: fore.bone, fingers, spread: SPREAD.slice(0, nF) };
  return { sockets: { shoulder: inParent(Pt, [0, 0, 0]), wrist: inParent(Pt, wrist.toArray()), thumb: inParent(Pt, [(hL + fL + 0.1) * sd, 0, 0.16]), tips: tips.map((t) => inParent(Pt, t.toArray())) },
    bones: { base: base.bone, humerus: hum.bone, forearm: fore.bone, fingers }, wing };
}
export function membraneWingPose(P, w, k, flap = 0) {
  const fold = 1 - clamp(k), sd = w.side;
  turn(P, w.humerus, 0, -sd * 1.0 * fold, sd * 0.35 * fold + sd * flap * 0.8, 'ZYX');
  turn(P, w.forearm, 0, sd * 2.25 * fold, -sd * flap * 0.3);
  w.fingers.forEach((b, i) => turn(P, b, 0, sd * (0.1 + i * 0.05 - w.spread[i]) * fold, -sd * (fold * 0.1 + flap * 0.25)));
}
