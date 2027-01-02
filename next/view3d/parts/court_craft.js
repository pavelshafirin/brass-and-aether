// What the fey make: wattle, leaf shingles, thatch, lashings, lanterns, banners, ribbons and the emblem, rune stones
// and gems, the yard, the growth and hatching cocoons, the damage kit and the bark charm.
import { TAU, PI, clamp, lerp, smooth, rng, hash, noise3, fbm3, L, CPAL, Batch, begin, pivot, sweep, strip, col, mixc, paintVC, displace, done, light, restOf, inParent, within } from './court_base.js';
import { mats } from './court_mat.js';
import { turn } from './court_creature.js';
import { barkLimb, fieldstone, toadstool, crystal, leafCards } from './court_nature.js';

// bend a geometry round a vertical axis: x runs along an arc of radius R (centre at z = -R), z stays the offset from it
function bendArc(g, R) {
  if (!R) return g;
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = x / R, rr = R + z; P.setX(i, Math.sin(a) * rr); P.setZ(i, Math.cos(a) * rr - R); }
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- lashing
// lashing(K, { pos, axis ([x,y,z], the pole's direction), r (pole radius), turns (3), cord, team (dyed cord),
// lod }): three turns and a frap of withy or sinew round a joint (the Court's only fastening)
export function lashing(K, o = {}) {
  const T = K.THREE, root = begin(K, { bone: o.bone, m: o.m, pos: o.pos }, 'lashing'), lod = root.lod, M = mats(K), B = new Batch(K);
  const r = o.r || 0.02, cr = o.cord || Math.max(0.003, r * 0.18), turns = L(lod, o.turns || 3, Math.min(2, o.turns || 3), 1);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(...(o.axis || [0, 1, 0])).normalize());
  const mat = o.team !== undefined ? M.dye('cord') : M.cord();
  for (let i = 0; i < turns; i++) B.add(new T.TorusGeometry(r + cr * 0.6, cr, L(lod, 5, 4, 3), L(lod, 14, 8, 6)).rotateX(PI / 2), mat, { quat: q, pos: new T.Vector3(0, (i - (turns - 1) / 2) * cr * 2.1, 0).applyQuaternion(q).toArray(), color: col(K, o.team !== undefined ? 0xffffff : CPAL.cord) });
  B.flush(root);
  return done(root, { sockets: {}, moving: {} });
}

// ---------------------------------------------------------------- wattle
// wattle(K, o): a woven panel: upright stakes with rods woven over and under them in courses, a wrapped rim
// at the top; optionally daub (warm clay) behind and curved round a hut. o: { w, h, stakes (count), rodR, stakeR,
// arc (radius: bends the panel round a centre at z = -arc), daub (true: clay behind), peeled (0..1: share of peeled
// pale rods), seed, lod }. The panel stands on y = 0 centred on x = 0, its face toward +z.
// LOD 0: every rod as geometry; LOD 1: a textured panel with real stakes and rim; LOD 2: the panel.
export function wattle(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'wattle'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 51);
  const w = o.w || 1, h = o.h || 0.5, ns = o.stakes || Math.max(3, Math.round(w / 0.14) + 1), sr = o.stakeR || 0.014, rr = o.rodR || 0.009;
  const rows = Math.max(2, Math.floor(h / (rr * 2.1))), pitch = h / rows, sx = (i) => -w / 2 + i * w / (ns - 1);
  const withy = col(K, CPAL.withy), peeled = col(K, CPAL.withyPeeled), stakeC = col(K, CPAL.oak);
  const bark = M.bark('yew', [1, 4]), stakeM = M.bark('oak');
  // stakes: rough poles, a little out of true, sharpened into the ground, standing a bit proud at the top
  for (let i = 0; i < ns; i++) { const lean = (R() - 0.5) * 0.02; B.add(sweep(K, [[sx(i), -0.04, 0], [sx(i) + lean, h * 0.5, 0], [sx(i) + lean * 2, h + rr * 3, 0]], sr * (0.85 + R() * 0.3), { seg: L(lod, 7, 5, 4), steps: L(lod, 4, 2, 1), rough: L(lod, 0.1, 0, 0), noise: i }), stakeM, { color: stakeC.clone().multiplyScalar(0.8 + R() * 0.3) }); }
  if (lod === 0) {
    // rods: each course passes in front of one stake and behind the next; the next course the other way round, so
    // the weave locks. A rod runs the panel's width and turns round the end stake.
    for (let r = 0; r < rows; r++) {
      const y = (r + 0.5) * pitch, pts = [], off = sr + rr * 0.95;
      for (let i = 0; i < ns; i++) { const side = ((i + r) % 2 ? 1 : -1); pts.push([sx(i), y + (R() - 0.5) * rr * 0.4, side * off]); if (i < ns - 1) pts.push([(sx(i) + sx(i + 1)) / 2, y, 0]); }
      const c = R() < (o.peeled ?? 0.25) ? peeled : withy;
      B.add(sweep(K, pts, rr * (0.85 + R() * 0.3), { seg: 4, steps: pts.length * 2, rough: 0, cap: false }), bark, { color: c.clone().multiplyScalar(0.85 + R() * 0.25) });
    }
  } else {
    // the woven face as a texture: one texture tile spans 4 stakes and 8 courses
    const g = new T.PlaneGeometry(w, h, L(lod, 1, Math.max(1, ns - 1), 1), 1); g.translate(0, h / 2, 0);
    const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * (ns - 1) / 4, U.getY(i) * rows / 8);
    B.add(g, M.wattle(), { color: 0xffffff });
    const back = g.clone().rotateY(PI); B.add(back, M.wattle(), { color: col(K, 0xb0a090) });
  }
  // the rim: a bundle of rods wrapped over the stake tops
  if (lod < 2) B.add(sweep(K, [[-w / 2, h + rr, 0], [0, h + rr * 1.5, 0], [w / 2, h + rr, 0]], rr * 1.6, { seg: L(lod, 6, 5), steps: L(lod, 14, 6), twist: 20 }), bark, { color: withy });
  // daub: warm clay pressed into the back of the weave
  if (o.daub) { const d = K.box(w * 0.98, h * 0.96, 0.03, 0.01, 1); B.add(d, M.daub(), { pos: [0, h * 0.48, -sr - 0.02], color: col(K, CPAL.daub) }); }
  if (o.arc) for (const it of B.items) bendArc(it[0], o.arc);
  B.flush(root);
  return done(root, { sockets: { top: [0, h, 0], stakes: Array.from({ length: ns }, (_, i) => [sx(i), h, 0]) }, moving: {} });
}

