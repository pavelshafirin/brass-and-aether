// The 3D view's stage: renderer, sky (baked into the environment map, so metal and water reflect the sky that lights
// them), sun or moon with soft shadows fitted to the ground the camera sees, the hour's light (day, dusk, night),
// the post-processing chain and the three quality tiers.
//
// The frame: the scene is drawn into sceneRT (colour and depth, multisampled), then the fog of war pass reads both,
// works out where on the map every pixel is and grades it by what the player sees there (so terrain, props, units
// and effects are fogged alike and nothing has to know about the fog), then ambient occlusion (High: from the same
// depth, no second geometry pass), bloom, and the output pass (ACES tone mapping, sRGB).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// The hours. sunDir points from the ground to the sun (or moon); colours are sRGB hex. The light comes from the
// west and a little from the south (behind the camera's left shoulder), as in the 2D views: faces turned to the
// camera are lit, shadows fall to the east.
export const LIGHTS = {
  day: { sunDir: [-0.55, 0.74, 0.40], sun: 0xfff0d8, sunI: 3.2, sky: 0xb6cff2, ground: 0x6a6450, hemiI: 0.95,
    zenith: 0x3a74c4, horizon: 0xd6e4ee, low: 0x7a7562, exposure: 1.0, haze: 0xc3d5e2, hazeK: 0.18, env: 1.0, night: 0 },
  dusk: { sunDir: [-0.80, 0.46, 0.40], sun: 0xffb27a, sunI: 3.3, sky: 0x8a92c8, ground: 0x4e4250, hemiI: 1.0,
    zenith: 0x27326e, horizon: 0xf4a873, low: 0x4a4050, exposure: 1.3, haze: 0x8b7890, hazeK: 0.22, env: 0.9, night: 0.55 },
  // moonlight: dim and blue, but bright enough to read the ground and the units by; lamps and fey lights carry it
  night: { sunDir: [-0.45, 0.80, 0.38], sun: 0xa4bcff, sunI: 1.7, sky: 0x4a5f90, ground: 0x242a36, hemiI: 1.0,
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

// What each tier turns on (view3d/DESIGN.md, performance targets)
export const TIERS = {
  high: { shadow: [4096, 2560], soft: true, ao: true, bloom: true, msaa: 4, ratio: 1, grass: 1, props: 1, lod: 0 },
  medium: { shadow: [2048, 1280], soft: true, ao: false, bloom: true, msaa: 2, ratio: 1, grass: 0.5, props: 0.7, lod: 1 },
  low: { shadow: 1024, soft: false, ao: false, bloom: false, msaa: 0, ratio: 0.75, grass: 0, props: 0.35, lod: 2 },
};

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
const FOG_FS = `
uniform sampler2D tColor, tDepth, tFog;
uniform mat4 projInv, viewInv;
uniform vec2 mapSize;
uniform float unseenK, hazeK, fogOn;
uniform vec3 hazeCol, camPos;
varying vec2 vUv;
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
  float d = texture2D(tDepth, vUv).x;
  if (d >= 1.0) { gl_FragColor = c; return; }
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
  float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 explored = mix(vec3(lum), c.rgb, 0.4) * vec3(0.40, 0.42, 0.48);
  vec3 unseen = mix(vec3(lum), c.rgb, 0.15) * vec3(0.06, 0.065, 0.085) * unseenK;
  vec3 col = mix(mix(unseen, explored, exp), c.rgb, vis);
  // a little air between the camera and the far ground (the top of the screen), in the hour's colour
  float dist = length(wp - camPos);
  col = mix(col, hazeCol * (0.25 + 0.75 * exp), clamp((dist - 40.0) / 140.0, 0.0, 1.0) * hazeK);
  col = mix(col, hazeCol * (0.35 + 0.65 * exp), smoothstep(0.5, 16.0, outside));
  gl_FragColor = vec4(col, c.a);
}`;
class FogPass extends Pass {
  dispose() { this.material.dispose(); this.fsQuad.dispose(); }
  constructor() {
    super();
    this.uniforms = {
      tColor: { value: null }, tDepth: { value: null }, tFog: { value: null },
      projInv: { value: new THREE.Matrix4() }, viewInv: { value: new THREE.Matrix4() },
      mapSize: { value: new THREE.Vector2(1, 1) }, unseenK: { value: 1 }, hazeK: { value: 0.2 }, fogOn: { value: 0 },
      hazeCol: { value: new THREE.Color() }, camPos: { value: new THREE.Vector3() },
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

// makeStage(canvas, camera): the game's stage (index.js sizes it, sets the tier, fits the shadow box to the view).
// makeStage(canvas, { w, h, shadowBox, ao, light, tier }): a stand-alone stage for the model viewer and the stress
// test, with its own camera, a sky dome, no fog of war, look() to aim and a fixed shadow box round the focus.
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

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
  scene.add(hemi, sun, sun.target);
  // (the viewer's camera sees the horizon: a sky dome, the same sky as the environment map)
  const dome = solo ? new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat) : null;
  if (dome) { dome.userData.noAO = true; dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome); }

  // ---- the frame's targets and passes (made by setTier)
  let sceneRT = null, composer = null, fogPass = null, ao = null, bloom = null, tier = null, T = null;
  const size = { w: 1, h: 1, ratio: 1 };
  function build() {
    // (every pass of the old chain goes with it: their materials and full-screen quads too, not only the targets; and
    // the renderer is moved off the old frame target first, so code that saves and restores the renderer's target
    // cannot bind the disposed one again, which would rebuild it unseen and keep it)
    renderer.setRenderTarget(null);
    if (composer) { for (const p of composer.passes) if (p.dispose) p.dispose(); composer.dispose(); sceneRT.dispose(); sceneRT.depthTexture.dispose(); }
    const w = Math.max(1, Math.round(size.w * size.ratio)), h = Math.max(1, Math.round(size.h * size.ratio));
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: T.msaa, depthTexture: dt });
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
    composer.setPixelRatio(1); composer.setSize(w, h);
    fogPass = new FogPass();
    fogPass.uniforms.tColor.value = sceneRT.texture; fogPass.uniforms.tDepth.value = dt;
    if (fogTex) fogPass.uniforms.tFog.value = fogTex;
    fogPass.uniforms.mapSize.value.copy(mapSize); fogPass.uniforms.unseenK.value = unseenK;
    fogPass.uniforms.fogOn.value = fogTex ? 1 : 0;
    composer.addPass(fogPass);
    ao = null; bloom = null;
    if (T.ao) {
      ao = new AOPass(scene, camera, w, h, { depthTexture: dt },
        { radius: 0.5, distanceExponent: 1.4, thickness: 1.0, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false },
        { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
      ao.blendIntensity = 0.85;
      ao.enabled = aoEnabled;
      composer.addPass(ao);
    }
    if (T.bloom) { composer.addPass(new CleanPass()); bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.5, 1.05); composer.addPass(bloom); }
    composer.addPass(new OutputPass());
  }
  let fogTex = null, unseenK = 1, aoEnabled = true;
  const mapSize = new THREE.Vector2(1, 1);

  const stage = { THREE, scene, camera, renderer, sun, hemi, night, time, dome, light: null, tierName: null, shadowHooks, get T() { return T; },
    get composer() { return composer; }, get bloom() { return bloom; },
    // (the occlusion pass, or a stand-in on tiers without one, so `stage.ao.enabled = false` always works)
    get ao() { return ao || { set enabled(v) { aoEnabled = v; }, get enabled() { return aoEnabled; } }; } };
  stage.setFog = (tex, w, h, blind) => {
    fogTex = tex; mapSize.set(w, h); unseenK = blind ? 0 : 1;
    if (fogPass) { fogPass.uniforms.fogOn.value = tex ? 1 : 0; fogPass.uniforms.tFog.value = tex; fogPass.uniforms.mapSize.value.set(w, h); fogPass.uniforms.unseenK.value = unseenK; }
  };
  stage.setTier = (name) => {
    if (!TIERS[name]) name = 'medium';
    if (name === stage.tierName) return;
    stage.tierName = name; T = TIERS[name];
    renderer.shadowMap.type = T.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    sun.shadow.mapSize.set(...[].concat(T.shadow, T.shadow).slice(0, 2));
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    renderer.shadowMap.needsUpdate = true;
    build();
    for (const f of stage.onTier) f(name, T);
  };
  stage.onTier = [];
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
    skyU.zenith.value.copy(L.zenith); skyU.horizon.value.copy(L.horizon); skyU.low.value.copy(L.low);
    skyU.sunCol.value.copy(L.sun); skyU.sunDir.value.copy(d); skyU.sunI.value = L.sunI;
    renderer.toneMappingExposure = L.exposure;
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.02);
    scene.environment = envRT.texture;
    scene.environmentIntensity = L.env;
    night.value = L.night;
    stage.sunDir = d;
    if (solo) stage.focus(focusAt);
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
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);
    const main = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    composer.render();
    stage.stats = main;
  };
  stage.dispose = () => {
    if (composer) { for (const p of composer.passes) if (p.dispose) p.dispose(); composer.dispose(); sceneRT.dispose(); sceneRT.depthTexture.dispose(); }
    if (envRT) envRT.dispose();
    pmrem.dispose();
    renderer.dispose();
  };
  if (solo) { stage.setTier(opt.tier || 'high'); stage.setSize(opt.w || 1280, opt.h || 720); stage.setLight(opt.light || 'day'); if (opt.ao === 0) stage.ao.enabled = false; }
  return stage;
}
