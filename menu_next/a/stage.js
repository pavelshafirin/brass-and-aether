// The menu's stage: renderer, the dusk sky (sun going down in the west behind the Concord's ridge, the moon coming up
// in the east over the Court's forest, stars, a few lit clouds), sun, moon and sky light, height fog that pools in the
// valley and takes the colour of the sky behind it, and the post-processing. Derived from view3d_demo/stage.js (same
// tone mapping, shadows and bloom, so the models look as they do there), with what a whole landscape needs added.
//
// Quality: 'high' renders through a multisampled HDR target with bloom; 'low' renders straight to the canvas with no
// post-processing, smaller shadows and a lower pixel ratio.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeSmooth } from './smooth.js';

// ---- the fog, replaced in three's own shader chunks so every material gets it. Distance haze plus a layer that is
// densest low down (mist in the river valley, thinning up the slopes), coloured like the sky's horizon in the
// direction you look (warm toward the sunset, blue toward the moon) so far hills melt into the sky behind them.
// The uniforms live in FOG_U and are handed to each material by patchFog().
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogDepth; varying vec3 vFogW;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\nvFogDepth = - mvPosition.z; vFogW = cameraPosition + transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogW;
uniform vec3 uFogW, uFogE, uFogSun, uFogSunDir, uRimDir; uniform vec4 uFogP, uRim;
#ifdef FOG_EXP2
uniform float fogDensity;
#else
uniform float fogNear; uniform float fogFar;
#endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
#if defined(STANDARD) && !defined(USE_ALPHATEST)
// moonlight on the rims: at night the edges of roofs, walls and crowns that face the moon catch a thin cold light, so
// the town's and the wood's shapes read against the dark without lifting the whole night (uRim: colour, strength)
if (uRim.w > 0.0) { vec3 rv = normalize(vViewPosition), rmd = normalize((viewMatrix * vec4(uRimDir, 0.0)).xyz);
  float rf = pow(1.0 - clamp(dot(normal, rv), 0.0, 1.0), 4.0);
  // (faded where it changes faster than a pixel can hold: fine relief and far edges would only sparkle; not on the
  // cut-out leaves either, whose cards face every way. The kit's cut-outs cut without alphaTest and so take it: on the
  // great Court landmarks it outlined every mass of the Heart Grove's crown and its banners in pale blue-white, a
  // floodlit look at night, and they take it only as far as MENU_RIM_K says (greatlight.js))
  rf *= 1.0 - smoothstep(0.15, 0.5, fwidth(rf));
  #ifdef MENU_RIM_K
  rf *= MENU_RIM_K;
  #endif
  gl_FragColor.rgb += uRim.rgb * uRim.w * rf * clamp(dot(normal, rmd) + 0.25, 0.0, 1.0) * (0.25 + diffuseColor.rgb); }
#endif
{ vec3 fr = vFogW - cameraPosition; float fl = length(fr); vec3 fd = fr / max(fl, 1e-4);
  float hb = uFogP.z, dy = fr.y;
  float h0 = exp(-hb * (cameraPosition.y - uFogP.w));
  float k = abs(dy * hb) > 0.001 ? (1.0 - exp(-hb * dy)) / (hb * dy) : 1.0;
  float tau = uFogP.x * fl + uFogP.y * fl * min(h0 * k, 4.0);
  float ff = 1.0 - exp(-tau);
  vec2 hz = normalize(fd.xz + 1e-5), sz = normalize(uFogSunDir.xz + 1e-5);
  float w = dot(hz, sz) * 0.5 + 0.5;
  vec3 fc = mix(uFogE, uFogW, w * w) + uFogSun * pow(max(dot(fd, uFogSunDir), 0.0), 6.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff);
  // (not over a light added on: there the mist would light the whole card or point square, not its glow)
  #ifndef MENU_ADDITIVE
  menuMist(fl);
  #endif
  }
