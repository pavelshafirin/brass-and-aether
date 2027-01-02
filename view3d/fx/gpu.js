// The three GPU layers every effect is made of. Each is one draw call, and each moves its things in the vertex shader
// from what was written when they were spawned (place, velocity, birth time, life and the rest) and the time passed
// in, so the CPU only writes a slot when something is born and effects pause with the game clock.
//
//   particles: camera-facing, velocity-aligned, ground-flat, upright, beam and wall quads from one texture atlas. One
//              blend serves both kinds of particle: premultiplied alpha, where a lit particle (smoke, dust) covers
//              what is behind it and a glowing one (fire, sparks, flashes) adds to it (it writes no coverage).
//   decals:    marks lying on the ground (scorches, craters, stains, rubble, prints), bent to the terrain by a 3 x 3
//              grid of heights sampled when they are laid, fading in and out, with an ember glow that cools.
//   debris:    solid chunks (bolts, plates, bricks, splinters, clods, boughs) thrown on a ballistic path with a
//              bounce, tumbling, coming to rest and sinking away at the end of their life; lit as the models are.
//
// Slots are handed out in blocks, the lowest free block first (slots()), and only the blocks up to the highest one
// still in use are drawn: an idle battlefield draws a few hundred instances, not the layer's capacity. When a layer
// is full the block that dies soonest is overwritten, so a big fight costs a fixed amount. The particle layer also
// keeps a block of slots at its start that is rewritten every frame (put()): things that follow a unit or change
// each frame (status marks, the Thornwall, auras) without a second draw call.
import * as THREE from 'three';
import { DECAL_ROWS } from './atlas.js';

const TAU = Math.PI * 2;
const rnd = Math.random;
const lerp = (a, b, k) => a + (b - a) * k;

// the slot allocator of a layer: slots [base, base + count) in blocks of B. Each block remembers when the last thing
// in it dies; a new block is the lowest dead one (so the live ones stay packed low and the draw count stays small),
// or, when none is dead, the one that dies soonest. Written slots are kept as spans for the partial upload.
function slots(base, count, B, clock) {
  const nb = Math.ceil(count / B), death = new Float64Array(nb).fill(-1e9);
  let cur = -1, head = 0, end = 0, spanA = 0;
  const spans = [];
  const S = {
    alloc(dies) {
      if (head >= end) {
        if (head > spanA) spans.push(spanA, head);
        const now = clock();
        let b = -1, soon = 1e18;
        for (let k = 0; k < nb; k++) { if (death[k] < now) { b = k; break; } if (death[k] < soon) { soon = death[k]; b = k; } }
        cur = b; head = base + b * B; end = Math.min(base + (b + 1) * B, base + count); spanA = head;
        if (death[b] < now) death[b] = -1e9;
      }
      if (dies > death[cur]) death[cur] = dies;
      return head++;
    },
    // the written spans since the last call, as [start, end, start, end, ...]
    flush() { if (head > spanA) spans.push(spanA, head); spanA = head; const r = spans.slice(); spans.length = 0; return r; },
    // one past the highest slot that may still be drawn
    top() { const now = clock(); for (let k = nb - 1; k >= 0; k--) if (death[k] >= now) return Math.min(base + (k + 1) * B, base + count); return base; },
    clear() { death.fill(-1e9); cur = -1; head = end = spanA = 0; spans.length = 0; },
  };
  return S;
}
// queue spans for upload: ranges add up until three uploads them at the next render (it clears them then); several
// updates can run between two renders (a seek, a hidden tab), and replacing the ranges would lose the earlier ones
function addSpans(att, sp, all) {
  let n = 0;
  for (const b of att) {
    if (b.updateRanges.length > 48) { b.clearUpdateRanges(); b.addUpdateRange(0, all * 4); }
    for (let k = 0; k < sp.length; k += 2) b.addUpdateRange(sp[k] * 4, (sp[k + 1] - sp[k]) * 4);
    if (sp.length) b.needsUpdate = true;
  }
  for (let k = 0; k < sp.length; k += 2) n += sp[k + 1] - sp[k];
  return n * 16 * att.length;
}
// sRGB hex or [r, g, b] (0..1, sRGB) to linear, times k: what the shaders take
export function lin(c, k = 1) {
  if (typeof c === 'number') c = [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
  const f = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  return [f(c[0]) * k, f(c[1]) * k, f(c[2]) * k];
}

// ---- shared lighting uniforms (the stage's sun and sky, its fog, the wind and the clock), one object for all layers
export function makeShared() {
  return {
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.35, 0.12) },
    uSun: { value: new THREE.Vector3(1, 1, 1) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSky: { value: new THREE.Vector3(0.3, 0.3, 0.3) }, uGnd: { value: new THREE.Vector3(0.1, 0.1, 0.1) },
    uFogCol: { value: new THREE.Vector3(0.7, 0.75, 0.8) }, uFogNear: { value: 45 }, uFogFar: { value: 190 },
    uCamRight: { value: new THREE.Vector3(1, 0, 0) }, uCamUp: { value: new THREE.Vector3(0, 1, 0) }, uCamBack: { value: new THREE.Vector3(0, 0, 1) },
    uSoft: { value: 1 }, uNight: { value: 0 },
  };
}

