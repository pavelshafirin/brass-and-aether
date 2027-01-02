// The land the two musters stand on: one valley seen from both sides. The Concord camps on the bare west ridge (its
// trees long since felled for the boilers: stumps and a woodpile say so), the Court in the old forest on the east
// ridge, and between them a valley with a river, and the Syndicate's railway along its floor (the line the co-op
// mission raids). Ground, grass, water, rails, trees, far hills, and the mist and light shafts that sit on them.
import * as K from '../../view3d_demo/kit.js';
import { makeTree } from '../../view3d_demo/models/tree.js';
import { instanceClones } from './bake.js';
import { SUN_DIR } from './stage.js';
const THREE = K.THREE, TAU = Math.PI * 2, { clamp, lerp, smooth } = K;

// Where things are, in tiles (x east, z south, y up). The valley does not run north-south: it runs from the
// north-west to the south-east, so that from the Concord's camp the Court's ridge lies to the north-east, beside the
// Concord's own foundry in the same view, and the sun (rising in the east-south-east) lights the camp from the side.
// u is the distance across the valley from the Concord's camp toward the Court's, v the distance along it.
const AZ = 40 * Math.PI / 180, AX = Math.sin(AZ), AZz = -Math.cos(AZ), BX = -AZz, BZ = AX;
export const toUV = (x, z) => [x * AX + z * AZz, x * BX + z * BZ];
export const fromUV = (u, v) => [u * AX + v * BX, u * AZz + v * BZ];
export const ALONG = [BX, BZ];                                   // the valley's direction (toward the south-east)
const courtAt = fromUV(116, 0);
export const SITE = {
  concord: [0, 0], court: [Math.round(courtAt[0] * 10) / 10, Math.round(courtAt[1] * 10) / 10],
  railU: (v) => 62 + Math.sin(v * 0.025 + 0.6) * 3,            // the railway's u at v, along the valley floor
  riverU: (v) => 71 + Math.sin(v * 0.04 + 2.1) * 4.5,
  rail: (v) => fromUV(SITE.railU(v), v), river: (v) => fromUV(SITE.riverU(v), v),
};
const nH = K.noise2(901, 64), nD = K.noise2(902, 32), nF = K.noise2(903, 16);
const sm = (a, b, x) => smooth((x - a) / (b - a));

// the height of the ground at (x, z), in tiles. The camps sit on level ground (flattened round their centres); the
// valley floor is nine tiles below them with the river cut a little lower and the railway on a low embankment.
export function heightAt(x, z) {
  const [u, v] = toUV(x, z), bend = Math.sin(v * 0.021) * 3.5, uv = u - bend;
  // across the valley: the Concord's ridge, a slope, the floor, the Court's slope, its ridge
  let h = -9 * sm(26, 50, uv) * (1 - sm(78, 100, uv)) + 1.2 * sm(80, 106, uv);
  // the ends of the valley close in hills, and hills rise behind each camp
  h += 7 * sm(-40, -85, u) + 9 * sm(150, 200, u) + 8 * sm(-90, -140, v) + 8 * sm(90, 140, v);
  // lumps: gentle on the ridges, rougher on the slopes
  const slope = sm(24, 36, uv) * (1 - sm(86, 102, uv));
  h += (K.fbm(nH, x * 0.05 + 50, z * 0.05 + 50, 4) - 0.5) * (1.2 + slope * 3.0);
  h += (nD(x * 0.4 + 9, z * 0.4 + 9) - 0.5) * 0.12;
  // the camps are levelled (parade grounds, yards)
  for (const [cx, cz, r, y] of [[SITE.concord[0], SITE.concord[1], 24, 0], [SITE.court[0], SITE.court[1], 19, 1.0]]) {
    const d = Math.hypot(x - cx, z - cz), k = 1 - sm(r * 0.6, r, d);
    h = lerp(h, y + (nD(x * 0.3, z * 0.3) - 0.5) * 0.18, k);
  }
  // the river's bed and the railway's embankment
  const rd = Math.abs(u - SITE.riverU(v)); h -= 1.0 * (1 - sm(1.5, 4.5, rd));
  const ld = Math.abs(u - SITE.railU(v)); h = lerp(h, Math.max(h, -8.2), 1 - sm(1.6, 3.2, ld));
  return h;
}
// ground kinds, 0..1 each: trodden earth (camp lanes), forest floor (leaf litter and moss), rock (steep ground)
function campDirt(x, z) {
  const [cx, cz] = SITE.concord;
  const d = Math.hypot(x - cx - 1, (z - cz) * 0.9);
  let v = 1 - sm(8, 15, d + (nF(x * 0.5, z * 0.5) - 0.5) * 5);
  // the lane from the foundry's door south-west through the camp
  const k = clamp(((x - 7) * -5 + (z + 15) * 16) / 281), lx = 7 - 5 * k, lz = -15 + 16 * k;
  v = Math.max(v, 1 - sm(1.3, 2.6, Math.hypot(x - lx, z - lz) + Math.sin(z * 0.7) * 0.2));
  return v;
}
function forestFloor(x, z) {
  const [u, v] = toUV(x, z), [cx, cz] = SITE.court;
  return sm(90, 104, u - Math.sin(v * 0.05) * 4) * (1 - 0.6 * (1 - sm(5, 11, Math.hypot(x - cx, z - cz))));
}