#endif`;
// ---- light through the canopy. In the Court's wood the sun (or the moon) reaches the ground in flecks: what a point
// sees of the light is decided where its ray toward the light crosses the leaves, a few tiles over its head. A map of
// the wood's crowns (main.js paints it from where the trees stand: R how closed the canopy is, G the ground's height)
// says how much leaf is up there; a tiling leaf pattern opens holes in it, so the floor, the stones and the people in
// a glade are lit in moving patches and the shade between them is the trees' own. Only the light that casts shadows
// is touched, so the sky's fill keeps the shade readable. uDap: x strength (0: off, the default for anything not
// given the fog's uniforms), y the canopy's height over the ground, z time, w the leaf pattern's scale.
THREE.ShaderChunk.fog_pars_fragment += `
#ifdef USE_FOG
uniform sampler2D uCanopy, uLeaves; uniform vec4 uCanopyR, uDap;
float menuDapple() {
  if (uDap.x <= 0.0) return 1.0;
  vec4 c0 = texture2D(uCanopy, (vFogW.xz - uCanopyR.xy) * uCanopyR.zw);
  float gy = c0.g * 40.0 - 4.0, up = vFogW.y - gy;
  vec3 L = normalize(uFogSunDir); L.y = max(L.y, 0.12);
  // (where the ray meets the leaves, and how thick they are there; things well up in the crowns are left alone)
  vec2 p = vFogW.xz + L.xz / L.y * max(uDap.y - up, 0.0);
  float cover = texture2D(uCanopy, (p - uCanopyR.xy) * uCanopyR.zw).r;
  vec2 sw = vec2(sin(uDap.z * 0.7 + p.y * 0.3), cos(uDap.z * 0.53 + p.x * 0.3)) * 0.06;
  float lv = texture2D(uLeaves, p * uDap.w + sw).r * 0.62 + texture2D(uLeaves, p * uDap.w * 2.9 - sw * 1.7 + 0.37).g * 0.38;
  // holes in the leaves: sharp where the leaves are near (a low branch), soft where they are high; about two fifths of
  // the floor under a full crown in sun, so the wood is lit in patches and not a flat green shade
  float open = smoothstep(0.5, 0.58, lv + (1.0 - cover) * 0.5);
  float lit = mix(1.0, mix(0.16, 1.0, open), smoothstep(0.08, 0.6, cover));
  return mix(1.0, lit, uDap.x * smoothstep(uDap.y * 0.85, uDap.y * 0.45, up));
}
// The two sides' own airs (uMist: x the wood's, y the works', z the wood mist's depth over the ground, w how soon it
// gathers with distance). In the Court's wood a mist lies between the trunks, densest at the foot and thinning up
// them, drifting in banks; a fainter haze among the trunks and the lower boughs makes each layer of trees behind paler
// than the one before (kept under the crowns: reaching up through the whole height it paled the tall trees seen from
// above by day, so they looked dead). Over the Concord's side a brown smoke haze lies low over the dead land and the ridge. Both gather with
// the distance the ray runs, so the near is clear and keeps its contrast.
uniform vec4 uMist; uniform vec3 uMistC, uSmokeC; uniform float uMistN;
void menuMist(float fl) {
  if (uMist.x + uMist.y <= 0.0) return;
  float bx = 7.7 + 4.0 * sin(vFogW.z * 0.032 + 0.4) + 1.3 * sin(vFogW.z * 0.087 + 2.1) + 0.6 * sin(vFogW.z * 0.05 + 1.0);
  float wood = smoothstep(bx + 7.0, bx + 12.5, vFogW.x),   // (from behind the palisade: the wall stands clear in front of the mist)
    town = smoothstep(bx - 7.0, bx - 13.0, vFogW.x);
  if (wood > 0.0 && uMist.x > 0.0) {
    vec2 tc = (vFogW.xz - uCanopyR.xy) * uCanopyR.zw; float gy = texture2D(uCanopy, tc).g * 40.0 - 4.0, up = max(vFogW.y - gy, 0.0);
    float bank = texture2D(uLeaves, vFogW.xz * 0.011 + vec2(uDap.z * 0.0035, uDap.z * 0.002)).r;
    float m = wood * (1.0 - exp(-max(fl - uMistN, 0.0) * uMist.w)) * uMist.x * (exp(-up / uMist.z) * (0.45 + 1.1 * bank) + 0.15 * exp(-up / 3.5));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uMistC, clamp(m, 0.0, 0.8));
  }
  if (town > 0.0 && uMist.y > 0.0) {
    float m = town * uMist.y * (1.0 - exp(-fl * 0.014)) * exp(-max(vFogW.y - 6.5, 0.0) / 5.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, uSmokeC, clamp(m, 0.0, 0.6));
  }
}
#endif`;
{ const a = 'directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\t#endif\n';
  if (!THREE.ShaderChunk.lights_fragment_begin.includes(a)) console.warn('stage: the canopy light found no place in three\'s light loop');
  THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(a, a + '\t\t#ifdef USE_FOG\n\t\tdirectLight.color *= menuDapple();\n\t\t#endif\n'); }
// where the wood's mist begins (uMistN): the hour's own (n0, set with the look) and the Codex's (codex: at night, just behind
// the Court's kind on show, codexstage.js), the further of the two
export const MIST_NEAR = { n0: 0, codex: 0 };
export const FOG_U = { uFogW: { value: new THREE.Color() }, uFogE: { value: new THREE.Color() }, uFogSun: { value: new THREE.Color() },
  uFogSunDir: { value: new THREE.Vector3(-1, 0.2, 0) }, uFogP: { value: new THREE.Vector4(0.004, 0.02, 0.35, 0) },
  uRim: { value: new THREE.Vector4(0.55, 0.68, 1.0, 0) }, uRimDir: { value: new THREE.Vector3(0.78, 0.36, -0.52).normalize() },
  uCanopy: { value: null }, uLeaves: { value: null }, uCanopyR: { value: new THREE.Vector4(0, 0, 1, 1) }, uDap: { value: new THREE.Vector4(0, 9, 0, 0.16) },
  uMist: { value: new THREE.Vector4(0, 0, 1.6, 0.03) }, uMistC: { value: new THREE.Color() }, uSmokeC: { value: new THREE.Color() }, uMistN: { value: 0 } };
// Give a material the fog's uniforms. Its own onBeforeCompile (foliage, grass, ground...) still runs first, and its
// program cache key keeps telling such materials apart.
export function patchFog(m) {
  if (!m || m.userData.hf) return;
  m.userData.hf = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); Object.assign(sh.uniforms, FOG_U); };
  m.customProgramCacheKey = () => key + '|hf';
}
export function patchTree(root) { root.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(patchFog); }); }

