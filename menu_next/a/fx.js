// Things made of light and air, each a single draw call however many there are: smoke and steam from every chimney
// and stack (camera-facing quads whose whole life is computed in the vertex shader from the time, so nothing is
// updated per particle on the CPU), halos round lamps and fey lights, fireflies, and drifting mist over the river.
import * as K from '../../view3d_demo/kit.js';
import { shownOf } from './fade.js';
const THREE = K.THREE;

// ---- smoke. add(x, y, z, o) puts a source; o: { rate (puffs a second), life (s), rise (tiles/s), size [start, end],
// spread, color (sRGB hex, of the smoke in daylight), dark (0..1: coal smoke 1, steam 0), alpha }
export function makeSmoke() {
  const src = [], ties = [], range = [];
  const api = {
    // (returns the source's number, for tie)
    add(x, y, z, o = {}) { return src.push({ x, y, z, rate: o.rate || 2.5, life: o.life || 7, rise: o.rise || 0.55, s0: (o.size || [0.4, 3])[0], s1: (o.size || [0.4, 3])[1], spread: o.spread || 0.25, dark: o.dark === undefined ? 0.7 : o.dark, alpha: o.alpha || 0.55 }) - 1; },
    // a source tied to what it rises from (a chimney's house): left out with it (fade.js shownOf)
    tie(si, owner) { if (si != null && owner) ties.push([si, owner, -1]); },
    // (for the orphan check, tools/orphans.js: every source, and which are tied to what)
    sources: () => src.map((s, i) => ({ x: s.x, y: s.y, z: s.z, i, owner: (ties.find((t) => t[0] === i) || [])[1] || null, on: !api.aS || !range[i] || api.aS.array[range[i][0] * 4 + 3] > 0 })),
    build() {
      // one quad per puff slot: a source with rate r and life l keeps r * l puffs alive (its alpha in hundredths is
      // packed over its darkness in aQ.w)
      const P = [], S = [], Q = [];
      src.forEach((s, si) => { const n = Math.max(3, Math.round(s.rate * s.life)); range[si] = [P.length / 3, n]; for (let i = 0; i < n; i++) { P.push(s.x, s.y, s.z); S.push(s.life, s.rise, s.s0, s.s1); Q.push(i / n, si * 7.31 + i * 0.137, s.spread, Math.min(s.dark, 0.99) + Math.round(s.alpha * 100)); } });
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 3));
      g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4));
      g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(Q), 4));
      g.instanceCount = P.length / 3;
      const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.35, 0, 0.12) }, uSun: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Color() }, uTown: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uTex: { value: K.tex('soft') } }]);
      const m = new THREE.ShaderMaterial({ uniforms: U, fog: true, transparent: true, depthWrite: false,
        vertexShader: `attribute vec3 aP; attribute vec4 aS, aQ; uniform float uTime; uniform vec3 uWind; varying float vA, vK, vDark; varying vec2 vUv; varying vec3 vSide; varying float vSeed, vAl;
          #include <fog_pars_vertex>
          float h(float n){ return fract(sin(n) * 43758.5453); }
          void main(){
            float life = aS.x, x = uTime / life + aQ.x, gen = floor(x), k = x - gen, age = k * life, sd = aQ.y + gen * 1.731;
            // rises, slowing as it cools, and is carried off by the wind ever more as it climbs
            vec3 p = aP + vec3((h(sd) - 0.5) * aQ.z * age, aS.y * (age - age * age / (life * 2.4)), (h(sd + 1.3) - 0.5) * aQ.z * age) + uWind * age * age * 0.12 + uWind * age * 0.4;
            float sz = mix(aS.z, aS.w, sqrt(k)) * (0.8 + h(sd + 2.1) * 0.4);
            vec4 mvPosition = viewMatrix * vec4(p, 1.0);
            // (an aging puff is drawn out along its own track, the way it is going on the screen, and narrower across
            // it: smoke shears out into streaks as the wind takes it. Round puffs of one size let go at a steady rate read,
            // over the works' stacks, as a string of balls of cotton wool however soft each one was; drawn out they overlap
            // along the column into one plume that thins and tears at its end. A young puff, near the stack, stays round)
            vec3 vel = vec3(0.0, aS.y * (1.0 - age / (life * 1.2)), 0.0) + uWind * (age * 0.24 + 0.4);
            vec2 dv = (viewMatrix * vec4(vel, 0.0)).xy; float dl = length(dv);
            float a = (dl > 1e-4 ? atan(dv.y, dv.x) : h(sd + 3.3) * 6.28) + (h(sd + 3.3) - 0.5) * 0.5 + age * (h(sd + 4.4) - 0.5) * 0.15;
            // (drawn out further as it ages: at the old 1.6 each puff was still an oval and the column a row of soft lumps
            // at dusk; real smoke from a stack shears into a thin leaning ribbon a few puff-widths along the wind)
            float st = 1.0 + k * 2.8 * aQ.z / (aQ.z + 0.06);
            vec2 c = vec2(cos(a), sin(a)), q = position.xy * vec2(st, 1.0 / sqrt(st));
            mvPosition.xy += vec2(q.x * c.x - q.y * c.y, q.x * c.y + q.y * c.x) * sz;
            gl_Position = projectionMatrix * mvPosition;
            vUv = position.xy + 0.5; vK = k; vAl = floor(aQ.w) / 100.0; vDark = aQ.w - floor(aQ.w); vSeed = fract(sd * 0.137);
            // (thinning all the way up as it spreads, not whole to a third of its life and then gone: a column that holds
            // its density up to its full width reads as a solid lump)
            vA = smoothstep(0.0, 0.06, k) * pow(1.0 - k, 1.7);
            vSide = transpose(mat3(viewMatrix)) * normalize(vec3(q * 0.55, 0.8));   // (a flat puff's normal: a round one shaded each puff as a lit ball)
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform sampler2D uTex; uniform vec3 uSun, uSunDir, uAmb, uTown, uSky; varying float vA, vK, vDark; varying vec2 vUv; varying vec3 vSide; varying float vSeed, vAl;
          #include <fog_pars_fragment>
          float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
          void main(){
            // a puff is not a disc: its soft round falloff is eaten into by two octaves of noise (its own, drifting as it
            // ages), so the column reads as torn wisps that thin out
            vec2 q = vUv * 2.6 + vec2(vSeed * 13.1, vSeed * 7.7 - vK * 1.5);
            float wisp = vn(q) * 0.65 + vn(q * 2.3 + 4.0) * 0.35;
            float t = texture2D(uTex, vUv).a * smoothstep(0.32 + vK * 0.34, 0.85, wisp + texture2D(uTex, vUv).a * 0.3); if (t * vA < 0.004) discard;
            // the side of the puff toward the low sun is lit warm, softly: smoke is lit through, not a solid with a
            // shadowed side (lit hard from one side, every puff modelled as a ball and a wood fire's column read as cotton
            // wool); coal smoke is dark and goes grey as it thins
            float lit = max(dot(normalize(vSide), uSunDir), 0.0);
            vec3 base = mix(vec3(0.78, 0.78, 0.8), mix(vec3(0.16, 0.15, 0.16), vec3(0.5, 0.5, 0.52), vK), vDark);
            // (the sky's and the low sun's colour taken only faintly: thin smoke is grey, lit a little warmer on the sun's
            // side; at dusk, lit by the pink-lilac sky at full, every plume was a soft pink-lilac lump brighter than the
            // hillside it stood against)
            float up = normalize(vSide).y;
            vec3 Li = uAmb + uSun * (0.42 + lit * 0.5) + uSky * max(up, 0.0);
            Li = mix(vec3(dot(Li, vec3(0.2126, 0.7152, 0.0722))), Li, 0.3);
            vec3 col = base * Li;
            // lit warm from below by the town's lamps and fires at night
            col += base * uTown * max(-up, 0.0) * (1.0 - vK * 0.7);
            gl_FragColor = vec4(col, t * vA * vAl * mix(1.0, 1.25, vDark));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }` });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
      api.mesh = mesh; api.U = U; api.aS = g.attributes.aS;
      return mesh;
    },
    // (a tied source left out: its puffs drawn at no size; back at its own sizes, scaled by how far its owner is shown)
    untie() { if (!api.aS || !ties.length) return; let ch = false;
      for (const t of ties) { const f = shownOf(t[1]); if (f === t[2]) continue; t[2] = f; ch = true; const [i0, n] = range[t[0]] || [0, 0], s = src[t[0]], a = api.aS.array;
        for (let i = i0; i < i0 + n; i++) { a[i * 4 + 2] = s.s0 * f; a[i * 4 + 3] = s.s1 * f; } }
      if (ch) api.aS.needsUpdate = true; },
    update(t, L, stage) { if (!api.U) return; api.untie(); api.U.uTime.value = t; api.U.uSun.value.copy(L.sun).multiplyScalar(L.sunI * 0.35); api.U.uSunDir.value.copy(stage.sunDir); api.U.uAmb.value.copy(L.sky).multiplyScalar(L.hemiI * 0.45); api.U.uTown.value.setRGB(1.0, 0.55, 0.25).multiplyScalar(0.35 * L.night); api.U.uSky.value.copy(L.sky).multiplyScalar(0.12); },
  };
  (window.SMOKES = window.SMOKES || []).push(api);   // (every smoke, for the orphan check, tools/orphans.js)
  return api;
}

