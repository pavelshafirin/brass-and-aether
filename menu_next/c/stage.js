// The muster's stage: renderer, dawn sky, sun and shadows, ground-hugging height fog, occlusion, bloom, depth of field
// and the final grade. Built on the look demo's stage (view3d_demo/stage.js) and its idea of light presets, but with
// what a close, eye-level dawn scene needs on top: a fog that pools in low ground (the valley's mist), haze that
// brightens toward the sun, a sky with a sunrise band and cloud, depth of field so the troops stand out from the
// camp behind them, and three quality tiers.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// One sun for both camps: it is the same morning. It rises in the east-south-east over the Court's forest, so it
// lights the Concord's camp on the west ridge from the side, low and warm through its smoke, and the Court's camp
// lies in the long shadow of its own trees with shafts of light coming through. Only the air differs, and that is
// what the presets set.
export const SUN_DIR = new THREE.Vector3(0.97, 0.17, 0.17).normalize();

// Light presets: sRGB hex colours. fog = the colour of the air, fogD = its density near the ground, fogH = how fast it
// thins with height (per tile), haze = density far off at any height; night (0..1) drives lamps and windows.
export const DAWN = {
  concord: { sun: 0xffb27a, sunI: 3.4, sky: 0x9aa0c0, ground: 0x4a3c34, hemiI: 0.62,
    zenith: 0x3c4c72, horizon: 0xf2b07a, low: 0x5a4a44, cloud: 0x9a7f84, cloudLit: 0xffc08a,
    fog: 0xb59a88, fogD: 0.009, fogH: 0.22, haze: 0.0035, scatter: 1.6, exposure: 1.18, env: 0.8, night: 0.55,
    grade: [1.04, 0.99, 0.92], lift: [0.012, 0.006, 0.0], sat: 1.02 },
  court: { sun: 0xffd9a8, sunI: 1.9, sky: 0x93aec4, ground: 0x34403a, hemiI: 0.95,
    zenith: 0x355a7e, horizon: 0xd8d6c4, low: 0x48565a, cloud: 0x8296a8, cloudLit: 0xf4dcc0,
    fog: 0x93a8b0, fogD: 0.0085, fogH: 0.2, haze: 0.003, scatter: 0.9, exposure: 1.22, env: 0.85, night: 0.7,
    grade: [0.95, 1.0, 1.04], lift: [0.0, 0.006, 0.012], sat: 0.95 },
};
const COLS = ['sun', 'sky', 'ground', 'zenith', 'horizon', 'low', 'cloud', 'cloudLit', 'fog'];
const NUMS = ['sunI', 'hemiI', 'fogD', 'fogH', 'haze', 'scatter', 'exposure', 'env', 'night', 'sat'];
const VECS = ['grade', 'lift'];
export function mixDawn(a, b, k) {
  const o = {};
  for (const c of COLS) o[c] = new THREE.Color(a[c]).lerp(new THREE.Color(b[c]), k);
  for (const n of NUMS) o[n] = a[n] + (b[n] - a[n]) * k;
  for (const v of VECS) o[v] = a[v].map((x, i) => x + (b[v][i] - x) * k);
  return o;
}

// ---- the fog, for every built-in material at once. three's own fog is a function of view depth only; this one also
// thins with height (an exponential layer integrated along the view ray, so mist lies in the valley and between the
// tents and the far ridge still shows above it) and is brighter toward the sun. The three numbers ride on the
// uniforms three already keeps up to date for THREE.Fog: near = density at y = 0, far = falloff with height, and the
// far haze and the brightening toward the sun come in as fogExtra (see makeStage).
function installFog() {
  const s = SUN_DIR;
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogWorld;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying vec3 vFogWorld; uniform float fogNear; uniform float fogFar; uniform vec2 fogExtra;\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    vec3 fRay = vFogWorld - cameraPosition; float fDist = length(fRay);
    float fB = fogFar, fRy = fRay.y * fB;
    float fLayer = fogNear * exp(-cameraPosition.y * fB) * fDist * (abs(fRy) > 1e-3 ? (1.0 - exp(-fRy)) / fRy : 1.0 - fRy * 0.5);
    float fAmt = 1.0 - exp(-(fLayer + fDist * fogExtra.x));
    float fSun = max(dot(fRay / max(fDist, 1e-4), vec3(${s.x.toFixed(4)}, ${s.y.toFixed(4)}, ${s.z.toFixed(4)})), 0.0);
    vec3 fCol = fogColor * (1.0 + fogExtra.y * (pow(fSun, 10.0) * 0.9 + pow(fSun, 3.0) * 0.25) * vec3(1.15, 1.0, 0.8));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fCol, fAmt);
  #endif`;
}

// hides sprites and other see-through things (userData.noAO) from the occlusion pass, as the demo's stage does
class AOPass extends GTAOPass {
  _overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if ((o.isPoints || o.isLine || o.isSprite || o.userData.noAO) && o.visible) { o.visible = false; cache.push(o); }
    });
  }
}