function canvasTex(S, fn, color = true) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = fn(i / S, j / S), q = (j * S + i) * 4; d[q] = v[0] * 255; d[q + 1] = v[1] * 255; d[q + 2] = v[2] * 255; d[q + 3] = 255; }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeLand(stage, opt = {}) {
  const group = new THREE.Group(), R = K.rng(17), grassK = opt.grass === undefined ? 1 : opt.grass;
  // ---- the ground: one mesh, finer where the camps are (they are seen from eye height), coarser far off
  const X0 = -150, X1 = 250, Z0 = -260, Z1 = 150;
  const xs = [], zs = [], [gx, gz] = SITE.court;
  // half-tile cells round each camp (they are seen from eye height), a tile out to the valley, three tiles beyond
  const step = (v, ranges) => { let s = 3; for (const [a, b] of ranges) { if (v > a && v < b) return 0.5; if (v > a - 40 && v < b + 40) s = 1; } return s; };
  for (let x = X0; x <= X1; x += step(x, [[-26, 28], [gx - 28, gx + 28]])) xs.push(x);
  for (let z = Z0; z <= Z1; z += step(z, [[-30, 28], [gz - 28, gz + 28]])) zs.push(z);
  const NX = xs.length, NZ = zs.length, pos = new Float32Array(NX * NZ * 3), col = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = xs[i], z = zs[j], k = j * NX + i, y = heightAt(x, z);
    pos.set([x, y, z], k * 3); uv.set([x, z], k * 2);
    col.set([campDirt(x, z), forestFloor(x, z), 0], k * 3);
  }
  const idx = [];
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1; idx.push(a, c, b, b, c, d); }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  gg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  gg.setAttribute('mask', new THREE.BufferAttribute(col, 3));
  gg.setIndex(idx); gg.computeVertexNormals();
  // rock where the ground is steep (from the normals just computed)
  const nrm = gg.attributes.normal;
  for (let k = 0; k < NX * NZ; k++) col[k * 3 + 2] = sm(0.93, 0.8, nrm.getY(k));

  const n1 = K.noise2(201, 16), n2 = K.noise2(202, 128), n3 = K.noise2(203, 32), n4 = K.noise2(206, 64);
  const grassT = canvasTex(512, (u, v) => { const a = K.fbm(n1, u * 16, v * 16, 4), b = n2(u * 128, v * 128), k = 0.7 + a * 0.5 + (b - 0.5) * 0.25; return [0.31 * k, 0.43 * k + (b - 0.5) * 0.03, 0.18 * k]; });
  const dirtT = canvasTex(512, (u, v) => { const a = K.fbm(n3, u * 32, v * 32, 4), b = n2(u * 128 + 9, v * 128), rut = n4(u * 64, v * 8), peb = b > 0.85 ? 1.3 : 1, k = (0.62 + a * 0.5 + (rut - 0.5) * 0.18) * peb; return [0.40 * k, 0.32 * k, 0.24 * k]; });
  const floorT = canvasTex(512, (u, v) => { const a = K.fbm(n1, u * 16 + 5, v * 16, 4), b = n2(u * 128 + 3, v * 128 + 7), leafy = b > 0.55 ? 1 : 0, m = K.smooth((K.fbm(n3, u * 32, v * 32, 3) - 0.5) * 5 + 0.5), k = 0.62 + a * 0.45;
    return [lerp(0.36, 0.2, m) * k + leafy * 0.08, lerp(0.27, 0.34, m) * k + leafy * 0.03, lerp(0.17, 0.16, m) * k]; });
  const rockT = canvasTex(512, (u, v) => { const a = K.fbm(n3, u * 32 + 4, v * 32, 5), s = n4(u * 64, v * 16), k = 0.55 + a * 0.55 + (s - 0.5) * 0.2; return [0.42 * k, 0.40 * k, 0.37 * k]; });
  const macroT = canvasTex(256, (u, v) => [K.fbm(K.noise2(204, 8), u * 8, v * 8, 4), K.fbm(K.noise2(205, 32), u * 32, v * 32, 3), 0], false);
  const gm = new THREE.MeshStandardMaterial({ map: grassT, roughness: 1, metalness: 0 });
  gm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tDirt: { value: dirtT }, tFloor: { value: floorT }, tRock: { value: rockT }, tMacro: { value: macroT } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mask; varying vec3 vMask;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = mask;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDirt, tFloor, tRock, tMacro; varying vec3 vMask;')
      .replace('#include <map_fragment>', `
        vec2 wuv = vMapUv;
        vec3 g = texture2D(map, wuv * 0.5).rgb * 0.6 + texture2D(map, wuv * 0.137 + 0.3).rgb * 0.4;
        vec3 dt = texture2D(tDirt, wuv * 0.45).rgb * 0.6 + texture2D(tDirt, wuv * 0.11 + 0.2).rgb * 0.4;
        vec3 fl = texture2D(tFloor, wuv * 0.4).rgb * 0.65 + texture2D(tFloor, wuv * 0.09).rgb * 0.35;
        vec3 rk = texture2D(tRock, wuv * 0.25).rgb * 0.6 + texture2D(tRock, wuv * 0.06).rgb * 0.4;
        float mac = texture2D(tMacro, wuv * 0.017).r, nz = texture2D(tMacro, wuv * 0.21).g;
        g *= mix(vec3(0.78, 0.84, 0.74), vec3(1.12, 1.08, 0.90), mac);
        float kf = smoothstep(0.3, 0.7, vMask.g + (nz - 0.5) * 0.5);
        float kd = smoothstep(0.38, 0.62, vMask.r + (nz - 0.5) * 0.6);
        float kr = smoothstep(0.35, 0.65, vMask.b + (nz - 0.5) * 0.4);
        diffuseColor.rgb *= mix(mix(mix(g, fl, kf), rk, kr), dt, kd);`);
  };
  const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; group.add(ground);

  // ---- grass tufts (the demo's: four bent blades, swaying), where the ground is grass and the camera can be near
  const tp = [], tc = [];
  const blade = (ang, lean, h, w) => {
    const c = Math.cos(ang), sn = Math.sin(ang), px = -sn * w, pz = c * w;
    const pt = (k, side) => [c * lean * k * k * h + px * side * (1 - k * 0.9), h * k, sn * lean * k * k * h + pz * side * (1 - k * 0.9)];
    for (const [k0, k1] of [[0, 0.5], [0.5, 1]]) { const A = pt(k0, -1), B = pt(k0, 1), D = pt(k1, 1), E = pt(k1, -1); tp.push(...A, ...B, ...D, ...A, ...D, ...E); for (const k of [k0, k0, k1, k0, k1, k1]) { const g = 0.55 + k * 0.55; tc.push(g, g, g); } }
  };
  blade(0.3, 0.5, 1, 0.07); blade(1.9, 0.9, 0.75, 0.065); blade(3.4, 0.6, 0.9, 0.07); blade(4.9, 1.0, 0.62, 0.06); blade(2.6, 0.3, 1.1, 0.05);
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
  tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3));
  tg.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(tp.length).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const tm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide, vertexColors: true });
  const tU = { uTime: { value: 0 } };
  tm.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = tU.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.6 + instanceMatrix[3].z * 0.8;
        float sw = sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 1.7) * 0.25;
        transformed.x += sw * 0.14 * position.y * position.y; transformed.z += sw * 0.06 * position.y * position.y;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  const tufts = [], o = new THREE.Object3D(), c3 = new THREE.Color();
  const tryTuft = (x, z) => {
    const d = campDirt(x, z), f = forestFloor(x, z), y = heightAt(x, z);
    if (R() < d * 0.9 || R() < f * 0.75) return;            // a few tufts survive in trodden ground
    if (opt.avoid && opt.avoid(x, z)) return;
    tufts.push([x, y, z, f, 0.05 + R() * R() * 0.12 + (1 - d) * 0.02, R() * TAU, R()]);
  };
  // the patches the camera stands in, densest; a lighter scatter over each ridge
  const N = Math.round(70000 * grassK);
  for (let i = 0; i < N; i++) { const a = i % 2 ? SITE.concord : SITE.court; tryTuft(a[0] + (R() - 0.5) * 44, a[1] + (R() - 0.5) * 40); }
  for (let i = 0; i < N * 0.35; i++) { const [x, z] = fromUV(-10 + R() * 120, -35 + R() * 70); tryTuft(x, z); }
  const grass = new THREE.InstancedMesh(tg, tm, tufts.length);
  const mc = K.noise2(204, 8);
  tufts.forEach(([x, y, z, f, h, a, r], i) => {
    o.position.set(x, y - 0.01, z); o.rotation.set(0, a, 0); o.scale.set(h * 1.5, h, h * 1.5); o.updateMatrix(); grass.setMatrixAt(i, o.matrix);
    const mac = K.fbm(mc, (x * 0.017 + 100) * 8, (z * 0.017 + 100) * 8, 4);
    c3.setRGB(0.32, 0.45, 0.18, THREE.SRGBColorSpace).lerp(new THREE.Color().setRGB(0.50, 0.52, 0.24, THREE.SRGBColorSpace), mac * 0.7 + r * 0.3).multiplyScalar(0.85 + r * 0.25);
    if (f > 0.3) c3.lerp(new THREE.Color().setRGB(0.20, 0.38, 0.22, THREE.SRGBColorSpace), 0.6);
    grass.setColorAt(i, c3);
  });
  grass.receiveShadow = true; grass.userData.noAO = true; grass.frustumCulled = false;
  group.add(grass);

  // ---- the river: a dark, smooth surface that takes the sky's reflection
  {
    const pts = [], ii = [];
    for (let v = -220; v <= 200; v += 2) { const u = SITE.riverU(v), w = 2.4 + Math.sin(v * 0.11) * 0.5, [x0, z0] = fromUV(u - w, v), [x1, z1] = fromUV(u + w, v); pts.push(x0, -9.55, z0, x1, -9.55, z1); }
    for (let k = 0; k < pts.length / 6 - 1; k++) { const a = k * 2; ii.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setIndex(ii); g.computeVertexNormals();
    const water = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x1d2a2c, roughness: 0.06, metalness: 0.2 }));
    water.receiveShadow = true; group.add(water);
  }

  // ---- the railway: ballast, sleepers and two rails along the valley floor. The rail's height and direction at z
  // are exported for the trains.
  const railY = (v) => { const [x, z] = SITE.rail(v); return Math.max(heightAt(x, z), -8.2) + 0.12; };
  const V0 = -200, V1 = 180;
  {
    const sl = [], ballast = [], bi = [], yaw = Math.atan2(BX, BZ);
    for (let v = V0; v <= V1; v += 0.36) {
      const [x, z] = SITE.rail(v), y = railY(v), du = SITE.railU(v + 0.5) - SITE.railU(v - 0.5);
      sl.push({ p: [x, y - 0.02, z], r: [0, yaw + Math.atan(du), 0], s: [1, 1, 1] });
    }
    for (let v = V0; v <= V1; v += 1) { const u = SITE.railU(v), y = railY(v) - 0.06; for (const [du, dy] of [[-0.75, -0.18], [-0.5, 0], [0.5, 0], [0.75, -0.18]]) { const [x, z] = fromUV(u + du, v); ballast.push(x, y + dy, z); } }
    for (let k = 0; k < ballast.length / 12 - 1; k++) { const a = k * 4; for (let s = 0; s < 3; s++) bi.push(a + s, a + s + 4, a + s + 1, a + s + 1, a + s + 4, a + s + 5); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(ballast, 3)); bg.setIndex(bi); bg.computeVertexNormals();
    const bm = new THREE.MeshStandardMaterial({ color: 0x6d6660, roughness: 1, map: K.tex('rough', 1, 1), bumpMap: K.tex('rough', 1, 1), bumpScale: 4, side: THREE.DoubleSide });
    group.add(K.mesh(bg, bm, { shadow: false }));
    const sleeper = K.box(1.05, 0.06, 0.13, 0.01, 1);
    K.scatter(sleeper, K.M.wood({ color: 0x4b3a2c, rep: [1, 0.25] }), sl, group);
    for (const sd of [-0.3, 0.3]) {
      const p = [];
      for (let v = V0; v <= V1; v += 2) { const [x, z] = fromUV(SITE.railU(v) + sd, v); p.push([x, railY(v) + 0.04, z]); }
      K.mesh(K.tube(p, 0.035, { radial: 5, seg: p.length * 2 }), K.M.steel({ rough: 0.4 }), { parent: group, shadow: false });
    }
  }

  // ---- trees: the Court's old forest round its camp (big, close together), and a thin scatter on the Concord's
  // side, where most have been cut: stumps near the camp
  const treeKinds = [11, 23, 37, 41, 58, 63].map((seed) => makeTree(K, seed, { height: 3.0 + (seed % 3) * 0.4 }));
  const trees = new THREE.Group(); group.add(trees);
  const placeTree = (x, z, sc) => { const kind = Math.floor(R() * treeKinds.length), t = new THREE.Object3D(); t.userData.kind = kind; t.position.set(x, heightAt(x, z) - 0.1, z); t.rotation.y = R() * 6; t.scale.set(sc, sc * (0.95 + R() * 0.25), sc); trees.add(t); return t; };
  const keepOut = opt.keepOut || (() => false);
  let nt = 0;
  for (let i = 0; i < 3000 && nt < (opt.trees || 120); i++) {
    const [x, z] = fromUV(92 + R() * 80, -70 + R() * 130);
    if (forestFloor(x, z) < 0.5 || keepOut(x, z)) continue;
    const d = Math.hypot(x - SITE.court[0], z - SITE.court[1]);
    if (d < 9.5) continue;
    if (trees.children.some((t) => Math.hypot(t.position.x - x, t.position.z - z) < 3.4)) continue;
    placeTree(x, z, 1.6 + R() * 0.9 + (d > 25 ? 0.4 : 0)); nt++;
  }
  for (let i = 0; i < 400 && nt < (opt.trees || 120) + 26; i++) {
    const x = -60 + R() * 80, z = -60 + R() * 100;
    if (Math.hypot(x - SITE.concord[0], z - SITE.concord[1]) < 30 || toUV(x, z)[0] > 22 || keepOut(x, z)) continue;
    placeTree(x, z, 1.1 + R() * 0.6); nt++;
  }
  group.remove(trees);
  const forest = instanceClones(trees, treeKinds); group.add(forest);
  // stumps where the Concord's woodcutters have been
  {
    const st = [];
    for (let i = 0; i < 60; i++) { const a = R() * TAU, r = 16 + R() * 14, x = SITE.concord[0] + Math.cos(a) * r, z = SITE.concord[1] + Math.sin(a) * r * 0.9; if (keepOut(x, z) || toUV(x, z)[0] > 22) continue; const s = 0.7 + R() * 0.6; st.push({ p: [x, heightAt(x, z) + 0.08 * s, z], r: [0, R() * 6, (R() - 0.5) * 0.1], s }); }
    const sg = K.lathe([[0, -0.1], [0.24, -0.1], [0.22, 0.02], [0.18, 0.12], [0.17, 0.2], [0.0, 0.21]], 10);
    K.scatter(sg, K.M.bark({ rep: [2, 1] }), st, group);
  }

  // ---- far hills, a dark ring beyond the valley's ends
  {
    const hp = [], hi = [], hn = K.noise2(501, 16), SEG = 160, [cx, cz] = fromUV(60, 0);
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= SEG; i++) { const a = i / SEG * TAU, r = 230 + j * 40, k = Math.sin(j / 4 * Math.PI); hp.push(cx + Math.cos(a) * r, -6 + k * (10 + K.fbm(hn, i / SEG * 16, j * 0.7, 3) * 46), cz + Math.sin(a) * r); }
    for (let j = 0; j < 4; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1; hi.push(a, c, b, b, c, d); }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setIndex(hi); hg.computeVertexNormals();
    const hills = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0x46583e, roughness: 1 })); hills.userData.noAO = true; group.add(hills);
  }

  stage.scene.add(group);
  return { group, grass, trees: forest, railY, update(t) { tU.uTime.value = t; } };
}