// ---------------------------------------------------------------- roofs
// The roof forms both roofers share: 'cone' (r, h: a round hut), 'dome' (r, h), 'gable' (w: along the ridge, d: eave
// to eave, h: ridge height), 'skirt' (a lean-to: w, d, h). surfaceAt(form, u, v) gives a point and its downhill
// direction on the roof: u round / along the ridge (0..1), v from the eave (0) to the ridge or apex (1).
function roofAt(T, o, u, v) {
  const V = T.Vector3, f = o.form || 'cone';
  if (f === 'cone' || f === 'dome') {
    const a = u * TAU, rad = f === 'dome' ? o.r * Math.cos(v * PI / 2) : o.r * (1 - v), y = f === 'dome' ? o.h * Math.sin(v * PI / 2) : o.h * v;
    const p = new V(Math.cos(a) * rad, y, Math.sin(a) * rad);
    const dv = 0.01, rad2 = f === 'dome' ? o.r * Math.cos((v + dv) * PI / 2) : o.r * (1 - v - dv), y2 = f === 'dome' ? o.h * Math.sin((v + dv) * PI / 2) : o.h * (v + dv);
    const up = new V(Math.cos(a) * rad2, y2, Math.sin(a) * rad2).sub(p).normalize(), side = new V(-Math.sin(a), 0, Math.cos(a));
    return { p, up, side, n: new V().crossVectors(side, up).normalize().negate() };
  }
  // gable: two slopes; u 0..0.5 the south (+z) slope, 0.5..1 the north
  const s = u < 0.5 ? 1 : -1, uu = (u < 0.5 ? u : u - 0.5) * 2, x = (uu - 0.5) * o.w, d = o.d / 2;
  const p = new V(x, o.h * v, s * d * (1 - v)), up = new V(0, o.h, -s * d).normalize(), side = new V(s, 0, 0);
  return { p, up, side, n: new V().crossVectors(side, up).normalize().multiplyScalar(-1) };
}
// leafShingle(K, o): big leaf-shaped shingles pegged in overlapping courses, dyed in the team colour, their
// tips curling where they meet the eave. o: { form, r, h, w, d (see roofAt), team, size (shingle length), curl (eave
// curl, 0..1), seed, lod, ridge (true: a ridge roll on gables / a finial on cones), lite (flat 4-triangle leaves at
// LOD 0, for small roofs) }.
// LOD 0: every shingle as geometry; LOD 1: a painted shingle surface with the eave course as geometry; LOD 2: surface.
export function leafShingle(K, o = {}) {
  const T = K.THREE, V = T.Vector3, root = begin(K, o, 'leafShingle'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 53);
  const f = o.form || 'cone', ro = { form: f, r: o.r || 0.6, h: o.h || 0.5, w: o.w || 1.2, d: o.d || 1.0 }, size = o.size || 0.13, team = o.team ?? 0xc0392b, curl = o.curl ?? 0.6;
  const dyeM = M.dye('shingle');
  const slant = f === 'gable' ? Math.hypot(ro.h, ro.d / 2) : f === 'dome' ? Math.hypot(ro.r, ro.h) * 1.15 : Math.hypot(ro.r, ro.h);
  const rows = Math.max(3, Math.round(slant / (size * 0.55)));
  const shingle = (q, len, wid, lift, tone) => {
    // a leaf: a cupped strip with a raised midrib whose tip lifts off the roof by `lift`
    const tip = q.p.clone().addScaledVector(q.up, -len * 0.85).addScaledVector(q.n, lift * len), mid = q.p.clone().addScaledVector(q.up, -len * 0.45).addScaledVector(q.n, len * 0.03 + lift * len * 0.25), base = q.p.clone().addScaledVector(q.up, len * 0.15);
    const g = strip(K, [[base.x, base.y, base.z], [mid.x, mid.y, mid.z], [tip.x, tip.y, tip.z]], (t) => wid * Math.sin(PI * Math.min(1, 0.12 + t * 0.95)) * (t > 0.9 ? 0.6 : 1), { side: q.side.toArray(), steps: o.lite ? 2 : L(lod, 4, 2, 1), cols: o.lite ? 1 : L(lod, 2, 2, 1), cup: -0.25, normal: q.n.toArray() });
    // raise the midrib a little
    const P = g.attributes.position; if (!o.lite && L(lod, 2, 2, 1) === 2) for (let i = 1; i < P.count; i += 3) P.setXYZ(i, P.getX(i) + q.n.x * wid * 0.08, P.getY(i) + q.n.y * wid * 0.08, P.getZ(i) + q.n.z * wid * 0.08);
    B.add(g, dyeM, { color: col(K, 0xffffff).multiplyScalar(tone) });
  };
  const courses = lod === 0 ? rows : o.lite && lod === 2 ? 0 : 1;
  for (let r = 0; r < courses; r++) {
    const v = lod === 0 ? r / rows * 0.97 + 0.02 : 0.02;
    const q0 = roofAt(T, ro, 0, v), perim = f === 'gable' ? ro.w : TAU * q0.p.clone().setY(0).length();
    const n = Math.max(3, Math.round(perim / (size * 0.55)));
    const slopes = f === 'gable' ? 2 : 1;
    for (let s = 0; s < slopes; s++) for (let i = 0; i < n; i++) {
      const u = f === 'gable' ? s * 0.5 + (i + 0.5 + (r % 2) * 0.5 - 0.25) / n * 0.5 : (i + (r % 2) * 0.5 + (R() - 0.5) * 0.2) / n;
      const q = roofAt(T, ro, u, v); q.p.addScaledVector(q.n, 0.006 + r * 0.0005);
      const eave = r === 0 ? curl : 0;
      // worn: lighter at the eaves and in the sun; a few faded leaves
      const tone = (0.82 + R() * 0.28) * (R() < 0.08 ? 1.25 : 1) * (r === 0 ? 1.08 : 1);
      shingle(q, size * (0.9 + R() * 0.2), size * 0.3 * (0.9 + R() * 0.2), 0.03 + eave * 0.35 + R() * 0.03, tone);
    }
  }
  if (lod > 0 || o.lite) {
    // the painted roof under the eave course (and under the loose leaves of a lite roof)
    const segU = f === 'gable' ? 2 : L(lod, o.lite ? 16 : 32, o.lite ? 16 : 32, o.lite ? 8 : 12), segV = L(lod, o.lite ? 3 : 6, o.lite ? 2 : 4, o.lite ? 1 : 2), pos = [], uv = [], idx = [];
    const reps = f === 'gable' ? [ro.w / (size * 0.55) / 6, slant / (size * 0.55) / 8] : [Math.round(TAU * ro.r / (size * 0.55) / 6), slant / (size * 0.55) / 8];
    for (let i = 0; i <= segU; i++) for (let j = 0; j <= segV; j++) {
      const u = i / segU, v = j / segV, q = roofAt(T, ro, f === 'gable' ? u : u, v);
      pos.push(q.p.x, q.p.y, q.p.z); uv.push(u * reps[0] * (f === 'gable' ? 1 : 1), v * reps[1]);
    }
    for (let i = 0; i < segU; i++) for (let j = 0; j < segV; j++) { const a = i * (segV + 1) + j, b = a + segV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    if (f === 'gable') {
      const g1 = new T.BufferGeometry(), p2 = [], u2 = [];
      for (const [s, z0] of [[1, 1], [-1, -1]]) { const d = ro.d / 2; for (const [x, y, z, a, b] of [[-ro.w / 2, 0, s * d, 0, 0], [ro.w / 2, 0, s * d, reps[0], 0], [-ro.w / 2, ro.h, 0, 0, reps[1]], [ro.w / 2, ro.h, 0, reps[0], reps[1]]]) { p2.push(x, y, z); u2.push(a, b); } }
      g1.setAttribute('position', new T.Float32BufferAttribute(p2, 3)); g1.setAttribute('uv', new T.Float32BufferAttribute(u2, 2)); g1.setIndex([0, 1, 2, 1, 3, 2, 4, 6, 5, 5, 6, 7]); g1.computeVertexNormals();
      B.add(g1, M.dye('roof'), {});
    } else {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const Nn = g.attributes.normal; for (let i = 0; i < Nn.count; i++) if (Nn.getY(i) < 0) Nn.setXYZ(i, -Nn.getX(i), -Nn.getY(i), -Nn.getZ(i));
      // a cone's normals from its shape: its apex row is degenerate, so the computed normals there are dark nonsense
      if (f === 'cone' && ro.h && ro.r) { const P2 = g.attributes.position; for (let i = 0; i < Nn.count; i++) { const x = P2.getX(i), z = P2.getZ(i), rho = Math.hypot(x, z); if (rho < 1e-4) { Nn.setXYZ(i, 0, 1, 0); continue; } const nx = x / rho * ro.h, ny = ro.r, nz = z / rho * ro.h, l = Math.hypot(nx, ny, nz); Nn.setXYZ(i, nx / l, ny / l, nz / l); } }
      B.add(g, M.dye('roof'), {});
    }
  }
  // the ridge: a bound roll of rods along a gable's ridge; a cone's apex gets a carved finial with a lashing
  if (o.ridge !== false && lod < 2) {
    if (f === 'gable') {
      B.add(sweep(K, [[-ro.w / 2 - 0.03, ro.h + 0.015, 0], [0, ro.h + 0.02, 0], [ro.w / 2 + 0.03, ro.h + 0.015, 0]], 0.028, { seg: L(lod, 8, 6), steps: L(lod, 10, 4) }), M.bark('yew', [1, 4]), { color: col(K, CPAL.withy) });
      for (let i = 0; i < L(lod, 6, 3); i++) { const x = (i / 5 - 0.5) * ro.w * 0.9; B.add(new T.TorusGeometry(0.031, 0.005, 4, 10), M.cord(), { pos: [x, ro.h + 0.018, 0], rot: [0, PI / 2, 0], color: col(K, CPAL.cord) }); }
    } else {
      const top = roofAt(T, ro, 0, 1).p;
      B.add(sweep(K, [[0, top.y - 0.06, 0], [0, top.y + 0.05, 0], [0.01, top.y + 0.12, 0.01]], (t) => 0.035 * (1 - t * 0.8), { seg: 8, steps: 6 }), M.bark('oak'), { color: col(K, CPAL.oak) });
      if (lod < 1) B.add(new T.TorusGeometry(0.03, 0.006, 4, 10).rotateX(PI / 2), M.cord(), { pos: [0, top.y + 0.0, 0], color: col(K, CPAL.cord) });
    }
  }
  B.flush(root);
  return done(root, { sockets: { apex: f === 'gable' ? [0, ro.h, 0] : [0, ro.h, 0], eave: [0, 0, f === 'gable' ? ro.d / 2 : ro.r] }, moving: {} });
}
// thatch(K, o): straw thatch laid in courses, each ending in a thick butt edge, a bound ridge (gable) or a
// top knot (cone). o: { form: 'cone' | 'gable', r, h, w, d, courses, thick, seed, lod }
export function thatch(K, o = {}) {
  const T = K.THREE, V = T.Vector3, root = begin(K, o, 'thatch'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 55);
  const f = o.form || 'cone', ro = { form: f, r: o.r || 0.6, h: o.h || 0.55, w: o.w || 1.2, d: o.d || 1.0 }, th = o.thick || 0.05;
  const nc = L(lod, o.courses || 5, Math.max(2, Math.round((o.courses || 5) * 0.6)), 1), n3 = noise3(o.seed || 55);
  const segU = f === 'gable' ? L(lod, 12, 4, 1) : L(lod, 36, 18, 10), straw = col(K, CPAL.straw), aged = col(K, 0x8a7a5a);
  for (let c = 0; c < nc; c++) {
    const v0 = c / nc, v1 = Math.min(1, (c + 1) / nc + 0.12);
    const pos = [], uv = [], idx = [], cl = [];
    const slopes = f === 'gable' ? 2 : 1;
    for (let s = 0; s < slopes; s++) {
      const st = pos.length / 3;
      for (let i = 0; i <= segU; i++) for (let j = 0; j <= 2; j++) {
        const u = f === 'gable' ? s * 0.5 + i / segU * 0.4999 : i / segU, v = j === 0 ? v0 : j === 1 ? v0 + 0.0001 : v1;
        const q = roofAt(T, ro, u, v), rag = (n3(u * 40, c * 3, 0) - 0.5) * 0.03;
        // the butt edge: the course's lower rim stands proud of the roof by the thatch's thickness and frays
        const out = j === 0 ? th * 0.35 : th * (1 - (j === 2 ? 0.75 : 0));
        const p = q.p.clone().addScaledVector(q.n, out + c * 0.004).addScaledVector(q.up, j === 0 ? rag - th * 0.5 : 0);
        pos.push(p.x, p.y, p.z); uv.push(u * (f === 'gable' ? ro.w * 2 : TAU * ro.r * 2) * 1.5, j === 0 ? 0 : j === 1 ? 0.02 : (v1 - v0) * 3);
        const k = 0.8 + n3(u * 9, v * 9, c) * 0.4; const cc = mixc(straw, aged, smooth(v * 1.3 - 0.2) * 0.6 + (j === 0 ? 0.15 : 0)).multiplyScalar(k * (j === 0 ? 0.7 : 1)); cl.push(cc.r, cc.g, cc.b);
      }
      for (let i = 0; i < segU; i++) for (let j = 0; j < 2; j++) { const a = st + i * 3 + j, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    const Nn = g.attributes.normal; for (let i = 0; i < Nn.count; i++) if (Nn.getY(i) < -0.2) Nn.setXYZ(i, -Nn.getX(i), -Nn.getY(i), -Nn.getZ(i));
    B.raw(g, M.thatch());
  }
  if (lod < 2) {
    if (f === 'gable') {
      // the ridge: a capping roll with liggers (split hazel rods) pinned along it in a zig-zag of spars
      B.add(sweep(K, [[-ro.w / 2, ro.h + th * 0.6, 0], [ro.w / 2, ro.h + th * 0.6, 0]], th * 0.9, { seg: L(lod, 10, 6), steps: 4, flat: 0.25 }), M.thatch([4, 1]), { color: col(K, 0xb09a6a) });
      if (lod === 0) for (const zs of [1, -1]) {
        B.add(sweep(K, [[-ro.w / 2, ro.h + th * 0.2, zs * th * 1.2], [ro.w / 2, ro.h + th * 0.2, zs * th * 1.2]], 0.006, { seg: 4, steps: 2 }), M.wood(), { color: col(K, CPAL.withyPeeled) });
        for (let i = 0; i < 12; i++) { const x0 = (i / 12 - 0.5) * ro.w, x1 = x0 + ro.w / 24; B.add(sweep(K, [[x0, ro.h + th * 0.6 + th * 0.85, 0], [x1, ro.h + th * 0.25, zs * th * 1.25]], 0.005, { seg: 4, steps: 2 }), M.wood(), { color: col(K, CPAL.withyPeeled) }); }
      }
    } else {
      // the top knot: the last straw gathered and bound in three bands
      B.add(new T.CylinderGeometry(th * 0.7, th * 1.6, th * 3, L(lod, 10, 6)), M.thatch([2, 1]), { pos: [0, ro.h + th * 1.0, 0], color: col(K, 0xb09a6a) });
      for (let i = 0; i < 3; i++) B.add(new T.TorusGeometry(th * (1.25 - i * 0.2), 0.006, 4, 12).rotateX(PI / 2), M.cord(), { pos: [0, ro.h + th * (0.2 + i * 0.6), 0], color: col(K, CPAL.withy) });
    }
  }
  B.flush(root);
  return done(root, { sockets: { apex: [0, ro.h + th, 0] }, moving: {} });
}

// ---------------------------------------------------------------- lantern
const LANTERN = { amber: CPAL.amber, wisp: CPAL.wisp, violet: CPAL.violet };
// lantern(K, o): the seed lantern: a glass bead the size of a fist in a cage of bent withies, hung on a cord.
// o: { kind: 'amber' | 'wisp' | 'violet', size (bead radius, 0.025), cord (length above the cage, 0.08), halo (true),
// cracked (damage: the bead dims and the cage breaks), lod }
// sockets: hang (the cord's top, the part's origin), light (the bead's centre); moving: { swing } (a pivot at the
// hang point: rotate it about x and z for the sway; bind it to a one-bone pendulum).
export function lantern(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'lantern'), lod = root.lod, M = mats(K), R = rng(o.seed || 57);
  const kind = o.kind || 'amber', c = LANTERN[kind] ?? kind, s = o.size || 0.025, cord = o.cord ?? 0.08;
  const swing = pivot(K, root, [0, 0, 0], 'swing'), B = new Batch(K);
  const by = -cord - s * 1.25;
  if (cord > 0 && lod < 2) B.add(sweep(K, [[0, 0, 0], [0.002, -cord * 0.5, 0], [0, -cord, 0]], 0.0028, { seg: L(lod, 4, 3, 3), steps: L(lod, 3, 2, 1), cap: false }), M.cord(), { color: col(K, CPAL.cord) });
  // the cap: cord wound into a cone where the cage's withies gather
  if (lod < 2) B.add(new T.ConeGeometry(s * 0.45, s * 0.6, L(lod, 6, 4, 3)), M.bark('yew', [1, 2]), { pos: [0, -cord - s * 0.2, 0], rot: [PI, 0, 0], color: col(K, CPAL.withy) });
  // the bead: by day dark glass tinted by its light, shaded and taking the sky's highlights; it lights up as the light
  // fails, through the night uniform that every glow follows (DESIGN.md "Light"). (fig23: it had glowed by day at a
  // fifth of its night strength, and a lit ball has no shading, so seen close in the Codex by day it read as a flat
  // disc filling its cage, at the game camera a flat bright hexagon.) Dimmer and duller when cracked.
  const tint = new T.Color(c).multiplyScalar(0.16).lerp(new T.Color(0x141210), 0.35).getHex();
  const bead = K.M.glow(c, 0.02, { night: o.cracked ? 0.9 : 3.2, color: tint, rough: o.cracked ? 0.45 : 0.1, metal: o.cracked ? 0.1 : 0.45 });
  B.add(lod === 2 ? new T.IcosahedronGeometry(s, 0) : new T.SphereGeometry(s, L(lod, 10, 6), L(lod, 7, 5)), bead, { pos: [0, by, 0], scale: [1, 1.1, 1] });
  // the cage: meridian withies from the cap to a bottom knot, and a band round the middle
  const nm = L(lod, 4, 3, 0);
  for (let i = 0; i < nm; i++) {
    if (o.cracked && i === 2) continue;
    const a = i / nm * TAU + 0.3, pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6, ang = t * PI, rr = Math.sin(ang) * s * 1.18 + 0.002; pts.push([Math.cos(a) * rr, by + Math.cos(ang) * s * 1.3, Math.sin(a) * rr]); }
    B.add(sweep(K, pts, 0.0025, { seg: 3, steps: L(lod, 7, 4), cap: false }), M.bark('yew', [1, 2]), { color: col(K, CPAL.withy).multiplyScalar(0.8 + R() * 0.3) });
  }
  if (lod < 1) B.add(new T.TorusGeometry(s * 1.2, 0.0028, 3, 10).rotateX(PI / 2), M.bark('yew', [1, 2]), { pos: [0, by, 0], color: col(K, CPAL.withy) });
  // the bottom knot and a short tassel
  if (lod < 2) B.add(new T.SphereGeometry(s * 0.22, 5, 3), M.cord(), { pos: [0, by - s * 1.3, 0], color: col(K, CPAL.cord) });
  if (lod === 0) B.add(sweep(K, [[0, by - s * 1.35, 0], [0.002, by - s * 2.2, 0]], [0.004, 0.002], { seg: 4, steps: 2 }), M.cord(), { color: col(K, CPAL.cord) });
  B.flush(swing);
  if (o.halo !== false) light(swing, [0, by, 0], { color: c, size: s * 9, day: 0.02, night: o.cracked ? 0.4 : 1.1, flicker: 0.06 });
  return done(root, { sockets: { hang: [0, 0, 0], light: [0, by, 0] }, moving: { swing } });
}

// ---------------------------------------------------------------- banner, ribbon, emblem
// The shared cloth wave: every hanging cloth keeps its rest positions and a hang value per vertex (0 where it is
// held, 1 at its free end); wave(t, wind) bends it as one cloth clip. The engine can do the same in a shader from the
// aHang attribute (and aAcross, 0..1 across the cloth).
// clothChain(K, P, y0, y1, n): n bones hanging one under the other from y0 to y1 (the part's frame), each turning a little
// more than the one above in clothPose, so the cloth ripples down its length; hangSkin records a cloth geometry
// (with aHang from addHang) skinned along the chain.
function clothChain(K, P, y0, y1, n = 3) {
  const bones = []; let parent = P, prev = y0;
  for (let i = 0; i < n; i++) { const y = lerp(y0, y1, i / n), pv = pivot(K, parent, parent === P ? [0, y, 0] : [0, y - prev, 0], 'cloth' + i); bones.push(pv.bone); parent = pv; prev = y; }
  return { bones, n };
}
function hangSkin(K, P, g, mat, chain, o = {}) {
  const h = g.clone(); h.applyMatrix4(restOf(P)); const H = g.attributes.aHang, n = chain.n;
  K.skin(h, mat, (i) => { const x = clamp(H.getX(i)) * n, j = Math.min(n - 1, Math.floor(x)), w = x - j; return j + 1 < n ? { [chain.bones[j]]: 1 - w, [chain.bones[j + 1]]: w + 0.0001 } : { [chain.bones[j]]: 1 }; }, { label: P.label, shadow: o.shadow !== false, variant: P.variant, unless: P.unless });
}
// clothPose(P, cloth, ph, wind): the ripple at phase ph (0..1 loops), wind 0..1; cloth is a builder's `cloth`.
// Heavy cloth: one slow swell a loop running down the chain (each bone lagging the one above), a small ripple of two a
// loop on the lower bones only (the free edge), and a slight twist. Every term turns whole cycles a loop, so the loop
// joins without a jump (the twist once ran at half a cycle and jumped at every loop). Each cloth takes a phase of its
// own from its bones' name, so the banners of one building are not in step.
const nameHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 1000) / 1000; };
export function clothPose(P, c, ph, wind = 0.6) {
  const n = c.bones.length, off = nameHash(String(c.bones[0])) * TAU;
  c.bones.forEach((b, i) => {
    const a = ph * TAU + off - i * 0.9, r = ph * TAU * 2 + off * 1.7 - i * 1.6, k = n > 1 ? i / (n - 1) : 1, e = k * k;
    turn(P, b, Math.sin(a) * 0.2 * wind * (0.5 + i * 0.4) + Math.sin(r) * 0.045 * wind * e, Math.sin(a + 1.1 + i) * 0.06 * wind, Math.cos(a) * 0.04 * wind + Math.sin(r) * 0.02 * wind * e);
  });
}
function addHang(K, g, h0, h1, a0 = 0, a1 = 1) {
  const T = K.THREE, P = g.attributes.position, n = P.count, H = new Float32Array(n), A = new Float32Array(n);
  let minX = 1e9, maxX = -1e9; for (let i = 0; i < n; i++) { minX = Math.min(minX, P.getX(i)); maxX = Math.max(maxX, P.getX(i)); }
  for (let i = 0; i < n; i++) { H[i] = clamp((h0 - P.getY(i)) / (h0 - h1)); A[i] = lerp(a0, a1, (P.getX(i) - minX) / (maxX - minX || 1)); }
  g.setAttribute('aHang', new T.BufferAttribute(H, 1)); g.setAttribute('aAcross', new T.BufferAttribute(A, 1));
}
// banner(K, o): a peeled withy rod across the top, hung from a cord, team cloth with a swallow-tail, a pale
// border and the Court's crest (crest.js) on a pale roundel. o: { w (0.3), h (0.6), team, tail (notch depth, 0.18 of h), sigil (true), border
// (true), cords (true: a V of cord up to the hang point), lod }. Hangs from sockets.hang at the origin.
// Returns { root, sockets: { hang, rodL, rodR }, moving: { cloth: [meshes] }, wave(t, wind) }.
export function banner(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'banner'), lod = root.lod, M = mats(K), R = rng(o.seed || 59);
  const w = o.w || 0.3, h = o.h || 0.6, team = o.team ?? 0xc0392b, tail = (o.tail ?? 0.18) * h, cordH = o.cords === false ? 0 : w * 0.45;
  const B = new Batch(K), top = -cordH;
  // rod and cords
  B.add(sweep(K, [[-w / 2 - 0.03, top, 0], [0, top + 0.004, 0], [w / 2 + 0.03, top, 0]], 0.009, { seg: L(lod, 6, 5, 4), steps: 4 }), M.wood(), { color: col(K, CPAL.withyPeeled) });
  if (lod < 2) for (const sd of [-1, 1]) B.add(new T.SphereGeometry(0.013, 6, 5), M.wood(), { pos: [sd * (w / 2 + 0.03), top, 0], color: col(K, CPAL.withy) });
  if (cordH) for (const sd of [-1, 1]) B.add(sweep(K, [[0, 0, 0], [sd * w * 0.42, top + 0.004, 0]], 0.0028, { seg: 4, steps: 2 }), M.cord(), { color: col(K, CPAL.cord) });
  if (lod < 2) for (const sd of [-1, 1]) B.add(new T.TorusGeometry(0.012, 0.003, 4, 8), M.cord(), { pos: [sd * w * 0.42, top, 0], rot: [0, PI / 2, 0], color: col(K, CPAL.cord) });
  B.flush(root);
  // the cloth: a grid hanging from the rod, its foot cut into a swallow-tail
  const cols = L(lod, 6, 3, 2), rows = L(lod, 8, 5, 3), y0 = top - 0.012;
  const cloth = (x0, x1, yTop, yBot, notch, off, cols = L(lod, 6, 3, 2)) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows, x = lerp(x0, x1, u), bottom = yBot + notch * (1 - Math.abs(lerp(x0, x1, u) / (w / 2)));
      pos.push(x, lerp(yTop, bottom, v), off); uv.push(u, 1 - v);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  const field = cloth(-w / 2, w / 2, y0, y0 - h, tail, 0);
  // worn: the dye lighter toward the frayed foot and the edges (F2)
  paintVC(K, field, (x, y) => col(K, 0xffffff).multiplyScalar(0.88 + 0.22 * smooth((y0 - y) / h - 0.5) + (Math.abs(x) > w * 0.42 ? 0.08 : 0)));
  addHang(K, field, y0, y0 - h);
  const fieldM = M.dye('cloth', [2, 4]);
  const chain = clothChain(K, root, y0, y0 - h, 3);
  hangSkin(K, root, field, fieldM, chain);
  // pale border: strips down both sides and along the notched foot, just proud of the cloth on both faces
  if (o.border !== false && lod < 1) {
    const bw = w * 0.07, pale = M.linen(), pg = [];
    for (const off of [0.0015, -0.0015]) {
      pg.push(cloth(-w / 2, -w / 2 + bw, y0, y0 - h, tail * 0.95, off, 1), cloth(w / 2 - bw, w / 2, y0, y0 - h, tail * 0.95, off, 1));
      pg.push(cloth(-w / 2, w / 2, y0 - h * 0.08, y0 - h * 0.12, 0, off));
    }
    for (const g of pg) { paintVC(K, g, col(K, 0xe8dcbc)); addHang(K, g, y0, y0 - h); hangSkin(K, root, g, pale, chain, { shadow: false }); }
  }
  // the crest: a round card on both faces in the upper third, square on the cloth whatever its shape
  if (o.sigil !== false && lod < 2) {
    const s = w * 0.62;
    for (const off of [0.002, -0.002]) {
      const g = new T.PlaneGeometry(s, s, L(lod, 4, 2), L(lod, 4, 2)); g.translate(0, y0 - h * 0.36, off); if (off < 0) { g.rotateY(PI); g.translate(0, 0, 0); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, off); }
      paintVC(K, g, col(K, 0xffffff)); addHang(K, g, y0, y0 - h);
      hangSkin(K, root, g, M.crest(), chain, { shadow: false });
    }
  }
  return done(root, { sockets: { hang: [0, 0, 0], rodL: [-w / 2, top, 0], rodR: [w / 2, top, 0] }, bones: { cloth: chain.bones }, cloth: chain });
}
// ribbon(K, { length, width, team (amount of the owner's colour, 1; 0 for plain cloth), color (the cloth's own colour), shade (darkens, 1), twist, lod }): a team streamer hanging from the origin (collars, staffs,
// branches, Thornspear pennant tails). moving: { cloth }, wave(t, wind) as the banner's.
export function ribbon(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'ribbon'), lod = root.lod, M = mats(K);
  const len = o.length || 0.3, w = o.width || 0.03, steps = L(lod, 10, 5, 2), tw = o.twist ?? 0.8;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= steps; j++) { const v = j / steps, a = v * tw; for (const sd of [-1, 1]) { pos.push(Math.cos(a) * w / 2 * sd, -v * len, Math.sin(a) * w / 2 * sd + v * v * len * 0.1); uv.push(sd < 0 ? 0 : 1, 1 - v); } }
  for (let j = 0; j < steps; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  // a forked end
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const P = g.attributes.position; P.setY(steps * 2 + 0, P.getY(steps * 2) + 0); P.setY(steps * 2 - 1 + 1, P.getY(steps * 2 + 1)); 
  g.computeVertexNormals(); paintVC(K, g, (x, y) => col(K, o.color ?? 0xffffff).multiplyScalar((o.shade ?? 1) * (0.9 + 0.2 * (-y / len))));
  addHang(K, g, 0, -len);
  const chain = clothChain(K, root, 0, -len, 3); hangSkin(K, root, g, M.dye('cloth', [1, 2], o.team ?? 1), chain);
  return done(root, { sockets: { hang: [0, 0, 0] }, bones: { cloth: chain.bones }, cloth: chain });
}
// emblem(K, { size, kind: 'carved' (a wooden roundel with the sigil inlaid in pale gold) | 'painted' (the
// sigil in pale paint on a team-dyed hide disc), team, lod }): the Court's sign for doors, shields and plinths;
// faces +z.
export function emblem(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'emblem'), lod = root.lod, M = mats(K), B = new Batch(K), s = o.size || 0.16;
  const carved = o.kind !== 'painted';
  B.add(new T.CylinderGeometry(s / 2, s / 2 * 1.04, s * 0.08, L(lod, 24, 14, 8)).rotateX(PI / 2), carved ? M.wood() : M.dye('hide'), { color: carved ? col(K, 0x8a6440) : col(K, 0xffffff) });
  if (lod < 2) B.add(new T.TorusGeometry(s / 2, s * 0.035, L(lod, 6, 4), L(lod, 24, 14)), carved ? M.gold() : M.cord(), { pos: [0, 0, s * 0.04], color: col(K, CPAL.cord) });
  const pg = new T.PlaneGeometry(s * 0.86, s * 0.86); B.add(pg, M.sigil(carved ? 0xe0c070 : 0xf0e6c8), { pos: [0, 0, s * 0.042] });
  B.flush(root);
  return done(root, { sockets: { face: [0, 0, s * 0.04] }, moving: {} });
}

