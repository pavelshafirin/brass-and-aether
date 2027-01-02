// The contested valley: the old stone bridge that carries the road over the river (the border runs down the middle
// of it: a Concord sentry box at the west end, a Court waystone at the east), and the commander's knoll south of it,
// a rise crowned by a ring of old watch-stones where a field command post has been set up: a map table with the
// valley drawn on it, a telescope on its tripod, a bell tent, a lantern, a flagstaff that flies the player's colours.
import * as K from '../../view3d_demo/kit.js';
import { builder, frame } from './build.js';
import { SITE, riverX, riverW, WATER_Y } from './layout.js';
import { BRIDGE } from './plan.js';
import { halfBelowHigh } from './layout.js';
import { makeDeadland } from './deadland.js';
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;

export function makeValley(ctx) {
  const { heightAt, glows, lamps, smoke } = ctx, B = builder(), group = new THREE.Group(), R = K.rng(23);
  const mat = { stone: M.stone({ color: 0x9a9284 }), stoneD: M.stone({ color: 0x7e776c }), wood: M.wood(), woodD: M.wood({ color: 0x4e3524 }), dark: M.darkIron(), brass: M.brass(),
    canvas: M.cloth(0xc8bc9c), canvasD: M.cloth(0x9a8e70), moss: M.moss(), red: M.paint(0x8a2a22, { rough: 0.6 }), white: M.paint(0xd8d4c8, { rough: 0.8, metal: 0 }),
    // (the watch-stones are rough field stones, not dressed blocks: the ashlar layer read as brick pillars close up)
    rock: M.moss({ color: 0x9a948a, rough: 0.95, bump: 6 }),   // (the demo kit's mottle and rough maps: weathered, no courses)
    gravel: new THREE.MeshStandardMaterial({ color: 0x7a7266, roughness: 1, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 2, 2), bumpScale: 3 }) };

  // ---- the old stone bridge on the High Street's axis: four arches on three piers with cutwaters; the river arch
  // nearest the Court's bank is down (plan.js BRIDGE.gap), so the deck stops short at a broken edge on either side
  const bz = SITE.bridge.z, x0 = BRIDGE.x0, x1 = BRIDGE.x1, deck = BRIDGE.deck, wD = 3.2, [gA, gB] = BRIDGE.gap;
  { const spans = [[-6.4, -2.0], [-1.0, 3.6], [4.6, 9.2], [10.2, 14.8]], cy = (a, b) => deck - 0.5 - (b - a) / 2;
    for (const [s0, s1] of [[x0, gA], [gB, x1]]) {
      const sh = new THREE.Shape([new THREE.Vector2(s0, -2.4), new THREE.Vector2(s1, -2.4), new THREE.Vector2(s1, deck), new THREE.Vector2(s0, deck)]);
      for (const [a, b] of spans) { if (a < s0 || b > s1) continue; const c = (a + b) / 2, r = (b - a) / 2, y = cy(a, b), h = new THREE.Path(); h.moveTo(a, -2.4); h.lineTo(a, y); h.absarc(c, y, r, Math.PI, 0, true); h.lineTo(b, -2.4); h.lineTo(a, -2.4); sh.holes.push(h); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: wD, bevelEnabled: false, curveSegments: 18 }); g.translate(0, 0, -wD / 2);
      B.geo(mat.stone, g, { p: [0, 0, bz], uv: 1.3 });
      // parapets with coping and a string course, along what stands
      for (const sz of [-1, 1]) { B.box(mat.stoneD, s1 - s0 + 0.2, 0.12, 0.12, { p: [(s0 + s1) / 2, deck - 0.05, bz + sz * (wD / 2 + 0.03)] });
        B.box(mat.stone, s1 - s0, 0.42, 0.22, { p: [(s0 + s1) / 2, deck + 0.21, bz + sz * (wD / 2 - 0.11)], uv: 1.3 });
        B.box(mat.stoneD, s1 - s0 + 0.04, 0.07, 0.28, { p: [(s0 + s1) / 2, deck + 0.45, bz + sz * (wD / 2 - 0.11)] }); }
      B.box(mat.gravel, s1 - s0, 0.04, wD - 0.44, { p: [(s0 + s1) / 2, deck + 0.02, bz] });
    }
    // voussoirs ringing each standing arch's faces
    for (const [a, b] of spans) { if (a > gA - 0.1 && b < gB + 0.1) continue; const c = (a + b) / 2, r = (b - a) / 2, y = cy(a, b);
      for (let k = 0; k <= 14; k++) { const an = Math.PI - k / 14 * Math.PI; for (const sz of [-1, 1]) B.box(mat.stoneD, 0.28, 0.4, 0.08, { p: [c + Math.cos(an) * (r + 0.18), y + Math.sin(an) * (r + 0.18), bz + sz * (wD / 2 + 0.02)], r: [0, 0, an - Math.PI / 2], uv: 1.3 }); } }
    // cutwaters on the upstream (north) side of the piers, pointed into the current
    for (const px of [-1.5, 4.1, 9.7]) { B.geo(mat.stone, new THREE.CylinderGeometry(0.01, 0.75, 3.2, 4, 1), { p: [px, -0.8, bz - wD / 2 - 0.35], r: [0, Math.PI / 4, 0], s: [1, 1, 0.8], uv: 1.3 }); }
    // the sentry box at the Concord end, the waystone at the Court's
    const sb = frame(x0 - 1.4, heightAt(x0 - 1.4, bz + 2.1), bz + 2.1, Math.PI / 2);
    B.box(mat.wood, 0.75, 1.25, 0.75, { p: [0, 0.62, 0], m: sb, uv: [1, 1] }); B.box(new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 1 }), 0.55, 0.95, 0.05, { p: [0, 0.6, 0.38], m: sb });
    B.geo(M.slate({ color: 0x5e6672 }), new THREE.ConeGeometry(0.62, 0.35, 4), { p: [0, 1.42, 0], r: [0, Math.PI / 4, 0], m: sb });
    for (let k = 0; k < 5; k++) B.box(k % 2 ? mat.white : mat.red, 0.76, 0.1, 0.76, { p: [0, 0.15 + k * 0.1, 0], m: sb });
    const ws = [x1 + 1.3, bz - 2.0], wy = heightAt(ws[0], ws[1]);
    B.geo(mat.stoneD, K.box(0.45, 1.5, 0.3, 0.08), { p: [ws[0], wy + 0.7, ws[1]], r: [0.04, 0.4, -0.05] });
    B.box(lamps.fey, 0.04, 0.9, 0.02, { p: [ws[0] - 0.13, wy + 0.85, ws[1] + 0.06], r: [0.04, 0.4, -0.05] });
    glows.add(ws[0] - 0.2, wy + 0.95, ws[1] + 0.1, 0x9dffc8, 1.0, 1);
    // gas lamps on the Concord's half of the bridge only: the border is where the lamps stop
    for (const lx of [x0 + 0.6, gA - 1.2]) for (const sz of [-1, 1]) { const ly = deck + 0.45, lz = bz + sz * (wD / 2 - 0.11);
      B.cyl(mat.dark, 0.03, 0.04, 1.1, 8, { p: [lx, ly + 0.55, lz] }); B.cyl(lamps.gas, 0.07, 0.05, 0.14, 6, { p: [lx, ly + 1.17, lz] }); B.cyl(mat.dark, 0.01, 0.1, 0.06, 6, { p: [lx, ly + 1.27, lz] });
      glows.add(lx, ly + 1.18, lz, 0xffc070, 1.0, 0); }
  }

  // ---- the knoll's watch-stones: an old ring, weathered and leaning, two fallen, lichen on the north faces
  const kn = SITE.knoll, ky = heightAt(kn.x, kn.z);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * TAU + 0.2, r = 4.6 + R() * 0.6, x = kn.x + Math.cos(a) * r, z = kn.z + Math.sin(a) * r, y = heightAt(x, z), h = 1.0 + R() * 0.8, fallen = i === 2 || i === 6;
    const g = K.box(0.55, h, 0.32, 0.1, 3), p = g.attributes.position, n = K.noise2(80 + i, 4);
    for (let k = 0; k < p.count; k++) { const px = p.getX(k), py = p.getY(k), pz = p.getZ(k), f = 0.85 + n(px * 4 + 3, py * 3 + pz * 4) * 0.3; p.setXYZ(k, px * f * (1 - (py / h + 0.5) * 0.2), py, pz * f); }
    g.computeVertexNormals();
    if (fallen) B.geo(mat.rock, g, { p: [x, y + 0.15, z], r: [Math.PI / 2 - 0.1, a, 0] });
    else B.geo(mat.rock, g, { p: [x, y + h / 2 - 0.15, z], r: [(R() - 0.5) * 0.18, a + Math.PI / 2, (R() - 0.5) * 0.18] });
  }
  // ---- the command post, facing north up the valley
  const post = frame(kn.x, ky, kn.z, Math.PI);
  // the map table: a trestle with a painted map of the valley weighted down with a lamp and a brass dividers
  const mapMat = new THREE.MeshStandardMaterial({ map: mapTex(), roughness: 0.9 });
  B.box(mat.wood, 1.4, 0.05, 0.9, { p: [0, 0.4, 0.2], m: post, uv: [2, 2] });
  for (const sx of [-0.55, 0.55]) { B.beam(mat.woodD, new THREE.Vector3(sx, 0, 0.55).applyMatrix4(post).toArray(), new THREE.Vector3(sx, 0.39, -0.1).applyMatrix4(post).toArray(), 0.04);
    B.beam(mat.woodD, new THREE.Vector3(sx, 0, -0.15).applyMatrix4(post).toArray(), new THREE.Vector3(sx, 0.39, 0.5).applyMatrix4(post).toArray(), 0.04); }
  B.geo(mapMat, new THREE.PlaneGeometry(1.3, 0.8), { p: [0, 0.427, 0.2], r: [-Math.PI / 2, 0, 0], m: post, keepUV: true });
  for (const [px, pz, c] of [[-0.3, 0.1, 0xb83a28], [-0.2, 0.3, 0xb83a28], [0.35, 0.0, 0x3f9d4b], [0.25, 0.32, 0x3f9d4b], [0.05, 0.15, 0xd8b050]]) B.cyl(M.paint(c, { rough: 0.5 }), 0.025, 0.03, 0.05, 8, { p: [px, 0.45, 0.2 + pz], m: post });
  B.cyl(mat.dark, 0.06, 0.07, 0.03, 10, { p: [0.55, 0.44, 0.45], m: post }); B.cyl(lamps.gas, 0.045, 0.045, 0.1, 10, { p: [0.55, 0.5, 0.45], m: post }); B.cyl(mat.dark, 0.015, 0.05, 0.05, 8, { p: [0.55, 0.57, 0.45], m: post });
  const lampP = new THREE.Vector3(0.55, 0.52, 0.45).applyMatrix4(post); glows.stand(glows.add(lampP.x, lampP.y, lampP.z, 0xffc070, 0.9, 3));
  // the telescope: brass tube on a wooden tripod, aimed at the far end of the valley
  const tp = new THREE.Vector3(-1.1, 0, -0.5).applyMatrix4(post);
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4; B.beam(mat.woodD, [tp.x + Math.cos(a) * 0.32, ky, tp.z + Math.sin(a) * 0.32], [tp.x, ky + 0.62, tp.z], 0.035); }
  const scope = new THREE.Group(); scope.position.set(tp.x, ky + 0.66, tp.z); scope.rotation.order = 'YXZ'; scope.rotation.y = 0.15; scope.rotation.x = 0.06;
  K.mesh(K.cyl(0.04, 0.055, 0.75, 16), M.brass(), { pos: [0, 0, -0.1], rot: [Math.PI / 2, 0, 0], parent: scope });
  K.mesh(K.cyl(0.03, 0.03, 0.2, 12), M.brass(), { pos: [0, 0, 0.35], rot: [Math.PI / 2, 0, 0], parent: scope });
  K.mesh(K.cyl(0.062, 0.062, 0.06, 16), M.darkIron(), { pos: [0, 0, -0.45], rot: [Math.PI / 2, 0, 0], parent: scope });
  group.add(scope);
  // the bell tent behind, its door tied back on a lit interior; a field desk and a cot glimpsed inside
  const tent = new THREE.Vector3(1.6, 0, 2.4).applyMatrix4(post);
  { const ty = heightAt(tent.x, tent.z);
    B.geo(mat.canvas, new THREE.ConeGeometry(1.3, 1.6, 20, 1, true), { p: [tent.x, ty + 1.15, tent.z], keepUV: true });
    B.geo(mat.canvasD, new THREE.CylinderGeometry(1.3, 1.35, 0.38, 20, 1, true), { p: [tent.x, ty + 0.19, tent.z], keepUV: true });
    B.cyl(mat.woodD, 0.025, 0.025, 2.0, 6, { p: [tent.x, ty + 1.0, tent.z] });
    B.box(lamps.windowDim, 0.6, 0.7, 0.02, { p: [tent.x - 0.5, ty + 0.4, tent.z - 1.15], r: [0, 0.4, 0] });
    for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; B.beam(mat.canvasD, [tent.x + Math.cos(a) * 1.25, ty + 0.38, tent.z + Math.sin(a) * 1.25], [tent.x + Math.cos(a) * 2.0, ty, tent.z + Math.sin(a) * 2.0], 0.008, { round: true }); }
    glows.add(tent.x - 0.45, ty + 0.55, tent.z - 1.25, 0xffb060, 1.2, 0); }
  // camp stools, an ammunition box, the field telegraph with its wire running off down the knoll
  for (const [sx, sz] of [[-0.6, 1.0], [0.45, 1.05]]) { const sp = new THREE.Vector3(sx, 0, sz).applyMatrix4(post);
    B.box(mat.canvasD, 0.3, 0.03, 0.26, { p: [sp.x, ky + 0.25, sp.z] }); B.beam(mat.woodD, [sp.x - 0.13, ky, sp.z - 0.11], [sp.x + 0.13, ky + 0.25, sp.z + 0.11], 0.02); B.beam(mat.woodD, [sp.x + 0.13, ky, sp.z - 0.11], [sp.x - 0.13, ky + 0.25, sp.z + 0.11], 0.02); }
  const ab = new THREE.Vector3(-1.0, 0, 0.9).applyMatrix4(post); B.box(mat.woodD, 0.5, 0.26, 0.32, { p: [ab.x, ky + 0.13, ab.z], r: [0, 0.3, 0] }); B.box(M.brass(), 0.06, 0.04, 0.33, { p: [ab.x, ky + 0.26, ab.z], r: [0, 0.3, 0] });
  // the flagstaff: flies the colours of whichever side the player leans to
  const fp = new THREE.Vector3(2.4, 0, -0.6).applyMatrix4(post), fy = heightAt(fp.x, fp.z);
  B.cyl(mat.woodD, 0.035, 0.05, 4.2, 8, { p: [fp.x, fy + 2.1, fp.z] }); B.cyl(mat.brass, 0.06, 0.06, 0.08, 8, { p: [fp.x, fy + 4.22, fp.z] });
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; B.beam(mat.canvasD, [fp.x, fy + 2.6, fp.z], [fp.x + Math.cos(a) * 1.4, fy, fp.z + Math.sin(a) * 1.4], 0.008, { round: true }); }

  B.build(group);
  group.name = 'valley'; ctx.scene.add(group);
  // (the dead land on the Concord's side: its tips, ponds and timber, a group of its own in the scene)
  makeDeadland(ctx);
  return { group, flag: { x: fp.x, y: fy + 3.3, z: fp.z, w: 1.25, h: 0.8, kind: 'side' }, scope, table: new THREE.Vector3(0, 0.43, 0.2).applyMatrix4(post) };
}

