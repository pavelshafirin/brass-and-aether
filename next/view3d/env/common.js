// What every environment prop shares: the clock and wind, the theme palettes, a parts builder that merges a prop into
// a few static meshes (one per material) with baked occlusion in vertex colours and per-vertex wind weights, the
// props' materials (one shader patch on MeshStandardMaterial: wind sway, snow on upward faces, world-space triplanar
// rock, night glow, impostor normals) and the impostor baker that turns a tree into a few lit cards for far zoom.
//
// A prop module exports build(K, { kind, lod, seed, theme, variant }) -> [{ geometry, material, castShadow, wind,
// depthMaterial }]: merged static geometry in tiles (y up, standing on y = 0, centred on the origin), to be drawn
// with InstancedMesh. K is accepted for the common signature; the props take their helpers from ./kit.js.
import * as K from './kit.js';
// impostor textures put in from a worker, IndexedDB or view3d/env/baked/ (by key) are used instead of a bake
import { texture, PAINT } from './tex.js';
export { K };
export const THREE = K.THREE, BGU = K.BGU, TAU = Math.PI * 2;
const V3 = THREE.Vector3;

// ---- shared uniforms. The page sets ENV.uTime.value (seconds) and ENV.uNight.value (0 day .. 1 night) each frame;
// the wind's direction and strength may change with the weather.
export const ENV = {
  uTime: { value: 0 }, uNight: { value: 0 },
  uWindDir: { value: new THREE.Vector2(0.83, 0.55) }, uWindStr: { value: 1 },
  uBumpBand: { value: 0.65 },     // [smooth: n-prof] how much of the relief fades where it is finer than a pixel (envMat)
};

// ---- the themes (the same five the 2D painter knows: render.js THEMES). Each is graded as one palette: the ground's
// colour by height (for tinting what grows from it), how much snow lies on upward faces, the rock's base colours,
// and a grade every prop of the theme is multiplied by so trees, rocks and ground cover sit together.
export const THEMES = {
  temperate: { snow: 0, rock: [0x8a867a, 0x9a8f7c, 0x8c8478], grade: [1, 1, 1], dry: 0, grass: [0x4f6e2e, 0x8a7d3e, 0x7a7656], wood: 0x6a5238 },
  autumn: { snow: 0, rock: [0x8c857a, 0x988a76, 0x8e877c], grade: [1.03, 0.99, 0.94], dry: 0.3, grass: [0x6d6a34, 0x9a7440, 0x847a66], wood: 0x6a4e34 },
  snow: { snow: 1, rock: [0x7d8594, 0x8a909c, 0x8e96a6], grade: [0.96, 0.99, 1.05], dry: 0.4, grass: [0x8a7c56, 0x8e8460, 0x7e7a68], wood: 0x5e4c3c },
  desert: { snow: 0, rock: [0xb0805a, 0xa06e4c, 0x8c5e44], grade: [1.05, 1.0, 0.92], dry: 1, grass: [0x9c8c52, 0x96764a, 0x80664c], wood: 0x7a6044 },
  volcanic: { snow: 0, rock: [0x45403f, 0x4f4744, 0x413e44], grade: [0.95, 0.94, 0.95], dry: 0.8, grass: [0x5a5a3a, 0x5e5440, 0x504c46], wood: 0x3a3028 },
};
export const theme = (t) => THEMES[t] || THEMES.temperate;
const snowU = {};
export function snowUniform(t) { return snowU[t] || (snowU[t] = { value: theme(t).snow, th: t }); }

