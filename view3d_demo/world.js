// The demo's ground and scenery: grass with a packed-dirt yard and road, the Court's Bloom round the Heart Grove,
// grass tufts that sway, wild flowers, rocks, a ring of trees and distant hills. Scenery only: nothing here would
// ship as it is, but the models need believable ground to be judged on.
import * as K from './kit.js';
import { makeTree } from './models/tree.js';
const THREE = K.THREE, TAU = Math.PI * 2;

export const SITE = { foundry: [-6.5, -2.5], grove: [6.8, -3.0], roadZ: 4.2 };

// how much of the ground is bare dirt (the foundry yard and the roads) and Bloom (round the grove), 0..1, at a point
const nA = K.noise2(101, 64), nB = K.noise2(102, 64);
export function dirtAt(x, z) {
  const [fx, fz] = SITE.foundry, d = Math.hypot(x - fx, (z - fz) * 1.05);
  let v = 1 - K.smooth((d - 2.6) / 1.6);                                                    // the yard
  v = Math.max(v, 1 - K.smooth((Math.abs(z - SITE.roadZ - Math.sin(x * 0.16) * 0.7) - 0.75) / 0.8));   // the east-west road
  if (z > fz && z < SITE.roadZ + 0.5) v = Math.max(v, 1 - K.smooth((Math.abs(x - fx - 0.2) - 0.6) / 0.7));   // the lane from the bay door
  return v;
}
export function bloomAt(x, z) {
  const [gx, gz] = SITE.grove, a = Math.atan2(z - gz, x - gx), d = Math.hypot(x - gx, z - gz);
  const edge = 5.2 + Math.sin(a * 3 + 1) * 0.7 + Math.sin(a * 7) * 0.35;
  return (1 - K.smooth((d - edge) / 1.4)) * (1 - dirtAt(x, z));
}
const built = (x, z) => Math.max(Math.abs(x - SITE.foundry[0]), Math.abs(z - SITE.foundry[1])) < 2.0 || Math.hypot(x - SITE.grove[0], z - SITE.grove[1]) < 1.9;