// the map on the commander's table: the valley drawn the way a staff officer would, in ink and wash on paper
function mapTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d');
  g.fillStyle = '#d9c9a2'; g.fillRect(0, 0, 1024, 640);
  const n = K.noise2(9, 16); const im = g.getImageData(0, 0, 1024, 640), d = im.data;
  for (let i = 0; i < 1024 * 640; i++) { const k = 0.9 + K.fbm(n, (i % 1024) / 64, ((i / 1024) | 0) / 64, 3) * 0.18; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
  g.putImageData(im, 0, 0);
  // map space: x from -60 to 50 across, z from -110 to 60 down (north up)
  const X = (x) => (x + 60) / 110 * 1024, Z = (z) => (z + 110) / 170 * 640;
  g.fillStyle = 'rgba(80,110,60,0.35)'; for (let z = -110; z < 60; z += 2) { g.beginPath(); g.moveTo(X(19 + 2.5 * Math.sin(z * 0.07 + 1.3)), Z(z)); g.lineTo(1024, Z(z)); g.lineTo(1024, Z(z + 2.2)); g.lineTo(X(19 + 2.5 * Math.sin((z + 2) * 0.07 + 1.3)), Z(z + 2.2)); g.fill(); }
  g.strokeStyle = 'rgba(70,100,140,0.85)'; g.lineWidth = 9; g.beginPath(); for (let z = -110; z <= 60; z += 2) { const x = riverX(z); z === -110 ? g.moveTo(X(x), Z(z)) : g.lineTo(X(x), Z(z)); } g.stroke();
  g.strokeStyle = 'rgba(90,60,40,0.9)'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { g.beginPath(); for (let z = -110; z <= 60; z += 2) { const x = -25 + 3.2 * Math.sin(z * 0.045 + 0.3) + 1.5 * Math.sin(z * 0.13 + 1.2) + k * 3; z === -110 ? g.moveTo(X(x), Z(z)) : g.lineTo(X(x), Z(z)); } g.stroke(); }
  g.strokeStyle = '#2a2420'; g.lineWidth = 3; g.setLineDash([10, 6]); g.beginPath(); g.moveTo(X(-4), Z(60)); g.lineTo(X(-10.5), Z(44)); g.lineTo(X(-11), Z(6)); g.lineTo(X(-10.4), Z(-46)); g.lineTo(X(-8.5), Z(-101)); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#8a2a22'; for (const [x, z] of [[-35, -10], [-43, 9], [-44, -44], [-28.5, 10]]) g.fillRect(X(x) - 8, Z(z) - 8, 16, 16);
  g.fillStyle = '#2f6a3a'; for (const [x, z] of [[27, -14], [25.5, 16]]) { g.beginPath(); g.arc(X(x), Z(z), 10, 0, TAU); g.fill(); }
  g.strokeStyle = '#8a2a22'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(-8), Z(30)); g.quadraticCurveTo(X(0), Z(10), X(10), Z(-2)); g.stroke();
  g.beginPath(); g.moveTo(X(10), Z(-2)); g.lineTo(X(5), Z(-2)); g.moveTo(X(10), Z(-2)); g.lineTo(X(9), Z(3)); g.stroke();
  g.font = 'italic 28px serif'; g.fillStyle = '#2a2420'; g.font = '20px serif'; g.fillText('Holloway Works', X(-56), Z(-20)); g.fillText('the Old Wood', X(26), Z(-40));
  g.strokeStyle = '#2a2420'; g.lineWidth = 2; g.strokeRect(10, 10, 1004, 620);
  const t = new THREE.CanvasTexture(halfBelowHigh(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