// ---- points of light: lamp halos, fey motes, fireflies. add(x, y, z, color, size, kind): kind 0 a steady lamp,
// 1 a fey light (breathes), 2 a firefly (wanders and blinks), 3 a flame (flickers), 4 a fey lantern (breathes as a fey
// light, but drawn as a lamp is, a small hot core in a faint halo: a fey light's soft round, seen close from the Codex,
// filled its lantern's cage as a pale disc). Brightness follows the night and
// the side's glow (fey lights) through uniforms.
export function makeGlows() {
  const P = [], C = [], S = [], ties = [], stands = new Set();
  const api = window.GLOWS = {
    // (returns the point's number, for tie)
    add(x, y, z, color, size = 0.6, kind = 0) { const c = new THREE.Color(color); P.push(x, y, z); C.push(c.r, c.g, c.b, kind); S.push(size, Math.random() * 100); return P.length / 3 - 1; },
    // a halo tied to what carries its lamp (a house, a lantern post, a bough): left out with it (fade.js shownOf)
    tie(i, owner) { if (i != null && owner) ties.push([i, owner, -1]); },
    // (the same for every point put within r of (x, z) in plan: the lamps of a thing added before the thing itself)
    // (for the orphan check, tools/orphans.js: every point, its kind, whether it is drawn, and what it is tied to)
    points: () => { const own = new Map(ties.map((t) => [t[0], t[1]])); return Array.from({ length: P.length / 3 }, (_, i) => ({ i, x: P[i * 3], y: P[i * 3 + 1], z: P[i * 3 + 2], kind: C[i * 4 + 3], owner: own.get(i) || null, stands: stands.has(i), on: !api.aS || api.aS.array[i * 2] > 0 })); },
    // (a halo whose lamp stands on a post, crook or stone of its own, drawn with it in a batch that is never left out:
    // nothing to tie it to, and the orphan check knows it stands)
    stand(i) { if (i != null) stands.add(i); return i; },
    tieAt(x, z, owner, r = 0.05) { for (let i = 0; i < P.length / 3; i++) if (Math.hypot(P[i * 3] - x, P[i * 3 + 2] - z) < r) api.tie(i, owner); },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2));
      const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uNight: { value: 0.5 }, uGlow: { value: 0.5 }, uH: { value: 1080 }, uTex: { value: K.tex('glow') } }]);
      const m = new THREE.ShaderMaterial({ uniforms: U, fog: true, defines: { MENU_ADDITIVE: 1 }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `attribute vec4 aC; attribute vec2 aS; uniform float uTime, uNight, uGlow, uH; varying vec3 vC; varying float vI, vKind;
          #include <fog_pars_vertex>
          void main(){
            vec3 p = position; float kind = aC.w, ph = aS.y, i = 1.0;
            if (kind > 1.5 && kind < 2.5) { p += vec3(sin(uTime * 0.31 + ph) * 0.9 + sin(uTime * 0.7 + ph * 2.0) * 0.3, sin(uTime * 0.53 + ph * 1.3) * 0.35, cos(uTime * 0.27 + ph) * 0.9);
              i = smoothstep(0.2, 0.9, sin(uTime * 1.1 + ph * 3.0) * 0.5 + 0.5) * uGlow * 1.6 * smoothstep(0.25, 0.7, uNight); }   // (fireflies come out at dusk)
            else if ((kind > 0.5 && kind < 1.5) || kind > 3.5) i = (0.75 + 0.25 * sin(uTime * 1.3 + ph)) * (0.35 + uGlow * 0.9) * (0.3 + 0.7 * uNight);   // (a fey light is faint by day)
            else if (kind > 2.5) i = (0.85 + 0.1 * sin(uTime * 13.0 + ph) + 0.05 * sin(uTime * 23.0 + ph * 2.0)) * (0.4 + uNight * 0.8);
            // (a lamp is lit at dusk by its own lamplighter: each at its own moment as the light fails, out again at dawn)
            else { float th = 0.2 + fract(ph * 0.6180339) * 0.3; i = mix(0.03, 0.3 + uNight * 0.85, smoothstep(th - 0.04, th + 0.04, uNight)); }
            vec4 mvPosition = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            gl_PointSize = aS.x * uH * projectionMatrix[1][1] * 0.5 / max(-mvPosition.z, 0.1);
            // a halo is light scattered in the air round a lamp, so seen close it stays the size of the lamp's own pool, not a balloon
            // (a firefly is a spark: near the lens it stays a few pixels with a faint halo, never a blurred disc across the frame)
            gl_PointSize = min(gl_PointSize, uH * (kind < 0.5 || kind > 3.5 ? 0.035 : kind > 2.5 ? 0.06 : kind > 1.5 ? 0.022 : 0.05));
            vC = aC.rgb; vI = i; vKind = kind;
            #include <fog_vertex>
          }`,
        fragmentShader: `uniform sampler2D uTex; varying vec3 vC; varying float vI, vKind;
          #include <fog_pars_fragment>
          void main(){ float t = texture2D(uTex, gl_PointCoord).a;
            // a lamp or a flame: a small hot core (the mantle or the fire seen through glass) and a faint halo no wider than
            // the lantern, not a soft balloon of light
            if (vKind < 0.5 || vKind > 1.5) { float r = length(gl_PointCoord - 0.5) * 2.0; t = exp(-r * r * 30.0) * 1.6 + pow(max(1.0 - r, 0.0), 3.0) * 0.18; }
            gl_FragColor = vec4(vC * t * vI, 1.0);
            #include <fog_fragment>
            gl_FragColor.rgb *= 1.0 - clamp(length(vFogW - cameraPosition) * 0.004, 0.0, 0.8);
          }` });
      const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 6;
      api.mesh = pts; api.U = U; api.aS = g.attributes.aS; return pts;
    },
    // (a tied halo left out: drawn at no size; back at its own, scaled by how far its owner is shown)
    untie() { if (!api.aS || !ties.length) return; let ch = false; const a = api.aS.array;
      for (const t of ties) { const f = shownOf(t[1]); if (f === t[2] || t[0] * 2 >= a.length) continue; t[2] = f; ch = true; a[t[0] * 2] = S[t[0] * 2] * f; }
      if (ch) api.aS.needsUpdate = true; },
    update(t, L, H) { if (!api.U) return; api.untie(); api.U.uTime.value = t; api.U.uNight.value = L.night; api.U.uGlow.value = L.glow; api.U.uH.value = H; },
  };
  return api;
}

