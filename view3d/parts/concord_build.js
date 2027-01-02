// Brass Concord parts: buildings. Walls with their dressings and openings ([WALL]), the window family ([WIN]: sash
// 6-over-6, iron arched, broken), doors ([DOOR]: ledged, panelled, double, shutter, sliding, portcullis), the lamp in
// two mountings and two sizes ([LAMP-G]) and the machines' bullseye lamp ([LAMP-B]), roofs ([ROOF]: gable, hip,
// mansard with dormers, riveted barrel vault with a glazed crown, sawtooth, lean-to), lattice girders ([LATTICE]),
// railings, ladders, banners and flags with the gear emblem. See concord_core.js for the builder conventions.
// Frames: a wall runs along x, its face toward +z, standing on y = 0; windows and doors have their origin at the
// bottom centre of the opening on the wall's face; a roof's origin is the middle of the wall tops (y = 0 the eaves).
import { SPEC, V, part, qUp, cbox, rivetLine, stripe, move } from './concord_core.js';
import { paintCrest } from './crest.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ================================================================ [WIN]
// A window in its opening. type 'sash': the 6-over-6 sash window (G.1's "2 x 3 panes" a sash: two sashes of three
// panes across and two up), a painted frame, the lower sash in front, the meeting rail, glazing bars; 'arched': the
// works' iron window with a round head, a grid of iron bars and radial bars in the head; 'casement': two leaves of
// four panes. o: { type, size: 'upper' | 'ground' | [w, h], broken (0..1: share of panes gone), frame (paint),
// sill (a stone sill of its own, when not set in a wall that has one), dark (the room unlit at night) }. Glass glows at
// night. LOD 1: the glass with its bars painted (concord.sash) in a flat frame; LOD 2: the glass alone. sockets: top (above the
// head, for a lamp or a keystone), sill.
export function window(K, bone, o = {}) {
  const P = part(K, bone, o, 'window'), { THREE, m, lod } = P;
  const [w, h] = Array.isArray(o.size) ? o.size : SPEC.win[o.size || 'upper'], type = o.type || 'sash';
  const fr = o.frame || (type === 'arched' ? m.dark : m.cream), ft = Math.min(w, h) * 0.07, bar = Math.min(w, h) * 0.025;
  const R = K.rng(Math.round(w * 1000 + h * 77 + (o.seed || 0)));
  const broken = o.broken || 0;
  const head = type === 'arched' ? w / 2 : 0, hs = h - head;   // the straight sides' height under a round head
  // glass: a pane set back in the reveal (LOD 2: flush with the face, so the far view still shows a window)
  const gz = lod === 2 ? 0.002 : -0.012;
  const glassShape = () => { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, hs); if (head) s.absarc(0, hs, w / 2, 0, PI, false); else s.lineTo(-w / 2, h); s.lineTo(-w / 2, 0); return s; };
  // LOD 1 and 2 (whole windows only): the glass with its bars painted on, UVs 0..1 over the opening, and at LOD 1 a flat
  // frame round it; o.dark: a room left unlit at night. o.flat asks for the same at LOD 0, for the many windows of a big
  // building's back and sides, where the modelled sashes would cost more than the game camera can show
  if ((lod > 0 || o.flat) && !broken) {
    const g = new THREE.ShapeGeometry(glassShape(), head ? 6 : 1), pa = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pa.count; i++) uv.setXY(i, (pa.getX(i) + w / 2) / w, pa.getY(i) / h);
    P.add(g, o.dark ? m.glassUnlit : lod === 2 ? m.glassSashMatt : m.glassSash, { pos: [0, 0, gz], uv: false });
    if (lod < 2) {
      const out = glassShape(), hole = new THREE.Path(); const k = ft * 0.8;
      hole.moveTo(-w / 2 + k, k); hole.lineTo(w / 2 - k, k); hole.lineTo(w / 2 - k, hs); if (head) hole.absarc(0, hs, w / 2 - k, 0, PI, false); else hole.lineTo(-w / 2 + k, h - k); hole.lineTo(-w / 2 + k, k);
      out.holes.push(hole); P.add(new THREE.ShapeGeometry(out, head ? 6 : 1), fr, { pos: [0, 0, gz + 0.006] });
      if (o.sill) P.add(new THREE.BoxGeometry(w + 0.05, 0.025, 0.05), m.stone, { pos: [0, -0.0125, 0.012] });
    }
    P.sock('top', [0, h, 0], [0, 1, 0]); P.sock('sill', [0, 0, 0.03], [0, 1, 0]);
    return P.done({ w, h, panes: 0 });
  }
  P.add(new THREE.ShapeGeometry(glassShape(), lod === 0 ? 12 : 6), o.dark ? m.glassUnlit : m.glass, { pos: [0, 0, gz] });
  if (lod === 2) return P.done();
  // the frame round the opening
  const fbox = (x, y, bw, bh, z = 0, mat = fr, d = 0.02) => P.add(new THREE.BoxGeometry(bw, bh, d), mat, { pos: [x, y, z - d / 2 + 0.004] });
  fbox(-w / 2 + ft / 2, hs / 2, ft, hs); fbox(w / 2 - ft / 2, hs / 2, ft, hs); fbox(0, ft / 2, w, ft);
  if (!head) fbox(0, h - ft / 2, w, ft);
  else P.add(new THREE.TorusGeometry(w / 2 - ft / 2, ft / 2, 3, lod === 0 ? 12 : 6, PI), fr, { pos: [0, hs, -0.006] });
  const panes = [];   // [x0, y0, x1, y1] of each pane, for breaking
  if (type === 'sash') {
    // two sashes meeting at the middle; the lower one stands 6 mm proud of the upper
    const ym = h / 2;
    fbox(0, ym, w - ft, bar * 1.6, 0.006, fr, 0.016);
    for (const [y0, y1, z] of [[ft, ym, 0.006], [ym, h - ft, 0]]) {
      for (let i = 1; i < 3; i++) fbox(-w / 2 + ft + (w - 2 * ft) * i / 3, (y0 + y1) / 2, bar, y1 - y0, z, fr, 0.012);
      if (lod === 0) fbox(0, (y0 + y1) / 2, w - 2 * ft, bar, z, fr, 0.012);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) panes.push([-w / 2 + ft + (w - 2 * ft) * i / 3, y0 + (y1 - y0) * j / 2, -w / 2 + ft + (w - 2 * ft) * (i + 1) / 3, y0 + (y1 - y0) * (j + 1) / 2]);
    }
  } else if (type === 'casement') {
    fbox(0, h / 2, bar * 1.5, h - 2 * ft);
    for (const s of [-1, 1]) { fbox(s * w / 4, h / 2, bar, h - 2 * ft, 0, fr, 0.012); if (lod === 0) fbox(s * w / 4, h / 2, w / 2 - ft, bar, 0, fr, 0.012); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) panes.push([-w / 2 + ft + (w - 2 * ft) * i / 4, ft + (h - 2 * ft) * j / 2, -w / 2 + ft + (w - 2 * ft) * (i + 1) / 4, ft + (h - 2 * ft) * (j + 1) / 2]);
  } else {
    // the iron window: verticals every quarter, horizontals every 0.08, radial bars in the head
    const nv = 3, nh = Math.max(2, Math.round(hs / 0.08));
    for (let i = 1; i <= nv; i++) fbox(-w / 2 + w * i / (nv + 1), (hs + (head ? Math.sqrt(Math.max(0, (w / 2) ** 2 - (w / 2 - w * i / (nv + 1)) ** 2)) : 0)) / 2, bar * 0.7, hs + (head ? Math.sqrt(Math.max(0, (w / 2) ** 2 - (w / 2 - w * i / (nv + 1)) ** 2)) : 0), 0, fr, 0.01);
    if (lod === 0 || nh <= 3) for (let j = 1; j < nh; j++) fbox(0, hs * j / nh, w - ft, bar * 0.7, 0, fr, 0.01);
    else fbox(0, hs / 2, w - ft, bar * 0.7, 0, fr, 0.01);
    fbox(0, hs, w - ft, bar, 0, fr, 0.012);
    if (head && lod === 0) for (let i = 1; i < 4; i++) { const a = PI * i / 4; P.add(new THREE.BoxGeometry(bar * 0.7, w / 2 - ft, 0.01).translate(0, (w / 2 - ft) / 2, 0), fr, { pos: [0, hs, -0.004], rot: [0, 0, a - PI / 2] }); }
    for (let i = 0; i <= nv; i++) for (let j = 0; j < nh; j++) panes.push([-w / 2 + w * i / (nv + 1), hs * j / nh, -w / 2 + w * (i + 1) / (nv + 1), hs * (j + 1) / nh]);
  }
  // broken panes: dark holes with a shard or two left in the corner
  if (broken > 0) for (const [x0, y0, x1, y1] of panes) {
    if (R() > broken) continue;
    P.add(new THREE.PlaneGeometry(x1 - x0 - bar, y1 - y0 - bar), m.soot, { pos: [(x0 + x1) / 2, (y0 + y1) / 2, gz + 0.001] });
    if (lod === 0) { const s = new THREE.Shape(); s.moveTo(x0, y0); s.lineTo(x0 + (x1 - x0) * (0.3 + R() * 0.5), y0); s.lineTo(x0, y0 + (y1 - y0) * (0.3 + R() * 0.6)); P.add(new THREE.ShapeGeometry(s), m.glass, { pos: [bar / 2, bar / 2, gz + 0.002] }); }
  }
  if (o.sill) P.add(cbox(K, w + 0.05, 0.025, 0.05, lod === 0 ? 0.004 : 0), m.stone, { pos: [0, -0.0125, 0.012] });
  P.sock('top', [0, h, 0], [0, 1, 0]); P.sock('sill', [0, 0, 0.03], [0, 1, 0]);
  return P.done({ w, h, panes: panes.length });
}

