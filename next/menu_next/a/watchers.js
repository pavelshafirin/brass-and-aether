// The forest as the Concord sees it: something is watching. Archers stand still among the trunks and up on the boughs
// (dark-cloaked, only found on a second look), eyes catch the last light and blink, a wolf's back moves behind the
// ferns, lanterns and motes hang deep inside, mist lies on the water and between the trees, and shafts of light come
// down through the canopy. Rune-stones, toadstool rings and fallen trunks with fungi scatter the edge. From the
// Court's own side the same things are home: the lanterns light its paths, the watchers are its own.
import * as THREE from 'three';
import * as WOOD from './models/wood.js';
import { rigSource, unitScale } from './cast.js';
import { standIn } from '../../view3d/actors.js';
import { SITE, riverX, riverW, PATH_V, inCourtPlace, COURT_GLADES, STAGES, inStage } from './layout.js';
import { FADE_S, shownOf } from './fade.js';
import { makeWires } from './wires.js';

const TAU = Math.PI * 2;
// Where the giants stand: forward at the water along the Court's bank, a dead white one now and then. Fixed by the
// layout alone, so forest.js can keep its own trees off these spots before the giants are placed.
export function giantSpots() {
  const R = rng(4242), out = [];
  // (the elders of view3d/env: 14 to 21 tiles tall with crowns as wide, so they stand well apart, their trunks a few
  // tiles back from the water; none south of the broken bridge, where from the home view, looking up the river from
  // the south, the nearest stood as tall as the frame and walled off the Court's half of it)
  for (let z = -80; z < -2; z += 12 + R() * 6) {
    const e = 5 + R() * 4, x = riverX(z) + riverW(z) + e, k = R(), kind = k < 0.18 ? 'elder_ghost' : k < 0.42 ? 'elder_split' : k < 0.62 ? 'elder_leaning' : 'elder_buttress';
    if (Math.hypot(x - SITE.wolves.x, z - SITE.wolves.z) < 5 || Math.hypot(x - SITE.moonwell.x, z - SITE.moonwell.z) < 8 || inCourtPlace(x, z, 5) || COURT_GLADES.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < gr + 11)) continue;   // (an elder's crown is ten tiles across: none over a Court page's view)
    out.push({ kind, x, z, s: 0.8 + R() * 0.15, yaw: Math.PI + (R() - 0.5) * 0.9 });
  }
  // and deeper in, where the wood closes over: more of them, their crowns over the ordinary trees
  for (let i = 0; i < 9; i++) { const z = -90 + i * 13 + R() * 6, x = riverX(z) + riverW(z) + 16 + R() * 22, k = R();
    if (Math.hypot(x - SITE.grove.x, z - SITE.grove.z) < 12 || Math.hypot(x - SITE.moonwell.x, z - SITE.moonwell.z) < 9 || inCourtPlace(x, z, 5) || COURT_GLADES.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < gr + 11)) continue;   // (an elder's crown is ten tiles across: none over a Court page's view)
    out.push({ kind: k < 0.15 ? 'elder_ghost' : k < 0.45 ? 'elder_split' : 'elder_buttress', x, z, s: 0.8 + R() * 0.2, yaw: R() * 6.28, deep: true }); }
  return out;
}
export const STONES = { x: 0, z: 0 };
// the wood's kinds, asked for at the start of the boot (main.js)
// (the wood's own props need nothing from the game's data: main.js asks for them first of all)
export function woodOwnKinds(rigs) { return Promise.all(Object.keys(WOOD).map((k) => rigs.load(k, WOOD[k], { src: new URL('./models/wood.js', import.meta.url).href, scale: 1.6, lodPx: [500, 90] }))); }
export function woodKinds(rigs, data) {
  return Promise.all([woodOwnKinds(rigs),
    rigs.load('m:archer', rigSource('archer', data, standIn).load, { kind: rigSource('archer', data, standIn).kind, kindId: 'archer', scale: unitScale('archer', data), lodPx: [240, 40] }),
    rigs.load('m:wolf', rigSource('wolf', data, standIn).load, { kind: rigSource('wolf', data, standIn).kind, kindId: 'wolf', scale: unitScale('wolf', data), lodPx: [240, 40] })]);
}
export async function makeWatchers(ctx, rigs, stage, data) {
  const { heightAt: H, glows } = ctx, R = rng(77), bank = (z) => riverX(z) + riverW(z);
  const trees = ctx.trees.trees, group = new THREE.Group(); group.name = 'watchers';
  // (only the wood's own props are waited for: the archers and the wolf are drawn when their bakes arrive, which on an
  // empty cache is long after the first picture)
  woodKinds(rigs, data).catch(() => {}); await Promise.all(Object.keys(WOOD).map((k) => rigs.load(k)));
  // (the giants themselves are forest.js's: the elders of view3d/env)
  // ---- the archers: still, among the trunks nearest the water, a few standing on the low boughs of big trees
  const archers = [], GI = giantSpots();
  const near = (x, z, r) => trees.filter((t) => Math.abs(t.x - x) < r && Math.abs(t.z - z) < r);
  for (let z = -46; z < 44; z += 6 + R() * 5) {
    const x = bank(z) + 2.4 + R() * 3.5, big = near(x, z, 3).sort((a, b) => b.s - a.s)[0];
    let px = x, pz = z, py = H(x, z);
    // on a bough: beside the trunk of a big tree, a third of the way up
    // or between the root fins of a giant, half hidden by them
    const gi = GI.find((g) => Math.abs(g.z - z) < 4); if (gi && R() < 0.6) { const a = Math.PI + (R() - 0.5) * 1.4; px = gi.x + Math.cos(a) * 2.2; pz = gi.z + Math.sin(a) * 2.2; py = H(px, pz); }
    archers.push(rigs.add('m:archer', { x: px, y: py, z: pz, yaw: -Math.PI / 2 + (R() - 0.5) * 0.6, team: 0x2c3a2a, phase: R(), clip: 'idle', rate: 0.2 }));
  }
  // each archer has a tell for the second look: now and then a glint (an arrowhead, an eye) and breath in the cold
  const tells = archers.map((a) => [a.x, a.y + 0.62 * unitScale('archer', data), a.z]);
  tells.forEach(([x, y, z], i) => ctx.smoke.tie(ctx.smoke.add(x - 0.1, y, z, { rate: 0.18, life: 2.2, rise: 0.12, size: [0.04, 0.28], spread: 0.03, dark: 0, alpha: 0.1 }), archers[i]));
  // ---- the wolf behind the ferns: walks the edge slowly one way and back again
  const prowl = rigs.add('m:wolf', { team: 0x5e3a58, clip: 'walk', phase: 0 });
  const pz0 = -10, pz1 = 12;
  function prowlAt(t) {
    const L = pz1 - pz0, sp = 0.55, c = (t * sp) % (2 * L), back = c > L, s = back ? 2 * L - c : c, z = pz0 + s, x = bank(z) + 5.2 + Math.sin(z * 0.4) * 0.8;
    prowl.x = x; prowl.z = z; prowl.y = H(x, z); prowl.yaw = back ? Math.PI : 0;
    const k = rigs.kinds.get('m:wolf'); if (k) { const w = k.kind.clips.walk; prowl.phase = w ? (s / (w.dist || 1.4) / unitScale('wolf', data)) % 1 : null; }
  }
  // ---- rune-stones, toadstool rings, fallen trunks, lanterns, crystals along the edge and round the Grove
  const props = [];
  for (let i = 0; i < 90; i++) {
    const z = -70 + R() * 130, x0 = bank(z) + 1.5 + Math.pow(R(), 1.6) * 16, kind = ['runestone', 'toadstools', 'toadstools', 'fungus', 'lantern', 'menhir', 'crystals'][(R() * 7) | 0];
    // (none inside the grown palisade's briar, furnish.js, from 6 to 8 past the bank: one set in it showed only its tips
    // above the dark core, white crystals hanging in the air in the Codex, owner's note 195; moved into the wood behind)
    const w0 = bank(z) + 5.6, x = x0 > w0 && x0 < w0 + 2.8 ? w0 + 2.8 + (x0 - w0) * 0.5 : x0;
    if (Math.hypot(x - SITE.grove.x, z - SITE.grove.z) < 7 || Math.hypot(x - SITE.moonwell.x, z - SITE.moonwell.z) < 4 || inStage(x, z, 0.5)) continue;
    props.push(rigs.add(kind, { x, y: H(x, z) - 0.03, z, yaw: R() * TAU, team: 0x6a4a8a, shadow: kind !== 'toadstools' }));
  }
  for (const [x, z] of PATH_V) props.push(rigs.add('lantern', { x: x - 1.2, y: H(x - 1.2, z), z, yaw: R() * TAU, team: 0x6a4a8a }));
  // (each light tied to its prop: left out with it, fade.js shownOf)
  for (const inst of props) { const K = rigs.kinds.get(inst.key); for (const l of K.lights) { const w = rigs.worldOf(K, inst, l); glows.tie(glows.add(w.x, w.y, w.z, l.color || 0x9dffb0, 0.5 * 1.6, inst.key === 'lantern' ? 4 : 1), inst); } }   // (a lantern's light a bud in its cage, fx.js kind 4)
  // ---- motes and wisps deep in the wood
  for (let i = 0; i < 160; i++) { const z = -80 + R() * 150, x = bank(z) + 4 + R() * 22; glows.add(x, H(x, z) + 0.4 + R() * 3, z, R() < 0.7 ? 0x9dffb0 : 0xd8c0ff, 0.12 + R() * 0.2, 2); }
  // ---- eyes in the dark between the trunks: a pair each, blinking, now and then gone
  const eyes = [];
  for (let i = 0; i < 46; i++) { const z = -50 + R() * 100, x = bank(z) + 3 + R() * 10; eyes.push(x, H(x, z) + 0.35 + R() * 0.7, z, R(), R() < 0.6 ? 0 : 1); }
  const eg = new THREE.BufferGeometry(), ep = [], es = [];
  for (let i = 0; i < eyes.length; i += 5) for (const side of [-1, 1]) { ep.push(eyes[i], eyes[i + 1], eyes[i + 2]); es.push(eyes[i + 3], side, eyes[i + 4]); }
  for (const [x, y, z] of tells) { ep.push(x, y, z); es.push(R(), 0, 2); }
  eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.setAttribute('aE', new THREE.Float32BufferAttribute(es, 3));
  const EU = { uTime: { value: 0 }, uGlow: { value: 1 }, uH: { value: 1080 } };
  const eyeM = new THREE.ShaderMaterial({ uniforms: EU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aE; uniform float uTime, uH; varying float vA; varying vec3 vC;
      void main(){ vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec4 mv = viewMatrix * vec4(position + right * aE.y * 0.06, 1.0); gl_Position = projectionMatrix * mv;
        float ph = fract(uTime * 0.045 + aE.x * 7.0); float open = step(ph, 0.62) * (1.0 - step(0.5, fract(uTime * 0.31 + aE.x * 13.0)) * step(0.93, fract(uTime * 0.7 + aE.x * 3.0)));
        vA = open; vC = aE.z > 0.5 ? vec3(0.75, 1.0, 0.7) : vec3(1.0, 0.62, 0.2);
        if (aE.z > 1.5) { float g = fract(uTime * 0.06 + aE.x * 11.0); vA = smoothstep(0.955, 0.97, g) * (1.0 - smoothstep(0.975, 0.99, g)); vC = vec3(1.0, 0.95, 0.8) * 1.6; }
        gl_PointSize = clamp(uH * 0.0035 * 30.0 / -mv.z, 1.5, 5.0); }`,
    fragmentShader: `uniform float uGlow; varying float vA; varying vec3 vC; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(d)) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * a * (0.6 + uGlow * 1.6), a); }` });
  const eyePts = new THREE.Points(eg, eyeM); eyePts.frustumCulled = false; group.add(eyePts);
  // ---- mist on the water and between the trunks: soft drifting sheets facing the camera
  const mistTex = puffTex(), MU = { uTime: { value: 0 }, uCol: { value: new THREE.Color(0x8a90a8) }, map: { value: mistTex }, uA: { value: 1 }, uCP: { value: new THREE.Vector3() }, uCC: { value: new THREE.Vector3() }, uCR: { value: 0 }, uCF: { value: 0 } };
  const N = ctx.low ? 200 : 560, mg = new THREE.InstancedBufferGeometry(); mg.copy(new THREE.PlaneGeometry(1, 1));
  // in layers (lying on the ground between the trunks, at head height, among the lower boughs), so the depth of the
  // wood reads; the ground layer long and low and reaching well in, and banks of it lying in the glades
  const mo = new Float32Array(N * 4), ms = new Float32Array(N * 2), GL = COURT_GLADES.concat([[SITE.moonwell.x, SITE.moonwell.z, 5.2], [STAGES.court.x, STAGES.court.z, STAGES.court.r]]);
  let n = 0;
  for (let i = 0; i < N; i++) { const kind = R(), z = -90 + R() * 190;
    let x, y, w, h;
    if (kind < 0.22) { x = riverX(z) + (R() - 0.5) * riverW(z) * 2; y = Math.max(H(x, z), -0.6) + 0.25 + R() * 0.5; w = 3 + R() * 6; h = 0.8 + R() * 1.4; }
    else if (kind < 0.62) { x = bank(z) + 1 + Math.pow(R(), 0.8) * 34; y = H(x, z) + 0.15 + R() * 0.35; w = 6 + R() * 7; h = 0.6 + R() * 0.8; }
    else if (kind < 0.72) { const [gx, gz, gr] = GL[(R() * GL.length) | 0], a = R() * Math.PI * 2, r = gr * (0.3 + R() * 0.8), zz = gz + Math.sin(a) * r; x = gx + Math.cos(a) * r;
      mo.set([x, H(x, zz) + 0.2 + R() * 0.5, zz, R()], n * 4); ms.set([8 + R() * 6, 1.0 + R() * 1.2], n * 2); n++; continue; }
    else { x = bank(z) + R() * 22; y = H(x, z) + 0.25 + [1.4, 3.2][(R() * 2) | 0] + R() * 0.6; w = 3 + R() * 6; h = 0.8 + R() * 1.4; }
    // (the Moonwell's glade: only a ground mist, so the well is seen clearly)
    if (Math.hypot(x - SITE.moonwell.x, z - SITE.moonwell.z) < 8 && y - H(x, z) > 1) continue;
    mo.set([x, y, z, R()], n * 4); ms.set([w, h], n * 2); n++; }
  mg.setAttribute('aO', new THREE.InstancedBufferAttribute(mo, 4)); mg.setAttribute('aS', new THREE.InstancedBufferAttribute(ms, 2)); mg.instanceCount = n;
  const mistM = new THREE.ShaderMaterial({ uniforms: MU, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec4 aO; attribute vec2 aS; uniform float uTime; uniform vec3 uCP, uCC; uniform float uCR, uCF; varying vec2 vUv; varying float vA;
      void main(){ vUv = uv; vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 c = aO.xyz + vec3(sin(uTime * 0.03 + aO.w * 20.0) * 1.5, 0.0, cos(uTime * 0.025 + aO.w * 9.0) * 1.2);
        vec3 p = c + right * position.x * aS.x + vec3(0.0, 1.0, 0.0) * position.y * aS.y;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float zc = -(viewMatrix * vec4(c, 1.0)).z;   // (the sheet's middle: the whole sheet fades and folds as one)
        vA = smoothstep(2.0, 9.0, zc) * (1.0 - smoothstep(48.0, 75.0, zc)) * (0.5 + 0.5 * sin(uTime * 0.05 + aO.w * 30.0));
        // (none across the Codex's line of sight: a sheet near the line from its lens to its subject fades out, and the
        // clearing itself comes and goes over a quarter of a second, uCF, so the mist never pops)
        if (uCF > 0.0) { vec3 ab = uCC - uCP; float k = clamp(dot(c - uCP, ab) / dot(ab, ab), 0.0, 1.15); vA *= mix(1.0, smoothstep(uCR + aS.x * 0.5, uCR + aS.x * 0.5 + 2.5, length(uCP + ab * k - c)), uCF); }
        // (a sheet too faint to see, too near, too far or breathing out, is folded to nothing: it costs no pixels. Far off
        // the fog shader's own wood mist carries the depth, so the sheets are only for the near and middle distance.)
        if (vA < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uCol; uniform float uA; varying vec2 vUv; varying float vA;
      void main(){ float a = texture2D(map, vUv).a * vA * 0.3 * uA; if (a < 0.003) discard; gl_FragColor = vec4(uCol, a); }` });
  const mist = new THREE.Mesh(mg, mistM); mist.frustumCulled = false; mist.renderOrder = 2; group.add(mist);
  // ---- shafts of light down through the canopy at the edge: long soft additive blades, turned about their own
  // axis to face the camera
  // (at the edge, and down into the glades where the canopy opens: the light comes down through the mist there)
  const NS = 18 + GL.length * 3, sg = new THREE.InstancedBufferGeometry(); sg.copy(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0));
  const so = new Float32Array(NS * 4), sd = new Float32Array(NS * 4);
  for (let i = 0; i < NS; i++) { let x, z; if (i < 18) { z = -40 + R() * 80; x = bank(z) + 2 + R() * 9; } else { const [gx, gz, gr] = GL[(i - 18) % GL.length], a = R() * Math.PI * 2, r = gr * (0.2 + R() * 0.7); x = gx + Math.cos(a) * r; z = gz + Math.sin(a) * r;
      // (none on the Codex stage's camera side: a blade of light between the lens and the subject)
      if (gx === STAGES.court.x) { const b = STAGES.court.az + Math.PI; x = gx + Math.sin(b + (R() - 0.5) * 1.6) * (gr * (0.7 + R() * 0.5)); z = gz + Math.cos(b + (R() - 0.5) * 1.6) * (gr * (0.7 + R() * 0.5)); } }
    const top = H(x, z) + 7 + R() * 3; so.set([x, top, z, R()], i * 4); sd.set([0.35 + R() * 0.25, -1, -0.15 + R() * 0.3, 0.5 + R() * 0.9], i * 4); }
  sg.setAttribute('aO', new THREE.InstancedBufferAttribute(so, 4)); sg.setAttribute('aD', new THREE.InstancedBufferAttribute(sd, 4)); sg.instanceCount = NS;
  const SU = { uTime: { value: 0 }, uCol: { value: new THREE.Color(0xb8d8ff) }, uA: { value: 1 } };
  const shaftM = new THREE.ShaderMaterial({ uniforms: SU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 aO, aD; uniform float uTime; varying vec2 vUv; varying float vA;
      void main(){ vUv = uv; vec3 ax = normalize(aD.xyz); vec3 toC = normalize(cameraPosition - aO.xyz); vec3 side = normalize(cross(ax, toC));
        float L = 9.0; vec3 p = aO.xyz + ax * (-position.y) * L + side * position.x * aD.w;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vA = 0.6 + 0.4 * sin(uTime * 0.2 + aO.w * 20.0); }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA; varying vec2 vUv; varying float vA;
      void main(){ float e = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x); float l = smoothstep(1.0, 0.75, vUv.y) * smoothstep(0.0, 0.5, vUv.y);
        float a = e * e * l * vA * 0.05 * uA; gl_FragColor = vec4(uCol * a, a); }` });
  const shafts = new THREE.Mesh(sg, shaftM); shafts.frustumCulled = false; shafts.renderOrder = 3; group.add(shafts);
  // (only for eyes outside the wood: from among the trees, the Court's own pages, it would be a dark veil over the view)
  let curtain = null;
  // ---- the dark between the trunks: a long soft curtain a few tiles inside the tree line, black-green at the foot and
  // fading upward, so behind the first trunks there is no seeing further in (fog then softens it with distance)
  // (open where the Court's Codex stage's glade comes down to the river: the camera looks in through it)
  { const pos = [], colA = [], idx = []; let n = 0, gap = (z) => Math.min(1, Math.max(0, (Math.abs(z - STAGES.court.z) - 7) / 6));
    for (let z = -100; z <= 80; z += 2) for (const [d, h] of [[6.5, 7], [11, 10]]) {
      const x = bank(z) + d + Math.sin(z * 0.3) * 1.2, y = H(x, z) - 0.3;
      pos.push(x, y, z, x, y + h, z); colA.push(0.02, 0.035, 0.03, (d < 8 ? 0.9 : 1) * gap(z), 0.02, 0.035, 0.03, 0);
      if (z > -100) { const a = n - 4, b = n - 3, c = n, e = n + 1; idx.push(a, c, b, b, c, e); } n += 2;
    }
    // the two curtains are interleaved by z: re-index them as two strips
    const strip = (o) => { const ii = []; for (let k = 0; k < (n / 4) - 1; k++) { const a = k * 4 + o, b = a + 1, c = a + 4, e = c + 1; ii.push(a, c, b, b, c, e); } return ii; };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 4)); g.setIndex(strip(0).concat(strip(2)));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.renderOrder = 1; m.frustumCulled = false; m.userData.noAO = true; group.add(m); curtain = m; }
  // ---- a ring of standing stones in a clearing a little way in, a faint light in the middle
  { const cx = bank(-24) + 9, cz = -24; STONES.x = cx; STONES.z = cz;
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = cx + Math.cos(a) * 2.6, z = cz + Math.sin(a) * 2.6; rigs.add('menhir', { x, y: H(x, z) - 0.05, z, yaw: -a + Math.PI / 2, team: 0x6a4a8a }); }
    glows.add(cx, H(cx, cz) + 0.6, cz, 0x9fd8ff, 1.6, 1); glows.add(cx, H(cx, cz) + 1.4, cz, 0xb8a0ff, 0.9, 2); }
  // ---- a spider's web strung between two trunks near the edge, and a cocoon hanging below a bough
  const hung = [];
  { const wx = bank(31) + 3.2, wz = 31, wy = H(wx, wz) + 2.2, pts = [], R2 = rng(91), spokes = 13, rings = 9, rad = 1.6;
    const at = (a, r) => [wx, wy + Math.sin(a) * r, wz + Math.cos(a) * r];
    for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU; pts.push(...at(a, 0.05), ...at(a, rad * (0.9 + R2() * 0.2))); }
    for (let k = 1; k <= rings; k++) for (let i = 0; i < spokes; i++) { const a = i / spokes * TAU, b = (i + 1) / spokes * TAU, r = rad * k / rings; pts.push(...at(a, r * (0.95 + R2() * 0.1)), ...at(b, r * (0.92 + R2() * 0.1))); }
    pts.push(...at(1.2, rad), wx, wy + 2.6, wz + 1.6, ...at(-1.9, rad), wx, wy - 2.2, wz - 1.4);
    // (threads as ribbons that fade as they thin, wires.js: gl lines crawled)
    const web = makeWires(pts, { color: 0xb8c8d8, width: 0.006, opacity: 0.45 }); group.add(web);
    const coc = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8).scale(0.22, 0.55, 0.22), new THREE.MeshStandardMaterial({ color: 0xa8a898, roughness: 0.9 }));
    coc.position.set(wx + 0.6, wy - 0.4, wz - 2.4); group.add(coc);
    const thread = makeWires([wx + 0.6, wy + 2.4, wz - 2.4, wx + 0.6, wy + 0.15, wz - 2.4], { color: 0xb8c8d8, width: 0.006, opacity: 0.45 }); group.add(thread);
    // (the web hangs from the trunks nearest its two anchors and the cocoon from the bough over it: where the Codex's
    // line of sight leaves one of them out, the web, the cocoon and its thread go with it, fade.js shownOf)
    const trunk = (x, z) => trees.reduce((b, t) => (Math.hypot(t.x - x, t.z - z) < Math.hypot(b.x - x, b.z - z) ? t : b), trees[0]);
    hung.push({ parts: [web], by: [trunk(wx, wz + 1.6), trunk(wx, wz - 1.4)] }, { parts: [coc, thread], by: [trunk(wx + 0.6, wz - 2.4)] }); }
  // ---- will-o'-the-wisps drifting at the edge and over the water's margin
  for (let i = 0; i < 24; i++) { const z = -60 + R() * 110, x = bank(z) - 1 + R() * 8; glows.add(x, H(x, z) + 0.8 + R() * 1.2, z, R() < 0.5 ? 0x9dffd0 : 0xa8c8ff, 0.45 + R() * 0.3, 2); }
  // ---- a shape that crosses a gap between the trunks every so often and is gone
  const shade = rigs.add('m:archer', { team: 0x101410, clip: 'walk', hidden: true, shadow: false });
  function shadeAt(t) {
    const P = 23, c = t % P, z0 = 4, x = bank(z0) + 7;
    if (c > 4.5) { shade.hidden = true; return; }
    // (it comes out of the dark and goes back into it, never popping: faded in and out at the ends of its crossing)
    const k = c / 4.5; shade.hidden = false; shade.op = Math.min(1, k / 0.18, (1 - k) / 0.18); shade.x = x + Math.sin(k * 3) * 0.3; shade.z = z0 - 3 + k * 6; shade.y = H(shade.x, shade.z); shade.yaw = 0; shade.phase = (k * 6 / 1.6) % 1;
  }
  stage.scene.add(group);
  let coneOn = false, coneT = 0;
  const api = {
    archers, prowl, group,
    // the Codex's line of sight ({ p, c, r } or null): the mist keeps off it (muster.js)
    // (the last line of sight is kept while the clearing fades back, update())
    keepClear(cone) { coneOn = !!cone; if (cone) { MU.uCR.value = cone.r; MU.uCP.value.copy(cone.p); MU.uCC.value.copy(cone.c); } },
    update(t, L) {
      { const dt = Math.min(0.1, Math.max(0, t - coneT)); coneT = t; MU.uCF.value = Math.max(0, Math.min(1, MU.uCF.value + (coneOn ? 1 : -1) * dt / FADE_S)); }
      prowlAt(t); shadeAt(t);
      for (const h of hung) { const on = h.by.every((o) => shownOf(o) > 0.5); for (const m of h.parts) m.visible = on; }
      if (curtain) { const c = stage.camera.position; curtain.visible = c.x < bank(c.z) + 3; }
      EU.uTime.value = t; EU.uGlow.value = L.glow; EU.uH.value = stage.H;
      MU.uTime.value = t; MU.uCol.value.copy(L.fogE).lerp(L.sky, 0.3).multiplyScalar(0.9 + L.night * 0.2); const cIn = stage.camera.position.x > bank(stage.camera.position.z) + 3;
      // (by day only a thin haze over the water; seen from inside the wood, the Court's own pages, the camera looks
      // through dozens of sheets and by day they laid a milky veil over the whole view: thinner there until dusk)
      MU.uA.value = (0.1 + 0.9 * L.night) * (cIn ? 0.3 + 0.7 * L.night : 1);
      SU.uTime.value = t; SU.uCol.value.setRGB(0.6, 0.8, 1.0).lerp(new THREE.Color(L.sun), 1 - L.night); SU.uA.value = 0.6 + L.glow * 0.8;
    },
  };
  ctx.watchers = api;
  return api;
}
function puffTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) { const x = 20 + Math.random() * 88, y = 40 + Math.random() * 48, r = 14 + Math.random() * 26, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); return t;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
