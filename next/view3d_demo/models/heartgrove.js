// The Heart Grove: the Verdant Court's seat. A great tree on flaring buttress roots, its bole twisted from fused
// stems, with the Wardens' hall grown into it: a pointed hollow for a great door (the owner's painted leaves swung
// open on a warm-lit hall), a gallery of living wood round the trunk on root brackets, two leaf-thatched chambers in
// the roots, a stair winding up to a platform in the fork, and above it a layered crown of separate leaf masses with
// the owner's blossoms, banners and glowing seed-pods. Fey light everywhere: lanterns, a heart-light pulsing in a
// hollow of the trunk, glowing mushrooms on the roots, a lit spring, fireflies.
//
// The crown is real wood: boughs out of the fork, branches towards each leaf mass's shell, twigs off those, and the
// kit's see-through leaf cards (K.foliage, swaying by itself) where the twigs end, with the owner's blossom as crossed
// flower cards over them. Draw calls stay low by baking all static parts per material, instancing repeated things
// (roof leaves, mushrooms, flowers, wisteria), waving every banner in one shared geometry, and drawing all halos,
// fairy lights and fireflies as one point cloud with its own small shader.
export const meta = { id: 'heartgrove', name: 'Heart Grove', kind: 'building', faction: 'court' };

export function build(K, { team }) {
  const T = K.THREE, M = K.M, P = K.PAL, TAU = Math.PI * 2;
  const root = new T.Group(), stat = new T.Group();
  const R = K.rng(7);
  const teamC = new T.Color(team), teamHex = '#' + teamC.getHexString();
  const tint = (hex, k, to = 0xffffff) => new T.Color(hex).lerp(new T.Color(to), k).getHex();

  // ---------------------------------------------------------------- materials
  const barkM = M.bark({ color: 0x8c6a4a });
  const rootM = M.bark({ color: 0x8c6a4a });
  const woodM = M.wood({ color: 0x8a6440 });
  const twigM = M.bark({ color: 0x6e5034, bump: 2 });
  const stoneM = M.stone({ color: 0xa09684 });
  const mossM = M.moss();
  const thatchM = M.slate({ color: 0x9aa84a });
  const goldM = M.brass({ color: 0xd8b050 });
  const darkM = M.soot({ color: 0x1a0e08 });
  const fungM = M.bone({ color: 0xa87a4c });
  const vineM = M.leaf({ color: 0x55703a });
  const menM = M.stone({ color: 0xa09684 });
  const ironM = M.darkIron();
  const panelM = new T.MeshStandardMaterial({ color: tint(team, 0.12), roughness: 0.55, metalness: 0.05, bumpMap: K.tex('plankB', 1, 1), bumpScale: 1.5 });
  const shingleM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: T.DoubleSide, map: K.tex('mottle', 1, 1), bumpMap: K.tex('rough', 1, 1), bumpScale: 2 });
  const doorM = new T.MeshStandardMaterial({ color: team, roughness: 0.6, metalness: 0.05, bumpMap: K.tex('plankB', 1, 1), bumpScale: 2 });
  const hallM = K.lampMat(0xffc070, 0.7, 3.0);            // the hall seen through the door and the windows
  const winM = K.lampMat(0xffcf7a, 0.35, 3.4);
  const runeM = K.lampMat(0x7dffd8, 0.5, 2.6);           // carved runes and the mushrooms' fey light
  const podM = new T.MeshStandardMaterial({ color: tint(team, 0.25), roughness: 0.45, emissive: tint(team, 0.35), emissiveIntensity: 0.4 });
  const heartM = new T.MeshStandardMaterial({ color: 0x302010, roughness: 0.3, emissive: 0xffd27a, emissiveIntensity: 1 });
  const waterM = new T.MeshStandardMaterial({ color: 0x1a4a6a, roughness: 0.08, metalness: 0.1, emissive: 0x5ad0f0, emissiveIntensity: 0.3 });
  const leafVC = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, flatShading: true, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 2, 2), bumpScale: 1.5 });

  // banner and awning cloth: painted canvases in the owner's colour, with alpha for the swallowtails and scallops
  function canvasTex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const dark = '#' + new T.Color(team).multiplyScalar(0.55).getHexString();
  const bannerTex = canvasTex(128, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h); c.lineTo(w / 2, h * 0.84); c.lineTo(0, h); c.closePath();
    c.fillStyle = teamHex; c.fill();
    c.save(); c.clip();
    c.strokeStyle = '#e2bf5c'; c.lineWidth = 7; c.beginPath(); c.moveTo(9, 0); c.lineTo(9, h); c.moveTo(w - 9, 0); c.lineTo(w - 9, h); c.stroke();
    c.lineWidth = 3; c.beginPath(); c.moveTo(0, h - 6); c.lineTo(w / 2, h * 0.84 - 6); c.lineTo(w, h - 6); c.stroke();
    c.fillStyle = dark; c.fillRect(0, 0, w, 34); c.fillStyle = '#e2bf5c'; c.fillRect(0, 34, w, 5);
    // the Court's sigil: a tree in a ring, roots below, a leaf at either side
    const cx = w / 2, cy = 150;
    c.strokeStyle = '#f2e6c8'; c.fillStyle = '#f2e6c8'; c.lineWidth = 6;
    c.beginPath(); c.arc(cx, cy, 44, 0, TAU); c.stroke();
    c.lineWidth = 7; c.beginPath(); c.moveTo(cx, cy + 40); c.lineTo(cx, cy - 6); c.stroke();
    for (const [dx, dy, r] of [[0, -16, 20], [-18, -2, 14], [18, -2, 14]]) { c.beginPath(); c.arc(cx + dx, cy + dy, r, 0, TAU); c.fill(); }
    c.lineWidth = 4; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx, cy + 28); c.quadraticCurveTo(cx + s * 10, cy + 40, cx + s * 26, cy + 36); c.stroke(); }
    for (let i = 0; i < 4; i++) { const y = 240 + i * 46; c.beginPath(); c.moveTo(cx, y - 14); c.quadraticCurveTo(cx + 13, y, cx, y + 14); c.quadraticCurveTo(cx - 13, y, cx, y - 14); c.fill(); }
    c.restore();
  });
  const awnTex = canvasTex(256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#eadcb8' : teamHex; c.fillRect(i * w / 8, 0, w / 8, h * 0.8); }
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#eadcb8' : teamHex; c.beginPath(); c.arc((i + 0.5) * w / 8, h * 0.8, w / 16, 0, Math.PI); c.fill(); }
    c.fillStyle = '#e2bf5c'; c.fillRect(0, h * 0.74, w, 5);
  });
  const clothM = new T.MeshStandardMaterial({ map: bannerTex, roughness: 0.9, side: T.DoubleSide, alphaTest: 0.5 });
  awnTex.wrapS = T.RepeatWrapping;
  // the hall seen through the great door: lamplight on a stair winding up inside the trunk, the owner's rug
  const hallTex = canvasTex(256, 460, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.55, h * 0.6);
    g.addColorStop(0, '#ffe2a0'); g.addColorStop(0.35, '#e09040'); g.addColorStop(0.75, '#5a2a10'); g.addColorStop(1, '#1e0c04');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {                                   // the stair: treads curling up round the far wall
      const y = h * 0.86 - i * h * 0.085, x = w * (0.5 + 0.32 * Math.sin(i * 0.7 - 0.6)), sw = w * 0.26;
      c.fillStyle = 'rgba(40,18,6,0.85)'; c.beginPath(); c.ellipse(x, y, sw / 2, 9, Math.sin(i * 0.7) * 0.25, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,214,150,0.6)'; c.fillRect(x - sw * 0.4, y - 9, sw * 0.8, 3);
      c.fillStyle = 'rgba(40,18,6,0.7)'; c.fillRect(x - 3 + sw * 0.4 * Math.sign(Math.cos(i)), y, 5, h * 0.08);
    }
    c.strokeStyle = 'rgba(30,14,4,0.9)'; c.lineWidth = 2; c.beginPath(); c.moveTo(w * 0.3, 0); c.lineTo(w * 0.3, h * 0.27); c.stroke();
    const lg = c.createRadialGradient(w * 0.3, h * 0.3, 1, w * 0.3, h * 0.3, 34); lg.addColorStop(0, '#fffbe8'); lg.addColorStop(0.3, 'rgba(255,220,140,0.9)'); lg.addColorStop(1, 'rgba(255,180,90,0)');
    c.fillStyle = lg; c.fillRect(w * 0.3 - 40, h * 0.3 - 40, 80, 80);
    c.fillStyle = '#' + new T.Color(team).multiplyScalar(0.8).getHexString(); c.beginPath(); c.moveTo(w * 0.2, h); c.lineTo(w * 0.32, h * 0.9); c.lineTo(w * 0.68, h * 0.9); c.lineTo(w * 0.8, h); c.fill();
    c.strokeStyle = '#e2bf5c'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.27, h * 0.97); c.lineTo(w * 0.35, h * 0.92); c.lineTo(w * 0.65, h * 0.92); c.lineTo(w * 0.73, h * 0.97); c.stroke();
  });
  hallTex.repeat.set(1 / 0.64, 1 / 1.15); hallTex.offset.set(0.5, 0);
  const doorHallM = new T.MeshStandardMaterial({ color: 0x000000, roughness: 0.9, emissive: 0xffffff, emissiveMap: hallTex, emissiveIntensity: 1 });
  const awnM = new T.MeshStandardMaterial({ map: awnTex, roughness: 0.9, side: T.DoubleSide, alphaTest: 0.5 });

  const add = (geo, mat, o = {}) => K.mesh(geo, mat, { parent: stat, ...o });
  // a tube with as many segments as its length and thickness need (thin twigs and cords stay cheap)
  const tb = (pts, r, o = {}) => {
    let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    if (o.closed) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1], pts[0][2] - pts[pts.length - 1][2]);
    return K.tube(pts, r, { closed: o.closed, seg: Math.max(3, Math.min(48, Math.ceil(L / (o.step || 0.06)))), radial: r < 0.012 ? 3 : r < 0.025 ? 4 : r < 0.045 ? 5 : 7 });
  };

  // many copies of one shape with full rotations (any Euler order) and their own colours, in one draw call
  function inst(geo, mat, items) {
    const im = new T.InstancedMesh(geo, mat, items.length), o = new T.Object3D();
    items.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(...(it.r || [0, 0, 0]), it.o || 'XYZ'); const sc = it.s === undefined ? 1 : it.s; Array.isArray(sc) ? o.scale.set(...sc) : o.scale.setScalar(sc); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (it.c !== undefined) im.setColorAt(i, new T.Color(it.c)); });
    im.castShadow = im.receiveShadow = true; stat.add(im); return im;
  }
  // a smooth lumpy solid (stones, moss cushions, burls): a noise-dented sphere with soft normals
  const n3 = (seed) => { const Rn = K.rng(seed), w = []; for (let i = 0; i < 5; i++) w.push([(Rn() - 0.5) * 6, (Rn() - 0.5) * 6, (Rn() - 0.5) * 6, Rn() * TAU, 0.5 / (1 + i * 0.6)]); return (x, y, z) => w.reduce((v, [a, b, c, ph, amp]) => v + Math.sin(a * x + b * y + c * z + ph) * amp, 0); };
  function lump(c, r, detail, seed, bump = 0.25, flatBottom = 0) {
    let g = new T.IcosahedronGeometry(1, detail); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = K.BGU.mergeVertices(g);
    const nz = n3(seed), p = g.attributes.position, uv = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = 1 + bump * nz(x * 1.7, y * 1.7, z * 1.7);
      let yy = y * d; if (flatBottom && yy < -flatBottom) yy = -flatBottom + (yy + flatBottom) * 0.2;
      p.setXYZ(i, c[0] + x * d * r[0], c[1] + yy * r[1], c[2] + z * d * r[2]); uv.push(Math.atan2(z, x) / TAU * 2 + 0.5, y + 0.5);
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    return g;
  }

  // ---------------------------------------------------------------- the trunk
  // The bole's axis wanders a little; its radius at height y and angle a (0 = the front, +z; pi/2 = +x) is a smooth
  // profile plus twisting flutes (the stems it grew from), buttress fins down to the ground, knots and hollows, and the
  // pointed hollow of the great door cut into its front.
  const axis = (y) => [0.05 * Math.sin(y * 1.3), -0.28 + 0.05 * Math.sin(y * 0.9 + 1)];
  const PROF = [[-0.1, 1.08], [0, 1.06], [0.25, 0.92], [0.6, 0.8], [1.0, 0.74], [1.6, 0.69], [2.1, 0.68], [2.5, 0.74], [2.75, 0.66], [2.9, 0.42], [2.98, 0.02]];
  const prof = (y) => {
    if (y <= PROF[0][0]) return PROF[0][1];
    for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][0]) { const [y0, r0] = PROF[i - 1], [y1, r1] = PROF[i], k = (y - y0) / (y1 - y0); return K.lerp(r0, r1, (1 - Math.cos(k * Math.PI)) / 2); }
    return 0.02;
  };
  const wrap = (d) => { d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI; return d; };
  const BUT = [[0.8, 0.4, 0.9], [-0.82, 0.42, 0.95], [1.4, 0.5, 1.15], [-1.45, 0.48, 1.05], [2.05, 0.46, 1.0], [-2.1, 0.5, 1.1], [2.7, 0.4, 0.9], [-2.75, 0.42, 0.95]];
  const KNOT = [[1.05, 1.0, 0.08, 0.12], [-1.0, 2.05, 0.07, 0.1], [2.4, 1.6, 0.09, 0.14], [-2.3, 0.85, 0.08, 0.12], [0.85, 2.25, 0.07, 0.1], [3.1, 2.0, 0.08, 0.12], [-1.7, 1.55, 0.06, 0.09], [-1.55, 2.3, -0.16, 0.08], [2.75, 1.15, -0.14, 0.07]];
  const DOOR = { w: 0.32, sh: 0.62, top: 1.12, plane: 0.5 };
  const archY = (s) => DOOR.sh + (DOOR.top - DOOR.sh) * Math.pow(Math.max(0, 1 - Math.abs(s) / DOOR.w), 0.55);
  const HOLLOW = { a: 0, y: 2.0, rx: 0.15, ry: 0.21 };
  function trunkR(a, y, o = {}) {
    const rb = prof(y), tw = a + y * 0.5, top = 1 - K.smooth((y - 2.6) / 0.4);
    let r = rb;
    r += (0.075 * Math.pow(0.5 + 0.5 * Math.cos(6 * tw + 0.7), 3) + 0.035 * Math.pow(0.5 + 0.5 * Math.cos(11 * tw + 2), 4) + 0.02 * Math.pow(0.5 + 0.5 * Math.cos(19 * tw + 4 + Math.sin(y * 7) * 0.6), 2) - 0.03) * top;
    for (const [b, amp, h] of BUT) {
      if (y > h) continue;
      const s = wrap(a - b - y * 0.12) * rb, w = 0.09 + 0.1 * (y / h);
      r += amp * Math.pow(1 - y / h, 2.2) * Math.exp(-(s / w) * (s / w));
    }
    for (const [b, ky, amp, w] of KNOT) { const s = wrap(a - b) * rb, d = (s * s + (y - ky) * (y - ky)) / (w * w); r += amp * Math.exp(-d); }
    if (!o.noDoor) {
      const s = wrap(a) * rb;
      const inDoor = K.smooth((DOOR.w - Math.abs(s)) / 0.03) * K.smooth((archY(s) - y) / 0.03);
      // (the back of the hollow is flat, so the lit hall behind the door can be one panel)
      if (inDoor > 0) r = K.lerp(r, DOOR.plane / Math.max(0.3, Math.cos(a)), inDoor);
      // the hollow of the heart-light, with a swollen lip round it
      const hs = s / HOLLOW.rx, hy = (y - HOLLOW.y) / HOLLOW.ry, hd = Math.sqrt(hs * hs + hy * hy);
      r += 0.05 * Math.exp(-((hd - 1.1) * (hd - 1.1)) * 12) - 0.2 * K.smooth((1 - hd) / 0.12);
    }
    return r;
  }
  const GYs = 1.27;   // (the bark map is not seamless up its length: its seams fall behind the gallery and above the fork)
  const onT = (a, y, d = 0, o) => { const r = trunkR(a, y, o) + d, [x, z] = axis(y); return [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; };
  {
    const NU = 128, ys = [];
    for (let i = 0; i <= 52; i++) ys.push(-0.1 + 3.1 * Math.pow(i / 52, 1.15));
    const pos = [], uv = [], idx = [];
    ys.forEach((y, j) => { for (let i = 0; i <= NU; i++) { const a = i / NU * TAU - Math.PI, p = onT(a, y); pos.push(...p); uv.push(i / NU * 4, (y - GYs) * 0.55); } });
    const W = NU + 1;
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < NU; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    add(g, barkM);
  }

  // burls swelling out of the bole, moss cushions on its shaded side, the dark insides of the knot-holes
  for (const [a, y, r] of [[-1.0, 1.05, 0.13], [2.2, 0.85, 0.16], [1.75, 2.1, 0.12], [-2.05, 2.25, 0.14], [3.05, 1.75, 0.12]]) add(lump([0, 0, 0], [r, r * 1.25, r * 0.6], 2, Math.round(a * 100 + y * 10), 0.3), barkM, { pos: onT(a, y, -r * 0.25, { noDoor: true }), rot: [0, a, 0] });
  for (const [a, y, w, h] of [[2.8, 0.45, 0.26, 0.2], [3.05, 1.35, 0.2, 0.3], [-2.6, 0.65, 0.24, 0.18], [2.4, 1.95, 0.18, 0.22], [-2.9, 1.6, 0.2, 0.26], [1.6, 0.3, 0.2, 0.12], [-1.2, 0.35, 0.2, 0.12]]) add(lump([0, 0, 0], [w, h, 0.03], 2, Math.round(a * 50 + y * 20), 0.35), mossM, { pos: onT(a, y, 0.0, { noDoor: true }), rot: [0, a, 0] });
  for (const [a, y] of [[-1.55, 2.3], [2.75, 1.15]]) add(K.ball(0.07, 10, 8), darkM, { pos: onT(a, y, -0.1, { noDoor: true }), scale: [1, 1.3, 0.5], rot: [0, a, 0] });

  // ---------------------------------------------------------------- roots
  // great roots leaving each buttress and crawling out over the footprint, smaller ones between, flat underneath
  const rootLoft = (pts, r0, r1, mat = rootM, flat = 0.5) => add(K.loft(pts.map((p, i) => { const k = i / (pts.length - 1); return { p, rx: K.lerp(r0, r1, k) * (1 + 0.15 * Math.sin(i * 2.3)), ry: K.lerp(r0, r1, k) * 0.8, flat }; }), { seg: 10, vRep: 1.2 }), mat);
  const rootTips = [];
  for (const [b, amp] of BUT) {
    const L = 0.75 + amp * 1.1, out = [], s = Math.sign(b) || 1;
    for (let i = 0; i <= 6; i++) {
      const k = i / 6, a = b + s * 0.25 * k * k, r = 0.75 + L * k, [x0, z0] = axis(0);
      const y = 0.32 * Math.pow(1 - k, 1.6) + 0.03;
      out.push([x0 + Math.sin(a) * r, y, z0 + Math.cos(a) * r]);
    }
    // clamp roots inside the 4 x 4 footprint
    for (const p of out) { p[0] = K.clamp(p[0], -1.92, 1.92); p[2] = K.clamp(p[2], -1.92, 1.92); }
    rootLoft(out, 0.17, 0.035);
    rootTips.push(out[out.length - 1], out[out.length - 3]);
  }
  for (let i = 0; i < 10; i++) {
    const b = -Math.PI + (i + 0.5) / 10 * TAU, s = R() < 0.5 ? -1 : 1;
    if (Math.abs(wrap(b)) < 0.5) continue;
    const L = 0.9 + R() * 0.6, out = [];
    for (let k = 0; k <= 4; k++) { const u = k / 4, a = b + s * 0.3 * u + Math.sin(u * 5 + i) * 0.05, r = 0.85 + L * u, [x0, z0] = axis(0); out.push([K.clamp(x0 + Math.sin(a) * r, -1.9, 1.9), 0.06 * (1 - u) + 0.02, K.clamp(z0 + Math.cos(a) * r, -1.9, 1.9)]); }
    rootLoft(out, 0.075, 0.02, twigM);
    rootTips.push(out[4]);
  }

  // ---------------------------------------------------------------- the forecourt: ground, steps, path, spring, stones
  add(K.lathe([[0, 0.035], [1.2, 0.035], [1.75, 0.02], [1.9, 0]], 48), mossM, { scale: [1, 1, 0.98] });
  const [dx0, dz0] = axis(0), doorZ = dz0 + prof(0.3) - 0.04;
  // worn stone steps rising to the door: rough slabs laid in three curved courses, moss in the joints
  for (const [i, [r, h]] of [[0.62, 0.06], [0.5, 0.12], [0.38, 0.18]].entries()) {
    const n = 3 + (i < 2 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = (k - (n - 1) / 2) * (1.9 / n), p = [dx0 + Math.sin(a) * r * 0.62, h / 2, doorZ - 0.06 + Math.cos(a) * r * 0.5];
      add(lump(p, [0.17, h / 2 + 0.012, 0.12], 2, 40 + i * 7 + k, 0.18, 0.5), stoneM).rotation.set(0, 0, 0);
    }
    add(lump([dx0 + (i - 1) * 0.22, h + 0.005, doorZ + r * 0.42], [0.06, 0.018, 0.04], 1, 60 + i, 0.4), mossM);
  }
  // the threshold slab inside the hollow
  add(lump([dx0, 0.1, doorZ - 0.14], [0.32, 0.11, 0.22], 2, 71, 0.1, 0.6), stoneM);
  // stepping stones down to the edge of the footprint
  const STEP = [[0.02, 1.3], [-0.12, 1.55], [0.06, 1.78]];
  for (const [i, [x, z]] of STEP.entries()) add(lump([x, 0.02, z], [0.17, 0.045, 0.14], 2, 80 + i, 0.2, 0.4), stoneM);
  // a spring in a ring of stones at the front right, lit from below
  const SPR = [0.98, 1.38];
  add(K.cyl(0.27, 0.27, 0.02, 28), waterM, { pos: [SPR[0], 0.07, SPR[1]] });
  for (let i = 0; i < 11; i++) { const a = i / 11 * TAU; add(lump([SPR[0] + Math.cos(a) * 0.31, 0.05, SPR[1] + Math.sin(a) * 0.31], [0.09, 0.06 + 0.03 * K.hash(i, 3), 0.075], 1, 90 + i, 0.3, 0.5), menM); }
  for (let i = 0; i < 5; i++) add(K.cyl(0.004, 0.009, 0.25 + 0.1 * K.hash(i, 5), 4), vineM, { pos: [SPR[0] + 0.3 + 0.03 * i, 0.15, SPR[1] - 0.18 + 0.05 * i], rot: [0.1 * (i - 2), 0, 0.15 * (i - 2)] });
  add(K.cyl(0.05, 0.05, 0.004, 10), vineM, { pos: [SPR[0] - 0.08, 0.082, SPR[1] + 0.05] });
  add(K.ball(0.025, 8, 6), fungM, { pos: [SPR[0] - 0.08, 0.09, SPR[1] + 0.05] });
  // two standing stones at the front left, carved with runes that glow
  const STONES = [[-1.0, 1.5, 0.55, 0.3], [-1.45, 1.05, 0.42, 0.9]];
  for (const [x, z, h, ry] of STONES) {
    const rings = []; for (let i = 0; i <= 5; i++) { const k = i / 5; rings.push({ p: [0, k * h, 0], rx: 0.13 * (1 - k * k * 0.55), ry: 0.08 * (1 - k * k * 0.5), n: 2.6 }); }
    rings[5].rx = 0.04; rings[5].ry = 0.03;
    add(K.loft(rings, { up: [0, 0, 1], seg: 10 }), menM, { pos: [x, 0, z], rot: [0, ry, 0] });
    for (let k = 0; k < 3; k++) add(K.box(0.07, 0.016, 0.012, 0), runeM, { pos: [x + Math.sin(ry) * 0.085, 0.14 + k * 0.1, z + Math.cos(ry) * 0.085], rot: [0, ry, (k % 2 ? 0.6 : -0.6)] });
    add(K.ball(0.06, 8, 6), mossM, { pos: [x, h * 0.8, z], scale: [1.4, 0.5, 1.2] });
  }

  // ---------------------------------------------------------------- the great door
  const rD = prof(0.5), aW = DOOR.w / rD;
  // the hall within: a warm glowing back and the dark shapes of a stair winding up inside it
  {
    const sh = []; for (let i = 0; i <= 20; i++) { const s = -DOOR.w + i / 20 * DOOR.w * 2; sh.push([s * 0.95, archY(s) - 0.02]); }
    sh.push([DOOR.w * 0.95, 0], [-DOOR.w * 0.95, 0]);
    const g = K.extrude(sh.map(([x, y]) => [x, y]), 0.02);
    const [x0, z0] = axis(0.5), x = x0, z = z0 + DOOR.plane + 0.012;
    add(g, doorHallM, { pos: [x, 0, z] });
    add(K.cyl(0.02, 0.02, 0.06, 8), darkM, { pos: [x - 0.08, 0.74, z + 0.04] });
  }
  // braided root-pillars up the sides of the hollow into a pointed arch, gold-studded, a team crystal for keystone
  {
    const path = (sd, off) => { const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, s = sd * (DOOR.w + 0.035) * (u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45), y = u < 0.55 ? u / 0.55 * DOOR.sh : archY(s / (DOOR.w + 0.035) * DOOR.w) + 0.035; const a = s / rD + off * 0.07 * Math.sin(u * 18); pts.push(onT(a, Math.max(0.02, y + off * 0.02 * Math.cos(u * 18)), 0.035 + off * 0.03 * Math.cos(u * 18), { noDoor: true })); } return pts; };
    for (const sd of [-1, 1]) { add(tb(path(sd, 1), 0.045, { seg: 36, radial: 6 }), twigM); add(tb(path(sd, -1), 0.04, { seg: 36, radial: 6 }), rootM); }
    const top = onT(0, DOOR.top + 0.1, 0.06, { noDoor: true });
    add(new T.OctahedronGeometry(0.07, 0), podM, { pos: top, scale: [0.9, 1.6, 0.7] });
    add(tb([onT(-0.12, DOOR.top + 0.02, 0.04, { noDoor: true }), top, onT(0.12, DOOR.top + 0.02, 0.04, { noDoor: true })], 0.018), goldM);
    // runes carved up the frame
    for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const p = onT(sd * (DOOR.w + 0.11) / rD, 0.18 + k * 0.13, 0.012, { noDoor: true }); add(K.box(0.05, 0.014, 0.01, 0), runeM, { pos: p, rot: [0, sd * (DOOR.w + 0.11) / rD, (k % 2 ? 0.7 : -0.7) * sd] }); }
  }
  // the door leaves, painted in the owner's colour, carved with a gilt vine, swung open against the trunk
  const leafShape = []; for (let i = 0; i <= 10; i++) { const x = i / 10 * (DOOR.w - 0.01); leafShape.push([x, archY(DOOR.w - x) - 0.01]); }
  leafShape.reverse(); leafShape.push([0, 0.02], [DOOR.w - 0.01, 0.02]);
  for (const sd of [-1, 1]) {
    // (mirrored by coordinates, not by a negative scale, which would turn the baked faces inside out)
    const mx = (x) => -sd * x, hinge = onT(sd * aW * 1.02, 0, 0.0, { noDoor: true }), leaf = new T.Group();
    leaf.position.set(hinge[0], 0, hinge[2]); leaf.rotation.y = sd * (0.6 + aW);
    K.mesh(K.extrude(leafShape.map(([x, y]) => [mx(x), y]), 0.04, 0.006), doorM, { parent: leaf });
    // a dark wooden frame round it, two raised panels in a lighter coat (a square one and an arched one), the gilt
    // vine carved on the upper panel, iron strap hinges ending in scrolls, nail heads and a ring pull
    K.mesh(tb(leafShape.map(([x, y]) => [mx(x), y, 0.024]), 0.014), twigM, { parent: leaf });
    const W = DOOR.w - 0.01;
    K.mesh(K.extrude([[mx(0.05), 0.07], [mx(W - 0.04), 0.07], [mx(W - 0.04), 0.34], [mx(0.05), 0.34]], 0.014, 0.006), panelM, { pos: [0, 0, 0.026], parent: leaf });
    const up = []; for (let i = 0; i <= 8; i++) { const x = 0.05 + i / 8 * (W - 0.09); up.push([mx(x), Math.max(0.5, archY(DOOR.w - x) - 0.07)]); }
    up.push([mx(W - 0.04), 0.41], [mx(0.05), 0.41]);
    K.mesh(K.extrude(up, 0.014, 0.006), panelM, { pos: [0, 0, 0.026], parent: leaf });
    const vine = []; for (let i = 0; i <= 6; i++) { const k = i / 6; vine.push([mx(W * 0.52 + 0.04 * Math.sin(k * 8)), 0.45 + k * 0.42, 0.042]); }
    K.mesh(tb(vine, 0.007), goldM, { parent: leaf });
    for (let i = 1; i < 6; i += 2) { const [x, y] = vine[i], o = i % 4 === 1 ? 1 : -1; K.mesh(K.ball(0.018, 6, 4), goldM, { pos: [x + mx(o * 0.025), y, 0.042], scale: [1.4, 0.7, 0.4], rot: [0, 0, -sd * o * 0.5], parent: leaf }); }
    for (const y of [0.2, 0.55]) {
      K.mesh(K.box(0.2, 0.026, 0.01, 0.003), ironM, { pos: [mx(0.1), y, 0.03], parent: leaf });
      const sc = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * 4.2, r = 0.026 * (1 - i / 14); sc.push([mx(0.2 + Math.sin(a) * r), y + Math.cos(a) * r - 0.026, 0.03]); }
      K.mesh(tb(sc, 0.005), ironM, { parent: leaf });
      for (let k = 0; k < 4; k++) K.mesh(K.ball(0.007, 5, 3), ironM, { pos: [mx(0.02 + k * 0.05), y, 0.036], parent: leaf });
    }
    K.mesh(K.cyl(0.02, 0.02, 0.008, 8), ironM, { pos: [mx(W - 0.06), 0.36, 0.04], rot: [Math.PI / 2, 0, 0], parent: leaf });
    K.mesh(new T.TorusGeometry(0.03, 0.006, 5, 12), ironM, { pos: [mx(W - 0.06), 0.33, 0.046], parent: leaf });
    stat.add(leaf);
  }

  // ---------------------------------------------------------------- the gallery round the trunk
  const GY = 1.3, gA0 = -1.95, gA1 = 1.95, gAx = axis(GY);
  const gR = (a) => trunkR(a, GY, { noDoor: true }) - 0.08, GW = 0.42;
  const garc = (a, r, y) => [gAx[0] + Math.sin(a) * r, y, gAx[1] + Math.cos(a) * r];
  {
    // the deck: a ring of planks on the trunk, a living-wood rim round its edge
    const NA = 40, pos = [], uv = [], idx = [];
    for (let i = 0; i <= NA; i++) {
      const a = gA0 + (gA1 - gA0) * i / NA, ri = gR(a), ro = 0.68 + GW;
      for (const [r, y, u] of [[ri, GY, 0], [ro, GY, 1], [ro, GY - 0.06, 1.1], [ri, GY - 0.06, 1.3]]) { pos.push(...garc(a, r, y)); uv.push(u, i / NA * 6); }
    }
    for (let i = 0; i < NA; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    add(g, woodM);
    const rim = [], rail = [], rail2 = [];
    for (let i = 0; i <= 24; i++) { const a = gA0 + (gA1 - gA0) * i / 24; rim.push(garc(a, 0.68 + GW + 0.01, GY - 0.03)); rail.push(garc(a, 0.68 + GW - 0.03, GY + 0.24 + 0.015 * Math.sin(i * 2.1))); rail2.push(garc(a, 0.68 + GW - 0.03, GY + 0.12 + 0.02 * Math.sin(i * 1.3 + 1))); }
    add(tb(rim, 0.04, { seg: 60, radial: 6 }), twigM);
    add(tb(rail, 0.022, { seg: 60, radial: 5 }), twigM);
    add(tb(rail2, 0.012, { seg: 60, radial: 4 }), rootM);
    for (let i = 0; i <= 16; i++) { const a = gA0 + (gA1 - gA0) * i / 16, p = garc(a, 0.68 + GW - 0.03, GY + 0.12); add(K.cyl(0.016, 0.02, 0.26, 6), twigM, { pos: p, rot: [0.08 * Math.sin(i * 3), 0, 0.08 * Math.cos(i * 2)] }); if (i % 4 === 0) add(K.ball(0.03, 7, 5), goldM, { pos: [p[0], GY + 0.26, p[2]] }); }
    // root brackets curving up out of the trunk under the deck
    for (const a of [-1.6, -0.95, -0.42, 0.42, 0.95, 1.6]) add(tb([onT(a, GY - 0.55, -0.05, { noDoor: true }), garc(a, gR(a) + 0.12, GY - 0.3), garc(a, 0.68 + GW - 0.05, GY - 0.06)], 0.045, { seg: 16, radial: 7 }), rootM);
  }
  // round windows in the trunk over the gallery, more down at the chambers' level, framed in twisted wood
  const WINS = [[-0.5, 1.72, 0.1], [0.5, 1.72, 0.1], [-1.15, 1.82, 0.08], [1.2, 1.78, 0.08], [-1.25, 0.9, 0.075], [1.3, 0.95, 0.075], [2.6, 1.85, 0.08], [-2.5, 1.75, 0.08]];
  for (const [a, y, r] of WINS) {
    const p = onT(a, y, 0.005, { noDoor: true });
    // a deep frame of living wood: a lip standing out of the bark and a sleeve going in, the lit pane set back in it
    const fr = add(K.lathe([[r + 0.035, -0.03], [r + 0.045, 0.02], [r + 0.025, 0.04], [r, 0.035], [r, -0.07]], 16), twigM, { pos: p }); fr.rotation.set(0, a, 0); fr.rotateX(Math.PI / 2);
    const m = add(K.cyl(r, r, 0.01, 16), winM, { pos: p }); m.rotation.set(0, a, 0); m.rotateX(Math.PI / 2); m.translateY(-0.05);
    for (const k of [0, 1]) { const b = add(K.box(r * 2, 0.012, 0.014, 0), twigM, { pos: p }); b.rotation.set(0, a, k * Math.PI / 2); b.translateZ(-0.035); }
    const sill = add(K.box(r * 2.3, 0.025, 0.07, 0.008), woodM, { pos: p }); sill.rotation.set(0, a, 0); sill.translateY(-r - 0.04); sill.translateZ(0.02);
  }

  // ---------------------------------------------------------------- the heart-light in its hollow
  const heartP = onT(0, HOLLOW.y, -0.09, { noDoor: true });
  add(new T.IcosahedronGeometry(0.08, 0), heartM, { pos: heartP, scale: [0.85, 1.25, 0.85] });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; add(tb([[heartP[0] + Math.cos(a) * 0.14, heartP[1] - 0.17, heartP[2] - 0.05], [heartP[0] + Math.cos(a) * 0.08, heartP[1] - 0.06, heartP[2] + 0.02], [heartP[0] + Math.cos(a) * 0.02, heartP[1], heartP[2]]], 0.012, { seg: 8, radial: 5 }), twigM); }

  // ---------------------------------------------------------------- chambers nestled in the roots
  // Two round chambers of woven wattle on root sills, under leaf-thatch domes whose tips curl over, each with a
  // lit door and window, a team band round the eaves and a crystal finial.
  const HUTS = [[-1.32, 0.62, 0.38, 0.5], [1.34, 0.5, 0.4, -0.55]];
  const shingles = [], SHC = [0x7e8a3a, 0x6a7a30, 0x8f8838, 0x5e7030, 0x9a8240, 0x7a6a34, 0x88903c];
  const leafSh = (() => { const sh = new T.Shape(); sh.moveTo(0, -0.08); sh.quadraticCurveTo(0.055, -0.03, 0.05, 0.02); sh.quadraticCurveTo(0.04, 0.07, 0, 0.075); sh.quadraticCurveTo(-0.04, 0.07, -0.05, 0.02); sh.quadraticCurveTo(-0.055, -0.03, 0, -0.08);
    const g = new T.ShapeGeometry(sh, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -7 * x * x + 0.25 * Math.max(0, -y)); } g.computeVertexNormals(); return g; })();
  for (const [hx, hz, hr, face] of HUTS) {
    const wallH = 0.4;
    add(K.cyl(hr, hr * 1.06, wallH, 28, true), woodM, { pos: [hx, wallH / 2, hz] });
    add(K.cyl(hr * 0.98, hr * 0.98, 0.02, 20), darkM, { pos: [hx, wallH - 0.02, hz] });
    // the wattle: stakes and woven bands
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; add(K.cyl(0.018, 0.022, wallH + 0.04, 5), twigM, { pos: [hx + Math.sin(a) * (hr + 0.012), wallH / 2, hz + Math.cos(a) * (hr + 0.012)] }); }
    for (const y of [0.1, 0.22, 0.33]) { const pts = []; for (let i = 0; i <= 28; i++) { const a = i / 28 * TAU; const rr = hr + 0.02 + 0.012 * Math.sin(i * Math.PI); pts.push([hx + Math.sin(a) * rr, y + 0.01 * Math.sin(i * 1.7), hz + Math.cos(a) * rr]); } add(tb(pts, 0.014, { seg: 42, radial: 4, closed: true }), rootM); }
    // the roof: rows of big overlapping leaves laid like shingles over a dark thatch dome, curling to a point at
    // the top, woven ribs over it and a band in the owner's colour at the eaves
    const R0 = hr + 0.16, y0 = wallH - 0.04, H = 0.58;
    // (a bell: steep at the eaves, swelling, then drawn up to the curled point)
    const bell = (v) => [R0 * Math.pow(1 - v, 0.85) * (1 + 0.12 * Math.sin(Math.PI * v)), y0 + H * (v + 0.15 * Math.sin(Math.PI * v) * (1 - v))];
    const dome = (v, off = 0) => { const [r, y] = bell(v), [r2, y2] = bell(Math.min(1, v + 0.01)), [r1, y1] = bell(Math.max(0, v - 0.01)), phi = Math.atan2(y2 - y1, r1 - r2); return { r: r + Math.sin(phi) * off, y: y + Math.cos(phi) * off, phi }; };
    const under = []; for (let i = 0; i <= 8; i++) { const d = dome(i / 8, -0.015); under.push([Math.max(0.001, d.r), d.y]); }
    add(K.lathe(under, 20), thatchM, { pos: [hx, 0, hz] });
    for (let j = 0; j < 10; j++) {
      const v = j * 0.088, d = dome(v + 0.045, 0.008 + j * 0.002), n = Math.max(6, Math.round(TAU * d.r / 0.07));
      for (let i = 0; i < n; i++) {
        const a = (i + (j % 2) * 0.5) / n * TAU + K.hash(i, j) * 0.1;
        shingles.push({ p: [hx + Math.sin(a) * d.r, d.y, hz + Math.cos(a) * d.r], r: [d.phi - Math.PI / 2 - 0.1 - K.hash(i, j + 5) * 0.15, a, (K.hash(i, j + 3) - 0.5) * 0.6], o: 'YXZ', s: (0.95 + K.hash(i, j + 7) * 0.4) * (1 - v * 0.35), c: SHC[Math.floor(K.hash(i * 7, j) * SHC.length)] });
      }
    }
    const tip = []; for (let i = 0; i <= 6; i++) { const k = i / 6; tip.push({ p: [hx + 0.14 * k * k, y0 + H - 0.1 + 0.22 * k - 0.12 * k * k * k, hz - 0.02 * k], r: 0.06 * (1 - k * 0.85) }); }
    add(K.loft(tip, { up: [0, 0, 1], seg: 8 }), thatchM);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3, pts = []; for (let k = 0; k <= 6; k++) { const d = dome(k / 7, 0.045); pts.push([hx + Math.sin(a) * d.r, d.y, hz + Math.cos(a) * d.r]); } add(tb(pts, 0.012), twigM); }
    const band = []; for (let i = 0; i <= 32; i++) { const a = i / 32 * TAU; band.push([hx + Math.sin(a) * (R0 + 0.005), y0 + 0.05 + 0.012 * Math.sin(i * 4), hz + Math.cos(a) * (R0 + 0.005)]); }
    add(tb(band, 0.022, { closed: true }), doorM);
    add(tb(band, 0.025, { seg: 48, radial: 5, closed: true }), doorM);
    add(new T.OctahedronGeometry(0.045, 0), podM, { pos: [hx + 0.13, wallH + 0.62, hz - 0.02], scale: [0.8, 1.5, 0.8] });
    // the lit door facing out, with a little team awning, and a round window
    const fa = Math.atan2(hx * 0.3, 1) + (hx < 0 ? 0.15 : -0.15);
    const dp = [hx + Math.sin(fa) * (hr + 0.005), 0, hz + Math.cos(fa) * (hr + 0.005)];
    const dsh = []; for (let i = 0; i <= 10; i++) { const u = i / 10 * Math.PI; dsh.push([Math.cos(u) * 0.09, 0.2 + Math.sin(u) * 0.08]); } dsh.push([-0.09, 0.0], [0.09, 0.0]);
    const dm = add(K.extrude(dsh, 0.02), hallM, { pos: dp }); dm.rotation.y = fa;
    const df = add(tb(dsh.slice(0, 11).map(([x, y]) => [x, y, 0]).concat([[-0.09, 0, 0]]).reverse().concat([]), 0.016, { seg: 30, radial: 5 }), twigM, { pos: dp }); df.rotation.y = fa; df.translateZ(0.012);
    const aw = add(new T.CylinderGeometry(0.16, 0.16, 0.22, 10, 1, true, -0.85, 1.7), awnM, { pos: [dp[0], 0.35, dp[2]] }); aw.rotation.set(0, fa, 0); aw.rotateX(1.05); aw.translateY(0.02);
    for (const sa of [0.9, -0.9]) { const wa = fa + sa, wp = [hx + Math.sin(wa) * (hr + 0.02), 0.25, hz + Math.cos(wa) * (hr + 0.02)]; const w = add(K.cyl(0.05, 0.05, 0.02, 12), winM, { pos: wp }); w.rotation.set(0, wa, 0); w.rotateX(Math.PI / 2); const f = add(new T.TorusGeometry(0.058, 0.012, 5, 14), twigM, { pos: wp }); f.rotation.y = wa; }
    add(K.cyl(hr + 0.1, hr + 0.14, 0.06, 20), stoneM, { pos: [hx, 0.03, hz] });
  }
  // a root arching from the trunk over to each chamber, the right one a gateway over the path
  for (const [hx, hz] of HUTS) {
    const s = Math.sign(hx), from = onT(s * 1.0, 0.95, -0.05, { noDoor: true });
    add(tb([from, [from[0] + s * 0.25, 1.05, from[2] + 0.12], [hx - s * 0.18, 0.85, hz - 0.12], [hx - s * 0.05, 0.75, hz - 0.08]], 0.06, { seg: 24, radial: 8 }), rootM);
  }

  // ---------------------------------------------------------------- the stairs and the platform in the fork
  // a stair from the ground at the right rear up to the gallery, and on from the gallery's left end round the back
  // of the trunk to a deck in the fork
  const stairs = (a0, a1, y0, y1, n) => {
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, a = K.lerp(a0, a1, k), y = K.lerp(y0, y1, k), r = trunkR(a, y, { noDoor: true }), [x, z] = axis(y);
      const p = [x + Math.sin(a) * (r + 0.12), y, z + Math.cos(a) * (r + 0.12)];
      const m = add(K.box(0.28, 0.04, 0.13, 0), woodM, { pos: p }); m.rotation.y = a;
      const b = onT(a, y - 0.2, -0.04, { noDoor: true });
      add(tb([b, [K.lerp(b[0], p[0], 0.6), y - 0.07, K.lerp(b[2], p[2], 0.6)], [p[0], y - 0.03, p[2]]], 0.022, { seg: 6, radial: 4 }), rootM);
    }
  };
  stairs(2.95, 2.05, 0.06, GY - 0.04, 11);
  stairs(-2.05, -3.1, GY + 0.06, 2.4, 9);
  const PY = 2.45, pAx = axis(PY), pA0 = 1.25, pA1 = TAU - 1.25;
  const parc = (a, r, y) => [pAx[0] + Math.sin(a) * r, y, pAx[1] + Math.cos(a) * r];
  {
    // the high deck: round the back and sides of the trunk, open at the front so the heart-light shows
    const NA = 30, pos = [], uv = [], idx = [];
    const pr = (a) => trunkR(a, PY, { noDoor: true }) - 0.1, po = 1.08;
    for (let i = 0; i <= NA; i++) { const a = K.lerp(pA0, pA1, i / NA); for (const [r, y, u] of [[pr(a), PY, 0], [po, PY, 1], [po, PY - 0.06, 1.1], [pr(a), PY - 0.06, 1.3]]) { pos.push(...parc(a, r, y)); uv.push(u, i / NA * 6); } }
    for (let i = 0; i < NA; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 1, c = a + 4, d = c + 1; idx.push(a, b, c, b, d, c); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    add(g, woodM);
    const rim = [], rail = [];
    for (let i = 0; i <= 18; i++) { const a = K.lerp(pA0, pA1, i / 18); rim.push(parc(a, po + 0.01, PY - 0.03)); rail.push(parc(a, po - 0.03, PY + 0.22 + 0.015 * Math.sin(i * 2.7))); }
    add(tb(rim, 0.038, { seg: 54, radial: 6 }), twigM);
    add(tb(rail, 0.02, { seg: 54, radial: 5 }), twigM);
    for (let i = 0; i <= 12; i++) { const a = K.lerp(pA0, pA1, i / 12), p = parc(a, po - 0.03, PY + 0.11); add(K.cyl(0.014, 0.018, 0.23, 5), twigM, { pos: p }); }
    for (let i = 0; i < 4; i++) { const a = K.lerp(pA0 + 0.4, pA1 - 0.4, i / 3); add(tb([onT(a, PY - 0.6, -0.05, { noDoor: true }), parc(a, pr(a) + 0.15, PY - 0.3), parc(a, po - 0.05, PY - 0.06)], 0.04, { seg: 10, radial: 5 }), rootM); }
  }
  inst(leafSh, shingleM, shingles);
  // striped awnings over the gallery's two sides, on crooked poles from the rail
  for (const sd of [-1, 1]) {
    // cloth stretched from the trunk to two poles, sagging between them and down its middle, a scalloped valance
    const a0 = sd > 0 ? 0.8 : -1.46, a1 = a0 + 0.66, NU = 10, NV = 5, pos = [], uv = [], idx = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = i / NU, a = K.lerp(a0, a1, u), sag = Math.sin(Math.PI * u);
      let r, y; const v = Math.min(1, j / (NV - 1));
      if (j < NV) { r = K.lerp(trunkR(a, GY + 0.62, { noDoor: true }) - 0.03, 1.14, v); y = K.lerp(GY + 0.64, GY + 0.4, v) - 0.06 * sag * Math.sin(Math.PI * v * 0.85) - 0.02 * sag * v; }
      else { r = 1.15; y = GY + 0.4 - 0.02 * sag - 0.1; }
      pos.push(gAx[0] + Math.sin(a) * r, y, gAx[1] + Math.cos(a) * r); uv.push(u * 2, j < NV ? 1 - v * 0.75 : 0);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    add(g, awnM);
    add(tb([0, 0.25, 0.5, 0.75, 1].map((u) => { const a = K.lerp(a0, a1, u); return [gAx[0] + Math.sin(a) * 1.14, GY + 0.4 - 0.02 * Math.sin(Math.PI * u) + 0.005, gAx[1] + Math.cos(a) * 1.14]; }), 0.008), goldM);
    for (const a of [a0 + 0.02, a1 - 0.02]) add(tb([garc(a, 1.07, GY), garc(a, 1.1, GY + 0.22), garc(a, 1.14, GY + 0.42)], 0.016), twigM);
  }

  // ---------------------------------------------------------------- the crown: boughs, branches, twigs and leaves
  // The trunk divides at the fork into great boughs, one under each mass of the crown; each bough sends out branches
  // towards the mass's outer shell, each branch splits into twigs, and the leaf clusters sit where the twigs end, so
  // the foliage hangs on real wood with gaps between the masses for the hall, the lanterns and the boughs to show.
  const MASS = [
    // centre, radii (the shell the twigs reach for), branches
    { c: [0.0, 3.95, -0.95], r: [1.35, 0.75, 0.85], nb: 7 },
    { c: [-0.2, 4.45, -0.35], r: [0.85, 0.5, 0.7], nb: 7 },
    { c: [-1.3, 3.5, -0.35], r: [0.85, 0.58, 0.85], nb: 6 },
    { c: [-1.6, 2.85, 0.55], r: [0.55, 0.38, 0.55], nb: 4 },
    { c: [1.35, 3.6, -0.25], r: [0.85, 0.6, 0.85], nb: 6 },
    { c: [1.62, 2.95, 0.6], r: [0.55, 0.38, 0.55], nb: 4 },
    { c: [0.35, 3.68, 0.55], r: [0.8, 0.5, 0.6], nb: 5 },
  ];
  const fork = [axis(2.75)[0], 2.75, axis(2.75)[1]];
  const V = (p) => new T.Vector3(...p);
  // a tapering limb along a smoothed path, with a slight twist and swellings at intervals (knots)
  function limb(pts, r0, r1, seg = 8, mat = barkM) {
    const curve = new T.CatmullRomCurve3(pts.map(V)), L = curve.getLength(), n = Math.max(3, Math.min(14, Math.ceil(L / 0.12))), rings = [];
    for (let k = 0; k <= n; k++) { const u = k / n; rings.push({ p: curve.getPoint(u).toArray(), r: K.lerp(r0, r1, Math.pow(u, 0.85)) * (1 + 0.1 * Math.max(0, Math.sin(k * 2.7 + r0 * 40))), twist: u * 1.2 }); }
    add(K.loft(rings, { seg, vRep: 1.4 }), mat);
    return curve;
  }
  const RB = K.rng(33), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const crowns = MASS.map(() => []), hangs = [], vineTops = [], fairy = [];
  for (const [mi, m] of MASS.entries()) {
    const [cx, cy, cz] = m.c, [rx, ry, rz] = m.r, big = m.nb > 5;
    // the bough: out of the fork, curving up and out to the mass's heart
    const hd = Math.hypot(cx - fork[0], cz - fork[2]) || 1, s = [fork[0] + (cx - fork[0]) / hd * 0.3, fork[1] - 0.25, fork[2] + (cz - fork[2]) / hd * 0.3];
    const e = [cx * 0.92, cy - ry * 0.25, cz * 0.92 + (cz < 0 ? 0 : 0)], low = cy < 3.1;
    const mid = [K.lerp(s[0], e[0], 0.45), K.lerp(s[1], e[1], 0.5) + (low ? 0.16 : -0.12), K.lerp(s[2], e[2], 0.45)];
    const bough = limb([s, mid, e], big ? 0.32 : 0.24, 0.07, 10);
    for (let b = 0; b < m.nb; b++) {
      // a branch leaves the bough's outer half heading for a point on the shell (mostly up and out)
      const u = 0.35 + 0.65 * (b + 0.5) / m.nb, p0 = bough.getPoint(u).toArray();
      const th = b / m.nb * TAU + RB() * 0.8 + mi, el = -0.25 + RB() * 1.0;
      const d = unit([Math.cos(th) * Math.cos(el), Math.sin(el) + 0.25, Math.sin(th) * Math.cos(el)]);
      const tgt = [cx + d[0] * rx * 0.8, cy + d[1] * ry * 0.9, cz + d[2] * rz * 0.85];
      const q = [K.lerp(p0[0], tgt[0], 0.72), K.lerp(p0[1], tgt[1], 0.72), K.lerp(p0[2], tgt[2], 0.72)];
      const bm = [K.lerp(p0[0], q[0], 0.5) + (RB() - 0.5) * 0.12, K.lerp(p0[1], q[1], 0.5) + 0.06 + (RB() - 0.5) * 0.08, K.lerp(p0[2], q[2], 0.5) + (RB() - 0.5) * 0.12];
      const br = limb([p0, bm, q], 0.085 * (1.1 - u * 0.4), 0.03, 6);
      if (d[1] < 0.15) vineTops.push(br.getPoint(0.8).toArray());
      if (d[1] < 0.3 && cz + d[2] * rz > -0.6) { const hp = br.getPoint(0.55).toArray(); hangs.push([hp[0], hp[1], hp[2], Math.min(hp[1] - 0.3, cy - ry - 0.3)]); }
      // twigs: two or three from the branch's end, one from its middle, each crowned with leaves
      const nt = 3 + (RB() < 0.5 ? 1 : 0);
      for (let k = 0; k < nt; k++) {
        const from = k === 0 ? br.getPoint(0.55).toArray() : q;
        const d2 = unit([d[0] + (RB() - 0.5) * 1.1, d[1] + (RB() - 0.3) * 0.9, d[2] + (RB() - 0.5) * 1.1]), L = 0.22 + RB() * 0.2;
        const end = [from[0] + d2[0] * L, from[1] + d2[1] * L, from[2] + d2[2] * L];
        const tm = [K.lerp(from[0], end[0], 0.5), K.lerp(from[1], end[1], 0.5) + 0.03, K.lerp(from[2], end[2], 0.5)];
        add(K.loft([{ p: from, r: 0.026 }, { p: tm, r: 0.016 }, { p: end, r: 0.006 }], { seg: 4 }), twigM);
        // leaf clusters: on the twig's tip and along it; the owner's blossom on twigs that face the sky
        const bloom = d2[1] > 0.12 && (b * 3 + k + mi) % 2 === 0;
        const nl = 3 + (RB() < 0.5 ? 1 : 0);
        for (let l = 0; l < nl; l++) {
          const w = l === 0 ? 1 : 0.35 + RB() * 0.65;
          const p = [K.lerp(from[0], end[0], w) + (RB() - 0.5) * 0.16, K.lerp(from[1], end[1], w) + (RB() - 0.4) * 0.12, K.lerp(from[2], end[2], w) + (RB() - 0.5) * 0.16];
          crowns[mi].push({ p, s: 0.42 + RB() * 0.3, bloom: bloom && l < 2, autumn: !bloom && mi === 2 && b === 1 });
        }
      }
    }
  }
  // the leaves: one instanced set of leaf-cluster cards per pair of masses (one draw call each)
  const LEAFC = [0x4f8a36, 0x3c7430, 0x6a9c44, 0x88a84a], BLOOMC = [team, tint(team, 0.1), new T.Color(team).multiplyScalar(0.85).getHex()], AUTC = [0xc0742a, 0xd09038];
  {
    const items = [];
    let n = 0;
    const blooms = [];
    crowns.forEach((cr, mi) => cr.forEach((it) => { n++; items.push({ p: it.p, s: it.s, ctr: MASS[mi].c, c: it.autumn ? AUTC[n % 2] : LEAFC[(n * 7 + (it.p[1] > MASS[mi].c[1] ? 1 : 0) * (n % 2) * 2) % 4] }); if (it.bloom) blooms.push({ p: [it.p[0], it.p[1] + 0.1, it.p[2]], s: 0.5 + (n % 5) * 0.03, c: BLOOMC[n % 3] }); if (n % 4 === 0) { const c = MASS[mi].c, d = unit([it.p[0] - c[0], it.p[1] - c[1], it.p[2] - c[2]]); fairy.push([it.p[0] + d[0] * 0.22, it.p[1] + d[1] * 0.22, it.p[2] + d[2] * 0.22]); } }));
    K.foliage(items, { center: [0, 3.6, -0.2], radius: 1.0, color: 0xffffff, seed: 5, parent: root });
    // the owner's blossom: sprays of five-petalled flowers on crossed see-through cards, over the leaves
    const ft = canvasTex(256, 256, (c, w) => {
      c.clearRect(0, 0, w, w); const Rf = K.rng(3);
      for (let i = 0; i < 70; i++) {
        const x = 26 + Rf() * 204, y = 26 + Rf() * 204, r = 13 + Rf() * 11, a0 = Rf() * TAU;
        if (Math.hypot(x - 128, y - 128) > 104 - r) continue;
        for (let k = 0; k < 5; k++) { const a = a0 + k / 5 * TAU; c.fillStyle = k % 2 ? '#f4f4f4' : '#ffffff'; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.55, r * 0.38, a, 0, TAU); c.fill(); }
        c.fillStyle = '#b8b8b8'; c.beginPath(); c.arc(x, y, r * 0.22, 0, TAU); c.fill();
      }
    });
    const fm = new T.MeshStandardMaterial({ map: ft, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.6 });
    const cg = K.BGU.mergeGeometries([new T.PlaneGeometry(1, 1), new T.PlaneGeometry(1, 1).rotateY(Math.PI / 2), new T.PlaneGeometry(1, 1).rotateX(Math.PI / 2)]);
    const bi = K.scatter(cg, fm, blooms.map((b, i) => ({ p: b.p, s: b.s, r: [K.hash(i, 1) * 6, K.hash(i, 2) * 6, K.hash(i, 3) * 6] })), root);
    blooms.forEach((b, i) => bi.setColorAt(i, new T.Color(b.c).multiplyScalar(1.15)));
  }
  // vines and moss curtains hanging from the lower branches, and wisteria racemes among them
  {
    const flo = [], RV = K.rng(61);
    vineTops.forEach((t, i) => {
      if (i % 3 === 2) {
        const len = 0.3 + RV() * 0.25;
        add(K.cyl(0.004, 0.004, len, 3), twigM, { pos: [t[0], t[1] - len / 2, t[2]] });
        for (let k = 0; k < 12; k++) { const u = k / 11, a = k * 2.4, rr = 0.035 * (1 - u * 0.65); flo.push({ p: [t[0] + Math.cos(a) * rr, t[1] - len * u, t[2] + Math.sin(a) * rr], s: 1 - u * 0.5, r: [RV(), RV(), RV()] }); }
      } else {
        const len = 0.35 + RV() * 0.5, pts = []; for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push([t[0] + 0.04 * Math.sin(u * 4 + i), t[1] - len * u, t[2] + 0.04 * Math.cos(u * 3 + i)]); }
        add(tb(pts, 0.01), vineM);
        for (let k = 1; k <= 4; k++) add(lump(pts[k], [0.035, 0.05, 0.035], 0, 800 + i * 5 + k, 0.3), vineM);
      }
    });
    const fl = K.scatter(new T.IcosahedronGeometry(0.022, 0), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), flo, stat);
    const WIS = [0x6a4aa8, 0x8a68c8, 0xa888e0, 0xcab0f4];
    flo.forEach((f, i) => fl.setColorAt(i, new T.Color(WIS[Math.min(3, Math.floor((i % 12) / 3))])));
  }

  // ---------------------------------------------------------------- lanterns, seed-pods, mushrooms, fungus, flowers
  const glowPts = [];   // [x, y, z, size, colour, kind, phase] for the halo cloud
  function lantern(x, y, z, len) {
    add(K.cyl(0.006, 0.006, len, 4), twigM, { pos: [x, y - len / 2, z] });
    const ly = y - len;
    add(K.cyl(0.02, 0.065, 0.05, 8), goldM, { pos: [x, ly - 0.02, z] });
    add(K.lathe([[0.01, -0.13], [0.04, -0.12], [0.055, -0.08], [0.05, -0.03], [0.035, 0]], 10), winM, { pos: [x, ly - 0.04, z] });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; add(K.cyl(0.004, 0.004, 0.12, 3), goldM, { pos: [x + Math.cos(a) * 0.052, ly - 0.105, z + Math.sin(a) * 0.052] }); }
    add(K.cone(0.02, 0.04, 6), goldM, { pos: [x, ly - 0.2, z], rot: [Math.PI, 0, 0] });
    glowPts.push([x, ly - 0.1, z, 0.5, 0xffc870, 1, x * 3]);
  }
  function pod(x, y, z, len, r) {
    add(K.cyl(0.006, 0.006, len, 4), twigM, { pos: [x, y - len / 2, z] });
    add(K.cone(0.035, 0.05, 6), twigM, { pos: [x, y - len - 0.02, z], rot: [Math.PI, 0, 0] });
    add(K.lathe([[0.001, -r * 2.6], [r * 0.6, -r * 2.2], [r, -r * 1.3], [r * 0.85, -r * 0.4], [0.02, 0]], 12), podM, { pos: [x, y - len - 0.02, z] });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; add(tb([[x + Math.cos(a) * 0.02, y - len - 0.02, z + Math.sin(a) * 0.02], [x + Math.cos(a) * r * 1.02, y - len - r * 1.3, z + Math.sin(a) * r * 1.02], [x, y - len - r * 2.6, z]], 0.004, { seg: 10, radial: 3 }), twigM); }
    glowPts.push([x, y - len - r * 1.3, z, 0.55, team, 2, x * 5]);
  }
  hangs.forEach(([x, y, z, low], i) => { if (i % 2 && i > 8) return; const len = Math.max(0.12, y - low + 0.05); i % 3 === 1 ? lantern(x, y, z, len) : pod(x, y, z, len, 0.06); });
  for (const a of [-1.3, -0.3, 0.3, 1.3]) { const p = garc(a, 0.68 + GW - 0.06, GY - 0.06); lantern(p[0], p[1], p[2], 0.12); }
  for (const a of [-0.85, 0.85]) { const p = garc(a, 1.12, GY + 0.62); pod(p[0], p[1], p[2], 0.06, 0.05); }
  // a lantern post at the head of the path
  for (const sd of [-1, 1]) {
    const x = sd * 0.74, z = 1.2;
    add(tb([[x, 0, z], [x + sd * 0.03, 0.5, z], [x - sd * 0.02, 0.95, z + 0.02], [x - sd * 0.16, 1.16, z]], 0.03, { seg: 16, radial: 6 }), twigM);
    add(K.ball(0.06, 7, 5), mossM, { pos: [x, 0.03, z], scale: [1.4, 0.5, 1.4] });
  }
  // glowing mushrooms in clusters on the roots, glowing fungus shelves on the trunk
  const mush = [], fungus = [];
  const RM = K.rng(91);
  for (let c = 0; c < 9; c++) {
    const tip = rootTips[(c * 3 + 1) % rootTips.length], n = 3 + (c % 3);
    for (let i = 0; i < n; i++) { const p = [tip[0] * 0.92 + (RM() - 0.5) * 0.22, 0.03, tip[2] * 0.92 + (RM() - 0.5) * 0.22], s = 0.6 + RM() * 0.8; mush.push({ p: [p[0], 0.06 * s, p[2]], s, r: [(RM() - 0.5) * 0.3, 0, (RM() - 0.5) * 0.3] }); if (i === 0) glowPts.push([p[0], 0.1, p[2], 0.45, 0x7dffd8, 3, c]); }
  }
  {
    const cap = K.lathe([[0.001, 0.05], [0.035, 0.042], [0.055, 0.01], [0.03, 0.004], [0.001, 0.0]], 7);
    const stem = new T.CylinderGeometry(0.012, 0.016, 0.06, 4); stem.translate(0, -0.03, 0);
    K.scatter(cap, runeM, mush, stat);
    K.scatter(stem, fungM, mush, stat);
  }
  for (const [a, y, n] of [[1.7, 0.75, 4], [-2.2, 1.25, 3], [2.5, 2.35, 3], [-0.95, 2.55, 3], [3.0, 0.6, 3]]) for (let i = 0; i < n; i++) {
    const aa = a + (i - n / 2) * 0.09, yy = y + i * 0.07 * (i % 2 ? 1 : -1), p = onT(aa, yy, -0.02, { noDoor: true }), s = 0.8 + 0.4 * K.hash(i, n);
    fungus.push({ p, r: [0, aa, 0], s: [s, s * 0.5, s] });
  }
  {
    const shelf = new T.CylinderGeometry(0.09, 0.1, 0.035, 12, 1, false, -Math.PI / 2, Math.PI); shelf.translate(0, 0, 0.0);
    K.scatter(shelf, fungM, fungus, stat);
  }
  // flowers at the root tips and round the stones: little five-lobed heads in three colours
  {
    const fl = [], cols = [team, 0xfff2c8, tint(team, 0.5), 0xd8c0ff];
    const RF = K.rng(55);
    for (let i = 0; i < 70; i++) { const tip = rootTips[i % rootTips.length], p = [K.clamp(tip[0] + (RF() - 0.5) * 0.4, -1.95, 1.95), 0.04 + RF() * 0.03, K.clamp(tip[2] + (RF() - 0.5) * 0.4, -1.95, 1.95)]; fl.push({ p, s: 0.8 + RF() * 0.6, r: [0, RF() * 6, 0] }); }
    const head = new T.CylinderGeometry(0.035, 0.01, 0.02, 5); const im = K.scatter(head, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), fl, stat);
    fl.forEach((_, i) => im.setColorAt(i, new T.Color(cols[i % 4])));
    const leaves = new T.IcosahedronGeometry(0.06, 0);
    K.scatter(leaves, M.leaf({ color: 0x5a9a3a, flat: true }), fl.map((f, i) => ({ p: [f.p[0] + 0.03, 0.03, f.p[2] - 0.02], s: [1, 0.35, 1], r: [0, i, 0] })), stat);
  }
  // moss over the root crowns and the buttresses' feet
  for (let i = 0; i < 16; i++) { const a = -Math.PI + i / 16 * TAU + 0.1, p = onT(a, 0.12, -0.04, { noDoor: true }); if (Math.abs(wrap(a)) < 0.5) continue; add(lump(p, [0.2, 0.08, 0.2], 1, 700 + i, 0.35), mossM); }

  // ---------------------------------------------------------------- the banners (one waving geometry)
  // Each banner hangs from a rod: [x, y, z] of the top centre, yaw, width, length, sway phase, flutter.
  const BAN = [];
  for (const a of [-1.3, -0.68, 0.68, 1.3]) { const p = garc(a, 0.68 + GW + 0.04, GY - 0.02); BAN.push({ p, yaw: a, w: 0.22, l: 0.75, ph: a * 2, amp: 0.04 }); }
  for (const sd of [-1, 1]) BAN.push({ p: [sd * 0.64, 1.1, 1.2], yaw: 0, w: 0.2, l: 0.66, ph: sd, amp: 0.06 });
  BAN.push({ p: [-1.6, 2.42, 0.66], yaw: 0.3, w: 0.13, l: 0.8, ph: 2, amp: 0.08 }, { p: [1.66, 2.5, 0.76], yaw: -0.3, w: 0.13, l: 0.75, ph: 3, amp: 0.08 });
  for (const a of [1.5, -1.5]) { const p = parc(a, 1.1, PY + 0.2); BAN.push({ p, yaw: a, w: 0.16, l: 0.55, ph: a * 3, amp: 0.05 }); }
  const BU = 3, BV = 12, perB = (BU + 1) * (BV + 1);
  const banGeo = new T.BufferGeometry();
  {
    const uv = [], idx = [];
    BAN.forEach((b, n) => {
      for (let j = 0; j <= BV; j++) for (let i = 0; i <= BU; i++) uv.push(i / BU, 1 - j / BV);
      for (let j = 0; j < BV; j++) for (let i = 0; i < BU; i++) { const a = n * perB + j * (BU + 1) + i, bb = a + 1, c = a + BU + 1, d = c + 1; idx.push(a, c, bb, bb, c, d); }
      // the rod and its gilt finials
      const rod = add(K.cyl(0.012, 0.012, b.w + 0.08, 6), twigM, { pos: b.p }); rod.rotation.set(0, b.yaw, Math.PI / 2);
      for (const s of [-1, 1]) add(K.ball(0.018, 5, 4), goldM, { pos: [b.p[0] + Math.cos(b.yaw) * s * (b.w / 2 + 0.04), b.p[1], b.p[2] - Math.sin(b.yaw) * s * (b.w / 2 + 0.04)] });
    });
    banGeo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(BAN.length * perB * 3), 3));
    banGeo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    banGeo.setIndex(idx);
  }
  const banMesh = K.mesh(banGeo, clothM, { parent: root }); banMesh.frustumCulled = false;
  function waveBanners(t) {
    const p = banGeo.attributes.position;
    BAN.forEach((b, n) => {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      for (let j = 0; j <= BV; j++) {
        const v = j / BV, wv = Math.sin(v * 5.5 - t * 2.4 + b.ph) * b.amp * v + Math.sin(t * 0.9 + b.ph) * 0.03 * v * v + 0.025 * v;
        for (let i = 0; i <= BU; i++) {
          const u = i / BU - 0.5, lx = u * b.w * (1 - 0.1 * v), ly = -v * b.l, lz = wv + Math.sin(u * 3 + t * 3 + b.ph) * 0.008 * v;
          p.setXYZ(n * perB + j * (BU + 1) + i, b.p[0] + c * lx + s * lz, b.p[1] + ly, b.p[2] - s * lx + c * lz);
        }
      }
    });
    p.needsUpdate = true; banGeo.computeVertexNormals(); banGeo.computeBoundingSphere();
  }

  // ---------------------------------------------------------------- fey lights: one cloud of halos and fireflies
  glowPts.push([heartP[0], heartP[1], heartP[2] + 0.08, 1.0, 0xffd27a, 4, 0]);
  glowPts.push([dx0, 0.55, doorZ - 0.1, 1.3, 0xffb860, 5, 0]);
  glowPts.push([SPR[0], 0.15, SPR[1], 0.9, 0x6ae0ff, 6, 0]);
  for (const [a, y] of WINS.slice(0, 6)) { const p = onT(a, y, 0.06, { noDoor: true }); glowPts.push([p[0], p[1], p[2], 0.35, 0xffcf7a, 7, a]); }
  // fairy lights among the leaves
  fairy.forEach((p, i) => glowPts.push([p[0], p[1], p[2], 0.26, i % 3 ? 0xffe0a0 : 0xa0ffc8, 8, i * 1.3]));
  const NF = 36, nG = glowPts.length, NP = nG + NF;
  const ptGeo = new T.BufferGeometry();
  ptGeo.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(NP * 3), 3));
  ptGeo.setAttribute('gcol', new T.Float32BufferAttribute(new Float32Array(NP * 3), 3));
  ptGeo.setAttribute('gsize', new T.Float32BufferAttribute(new Float32Array(NP), 1));
  const ptMat = new T.ShaderMaterial({
    uniforms: { scale: { value: 500 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute vec3 gcol; attribute float gsize; varying vec3 vC; uniform float scale; void main(){ vC = gcol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = gsize * scale / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; if (r > 1.0) discard; float a = exp(-r * r * 6.0) * (1.0 - r) + 0.5 * exp(-r * r * 60.0); gl_FragColor = vec4(vC * a, 1.0); }',
  });
  const pts = new T.Points(ptGeo, ptMat); pts.frustumCulled = false; pts.userData.noAO = true;
  pts.onBeforeRender = (r, s, cam) => { ptMat.uniforms.scale.value = r.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)); };
  root.add(pts);
  const FLY = []; { const RF = K.rng(77); for (let i = 0; i < NF; i++) { const a = RF() * TAU, d = 0.6 + RF() * 1.5; FLY.push([Math.sin(a) * d, 0.3 + RF() * 4.2, Math.cos(a) * d * 0.9 - 0.2, RF() * TAU, 0.3 + RF() * 0.5, RF() < 0.3 ? 0x9dffb0 : RF() < 0.5 ? team : 0xfff0a0]); } }
  const cTmp = new T.Color();
  function lights(t, night, active) {
    const P3 = ptGeo.attributes.position, C3 = ptGeo.attributes.gcol, S1 = ptGeo.attributes.gsize;
    const lum = K.lerp(0.25, 1.6, night);
    glowPts.forEach(([x, y, z, sz, col, kind, ph], i) => {
      let k = lum;
      if (kind === 1) k *= 0.85 + 0.15 * Math.sin(t * 2.2 + ph);
      if (kind === 2) k *= 0.75 + 0.25 * Math.sin(t * 1.6 + ph);
      if (kind === 3) k *= 0.8 + 0.2 * Math.sin(t * 0.8 + ph * 2);
      if (kind === 4) k *= heartPulse(t, active) * 1.2;
      if (kind === 5) k *= 0.9 + 0.25 * active;
      if (kind === 6) k *= 0.9 + 0.1 * Math.sin(t * 2);
      if (kind === 8) k *= (0.35 + 0.9 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.3 + ph), 2)) * night * 1.6;
      P3.setXYZ(i, x, y, z); S1.setX(i, sz); cTmp.set(col).multiplyScalar(k); C3.setXYZ(i, cTmp.r, cTmp.g, cTmp.b);
    });
    FLY.forEach(([x, y, z, ph, sp, col], i) => {
      const j = nG + i, tt = t * sp + ph;
      P3.setXYZ(j, x + Math.sin(tt * 1.3) * 0.25, y + Math.sin(tt * 0.9 + 1) * 0.15, z + Math.cos(tt * 1.1) * 0.25);
      const tw = Math.max(0, Math.sin(t * (1.5 + sp * 2) + ph * 3));
      S1.setX(j, 0.12 + 0.06 * tw); cTmp.set(col).multiplyScalar(K.lerp(0.15, 2.2, night) * (0.2 + tw)); C3.setXYZ(j, cTmp.r, cTmp.g, cTmp.b);
    });
    P3.needsUpdate = C3.needsUpdate = S1.needsUpdate = true;
  }
  const heartPulse = (t, active) => 0.75 + 0.25 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.3 + active * 0.9)), 2);

  // ---------------------------------------------------------------- bake
  const baked = K.merge(stat);
  root.add(baked);

  return {
    root,
    update(t, st) {
      const night = K.clamp(st.night || 0), active = st.active === undefined ? 0 : st.active;
      hallM.userData.set(night * (0.85 + 0.15 * active)); doorHallM.emissiveIntensity = K.lerp(0.9, 2.4, night) * (0.92 + 0.08 * active + 0.03 * Math.sin(t * 7) * Math.sin(t * 3.1)); winM.userData.set(night); runeM.userData.set(night);
      podM.emissiveIntensity = K.lerp(0.35, 2.4, night) * (0.85 + 0.15 * Math.sin(t * 1.6));
      heartM.emissiveIntensity = K.lerp(1.2, 4, night) * heartPulse(t, active);
      waterM.emissiveIntensity = K.lerp(0.25, 1.6, night);
      waveBanners(t);
      lights(t, night, active);
    },
  };
}
