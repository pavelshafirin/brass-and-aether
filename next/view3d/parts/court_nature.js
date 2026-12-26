// Living wood and the forest floor: bark limbs, root flares and buttresses, leaf cards in five species, the team
// blossom, moss cushions, fieldstone, moonstone, ferns, toadstools, bracket fungi and crystal clusters.
import { TAU, PI, clamp, lerp, smooth, rng, hash, noise3, fbm3, L, CPAL, Batch, begin, pivot, sweep, strip, col, mixc, paintVC, shadeVC, displace, skinGeo, done } from './court_base.js';
import { mats } from './court_mat.js';

const BARK = { oak: CPAL.oak, pine: CPAL.pine, birch: CPAL.birch, yew: CPAL.yew, silver: CPAL.silver, dead: 0x948a7c, moon: 0xc4c8ce };
// the vertex colour of bark: the species' tone, darker toward the ground and in the hollows, moss on the shaded north
// (-z) and upper faces, lichen spots on old wood. o: { species, moss (0..1), lichen (0..1), seed }
export function barkColor(K, o = {}) {
  const sp = o.species || 'oak', base = col(K, BARK[sp] ?? CPAL.oak), moss = col(K, CPAL.moss), mossL = col(K, CPAL.mossLight), lichen = col(K, CPAL.lichen), dark = col(K, CPAL.oakDark);
  const n3 = noise3(o.seed || 3), mk = o.moss ?? 0.4, lk = o.lichen ?? 0.15;
  return (x, y, z, nx, ny, nz) => {
    const m = fbm3(n3, x * 6, y * 6, z * 6, 3);
    let c = base.clone().multiplyScalar(0.85 + m * 0.3);
    c = mixc(c, dark, smooth((0.12 - y) / 0.12) * 0.35);
    const mossy = smooth((ny * 0.55 - nz * 0.6 - 0.05 + (m - 0.5) * 0.9) * 2.5) * mk;
    c = mixc(c, mixc(moss, mossL, m), mossy);
    const li = smooth((n3(x * 30, y * 30, z * 30) - 0.78) * 12) * lk;
    return mixc(c, lichen, li);
  };
}
// texture repeats for bark on a sweep of radius r: square texels, a repeat every ~0.3 tiles round
const barkRep = (r) => { const u = Math.max(1, Math.round(TAU * r / 0.3)); return { uRep: u, vRep: u / (TAU * Math.max(r, 0.01)) }; };

// barkLimb(K, o): a living limb, trunk or cane along a path: it tapers, swells at knots, carries burls and
// moss, and can end in a broken stub. o: { path: [[x,y,z]...], r: [r0, r1] (or fn(t)), species, knots (count),
// burls (count), moss (0..1), lichen, stub (true: a broken end with a callus lip), seed, lod }.
// Returns { root, sockets: { base, tip, along(t) -> { p, r } } }.
export function barkLimb(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'barkLimb'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 5);
  const bsp = o.species === 'silver' ? 'birch' : o.species === 'dead' || o.species === 'moon' ? 'oak' : o.species || 'oak';   // the bark texture ('silver' is bare wood on the birch texture; 'dead' (weathered grey) and 'moon' (silvered) old oak bark)
  const pts = o.path || [[0, 0, 0], [0, 0.5, 0.05], [0.05, 1, 0]], [r0, r1] = Array.isArray(o.r) ? o.r : [o.r || 0.08, (o.r || 0.08) * 0.45];
  const knots = Array.from({ length: o.knots ?? 3 }, () => [0.15 + R() * 0.75, 0.04 + R() * 0.06, 0.1 + R() * 0.15]);
  const rf = typeof o.r === 'function' ? o.r : (t) => lerp(r0, r1, Math.pow(t, 0.9)) * (1 + knots.reduce((a, [kt, w, h]) => a + h * Math.exp(-(((t - kt) / w) ** 2)), 0)) * (1 + smooth((0.06 - t) / 0.06) * 0.25);
  const rr = barkRep(r0), len = pts.reduce((a, p, i) => i ? a + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0, 0);
  const g = sweep(K, pts, rf, { seg: L(lod, 10, 7, 5), steps: Math.max(3, Math.round(len * L(lod, 16, 7, 3))), rough: o.rough ?? L(lod, 0.07, 0.04, 0), noise: o.seed || 5, nfreq: o.nfreq ?? 6, uRep: rr.uRep, vRep: rr.vRep, cap: !o.stub });
  const bc = barkColor(K, { species: o.species, moss: o.moss, lichen: o.lichen, seed: o.seed });
  // (dead and silvered wood: the bark long gone, weathered grey grain)
  const bm = o.species === 'dead' || o.species === 'moon' ? M.wood([3, 1.2]) : M.bark(bsp);
  B.add(g, bm, { color: bc });
  const curve = g.userData.curve, at = (t) => { const p = curve.getPointAt(clamp(t)); return { p: [p.x, p.y, p.z], r: rf(t) }; };
  // burls: lumpy swellings on the limb's surface
  const nb = L(lod, o.burls ?? 1, o.burls ? 1 : 0, 0);
  for (let i = 0; i < nb; i++) {
    const t = 0.2 + R() * 0.6, p = curve.getPointAt(t), tg = curve.getTangentAt(t), a = R() * TAU, side = new T.Vector3(Math.cos(a), 0, Math.sin(a)).addScaledVector(tg, -tg.y * 0).normalize();
    const rad = rf(t) * (0.45 + R() * 0.3), bg = new T.IcosahedronGeometry(1, L(lod, 2, 1, 1)), n3 = noise3(R() * 999 | 0);
    displace(bg, (x, y, z) => (fbm3(n3, x * 2, y * 2, z * 2, 3) - 0.5) * 0.5);
    B.add(bg, bm, { pos: [p.x + side.x * rf(t) * 0.75, p.y + side.y * rf(t) * 0.75, p.z + side.z * rf(t) * 0.75], scale: [rad, rad * 1.3, rad], color: bc });
  }
  // a broken end: jagged splinters round a pale heartwood face, the bark rolled into a callus lip
  if (o.stub) {
    const p = curve.getPointAt(1), tg = curve.getTangentAt(1), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), tg), r = rf(1);
    const sp = new T.CylinderGeometry(0, 1, 1, 5, 1);
    for (let i = 0; i < L(lod, 6, 3, 0); i++) { const a = i / 6 * TAU + R(); B.add(sp, M.wood(), { pos: [p.x + Math.cos(a) * r * 0.5, p.y, p.z + Math.sin(a) * r * 0.5], quat: q, scale: [r * 0.3, r * (0.5 + R() * 1.2), r * 0.3], color: col(K, CPAL.sapwood) }); }
    B.add(new T.CircleGeometry(r * 0.98, L(lod, 12, 8, 5)).rotateX(-PI / 2), M.wood(), { pos: [p.x, p.y, p.z], quat: q, color: col(K, CPAL.sapwood) });
    B.add(new T.TorusGeometry(r * 0.95, r * 0.12, 5, L(lod, 12, 8, 5)).rotateX(PI / 2), bm, { pos: [p.x, p.y, p.z], quat: q, color: bc });
  }
  // moss tufts along the top of the limb (cards; full detail only)
  if (lod === 0 && (o.moss ?? 0.4) > 0.3) {
    for (let i = 0; i < 4; i++) {
      const t = 0.1 + R() * 0.7, p = curve.getPointAt(t), tg = curve.getTangentAt(t), up = new T.Vector3(0, 1, 0).addScaledVector(tg, -tg.y).normalize(), r = rf(t);
      const c0 = p.clone().addScaledVector(up, r * 0.85), c1 = c0.clone().addScaledVector(tg, Math.min(0.25, r * 3));
      B.add(strip(K, [[c0.x, c0.y, c0.z], [c1.x, c1.y, c1.z]], r * 0.5, { side: [up.x, up.y, up.z], steps: 1, normal: [up.x, up.y, up.z], uv: [R() * 0.5, 0, R() * 0.5 + 0.5, 1] }).rotateX(0), M.mossCard(), { color: col(K, CPAL.moss) });
    }
  }
  B.flush(root);
  return done(root, { sockets: { base: pts[0], tip: pts[pts.length - 1], along: at }, moving: {} });
}

