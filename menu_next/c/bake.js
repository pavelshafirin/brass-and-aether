// Baking static scenery: everything under a group that never moves is merged into one mesh per material, so a camp
// of tents, crates, lamps and poles costs a few dozen draw calls instead of a thousand. Sprites (halos), instanced
// meshes and particle groups (userData.keep) are moved across whole, keeping where they are; meshes marked
// userData.dynamic are left alone.
import * as K from '../../view3d_demo/kit.js';
const THREE = K.THREE;

export function mergeStatics(src) {
  src.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(src.matrixWorld).invert(), by = new Map(), keep = [];
  const visit = (o) => {
    if (o !== src && (o.userData.keep || o.userData.dynamic || (o.isGroup && o.children.length && o.children.every((c) => c.isSprite)) || o.isSprite || o.isInstancedMesh || o.isPoints || o.isSkinnedMesh)) { keep.push(o); return; }
    if (o.isMesh) {
      let g = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const key = o.material; if (!by.has(key)) by.set(key, { geos: [], shadow: o.castShadow }); by.get(key).geos.push(g);
    }
    for (const c of o.children) visit(c);
  };
  visit(src);
  const out = new THREE.Group();
  for (const [m, { geos, shadow }] of by) { const mesh = new THREE.Mesh(K.BGU.mergeGeometries(geos), m); mesh.castShadow = shadow; mesh.receiveShadow = true; out.add(mesh); }
  out.position.copy(src.position); out.quaternion.copy(src.quaternion); out.scale.copy(src.scale);
  if (src.parent) src.parent.add(out);
  out.updateMatrixWorld(true);
  for (const o of keep) out.attach(o);
  if (src.parent) src.parent.remove(src);
  return out;
}

// Many copies of a few models (the forest's trees): each copy is a child of `group` with userData.kind naming its
// model in `kinds`. They become one instanced mesh per model part, so a forest of a hundred and fifty trees is a dozen
// draw calls. Instanced parts inside the model (leaf cards) become one instanced mesh with a card per copy per card;
// their per-instance attributes (colours, the cards' normals) are repeated, normals turned with the copy.
export function instanceClones(group, kinds) {
  const byKind = new Map();
  for (const c of group.children) { const k = c.userData.kind; if (!byKind.has(k)) byKind.set(k, []); byKind.get(k).push(c); }
  const out = new THREE.Group(), m = new THREE.Matrix4(), m2 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), col = new THREE.Color();
  for (const [k, copies] of byKind) {
    const src = kinds[k]; src.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(src.matrixWorld).invert(), parts = new Map();
    src.traverse((o) => {
      if (!o.isMesh) return;
      const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
      if (o.isInstancedMesh) {
        const n = o.count, N = n * copies.length, im = new THREE.InstancedMesh(o.geometry.clone(), o.material, N);
        const aN = o.geometry.attributes.aN, aN2 = aN ? new Float32Array(N * 3) : null;
        copies.forEach((c, j) => {
          c.updateMatrix(); q.setFromEuler(c.rotation);
          for (let i = 0; i < n; i++) {
            o.getMatrixAt(i, m); m2.multiplyMatrices(c.matrix, local).multiply(m); im.setMatrixAt(j * n + i, m2);
            if (o.instanceColor) { o.getColorAt(i, col); im.setColorAt(j * n + i, col); }
            if (aN2) { v.fromBufferAttribute(aN, i).applyQuaternion(q); aN2.set([v.x, v.y, v.z], (j * n + i) * 3); }
          }
        });
        if (aN2) im.geometry.setAttribute('aN', new THREE.InstancedBufferAttribute(aN2, 3));
        im.castShadow = o.castShadow; im.receiveShadow = true; im.userData.noAO = o.userData.noAO; im.frustumCulled = false;
        out.add(im);
      } else {
        let g = o.geometry.clone().applyMatrix4(local); if (g.index) g = g.toNonIndexed();
        for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal' && a !== 'uv') g.deleteAttribute(a);
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        if (!parts.has(o.material)) parts.set(o.material, { geos: [], shadow: o.castShadow }); parts.get(o.material).geos.push(g);
      }
    });
    for (const [mat, { geos, shadow }] of parts) {
      const im = new THREE.InstancedMesh(K.BGU.mergeGeometries(geos), mat, copies.length);
      copies.forEach((c, j) => { c.updateMatrix(); im.setMatrixAt(j, c.matrix); });
      im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; out.add(im);
    }
  }
  return out;
}
