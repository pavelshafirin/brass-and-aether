// The menu screen's temporal pass: the game's anti-flicker treatment (view3d/stage.js makeTAA, the reasons and the
// measurements in view3d/SMOOTH.md) ported to the menu's stage, measured with dev/shimmermenu.js.
//
// What flickered in the menu (28 Dec, dev/shimmermenu.js): window bars and lit panes, leaf cut-outs, wires, rails,
// fences and the far town's texture, all detail finer than a pixel that multisampling does not reach; and on High
// every other frame was drawn without multisampling at all (the effect chain swapped its two targets each frame and
// only one was multisampled), which made every edge in the picture blink at half the frame rate.
//
// So, as in the game: each frame the camera is moved by a different fraction of a pixel (8 offsets of a Halton 2, 3
// sequence) and the frame is blended into a running history, moved to where the camera now sees it (reprojected
// through the depth: the menu's camera only glides, travels and breathes, so no motion vectors are needed); a still
// picture converges to the average of many samples in every pixel, a gliding one keeps it instead of crawling.
// The history is clipped to the colours of each pixel's neighbourhood this frame, so anything that changes replaces it
// instead of ghosting. Kept out of it, so that nothing smears:
// * what moves by itself: the rigs' units and figures (rig.js cancels the offset in their vertex shader and marks
//   their pixels, uJit / uMark), and the demo kit's trains, carts, flags and birds (markMoving below does the same
//   for their materials): no history there, nor where they stood the frame before;
// * see-through things (smoke, glows, mist cards, sparks, fireflies, river lights): drawn after the pass, from their
//   own layer, against the scene's depth, without the offset: they keep their full strength and never trail.
// The result is sharpened on its way out (0.35 still, as the game since the owner found 0.1 blurry; measured against a
// supersampled reference: the held picture's edges are as sharp as the reference's or a little sharper).
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SHARED as RIG_SHARED } from '../../view3d/rig.js';

export const LATE = 7;                     // the layer the see-through things are drawn from, after the pass
const HALTON = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 8 }, (_, i) => [HALTON(i + 1, 2) - 0.5, HALTON(i + 1, 3) - 0.5]);
const DITH = Array.from({ length: 16 }, (_, i) => { const k = (i * 7) % 16; return [k % 4, Math.floor(k / 4)]; });
// (the jitter in the same units as the shift of x_ndc, for everything that cancels it: the rigs' units share it)
export const JIT = RIG_SHARED.uJit || (RIG_SHARED.uJit = { value: new THREE.Vector2() });
export const MARK = RIG_SHARED.uMark || (RIG_SHARED.uMark = { value: 0 });