// rootFoot(K, o): where a trunk meets the ground: the bole flares and splits into surface roots that snake
// out and dive under. o: { r (trunk radius at 0.5 tiles up), roots (count, 6), reach (how far they run, 3 r),
// height (flare height), species, moss, seed, lod }. The trunk continues above from sockets.top.
export function rootFoot(K, o = {}) {
  const root = begin(K, o, 'rootFoot'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 9);
  const r = o.r || 0.2, n = L(lod, o.roots || 6, Math.ceil((o.roots || 6) * 0.6), 0), reach = o.reach || r * 3, h = o.height || r * 2.2, sp = o.species || 'oak';
  const bc = barkColor(K, { species: sp, moss: o.moss ?? 0.5, seed: o.seed });
  // the flared bole: a lathe whose radius swells toward the ground, lobed where the roots leave
  const nh = L(lod, 6, 4, 2), prof = []; for (let i = 0; i <= nh; i++) { const t = i / nh; prof.push([r * (1 + Math.pow(1 - t, 3) * 0.9), t * h]); }
  const lg = new K.THREE.LatheGeometry(prof.map((p) => new K.THREE.Vector2(...p)), L(lod, 18, 10, 6));
  const P = lg.attributes.position, a0 = R() * TAU;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), lobe = Math.pow(Math.max(0, Math.cos((a - a0) * n / 2)), 4) * Math.pow(1 - y / h, 2) * 0.35 + 1; P.setXYZ(i, x * lobe, y, z * lobe); }
  lg.computeVertexNormals();
  const rr = barkRep(r); const U = lg.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * rr.uRep, U.getY(i) * h * rr.vRep);
  B.add(lg, M.bark(sp), { color: bc });
  // the roots: each leaves the bole at a lobe, arches over the ground and dives in, tapering
  const tips = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU + (R() - 0.5) * 0.3, ca = Math.cos(a), sa = Math.sin(a), len = reach * (0.7 + R() * 0.5), wob = (R() - 0.5) * 0.4;
    const path = [[ca * r * 0.7, h * 0.35, sa * r * 0.7], [ca * r * 1.4, h * 0.12, sa * r * 1.4], [Math.cos(a + wob * 0.5) * len * 0.6, 0.03, Math.sin(a + wob * 0.5) * len * 0.6], [Math.cos(a + wob) * len, -0.04, Math.sin(a + wob) * len]];
    B.add(sweep(K, path, (t) => r * 0.42 * Math.pow(1 - t, 0.9) + 0.008, { seg: L(lod, 6, 4, 3), steps: L(lod, 8, 4, 2), rough: L(lod, 0.12, 0.06, 0), flat: 0.35, noise: i + 3, ...barkRep(r * 0.4) }), M.bark(sp), { color: bc });
    tips.push(path[2]);
  }
  B.flush(root);
  return done(root, { sockets: { top: [0, h, 0], roots: tips }, moving: {} });
}
// buttress(K, o): plank buttresses, the tall thin fins that brace an old trunk (fig, ceiba): o: { r (trunk
// radius), n (fins, 4), height (where they leave the trunk), reach, thick, species, seed, lod }
export function buttress(K, o = {}) {
  const root = begin(K, o, 'buttress'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 13);
  const r = o.r || 0.25, n = o.n || 4, h = o.height || r * 4, reach = o.reach || r * 3.2, th = o.thick || r * 0.22, sp = o.species || 'oak';
  const bc = barkColor(K, { species: sp, moss: o.moss ?? 0.5, seed: o.seed });
  for (let i = 0; i < n; i++) {
    const a = (o.a0 || 0) + i / n * TAU + (R() - 0.5) * 0.5, ca = Math.cos(a), sa = Math.sin(a), bend = (R() - 0.5) * 0.5;
    const rings = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6, d = r * 0.6 + (reach - r * 0.6) * t, ab = a + bend * t * t, hh = h * Math.pow(1 - t, 1.6) + 0.03;
      rings.push({ p: [Math.cos(ab) * d, hh * 0.5, Math.sin(ab) * d], rx: th * (1 - t * 0.6) * (1 + 0.6 * Math.pow(1 - t, 4)), ry: hh * 0.5, n: 2.6, flat: 0.0 });
    }
    const g = skinGeo(K, rings, { seg: L(lod, 12, 8, 6), steps: L(lod, 14, 6, 3), uRep: 2, vRep: 3 });
    // the fin's top edge wavers; its foot sinks a little into the ground
    const n3 = noise3(i + 20), P = g.attributes.position;
    for (let v = 0; v < P.count; v++) { const y = P.getY(v); P.setY(v, y + (y > 0.05 ? (n3(P.getX(v) * 8, y * 8, P.getZ(v) * 8) - 0.5) * 0.04 : -0.03)); }
    g.computeVertexNormals();
    B.add(g, M.bark(sp), { color: bc });
  }
  B.flush(root);
  return done(root, { sockets: {}, moving: {} });
}

