// The Brass Concord parts library: the core every part builder shares. The shared vocabulary of G.1 in
// view3d/roster/concord.md lives here as numbers (rivet size and pitch, railing heights, lamp and gauge sizes), so that
// every boiler, rail and lamp in the game is built to the same rule; and so do the materials (one paint scheme), the
// part builder (`part`) that collects a part's geometry by material and moving group and merges it, and the small
// recurring details (rivet lines, the TC-stripe, flanges, bolt rings) that the bigger builders are made of.
//
// Every builder in the library has the shape
//   export function name(K, bone, o) -> { sockets, bones, pose, drive, info }
// K is the model builder that a model's build(K, { lod }) receives (view3d/kit.js, MODELS.md); the library imports
// nothing from the kit, so it is handed in, and the LOD is K.lod. `bone` is the bone the part is bound to (default the
// builder's current bone, else 'root'); o.pos / o.rot / o.q / o.scale / o.m place the part in that bone's frame (or
// spread a socket: `...at(sock)`). o.name prefixes the part's own bones (unique per model: two guns need two names).
// Every mesh is labelled with the part's name, so a budget overrun at bake names the heavy part.
//   sockets: named points in the bone frame of the bone they sit on: { bone, pos: [x, y, z], n: [x, y, z] (the
//            direction an attached part's axis should take), q (that turn as a quaternion) }. Hand one to `at(s)` to
//            place the next part there.
//   bones:   the moving sub-parts, by role: { barrel: 'gunL.barrel', drum: 'gunL.drum' }. Each is a bone whose rest is
//            the idle position; the model animates them in its pose().
//   pose(B, ...): a pure helper that moves those bones from a phase or a distance; call it from the model's pose()
//            with P.B (bones start each sample at rest, so it only adds the motion).
//   drive:   suggested meta.drivers entries for bones that turn with a channel (road wheels on trackL / trackR).
//   info:    { tris } this part costs at this LOD.
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- the shared vocabulary as numbers (G.1)
export const SPEC = {
  // rivet heads (radius) on vehicles and on buildings, their pitch, and how far in from a plate's edge a row runs
  rivet: { veh: 0.006, bld: 0.010, pitch: 0.045, inset: 0.02 },
  // the TC-stripe: a stripe of team colour between two half-round brass beads
  stripe: { w: 0.04, bead: 0.0045 },
  // railings: stanchion height (buildings, vehicles), pitch, stanchion and rail sections, ball tops
  rail: { bld: 0.40, veh: 0.25, pitch: 0.30, post: 0.007, ball: 0.013, top: 0.009, mid: 0.005 },
  // a pressure gauge's bezel diameter, a valve handwheel's diameter (vehicles, buildings)
  gauge: { veh: 0.05, bld: 0.08 }, valve: { veh: 0.06, bld: 0.10 },
  // pipe flanges are 1.6 x the pipe's diameter; brackets every 0.4 along a wall
  pipe: { flange: 1.6, bracket: 0.4 },
  // the bullseye lamp of machines (body diameter) and the gas lamp post of buildings (post height)
  lampB: 0.05, lampG: 0.55,
  // windows: opening sizes [w, h] (upper storeys, ground and civic); doors for people [w, h]
  win: { upper: [0.20, 0.32], ground: [0.24, 0.45] }, door: [0.45, 0.80],
  // storeys of a building: ground and upper storey heights (DESIGN: compressed above the ground floor)
  storey: { ground: 0.92, upper: 0.60 },
  // plate panels (vehicles, buildings) that the plate texture is scaled to
  plate: { veh: [0.30, 0.20], bld: [0.5, 0.35] },
  // texture scales: repeats per tile for box-projected materials (bricks, stone, slate, planks, plate)
  uv: { brick: 2.5, stone: 1.5, slate: 2.2, wood: 3.5, plateVeh: 1.7, plateBld: 1.0, setts: 2.5 },
};

// ---------------------------------------------------------------- small maths
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
};
// a socket: a point with the direction an attached part's axis should take
export function sock(p, n = [0, 1, 0], extra) { const s = [p[0], p[1], p[2]]; s.n = n; if (extra) Object.assign(s, extra); return s; }

