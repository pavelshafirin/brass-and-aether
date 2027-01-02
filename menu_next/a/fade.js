// Fading, not popping. While the Codex shows a kind, whatever stands in its line of sight (trees, ferns, figures, props)
// is left out; as the player turns the view round the kind, things come into that line and leave it again. Left out
// at once, a tree vanished and came back in one frame, which caught the eye more than the kind did (owner's notes 1 and
// 46). So each thing fades out, and back in, over FADE_S: its pixels dropped in the 4 x 4 dither pattern the units'
// own fades use (rig.js), moved each frame under the temporal pass, which averages it into an even fade.
//
// A fader keeps each thing's fade on the thing itself (_fv, _ft): step(it, out, now) (the scene's clock, seconds)
// moves it toward 0 (out) or 1 and returns it; busy says whether anything was still on its way in the last pass, so
// its owner keeps updating until all are settled. The forest's instanced meshes carry the fade in their instance colour (fadeMesh: every mesh gets
// one from the start, so no program is compiled afresh when the first tree fades; the colour is taken back out of the
// material's own colour, so it tints nothing); a unit or prop of rigs.js carries it as a.fade.
import * as THREE from 'three';
import { SHARED } from '../../view3d/rig.js';

export const FADE_S = 0.25;
// (a fade below this is drawn as nothing: the instance colour is divided back out, and a tiny one loses precision)
export const FADE_MIN = 0.02;

// How far a thing is shown (0 left out, 1 whole) by its owner: a tree of the forest (gone, or its fade _fv), a figure
// or prop of rigs.js (hidden, cx, or its fade). What hangs on or burns at something drawn elsewhere (a lamp's halo in
// fx.js, a chimney's smoke, a thread strung from a loom, a lamp hung from a bough) is tied to its owner and asks this,
// so when the Codex's line of sight leaves the owner out, or the Codex puts a set piece away, all of it goes together
// and nothing is left hanging in the air (owner's note 195).
export function shownOf(o) {
  if (!o) return 1; if (o.gone || o.hidden || o.cx) return 0;
  const f = o.fade != null ? o.fade : o._fv != null ? o._fv : 1; return f < FADE_MIN ? 0 : f;
}

export function makeFader() {
  let moving = 0, busy = false;
  return {
    begin() { moving = 0; },
    // (dt capped at a tenth of a second: a thing not looked at for a while, or a first frame after a jump of the
    // camera, still fades over at least three frames instead of snapping)
    step(it, out, now) {
      // (no clock: at once, for a measure of the view, muster.js search)
      if (now == null) { it._fv = out ? 0 : 1; it._ft = null; return it._fv; }
      const to = out ? 0 : 1, f0 = it._fv == null ? 1 : it._fv, dt = it._ft == null ? 0.1 : Math.min(0.1, Math.max(0, now - it._ft));
      it._ft = now;
      const f = to > f0 ? Math.min(to, f0 + dt / FADE_S) : Math.max(to, f0 - dt / FADE_S);
      it._fv = f; if (f !== to) moving++;
      return f;
    },
    end() { busy = moving > 0; return busy; },
    get busy() { return busy; },
  };
}

const BAYER = `float fadeBayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
  const float M[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0); return (M[i] + 0.5) / 16.0; }`;
const patched = new WeakSet();
// a material (and its shadow's depth material) taught the fade: the instance colour's red is the fade, and the colour
// three.js multiplies into the vertex colour is divided back out
function fadeMaterial(m) {
  if (!m || patched.has(m)) return; patched.add(m);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.uniforms.uDith = SHARED.uDith;
    sh.vertexShader = sh.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (s) => `varying float vFadeI;\n${s}\n  vFadeI = 1.0;\n#ifdef USE_INSTANCING_COLOR\n  vFadeI = instanceColor.x;\n#endif\n`);
    if (sh.vertexShader.includes('#include <color_vertex>'))
      sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n  vColor.xyz /= max(instanceColor.xyz, vec3(0.001));\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (s) => `varying float vFadeI; uniform vec2 uDith;\n${BAYER}\n${s}\n  if (vFadeI < 0.999 && fadeBayer(gl_FragCoord.xy + uDith) > vFadeI) discard;\n`);
  };
  m.customProgramCacheKey = () => key() + '|fade';
  m.needsUpdate = true;
}
// an instanced mesh made ready to fade its instances: an instance colour of ones, and its materials patched
export function fadeMesh(im) {
  if (!im.instanceColor) { im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(im.instanceMatrix.count * 3).fill(1), 3); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
  for (const m of [].concat(im.material)) fadeMaterial(m);
  if (im.customDepthMaterial) fadeMaterial(im.customDepthMaterial);
  return im;
}
// one instance placed (its matrix) and given its fade
export function fadePut(im, n, m4, f = 1) {
  im.setMatrixAt(n, m4);
  if (im.instanceColor) { im.instanceColor.setXYZ(n, f, f, f); im.instanceColor.needsUpdate = true; }
}