// ================================================================ [DOOR]
// A door in its opening (leaf set back 0.02 in the reveal). type 'ledged' (boarded, with ledges and braces: sheds,
// yards), 'panelled' (four fielded panels, painted in the owner's colour, brass knob and letter plate), 'double' (two
// panelled leaves under a fanlight), 'shutter' (a rolling iron shutter that rolls up into its box), 'sliding' (a
// boarded door hung on a top rail by two rollers, sliding to the left), 'portcullis' (an iron grid that rises).
// o: { type, w, h (defaults: SPEC.door for people's doors; 0.7 x 0.9 double; 1.0 x 1.1 for the big ones), step (a
// stone step, true for people's doors) }. bones: leaf (ledged, panelled: hinged on the left, turns about y), leafL,
// leafR (double), shutter / slider / grid (slide). pose(B, open01). sockets: top (above the head), inside (behind it,
// where a unit coming out appears).
export function door(K, bone, o = {}) {
  const type = o.type || 'panelled', P = part(K, bone, o, 'door_' + type), { THREE, m, lod } = P;
  const big = type === 'shutter' || type === 'sliding' || type === 'portcullis';
  const w = o.w || (big ? 1.0 : type === 'double' ? 0.7 : SPEC.door[0]), h = o.h || (big ? 1.1 : type === 'double' ? 0.9 : SPEC.door[1]);
  const lz = -0.02, lt = 0.025;
  // the leaf's darkness behind (the room), so an open door shows a dark inside
  P.add(new THREE.PlaneGeometry(w, h), m.soot, { pos: [0, h / 2, -0.1] });
  const leafPanel = (at, x0, lw, lh, mat, panels) => {
    P.add(cbox(K, lw, lh, lt, lod === 0 ? 0.004 : 0), mat, { at, pos: [x0 + lw / 2, lh / 2, 0] });
    if (lod === 0 && panels) for (let i = 0; i < 2; i++) for (let j = 0; j < panels; j++) {
      const pw = lw * 0.36, ph = (lh * 0.84) / panels - 0.03;
      P.add(cbox(K, pw, ph, 0.01, 0.003), mat, { at, pos: [x0 + lw * (0.27 + i * 0.46), lh * 0.08 + (lh * 0.84) * (j + 0.5) / panels, lt / 2 + 0.002] });
    }
  };
  let pose = () => {};
  if (type === 'ledged' || type === 'panelled') {
    const leaf = P.pivot('leaf', [-w / 2, 0, lz]);
    if (type === 'ledged') {
      P.add(new THREE.BoxGeometry(w, h, lt), m.woodDark, { at: leaf, pos: [w / 2, h / 2, 0], uv: SPEC.uv.wood * 1.5 });
      for (const y of [0.12, 0.5, 0.88]) P.add(new THREE.BoxGeometry(w * 0.92, 0.05, 0.012), m.woodDark, { at: leaf, pos: [w / 2, h * y, lt / 2 + 0.006] });
      if (lod < 2) for (const [y0, y1] of [[0.12, 0.5], [0.5, 0.88]]) { const a = [w * 0.08, h * y0, lt / 2 + 0.006], b = [w * 0.92, h * y1, lt / 2 + 0.006]; P.add(new THREE.BoxGeometry(0.045, V.len(V.sub(b, a)), 0.01), m.woodDark, { at: leaf, pos: V.lerp(a, b, 0.5), rot: [0, 0, -Math.atan2(b[0] - a[0], b[1] - a[1])] }); }
      if (lod === 0) for (const y of [0.12, 0.88]) P.add(new THREE.BoxGeometry(w * 0.4, 0.012, 0.006), m.dark, { at: leaf, pos: [w * 0.2, h * y, lt / 2 + 0.014] });
    } else {
      leafPanel(leaf, 0, w, h, m.paint, 2);
      if (lod < 2) P.add(K.ball(0.012, 8, 6), m.brass, { at: leaf, pos: [w * 0.86, h * 0.48, lt / 2 + 0.01] });
      if (lod === 0) P.add(new THREE.BoxGeometry(0.06, 0.016, 0.004), m.brass, { at: leaf, pos: [w / 2, h * 0.6, lt / 2 + 0.006] });
    }
    pose = (B, k) => move.turn(B, leaf.bone, 'y', -1.6 * K.clamp(k));
  } else if (type === 'double') {
    const fh = h * 0.22, lh = h - fh;
    const L = P.pivot('leafL', [-w / 2, 0, lz]), Rr = P.pivot('leafR', [w / 2, 0, lz]);
    leafPanel(L, 0, w / 2, lh, m.paint, 2); leafPanel(Rr, -w / 2, w / 2, lh, m.paint, 2);
    if (lod < 2) for (const [at, x] of [[L, w / 2 - 0.04], [Rr, -w / 2 + 0.04]]) P.add(K.ball(0.012, 8, 6), m.brass, { at, pos: [x, lh * 0.48, lt / 2 + 0.01] });
    // the fanlight: a half-round light with radial bars over a transom
    P.add(new THREE.BoxGeometry(w, 0.03, 0.04), m.cream, { pos: [0, lh + 0.015, lz] });
    const fs = new THREE.Shape(); fs.moveTo(-w / 2, 0); fs.lineTo(w / 2, 0); fs.lineTo(w / 2, fh * 0.2); fs.absarc(0, fh * 0.2, w / 2, 0, PI, false); fs.lineTo(-w / 2, 0);
    P.add(new THREE.ShapeGeometry(fs, lod === 0 ? 10 : 5), m.glass, { pos: [0, lh + 0.03, lz - 0.005], scale: [1, (fh - 0.03) / (fh * 0.2 + w / 2), 1] });
    if (lod === 0) for (let i = 1; i < 6; i++) { const a = PI * i / 6; P.add(new THREE.BoxGeometry(0.008, fh * 0.9, 0.008).translate(0, fh * 0.45, 0), m.cream, { pos: [0, lh + 0.03, lz], rot: [0, 0, a - PI / 2], scale: [1, Math.min(1, w / 2 / (fh * 0.9)) * (Math.abs(Math.cos(a)) * 0.6 + 0.4), 1] }); }
    pose = (B, k) => { move.turn(B, L.bone, 'y', -1.5 * K.clamp(k)); move.turn(B, Rr.bone, 'y', 1.5 * K.clamp(k)); };
  } else if (type === 'shutter') {
    // the shutter: corrugated slats (a ribbed plate), a bottom bar, the box it rolls into above, guides each side
    const sh = P.pivot('shutter', [0, 0, lz]);
    const ns = lod === 0 ? Math.round(h / 0.035) : lod === 1 ? 8 : 1;
    P.add(new THREE.BoxGeometry(w, h, 0.008), m.plateGrey, { at: sh, pos: [0, h / 2, 0], uv: false });
    if (lod < 2) for (let i = 1; i < ns; i++) P.add(new THREE.CylinderGeometry(0.006, 0.006, w, 4, 1, true), m.grey, { at: sh, pos: [0, h * i / ns, 0.004], rot: [0, 0, PI / 2] });
    P.add(new THREE.BoxGeometry(w, 0.03, 0.02), m.dark, { at: sh, pos: [0, 0.015, 0] });
    P.add(K.cyl(0.07, 0.07, w + 0.06, P.seg(12, 6)), m.grey, { pos: [0, h + 0.06, lz + 0.03], rot: [0, 0, PI / 2] });
    for (const s of [-1, 1]) P.add(new THREE.BoxGeometry(0.03, h, 0.04), m.dark, { pos: [s * (w / 2 + 0.01), h / 2, lz] });
    pose = (B, k) => move.slide(B, sh.bone, 'y', h * 0.95 * K.clamp(k));
  } else if (type === 'sliding') {
    const sl = P.pivot('slider', [0, 0, 0.03]);
    P.add(new THREE.BoxGeometry(w, h, lt), m.wood, { at: sl, pos: [0, h / 2, 0], uv: SPEC.uv.wood * 1.5 });
    for (const y of [0.1, 0.5, 0.9]) P.add(new THREE.BoxGeometry(w * 0.96, 0.05, 0.014), m.woodDark, { at: sl, pos: [0, h * y, lt / 2 + 0.007] });
    if (lod < 2) { const a = [-w * 0.46, h * 0.1, lt / 2 + 0.007], b = [w * 0.46, h * 0.9, lt / 2 + 0.007]; P.add(new THREE.BoxGeometry(0.05, V.len(V.sub(b, a)), 0.014), m.woodDark, { at: sl, pos: V.lerp(a, b, 0.5), rot: [0, 0, -Math.atan2(b[0] - a[0], b[1] - a[1])] }); }
    for (const s of [-1, 1]) { P.add(new THREE.BoxGeometry(0.03, 0.08, 0.008), m.dark, { at: sl, pos: [s * w * 0.35, h + 0.03, lt / 2] }); P.add(K.cyl(0.025, 0.025, 0.02, P.seg(10, 5)), m.dark, { at: sl, pos: [s * w * 0.35, h + 0.07, lt / 2 + 0.01], rot: [PI / 2, 0, 0] }); }
    P.add(new THREE.BoxGeometry(w * 2.1, 0.03, 0.03), m.dark, { pos: [-w / 2, h + 0.09, 0.05] });
    pose = (B, k) => move.slide(B, sl.bone, 'x', -w * 0.95 * K.clamp(k));
  } else {
    // the portcullis: an iron grid with spiked feet, in grooves either side
    const gr = P.pivot('grid', [0, 0, lz]);
    const nx = Math.round(w / 0.09), ny = Math.round(h / 0.12);
    // (LOD 2: the grid as one see-through card, bars painted at the same pitch)
    if (lod === 2) {
      gridLayer(K);
      const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * nx, uv.getY(i) * ny);
      P.add(g, gridMat(K), { at: gr, pos: [0, h / 2 + 0.02, 0], uv: false });
    } else for (let i = 0; i <= nx; i++) { const x = -w / 2 + w * i / nx; P.add(new THREE.BoxGeometry(0.018, h, 0.018), m.dark, { at: gr, pos: [x, h / 2 + 0.02, 0] }); if (lod === 0) P.add(K.cone(0.012, 0.04, 4), m.dark, { at: gr, pos: [x, 0.0, 0], rot: [PI, 0, 0] }); }
    if (lod < 2) for (let j = 1; j <= ny; j++) P.add(new THREE.BoxGeometry(w, 0.016, 0.014), m.dark, { at: gr, pos: [0, h * j / ny, 0.014] });
    if (lod === 0) { const pts = []; for (let i = 0; i <= nx; i++) for (let j = 1; j <= ny; j++) { const p = [-w / 2 + w * i / nx, h * j / ny, 0.022]; p.n = [0, 0, 1]; pts.push(p); } P.rivets(pts, { r: SPEC.rivet.bld * 0.9, mat: m.dark, at: gr }); }
    pose = (B, k) => move.slide(B, gr.bone, 'y', h * 0.9 * K.clamp(k));
  }
  if (o.step !== false && !big) P.add(cbox(K, w + 0.1, 0.04, 0.1, lod === 0 ? 0.004 : 0), m.stone, { pos: [0, 0.02, 0.04] });
  P.sock('top', [0, h, 0], [0, 1, 0]); P.sock('inside', [0, 0, -0.3], [0, 0, 1]);
  return P.done({ pose, w, h });
}