// ---- the light: an hour of the day (day, dusk, night), and for each hour three looks blended by the side the camera
// leans to (-1 the Concord's town, +1 the Court's wood) through `home` (the wide view between them). Colours are sRGB hex.
const DAY = {
  // the Concord: golden hour, the sun 15 degrees up in the south-west, to the left of the town as the camera looks at
  // it, so its light rakes across the house fronts and down the slopes and every wall and bank has a lit and a shadow
  // side; warm light against cool sky-lit shadow, the shadow side lifted by the sky and the warm ground's bounce so it still reads; only a thin haze, greying the far hills
  concord: { sunDir: [-0.5, 0.27, 0.82], sun: 0xffc080, sunI: 4.2, moonI: 0.0, sky: 0x9ab8f0, ground: 0x9a7458, hemiI: 1.25,
    zenW: 0x4a78c8, zenE: 0x3a62b0, horW: 0xffd0a0, horE: 0xb8c4dc, low: 0x6a6670, fogW: 0xd8c0a8, fogE: 0xa8b4c8, fogSun: 0xffc890,
    fog: [0.0006, 0.0025, 0.55, 0.0], exposure: 1.05, env: 0.85, night: 0.12, stars: 0.0, glow: 0.2 },
  // between: the wide view of both, the same hour; the sun low in the west, to the left of the view down the valley,
  // so the river's banks, the cliff and the wood's edge each have a lit and a shadowed side
  home: { sunDir: [-0.88, 0.27, 0.4], sun: 0xffb878, sunI: 4.0, moonI: 0.0, sky: 0x94b0e8, ground: 0x7a6048, hemiI: 0.9,
    zenW: 0x4572c0, zenE: 0x3458a8, horW: 0xffc890, horE: 0xb0bcd8, low: 0x645f6a, fogW: 0xd4b8a0, fogE: 0xa0aec4, fogSun: 0xffc080,
    fog: [0.0007, 0.003, 0.55, 0.0], exposure: 1.05, env: 0.85, night: 0.18, stars: 0.0, glow: 0.3 },
  // the Court by day: the afternoon sun higher and more to the south, through the canopy; the shade under the trees is
  // filled by light that has come through leaves (a green-gold sky light and a mossy bounce), so it reads green and warm,
  // never blue-black, but dark: a paler, stronger fill washed the shade out to a flat milky green (owner, 30 Dec); the
  // haze between the trunks is pollen gold
  court: { sunDir: [-0.42, 0.5, 0.62], sun: 0xffd898, sunI: 3.7, moonI: 0.0, sky: 0xaccc88, ground: 0x5a6830, hemiI: 1.15,
    zenW: 0x4a7cc8, zenE: 0x4070b8, horW: 0xf0d8a8, horE: 0xc0d0c4, low: 0x5a6448, fogW: 0xd8d0a0, fogE: 0xb4c4a0, fogSun: 0xffe0a0,
    fog: [0.0006, 0.0025, 0.55, 0.0], exposure: 1.08, env: 0.72, night: 0.08, stars: 0.0, glow: 0.35 },
};
const DUSK = {
  // the sun just under the ridge, lamps and windows lit, the last of the light on the wood's crowns
  concord: { sunDir: [-0.86, 0.15, -0.22], sun: 0xffa060, sunI: 3.1, moonI: 0.15, sky: 0x8c86b8, ground: 0x4a3a34, hemiI: 1.0,
    zenW: 0x2e4488, zenE: 0x152050, horW: 0xffa058, horE: 0x5a6290, low: 0x2a2228, fogW: 0xa08078, fogE: 0x5a5c7c, fogSun: 0xf09a60,
    fog: [0.0008, 0.0032, 0.55, 0.0], exposure: 1.4, env: 0.95, night: 0.6, stars: 0.25, glow: 0.45 },
  home: { sunDir: [-0.9, 0.12, -0.1], sun: 0xff9858, sunI: 2.8, moonI: 0.25, sky: 0x8480b4, ground: 0x463a36, hemiI: 1.0,
    zenW: 0x2c4286, zenE: 0x141e4c, horW: 0xff9a56, horE: 0x585e8c, low: 0x28222a, fogW: 0x9c7e76, fogE: 0x58607e, fogSun: 0xec9460,
    fog: [0.0008, 0.0032, 0.55, 0.0], exposure: 1.42, env: 0.95, night: 0.65, stars: 0.3, glow: 0.55 },
  // the Court at dusk: the wood's own lights coming on under a violet sky, the moon rising behind it
  // (its home looks west, into the afterglow: the glow kept to a rose band low over the ridge, the haze between the
  // trunks violet-grey, not orange)
  court: { sunDir: [-0.9, 0.1, -0.15], sun: 0xff9670, sunI: 2.0, moonI: 0.5, sky: 0x8a86c0, ground: 0x3a4436, hemiI: 1.1,
    zenW: 0x2e3e84, zenE: 0x121a48, horW: 0xd0887c, horE: 0x4a5a88, low: 0x20242a, fogW: 0x80748a, fogE: 0x50687a, fogSun: 0xa87068,
    fog: [0.0014, 0.006, 0.5, 0.0], exposure: 1.55, env: 0.85, night: 0.75, stars: 0.45, glow: 0.75 },
};
// Night: the moon is the light that casts shadows (the sun's light is given its direction and a cold colour), high in
// the east-north-east over the wood; the town is lit from inside, lamps along every street, and the Court's own
// lights are out in the wood. The sky's warm side faces the moon too, so it is only a paler blue.
const MOONLIT = [0.78, 0.36, -0.52];
const NIGHT = {
  concord: { sunDir: MOONLIT, sun: 0x9cb4e8, sunI: 1.15, moonI: 0.35, sky: 0x4a5c98, ground: 0x2a2630, hemiI: 0.8,
    zenW: 0x14214c, zenE: 0x0a1230, horW: 0x40507a, horE: 0x2a3a60, low: 0x101218, fogW: 0x404a66, fogE: 0x34466a, fogSun: 0x6a7898,
    fog: [0.0014, 0.007, 0.5, 0.0], exposure: 1.85, env: 0.7, night: 1.0, stars: 1.0, glow: 1.0 },
  home: { sunDir: MOONLIT, sun: 0x9cb4e8, sunI: 1.1, moonI: 0.35, sky: 0x4a5a98, ground: 0x262632, hemiI: 0.75,
    zenW: 0x14214c, zenE: 0x0a1230, horW: 0x40507a, horE: 0x2a3c62, low: 0x101218, fogW: 0x3e4864, fogE: 0x344a6c, fogSun: 0x6a7898,
    fog: [0.0016, 0.008, 0.5, 0.0], exposure: 1.85, env: 0.7, night: 1.0, stars: 1.0, glow: 1.0 },
  // the Court: the moon over its own wood, the forest's light and the fireflies out; the moonlight a little greener
  // through the leaves
  court: { sunDir: MOONLIT, sun: 0xa8c8e0, sunI: 1.2, moonI: 0.4, sky: 0x506aa8, ground: 0x22302e, hemiI: 0.8,
    zenW: 0x16245a, zenE: 0x08102c, horW: 0x3a4c78, horE: 0x2c4672, low: 0x14161e, fogW: 0x405068, fogE: 0x3c5a78, fogSun: 0x7090a8,
    fog: [0.0016, 0.008, 0.5, 0.0], exposure: 1.75, env: 0.7, night: 1.0, stars: 1.0, glow: 1.0 },
};
// Dawn, for the day's cycle only (no still, no setting of its own): the sun low in the east-south-east over the
// Court's wood, the east's horizon warm and the west still night-blue, the lamps going out, the mist at its thickest
const DAWN_HOME = { sunDir: [0.86, 0.1, 0.34], sun: 0xffb08a, sunI: 1.7, moonI: 0.25, sky: 0x7a84b4, ground: 0x363238, hemiI: 0.9,
  zenW: 0x18244e, zenE: 0x2c3e78, horW: 0x4a5684, horE: 0xe8a080, low: 0x1e1e28, fogW: 0x4c5674, fogE: 0x8e7c88, fogSun: 0xe89878,
  fog: [0.001, 0.0042, 0.5, 0.0], exposure: 1.4, env: 0.85, night: 0.55, stars: 0.3, glow: 0.6, mist: 0.7 };
