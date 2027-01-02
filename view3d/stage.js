// The 3D view's stage: renderer, sky (baked into the environment map, so metal and water reflect the sky that lights
// them), sun or moon with soft shadows fitted to the ground the camera sees, the hour's light (day, dusk, night),
// the post-processing chain and the three quality tiers.
//
// The frame: the scene is drawn into sceneRT (colour and depth, multisampled), its solid things through a camera
// moved by a fraction of a pixel each frame; ambient occlusion (High: from the same depth, no second geometry pass)
// and the fog of war pass are laid on it (the fog pass works out where on the map every pixel is and grades it by
// what the player sees there, so terrain, props and units are fogged alike and nothing has to know about the fog);
// the temporal pass (TAA below) blends that picture with the last ones, so over a few frames every pixel is the
// average of many points inside it; the see-through things (smoke, sparks, glows) are drawn over the result; then
// bloom and the output pass (tone mapping, sRGB). Without the temporal pass (stand-alone stages, ?taa=0) the order is
// scene, fog, occlusion, bloom, output.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SHARED as RIG_SHARED } from './rig.js';

// The hours. sunDir points from the ground to the sun (or moon); colours are sRGB hex. The light comes from the
// south-east, some 25 degrees to the right of the default camera (which looks from 20 degrees east of south,
// camera.js YAW): the south fronts and the east walls that camera shows are both lit, and shadows fall away to the
// north-west, up and a little left on the screen. (From the west, as before the camera was turned, the east walls
// it shows were all in shade.) A player who turns the view round looks into the light: the sky fill keeps the
// shaded faces readable.
export const LIGHTS = {
  day: { sunDir: [0.49, 0.74, 0.47], sun: 0xfff0d8, sunI: 3.2, sky: 0xb6cff2, ground: 0x6a6450, hemiI: 0.95,
    zenith: 0x3a74c4, horizon: 0xd6e4ee, low: 0x7a7562, exposure: 1.0, haze: 0xc3d5e2, hazeK: 0.18, env: 1.0, night: 0 },
  dusk: { sunDir: [0.54, 0.46, 0.71], sun: 0xffb27a, sunI: 3.3, sky: 0x8a92c8, ground: 0x4e4250, hemiI: 1.0,
    zenith: 0x27326e, horizon: 0xf4a873, low: 0x4a4050, exposure: 1.3, haze: 0x8b7890, hazeK: 0.22, env: 0.9, night: 0.55 },
  // moonlight: dim and blue, but bright enough to read the ground and the units by; lamps and fey lights carry it
  // (n-rig: sunI 1.7 -> 1.9, the moon a little stronger so units keep their shape against the ground)
  night: { sunDir: [0.45, 0.80, 0.38], sun: 0xa4bcff, sunI: 1.9, sky: 0x4a5f90, ground: 0x242a36, hemiI: 1.0,
    zenith: 0x0a1430, horizon: 0x2a3a62, low: 0x0c0f16, exposure: 1.6, haze: 0x1c2640, hazeK: 0.25, env: 0.55, night: 1 },
};
// Dusk over the volcanic maps (Twinforge, the Sixfold Crown): their basalt ground is so dark that the plain dusk left
// it maroon-black with the units drowned in it (a third darker than the same scene by day). Stronger, less red sun,
// a paler sky fill and less haze: still evening, but the units and their colours read.
LIGHTS.duskVolcanic = Object.assign({}, LIGHTS.dusk, { sun: 0xffc390, sunI: 4.2, sky: 0xb4b8d8, ground: 0x7a6a60, hemiI: 1.6,
  exposure: 1.8, hazeK: 0.14, env: 1.1 });
// Night over the snow maps: the plain night's saturated blue moon on near-white snow turned the whole map a deep
// blue with the units dark cut-outs on it. A paler, greyer moon and sky fill, a little less exposure (the snow is
// bright already) and less blue haze: still night, but the ground reads as snow and the team colours show.
LIGHTS.nightSnow = Object.assign({}, LIGHTS.night, { sun: 0xc8d2ec, sunI: 1.55, sky: 0x66708a, ground: 0x34383f, hemiI: 1.0,
  exposure: 1.45, haze: 0x262c38, hazeK: 0.2 });
// the light for an hour on a map of a theme
export const lightFor = (tod, theme) => (tod === 'dusk' && theme === 'volcanic' ? 'duskVolcanic' : tod === 'night' && theme === 'snow' ? 'nightSnow' : tod);
const KEYS_C = ['sun', 'sky', 'ground', 'zenith', 'horizon', 'low', 'haze'];
const KEYS_N = ['sunI', 'hemiI', 'exposure', 'env', 'night', 'hazeK'];
function mixLight(a, b, k) {
  const o = { sunDir: a.sunDir.map((v, i) => v + (b.sunDir[i] - v) * k) };
  for (const n of KEYS_N) o[n] = a[n] + (b[n] - a[n]) * k;
  for (const c of KEYS_C) o[c] = new THREE.Color(a[c]).lerp(new THREE.Color(b[c]), k);
  return o;
}

// What each tier turns on (view3d/DESIGN.md, performance targets). soft, shadows, msaa (none or some), ao and bloom
// choose shader programs: they are the session's profile (fixProfile below) and do not change during a battle.
export const TIERS = {
// (taa: the temporal pass, view3d/SMOOTH.md)
  high: { shadow: [4096, 2560], soft: true, shadows: true, ao: true, bloom: true, msaa: 4, taa: true, ratio: 1, grass: 1, props: 1, lod: 0 },
  medium: { shadow: [2048, 1280], soft: true, shadows: true, ao: false, bloom: true, msaa: 2, taa: true, ratio: 1, grass: 0.5, props: 0.7, lod: 1 },
  low: { shadow: 1024, soft: false, shadows: false, ao: false, bloom: false, msaa: 0, taa: true, ratio: 0.75, grass: 0, props: 0.35, lod: 2 },
};
// ---- quality during a battle: the session's profile and program-neutral steps
// three.js compiles a shader program the first time a material is drawn with a new set of features, synchronously, on
// the page's thread: 0.2 s a program on a quiet machine, 3 to 14 s on a busy one (dev/hitch3d.js). The features that
// select a program are the shadow filter (PCF soft or not), whether the sun casts shadows at all, alpha-to-coverage on
// leaf cards (which needs multisampling), and the post passes present (occlusion, bloom). Before, every automatic
// quality step changed some of them, and 25 to 30 programs were made again at once: one forced step to Low froze the
// game for 20 s. So these are fixed for the battle by its profile, the tier chosen or probed when it loads ('auto'
// starts at High), and every program is compiled behind the loading screen (index.js warmUp). A step during play
// (the automatic probe) changes only what needs no new program: the render scale, the shadow map's size,
// multisampling between 2 and 4 samples, the occlusion and bloom passes switched off (never on unless the profile
// has them), levels of detail, grass and effect density. So a step down from High keeps soft shadows and 2 samples
// where Low would have none: Low after a step costs a little more than a battle begun on Low.
export function tierIn(profile, name) {
  const t = TIERS[name] || TIERS.medium, P = profile;
  if (!P) return t;
  return Object.assign({}, t, { soft: P.soft, shadows: P.shadows, ao: !!(t.ao && P.ao), bloom: !!(t.bloom && P.bloom), taa: !!(t.taa && P.taa), msaa: P.msaa ? Math.max(2, t.msaa) : 0 });
}

const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = `varying vec3 vDir; uniform vec3 zenith, horizon, low, sunCol, sunDir; uniform float sunI;
void main(){ vec3 d = normalize(vDir); float h = d.y;
  vec3 c = h > 0.0 ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, low, pow(clamp(-h * 4.0, 0.0, 1.0), 0.6));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += sunCol * (pow(s, 900.0) * 30.0 + pow(s, 40.0) * 0.55 + pow(s, 6.0) * 0.18) * sunI * 0.3;
  gl_FragColor = vec4(c, 1.0); }`;

