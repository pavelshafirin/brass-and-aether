// Wires, ropes and threads drawn so they cannot flicker. A line one pixel wide (gl.LINES) is either on a pixel or not:
// a telegraph wire seen from the home view crossed pixel centres and broke into dashes that crawled as the camera
// breathed. Here each segment is a ribbon turned to face the camera, as wide as the wire really is on screen but never
// narrower than 1.25 pixels, with soft edges worked out per pixel (its own anti-aliasing); where the real wire is
// thinner than that, it is drawn fainter instead (alpha by the width it lost), so a far wire fades out instead of
// breaking up. Blended, so the temporal pass leaves it alone (drawn after it, smooth.js LATE), and it needs none.
//
// makeWires(points, { color, width, opacity }): points is a flat list of segment ends (x, y, z, x, y, z per segment),
// width the wire's thickness in tiles. set(points) replaces the segments (the incline's rope, re-strung each frame;
// the same number of segments or fewer).
import * as THREE from 'three';

const VS = `
attribute vec3 aOther; attribute float aSide;
uniform vec2 uRes; uniform float uWidth;
varying float vAcross, vHalf, vFade;
#include <common>
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec4 a = projectionMatrix * mvPosition, b = projectionMatrix * (modelViewMatrix * vec4(aOther, 1.0));
  vec2 sa = a.xy / a.w * uRes * 0.5, sb = b.xy / max(b.w, 1e-4) * uRes * 0.5;
  // (aSide: -1 / 1 the two sides at the segment's first end, -2 / 2 at its second, whose aOther is the first: the
  // direction is always taken first to second so both ends agree on which side is which)
  float sg = sign(aSide); vec2 dir = abs(aSide) > 1.5 ? sa - sb : sb - sa; dir = length(dir) > 1e-5 ? normalize(dir) : vec2(1.0, 0.0);
  vec2 n = vec2(-dir.y, dir.x);
  // (how wide the wire really is here, in pixels; drawn at least 1.25 pixels, fainter by what it was widened)
  float px = uWidth * projectionMatrix[1][1] * uRes.y * 0.5 / max(-mvPosition.z, 1e-3);
  float shown = max(px, 1.25);
  vFade = px / shown; vHalf = shown * 0.5;
  float h = vHalf + 1.0;                       // (a pixel more each side for the soft edge)
  vAcross = sg * h;
  a.xy += n * (sg * h * 2.0 / uRes) * a.w;
  gl_Position = a;
  #include <fog_vertex>
}`;
const FS = `
uniform vec3 color; uniform float opacity;
varying float vAcross, vHalf, vFade;
#include <common>
#include <fog_pars_fragment>
void main() {
  float cov = clamp(vHalf + 0.5 - abs(vAcross), 0.0, 1.0) * vFade;
  if (cov < 0.004) discard;
  gl_FragColor = vec4(color, opacity * cov);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const res = new THREE.Vector2();
export function makeWires(points, o = {}) {
  const n0 = points.length / 6;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n0 * 12), oth = new Float32Array(n0 * 12), side = new Float32Array(n0 * 4), idx = [];
  for (let i = 0; i < n0; i++) { side.set([-1, 1, -2, 2], i * 4); const v = i * 4; idx.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aOther', new THREE.BufferAttribute(oth, 3)); g.setAttribute('aSide', new THREE.BufferAttribute(side, 1));
  g.setIndex(idx);
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(o.color != null ? o.color : 0x15161a) }, opacity: { value: o.opacity != null ? o.opacity : 1 }, uRes: { value: new THREE.Vector2(1920, 1080) }, uWidth: { value: o.width || 0.012 } }]);
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide });
  mat.userData.wire = true;
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'wires';
  mesh.onBeforeRender = (r) => { r.getDrawingBufferSize(res); const t = r.getRenderTarget(); U.uRes.value.set(t ? t.width : res.x, t ? t.height : res.y); };
  mesh.set = (p) => {
    const n = Math.min(n0, p.length / 6);
    for (let i = 0; i < n; i++) {
      const A = [p[i * 6], p[i * 6 + 1], p[i * 6 + 2]], B = [p[i * 6 + 3], p[i * 6 + 4], p[i * 6 + 5]];
      pos.set(A, i * 12); pos.set(A, i * 12 + 3); pos.set(B, i * 12 + 6); pos.set(B, i * 12 + 9);
      oth.set(B, i * 12); oth.set(B, i * 12 + 3); oth.set(A, i * 12 + 6); oth.set(A, i * 12 + 9);
    }
    g.setDrawRange(0, n * 6);
    g.attributes.position.needsUpdate = true; g.attributes.aOther.needsUpdate = true;
    g.computeBoundingSphere();
  };
  mesh.set(points);
  return mesh;
}