// The pass itself: the game's (view3d/stage.js TAA_FS), unchanged but for the comments.
const TAA_FS = `
uniform sampler2D tCur, tDepth, tHist;
uniform vec2 texel, size, jit;
uniform mat4 curInv, prevVP;
uniform float histN, histS, still, stopped, reset, clipK, filtK, lockM, clipSlow;
varying vec2 vUv;
// (colours compressed by their own brightness before they are averaged, so one bright sample, a lit pane's, cannot
// dominate a pixel and flicker; undone at the end)
vec3 tmap(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itmap(vec3 c) { return c / max(1e-4, 1.0 - max(c.r, max(c.g, c.b))); }
vec3 toY(vec3 c) { return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
vec3 fromY(vec3 y) { return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
vec4 cur(vec2 uv) { vec4 c = texture2D(tCur, uv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); return vec4(tmap(clamp(c.rgb, 0.0, 64.0)), c.a); }
// the history read with a Catmull-Rom filter (five taps): bilinear reads soften it a little more every frame it moves
vec3 histCR(vec2 uv) {
  vec2 sp = uv * size, tp = floor(sp - 0.5) + 0.5, f = sp - tp;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2, t0 = (tp - 1.0) * texel, t3 = (tp + 2.0) * texel, t12 = (tp + w2 / w12) * texel;
  vec3 r = texture2D(tHist, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y) + texture2D(tHist, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
    + texture2D(tHist, t12).rgb * (w12.x * w12.y) + texture2D(tHist, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y) + texture2D(tHist, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
  return max(r / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y), 0.0);
}
void main() {
  vec4 c0 = cur(vUv);
  // a moving thing's pixels (alpha -4 there; multisampled, a part of a pixel gives a mean below 1 - 1.25 per sample)
  float unit = c0.a < 0.0 ? clamp((1.0 - c0.a) / 5.0, 0.0, 1.0) : 0.0;
  // the neighbourhood's colours (the box the history is clipped to), and this frame's value for the pixel's steady
  // centre: its 3 x 3 samples weighted by their distance from it (a Gaussian close to Blackman-Harris)
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9), cf = vec3(0.0); float ws = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec3 y = toY((i == 0 && j == 0) ? c0.rgb : cur(vUv + o * texel).rgb);
    m1 += y; m2 += y * y; lo = min(lo, y); hi = max(hi, y);
    vec2 dd = o + jit; float wk = exp(-filtK * dot(dd, dd)); cf += y * wk; ws += wk;
  }
  cf /= ws;
  m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  // where this pixel was last frame: its point (from the depth, through this frame's offset camera) seen by the last
  // frame's camera without its offset (the history is the steady picture)
  float d = texture2D(tDepth, vUv).x;
  vec4 wp = curInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); wp /= wp.w;
  vec4 pp = prevVP * wp; vec2 puv = pp.xy / pp.w * 0.5 + 0.5;
  if (still > 0.5) puv = vUv;
  float mv = length((puv - vUv) * size);
  // The menu's camera mostly drifts (its breath, the end of a flight): a fraction of a pixel a frame. There the box
  // is widened, so a lit pane or a wire that this frame's offset happens to miss keeps its history instead of
  // blinking out of it; a fast move gets the tight box back, and nothing trails.
  float ck = clipK * mix(clipSlow, 1.0, smoothstep(0.5, 3.0, mv));
  vec3 bl = max(lo, m1 - sd * ck), bh = min(hi, m1 + sd * ck);
  vec3 yc = mix(cf, toY(c0.rgb), unit), out_ = yc;
  // how much history: by its age (kept in the history's alpha), 1 / (age + 2) of this frame down to 1 / (histN + 2),
  // so a still picture converges and holds instead of keeping a fixed share of each frame's sampling noise
  float age = 0.0, keep = (1.0 - unit) * (1.0 - reset);
  if (any(lessThan(puv, vec2(0.0))) || any(greaterThan(puv, vec2(1.0))) || (pp.w <= 0.0 && still < 0.5)) keep = 0.0;
  if (keep > 0.0) {
    vec4 h4 = texture2D(tHist, puv);
    if (h4.a < 0.0) keep *= 1.0 + h4.a; else age = h4.a;   // (something moving stood there last frame)
    float held = still > 0.5 && stopped < 0.5 && h4.a > histS + 0.5 ? 1.0 : 0.0;
    vec3 yh = toY(tmap(histCR(puv)));
    // clip the history toward the box's middle; clipped far, it was something else: it starts again young
    vec3 cen = (bh + bl) * 0.5, ext = max((bh - bl) * 0.5, vec3(1e-5)), v = yh - cen, a = abs(v / ext);
    float k = max(a.x, max(a.y, a.z)); if (k > 1.0) { yh = cen + v / k; age = mix(age, 2.0, clamp((k - 1.25) * 2.0, 0.0, 1.0)); }
    float cap = still > 0.5 ? histS : mix(histN, 6.0, clamp(mv / 12.0, 0.0, 1.0));
    if (stopped > 0.5) age = min(age, 2.0);
    age = min(age, cap);
    float w = keep * (1.0 - 1.0 / (age + 2.0));
    // (converged under a still camera and inside this frame's box: kept to the bit, so a still picture is still)
    bool lock = still > 0.5 && age >= histS - 0.5 && k <= 1.0 && (abs(yh.x - cf.x) <= 0.75 * sd.x + 0.002 || abs(yh.x - m1.x) <= lockM * (0.5 * sd.x + 0.002)
      || (held > 0.5 && abs(yh.x - m1.x) <= sd.x + 0.004));
    if (lock) w = keep;
    out_ = mix(yc, yh, w);
    age = keep > 0.0 ? (lock ? histS + 1.0 : min(age + 1.0, cap)) : 0.0;
  }
  gl_FragColor = vec4(itmap(max(fromY(out_), 0.0)), unit > 0.0 ? -unit : age);
}`;
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// the result on its way to the late target, sharpened (never the history itself, or it would sharpen again every
// frame); a little more while the camera moves, that extra clamped to the pixel's neighbours so hard edges get no halo
const COPY_FS = `uniform sampler2D t; uniform vec2 texel; uniform float sharp, sharpMove, moving; varying vec2 vUv;
void main(){ vec4 c = texture2D(t, vUv);
  vec3 a = texture2D(t, vUv + vec2(0.0, texel.y)).rgb, b = texture2D(t, vUv - vec2(0.0, texel.y)).rgb, d = texture2D(t, vUv + vec2(texel.x, 0.0)).rgb, e = texture2D(t, vUv - vec2(texel.x, 0.0)).rgb;
  vec3 n = a + b + d + e;
  vec3 L = (c.a < 0.0 ? 1.0 + c.a : 1.0) * (c.rgb * 4.0 - n), s = max(c.rgb + sharp * L, c.rgb * 0.5);
  s = clamp(s + sharpMove * moving * L, min(s, min(c.rgb, min(min(a, b), min(d, e)))), max(s, max(c.rgb, max(max(a, b), max(d, e)))));
  gl_FragColor = vec4(s, 1.0); }`;