// ---------------------------------------------------------------- leaves and blossom
// leafCards(K, o): see-through leaf-sprig cards in one species, swaying on the kit's wind.
//   species: 'broad' (oak: Heart Grove, Glade), 'needle' (pine tufts: Eyrie), 'strap' (willow: Moonwell), 'gold'
//   (Shrine), 'violet' (nightshade: Bower); items: [{ p, s, c }] as the kit's foliage takes them, or crown: { center,
//   radius: [rx, ry, rz], count } to scatter cards over an ellipsoid crown; tint (species default), lod
//   (LOD 1 keeps about 40% of the cards, a little larger; LOD 2 a few big clump cards); seed; damage (0..1: browned
//   and thinned cards, the dmgKit look).
// Returns { root, mesh }.
const SPECIES_TINT = { broad: [0x6f9a48, 0x557e38, 0x8aac52], needle: [0x4e7a5c, 0x3e6a52, 0x5f8a66], strap: [0xaab89a, 0x96aa88, 0xc0ccb0], gold: [0xe0b850, 0xd0a040, 0xecc868], violet: [0x5a3a6a, 0x46305a, 0x704a80] };
export function leafCards(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'leafCards'), lod = root.lod, R = rng(o.seed || 17), sp = o.species || 'broad', M = mats(K);
  let items = o.items;
  const cr = o.crown;
  if (!items && cr) {
    const [rx, ry, rz] = Array.isArray(cr.radius) ? cr.radius : [cr.radius, cr.radius * 0.7, cr.radius];
    items = [];
    for (let i = 0; i < (cr.count || 200); i++) {
      // biased to the outer shell: leaves are where the light is
      const u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u), k = Math.pow(R(), 0.25);
      items.push({ p: [cr.center[0] + Math.cos(a) * s * rx * k, cr.center[1] + u * ry * k, cr.center[2] + Math.sin(a) * s * rz * k], s: (cr.size || 0.6) * (0.75 + R() * 0.5) });
    }
  }
  const tints = SPECIES_TINT[sp] || SPECIES_TINT.broad, dmg = o.damage || 0, brown = [0x8a6a32, 0x6e5228, 0x9a7a40];
  const keep = L(lod, 1, 0.4, 0.08), grow = 1 / Math.sqrt(keep);
  const list = items.filter((_, i) => hash(i, 77) < keep * (1 - dmg * 0.5)).map((it, i) => ({ p: it.p, s: (it.s ?? 0.6) * grow * (lod === 2 ? 0.8 : 1), ctr: it.ctr, c: it.c ?? (hash(i, 5) < dmg ? brown[i % 3] : tints[i % 3]) }));
  const center = o.center || (cr && cr.center) || [0, 0, 0], radius = o.radius || (cr && (Array.isArray(cr.radius) ? Math.max(...cr.radius) : cr.radius)) || 1;
  // K.cards: crossed quads (3 / 2 / 1 planes by LOD), lit as a rounded crown, swaying in the rig's wind
  K.cards(list, M.leaf(sp), { bone: root.bone, m: root.m || undefined, center, radius, seed: o.seed || 17, label: root.label, variant: root.variant, unless: root.unless });
  return done(root, { sockets: {}, bones: {} });
}
// blossom(K, { team, items | crown (as leafCards), size, lod }): team blossom cards (five-petalled flowers
// lifted toward pale at the petal edges, faintly glowing at night), on the same wind as the leaves.
export function blossom(K, o = {}) {
  const root = begin(K, o, 'blossom'), lod = root.lod, R = rng(o.seed || 19), M = mats(K);
  let items = o.items;
  if (!items && o.crown) {
    const cr = o.crown, [rx, ry, rz] = Array.isArray(cr.radius) ? cr.radius : [cr.radius, cr.radius * 0.7, cr.radius];
    items = []; for (let i = 0; i < (cr.count || 40); i++) { const u = R() * 1.6 - 0.6, a = R() * TAU, s = Math.sqrt(1 - u * u), k = 0.85 + R() * 0.2; items.push({ p: [cr.center[0] + Math.cos(a) * s * rx * k, cr.center[1] + u * ry * k, cr.center[2] + Math.sin(a) * s * rz * k], s: (o.size || 0.22) * (0.7 + R() * 0.6) }); }
  }
  const keep = L(lod, 1, 0.45, 0.15), list = items.filter((_, i) => hash(i, 91) < keep).map((it) => ({ ...it, s: (it.s ?? 0.2) / Math.sqrt(keep) * 0.9 }));
  K.cards(list, M.blossom(o.team ?? 0.85), { bone: root.bone, m: root.m || undefined, center: o.crown ? o.crown.center : [0, 0, 0], radius: o.crown ? (Array.isArray(o.crown.radius) ? o.crown.radius[0] : o.crown.radius) : 1, seed: o.seed || 19, label: root.label, variant: root.variant, unless: root.unless });
  return done(root, { sockets: {}, bones: {} });
}