const DAWN = { home: DAWN_HOME, concord: Object.assign({}, DAWN_HOME, { sunI: 1.9, hemiI: 0.95 }), court: Object.assign({}, DAWN_HOME, { sunI: 1.0, sun: 0xe8b0a0, glow: 0.75 }) };
export const HOURS = { day: DAY, dusk: DUSK, night: NIGHT };
// (the old names, for tools that ask for a look by side)
export const LOOKS = { concord: DAY.concord, home: DAY.home, court: DAY.court, dusk: DUSK.concord, night: NIGHT.home };
const MOON_DIR = new THREE.Vector3(0.78, 0.36, -0.52).normalize();
const COLS = ['sun', 'sky', 'ground', 'zenW', 'zenE', 'horW', 'horE', 'low', 'fogW', 'fogE', 'fogSun'];
const NUMS = ['sunI', 'moonI', 'hemiI', 'exposure', 'env', 'night', 'stars', 'glow'];
export function mixLook(a, b, k) {
  const o = { sunDir: a.sunDir.map((v, i) => v + (b.sunDir[i] - v) * k), fog: a.fog.map((v, i) => v + (b.fog[i] - v) * k) };
  for (const n of NUMS) o[n] = a[n] + (b[n] - a[n]) * k;
  for (const c of COLS) o[c] = new THREE.Color(a[c]).lerp(new THREE.Color(b[c]), k);
  return o;
}
// The hour: ?time=day|dusk|night|cycle in the address, else the menu's setting (localStorage ba_menu_hour: an hour pins
// the light; 'cycle', the default, runs the day's cycle from the hour of the player's own clock: day from seven to
// five, dusk until eight and before seven, night between).
export function hourByClock(d = new Date()) { const h = d.getHours() + d.getMinutes() / 60; return h >= 7 && h < 17 ? 'day' : (h >= 17 && h < 20) || (h >= 5 && h < 7) ? 'dusk' : 'night'; }
const Q_TIME = typeof location !== 'undefined' && new URLSearchParams(location.search).get('time');
let stored = null; try { stored = localStorage.getItem('ba_menu_hour'); } catch (e) { /* (no storage: the clock) */ }
const okHour = (h) => !!HOURS[h] || h === 'cycle';
let HOUR = okHour(Q_TIME) ? Q_TIME : okHour(stored) ? stored : 'cycle';
// (getHour: the hour pinned, or 'cycle'; startHour: the hour the light starts at, the still's)
export const getHour = () => HOUR;
export const startHour = () => (HOUR === 'cycle' ? hourByClock() : HOUR);
export function setHour(h) { HOUR = okHour(h) ? h : 'cycle'; }
// side: -1 .. 1 (the Concord .. the Court); 0 is the wide view's light
// ---- the day's cycle (owner's note 93: a full day in three minutes, every place readable at every moment). The hours
// are keys on a loop (u, 0 .. 1): day, dusk, night, dawn, and back to day; between two keys the look is blended with
// an ease that comes to rest at each key, so the light keeps moving and never steps. The sun's way is a turn of its
// direction (east at dawn, south-west by day, west at dusk); at dusk and at dawn the light that casts the shadows
// hands over between the sun and the moon (night's direction is the moon's): it fades out, turns while dark, and
// comes back, so no shadow ever jumps.
export const CYCLE_S = 180;
// (night is held between two keys: the first contact sheet (30 Dec) gave it a few seconds and dawn most of the dark)
export const CYCLE_KEYS = [[0.0, 'day'], [0.28, 'dusk'], [0.46, 'night'], [0.68, 'night'], [0.87, 'dawn']];
const hourTable = (h) => (h === 'dawn' ? DAWN : HOURS[h]);
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10);
const _da = new THREE.Vector3(), _db = new THREE.Vector3(), _qa = new THREE.Quaternion();
function turnDir(a, b, k) {
  _da.set(...a).normalize(); _db.set(...b).normalize();
  _qa.setFromUnitVectors(_da, _db); const q = new THREE.Quaternion().slerp(_qa, k);
  return _da.clone().applyQuaternion(q);
}
// where on the loop an hour stands (the cycle starts there, so the still shown while loading is its first frame)
export const cycleAt = (h) => { const k = CYCLE_KEYS.find((x) => x[1] === h); return k ? k[0] : 0; };
export function cycleLook(side, u) {
  u = ((u % 1) + 1) % 1;
  let i = CYCLE_KEYS.length - 1; while (i > 0 && CYCLE_KEYS[i][0] > u) i--;
  const A = CYCLE_KEYS[i], B = CYCLE_KEYS[(i + 1) % CYCLE_KEYS.length], span = ((B[0] - A[0]) + 1) % 1 || 1;
  const k = ease(Math.min(1, ((u - A[0] + 1) % 1) / span));
  const la = lookFor(side, A[1]), lb = lookFor(side, B[1]), L = mixLook(la, lb, k);
  // (the hand-over between sun and moon: at dusk to night and night to dawn the shadow light's strength dips to
  // nothing at the middle of the blend, where its direction swaps; the fog's glow toward it dips with it)
  // (the moon travels too: from the east-north-east, where it rose at dusk, round to the south-east by dawn, over the
  // half of the loop it is up; at night it is the light that casts the shadows, so they turn with it, slowly)
  const nu = ((u - 0.57 + 1.5) % 1) - 0.5, mq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -nu * 2.2);
  const md = new THREE.Vector3(...MOONLIT).normalize().applyQuaternion(mq); md.y = Math.max(0.12, md.y + 0.25 - Math.abs(nu) * 0.9); md.normalize();
  L.moonDir = [md.x, md.y, md.z];
  const swap = (A[1] === 'night') !== (B[1] === 'night');
  if (swap) {
    const dip = Math.min(1, Math.abs(k - 0.5) / 0.32), d = dip * dip * (3 - 2 * dip), nightSide = (A[1] === 'night') === (k < 0.5);
    L.sunDir = nightSide ? L.moonDir.slice() : (k < 0.5 ? la.sunDir : lb.sunDir).slice(); L.sunI *= d; L.fogSun.multiplyScalar(0.25 + 0.75 * d); L.swapDip = d;
  } else if (A[1] === 'night') L.sunDir = L.moonDir.slice();
  else { const v = turnDir(la.sunDir, lb.sunDir, k); L.sunDir = [v.x, v.y, v.z]; }
  L.mist = (la.mist != null ? la.mist : 0.24 + 0.55 * la.night) * (1 - k) + (lb.mist != null ? lb.mist : 0.24 + 0.55 * lb.night) * k;
  L.cycleU = u;
  return L;
}
export function lookFor(side, hour = HOUR) { const T = hourTable(hour) || DAY; return side < 0 ? mixLook(T.home, T.concord, -side) : mixLook(T.home, T.court, side); }