// ---------------------------------------------------------------- materials: one paint scheme for the whole faction
// Kit descriptors (K.M), made once. The team colour is "the kit's paint, slightly desaturated and weathered" (G.1): the
// paint carries 86% of the owner's colour over a warm grey (the shader then desaturates it a touch more). Roofs are
// never in team colour: a roof is most of what the game camera sees of a building, and a coloured lid reads as a toy;
// they are dark blue-grey Welsh slate, the owner's colour going where a town would fly it (banners, doors, awnings,
// bands on the stacks, flags). Window glass and lamps light up at night by themselves (the rig's shader).
let matCache = null;
export function mats(K) {
  if (matCache) return matCache;
  const M = K.M, PAL = K.PAL;
  layers(K);
  const m = {
    brass: M.brass(), copper: M.copper(), steel: M.steel(), iron: M.iron(), dark: M.darkIron(),
    plate: M.plate({ rep: [1, 1] }), platePaint: M.plate({ color: 0x6a6660, team: 0.86 }), plateGrey: M.plate({ color: 0x5b6068 }),
    paint: M.paint({ color: 0x6a6660, team: 0.86 }), grey: M.paint(0x5b6068), cream: M.paint(0xd9d0b8, { metal: 0, rough: 0.6 }),
    red: M.paint(0xa3261c, { metal: 0.2, rough: 0.45 }), black: M.paint(0x1c1c1e, { metal: 0.3, rough: 0.5 }),
    face: M.bone({ rough: 0.4, color: 0xeee6cf }), soot: M.soot(), rubber: M.rubber(),
    wood: M.wood(), woodDark: M.wood({ color: 0x5a3e26 }), oak: M.wood({ color: 0x6a4a2c }), walnut: M.wood({ color: 0x5a3220, rough: 0.55 }),
    brick: M.custom({ name: 'brick', color: 0xffffff, rough: 0.9, layer: 'concord.bond', bump: 3 }),
    rubbed: M.stone({ color: 0xc87a5c }), stone: M.stone({ color: 0xbdb5a3 }), ashlar: M.stone({ color: 0xfffaf0, layer: 'concord.ashlar', bump: 1.5 }),   // (ashlar: the cream dressed face of a civic front)
    // dark dressed stone (the Cannon Tower's casing): the same coursed blocks, toned down
    stoneDark: M.stone({ color: 0x7a746a, layer: 'concord.ashlar', bump: 1.5 }),
    fieldstone: M.stone({ color: 0x8f897a, rough: 1 }),
    slate: M.slate({ color: 0x9a887a, rough: 0.8 }), roof: M.slate({ color: 0x8a786c, rough: 0.85 }), lead: M.paint(0x7c7c7a, { metal: 0.4, rough: 0.55 }),
    // (slate: Welsh slate, a warm grey with a purple-brown cast, the colour set warm against the slate layer's cool cast
    // and the sky's blue so that it never reads as the blue owner's; roofTC: the coloured slates of polychrome patterns)
    // (the coloured slates at the paint's full strength: through the slate layer's dark texture a yellow owner's went
    // olive and could not be told from a red one at 64 px)
    roofTC: M.paint({ color: 0x6a6660, team: 1, rough: 0.7 }),
    terracotta: M.paint(0x9a4a30, { metal: 0, rough: 0.8 }), render: M.stone({ color: 0xd9cfb8, rough: 0.95 }),
    setts: M.stone({ color: 0xa8a49a, rough: 0.95 }), mortar: M.paint(0x9a958a, { metal: 0, rough: 1 }),
    cloth: M.cloth({ color: 0x6a6660, team: 0.9 }), clothNavy: M.cloth(0x2a3242), clothGrey: M.cloth(0x4a4a50), clothWhite: M.cloth(0xe6e2d6), clothBrown: M.cloth(0x6a4e34),
    clothDrab: M.cloth(0x6b6650), canvas: M.cloth(0xcfc6aa), rope: M.cloth(0xa08a62), buff: M.cloth(0xe8e0c8, { rough: 0.8 }),
    leather: M.hide({ color: 0x4a3222 }), skin: M.hide({ color: 0xd9a882, rough: 0.6 }), hair: M.hide({ color: 0x3a2a1e }),
    glass: M.glass(), lamp: M.lamp(PAL.lamp, 0.12, 3.6), glassDark: M.custom({ name: 'glassDark', color: 0x20262c, metal: 0.6, rough: 0.2, grime: 0.2 }),
    // LOD 2's flush glass (MODELS.md): dark and rough, so a far roof light does not mirror the sky where LOD 1 is dark
    glassMatt: M.custom({ name: 'glassMatt', color: 0x262c33, metal: 0, rough: 0.9, grime: 0.2, emissive: PAL.lamp, glow: 0, night: 2.6 }),
    // LOD 1's sash window: the glass with its glazing bars painted on (layer concord.sash), lit at night between them;
    // and its LOD 2 / unlit-room twins (some rooms stay dark at night, so a facade does not light up like a board)
    glassSash: M.glass({ layer: 'concord.sash' }), glassSashMatt: M.custom({ name: 'glassSashMatt', color: 0x2c3238, metal: 0, rough: 0.9, grime: 0.2, emissive: PAL.lamp, glow: 0, night: 2.6, layer: 'concord.sash' }),
    glassUnlit: M.glass({ night: 0.15, layer: 'concord.sash' }),
    // a soot stain (a see-through decal over brick: above a broken window, round a hole)
    sootStain: M.custom({ name: 'sootStain', color: 0x171310, rough: 1, layer: 'concord.stain', alpha: 'blend', grime: 0, ao: 0 }),
    gaugeGlass: M.custom({ name: 'gaugeGlass', color: 0x9fc8d0, metal: 0.1, rough: 0.05, alpha: 'blend', layer: 'concord.veil', grime: 0, ao: 0 }),
    fire: M.glow(PAL.fire, 2.2, { flicker: 0.5 }),
    // track belts: the link pattern runs along v (one texture = 4 links), so scrolling v moves the links
    track: M.custom({ name: 'track', color: 0x6a6a6e, rough: 0.55, metal: 0.85, layer: 'concord.track', bump: 4 }),
    // a spinning propeller's blur: see-through, both faces
    disc: M.custom({ name: 'disc', color: 0xffffff, rough: 0.9, layer: 'concord.disc', alpha: 'blend', side: 'double', grime: 0, ao: 0 }),
  };
  return (matCache = m);
}