// the portcullis card: one bar each way at the edge of each repeat, see-through between
function gridLayer(K) {
  if (K._concordGrid) return; K._concordGrid = 1;
  K.layer('concord.grid', { alpha: true, albedo: (ctx, S) => { ctx.clearRect(0, 0, S, S); ctx.fillStyle = '#c0c0c0'; ctx.fillRect(0, 0, S * 0.2, S); ctx.fillRect(0, 0, S, S * 0.14); } });
}
const gridMats = new Map();
function gridMat(K) { if (!gridMats.has(K.M)) gridMats.set(K.M, K.M.custom({ name: 'grid', color: 0x2a2a2c, metal: 0.7, rough: 0.6, layer: 'concord.grid', alpha: 'cutout', side: 'double' })); return gridMats.get(K.M); }

// ================================================================ [LAMP-G], [LAMP-B]
// The gas lamp: one lantern (a glazed square head that tapers down to its cup, corner posts, a pyramid roof with a
// finial, the lit mantle inside) in two sizes, mounted on a post (a fluted cast base, a tapering column, a collar, the
// lamplighter's ladder bar) or on a wall bracket (a scrolled iron arm from a back plate). o: { mount: 'post' | 'wall'
// | 'head', size: 1 | 'small' (0.6), height (the post's height to the lantern's cup: SPEC.lampG) }. Lights a lamp
// (K.light) at night. sockets: head (the lantern's cup), light.
export function lampG(K, bone, o = {}) {
  const P = part(K, bone, o, 'lampG'), { THREE, m, lod } = P;
  const s = o.size === 'small' ? 0.6 : (o.size || 1), mount = o.mount || 'post', H = mount === 'post' ? (o.height || SPEC.lampG) * s : 0;
  let hx = 0, hz = 0, hy = H;
  if (mount === 'post') {
    P.add(K.lathe([[0.05 * s, 0], [0.05 * s, 0.03 * s], [0.035 * s, 0.05 * s], [0.03 * s, 0.1 * s], [0.022 * s, 0.12 * s], [0, 0.12 * s]], P.seg(lod === 0 ? 12 : 8, 4)), m.dark);
    P.add(K.cyl(0.012 * s, 0.018 * s, H - 0.12 * s, P.seg(10, 4)), m.dark, { pos: [0, (H + 0.12 * s) / 2, 0] });
    if (lod < 2) {
      P.add(K.cyl(0.022 * s, 0.022 * s, 0.015 * s, P.seg(10, 4)), m.dark, { pos: [0, H - 0.04 * s, 0] });
      P.add(new THREE.BoxGeometry(0.11 * s, 0.008 * s, 0.008 * s), m.dark, { pos: [0, H - 0.06 * s, 0] });
    }
  } else if (mount === 'wall') {
    // the bracket: a back plate on the wall (z = 0), an arm out along +z with a scroll under it; the lantern hangs at its end
    const L = 0.16 * s; hz = L; hy = -0.1 * s;
    P.add(new THREE.BoxGeometry(0.04 * s, 0.1 * s, 0.008), m.dark, { pos: [0, -0.02 * s, 0.004] });
    P.rod([0, 0.0, 0.006], [0, 0.0, L], 0.006 * s, m.dark, { seg: P.seg(6, 4) });
    if (lod < 2) P.add(K.tube([[0, -0.06 * s, 0.006], [0, -0.05 * s, L * 0.45], [0, -0.01 * s, L * 0.75], [0, 0, L * 0.9]], 0.004 * s, { seg: lod === 0 ? 12 : 6, radial: 4 }), m.dark);
    P.rod([0, 0, L], [0, -0.02 * s, L], 0.004 * s, m.dark, { seg: 4 });
    hy = -0.02 * s - 0.16 * s;
  }
  // the lantern: cup, glazed body (4 sides, wider at the top), posts, roof, finial
  const cup = [hx, hy, hz], gh = 0.1 * s, rb = 0.035 * s, rt = 0.05 * s;
  P.add(K.lathe([[0, 0], [0.02 * s, 0.004 * s], [rb, 0.018 * s]], 4), m.dark, { pos: cup, rot: [0, PI / 4, 0] });
  P.add(K.cyl(rt, rb, gh, 4, lod === 2), m.lamp, { pos: [hx, hy + 0.018 * s + gh / 2, hz], rot: [0, PI / 4, 0] });
  if (lod === 0) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; P.rod([hx + Math.cos(a) * rb, hy + 0.018 * s, hz + Math.sin(a) * rb], [hx + Math.cos(a) * rt, hy + 0.018 * s + gh, hz + Math.sin(a) * rt], 0.003 * s, m.dark, { seg: 3 }); }
  P.add(K.cone(rt * 1.25, 0.05 * s, 4), m.dark, { pos: [hx, hy + 0.018 * s + gh + 0.025 * s, hz], rot: [0, PI / 4, 0] });
  if (lod === 0) P.add(K.ball(0.008 * s, 6, 4), m.dark, { pos: [hx, hy + 0.018 * s + gh + 0.055 * s, hz] });
  const lp = [hx, hy + 0.018 * s + gh * 0.5, hz];
  P.light(lp, { size: 0.9 * s, day: 0.04, night: 1.1, flicker: 0.1 });
  P.sock('head', cup, [0, -1, 0]); P.sock('light', lp);
  return P.done();
}
// The bullseye lamp of machines: a brass drum, a domed back, the lens at the front under a hood, on a yoke and a foot.
// Points +z. o: { size (body diameter, SPEC.lampB), yoke (true) }. Lights a small lamp. sockets: lens, foot.
export function lampB(K, bone, o = {}) {
  const P = part(K, bone, o, 'lampB'), { THREE, m, lod } = P, d = o.size || SPEC.lampB, r = d / 2, L = d * 0.9, sg = P.seg(14, 6);
  const y = o.yoke === false ? 0 : r * 1.4;
  P.add(K.cyl(r, r, L, sg), m.brass, { pos: [0, y, 0], rot: [PI / 2, 0, 0] });
  P.add(K.lathe([[r, 0], [r * 0.8, r * 0.35], [0, r * 0.45]], sg), m.brass, { pos: [0, y, -L / 2], rot: [-PI / 2, 0, 0] });
  P.add(new THREE.CircleGeometry(r * 0.85, sg), m.lamp, { pos: [0, y, L / 2 + 0.001] });
  if (lod < 2) P.add(new THREE.TorusGeometry(r * 0.9, r * 0.1, 3, sg), m.brass, { pos: [0, y, L / 2] });
  if (lod === 0) {
    P.add(new THREE.CylinderGeometry(r * 1.08, r * 1.08, r * 0.7, sg, 1, true, -PI / 2, PI), m.dark, { pos: [0, y, L / 2 + r * 0.35], rot: [PI / 2, 0, 0], side: 'double' });
  }
  if (o.yoke !== false) {
    if (lod < 2) for (const sx of [-1, 1]) P.add(new THREE.BoxGeometry(r * 0.2, r * 1.5, r * 0.4), m.dark, { pos: [sx * r * 1.1, y * 0.5, 0] });
    P.add(new THREE.BoxGeometry(r * 2.4, r * 0.2, r * 0.6), m.dark, { pos: [0, r * 0.1, 0] });
  }
  P.light([0, y, L / 2 + r], { size: 0.35 * d / SPEC.lampB, day: 0.05, night: 1 });
  P.sock('lens', [0, y, L / 2], [0, 0, 1]); P.sock('foot', [0, 0, 0], [0, -1, 0]);
  return P.done();
}