const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`;
const SKY_FS = `varying vec3 vDir;
uniform vec3 zenW, zenE, horW, horE, low, sunCol, sunDir, moonDir; uniform float sunI, stars, uTime;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
void main(){
  vec3 d = normalize(vDir); float h = d.y;
  vec2 hz = normalize(d.xz + 1e-5), sz = normalize(sunDir.xz);
  float w = clamp(dot(hz, sz) * 0.5 + 0.5, 0.0, 1.0), w2 = w * w;   // (clamped: a hair over 1 made pow(1 - w) a NaN that bloom spread over the screen)
  vec3 hor = mix(horE, horW, w2), zen = mix(zenE, zenW, w2 * 0.8);
  // the bright band hugs the horizon, deepest toward the sun
  float band = mix(0.5, 0.75, w2);
  vec3 c = h > 0.0 ? mix(hor, zen, pow(clamp(h, 0.0, 1.0), band)) : mix(hor, low, pow(clamp(-h * 5.0, 0.0, 1.0), 0.5));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  // (no disc once the stars are out: the light's direction is then the moon's, which draws its own)
  c += sunCol * (pow(s, 2200.0) * 40.0 + pow(s, 60.0) * 0.6 + pow(s, 7.0) * 0.22) * sunI * 0.3 * smoothstep(-0.03, 0.01, h) * (1.0 - stars * 0.92);
  // stars: where the sky has gone dark (the east and up), faint ones many, bright ones few, twinkling
  if (h > 0.0 && stars > 0.0) {
    vec2 sp = d.xz / (d.y + 0.35) * 160.0; vec2 ci = floor(sp), cf = fract(sp) - 0.5;
    float r = h21(ci), sr = h21(ci + 13.7);
    float st = smoothstep(0.08, 0.0, length(cf - (vec2(h21(ci + 3.1), h21(ci + 5.3)) - 0.5) * 0.7)) * step(0.93, r) * (0.4 + sr * 1.6);
    st *= 0.75 + 0.25 * sin(uTime * (1.5 + sr * 3.0) + r * 40.0);
    c += vec3(0.85, 0.9, 1.0) * st * stars * pow(max(1.0 - w, 0.0), 1.6) * smoothstep(0.02, 0.3, h) * 1.4;
  }
  // the moon: a pale disc with darker seas and a halo
  float m = dot(d, moonDir);
  if (m > 0.99) { vec3 mu = normalize(cross(moonDir, vec3(0, 1, 0))), mv = cross(mu, moonDir); vec2 mp = vec2(dot(d, mu), dot(d, mv)) / 0.0085;
    float disc = smoothstep(1.0, 0.94, length(mp)); float sea = fbm(mp * 1.6 + 3.0);
    c = mix(c, vec3(1.0, 0.98, 0.9) * (1.15 - smoothstep(0.45, 0.7, sea) * 0.35) * 2.2, disc); }
  c += vec3(0.55, 0.65, 0.9) * (pow(max(m, 0.0), 900.0) * 0.6 + pow(max(m, 0.0), 40.0) * 0.08) * (0.4 + stars * 0.6);
  // clouds in two decks: a high one of long thin streaks (cirrus, lit gold the longest), and a low broken one of heavier
  // banks with lit undersides toward the sun, dark tops away from it and gaps where the sky shows through. Each is lit by
  // a second sample a little toward the sun (thick where the cloud thins toward the light: a bright rim).
  if (h > -0.02) {
    vec2 sd2 = normalize(sunDir.xz + 1e-4);
    vec2 cp = d.xz / (max(d.y, 0.0) + 0.05) * vec2(0.9, 2.8) + vec2(uTime * 0.004, 0.0);
    float hi = smoothstep(0.5, 0.8, fbm(cp * 0.55)) * smoothstep(0.02, 0.12, h) * (1.0 - smoothstep(0.35, 0.75, h));
    vec2 lp = d.xz / (max(d.y, 0.0) + 0.12) * 1.25 + vec2(uTime * 0.007, 3.0);
    float n0 = fbm(lp) * 0.65 + fbm(lp * 2.7 + 9.0) * 0.35, n1 = fbm(lp + sd2 * 0.18) * 0.65 + fbm((lp + sd2 * 0.18) * 2.7 + 9.0) * 0.35;
    float lo = smoothstep(0.5, 0.68, n0) * smoothstep(-0.01, 0.05, h) * (1.0 - smoothstep(0.18, 0.42, h));
    float rim = clamp((n0 - n1) * 6.0, 0.0, 1.0);
    vec3 gold = sunCol * 1.3 * clamp(sunI / 2.5, 0.15, 1.2), slate = mix(vec3(0.10, 0.09, 0.16), low * 1.3, 0.4);
    vec3 litHi = mix(vec3(0.2, 0.17, 0.28), gold, pow(w, 2.5));
    vec3 litLo = mix(slate, gold * 0.9, pow(w, 3.0) * (0.35 + rim * 0.9)) * (0.75 + 0.25 * smoothstep(0.0, 0.2, h));
    c = mix(c, litHi, hi * 0.75);
    c = mix(c, litLo, lo * 0.92);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const RIM = (() => { try { const v = new URLSearchParams(location.search).get('rim'); return v != null && v !== '' && isFinite(+v) ? +v : 1; } catch (e) { return 1; } })();
const qp = (k) => { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
export function makeStage(canvas, opt = {}) {
  const q = opt.q || 'high', low = q === 'low';
  let W = opt.w || innerWidth, H = opt.h || innerHeight;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: low, preserveDrawingBuffer: !!opt.keep, powerPreference: 'high-performance' });
  const PR = low ? Math.min(devicePixelRatio, 0.85) : Math.min(devicePixelRatio, opt.pr || 1);
  renderer.setPixelRatio(PR);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, W / H, 0.25, 900);
  scene.fog = new THREE.Fog(0xffffff, 1, 2);            // (only switches the fog chunks on; FOG_U drives them)

  const skyU = { zenW: { value: new THREE.Color() }, zenE: { value: new THREE.Color() }, horW: { value: new THREE.Color() }, horE: { value: new THREE.Color() },
    low: { value: new THREE.Color() }, sunCol: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, moonDir: { value: MOON_DIR.clone() },
    sunI: { value: 1 }, stars: { value: 0 }, uTime: { value: 0 } };
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 24), skyMat);
  dome.renderOrder = -10; dome.frustumCulled = false;
  scene.add(dome);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null, envAt = -1e9, pmremKeep = null;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  // one shadow map, 2048 at most: graphics memory is a design limit (the menu is the first page everyone opens)
  const med = opt.q === 'medium', SM = low || med ? 1024 : 2048;
  sun.shadow.mapSize.set(SM, SM);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = low ? 1 : 2.5;
  const moon = new THREE.DirectionalLight(0xa8c0ff, 0.5);           // no shadows: the sun's carry the shapes
  scene.add(hemi, sun, sun.target, moon, moon.target);

  // The chain (not on Low): the scene into a multisampled target (High; Medium none), the temporal pass (smooth.js:
  // the anti-flicker treatment, with the see-through things drawn after it), bloom, tone mapping. Every pass works in
  // one target, the composer's first, and none swaps: before 28 Dec the chain swapped its two targets every frame and
  // only one was multisampled, so every other frame had no anti-aliasing and all edges blinked.
  let composer = null, bloom = null, smooth = null;
  if (!low) {
    smooth = makeSmooth(renderer, scene, camera, { samples: med ? 0 : 4, w: W * PR, h: H * PR, moveJit: qp('movejit') ? +qp('movejit') : med ? 0.5 : 0 });   // Medium: no multisampling, a fifth of the frame's memory
    composer = new EffectComposer(renderer, smooth.late);
    // (both of the composer's targets are the late one: it starts reading from its second, a clone with a depth of its own)
    composer.renderTarget2.dispose(); composer.renderTarget2 = composer.readBuffer = composer.writeBuffer = smooth.late;
    composer.setPixelRatio(PR); composer.setSize(W, H);
    composer.addPass(smooth);
    bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.26, 0.45, 1.6);   // (only what is brighter than lit white: lamps, windows, the sun)
    bloom.needsSwap = false;
    if (qp('bloom') === '0') bloom.enabled = false;   // (a switch for measuring what the bloom adds to the flicker)
    composer.addPass(bloom);
    const out = new OutputPass(); out.needsSwap = false;
    composer.addPass(out);
  }

  const stage = { THREE, scene, camera, renderer, composer, smooth, sun, moon, hemi, bloom, dome, skyU, q, look: null, get W() { return W; }, get H() { return H; } };
  stage.moonDir = MOON_DIR.clone();
  const focusP = new THREE.Vector3(), tmpC = new THREE.Color(), tmpM = new THREE.Color(), SMOKE = new THREE.Color(0x3a3430);
  let shadowR = 30;

  // set the light from a look (lookFor / mixLook). The reflection map is re-baked from the sky only now and then
  // while the light is changing (it costs a few milliseconds), and once more when it settles.
  stage.setLook = (L, now = 0, force = false) => {
    stage.look = L;
    const d = new THREE.Vector3(...L.sunDir).normalize();
    stage.sunDir = d;
    sun.color.copy(L.sun); sun.intensity = L.sunI;
    if (L.moonDir) stage.moonDir.set(...L.moonDir).normalize(); else stage.moonDir.copy(MOON_DIR);
    skyU.moonDir.value.copy(stage.moonDir); FOG_U.uRimDir.value.copy(stage.moonDir);
    moon.intensity = L.moonI * 0.55; moon.position.copy(stage.moonDir).multiplyScalar(100);
    hemi.color.copy(L.sky); hemi.groundColor.copy(L.ground); hemi.intensity = L.hemiI;
    for (const k of ['zenW', 'zenE', 'horW', 'horE', 'low']) skyU[k].value.copy(L[k]);
    skyU.sunCol.value.copy(L.sun); skyU.sunDir.value.copy(d); skyU.sunI.value = L.sunI; skyU.stars.value = L.stars;
    // fog: on the low tier the fog is mixed after tone mapping, so it is given display-ready colours
    const fc = (c) => low ? tmpC.copy(c).convertLinearToSRGB().multiplyScalar(0.92) : c;
    FOG_U.uFogW.value.copy(fc(L.fogW)); FOG_U.uFogE.value.copy(fc(L.fogE)); FOG_U.uFogSun.value.copy(fc(L.fogSun)).multiplyScalar(0.6);
    FOG_U.uFogSunDir.value.copy(d); FOG_U.uFogP.value.set(...L.fog);
    // the wood's mist and the works' smoke: the wood's the colour of the hour's air there, pale as the sky lights it
    // (gold-green by day, violet-grey at dusk, moonlit blue at night), the smoke a brown grey, thinner at dusk (owner, 30 Dec:
    // dusk was "a heavy orange haze": the smoke took the sunset's fog colour over the whole town)
    // The wood's mist is thin by day and thickens towards night: seen from above the trees (the home view) a day mist
    // lay in the gaps between the crowns like snow.
    FOG_U.uMist.value.set(low ? 0 : (L.mist != null ? L.mist : 0.24 + 0.55 * L.night), low ? 0 : (L.smoke != null ? L.smoke : 0.32 - 0.1 * Math.max(0, 1 - Math.abs(L.night - 0.6) / 0.4)), 2.2, 0.024);
    // (by day the wood's mist is a haze in the depth only: it begins some twenty tiles out, so what is near keeps its
    // darks and its greens, and it takes the colour of the shade under the leaves, not of the open sky. Owner, 30 Dec:
    // the Court's pages by day looked milky. Measured: with every light off, the wood still stood at a pale grey-green,
    // the mist laid over everything from the camera out; mixed in linear light, a tenth of a pale colour lifts the
    // blacks to a third of white. At dusk and night it comes in close again, the wood's own character after dark.)
    MIST_NEAR.n0 = 24 * Math.max(0, 1 - L.night * 1.6); FOG_U.uMistN.value = Math.max(MIST_NEAR.n0, MIST_NEAR.codex);
    // (after dark a deeper blue than the moonlit air it was: a pale mist laid the whole wood under one glowing sheet
    // from the home view, crowns, landmarks and the Court's lamps all sunk in it, while the town across the water stood
    // clear; owner, 31 Dec: the Court's side read as dark silhouettes at night. Its amount is kept, so the night is no
    // clearer, only the wood is not lit from inside by its own mist)
    FOG_U.uMistC.value.copy(fc(tmpM.copy(L.fogE).lerp(L.sky, 0.4).multiplyScalar((0.8 + L.night * 0.5) * (1 - 0.38 * L.night * L.night))));
    if (globalThis.NOFOG) { FOG_U.uFogP.value.set(0, 0, 0, 0); FOG_U.uMist.value.set(0, 0, 2.2, 0); }   // (NOFOG: the plan seen from above, clear; after the mist is set, or it came back)
    FOG_U.uSmokeC.value.copy(fc(tmpM.copy(L.fogW).lerp(SMOKE, 0.72)));
    FOG_U.uRim.value.w = L.night * L.night * 0.6 * RIM;
    renderer.toneMappingExposure = L.exposure;
    const key = L.sunI.toFixed(2) + L.stars.toFixed(2) + L.horW.getHexString() + L.horE.getHexString();
    // (while the day's cycle runs the light is always changing: re-baked every second and a half, never a step to see)
    // (not while the card is held for the worker that compiles the kit's programs: main.js bakes it once that is done)
    if (!stage.hold && key !== stage.envKey && (force || now - envAt > (L.cycleU != null ? 1.5 : 0.35))) {
      stage.envKey = key; envAt = now;
      if (envRT) envRT.dispose();
      envRT = pmrem.fromScene(envScene, 0.03);
      scene.environment = envRT.texture;
      // (three's PMREM bake draws its backdrop with a material it makes and throws away each time, and its program went
      // with it: while the day's cycle re-bakes the sky every second and a half, a program was linked each time. One
      // like it, compiled once for a target as the bake's are, keeps that program alive, so every bake finds it.)
      if (!pmremKeep) {
        pmremKeep = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name: 'PMREM.Background', side: THREE.BackSide, depthWrite: false, depthTest: false }));
        const prev = renderer.getRenderTarget(), tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(envRT);
        renderer.compile(pmremKeep, new THREE.PerspectiveCamera(90, 1, 0.1, 100)); renderer.setRenderTarget(prev); renderer.toneMapping = tm;
      }
    }
    scene.environmentIntensity = L.env;
  };
  // the sun's shadows cover a box round what the camera looks at, as large as the view needs (r in tiles)
  stage.shadowAt = (p, r) => {
    focusP.copy(p); shadowR = r;
    const c = sun.shadow.camera;
    c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 1; c.far = 400; c.updateProjectionMatrix();
    // snap the box to whole shadow texels so the shadows do not shimmer while the camera drifts
    const texel = (2 * r) / SM, sd = stage.sunDir || new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), sd.clone().negate(), new THREE.Vector3(0, 1, 0)), mi = m.clone().invert();
    const lp = focusP.clone().applyMatrix4(mi); lp.x = Math.round(lp.x / texel) * texel; lp.y = Math.round(lp.y / texel) * texel; lp.applyMatrix4(m);
    sun.target.position.copy(lp); sun.position.copy(lp).addScaledVector(sd, 180);
    sun.target.updateMatrixWorld();
    moon.target.position.copy(lp); moon.target.updateMatrixWorld(); moon.position.copy(lp).addScaledVector(stage.moonDir, 100);
  };
  // the temporal pass on or off (?taa=0 starts with it off; the measuring tool compares)
  stage.setTAA = (on) => { if (smooth) { smooth.on = !!on; smooth.valid = false; } };
  Object.defineProperty(stage, 'taa', { get: () => smooth });
  Object.defineProperty(stage, 'taaOn', { get: () => !!(smooth && smooth.on) });
  // (the target the scene's programs are compiled for: warmUp in main.js)
  stage.sceneTarget = () => smooth ? smooth.scene : null;
  stage.setSize = (w, h) => {
    W = w; H = h;
    renderer.setSize(w, h, false);
    if (composer) composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  stage.render = (t) => {
    skyU.uTime.value = t || 0;
    dome.position.copy(camera.position);
    if (composer) composer.render(); else renderer.render(scene, camera);
  };
  stage.setLook(lookFor(0), 0, true);
  return stage;
}