// ---------------------------------------------------------------- detail layers the kit lacks
// English-bond brickwork (courses of stretchers and headers in turn), the track-link pattern, the soft disc of a
// spinning propeller, and an even veil for gauge glass. Registered once with K.layer (names prefixed 'concord.').
function layers(K) {
  const bond = (ctx, Sz, colour) => {
    const R = K.rng(77), h = Sz / 8;
    ctx.fillStyle = colour ? '#b6aa98' : '#262626'; ctx.fillRect(0, 0, Sz, Sz);
    // English bond: 8 courses to the texture, stretchers (4 a course) and headers (8 a course) alternating, the header
    // courses centred on the stretchers' joints as a real wall's are
    for (let r = 0; r < 8; r++) {
      const n = r % 2 ? 8 : 4, w = Sz / n, off = r % 2 ? w / 2 : 0;
      for (let c = -1; c <= n; c++) {
        const x = c * w + off, k = 0.78 + R() * 0.3;
        ctx.fillStyle = colour ? `rgb(${168 * k | 0},${(78 + R() * 22) * k | 0},${(56 + R() * 14) * k | 0})` : `rgb(${150 + R() * 80 | 0},${150 + R() * 80 | 0},${150 + R() * 80 | 0})`;
        ctx.fillRect(x + 3, r * h + 3, w - 6, h - 6);
      }
    }
    if (colour) { const n = K.noise2(22, 32), im = ctx.getImageData(0, 0, Sz, Sz), d = im.data; for (let i = 0; i < Sz * Sz; i++) { const k = 0.86 + n((i % Sz) / 16, ((i / Sz) | 0) / 16) * 0.28; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; } ctx.putImageData(im, 0, 0); }
  };
  K.layer('concord.bond', { albedo: (c, S) => bond(c, S, true), height: (c, S) => bond(c, S, false) });
  // track links: 4 links to the texture along v; each a plate with a raised grouser across it and two pin bosses
  const link = (ctx, Sz) => {
    const n = K.noise2(31, 16), im = ctx.createImageData(Sz, Sz);
    for (let y = 0; y < Sz; y++) for (let x = 0; x < Sz; x++) {
      const v = (y / Sz * 4) % 1, u = x / Sz, i = (y * Sz + x) * 4;
      let g = 0.5 + (n(u * 16, y / Sz * 16) - 0.5) * 0.12;
      if (v < 0.06 || v > 0.94) g = 0.12;
      else if (Math.abs(v - 0.5) < 0.12) g = 0.85;
      else if ((v < 0.2 || v > 0.8) && (u < 0.18 || u > 0.82)) g = 0.7;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = g * 255; im.data[i + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  };
  K.layer('concord.track', { albedo: link, height: link });
  K.layer('concord.disc', { alpha: true, albedo: (ctx, Sz) => {
    const g = ctx.createRadialGradient(Sz / 2, Sz / 2, Sz * 0.08, Sz / 2, Sz / 2, Sz / 2);
    g.addColorStop(0, 'rgba(90,70,50,0.0)'); g.addColorStop(0.15, 'rgba(80,62,44,0.75)'); g.addColorStop(0.8, 'rgba(96,74,50,0.62)'); g.addColorStop(0.92, 'rgba(210,170,90,0.85)'); g.addColorStop(1, 'rgba(200,160,80,0)');
    ctx.clearRect(0, 0, Sz, Sz); ctx.fillStyle = g; ctx.fillRect(0, 0, Sz, Sz);
  } });
  // glazing bars of a sash window over a unit square (UV 0..1 over the opening): three panes across, two up in each
  // sash, the meeting rail heavier; the bars dark (so at night the light shows between them)
  // dressed ashlar in a pale limestone (Portland stone): coursed blocks four rows a repeat, broken joint, each block a
  // shade of its own with a faint speckle, thin pale joints. The kit's 'stone' layer is a darker rubble stone, whose
  // albedo caps how light a civic front can get.
  K.layer('concord.ashlar', { albedo: (ctx, Sz) => {
    let sd = 7; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    ctx.fillStyle = '#c9c0ad'; ctx.fillRect(0, 0, Sz, Sz);
    const rows = 4, cols = 2, h = Sz / rows, w = Sz / cols, j = Math.max(1, Sz * 0.008);
    for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
      const x = c * w + (r % 2) * w / 2, k = 0.9 + R() * 0.1;
      ctx.fillStyle = `rgb(${246 * k | 0},${240 * k | 0},${225 * k | 0})`; ctx.fillRect(x + j, r * h + j, w - 2 * j, h - 2 * j);
    }
    for (let i = 0; i < Sz * Sz / 60; i++) { const g = 200 + R() * 50 | 0; ctx.fillStyle = `rgba(${g},${g - 6},${g - 16},0.35)`; ctx.fillRect(R() * Sz, R() * Sz, 1.5, 1.5); }
  } });
  K.layer('concord.sash', { albedo: (ctx, Sz) => {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, Sz, Sz); ctx.fillStyle = '#2a2622';
    const b = Sz * 0.035;
    for (let i = 1; i < 3; i++) ctx.fillRect(Sz * i / 3 - b / 2, 0, b, Sz);
    for (const y of [0.25, 0.75]) ctx.fillRect(0, Sz * y - b / 2, Sz, b);
    ctx.fillRect(0, Sz * 0.5 - b, Sz, b * 2);
    ctx.fillRect(0, 0, Sz, b * 1.5); ctx.fillRect(0, Sz - b * 1.5, Sz, b * 1.5); ctx.fillRect(0, 0, b * 1.5, Sz); ctx.fillRect(Sz - b * 1.5, 0, b * 1.5, Sz);
  } });
  // soot licking up from the bottom edge, ragged at the top (v = 1 is the canvas's top row)
  K.layer('concord.stain', { alpha: true, albedo: (ctx, Sz) => {
    const n = K.noise2(41, 8), im = ctx.createImageData(Sz, Sz), D = im.data;
    for (let j = 0; j < Sz; j++) for (let i = 0; i < Sz; i++) {
      const u = i / Sz, v = 1 - j / Sz, w = 1 - Math.abs(u - 0.5) * 2, f = K.fbm(n, u * 6, v * 6, 3), q = (j * Sz + i) * 4;
      const a = Math.max(0, Math.min(1, (1 - v) * (w * 1.5 - 0.1) + (f - 0.5) * 0.8 - v * 0.3));
      D[q] = 24; D[q + 1] = 20; D[q + 2] = 17; D[q + 3] = a * 230;
    }
    ctx.putImageData(im, 0, 0);
  } });
  K.layer('concord.veil', { alpha: true, albedo: (ctx, Sz) => { ctx.clearRect(0, 0, Sz, Sz); ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(0, 0, Sz, Sz); } });
}