// ---- mist: broad soft sheets lying low, drifting slowly. Sprites always face the camera, which is what a bank of
// fog seen from inside it looks like; they fade as the camera comes close so it never walks into a flat card.
export function makeMist(stage, items, o = {}) {
  const group = new THREE.Group(), tex = K.tex('soft');
  const sprites = items.map((it, i) => {
    const m = new THREE.SpriteMaterial({ map: tex, color: o.color || 0xffffff, transparent: true, depthWrite: false, opacity: 0, fog: true });
    const s = new THREE.Sprite(m); s.userData = { noAO: true, it, ph: K.hash(i, 3) * TAU };
    s.scale.set(it.s, it.s * (it.flat || 0.35), 1); s.renderOrder = 2; group.add(s); return s;
  });
  stage.scene.add(group);
  const cam = stage.camera.position;
  return {
    group,
    update(t, alpha = 1) {
      for (const s of sprites) {
        const { it, ph } = s.userData, dr = (t * (it.v || 0.15) + ph * 30) % 60 - 30;
        s.position.set(it.p[0] + dr * (o.dir ? o.dir[0] : 1), it.p[1] + Math.sin(t * 0.1 + ph) * 0.15, it.p[2] + dr * (o.dir ? o.dir[1] : 0.2));
        const d = s.position.distanceTo(cam), near = smooth((d - it.s * 0.3) / (it.s * 0.5));
        const edge = 1 - Math.abs(dr) / 30;
        s.material.opacity = (it.a || 0.3) * alpha * near * smooth(edge * 3);
        s.material.rotation = ph + t * 0.004;
      }
    },
  };
}