const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// the dawn sky: zenith to a warm horizon band, brightest round the sun; a deck of thin cloud lit from below on the
// sun's side; under the horizon the colour of the far ground in haze
const SKY_FS = `varying vec3 vDir; uniform vec3 zenith, horizon, low, sunCol, sunDir, cloud, cloudLit; uniform float sunI, t;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ v += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
void main(){ vec3 d = normalize(vDir); float h = d.y;
  float s = max(dot(d, sunDir), 0.0);
  vec3 hz = mix(horizon, horizon * vec3(1.15, 0.95, 0.85), pow(s, 2.0));
  vec3 c = h > 0.0 ? mix(hz, zenith, pow(clamp(h * 1.6, 0.0, 1.0), 0.5)) : mix(hz, low, pow(clamp(-h * 6.0, 0.0, 1.0), 0.5));
  c += sunCol * (pow(s, 1400.0) * 40.0 + pow(s, 60.0) * 0.5 + pow(s, 8.0) * 0.22) * sunI * 0.35;
  if (h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.6 + vec2(t * 0.004, 0.0);
    float n = fbm(uv * vec2(1.0, 2.6)), m = smoothstep(0.48, 0.78, n) * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(0.35, 0.8, h));
    vec3 cc = mix(cloud, cloudLit, pow(s, 3.0) * 0.9 + 0.1) * (0.85 + 0.3 * n);
    c = mix(c, cc, m * 0.75);
  }
  gl_FragColor = vec4(c, 1.0); }`;