// shared light-giving materials, brightened as the light fails: windows and lamps (warm), fey light (green-white),
// a furnace's glare (orange), the moonwell's water (blue-white)
export function makeLamps() {
  const mk = (color, day, night) => { const m = new THREE.MeshStandardMaterial({ color: 0x15120e, roughness: 0.3, metalness: 0.1, emissive: color, emissiveIntensity: day }); m.userData.r = [day, night]; return m; };
  const L = { window: mk(0xffb45a, 0.4, 2.6), windowDim: mk(0xff9a40, 0.15, 0.9), gas: mk(0xffd08a, 0.8, 5), fire: mk(0xff6a1a, 2.5, 5), fey: mk(0x9dffc8, 0.6, 3.5), moon: mk(0xbfe0ff, 0.8, 3.2), signalR: mk(0xff3a20, 2, 5), signalG: mk(0x5aff9a, 2, 5) };
  // windows, house lamps and gas lamps come on one by one as the light fails and go out one by one at dawn: each lit
  // where its place in the world (a cell of a metre and a half) draws its moment, between the first dimming of the
  // day and dusk; the merged meshes have nothing per window, so the place stands for it (the fog's world position)
  const ON = { value: 0 };
  for (const k of ['window', 'windowDim', 'gas']) {
    const m = L[k];
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLampOn = ON;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLampOn;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        #ifdef USE_FOG
        { vec3 cell = floor(vFogW * 0.7); float th = 0.18 + fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 0.32;
          totalEmissiveRadiance *= mix(0.25, 1.0, smoothstep(th - 0.04, th + 0.04, uLampOn)); }
        #endif`);
    };
    m.customProgramCacheKey = () => 'menu-lamp-on';
  }
  L.update = (Lk) => { ON.value = Lk.night; for (const k in L) if (L[k].userData && L[k].userData.r) { const [d, n] = L[k].userData.r; L[k].emissiveIntensity = K.lerp(d, n, Lk.night) * (k === 'fey' || k === 'moon' ? 0.5 + Lk.glow * 0.7 : 1); } };
  return L;
}

