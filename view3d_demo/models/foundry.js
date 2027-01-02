// The Steam Foundry (Brass Concord): a Victorian works where the Concord forges its war machines. A brick casting hall
// under a team-tinted slate roof with a glazed lantern, its gable to the front round a great arched furnace door; an
// iron-ribbed barrel-vault assembly bay to the east, open at the front on a Steam Walker going together on its cradle,
// rails running out to a boiler on a trolley; behind, two brick stacks and the riveted iron cupola furnace; in the
// front yard a vertical boiler driving a horizontal mill engine and its flywheel, coal, pig iron, gas lamps.
// update(t, st) reads st.active (machinery, smoke, furnace heat) and st.night (windows, lamps, glare).
export const meta = { id: 'foundry', name: 'Steam Foundry', kind: 'building', faction: 'concord' };

export function build(K, { team }) {
  const THREE = K.THREE, M = K.M, PAL = K.PAL, V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
  const root = new THREE.Group(), S = new THREE.Group();
  const col = (h) => new THREE.Color(h);
  const roofCol = col(team).lerp(col(0x3e444c), 0.42).getHex();
  const mt = {
    brick: M.brick({ color: 0xa08a80 }), stone: M.stone({ color: 0x9e9688 }), rubbed: M.stone({ color: 0xc87a5c }),
    slate: M.slate({ color: 0x737d8a, rough: 0.8 }), roof: M.slate({ color: roofCol, rough: 0.8 }),
    vault: M.plate({ color: team, side: THREE.DoubleSide }), paint: M.paint(team), cloth: M.cloth(team),
    dark: M.darkIron(), iron: M.iron(), cast: M.plate({ color: 0x4a4c50 }), brass: M.brass(), copper: M.copper(), steel: M.steel(), wood: M.wood(), soot: M.soot(),
    bone: M.bone(), hot: M.glow(PAL.fire, 2.4),
  };
  // window glass: a dark, sky-reflecting pane by day that lights up warm at night
  const glass = new THREE.MeshStandardMaterial({ color: 0x7a8a98, metalness: 1, roughness: 0.1, emissive: PAL.lamp, emissiveIntensity: 0.05 });
  glass.userData.set = (n) => { glass.emissiveIntensity = K.lerp(0.04, 2.6, K.clamp(n)); glass.color.setHex(n > 0.3 ? 0x1a1612 : 0x7a8a98); glass.metalness = n > 0.3 ? 0.2 : 1; };
  const BU = [1.5, 1.5];
  // grime: soot, rust streaks, damp at the foot of walls, drawn as see-through decals from one small atlas
  const [grimeTex, grimeA] = (() => {
    const S2 = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S2; return c.getContext('2d'); };
    const xc = mk(), xa = mk(), ic = xc.createImageData(S2, S2), ia = xa.createImageData(S2, S2), n = K.noise2(5, 16), n2 = K.noise2(6, 64);
    for (let j = 0; j < S2; j++) for (let i = 0; i < S2; i++) {
      const cx = (i % 256) / 256, cy = (j % 256) / 256, cell = (i >= 256 ? 1 : 0) + (j >= 256 ? 2 : 0), q = (j * S2 + i) * 4;
      const f = K.fbm(n, cx * 6 + cell * 3, cy * 6, 4), st = n2(cx * 64 + cell * 7, cy * 3);
      let r = 22, g = 19, b = 17, a = 0;
      if (cell === 0) { const w = 1 - Math.abs(cx - 0.5) * 2; a = K.clamp(Math.pow(cy, 1.6) * (w * 1.6 - 0.2 + (f - 0.5) * 1.2) * 1.5) * (0.7 + st * 0.3); }
      else if (cell === 1) { r = 110; g = 58; b = 30; a = K.clamp((1 - cy) * 1.2 - 0.1) * K.clamp((st - 0.45) * 3) * (0.6 + f * 0.5) * K.clamp(Math.sin(cx * Math.PI) * 2); }
      else if (cell === 2) { r = 40; g = 34; b = 26; a = K.clamp(Math.pow(cy, 1.3) * (0.7 + (f - 0.5) * 1.6) + (st - 0.5) * 0.3 * cy); }
      else { a = K.clamp(Math.pow(1 - cy, 1.5) * (0.9 + (f - 0.5) * 1.2) + K.clamp((st - 0.55) * 2) * (1 - cy) * 0.6) * K.clamp(Math.sin(cx * Math.PI) * 3); }
      ic.data[q] = r; ic.data[q + 1] = g; ic.data[q + 2] = b; ic.data[q + 3] = 255;
      ia.data[q] = ia.data[q + 1] = ia.data[q + 2] = K.clamp(Math.pow(a, 0.8) * 1.25) * 245; ia.data[q + 3] = 255;
    }
    xc.putImageData(ic, 0, 0); xa.putImageData(ia, 0, 0);
    const tc = new THREE.CanvasTexture(xc.canvas); tc.colorSpace = THREE.SRGBColorSpace;
    return [tc, new THREE.CanvasTexture(xa.canvas)];
  })();
  const grimeMat = new THREE.MeshStandardMaterial({ map: grimeTex, alphaMap: grimeA, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const decals = [];
  // cell 0 soot rising from an opening, 1 rust streaks running down, 2 damp and dirt at a wall's foot, 3 soot running down from a top
  function decal(F, cell, p, w, h, rz = 0, ry = 0) {
    const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, cu = (cell % 2) * 0.5, cv = cell >= 2 ? 0 : 0.5;
    for (let i = 0; i < u.count; i++) u.setXY(i, cu + 0.004 + u.getX(i) * 0.492, cv + 0.004 + u.getY(i) * 0.492);
    g.rotateZ(rz); g.rotateY(ry); g.translate(...p);
    if (F) { F.updateMatrixWorld(true); g.applyMatrix4(F.matrixWorld); }
    decals.push(g);
  }
  const rivB = [], rivD = [];

  // ---------------------------------------------------------------- helpers
  // UVs projected along the dominant axis of each face's normal, so bricks and slates keep one size on every part
  function projUV(g, su, sv, swap) {
    const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
      if (swap) [u, v] = [v, u];
      a[i * 2] = u * su; a[i * 2 + 1] = v * sv;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  }
  function uvMul(g, su, sv) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return g; }
  // bake a part into its parent's frame. o: { p, r, s, parent, uv: [su, sv] (projected after placing), luv (before), swap }
  function put(geo, m, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (o.luv) projUV(g, o.luv[0], o.luv[1], o.swap);
    const s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]), o.ord || 'XYZ'));
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(...(o.p || [0, 0, 0])), q, new V3(...s)));
    if (o.uv) projUV(g, o.uv[0], o.uv[1], o.swap);
    const me = new THREE.Mesh(g, m); (o.parent || S).add(me); return me;
  }
  const B = (w, h, d, r = 0, seg = 1) => K.box(w, h, d, r, seg);
  const flat = (g) => { const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
  // a cylinder lying along x or z
  const cylX = (r, len, seg = 12) => K.cyl(r, r, len, seg).rotateZ(PI / 2);
  const cylZ = (r, len, seg = 12) => K.cyl(r, r, len, seg).rotateX(PI / 2);
  // a frame for a wall: local x runs along the wall, y up, +z outward
  function fr(p, ry) { const g = new THREE.Group(); g.position.set(...p); g.rotation.y = ry; S.add(g); g.updateMatrixWorld(true); return g; }
  const toS = (F, p) => { F.updateMatrixWorld(true); return F.localToWorld(new V3(...p)).toArray(); };
  const v2 = (pts) => pts.map((p) => new THREE.Vector2(p[0], p[1]));
  // an arched opening's outline (right jamb up, over the head, left jamb down)
  function archPts(cx, y0, w, ys, n = 12) {
    const r = w / 2, pts = [[cx + r, y0], [cx + r, ys]];
    for (let i = 1; i < n; i++) { const a = i / n * PI; pts.push([cx + Math.cos(a) * r, ys + Math.sin(a) * r]); }
    pts.push([cx - r, ys], [cx - r, y0]);
    return pts;
  }
  const circPts = (cx, cy, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r]);
  function wallGeo(outline, holes, d) {
    const sh = new THREE.Shape(v2(outline));
    for (const h of holes) sh.holes.push(new THREE.Path(v2(h)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 8 });
    return g.translate(0, 0, -d / 2);
  }
  const wall = (F, outline, holes, d, m = mt.brick) => put(wallGeo(outline, holes, d), m, { parent: F, uv: BU });
  function ring(c, r, n, axis, out, a0 = 0) {
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      out.push(axis === 'y' ? [c[0] + ca, c[1], c[2] + sa] : axis === 'z' ? [c[0] + ca, c[1] + sa, c[2]] : [c[0], c[1] + ca, c[2] + sa]);
    }
  }
  // a tall arched window in a wall frame: recessed glass that lights at night, iron glazing bars, stone sill and voussoirs
  function windowAt(F, cx, y0, w, ys, d) {
    const r = w / 2, zg = -d / 2 + 0.04, top = ys + r;
    put(new THREE.ShapeGeometry(new THREE.Shape(v2(archPts(cx, y0, w, ys, 10))), 1), glass, { p: [0, 0, zg], parent: F });
    // cast-iron glazing: many small panes, a heavier transom and an iron frame round the opening
    const bw = 0.008, zb = zg + 0.008, nv = Math.max(2, Math.round(w / 0.075)), ph = 0.075;
    for (let k = 1; k < nv; k++) { const x = cx - r + k * w / nv, dx = x - cx; const yt = ys + Math.sqrt(Math.max(0, r * r - dx * dx)); put(B(bw, yt - y0, bw, 0), mt.dark, { p: [x, (y0 + yt) / 2, zb], parent: F }); }
    for (let y = y0 + ph; y < ys + r * 0.8; y += ph) { const hw = y <= ys ? r : Math.sqrt(r * r - (y - ys) ** 2); put(B(hw * 2, bw, bw, 0), mt.dark, { p: [cx, y, zb], parent: F }); }
    put(B(w, 0.018, 0.016, 0), mt.dark, { p: [cx, ys, zb + 0.002], parent: F });
    put(new THREE.TorusGeometry(r - 0.006, 0.01, 4, 14, PI), mt.dark, { p: [cx, ys, zb], parent: F });
    for (const s of [-1, 1]) put(B(0.014, ys - y0, 0.02, 0), mt.dark, { p: [cx + s * (r - 0.006), (y0 + ys) / 2, zb], parent: F });
    put(B(w, 0.016, 0.02, 0), mt.dark, { p: [cx, y0 + 0.008, zb], parent: F });
    // a stone sill with a drip, a gauged arch of rubbed brick with a stone keystone
    put(B(w + 0.1, 0.035, 0.11, 0.008), mt.stone, { p: [cx, y0 - 0.015, d / 2 - 0.01], parent: F, uv: [2, 2] });
    put(B(w + 0.06, 0.02, 0.06, 0.004), mt.stone, { p: [cx, y0 - 0.04, d / 2 + 0.005], parent: F, uv: [2, 2] });
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const a = i / n * PI, key = i === n / 2, rr = r + (key ? 0.05 : 0.038);
      put(B(key ? 0.055 : 0.03, key ? 0.1 : 0.075, key ? 0.04 : 0.022, key ? 0.006 : 0), key ? mt.stone : mt.rubbed, { p: [cx + Math.cos(a) * rr, ys + Math.sin(a) * rr, d / 2 + (key ? 0.012 : 0.004)], r: [0, 0, a - PI / 2], parent: F, uv: [3, 3] });
    }
    decal(F, 3, [cx, y0 - 0.14, d / 2 + 0.003], w + 0.04, 0.2);
    return top;
  }
  function pilaster(F, a, y0, y1, w = 0.13, p = 0.05, d = 0.12) {
    put(B(w, y1 - y0, p + 0.01), mt.brick, { p: [a, (y0 + y1) / 2, d / 2 + p / 2 - 0.005], parent: F, uv: BU });
    put(B(w + 0.04, 0.05, p + 0.04, 0.01), mt.stone, { p: [a, y1 + 0.02, d / 2 + p / 2], parent: F, uv: [2, 2] });
    put(B(w + 0.05, 0.14, p + 0.05, 0.01), mt.stone, { p: [a, 0.07, d / 2 + p / 2], parent: F, uv: [2, 2] });
  }
  // a corbelled brick cornice along a wall's top, with a row of dentils under it
  function cornice(F, a0, a1, y, d = 0.12) {
    const L = a1 - a0, c = (a0 + a1) / 2;
    put(B(L + 0.06, 0.05, d + 0.06), mt.brick, { p: [c, y - 0.12, 0], parent: F, uv: BU });
    put(B(L + 0.12, 0.05, d + 0.12), mt.brick, { p: [c, y - 0.07, 0], parent: F, uv: BU });
    put(B(L + 0.18, 0.05, d + 0.2, 0.01), mt.stone, { p: [c, y - 0.02, 0], parent: F, uv: [1.5, 1.5] });
    for (let a = a0 + 0.04; a < a1 - 0.02; a += 0.085) put(B(0.035, 0.04, 0.03), mt.brick, { p: [a, y - 0.165, d / 2 + 0.015], parent: F, uv: BU });
  }
  function gauge(F, p, r, face = 0) {
    const g = new THREE.Group(); g.position.set(...p); g.rotation.y = face; F.add(g);
    put(cylZ(r, 0.03, 16), mt.brass, { parent: g, p: [0, 0, 0.015] });
    put(new THREE.CircleGeometry(r * 0.8, 16), mt.bone, { parent: g, p: [0, 0, 0.031] });
    put(B(r * 0.08, r * 0.7, 0.005), mt.dark, { parent: g, p: [r * 0.15, r * 0.2, 0.034], r: [0, 0, -0.7] });
  }
  // a hanging banner in the owner's colour on a brass rod, with a gear on it
  function banner(F, x, yt, len, w, z) {
    put(cylX(0.012, w + 0.08, 8), mt.brass, { p: [x, yt, z], parent: F });
    for (const s of [-1, 1]) { put(K.ball(0.018, 8, 6), mt.brass, { p: [x + s * (w / 2 + 0.045), yt, z], parent: F }); put(B(0.015, 0.015, z - 0.06), mt.dark, { p: [x + s * (w / 2 + 0.02), yt, (z + 0.06) / 2], parent: F }); }
    const g = K.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, -len], [0, -len + 0.09], [-w / 2, -len]], 0.01);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const px = P.getX(i), py = P.getY(i); P.setZ(i, P.getZ(i) + 0.012 * Math.sin(px * 26 + 1) * smoothN(-py / len) + 0.006 * Math.sin(py * 9)); }
    g.computeVertexNormals();
    put(g, mt.cloth, { p: [x, yt - 0.015, z], parent: F });
    put(B(w, 0.022, 0.016), mt.brass, { p: [x, yt - 0.07, z + 0.006], parent: F });
    put(B(w, 0.012, 0.016), mt.brass, { p: [x, yt - len * 0.78, z + 0.008], parent: F });
    put(K.gear(0.07, 0.055, 8, 0.012, 0.025), mt.brass, { p: [x, yt - len * 0.42, z + 0.016], parent: F });
    put(K.ball(0.02, 8, 6), mt.brass, { p: [x, yt - len * 0.42, z + 0.02], parent: F });
  }
  function smoothN(k) { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); }
  // a gas lamp on an iron post; returns the lantern's position for its halo
  function lampPost(x, z, h = 0.82) {
    put(K.cyl(0.05, 0.06, 0.08, 8), mt.dark, { p: [x, 0.04, z] });
    put(K.cyl(0.02, 0.026, h, 8), mt.dark, { p: [x, h / 2 + 0.06, z] });
    put(B(0.14, 0.014, 0.014), mt.dark, { p: [x, h - 0.05, z] });
    put(B(0.07, 0.11, 0.07), glass, { p: [x, h + 0.12, z] });
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(B(0.01, 0.12, 0.01), mt.dark, { p: [x + dx * 0.037, h + 0.12, z + dz * 0.037] });
    put(K.cone(0.07, 0.06, 4).rotateY(PI / 4), mt.dark, { p: [x, h + 0.21, z] });
    put(K.cyl(0.035, 0.04, 0.02, 8), mt.dark, { p: [x, h + 0.06, z] });
    put(K.ball(0.016, 8, 6), mt.brass, { p: [x, h + 0.25, z] });
    return [x, h + 0.12, z];
  }

  // ---------------------------------------------------------------- dimensions
  const d = 0.12;
  const X0 = -1.55, X1 = 0.35, HX = (X0 + X1) / 2, Z0 = -1.5, Z1 = 0.55, EY = 1.55, RY = 2.3;
  const BX0 = X1, BX1 = 1.8, BC = (BX0 + BX1) / 2, BR = (BX1 - BX0) / 2, BY = 1.1, BRY = 0.6, BZ0 = -1.25, BZ1 = 0.92;

  // ---------------------------------------------------------------- yard
  put(B(3.72, 0.04, 3.72, 0.015), mt.stone, { p: [0, 0.0, 0], uv: [1.6, 1.6] });
  // a darker swept apron of flags in front of the furnace door
  put(B(0.95, 0.02, 0.9), mt.stone, { p: [HX, 0.03, Z1 + 0.45], uv: [2.4, 2.4] });

  // ---------------------------------------------------------------- the casting hall
  // front gable: the furnace door, an oculus under the apex
  const F1 = fr([0, 0, Z1 - d / 2], 0);
  const DW = 0.72, DS = 0.72, DL = HX - DW / 2, DR = HX + DW / 2;
  {
    const out = [[X0, 0], [DL, 0]];
    for (let i = 0; i <= 14; i++) { const a = PI - i / 14 * PI; out.push([HX + Math.cos(a) * DW / 2, DS + Math.sin(a) * DW / 2]); }
    out.push([DR, 0], [X1, 0], [X1, EY], [HX, RY], [X0, EY]);
    wall(F1, out, [circPts(HX, 1.86, 0.15)], d);
  }
  put(B(DL - X0 + 0.04, 0.18, d + 0.06, 0.01), mt.stone, { p: [(X0 + DL) / 2 - 0.02, 0.09, 0], parent: F1, uv: [1.5, 1.5] });
  put(B(X1 - DR + 0.04, 0.18, d + 0.06, 0.01), mt.stone, { p: [(X1 + DR) / 2 + 0.02, 0.09, 0], parent: F1, uv: [1.5, 1.5] });
  for (const a of [X0 + 0.06, X1 - 0.06, -1.22, 0.02]) pilaster(F1, a, 0.14, EY - 0.08);
  put(B(X1 - X0 + 0.12, 0.06, d + 0.12, 0.01), mt.stone, { p: [HX, EY - 0.03, 0], parent: F1, uv: [1.5, 1.5] });
  put(B(X1 - X0 + 0.06, 0.04, d + 0.06), mt.brick, { p: [HX, EY - 0.085, 0], parent: F1, uv: BU });
  // the furnace door's voussoirs, keystone and the plaque in the owner's colour
  for (let i = 0; i <= 10; i++) {
    const a = i / 10 * PI, key = i === 5, rr = DW / 2 + (key ? 0.08 : 0.065);
    put(B(key ? 0.11 : 0.085, key ? 0.17 : 0.13, key ? 0.07 : 0.045, 0.008), mt.stone, { p: [HX + Math.cos(a) * rr, DS + Math.sin(a) * rr, d / 2 + (key ? 0.03 : 0.018)], r: [0, 0, a - PI / 2], parent: F1, uv: [2, 2] });
  }
  for (const s of [-1, 1]) put(B(0.1, DS, 0.04, 0.008), mt.stone, { p: [HX + s * (DW / 2 + 0.05), DS / 2 + 0.1, d / 2 + 0.015], parent: F1, uv: [2, 2] });
  put(K.extrude([[-0.14, 0.09], [0.14, 0.09], [0.14, -0.02], [0, -0.11], [-0.14, -0.02]], 0.025, 0.006), mt.paint, { p: [HX, 1.34, d / 2 + 0.015], parent: F1 });
  put(K.gear(0.065, 0.05, 10, 0.016, 0.022), mt.brass, { p: [HX, 1.345, d / 2 + 0.04], parent: F1 });
  put(B(0.3, 0.02, 0.03), mt.brass, { p: [HX, 1.44, d / 2 + 0.02], parent: F1 });
  // the oculus: a wheel window with brass spokes
  put(new THREE.CircleGeometry(0.15, 20), glass, { p: [HX, 1.86, -d / 2 + 0.04], parent: F1 });
  put(new THREE.TorusGeometry(0.17, 0.035, 6, 24), mt.stone, { p: [HX, 1.86, d / 2], parent: F1, uv: [2, 2] });
  for (let i = 0; i < 6; i++) put(B(0.3, 0.014, 0.014), mt.brass, { p: [HX, 1.86, -d / 2 + 0.05], r: [0, 0, i / 6 * PI], parent: F1 });
  put(cylZ(0.035, 0.03, 12), mt.brass, { p: [HX, 1.86, -d / 2 + 0.05], parent: F1 });
  // banners either side of the door
  banner(F1, -1.22, 1.45, 0.78, 0.22, d / 2 + 0.09);
  banner(F1, 0.02, 1.45, 0.78, 0.22, d / 2 + 0.09);
  // a pressure board with gauges at the right corner, a valve wheel
  put(B(0.17, 0.3, 0.02, 0.005), mt.wood, { p: [0.205, 0.9, d / 2 + 0.06], parent: F1 });
  gauge(F1, [0.205, 0.99, d / 2 + 0.07], 0.05);
  gauge(F1, [0.205, 0.82, d / 2 + 0.07], 0.04);

  // the furnace mouth behind the door: a sooty tunnel, a glowing hearth at its back
  const fTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 192; const x = c.getContext('2d');
    x.fillStyle = '#0a0503'; x.fillRect(0, 0, 128, 192);
    const g = x.createLinearGradient(0, 192, 0, 40); g.addColorStop(0, '#fff2b0'); g.addColorStop(0.3, '#ffb040'); g.addColorStop(0.7, '#d0480c'); g.addColorStop(1, '#3a0a02');
    x.fillStyle = g; x.beginPath(); x.moveTo(18, 150); x.lineTo(18, 100); x.arc(64, 100, 46, PI, 0); x.lineTo(110, 150); x.fill();
    const n = K.noise2(77, 16);
    const im = x.getImageData(0, 0, 128, 192), D = im.data;
    for (let j = 0; j < 192; j++) for (let i = 0; i < 128; i++) { const k = 0.65 + K.fbm(n, i / 10, j / 26, 3) * 0.7, q = (j * 128 + i) * 4; D[q] *= k; D[q + 1] *= k * k; D[q + 2] *= k * k; }
    x.putImageData(im, 0, 0);
    x.fillStyle = '#1a0c06'; for (let i = 22; i < 110; i += 12) x.fillRect(i, 140, 5, 12);
    x.fillStyle = '#1a0c06'; x.fillRect(0, 150, 128, 6);
    const g2 = x.createLinearGradient(0, 156, 0, 192); g2.addColorStop(0, '#ff9a30'); g2.addColorStop(1, '#601804');
    x.fillStyle = g2; x.fillRect(0, 156, 128, 36);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const fMat = new THREE.MeshStandardMaterial({ color: 0x080504, roughness: 1, emissive: 0xffffff, emissiveMap: fTex, emissiveIntensity: 2 });
  {
    const zb = -0.5, zm = (-d / 2 + zb) / 2, L = -d / 2 - zb;
    for (const s of [-1, 1]) put(B(0.05, 1.12, L), mt.soot, { p: [HX + s * (DW / 2 + 0.02), 0.56, zm], parent: F1 });
    put(B(DW + 0.1, 0.05, L), mt.soot, { p: [HX, 1.1, zm], parent: F1 });
    put(B(DW, 0.02, L + d), mt.soot, { p: [HX, 0.04, zm + d / 2], parent: F1 });
    put(new THREE.PlaneGeometry(DW, 1.08), fMat, { p: [HX, 0.54, zb], parent: F1 });
    // a crucible of molten iron and a ladle inside the door
    put(K.lathe([[0.0, 0], [0.07, 0], [0.09, 0.1], [0.095, 0.16], [0.08, 0.16], [0.0, 0.16]], 14), mt.dark, { p: [HX + 0.2, 0.05, -0.28], parent: F1 });
    put(K.cyl(0.078, 0.078, 0.01, 14), mt.hot, { p: [HX + 0.2, 0.205, -0.28], parent: F1 });
    // the threshold plate and an ingot mould by the door, still glowing
    put(B(DW + 0.04, 0.02, 0.2, 0.005), mt.dark, { p: [HX, 0.045, d / 2 + 0.08], parent: F1 });
    put(B(0.28, 0.05, 0.13, 0.01), mt.dark, { p: [HX - 0.12, 0.06, d / 2 + 0.36], parent: F1 });
    for (const dx of [-0.07, 0, 0.07]) put(B(0.05, 0.01, 0.09), mt.hot, { p: [HX - 0.12 + dx, 0.085, d / 2 + 0.36], parent: F1 });
  }
  // the doors, swung open: planked leaves painted in the owner's colour, arched to the head, with long iron strap
  // hinges and studs on the face, ledges and a brace behind, hung on iron pintles
  for (const s of [-1, 1]) {
    const phi = 2.25, g = new THREE.Group(); g.position.set(s < 0 ? DL : DR, 0.04, d / 2 + 0.03); g.rotation.y = s < 0 ? -phi : phi; F1.add(g);
    const sx = s < 0 ? 1 : -1, r = DW / 2, np = 5, pw = (r - 0.01) / np;
    for (let k = 0; k < np; k++) {
      const u = (k + 0.5) * pw, h = DS - 0.04 + Math.sqrt(Math.max(0, r * r - (r - u) ** 2)) - 0.02;
      put(B(pw - 0.006, h, 0.03, 0.004), mt.paint, { p: [sx * u, h / 2, 0], parent: g });
    }
    for (const y of [0.14, 0.5, 0.86]) {
      put(B(r - 0.03, 0.05, 0.025, 0.006), mt.wood, { p: [sx * (r / 2), y, -0.026], parent: g, luv: [2, 2] });
      put(K.extrude([[0, -0.022], [r * 0.82, -0.012], [r * 0.9, 0], [r * 0.82, 0.012], [0, 0.022]], 0.008, 0.002), mt.dark, { p: [0, y, 0.02], s: [sx, 1, 1], parent: g });
      for (let k = 0; k < 5; k++) rivD.push(toS(g, [sx * (0.04 + k * 0.06), y, 0.026]));
    }
    { const a = Math.atan2(0.36, r - 0.06); put(B(Math.hypot(r - 0.06, 0.36), 0.045, 0.022, 0.006), mt.wood, { p: [sx * (r / 2), 0.32, -0.026], r: [0, 0, sx * a], parent: g, luv: [2, 2] }); a; }
    for (const y of [0.14, 0.86]) put(K.cyl(0.02, 0.02, 0.07, 8), mt.dark, { p: [0, y, 0], parent: g });
  }

  // west wall: three tall arched windows between pilasters
  const F2 = fr([X0 + d / 2, 0, 0], -PI / 2);
  {
    const a0 = Z0 + d, a1 = Z1 - d, Lw = Z1 - Z0, wins = [], pil = [];
    for (let i = 0; i <= 3; i++) pil.push(Z0 + Lw * i / 3);
    for (let i = 0; i < 3; i++) wins.push((pil[i] + pil[i + 1]) / 2);
    wall(F2, [[a0, 0], [a1, 0], [a1, EY], [a0, EY]], wins.map((c) => archPts(c, 0.45, 0.3, 1.1)), d);
    for (const c of wins) windowAt(F2, c, 0.45, 0.3, 1.1, d);
    pil[0] += 0.06; pil[3] -= 0.06;
    for (const a of pil) pilaster(F2, a, 0.14, EY - 0.15);
    put(B(a1 - a0 + 0.2, 0.18, d + 0.06, 0.01), mt.stone, { p: [(a0 + a1) / 2, 0.09, 0], parent: F2, uv: [1.5, 1.5] });
    cornice(F2, Z0 - 0.02, Z1 + 0.02, EY);
  }
  // back gable: one great window
  const F3 = fr([0, 0, Z0 + d / 2], PI);
  wall(F3, [[-X1, 0], [-X0, 0], [-X0, EY], [-HX, RY], [-X1, EY]], [archPts(-HX, 0.5, 0.4, 1.3)], d);
  windowAt(F3, -HX, 0.5, 0.4, 1.3, d);
  put(B(X1 - X0 + 0.06, 0.18, d + 0.06, 0.01), mt.stone, { p: [-HX, 0.09, 0], parent: F3, uv: [1.5, 1.5] });
  put(B(X1 - X0 + 0.12, 0.06, d + 0.12, 0.01), mt.stone, { p: [-HX, EY - 0.03, 0], parent: F3, uv: [1.5, 1.5] });
  for (const a of [-X1 + 0.06, -X0 - 0.06]) pilaster(F3, a, 0.14, EY - 0.08);
  // east wall (mostly behind the bay)
  const F4 = fr([X1 - d / 2, 0, 0], PI / 2);
  wall(F4, [[-(Z1 - d), 0], [-(Z0 + d), 0], [-(Z0 + d), EY], [-(Z1 - d), EY]], [], d);
  cornice(F4, -Z1 - 0.02, -Z0 + 0.02, EY);

  // the roof: two slopes of slate in the owner's colour, barge boards, gutters, a ridge roll and finials
  const ra = Math.atan2(RY - EY, HX - X0), ca = Math.cos(ra), sa = Math.sin(ra), Lr = Math.hypot(HX - X0, RY - EY), th = 0.06, ov = 0.14;
  const RZ0 = Z0 - 0.1, RZ1 = Z1 + 0.1, RD = RZ1 - RZ0, RZc = (RZ0 + RZ1) / 2, sc = (Lr - ov) / 2, Lb = Lr + ov;
  // point on a slope's top surface: side -1 west, +1 east; s along the slope from the wall line, z
  const slopeAt = (side, s, z, up = th) => [side < 0 ? X0 + ca * s - sa * up : X1 - ca * s + sa * up, EY + sa * s + ca * up, z];
  for (const side of [-1, 1]) {
    const rr = [0, 0, side < 0 ? ra : -ra];
    // banded slating: courses of slate painted in the owner's colour between plain grey, as on Victorian works roofs
    const bands = [[-ov, 0.2, mt.roof], [0.2, 0.3, mt.slate], [0.3, 0.66, mt.roof], [0.66, Lr + 0.005, mt.slate]];
    for (const [s0, s1, m] of bands) put(B(s1 - s0, th, RD, 0.004), m, { p: slopeAt(side, (s0 + s1) / 2, RZc, th / 2), r: rr, luv: [2.4, side < 0 ? 2.4 : -2.4], swap: true });
    // barge boards in the owner's colour with a cut drip edge, and lead flashing along the verge
    for (const z of [RZ1 + 0.015, RZ0 - 0.015]) {
      put(B(Lb, 0.09, 0.025, 0.006), mt.paint, { p: slopeAt(side, sc, z, -0.005), r: rr });
      for (let s = -ov + 0.04; s < Lr - 0.05; s += 0.07) put(K.cyl(0.014, 0.014, 0.026, 6).rotateX(PI / 2), mt.paint, { p: slopeAt(side, s, z, -0.05), r: rr });
    }
    // an ogee iron gutter on brackets, downpipes with hopper heads, brackets and shoes
    const ge = slopeAt(side, -ov + 0.03, 0, -0.035);
    put(cylZ(0.036, RD + 0.04, 10).scale(1, 0.8, 1), mt.dark, { p: [ge[0], ge[1] - 0.005, RZc] });
    put(B(0.012, 0.02, RD + 0.04, 0), mt.dark, { p: [ge[0] - side * 0.036, ge[1] + 0.02, RZc] });
    for (let z = RZ0 + 0.1; z < RZ1; z += 0.3) put(B(0.07, 0.012, 0.012, 0), mt.dark, { p: [ge[0] - side * 0.03, ge[1] - 0.035, z] });
    for (const z of [RZ1 - 0.08, RZ0 + 0.08]) {
      const x = ge[0] - side * 0.0, top = ge[1] - 0.06;
      put(K.cyl(0.05, 0.03, 0.08, 4).rotateY(PI / 4), mt.dark, { p: [x, top, z] });
      put(K.cyl(0.018, 0.018, top - 0.1, 8), mt.dark, { p: [x, (top + 0.1) / 2, z] });
      for (let y = 0.4; y < top - 0.1; y += 0.4) put(K.cyl(0.026, 0.026, 0.025, 8), mt.dark, { p: [x, y, z] });
      put(K.tube([[x, 0.14, z], [x, 0.07, z], [x, 0.05, z + (z > 0 ? 0.06 : -0.06)]], 0.019, { seg: 8, radial: 8 }), mt.dark);
      decal(null, 1, [x, top - 0.35, z + (z > 0 ? -0.03 : 0.03)], 0.12, 0.5, 0);
    }
    // skylights low on each slope: an iron frame on an upstand, glazing bars, lead flashing round it
    for (const z of [-1.05, -0.05]) {
      put(B(0.44, 0.008, 0.36, 0), mt.dark, { p: slopeAt(side, 0.5, z, th + 0.004), r: rr });
      put(B(0.4, 0.04, 0.32, 0.006), mt.dark, { p: slopeAt(side, 0.5, z, th + 0.02), r: rr });
      put(B(0.36, 0.012, 0.28, 0), glass, { p: slopeAt(side, 0.5, z, th + 0.036), r: rr });
      for (const dz of [-0.093, -0.047, 0, 0.047, 0.093]) put(B(0.37, 0.012, 0.01, 0), mt.dark, { p: slopeAt(side, 0.5, z + dz, th + 0.043), r: rr });
    }
  }
  // the ridge: a row of terracotta roll tiles
  for (let z = RZ0 + 0.05; z < RZ1 - 0.04; z += 0.115) {
    put(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 10, 1, false, -PI / 2, PI).rotateX(PI / 2), mt.rubbed, { p: [HX, RY + th - 0.01, z + 0.0575], uv: [3, 3] });
    put(K.cyl(0.054, 0.054, 0.012, 10).rotateX(PI / 2), mt.rubbed, { p: [HX, RY + th - 0.012, z + 0.002], uv: [3, 3] });
  }
  // the lantern along the ridge: glazed sides, a small slate roof, painted ends
  {
    const ra2 = 0.42, LZ0 = -1.12, LZ1 = 0.12, LL = LZ1 - LZ0, Lc = (LZ0 + LZ1) / 2, hw = 0.2, y0 = RY - hw * Math.tan(ra) + 0.02, y1 = RY + 0.25;
    put(B(hw * 2, y1 - y0 + 0.05, LL), mt.dark, { p: [HX, (y0 + y1) / 2 - 0.03, Lc] });
    for (const s of [-1, 1]) {
      put(B(0.01, y1 - y0 - 0.14, LL - 0.06), glass, { p: [HX + s * (hw + 0.006), (y0 + y1) / 2 + 0.05, Lc] });
      put(B(0.02, 0.02, LL), mt.dark, { p: [HX + s * (hw + 0.01), y0 + 0.11, Lc] });
      for (let z = LZ0 + 0.03; z <= LZ1 - 0.02; z += 0.124) put(B(0.025, y1 - y0, 0.022), mt.dark, { p: [HX + s * (hw + 0.008), (y0 + y1) / 2, z] });
      put(B(0.03, 0.03, LL), mt.dark, { p: [HX + s * (hw + 0.008), y1, Lc] });
      put(B(0.04, 0.035, LL + 0.02), mt.stone, { p: [HX + s * (hw + 0.01), y0 + 0.01, Lc], uv: [2, 2] });
      const Ls = (hw + 0.07) / Math.cos(ra2);
      // a zinc-sheeted cap with rolled seams
      put(B(Ls, 0.03, LL + 0.1, 0.006), mt.cast, { p: [HX + s * (hw + 0.07) / 2, y1 + 0.03 + (hw + 0.07) / 2 * Math.tan(ra2), Lc], r: [0, 0, -s * ra2], luv: [1.5, 1.5], swap: true });
      for (let z = LZ0 - 0.03; z <= LZ1 + 0.04; z += 0.105) put(cylX(0.01, Ls, 5), mt.dark, { p: [HX + s * (hw + 0.07) / 2, y1 + 0.05 + (hw + 0.07) / 2 * Math.tan(ra2), z], r: [0, 0, -s * ra2] });
      // louvres below the glazing, for the casting hall's fumes
      for (let z = LZ0 + 0.09; z < LZ1 - 0.05; z += 0.124) for (let k = 0; k < 2; k++) put(B(0.012, 0.03, 0.1, 0), mt.dark, { p: [HX + s * (hw + 0.018), y0 + 0.06 + k * 0.035, z], r: [0, 0, s * 0.6] });
    }
    const yr = y1 + 0.05 + (hw + 0.07) * Math.tan(ra2);
    put(cylZ(0.025, LL + 0.12, 8), mt.brass, { p: [HX, yr, Lc] });
    for (const z of [LZ0 - 0.02, LZ1 + 0.02]) put(K.extrude([[-hw - 0.02, y0 - 0.05], [hw + 0.02, y0 - 0.05], [hw + 0.02, y1 + 0.02], [0, yr], [-hw - 0.02, y1 + 0.02]], 0.03, 0.004), mt.paint, { p: [HX, 0, z] });
    for (const z of [LZ0 - 0.04, LZ1 + 0.04]) { put(K.cyl(0.008, 0.008, 0.12, 6), mt.brass, { p: [HX, yr + 0.06, z] }); put(K.ball(0.025, 10, 8), mt.brass, { p: [HX, yr + 0.12, z] }); }
  }
  // the back finial
  put(K.ball(0.04, 10, 8), mt.brass, { p: [HX, RY + 0.12, RZ0 + 0.03] });
  put(K.cone(0.02, 0.18, 8), mt.brass, { p: [HX, RY + 0.24, RZ0 + 0.03] });

  // ---------------------------------------------------------------- stacks
  // a tall square brick stack with a corbelled, iron-banded crown
  {
    const x = -1.15, z = -1.69, h = 4.15, rb = 0.27, rt = 0.205;
    put(flat(K.cyl(0.33, 0.35, 0.36, 4).rotateY(PI / 4)), mt.stone, { p: [x, 0.18, z], uv: [1.6, 1.6] });
    put(flat(K.cyl(rt, rb, h - 0.36, 4, true).rotateY(PI / 4)), mt.brick, { p: [x, 0.36 + (h - 0.36) / 2, z], uv: BU });
    const rAt = (y) => rb + (rt - rb) * (y - 0.36) / (h - 0.36);
    for (const y of [1.9, 2.9, 3.55]) put(flat(K.cyl(rAt(y) + 0.012, rAt(y) + 0.012, 0.045, 4).rotateY(PI / 4)), mt.dark, { p: [x, y, z] });
    put(flat(K.cyl(rt + 0.03, rt, 0.06, 4).rotateY(PI / 4)), mt.stone, { p: [x, h - 0.32, z], uv: [2, 2] });
    put(flat(K.cyl(rt + 0.07, rt + 0.03, 0.08, 4).rotateY(PI / 4)), mt.brick, { p: [x, h - 0.25, z], uv: BU });
    put(flat(K.cyl(rt + 0.07, rt + 0.07, 0.16, 4, true).rotateY(PI / 4)), mt.brick, { p: [x, h - 0.13, z], uv: BU });
    put(flat(K.cyl(rt + 0.1, rt + 0.1, 0.05, 4).rotateY(PI / 4)), mt.stone, { p: [x, h - 0.03, z], uv: [2, 2] });
    put(flat(K.cyl(rt + 0.03, rt + 0.03, 0.04, 4).rotateY(PI / 4)), mt.soot, { p: [x, h - 0.03, z] });
    put(flat(K.cyl(rt + 0.085, rt + 0.085, 0.07, 4).rotateY(PI / 4)), mt.paint, { p: [x, h - 0.45, z] });
  }
  // a round brick stack with iron hoops
  {
    const x = -0.02, z = -1.66, h = 3.4, rb = 0.2, rt = 0.155;
    put(flat(K.cyl(0.27, 0.29, 0.34, 8)), mt.stone, { p: [x, 0.17, z], uv: [1.6, 1.6] });
    put(uvMul(K.cyl(rt, rb, h - 0.34, 20, true), TAU * 0.18 * 1.5, (h - 0.34) * 1.5), mt.brick, { p: [x, 0.34 + (h - 0.34) / 2, z] });
    const rAt = (y) => rb + (rt - rb) * (y - 0.34) / (h - 0.34);
    for (const y of [1.2, 1.9, 2.5, 2.95]) put(new THREE.TorusGeometry(rAt(y) + 0.004, 0.014, 6, 20).rotateX(PI / 2), mt.dark, { p: [x, y, z] });
    put(K.lathe([[rt, 0], [rt + 0.05, 0.06], [rt + 0.05, 0.1], [rt + 0.07, 0.14], [rt + 0.07, 0.2], [rt + 0.02, 0.2], [rt + 0.02, 0.16]], 20), mt.dark, { p: [x, h - 0.2, z] });
    put(K.cyl(rt + 0.02, rt + 0.02, 0.01, 16), mt.soot, { p: [x, h - 0.05, z] });
    put(new THREE.TorusGeometry(rt + 0.06, 0.025, 6, 20).rotateX(PI / 2), mt.paint, { p: [x, h - 0.03, z] });
  }
  // the cupola furnace: a riveted iron drum on a brick hearth, banded, with a spark arrester and a charging door
  const CX = 1.42, CZ = -1.55;
  {
    // the brick hearth with a stone cap and a tapping arch to the front
    put(uvMul(K.cyl(0.31, 0.33, 0.32, 24, true), TAU * 0.32 * 1.25, 0.32 * 1.25), mt.brick, { p: [CX, 0.16, CZ] });
    put(K.lathe([[0.34, 0], [0.34, 0.03], [0.32, 0.045], [0, 0.045]], 24), mt.stone, { p: [CX, 0.31, CZ] });
    put(B(0.14, 0.16, 0.06, 0.01), mt.soot, { p: [CX - 0.08, 0.1, CZ + 0.3] });
    put(B(0.1, 0.03, 0.03), mt.hot, { p: [CX - 0.08, 0.04, CZ + 0.32] });
    // the shell: courses of riveted plate, each lapped over the one below, a flanged seam and a rivet row at each lap
    const courses = [[0.36, 0.72, 0.245], [0.72, 1.08, 0.24], [1.08, 1.44, 0.235], [1.44, 1.8, 0.23], [1.8, 2.16, 0.225]];
    for (const [y0, y1, r] of courses) {
      put(uvMul(K.cyl(r, r + 0.004, y1 - y0, 28, true), 3, 0.7), mt.cast, { p: [CX, (y0 + y1) / 2, CZ] });
      put(K.cyl(r + 0.012, r + 0.012, 0.025, 28), mt.dark, { p: [CX, y0 + 0.012, CZ] });
      ring([CX, y0 + 0.032, CZ], r + 0.004, 22, 'y', rivD, 0.1);
    }
    put(K.cyl(0.236, 0.236, 0.05, 28), mt.brass, { p: [CX, 1.1, CZ] });
    put(K.cyl(0.233, 0.233, 0.12, 28), mt.paint, { p: [CX, 1.6, CZ] });
    // the hood, the stack and its spark arrester
    put(K.lathe([[0.25, 0], [0.25, 0.04], [0.1, 0.24], [0.085, 0.26]], 24), mt.cast, { p: [CX, 2.16, CZ] });
    ring([CX, 2.19, CZ], 0.24, 20, 'y', rivD);
    put(uvMul(K.cyl(0.065, 0.072, 0.5, 14, true), 1, 0.8), mt.cast, { p: [CX, 2.66, CZ] });
    for (const y of [2.5, 2.75]) put(K.cyl(0.078, 0.078, 0.02, 14), mt.dark, { p: [CX, y, CZ] });
    put(K.lathe([[0.075, 0], [0.13, 0.05], [0.13, 0.12], [0.08, 0.17], [0.0, 0.19]], 14), mt.dark, { p: [CX, 2.9, CZ] });
    for (let i = 0; i < 8; i++) put(B(0.008, 0.13, 0.008, 0), mt.dark, { p: [CX + Math.cos(i / 8 * TAU) * 0.1, 2.88, CZ + Math.sin(i / 8 * TAU) * 0.1], r: [0, -i / 8 * TAU, 0.45] });
    decal(null, 3, [CX, 2.81, CZ + 0.074], 0.14, 0.22);
    // the charging gallery round it: a grating on brackets, a handrail on posts, the charging door glowing
    const GY = 1.5;
    put(K.lathe([[0.24, 0], [0.42, 0], [0.42, 0.025], [0.24, 0.025]], 28), mt.dark, { p: [CX, GY, CZ] });
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU, cs = Math.cos(a), sn = Math.sin(a);
      put(B(0.012, 0.2, 0.012, 0), mt.dark, { p: [CX + cs * 0.41, GY + 0.11, CZ + sn * 0.41] });
      put(B(0.18, 0.012, 0.012, 0), mt.dark, { p: [CX + cs * 0.33, GY - 0.06, CZ + sn * 0.33], r: [0, -a, -0.6] });
    }
    put(new THREE.TorusGeometry(0.41, 0.008, 4, 36).rotateX(PI / 2), mt.dark, { p: [CX, GY + 0.21, CZ] });
    put(new THREE.TorusGeometry(0.41, 0.006, 4, 36).rotateX(PI / 2), mt.dark, { p: [CX, GY + 0.11, CZ] });
    put(B(0.15, 0.16, 0.04, 0.008), mt.dark, { p: [CX - 0.06, GY + 0.13, CZ + 0.225], r: [0, -0.25, 0] });
    put(B(0.11, 0.11, 0.02, 0), mt.hot, { p: [CX - 0.06, GY + 0.13, CZ + 0.245], r: [0, -0.25, 0] });
    decal(null, 0, [CX - 0.06, GY + 0.33, CZ + 0.247], 0.24, 0.3);
    // rust running down from the seams
    for (const [a, y] of [[1.2, 1.05], [1.9, 0.7], [0.5, 1.8], [2.4, 1.4]]) decal(null, 1, [CX + Math.cos(a) * 0.256, y, CZ + Math.sin(a) * 0.256], 0.09, 0.35, 0, PI / 2 - a);
    // the ladder up its east side to the gallery and on to the hood
    for (const dz of [-0.07, 0.07]) put(B(0.016, 2.1, 0.016, 0), mt.dark, { p: [CX + 0.29, 1.1, CZ + dz] });
    for (let y = 0.2; y < 2.1; y += 0.1) put(B(0.01, 0.01, 0.15, 0), mt.dark, { p: [CX + 0.29, y, CZ] });
    // the tap spout: an iron trough lined with glowing iron
    put(B(0.08, 0.04, 0.22, 0.008), mt.dark, { p: [CX - 0.25, 0.42, CZ + 0.22], r: [0.25, 0.6, 0] });
  }

  // ---------------------------------------------------------------- the assembly bay
  // east wall with three arched windows and buttresses
  const E = fr([BX1 - d / 2, 0, 0], PI / 2);
  {
    const a0 = -BZ1, a1 = -BZ0, wins = [-0.62, 0.0, 0.62].map((k) => (a0 + a1) / 2 + k);
    wall(E, [[a0, 0], [a1, 0], [a1, BY], [a0, BY]], wins.map((c) => archPts(c, 0.38, 0.24, 0.8)), d);
    for (const c of wins) windowAt(E, c, 0.38, 0.24, 0.8, d);
    for (const a of [a0 + 0.07, (wins[0] + wins[1]) / 2, (wins[1] + wins[2]) / 2, a1 - 0.07]) {
      put(B(0.13, BY - 0.1, 0.09), mt.brick, { p: [a, (BY - 0.1) / 2, d / 2 + 0.04], parent: E, uv: BU });
      put(B(0.15, 0.05, 0.12, 0.01), mt.stone, { p: [a, BY - 0.08, d / 2 + 0.04], parent: E, uv: [2, 2] });
    }
    put(B(a1 - a0 + 0.06, 0.16, d + 0.06, 0.01), mt.stone, { p: [(a0 + a1) / 2, 0.08, 0], parent: E, uv: [1.5, 1.5] });
  }
  // the short west wall in front of the hall
  put(B(d, BY, BZ1 - Z1), mt.brick, { p: [BX0 + d / 2, BY / 2, (BZ1 + Z1) / 2], uv: BU });
  // the iron-ribbed vault: painted riveted plate either side, a glazed crown, ribs, an iron eaves beam
  const vaultPt = (phi, z) => [BC + Math.cos(phi) * BR, BY + Math.sin(phi) * BRY, z];
  {
    const VZ0 = BZ0 - 0.04, VZ1 = BZ1 + 0.03, VL = VZ1 - VZ0, Vc = (VZ0 + VZ1) / 2;
    const seg = (a, b, m, su) => { const g = new THREE.CylinderGeometry(BR, BR, VL, 14, 1, true, a + PI / 2, b - a); g.rotateX(PI / 2); g.scale(1, BRY / BR, 1); uvMul(g, su, VL * 1.4); g.translate(BC, BY, Vc); put(g, m); };
    seg(0, 0.39 * PI, mt.vault, 1.2); seg(0.61 * PI, PI, mt.vault, 1.2);
    seg(0.39 * PI, 0.61 * PI, glass, 1);
    for (let k = 0; k <= 6; k++) { const phi = (0.39 + 0.22 * k / 6) * PI, p = vaultPt(phi, Vc); put(B(0.016, 0.016, VL), mt.dark, { p: [p[0], p[1] + 0.006, p[2]], r: [0, 0, phi - PI / 2] }); }
    const nr = 8;
    for (let i = 0; i <= nr; i++) {
      const z = VZ0 + 0.02 + (VL - 0.04) * i / nr, end = i === 0 || i === nr;
      // a rolled iron rib: a flat arch standing proud of the skin outside and below it inside, riveted along its crown
      const o = end ? 0.06 : 0.04, ii = end ? 0.07 : 0.05, pts = [];
      for (let k = 0; k <= 24; k++) { const a = k / 24 * PI; pts.push([Math.cos(a) * (BR + o), Math.sin(a) * (BRY + o)]); }
      for (let k = 24; k >= 0; k--) { const a = k / 24 * PI; pts.push([Math.cos(a) * (BR - ii), Math.sin(a) * (BRY - ii)]); }
      put(K.extrude(pts, end ? 0.05 : 0.03, 0.004), mt.dark, { p: [BC, BY, z] });
      for (let k = 1; k < 16; k++) { const a = k / 16 * PI; for (const dz of end ? [-0.03, 0.03] : [-0.019, 0.019]) rivB.push([BC + Math.cos(a) * (BR + o * 0.55), BY + Math.sin(a) * (BRY + o * 0.55), z + dz]); }
      // tie rods across the springing with a turnbuckle, every other rib
      if (!end && i % 2 === 0) {
        put(cylX(0.009, BR * 2 - 0.06, 6), mt.dark, { p: [BC, BY - 0.04, z] });
        put(cylX(0.02, 0.09, 8), mt.dark, { p: [BC, BY - 0.04, z] });
      }
    }
    for (const s of [-1, 1]) put(B(0.07, 0.07, VL + 0.04, 0.01), mt.dark, { p: [BC + s * (BR - 0.02), BY + 0.02, Vc] });
    // ventilators' collars on the crown
    for (const z of [-0.6, 0.25]) put(K.cyl(0.06, 0.07, 0.08, 12), mt.dark, { p: [BC, BY + BRY + 0.03, z] });
  }
  // the front end: brick round the big doorway, a glazed fan above it, an iron lintel and the rolled-up shutter
  const FB = fr([0, 0, BZ1 - d / 2], 0);
  const OX0 = 0.6, OX1 = 1.55, OH = 1.18, FR = 0.33, FY = OH + 0.08;
  {
    const out = [[BX0, 0], [OX0, 0], [OX0, OH], [OX1, OH], [OX1, 0], [BX1, 0], [BX1, BY]];
    for (let i = 1; i < 16; i++) { const a = i / 16 * PI; out.push([BC + Math.cos(a) * BR, BY + Math.sin(a) * BRY]); }
    out.push([BX0, BY]);
    const fan = [[BC + FR, FY]]; for (let i = 1; i < 12; i++) { const a = i / 12 * PI; fan.push([BC + Math.cos(a) * FR, FY + Math.sin(a) * FR]); } fan.push([BC - FR, FY]);
    wall(FB, out, [fan], d);
    put(new THREE.CircleGeometry(FR, 14, 0, PI), glass, { p: [BC, FY, -d / 2 + 0.03], parent: FB });
    for (let i = 1; i < 6; i++) put(B(FR, 0.014, 0.014), mt.dark, { p: [BC + Math.cos(i / 6 * PI) * FR / 2, FY + Math.sin(i / 6 * PI) * FR / 2, -d / 2 + 0.04], r: [0, 0, i / 6 * PI], parent: FB });
    put(new THREE.TorusGeometry(FR * 0.45, 0.008, 4, 10, PI), mt.dark, { p: [BC, FY, -d / 2 + 0.04], parent: FB });
    put(new THREE.TorusGeometry(FR + 0.03, 0.03, 6, 18, PI), mt.stone, { p: [BC, FY, d / 2], parent: FB, uv: [2, 2] });
    put(B(OX1 - OX0 + 0.16, 0.09, d + 0.06, 0.01), mt.dark, { p: [BC, OH + 0.03, 0], parent: FB });
    for (let x = OX0 - 0.04; x <= OX1 + 0.05; x += 0.1) rivB.push(toS(FB, [x, OH + 0.03, d / 2 + 0.03]));
    // painted name board across the lintel
    put(B(OX1 - OX0 - 0.1, 0.05, 0.02, 0.005), mt.paint, { p: [BC, OH + 0.03, d / 2 + 0.035], parent: FB });
    // the shutter rolled up in its drum just inside
    put(cylX(0.07, OX1 - OX0 + 0.04, 14), mt.cast, { p: [BC, OH - 0.08, -0.02], parent: FB });
    for (const s of [-1, 1]) {
      const x = s < 0 ? (BX0 + OX0) / 2 : (OX1 + BX1) / 2, w = s < 0 ? OX0 - BX0 : BX1 - OX1;
      put(B(w + 0.04, 0.16, d + 0.06, 0.01), mt.stone, { p: [x, 0.08, 0], parent: FB, uv: [1.5, 1.5] });
      for (let y = 0.25; y < OH; y += 0.22) put(B(0.06, 0.1, 0.03, 0.006), mt.stone, { p: [s < 0 ? OX0 - 0.03 : OX1 + 0.03, y, d / 2 + 0.01], parent: FB, uv: [2, 2] });
    }
    // a coping along the gable's curve
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * PI, p = [BC + Math.cos(a) * (BR + 0.01), BY + Math.sin(a) * (BRY + 0.01)], tg = Math.atan2(Math.cos(a) * BRY, -Math.sin(a) * BR);
      put(B(0.16, 0.05, d + 0.07, 0.008), mt.stone, { p: [p[0], p[1], 0], r: [0, 0, tg], parent: FB, uv: [2, 2] });
    }
    gauge(FB, [OX1 + 0.12, 0.85, d / 2 + 0.005], 0.045);
  }
  // the back end, solid, with a forge glowing on its inside face
  const FBB = fr([0, 0, BZ0 + d / 2], PI);
  {
    const out = [[-BX1, 0], [-BX0, 0], [-BX0, BY]];
    for (let i = 1; i < 16; i++) { const a = i / 16 * PI; out.push([-BC + Math.cos(a) * BR, BY + Math.sin(a) * BRY]); }
    out.push([-BX1, BY]);
    wall(FBB, out, [], d);
    put(new THREE.PlaneGeometry(0.5, 0.72), fMat, { p: [-BC, 0.4, -d / 2 - 0.005], r: [0, PI, 0], parent: FBB });
  }
  // the floor, the rails running out of the door, sleepers
  put(B(BX1 - BX0 - 0.1, 0.02, BZ1 - BZ0), mt.stone, { p: [BC, 0.03, (BZ0 + BZ1) / 2], uv: [2.2, 2.2] });
  const RL0 = -0.85, RL1 = 1.84;
  for (const s of [-1, 1]) put(B(0.03, 0.03, RL1 - RL0), mt.steel, { p: [BC + s * 0.2, 0.06, (RL0 + RL1) / 2] });
  for (let z = RL0 + 0.05; z < RL1; z += 0.16) put(B(0.56, 0.025, 0.07), mt.wood, { p: [BC, 0.035, z], r: [0, (K.hash(z * 100 | 0, 3) - 0.5) * 0.08, 0], luv: [1, 1] });

  // a Steam Walker going together on its cradle just inside the door
  {
    const wx = BC, wz = 0.45, hy = 0.74;
    for (const s of [-1, 1]) {
      for (const dz of [-0.14, 0.14]) put(B(0.035, 0.62, 0.035), mt.dark, { p: [wx + s * 0.27, 0.31, wz + dz], r: [0, 0, s * 0.12] });
      put(B(0.06, 0.05, 0.4), mt.dark, { p: [wx + s * 0.23, 0.62, wz] });
    }
    put(B(0.56, 0.04, 0.05), mt.dark, { p: [wx, 0.6, wz - 0.12] });
    // the copper boiler-hull with an armour band in the owner's colour and a viewport
    put(K.lathe([[0, -0.2], [0.12, -0.18], [0.19, -0.1], [0.2, 0.02], [0.17, 0.13], [0.1, 0.2], [0, 0.22]], 18), mt.copper, { p: [wx, hy + 0.12, wz] });
    put(K.cyl(0.215, 0.21, 0.1, 18), mt.paint, { p: [wx, hy + 0.06, wz] });
    ring([wx, hy + 0.11, wz], 0.215, 16, 'y', rivB);
    put(cylZ(0.065, 0.05, 14), mt.brass, { p: [wx, hy + 0.17, wz + 0.17] });
    put(new THREE.CircleGeometry(0.05, 14), glass, { p: [wx, hy + 0.17, wz + 0.196] });
    put(K.cyl(0.03, 0.035, 0.14, 10), mt.dark, { p: [wx - 0.06, hy + 0.38, wz - 0.06] });
    // one leg built, hip to foot; the other a bare thigh, its shin on the floor
    const leg = (s, full) => {
      const hip = [wx + s * 0.17, hy - 0.02, wz], knee = [wx + s * 0.2, 0.36, wz + 0.1], ank = [wx + s * 0.2, 0.1, wz - 0.02];
      put(K.ball(0.055, 12, 8), mt.brass, { p: hip });
      const seg = (a, b, w, m) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); put(B(w, L, w * 0.9, 0.01), m, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [Math.atan2(dz, dy), 0, -Math.atan2(dx, Math.hypot(dy, dz))], ord: 'ZXY' }); };
      seg(hip, knee, 0.075, mt.cast);
      put(cylX(0.045, 0.1, 12), mt.brass, { p: knee });
      if (full) {
        seg(knee, ank, 0.06, mt.cast);
        put(cylX(0.022, 0.22, 8), mt.steel, { p: [knee[0] + s * 0.05, 0.24, wz + 0.04], r: [0, 0, PI / 2 + 0.25] });
        put(B(0.13, 0.04, 0.2, 0.012), mt.dark, { p: [ank[0], 0.06, wz + 0.02] });
      } else {
        put(B(0.06, 0.06, 0.24, 0.01), mt.cast, { p: [wx + s * 0.38, 0.07, wz + 0.25], r: [0, 0.5, 0] });
      }
    };
    leg(-1, true); leg(1, false);
    // the hoist chain from the crown
    put(K.cyl(0.008, 0.008, BY + BRY - hy - 0.3, 6), mt.dark, { p: [wx, (BY + BRY + hy + 0.3) / 2, wz] });
    put(new THREE.TorusGeometry(0.03, 0.008, 4, 10), mt.dark, { p: [wx, hy + 0.32, wz] });
  }
  // a boiler on a flat trolley on the rails outside
  {
    const tz = 1.42, ty = 0.1;
    put(B(0.5, 0.06, 0.52, 0.01), mt.dark, { p: [BC, ty + 0.04, tz] });
    put(B(0.56, 0.03, 0.56, 0.01), mt.wood, { p: [BC, ty + 0.085, tz], luv: [1.5, 1.5] });
    for (const s of [-1, 1]) for (const dz of [-0.17, 0.17]) put(cylX(0.055, 0.035, 14), mt.dark, { p: [BC + s * 0.2, 0.13, tz + dz] });
    for (const dz of [-0.15, 0.15]) put(B(0.36, 0.08, 0.05, 0.01), mt.wood, { p: [BC, ty + 0.13, tz + dz] });
    const g = K.lathe([[0.0, -0.27], [0.0349, -0.2676], [0.0675, -0.2606], [0.0955, -0.2495], [0.1169, -0.235], [0.1304, -0.2181], [0.135, -0.2], [0.135, 0.2], [0.1304, 0.2181], [0.1169, 0.235], [0.0955, 0.2495], [0.0675, 0.2606], [0.0349, 0.2676], [0.0, 0.27]], 28).rotateX(PI / 2);
    put(g, mt.brass, { p: [BC, ty + 0.25, tz] });
    for (const dz of [-0.17, 0, 0.17]) { ring([BC, ty + 0.25, tz + dz], 0.136, 18, 'z', rivD); put(cylZ(0.137, 0.012, 28), mt.copper, { p: [BC, ty + 0.25, tz + dz + 0.012] }); }
    put(cylZ(0.138, 0.06, 28), mt.paint, { p: [BC, ty + 0.25, tz + 0.085] });
    put(K.lathe([[0.05, 0], [0.05, 0.05], [0.04, 0.07], [0.0, 0.08]], 16), mt.copper, { p: [BC, ty + 0.37, tz - 0.08] });
    for (const dz of [-0.2, 0.2]) put(cylZ(0.03, 0.02, 12), mt.cast, { p: [BC, ty + 0.25, tz + dz * 1.33] });
  }

  // ---------------------------------------------------------------- the engine yard
  // a vertical boiler at the corner, its steam to a horizontal engine whose flywheel turns at the front
  const EZ = 1.2, EYc = 0.38, FX = -1.1, BLX = -1.66, BLZ = 0.8;
  put(B(0.96, 0.08, 0.86, 0.01), mt.stone, { p: [-1.37, 0.05, 1.03], uv: [1.6, 1.6] });
  put(B(0.74, 0.04, 0.12), mt.soot, { p: [FX, 0.08, 1.02] });
  {
    // firebox: a cast-iron base on feet, its door ajar and glowing, an ash pan
    put(K.lathe([[0.215, 0], [0.215, 0.03], [0.2, 0.04], [0.2, 0.22], [0.21, 0.235], [0.21, 0.26], [0, 0.26]], 24), mt.cast, { p: [BLX, 0.08, BLZ] });
    ring([BLX, 0.32, BLZ], 0.212, 20, 'y', rivD);
    put(B(0.1, 0.08, 0.03, 0.005), mt.hot, { p: [BLX, 0.21, BLZ + 0.19] });
    put(B(0.13, 0.11, 0.02, 0.005), mt.dark, { p: [BLX + 0.115, 0.21, BLZ + 0.215], r: [0, -1.0, 0] });
    put(B(0.14, 0.02, 0.06, 0.004), mt.dark, { p: [BLX, 0.12, BLZ + 0.22] });
    // the barrel: lagged in timber staves held by brass bands, a riveted brass crown and a manhole on the front
    put(uvMul(K.cyl(0.172, 0.172, 0.56, 28, true), 6.5, 1.2), mt.wood, { p: [BLX, 0.62, BLZ] });
    for (const y of [0.36, 0.55, 0.72, 0.89]) put(K.cyl(0.178, 0.178, 0.022, 28), mt.brass, { p: [BLX, y, BLZ] });
    put(K.cyl(0.176, 0.176, 0.07, 28), mt.paint, { p: [BLX, 0.64, BLZ] });
    put(K.lathe([[0.168, 0], [0.168, 0.04], [0.15, 0.1], [0.11, 0.16], [0.06, 0.19], [0, 0.2]], 24), mt.brass, { p: [BLX, 0.9, BLZ] });
    ring([BLX, 0.925, BLZ], 0.17, 22, 'y', rivD);
    put(K.cyl(0.05, 0.06, 0.08, 14), mt.brass, { p: [BLX, 1.1, BLZ] });
    put(K.cyl(0.065, 0.065, 0.015, 14), mt.brass, { p: [BLX, 1.145, BLZ] });
    { const mh = new THREE.Group(); mh.position.set(BLX, 0.46, BLZ); mh.rotation.y = 0.15; S.add(mh);
      put(cylZ(1, 0.025, 18).scale(0.07, 0.05, 1), mt.dark, { p: [0, 0, 0.175], parent: mh });
      put(cylZ(1, 0.02, 18).scale(0.05, 0.035, 1), mt.cast, { p: [0, 0, 0.19], parent: mh });
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; rivB.push(toS(mh, [Math.cos(a) * 0.06, Math.sin(a) * 0.043, 0.19])); }
      put(B(0.11, 0.014, 0.02, 0.003), mt.dark, { p: [0, 0, 0.205], parent: mh }); }
    // the whistle on its valve and the weighted safety valve on the crown
    put(K.cyl(0.012, 0.012, 0.12, 8), mt.brass, { p: [BLX, 1.21, BLZ] });
    put(new THREE.TorusGeometry(0.025, 0.006, 4, 10).rotateX(PI / 2), mt.brass, { p: [BLX, 1.21, BLZ] });
    put(K.lathe([[0.012, 0], [0.032, 0.012], [0.03, 0.1], [0.034, 0.11], [0.018, 0.125], [0, 0.13]], 14), mt.brass, { p: [BLX, 1.26, BLZ] });
    put(K.cyl(0.02, 0.025, 0.06, 10), mt.brass, { p: [BLX + 0.07, 1.18, BLZ + 0.02] });
    put(B(0.2, 0.012, 0.012, 0), mt.dark, { p: [BLX + 0.12, 1.22, BLZ + 0.02], r: [0, 0, 0.08] });
    put(K.cyl(0.024, 0.024, 0.04, 10), mt.dark, { p: [BLX + 0.21, 1.215, BLZ + 0.02] });
    // the flue up the hall's corner on wall brackets, with a cowl
    put(K.tube([[BLX - 0.05, 1.08, BLZ - 0.08], [BLX - 0.06, 1.2, BLZ - 0.14], [BLX - 0.04, 1.4, BLZ - 0.19], [BLX - 0.04, 2.0, BLZ - 0.19]], 0.035, { seg: 16 }), mt.dark);
    for (const y of [1.55, 1.85]) { put(K.cyl(0.042, 0.042, 0.02, 10), mt.dark, { p: [BLX - 0.04, y, BLZ - 0.19] }); put(B(0.012, 0.012, 0.06, 0), mt.dark, { p: [BLX - 0.04, y, BLZ - 0.23] }); }
    put(K.lathe([[0.04, 0], [0.06, 0.03], [0.06, 0.05], [0.025, 0.08], [0, 0.08]], 12), mt.dark, { p: [BLX - 0.04, 2.0, BLZ - 0.19] });
    decal(null, 0, [BLX - 0.04, 1.45, Z1 + 0.003], 0.18, 0.5);
    // gauges and the water glass with its brass cocks
    gauge(S, [BLX + 0.07, 0.82, BLZ + 0.16], 0.045, 0.4);
    gauge(S, [BLX - 0.07, 0.82, BLZ + 0.165], 0.035, -0.4);
    put(K.cyl(0.01, 0.01, 0.17, 6), glass, { p: [BLX - 0.09, 0.62, BLZ + 0.19] });
    for (const y of [0.53, 0.71]) put(B(0.03, 0.025, 0.05, 0.004), mt.brass, { p: [BLX - 0.09, y, BLZ + 0.175] });
    // steam: a flanged copper pipe with a stop valve to the engine, the main up and along the hall front on brackets
    const flange = (p, ax, r = 0.042) => { put(ax === 'x' ? cylX(r, 0.018, 12) : ax === 'z' ? cylZ(r, 0.018, 12) : K.cyl(r, r, 0.018, 12), mt.brass, { p }); };
    put(K.tube([[BLX + 0.12, 0.98, BLZ + 0.08], [BLX + 0.2, 0.92, BLZ + 0.2], [-1.62, 0.66, EZ], [-1.62, 0.53, EZ]], 0.022, { seg: 20 }), mt.copper);
    put(K.cyl(0.03, 0.03, 0.08, 10), mt.brass, { p: [-1.62, 0.7, EZ - 0.02] });
    put(K.cyl(0.006, 0.006, 0.08, 6), mt.steel, { p: [-1.62, 0.77, EZ - 0.02] });
    put(new THREE.TorusGeometry(0.035, 0.006, 4, 12).rotateX(PI / 2), mt.dark, { p: [-1.62, 0.81, EZ - 0.02] });
    put(K.tube([[BLX + 0.05, 1.05, BLZ - 0.1], [BLX + 0.1, 1.3, Z1 + 0.07], [-1.3, 1.34, Z1 + 0.06], [-0.3, 1.33, Z1 + 0.06], [0.25, 1.33, Z1 + 0.06], [0.3, 1.33, Z1 - 0.02]], 0.026, { seg: 48, tension: 0.1 }), mt.copper);
    for (const x of [-1.36, -0.9, -0.3, 0.12]) { put(B(0.025, 0.07, 0.05, 0.004), mt.dark, { p: [x, 1.33, Z1 + 0.025] }); put(new THREE.TorusGeometry(0.03, 0.006, 4, 10).rotateY(PI / 2), mt.dark, { p: [x, 1.33, Z1 + 0.06] }); }
    for (const x of [-1.06, -0.04]) { flange([x, 1.33, Z1 + 0.06], 'x'); flange([x + 0.02, 1.33, Z1 + 0.06], 'x'); }
    // a stop valve with its handwheel on the main by the door
    put(K.ball(0.04, 10, 8), mt.brass, { p: [0.15, 1.33, Z1 + 0.06] });
    put(K.cyl(0.007, 0.007, 0.1, 6), mt.steel, { p: [0.15, 1.33, Z1 + 0.11], r: [PI / 2, 0, 0] });
    put(new THREE.TorusGeometry(0.05, 0.008, 6, 16), mt.dark, { p: [0.15, 1.33, Z1 + 0.16] });
    for (let i = 0; i < 3; i++) put(B(0.1, 0.008, 0.008, 0), mt.dark, { p: [0.15, 1.33, Z1 + 0.16], r: [0, 0, i / 3 * PI] });
    // a drain pipe from the main down past the gauge board
    put(K.tube([[0.27, 1.33, Z1 + 0.06], [0.3, 1.25, Z1 + 0.05], [0.31, 0.5, Z1 + 0.05], [0.31, 0.06, Z1 + 0.05]], 0.016, { seg: 16, tension: 0.2 }), mt.copper);
    flange([0.31, 0.75, Z1 + 0.05], 'y', 0.03);
  }
  // the engine: cylinder on its bed, slide bars, pillow blocks; the crank, rod and flywheel move
  {
    // the cylinder lagged in timber under brass bands, its covers bolted round, the valve chest on top
    put(uvMul(cylX(0.11, 0.22, 24), 3, 1), mt.wood, { p: [-1.72, EYc, EZ] });
    for (const x of [-1.79, -1.65]) put(cylX(0.114, 0.016, 24), mt.brass, { p: [x, EYc, EZ] });
    for (const x of [-1.84, -1.6]) { put(cylX(0.125, 0.028, 24), mt.cast, { p: [x, EYc, EZ] }); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; rivB.push([x + (x < -1.7 ? -0.015 : 0.015), EYc + Math.cos(a) * 0.105, EZ + Math.sin(a) * 0.105]); } }
    put(cylX(0.05, 0.03, 14), mt.brass, { p: [-1.575, EYc, EZ] });
    put(B(0.17, 0.08, 0.11, 0.01), mt.cast, { p: [-1.72, EYc + 0.14, EZ] });
    put(B(0.19, 0.015, 0.13, 0.004), mt.dark, { p: [-1.72, EYc + 0.185, EZ] });
    put(K.cyl(0.006, 0.006, 0.14, 6).rotateZ(PI / 2), mt.steel, { p: [-1.57, EYc + 0.14, EZ] });
    put(B(0.26, 0.24, 0.16, 0.01), mt.stone, { p: [-1.72, 0.18, EZ], uv: [2, 2] });
    for (const dy of [-0.05, 0.05]) put(B(0.3, 0.018, 0.05), mt.steel, { p: [-1.44, EYc + dy, EZ] });
    put(B(0.32, 0.22, 0.08, 0.01), mt.dark, { p: [-1.44, 0.19, EZ] });
    for (const z of [0.94, 1.12]) { put(B(0.12, EYc - 0.05, 0.08, 0.01), mt.dark, { p: [FX, (EYc - 0.05) / 2 + 0.06, z] }); put(B(0.13, 0.06, 0.1, 0.01), mt.brass, { p: [FX, EYc - 0.03, z] }); }
    put(cylZ(0.03, 0.4, 10), mt.steel, { p: [FX, EYc, 1.06] });
  }
  // stock: pig iron in crossed layers, coal heap and shovel, crates and barrels, a hand cart
  {
    for (let l = 0; l < 4; l++) for (let i = 0; i < 3; i++) {
      const a = l % 2 ? PI / 2 : 0, o = (i - 1) * 0.075, x = -1.58 + (l % 2 ? o : 0), z = 1.68 + (l % 2 ? 0 : o);
      put(B(0.24, 0.045, 0.06, 0.008), l === 3 ? mt.copper : mt.cast, { p: [x, 0.05 + l * 0.047, z], r: [0, a + 0.05 * (i - 1), 0] });
    }
    put(B(0.26, 0.04, 0.12, 0.01), mt.cast, { p: [-1.3, 0.04, 1.72], r: [0, 0.3, 0] });
    // coal
    put(K.lathe([[0.3, 0], [0.26, 0.06], [0.17, 0.15], [0.07, 0.21], [0, 0.22]], 18), mt.soot, { p: [0.13, 0.02, 1.25], s: [1, 1, 0.75] });
    const R = K.rng(41), lumps = [];
    for (let i = 0; i < 140; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.29, h = 0.22 * (1 - (r / 0.3) ** 1.6); lumps.push({ p: [0.13 + Math.cos(a) * r, 0.02 + Math.max(0, h), 1.25 + Math.sin(a) * r * 0.75], r: [R() * 6, R() * 6, R() * 6], s: 0.4 + R() * 0.5 }); }
    K.scatter(new THREE.DodecahedronGeometry(0.035), mt.dark, lumps, root);
    put(B(0.012, 0.42, 0.012), mt.wood, { p: [0.0, 0.33, 1.18], r: [0.3, 0, 0.5] });
    put(B(0.08, 0.1, 0.012), mt.dark, { p: [0.1, 0.12, 1.14], r: [0.3, 0, 0.5] });
    // crates and barrels east of the rails
    const crate = (x, y, z, s, ry) => {
      put(B(s, s, s, 0.01), mt.wood, { p: [x, y + s / 2, z], r: [0, ry, 0], luv: [1.2, 1.2] });
      for (const dy of [-0.4, 0.4]) put(B(s + 0.012, s * 0.1, s + 0.012), mt.dark, { p: [x, y + s / 2 + dy * s, z], r: [0, ry, 0] });
    };
    crate(1.62, 0.02, 1.5, 0.24, 0.2); crate(1.64, 0.26, 1.48, 0.18, 0.6); crate(1.66, 0.02, 1.78 - 0.02, 0.17, -0.3);
    const barrel = (x, z) => { put(K.lathe([[0.075, 0], [0.09, 0.06], [0.095, 0.12], [0.09, 0.18], [0.075, 0.24], [0, 0.24]], 14), mt.wood, { p: [x, 0.02, z] }); for (const y of [0.05, 0.19]) put(new THREE.TorusGeometry(0.091, 0.007, 4, 14).rotateX(PI / 2), mt.dark, { p: [x, 0.02 + y, z] }); };
    barrel(1.62, 1.12); barrel(1.7, 0.95); barrel(-0.88, 0.75);
    // a hand cart of ore by the door
    const cg = new THREE.Group(); cg.position.set(-0.04, 0, 1.6); cg.rotation.y = 0.5; S.add(cg);
    put(B(0.26, 0.09, 0.2, 0.01), mt.wood, { p: [0, 0.16, 0], parent: cg, luv: [1.4, 1.4] });
    for (const s of [-1, 1]) {
      put(cylX(0.1, 0.02, 14), mt.wood, { p: [s * 0.14, 0.1, 0.02], parent: cg });
      put(new THREE.TorusGeometry(0.1, 0.01, 4, 14).rotateY(PI / 2), mt.dark, { p: [s * 0.15, 0.1, 0.02], parent: cg });
      put(B(0.014, 0.014, 0.34), mt.wood, { p: [s * 0.09, 0.16, -0.22], r: [-0.25, 0, 0], parent: cg });
    }
    const R2 = K.rng(7), ore = [];
    for (let i = 0; i < 10; i++) { const p = toS(cg, [(R2() - 0.5) * 0.2, 0.21 + R2() * 0.03, (R2() - 0.5) * 0.14]); put(new THREE.DodecahedronGeometry(0.03 * (0.8 + R2() * 0.5)), mt.copper, { p, r: [R2() * 6, R2() * 6, 0] }); }
  }
  const lampA = lampPost(-0.86, 1.62), lampB = lampPost(0.48, 1.1);

  // the flag mast at the gable's apex
  const mast = [HX, RY + 0.08, Z1 + 0.04];
  put(K.cyl(0.016, 0.022, 0.85, 8), mt.dark, { p: [mast[0], mast[1] + 0.42, mast[2]] });
  put(K.ball(0.03, 10, 8), mt.brass, { p: [mast[0], mast[1] + 0.87, mast[2]] });
  for (const y of [0.3, 0.6]) put(new THREE.TorusGeometry(0.02, 0.005, 4, 8).rotateX(PI / 2), mt.brass, { p: [mast[0], mast[1] + y, mast[2]] });

  // ---------------------------------------------------------------- weathering
  // damp and dirt splashed up the foot of every wall, soot over the furnace mouth, the stacks black at the top,
  // rust run down from the bay's ironwork
  const band = (F, a0, a1, z, h = 0.4) => { for (let a = a0; a < a1 - 0.01; a += 0.6) { const w = Math.min(0.6, a1 - a); decal(F, 2, [a + w / 2, 0.17 + h / 2, z], w, h); decal(F, 2, [a + w / 2, 0.09, z + 0.031], w, 0.18); } };
  band(F1, X0 + 0.02, DL - 0.02, d / 2 + 0.003); band(F1, DR + 0.02, X1 - 0.02, d / 2 + 0.003);
  for (const a of [X0 + 0.06, X1 - 0.06, -1.22, 0.02]) decal(F1, 2, [a, 0.25, d / 2 + 0.053], 0.13, 0.5);
  decal(F1, 0, [HX, 1.4, d / 2 + 0.003], 1.0, 0.5);
  decal(F1, 0, [HX, 1.33, d / 2 + 0.06], 0.32, 0.3);
  band(F2, Z0 + d, Z1 - d, d / 2 + 0.003); band(F3, -X1 + 0.02, -X0 - 0.02, d / 2 + 0.003);
  band(E, -BZ1, -BZ0, d / 2 + 0.003);
  band(FB, BX0 + 0.02, OX0 - 0.02, d / 2 + 0.003); band(FB, OX1 + 0.02, BX1 - 0.02, d / 2 + 0.003);
  for (let a = -BZ1 + 0.15; a < -BZ0; a += 0.27) decal(E, 1, [a, BY - 0.22, d / 2 + 0.004], 0.12, 0.4);
  for (let k = 0; k < 4; k++) { const ry = k * PI / 2 + PI / 4 * 0; const hw = 0.165; decal(null, 3, [-1.15 + Math.sin(ry) * hw, 3.5, -1.69 + Math.cos(ry) * hw], 0.3, 0.6, 0, ry); }
  for (let k = 0; k < 7; k++) { const ry = k / 7 * TAU; decal(null, 3, [-0.02 + Math.sin(ry) * 0.175, 2.85, -1.66 + Math.cos(ry) * 0.175], 0.1, 0.7, 0, ry); }
  decal(FB, 0, [BC, OH + 0.12, d / 2 + 0.06], 1.0, 0.14);

  // ---------------------------------------------------------------- bake the static parts
  root.add(K.merge(S));
  if (decals.length) { const dm = new THREE.Mesh(K.BGU.mergeGeometries(decals.map((g) => g.index ? g.toNonIndexed() : g)), grimeMat); dm.userData.noAO = true; dm.renderOrder = 1; root.add(dm); }
  const rivGeo = new THREE.SphereGeometry(0.011, 6, 4);
  if (rivB.length) K.scatter(rivGeo, mt.brass, rivB.map((p) => ({ p })), root);
  if (rivD.length) K.scatter(rivGeo, mt.dark, rivD.map((p) => ({ p })), root);

  // ---------------------------------------------------------------- moving parts
  // flywheel: brass rim and spokes, iron hub
  const fly = K.pivot(root, [FX, EYc, 1.02]);
  {
    const brass = [], iron = [];
    brass.push(new THREE.TorusGeometry(0.3, 0.035, 8, 36).scale(1, 1, 1.4));
    for (let i = 0; i < 6; i++) { const g = B(0.03, 0.28, 0.025); g.translate(0, 0.14, 0); g.rotateZ(i / 6 * TAU); brass.push(g); }
    iron.push(cylZ(0.06, 0.08, 14), new THREE.TorusGeometry(0.265, 0.012, 4, 36));
    K.mesh(K.BGU.mergeGeometries(brass.map((g) => g.index ? g.toNonIndexed() : g)), mt.brass, { parent: fly });
    K.mesh(K.BGU.mergeGeometries(iron.map((g) => (g.index ? g.toNonIndexed() : g))), mt.dark, { parent: fly });
  }
  // the crank disc and pin turn with it; the con rod and crosshead follow
  const crank = K.pivot(root, [FX, EYc, 1.16]);
  K.mesh(K.BGU.mergeGeometries([cylZ(0.12, 0.03, 16).toNonIndexed(), cylZ(0.018, 0.08, 8).translate(0.09, 0, 0.04).toNonIndexed()]), mt.cast, { parent: crank });
  const rod = K.pivot(root, [0, EYc, EZ]);
  K.mesh(B(0.3, 0.035, 0.025, 0.008), mt.steel, { parent: rod });
  const head = K.pivot(root, [0, EYc, EZ]);
  K.mesh(K.BGU.mergeGeometries([B(0.07, 0.08, 0.07, 0.01).toNonIndexed(), cylX(0.016, 0.34, 8).translate(-0.19, 0, 0).toNonIndexed()]), mt.brass, { parent: head });
  // the flyball governor on the valve chest
  const gov = K.pivot(root, [-1.72, EYc + 0.18, EZ]);
  {
    const gs = [K.cyl(0.008, 0.008, 0.14, 6).translate(0, 0.07, 0)];
    for (const s of [-1, 1]) { gs.push(B(0.008, 0.1, 0.008).translate(0, -0.05, 0).rotateZ(s * 0.6).translate(0, 0.13, 0)); gs.push(K.ball(0.022, 10, 8).translate(s * Math.sin(0.6) * 0.1, 0.13 - Math.cos(0.6) * 0.1, 0)); }
    K.mesh(K.BGU.mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g))), mt.brass, { parent: gov });
  }
  // two turbine ventilators on the vault's crown
  const vents = [-0.6, 0.25].map((z) => {
    const p = K.pivot(root, [BC, BY + BRY + 0.08, z]), gs = [];
    for (let i = 0; i < 12; i++) { const g = B(0.012, 0.12, 0.05); g.rotateY(0.6); g.translate(0.07, 0.06, 0); g.rotateY(i / 12 * TAU); gs.push(g); }
    gs.push(K.lathe([[0.075, 0], [0.04, 0.02], [0, 0.02]], 14).translate(0, 0.12, 0), K.lathe([[0.0, 0], [0.08, 0], [0.08, 0.01], [0, 0.01]], 14));
    gs.push(K.ball(0.016, 8, 6).translate(0, 0.15, 0));
    K.mesh(K.BGU.mergeGeometries(gs.map((g) => (g.index ? g.toNonIndexed() : g))), mt.steel, { parent: p });
    return p;
  });
  // the flag on a mast at the gable's apex
  const FW = 0.48, FH = 0.3, flagGeo = new THREE.PlaneGeometry(FW, FH, 12, 5);
  flagGeo.translate(FW / 2, 0, 0);
  const flagBase = flagGeo.attributes.position.array.slice();
  const flag = K.mesh(flagGeo, M.cloth(team, { side: THREE.DoubleSide }), { pos: [mast[0] + 0.015, mast[1] + 0.68, mast[2]], parent: root });

  // ---------------------------------------------------------------- light, fire and smoke
  const fireHalo = K.halo(0xff8a3a, 1.6, root, [HX, 0.5, Z1 + 0.25]);
  const bayHalo = K.halo(0xffa858, 1.3, root, [BC, 0.6, BZ1 + 0.05]);
  const weldHalo = K.halo(0x9fd8ff, 0.3, root, [BC + 0.18, 0.66, 0.5]);
  const lampHalos = [lampA, lampB].map((p) => K.halo(0xffc070, 0.6, root, p));
  const fireLight = new THREE.PointLight(0xff8a3a, 0, 3.2, 2); fireLight.position.set(HX, 0.55, Z1 + 0.45); root.add(fireLight);
  const bayLight = new THREE.PointLight(0xffa050, 0, 2.8, 2); bayLight.position.set(BC, 0.95, 0.35); root.add(bayLight);
  const P = (o) => { const p = K.puffs(o); root.add(p.object); return p; };
  const smoke = [
    P({ count: 6, life: 4.2, origin: [-1.15, 4.18, -1.69], vel: [0.12, 0.55, 0.02], spread: 0.1, rise: 0.05, size: [0.35, 1.3], color: 0x3a3634, color2: 0x8e8a86, alpha: 0.75, jitter: 0.08, seed: 3 }),
    P({ count: 5, life: 3.8, origin: [-0.02, 3.42, -1.66], vel: [0.12, 0.5, 0.0], spread: 0.1, rise: 0.05, size: [0.3, 1.1], color: 0x4a4644, color2: 0x9a9690, alpha: 0.65, jitter: 0.06, seed: 5 }),
    P({ count: 4, life: 3.0, origin: [CX, 3.16, CZ], vel: [0.1, 0.5, 0.0], spread: 0.08, size: [0.22, 0.9], color: 0x2a2624, color2: 0x7a7470, alpha: 0.7, jitter: 0.05, seed: 7 }),
  ];
  const sparks = P({ count: 6, life: 0.9, origin: [HX, 0.35, Z1 + 0.15], vel: [0, 0.9, 0.55], spread: 0.45, rise: -1.6, size: [0.07, 0.03], color: 0xffd080, color2: 0xff5a10, alpha: 1, add: true, tex: 'glow', jitter: 0.25, seed: 11 });
  const cupSparks = P({ count: 4, life: 1.1, origin: [CX, 3.1, CZ], vel: [0.05, 0.8, 0.0], spread: 0.25, rise: -0.4, size: [0.06, 0.03], color: 0xffc070, color2: 0xff4a10, alpha: 1, add: true, tex: 'glow', jitter: 0.06, seed: 13 });
  const whistle = P({ count: 4, life: 1.0, origin: [BLX, 1.4, BLZ], vel: [0.05, 0.9, 0.05], spread: 0.15, rise: -0.2, size: [0.08, 0.45], color: 0xffffff, color2: 0xe0e4ea, alpha: 0.8, jitter: 0.01, seed: 17 });

  // ---------------------------------------------------------------- update: a pure function of t and st
  const sm = K.smooth;
  function update(t, st = {}) {
    const act = st.active === undefined ? 1 : K.clamp(st.active), night = K.clamp(st.night || 0);
    glass.userData.set(night);
    // the furnace breathes: slow swell, quick flicker
    const fl = 0.8 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.7 + 1.3) + 0.07 * Math.sin(t * 2.3 + 0.4) + 0.04 * Math.sin(t * 23.1);
    const heat = (0.55 + 0.45 * act) * fl;
    fMat.emissiveIntensity = (1.6 + 1.8 * night) * heat;
    mt.hot.emissiveIntensity = (1.6 + 1.2 * night) * (0.85 + 0.15 * fl);
    fireHalo.material.opacity = (0.3 + 0.6 * night) * heat; fireHalo.scale.setScalar(1.4 + 0.3 * fl);
    bayHalo.material.opacity = (0.2 + 0.5 * night) * (0.6 + 0.4 * act) * (0.9 + 0.1 * Math.sin(t * 5.1));
    fireLight.intensity = (0.6 + 3.4 * night) * heat;
    bayLight.intensity = (0.8 + 2.6 * night) * (0.6 + 0.4 * act) * (0.92 + 0.08 * Math.sin(t * 5.1 + 1));
    // a welder's arc on the walker's hip, in bursts
    const wph = K.fract(t / 2.6), arc = act * (wph < 0.45 ? 1 : 0) * (0.5 + 0.5 * Math.abs(Math.sin(t * 41)) * Math.abs(Math.sin(t * 17.3)));
    weldHalo.material.opacity = arc; weldHalo.scale.setScalar(0.18 + 0.2 * arc);
    for (const h of lampHalos) h.material.opacity = 0.08 + 0.8 * night;
    // the engine: flywheel, crank, rod, crosshead, governor
    const a = -t * 2.4 * act, rc = 0.09, L = 0.3;
    fly.rotation.z = a; crank.rotation.z = a;
    const px = FX + Math.cos(a) * rc, py = EYc + Math.sin(a) * rc, hx = px - Math.sqrt(L * L - (py - EYc) ** 2);
    head.position.x = hx;
    rod.position.set((px + hx) / 2, (py + EYc) / 2, EZ);
    rod.rotation.z = Math.atan2(py - EYc, px - hx);
    gov.rotation.y = -a * 1.7;
    for (const [i, v] of vents.entries()) v.rotation.y = t * (1.2 + 2.4 * act) + i * 1.3;
    // the flag: a travelling wave, stronger toward the free edge
    const pa = flagGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const x = flagBase[i * 3], y = flagBase[i * 3 + 1], k = x / FW;
      pa.setXYZ(i, x - 0.02 * k * k, y - 0.03 * k * k + 0.01 * Math.sin(x * 9 - t * 5), Math.sin(x * 10 - t * 6.5 + y * 3) * 0.05 * k + Math.sin(x * 5 - t * 3.1) * 0.025 * k);
    }
    pa.needsUpdate = true; flagGeo.computeVertexNormals();
    // smoke, sparks, the whistle's bursts
    const wind = [0.18, 0, 0.02];
    for (const s of smoke) s.update(t, { rate: 0.35 + 0.65 * act, drift: wind });
    sparks.update(t, { rate: 0.2 + 0.8 * act });
    cupSparks.update(t, { rate: act * (0.3 + 0.7 * night) });
    const ph = K.fract(t / 5.5), env = act > 0.05 ? sm(ph / 0.03) * (1 - sm((ph - 0.16) / 0.05)) : 0;
    whistle.update(t, { rate: env, drift: wind });
  }
  update(0, { active: 1, night: 0 });
  return { root, update };
}