// ---------------------------------------------------------------- geometry the kit lacks
// A box with chamfered edges as plain flat faces: 44 triangles (a rounded box costs a few hundred). c = 0 gives a
// plain box (12 triangles).
const cboxCache = new Map();
export function cbox(K, w, h, d, c = 0) {
  const THREE = K.THREE;
  c = Math.min(c, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  if (c <= 0) return new THREE.BoxGeometry(w, h, d);
  const key = [w, h, d, c].map((v) => v.toFixed(4)).join(',');
  if (cboxCache.has(key)) return cboxCache.get(key);
  const x = w / 2, y = h / 2, z = d / 2, pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    pts.push([sx * x, sy * (y - c), sz * (z - c)], [sx * (x - c), sy * y, sz * (z - c)], [sx * (x - c), sy * (y - c), sz * z]);
  }
  const g = hull(THREE, pts);
  cboxCache.set(key, g);
  return g;
}
// the convex hull of a few points as flat-shaded triangles (gift wrapping over all triples: fine for under 40 points)
export function hull(THREE, pts) {
  const tris = [], n = pts.length, eps = 1e-7;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    const a = pts[i], b = pts[j], c = pts[k], nn = V.cross(V.sub(b, a), V.sub(c, a));
    if (V.len(nn) < eps) continue;
    let pos = 0, neg = 0;
    for (let m = 0; m < n; m++) { if (m === i || m === j || m === k) continue; const s = V.dot(nn, V.sub(pts[m], a)); if (s > eps) pos++; else if (s < -eps) neg++; }
    if (pos && neg) continue;
    // coplanar faces: keep each plane's triangles once by fanning only triples whose other coplanar points are not
    // inside them is costly; instead keep the triple, and drop duplicates of the same plane through a fan below
    tris.push(pos ? [a, c, b] : [a, b, c]);
  }
  // the triple loop finds every triangle of a coplanar face (for a quad, four): keep one triangulation per plane
  const planes = new Map(), out = [];
  for (const t of tris) {
    const nn = V.norm(V.cross(V.sub(t[1], t[0]), V.sub(t[2], t[0]))), dd = V.dot(nn, t[0]);
    const key = nn.map((v) => v.toFixed(3)).join(',') + '|' + dd.toFixed(4);
    if (!planes.has(key)) planes.set(key, { n: nn, pts: [] });
    const P = planes.get(key); for (const p of t) if (!P.pts.some((q) => V.len(V.sub(p, q)) < 1e-6)) P.pts.push(p);
  }
  for (const { n: nn, pts: ps } of planes.values()) {
    // order the face's points round its centre and fan them
    const c = ps.reduce((s, p) => V.add(s, p), [0, 0, 0]).map((v) => v / ps.length);
    const u = V.norm(V.sub(ps[0], c)), w = V.cross(nn, u);
    ps.sort((p, q) => Math.atan2(V.dot(V.sub(p, c), w), V.dot(V.sub(p, c), u)) - Math.atan2(V.dot(V.sub(q, c), w), V.dot(V.sub(q, c), u)));
    for (let i = 1; i < ps.length - 1; i++) out.push(ps[0], ps[i], ps[i + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.flat(), 3));
  g.computeVertexNormals();
  return g;
}
// ---------------------------------------------------------------- the part builder
// P = part(K, where, o, name) records a part into the model builder K. `where` is a bone name, or a socket of another
// part (the new part is placed at the socket, its o.axis ('y' by default, or 'z', 'x') turned onto the socket's
// direction, or by the socket's own q when it has one, then turned o.spin about that axis). o.pos / o.rot / o.q / o.m then place it further, in that frame; o.grow scales it about its origin.
// P.add(geo, mat, t) adds a mesh: t = { pos, rot (Euler XYZ), q, scale, m (Matrix4 applied after), at (a pivot from
// P.pivot: the geometry is then in the pivot's frame; default the part's own frame), uv (box-projected texture scale;
// materials in the UV table get theirs by default; false: keep the geometry's own), variant, unless, shadow }.
// o.ghost: record the bones and sockets only (a part left out at a far LOD keeps the skeleton every LOD must share).
// P.pivot(role, pos, at, rot (Euler or Quaternion)) makes a bone at pos (in the part's frame, or in pivot `at`'s), named '<prefix>.<role>'.
export function part(K, where, o = {}, name = 'part') {
  const THREE = K.THREE, lod = K.lod | 0, m = mats(K);
  initAxes(THREE);
  const cnt = K._concordN || (K._concordN = {}); cnt[name] = (cnt[name] || 0) + 1;
  const prefix = o.name || (cnt[name] > 1 ? name + cnt[name] : name);
  let base = typeof where === 'string' ? where : 'root';
  const M0 = new THREE.Matrix4();
  if (where && typeof where === 'object') {
    base = where.bone || 'root';
    const from = o.axis === 'z' ? [0, 0, 1] : o.axis === 'x' ? [1, 0, 0] : [0, 1, 0];
    const q = where.q ? where.q.clone() : qUp(THREE, where.n || from, from);
    if (o.spin) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...from), o.spin));
    M0.compose(new THREE.Vector3(...where.pos), q, new THREE.Vector3(1, 1, 1));
  }
  M0.multiply(xf({ pos: o.pos, rot: o.rot, q: o.q }));
  // o.grow: the whole part scaled about its own origin (a figure about its feet or seat: crews drawn larger than the model)
  if (o.grow && o.grow !== 1) M0.multiply(new THREE.Matrix4().makeScale(o.grow, o.grow, o.grow));
  if (o.m) M0.premultiply(o.m);
  const sockets = {}, bones = {}, roles = {};
  let tris = 0;
  const UVT = new Map([[m.brick, SPEC.uv.brick], [m.stone, SPEC.uv.stone], [m.ashlar, SPEC.uv.stone], [m.stoneDark, SPEC.uv.stone], [m.fieldstone, SPEC.uv.stone], [m.rubbed, SPEC.uv.brick * 2], [m.render, SPEC.uv.stone],
    [m.slate, SPEC.uv.slate], [m.roof, SPEC.uv.slate], [m.wood, SPEC.uv.wood], [m.woodDark, SPEC.uv.wood], [m.oak, SPEC.uv.wood], [m.setts, SPEC.uv.setts],
    [m.plate, SPEC.uv.plateVeh], [m.platePaint, SPEC.uv.plateVeh], [m.plateGrey, SPEC.uv.plateVeh]]);
  function xf(t) {
    const _q = new THREE.Quaternion();
    if (t.q || (t.rot && t.rot.isQuaternion)) _q.copy(t.q || t.rot); else _q.setFromEuler(new THREE.Euler(...(t.rot || [0, 0, 0]), t.order || 'XYZ'));
    const s = t.scale === undefined ? [1, 1, 1] : typeof t.scale === 'number' ? [t.scale, t.scale, t.scale] : t.scale;
    const M = new THREE.Matrix4().compose(new THREE.Vector3(...(t.pos || [0, 0, 0])), _q, new THREE.Vector3(...s));
    if (t.m) M.premultiply(t.m);
    return M;
  }
  const P = {
    K, THREE, lod, m, o, sockets, bones, prefix, base, M0,
    // segments round a circle at this LOD: n at LOD 0, about half at LOD 1, a quarter at LOD 2 (never under min)
    seg(n, min = 5) { return Math.max(min, Math.round(lod === 0 ? n : lod === 1 ? n * 0.5 : n * 0.28)); },
    pick(a, b, c) { return lod === 0 ? a : lod === 1 ? b : (c === undefined ? b : c); },
    add(geo, mat, t = {}) {
      if (!geo || !mat || o.ghost) return;
      if (t.side === 'double' && mat.side !== 'double') mat = doubled(K, mat);
      let g = geo.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(xf(t));
      const uvs = t.uv === false ? 0 : t.uv || UVT.get(mat) || 0;
      if (uvs) { if (g.index) g = g.toNonIndexed(); projUV(g, uvs); }
      g.clearGroups();
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      const opt = { label: prefix, shadow: t.shadow, variant: t.variant || o.variant, unless: t.unless || o.unless };
      // t.weights: a soft part (geometry in model space at rest, weights(i, x, y, z) -> { bone: w }); t.space 'model':
      // geometry already in model space at rest, bound rigidly to t.at's bone
      if (t.weights) K.skin(g, mat, t.weights, opt);
      else K.mesh(g, mat, { ...opt, bone: t.at ? t.at.bone : base, m: t.at || t.space ? undefined : M0, space: t.space });
    },
    // a cylinder from a to b
    rod(a, b, r, mat, t = {}) {
      const d = V.sub(b, a), L = V.len(d); if (L < 1e-6) return;
      P.add(K.cyl(r, t.r2 === undefined ? r : t.r2, L, t.seg || P.seg(8, 4), t.open), mat, { ...t, pos: V.lerp(a, b, 0.5), q: qUp(THREE, d) });
    },
    // a moving sub-part: a bone at pos (in the part's frame, or in pivot `at`'s), turned by rot
    pivot(role, pos = [0, 0, 0], at = null, rot) {
      const Tp = xf({ pos, rot }), Mp = at ? at.Mp.clone().multiply(Tp) : Tp.clone();
      const Mb = at ? Tp : M0.clone().multiply(Tp), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      Mb.decompose(p, q, s);
      const full = prefix + '.' + role;
      K.bone(full, { parent: at ? at.bone : base, pos: p.toArray(), q, scale: s.toArray() });
      bones[role] = full;
      return (roles[role] = { bone: full, role, Mp });
    },
    // a socket: p and n in the part's frame (at: a pivot or its role, for a socket that moves with it)
    sock(name, p, n = [0, 1, 0], extra = {}) {
      const h = typeof extra.at === 'string' ? roles[extra.at] : extra.at;
      const M = h ? h.Mp.clone().invert() : M0, v = new THREE.Vector3(...p).applyMatrix4(M);
      const nn = new THREE.Vector3(...n).transformDirection(M);
      const s = { bone: h ? h.bone : base, pos: v.toArray(), n: nn.toArray() };
      for (const k in extra) if (k !== 'at') s[k] = extra[k];
      return (sockets[name] = s);
    },
    // a place in the part's frame as a socket (not registered): to build a sub-part there
    at(p, n = [0, 1, 0], h) { const s0 = P.sock('_', p, n, h ? { at: h } : {}); delete sockets._; return s0; },
    // a sub-part built on one of this part's sockets (or P.at(...)); its triangles count toward this part's
    sub(fn, s, o2 = {}, role) { const r = fn(K, s, { ...o2, ghost: o.ghost || o2.ghost, name: prefix + '.' + (role || fn.name) }); tris += r.info.tris; return r; },
    // a light (FX draws it: a glow sprite by day, real light at night) at p in the part's frame (or pivot h's)
    light(p, lo = {}, h) { const v = new THREE.Vector3(...p).applyMatrix4(h ? new THREE.Matrix4() : M0); K.light({ color: K.PAL.lamp, size: 0.4, day: 0.05, night: 1, ...lo, bone: h ? h.bone : base, pos: v.toArray() }); },
    // an emitter (smoke, steam, sparks) at p, pointing along dir, in the part's frame
    emit(type, p, dir = [0, 1, 0], eo = {}) { const v = new THREE.Vector3(...p).applyMatrix4(M0), d = new THREE.Vector3(...dir).transformDirection(M0); K.emit(type, { ...eo, bone: base, pos: v.toArray(), dir: d.toArray() }); },
    // rivet heads (a low five-sided dome, 20 triangles) at points, standing along normal n (or each point's own .n). LOD 0 only unless force.
    rivets(points, o2 = {}) {
      if (lod > 0 && !o2.force) return;
      const r = o2.r || SPEC.rivet.veh, mat = o2.mat || m.brass;
      const g = K._concordRivet || (K._concordRivet = K.lathe([[1, 0], [0.5, 0.52], [0, 0.65]], 5));
      for (const p of points) P.add(g, mat, { pos: p, q: qUp(THREE, p.n || o2.n || [0, 1, 0]), scale: r, at: o2.at, uv: false });
    },
    // the result; call once at the end. extra.pose(B, ...) is wrapped to receive the bones' names too
    done(extra = {}) { return { ...extra, name: prefix, bone: base, sockets, bones, info: { tris: Math.round(tris) } }; },
  };
  return P;
}
// a material's two-sided twin (thin things seen from both faces: shields, gutters, flags)
const dbl = new Map();
function doubled(K, mat) { if (!dbl.has(mat)) dbl.set(mat, K.M.custom({ ...mat, side: 'double' })); return dbl.get(mat); }
export function qUp(THREE, d, from = [0, 1, 0]) { return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...V.norm(from)), new THREE.Vector3(...V.norm(d))); }
// box-projected UVs in the geometry's frame: each face takes the plane its normal points across most
export function projUV(g, s) {
  const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    a[i * 2] = u * s; a[i * 2 + 1] = v * s;
  }
  g.setAttribute('uv', new p.constructor(a, 2));
}
// Bones in a pose: B is P.B of the model's pose(). These move a part's bone from its rest (which the rig restores
// before every sample): turn about its own axis, slide along its own axis, hide (scale 0).
export const move = {
  turn(B, bone, axis, a) { const o = B[bone]; if (o && a) o.rotateOnAxis(AX[axis] || AX.y, a); },
  slide(B, bone, axis, d) { const o = B[bone]; if (o && d) o.translateOnAxis(AX[axis] || AX.z, d); },
  hide(B, bone, hidden = true) { const o = B[bone]; if (o && hidden) o.scale.setScalar(1e-4); },
};
const AX = {};
export function initAxes(THREE) { if (!AX.x) { AX.x = new THREE.Vector3(1, 0, 0); AX.y = new THREE.Vector3(0, 1, 0); AX.z = new THREE.Vector3(0, 0, 1); } }