// ================================================================ [WALL]
// A wall bay: brick in English bond (kind 'brick'), ashlar ('ashlar') or a timber frame with rendered infill
// ('timber'), with its dressings: a stone plinth, string courses, a cornice, quoins at the ends; and openings, each
// with its head (a gauged flat arch of rubbed brick with a keystone, a round arch, or a stone lintel) and sill,
// filled with a window or door from this file unless fill is false.
// o: { w (along x, 2), h (0.92), t (thickness 0.12), kind, plinth (0.1 high, true), strings ([heights]), cornice
//      (true; 'eaves' under a roof: a course below the soffit; false), quoins (true), openings: [{ x, y, w, h, kind: 'window' | 'door', head: 'gauged' | 'arch' | 'lintel',
//      fill: options for window() / door() (type, broken...) or false }] }
// sockets: open0.. (each opening's bottom centre on the face: what fill went there), top (the middle of the wall top,
// where a roof sits), face (the middle of the face, normal +z), ends (at x = -w/2 and w/2).
export function wall(K, bone, o = {}) {
  const P = part(K, bone, o, 'wall'), { THREE, m, lod } = P;
  const w = o.w || 2, h = o.h || SPEC.storey.ground, t = o.t || 0.12, kind = o.kind || 'brick';
  const body = kind === 'ashlar' ? m.ashlar : kind === 'timber' ? m.render : m.brick;
  const ops = (o.openings || []).map((q) => ({ head: q.kind === 'door' ? 'lintel' : 'gauged', ...q, w: q.w || (q.kind === 'door' ? SPEC.door[0] : SPEC.win[q.y > 0.4 ? 'upper' : 'ground'][0]), h: q.h || (q.kind === 'door' ? SPEC.door[1] : SPEC.win[q.y > 0.4 ? 'upper' : 'ground'][1]), y: q.y || 0 }));
  // the body: an outline with the openings cut through (LOD 2: a plain slab; the fills draw flat on its face)
  if (lod === 2) P.add(new THREE.BoxGeometry(w, h, t), body, { pos: [0, h / 2, -t / 2] });
  else {
    const sh = new THREE.Shape(); sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.lineTo(-w / 2, 0);
    for (const q of ops) {
      const hp = new THREE.Path(), arch = q.head === 'arch', hs = arch ? q.h - q.w / 2 : q.h;
      hp.moveTo(q.x - q.w / 2, q.y); hp.lineTo(q.x - q.w / 2, q.y + hs);
      if (arch) hp.absarc(q.x, q.y + hs, q.w / 2, PI, 0, true); else hp.lineTo(q.x + q.w / 2, q.y + q.h);
      hp.lineTo(q.x + q.w / 2, q.y); hp.lineTo(q.x - q.w / 2, q.y);
      sh.holes.push(hp);
    }
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: lod === 0 ? 8 : 4 }); g.translate(0, 0, -t);
    P.add(g, body);
  }
  // spans of a horizontal band at height y, broken where an opening crosses it
  const spans = (y0, y1, x0 = -w / 2, x1 = w / 2) => {
    let cur = [[x0, x1]];
    for (const q of ops) if (q.y < y1 && q.y + q.h > y0) cur = cur.flatMap(([a, b]) => { const l = q.x - q.w / 2 - 0.02, r = q.x + q.w / 2 + 0.02; if (r <= a || l >= b) return [[a, b]]; const out = []; if (l > a) out.push([a, l]); if (r < b) out.push([r, b]); return out; });
    return cur;
  };
  const band = (y, bh, out, mat, bevel = 0) => { for (const [a, b] of spans(y, y + bh)) if (b - a > 0.01) P.add(cbox(K, b - a, bh, t + out, lod === 0 ? bevel : 0), mat, { pos: [(a + b) / 2, y + bh / 2, -t / 2 + out / 2] }); };
  const dress = kind === 'ashlar' ? m.stone : m.stone;
  if (o.plinth !== false) band(0, 0.1, 0.02, kind === 'ashlar' ? m.fieldstone : dress, 0.004);
  if (lod < 2) for (const y of o.strings || []) band(y, 0.03, 0.014, dress, 0.003);
  // the cornice crowns a parapet; under a roof's eaves (o.cornice 'eaves') it drops below the soffit as a plain course,
  // since a roof seated on the wall top (roof()'s eaves pass through the wall's outer top edge) would be cut by it
  if (o.cornice === 'eaves') { if (lod < 2) band(h - 0.11, 0.03, 0.012, dress); }
  else if (o.cornice !== false) { band(h - 0.035, 0.035, 0.02, dress, 0.004); if (lod < 2) band(h - 0.06, 0.025, 0.008, dress); }
  // quoins: long and short stones in turn up each end, unbevelled (a bevel on each would cost 44 triangles for an edge
  // the game camera never resolves; LOD 1: a plain dressed strip)
  if (o.quoins !== false && kind !== 'ashlar') for (const sx of [-1, 1]) {
    if (lod === 2) continue;
    if (lod === 1) { P.add(new THREE.BoxGeometry(0.1, h - 0.1, t + 0.012), dress, { pos: [sx * (w / 2 - 0.05), 0.1 + (h - 0.1) / 2, -t / 2 + 0.006] }); continue; }
    for (let y = 0.1, i = 0; y < h - 0.07; y += 0.09, i++) { const qw = i % 2 ? 0.08 : 0.14; P.add(cbox(K, qw, 0.084, t + 0.012, 0), dress, { pos: [sx * (w / 2 - qw / 2), y + 0.042, -t / 2 + 0.006] }); }
  }
  if (kind === 'timber' && lod < 2) {
    // the frame: posts at the ends and every 0.45, a rail at mid height, braces in the end panels
    const nb = Math.max(1, Math.round(w / 0.45));
    for (let i = 0; i <= nb; i++) { const x = -w / 2 + w * i / nb; for (const [a, b] of [[0.1, h]]) P.add(new THREE.BoxGeometry(0.04, b - a, 0.012), m.oak, { pos: [Math.max(-w / 2 + 0.02, Math.min(w / 2 - 0.02, x)), (a + b) / 2, 0.004] }); }
    for (const [a, b] of spans(h * 0.5, h * 0.5 + 0.04)) P.add(new THREE.BoxGeometry(b - a, 0.04, 0.012), m.oak, { pos: [(a + b) / 2, h * 0.5, 0.004] });
    for (const sx of [-1, 1]) { const a = [sx * w / 2, 0.12, 0.004], b = [sx * (w / 2 - w / nb), h * 0.48, 0.004]; P.add(new THREE.BoxGeometry(0.035, V.len(V.sub(b, a)), 0.012), m.oak, { pos: V.lerp(a, b, 0.5), rot: [0, 0, -Math.atan2(b[0] - a[0], b[1] - a[1])] }); }
  }
  // the openings: heads, sills, fills
  ops.forEach((q, i) => {
    const top = q.y + q.h;
    if (lod < 2) {
      if (q.head === 'gauged') {
        const hh = 0.07, sp = 0.035, s = new THREE.Shape([[-q.w / 2, 0], [q.w / 2, 0], [q.w / 2 + sp, hh], [-q.w / 2 - sp, hh]].map((p) => new THREE.Vector2(...p)));
        // (LOD 1: the face alone; the 12 mm edge is never seen)
        P.add(lod === 0 ? new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }) : new THREE.ShapeGeometry(s), m.rubbed, { pos: [q.x, top, lod === 0 ? 0 : 0.012] });
        if (lod === 0) P.add(cbox(K, 0.04, hh + 0.012, 0.022, 0), m.stone, { pos: [q.x, top + hh / 2 + 0.004, 0.008] });   // the keystone
      } else if (q.head === 'arch') {
        const r = q.w / 2, s = new THREE.Shape(); s.absarc(0, 0, r + 0.06, 0, PI, false); s.absarc(0, 0, r, PI, 0, true);
        P.add(lod === 0 ? new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 10 }) : new THREE.ShapeGeometry(s, 5), m.rubbed, { pos: [q.x, top - r, lod === 0 ? 0 : 0.012] });
        if (lod === 0) P.add(cbox(K, 0.045, 0.075, 0.022, 0), m.stone, { pos: [q.x, top + 0.03, 0.008] });
      } else P.add(cbox(K, q.w + 0.08, 0.06, t + 0.01, 0), m.stone, { pos: [q.x, top + 0.03, -t / 2 + 0.005] });
      if (q.kind !== 'door') P.add(cbox(K, q.w + 0.06, 0.025, 0.05, 0), m.stone, { pos: [q.x, q.y - 0.0125, 0.012] });
    }
    const sk = P.sock('open' + i, [q.x, q.y, 0], [0, 0, 1], { w: q.w, h: q.h });
    if (q.fill !== false) {
      const f = q.fill || {};
      if (q.kind === 'door') P.sub(door, sk, { axis: 'z', ...f, w: q.w, h: q.h }, 'door' + i);
      else P.sub(window, sk, { axis: 'z', type: q.head === 'arch' ? 'arched' : 'sash', ...f, size: [q.w, q.h] }, 'win' + i);
    }
  });
  P.sock('top', [0, h, -t / 2]); P.sock('face', [0, h / 2, 0], [0, 0, 1]);
  P.sock('endL', [-w / 2, 0, -t / 2], [-1, 0, 0]); P.sock('endR', [w / 2, 0, -t / 2], [1, 0, 0]);
  return P.done({ w, h, t });
}