// ---------------------------------------------------------------- ground dressing
// mossCushion(K, { r, h, seed, lod, tint }): a lumpy cushion of moss with a soft fringe at its foot
export function mossCushion(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'mossCushion'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 23);
  const r = o.r || 0.25, h = o.h || r * 0.45, n3 = noise3(o.seed || 23);
  const g = new T.SphereGeometry(1, L(lod, 14, 9, 6), L(lod, 6, 4, 3), 0, TAU, 0, PI / 2);
  displace(g, (x, y, z) => (fbm3(n3, x * 3, y * 3, z * 3, 3) - 0.5) * 0.45 * (0.3 + y));
  g.scale(r, h, r * (0.8 + R() * 0.3));
  const moss = col(K, o.tint ?? CPAL.moss), light = col(K, CPAL.mossLight), dark = col(K, CPAL.mossDark);
  paintVC(K, g, (x, y, z, nx, ny) => { const m = fbm3(n3, x * 14, y * 14, z * 14, 3); return mixc(mixc(dark, moss, smooth(y / h * 2 + m * 0.6)), light, smooth((m - 0.55) * 5) * 0.6 * ny); });
  B.raw(g, M.moss());
  if (lod < 2) {
    // the fringe: moss fronds standing round the foot, so the cushion's edge is soft, not a shell
    const n = L(lod, 10, 6), pts = [];
    for (let i = 0; i <= n; i++) { const a = i / n * TAU; pts.push([Math.cos(a) * r * 0.98, 0, Math.sin(a) * r * 0.98 * 0.95]); }
    for (let i = 0; i < n; i++) {
      const a = (i + 0.5) / n * TAU, p0 = pts[i], p1 = pts[i + 1], nx = Math.cos(a), nz = Math.sin(a);
      const sg = strip(K, [[(p0[0] + p1[0]) / 2, -0.01, (p0[2] + p1[2]) / 2], [(p0[0] + p1[0]) / 2 + nx * h * 0.15, h * 0.55, (p0[2] + p1[2]) / 2 + nz * h * 0.15]], Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) * 0.6, { side: [-nz, 0, nx], steps: 1, normal: [nx, 0.6, nz], uv: [i / n, 0, (i + 1) / n, 0.98] });
      B.add(sg, M.mossCard(), { color: moss });
    }
  }
  B.flush(root);
  return done(root, { sockets: { top: [0, h, 0] }, moving: {} });
}
// fieldstone(K, { size: [x, y, z], seed, moss, lichen, lod, sink }): a weathered field stone: rounded, with a
// few flat split faces, sitting sunk into the ground; moss on its top and north side, lichen rosettes.
export function fieldstone(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'fieldstone'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 29);
  const [sx, sy, sz] = o.size || [0.3, 0.18, 0.24], n3 = noise3(o.seed || 29);
  // (subdivision by size: a stepping stone needs far fewer faces than a boulder)
  const big = Math.max(sx, sy, sz), d0 = o.detail ?? (big > 0.2 ? 4 : big > 0.12 ? 3 : 2);
  const g = new T.IcosahedronGeometry(1, L(lod, d0, Math.max(0, d0 - 2), Math.max(0, d0 - 3)));
  // split faces: everything beyond a few random planes is pressed onto them
  const planes = Array.from({ length: 4 }, () => { const a = R() * TAU, e = (R() - 0.3) * 1.2; return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), 0.62 + R() * 0.2]; });
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const k = 1 + (fbm3(n3, x * 2, y * 2, z * 2, 4) - 0.5) * 0.35; x *= k; y *= k; z *= k;
    for (const [a, b, c, d] of planes) { const t = x * a + y * b + z * c - d; if (t > 0) { x -= a * t * 0.9; y -= b * t * 0.9; z -= c * t * 0.9; } }
    P.setXYZ(i, x * sx, y * sy, z * sz);
  }
  g.computeVertexNormals();
  g.translate(0, sy * (1 - (o.sink ?? 0.35)), 0);
  const stone = col(K, o.color ?? CPAL.stone), dark = col(K, CPAL.stoneDark), moss = col(K, CPAL.moss), lichen = col(K, CPAL.lichen), mk = o.moss ?? 0.5, lk = o.lichen ?? 0.4;
  paintVC(K, g, (x, y, z, nx, ny, nz) => {
    const m = fbm3(n3, x * 9, y * 9, z * 9, 3);
    let c = mixc(dark, stone, 0.55 + m * 0.6);
    c = mixc(c, dark, smooth((0.03 - y) / 0.05) * 0.5);
    c = mixc(c, moss, smooth((ny * 0.7 - nz * 0.5 + (m - 0.5) - 0.25) * 3) * mk);
    return mixc(c, lichen, smooth((n3(x * 40, y * 40, z * 40) - 0.72) * 10) * lk);
  });
  B.raw(g, M.rock(2));
  B.flush(root);
  return done(root, { sockets: { top: [0, sy * 1.6, 0] }, moving: {} });
}
// moonstone(K, { shape: 'block' | 'slab' | 'menhir' | 'step', size: [x, y, z], runes (count), runeColor, seed,
// runeGlow ([day, night] for the runes' glow), lod }): carved pale blue-white stone with softened edges and a faint
// polish; runes glow (night-driven).
export function moonstone(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'moonstone'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 31), n3 = noise3(o.seed || 31);
  const shape = o.shape || 'block', [sx, sy, sz] = o.size || (shape === 'menhir' ? [0.22, 0.7, 0.16] : shape === 'slab' ? [0.5, 0.08, 0.36] : [0.3, 0.22, 0.24]);
  let g;
  if (shape === 'menhir') {
    const nr0 = L(lod, 10, 7, 4), prof = []; for (let i = 0; i <= nr0; i++) { const t = i / nr0; prof.push(new T.Vector2(Math.max(0.02, (1 - Math.pow(t, 3) * 0.6) * (t > 0.92 ? Math.sqrt(1 - ((t - 0.92) / 0.08) ** 2) : 1)), t)); }
    g = new T.LatheGeometry(prof, L(lod, 12, 8, 6)); g.scale(sx / 2, sy, sz / 2);
  } else { g = K.box(sx, sy, sz, Math.min(sx, sy, sz) * 0.12, L(lod, 3, 2, 1)); g.translate(0, sy / 2, 0); }
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = (fbm3(n3, x * 5, y * 5, z * 5, 3) - 0.5) * 0.06 * Math.min(sx, sz); P.setXYZ(i, x + d, y + d * 0.3, z + d); }
  g.computeVertexNormals();
  const base = col(K, CPAL.moonstone), cold = col(K, 0xa8b8cc), moss = col(K, CPAL.moss);
  B.add(g, M.moonstone(), { color: (x, y, z, nx, ny, nz) => { const m = fbm3(n3, x * 8, y * 8, z * 8, 3); return mixc(mixc(cold, base, 0.4 + m * 0.7), moss, smooth((0.05 - y) / 0.05) * 0.5 + smooth((ny - 0.6) * 4) * smooth((m - 0.6) * 6) * 0.5); } });
  // runes cut into the south face (+z): small quads of the rune atlas, glowing
  const nr = L(lod, o.runes ?? (shape === 'menhir' ? 3 : 1), o.runes ?? (shape === 'menhir' ? 3 : 1), 0);
  for (let i = 0; i < nr; i++) {
    const k = Math.floor(R() * 16), s = Math.min(sx, sy) * (shape === 'menhir' ? 0.55 : 0.5), y = shape === 'menhir' ? sy * (0.75 - i * 0.22) : sy / 2, zf = shape === 'menhir' ? sz / 2 * (1 - Math.pow(y / sy, 3) * 0.6) + 0.004 : sz / 2 + 0.004;
    const q = new T.PlaneGeometry(s, s), U = q.attributes.uv, cu = (k % 4) / 4, cv = 1 - (Math.floor(k / 4) + 1) / 4;
    for (let j = 0; j < U.count; j++) U.setXY(j, cu + U.getX(j) / 4, cv + U.getY(j) / 4);
    B.add(q, M.rune(o.runeColor ?? CPAL.rune, ...(o.runeGlow || [])), { pos: [0, y, zf] });
  }
  B.flush(root);
  return done(root, { sockets: { top: [0, sy, 0], face: [0, sy / 2, sz / 2] }, moving: {} });
}
// fern(K, { fronds, length, seed, lod, tint }): a clump of arching fronds from one crown
export function fern(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'fern'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 37);
  const n = L(lod, o.fronds || 9, Math.ceil((o.fronds || 9) * 0.6), 3), len = o.length || 0.4, tint = col(K, o.tint ?? 0x6a9a48);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R() * 0.5, ca = Math.cos(a), sa = Math.sin(a), up = 0.75 + R() * 0.25, l = len * (0.7 + R() * 0.4);
    const pts = [[0, 0.01, 0], [ca * l * 0.3, l * 0.5 * up, sa * l * 0.3], [ca * l * 0.7, l * 0.55 * up, sa * l * 0.7], [ca * l, l * 0.25 * up, sa * l]];
    B.add(strip(K, pts, (t) => l * 0.2 * Math.sin(PI * Math.pow(t, 0.7) * 0.95 + 0.05), { side: [-sa, 0, ca], steps: L(lod, 6, 3, 2), normal: [ca * 0.3, 1, sa * 0.3], cup: 0.25 }), M.fern(), { color: tint.clone().multiplyScalar(0.85 + R() * 0.3) });
  }
  B.flush(root);
  return done(root, { sockets: {}, moving: {} });
}
// toadstool(K, { count, team, cap (hex, instead of the team dye), height, seed, lod, glow (gill light colour) }):
// a cluster of toadstools with dyed caps flecked with pale warts, ribbed gills that glow at night, curved stems with
// a ring. The yard's standing lights.
export function toadstool(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'toadstool'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 41);
  const n = L(lod, o.count || 3, Math.min(2, o.count || 3), 1), H = o.height || 0.22;
  const capM = o.cap !== undefined ? M.dye('hide') : M.dye('hide'), gillM = M.glow(o.glow ?? CPAL.fey, 0.12, 1.6, { color: 0xd8d0b8, rough: 0.8 });
  const segs = L(lod, 8, 6, 4), stem = col(K, 0xe2d8c0);
  for (let i = 0; i < n; i++) {
    const h = H * (i ? 0.45 + R() * 0.35 : 1), r = h * 0.42, a = i * 2.3 + R(), d = i ? H * (0.25 + R() * 0.15) : 0, x = Math.cos(a) * d, z = Math.sin(a) * d, lean = (R() - 0.5) * 0.3;
    // stem: curved, swollen at the foot, with a skirt ring under the cap
    B.add(sweep(K, [[x, 0, z], [x + lean * h * 0.3, h * 0.5, z], [x + lean * h * 0.5, h * 0.92, z]], (t) => r * (0.26 - t * 0.08) * (1 + smooth((0.15 - t) / 0.15) * 0.4), { seg: L(lod, 6, 4, 3), steps: L(lod, 3, 2, 1), cap: false }), M.bone(), { color: stem });
    const cx = x + lean * h * 0.5, cy = h * 0.92;
    if (lod < 2) B.add(new T.CylinderGeometry(r * 0.3, r * 0.42, h * 0.06, segs, 1, true), M.bone(), { pos: [cx, h * 0.72, z], color: stem });
    // cap: a dome with an in-rolled edge
    const prof = []; const pr = L(lod, 4, 3, 2); for (let k = 0; k <= pr; k++) { const t = k / pr, ang = t * PI / 2; prof.push(new T.Vector2(Math.max(0.001, Math.cos(ang) * r), Math.sin(ang) * r * 0.62)); }
    prof.unshift(new T.Vector2(r * 0.94, -r * 0.08));
    const cg = new T.LatheGeometry(prof.reverse(), segs);
    B.add(cg, capM, { pos: [cx, cy, z], rot: [lean * 0.4, 0, 0], color: (px, py) => col(K, 0xffffff).multiplyScalar(0.85 + py / r * 0.4) });
    // gills: a ribbed underside (a cone of radial ridges)
    const gg = new T.CylinderGeometry(r * 0.93, r * 0.2, r * 0.14, lod ? segs : segs * 2, 1, true), GP = gg.attributes.position;
    for (let k = 0; k < GP.count; k++) { const ax = GP.getX(k), az = GP.getZ(k), an = Math.atan2(az, ax), rib = 1 + (Math.round(an / TAU * segs * 2) % 2 ? 0.03 : 0); GP.setX(k, ax * rib); GP.setZ(k, az * rib); }
    gg.computeVertexNormals();
    B.add(gg, gillM, { pos: [cx, cy - r * 0.08, z], rot: [lean * 0.4, 0, 0] });
    // pale warts on the cap
    if (lod === 0 && i === 0) for (let k = 0; k < 4; k++) { const u = R() * 0.8 + 0.1, b = R() * TAU, py = Math.sin(u * PI / 2) * r * 0.62, pr = Math.cos(u * PI / 2) * r; B.add(new T.SphereGeometry(r * 0.08, 5, 3), M.bone(), { pos: [cx + Math.cos(b) * pr, cy + py + 0.002, z + Math.sin(b) * pr], scale: [1, 0.4, 1], color: col(K, 0xf2ecdc) }); }
  }
  B.flush(root);
  return done(root, { sockets: { light: [0, H * 0.8, 0] }, moving: {} });
}
// bracketFungus(K, { count, size, seed, lod, tint }): shelf fungi growing out of a surface: they sit on the
// plane z = 0 and grow toward +z (put the group on a trunk facing out); concentric growth bands, a pale rim
export function bracketFungus(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'bracketFungus'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 43);
  const n = L(lod, o.count || 4, o.count || 4, 2), size = o.size || 0.12, tint = col(K, o.tint ?? 0xa87a4c), rim = col(K, 0xe8dcc0), dark = col(K, 0x5a3e28);
  for (let i = 0; i < n; i++) {
    const r = size * (1 - i * 0.18) * (0.85 + R() * 0.3), y = -i * size * 0.55 + (R() - 0.5) * size * 0.2, x = (R() - 0.5) * size * 0.8;
    // a half lathe: the shelf's top slopes down to a thin rim; the underside is flat and pale
    const prof = [new T.Vector2(0.001, r * 0.28), new T.Vector2(r * 0.45, r * 0.26), new T.Vector2(r * 0.85, r * 0.15), new T.Vector2(r, r * 0.04), new T.Vector2(r * 0.97, 0), new T.Vector2(0.001, 0)];
    const g = new T.LatheGeometry(prof, L(lod, 14, 8, 5), -PI / 2, PI);
    g.scale(1, 1, 0.75);
    B.add(g, M.bone(), { pos: [x, y, 0], color: (px, py, pz) => { const d = Math.hypot(px - x, (pz) / 0.75) / r; return py < 0.002 + y ? rim.clone().multiplyScalar(0.9) : mixc(mixc(dark, tint, d * 1.2), rim, smooth((d - 0.86) * 12)).multiplyScalar(0.85 + 0.15 * Math.sin(d * 28)); } });
  }
  B.flush(root);
  return done(root, { sockets: {}, moving: {} });
}
// crystal(K, { count, height, color, team (mixes the team colour into the glow), seed, lod }): a cluster of
// pointed n-sided prisms leaning out from one root, faceted, lit from within (night-driven)
export function crystal(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'crystal'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 47);
  const n = L(lod, o.count || 5, o.count || 5, 3), H = o.height || 0.35, sides = L(lod, 6, 6, 5);
  const c = o.color ?? CPAL.moon, mat = M.crystal(c, o.team === true ? 0.65 : o.team || 0);
  for (let i = 0; i < n; i++) {
    const h = H * (i ? 0.4 + R() * 0.45 : 1), r = h * (0.16 + R() * 0.05), tilt = i ? 0.25 + R() * 0.45 : R() * 0.1, az = R() * TAU;
    const prof = [new T.Vector2(0.001, -h * 0.1), new T.Vector2(r, -h * 0.05), new T.Vector2(r * 1.02, h * 0.72), new T.Vector2(0.001, h)];
    const g = new T.LatheGeometry(prof, sides, R() * 1.0); g.toNonIndexed && (g.index && null);
    const q = new T.Quaternion().setFromEuler(new T.Euler(Math.sin(az) * tilt, 0, Math.cos(az) * tilt));
    B.add(g, mat, { quat: q, pos: [Math.cos(az) * H * 0.08 * (i ? 1 : 0), 0, Math.sin(az) * H * 0.08 * (i ? 1 : 0)] });
  }
  B.flush(root, { shadow: true });
  return done(root, { sockets: { light: [0, H * 0.5, 0] }, moving: {} });
}

