// A throwaway stand-in for view3d/actors.js (the RIG helper's roster), with the same seam (view3d/DESIGN.md
// section 2): team-coloured capsules for units and blocks for buildings, of the right radius, footprint and height,
// one instanced draw call each. index.js uses it only while actors.js does not exist.
import * as THREE from 'three';

const T = 32;
// heights (tiles) by size class: infantry ~0.7, a Steam Walker ~1.45, an Ironclad ~1.2 (wide), buildings 0.65 x size
export function unitHeight(info) {
  const r = info ? info.radius : 0.3;
  if (r <= 0.35) return 0.7;
  if (r <= 0.6) return 0.7 + (r - 0.35) * 3;
  return Math.min(2.2, 1.0 + r * 0.4);
}
export function bldHeight(size) { return Math.min(2.8, 0.65 * size); }
export const AIR_ALT = 2.4;

export function makeActors(stage, { heightAt }) {
  const group = new THREE.Group(); group.name = 'actors-stub';
  stage.scene.add(group);
  // a capsule with a nose toward +z, so facing shows
  const cap = new THREE.CapsuleGeometry(1, 1, 4, 12); cap.translate(0, 1.5, 0);
  const nose = new THREE.BoxGeometry(0.5, 0.4, 0.8); nose.translate(0, 1.6, 0.9);
  const uGeo = mergeTwo(cap, nose);
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const uMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.1 });
  const bMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.05 });
  let units = new THREE.InstancedMesh(uGeo, uMat, 64), blds = new THREE.InstancedMesh(bGeo, bMat, 32);
  for (const m of [units, blds]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
  const o = new THREE.Object3D(), col = new THREE.Color();
  let list = [], nU = 0, nB = 0;
  const grow = (m, n, geo, mat) => {
    if (n <= m.count && m.instanceMatrix.count >= n) return m;
    const cap = Math.max(n, m.instanceMatrix.count * 2);
    group.remove(m); m.dispose();
    const k = new THREE.InstancedMesh(geo, mat, cap); k.castShadow = true; k.receiveShadow = true; k.frustumCulled = false; group.add(k);
    return k;
  };
  return {
    // ents: the client's entities this frame (already filtered to what the player may see)
    sync(ents) { list = ents; },
    update(now) {
      let u = 0, b = 0;
      const nu = list.filter((e) => !e.isBld && !e.isRes).length, nb = list.filter((e) => e.isBld).length;
      if (nu > units.instanceMatrix.count) units = grow(units, nu, uGeo, uMat);
      if (nb > blds.instanceMatrix.count) blds = grow(blds, nb, bGeo, bMat);
      for (const e of list) {
        if (e.isRes) continue;
        const x = e.x / T, z = e.y / T;
        col.set(e.col || '#999999');
        if (e.isBld) {
          const s = e.w, info = D.buildings[e.kind], p = e.extra && e.extra.p !== undefined ? Math.max(0.08, e.extra.p / 100) : 1;
          const y = heightAt(x, z);
          o.position.set(x, y - 0.05, z); o.rotation.set(0, 0, 0); o.scale.set(s - 0.3, bldHeight(s) * p + 0.05, s - 0.3); o.updateMatrix();
          blds.setMatrixAt(b, o.matrix); blds.setColorAt(b, e.ghost ? col.multiplyScalar(0.6) : col); b++;
        } else {
          const info = D.units[e.kind], r = info ? info.radius : 0.3, hgt = unitHeight(info);
          const y = heightAt(x, z) + (e.air ? AIR_ALT : 0);
          o.position.set(x, y, z); o.rotation.set(0, Math.PI / 2 - (e.face || 0), 0);
          // the capsule is radius 1, 3 tall: scaled to the unit's radius and height
          o.scale.set(r, hgt / 3, r); o.updateMatrix();
          units.setMatrixAt(u, o.matrix); units.setColorAt(u, col); u++;
        }
      }
      units.count = u; blds.count = b; nU = u; nB = b;
      units.instanceMatrix.needsUpdate = true; blds.instanceMatrix.needsUpdate = true;
      if (units.instanceColor) units.instanceColor.needsUpdate = true;
      if (blds.instanceColor) blds.instanceColor.needsUpdate = true;
    },
    preload() {},
    stats() { return { units: nU, buildings: nB, drawCalls: 2 }; },
    dispose() { stage.scene.remove(group); units.dispose(); blds.dispose(); uGeo.dispose(); bGeo.dispose(); uMat.dispose(); bMat.dispose(); },
  };
}
function mergeTwo(a, b) {
  const ga = a.index ? a.toNonIndexed() : a, gb = b.index ? b.toNonIndexed() : b;
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) {
    const A = ga.attributes[k].array, B = gb.attributes[k].array, C = new Float32Array(A.length + B.length);
    C.set(A); C.set(B, A.length); g.setAttribute(k, new THREE.BufferAttribute(C, 3));
  }
  return g;
}