// ---- small maths
export const clamp = K.clamp, lerp = K.lerp, smooth = K.smooth, rng = K.rng, hash = K.hash;
export const col = (hex) => new THREE.Color(hex);
// a linear colour multiplier [r, g, b] from an sRGB hex (vertex colours are linear)
export function lin(hex, k = 1) { const c = new THREE.Color().setHex(hex, THREE.SRGBColorSpace); return [c.r * k, c.g * k, c.b * k]; }
export const mixc = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// ---- geometry helpers
// A tube along points with radii: rings of `seg` sides, no caps (branch ends hide inside crowns, the foot in the
// ground). UVs: u round (uRep repeats), v along the length in units of the circumference, so bark keeps its aspect.
// pts: [[x,y,z], ...], rad: [r, ...]; o: { seg, uRep, up (a hint for the first ring's frame), cap (close the end) }
export function tube(pts, rad, o = {}) {
  const seg = o.seg || 6, n = pts.length, P = pts.map((p) => new V3(...p));
  const pos = [], nor = [], uv = [], idx = [];
  let side = null, up = null, len = 0;
  const circ = TAU * Math.max(1e-3, rad[0]) / (o.uRep || 1);
  for (let i = 0; i < n; i++) {
    const t = new V3().subVectors(P[Math.min(i + 1, n - 1)], P[Math.max(i - 1, 0)]).normalize();
    if (!side) { const a = Math.abs(t.y) < 0.95 ? new V3(0, 1, 0) : new V3(1, 0, 0); side = new V3().crossVectors(a, t).normalize(); }
    else side.sub(t.clone().multiplyScalar(side.dot(t))).normalize();            // carried along: no twist at the bends
    up = new V3().crossVectors(t, side).normalize();
    if (i) len += P[i].distanceTo(P[i - 1]);
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * TAU, c = Math.cos(a), s = Math.sin(a), r = rad[i];
      const nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
      pos.push(P[i].x + nx * r, P[i].y + ny * r, P[i].z + nz * r); nor.push(nx, ny, nz);
      uv.push(k / seg * (o.uRep || 1), len / circ);
    }
  }
  const W = seg + 1;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * W + k, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  if (o.cap) { const c0 = pos.length / 3, e = P[n - 1]; pos.push(e.x, e.y, e.z); const t = new V3().subVectors(P[n - 1], P[n - 2]).normalize(); nor.push(t.x, t.y, t.z); uv.push(0.5, len / circ); for (let k = 0; k < seg; k++) idx.push((n - 1) * W + k, (n - 1) * W + k + 1, c0); }
  return geo(pos, nor, uv, idx);
}
export function geo(pos, nor, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Array(pos.length / 3 * 2).fill(0), 2));
  if (idx) g.setIndex(idx);
  if (!nor) g.computeVertexNormals();
  return g;
}
// One card: a quad centred at c with axes ax (half width) and ay (half height); uv rectangle [u0, v0, u1, v1] of an
// atlas; n: the normal every corner gets (for foliage, the crown's outward direction rather than the card's own, which
// gives a crown soft, rounded light). bend bows the card's far edge back along n (a drooping leaf spray).
export function card(c, ax, ay, uvr, n, bend = 0) {
  const [u0, v0, u1, v1] = uvr, pos = [], nor = [], uv = [], N = n || new V3().crossVectors(ax, ay).normalize();
  const rows = bend ? 2 : 1;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= 1; i++) {
    const y = j / rows * 2 - 1, x = i * 2 - 1, b = bend * (y + 1) * (y + 1) * 0.25;
    pos.push(c.x + ax.x * x + ay.x * y - N.x * b, c.y + ax.y * x + ay.y * y - N.y * b, c.z + ax.z * x + ay.z * y - N.z * b);
    nor.push(N.x, N.y, N.z); uv.push(lerp(u0, u1, i), lerp(v0, v1, j / rows));
  }
  const idx = [];
  for (let j = 0; j < rows; j++) { const a = j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return geo(pos, nor, uv, idx);
}
// any geometry, placed: { p: [x,y,z], r: [rx,ry,rz] (radians), s: number | [x,y,z] }
export function place(g, o = {}) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]), o.order || 'YXZ'));
  const s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
  m.compose(new V3(...(o.p || [0, 0, 0])), q, new V3(...s));
  return g.applyMatrix4(m);
}
export function tris(g) { return (g.index ? g.index.count : g.attributes.position.count) / 3; }

