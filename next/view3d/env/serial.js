// Props as plain data, so a worker can build them and the page only has to make the three.js objects and upload them:
// geometry as typed arrays, materials as the arguments that made them (envMat's key, parameters and features, with
// textures named by key), textures as records (tex.js serialTex).
import { THREE, envMat } from './common.js';
import { texture } from './tex.js';
import { vapour, motes } from './resources.js';

const enc = (v) => {
  if (v && v.isTexture) return { $t: v.userData.key };
  if (v && typeof v === 'object' && 'value' in v && v.th) return { $snow: v.th };
  if (Array.isArray(v)) return v.map(enc);
  if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = enc(x); return o; }
  return v;
};
export function serialParts(parts) {
  const out = [], bufs = [];
  for (const p of parts) {
    const g = p.geometry, attrs = {};
    // copies: the worker keeps its own (a tree's LOD 0 is used again for its impostor), the copies are transferred
    for (const [name, a] of Object.entries(g.attributes)) { const c = a.array.slice(); attrs[name] = { a: c, n: a.itemSize }; bufs.push(c.buffer); }
    const index = g.index ? g.index.array.slice() : null; if (index) bufs.push(index.buffer);
    const bs = g.boundingSphere, bb = g.boundingBox, sp = p.material.userData.spec;
    out.push({ attrs, index, mat: sp.special ? { special: sp.special } : { key: sp.key, p: enc(sp.p), f: enc(sp.f) },
      castShadow: p.castShadow, wind: p.wind, cutout: p.cutout,
      bs: bs ? [bs.center.x, bs.center.y, bs.center.z, bs.radius] : null, bb: bb ? [...bb.min.toArray(), ...bb.max.toArray()] : null });
  }
  return { parts: out, lights: parts.lights || [], bufs };
}
// the texture keys a serialized prop needs
export function texKeys(s, into = new Set()) {
  const walk = (v) => { if (!v || typeof v !== 'object') return; if (v.$t) into.add(v.$t); else for (const x of Object.values(v)) walk(x); };
  for (const p of s.parts) walk(p.mat);
  return into;
}
const dec = (v, snowU) => {
  if (v && v.$t) { const t = texture(v.$t); if (!t) throw new Error('texture not loaded: ' + v.$t); return t; }
  if (v && v.$snow) return snowU(v.$snow);
  if (Array.isArray(v)) return v.map((x) => dec(x, snowU));
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = dec(x, snowU); return o; }
  return v;
};
export function partsFromSerial(s, snowU) {
  const out = s.parts.map((p) => {
    const g = new THREE.BufferGeometry();
    for (const [name, { a, n }] of Object.entries(p.attrs)) g.setAttribute(name, new THREE.BufferAttribute(a, n));
    if (p.index) g.setIndex(new THREE.BufferAttribute(p.index, 1));
    if (p.bs) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(p.bs[0], p.bs[1], p.bs[2]), p.bs[3]);
    if (p.bb) g.boundingBox = new THREE.Box3(new THREE.Vector3(p.bb[0], p.bb[1], p.bb[2]), new THREE.Vector3(p.bb[3], p.bb[4], p.bb[5]));
    const m = p.mat.special === 'vapour' ? vapour() : p.mat.special === 'motes' ? motes() : envMat(p.mat.key, dec(p.mat.p, snowU), dec(p.mat.f, snowU));
    if (p.mat.f && p.mat.f.imp) m.shadowSide = THREE.DoubleSide;
    return { geometry: g, material: m, castShadow: p.castShadow, wind: p.wind, depthMaterial: m.userData.depth || null, cutout: p.cutout };
  });
  out.lights = s.lights;
  return out;
}