// The fog of war, from the depth of every pixel: tFog holds per tile what is seen now (r) and what was ever seen
// (g), both eased in time by the page. One texel a tile filtered linearly draws the edge of each sight circle as a
// row of scallops; so the edge is blurred over about a tile and a half (a disc of taps) and wobbled by a slow
// world-space noise, which turns the scallops into an irregular soft margin.
// [cloak haze] An enemy's cloaked unit that this player cannot detect is drawn as nothing but a faint heat haze: the
// picture behind it shifted a little in slow rising ripples and softened, no outline, no colour (the owner's note:
// "a blur to players who cant see them"). Up to 8 at once, as screen ellipses (index.js picks them, stage.setHaze);
// done in the full-screen pass that already reads the picture: the temporal pass's copy to the screen, or without it
// the fog pass, so it costs one loop that ends at once when there is none, and it never enters the pass's history.
const HZ = { hzP: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, hzT: { value: 0 }, hzA: { value: 1 }, hzK: { value: new THREE.Vector4(0.4, 0.15, 0.52, 0.17) }, hzG: { value: 8 } };
const HAZE_GLSL = `
uniform vec4 hzP[8]; uniform float hzN, hzT, hzA; uniform vec4 hzK;
// ([fig14] and hzL, the light it throws: a multiplier's offset, set by hazeAt)
float hzL;
// at a pixel: the shift of what is seen through the haze (xy, in uv) and how much haze there is (z)
vec3 hazeAt(vec2 uv) {
  vec3 o = vec3(0.0); hzL = 0.0;
  for (int i = 0; i < 8; i++) {
    if (float(i) >= hzN) break;
    vec4 h = hzP[i];                   // centre (uv), half height (uv), a phase of its own + 8 x strength (hundredths)
    float k = floor(h.w / 8.0 + 0.001), ph = h.w - k * 8.0; k *= 0.01;
    vec2 v = vec2((uv.x - h.x) * hzA / 0.55, uv.y - h.y) / h.z;
    float w = 1.0 - smoothstep(0.25, 1.0, length(v));
    if (w <= 0.0) continue;
    // (ripples rising through it, as air over hot ground: fine and quick, a shimmer of three or four waves across the
    // figure's height several times a second, with a finer ripple crossing it; the eye catches the ground's texture
    // crawling, which a slow, broad wobble of the same size never showed)
    float a = sin(v.y * 14.0 - hzT * 16.0 + ph) + 0.5 * sin(v.y * 23.0 + v.x * 8.0 - hzT * 21.0 + ph * 1.7);
    float b = sin(v.x * 15.0 + v.y * 6.0 + hzT * 13.0 + ph * 2.3) + 0.4 * sin(v.y * 27.0 - hzT * 24.0 + ph * 3.1);
    // (strength: about a fifth of the figure's height on the move, a few pixels at game zoom. At 0.035 it changed
    // pixels by half a level on average and could not be found even when one knew where to look; at 0.11 and slow,
    // filmed at the closest zoom, the picture changed by a level or two from frame to frame where she walked)
    o.xy += w * k * h.z * vec2(a * 0.22 / hzA, b * 0.12);
    o.z = max(o.z, w * k);
    // ([fig14] the owner: "a blur to players who cant see them"; at the game's zoom the shift alone could not be found
    // on snow, at night or on any even ground: moving a plain picture changes nothing. So the bands of the ripple
    // also bend a little light, a few percent brighter and darker in turn as they rise, most in the figure's middle
    // and on the move: a glassy shimmer the eye finds when it looks there, never a shape or a colour)
    // ([fig16] strengths hzK, 0.4 and 0.15, now on the picture as seen (the output pass, below): filmed standing at game
    // zoom on snow and at night; at 1.0 the bands read as a glittering patch of their own, at 0.13 (tuned while the light
    // was still crushed by the tone curve) nothing could be found on snow)
    float c2 = w * w * k;
    hzL += c2 * (hzK.x * a + hzK.y * b) * (1.0 - 0.35 * abs(v.x));
  }
  return o;
}`;
// ([fig17] the output pass's own curve: a colour of the linear picture as it will be seen, for the haze's measure of the
// ground round it)
const HZ_SEEN = `
vec3 hzSeen(vec3 c) {
#if defined(NEUTRAL_TONE_MAPPING)
  c = NeutralToneMapping(c);
#elif defined(ACES_FILMIC_TONE_MAPPING)
  c = ACESFilmicToneMapping(c);
#elif defined(AGX_TONE_MAPPING)
  c = AgXToneMapping(c);
#endif
#ifdef SRGB_TRANSFER
  c = sRGBTransferOETF(vec4(c, 1.0)).rgb;
#endif
  return c;
}`;
const FOG_FS = `
uniform sampler2D tColor, tDepth, tFog;
uniform mat4 projInv, viewInv;
uniform vec2 mapSize;
uniform float unseenK, hazeK, fogOn, keepA;
uniform vec3 hazeCol, camPos;
varying vec2 vUv;
${HAZE_GLSL}
float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
vec2 fogAt(vec2 t) {
  vec2 px = 1.0 / mapSize, s = texture2D(tFog, t * px).rg * 0.2;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398 + 0.39, r = (i % 2 == 0) ? 0.75 : 1.5;
    s += texture2D(tFog, (t + vec2(cos(a), sin(a)) * r) * px).rg * 0.1;
  }
  return s;
}
void main() {
  vec4 c = texture2D(tColor, vUv);
  // [cloak haze] (without the temporal pass: the picture read through the haze, shifted and softened)
  vec3 hz = hazeAt(vUv);
  if (hz.z > 0.0) { vec2 u = vUv + hz.xy, e = hz.xy.yx * vec2(1.6, -1.6) + vec2(0.0015 * hz.z / hzA, 0.0);
    c.rgb = mix(c.rgb, (texture2D(tColor, u).rgb * 2.0 + texture2D(tColor, u + e).rgb + texture2D(tColor, u - e).rgb) * 0.25, min(1.0, hz.z * 1.5));
    }
  float d = texture2D(tDepth, vUv).x;
  if (d >= 1.0) { gl_FragColor = vec4(c.rgb, keepA > 0.5 ? c.a : 1.0); return; }
  vec4 vp = projInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vp /= vp.w;
  vec3 wp = (viewInv * vp).xyz;
  // (past the map's edge, terrain.js's skirt of land: it takes the fog of the nearest point on the edge, and fades into
  // the hour's haze over its first 16 tiles, so the map ends in air, not in black or in an endless plain)
  vec2 q = clamp(wp.xz, vec2(0.0), mapSize);
  float outside = length(wp.xz - q);
  vec2 wob = vec2(fn(wp.xz * 0.45), fn(wp.xz * 0.45 + 17.3)) - 0.5;
  vec2 f = fogOn > 0.5 ? fogAt(clamp(wp.xz + wob * 0.9, vec2(0.0), mapSize)) : vec2(1.0);
  float vis = smoothstep(0.15, 0.85, f.r), exp = smoothstep(0.15, 0.85, f.g);
  // (the fog of war eased off over the skirt's first 6 tiles: past the edge it reads as land seen before, dim under
  // the haze, so the map's unexplored edge runs into landscape rather than a black void)
  exp = max(exp, smoothstep(0.5, 6.0, outside) * 0.85);
  float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 explored = mix(vec3(lum), c.rgb, 0.4) * vec3(0.40, 0.42, 0.48);
  vec3 unseen = mix(vec3(lum), c.rgb, 0.15) * vec3(0.06, 0.065, 0.085) * unseenK;
  vec3 col = mix(mix(unseen, explored, exp), c.rgb, vis);
  // a little air between the camera and the far ground (the top of the screen), in the hour's colour
  float dist = length(wp - camPos);
  col = mix(col, hazeCol * (0.25 + 0.75 * exp), clamp((dist - 40.0) / 140.0, 0.0, 1.0) * hazeK);
  col = mix(col, hazeCol * (0.35 + 0.65 * exp), smoothstep(0.5, 16.0, outside));
  // (the marks in the alpha, units' and the ground's, go on to the temporal pass, which reads them; without it, 1)
  gl_FragColor = vec4(col, keepA > 0.5 ? c.a : 1.0);
}`;
// (the first pass of the post chain under the temporal pass: the fog is laid on before it, so the chain starts from
// the temporal result as it is)
class TexPass extends Pass {
  constructor(tex) { super(); this.material = new THREE.ShaderMaterial({ uniforms: { t: { value: tex } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }', depthTest: false, depthWrite: false }); this.fsQuad = new FullScreenQuad(this.material); }
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
  render(renderer, writeBuffer) { renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.fsQuad.render(renderer); }
}
class FogPass extends Pass {
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
  constructor() {
    super();
    this.uniforms = {
      tColor: { value: null }, tDepth: { value: null }, tFog: { value: null },
      projInv: { value: new THREE.Matrix4() }, viewInv: { value: new THREE.Matrix4() },
      mapSize: { value: new THREE.Vector2(1, 1) }, unseenK: { value: 1 }, hazeK: { value: 0.2 }, fogOn: { value: 0 },
      hazeCol: { value: new THREE.Color() }, camPos: { value: new THREE.Vector3() }, keepA: { value: 0 },
      hzP: HZ.hzP, hzT: HZ.hzT, hzA: HZ.hzA, hzK: HZ.hzK, hzN: { value: 0 },   // [cloak haze]
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: FOG_FS, depthTest: false, depthWrite: false });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }
}

// GTAO from the scene's own depth (normals rebuilt from depth): no second geometry pass. (three.js r180 reads
// normalRenderTarget.depthTexture even when given a depth texture: a stand-in holds it.)
//
// Should the pass ever draw its own normal pass (no depth texture given), it hides see-through things
// (userData.noAO: sprites, smoke) and draws an object that carries userData.aoMaterial (rig.js: the instanced,
// GPU-skinned units and buildings) with that material, since the pass's own normal material cannot skin them.
//
// The occlusion is worked out at half the frame's resolution (a quarter of the pixels and of its targets' memory): it
// is soft and denoised anyway, and the blend samples it with linear filtering.
class AOPass extends GTAOPass {
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))); }
  setGBuffer(d, n) {
    if (d !== undefined) this.normalRenderTarget = { depthTexture: d, texture: null, setSize() {}, dispose() {} };
    super.setGBuffer(d, n);
  }
  _overrideVisibility() {
    const cache = this._visibilityCache, swaps = this._swaps || (this._swaps = []);
    this.scene.traverse((o) => {
      if (!o.visible) return;
      if (o.userData.aoMaterial) { swaps.push(o, o.material); o.material = o.userData.aoMaterial; return; }
      if (o.isPoints || o.isLine || o.isLine2 || o.isSprite || o.userData.noAO) { o.visible = false; cache.push(o); }
    });
  }
  _restoreVisibility() {
    super._restoreVisibility();
    const s = this._swaps || [];
    for (let i = 0; i < s.length; i += 2) s[i].material = s[i + 1];
    s.length = 0;
  }
}
// A NaN or infinity in one pixel (a degenerate normal, a zero-length vector in some effect's shader) would spread
// over the whole screen through bloom's blur: such pixels are made black first.
class CleanPass extends Pass {
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
        void main(){ vec4 c = texture2D(tDiffuse, vUv); bvec4 bad = bvec4(isnan(c.r) || isinf(c.r), isnan(c.g) || isinf(c.g), isnan(c.b) || isinf(c.b), isnan(c.a) || isinf(c.a));
          gl_FragColor = (bad.x || bad.y || bad.z || bad.w) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(min(c.rgb, vec3(64.0)), c.a); }`,
      depthTest: false, depthWrite: false });
    this.fsQuad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.render(renderer);
  }
}

// ---- The temporal pass (TAA). Why (view3d/SMOOTH.md, measured with dev/shimmer3d.js): most of what shimmers and
// most of the grain is detail finer than a pixel inside surfaces: leaf cards' leaves, the ground's and the cliffs'
// painted detail, slates, bricks, window bars, fence rails. Multisampling only smooths the edges of triangles, and
// four samples or eight barely touched it; filtering every texture and noise harder would blur the close views. So
// the camera is moved by a different fraction of a pixel each frame (8 offsets, Halton 2, 3) and each frame is
// blended with the last result, moved to where the camera now sees it (reprojected through the depth): a still
// picture converges to the average of many samples in every pixel (the supersampled look), and a scrolling one keeps
// that instead of crawling.
// What would smear is kept out of it:
// * units move by themselves, and there is no per-object motion here (a second skinning of every vertex for the
//   previous frame's pose is not worth it): rig.js draws them without the offset (uJit) and marks their pixels
//   (alpha below 0); the pass takes no history there, nor where the last frame had a unit (no trail behind one), so
//   a unit is exactly what it was before, multisampled;
// * see-through things (smoke, sparks, flashes, glows, decals, cloaked units, placement ghosts) are drawn after the
//   pass, without the offset, over its result and against the scene's depth: a one-frame muzzle flash stays at
//   full strength;
// * what is left (the ground, trees, buildings, props, debris) is blended with its history clipped to the colours of
//   its own neighbourhood this frame (variance clipping in YCoCg), which stops ghosts when something changes;
// * the selection rings and marks painted on the ground mark their pixels (terrain.js OVER_FS) for a short history.
// And so that it neither boils nor blurs:
// * the occlusion and the fog are laid on before it, from the same offset depth (averaged with the rest: laid on
//   after, they shifted at every edge from frame to frame);
// * held still, the camera's picture converges over 32 frames and is then kept to the bit while nothing changes
//   (the lock below), so a still picture is still; moving, the history is reprojected with a Catmull-Rom filter and
//   the result a little sharpened (more while the camera moves), so a scroll keeps the still picture's sharpness.
const LATE = 7;                                  // the layer the see-through things are drawn from after the pass
const HALTON = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const JITTER = Array.from({ length: 8 }, (_, i) => [HALTON(i + 1, 2) - 0.5, HALTON(i + 1, 3) - 0.5]);
// (the dither pattern's start, frame by frame: every one of the 16 cells in turn, far apart from one to the next)
const DITH = Array.from({ length: 16 }, (_, i) => { const k = (i * 7) % 16; return [k % 4, Math.floor(k / 4)]; });
const TAA_FS = `
uniform sampler2D tCur, tDepth, tHist;
uniform vec2 texel, size, jit;
uniform mat4 curInv, prevVP;
uniform float histN, histS, still, stopped, reset, dbg, clipK, filtK, lockM, markA;
varying vec2 vUv;
// (the Karis weighting: colours compressed by their own brightness before they are averaged, so one bright sample
// cannot dominate a pixel and flicker; undone at the end)
vec3 tmap(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 itmap(vec3 c) { return c / max(1e-4, 1.0 - max(c.r, max(c.g, c.b))); }
vec3 toY(vec3 c) { return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
vec3 fromY(vec3 y) { return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
vec4 cur(vec2 uv) { vec4 c = texture2D(tCur, uv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); return vec4(tmap(clamp(c.rgb, 0.0, 64.0)), c.a); }
// the history read with a Catmull-Rom filter (five taps): bilinear reads soften it a little more every frame the
// camera moves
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
  // a unit's pixels (rig.js writes alpha -4 there; multisampled, a part of a pixel gives a mean below 1 - 1.25 per sample)
  float unit = c0.a < 0.0 ? clamp((1.0 - c0.a) / 5.0, 0.0, 1.0) : 0.0;
  // the neighbourhood's colours this frame: mean and spread in YCoCg (the box the history is clipped to), and this
  // frame's own value for the pixel's steady centre: its 3 x 3 samples weighted by their distance from it (each was
  // taken jit pixels off its own centre; a Gaussian close to Blackman-Harris), so the frame adds no wobble of its own
  vec3 m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9), cf = vec3(0.0); float ws = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j));
    vec3 y = toY((i == 0 && j == 0) ? c0.rgb : cur(vUv + o * texel).rgb);
    m1 += y; m2 += y * y; lo = min(lo, y); hi = max(hi, y);
    vec2 dd = o + jit; float wk = exp(-filtK * dot(dd, dd)); cf += y * wk; ws += wk;
  }
  cf /= ws;
  m1 /= 9.0; vec3 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec3 bl = max(lo, m1 - sd * clipK), bh = min(hi, m1 + sd * clipK);
  // where this pixel was last frame: its point on the map (from the depth, through this frame's offset camera) seen
  // by last frame's camera (without its offset: the history is the steady picture)
  float d = texture2D(tDepth, vUv).x;
  vec4 wp = curInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); wp /= wp.w;
  vec4 pp = prevVP * wp; vec2 puv = pp.xy / pp.w * 0.5 + 0.5;
  if (still > 0.5) puv = vUv;   // (exactly: a reprojection off by a thousandth of a pixel, resampled 250 times, blurs)
  vec3 yc = mix(cf, toY(c0.rgb), unit), out_ = yc;
  // How much history: by its age (frames it has been building up, kept in the history's alpha), 1 / (age + 2) of
  // this frame, down to 1 / (histN + 2): a fixed share (0.1) left a tenth of each frame's sampling noise in every
  // frame, a visible boil on a still picture; a growing one converges and then holds. A unit's pixel stores minus
  // its share.
  float age = 0.0, keep = (1.0 - unit) * (1.0 - reset);
  if (any(lessThan(puv, vec2(0.0))) || any(greaterThan(puv, vec2(1.0))) || (pp.w <= 0.0 && still < 0.5)) keep = 0.0;
  if (keep > 0.0) {
    vec4 h4 = texture2D(tHist, puv);
    if (h4.a < 0.0) keep *= 1.0 + h4.a; else age = h4.a;   // (a unit stood there last frame: what is behind it is new)
    // (kept last frame (the lock below): its age was stored past histS)
    float held = still > 0.5 && stopped < 0.5 && h4.a > histS + 0.5 ? 1.0 : 0.0;
    vec3 yh = toY(tmap(histCR(puv)));
    // clip the history toward the box's middle (not a per-channel clamp, which shifts its hue); clipped far, it was
    // something else: it starts again young
    vec3 cen = (bh + bl) * 0.5, ext = max((bh - bl) * 0.5, vec3(1e-5)), v = yh - cen, a = abs(v / ext);
    float k = max(a.x, max(a.y, a.z)); if (k > 1.0) { yh = cen + v / k; age = mix(age, 2.0, clamp((k - 1.25) * 2.0, 0.0, 1.0)); }
    // (a mark painted on the ground, alpha above 1 (terrain.js OVER_FS): it moves with its unit, so a short history
    // there, enough to halve the offset's wobble in the ground under it without a trail behind a moving ring)
    // With the camera still, a few frames more (markA): a ring that moves with its unit is clipped and starts young
    // anyway, and one that stands (a building's owner ring, its yard's outline) no longer shows the offset's wobble
    // at its edges, which on Low (no multisampling) flickered.
    if (c0.a > 1.0) age = min(age, mix(histN, still > 0.5 ? markA : 0.0, clamp(c0.a - 1.0, 0.0, 1.0)));
    // (moving fast, a younger history: each reprojection softens it a little)
    float mv = length((puv - vUv) * size);
    // (and with the camera held still (the stage compares its matrices: the depth's reprojection is never exact to
    // the last bit), up to histS: a still picture then converges over every offset several times over and is held
    // (the lock below); anything that changes is clipped above and starts young. Longer, the wind's motion in the
    // leaves and grass lagged and was clipped more often: it flickered more, not less.)
    float cap = still > 0.5 ? histS : mix(histN, 6.0, clamp(mv / 12.0, 0.0, 1.0));
    // (the first frame the camera stands still after moving: what it brings was reprojected frame after frame on the
    // way and is a little soft; it is made young, so the still picture is built afresh from sharp samples before the
    // lock below holds it)
    if (stopped > 0.5) age = min(age, 2.0);
    age = min(age, cap);
    float w = keep * (1.0 - 1.0 / (age + 2.0));
    // (converged under a still camera and inside this frame's box: the history is kept as it is, to the bit, so a
    // still picture is still; the 1/34 left of each frame's wobble otherwise flips 8-bit levels now and then.)
    // Only where the history still agrees with this frame's own (filtered) value to within a little of the
    // neighbourhood's spread: a change too small to be clipped (a light turned, a shadow crept, the occlusion switched)
    // would otherwise be held stale.
    // (or to this frame's neighbourhood mean: a dithered edge (Low's cut-outs) moves its 4 x 4 pattern each frame, so
    // its pixel's own value swings from leaf to gap while the mean of its 3 x 3 holds; held to its own value it was
    // never kept, and the 1/34 of each frame flickered)
    // Once kept it stays kept while it stays inside the box and near the neighbourhood's mean: tested afresh every
    // frame against this frame's own value, an edge without multisampling (Low) failed on some of the offsets and not
    // others, and was let go and taken again, flickering.
    bool lock = still > 0.5 && age >= histS - 0.5 && k <= 1.0 && (abs(yh.x - cf.x) <= 0.75 * sd.x + 0.002 || abs(yh.x - m1.x) <= lockM * (0.5 * sd.x + 0.002)
      || (held > 0.5 && abs(yh.x - m1.x) <= sd.x + 0.004));
    if (lock) w = keep;
    out_ = mix(yc, yh, w);
    age = keep > 0.0 ? (lock ? histS + 1.0 : min(age + 1.0, cap)) : 0.0;
  }
  gl_FragColor = vec4(itmap(max(fromY(out_), 0.0)), unit > 0.0 ? -unit : age);
  if (dbg > 0.5) gl_FragColor = vec4(abs(puv - vUv) * size * 10.0, age / histN, unit);
}`;
const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function makeTAA(renderer, scene, camera) {
  const U = { tCur: { value: null }, tDepth: { value: null }, tHist: { value: null }, texel: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, jit: { value: new THREE.Vector2() },
    curInv: { value: new THREE.Matrix4() }, prevVP: { value: new THREE.Matrix4() }, histN: { value: 24 }, histS: { value: 32 }, still: { value: 0 }, stopped: { value: 0 }, clipK: { value: 1.25 }, filtK: { value: 2.29 }, lockM: { value: 1 }, markA: { value: 8 }, reset: { value: 1 }, dbg: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: QUAD_VS, fragmentShader: TAA_FS, depthTest: false, depthWrite: false });
  // (0.35 when still: at 0.1 the owner found the picture smooth but blurry; side by side with the pass off, 0.25 was
  // still soft and 0.4 as crisp on buildings with no halo to see. ?sharp=0..1 on the page tries another value.)
  // [qa9] Settings' Sharpness (localStorage "ba.sharp") when the URL does not say; stage.setSharp changes it in play
  const SHARP = (() => { try { const num = (v) => v != null && v !== '' && isFinite(+v) ? Math.max(0, Math.min(1, +v)) : null; return num(new URLSearchParams(location.search).get('sharp')) ?? num(localStorage.getItem('ba.sharp')) ?? 0.35; } catch (e) { return 0.35; } })();
  // (the result, as it goes on to the late target and the screen, a little sharpened: the blend of jittered frames is
  // as soft as a 2 x 2 box filter; the history itself is kept unsharpened, or it would sharpen again every frame)
  const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, texel: U.texel, sharp: { value: SHARP }, sharpMove: { value: 0.2 }, moving: { value: 0 }, hzP: HZ.hzP, hzT: HZ.hzT, hzA: HZ.hzA, hzK: HZ.hzK, hzN: { value: 0 } }, vertexShader: QUAD_VS, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D t; uniform vec2 texel; uniform float sharp, sharpMove, moving; varying vec2 vUv;
${HAZE_GLSL}
void main(){
  // [cloak haze] (the picture read through it: shifted, and its sharpening turned into a softening below)
  vec3 hz = hazeAt(vUv); vec2 uv = vUv + hz.xy, tx = texel * (1.0 + 2.5 * hz.z);
  vec4 c = texture2D(t, uv);
  vec3 a = texture2D(t, uv + vec2(0.0, tx.y)).rgb, b = texture2D(t, uv - vec2(0.0, tx.y)).rgb, d = texture2D(t, uv + vec2(tx.x, 0.0)).rgb, e = texture2D(t, uv - vec2(tx.x, 0.0)).rgb;
  vec3 n = a + b + d + e;
  // (not a unit's pixels, alpha below 0: they are this frame's own multisampled picture, sharp already)
  // (a little more while the camera moves: each reprojection of the history softens it)
  vec3 L = (c.a < 0.0 ? 1.0 + c.a : 1.0) * (c.rgb * 4.0 - n), s = max(c.rgb + sharp * L, c.rgb * 0.5);
  // (the extra while moving goes no further than the brightest or darkest of the pixel and its four neighbours: at a
  // hard edge, a selection ring's or a roof's against the ground, three times the still sharpening left a halo while
  // the camera moved. Not the still sharpening: clamped so, it sharpened no fine texture at all, whose detail is all
  // peaks and troughs)
  vec3 lo = min(c.rgb, min(min(a, b), min(d, e))), hi = max(c.rgb, max(max(a, b), max(d, e)));
  // (a young pixel, not a unit's: a mark painted on the ground, whose history is kept short (a selection ring, an order
  // line: stored age 1 while the camera moves, at most markA + 1, 9, while it is still), or ground just uncovered: its
  // still sharpening is held inside its neighbours' range too. Unclamped, a ring's thin bright line rang: a dark halo
  // each side. A converged pixel is older (up to histS + 1, 33) and keeps the unclamped sharpening fine texture needs;
  // for the first few frames after the camera stops, everything is young and held so.)
  if (c.a >= 0.0 && c.a < (moving > 0.5 ? 1.5 : 9.5)) s = clamp(s, lo, hi);
  s = clamp(s + sharpMove * moving * L, min(s, lo), max(s, hi));
  s = mix(s, (c.rgb * 2.0 + n) / 6.0, min(1.0, hz.z * 1.5));   // [cloak haze]
  gl_FragColor = vec4(s, 1.0); }` });
  const quad = new FullScreenQuad(mat), cquad = new FullScreenQuad(copy);
  const T = { U, mat, copy, hist: [], late: null, i: 0, n: 0, valid: false, prevVP: new THREE.Matrix4(), saveP: new THREE.Matrix4(), saveI: new THREE.Matrix4(), jitInv: new THREE.Matrix4(), jit: [0, 0], lateN: 0 };
  // (the targets are made once and then resized in place; only a new depth texture (the scene target made again)
  // makes the late target again. No material is ever made again: the pass's two programs compile once.)
  T.build = (w, h, dt) => {
    if (!T.hist.length) {
      // (32-bit: the history is written again every frame, and the GPU's conversion to 16-bit floats truncates; the
      // history crept a level or two darker over a second. Half floats where 32-bit ones cannot be filtered.)
      const fl = renderer.extensions.has('OES_texture_float_linear');
      const o = { type: fl ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      T.hist = [new THREE.WebGLRenderTarget(w, h, o), new THREE.WebGLRenderTarget(w, h, o)];
    } else for (const r of T.hist) r.setSize(w, h);
    // (the see-through things are drawn into this one, against the scene's own resolved depth)
    if (T.late && T.late.depthTexture !== dt) { T.late.depthTexture = null; T.late.dispose(); T.late = null; }
    if (!T.late) T.late = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: dt });
    else T.late.setSize(w, h);
    U.texel.value.set(1 / w, 1 / h); U.size.value.set(w, h); U.tDepth.value = dt;
    T.w = w; T.h = h; T.valid = false;
  };
  T.dispose = () => { for (const r of T.hist) r.dispose(); T.hist = []; if (T.late) { T.late.depthTexture = null; T.late.dispose(); T.late = null; } mat.dispose(); copy.dispose(); };
  // the offset of this frame (in pixels) put into the camera's projection; undone by unjitter()
  // (held still past `settle` frames, the picture has converged and is kept (the lock in TAA_FS): the offset then
  // stops, and the dither pattern with it. What still changes with the clock (a flag, a lamp, a leaf) is then drawn
  // as without the pass, steady, instead of through a new offset each frame: on Low, with no multisampling, those
  // offsets flickered at every edge near anything animated (0.02 to 0.14 levels on buildings).)
  T.settle = 48; T.stillN = 0;
  T.jitter = () => {
    const settled = T.settle > 0 && T.stillN > T.settle;
    const j = settled ? [0, 0] : JITTER[T.n % JITTER.length]; T.jit = j;
    // (in the texture's pixels, y up: a neighbour o pixels away holds the point o - j from this pixel's steady
    // centre; the filter takes o + jit, so jit is minus the offset)
    U.jit.value.set(-j[0], -j[1]);
    const P = camera.projectionMatrix, e = P.elements;
    T.saveP.copy(P); T.saveI.copy(camera.projectionMatrixInverse);
    // (x_ndc moves by 2 j / w: the projection's z column carries it, perspective or not)
    const dx = 2 * j[0] / T.w, dy = 2 * j[1] / T.h;
    if (camera.isPerspectiveCamera) { e[8] -= dx; e[9] -= dy; } else { e[12] += dx; e[13] += dy; }
    camera.projectionMatrixInverse.copy(P).invert();
    T.jitInv.copy(camera.projectionMatrixInverse);
    // (units cancel it in their vertex shader: rig.js uJit, in the same units as the shift of x_ndc)
    if (RIG_SHARED.uJit) { RIG_SHARED.uJit.value.set(dx, dy); RIG_SHARED.uMark.value = 1; }
    if (RIG_SHARED.uDith) { const k = settled ? 0 : T.n % 16; RIG_SHARED.uDith.value.set(DITH[k][0], DITH[k][1]); }
  };
  T.unjitter = () => { camera.projectionMatrix.copy(T.saveP); camera.projectionMatrixInverse.copy(T.saveI); if (RIG_SHARED.uJit) { RIG_SHARED.uJit.value.set(0, 0); RIG_SHARED.uMark.value = 0; } if (RIG_SHARED.uDith) RIG_SHARED.uDith.value.set(0, 0); };
  // the see-through things go to the LATE layer (every frame: effects come and go); water stays: it is part of the ground
  const keep = new Set(['terrain']);
  T.markLate = () => {
    let n = 0;
    const visit = (o) => {
      if (keep.has(o.name) && o.parent === scene) return;
      // (and depth-only passes, colorWrite off: a see-through model's own depth pass must match its colour pass)
      const m = o.material, see = o.isPoints || o.isSprite || o.isLine || (m && (Array.isArray(m) ? m.some((x) => x.transparent || !x.colorWrite) : m.transparent || !m.colorWrite));
      if (see) { if (o.layers.mask !== 1 << LATE) o.layers.set(LATE); n++; } else if (o.layers.mask === 1 << LATE) o.layers.set(0);
      for (const c of o.children) visit(c);
    };
    for (const c of scene.children) visit(c);
    T.lateN = n;
  };
  // after the scene pass: blend into the history, copy into the late target, draw the see-through things there
  T.resolve = (src, view) => {
    const cur = T.hist[T.i], prev = T.hist[1 - T.i];
    U.tCur.value = src; U.tHist.value = prev.texture; U.reset.value = T.valid ? 0 : 1;
    // (the pixel's point through the steady camera: a still camera then reads its history exactly where it writes)
    U.curInv.value.copy(camera.matrixWorld).multiply(T.saveI);
    U.prevVP.value.copy(T.prevVP);
    // (did the camera move since the last frame? the sharpening follows it, easing off over a few frames)
    let d = 0; for (let k = 0; k < 16; k++) d = Math.max(d, Math.abs(view.elements[k] - T.prevVP.elements[k]));
    const mv = d > 1e-6 ? 1 : 0; T.stillN = mv ? 0 : T.stillN + 1; U.stopped.value = U.still.value < 0.5 && !mv ? 1 : 0; U.still.value = 1 - mv; copy.uniforms.moving.value += (mv - copy.uniforms.moving.value) * (mv ? 1 : 0.25);
    const ac = renderer.autoClear; renderer.autoClear = false;
    renderer.setRenderTarget(cur); quad.render(renderer);
    renderer.setRenderTarget(T.late); copy.uniforms.t.value = cur.texture; cquad.render(renderer);
    if (T.lateN) {
      const bg = scene.background, mask = camera.layers.mask, mwu = scene.matrixWorldAutoUpdate;
      scene.background = null; camera.layers.set(LATE); scene.matrixWorldAutoUpdate = false;
      renderer.render(scene, camera);
      scene.background = bg; camera.layers.mask = mask; scene.matrixWorldAutoUpdate = mwu;
    }
    renderer.autoClear = ac;
    T.prevVP.copy(view); T.valid = true; T.i = 1 - T.i; T.n++;
    return T.late;
  };
  return T;
}