// ---------------------------------------------------------------- runes
// runeStone(K, { h, w, glyphs (count), color (rune glow; the yard uses the team tint), seed, lod }): a rough
// standing stone with a column of glowing runes cut into its south face
export function runeStone(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'runeStone'), lod = root.lod, M = mats(K), R = rng(o.seed || 61);
  const h = o.h || 0.55, w = o.w || 0.2;
  fieldstone(K, within(root, { size: [w * 0.55, h * 0.58, w * 0.4], sink: 0.12, moss: 0.6, lichen: 0.5, seed: o.seed || 61, lod }));
  const B = new Batch(K), n = L(lod, o.glyphs ?? 3, o.glyphs ?? 3, 0);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(R() * 16), s = w * 0.42, q = new T.PlaneGeometry(s, s), U = q.attributes.uv, cu = (k % 4) / 4, cv = 1 - (Math.floor(k / 4) + 1) / 4;
    for (let j = 0; j < U.count; j++) U.setXY(j, cu + U.getX(j) / 4, cv + U.getY(j) / 4);
    B.add(q, M.rune(o.color ?? CPAL.rune), { pos: [0, h * (0.78 - i * 0.2), w * 0.2 + 0.012], rot: [-0.08, 0, 0] });
  }
  B.flush(root);
  return done(root, { sockets: { top: [0, h, 0] }, moving: {} });
}
// runeGem(K, { team, plinth (true), size, lod }): a faceted gem in a moonsilver claw on a little stone plinth,
// lit in the team tint (the yard's standing light)
export function runeGem(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'runeGem'), lod = root.lod, M = mats(K), B = new Batch(K), s = o.size || 0.045, team = o.team ?? 0xc0392b;
  let y = 0;
  if (o.plinth !== false) { fieldstone(K, within(root, { size: [0.07, 0.1, 0.07], sink: 0.1, moss: 0.4, seed: o.seed || 63, lod })); y = 0.16; }
  const c = new T.Color(team).lerp(new T.Color(CPAL.fey), 0.25).getHex();
  B.add(new T.OctahedronGeometry(s, 0), M.crystal(c, 0.5), { pos: [0, y + s, 0], scale: [0.8, 1.3, 0.8] });
  if (lod < 1) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; B.add(sweep(K, [[Math.cos(a) * s * 0.3, y - 0.01, Math.sin(a) * s * 0.3], [Math.cos(a) * s * 0.75, y + s * 0.6, Math.sin(a) * s * 0.75], [Math.cos(a) * s * 0.5, y + s * 1.25, Math.sin(a) * s * 0.5]], 0.004, { seg: 4, steps: L(lod, 6, 3) }), M.moonsilver(), {}); }
  B.flush(root);
  light(root, [0, y + s, 0], { color: c, size: s * 6, day: 0.1, night: 0.9 });
  return done(root, { sockets: { light: [0, y + s, 0] }, moving: {} });
}

