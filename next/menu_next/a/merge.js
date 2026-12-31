// The demo-kit parts of the vale (the workshop, the telegraph office, the drill yard, the knoll, the railway) are many
// small meshes that never move. mergeStatic() bakes each into one mesh per material (and shadow setting), so a few
// hundred draw calls become a few dozen. What moves (the sheave, the semaphore arms, the coal tubs) is left alone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeStatic(root, keep = []) { const it = mergeSteps(root, keep); let r; while (!(r = it.next()).done); return r.value; }
// the same, the page given a frame whenever 40 ms have gone (the menu's scene is built behind its working interface)
export async function mergeStaticSliced(root, keep = [], pause) {
  const it = mergeSteps(root, keep); let r, t = performance.now();
  while (!(r = it.next()).done) if (performance.now() - t > 40) { await pause(); t = performance.now(); }
  return r.value;
}
function* mergeSteps(root, keep) {
  const keepSet = new Set(keep.filter(Boolean)), buckets = new Map(), inv = new THREE.Matrix4();
  root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
  const kept = (o) => { for (let p = o; p && p !== root; p = p.parent) if (keepSet.has(p)) return true; return false; };
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.visible || kept(o) || o.material.userData.wire) return;   // (wires.js: their ribbons carry their own ends)
    const g = o.geometry; if (!g || !g.attributes.position || g.morphAttributes.position) return;
    const sig = Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize).join(',') + (g.index ? 'i' : 'n');
    const key = o.material.uuid + '|' + sig + '|' + o.castShadow + o.receiveShadow + '|' + o.renderOrder + '|' + (o.userData.noAO ? 1 : 0);
    let b = buckets.get(key); if (!b) buckets.set(key, b = { mat: o.material, list: [], cast: o.castShadow, recv: o.receiveShadow, ro: o.renderOrder, noAO: o.userData.noAO });
    b.list.push(o);
  });
  let before = 0, after = 0;
  for (const b of buckets.values()) {
    before += b.list.length;
    if (b.list.length < 2) { after++; continue; }
    const geos = b.list.map((o) => { const g = o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (g.attributes[k].isInterleavedBufferAttribute) g.setAttribute(k, g.attributes[k].clone()); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); return g; });
    const merged = mergeGeometries(geos, false);
    if (!merged) { after += b.list.length; continue; }
    const m = new THREE.Mesh(merged, b.mat); m.castShadow = b.cast; m.receiveShadow = b.recv; m.renderOrder = b.ro; m.userData.noAO = b.noAO; m.name = 'merged';
    for (const o of b.list) o.removeFromParent();
    root.add(m); after++;
    yield;
  }
  return { before, after };
}