// (without the pass: the scene's picture copied as it is)
const PLAIN_FS = 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }';

const qsv = (k) => { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
const qn = (k, d) => { const v = qsv(k); return v != null && v !== '' && isFinite(+v) ? +v : d; };
const SHARP = (() => { const v = qsv('sharp'); return v != null && v !== '' && isFinite(+v) ? Math.max(0, Math.min(1, +v)) : 0.35; })();

// makeSmooth(renderer, scene, camera, { samples }): the first pass of the menu's effect chain (an EffectComposer
// pass: it draws the scene itself and leaves the finished picture, see-through things included, in the chain's read
// buffer, whose depth is the scene's). T.on switches the temporal part (?taa=0 starts with it off).
const NOJIT = qsv('jit') === '0', JITS = qn('jits', 1);
export function makeSmooth(renderer, scene, camera, opt = {}) {
  const U = { tCur: { value: null }, tDepth: { value: null }, tHist: { value: null }, texel: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, jit: { value: new THREE.Vector2() },
    curInv: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() }, histN: { value: qn('histn', 24) }, histS: { value: 32 }, still: { value: 0 }, stopped: { value: 0 },
    clipK: { value: 1.25 }, clipSlow: { value: qn('clipslow', 1) }, filtK: { value: 2.29 }, lockM: { value: 1 }, reset: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: QUAD_VS, fragmentShader: TAA_FS, depthTest: false, depthWrite: false });
  const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, texel: U.texel, sharp: { value: SHARP }, sharpMove: { value: 0.2 }, moving: { value: 0 } }, vertexShader: QUAD_VS, fragmentShader: COPY_FS, depthTest: false, depthWrite: false });
  const plain = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: QUAD_VS, fragmentShader: PLAIN_FS, depthTest: false, depthWrite: false });
  const quad = new FullScreenQuad(mat), cquad = new FullScreenQuad(copy), pquad = new FullScreenQuad(plain);
  const fl = renderer.extensions.has('OES_texture_float_linear');
  const T = { on: qsv('taa') !== '0', mat, copy, plain, hist: [], i: 0, n: 0, valid: false, stillN: 0, settle: 48, moveJit: opt.moveJit !== undefined ? +opt.moveJit : 1, lateN: 0, needsSwap: false, enabled: true, clear: false, renderToScreen: false,
    prevVP: new THREE.Matrix4(), saveP: new THREE.Matrix4(), saveI: new THREE.Matrix4(), view: new THREE.Matrix4(), w: 1, h: 1, JIT, MARK };
  // the scene's own target (multisampled on High) with a depth texture the pass and the late things read
  const depth = new THREE.DepthTexture(1, 1); depth.type = THREE.UnsignedIntType;
  T.scene = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: opt.samples || 0, depthTexture: depth });
  // (32-bit history: written again every frame, 16-bit floats truncate and a still picture crept darker)
  const ho = { type: fl ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  T.hist = [new THREE.WebGLRenderTarget(1, 1, ho), new THREE.WebGLRenderTarget(1, 1, ho)];
  // the late target: the chain's read buffer, sharing the scene's depth (the see-through things are tested against it)
  T.late = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: depth });
  T.setSize = (w, h) => {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    T.scene.setSize(w, h); T.late.setSize(w, h); for (const r of T.hist) r.setSize(w, h);
    U.texel.value.set(1 / w, 1 / h); U.size.value.set(w, h); U.tDepth.value = depth;
    T.w = w; T.h = h; T.valid = false;
  };
  T.dispose = () => { for (const r of [T.scene, T.late, ...T.hist]) r.dispose(); mat.dispose(); copy.dispose(); plain.dispose(); };
  // ---- the see-through things go to the LATE layer (looked at every 20 frames: the scene's effects are made once,
  // but the Codex brings its kinds as they are asked for). The river stays: its glints are part of what flickered.
  const keep = (o) => o.userData.history === true;
  T.markLate = () => {
    let n = 0;
    const visit = (o) => {
      // (every light lights the see-through things too, the Codex's key light as well: the scene's lights are the same
      // in both draws, so their materials' programs are the ones compiled ahead, not a second unlit set)
      if (o.isLight) o.layers.enable(LATE);
      if (keep(o)) { if (o.layers.mask === 1 << LATE) o.layers.set(0); return; }
      const m = o.material, see = o.isPoints || o.isSprite || (m && (Array.isArray(m) ? m.some((x) => x.transparent || !x.colorWrite) : m.transparent || !m.colorWrite));
      if (see && (o.isMesh || o.isPoints || o.isSprite || o.isLine)) { if (o.layers.mask !== 1 << LATE) o.layers.set(LATE); n++; } else if (o.layers.mask === 1 << LATE) o.layers.set(0);
      for (const c of o.children) visit(c);
    };
    for (const c of scene.children) visit(c);
    T.lateN = n;
  };
  // ---- the offset of this frame (pixels) put into the camera's projection after the menu has placed its camera
  T.jitter = () => {
    // (the offset: while the camera stands, until the picture has settled, as before; while it moves, only where there is
    // no multisampling (Medium), and there at half its size. Measured 30 Dec on High at 1920 x 1080: the offset's own leftover from frame to frame,
    // a fraction of a level averaged but a blink on every lit pane, wire and roof edge, was most of what still
    // flickered while the camera drifts (its breath at every stop): lit panes 1.11 levels, wires 0.44, the whole frame
    // 0.108, against 0.24, 0.06 and 0.045 without it (and 0.26, 0.05, 0.043 without the pass at all); a glide's crawl
    // fell too (0.171 to 0.130). Four samples a pixel and the history do the smoothing there instead, so the picture is
    // steadier and crisper, if a little less finely smoothed than the reference (edges 1.37 of its sharpness). On
    // Medium the offset is the only smoothing an edge gets, so it stays, halved: lit panes 1.10 to 0.64, the frame
    // 0.141 to 0.110, for a little more stair-stepping held still in the history.)
    const moving = T.stillN === 0, amp = (moving ? T.moveJit : 1) * JITS, settled = T.stillN > T.settle || NOJIT || amp === 0;
    const j0 = settled ? [0, 0] : JITTER[T.n % JITTER.length], j = [j0[0] * amp, j0[1] * amp];
    U.jit.value.set(-j[0], -j[1]);
    const P = camera.projectionMatrix, e = P.elements;
    T.saveP.copy(P); T.saveI.copy(camera.projectionMatrixInverse);
    const dx = 2 * j[0] / T.w, dy = 2 * j[1] / T.h;
    e[8] -= dx; e[9] -= dy;
    camera.projectionMatrixInverse.copy(P).invert();
    JIT.value.set(dx, dy); MARK.value = 1;
    if (RIG_SHARED.uDith) { const k = T.stillN > T.settle ? 0 : T.n % 16; RIG_SHARED.uDith.value.set(DITH[k][0], DITH[k][1]); }
  };
  T.unjitter = () => { camera.projectionMatrix.copy(T.saveP); camera.projectionMatrixInverse.copy(T.saveI); JIT.value.set(0, 0); MARK.value = 0; if (RIG_SHARED.uDith) RIG_SHARED.uDith.value.set(0, 0); };
  // ---- the pass (EffectComposer's interface): the scene, the blend, the copy and the see-through things into readBuffer
  T.setSize(opt.w || 1, opt.h || 1);
  T.render = (r, writeBuffer, readBuffer) => {
    const late = T.late;     // (the composer's read buffer: stage.js makes both its targets this one)
    const ac = r.autoClear; r.autoClear = true;
    camera.updateMatrixWorld();
    if (!T.on) {
      // without the pass: everything drawn at once into the multisampled target and copied over
      camera.layers.enable(LATE); MARK.value = 0;
      r.setRenderTarget(T.scene); r.render(scene, camera);
      r.setRenderTarget(late); plain.uniforms.t.value = T.scene.texture; pquad.render(r);
      T.valid = false; r.autoClear = ac; return;
    }
    if (T.n % 20 === 0) T.markLate();
    camera.layers.disable(LATE);
    T.jitter();
    r.setRenderTarget(T.scene); r.render(scene, camera);
    T.unjitter();
    // (did the camera move since the last frame? the still lock and the sharpening follow it)
    T.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let dm = 0; for (let k = 0; k < 16; k++) dm = Math.max(dm, Math.abs(T.view.elements[k] - T.prevVP.elements[k]));
    const mv = dm > 1e-6 ? 1 : 0; T.stillN = mv ? 0 : T.stillN + 1;
    U.stopped.value = U.still.value < 0.5 && !mv ? 1 : 0; U.still.value = 1 - mv;
    copy.uniforms.moving.value += (mv - copy.uniforms.moving.value) * (mv ? 1 : 0.25);
    const cur = T.hist[T.i], prev = T.hist[1 - T.i];
    U.tCur.value = T.scene.texture; U.tHist.value = prev.texture; U.reset.value = T.valid ? 0 : 1;
    U.curInv.value.copy(camera.matrixWorld).multiply(T.saveI);
    U.prevVP.value.copy(T.prevVP);
    r.autoClear = false;
    r.setRenderTarget(cur); quad.render(r);
    r.setRenderTarget(late); copy.uniforms.t.value = cur.texture; cquad.render(r);
    if (T.lateN) {
      // (the shadow map is the one the scene's draw just made: not drawn again from the see-through things alone)
      const bg = scene.background, mask = camera.layers.mask, mwu = scene.matrixWorldAutoUpdate, sm = r.shadowMap, au = sm.autoUpdate, nu = sm.needsUpdate;
      scene.background = null; camera.layers.set(LATE); scene.matrixWorldAutoUpdate = false; sm.autoUpdate = false; sm.needsUpdate = false;
      r.render(scene, camera);
      scene.background = bg; camera.layers.mask = mask; scene.matrixWorldAutoUpdate = mwu; sm.autoUpdate = au; sm.needsUpdate = nu;
    }
    camera.layers.enable(LATE);
    r.autoClear = ac;
    T.prevVP.copy(T.view); T.valid = true; T.i = 1 - T.i; T.n++;
  };
  return T;
}