// ---------------------------------------------------------------- the yard
// yard(K, o): the plot a Court building stands on: trampled moss and earth over its footprint, tinted toward
// the team colour near the rim (no rim line), a ring of standing lights round its sides and front (toadstool clusters
// with dyed caps and rune gems on plinths), and stepping stones from the front edge to the door.
// o: { size (the building's size n: the plot is n - 0.2 square with rounded corners), team, lights (6-10), door
// ([x, z] where the path ends), lightsBone (a bone of the model's own for the standing lights, so they can grow in
// last), plot (true: also the worn ground patch; off by default, the terrain shows), seed, lod }. sockets: { lights: [[x,y,z]...], door, path: [[x,z]...] }
export function yard(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'yard'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 67), n3 = noise3(o.seed || 67);
  const n = o.size || 3, half = (n - 0.2) / 2, team = o.team ?? 0xc0392b, nl = o.lights ?? Math.min(10, 4 + n * 1.5 | 0);
  const segs = L(lod, Math.round(n * 8), Math.round(n * 3), Math.round(n * 1.5));
  const g = new T.PlaneGeometry(half * 2, half * 2, segs, segs).rotateX(-PI / 2);
  const grass = col(K, 0x7c8650), earth = col(K, CPAL.earth), dark = col(K, CPAL.earthDark), moss = col(K, CPAL.moss), tm = col(K, CPAL.mossLight), mossL = col(K, CPAL.mossLight);
  const P = g.attributes.position;
  // a rounded square: d is the distance outside the inner square, the plot fading into the ground at its edge
  // (corners well rounded and the outline broken by noise, so the plot reads as worn ground, not a rug)
  const edge = (x, z) => { const qx = Math.max(Math.abs(x) - half * 0.45, 0), qz = Math.max(Math.abs(z) - half * 0.45, 0); return Math.hypot(qx, qz) / (half * 0.55) + (fbm3(n3, x * 5, 3, z * 5, 2) - 0.5) * 0.25; };
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), e = edge(x, z); P.setY(i, 0.012 + (fbm3(n3, x * 3, 0, z * 3, 3) - 0.5) * 0.02 - smooth(e - 0.85) * 0.03); }
  g.computeVertexNormals();
  paintVC(K, g, (x, y, z) => {
    const e = edge(x, z), m = fbm3(n3, x * 4, 1, z * 4, 4), m2 = n3(x * 20, 2, z * 20);
    let c = mixc(dark, earth, 0.5 + m * 0.5);
    c = mixc(c, mixc(moss, mossL, m2), smooth((m - 0.42) * 4 + e * 0.8));                    // moss grows back toward the edge
    c = mixc(c, mixc(moss, tm, 0.55), smooth(e * 1.4 - 0.4) * 0.6 * smooth((m2 - 0.3) * 3)); // the team tint, patchy, near the rim
    return mixc(c, grass, smooth((e - 0.75) / 0.25));                                         // and the ground's own grass at the edge
  });
  // the worn ground is not a rug: the plot keeps only an irregular patch round the building and its door (blotches
  // cut by a coarse noise, no square outline), and the terrain (in the game, the Bloom) shows round it
  {
    const cut = (x, z) => edge(x, z) + (fbm3(n3, x * 2.2, 7, z * 2.2, 2) - 0.5) * 0.9 - Math.max(0, z) / half * 0.15;
    const I = g.index.array, keep = [], ec = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) ec[i] = cut(P.getX(i), P.getZ(i));
    for (let t = 0; t < I.length; t += 3) if (Math.min(ec[I[t]], ec[I[t + 1]], ec[I[t + 2]]) < 0.62) keep.push(I[t], I[t + 1], I[t + 2]);
    g.setIndex(keep);
  }
  // (by default there is no plot at all: in the game the Bloom lies under every Court building and a plot of other
  // ground reads as a hard-edged rug on it; o.plot: true keeps the cut patch for a gallery or a neutral site)
  if (o.plot) B.raw(g, M.moss());
  // stepping stones from the front edge to the door
  const door = o.door || [0, half * 0.55], path = [];
  const steps = Math.max(2, Math.round((half - door[1]) / 0.16));
  for (let i = 0; i < steps; i++) { const t = (i + 0.5) / steps, x = lerp(door[0], door[0] * 0.5, t) + (R() - 0.5) * 0.06, z = lerp(door[1], half * 0.94, t); path.push([x, z]); }
  B.flush(root);
  for (const [x, z] of path) fieldstone(K, within(root, { pos: [x, 0, z], size: [0.07 + R() * 0.02, 0.025, 0.06], sink: 0.5, moss: 0.3, lichen: 0.2, rot: [0, R() * PI, 0], seed: (x * 100 + z * 10) | 0, lod: 2 }));
  // the ring of lights: round the sides and the front, not the back (the building's back faces away from the camera)
  const lights = [];
  for (let i = 0; i < nl; i++) {
    const t = (i + 0.5) / nl, a = lerp(-PI * 0.95, PI * 0.95, t) + PI / 2;            // centred on +z, the front
    const x = Math.cos(a) * half * 0.93, z = Math.sin(a) * half * 0.93, cx = clamp(x, -half * 0.9, half * 0.9), cz = clamp(z, -half * 0.9, half * 0.9);
    if (Math.abs(cx - door[0]) < 0.18 && cz > half * 0.6) continue;     // keep the path clear
    const at = o.lightsBone ? { bone: o.lightsBone, unless: root.unless, bit: root.variant } : within(root);
    if (i % 2) toadstool(K, Object.assign({}, at, { pos: [cx, 0, cz], team, count: lod ? 2 : 3, height: 0.12 + R() * 0.06, seed: 70 + i, lod: Math.max(lod, 1), rot: [0, R() * TAU, 0] }));
    else runeGem(K, Object.assign({}, at, { pos: [cx, 0, cz], team, seed: 80 + i, lod: Math.max(lod, 1) }));
    lights.push([cx, 0.15, cz]);
  }
  return done(root, { sockets: { lights, door: [door[0], 0, door[1]], path: path.map(([x, z]) => [x, 0, z]) }, moving: {} });
}