// makeStage(canvas, camera): the game's stage (index.js sizes it, sets the tier, fits the shadow box to the view).
// makeStage(canvas, { w, h, shadowBox, ao, light, tier }): a stand-alone stage for the model viewer and the stress
// test, with its own camera, a sky dome, no fog of war, look() to aim and a fixed shadow box round the focus.
// ---- [temporal pass] (view3d/SMOOTH.md) the occlusion's blend, made to leave units alone under the temporal pass:
// they take no history, and the occlusion around them, worked out from the world's offset depth, changed from frame
// to frame on them; their own baked occlusion stays. The scene's alpha marks them, below 0.
function aoUnitMask(ao) {
  const bm = ao.blendMaterial;
  bm.uniforms.tScene = { value: null }; bm.uniforms.useMark = { value: 0 };   // (syncPasses: 1 while the temporal pass runs)
  bm.fragmentShader = 'uniform float intensity, useMark; uniform sampler2D tDiffuse, tScene; varying vec2 vUv;\n' +
    'void main() { vec4 texel = texture2D(tDiffuse, vUv); float u = useMark > 0.5 && texture2D(tScene, vUv).a < 0.0 ? 0.0 : 1.0;\n' +
    '  gl_FragColor = vec4(mix(vec3(1.0), texel.rgb, intensity * u), texel.a); }';
  bm.needsUpdate = true;
}

