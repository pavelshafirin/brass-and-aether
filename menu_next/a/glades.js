// The Court's own places in its wood, one for each of the menu's pages that has a Court stop (cams.js): the war-glade
// where its warriors muster before a Glade Court and the war-stone (Skirmish), the Oracle's loom in a hollow among the
// trees (Settings), the training ring of standing stones where Thornspears spar and Archers shoot at a straw target
// (Tutorial). Each is a clearing kept free of trees (forest.js, through layout.js's COURT_GLADES) with a mossy floor
// (land.js), its people and buildings the game's own models drawn by rigs.js, and a few things made here.
import * as K from '../../view3d_demo/kit.js';
import { builder } from './build.js';
import { shownOf } from './fade.js';
import { rigSource, unitScale, TEAM } from './cast.js';
import { standIn } from '../../view3d/actors.js';
import { SITE, COURT_GLADES, GLADE_SHROOMS } from './layout.js';
import * as GL from './models/glade.js';
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;

export function makeGlades(ctx) {
  const { heightAt: H, rigs, data, glows } = ctx, B = builder(), group = new THREE.Group(), R = K.rng(311), loomG = new THREE.Group(), loomOn = [];
  group.name = 'glades';
  const mat = { stone: M.stone({ color: 0x8c9088 }), moss: M.moss({ color: 0x5a7a3a }), bark: M.bark({ rep: [1, 1] }), barkD: M.bark({ rep: [1, 1], color: 0x46362a }),
    straw: new THREE.MeshStandardMaterial({ color: 0xc8a860, roughness: 1, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 2, 2), bumpScale: 3 }),
    paintR: M.cloth(0x9a2a22), paintW: M.cloth(0xe8e0c8), cloth: M.cloth(0x8a2420), clothG: M.cloth(0x3e6a34),
    thread: new THREE.MeshStandardMaterial({ color: 0x223018, roughness: 0.6, emissive: 0xc8ffb0, emissiveIntensity: 0.25 }),
    // sap in the war-stone's carved lines and the lanternshrooms' caps: pale by day, glowing at night (update)
    sap: K.lampMat(0x9dffb0, 0.15, 2.4), cap: K.lampMat(0xffd880, 0.06, 2.2), stem: new THREE.MeshStandardMaterial({ color: 0x76684e, roughness: 0.95 }),
    capTop: new THREE.MeshStandardMaterial({ color: 0x7a5630, roughness: 0.8, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 2, 2), bumpScale: 3 }) };
  mat.sap.color.set(0xd8e8c8); mat.sap.roughness = 0.6; mat.sap.metalness = 0; mat.cap.color.set(0x5e4e36); mat.cap.roughness = 0.9; mat.cap.metalness = 0;
  // a unit or building of the game, standing still or at a clip of its own; returns the instance
  const live = {};
  const put = (id, x, z, yaw, o = {}) => {
    const src = rigSource(id, data, standIn), b = !!(data.buildings && data.buildings[id]), key = 'm:' + id;
    rigs.load(key, src.load, { kind: src.kind, kindId: id, src: src.src, scale: b ? 1.15 : unitScale(id, data), lodPx: b ? [700, 150] : [240, 50] });
    const inst = rigs.add(key, { x, y: H(x, z) + (o.dy || 0), z, yaw, team: TEAM.court, clip: o.clip || 'idle', seed: R(), rate: o.rate || 1 });
    if (o.live) live[id] = { rig: true, inst, root: { position: { x, y: inst.y, z }, rotation: { y: yaw } } };
    return inst;
  };
  const toward = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  // one of the glades' own models (models/glade.js), drawn at the size it is made (its key the model's own name:
  // the bake worker finds the model by it)
  const GSRC = new URL('./models/glade.js', import.meta.url).href;
  const prop = (key, x, z, yaw, o = {}) => { rigs.load(key, GL[key], { src: GSRC, scale: 1, lodPx: o.lodPx || [420, 80] });
    return rigs.add(key, { x, y: H(x, z) + (o.dy || 0), z, yaw, team: TEAM.court, seed: R(), shadow: o.shadow !== false }); };
  // the woodland floor of a glade: old roots breaking the surface and field stones in the litter round its edge, none
  // on the line from its middle to the camera that visits it, nor where something stands (keep: [x, z, r] ...)
  const floor = (cx, cz, r, cam, keep = [], n = 7) => {
    const seg = (x, z) => { const dx = cam[0] - cx, dz = cam[1] - cz, L2 = dx * dx + dz * dz, k = Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / L2)); return Math.hypot(x - cx - dx * k, z - cz - dz * k); };
    for (let i = 0, put = 0; i < 60 && put < n; i++) { const a = R() * TAU, rr = r * (0.5 + R() * 0.5), x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      if (seg(x, z) < 1.6 || keep.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) continue;
      prop(put % 3 === 2 ? 'stones' : 'roots', x, z, R() * TAU, { dy: -0.02 }); put++; } };
  // a stone weathered round its corners
  const slab = (w, h, d, seed) => { const g = K.box(w, h, d, Math.min(w, d) * 0.25, 3), p = g.attributes.position, n = K.noise2(seed, 4);
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), f = 0.88 + n(x * 4 + 3, y * 3 + z * 4) * 0.24; p.setXYZ(k, x * f, y, z * f); }
    g.computeVertexNormals(); return g; };

  // ---- the war-glade: the Glade Court at its head, a war-stone before it with the Concord's town scratched on its
  // top and pebbles for the armies, Thornspears drawn up in a line and Archers behind them, the Court's banner
  { const W = SITE.warglade, hy = H(W.x, W.z), face = W.yaw;
    const fx = Math.sin(face), fz = Math.cos(face), sx = Math.cos(face), sz = -Math.sin(face);   // forward (toward the camera) and across
    put('glade', W.x - fx * 3.2, W.z - fz * 3.2, face, { live: true });
    const tx = W.x + fx * 0.6, tz = W.z + fz * 0.6, ty = H(tx, tz);
    const stone = prop('warstone', tx, tz, face, { lodPx: [400, 80] });
    // the river and the ridge scratched on its top in light lines, and the armies as pebbles
    for (let i = 0; i < 8; i++) { const u = -0.8 + i * 0.22, w = Math.sin(i * 1.3) * 0.12; B.box(mat.sap, 0.2, 0.005, 0.018, { p: [tx + sx * u + fx * w, ty + 0.87, tz + sz * u + fz * w], r: [0, face + Math.PI / 2 + Math.cos(i) * 0.4, 0], s: [1, 1, 1] }); }
    for (let i = 0; i < 9; i++) { const a = (R() - 0.5) * 1.5, b = (R() - 0.5) * 0.9, red = i < 4; B.geo(red ? mat.paintR : mat.clothG, new THREE.SphereGeometry(0.045, 8, 6), { p: [tx + sx * a + fx * b * 0.5, ty + 0.88, tz + sz * a + fz * b * 0.5], s: [1, 0.6, 1] }); }
    // the line: four Thornspears abreast, three Archers behind, turned three-quarters toward whoever comes down the
    // glade (the Skirmish stop's camera, cams.js), the stone at their shoulder: faces and spears, not backs
    const cx = W.x + fx * 7.6 + sx * 0.9, cz = W.z + fz * 7.6 + sz * 0.9;
    for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 1.05, x = W.x + fx * 2.6 + sx * a, z = W.z + fz * 2.6 + sz * a; put('sentinel', x, z, toward(x, z, cx, cz) + 0.7 + (R() - 0.5) * 0.15); }
    for (let i = 0; i < 3; i++) { const a = (i - 1) * 1.3, x = W.x + fx * 3.9 + sx * a, z = W.z + fz * 3.9 + sz * a; put('archer', x, z, toward(x, z, cx, cz) + 0.6 + (R() - 0.5) * 0.2); }
    put('oracle', tx - sx * 1.5 - fx * 0.4, tz - sz * 1.5 - fz * 0.4, face + 0.9);
    // the banner: the Court's standard on a peeled ash pole (models/glade.js)
    const bx = W.x - sx * 2.6 - fx * 1.4, bz = W.z - sz * 2.6 - fz * 1.4;
    prop('warbanner', bx, bz, face);
    floor(W.x, W.z, 7.5, [W.x + fx * 7.6, W.z + fz * 7.6], [[W.x - fx * 3.2, W.z - fz * 3.2, 2.6], [bx, bz, 0.8], [tx, tz, 1.4], [W.x + fx * 3.2, W.z + fz * 3.2, 2.6]], 9);
    glows.tie(glows.add(tx, ty + 1.3, tz, 0xffd890, 0.5, 1), stone);
  }

  // ---- the Oracle's loom: a warp-weighted loom of two living ash posts (models/glade.js) in a hollow of the wood. The
  // cloth is woven from the top down: a length of the Court's red hangs under the beam, and below it the warp of pale
  // glowing thread runs down to the stones that weight it, every other thread drawn forward to the heddle rod. The
  // Oracle stands at its side, turned from the work toward whoever has come; a stump with spindles beside her.
  { const L = SITE.loom, face = L.yaw, fx = Math.sin(face), fz = Math.cos(face), sx = Math.cos(face), sz = -Math.sin(face), y0 = H(L.x, L.z);
    // (what is strung on the loom, its warp threads and the cloth on its beam, is a mesh of its own tied to the loom:
    // where the Codex's line of sight leaves the loom out, they go with it and do not hang in the air, fade.js shownOf)
    const loomR = prop('loom', L.x, L.z, face, { lodPx: [500, 100] }), BL = builder(); loomOn.push(loomR);
    const at = (u, y, v) => [L.x + sx * u + fx * v, y0 + y, L.z + sz * u + fz * v];
    for (let i = 0; i < 40; i++) { const u = -0.74 + i * 0.038, wu = -0.75 + Math.round((u + 0.75) / 0.15) * 0.15;
      if (i % 2) { BL.beam(mat.thread, at(u, 1.92, 0.0), at(u, 1.165, 0.2), 0.0025); BL.beam(mat.thread, at(u, 1.165, 0.2), at(wu, 0.36, 0.0), 0.0025); }
      else BL.beam(mat.thread, at(u, 1.92, 0.0), at(wu, 0.36, 0.0), 0.0025); }
    // the woven part under the beam: the Court's red with bands of moss green and gold and a row of leaf lozenges,
    // the weft still loose at its foot
    const wc = document.createElement('canvas'); wc.width = 256; wc.height = 96; const g2 = wc.getContext('2d');
    g2.fillStyle = '#7a1e1a'; g2.fillRect(0, 0, 256, 96);
    for (const [y, h, c] of [[4, 6, '#3e6a34'], [14, 2, '#c8a040'], [70, 2, '#c8a040'], [76, 7, '#3e6a34']]) { g2.fillStyle = c; g2.fillRect(0, y, 256, h); }
    g2.fillStyle = '#d8c070'; for (let i = 0; i < 12; i++) { const cx = 11 + i * 21.3; g2.beginPath(); g2.moveTo(cx, 26); g2.lineTo(cx + 8, 42); g2.lineTo(cx, 58); g2.lineTo(cx - 8, 42); g2.closePath(); g2.fill(); }
    g2.fillStyle = '#3e6a34'; for (let i = 0; i < 12; i++) { const cx = 11 + i * 21.3; g2.fillRect(cx - 1.5, 38, 3, 8); }
    g2.globalAlpha = 0.16; g2.fillStyle = '#000'; for (let x = 0; x < 256; x += 2) g2.fillRect(x, 0, 1, 96); for (let y = 0; y < 96; y += 2) g2.fillRect(0, y, 256, 1);
    g2.globalAlpha = 1; g2.clearRect(0, 90, 256, 6); for (let x = 0; x < 256; x += 3) { g2.fillStyle = '#7a1e1a'; g2.fillRect(x, 88, 1, 3 + (x * 7 % 5)); }
    const wt = new THREE.CanvasTexture(wc); wt.colorSpace = THREE.SRGBColorSpace; wt.anisotropy = 4;
    const woven = new THREE.MeshStandardMaterial({ map: wt, roughness: 0.95, side: THREE.DoubleSide, alphaTest: 0.5 });
    { const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.58), woven); wm.position.set(...at(0, 2.08, 0.0)); wm.rotation.y = face; wm.castShadow = wm.receiveShadow = true; loomG.add(wm); }
    BL.build(loomG); group.add(loomG);   // (its own mesh: the builder lays its own UVs)
    const ox = L.x + fx * 1.05 + sx * 1.15, oz = L.z + fz * 1.05 + sz * 1.15, cam = [L.x + fx * 4.6 + sx * 0.9, L.z + fz * 4.6 + sz * 0.9];
    const yl = toward(ox, oz, L.x, L.z), yc = toward(ox, oz, cam[0], cam[1]);
    put('oracle', ox, oz, yl + Math.atan2(Math.sin(yc - yl), Math.cos(yc - yl)) * 0.62, { clip: 'cast_wisp', rate: 0.35 });
    const st = [L.x + fx * 0.5 - sx * 1.7, L.z + fz * 0.5 - sz * 1.7];
    B.geo(mat.bark, K.cyl(0.26, 0.3, 0.42, 12), { p: [st[0], H(st[0], st[1]) + 0.2, st[1]] });
    for (let i = 0; i < 3; i++) B.geo(i === 1 ? mat.clothG : mat.paintW, K.cyl(0.05, 0.05, 0.14, 10), { p: [st[0] + (i - 1) * 0.12, H(st[0], st[1]) + 0.48, st[1] + (i % 2) * 0.06] });
    glows.tie(glows.add(L.x, y0 + 1.4, L.z, 0xc8ffb0, 0.6, 1), loomR); glows.add(ox, y0 + 1.5, oz, 0xd8ffc0, 0.3, 2);
    // (on the ground where each stands: at the loom's own height, one over the falling ground hung in the air)
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, r = 2.6 + R() * 0.8, x = L.x + Math.cos(a) * r, z = L.z + Math.sin(a) * r; glows.add(x, H(x, z) + 0.15, z, 0x6affd0, 0.22, 1); }
    floor(L.x, L.z, 4.6, cam, [[L.x, L.z, 1.6], [st[0], st[1], 0.7], [ox, oz, 0.8]], 6);
  }

  // ---- the training ring: standing stones round a trodden floor, two Thornspears at the spear drill, an Archer
  // loosing at a straw target, a Sprig keeping the tally
  { const T = SITE.ring, y0 = H(T.x, T.z);
    for (let i = 0; i < 9; i++) { if (i === 2) continue; const a = i / 9 * TAU + 0.2, x = T.x + Math.cos(a) * 3.9, z = T.z + Math.sin(a) * 3.9;   // (a gap toward the camera: the stone at +z, i = 2. The gap was left at i = 6, on the far side, and the stone in it stood square to the camera with its back to the dusk sun and the moon, a black slab filling the near view)
      prop('pillar', x, z, -a + Math.PI / 2 + (R() - 0.5) * 0.5, { lodPx: [380, 70] }); }
    floor(T.x, T.z, 8.2, [T.x + 1.2, T.z + 7.5], [[T.x, T.z, 4.6]], 8);
    const a1 = [T.x - 0.8, T.z - 0.2], a2 = [T.x + 0.8, T.z + 0.3];
    put('sentinel', a1[0], a1[1], toward(a1[0], a1[1], a2[0], a2[1]), { clip: 'attack', rate: 0.8 });
    put('sentinel', a2[0], a2[1], toward(a2[0], a2[1], a1[0], a1[1]), { clip: 'attack', rate: 0.75 });
    const tg = [T.x + 2.2, T.z - 2.4], ar = [T.x - 2.3, T.z + 1.6];
    put('archer', ar[0], ar[1], toward(ar[0], ar[1], tg[0], tg[1]), { clip: 'attack', rate: 0.6 });
    put('sprig', T.x + 0.3, T.z + 2.6, toward(T.x + 0.3, T.z + 2.6, T.x, T.z));
    // the target: a bound straw boss on a tripod of poles, a painted face
    const ty = H(tg[0], tg[1]), fa = toward(tg[0], tg[1], ar[0], ar[1]);
    for (let k = 0; k < 3; k++) { const a = fa + Math.PI + (k - 1) * 0.9, bx = tg[0] + Math.sin(a) * 0.35, bz = tg[1] + Math.cos(a) * 0.35; B.beam(mat.barkD, [bx, ty - 0.05, bz], [tg[0], ty + 1.25, tg[1]], 0.025, { round: true }); }
    B.geo(mat.straw, K.cyl(0.42, 0.42, 0.22, 20), { p: [0, 0, 0], r: [Math.PI / 2, 0, 0], m: new THREE.Matrix4().makeRotationY(fa).setPosition(tg[0], ty + 0.95, tg[1]) });
    const ox = Math.sin(fa) * 0.115, oz = Math.cos(fa) * 0.115;
    B.geo(mat.paintW, K.cyl(0.3, 0.3, 0.01, 20), { p: [0, 0, 0], r: [Math.PI / 2, 0, 0], m: new THREE.Matrix4().makeRotationY(fa).setPosition(tg[0] + ox, ty + 0.95, tg[1] + oz) });
    B.geo(mat.paintR, K.cyl(0.12, 0.12, 0.012, 16), { p: [0, 0, 0], r: [Math.PI / 2, 0, 0], m: new THREE.Matrix4().makeRotationY(fa).setPosition(tg[0] + ox * 1.05, ty + 0.95, tg[1] + oz * 1.05) });
  }

  // the Moonwell's glade (the well itself is life.js's, its pool court.js's): the same floor round it
  { const mw = SITE.moonwell; floor(mw.x, mw.z, 5.6, [mw.x - 3.9, mw.z + 3.5], [[mw.x, mw.z, 2.4]], 6); }

  // ---- the night: lanternshrooms round each glade's rim (a cluster of three to five, their caps lit from within,
  // their light on the floor laid by main.js from the same places) and fireflies drifting over each clearing
  // (each a fungus, not a toy: a stem swelling to a bulb at its foot, a tawny cap domed and then flaring to a thin rim,
  // its edge wavering, and under it the gills, which are what glows at night; by day the gills are dun and the cap brown.
  // The smooth cream half-spheres on cream posts read beside the Boar and round the Moonwell as toadstools from a toy box)
  const lathe = (pts, seg, wob, seed) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), k = 1 + wob * (Math.sin(a * 3 + seed) * 0.6 + Math.sin(a * 7 + seed * 2.3) * 0.4); P.setX(i, x * k); P.setZ(i, z * k); }
    g.computeVertexNormals(); return g; };
  const STEM = [[0.001, 0], [0.05, 0.005], [0.052, 0.03], [0.036, 0.08], [0.029, 0.5], [0.025, 1]], TOP = [[0.142, -0.006], [0.14, 0.004], [0.125, 0.03], [0.095, 0.056], [0.05, 0.074], [0.001, 0.078]], GILL = [[0.02, -0.028], [0.05, -0.026], [0.1, -0.018], [0.141, -0.006]];   // (each from its foot up, so its outside faces out)
  for (const [x, z] of GLADE_SHROOMS) { const y = H(x, z), n = 3 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) { const a = R() * TAU, r = i ? 0.12 + R() * 0.25 : 0, mx = x + Math.cos(a) * r, mz = z + Math.sin(a) * r, my = H(mx, mz), s = i ? 0.45 + R() * 0.4 : 1, h = 0.32 * s, sd = R() * 6;
      const lx = (R() - 0.5) * 0.25, lz = (R() - 0.5) * 0.25, tip = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(lx, 0, lz));
      B.geo(mat.stem, lathe(STEM.map(([rr, yy]) => [rr * s * 0.75, yy < 0.1 ? yy * s : yy * h]), 8, 0.06, sd), { p: [mx, my - 0.01, mz], r: [lx, 0, lz] });
      const cp = [mx + tip.x, my + tip.y - 0.01, mz + tip.z], cr = [lx * 0.6 + (R() - 0.5) * 0.2, R() * TAU, lz * 0.6 + (R() - 0.5) * 0.2];
      B.geo(mat.capTop, lathe(TOP, 14, 0.05, sd), { p: cp, r: cr, s: [s, s * (0.8 + R() * 0.4), s] });
      B.geo(mat.cap, lathe(GILL, 14, 0.05, sd), { p: cp, r: cr, s: [s, s, s] }); }
    glows.stand(glows.add(x, y + 0.28, z, 0xffd890, 0.45, 1)); }
  for (const [gx, gz, gr] of COURT_GLADES) for (let i = 0; i < 14; i++) { const a = R() * TAU, r = gr * (0.3 + R() * 0.7), x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r;
    glows.add(x, H(x, z) + 0.5 + R() * 1.6, z, 0xd8ff90, 0.14 + R() * 0.08, 2); }

  B.build(group);
  ctx.scene.add(group);
  // (the glades' own small things only when the camera is in the wood near them: from the home views they are specks)
  const gc = COURT_GLADES.concat([[SITE.moonwell.x, SITE.moonwell.z, 5.2]]);
  const near = (p) => { group.visible = gc.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < 20 + r); };
  return { group, live, near, update(t, L) { loomG.visible = loomOn.every((o) => shownOf(o) > 0.5); mat.sap.userData.set(L.night); mat.cap.userData.set(L.night); mat.thread.emissiveIntensity = 0.25 + L.night * 0.9; } };
}