// ---------------------------------------------------------------- cocoons
// growthCocoon(K, o): the cocoon over every Court construction: pale roots crawl over the plot from the seed and a
// cocoon of woven roots and vines rises over it, over a shell of loam and root whose seams barely glow; then it splits
// from the crown into petals that peel outward one after another while the building grows up through it, lie open on
// the plot and are drawn back into the earth at their feet. o: { w (footprint width), d, h (about 60% of the
// building's bulk height), team, roots (crawling roots, 10), petals, seed, lod }. growthPose(P, growth, p) poses it
// for construction progress p (0..1) and growthTime(p) is the time the building's own parts keep (see below).
// moving: { cocoon (the rise), petals, knot, roots }.
export function growthCocoon(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'growthCocoon'), lod = root.lod, M = mats(K), R = rng(o.seed || 71);
  const w = o.w || 2.2, d = o.d || w, h = o.h || 1.0;
  const rootC = col(K, 0xcbb89a), vineC = col(K, 0x6a7a3a);
  // the husk: root bark over packed loam and moss, seen through the weave (M.husk). (It was near-black soil, 0x2a2016:
  // from the game camera half of every Court construction was a black lump; now it reads as earth and growth.)
  const seam = M.husk();
  // the dome's surface: a superellipse footprint rising to a rounded point
  const surf = (u, v) => { const a = u * TAU, c = Math.cos(a), s = Math.sin(a), e = 0.7; const r = 1 - Math.pow(v, 2.2); return [Math.sign(c) * Math.pow(Math.abs(c), e) * w / 2 * r, h * Math.sin(v * PI / 2) * (1 + v * 0.08), Math.sign(s) * Math.pow(Math.abs(s), e) * d / 2 * r]; };
  const cocoon = pivot(K, root, [0, 0, 0], 'cocoon');
  // (the same five petals at every LOD: the skeleton may not differ between them)
  const n3 = noise3((o.seed || 71) + 7), loam = col(K, 0xffffff), moss = col(K, 0xb4c87e), wet = col(K, 0x8a7e6c);   // (tints of the shell's loam colour)
  const np = o.petals || 5, su = L(lod, 4, 3, 1), sv = L(lod, 8, 5, 3), nr = L(lod, 4, 2, 1);
  const petals = [], axes = [];
  for (let i = 0; i < np; i++) {
    // a petal: the slice of the dome between two seams, hinged at its foot (a thin gap between petals is the seam
    // they split along)
    const u0 = i / np + 0.0015, u1 = (i + 1) / np - 0.0015, um = (u0 + u1) / 2, f = surf(um, 0), hp = [f[0] * 0.93, 0, f[2] * 0.93];
    const rl = Math.hypot(hp[0], hp[2]) || 1, hinge = pivot(K, cocoon, hp, 'petal' + i);
    axes.push([-hp[2] / rl, 0, hp[0] / rl]);
    const B = new Batch(K), pos = [], uv = [], idx = [];
    for (let j = 0; j <= sv; j++) for (let k = 0; k <= su; k++) {
      // (a little lumpy, and the edges ragged where the petals tore apart)
      const v = j / sv * 0.97, e = k === 0 || k === su ? (fbm3(n3, i * 3 + k, v * 6, 1, 2) - 0.5) * 0.25 / np : 0, p = surf(lerp(u0, u1, k / su) + e, v);
      const lump = 0.93 + (fbm3(n3, p[0] * 3, p[1] * 3, p[2] * 3, 2) - 0.5) * 0.08 * (1 - v * 0.5);
      pos.push(p[0] * lump - hp[0], p[1] * lump, p[2] * lump - hp[2]); uv.push(k / su, v * 2);
    }
    for (let j = 0; j < sv; j++) for (let k = 0; k < su; k++) { const a = j * (su + 1) + k, b = a + su + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // (loam with patches of moss and darker wet earth over it, lighter toward the crown where it has dried)
    B.add(g, seam, { color: (x, y, z) => { const m = fbm3(n3, (x + hp[0]) * 2.6, y * 2.6, (z + hp[2]) * 2.6, 3); return loam.clone().lerp(moss, clamp((m - 0.5) * 2.4)).lerp(wet, clamp((0.42 - m) * 2.2) * 0.7).multiplyScalar(0.8 + 0.3 * clamp(y / h)); } });
    // the weave over it: roots from the foot that wander across the petal and gather toward its tip, thick at the
    // foot, thin at the crown
    for (let r = 0; r < nr; r++) {
      const dir = (r + i) % 2 ? 1 : -1, t0 = nr > 1 ? r / (nr - 1) * 2 - 1 : 0, pts = [];
      for (let k = 0; k <= 8; k++) { const v = k / 8 * 0.94, uu = um + (u1 - u0) * (0.4 * t0 * (1 - v * 0.8) + dir * 0.14 * Math.sin(v * PI)), p = surf(uu, v); pts.push([p[0] - hp[0], p[1], p[2] - hp[2]]); }
      const c = (r + i) % 3 ? rootC : vineC;
      B.add(sweep(K, pts, (t) => lerp(w * 0.036, w * 0.01, t), { seg: L(lod, 4, 3, 3), steps: L(lod, 12, 6, 3), rough: L(lod, 0.12, 0, 0), noise: i * 7 + r }), M.bark((r + i) % 3 ? 'birch' : 'yew', [1, 3]), { color: c.clone().multiplyScalar(0.85 + R() * 0.3) });
    }
    B.flush(hinge);
    petals.push(hinge.bone);
  }
  // a crown knot where the roots gather (it lets go as the petals part)
  const knot = pivot(K, cocoon, [0, h * 1.03, 0], 'knot');
  if (lod < 2) { const B = new Batch(K); B.add(new T.SphereGeometry(w * 0.06, 6, 4), M.bark('oak'), { pos: [0, 0, 0], scale: [1, 0.7, 1], color: rootC }); B.flush(knot); }
  // roots crawling over the plot from the cocoon's foot
  const B2 = new Batch(K), nc = L(lod, o.roots ?? 10, 6, 0), crawl = pivot(K, root, [0, 0, 0], 'roots');
  for (let i = 0; i < nc; i++) {
    const a = i / nc * TAU + R() * 0.4, r0 = 0.48, p0 = [Math.cos(a) * w * r0, 0.02, Math.sin(a) * d * r0], len = 0.25 + R() * 0.3;
    B2.add(sweep(K, [p0, [p0[0] + Math.cos(a + 0.3) * len * 0.5, 0.025, p0[2] + Math.sin(a + 0.3) * len * 0.5], [p0[0] + Math.cos(a - 0.2) * len, 0.0, p0[2] + Math.sin(a - 0.2) * len]], (t) => 0.025 * (1 - t) + 0.004, { seg: 4, steps: L(lod, 6, 4), flat: 0.4 }), M.bark('birch', [1, 3]), { color: rootC });
  }
  B2.flush(crawl);
  return done(root, { sockets: { crown: [0, h, 0] }, bones: { cocoon, roots: crawl }, growth: { cocoon: cocoon.bone, roots: crawl.bone, petals, axes, knot: knot.bone } });
}
// hatchCocoon(K, o): the Brood Hollow's hatching cocoon, sized to the beast: an egg of woven vines with
// glowing veins that splits into petals from the top and opens. o: { r (radius), h (height), petals (5), team, seed,
// lod }. moving: { petals: [pivots hinged at the foot] }; open(k) (0 shut .. 1 open, petals flat out).
export function hatchCocoon(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'hatchCocoon'), lod = root.lod, M = mats(K), R = rng(o.seed || 73);
  const r = o.r || 0.4, h = o.h || r * 2.2, np = o.petals || 5, team = o.team ?? 0xc0392b;
  const vein = M.glow(CPAL.fey, 0.5, 2.2, { color: 0x1a1410 });
  const shell = col(K, 0x8a7a52), n3 = noise3(o.seed || 73);
  const petals = [], axes = [];
  const egg = (v) => r * Math.sin(Math.min(1, v * 1.02) * PI) * (1 - v * 0.25) + 0.01;
  for (let i = 0; i < np; i++) {
    const a0 = i / np * TAU, a1 = (i + 1) / np * TAU, am = (a0 + a1) / 2;
    const hp = [Math.cos(am) * r * 0.55, 0.02, Math.sin(am) * r * 0.55], hinge = pivot(K, root, hp, 'petal' + i);
    axes.push([-Math.sin(am), 0, Math.cos(am)]);
    const B = new Batch(K), su = L(lod, 6, 4, 2), sv = L(lod, 10, 6, 3), pos = [], uv = [], idx = [];
    for (let j = 0; j <= sv; j++) for (let k = 0; k <= su; k++) {
      const v = j / sv, a = lerp(a0 + 0.015, a1 - 0.015, k / su), rr = egg(v) * (1 + (fbm3(n3, Math.cos(a) * 3, v * 4, Math.sin(a) * 3, 3) - 0.5) * 0.15);
      pos.push(Math.cos(a) * rr - hp[0], v * h - 0.02, Math.sin(a) * rr - hp[2]); uv.push(k / su, v * 3);
    }
    for (let j = 0; j < sv; j++) for (let k = 0; k < su; k++) { const a = j * (su + 1) + k, b = a + su + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    B.add(g, M.bark('yew', [2, 3]), { color: (x, y) => shell.clone().multiplyScalar(0.75 + 0.35 * (y / h)) });
    // veins along the petal's middle and its edges, glowing
    if (lod < 2) for (const t of [0.5]) { const pts = []; for (let j = 0; j <= 6; j++) { const v = j / 6 * 0.95, a = lerp(a0, a1, t + Math.sin(v * 6) * 0.06), rr = egg(v) + 0.006; pts.push([Math.cos(a) * rr - hp[0], v * h - 0.02, Math.sin(a) * rr - hp[2]]); } B.add(sweep(K, pts, 0.008, { seg: 4, steps: L(lod, 12, 6) }), vein, {}); }
    B.flush(hinge);
    petals.push(hinge.bone);
  }
  // a glow at the heart, seen when it opens
  const core = new Batch(K); core.add(new T.SphereGeometry(r * 0.45, 12, 8), vein, { pos: [0, h * 0.3, 0], scale: [1, 0.6, 1] }); core.flush(root);
  return done(root, { sockets: { spawn: [0, 0.05, 0] }, bones: { petals }, hatch: { petals, axes } });
}