function canvas(S, fn, color = true) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), im = x.createImageData(S, S), d = im.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = fn(i / S, j / S), q = (j * S + i) * 4; d[q] = v[0] * 255; d[q + 1] = v[1] * 255; d[q + 2] = v[2] * 255; d[q + 3] = 255; }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeWorld(stage) {
  const group = new THREE.Group(), R = K.rng(7);
  // ---- ground textures
  const n1 = K.noise2(201, 16), n2 = K.noise2(202, 128), n3 = K.noise2(203, 32);
  const grassT = canvas(512, (u, v) => { const a = K.fbm(n1, u * 16, v * 16, 4), b = n2(u * 128, v * 128), k = 0.72 + a * 0.5 + (b - 0.5) * 0.22; return [0.33 * k, 0.47 * k + (b - 0.5) * 0.03, 0.17 * k]; });
  const dirtT = canvas(512, (u, v) => { const a = K.fbm(n3, u * 32, v * 32, 4), b = n2(u * 128 + 9, v * 128), peb = b > 0.86 ? 1.25 : 1, k = (0.7 + a * 0.55) * peb; return [0.47 * k, 0.37 * k, 0.26 * k]; });
  const bloomT = canvas(512, (u, v) => { const a = K.fbm(n1, u * 16 + 5, v * 16, 4), s = K.fbm(n3, u * 32 + a * 3, v * 6, 3), k = 0.75 + a * 0.4; const vein = K.smooth((s - 0.56) * 6) * 0.35; return [(0.13 + vein * 0.16) * k, (0.37 + vein * 0.2) * k, (0.21 + vein * 0.2) * k]; });
  const macroT = canvas(256, (u, v) => [K.fbm(K.noise2(204, 8), u * 8, v * 8, 4), K.fbm(K.noise2(205, 32), u * 32, v * 32, 3), 0], false);
  const maskT = canvas(512, (u, v) => { const x = (u - 0.5) * 64, z = (v - 0.5) * 64; return [dirtAt(x, z), bloomAt(x, z), 0]; }, false);
  maskT.flipY = false; maskT.wrapS = maskT.wrapT = THREE.ClampToEdgeWrapping; maskT.needsUpdate = true;
  const gm = new THREE.MeshStandardMaterial({ map: grassT, roughness: 1, metalness: 0 });
  gm.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tDirt: { value: dirtT }, tBloom: { value: bloomT }, tMask: { value: maskT }, tMacro: { value: macroT } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tDirt, tBloom, tMask, tMacro;')
      .replace('#include <map_fragment>', `
        vec2 wuv = vMapUv;
        vec3 g = texture2D(map, wuv * 0.5).rgb * 0.6 + texture2D(map, wuv * 0.137 + 0.3).rgb * 0.4;
        vec3 dt = texture2D(tDirt, wuv * 0.45).rgb * 0.6 + texture2D(tDirt, wuv * 0.11 + 0.2).rgb * 0.4;
        vec3 bl = texture2D(tBloom, wuv * 0.4).rgb;
        float mac = texture2D(tMacro, wuv * 0.021).r, nz = texture2D(tMacro, wuv * 0.19).g;
        vec4 mk = texture2D(tMask, wuv / 64.0 + 0.5);
        g *= mix(vec3(0.80, 0.86, 0.74), vec3(1.14, 1.10, 0.92), mac);
        float kb = smoothstep(0.36, 0.64, mk.g + (nz - 0.5) * 0.5);
        float kd = smoothstep(0.40, 0.62, mk.r + (nz - 0.5) * 0.6);
        diffuseColor.rgb *= mix(mix(g, bl, kb * 0.8), dt, kd);`);
  };
  const gg = new THREE.BufferGeometry(), E = 320;
  gg.setAttribute('position', new THREE.Float32BufferAttribute([-E, 0, -E, -E, 0, E, E, 0, E, E, 0, -E], 3));
  gg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  gg.setAttribute('uv', new THREE.Float32BufferAttribute([-E, -E, -E, E, E, E, E, -E], 2));
  gg.setIndex([0, 1, 2, 0, 2, 3]);
  const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; group.add(ground);

  // ---- grass tufts: three bent blades each, thousands in one draw call, swaying in the vertex shader
  const tp = [], tc = [];
  const blade = (ang, lean, h, w) => {
    const c = Math.cos(ang), sn = Math.sin(ang), px = -sn * w, pz = c * w;
    const pt = (k, side) => [c * lean * k * k * h + px * side * (1 - k * 0.9), h * k, sn * lean * k * k * h + pz * side * (1 - k * 0.9)];
    for (const [k0, k1] of [[0, 0.5], [0.5, 1]]) { const A = pt(k0, -1), B = pt(k0, 1), D = pt(k1, 1), E = pt(k1, -1); tp.push(...A, ...B, ...D, ...A, ...D, ...E); for (const k of [k0, k0, k1, k0, k1, k1]) { const g = 0.62 + k * 0.5; tc.push(g, g, g); } }
  };
  blade(0.3, 0.5, 1, 0.07); blade(1.9, 0.9, 0.75, 0.065); blade(3.4, 0.6, 0.9, 0.07); blade(4.9, 1.0, 0.62, 0.06);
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
        float sw = sin(uTime * 1.5 + ph) * 0.6 + sin(uTime * 3.1 + ph * 1.7) * 0.25;
        transformed.x += sw * 0.16 * position.y * position.y; transformed.z += sw * 0.07 * position.y * position.y;
        #endif`);
    // a blade is lit like the ground it grows from, whichever side is seen
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  const tufts = [], o = new THREE.Object3D(), col = new THREE.Color();
  const tryTuft = (x, z, dens) => {
    if (built(x, z)) return;
    const d = dirtAt(x, z), b = bloomAt(x, z);
    if (R() < d * 1.25 || R() > dens) return;
    tufts.push([x, z, b, 0.06 + R() * R() * 0.11 + (1 - d) * 0.02, R() * TAU, R()]);
  };
  for (let i = 0; i < 190000; i++) tryTuft((R() - 0.5) * 52, (R() - 0.5) * 34 + 1, 1);
  for (let i = 0; i < 60000; i++) { const a = R() * TAU, r = 18 + R() * 30; tryTuft(Math.cos(a) * r, Math.sin(a) * r, 0.55); }
  const grass = new THREE.InstancedMesh(tg, tm, tufts.length);
  const mc = K.noise2(204, 8);
  tufts.forEach(([x, z, b, h, a, r], i) => {
    o.position.set(x, 0, z); o.rotation.set(0, a, 0); o.scale.set(h * 1.5, h, h * 1.5); o.updateMatrix(); grass.setMatrixAt(i, o.matrix);
    const mac = K.fbm(mc, (x * 0.021 + 100) * 8, (z * 0.021 + 100) * 8, 4);
    col.setRGB(0.34, 0.50, 0.17, THREE.SRGBColorSpace).lerp(new THREE.Color().setRGB(0.46, 0.57, 0.21, THREE.SRGBColorSpace), mac * 0.7 + r * 0.3).multiplyScalar(0.88 + r * 0.22);
    if (b > 0.4) col.lerp(new THREE.Color().setRGB(0.16, 0.44, 0.25, THREE.SRGBColorSpace), 0.5);
    grass.setColorAt(i, col);
  });
  grass.receiveShadow = true; grass.userData.noAO = true; grass.frustumCulled = false;
  group.add(grass);

  // ---- flowers: wild ones in the grass, and the Bloom's small lights (dim by day, bright at night)
  const fl = [], bl = [];
  for (let i = 0; i < 2600; i++) { const x = (R() - 0.5) * 50, z = (R() - 0.5) * 32 + 1; if (built(x, z) || dirtAt(x, z) > 0.3) continue; (bloomAt(x, z) > 0.5 ? (i % 3 ? [] : bl) : fl).push({ p: [x, 0.1 + R() * 0.06, z], s: 0.6 + R() * 0.7, r: [R() * 0.5, R() * 6, R() * 0.5] }); }
  for (let i = 0; i < 160; i++) { const a = R() * TAU, r = 1.9 + R() * 4, x = SITE.grove[0] + Math.cos(a) * r, z = SITE.grove[1] + Math.sin(a) * r; if (bloomAt(x, z) > 0.5) bl.push({ p: [x, 0.09 + R() * 0.1, z], s: 0.6 + R() * 0.8, r: [0, R() * 6, 0] }); }
  const petal = new THREE.CircleGeometry(0.035, 6); petal.rotateX(-Math.PI / 2);
  const wild = K.scatter(petal, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), fl.filter((_, i) => i % 7 === 0), group);
  for (let i = 0; i < wild.count; i++) wild.setColorAt(i, col.set([0xffffff, 0xf7e27a, 0xf2b6c8, 0xdfe6ff][i % 4]));
  wild.castShadow = false; wild.userData.noAO = true;
  const bloomMat = new THREE.MeshStandardMaterial({ color: 0x0c1a14, emissive: K.PAL.fey, emissiveIntensity: 0.8 });
  const lights = K.scatter(new THREE.SphereGeometry(0.022, 6, 4), bloomMat, bl, group);
  lights.castShadow = false; lights.userData.noAO = true;

  // ---- rocks: a few lumpy shapes, flat shaded
  const rockGeo = (seed) => { const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, n = K.noise2(seed, 8);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.72 + K.fbm(n, x * 1.3 + 4, z * 1.3 + y * 1.7 + 4, 2) * 0.62 + (n(x * 5 + 2, y * 5 + z * 5 + 2) - 0.5) * 0.07; p.setXYZ(i, x * k, Math.max(y * k * 0.72, -0.2), z * k); }
    const g2 = K.BGU.mergeVertices(g); g2.computeVertexNormals(); return g2; };
  const rockM = new THREE.MeshStandardMaterial({ color: 0x8e8a80, roughness: 0.92, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 3, 3), bumpScale: 6 });
  for (const seed of [301, 302, 303]) {
    const items = [];
    for (let i = 0; i < 16; i++) { const cx = (R() - 0.5) * 46, cz = (R() - 0.5) * 30; for (let j = 0; j < 1 + Math.floor(R() * 3); j++) { const x = cx + (R() - 0.5) * 1.4, z = cz + (R() - 0.5) * 1.4; if (built(x, z) || dirtAt(x, z) > 0.2 || Math.abs(z - SITE.roadZ) < 2.2) continue; const s = 0.1 + R() * R() * 0.38; items.push({ p: [x, s * 0.2, z], s: [s * (0.8 + R() * 0.6), s * (0.6 + R() * 0.5), s], r: [0, R() * 6, 0] }); } }
    K.scatter(rockGeo(seed), rockM, items, group);
  }

  // ---- trees round the edge (three shapes), and hills far off
  const treeKinds = [11, 23, 37, 41, 58].map((seed) => makeTree(K, seed));
  let nt = 0;
  for (let i = 0; i < 400 && nt < 95; i++) {
    const a = R() * TAU, r = 15 + R() * 40, x = Math.cos(a) * r * 1.3, z = Math.sin(a) * r - 5;
    if (z > 8 && Math.abs(x) < 32) continue;                                 // keep the camera's side open
    if (Math.abs(z - SITE.roadZ) < 3.5 || dirtAt(x, z) > 0.1 || bloomAt(x, z) > 0.05 || Math.max(Math.abs(x - SITE.foundry[0]), Math.abs(z - SITE.foundry[1])) < 6 || Math.hypot(x - SITE.grove[0], z - SITE.grove[1]) < 8.5) continue;
    const t = treeKinds[nt % 5].clone(); t.position.set(x, 0, z); t.rotation.y = R() * 6; const sc = 0.55 + R() * 0.35; t.scale.set(sc, sc * (0.95 + R() * 0.2), sc); group.add(t); nt++;
  }
  // undergrowth: low bushes of the same leaf cards, in loose drifts
  const bush = [];
  for (let i = 0; i < 70; i++) {
    const cx = (R() - 0.5) * 60, cz = (R() - 0.5) * 40 - 2;
    for (let j = 0; j < 1 + Math.floor(R() * 3); j++) {
      const x = cx + (R() - 0.5) * 2.4, z = cz + (R() - 0.5) * 2.4, rr = 0.28 + R() * 0.3;
      if (built(x, z) || dirtAt(x, z) > 0.05 || Math.abs(z - SITE.roadZ) < 2.6 || bloomAt(x, z) > 0.3 || Math.max(Math.abs(x - SITE.foundry[0]), Math.abs(z - SITE.foundry[1])) < 4.5) continue;
      for (let k = 0; k < 12; k++) { const a = R() * TAU, e = R() * 1.3, d = rr * (0.5 + R() * 0.6); bush.push({ p: [x + Math.cos(a) * Math.cos(e) * d, 0.08 + Math.sin(e) * d * 0.9, z + Math.sin(a) * Math.cos(e) * d], s: 0.42 + R() * 0.3, ctr: [x, 0, z], c: [0xffffff, 0xdfe8c0, 0xc4d6a4][k % 3] }); }
    }
  }
  K.foliage(bush, { radius: 0.4, color: 0x5a9440, seed: 77, parent: group });
  const hp = [], hi = [], hn = K.noise2(501, 16), SEG = 120;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= SEG; i++) { const a = i / SEG * TAU, r = 75 + j * 22, k = Math.sin(j / 4 * Math.PI); hp.push(Math.cos(a) * r, k * (5 + K.fbm(hn, i / SEG * 16, j * 0.7, 3) * 22), Math.sin(a) * r); }
  for (let j = 0; j < 4; j++) for (let i = 0; i < SEG; i++) { const a = j * (SEG + 1) + i, b = a + 1, c = a + SEG + 1, d = c + 1; hi.push(a, c, b, b, c, d); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); hg.setIndex(hi); hg.computeVertexNormals();
  const hills = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0x4a7340, roughness: 1 })); hills.userData.noAO = true; group.add(hills);

  stage.scene.add(group);
  return { group, update(t, night) { tU.uTime.value = t; bloomMat.emissiveIntensity = K.lerp(0.7, 3.2, night); } };
}