// ---- a moving source's smoke (the train's chimney): puffs are let go where the source is now and then left to
// rise and spread on their own. set(position | null, rate) each frame, then update(t).
export function makeTrail(n = 48) {
  const pos = new Float32Array(n * 3), born = new Float32Array(n).fill(-99), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aB', new THREE.BufferAttribute(born, 1));
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uH: { value: 1080 }, uTex: { value: K.tex('soft') }, uCol: { value: new THREE.Color(0.2, 0.19, 0.2) } }]);
  const m = new THREE.ShaderMaterial({ uniforms: U, fog: true, transparent: true, depthWrite: false,
    vertexShader: `attribute float aB; uniform float uTime, uH; varying float vA;
      #include <fog_pars_vertex>
      void main(){ float age = uTime - aB; vec3 p = position + vec3(0.15, 0.9, 0.05) * age + vec3(0.05, 0.0, 0.02) * age * age;
        vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = (0.4 + age * 0.8) * uH * projectionMatrix[1][1] * 0.5 / max(-mvPosition.z, 0.1);
        vA = age < 0.0 || age > 4.0 ? 0.0 : smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.8, 4.0, age)) * 0.55;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uTex; uniform vec3 uCol; varying float vA;
      #include <fog_pars_fragment>
      void main(){ float t = texture2D(uTex, gl_PointCoord).a * vA; if (t < 0.004) discard; gl_FragColor = vec4(uCol, t);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5;
  let src = null, rate = 0, next = 0, k = 0;
  return { mesh: pts,
    set(p, r) { src = p ? (src || new THREE.Vector3()).copy(p) : null; rate = r; },
    update(t, L, H) { U.uTime.value = t; U.uH.value = H; U.uCol.value.copy(L.sky).multiplyScalar(0.12 * L.hemiI).add(new THREE.Color(L.sun).multiplyScalar(0.06 * L.sunI));
      if (t < next - 1) next = t;
      while (src && rate > 0 && t >= next) { pos.set([src.x, src.y, src.z], k * 3); born[k] = t; k = (k + 1) % n; next += 0.09; g.attributes.position.needsUpdate = true; g.attributes.aB.needsUpdate = true; }
      if (!src) next = t; } };
}

// ---- rooks coming home to roost: a flock wheeling over a centre, each bird a flapping V on its own circle and height,
// the circles drifting so the flock churns; then, a few at a time, they glide down to the ridge they roost on and sit
// there a while before going up again. All in the vertex shader from the time: one draw call, nothing on the CPU.
export function makeBirds(cx, cy, cz, roost, n = 40) {
  const g = new THREE.InstancedBufferGeometry();
  // a bird: two wings, each a thin triangle from the body out to its tip (x: span, z: back)
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.06, -0.32, 0, -0.04, 0, 0, -0.06, 0, 0, 0.06, 0.32, 0, -0.04, 0, 0, -0.06], 3));
  const A = new Float32Array(n * 4); for (let i = 0; i < n; i++) A.set([Math.random() * 6.28, 5 + Math.random() * 9, Math.random(), Math.random()], i * 4);
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
  const U = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uC: { value: new THREE.Vector3(cx, cy, cz) }, uR: { value: new THREE.Vector4(roost[0], roost[1], roost[2], roost[3] || 4) }, uCol: { value: new THREE.Color(0x0c0b0d) } }]);
  const m = new THREE.ShaderMaterial({ uniforms: U, fog: true, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aB; uniform float uTime; uniform vec3 uC; uniform vec4 uR;
      #include <fog_pars_vertex>
      void main(){
        float ph = aB.x, r = aB.y, sp = 0.35 + aB.z * 0.25, t = uTime;
        // wheeling: round the centre, the circle's middle drifting, the height bobbing
        float a = t * sp + ph; vec3 cen = uC + vec3(sin(t * 0.07 + ph) * 3.0, sin(t * 0.13 + ph * 2.0) * 1.5 + aB.w * 4.0, cos(t * 0.05 + ph) * 3.0);
        vec3 p = cen + vec3(cos(a) * r, 0.0, sin(a) * r); vec3 dir = normalize(vec3(-sin(a), 0.0, cos(a)));
        // roosting: each bird spends part of a long cycle sat on the ridge (a line from uR.xyz, uR.w long, along x)
        float cyc = fract(t / 70.0 + aB.w), sit = smoothstep(0.55, 0.62, cyc) * (1.0 - smoothstep(0.9, 0.97, cyc));
        vec3 perch = uR.xyz + vec3((aB.z - 0.5) * uR.w, 0.0, (aB.x - 3.14) * 0.02);
        p = mix(p, perch, sit); dir = normalize(mix(dir, vec3(0.0, 0.0, 1.0), sit));
        // the wings beat, then hold for a glide; folded when sat
        float beat = sin(t * 9.0 + ph * 5.0) * (0.5 + 0.5 * step(0.0, sin(t * 0.8 + ph))) * (1.0 - sit);
        vec3 q = position; q.y += abs(q.x) * beat * 1.6; q.x *= 1.0 - sit * 0.75;
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), dir));
        vec3 w = p + side * q.x + vec3(0.0, q.y, 0.0) + dir * q.z;
        vec4 mvPosition = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uCol;
      #include <fog_pars_fragment>
      void main(){ gl_FragColor = vec4(uCol, 1.0);
        #include <fog_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'birds';
  return { mesh, update(t) { U.uTime.value = t; } };
}

// ---- the town's lights in the river: each light seen in the water at its mirror image under the surface, drawn as a
// tall rippling streak (still water gives a point, a breeze stretches it down the slope of the ripples toward the eye).
// Kept only where the line of sight meets the water within the river's banks (the same riverX / riverW as layout.js,
// written out in GLSL), so nothing shines on the grass. pts: [x, y, z, r, g, b] per light; wy: the water's height.
export function makeRiverLights(pts, wy) {
  const P = [], C = []; for (const p of pts) { P.push(p[0], 2 * wy - p[1], p[2]); C.push(p[3], p[4], p[5], Math.random() * 6.28); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4));
  const U = { uTime: { value: 0 }, uNight: { value: 0.5 }, uH: { value: 1080 }, uWY: { value: wy } };
  // (drawn where the line of sight meets the water, which is the same place on the screen as the mirror image under the
  // river's bed, and tested against the depth there: whatever stands between the eye and the water, a bank, the Court's
  // briar wall, a tree, hides it. Drawn with no depth test, at the image, the streaks hung over the land and the wall in
  // the Codex's close views, owner's note 195)
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aC; uniform float uTime, uNight, uH, uWY; varying vec3 vC; varying float vI, vPh;
      float riverX(float z){ return 4.5 + 4.0 * sin(z * 0.032 + 0.4) + 1.3 * sin(z * 0.087 + 2.1); }
      float riverW(float z){ return 3.2 + 0.6 * sin(z * 0.05 + 1.0); }
      void main(){
        vec3 cam = cameraPosition, p = position; float k = (cam.y - uWY) / max(cam.y - p.y, 1e-3); vec3 hit = cam + (p - cam) * k;
        float inW = step(abs(hit.x - riverX(hit.z)), riverW(hit.z) - 0.25);
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(cam + (hit - cam) * 0.995, 1.0);
        gl_PointSize = clamp(1.2 * uH * projectionMatrix[1][1] * 0.5 / max(-mv.z, 0.1), 2.0, uH * 0.08) * inW;
        vC = aC.rgb; vI = (0.15 + uNight * 0.85) * inW; vPh = aC.w;
      }`,
    fragmentShader: `uniform float uTime; varying vec3 vC; varying float vI, vPh;
      void main(){ vec2 q = gl_PointCoord - 0.5;
        // a narrow column broken into bright ripples that crawl
        float col = exp(-q.x * q.x * 260.0), rip = 0.55 + 0.45 * sin(q.y * 46.0 + uTime * 2.6 + vPh) * sin(q.y * 17.0 - uTime * 1.3 + vPh * 2.0);
        float a = col * rip * smoothstep(0.5, 0.15, abs(q.y)) * vI; if (a < 0.003) discard; gl_FragColor = vec4(vC * a, 1.0); }` });
  const pts3 = new THREE.Points(g, m); pts3.frustumCulled = false; pts3.renderOrder = 4; pts3.name = 'riverlights';
  return { mesh: pts3, update(t, L, H) { U.uTime.value = t; U.uNight.value = L.night; U.uH.value = H; } };
}