// ---------------------------------------------------------------- damage
// brokenBough(K, { length, r, species, leaves (brown cards), seed, lod }): a fallen limb lying on the ground
// with a split, splintered end and dead twigs
export function brokenBough(K, o = {}) {
  const root = begin(K, o, 'brokenBough'), lod = root.lod, R = rng(o.seed || 75);
  const len = o.length || 0.9, r = o.r || 0.05;
  const path = [[-len / 2, r * 0.8, 0], [-len * 0.1, r * 0.9, 0.04], [len / 2, r * 0.7, -0.02]];
  barkLimb(K, within(root, { path, r: [r, r * 0.55], species: o.species || 'oak', stub: true, moss: 0.2, lod, seed: o.seed || 75, knots: 2 }));
  for (let i = 0; i < L(lod, 4, 2, 0); i++) {
    const t = 0.25 + i * 0.18, x = lerp(-len / 2, len / 2, t), a = (i % 2 ? 1 : -1) * (0.5 + R() * 0.5);
    barkLimb(K, within(root, { path: [[x, r, 0], [x + 0.08, r + 0.08, Math.sin(a) * 0.1], [x + 0.14, r + 0.1 + R() * 0.06, Math.sin(a) * 0.2]], r: [r * 0.3, r * 0.08], knots: 0, burls: 0, moss: 0, lod: Math.max(1, lod), seed: i + 3 }));
  }
  if (o.leaves !== false && lod < 2) leafCards(K, within(root, { species: 'broad', crown: { center: [len * 0.3, 0.15, 0], radius: [0.2, 0.05, 0.2], count: 16, size: 0.22 }, damage: 1, lod, seed: o.seed || 75 }));
  return done(root, { sockets: {}, moving: {} });
}
// sapSplit(K, { length, width, seed, lod }): a split in living bark bleeding glowing amber sap: a dark wound
// with rolled lips and runs of sap below it. Lies on the plane z = 0, facing +z (put it on a trunk).
export function sapSplit(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'sapSplit'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 77);
  const len = o.length || 0.3, w = o.width || 0.04;
  const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([Math.sin(t * 7 + R()) * w * 0.4, len * (0.5 - t), 0]); }
  B.add(strip(K, pts, (t) => w * 0.5 * Math.sin(PI * t), { side: [1, 0, 0], steps: L(lod, 10, 5, 3), normal: [0, 0, 1] }), M.leather(), { color: col(K, 0x140e0a) });
  if (lod < 2) for (const sd of [-1, 1]) B.add(sweep(K, pts.map((p, i) => [p[0] + sd * w * 0.5 * Math.sin(PI * i / 6), p[1], 0.006]), w * 0.15, { seg: 5, steps: L(lod, 12, 6) }), M.bark('oak'), { color: col(K, CPAL.oak) });
  const sap = M.glow(CPAL.sap, 0.5, 2.0, { color: 0x6a3a10, rough: 0.2 });
  for (let i = 0; i < L(lod, 3, 2, 1); i++) { const x0 = (R() - 0.5) * w * 0.4, y0 = len * (0.2 - R() * 0.5), l = 0.05 + R() * 0.12; B.add(sweep(K, [[x0, y0, 0.004], [x0 + (R() - 0.5) * 0.01, y0 - l * 0.5, 0.006], [x0, y0 - l, 0.006]], (t) => 0.007 * (1 - t * 0.3) + (t > 0.9 ? 0.003 : 0), { seg: 5, steps: 4 }), sap, {}); }
  B.add(strip(K, pts, (t) => w * 0.18 * Math.sin(PI * t), { side: [1, 0, 0], steps: 6, normal: [0, 0, 1] }), sap, { pos: [0, 0, 0.002] });
  B.flush(root);
  return done(root, { sockets: {}, moving: {} });
}
// tornCloth(K, { w, h, team, strips (count), seed, lod }): what is left of a banner or awning: ragged strips
// of different lengths hanging from a line along x. moving: { cloth }, wave(t, wind).
export function tornCloth(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'tornCloth'), lod = root.lod, M = mats(K), R = rng(o.seed || 79);
  const w = o.w || 0.3, h = o.h || 0.5, n = L(lod, o.strips || 5, 3, 2), chain = clothChain(K, root, 0, -h, 3);
  for (let i = 0; i < n; i++) {
    const x0 = -w / 2 + i * w / n, x1 = x0 + w / n * (0.7 + R() * 0.3), l = h * (0.3 + R() * 0.7), rows = L(lod, 6, 3, 2);
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= rows; j++) { const v = j / rows, narrow = v * (R() * 0.3); pos.push(lerp(x0, x1, narrow), -v * l, 0, lerp(x1, x0, narrow * 0.5), -v * l * (1 - (j === rows ? R() * 0.3 : 0)), 0); uv.push(0, 1 - v, 1, 1 - v); }
    for (let j = 0; j < rows; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    paintVC(K, g, (x, y) => col(K, 0xffffff).multiplyScalar(0.75 + 0.3 * (-y / h))); addHang(K, g, 0, -h);
    hangSkin(K, root, g, M.dye('cloth', [1, 2]), chain);
  }
  return done(root, { sockets: {}, bones: { cloth: chain.bones }, cloth: chain });
}
// litter(K, { r, count, seed, lod }): fallen leaves and twigs on the ground round a building's foot
export function litter(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'litter'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 81);
  const r = o.r || 0.8, n = L(lod, o.count || 10, Math.ceil((o.count || 10) * 0.5), 2);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R()) * r, s = 0.25 + R() * 0.2;
    const g = new T.PlaneGeometry(s, s).rotateX(-PI / 2); const P = g.attributes.position; for (let k = 0; k < P.count; k++) P.setY(k, (R() - 0.5) * 0.01);
    g.computeVertexNormals();
    B.add(g, M.litter(), { pos: [Math.cos(a) * d, 0.006 + i * 0.0006, Math.sin(a) * d], rot: [0, R() * TAU, 0], color: col(K, 0xffffff).multiplyScalar(0.8 + R() * 0.3) });
  }
  B.flush(root, { shadow: false });
  return done(root, { sockets: {}, moving: {} });
}
// embers(K, { count, spread, seed }): a few glowing coals in split wood (the last damage stage)
export function embers(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'embers'), M = mats(K), B = new Batch(K), R = rng(o.seed || 83);
  const m = M.glow(CPAL.ember, 1.2, 3.0, { color: 0x2a1006 });
  for (let i = 0; i < (o.count || 6); i++) B.add(new T.IcosahedronGeometry(0.012 + R() * 0.01, 0), m, { pos: [(R() - 0.5) * (o.spread || 0.15), R() * 0.02, (R() - 0.5) * (o.spread || 0.15)] });
  B.flush(root, { shadow: false });
  return done(root, { sockets: {}, moving: {} });
}
// the damage kit in one place: leafCards({ damage }) browns and thins a crown; lantern({ cracked }) dims a lantern
export const dmgKit = { brokenBough, sapSplit, tornCloth, litter, embers };