// ---------------------------------------------------------------- limestone
// limestone(K, { size: [sx, sy, sz] (half extents), pos, rot, beds (bed thickness, tiles), cuts, box (0: an egg,
// 2.5-4: a block), lump, top (a flat top at this fraction of sy), base (the foot flattened at this height in the
// bone's frame, default 0, so nothing reaches below the ground), detail: [d0, d1, d2], moss, lichen, stain(x, y, z)
// -> 0..1 (a wet streak, darker and greener), seed, lod }): weathered limestone cut like the env rocks (an ellipsoid
// sliced by fracture planes, stepped into beds so a face shows its ledges) and coloured in the bone's frame, so the
// bedding bands, lichen and moss run on across several blocks of one crag: pale buff grey, dark in the bed joints
// and at the foot, lichen on the tops, moss in the joints and on the ledges.
export function limestone(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'limestone'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 41), n3 = noise3(o.seed || 41);
  const [sx, sy, sz] = o.size || [0.5, 0.4, 0.5], det = o.detail || [3, 2, 1];
  let g = new T.IcosahedronGeometry(1, L(lod, det[0], det[1], det[2]));
  g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = K.BGU.mergeVertices(g);
  const P = g.attributes.position, V = T.Vector3, p = new V();
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    if (o.box) { const e = o.box; p.multiplyScalar(1 / Math.pow(Math.pow(Math.abs(p.x), e) + Math.pow(Math.abs(p.y), e) + Math.pow(Math.abs(p.z), e), 1 / e)); }
    const k = 1 + (fbm3(n3, p.x * 1.2 + 4, p.y * 1.4, p.z * 1.2, 3) - 0.5) * (o.lump ?? 0.35);
    P.setXYZ(i, p.x * sx * k, p.y * sy * k, p.z * sz * k);
  }
  const planes = [];
  for (let c = 0; c < (o.cuts ?? 6) + 3; c++) {
    const a = R() * TAU, e = (R() - 0.5) * 0.5, nn = new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
    planes.push([nn, (Math.abs(nn.x) * sx + Math.abs(nn.y) * sy + Math.abs(nn.z) * sz) * (0.5 + R() * 0.3)]);
  }
  if (o.top) planes.push([new V((R() - 0.5) * 0.2, 1, (R() - 0.5) * 0.2).normalize(), sy * o.top]);
  // the placement, so the beds can step by height in the bone's frame
  const m = root.m, mi = m.clone().invert(), w = new V(), beds = o.beds ?? 0.16, y0 = o.base ?? 0;
  for (let i = 0; i < P.count; i++) {
    p.fromBufferAttribute(P, i);
    for (const [nn, d0] of planes) { const s = p.dot(nn); if (s > d0) p.addScaledVector(nn, d0 - s); }
    w.copy(p).applyMatrix4(m);
    if (beds) { const t = (w.y + 9.37) / beds, Lb = Math.floor(t), f = 1 - 0.1 * hash(Lb, (o.seed || 41) & 7) - 0.06 * smooth(1 - Math.abs((t - Lb) - 0.5) * 2); p.x *= f; p.z *= f; }
    const gr = (hash(i, 5) - 0.5) * 0.012; p.x += gr; p.y += gr * 0.5; p.z -= gr;
    P.setXYZ(i, p.x, p.y, p.z);
  }
  g.applyMatrix4(m);
  // the foot: nothing below the ground (pressed onto it, as a rock sits in the soil)
  for (let i = 0; i < P.count; i++) if (P.getY(i) < y0) P.setY(i, y0 + (P.getY(i) - y0) * 0.02);
  g = K.BGU.toCreasedNormals(g, 0.6);
  const Q = g.attributes.position, N = g.attributes.normal, uv = new Float32Array(Q.count * 2);
  for (let i = 0; i < Q.count; i++) { const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i)), x = Q.getX(i), y = Q.getY(i), z = Q.getZ(i);
    const [u, v] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y]; uv[i * 2] = u * 0.8; uv[i * 2 + 1] = v * 0.8; }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const pale = col(K, o.color ?? 0xb0aa9a), mid = col(K, 0x8e897c), dark = col(K, 0x4e4a44), moss = col(K, CPAL.moss), mossL = col(K, CPAL.mossLight), lich = col(K, 0xb8b890), lichW = col(K, 0xd0ccc0), wet = col(K, 0x3e4436);
  const mk = o.moss ?? 0.6, lk = o.lichen ?? 0.5, stain = o.stain;
  paintVC(K, g, (x, y, z, nx, ny, nz) => {
    const f = fbm3(n3, x * 3, y * 3, z * 3, 3), t = (y + 9.37) / (beds || 0.16), bj = 1 - Math.abs((t - Math.floor(t)) - 0.5) * 2;
    let c = mixc(mid, pale, 0.35 + f * 0.8 + hash(Math.floor(t), 3) * 0.25 - 0.12);
    c = mixc(c, dark, smooth((bj - 0.82) * 6) * 0.55 * (1 - Math.max(0, ny)));      // the bed joints, dark on the faces
    c = mixc(c, dark, smooth((y0 + 0.08 - y) / 0.12) * 0.45);                         // the foot, in the soil's shade
    c = mixc(c, dark, smooth(-ny * 1.5) * 0.35);                                       // under the ledges
    if (stain) { const s = stain(x, y, z); c = mixc(c, wet, s * 0.75); }
    c = mixc(c, mixc(moss, mossL, fbm3(n3, x * 11, y * 11, z * 11, 2)), smooth((ny - 0.45) * 3 + (f - 0.5) * 3 + (bj - 0.7) * 2) * mk);
    c = mixc(c, n3(x * 31, y * 31, z * 31) > 0.5 ? lich : lichW, smooth((n3(x * 17, y * 17 + 3, z * 17) - 0.66) * 9) * lk * (0.4 + 0.6 * smooth(ny + 0.5)));
    return c;
  });
  B.raw(g, M.rock(o.rep ?? 1.5));
  B.flush({ bone: root.bone, label: root.label, variant: root.variant, unless: root.unless });
  g.computeBoundingBox();
  return done(Object.assign({}, root, { m: null }), { box: g.boundingBox.clone(), geo: g, sockets: {}, moving: {} });
}

