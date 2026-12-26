// The demo's stage: renderer, sky, sun with shadows, ambient occlusion, bloom and tone mapping. One world unit is one
// map tile, y is up. Everything here is shared by the single-model viewer (view.html) and the demo scene (scene.html),
// so a model looks the same in both.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Light presets. sunDir points from the ground to the sun. Colours are sRGB hex.
export const LIGHTS = {
  day: { sunDir: [-0.55, 0.74, 0.40], sun: 0xfff0d8, sunI: 3.3, sky: 0xb6cff2, ground: 0x6a6450, hemiI: 0.95,
    zenith: 0x3a74c4, horizon: 0xd6e4ee, low: 0x7a7562, exposure: 1.0, fog: 0xc3d5e2, env: 1.1, night: 0 },
  dusk: { sunDir: [-0.84, 0.30, 0.44], sun: 0xffa96e, sunI: 2.9, sky: 0x7f88c8, ground: 0x41384a, hemiI: 0.85,
    zenith: 0x27326e, horizon: 0xf4a873, low: 0x4a4050, exposure: 1.28, fog: 0x8b7890, env: 0.95, night: 0.8 },
};
const KEYS_C = ['sun', 'sky', 'ground', 'zenith', 'horizon', 'low', 'fog'];
const KEYS_N = ['sunI', 'hemiI', 'exposure', 'env', 'night'];
// a blend of two presets (k = 0: a, k = 1: b), for a sunset during the video
export function mixLight(a, b, k) {
  const o = { sunDir: a.sunDir.map((v, i) => v + (b.sunDir[i] - v) * k) };
  for (const n of KEYS_N) o[n] = a[n] + (b[n] - a[n]) * k;
  for (const c of KEYS_C) o[c] = new THREE.Color(a[c]).lerp(new THREE.Color(b[c]), k);
  return o;
}

// hides sprites and other see-through things (userData.noAO) from the occlusion pass, which would shade round them
class AOPass extends GTAOPass {
  _overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if ((o.isPoints || o.isLine || o.isLine2 || o.isSprite || o.userData.noAO) && o.visible) { o.visible = false; cache.push(o); }
    });
  }
}

const SKY_VS = `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FS = `varying vec3 vDir; uniform vec3 zenith, horizon, low, sunCol, sunDir; uniform float sunI;
void main(){ vec3 d = normalize(vDir); float h = d.y;
  vec3 c = h > 0.0 ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, low, pow(clamp(-h * 4.0, 0.0, 1.0), 0.6));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  c += sunCol * (pow(s, 900.0) * 30.0 + pow(s, 40.0) * 0.55 + pow(s, 6.0) * 0.18) * sunI * 0.3;
  gl_FragColor = vec4(c, 1.0); }`;

export function makeStage(canvas, opt = {}) {
  const W = opt.w || 1280, H = opt.h || 720;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 600);

  // the sky: one dome in the scene (what the camera sees) and a copy in a tiny scene that is baked into the
  // environment map, so metal reflects the same sky and sun that light it
  const skyU = { zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, low: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunI: { value: 1 } };
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat);
  dome.userData.noAO = true; dome.renderOrder = -10; dome.frustumCulled = false;
  scene.add(dome);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  const SB = opt.shadowBox || 13;
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -SB, right: SB, top: SB, bottom: -SB, near: 1, far: 120 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xffffff, opt.fogNear || 45, opt.fogFar || 190);

  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(1);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new AOPass(scene, camera, W, H, undefined,
    { radius: opt.aoRadius || 0.55, distanceExponent: 1.2, thickness: 1.2, scale: 1.25, samples: 16, distanceFallOff: 1, screenSpaceRadius: false },
    { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
  ao.blendIntensity = opt.ao === undefined ? 1 : opt.ao;
  composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.32, 0.55, 1.0);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const stage = { THREE, scene, camera, renderer, composer, sun, hemi, ao, bloom, dome, light: null, W, H };
  const center = new THREE.Vector3();

  // set the lighting: a preset name or an object from mixLight()
  stage.setLight = (L) => {
    if (typeof L === 'string') L = LIGHTS[L];
    L = mixLight(L, L, 0);
    stage.light = L;
    const d = new THREE.Vector3(...L.sunDir).normalize();
    sun.color.copy(L.sun); sun.intensity = L.sunI;
    hemi.color.copy(L.sky); hemi.groundColor.copy(L.ground); hemi.intensity = L.hemiI;
    skyU.zenith.value.copy(L.zenith); skyU.horizon.value.copy(L.horizon); skyU.low.value.copy(L.low);
    skyU.sunCol.value.copy(L.sun); skyU.sunDir.value.copy(d); skyU.sunI.value = L.sunI;
    scene.fog.color.copy(L.fog);
    renderer.toneMappingExposure = L.exposure;
    // the sky is baked into the reflection map only when the light has changed
    const key = JSON.stringify([L.sunDir, L.sunI, L.sun.getHex(), L.zenith.getHex(), L.horizon.getHex(), L.low.getHex()]);
    if (key !== stage.envKey) {
      stage.envKey = key;
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene, 0.02);
      scene.environment = envRT.texture;
    }
    scene.environmentIntensity = L.env;
    stage.sunDir = d;
    stage.focus(center);
  };
  // keep the shadow box centred on what the camera looks at
  stage.focus = (p) => {
    center.copy(p);
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(stage.sunDir || new THREE.Vector3(0, 1, 0), 60);
    sun.target.updateMatrixWorld();
  };
  // orbit camera: az and el in degrees (az 0 looks at the model's front, which faces +z), dist in tiles
  stage.look = ({ target = [0, 0, 0], az = 30, el = 25, dist = 10, fov = 30, shadowAt }) => {
    const t = new THREE.Vector3(...target), a = az * Math.PI / 180, e = el * Math.PI / 180;
    camera.fov = fov; camera.aspect = stage.W / stage.H;
    camera.position.set(t.x + Math.sin(a) * Math.cos(e) * dist, t.y + Math.sin(e) * dist, t.z + Math.cos(a) * Math.cos(e) * dist);
    camera.lookAt(t); camera.updateProjectionMatrix();
    dome.position.copy(camera.position);
    stage.focus(shadowAt ? new THREE.Vector3(...shadowAt) : new THREE.Vector3(t.x, 0, t.z));
  };
  stage.setSize = (w, h) => {
    stage.W = w; stage.H = h;
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  stage.render = () => { dome.position.copy(camera.position); composer.render(); };
  stage.setLight(opt.light || 'day');
  return stage;
}
