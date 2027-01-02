// Blade strokes: the light a fast blade leaves in the air, as one curved ribbon (a sword trail), not straight beams.
// The caller gives the stroke's two edges as polylines (the outer one where the blade's edge or point passed, the
// inner one toward the hilt), the moment it starts, how long the blade takes to sweep it, and how long each part of
// it glows after the blade has passed. The ribbon is revealed from its first end to its last as the blade sweeps, and
// every part fades on its own clock behind the blade, so the stroke is a short bright arc running after the edge,
// gone moments after the swing ends. Across the ribbon the light is strongest at the outer edge and dies out toward
// the inner one; along it, it tapers to nothing at both ends. All of it is one draw call: a ring of strips in one
// mesh, written whole when a stroke starts and timed by the shared clock in the vertex shader (nothing per frame).
import * as THREE from 'three';

const VS = /* glsl */`
uniform float uTime;
attribute vec4 aS;      // u along (0..1), v across (0 inner .. 1 outer), t0, sweep seconds
attribute vec4 aF;      // glow seconds after the blade passed, brightness, taper power, head boost
attribute vec3 aC;      // colour (linear, glow included)
varying float vV, vA, vFogDepth; varying vec3 vC;
void main() {
  // (a whole stroke is put away at once, before it starts and once its last part has faded: a strip with some of its
  // corners thrown out of view and others not would be drawn as slivers across the screen)
  if (uTime < aS.z - 0.01 || uTime > aS.z + aS.w + aF.x) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float age = uTime - aS.z - aS.x * aS.w;          // since the blade passed this part of the stroke
  float k = clamp(age / aF.x, 0.0, 1.0);
  float tap = pow(sin(3.14159 * clamp(aS.x, 0.0, 1.0)), aF.z);
  // (fresh light at the blade, falling off fast then slowly: the head reads as the edge itself)
  float fade = (1.0 - k) * (1.0 - k) * (1.0 + aF.w * exp(-max(age, 0.0) * 40.0));
  vA = tap * fade * aF.y * smoothstep(-0.004, 0.0, age);
  vV = aS.y; vC = aC;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
uniform float uFogNear, uFogFar;
varying float vV, vA, vFogDepth; varying vec3 vC;
void main() {
  // across: a hot thin line at the edge, a soft glow falling away inside it
  float edge = (1.0 - smoothstep(0.93, 1.0, vV)) * smoothstep(0.62, 0.96, vV);
  float body = smoothstep(0.0, 0.95, vV) * (1.0 - smoothstep(0.9, 1.0, vV));
  float a = vA * (0.45 * body * body + 1.1 * edge);
  if (a < 0.003) discard;
  float fog = smoothstep(uFogNear, uFogFar, vFogDepth);
  vec3 c = mix(vC, vec3(dot(vC, vec3(0.33))), edge * 0.3) * a * (1.0 - fog);
  gl_FragColor = vec4(c, 0.0);
}`;

export function makeSwooshes(shared, cap = 32, SEG = 28) {
  const NV = SEG + 1, per = NV * 2, nv = cap * per;
  const pos = new Float32Array(nv * 3), S = new Float32Array(nv * 4), F = new Float32Array(nv * 4), C = new Float32Array(nv * 3);
  // (dead until written: t0 far in the past)
  for (let i = 0; i < nv; i++) { S[i * 4 + 2] = -1e9; F[i * 4] = 0.01; }
  const idx = [];
  for (let s = 0; s < cap; s++) for (let i = 0; i < SEG; i++) {
    const a = s * per + i * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  const aP = new THREE.BufferAttribute(pos, 3), aS = new THREE.BufferAttribute(S, 4), aF = new THREE.BufferAttribute(F, 4), aC = new THREE.BufferAttribute(C, 3);
  for (const b of [aP, aS, aF, aC]) b.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aP); geo.setAttribute('aS', aS); geo.setAttribute('aF', aF); geo.setAttribute('aC', aC);
  geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: shared.uTime, uFogNear: shared.uFogNear, uFogFar: shared.uFogFar }, vertexShader: VS, fragmentShader: FS,
    // (not hidden by bodies: drawn beside a Steam Walker the stroke went behind its hull and read as a broken wedge;
    // it is light, a fifth of a second long, and a stroke over whoever stands in front of it does no harm)
    transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 21; mesh.userData.noAO = true; mesh.name = 'fx-swooshes';
  let next = 0;
  return {
    mesh, SEG,
    // at(f) -> [[ix, iy, iz], [ox, oy, oz]]: the inner and outer edge at f (0..1 along the stroke)
    // o: t0, sweep (s), glow (s after the blade passed), c (linear rgb), a (brightness), taper, head
    add(at, o) {
      const s = next; next = (next + 1) % cap;
      const c = o.c, g = o.glow, a = o.a ?? 1, tp = o.taper ?? 0.7, hd = o.head ?? 1.5;
      for (let i = 0; i < NV; i++) {
        const f = i / SEG, e = at(f);
        for (let j = 0; j < 2; j++) {
          const v = s * per + i * 2 + j, p = e[j];
          pos[v * 3] = p[0]; pos[v * 3 + 1] = p[1]; pos[v * 3 + 2] = p[2];
          S[v * 4] = f; S[v * 4 + 1] = j; S[v * 4 + 2] = o.t0; S[v * 4 + 3] = o.sweep;
          F[v * 4] = g; F[v * 4 + 1] = a; F[v * 4 + 2] = tp; F[v * 4 + 3] = hd;
          C[v * 3] = c[0]; C[v * 3 + 1] = c[1]; C[v * 3 + 2] = c[2];
        }
      }
      // (ranges add up within a frame; three.js clears them once uploaded)
      for (const b of [aP, aS, aF, aC]) { b.addUpdateRange(s * per * b.itemSize, per * b.itemSize); b.needsUpdate = true; }
    },
    clear() { S.fill(0); for (let i = 0; i < nv; i++) S[i * 4 + 2] = -1e9; aS.clearUpdateRanges(); aS.needsUpdate = true; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