// The finishing pass, in linear light before tone mapping: depth of field (a disc of 20 taps whose size follows each
// pixel's distance from the focus, read from the occlusion pass's depth), the colour grade, a vignette and a little
// film grain so dark gradients do not band.
const FINISH = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, useDepth: { value: 0 }, cNear: { value: 0.1 }, cFar: { value: 600 },
    focus: { value: 8 }, fRange: { value: 4 }, maxBlur: { value: 7 }, nearBlur: { value: 0.5 }, res: { value: new THREE.Vector2(1, 1) },
    grade: { value: new THREE.Vector3(1, 1, 1) }, lift: { value: new THREE.Vector3() }, sat: { value: 1 }, vig: { value: 0.55 }, t: { value: 0 }, veil: { value: 0 }, veilCol: { value: new THREE.Color(0) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse, tDepth; uniform float useDepth, cNear, cFar, focus, fRange, maxBlur, nearBlur, sat, vig, t, veil;
    uniform vec2 res; uniform vec3 grade, lift, veilCol;
    float lin(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * cNear * cFar / (cFar + cNear - z * (cFar - cNear)); }
    float coc(float d){ float k = (d - focus) / fRange; return k > 0.0 ? clamp(k * 0.35, 0.0, 1.0) : clamp(-k * nearBlur, 0.0, 1.0); }
    void main(){
      vec4 col = texture2D(tDiffuse, vUv);
      if (useDepth > 0.5) {
        float c0 = coc(lin(vUv));
        if (c0 > 0.02) {
          vec3 acc = col.rgb; float wsum = 1.0;
          for (int i = 1; i < 20; i++) {
            float r = sqrt(float(i) / 20.0), a = float(i) * 2.39996;
            vec2 o = vec2(cos(a), sin(a)) * r * c0 * maxBlur / res;
            float cs = coc(lin(vUv + o));
            float w = smoothstep(0.0, 0.2, cs * maxBlur - r * c0 * maxBlur + 0.5);
            acc += texture2D(tDiffuse, vUv + o).rgb * w; wsum += w;
          }
          col.rgb = acc / wsum;
        }
      }
      vec3 c = col.rgb * grade + lift;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, sat), 0.0);
      vec2 q = vUv - 0.5; q.x *= res.x / res.y;
      c *= mix(1.0, smoothstep(1.15, 0.2, length(q)), vig);
      float g = fract(sin(dot(vUv * res + t * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c += c * g * 0.035;
      c = mix(c, veilCol, veil);
      gl_FragColor = vec4(c, col.a);
    }`,
};

// Quality tiers. High: what a GTX 1070/1080 class card runs at 60 fps with room to spare; medium drops the occlusion
// (and with it depth of field, which reads its depth) and halves the shadow map; low also drops bloom, multisampling
// and a quarter of the pixels.
export const TIERS = {
  high: { shadow: 4096, ao: true, bloom: true, dof: true, msaa: 4, ratio: 1, grass: 1 },
  medium: { shadow: 2048, ao: false, bloom: true, dof: false, msaa: 4, ratio: 1, grass: 0.55 },
  low: { shadow: 1024, ao: false, bloom: false, dof: false, msaa: 0, ratio: 0.75, grass: 0.25 },
};

export function makeStage(canvas, opt = {}) {
  installFog();
  const Q = TIERS[opt.tier] || TIERS.high;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: !!opt.capture, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 700);

  // fogExtra (x: far haze, y: brightening toward the sun) is not three's own: it is added to the uniforms of every
  // built-in shader, which each material copies when it compiles. Its value is a plain object, not a Vector2, and the
  // copy keeps plain objects by reference, so this one object reaches every material.
  const fogExtra = { x: 0.006, y: 1 };
  for (const id of Object.keys(THREE.ShaderLib)) { const u = THREE.ShaderLib[id].uniforms; if (u && u.fogColor) u.fogExtra = { value: fogExtra }; }
  THREE.UniformsLib.fog.fogExtra = { value: fogExtra };
  scene.fog = new THREE.Fog(0xffffff, 0.05, 0.2);

  const skyU = { zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, low: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, cloudLit: { value: new THREE.Color() },
    sunCol: { value: new THREE.Color() }, sunDir: { value: SUN_DIR.clone() }, sunI: { value: 1 }, t: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), skyMat);
  dome.userData.noAO = true; dome.renderOrder = -10; dome.frustumCulled = false;
  scene.add(dome);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, envT = -1;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2;
  scene.add(sun, sun.target);

  const rt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: Q.msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let ao = null;
  if (Q.ao) {
    ao = new AOPass(scene, camera, 16, 16, undefined,
      { radius: 0.5, distanceExponent: 1.2, thickness: 1.0, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false },
      { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1, rings: 2, samples: 12 });
    ao.blendIntensity = 0.85;
    composer.addPass(ao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(16, 16), 0.42, 0.6, 1.0);
  bloom.enabled = Q.bloom;
  composer.addPass(bloom);
  const finish = new ShaderPass(FINISH);
  if (ao && Q.dof) { finish.uniforms.tDepth.value = ao.depthTexture; finish.uniforms.useDepth.value = 1; }
  composer.addPass(finish);
  composer.addPass(new OutputPass());

  const stage = { THREE, scene, camera, renderer, composer, sun, hemi, ao, bloom, finish, dome, tier: Q, light: null };

  stage.setSize = (w, h) => {
    const r = Q.ratio;
    stage.W = w; stage.H = h;
    renderer.setSize(Math.round(w * r), Math.round(h * r), false);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    composer.setSize(Math.round(w * r), Math.round(h * r));
    finish.uniforms.res.value.set(Math.round(w * r), Math.round(h * r));
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };

  // set the air: a preset from DAWN, or a blend of two from mixDawn()
  stage.setLight = (L) => {
    if (typeof L.sun === 'number') L = mixDawn(L, L, 0);
    stage.light = L;
    sun.color.copy(L.sun); sun.intensity = L.sunI;
    hemi.color.copy(L.sky); hemi.groundColor.copy(L.ground); hemi.intensity = L.hemiI;
    for (const k of ['zenith', 'horizon', 'low', 'cloud', 'cloudLit']) skyU[k].value.copy(L[k]);
    skyU.sunCol.value.copy(L.sun); skyU.sunI.value = L.sunI;
    scene.fog.color.copy(L.fog); scene.fog.near = L.fogD; scene.fog.far = L.fogH;
    fogExtra.x = L.haze; fogExtra.y = L.scatter;
    renderer.toneMappingExposure = L.exposure;
    scene.environmentIntensity = L.env;
    finish.uniforms.grade.value.set(...L.grade); finish.uniforms.lift.value.set(...L.lift); finish.uniforms.sat.value = L.sat;
    // the sky is baked into the reflection map only now and then: it costs a few milliseconds, and a blend between
    // the two camps' air changes it a little every frame
    const now = performance.now();
    if (!envRT || now - envT > 400 || L.final) { envT = now; const old = envRT; envRT = pmrem.fromScene(envScene, 0.02); scene.environment = envRT.texture; if (old) old.dispose(); }
  };
  // keep the shadow box on what the camera looks at, sized to the shot
  const fwd = new THREE.Vector3();
  stage.place = (pos, target, fov, focus) => {
    camera.position.copy(pos); camera.fov = fov; camera.lookAt(target); camera.updateProjectionMatrix();
    dome.position.copy(pos);
    camera.getWorldDirection(fwd);
    const dist = pos.distanceTo(target), box = THREE.MathUtils.clamp(dist * 0.75, 7, 26);
    const c = pos.clone().addScaledVector(fwd, Math.min(dist, box * 1.1) * 0.9); c.y = target.y;
    const sc = sun.shadow.camera;
    if (sc.right !== box) { sc.left = -box; sc.right = box; sc.top = box; sc.bottom = -box; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix(); }
    // snap the shadow camera to whole texels so shadows do not shimmer as the camera glides
    const texel = box * 2 / Q.shadow;
    c.x = Math.round(c.x / texel) * texel; c.z = Math.round(c.z / texel) * texel;
    sun.target.position.copy(c); sun.position.copy(c).addScaledVector(SUN_DIR, 90); sun.target.updateMatrixWorld();
    const fu = finish.uniforms; fu.focus.value = focus || dist; fu.fRange.value = Math.max(2.5, (focus || dist) * 0.45);
    fu.cNear.value = camera.near; fu.cFar.value = camera.far;
  };
  stage.render = (t) => { skyU.t.value = t; finish.uniforms.t.value = t % 10; composer.render(); };
  stage.veil = (k, col) => { finish.uniforms.veil.value = k; if (col !== undefined) finish.uniforms.veilCol.value.set(col); };
  return stage;
}