// ---- the parts builder: add(material, geometry, { color, wind }) many times, then finish() merges everything that
// shares a material into one geometry. color: [r,g,b] (linear multiplier) or fn(p: Vector3, n: Vector3, i) -> [r,g,b]
// (baked occlusion, moss, scorch); wind: a number (sway in tiles at this part) or fn(p) -> [sway, flutter].
export class Parts {
  constructor() { this.by = new Map(); }
  add(mat, g, o = {}) {
    if (!g.index) { const n = g.attributes.position.count, ix = []; for (let i = 0; i < n; i++) ix.push(i); g.setIndex(ix); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'aWind', 'aPlane'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const P = g.attributes.position, N = g.attributes.normal, n = P.count;
    if (!g.attributes.color) {
      const c = new Float32Array(n * 3), p = new V3(), nn = new V3();
      for (let i = 0; i < n; i++) {
        let v = o.color || [1, 1, 1];
        if (typeof v === 'function') { p.fromBufferAttribute(P, i); nn.fromBufferAttribute(N, i); v = v(p, nn, i); }
        c[i * 3] = v[0]; c[i * 3 + 1] = v[1]; c[i * 3 + 2] = v[2];
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (!g.attributes.aWind) {
      const w = new Float32Array(n * 2), p = new V3();
      for (let i = 0; i < n; i++) {
        let v = o.wind || 0;
        if (typeof v === 'function') { p.fromBufferAttribute(P, i); v = v(p); }
        if (typeof v === 'number') v = [v, 0];
        w[i * 2] = v[0]; w[i * 2 + 1] = v[1];
      }
      g.setAttribute('aWind', new THREE.BufferAttribute(w, 2));
    }
    if (!this.by.has(mat)) this.by.set(mat, []);
    this.by.get(mat).push(g);
    return g;
  }
  finish() {
    const out = [];
    for (const [m, gs] of this.by) {
      const hasPlane = gs.some((g) => g.attributes.aPlane);
      if (hasPlane) for (const g of gs) if (!g.attributes.aPlane) g.setAttribute('aPlane', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      const g = BGU.mergeGeometries(gs);
      g.computeBoundingBox(); g.computeBoundingSphere();
      out.push({ geometry: g, material: m, castShadow: m.userData.castShadow !== false, wind: !!m.userData.wind, depthMaterial: m.userData.depth || null, cutout: !!m.alphaTest || !!m.transparent });
    }
    return out;
  }
}
export function countTris(parts) { return Math.round(parts.reduce((s, p) => s + tris(p.geometry), 0)); }

// ---- materials. One patch on MeshStandardMaterial covers every prop. f (features):
//   wind: sway by the aWind attribute (x: sway in tiles, y: leaf flutter), from ENV's clock, phase from the instance
//   snow: white on upward faces by the theme's snow uniform (and a little noise so the edge is ragged)
//   tri: world-space triplanar colour and bump from map / f.bump (rock that works at any scale: cliffs, boulders)
//   strata: (with tri) bands of colour across world height, tilted and wavy, so rocks and cliffs show bedding
//   imp: an impostor (normals from f.nrm, an object-space normal texture; cards fade by how square they face the eye)
//   glow: emissive that comes up at night (emissiveIntensity x mix(f.day, f.night, uNight))
const NOISE_GLSL = `
float eHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float eNoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(eHash(i), eHash(i + vec3(1,0,0)), f.x), mix(eHash(i + vec3(0,1,0)), eHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(eHash(i + vec3(0,0,1)), eHash(i + vec3(1,0,1)), f.x), mix(eHash(i + vec3(0,1,1)), eHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
const WIND_GLSL = `
  #ifdef ENV_WIND
  {
    vec3 eIP = modelMatrix[3].xyz;
    #ifdef USE_INSTANCING
    eIP += instanceMatrix[3].xyz;
    #else
    eIP += aOrigin;          // (merged props, scenery.js MERGE_V: each vertex's own plant; zero on a plain mesh)
    #endif
    float ph = dot(eIP.xz, vec2(0.37, 0.53));
    float gust = 0.6 + 0.4 * sin(uTime * 0.27 + eIP.x * 0.045 + eIP.z * 0.031);
    float sway = (sin(uTime * 1.05 + ph) * 0.65 + sin(uTime * 2.2 + ph * 1.7) * 0.25 + 0.35) * gust * uWindStr;
    transformed.xz += uWindDir * (sway * aWind.x);
    transformed.y -= abs(sway) * aWind.x * 0.25;
    float fl = sin(uTime * 5.5 + dot(position, vec3(9.1, 7.3, 8.7)) + ph) * aWind.y * uWindStr * gust;
    transformed += objectNormal * fl * 0.022;
  }
  #endif
`;
let mats = {};
export function resetMats() { mats = {}; }
export function envMat(key, p, f = {}) {
  if (mats[key]) return mats[key];
  const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.9, metalness: 0 }, p));
  m.name = key;
  const U = { uTime: ENV.uTime, uNight: ENV.uNight, uWindDir: ENV.uWindDir, uWindStr: ENV.uWindStr,
    uSnow: f.snowU || { value: 0 }, tBump: { value: f.bump || null }, uTri: { value: f.triScale || 0.5 }, uBumpK: { value: f.bumpK || 1 },
    uBumpBand: ENV.uBumpBand,   // [smooth: n-prof]
    tNrm: { value: f.nrm || null }, uGlow: { value: new THREE.Vector2(f.day === undefined ? 0.3 : f.day, f.night === undefined ? 3 : f.night) },
    uStrata: { value: new THREE.Vector4(...(f.strata || [0, 0, 0, 0])) }, uSnowLo: { value: f.snowLo === undefined ? 0.45 : f.snowLo }, uImp: { value: new THREE.Vector4(...(f.imp && f.imp.length ? f.imp : [1, 1, 8, 0])) } };
  m.userData.U = U; m.userData.wind = !!f.wind; m.userData.castShadow = f.castShadow !== false;
  const defs = [];
  if (f.wind) defs.push('ENV_WIND'); if (f.snow) defs.push('ENV_SNOW'); if (f.tri) defs.push('ENV_TRI'); if (f.strata) defs.push('ENV_STRATA');
  if (f.noflip) defs.push('ENV_NOFLIP'); if (f.imp) defs.push('ENV_IMP'); if (f.impi) defs.push('ENV_IMPI'); if (f.glow) defs.push('ENV_GLOW'); if (f.bump && !f.tri) defs.push('ENV_UVBUMP');
  m.customProgramCacheKey = () => 'env:' + defs.join(',');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    // (a copy: sh.defines is the material's own object, STANDARD's, and adding to it changed the material's program
    // key after its first compile, so the next time three.js looked again (the hour's new sky at dusk, a new kind of
    // mesh) it compiled the same shader a second time in play: dev/hitch3d.js, every prop material at dusk)
    sh.defines = Object.assign({}, sh.defines); for (const d of defs) sh.defines[d] = '';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aWind; attribute vec3 aPlane; attribute vec3 aOrigin;
        uniform float uTime, uWindStr; uniform vec2 uWindDir;
        varying vec3 vEWP; varying vec3 vEWN; varying float vEFade; varying mat3 vEIRot;
        uniform vec4 uImp; varying vec3 vImpF; varying vec2 vImpUV;
        varying float vImpSL;
        #ifdef ENV_IMPI
        attribute vec4 aImpI;          // radius, centre height, row in the atlas, snow line
        #endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + WIND_GLSL)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 eWP = vec4(transformed, 1.0);
          mat3 eM = mat3(modelMatrix);
          #ifdef USE_INSTANCING
          eWP = instanceMatrix * eWP; eM = eM * mat3(instanceMatrix);
          #endif
          eWP = modelMatrix * eWP; vEWP = eWP.xyz;
          vEWN = normalize(eM * objectNormal);
          vEIRot = mat3(normalize(eM[0]), normalize(eM[1]), normalize(eM[2]));
          vEFade = 1.0;
          #ifdef ENV_IMP
          // the impostor: a quad turned to face the eye (the light, in the shadow pass), showing the baked view
          // nearest the eye's direction round the prop; the two nearest are mixed by a dither
          vec4 eI = vec4(uImp.x, uImp.y, 0.0, 1.0);
          #ifdef ENV_IMPI
          eI = aImpI;            // batched: this instance's radius, centre height and row in the shared atlas
          #endif
          vec4 eC = vec4(0.0, eI.y, 0.0, 1.0);
          #ifdef USE_INSTANCING
          eC = instanceMatrix * eC;
          #endif
          eC = modelMatrix * eC;
          float eS = length(eM[0]);
          vec3 zc = normalize(cameraPosition - eC.xyz), xc = normalize(cross(vec3(0.0, 1.0, 0.0), zc)), yc = cross(zc, xc);
          vec3 eWP2 = eC.xyz + (xc * aPlane.x + yc * aPlane.y) * eI.x * eS;
          vEWP = eWP2; vEWN = zc;
          mvPosition = viewMatrix * vec4(eWP2, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          vec3 zo = transpose(vEIRot) * zc;
          float fr = mod(atan(zo.x, zo.z) / 6.2831853 * uImp.z + uImp.z, uImp.z);
          vImpF = vec3(floor(fr), mod(floor(fr) + 1.0, uImp.z), fract(fr));
          vImpUV = aPlane.xy * 0.5 + 0.5;
          #ifdef ENV_IMPI
          vImpUV.y = (eI.z + vImpUV.y) / uImp.w; vImpSL = eI.w;
          #endif
          #endif
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uSnow, uTri, uBumpK, uSnowLo, uNight, uBumpBand; uniform sampler2D tBump, tNrm; uniform vec2 uGlow; uniform vec4 uStrata;
        varying vec3 vEWP; varying vec3 vEWN; varying float vEFade; varying mat3 vEIRot;
        uniform vec4 uImp; varying vec3 vImpF; varying vec2 vImpUV; vec2 eIUV, eIUV2; float eIW = 0.0; varying float vImpSL;
        ${NOISE_GLSL}
        vec3 eBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float fd) {
          vec3 sX = normalize(dFdx(surf_pos)), sY = normalize(dFdy(surf_pos)), N = surf_norm;
          vec3 R1 = cross(sY, N), R2 = cross(N, sX); float det = dot(sX, R1) * fd;
          vec3 g = sign(det) * (dHdxy.x * R1 + dHdxy.y * R2);
          return normalize(abs(det) * surf_norm - g); }`)
      .replace('#include <map_fragment>', `
        float eH = 0.5;
        #ifdef ENV_TRI
        {
          vec3 tn = pow(abs(normalize(vEWN)), vec3(4.0)); tn /= dot(tn, vec3(1.0));
          vec3 tp = vEWP * uTri;
          vec4 tc = texture2D(map, tp.zy) * tn.x + texture2D(map, tp.xz + 0.37) * tn.y + texture2D(map, tp.xy + 0.71) * tn.z;
          diffuseColor *= tc;
          eH = texture2D(tBump, tp.zy).r * tn.x + texture2D(tBump, tp.xz + 0.37).r * tn.y + texture2D(tBump, tp.xy + 0.71).r * tn.z;
          #ifdef ENV_STRATA
          // bedding: bands across world height, tilted a little and waved by noise, each band its own shade
          float sy = vEWP.y * uStrata.x + dot(vEWP.xz, vec2(0.06, 0.035)) + (eNoise(vEWP * 0.9) - 0.5) * 0.5;
          float band = eHash(vec3(floor(sy), 3.1, 7.7));
          float seam = smoothstep(0.0, 0.08, fract(sy)) * smoothstep(1.0, 0.9, fract(sy));
          diffuseColor.rgb *= mix(1.0 - uStrata.y, 1.0 + uStrata.y * 0.6, band) * mix(1.0 - uStrata.z, 1.0, seam);
          eH = eH * 0.8 + seam * 0.2;
          #endif
        }
        #elif defined(ENV_IMP)
        {
          // (the two views cross-faded, colour and cut-out alike. They were dithered pixel by pixel, one view or the
          // other: a fixed screen-space grain over every far tree, and in the fog of war a stipple, since a pixel the
          // dither cut out shows the ground below, fogged where the ground is rather than where the canopy is)
          // (over the middle half of the turn between two views only: faded all the way across, the two outlines lay
          // over each other most of the time and far trees looked soft)
          eIUV = vec2((vImpF.x + vImpUV.x) / uImp.z, vImpUV.y); eIUV2 = vec2((vImpF.y + vImpUV.x) / uImp.z, vImpUV.y); eIW = smoothstep(0.25, 0.75, vImpF.z);
          diffuseColor *= mix(texture2D(map, eIUV), texture2D(map, eIUV2), eIW);
        }
        #else
        #include <map_fragment>
        #ifdef ENV_UVBUMP
        eH = texture2D(tBump, vMapUv).r;
        #endif
        #endif
        #ifdef ENV_SNOW
        {
          float up = normalize(vEWN).y + (eNoise(vEWP * 5.0) - 0.5) * 0.45 + (eNoise(vEWP * 1.3) - 0.5) * 0.3;
          float eSL = uSnowLo;
          #ifdef ENV_IMPI
          eSL = vImpSL;
          #endif
          float sn = smoothstep(eSL, eSL + 0.25, up) * uSnow;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.9, 0.97), sn);
        }
        #endif`)
      .replace('#include <alphatest_fragment>', `
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        #ifdef ENV_NOFLIP
        normal = normalize(vNormal);
        #endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #if defined(ENV_TRI) || defined(ENV_UVBUMP)
        {
          // [smooth: n-prof] the relief faded where its texels shrink under a pixel (view3d/SMOOTH.md): its slope,
          // taken one pixel apart, there only sparkled, and under the stage's temporal pass it changed so much from
          // one sub-pixel offset to the next that a rock's edges never settled
          #ifdef ENV_TRI
          float eFp = max(length(dFdx(vEWP)), length(dFdy(vEWP))) * uTri * float(textureSize(tBump, 0).x);
          #else
          float eFp = max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * float(textureSize(tBump, 0).x);
          #endif
          normal = eBump(-vViewPosition, normal, vec2(dFdx(eH), dFdy(eH)) * uBumpK * (1.0 - uBumpBand * smoothstep(0.6, 2.0, eFp)), faceDirection);
        }
        #endif
        #ifdef ENV_IMP
        { vec3 on = mix(texture2D(tNrm, eIUV).xyz, texture2D(tNrm, eIUV2).xyz, eIW) * 2.0 - 1.0;
          normal = normalize((viewMatrix * vec4(normalize(vEIRot * on), 0.0)).xyz); }
        #endif`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef ENV_GLOW
        totalEmissiveRadiance *= mix(uGlow.x, uGlow.y, uNight);
        #endif`);
  };
  // the shadow: the same wind and the same cut-out
  if (f.wind || p.alphaTest) {
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: p.map || null, alphaTest: p.alphaTest || 0 });
    d.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U); if (f.wind) { sh.defines = Object.assign({}, sh.defines); sh.defines.ENV_WIND = ''; }
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aWind; attribute vec3 aOrigin; uniform float uTime, uWindStr; uniform vec2 uWindDir;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 objectNormal = vec3(normal);\n' + WIND_GLSL);
    };
    d.customProgramCacheKey = () => 'denv' + (f.wind ? 'w' : '');      // one program for all, not one per material
    m.userData.depth = d;
  }
  if (f.imp) m.userData.depth = impDepth(U, p.map, !!f.impi);
  // what made it, so a material built in a worker can be made again on the page (serial.js)
  m.userData.spec = { key, p, f };
  return (mats[key] = m);
}