// =====================================================================================================================
// particles
// a0: x y z t0 · a1: vx vy vz life · a2: size0 size1 rot spin · a3: gravity drag wind tile+64*mode
// a4: colour0 rgb, alpha · a5: colour1 rgb, add (0 lit .. 1 glowing) · a6: fadeIn fadeOut stopT groundY
// a7: wobble amplitude, wobble frequency, streak (seconds of motion a streak shows) or aspect, flags
// flags: 1 kept above the ground, 2 flickers, 4 soft against the ground, 8 grows from its base (upright flames)
// modes: 0 billboard, 1 streak along its velocity, 2 flat on the ground, 3 upright facing the camera,
//        4 beam from (x y z) to (x y z) + (vx vy vz), 5 wall: (vx vy vz) is its width, size its height
// =====================================================================================================================
const PVS = /* glsl */`
uniform float uTime; uniform vec2 uWind; uniform vec3 uCamRight, uCamUp, uCamBack, uSun, uSunDir, uSky, uGnd; uniform float uNight;
attribute vec4 a0, a1, a2, a3, a4, a5, a6, a7;
varying vec2 vUv, vQ, vSunQ; varying vec4 vCol; varying vec3 vLight; varying float vAdd, vWy, vGy, vSoftD, vFogDepth, vFlick, vHeat;
vec2 rot2(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
void main() {
  float age = uTime - a0.w, life = a1.w;
  if (age < 0.0 || age >= life) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float f = age / life;
  float mode = floor(a3.w / 64.0 + 0.001), tile = a3.w - mode * 64.0;
  float flags = a7.w;
  float t = a6.z > 0.0 ? min(age, a6.z) : age;
  float k = a3.y, g = a3.x;
  float e = exp(-k * t);
  float dk = k > 1e-4 ? (1.0 - e) / k : t;
  float gk = k > 1e-4 ? (t - dk) / k : 0.5 * t * t;
  float wk = k > 1e-4 ? t - dk : t;
  vec3 wind = vec3(uWind.x, 0.0, uWind.y) * a3.z;
  vec3 p = a0.xyz, vel = a1.xyz;
  float seed = fract(sin(a0.w * 91.7 + a0.x * 12.9 + a0.z * 7.3) * 43758.5);
  if (mode < 3.5) {
    p += a1.xyz * dk + vec3(0.0, g, 0.0) * gk + wind * wk;
    vel = a1.xyz * e + vec3(0.0, g, 0.0) * dk + wind * (1.0 - e);
    if (a7.x > 0.0) {
      float w = age * a7.y + seed * 6.283, ramp = min(1.0, age * 4.0);
      p += a7.x * ramp * vec3(sin(w), 0.6 * sin(w * 1.37 + 2.0), cos(w * 0.83 + 1.0));
    }
    if (mod(flags, 2.0) > 0.5) p.y = max(p.y, a6.w + 0.02);
  }
  float s = mix(a2.x, a2.y, 1.0 - (1.0 - f) * (1.0 - f));
  float r = a2.z + a2.w * age;
  vec2 q = position.xy;
  vec3 wpos; vec3 nrm = normalize(uCamBack);
  vQ = q; vSunQ = vec2(0.0);
  if (mode < 0.5) {
    // a soft puff (flag 4) with a known ground stands on it: from a camera looking down, a billboard's lower half sank
    // under the terrain and its upper half faded against it, so low dust (impacts, shocks, footfalls) never showed
    if (mod(floor(flags / 4.0), 2.0) > 0.5) p.y = max(p.y, a6.w + s * 0.45 * uCamUp.y);
    // the sun's direction across the sprite, in the sprite's own turned frame: the sun side of a puff is lit more
    vSunQ = rot2(vec2(dot(uSunDir, uCamRight), dot(uSunDir, uCamUp)), -r);
    vec2 c = rot2(q, r) * s * 0.5;
    wpos = p + uCamRight * c.x + uCamUp * c.y;
    nrm = normalize(uCamRight * q.x * 0.8 + uCamUp * q.y * 0.8 + uCamBack * 0.6);
  } else if (mode < 1.5) {
    float sp = length(vel);
    vec3 ax = sp > 1e-4 ? vel / sp : vec3(0.0, 1.0, 0.0);
    vec3 side = cross(ax, uCamBack); float sl = length(side);
    side = sl > 1e-4 ? side / sl : uCamRight;
    // (streak > 0: as long as the distance it moves in that many seconds; < 0: that fixed length, as an arrow)
    float len = a7.z < 0.0 ? -a7.z : max(s, sp * a7.z);
    wpos = p + ax * (q.y * 0.5 - 0.5) * len + side * q.x * s * 0.5;
  } else if (mode < 2.5) {
    vec2 c = rot2(q, r) * s * 0.5;
    wpos = vec3(p.x + c.x, p.y, p.z - c.y);
    nrm = vec3(0.0, 1.0, 0.0);
  } else if (mode < 3.5) {
    vec3 rt = normalize(vec3(uCamRight.x, 0.0, uCamRight.z) + vec3(1e-5, 0.0, 0.0));
    float h = s * max(a7.z, 0.01);
    float lean = sin(age * 9.0 + seed * 20.0) * 0.08 * h * step(1.5, mod(flags, 4.0));
    wpos = p + rt * (q.x * s * 0.5 + (q.y * 0.5 + 0.5) * lean) + vec3(0.0, (q.y * 0.5 + 0.5) * h, 0.0);
    nrm = normalize(rt * q.x * 0.8 + uCamBack * 0.6 + vec3(0.0, 0.3, 0.0));
  } else if (mode < 4.5) {
    vec3 ax = a1.xyz, side = cross(normalize(ax + vec3(1e-5)), uCamBack); float sl = length(side);
    side = sl > 1e-4 ? side / sl : uCamRight;
    wpos = p + ax * (q.y * 0.5 + 0.5) + side * q.x * s * 0.5;
  } else {
    wpos = p + a1.xyz * q.x * 0.5 + vec3(0.0, (q.y * 0.5 + 0.5) * s, 0.0);
    nrm = normalize(cross(a1.xyz, vec3(0.0, 1.0, 0.0)) + vec3(0.0, 0.4, 0.0));
    if (dot(nrm, uCamBack) < 0.0) nrm = -nrm;
  }
  float tx = mod(tile, 8.0), ty = floor(tile / 8.0 + 0.001);
  vUv = vec2((tx + (q.x * 0.5 + 0.5) * 0.984 + 0.008) / 8.0, 1.0 - (ty + 1.0) / 8.0 + ((q.y * 0.5 + 0.5) * 0.984 + 0.008) / 8.0);
  float fin = a6.x, fout = a6.y;
  float al = (fin > 0.0 ? smoothstep(0.0, fin, f) : 1.0) * (fout < 1.0 ? 1.0 - smoothstep(fout, 1.0, f) : 1.0);
  vCol = vec4(mix(a4.rgb, a5.rgb, f), a4.a * al);
  vAdd = a5.w;
  float sd = dot(nrm, uSunDir);
  // sun, sky and ground light, plus a floor of sky and a little moonlight so smoke is never black at night
  vLight = uSun * clamp(sd * 0.55 + 0.45, 0.0, 1.0) + mix(uGnd, uSky, nrm.y * 0.5 + 0.5) * 1.3 + vec3(0.05, 0.065, 0.1) * uNight;
  // flag 16: smoke over a fire, lit from below by it while young
  vHeat = mod(floor(flags / 16.0), 2.0) > 0.5 ? pow(max(0.0, 1.0 - f * 2.2), 2.0) : 0.0;
  vFlick = mod(floor(flags / 2.0), 2.0) > 0.5 ? 0.75 + 0.25 * sin(uTime * 31.0 + seed * 40.0) * sin(uTime * 17.0 + seed * 9.0) : 1.0;
  vWy = wpos.y; vGy = a6.w; vSoftD = mod(floor(flags / 4.0), 2.0) > 0.5 ? clamp(s * 0.3 * max(uCamUp.y, 0.15), 0.03, 0.6) : 0.0;   // (a billboard's height above the ground shrinks as the camera looks down: so does the fade, or low dust vanished from the game's camera)
  vec4 mv = modelViewMatrix * vec4(wpos, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const PFS = /* glsl */`