// ---------------------------------------------------------------- bark charm
// barkCharm(K, { tier (1..3), team, lod }): Barkskin Charms on a fey: tier 1 one carved bark charm on a cord,
// tier 2 two charms (and the model adds a bracer), tier 3 adds a bark gorget. Sits at the throat: origin at the
// cord's centre, the charms hanging toward -y, facing +z.
export function barkCharm(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'barkCharm'), lod = root.lod, M = mats(K), B = new Batch(K), tier = o.tier || 1;
  const s = o.size || 0.014;
  B.add(new T.TorusGeometry(s * 2.6, 0.0016, 3, L(lod, 16, 8, 6), PI).rotateZ(PI), o.team !== undefined ? M.dye('cord') : M.cord(), { color: col(K, CPAL.cord) });
  const n = tier >= 2 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const x = n === 1 ? 0 : (i - 0.5) * s * 2.2;
    B.add(K.extrude([[-s * 0.6, 0], [s * 0.6, 0], [s * 0.4, -s * 1.4], [0, -s * 1.9], [-s * 0.4, -s * 1.4]], s * 0.35, s * 0.1), M.bark('oak', [0.2, 0.2]), { pos: [x, -s * 2.6, s * 0.2], color: col(K, CPAL.oak) });
    if (lod < 2) B.add(new T.PlaneGeometry(s * 0.9, s * 0.9), M.rune(CPAL.rune), { pos: [x, -s * 3.4, s * 0.4] });
  }
  if (tier >= 3) B.add(new T.TorusGeometry(s * 3.4, s * 0.7, 3, L(lod, 14, 8, 6), PI * 0.9).rotateZ(PI * 1.05), M.bark('oak', [0.3, 0.3]), { pos: [0, -s * 0.5, -s * 0.5], scale: [1, 0.8, 1.1], color: col(K, CPAL.oak) });
  B.flush(root);
  return done(root, { sockets: {}, moving: {} });
}