// Things the demo kit moves by itself (trains, carts, flags, birds): their materials, cloned so the still things that
// share them keep their history, cancel the frame's offset in the vertex shader and mark their pixels (alpha -4) so the
// pass takes no history there. Their program differs from the original's (a cache key of its own).
const movingClone = new Map();
export function markMoving(root) {
  root.traverse((o) => {
    if (!o.material || !(o.isMesh)) return;
    const one = (m) => {
      if (!m || m.transparent || m.userData.moving) return m;
      let c = movingClone.get(m);
      if (!c) {
        c = m.clone(); c.userData = Object.assign({}, m.userData, { moving: true, hf: m.userData.hf });
        const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
        c.onBeforeCompile = function (sh, r) {
          prev.call(this, sh, r);
          sh.uniforms.uJit = JIT; sh.uniforms.uMark = MARK;
          // (a ShaderMaterial of the menu's own has no chunks to hook: the uniforms go at the top and the offset is
          // taken off at the end of its main instead; before 30 Dec its fragment shader did not compile and it vanished)
          const vs = sh.vertexShader, fs = sh.fragmentShader;
          sh.vertexShader = vs.includes('#include <project_vertex>')
            ? vs.replace('#include <common>', '#include <common>\nuniform vec2 uJit;').replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.xy -= uJit * gl_Position.w;')
            : 'uniform vec2 uJit;\n' + vs.replace(/}\s*$/, '  gl_Position.xy -= uJit * gl_Position.w;\n}');
          sh.fragmentShader = (fs.includes('#include <common>') ? fs.replace('#include <common>', '#include <common>\nuniform float uMark;') : 'uniform float uMark;\n' + fs)
            .replace(/}\s*$/, '  gl_FragColor.a = mix(gl_FragColor.a, -4.0, uMark);\n}');
        };
        c.customProgramCacheKey = () => key + '|moving';
        movingClone.set(m, c);
      }
      return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  });
}