// ---------------------------------------------------------------- recurring details
// points along a to b at the rivet pitch, `inset` in from each end, each carrying normal n
export function rivetLine(a, b, n = [0, 1, 0], o = {}) {
  const pitch = o.pitch || SPEC.rivet.pitch, inset = o.inset === undefined ? SPEC.rivet.inset : o.inset;
  const d = V.sub(b, a), L = V.len(d), k = Math.max(1, Math.round((L - 2 * inset) / pitch)), out = [];
  for (let i = 0; i <= k; i++) { const p = V.lerp(a, b, (inset + (L - 2 * inset) * i / k) / L); p.n = n; out.push(p); }
  return out;
}
// points round a circle (centre c, radius r) in the plane normal to axis 'x' | 'y' | 'z', each with its outward or
// the axis normal (o.face: true gives the axis direction, for rivets on a flat face)
export function rivetRing(c, r, axis = 'y', o = {}) {
  const n = o.count || Math.max(6, Math.round(TAU * r / (o.pitch || SPEC.rivet.pitch))), out = [], a0 = o.a0 || 0;
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const p = axis === 'y' ? [c[0] + ca * r, c[1], c[2] + sa * r] : axis === 'z' ? [c[0] + ca * r, c[1] + sa * r, c[2]] : [c[0], c[1] + ca * r, c[2] + sa * r];
    p.n = o.face ? (axis === 'y' ? [0, o.face, 0] : axis === 'z' ? [0, 0, o.face] : [o.face, 0, 0]) : (axis === 'y' ? [ca, 0, sa] : axis === 'z' ? [ca, sa, 0] : [0, ca, sa]);
    out.push(p);
  }
  return out;
}
// the TC-stripe along a straight edge from a to b on a face with outward normal n: team colour between two brass
// beads. At LOD 2 a plain painted strip.
export function stripe(P, a, b, n, o = {}) {
  const { K, THREE, m } = P, w = o.w || SPEC.stripe.w, br = SPEC.stripe.bead, d = V.sub(b, a), L = V.len(d);
  const dir = V.norm(d), side = V.norm(V.cross(dir, n)), c = V.lerp(a, b, 0.5);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(...dir), new THREE.Vector3(...n), new THREE.Vector3(...side));
  const q = new THREE.Quaternion().setFromRotationMatrix(basis);
  P.add(new THREE.BoxGeometry(L, 0.004, w), m.paint, { pos: V.add(c, V.mul(n, 0.002)), q, at: o.at });
  if (P.lod < 2) for (const s of [-1, 1]) {
    const bq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    P.add(K.cyl(br, br, L, P.lod === 0 ? 6 : 3, true), m.brass, { pos: V.add(V.add(c, V.mul(side, s * (w / 2 + br * 0.6))), V.mul(n, 0.002)), q: bq, at: o.at });
  }
}
// a TC-stripe round a drum: a band of team colour between two brass beads (centre c, radius r, at height y about c)
export function stripeRing(P, c, r, o = {}) {
  const { K, THREE, m } = P, w = o.w || SPEC.stripe.w * 1.5, br = SPEC.stripe.bead, seg = P.seg(o.seg || 32, 8);
  P.add(K.cyl(r + 0.003, r + 0.003, w, seg, true), m.paint, { pos: c, at: o.at });
  if (P.lod < 2) for (const s of [-1, 1]) P.add(new THREE.TorusGeometry(r + 0.002, br, P.lod === 0 ? 4 : 3, seg), m.brass, { pos: V.add(c, [0, s * (w / 2 + br * 0.6), 0]), rot: [Math.PI / 2, 0, 0], at: o.at });
}
// a flange (a ring of brass 1.6 x the pipe's diameter) at p, along direction d, with bolts at LOD 0
export function flange(P, p, d, r, o = {}) {
  const { K, THREE, m } = P, R = r * SPEC.pipe.flange, q = qUp(THREE, d);
  P.add(K.cyl(R, R, Math.max(0.006, r * 0.5), P.seg(14, 6)), o.mat || m.brass, { pos: p, q, at: o.at });
  if (P.lod === 0 && R > 0.02) {
    const nb = R > 0.05 ? 8 : 6, M4 = new THREE.Matrix4().compose(new THREE.Vector3(...p), q, new THREE.Vector3(1, 1, 1));
    for (let i = 0; i < nb; i++) { const a = (i + 0.5) / nb * TAU, v = new THREE.Vector3(Math.cos(a) * R * 0.78, 0, Math.sin(a) * R * 0.78).applyMatrix4(M4); P.add(K.cyl(r * 0.16, r * 0.16, r * 0.8, 6), m.steel, { pos: v.toArray(), q, at: o.at }); }
  }
}
export const TAU_ = TAU;