// growthPose(P, growth, k): the growth cocoon at k (0..1: the roots spread over the plot, then the cocoon rises); for a
// 'build' clip pass phase. hatchPose(P, hatch, k): the petals fall open (0 shut .. 1 flat out).
// The whole construction for progress p (0..1), so that nothing in it changes all at once: the roots crawl out over
// the first 15%, the cocoon rises by 28%; from 24% the knot lets go and the petals split from the crown and peel
// outward one after another (each over half the build, to lean out at about 70 degrees, over the plot's edge) while the building grows up through them; from about 78% the
// open petals are drawn back into the earth at their feet and the roots with them, all gone by 97%.
export function growthPose(P, g, p) {
  const T = P.K.THREE, tiny = 0.02, B = P.B;
  B[g.roots].scale.setScalar(Math.max(tiny, smooth(p / 0.15) * (1 - smooth((p - 0.82) / 0.15))));
  const rise = smooth((p - 0.02) / 0.26);
  B[g.cocoon].scale.set(0.9 + 0.1 * rise, Math.max(tiny, rise), 0.9 + 0.1 * rise);
  if (g.knot) B[g.knot].scale.setScalar(Math.max(tiny, 1 - smooth((p - 0.24) / 0.07)));
  if (!g.petals) return;
  const n = g.petals.length;
  g.petals.forEach((b, i) => {
    const st = ((i * 2) % n) / n * 0.1, open = smooth((p - 0.24 - st) / 0.5), gone = smooth((p - 0.78 - st * 0.5) / 0.17);
    B[b].quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(...g.axes[i]), -open * 1.25));
    B[b].scale.setScalar(Math.max(tiny, 1 - gone)); B[b].position.y -= gone * 0.08;
  });
}
// The time a building's own parts keep under the cocoon: they were laid out over 0.45..1 of it (the first half was the
// cocoon's); this spreads that over progress 0.25..0.95, so the building grows through the opening cocoon for most of
// the build and stands whole a moment before it is done.
export function growthTime(p) { return p < 0.25 ? p * 1.8 : Math.min(1, 0.45 + (p - 0.25) * 0.55 / 0.7); }
export function hatchPose(P, h, k) {
  const T = P.K.THREE;
  h.petals.forEach((b, i) => P.B[b].quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(...h.axes[i]), -smooth(k) * 1.6)));
}

// ---------------------------------------------------------------- ground patches (no base plate)
// The detail layers of worn ground: grey earth grain (tinted by the vertex colour) whose coverage falls away at the
// edge in a ragged, speckled fringe, so a patch has no outline and the terrain shows through as it thins. 'court.plot'
// is radial (an ellipse's uv spans 0..1 across it); 'court.trail' fades across u (a strip's width) and at both ends.
// (Painters are self-contained: the layer cache keys on their source.)
const groundPainter = (radial) => (c, S) => {
  const img = c.createImageData(S, S), d = img.data;
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const a = h(xi, yi), b = h(xi + 1, yi), e = h(xi, yi + 1), f = h(xi + 1, yi + 1); return a + (b - a) * sx + (e - a) * sy + (a - b - e + f) * sx * sy; };
  const fb = (x, y) => vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3) * 0.2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S, v = (y + 0.5) / S;
    // how far toward the edge: radial for a patch; across the width and near the ends for a trail
    const e = radial ? Math.hypot(u * 2 - 1, v * 2 - 1) : Math.max(Math.abs(u * 2 - 1), 1 - Math.min(v, 1 - v) * 6);
    const big = fb(u * 5 + 3, v * 5), fine = h(x * 0.73, y * 1.31), edge = e + (big - 0.5) * 0.45;
    let a = Math.min(1, Math.max(0, (0.92 - edge) / 0.32));
    a = a * (0.55 + 0.45 * fine) + (a > 0.97 ? 1 : 0);                     // a speckled fringe, solid inside
    const g = 150 + (fb(u * 22, v * 22) - 0.5) * 120 + (fine - 0.5) * 40;  // earth grain, pebbles and crumbs
    const k = (y * S + x) * 4; d[k] = g * 1.02; d[k + 1] = g; d[k + 2] = g * 0.94; d[k + 3] = Math.min(255, a * 255);
  }
  c.putImageData(img, 0, 0);
};
const groundMat = (K, radial) => K.M.custom({ name: radial ? 'court.plot' : 'court.trail', color: 0xffffff, rough: 1, layer: K.layer(radial ? 'court.plot' : 'court.trail', { albedo: groundPainter(radial), alpha: true }), alpha: 'cutout', grime: 0.3, ao: 0.7 });
// groundPatch(K, { r: [rx, rz] (or one number), color (hex or fn(x, z) -> THREE.Color), seed, lod, bit, unless, y }):
// a patch of worn ground fading into the terrain at a ragged edge (no outline: never a base plate). Origin at its
// centre on the ground. About 2 x (segments) triangles: 64 / 24 / 12.
export function groundPatch(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'groundPatch'), lod = root.lod, n3 = noise3(o.seed || 83);
  const [rx, rz] = Array.isArray(o.r) ? o.r : [o.r || 1, o.r || 1], segs = L(lod, 32, 16, 10), y = o.y ?? 0.006;
  const g = new T.CircleGeometry(1, segs, 0, TAU), P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getY(i); uv.setXY(i, x * 0.5 + 0.5, z * 0.5 + 0.5); P.setXYZ(i, x * rx, y + (fbm3(n3, x * 3, 1, z * 3, 2) - 0.5) * 0.008 * (1 - Math.hypot(x, z)), z * rz); }
  g.index && g.setIndex(Array.from(g.index.array).reduce((a, v, i, A) => (i % 3 ? a : a.concat([A[i], A[i + 2], A[i + 1]])), []));
  g.computeVertexNormals();
  const cf = typeof o.color === 'function' ? o.color : (() => { const c = col(K, o.color ?? CPAL.earth); return (x, z) => c.clone().multiplyScalar(0.85 + fbm3(n3, x * 4, 2, z * 4, 2) * 0.3); })();
  paintVC(K, g, (x, yy, z) => cf(x, z));
  K.mesh(g, groundMat(K, true), { bone: root.bone, m: root.m || undefined, label: root.label, variant: root.variant, unless: root.unless, shadow: false });
  return done(root, { sockets: {}, moving: {} });
}
// groundTrail(K, { path: [[x, z]...], w (half width, or fn(t)), color, seed, lod, bit, unless }): a trodden path that
// fades at its sides and ends.
export function groundTrail(K, o = {}) {
  const root = begin(K, o, 'groundTrail'), lod = root.lod, n3 = noise3(o.seed || 85);
  const pts = (o.path || [[0, 0], [0, 1]]).map(([x, z]) => [x, o.y ?? 0.01, z]);
  const g = strip(K, pts, o.w ?? 0.15, { side: [1, 0, 0], normal: [0, 1, 0], steps: L(lod, 12, 6, 3), cols: L(lod, 3, 2, 1) });
  const c = col(K, o.color ?? 0x7a6448);
  paintVC(K, g, (x, y, z) => c.clone().multiplyScalar(0.85 + fbm3(n3, x * 6, 3, z * 6, 2) * 0.3));
  K.mesh(g, groundMat(K, false), { bone: root.bone, m: root.m || undefined, label: root.label, variant: root.variant, unless: root.unless, shadow: false });
  return done(root, { sockets: {}, moving: {} });
}