// ================================================================ [ROOF]
// Roofs over a w (x) by d (z) plan, the origin at the middle of the wall tops. type: 'gable' (ridge along x, brick
// gable ends), 'hip', 'mansard' (a steep lower slope with dormers, a shallow hipped top), 'vault' (a riveted iron barrel
// vault along x with rib bands and a glazed crown), 'sawtooth' (n teeth along z, glass facing -z), 'leanto' (one slope
// falling to +z). o: { type, w, d, pitch (degrees, 35), overhang (0.06), tc (slates in the owner's colour, true),
// pattern ('band' | 'double' | 'diamond' | 'none': polychrome slating in the owner's colour; tc: false = 'none'), bands ([[k0, k1], ...]: the
// bands as fractions of the way up each slope, in place of the pattern's own), gables (true: brick gable ends), dormers (count each side,
// mansard), teeth (sawtooth: 3), gutters (true) }. sockets: ridge (the ridge's middle), downpipe0.. (gutter outlets,
// pointing down: hang a pipe from each), chimney0/1 (on the ridge at a quarter from each end), apex (gable tops).
export function roof(K, bone, o = {}) {
  const type = o.type || 'gable', P = part(K, bone, o, 'roof_' + type), { THREE, m, lod } = P;
  const w = o.w || 2, d = o.d || 1.4, ov = o.overhang === undefined ? 0.06 : o.overhang, tp = Math.tan((o.pitch || 35) * PI / 180);
  const slate = m.roof, uvS = SPEC.uv.slate, pat = o.tc === false ? 'none' : o.pattern || 'band';
  // a planar face through its corner points, with UVs along the eaves (U) and up the slope (V); and its underside
  const face = (pts, U, Vd, mat = slate, under = true, band = true) => {
    const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = [];
    for (const p of pts) { pos.push(...p); uv.push(V.dot(p, U) * uvS, V.dot(p, Vd) * uvS); }
    for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    // wound so its normal points up
    if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((v, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]])); g.computeVertexNormals(); }
    P.add(g, mat, { uv: false });
    if (under && lod < 2) { const u = g.clone(); u.translate(0, -0.012, 0); const ix = u.index.array.slice(); for (let k = 0; k < ix.length; k += 3) { const tt = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = tt; } u.setIndex(Array.from(ix)); u.computeVertexNormals(); P.add(u, m.woodDark, { uv: false }); }
    // (LOD 1 and 2 leave the small triangular hip ends plain, LOD 2 the narrow faces too)
    if (band && pat !== 'none' && !(lod > 0 && pts.length === 3) && !(lod === 2 && V.len(V.sub(pts[1], pts[0])) < 0.6)) {
      // polychrome slating in the owner's colour, as Victorian roofs were laid with bands and diamonds of coloured
      // slate: the pattern by o.pattern, laid on every face (faces are given eaves first); a point at s along the
      // eaves and k of the way up
      const top0 = pts[pts.length - 1], top1 = pts[2], wide = V.len(V.sub(pts[1], pts[0]));
      const at = (s, k) => V.lerp(V.lerp(pts[0], top0, k), V.lerp(pts[1], top1, k), s);
      const n0 = V.norm(V.cross(V.sub(pts[1], pts[0]), V.sub(top0, pts[0]))), lift = V.mul(n0, n0[1] < 0 ? -0.004 : 0.004);
      const lay = (q) => face(q.map((p) => V.add(p, lift)), U, Vd, m.roofTC, false, false);
      // (band 'upper': a mansard's shallow top, the face most seen from above: one band with plain slate above and
      // below it, whatever the pattern, so the top stays a slate roof)
      const bands = band === 'upper' ? [[0.28, 0.52]] : o.bands ? o.bands : pat === 'double' ? [[0.12, 0.3], [0.44, 0.62]] : pat === 'diamond' ? (lod === 2 ? [[0.22, 0.56]] : [[0.12, 0.22]]) : [[0.22, 0.52]];
      for (const [k0, k1] of bands) lay([at(0, k0), at(1, k0), at(1, k1), at(0, k1)]);
      if (pat === 'diamond' && band !== 'upper' && lod < 2 && wide > 0.2) {
        // (the diamonds stand apart, slate round each, so that the slope still reads as slate)
        const nd = Math.max(1, Math.round(wide / 0.3)), hw = 0.34 / nd;
        for (let i = 0; i < nd; i++) { const c = (i + 0.5) / nd; lay([at(c - hw, 0.47), at(c, 0.33), at(c + hw, 0.47), at(c, 0.61)]); }
      }
    }
  };
  const W = w / 2 + ov, D = d / 2 + ov, ye = -ov * tp;
  const gut = [];
  // the fascia board along the eaves, painted in the owner's colour (with the dormers' faces, where a town shows its
  // livery on a building whose roof is slate); LOD 2 keeps it, a line that outlines the roof from the game camera
  const fascia = (x0, x1, z, y) => { P.add(new THREE.BoxGeometry(x1 - x0, 0.06, 0.014), m.paint, { pos: [(x0 + x1) / 2, y - 0.03, z] }); };
  const gutter = (x0, x1, z, y, sz) => {
    if (o.gutters === false) return;
    if (lod < 2) P.add(new THREE.CylinderGeometry(0.018, 0.018, x1 - x0, P.seg(8, 4), 1, true, PI / 2, PI), m.dark, { pos: [(x0 + x1) / 2, y - 0.02, z + sz * 0.02], rot: [0, 0, PI / 2], side: 'double' });
    gut.push([x0 + 0.05, y - 0.03, z + sz * 0.02], [x1 - 0.05, y - 0.03, z + sz * 0.02]);
  };
  let ridgeY = 0, apex = [];
  if (type === 'gable' || type === 'leanto') {
    const lean = type === 'leanto', r = lean ? d * tp : (d / 2) * tp;
    if (lean) {
      face([[-W, ye, D], [W, ye, D], [W, r + ov * tp, -d / 2 - 0.01], [-W, r + ov * tp, -d / 2 - 0.01]], [1, 0, 0], [0, 0, -1]);
      fascia(-W, W, D, ye); gutter(-W, W, D, ye, 1); ridgeY = r;
      if (o.gables !== false) for (const sx of [-1, 1]) { const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-d / 2, 0], [d / 2, 0], [d / 2, r]].map((p) => new THREE.Vector2(...p))), { depth: 0.12, bevelEnabled: false }); g.translate(0, 0, -0.06); P.add(g, m.brick, { pos: [sx * (w / 2 - 0.06), 0, 0], rot: [0, PI / 2, 0] }); }
    } else {
      for (const sz of [-1, 1]) { face([[-W, ye, sz * D], [W, ye, sz * D], [W, r, 0], [-W, r, 0]], [1, 0, 0], [0, 0, -sz]); fascia(-W, W, sz * D, ye); gutter(-W, W, sz * D, ye, sz); }
      ridgeY = r;
      // the ridge: a roll of terracotta, finials at the ends
      // the ridge roll and its cast cresting painted in the owner's colour (a line along the top seen from every side)
      P.add(K.cyl(0.022, 0.022, 2 * W, P.seg(8, 4)), pat === 'none' ? m.terracotta : m.paint, { pos: [0, r + 0.008, 0], rot: [0, 0, PI / 2] });
      if (pat !== 'none' && lod < 2) P.add(new THREE.BoxGeometry(2 * W - 0.06, 0.045, 0.008), m.paint, { pos: [0, r + 0.05, 0] });
      if (o.gables !== false) for (const sx of [-1, 1]) {
        const tri = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, r]].map((p) => new THREE.Vector2(...p)));
        const g = new THREE.ExtrudeGeometry(tri, { depth: 0.12, bevelEnabled: false }); g.translate(0, 0, -0.06);
        P.add(g, m.brick, { pos: [sx * (w / 2 - 0.06), 0, 0], rot: [0, PI / 2, 0] });
        // bargeboards along the verges and a finial at the apex
        if (lod < 2) for (const sz of [-1, 1]) { const a = [sx * W, ye, sz * D], b = [sx * W, r, 0]; P.add(new THREE.BoxGeometry(0.012, 0.05, V.len(V.sub(b, a))), m.woodDark, { pos: V.add(V.lerp(a, b, 0.5), [0, -0.02, 0]), rot: [sz * Math.atan2(r - ye, D), 0, 0] }); }
        if (lod < 2) P.add(K.cone(0.018, 0.12, 6), m.paint, { pos: [sx * W, r + 0.07, 0] });
        apex.push([sx * (w / 2), r, 0]);
      }
    }
  } else if (type === 'hip' || type === 'mansard') {
    if (type === 'hip') {
      const r = (d / 2) * tp, rx = Math.max(0, w / 2 - d / 2);
      for (const sz of [-1, 1]) { face([[-W, ye, sz * D], [W, ye, sz * D], [rx, r, 0], [-rx, r, 0]], [1, 0, 0], [0, 0, -sz]); fascia(-W, W, sz * D, ye); gutter(-W, W, sz * D, ye, sz); }
      for (const sx of [-1, 1]) face([[sx * W, ye, D], [sx * W, ye, -D], [sx * rx, r, 0]], [0, 0, 1], [-sx, 0, 0]);
      P.add(K.cyl(0.02, 0.02, 2 * rx + 0.02, P.seg(8, 4)), pat === 'none' ? m.terracotta : m.paint, { pos: [0, r + 0.006, 0], rot: [0, 0, PI / 2] });
      if (pat !== 'none' && rx > 0.05 && lod < 2) P.add(new THREE.BoxGeometry(2 * rx, 0.045, 0.008), m.paint, { pos: [0, r + 0.045, 0] });
      if (lod < 2 && pat !== 'none') for (const sx of [-1, 1]) P.add(K.cone(0.018, 0.12, 6), m.paint, { pos: [sx * rx, r + 0.07, 0] });
      ridgeY = r;
    } else {
      // mansard: lower slope at 70 degrees up 0.35, upper at the pitch; dormers on the lower slope
      const h1 = o.h1 || 0.35, i1 = h1 / Math.tan(70 * PI / 180), w2 = w / 2 - i1, d2 = d / 2 - i1, r2 = Math.min(w2, d2) * tp * 0.5, rx = Math.max(0, w2 - d2);
      for (const sz of [-1, 1]) { face([[-W, ye, sz * D], [W, ye, sz * D], [w2, h1, sz * d2], [-w2, h1, sz * d2]], [1, 0, 0], [0, 0, -sz]); fascia(-W, W, sz * D, ye); gutter(-W, W, sz * D, ye, sz); }
      for (const sx of [-1, 1]) face([[sx * W, ye, D], [sx * W, ye, -D], [sx * w2, h1, -d2], [sx * w2, h1, d2]], [0, 0, 1], [-sx, 0, 0]);
      for (const sz of [-1, 1]) face([[-w2, h1, sz * d2], [w2, h1, sz * d2], [rx, h1 + r2, 0], [-rx, h1 + r2, 0]], [1, 0, 0], [0, 0, -sz], slate, true, 'upper');
      for (const sx of [-1, 1]) face([[sx * w2, h1, d2], [sx * w2, h1, -d2], [sx * rx, h1 + r2, 0]], [0, 0, 1], [-sx, 0, 0], slate, true, 'upper');
      // the curb between the slopes: a lead roll
      if (lod < 2) for (const sz of [-1, 1]) P.add(K.cyl(0.014, 0.014, 2 * w2, P.seg(6, 4)), pat === 'none' ? m.lead : m.paint, { pos: [0, h1, sz * d2], rot: [0, 0, PI / 2] });
      ridgeY = h1 + r2;
      const nd = o.dormers === undefined ? Math.max(1, Math.round(w / 0.8)) : o.dormers;
      for (const sz of [-1, 1]) for (let i = 0; i < nd; i++) {
        const x = -w / 2 + w * (i + 0.5) / nd, dz = sz * (d / 2 - i1 * 0.3), dw = 0.24, dh = 0.3;
        // the dormer: cheeks, a small gable roof, a sash window facing out
        P.add(new THREE.BoxGeometry(dw + 0.04, dh, 0.16), pat === 'none' ? m.slate : m.roofTC, { pos: [x, 0.05 + dh / 2, dz - sz * 0.08] });
        // the dormer's little roof in the owner's colour
        const dr = pat === 'none' ? slate : m.roofTC;
        face([[x - dw / 2 - 0.04, dh + 0.05, dz + sz * 0.01], [x, dh + 0.05 + 0.1, dz + sz * 0.01], [x, dh + 0.15, dz - sz * 0.2], [x - dw / 2 - 0.04, dh + 0.05, dz - sz * 0.2]], [0, 0, 1], [1, 0, 0], dr, false, false);
        face([[x + dw / 2 + 0.04, dh + 0.05, dz + sz * 0.01], [x, dh + 0.05 + 0.1, dz + sz * 0.01], [x, dh + 0.15, dz - sz * 0.2], [x + dw / 2 + 0.04, dh + 0.05, dz - sz * 0.2]], [0, 0, 1], [-1, 0, 0], dr, false, false);
        P.add(new THREE.PlaneGeometry(dw + 0.04, dh), m.paint, { pos: [x, 0.05 + dh / 2, dz + sz * 0.001], rot: [0, sz > 0 ? 0 : PI, 0] });
        P.sub(window, P.at([x, 0.08, dz + sz * 0.002], [0, 0, sz]), { axis: 'z', size: [dw - 0.04, dh - 0.06] }, 'dormer' + (sz > 0 ? 'F' : 'B') + i);
      }
    }
  } else if (type === 'vault') {
    // a segmental vault: rise d * 0.28, the arc through the eaves; plates, rib bands, and the glazed crown
    const rise = o.rise || d * 0.28, R = (D * D + rise * rise) / (2 * rise), a0 = Math.asin(D / R), cy = rise - R, ns = P.seg(24, 6);
    const g = new THREE.CylinderGeometry(R, R, 2 * W, ns, 1, true, -a0, 2 * a0);
    // the cylinder's axis is y and its theta runs from +z: turn +z up, then the axis onto x
    P.add(g, m.plateGrey, { pos: [0, cy, 0], rot: [-PI / 2, PI / 2, 0], order: 'YXZ', uv: false, side: 'double' });
    const crown = Math.min(0.35, a0 * 0.4);
    P.add(new THREE.CylinderGeometry(R + 0.012, R + 0.012, 2 * W - 0.1, P.seg(8, 3), 1, true, -crown / 2, crown), (lod === 2 ? m.glassMatt : m.glass), { pos: [0, cy, 0], rot: [-PI / 2, PI / 2, 0], order: 'YXZ', uv: false });
    if (lod < 2) {
      const nr = Math.max(2, Math.round(w / (lod === 0 ? 0.3 : 0.6)));
      for (let i = 0; i <= nr; i++) P.add(new THREE.TorusGeometry(R + 0.006, 0.01, 3, ns, 2 * a0), m.dark, { pos: [-W + 2 * W * i / nr, cy, 0], rot: [0, PI / 2, PI / 2 - a0] });
      if (lod === 0) for (let i = 0; i < 8; i++) { const x = -W + 0.05 + (2 * W - 0.1) * i / 7; P.add(new THREE.BoxGeometry(0.008, 0.008, 2 * R * Math.sin(crown / 2) + 0.01), m.dark, { pos: [x, cy + R + 0.016, 0] }); }
      for (const sz of [-1, 1]) gutter(-W, W, sz * D, 0, sz);
      if (lod === 0 && o.rivets !== false) for (const sz of [-1, 1]) P.rivets(rivetLine([-W, ye + 0.01, sz * (D - 0.02)], [W, ye + 0.01, sz * (D - 0.02)], [0, 1, sz * 0.3]), { r: SPEC.rivet.bld, mat: m.dark });
    }
    // the end lunettes: brick or glazed half-moons with radial bars
    if (o.gables !== false) for (const sx of [-1, 1]) {
      const Ri = R - 0.02, f = Math.acos(Math.min(1, d / 2 / Ri)), s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.absarc(0, cy, Ri, f, PI - f, false); s.lineTo(-d / 2, 0);
      const lg = new THREE.ShapeGeometry(s, lod === 0 ? 12 : 6);
      P.add(lg, o.ends === 'glass' ? (lod === 2 ? m.glassMatt : m.glass) : m.brick, { pos: [sx * (w / 2), 0, 0], rot: [0, sx * PI / 2, 0], side: 'double' });
    }
    ridgeY = rise;
  } else if (type === 'sawtooth') {
    const n = o.teeth || 3, tw = d / n, r = tw * tp * 0.9;
    for (let i = 0; i < n; i++) {
      const z0 = -d / 2 + tw * i, z1 = z0 + tw;
      face([[-W, 0, z1], [W, 0, z1], [W, r, z0], [-W, r, z0]], [1, 0, 0], [0, 0, -1]);
      // the glazed north face, with its mullions
      P.add(new THREE.PlaneGeometry(2 * W - 0.04, r), (lod === 2 ? m.glassMatt : m.glass), { pos: [0, r / 2, z0], rot: [0, PI, 0] });
      if (lod < 2) for (let k = 0; k <= Math.round(w / 0.25); k++) P.add(new THREE.BoxGeometry(0.014, r, 0.014), m.dark, { pos: [-W + 0.02 + (2 * W - 0.04) * k / Math.round(w / 0.25), r / 2, z0 - 0.007] });
      if (lod < 2) gutter(-W, W, z1, 0, 0);
    }
    ridgeY = r;
  }
  P.sock('ridge', [0, ridgeY, 0]);
  gut.forEach((p, i) => P.sock('downpipe' + i, p, [0, -1, 0]));
  apex.forEach((p, i) => P.sock('apex' + i, p));
  P.sock('chimney0', [-w / 4, ridgeY, 0]); P.sock('chimney1', [w / 4, ridgeY, 0]);
  return P.done({ ridgeY });
}