// stickNest(K, { r (outer radius), h (rim height), eggs (count), egg (hex), down (hex, the lining), silver (bleached
// sticks), seed, lod }): a great raptor's nest of sticks laid round in courses, ends sticking out, a cup lined with
// down and moss, eggs in it. Origin at the nest's foot centre. About r 0.3: 900 / 260 / 40.
export function stickNest(K, o = {}) {
  const T = K.THREE, root = begin(K, o, 'stickNest'), lod = root.lod, M = mats(K), B = new Batch(K), R = rng(o.seed || 61);
  const r = o.r || 0.3, h = o.h || r * 0.6, n = L(lod, Math.round(70 * r / 0.3), Math.round(22 * r / 0.3), 0);
  const sc = o.silver ? [0xa8acb2, 0x8a9096] : [0x5a4834, 0x463828, 0x6a5640];
  // the mass: a squat ring, rough, in stick colours
  const bowl = K.lathe([[r * 0.35, 0], [r * 0.95, h * 0.15], [r * 1.02, h * 0.6], [r * 0.85, h], [r * 0.6, h * 0.92], [r * 0.45, h * 0.55], [0.0001, h * 0.45]], L(lod, 14, 9, 6));
  displace(bowl, (x, y, z) => (fbm3(noise3(o.seed || 61), x * 14, y * 14, z * 14, 2) - 0.5) * r * 0.18);
  B.add(bowl, M.wattle([2, 1]), { color: (x, y, z) => col(K, sc[0]).multiplyScalar(0.7 + 0.4 * (y / h)) });
  // the lining: down and moss in the cup
  if (lod < 2) B.add(new T.CircleGeometry(r * 0.55, L(lod, 10, 6)).rotateX(-PI / 2), M.moss(), { pos: [0, h * 0.5, 0], color: col(K, o.down ?? 0xb8ae98) });
  // sticks laid round the rim and poking out
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, y = R() * h * 0.95, rr = r * (0.75 + R() * 0.3), l = r * (0.5 + R() * 0.7), t = a + (R() < 0.5 ? 1 : -1) * (0.9 + R() * 0.8), out = R() * 0.25;
    const p0 = [Math.cos(a) * rr, y, Math.sin(a) * rr], p1 = [p0[0] + Math.cos(t) * l * (1 - out) + Math.cos(a) * l * out, y + (R() - 0.4) * h * 0.4, p0[2] + Math.sin(t) * l * (1 - out) + Math.sin(a) * l * out];
    B.add(sweep(K, [p0, p1], r * (0.025 + R() * 0.02), { seg: 3, steps: 1, cap: false }), M.wood(), { color: col(K, sc[i % sc.length]).multiplyScalar(0.8 + R() * 0.4) });
  }
  for (let i = 0; i < (o.eggs || 0); i++) { const a = i / (o.eggs || 1) * TAU + 0.4; B.add(new T.SphereGeometry(r * 0.13, L(lod, 8, 5, 4), L(lod, 6, 4, 3)), M.bone(), { pos: [Math.cos(a) * r * 0.18, h * 0.58, Math.sin(a) * r * 0.18], scale: [1, 1.3, 1], rot: [0.3, a, 0.4], color: col(K, o.egg ?? 0xe6dcc4) }); }
  B.flush(root);
  return done(root, { sockets: { cup: [0, h * 0.55, 0], rim: [0, h, 0] }, moving: {} });
}