uniform sampler2D uAtlas; uniform vec3 uFogCol; uniform float uFogNear, uFogFar, uSoft;
varying vec2 vUv, vQ, vSunQ; varying vec4 vCol; varying vec3 vLight; varying float vAdd, vWy, vGy, vSoftD, vFogDepth, vFlick, vHeat;
void main() {
  vec4 tx = texture2D(uAtlas, vUv);
  float a = tx.a * vCol.a;
  if (vSoftD > 0.0 && uSoft > 0.5) a *= smoothstep(0.0, vSoftD, vWy - vGy);
  if (a < 0.002) discard;
  vec3 c = vCol.rgb * tx.r;
  float fog = smoothstep(uFogNear, uFogFar, vFogDepth);
  // a puff is brighter on its sun side and darker on the far side, most at its thin edge: a rolling, lit rim (0.5 left
  // blast smoke a flat brown disc from the game's camera)
  float side = clamp(dot(vQ, vSunQ), -1.0, 1.0) * (1.0 - 0.55 * tx.a);
  vec3 lc = c * vLight * (1.0 + 0.7 * side) + c * vHeat * vec3(1.3, 0.5, 0.16);
  vec3 lit = mix(lc, uFogCol, fog);
  vec3 glow = c * vFlick * (1.0 - fog);
  if (vAdd > 1.5) {
    // fire (add 2): its bright core is laid on like paint (premultiplied, it covers what is behind, so a flame on a
    // blue roof stays orange), hotter and paler at its heart; its edges only add light, flickering, so a flame is a
    // bright core in a translucent body (covering 45 % out to its rim, fires read as flat opaque orange blobs)
    float core = smoothstep(0.18, 0.6, tx.r);
    vec3 hot = glow * (1.0 + vec3(0.35, 0.5, 0.7) * core * core);
    gl_FragColor = vec4(hot * a, a * mix(0.06, 0.9, core * core));
    return;
  }
  vec3 col = mix(lit, glow, vAdd);
  gl_FragColor = vec4(col * a, a * (1.0 - vAdd));
}`;

// for measuring: the particle shader with every drawn fragment counted as 1/255 (added up in a byte target, so the
// mean over the screen is how many layers of particles cover each pixel)
export function overdrawMaterial(mat) {
  const fs = PFS.replace(/void main\(\) \{[\s\S]*$/, `void main() {
  vec4 tx = texture2D(uAtlas, vUv);
  float a = tx.a * vCol.a;
  if (a < 0.02) discard;
  gl_FragColor = vec4(1.0 / 255.0);
}`);
  return new THREE.ShaderMaterial({ uniforms: mat.uniforms, vertexShader: PVS, fragmentShader: fs, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
}

export function makeParticles(shared, atlas, cap, frameSlots) {
  const ring = cap - frameSlots, AL = slots(frameSlots, ring, 256, () => shared.uTime.value);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const arr = [], att = [];
  for (let i = 0; i < 8; i++) {
    const a = new Float32Array(cap * 4), b = new THREE.InstancedBufferAttribute(a, 4);
    b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('a' + i, b); arr.push(a); att.push(b);
  }
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uAtlas: { value: atlas } }, shared), vertexShader: PVS, fragmentShader: PFS,
    transparent: true, depthWrite: false, depthTest: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.userData.noAO = true; mesh.name = 'fx-particles';
  let born = 0, frameN = 0, frameOld = 0, sent = 0;
  const [A0, A1, A2, A3, A4, A5, A6, A7] = arr;
  const P = {
    mesh, cap, ring, get born() { return born; }, get sent() { return sent; },
    // write one particle. pr: a preset (presets in fx.js), o: overrides for this one (or null)
    emit(pr, x, y, z, vx, vy, vz, t0, sc = 1, o = null) {
      const life = o && o.life !== undefined ? o.life : lerp(pr.life[0], pr.life[1], rnd());
      const i = AL.alloc(t0 + life);
      born++;
      const q = i * 4;
      const sj = 1 + (rnd() - 0.5) * (pr.sj || 0);
      A0[q] = x; A0[q + 1] = y; A0[q + 2] = z; A0[q + 3] = t0;
      A1[q] = vx; A1[q + 1] = vy; A1[q + 2] = vz; A1[q + 3] = life;
      const s0 = o && o.s0 !== undefined ? o.s0 : pr.size[0] * sc * sj, s1 = o && o.s1 !== undefined ? o.s1 : pr.size[1] * sc * sj;
      A2[q] = s0; A2[q + 1] = s1;
      A2[q + 2] = o && o.rot !== undefined ? o.rot : pr.rot !== undefined ? pr.rot : rnd() * TAU;
      A2[q + 3] = pr.spin ? lerp(-pr.spin, pr.spin, rnd()) : 0;
      A3[q] = o && o.g !== undefined ? o.g : pr.g || 0; A3[q + 1] = o && o.drag !== undefined ? o.drag : pr.drag || 0; A3[q + 2] = pr.wind || 0;
      const tile = (o && o.tile !== undefined ? o.tile : pr.tile) + (pr.tiles ? Math.floor(rnd() * pr.tiles) : 0);
      A3[q + 3] = tile + 64 * (pr.mode || 0);
      // (a colour given alone holds over the particle's life unless the preset itself fades between two colours: before,
      // a given colour drifted to the preset's own over its life, so a white bolt or flash turned yellow as it went)
      const c0 = o && o.c0 || pr.c0, c1 = o && o.c1 || (o && o.c0 && pr.c1 === pr.c0 ? o.c0 : pr.c1) || c0;
      A4[q] = c0[0]; A4[q + 1] = c0[1]; A4[q + 2] = c0[2]; A4[q + 3] = o && o.a !== undefined ? o.a : pr.a !== undefined ? pr.a : 1;
      A5[q] = c1[0]; A5[q + 1] = c1[1]; A5[q + 2] = c1[2]; A5[q + 3] = o && o.add !== undefined ? o.add : pr.add || 0;
      A6[q] = o && o.fin !== undefined ? o.fin : pr.fin || 0; A6[q + 1] = o && o.fout !== undefined ? o.fout : pr.fout !== undefined ? pr.fout : 0.6; A6[q + 2] = o && o.stop !== undefined ? o.stop : pr.stop || 0; A6[q + 3] = o && o.gy !== undefined ? o.gy : -1e4;
      A7[q] = o && o.wob !== undefined ? o.wob : pr.wob || 0; A7[q + 1] = pr.wobF || 0; A7[q + 2] = o && o.streak !== undefined ? o.streak : pr.streak || 0; A7[q + 3] = o && o.flags !== undefined ? o.flags : pr.flags || 0;
      return i;
    },
    // the per-frame block: begin, put what is to be drawn this frame, end
    frame() { frameN = 0; },
    // put(tile, mode, x, y, z, size, rgb (linear, glow included), alpha, add, rot, vx, vy, vz, aspect)
    put(tile, mode, x, y, z, size, c, a, add, rot = 0, vx = 0, vy = 0, vz = 0, aspect = 1, gy = -1e4, flags = 0) {
      if (frameN >= frameSlots) return;
      const q = (frameN++) * 4;
      A0[q] = x; A0[q + 1] = y; A0[q + 2] = z; A0[q + 3] = shared.uTime.value - 1;
      A1[q] = vx; A1[q + 1] = vy; A1[q + 2] = vz; A1[q + 3] = 1e7;
      A2[q] = size; A2[q + 1] = size; A2[q + 2] = rot; A2[q + 3] = 0;
      A3[q] = 0; A3[q + 1] = 0; A3[q + 2] = 0; A3[q + 3] = tile + 64 * mode;
      A4[q] = c[0]; A4[q + 1] = c[1]; A4[q + 2] = c[2]; A4[q + 3] = a;
      A5[q] = c[0]; A5[q + 1] = c[1]; A5[q + 2] = c[2]; A5[q + 3] = add;
      A6[q] = 0; A6[q + 1] = 1; A6[q + 2] = 0; A6[q + 3] = gy;
      A7[q] = 0; A7[q + 1] = 0; A7[q + 2] = aspect; A7[q + 3] = flags;
    },
    // send what changed to the GPU
    upload() {
      // ranges add up until three uploads them at the next render (it clears them then): several updates can run
      // between two renders (a seek, a hidden tab), and replacing the ranges would lose what the earlier ones wrote
      const fn = Math.max(frameN, frameOld);
      for (let k = frameN; k < frameOld; k++) A1[k * 4 + 3] = 0;           // last frame's extras: gone
      const sp = AL.flush(); if (fn > 0) sp.push(0, fn);
      sent += addSpans(att, sp, cap);
      frameOld = frameN;
      // draw only up to the highest block still alive (the per-frame block sits below the ring)
      geo.instanceCount = Math.max(frameN, AL.top() > frameSlots ? AL.top() : 0); mesh.visible = geo.instanceCount > 0;
    },
    // how many are alive now (counted on the CPU from the ring: for stats only)
    alive(now) { let c = 0; for (let i = frameSlots; i < cap; i++) { const q = i * 4, a = now - A0[q + 3]; if (a >= 0 && a < A1[q + 3]) c++; } return c + frameOld; },
    get drawn() { return geo.instanceCount; },
    clear() { A1.fill(0); for (const b of att) { b.clearUpdateRanges(); b.needsUpdate = true; } AL.clear(); geo.instanceCount = 0; },
    get frameUsed() { return frameOld; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
  return P;
}

// =====================================================================================================================
// decals
// d0: x z sizeX rot · d1: t0 life fadeIn(s) fadeOut(s) · d2, d3, d4.x: heights at the 3 x 3 grid (row by row)
// d4: h22 tile alpha glowDecay(s) · d5: colour rgb, glow · d6: glow rgb, sizeZ
// =====================================================================================================================
const DVS = /* glsl */`
uniform float uTime; uniform vec3 uSun, uSunDir, uSky, uGnd;
attribute vec4 d0, d1, d2, d3, d4, d5, d6;
varying vec2 vUv; varying float vA, vFogDepth, vGlow; varying vec3 vCol, vGlowC, vLight; varying vec2 vQ, vWXZ;
void main() {
  float age = uTime - d1.x;
  if (age < 0.0 || age >= d1.y) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  vec2 q = position.xy;
  float c = cos(d0.w), s = sin(d0.w);
  vec2 l = vec2(q.x * d0.z * 0.5, q.y * d6.w * 0.5);
  vec2 o = vec2(c * l.x - s * l.y, s * l.x + c * l.y);
  // heights: bilinear in the cell of the 3 x 3 grid this vertex is in
  float u = q.x + 1.0, v = q.y + 1.0;
  float h00 = d2.x, h10 = d2.y, h20 = d2.z, h01 = d2.w, h11 = d3.x, h21 = d3.y, h02 = d3.z, h12 = d3.w, h22 = d4.x;
  float hA, hB, hC, hD; float fu, fv;
  if (u < 1.0) { fu = u; if (v < 1.0) { fv = v; hA = h00; hB = h10; hC = h01; hD = h11; } else { fv = v - 1.0; hA = h01; hB = h11; hC = h02; hD = h12; } }
  else { fu = u - 1.0; if (v < 1.0) { fv = v; hA = h10; hB = h20; hC = h11; hD = h21; } else { fv = v - 1.0; hA = h11; hB = h21; hC = h12; hD = h22; } }
  float h = mix(mix(hA, hB, fu), mix(hC, hD, fu), fv);
  vec3 wpos = vec3(d0.x + o.x, h + 0.025, d0.y - o.y);
  // (the atlas: 4 tiles across, DECAL_ROWS down: fx/atlas.js paintDecals)
  float tile = d4.y, tx = mod(tile, 4.0), ty = floor(tile / 4.0 + 0.001);
  vUv = vec2((tx + (q.x * 0.5 + 0.5) * 0.99 + 0.005) / 4.0, 1.0 - (ty + 1.0) / DECAL_ROWS + ((q.y * 0.5 + 0.5) * 0.99 + 0.005) / DECAL_ROWS);
  vQ = q; vWXZ = wpos.xz;
  vA = d4.z * (d1.z > 0.0 ? smoothstep(0.0, d1.z, age) : 1.0) * (1.0 - smoothstep(d1.y - d1.w, d1.y, age));
  vGlow = d5.w * (d4.w > 0.0 ? exp(-age / d4.w) : 0.0) * (0.8 + 0.2 * sin(uTime * 7.0 + d0.x * 3.0) * sin(uTime * 4.3 + d0.y));
  vCol = d5.rgb; vGlowC = d6.rgb;
  vLight = uSun * max(uSunDir.y, 0.0) + uSky;
  vec4 mv = modelViewMatrix * vec4(wpos, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const DFS = /* glsl */`
uniform sampler2D uDecal; uniform vec3 uFogCol; uniform float uFogNear, uFogFar;
varying vec2 vUv; varying float vA, vFogDepth, vGlow; varying vec3 vCol, vGlowC, vLight; varying vec2 vQ, vWXZ;
#ifdef TRACK
// tracks in the snow (their own mesh): faded out as the camera pulls back (uTrackK, from the zoom: fx.js), and where
// the Court's Bloom has the ground (tBloom's eased presence, terrain.js / bloom.js) only a faint pressed trail in the
// moss: the Bloom thaws the snow, so a snow print has no place there (painted in the snow's colour it stood out on the
// moss as a pale blue smudge, the reverse of a hollow), but with no mark at all an army crossing the Bloom left none
uniform sampler2D tBloom; uniform vec2 mapSize; uniform float uTrackK;
#endif
void main() {
  vec4 tx = texture2D(uDecal, vUv);
  float a = tx.a * vA * smoothstep(1.0, 0.94, max(abs(vQ.x), abs(vQ.y)));
#ifdef TRACK
  // on the Bloom the snow print gives way to a faint pressed trail: the moss laid flat where feet and wheels went, a
  // darker green hollow only (no pushed-up rim, which on the moss read as a pale smudge), a third as strong
  float bk = smoothstep(0.12, 0.55, texture2D(tBloom, vWXZ / mapSize).r);
  a *= uTrackK * mix(1.0, 0.38 * smoothstep(0.5, 0.38, dot(tx.rgb, vec3(0.33))), bk);
#endif
  float fog = smoothstep(uFogNear, uFogFar, vFogDepth);
  vec3 c = mix(tx.rgb * vCol * vLight, uFogCol, fog);
#ifdef TRACK
  c = mix(c, mix(vec3(0.018, 0.034, 0.014) * vLight, uFogCol, fog), bk);
#endif
  float lum = dot(tx.rgb, vec3(0.33));
  vec3 g = vGlowC * vGlow * tx.a * smoothstep(0.25, 0.04, lum) * smoothstep(0.75, 0.05, length(vQ)) * (1.0 - fog);
  if (a < 0.003 && vGlow < 0.001) discard;
  gl_FragColor = vec4(c * a + g * vA, a);
}`;

// (track: the tracks' own mesh, { tBloom, mapSize, k } uniforms: see TRACK in DFS)
export function makeDecals(shared, atlas, cap, heightAt, track = null) {
  const geo = new THREE.InstancedBufferGeometry();
  const G = 4, pos = [], idx = [];
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i / G * 2 - 1, j / G * 2 - 1, 0);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const a = j * (G + 1) + i, b = a + 1, c = a + G + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const arr = [], att = [];
  for (let i = 0; i < 7; i++) { const a = new Float32Array(cap * 4), b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('d' + i, b); arr.push(a); att.push(b); }
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uDecal: { value: atlas } }, shared, track ? { tBloom: track.tBloom, mapSize: track.mapSize, uTrackK: track.k } : {}), vertexShader: DVS, fragmentShader: DFS,
    defines: Object.assign({ DECAL_ROWS: DECAL_ROWS.toFixed(1) }, track ? { TRACK: 1 } : {}),
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = track ? 4 : 5; mesh.userData.noAO = true; mesh.name = track ? 'fx-tracks' : 'fx-decals';
  let born = 0, sent = 0;
  const AL = slots(0, cap, 64, () => shared.uTime.value);
  const [D0, D1, D2, D3, D4, D5, D6] = arr;
  return {
    mesh, cap, get born() { return born; }, get sent() { return sent; },
    // add(tile, x, z, size, rot, t0, life, o): o = { sz (length along its facing), alpha, col [lin rgb], glow, glowC
    // [lin rgb], glowT (s), fin (s), fout (s) }
    add(tile, x, z, size, rot, t0, life, o = {}) {
      const i = AL.alloc(t0 + life); born++;
      const q = i * 4, sz = o.sz || size, c = Math.cos(rot), s = Math.sin(rot);
      const hs = [];
      for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const lx = k * size * 0.5, lz = j * sz * 0.5; hs.push(heightAt(x + c * lx - s * lz, z - (s * lx + c * lz))); }
      D0[q] = x; D0[q + 1] = z; D0[q + 2] = size; D0[q + 3] = rot;
      D1[q] = t0; D1[q + 1] = life; D1[q + 2] = o.fin !== undefined ? o.fin : 0.15; D1[q + 3] = o.fout !== undefined ? o.fout : Math.min(life * 0.5, 6);
      D2[q] = hs[0]; D2[q + 1] = hs[1]; D2[q + 2] = hs[2]; D2[q + 3] = hs[3];
      D3[q] = hs[4]; D3[q + 1] = hs[5]; D3[q + 2] = hs[6]; D3[q + 3] = hs[7];
      D4[q] = hs[8]; D4[q + 1] = tile; D4[q + 2] = o.alpha !== undefined ? o.alpha : 1; D4[q + 3] = o.glowT || 0;
      const col = o.col || [1, 1, 1], gc = o.glowC || [1, 0.32, 0.06];
      D5[q] = col[0]; D5[q + 1] = col[1]; D5[q + 2] = col[2]; D5[q + 3] = o.glow || 0;
      D6[q] = gc[0]; D6[q + 1] = gc[1]; D6[q + 2] = gc[2]; D6[q + 3] = sz;
    },
    upload() { sent += addSpans(att, AL.flush(), cap); geo.instanceCount = AL.top(); mesh.visible = geo.instanceCount > 0; },
    get drawn() { return geo.instanceCount; },
    alive(now) { let c = 0; for (let i = 0; i < cap; i++) { const a = now - D1[i * 4]; if (a >= 0 && a < D1[i * 4 + 1]) c++; } return c; },
    clear() { D1.fill(0); for (const b of att) { b.clearUpdateRanges(); b.needsUpdate = true; } AL.clear(); geo.instanceCount = 0; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// =====================================================================================================================
// debris: solid chunks. b0: x y z t0 · b1: vx vy vz life · b2: scale xyz, spin (rad/s) · b3: spin axis, groundY
// b4: colour rgb, bounce (restitution) · b5: gravity scale, metalness, roughness, heat (glows and cools over 3 s)
// =====================================================================================================================
function chunkGeometry() {
  // a lumpy, faceted chunk of about 20 triangles; stretched per instance into a plate, a bolt, a brick or a splinter
  const g = new THREE.IcosahedronGeometry(0.5, 0);
  const p = g.attributes.position;
  const seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!seen.has(key)) seen.set(key, 0.78 + 0.4 * ((Math.sin(seen.size * 12.9898) * 43758.5453) % 1 + 1) % 1);
    const k = seen.get(key); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
export function makeDebris(shared, cap) {
  const base = chunkGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', base.attributes.position); geo.setAttribute('normal', base.attributes.normal);
  const arr = [], att = [];
  for (let i = 0; i < 6; i++) { const a = new Float32Array(cap * 4), b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('b' + i, b); arr.push(a); att.push(b); }
  geo.instanceCount = 0;
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.2, flatShading: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime; attribute vec4 b0, b1, b2, b3, b4, b5; varying vec3 vDCol; varying vec3 vHot; varying vec2 vMR;
      mat3 axisRot(vec3 a, float t) { float c = cos(t), s = sin(t), C = 1.0 - c; return mat3(c + a.x*a.x*C, a.y*a.x*C + a.z*s, a.z*a.x*C - a.y*s, a.x*a.y*C - a.z*s, c + a.y*a.y*C, a.z*a.y*C + a.x*s, a.x*a.z*C + a.y*s, a.y*a.z*C - a.x*s, c + a.z*a.z*C); }`)
      .replace('#include <beginnormal_vertex>', `
      float dAge = uTime - b0.w, dLife = b1.w;
      bool dDead = dAge < 0.0 || dAge >= dLife;
      vec3 dScl = dDead ? vec3(0.0) : b2.xyz;
      float G = 13.0 * b5.x, rr = b2.y * 0.4;
      vec3 p0 = b0.xyz, v0 = b1.xyz; float gy = b3.w;
      float hh = max(p0.y - gy - rr, 0.0);
      float t1 = (v0.y + sqrt(v0.y * v0.y + 2.0 * G * hh)) / G;
      vec3 dPos; float spinT;
      if (dAge < t1) { dPos = p0 + v0 * dAge; dPos.y -= 0.5 * G * dAge * dAge; spinT = dAge; }
      else {
        vec3 p1 = p0 + v0 * t1; p1.y = gy + rr;
        float vy1 = (G * t1 - v0.y) * b4.w;
        vec2 vh = v0.xz * 0.4;
        float t2 = 2.0 * vy1 / G, a2 = dAge - t1;
        if (a2 < t2) { dPos = vec3(p1.x + vh.x * a2, p1.y + vy1 * a2 - 0.5 * G * a2 * a2, p1.z + vh.y * a2); spinT = t1 + a2 * 0.6; }
        else { float a3 = min(a2 - t2, 0.35); vec2 e = vh * (t2 + a3 * (1.0 - a3 / 0.7) * 0.6); dPos = vec3(p1.x + e.x, gy + rr * 0.55, p1.z + e.y); spinT = t1 + t2 * 0.6; }
      }
      float sinkF = smoothstep(dLife - 1.6, dLife, dAge);
      dPos.y -= sinkF * (b2.y * 0.9 + 0.05);
      mat3 dR = axisRot(normalize(b3.xyz + vec3(1e-4)), b2.w * spinT + b3.x * 6.0);
      vec3 objectNormal = dR * (normal / max(b2.xyz, vec3(1e-3)));
      vDCol = b4.rgb; vMR = b5.yz;
      vHot = vec3(1.0, 0.36, 0.08) * b5.w * exp(-dAge / 1.2) * 3.0;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = dR * (position * dScl) + dPos;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDCol; varying vec3 vHot; varying vec2 vMR;')
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vDCol;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.x;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMR.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vHot;');
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'fx-debris';
  let born = 0, sent = 0;
  const AL = slots(0, cap, 64, () => shared.uTime.value);
  const [B0, B1, B2, B3, B4, B5] = arr;
  return {
    mesh, cap, get born() { return born; }, get sent() { return sent; },
    // add(x, y, z, vx, vy, vz, t0, life, [sx, sy, sz], spin, colour (lin rgb), groundY, o = { bounce, g, metal, rough, hot })
    add(x, y, z, vx, vy, vz, t0, life, sc, spin, col, gy, o = {}) {
      const i = AL.alloc(t0 + life); born++;
      const q = i * 4;
      B0[q] = x; B0[q + 1] = y; B0[q + 2] = z; B0[q + 3] = t0;
      B1[q] = vx; B1[q + 1] = vy; B1[q + 2] = vz; B1[q + 3] = life;
      B2[q] = sc[0]; B2[q + 1] = sc[1]; B2[q + 2] = sc[2]; B2[q + 3] = spin;
      B3[q] = rnd() - 0.5; B3[q + 1] = rnd() - 0.5; B3[q + 2] = rnd() - 0.5; B3[q + 3] = gy;
      B4[q] = col[0]; B4[q + 1] = col[1]; B4[q + 2] = col[2]; B4[q + 3] = o.bounce !== undefined ? o.bounce : 0.3;
      B5[q] = o.g !== undefined ? o.g : 1; B5[q + 1] = o.metal || 0; B5[q + 2] = o.rough !== undefined ? o.rough : 0.8; B5[q + 3] = o.hot || 0;
    },
    upload() { sent += addSpans(att, AL.flush(), cap); geo.instanceCount = AL.top(); mesh.visible = geo.instanceCount > 0; },
    get drawn() { return geo.instanceCount; },
    alive(now) { let c = 0; for (let i = 0; i < cap; i++) { const a = now - B0[i * 4 + 3]; if (a >= 0 && a < B1[i * 4 + 3]) c++; } return c; },
    clear() { B1.fill(0); for (const b of att) { b.clearUpdateRanges(); b.needsUpdate = true; } AL.clear(); geo.instanceCount = 0; },
    dispose() { geo.dispose(); mat.dispose(); base.dispose(); },
  };
}