// ================================================================ [LATTICE]
// A lattice girder from a to b (part frame): two chords of angle iron with Warren diagonals between them ('flat', the
// web in the plane through a-b and o.up), or four chords with a web on each face ('box', crane jibs and towers).
// LOD 0: every bar as geometry. LOD 1 and 2: the chords as bars, each web as one see-through card painted with the
// diagonals (the cheap girder). o: { a, b, depth (chord to chord, 0.16), width (box: 0.16), section, up ([0, 1, 0]),
// bar (0.012), mat }.
export function lattice(K, bone, o = {}) {
  const P = part(K, bone, o, 'lattice'), { THREE, m, lod } = P;
  const a = o.a || [-1, 0.3, 0], b = o.b || [1, 0.3, 0], H = o.depth || 0.16, Wd = o.width || 0.16, box = o.section === 'box', br = o.bar || 0.012, mat = o.mat || m.dark;
  const ax = V.norm(V.sub(b, a)), L = V.len(V.sub(b, a)), up0 = o.up || [0, 1, 0];
  let side = V.cross(ax, up0); if (V.len(side) < 1e-4) side = V.cross(ax, [1, 0, 0]); side = V.norm(side); const up = V.norm(V.cross(side, ax));
  // the chords' offsets in (side, up): flat: two, top and bottom; box: four corners
  const corners = box ? [[-Wd / 2, -H / 2], [Wd / 2, -H / 2], [Wd / 2, H / 2], [-Wd / 2, H / 2]] : [[0, -H / 2], [0, H / 2]];
  const at = (k, c) => V.add(V.add(V.lerp(a, b, k), V.mul(side, c[0])), V.mul(up, c[1]));
  for (const c of corners) P.rod(at(0, c), at(1, c), br * 1.1, mat, { seg: 4 });
  const faces = box ? [[0, 1], [1, 2], [2, 3], [3, 0]] : [[0, 1]];
  const nb = Math.max(1, Math.round(L / H));
  if (lod === 0) {
    for (const [i, j] of faces) for (let k = 0; k < nb; k++) {
      const p0 = at(k / nb, corners[i]), p1 = at((k + 0.5) / nb, corners[j]), p2 = at((k + 1) / nb, corners[i]);
      P.rod(p0, p1, br * 0.6, mat, { seg: 4 }); P.rod(p1, p2, br * 0.6, mat, { seg: 4 });
    }
  } else {
    lattLayer(K);
    const cm = latticeMat(K, mat);
    for (const [i, j] of faces) {
      const pts = [at(0, corners[i]), at(1, corners[i]), at(1, corners[j]), at(0, corners[j])];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, nb, 0, nb, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      P.add(g, cm, { uv: false });
    }
  }
  P.sock('a', a, V.mul(ax, -1)); P.sock('b', b, ax);
  return P.done({ length: L });
}
// the lattice card: a bay of the web (two diagonals meeting at the top chord), see-through between the bars
function lattLayer(K) {
  K.layer('concord.lattice', { alpha: true, albedo: (ctx, S) => {
    ctx.clearRect(0, 0, S, S); ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = S * 0.06; ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(0, S); ctx.lineTo(S / 2, 0); ctx.lineTo(S, S); ctx.stroke();
  } });
}
const latMats = new Map();
function latticeMat(K, base) { if (!latMats.has(base)) latMats.set(base, K.M.custom({ name: 'lattice', color: base.color, metal: base.metal, rough: base.rough, layer: 'concord.lattice', alpha: 'cutout', side: 'double' })); return latMats.get(base); }