// Cut-outs (leaf cards, woven screens, torn posters) that hold up at a distance: their alpha is raised with the
// texture's mip level (each level down averages leaves with gaps, so a far canopy thinned below the cut and broke into
// sparkling single texels), and on High it is turned into multisample coverage (alpha to coverage): the edge of a
// leaf is then a soft gradient across the pixel's samples instead of a hard cut that crawls.
export function smoothCutout(m, a2c) {
  if (!m || m.userData.sc || !(m.alphaTest > 0)) return false;
  m.userData.sc = true; if (a2c) m.alphaToCoverage = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', `
#if defined(USE_MAP) && defined(USE_ALPHATEST)
  { vec2 tsz = vec2(textureSize(map, 0)), mdx = dFdx(vMapUv * tsz), mdy = dFdy(vMapUv * tsz);
    float mlod = max(0.0, 0.5 * log2(max(dot(mdx, mdx), dot(mdy, mdy))));
    diffuseColor.a *= 1.0 + mlod * 0.25; }
#endif
#include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => key + '|sc' + (a2c ? 'a' : '');
  m.needsUpdate = true;
  return true;
}
// Every picture texture of the scene drawn with mipmaps and anisotropic filtering: a texture minified without mips
// (linear or nearest) samples one texel of many per pixel, a different one as the camera breathes: grain that
// crawls. (Render targets, data and array textures are left as they are: they are made at their own sizes.)
export function smoothTextures(scene, renderer, aniso = 8) {
  const max = renderer.capabilities.getMaxAnisotropy(), A = Math.min(aniso, max), seen = new Set(), st = { mips: 0, aniso: 0, n: 0 };
  const fix = (t) => {
    if (!t || !t.isTexture || seen.has(t)) return; seen.add(t); st.n++;
    if (t.isRenderTargetTexture || t.isDataArrayTexture || t.isData3DTexture || t.isCompressedTexture || t.isDepthTexture || t.isCubeTexture) return;
    const img = t.image; if (!img || (t.isDataTexture && t.type !== THREE.UnsignedByteType)) return;
    if (t.minFilter === THREE.LinearFilter || t.minFilter === THREE.NearestFilter) {
      if (t.isDataTexture || !img.width || img.width < 8) return;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; st.mips++;
    }
    if (t.anisotropy < A && t.minFilter !== THREE.NearestFilter) { t.anisotropy = A; t.needsUpdate = true; st.aniso++; }
  };
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) { if (!m) continue; for (const k in m) { const v = m[k]; if (v && v.isTexture) fix(v); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) fix(v); } } });
  return st;
}