// ---- the impostor: the tree rendered from three sides and the top into an albedo atlas and an object-space normal
// atlas; four cards (three upright through the trunk at 60 degrees, one level through the crown) show the views, each
// fading out as it turns edge-on to the eye, and are lit like the real tree by their baked normals.
let bakeR = null;
// (in a worker: its own renderer on an OffscreenCanvas)
function bakeRenderer(r) { if (r) return r; if (!bakeR) { bakeR = new THREE.WebGLRenderer(Object.assign({ antialias: false, alpha: true }, typeof document === 'undefined' ? { canvas: new OffscreenCanvas(1, 1) } : {})); bakeR.setPixelRatio(1); } return bakeR; }
const bakeV = `attribute vec3 color; varying vec2 vUv; varying vec3 vN; varying vec3 vC;
  void main(){ vUv = uv; vN = normal; vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const bakeF = (mode) => `uniform sampler2D map; uniform vec3 base; uniform float useMap, aT, flip; varying vec2 vUv; varying vec3 vN; varying vec3 vC;
  void main(){ vec4 t = useMap > 0.5 ? texture2D(map, vUv) : vec4(1.0); if (t.a < aT) discard;
  ${mode === 'albedo' ? 'gl_FragColor = vec4(pow(clamp(t.rgb * base * vC, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);' : 'vec3 n = normalize(vN) * (gl_FrontFacing || flip < 0.5 ? 1.0 : -1.0); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);'} }`;
// read a render target back, halve it (coverage-weighted, so edges stay clean) and bleed colour into the empty
// pixels round the shapes, so mipmaps do not darken the outline; returns a mipmapped DataTexture (any context)
function readHalf(r, rt, W, H, srgb) {
  const src = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, src);
  const w = W / 2, h = H / 2, d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r0 = 0, g0 = 0, b0 = 0, a0 = 0;
    for (let k = 0; k < 4; k++) { const i = ((y * 2 + (k >> 1)) * W + x * 2 + (k & 1)) * 4, a = src[i + 3] / 255; r0 += src[i] * a; g0 += src[i + 1] * a; b0 += src[i + 2] * a; a0 += a; }
    const o = (y * w + x) * 4;
    if (a0 > 0) { d[o] = r0 / a0; d[o + 1] = g0 / a0; d[o + 2] = b0 / a0; }
    d[o + 3] = a0 / 4 * 255;
  }
  const filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  for (let it = 0; it < 12; it++) {                  // grow colour outward a pixel at a time
    const nf = filled.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (filled[i]) continue;
      let n = 0, r0 = 0, g0 = 0, b0 = 0, j;
      if (x + 1 < w && filled[j = i + 1]) { r0 += d[j * 4]; g0 += d[j * 4 + 1]; b0 += d[j * 4 + 2]; n++; }
      if (x > 0 && filled[j = i - 1]) { r0 += d[j * 4]; g0 += d[j * 4 + 1]; b0 += d[j * 4 + 2]; n++; }
      if (y + 1 < h && filled[j = i + w]) { r0 += d[j * 4]; g0 += d[j * 4 + 1]; b0 += d[j * 4 + 2]; n++; }
      if (y > 0 && filled[j = i - w]) { r0 += d[j * 4]; g0 += d[j * 4 + 1]; b0 += d[j * 4 + 2]; n++; }
      if (n) { d[i * 4] = r0 / n; d[i * 4 + 1] = g0 / n; d[i * 4 + 2] = b0 / n; nf[i] = 1; }
    }
    filled.set(nf);
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}
// The impostor: the prop rendered from eight sides at 50 degrees above the horizon (the game camera's height and the
// sun's) into an albedo atlas and an object-space normal atlas; drawn as one quad that turns to the eye and shows the
// nearest view, lit by the baked normals, so it matches the real model in colour and outline. 2 triangles.
export const IMP_FRAMES = 8, IMP_EL = 50;
export const BAKE_MS = { n: 0, ms: 0 };
const IMP_PX = 64;          // pixels per view: at the far LOD (42 tiles and more) a tree is at most about 50 pixels tall
function impBounds(parts) {
  const bb = new THREE.Box3();
  for (const p of parts) { p.geometry.computeBoundingBox(); bb.union(p.geometry.boundingBox); }
  const C = bb.getCenter(new V3()); C.x = 0; C.z = 0;
  // the frame's half size: the farthest corner of the box from the centre line, seen from any side
  let Rr = 0; for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) Rr = Math.max(Rr, Math.hypot(x, y - C.y, z));
  return { R: Rr * 1.02, cy: C.y };
}
export function bakeImpostor(parts, o = {}) {
  const key = 'imp:' + (o.key || Math.random()), { R, cy } = impBounds(parts);
  let albedo = texture(key + '#a'), normal = texture(key + '#n');
  if (!albedo && PAINT.lazy) { albedo = new THREE.Texture(); albedo.userData.key = key + '#a'; normal = new THREE.Texture(); normal.userData.key = key + '#n'; }
  if (!albedo) {
    const tB = performance.now();
    ({ albedo, normal } = bakeViews(parts, R, cy, o));
    albedo.userData.key = key + '#a'; normal.userData.key = key + '#n';
    BAKE_MS.n++; BAKE_MS.ms += performance.now() - tB;
  }
  return impostor(key, R, cy, albedo, normal, o);
}
// render the eight views (albedo, then object-space normals) and read them back
function bakeViews(parts, Rr, cy, o) {
  const r = bakeRenderer(o.renderer), S = (o.size || IMP_PX) * 2, F = IMP_FRAMES, C = new V3(0, cy, 0);
  const scene = new THREE.Scene();
  const meshes = parts.map((p) => { const m = new THREE.Mesh(p.geometry); m.userData.src = p.material; scene.add(m); return m; });
  const mk = (mode, src) => new THREE.ShaderMaterial({ uniforms: { map: { value: src.map }, base: { value: src.color.clone() }, useMap: { value: src.map ? 1 : 0 }, aT: { value: src.alphaTest || 0.0 }, flip: { value: src.alphaTest ? 0 : 1 } }, vertexShader: bakeV, fragmentShader: bakeF(mode), side: THREE.DoubleSide });
  const out = {}, rt = new THREE.WebGLRenderTarget(S * F, S, { depthBuffer: true }), el = IMP_EL * Math.PI / 180;
  for (const mode of ['albedo', 'normal']) {
    for (const m of meshes) m.material = mk(mode, m.userData.src);
    const prev = r.getRenderTarget(), pc = new THREE.Color(); r.getClearColor(pc); const pa = r.getClearAlpha();
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear();
    for (let v = 0; v < F; v++) {
      const az = v / F * TAU, cam = new THREE.OrthographicCamera(-Rr, Rr, Rr, -Rr, 0.01, 200);
      cam.position.set(Math.sin(az) * Math.cos(el) * 60, C.y + Math.sin(el) * 60, Math.cos(az) * Math.cos(el) * 60); cam.lookAt(C); cam.updateMatrixWorld();
      rt.viewport.set(v * S, 0, S, S); rt.scissor.set(v * S, 0, S, S); rt.scissorTest = true;
      r.setRenderTarget(rt); r.render(scene, cam);
    }
    rt.scissorTest = false; rt.viewport.set(0, 0, S * F, S);
    out[mode] = readHalf(r, rt, S * F, S, mode === 'albedo');
    r.setRenderTarget(prev); r.setClearColor(pc, pa);
    for (const m of meshes) m.material.dispose();
  }
  rt.dispose();
  return out;
}
// the impostor's quad and material from its two atlases
function impostor(key, Rr, cy, albedo, normal, o) {
  const pos = [], nor = [], uv = [], pl = [];
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(0, cy, 0); nor.push(0, 0, 1); uv.push((x + 1) / 2, (y + 1) / 2); pl.push(x, y, 0); }
  const g = geo(pos, nor, uv, [0, 1, 2, 0, 2, 3]);
  g.setAttribute('aPlane', new THREE.Float32BufferAttribute(pl, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
  g.setAttribute('aWind', new THREE.Float32BufferAttribute(new Array(8).fill(0), 2));
  g.boundingSphere = new THREE.Sphere(new V3(0, cy, 0), Rr); g.boundingBox = new THREE.Box3(new V3(-Rr, cy - Rr, -Rr), new V3(Rr, cy + Rr, Rr));
  const mat = envMat(key, { map: albedo, alphaTest: 0.5, roughness: o.rough || 0.85 },
    { imp: [Rr, cy, IMP_FRAMES, 0], nrm: normal, snow: !!o.snow, snowU: o.snowU, snowLo: o.snowLo === undefined ? 0.6 : o.snowLo, castShadow: true });
  mat.shadowSide = THREE.DoubleSide;
  return { geometry: g, material: mat, castShadow: true, wind: false, depthMaterial: mat.userData.depth, cutout: true };
}

// ---- impostors batched: every far tree of a theme in one draw call (and one in the shadow pass). The impostors'
// atlases are stacked into one albedo and one normal atlas, a row each; one material draws them all, each instance
// carrying its radius, centre height and row (aImpI). impostorBatch(key, parts) takes the impostor parts (a tree's
// LOD 2 build), batch.mesh(n) makes an InstancedMesh for n trees, mesh.put(i, matrix, part) places one.
const stack = (ts) => {
  const t0 = ts[0], w = t0.image.width, h = t0.image.height, n = ts.length;
  const level = (get) => { const a = get(ts[0]); const out = new Uint8Array(a.data.length * n); ts.forEach((t, i) => out.set(get(t).data, i * a.data.length)); return { data: out, width: a.width, height: a.height * n }; };
  const top = level((t) => ({ data: t.image.data, width: w, height: h }));
  const T = new THREE.DataTexture(top.data, w, h * n, THREE.RGBAFormat);
  // (stacked mips where the views have their own, cut-out mips that keep the crown's coverage; else generated)
  if (t0.mipmaps && t0.mipmaps.length && ts.every((t) => t.mipmaps && t.mipmaps.length === t0.mipmaps.length)) { T.mipmaps = t0.mipmaps.map((_, l) => level((t) => t.mipmaps[l])); T.generateMipmaps = false; }
  else T.generateMipmaps = true;
  T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.wrapS = T.wrapT = THREE.ClampToEdgeWrapping;
  T.colorSpace = t0.colorSpace; T.anisotropy = t0.anisotropy; T.needsUpdate = true;
  return T;
};
// (what an impostor part is, read from the arguments that made its material, so parts made again from a worker's
// data work the same)
const impOf = (p) => { const sp = p.material.userData.spec, f = sp && sp.f; return f && f.imp && !f.impi ? { R: f.imp[0], cy: f.imp[1], snow: !!f.snow, snowU: f.snowU, lo: f.snowLo === undefined ? 0.6 : f.snowLo } : null; };
export function impostorBatch(key, parts) {
  const list = [], rows = new Map();
  for (const p of parts) { const i = impOf(p); if (i && !rows.has(p.material)) { rows.set(p.material, list.length); list.push(Object.assign({ p }, i)); } }
  list.forEach((p, i) => rows.set(p, i));
  const A = stack(list.map((e) => e.p.material.map)), N = stack(list.map((e) => e.p.material.userData.U.tNrm.value)), snow = list.find((e) => e.snow);
  let Rmax = 0; for (const e of list) Rmax = Math.max(Rmax, e.R + e.cy);
  const mat = envMat('impb:' + key, { map: A, alphaTest: 0.5, roughness: 0.85 },
    { imp: [1, 0, IMP_FRAMES, list.length], impi: true, nrm: N, snow: !!snow, snowU: snow ? snow.snowU : undefined, castShadow: true });
  mat.shadowSide = THREE.DoubleSide;
  const quad = list[0].p.geometry;
  return {
    rows: list.length, material: mat,
    mesh(n) {
      const g = new THREE.BufferGeometry();
      for (const k of ['position', 'normal', 'uv', 'color', 'aWind', 'aPlane']) g.setAttribute(k, quad.attributes[k]);
      g.setIndex(quad.index);
      const I = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); g.setAttribute('aImpI', I);
      // (bounds the size of the largest; the quad's own positions are all at its centre)
      g.boundingSphere = new THREE.Sphere(new V3(0, 0, 0), Rmax); g.boundingBox = new THREE.Box3(new V3(-Rmax, -Rmax, -Rmax), new V3(Rmax, Rmax, Rmax));
      const m = new THREE.InstancedMesh(g, mat, n);
      m.castShadow = true; m.customDepthMaterial = mat.userData.depth; m.userData.noAO = true;
      m.put = (i, matrix, part) => { const e = list[rows.get(part.material)]; m.setMatrixAt(i, matrix); I.setXYZW(i, e.R, e.cy, rows.get(part.material), e.snow ? e.lo : 2.0); I.needsUpdate = true; };
      return m;
    },
  };
}
// the impostor's shadow: the same quad turned to the sun, cut out by the same view
function impDepth(U, map, batched) {
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
  d.onBeforeCompile = (sh) => {
    sh.uniforms.uImp = U.uImp; if (batched) { sh.defines = Object.assign({}, sh.defines); sh.defines.ENV_IMPI = ''; }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aPlane; uniform vec4 uImp; varying vec3 vImpF; varying vec2 vImpUV;\n#ifdef ENV_IMPI\nattribute vec4 aImpI;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          mat3 eM = mat3(modelMatrix);
          vec4 eI = vec4(uImp.x, uImp.y, 0.0, 1.0);
          #ifdef ENV_IMPI
          eI = aImpI;
          #endif
          vec4 eC = vec4(0.0, eI.y, 0.0, 1.0);
          #ifdef USE_INSTANCING
          eC = instanceMatrix * eC; eM = eM * mat3(instanceMatrix);
          #endif
          eC = modelMatrix * eC;
          mat3 R3 = mat3(normalize(eM[0]), normalize(eM[1]), normalize(eM[2]));
          vec3 zc = normalize(cameraPosition - eC.xyz), xc = normalize(cross(vec3(0.0, 1.0, 0.0), zc)), yc = cross(zc, xc);
          vec3 wp = eC.xyz + (xc * aPlane.x + yc * aPlane.y) * eI.x * length(eM[0]);
          mvPosition = viewMatrix * vec4(wp, 1.0); gl_Position = projectionMatrix * mvPosition;
          vec3 zo = transpose(R3) * zc;
          float fr = mod(atan(zo.x, zo.z) / 6.2831853 * uImp.z + uImp.z, uImp.z);
          vImpF = vec3(floor(fr + 0.5), 0.0, 0.0); vImpUV = aPlane.xy * 0.5 + 0.5;
          #ifdef ENV_IMPI
          vImpUV.y = (eI.z + vImpUV.y) / uImp.w;
          #endif
        }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uImp; varying vec3 vImpF; varying vec2 vImpUV;')
      .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vec2((mod(vImpF.x, uImp.z) + vImpUV.x) / uImp.z, vImpUV.y));');
  };
  d.customProgramCacheKey = () => 'dimp' + (batched ? 'i' : '');
  return d;
}