// ================================================================ doped canvas
// The airships' envelopes: matt paint over cloth (the kit's cloth reads as a cold grey-blue sheen at airship size).
// The same material the Dropship and the Aerostat use, so that every Concord envelope matches: dope(K, colour), and
// the four shades they are laid in (DOPE: buff, grey-tan re-doped panels, patches, oil stains).
export const DOPE = { buff: 0xd4b47a, tan: 0xb49a70, patch: 0x94784e, stain: 0x6e583c };
export function dope(K, c) { return K.M.custom({ name: 'dope' + c.toString(16), color: c, rough: 0.94, metal: 0, layer: 'rough', bump: 0.8 }); }

// ================================================================ another model inside this one
// embed(K, mod, o): builds model `mod` (its build(K, { lod })) inside this one, on bone o.bone, every bone of its
// renamed o.prefix + name (its root bones parented to o.bone), at o.lod (default this LOD). Only its rigid parts are
// kept: its emitters, lights and sockets are dropped, and so are its parts shown only by a variant of its own (its
// damage); its parts hidden by one of its own variants are kept. o.keep: a list of its bone names: only parts on
// those bones are made; o.omit: a list of its bone names whose parts are left out (a ladder let down, a blur). o.variant / o.unless: this model's variant rules for every
// part. Its skeleton is the same at every LOD as long as o.lod keeps to one model's LODs (they all share bones).
// For a moored ship at the Aerodrome (the Dropship itself) or a hull nearly done in the Dock.
export function embed(K, mod, o = {}) {
  const pre = o.prefix || 'emb.', host = o.bone || 'root', keep = o.keep ? new Set(o.keep) : null, omit = new Set(o.omit || []);
  const nm = (n) => (n === 'root' || n == null ? host : pre + n);
  let current = host;
  const fix = (opt = {}) => {
    const r = Object.assign({}, opt, { bone: nm(opt.bone || (current === host ? 'root' : current.slice(pre.length))) });
    delete r.variant; delete r.unless;
    if (o.variant) r.variant = o.variant; if (o.unless) r.unless = o.unless;
    return r;
  };
  const own = (opt) => opt.bone || (current === host ? 'root' : current.slice(pre.length));
  const skip = (opt = {}) => !!opt.variant || (keep && !keep.has(own(opt))) || omit.has(own(opt));
  const P = Object.create(K);
  Object.assign(P, {
    bone: (n, b = {}) => K.bone(pre + n, Object.assign({}, b, { parent: nm(b.parent === undefined ? 'root' : b.parent) })),
    at: (n) => { current = nm(n); return P; },
    restWorld: (n) => K.restWorld(nm(n)),
    mesh: (g, mat, opt = {}) => (skip(opt) ? null : K.mesh(g, mat, fix(opt))),
    scatter: (g, mat, items, opt = {}) => (skip(opt) ? null : K.scatter(g, mat, items, fix(opt))),
    rivets: (pts, size, mat, opt = {}) => (skip(opt) ? null : K.rivets(pts, size, mat, fix(opt))),
    cards: (items, mat, opt = {}) => (skip(opt) ? null : K.cards(items, mat, fix(opt))),
    skin: (g, mat, w, opt = {}) => {
      if (opt.variant) return null;
      const w2 = typeof w === 'function' ? (i, x, y, z) => { const r = w(i, x, y, z), out = {}; for (const k in r) out[nm(k)] = r[k]; return out; } : Object.assign({}, w, { names: w.names.map(nm) });
      return K.skin(g, mat, w2, fix(opt));
    },
    emit: () => null, light: () => null, socket: () => null,
  });
  return mod.build(P, { lod: o.lod === undefined ? 0 : o.lod });
}
