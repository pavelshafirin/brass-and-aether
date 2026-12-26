// A builder for static scenery: parts are placed in world space, given UVs projected along each face's main axis
// (so bricks, slates and planks keep one size whatever the part's size) and baked into one mesh per material when
// build() is called. A whole town costs one draw call per material.
import * as K from '../../view3d_demo/kit.js';
const THREE = K.THREE;

export function builder() {
  const by = new Map();
  const T = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  function projUV(g, su, sv) {
    const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
      a[i * 2] = u * su; a[i * 2 + 1] = v * sv;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  }
  const B = {
    // add a geometry. o: { p: [x,y,z], r: [rx,ry,rz], s: n | [x,y,z], m: Matrix4 applied after (a parent frame),
    //   uv: n | [su, sv] repeats per tile projected in world space (default 1.5), keepUV: true to leave its own UVs }
    geo(mat, geo, o = {}) {
      let g = geo.index ? geo.toNonIndexed() : geo.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      const s = o.s === undefined ? 1 : o.s;
      typeof s === 'number' ? S.set(s, s, s) : S.set(...s);
      Q.setFromEuler(E.set(...(o.r || [0, 0, 0]), o.ord || 'XYZ'));
      T.compose(V.set(...(o.p || [0, 0, 0])), Q, S);
      g.applyMatrix4(T);
      if (o.m) g.applyMatrix4(o.m);
      if (!o.keepUV) { const uv = o.uv === undefined ? 1.5 : o.uv; typeof uv === 'number' ? projUV(g, uv, uv) : projUV(g, uv[0], uv[1]); }
      else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (!by.has(mat)) by.set(mat, []);
      by.get(mat).push(g);
      return g;
    },
    box(mat, w, h, d, o = {}) { return B.geo(mat, new THREE.BoxGeometry(w, h, d), o); },
    rbox(mat, w, h, d, r, o = {}) { return B.geo(mat, K.box(w, h, d, r), o); },
    cyl(mat, r0, r1, h, seg, o = {}) { return B.geo(mat, new THREE.CylinderGeometry(r0, r1, h, seg || 12, 1, !!o.open), o); },
    // a beam between two points (square or round section)
    beam(mat, a, b, w, o = {}) {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), L = va.distanceTo(vb), mid = va.clone().add(vb).multiplyScalar(0.5);
      const g = o.round ? new THREE.CylinderGeometry(w / 2, w / 2, L, o.seg || 6, 1, true) : new THREE.BoxGeometry(w, L, o.d || w);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
      g.applyQuaternion(q); g.translate(mid.x, mid.y, mid.z);
      return B.geo(mat, g, { uv: o.uv, m: o.m });
    },
    // a gabled roof over a w (along x) by d (along z) box whose eaves are at y0, ridge h above, overhang ov
    roof(mat, w, d, y0, h, ov = 0.12, o = {}) {
      const half = d / 2 + ov, L = Math.hypot(half, h), ang = Math.atan2(h, half), t = 0.06;
      for (const sd of [-1, 1]) B.box(mat, w + ov * 2, t, L, { p: [0, y0 + h / 2 + t / 2, sd * half / 2], r: [sd * ang, 0, 0], m: o.m, uv: o.uv });
    },
    // the triangle of a gable end wall at x, its base at y0 width d, h high
    gable(mat, x, d, y0, h, thick = 0.12, o = {}) {
      const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
      const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }); g.translate(0, 0, -thick / 2);
      return B.geo(mat, g, { p: [x, y0, 0], r: [0, Math.PI / 2, 0], m: o.m, uv: o.uv });
    },
    build(parent, o = {}) {
      const out = [];
      for (const [mat, gs] of by) {
        const g = K.BGU.mergeGeometries(gs); if (!g) continue;
        const m = new THREE.Mesh(g, mat); m.castShadow = o.shadow !== false && !mat.transparent; m.receiveShadow = true; g.computeBoundingSphere();
        parent.add(m); out.push(m);
      }
      by.clear();
      return out;
    },
  };
  return B;
}
// a frame: position and turn (yaw, radians) as a matrix, for placing a group of parts
export function frame(x, y, z, yaw = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1)); }