export function makeStage(canvas, camOrOpt = {}) {
  const solo = !(camOrOpt && camOrOpt.isCamera), opt = solo ? camOrOpt : {};
  const camera = solo ? new THREE.PerspectiveCamera(30, (opt.w || 1280) / (opt.h || 720), 0.1, 600) : camOrOpt;
  // (no depth buffer on the canvas itself: every pass draws into the stage's own targets, the last one a full-screen
  // quad, so a canvas-sized depth buffer would only hold memory)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: solo });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // (Neutral, not ACES: it keeps the hues of the 2D palette and of fire and lava, where ACES turns strong reds to peach)
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = false;
  // The shadow map is drawn once a frame, in the scene pass (render() asks for it), never again by a later pass.
  renderer.shadowMap.autoUpdate = false;
  // Things drawn in the shadow pass only (stand-in casters: the units' shadow batches, the trees' impostors): hooks
  // the shadow map's render calls with true before and false after (rig.js attachShadows adds its own to this list).
  // (main-pass culling has already run when the shadow map is drawn, so a group shown only then is never in the picture)
  const shadowHooks = [];
  { const sm = renderer.shadowMap, orig = sm.render;
    sm.render = function (lights, scene, cam) { for (const h of shadowHooks) h(true); try { orig.call(this, lights, scene, cam); } finally { for (const h of shadowHooks) h(false); } }; }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0806);
  const night = { value: 0 };                        // 0 by day .. 1 at night: lamps, windows, fey lights (all shaders share it)
  const time = { value: 0 };                         // seconds, for anything that moves by itself (water, grass, leaves)

  // the sky, baked into the environment map; the camera never sees the horizon at the game's pitch
  const skyU = { zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, low: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunI: { value: 1 } };
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;
  // (each hour's environment map made once and kept, by preset name: made at every change of the hour, the switch to
  // dusk or night drew the sky into a cube and blurred it in the frame of the change, 50 to 100 ms on a busy machine,
  // dev/hitch3d.js --scenario jumps. stage.prepareLights makes the ones a map can use while it loads; a few MB each.)
  const envCache = new Map();
  const skyTo = (L) => {
    skyU.zenith.value.copy(L.zenith); skyU.horizon.value.copy(L.horizon); skyU.low.value.copy(L.low);
    skyU.sunCol.value.copy(L.sun); skyU.sunDir.value.copy(new THREE.Vector3(...L.sunDir).normalize()); skyU.sunI.value = L.sunI;
  };
  const envFor = (name, L) => {
    let rt = typeof name === 'string' ? envCache.get(name) : null;
    if (!rt) { skyTo(L); rt = pmrem.fromScene(envScene, 0.02); if (typeof name === 'string') envCache.set(name, rt); }
    return rt;
  };

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
  scene.add(hemi, sun, sun.target);
  // (the viewer's camera sees the horizon: a sky dome, the same sky as the environment map)
  const dome = solo ? new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat) : null;
  if (dome) { dome.userData.noAO = true; dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome); }

  // ---- the frame's targets and passes. The passes are made once for the profile (buildPasses: their materials, so
  // their programs, live as long as the profile) and only resized after; the scene's target is made again when the
  // size or the samples change (buildTargets). Before, every resize and quality step made the whole chain anew, and
  // three.js gives a remade ShaderMaterial new shader ids, so every pass compiled again (dev/hitch3d.js: the fog,
  // occlusion, bloom's eight and output programs after each step).
  let sceneRT = null, composer = null, fogPass = null, out = null, ao = null, bloom = null, clean = null, tier = null, T = null, passesFor = null;
  // [temporal pass] made once, with the passes, for a profile that has it (taaObj); `taa` is it while it runs (a tier
  // step or setTAA only switches it: no material is made or dropped). ?taa=0 on the page starts with it off.
  let taa = null, taaObj = null, texPass = null;
  // [qa9] (else Settings' Smoothing, localStorage "ba.taa": "0" off; the URL's ?taa=0 / ?taa=1 for this visit first)
  let taaWanted = (() => { try { const v = new URLSearchParams(location.search).get('taa'); return v != null ? v !== '0' : localStorage.getItem('ba.taa') !== '0'; } catch (e) { return true; } })();
  const size = { w: 1, h: 1, ratio: 1 };
  function dropChain() {
    // (every pass of the old chain goes with it: their materials and full-screen quads too, not only the targets; and
    // the renderer is moved off the old frame target first, so code that saves and restores the renderer's target
    // cannot bind the disposed one again, which would rebuild it unseen and keep it)
    renderer.setRenderTarget(null);
    if (composer) { for (const p of composer.passes) if (p.dispose) p.dispose(); composer.dispose(); }
    if (sceneRT) { sceneRT.dispose(); sceneRT.depthTexture.dispose(); }
    composer = null; sceneRT = null; passesFor = null;
  }
  function buildTargets(w, h) {
    renderer.setRenderTarget(null);
    if (sceneRT) { sceneRT.dispose(); sceneRT.depthTexture.dispose(); }
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: T.msaa, depthTexture: dt });
    sceneRT.msaaOf = T.msaa;      // (a render target has no userData)
    if (fogPass) { fogPass.uniforms.tColor.value = sceneRT.texture; fogPass.uniforms.tDepth.value = dt; }
    if (ao) ao.setGBuffer(dt);
    // [temporal pass] its targets follow the scene's in place (the late one shares the scene's depth)
    if (taaObj && texPass) { taaObj.build(w, h, dt); texPass.material.uniforms.t.value = taaObj.late.texture; }
  }
  // The one place a post pass is added: here, in the chain's order, when the profile (P) wants it. Made here, it is
  // part of the battle's warm-up frame (index.js warmUp draws the whole chain once behind the loading screen, then
  // pins every program), so its programs are compiled before the clock. A pass that a tier step may switch off is
  // switched in build() below with `enabled` (never made or disposed there); and it must be enabled during the warm-up
  // frame (the profile's own tier is the one set then), or its programs wait for its first use in play.
  function buildPasses(w, h) {
    const P = stage.profile || T;
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
    composer.setPixelRatio(1); composer.setSize(w, h);
    // [temporal pass] (only the game's stage, which draws a stream of frames; a stand-alone stage draws one picture).
    // Made with the profile and kept; its copy pass leads the chain, switched on in syncPasses while the pass runs.
    texPass = null;
    if (P.taa && !solo) {
      if (!taaObj) taaObj = makeTAA(renderer, scene, camera);
      taaObj.build(w, h, sceneRT.depthTexture);
      texPass = new TexPass(taaObj.late.texture); composer.addPass(texPass);
    } else if (taaObj) { taaObj.dispose(); taaObj = null; }   // (a new profile without it: behind the veil, index.js)
    fogPass = new FogPass();
    fogPass.uniforms.tColor.value = sceneRT.texture; fogPass.uniforms.tDepth.value = sceneRT.depthTexture;
    if (fogTex) fogPass.uniforms.tFog.value = fogTex;
    fogPass.uniforms.mapSize.value.copy(mapSize); fogPass.uniforms.unseenK.value = unseenK;
    fogPass.uniforms.fogOn.value = fogTex ? 1 : 0;
    // (under the temporal pass the fog and the haze are laid on before it, in drawTemporal: worked out from each
    // frame's own offset depth they are averaged with the rest; laid on after, the depth under the steady picture
    // shifted at every edge and the grade flickered with it. The see-through things drawn after the pass are then
    // not fogged: they are effects and markers, sent only where the player sees. The fog pass stays in the chain,
    // switched off while the temporal pass runs.)
    composer.addPass(fogPass);
    ao = null; bloom = null; clean = null;
    if (P.ao) {
      ao = new AOPass(scene, camera, w, h, { depthTexture: sceneRT.depthTexture },
        { radius: 0.5, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false },
        { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      ao.blendIntensity = 0.85;
      // (with the temporal pass the occlusion is laid on the scene before it, from the same offset depth, so its
      // samples are averaged with the rest: laid after it, it boiled at every edge as the offset changed. In the chain
      // too, switched off while the temporal pass runs.)
      aoUnitMask(ao);
      composer.addPass(ao);
    }
    if (P.bloom) { clean = new CleanPass(); composer.addPass(clean); bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.5, 1.05); composer.addPass(bloom); }
    // [cloak haze] the light the haze's ripples bend is laid on here, after the tone mapping and the sRGB curve, as a
    // change of the picture as it is seen. ([fig16] It was laid on in the linear picture, before the tone mapping: the
    // Neutral curve's shoulder flattens everything above about 0.8 to a sixteenth of its slope, so on sunlit snow a
    // ripple of 9 % came out as half a level, and at night the sRGB curve halved it again: the haze could not be found
    // on snow or in the dark, only on mid-toned grass.) Its shift and softening stay in the linear passes.
    out = new OutputPass();
    Object.assign(out.uniforms, { hzP: HZ.hzP, hzT: HZ.hzT, hzA: HZ.hzA, hzK: HZ.hzK, hzG: HZ.hzG, hzN: { value: 0 } });
    out.material.fragmentShader = out.material.fragmentShader.replace('varying vec2 vUv;', 'varying vec2 vUv;\nuniform float hzG;\n' + HAZE_GLSL + HZ_SEEN)
      .replace(/\}\s*$/, `
      // (the change in proportion to the seen brightness, hzK.z of it, and a fixed part, hzK.w, so dark ground still
      // shimmers; a narrow margin is kept below white so snow does not clip into a flat patch. [fig18] Stronger where the
      // ground round her is busy (hzG x the spread of four samples a dozen pixels round the pixel, as a share of their
      // brightness): a ripple that showed on even snow at 5 levels was lost in the grass's own mottling at 8. Filmed at
      // game zoom with the camera still, tuned so that snow, grass, grass at night and the Bloom read alike: a glassy
      // crawl found by looking at the spot, no pale patch (the mean level under her changes by under half a level).)
      if (hzN > 0.0) { hazeAt(vUv); if (hzL != 0.0) {
        vec2 o = vec2(0.012, 0.02);
        vec3 Y = vec3(0.299, 0.587, 0.114);
        float l0 = dot(hzSeen(texture2D(tDiffuse, vUv + o).rgb), Y), l1 = dot(hzSeen(texture2D(tDiffuse, vUv - o).rgb), Y), l2 = dot(hzSeen(texture2D(tDiffuse, vUv + vec2(o.x, -o.y)).rgb), Y), l3 = dot(hzSeen(texture2D(tDiffuse, vUv - vec2(o.x, -o.y)).rgb), Y);
        float lum = (l0 + l1 + l2 + l3) * 0.25, ct = (abs(l0 - lum) + abs(l1 - lum) + abs(l2 - lum) + abs(l3 - lum)) * 0.25 / max(lum, 0.04);
        gl_FragColor.rgb = clamp(gl_FragColor.rgb + hzL * (1.0 + hzG * min(ct, 0.25)) * (gl_FragColor.rgb * hzK.z + hzK.w) * (1.0 - 0.5 * smoothstep(0.85, 1.0, gl_FragColor.rgb)), 0.0, 1.0); } }
    }`);
    composer.addPass(out);
    passesFor = P;
  }
  function build() {
    const w = Math.max(1, Math.round(size.w * size.ratio)), h = Math.max(1, Math.round(size.h * size.ratio));
    if (!sceneRT || sceneRT.width !== w || sceneRT.height !== h || sceneRT.msaaOf !== T.msaa) buildTargets(w, h);
    if (!composer || passesFor !== (stage.profile || T)) { if (composer) { for (const p of composer.passes) if (p.dispose) p.dispose(); composer.dispose(); } buildPasses(w, h); }
    else composer.setSize(w, h);
    // (a step down switches passes off; they keep their programs for a step back up)
    if (bloom) { bloom.enabled = !!T.bloom; clean.enabled = !!T.bloom; }
    syncPasses();
  }
  // [temporal pass] which of the fog, occlusion and copy passes run in the chain: with the temporal pass the first
  // two are drawn before it (drawTemporal) and the copy brings its result in; without it, as before
  function syncPasses() {
    const was = taa;
    taa = taaObj && texPass && T.taa && taaWanted ? taaObj : null;
    if (taa && !was) taa.valid = false;      // (its history is stale after a pause: start again from this frame)
    if (texPass) texPass.enabled = !!taa;
    if (fogPass) { fogPass.enabled = !taa; fogPass.uniforms.keepA.value = taa ? 1 : 0; }
    if (ao) { ao.enabled = !!T.ao && aoEnabled && !taa; ao.blendMaterial.uniforms.useMark.value = taa ? 1 : 0; }
    // (the see-through things' layer is drawn after the pass while it runs, and with everything else when it does not)
    if (taa) camera.layers.disable(LATE); else camera.layers.enable(LATE);
  }
  let fogTex = null, unseenK = 1, aoEnabled = true;
  const aoProxy = { set enabled(v) { aoEnabled = v; if (T) syncPasses(); }, get enabled() { return aoEnabled; } };
  const mapSize = new THREE.Vector2(1, 1);

  const stage = { THREE, scene, camera, renderer, sun, hemi, night, time, dome, light: null, tierName: null, shadowHooks, get T() { return T; },
    get composer() { return composer; }, get bloom() { return bloom; },
    // (the occlusion pass's switch, also on tiers without one, so `stage.ao.enabled = false` always works)
    get ao() { return aoProxy; }, profile: null };
  stage.setFog = (tex, w, h, blind) => {
    fogTex = tex; mapSize.set(w, h); unseenK = blind ? 0 : 1;
    if (fogPass) { fogPass.uniforms.fogOn.value = tex ? 1 : 0; fogPass.uniforms.tFog.value = tex; fogPass.uniforms.mapSize.value.set(w, h); fogPass.uniforms.unseenK.value = unseenK; }
  };
  // The profile: what selects shader programs, fixed for a battle (TIERS above). fixProfile(name) also sets that tier;
  // it remakes the post chain, and the next draw compiles what the new profile needs (index.js: behind a veil, with
  // its warm-up). The stand-alone stage fixes the profile at every setTier, as before.
  stage.fixProfile = (name) => {
    if (!TIERS[name]) name = 'medium';
    const t = TIERS[name];
    stage.profile = { name, soft: t.soft, shadows: t.shadows, msaa: t.msaa > 0, ao: t.ao, bloom: t.bloom, taa: t.taa };
    renderer.shadowMap.type = t.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    stage.tierName = null;
    stage.setTier(name);
  };
  // A tier within the profile: program-neutral (tierIn)
  stage.setTier = (name) => {
    if (!TIERS[name]) name = 'medium';
    if (solo && (!stage.profile || stage.profile.name !== name)) { stage.fixProfile(name); return; }
    if (name === stage.tierName) return;
    stage.tierName = name; T = tierIn(stage.profile, name);
    sun.shadow.mapSize.set(...[].concat(T.shadow, T.shadow).slice(0, 2));
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.shadowMap.needsUpdate = true;
    build();
    for (const f of stage.onTier) f(name, T);
  };
  stage.onTier = [];
  // [temporal pass] a switch: nothing is made or dropped (its programs stay compiled from the warm-up frame)
  stage.setTAA = (on) => { taaWanted = !!on; if (T) syncPasses(); };
  stage.getTAA = () => taaWanted;
  // [qa9] Settings' Sharpness, at once: only the copy pass's uniform (no program changes)
  stage.getSharp = () => (taaObj ? taaObj.copy.uniforms.sharp.value : null);
  stage.setSharp = (v) => { if (taaObj && isFinite(+v)) taaObj.copy.uniforms.sharp.value = Math.max(0, Math.min(1, +v)); };
  // [cloak haze] the hazes to draw this frame: [x, y, half height] in screen pixels (y down) and a phase each, at most
  // 8 (index.js, for an enemy's undetected cloaked units on ground this player sees); t the clock in seconds
  // (the light the haze's ripples bend, brighter and darker, for tuning from the console: hazeLight x, y the two
  // strengths, z, w the share of the seen brightness and the fixed part; hazeGain.value the busy ground's boost)
  stage.hazeLight = HZ.hzK.value;
  stage.hazeGain = HZ.hzG;
  stage.setHaze = (list, t) => {
    const n = Math.min(8, list.length), W = size.w || 1, H = size.h || 1;
    for (let i = 0; i < n; i++) { const h = list[i]; HZ.hzP.value[i].set(h[0] / W, 1 - h[1] / H, h[2] / H, h[3]); }
    HZ.hzT.value = t; HZ.hzA.value = W / H;
    if (taaObj) taaObj.copy.uniforms.hzN.value = taa ? n : 0;
    if (fogPass) fogPass.uniforms.hzN.value = taa ? 0 : n;
    if (out) out.uniforms.hzN.value = n;
  };
  Object.defineProperty(stage, 'taa', { get: () => taa });
  // (the see-through things are drawn after the temporal pass, from their own layer; their shadows still fall: the
  // shadow map tests objects against the main camera's layers. The camera's own mask is put back afterwards, not the
  // layer switched off: the hooks run inside every renderer.render, the late draw's too (the shadow map's render is
  // entered there and returns at once), and switching the layer off there left that draw a camera that saw nothing:
  // every see-through thing, cloaked units, shots, smoke, vanished under the pass.)
  let lateMask = 0;
  shadowHooks.push((on) => { if (on) { lateMask = camera.layers.mask; camera.layers.enable(LATE); } else camera.layers.mask = lateMask; });
  stage.shadowOnly = (g) => { g.visible = false; shadowHooks.push((on) => { g.visible = on; }); };
  stage.setSize = (w, h) => {
    const ratio = solo ? 1 : (T ? T.ratio : 1) * Math.min(1.5, window.devicePixelRatio || 1);
    if (w === size.w && h === size.h && ratio === size.ratio && composer) return;   // (unchanged: nothing to rebuild)
    size.w = w; size.h = h; size.ratio = ratio;
    stage.W = w; stage.H = h;
    if (solo) { camera.aspect = w / h; camera.updateProjectionMatrix(); }
    renderer.setPixelRatio(1);
    renderer.setSize(Math.round(w * size.ratio), Math.round(h * size.ratio), false);
    if (T) build();
  };

  // the hour: a preset name
  stage.setLight = (name) => {
    const P = typeof name === 'string' ? (LIGHTS[name] || LIGHTS.day) : name;
    const L = mixLight(P, P, 0);
    stage.light = L; stage.lightName = name;
    const d = new THREE.Vector3(...L.sunDir).normalize();
    sun.color.copy(L.sun); sun.intensity = L.sunI;
    hemi.color.copy(L.sky); hemi.groundColor.copy(L.ground); hemi.intensity = L.hemiI;
    renderer.toneMappingExposure = L.exposure;
    if (envRT && ![...envCache.values()].includes(envRT)) envRT.dispose();
    envRT = envFor(typeof name === 'string' && LIGHTS[name] ? name : !name ? 'day' : null, L);
    skyTo(L);
    scene.environment = envRT.texture;
    scene.environmentIntensity = L.env;
    // (the lamps, windows and fey lights come on, or go out, over about a second rather than in one frame:
    // stage.easeNight, each frame; the first light of a stage at once)
    if (stage.nightTo == null || solo) night.value = L.night;
    stage.nightTo = L.night;
    stage.sunDir = d;
    if (solo) stage.focus(focusAt);
  };
  // (dt in seconds: the whole way from day to night in about a second)
  stage.easeNight = (dt) => { const t = stage.nightTo; if (t == null || night.value === t) return; const d = t - night.value, m = Math.max(0, dt) * 1.1; night.value = Math.abs(d) <= m ? t : night.value + Math.sign(d) * m; };
  // the environment maps of these hours made now (behind the loading screen), so a change of the hour in play only
  // swaps them
  stage.prepareLights = (names) => {
    for (const n of names) if (typeof n === 'string' && LIGHTS[n] && !envCache.has(n)) envFor(n, mixLight(LIGHTS[n], LIGHTS[n], 0));
    if (stage.light) skyTo(stage.light);
  };
  // the stand-alone stage: a square shadow box of side 2 x shadowBox round the focus, and an orbit camera (az, el in
  // degrees; az 0 looks at a model's front, which faces +z; dist in tiles)
  const focusAt = new THREE.Vector3();
  stage.focus = (p) => {
    focusAt.copy(p);
    const SB = opt.shadowBox || 13, c = sun.shadow.camera;
    Object.assign(c, { left: -SB, right: SB, top: SB, bottom: -SB, near: 1, far: 120 }); c.updateProjectionMatrix();
    sun.target.position.copy(p); sun.position.copy(p).addScaledVector(stage.sunDir || new THREE.Vector3(0, 1, 0), 60);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  };
  stage.look = ({ target = [0, 0, 0], az = 30, el = 25, dist = 10, fov = 30, shadowAt }) => {
    const t = new THREE.Vector3(...target), a = az * Math.PI / 180, e = el * Math.PI / 180;
    camera.fov = fov; camera.aspect = stage.W / stage.H;
    camera.position.set(t.x + Math.sin(a) * Math.cos(e) * dist, t.y + Math.sin(e) * dist, t.z + Math.cos(a) * Math.cos(e) * dist);
    camera.lookAt(t); camera.updateProjectionMatrix();
    stage.focus(shadowAt ? new THREE.Vector3(...shadowAt) : new THREE.Vector3(t.x, 0, t.z));
  };

  // The shadow box: fitted round the ground the camera sees (plus a margin for what stands outside it and throws a
  // shadow in), in the light's own frame. Its size moves in steps and its centre in whole shadow-map texels, so the
  // shadows do not crawl or shimmer while the camera scrolls.
  const lightRot = new THREE.Matrix4(), lightInv = new THREE.Matrix4(), tmp = new THREE.Vector3();
  stage.fitShadow = (quad, yLo, yHi) => {
    const d = stage.sunDir;
    lightRot.lookAt(new THREE.Vector3(0, 0, 0), d.clone().negate(), new THREE.Vector3(0, 1, 0));
    lightInv.copy(lightRot).invert();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    const M = 3.5;
    for (const [px, pz] of quad) for (const y of [yLo - 0.5, yHi + 3.5]) for (const [mx, mz] of [[-M, -M], [M, -M], [M, M], [-M, M]]) {
      tmp.set(px + mx, y, pz + mz).applyMatrix4(lightInv);
      x0 = Math.min(x0, tmp.x); x1 = Math.max(x1, tmp.x); y0 = Math.min(y0, tmp.y); y1 = Math.max(y1, tmp.y); z0 = Math.min(z0, tmp.z); z1 = Math.max(z1, tmp.z);
    }
    // A box whose width and height each move in 8% steps, fitted to the view on each axis on its own: the ground the
    // camera sees is about 1.6 times as wide as it is deep in the light's frame at the default zoom, so the map is too (TIERS
    // shadow [w, h]): a texel covers as much ground either way as a square map of the larger side did, with 5/8 its memory.
    const step = (v) => Math.pow(1.08, Math.ceil(Math.log(Math.max(1, v)) / Math.log(1.08)));
    const sw = step(x1 - x0), sh = step(y1 - y0);
    stage.shadowBox = { w: x1 - x0, h: y1 - y0, sw, sh, tx: sw / sun.shadow.mapSize.x, ty: sh / sun.shadow.mapSize.y };
    const tx = sw / sun.shadow.mapSize.x, ty = sh / sun.shadow.mapSize.y;
    // the receivers' offset along their normals grows with the texel: a fixed 0.03 tile was a texel and a quarter
    // at High's 4096 texels, but a third of one at Low's 1024, where the ground then shadowed itself all over (on snow
    // at night the whole map went the dark blue of the sky's fill with the Bloom's veins standing out)
    sun.shadow.normalBias = Math.max(0.03, 1.25 * Math.max(tx, ty));
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    cx = Math.round(cx / tx) * tx; cy = Math.round(cy / ty) * ty;
    const cam = sun.shadow.camera, far = (z1 - z0) + 40;
    cam.left = -sw / 2; cam.right = sw / 2; cam.bottom = -sh / 2; cam.top = sh / 2;
    cam.near = 1; cam.far = far + 2; cam.updateProjectionMatrix();
    // the light sits beyond the box's near face on the light's axis through the snapped centre
    const c = new THREE.Vector3(cx, cy, z1 + 20).applyMatrix4(lightRot);
    const t = new THREE.Vector3(cx, cy, z0).applyMatrix4(lightRot);
    sun.position.copy(c); sun.target.position.copy(t);
    sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  };

  // [temporal pass] after the scene pass: fog, then occlusion, as without the pass, through the post chain's two
  // buffers (free until the chain runs; not the late target, whose depth attachment is the depth both read), then
  // the pass itself and the see-through things (makeTAA)
  const taaVP = new THREE.Matrix4();
  const drawTemporal = () => {
    fogPass.uniforms.tColor.value = sceneRT.texture; fogPass.render(renderer, composer.readBuffer);
    let src = composer.readBuffer.texture;
    if (ao && T.ao && aoEnabled) { ao.blendMaterial.uniforms.tScene.value = composer.readBuffer.texture; ao.render(renderer, composer.writeBuffer, composer.readBuffer); src = composer.writeBuffer.texture; }
    taa.unjitter();
    // (this frame's steady view and projection: the next frame's history is reprojected through it)
    taaVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    taa.resolve(src, taaVP);
  };
  stage.render = (hazeOn = true) => {
    renderer.info.reset();
    camera.updateMatrixWorld();
    const u = fogPass.uniforms, L = stage.light;
    u.projInv.value.copy(camera.projectionMatrixInverse); u.viewInv.value.copy(camera.matrixWorld);
    u.camPos.value.copy(camera.position); u.hazeCol.value.copy(L.haze); u.hazeK.value = hazeOn ? L.hazeK : 0;
    if (dome) dome.position.copy(camera.position);
    // The sun throws shadows only while the shadow pass runs at all: actors.js turns the pass off on Low (its QUALITY
    // shadows). A sun still marked as casting kept every material's shadow lookup into a map never drawn, and the
    // whole picture lay in shadow (by night the snow maps went the dark blue of the sky's fill). Changing it makes
    // three.js build the lit materials again without the lookup.
    if (sun.castShadow !== renderer.shadowMap.enabled) sun.castShadow = renderer.shadowMap.enabled;
    renderer.shadowMap.needsUpdate = true;
    if (taa) { taa.markLate(); taa.jitter(); u.projInv.value.copy(camera.projectionMatrixInverse); }
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);
    if (taa) drawTemporal();
    const main = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    composer.render();
    stage.stats = main;
  };
  stage.dispose = () => {
    if (taaObj) taaObj.dispose();
    dropChain();
    if (envRT && ![...envCache.values()].includes(envRT)) envRT.dispose();
    for (const rt of envCache.values()) rt.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
  if (solo) { stage.setTier(opt.tier || 'high'); stage.setSize(opt.w || 1280, opt.h || 720); stage.setLight(opt.light || 'day'); if (opt.ao === 0) stage.ao.enabled = false; }
  return stage;
}