// ================================================================ railings, ladders
// A railing along a polyline (points on the deck, y = 0 the deck): stanchions at the pitch with ball tops, a top rail and
// a mid rail. o: { points, height (SPEC.rail.bld; o.veh: SPEC.rail.veh), pitch }. LOD 2: the top rail and the end posts.
export function railing(K, bone, o = {}) {
  const P = part(K, bone, o, 'railing'), { m, lod } = P, R = SPEC.rail;
  const pts = o.points || [[-0.5, 0, 0], [0.5, 0, 0]], H = o.height || (o.veh ? R.veh : R.bld), pitch = o.pitch || R.pitch, mat = o.mat || m.dark;
  const k = o.veh ? 0.7 : 1;
  for (let s = 0; s + 1 < pts.length; s++) {
    const a = pts[s], b = pts[s + 1], L = V.len(V.sub(b, a)), n = Math.max(1, Math.round(L / pitch));
    for (let i = (s === 0 ? 0 : 1); i <= n; i++) {
      if (lod === 2 && i !== 0 && i !== n) continue;
      const p = V.lerp(a, b, i / n);
      P.rod(p, V.add(p, [0, H, 0]), R.post * k, mat, { seg: P.seg(6, 3) });
      if (lod === 0 && o.knobs !== false) P.add(K.ball(R.ball * k, 8, 6), m.brass, { pos: V.add(p, [0, H + R.ball * k * 0.6, 0]) });
    }
    P.rod(V.add(a, [0, H, 0]), V.add(b, [0, H, 0]), R.top * k, mat, { seg: P.seg(6, 3) });
    if (lod < 2) P.rod(V.add(a, [0, H * 0.5, 0]), V.add(b, [0, H * 0.5, 0]), R.mid * k, mat, { seg: P.seg(5, 3) });
  }
  return P.done();
}
// An iron ladder: two flat stiles and round rungs every 0.06, from y = 0 to height, against a wall behind it (-z).
// o: { height (1), width (0.14), cage (hoops from 0.5 up, for tall stacks), standoff (0.04) }. sockets: top.
export function ladder(K, bone, o = {}) {
  const P = part(K, bone, o, 'ladder'), { THREE, m, lod } = P, H = o.height || 1, w = o.width || 0.14, so = o.standoff === undefined ? 0.04 : o.standoff, mat = o.mat || m.dark;
  for (const s of [-1, 1]) P.add(new THREE.BoxGeometry(0.008, H, 0.022), mat, { pos: [s * w / 2, H / 2, so] });
  const nr = Math.floor(H / 0.06);
  for (let i = 1; i <= nr; i++) if (lod < 2 || i % 2 === 0) P.rod([-w / 2, i * 0.06, so], [w / 2, i * 0.06, so], lod === 2 ? 0.004 : 0.003, mat, { seg: P.seg(5, 3) });
  if (lod < 2) for (const y of [0.15, H - 0.1]) for (const s of [-1, 1]) P.rod([s * w / 2, y, so], [s * w / 2, y, 0], 0.004, mat, { seg: 4 });
  if (o.cage && lod < 2) for (let y = 0.5; y < H; y += 0.2) P.add(new THREE.TorusGeometry(w * 0.85, 0.003, 3, P.seg(12, 6), PI), mat, { pos: [0, y, so], rot: [-PI / 2, 0, 0] });
  P.sock('top', [0, H, so]);
  return P.done();
}