// ---- light shafts: long see-through blades along the sun's direction, bright where they cross dark ground (between
// trees, through smoke). Each is a quad along SUN_DIR, turned about that axis to face the camera, with a soft streaked
// texture; they fade when seen end-on and where they reach the ground.
export function makeShafts(stage, items, o = {}) {
  const group = new THREE.Group(), N = 128;
  const c = document.createElement('canvas'); c.width = N; c.height = N * 2; const g = c.getContext('2d');
  const im = g.createImageData(N, N * 2), n = K.noise2(77, 16);
  for (let j = 0; j < N * 2; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / (N * 2), across = Math.pow(Math.sin(u * Math.PI), 2.2), streak = 0.55 + 0.45 * K.fbm(n, u * 16, v * 1.5, 3);
    const along = smooth(v * 5) * (1 - smooth((v - 0.55) / 0.45));
    const a = across * streak * along; const q = (j * N + i) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = 255; im.data[q + 3] = a * 255;
  }
  g.putImageData(im, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: o.color || 0xffe2b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, opacity: 0.2 });
  const quads = items.map((it) => {
    const geo = new THREE.PlaneGeometry(it.w, it.len); geo.translate(0, -it.len / 2, 0);
    const m = new THREE.Mesh(geo, mat.clone()); m.userData = { noAO: true, it }; m.renderOrder = 3; group.add(m); return m;
  });
  stage.scene.add(group);
  const dir = SUN_DIR.clone(), tmp = new THREE.Vector3(), side = new THREE.Vector3(), nrm = new THREE.Vector3(), mtx = new THREE.Matrix4();
  return {
    group,
    update(t, alpha = 1) {
      const cam = stage.camera.position;
      for (const q of quads) {
        const { it } = q.userData;
        // the top of the blade toward the sun; its face turned toward the camera about the blade's own axis
        q.position.set(...it.p).addScaledVector(dir, it.len);
        tmp.subVectors(cam, q.position).normalize();
        side.crossVectors(dir, tmp).normalize(); nrm.crossVectors(side, dir).normalize();
        mtx.makeBasis(side, dir, nrm); q.quaternion.setFromRotationMatrix(mtx);
        const face = Math.abs(nrm.dot(tmp)), flick = 0.8 + 0.2 * Math.sin(t * 0.3 + it.p[0]);
        q.material.opacity = (it.a || 0.12) * alpha * face * flick * smooth((q.position.distanceTo(cam) - 3) / 6);
      }
    },
  };
}