// ================================================================ banners, flags, the gear emblem
// The Concord's gear: a brass toothed ring round a disc of team colour with a brass hub, on a dark backing plate.
// Faces +z. o: { size (diameter 0.2), teeth (12) }. For gables, gates, the Bellwether's banner.
export function emblem(K, bone, o = {}) {
  const P = part(K, bone, o, 'emblem'), { THREE, m, lod } = P, D = o.size || 0.2, R = D / 2, T = o.teeth || 12;
  if (lod === 2) { P.add(new THREE.CircleGeometry(R, 8), m.brass, { pos: [0, 0, 0.004] }); return P.done(); }
  // (LOD 1: the toothed ring as a flat shape facing out, one tooth in two)
  if (lod === 1) {
    const sh = new THREE.Shape(), Tn = Math.max(6, T >> 1);
    for (let i = 0; i < Tn * 2; i++) { const a = i / (Tn * 2) * TAU, r = i % 2 ? R : R * 0.84; if (i) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(r, 0); }
    const h = new THREE.Path(); h.absarc(0, 0, R * 0.56, 0, TAU, true); sh.holes.push(h);
    P.add(new THREE.ShapeGeometry(sh, 6), m.brass, { pos: [0, 0, D * 0.04] });
  } else { const g = K.gear(R, R * 0.82, T, D * 0.08, R * 0.55, 12); P.add(g, m.brass, { pos: [0, 0, D * 0.04] }); }
  P.add(new THREE.CircleGeometry(R * 0.56, P.seg(20, 8)), m.paint, { pos: [0, 0, D * 0.03] });
  P.add(K.cyl(R * 0.18, R * 0.18, D * 0.1, P.seg(12, 6)), m.brass, { pos: [0, 0, D * 0.05], rot: [PI / 2, 0, 0] });
  if (lod === 0) P.add(new THREE.CircleGeometry(R * 1.02, 24), m.dark, { pos: [0, 0, 0.001] });
  return P.done();
}
// An awning over a shop front or a window: canvas in the owner's colour on an iron frame, sloping out and down from
// the wall (wall at z = 0, its top edge at y = 0), a scalloped valance along the front. o: { w (0.6), d (0.2, how far
// it reaches out), drop (0.08, how far it falls over that), valance (0.04) }.
export function awning(K, bone, o = {}) {
  const P = part(K, bone, o, 'awning'), { THREE, m, lod } = P, w = o.w || 0.6, d = o.d || 0.2, dr = o.drop || 0.08, vh = o.valance === undefined ? 0.04 : o.valance;
  const L = Math.hypot(d, dr), a = Math.atan2(dr, d);
  P.add(new THREE.PlaneGeometry(w, L), m.cloth, { pos: [0, -dr / 2, d / 2], rot: [a - PI / 2, 0, 0], side: 'double' });
  // the valance: a strip hanging from the front edge, scalloped at LOD 0 (none at LOD 2)
  if (vh && lod < 2) {
    const sh = new THREE.Shape(), n = lod === 0 ? Math.max(3, Math.round(w / 0.07)) : 1;
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, -vh);
    for (let i = n; i > 0; i--) { const x0 = -w / 2 + w * i / n, x1 = -w / 2 + w * (i - 1) / n; if (n > 1) sh.quadraticCurveTo((x0 + x1) / 2, -vh * 1.6, x1, -vh); else sh.lineTo(x1, -vh); }
    sh.closePath();
    P.add(new THREE.ShapeGeometry(sh, 3), m.cloth, { pos: [0, -dr, d], side: 'double' });
  }
  if (lod < 2) for (const sx of [-1, 1]) P.rod([sx * (w / 2 - 0.01), -dr - 0.06, 0], [sx * (w / 2 - 0.01), -dr, d], 0.004, m.dark, { seg: 4 });
  P.sock('front', [0, -dr - vh, d]);
  return P.done();
}
// Bunting: a line from a to b sagging by o.sag (0.06), small pennants in the owner's colour and cream in turn along
// it (every o.pitch 0.09). o: { a, b, sag, pitch, size (0.06) }.
export function bunting(K, bone, o = {}) {
  const P = part(K, bone, o, 'bunting'), { THREE, m, lod } = P, a = o.a || [-0.5, 1, 0], b = o.b || [0.5, 1, 0], sag = o.sag === undefined ? 0.06 : o.sag;
  const L = V.len(V.sub(b, a)), n = Math.max(2, Math.round(L / (o.pitch || 0.09))), sz = o.size || 0.06;
  const at = (t) => V.add(V.lerp(a, b, t), [0, -4 * sag * t * (1 - t), 0]);
  if (lod === 0) for (let i = 0; i < 6; i++) { const p0 = at(i / 6), p1 = at((i + 1) / 6); P.rod(p0, p1, 0.002, m.rope || m.dark, { seg: 3 }); }
  const dir = V.norm(V.sub(b, a)), yaw = Math.atan2(-dir[2], dir[0]);
  for (let i = 0; i < n; i++) {
    if (lod === 2 && i % 2) continue;
    const p = at((i + 0.5) / n), tri = new THREE.Shape([[-sz / 2, 0], [sz / 2, 0], [0, -sz * 1.3]].map((q) => new THREE.Vector2(...q)));
    P.add(new THREE.ShapeGeometry(tri), i % 2 ? m.cream : m.cloth, { pos: p, rot: [0, yaw, 0], side: 'double' });
  }
  return P.done();
}
// A banner (o.kind 'hang': hung from a bar on a bracket off a wall, falling in a few soft folds to a swallowtail) or a
// flag on a staff ('flag': a pole with a ball finial, the flag a strip of bones that wave). Both in team colour with the
// brass gear on them and a cream border. o: { kind, w (0.3), h (0.5 hanging; 0.24 flag), pole (flag staff height 1.2),
// segments (flag bones, 5), pennant (true: a long pennant tapering to a point, plain in the owner's colour, as a tower
// flies one) }. bones: flag0.. (each turns about y: pose(B, t) waves them in a travelling wave).
export function banner(K, bone, o = {}) {
  const kind = o.kind || 'hang', P = part(K, bone, o, kind === 'flag' ? 'flag' : 'banner'), { THREE, m, lod } = P;
  if (kind === 'hang') {
    const w = o.w || 0.3, h = o.h || 0.5, cloth = bannerMat(K, 'hang', w / h), nx = lod === 0 ? 8 : lod === 1 ? 4 : 1, ny = lod === 0 ? 6 : 2;
    // the bar and its brackets off the wall (wall at z = 0)
    P.rod([-w / 2 - 0.03, 0, 0.06], [w / 2 + 0.03, 0, 0.06], 0.006, m.dark, { seg: P.seg(6, 4) });
    if (lod < 2) for (const s of [-1, 1]) { P.rod([s * w / 2, 0, 0], [s * w / 2, 0, 0.06], 0.005, m.dark, { seg: 4 }); if (lod === 0) P.add(K.ball(0.01, 6, 4), m.brass, { pos: [s * (w / 2 + 0.035), 0, 0.06] }); }
    // the cloth: folds across, a swallowtail cut at the bottom
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, x = (u - 0.5) * w, cut = v === 1 ? Math.abs(u - 0.5) * 2 : 0;
      const y = -h * v * (1 - 0 * cut) + (v === 1 ? h * 0.18 * (1 - cut) : 0);
      pos.push(x, y, 0.065 + Math.sin(u * PI * 3) * 0.012 * v); uv.push(u, 1 - (v === 1 ? 1 - 0.18 * (1 - cut) : v));
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    P.add(g, cloth, { uv: false });
    P.sock('bar', [0, 0, 0.06]);
    return P.done();
  }
  // the flag on its staff
  const H = o.pole || 1.2, w = o.w || 0.36, h = o.h || 0.24, nb = o.segments || 5, cloth = o.pennant ? null : bannerMat(K, 'flag', w / h);
  P.rod([0, 0, 0], [0, H, 0], 0.012, m.dark, { seg: P.seg(8, 4), r2: 0.008 });
  // (the finial and the foot are a few pixels from the game camera: full only at LOD 0)
  if (lod < 2) P.add(lod === 0 ? K.ball(0.02, 8, 6) : K.ball(0.02, 4, 2), m.brass, { pos: [0, H + 0.015, 0] });
  if (lod === 0) P.add(K.cyl(0.03, 0.04, 0.04, 10), m.dark, { pos: [0, 0.02, 0] });
  const segs = []; let prev = null;
  for (let k = 0; k < nb; k++) segs.push(prev = P.pivot('flag' + k, k === 0 ? [0.012, H - 0.02, 0] : [w / nb, 0, 0], prev));
  for (let k = 0; k < nb; k++) {
    if (o.pennant) {
      // a trapezoid a segment long, narrowing about the pennant's centre line to the point
      const h0 = h * (1 - k / nb), h1 = h * (1 - (k + 1) / nb) + 0.004, sw = w / nb + 0.002, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, -h / 2 + h0 / 2, 0, sw, -h / 2 + h1 / 2, 0, sw, -h / 2 - h1 / 2, 0, 0, -h / 2 - h0 / 2, 0], 3));
      g.setIndex([0, 3, 1, 1, 3, 2]); g.computeVertexNormals();
      P.add(g, m.paint, { at: segs[k], side: 'double' });
      continue;
    }
    const g = new THREE.PlaneGeometry(w / nb + 0.002, h, 1, 1); g.translate(w / nb / 2, -h / 2, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (k + uv.getX(i)) / nb);
    P.add(g, cloth, { at: segs[k], uv: false, side: 'double' });
  }
  const pose = (B, t = 0) => { for (let k = 0; k < nb; k++) move.turn(B, segs[k].bone, 'y', 0.22 * Math.sin(t * TAU - k * 0.9) * (k ? 1 : 0.5)); };
  P.sock('top', [0, H, 0]);
  return P.done({ pose, bones: P.bones });
}
// The banner cloth: the owner's colour (the team mask) with a cream border and the Concord's crest (crest.js, the same
// art as the interface's) on a cream roundel. The texture is stretched over the whole cloth, so the crest is painted
// squeezed by the cloth's shape (aspect = width / height) and is round on the cloth; a layer for each shape, the
// aspect rounded to a step of 4% (so no crest is more than 2% out of round). A flag carries it in its middle, a hanging banner in its upper part, above the
// swallowtail. The crest keeps its own colours out of the team mask: brass and red read on every player's colour, and
// the cream roundel and the cog's dark rim part it from a field of like colour (the gold player's).
function bannerLayer(K, kind, aspect) {
  const q = Math.round(Math.log(aspect) / Math.log(1.04)), a = Math.pow(1.04, q), name = 'concord.banner.' + kind + '.' + q;
  const paint = (ctx, S, team) => {
    // the border: the same width on the cloth on every side (a twentieth of its shorter side)
    const bw = 0.05 * Math.min(a, 1), bx = bw / a, by = bw;
    ctx.fillStyle = team ? '#000' : '#e8dfc6'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#fff'; ctx.fillRect(S * bx, S * by, S * (1 - 2 * bx), S * (1 - 2 * by));
    // the crest: D across on the cloth (as a fraction of its height), at (cx, cy) in the texture
    const D = kind === 'flag' ? 0.68 : 0.8 * a, cx = 0.5, cy = kind === 'flag' ? 0.5 : Math.max(D * 0.62, 0.38);
    const dw = D / a * S, dh = D * S, x = cx * S - dw / 2, y = cy * S - dh / 2;
    // the roundel under it, a little wider than the cog's teeth
    ctx.beginPath(); ctx.ellipse(cx * S, cy * S, dw * 0.53, dh * 0.53, 0, 0, TAU); ctx.fillStyle = team ? '#000' : '#e8dfc6'; ctx.fill();
    ctx.lineWidth = Math.max(1, dh * 0.012); ctx.strokeStyle = team ? '#000' : '#5a4328'; ctx.stroke();
    paintCrest(ctx, 'concord', x, y, dw, dh, team ? { mask: '#000' } : {});
  };
  K.layer(name, { albedo: (c, S) => paint(c, S, false), team: (c, S) => paint(c, S, true) });
  return name;
}
const banMat = new Map();
// bannerCloth(K, kind ('flag' | 'hang'), aspect): the cloth material of a flag or banner of that shape, for a model
// that builds its own cloth (its UVs 0..1 over the whole cloth, v = 1 at the top)
export function bannerCloth(K, kind, aspect) { return bannerMat(K, kind, aspect); }
// crestCard(K): the Concord's crest on a cream roundel as a round cut-out card (map a square 0..1 onto it), for a
// crest fixed on something that is not a flag of bannerCloth's
export function crestCard(K) {
  if (banMat.has('crest')) return banMat.get('crest');
  const layer = K.layer('concord.crest', { alpha: true, albedo: (ctx, S) => {
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.49, 0, TAU); ctx.fillStyle = '#e8dfc6'; ctx.fill();
    ctx.lineWidth = S * 0.012; ctx.strokeStyle = '#5a4328'; ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.482, 0, TAU); ctx.stroke();
    paintCrest(ctx, 'concord', S * 0.05, S * 0.05, S * 0.9, S * 0.9);
  } });
  banMat.set('crest', K.M.custom({ name: 'crest', color: 0xffffff, rough: 0.9, layer, alpha: 'cutout', side: 'double' }));
  return banMat.get('crest');
}
function bannerMat(K, kind, aspect) {
  const name = bannerLayer(K, kind, aspect);
  if (!banMat.has(name)) banMat.set(name, K.M.custom({ name: name.slice(8), color: 0xffffff, rough: 0.95, layer: name, team: 1, side: 'double' }));
  return banMat.get(name);
}

// ================================================================ hazard stripes
// hazard(K, w, h, pitch): the painted half of a hazard-striped panel w x h (in its xy plane, centred), as one flat
// geometry of 45-degree stripes `pitch` apart (each stripe half the pitch wide), cut to the panel's edges. Lay it on a
// black panel in the owner's colour: doors, buffers, a crane's ends.
export function hazard(K, w, h, pitch = 0.16) {
  const THREE = K.THREE, shapes = [], x0 = -w / 2, y0 = -h / 2;
  // a stripe is the band c <= (x - x0) + (y - y0) <= c + pitch / 2 cut to the rectangle
  const clip = (poly, f) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return out; };
  const s = pitch * Math.SQRT2;
  for (let c = -s; c < w + h; c += s) {
    let p = [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
    p = clip(p, (q) => (q[0] - x0) + (q[1] - y0) - c); p = clip(p, (q) => c + s / 2 - ((q[0] - x0) + (q[1] - y0)));
    if (p.length >= 3) shapes.push(new THREE.Shape(p.map((q) => new THREE.Vector2(q[0], q[1]))));
  }
  return new THREE.ShapeGeometry(shapes);
}
