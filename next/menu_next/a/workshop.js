// The engineers' workshop, the Settings page's place: a closed timber shop against the works, dark inside, lit by
// what is in it. The low sun comes through one small window in the south wall and lays a bright patch across the bench
// and the floor, with its shaft visible in the dusty air; a hurricane lamp hangs over the bench; the vertical boiler in
// the corner glows at its firebox door. Everything else is in shadow, lifted only a little by the cool sky light from
// the window.
//
// The scene's sky light (the hemisphere and the environment map) does not know about walls, so the shop's own
// materials are copies that take only a fraction of it (cooled), and add the lamp's and the fire's light themselves
// (two point lights done in their own shaders: a real point light would be paid for by every material of the valley).
// The sun is the real sun, its shadows the real shadow map: the walls and roof keep it out but for the window.
import * as K from '../../view3d_demo/kit.js';
import { frame } from './build.js';
import { halfBelowHigh } from './layout.js';
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;

// the shop's lights, shared by all its materials: positions in view space (set each frame), colour times strength
const SHOP_U = { uInd: { value: 0.5 }, uLampV: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uLampC: { value: [new THREE.Color(), new THREE.Color()] }, uLampK: { value: [2.5, 5] } };
function inside(base) {
  const m = base.clone(), prev = base.onBeforeCompile, key = base.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, SHOP_U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uInd; uniform vec3 uLampV[2]; uniform vec3 uLampC[2]; uniform float uLampK[2];')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      // (indoors: little of the sky's light, and that little cool; the lamp's and the fire's added here)
      reflectedLight.indirectDiffuse *= uInd * vec3(0.78, 0.88, 1.15); reflectedLight.indirectSpecular *= uInd * 1.4;
      for (int i = 0; i < 2; i++) { vec3 lv = uLampV[i] + vViewPosition; float ld = length(lv); vec3 l = lv / max(ld, 1e-4);
        float nl = max(dot(normal, l), 0.0), fall = 1.0 / (1.0 + ld * ld * uLampK[i]);
        vec3 h = normalize(l + normalize(vViewPosition)); float sp = pow(max(dot(normal, h), 0.0), mix(8.0, 96.0, 1.0 - roughnessFactor));
        reflectedLight.directDiffuse += uLampC[i] * fall * nl * BRDF_Lambert(material.diffuseColor);
        reflectedLight.directSpecular += uLampC[i] * fall * nl * sp * material.specularColor * (1.0 - roughnessFactor) * 0.6; }`);
  };
  m.customProgramCacheKey = () => key + '|shop';
  return m;
}

// Build the shop at site s ({ x, z, yaw }; local +z is its front) into builder B. Returns the camera's view, the
// group of its own meshes (the sun's shaft) and update(look, camera).
export function makeWorkshop(ctx, B, s, glows, lamps) {
  const y0 = ctx.heightAt(s.x, s.z), m = frame(s.x, y0, s.z, s.yaw), cache = new Map();
  const I = (base) => { if (!cache.has(base)) cache.set(base, inside(base)); return cache.get(base); };
  const mat = { wood: I(M.wood()), woodD: I(M.wood({ color: 0x4e3524 })), woodL: I(M.wood({ color: 0x8a6a48 })), floor: I(M.wood({ color: 0x5a4430 })), brick: I(M.brick({ color: 0x8a6a60 })),
    iron: I(M.iron()), dark: I(M.darkIron()), plate: I(M.plate({ color: 0x3e3a36 })), steel: I(M.steel()), brass: I(M.brass()), copper: I(M.copper()),
    white: I(M.paint(0xd8d4c8, { rough: 0.8, metal: 0 })), cloth: I(M.cloth(0x8a7a5a)), sack: I(M.cloth(0x9a8a68)), red: I(M.paint(0x7a2a22, { rough: 0.5 })),
    glassD: I(new THREE.MeshStandardMaterial({ color: 0x1c2228, metalness: 0.6, roughness: 0.15 })), soot: I(M.soot()) };
  const W = 4.2, D = 3.0, H0 = 1.75, H1 = 1.45, at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const P = (x, y, z) => at(x, y, z).toArray();
  // ---- the shell: a stone footing, a boarded floor, planked walls with studs inside, a rafted roof of iron sheet
  B.box(I(M.stone({ color: 0x8a8274 })), W + 0.2, 0.2, D + 0.2, { p: [0, 0.0, 0], m });
  B.box(mat.floor, W, 0.04, D, { p: [0, 0.1, 0], m, uv: [2.5, 2.5] });
  const wall = (cx, cz, w, h, d, holes = []) => {
    // a wall of planks with openings: split along its length round each hole [u0, u1, v0, v1] (u along w or d)
    const along = w > d ? 'x' : 'z', L = Math.max(w, d), th = Math.min(w, d), cuts = [-L / 2, ...holes.flatMap((h) => [h[0], h[1]]), L / 2];
    const put = (u0, u1, v0, v1) => { if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return; const u = (u0 + u1) / 2, l = u1 - u0, v = (v0 + v1) / 2;
      B.box(mat.wood, along === 'x' ? l : th, v1 - v0, along === 'x' ? th : l, { p: [cx + (along === 'x' ? u : 0), 0.12 + v, cz + (along === 'z' ? u : 0)], m, uv: [1, 1] }); };
    for (let i = 0; i < cuts.length - 1; i += 2) put(cuts[i], cuts[i + 1], 0, h);
    for (const [u0, u1, v0, v1] of holes) { put(u0, u1, 0, v0); put(u0, u1, v1, h); }
  };
  const winU = [-1.62, -0.98], winV = [0.62, 1.16];                     // the south window, near the back wall
  const doorU = [0.55, 1.15], doorV = [0, 1.15];                        // the door, in the front
  wall(0, -D / 2, W, H0, 0.08);                                          // back
  wall(0, D / 2, W, H1, 0.08, [[...doorU, ...doorV]]);                                   // front (a door; the camera stands inside it)
  wall(-W / 2, 0, 0.08, H1, D, [[winU[0], winU[1], winV[0], winV[1]]]);   // south side, with the window
  wall(W / 2, 0, 0.08, H1, D);                                           // north side, against the works
  // (the gable triangles over the side walls: the roof falls from the back to the front)
  for (const sx of [-1, 1]) B.geo(mat.wood, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-D / 2, H1), new THREE.Vector2(D / 2, H1), new THREE.Vector2(-D / 2, H0)]), { depth: 0.08, bevelEnabled: false }), { p: [sx * W / 2 + 0.04, 0.12, 0], r: [0, -Math.PI / 2, 0], m, uv: [1, 1] });
  const ang = Math.atan2(H0 - H1, D);
  B.box(I(M.plate({ color: 0x55504c })), W + 0.3, 0.05, D / Math.cos(ang) + 0.3, { p: [0, 0.12 + (H0 + H1) / 2 + 0.06, 0], r: [ang, 0, 0], m, uv: [2, 2] });
  for (let i = 0; i < 6; i++) { const x = -W / 2 + 0.3 + i * (W - 0.6) / 5; B.beam(mat.woodD, P(x, 0.12 + H1 - 0.04, D / 2 - 0.05), P(x, 0.12 + H0 - 0.04, -D / 2 + 0.05), 0.09); }
  for (const z of [-D / 2 + 0.07, D / 2 - 0.07]) for (let i = 0; i < 7; i++) { const x = -W / 2 + 0.1 + i * (W - 0.2) / 6; B.box(mat.woodD, 0.08, z < 0 ? H0 : H1, 0.06, { p: [x, 0.12 + (z < 0 ? H0 : H1) / 2, z], m }); }
  B.box(mat.woodD, W, 0.08, 0.1, { p: [0, 0.12 + H1 - 0.04, D / 2 - 0.09], m });
  // the window: a frame of four panes, its sill, cobwebbed corners left to the imagination
  { const u = (winU[0] + winU[1]) / 2, v = 0.12 + (winV[0] + winV[1]) / 2, w = winU[1] - winU[0], h = winV[1] - winV[0], x = -W / 2;
    for (const dz of [-w / 2, 0, w / 2]) B.box(mat.woodL, 0.1, h, 0.035, { p: [x, v, u + dz], m });
    for (const dy of [-h / 2, 0, h / 2]) B.box(mat.woodL, 0.1, 0.035, w, { p: [x, v + dy, u], m });
    B.box(mat.woodL, 0.2, 0.04, w + 0.12, { p: [x + 0.06, v - h / 2 - 0.03, u], m });
    // on the sill: a jam jar of brushes, an oil can
    B.cyl(mat.glassD, 0.035, 0.035, 0.1, 10, { p: [x + 0.08, v - h / 2 + 0.04, u - 0.15], m }); for (let i = 0; i < 3; i++) B.cyl(mat.woodL, 0.008, 0.008, 0.18, 5, { p: [x + 0.08 + (i - 1) * 0.01, v - h / 2 + 0.12, u - 0.15 + (i - 1) * 0.01], r: [0.15 * (i - 1), 0, 0.1], m });
  }
  // (the door stands open outward: the camera is in its frame)

  // ---- the bench along the back wall, its tool board above, under the lamp (bench() below)
  const bx = 0.1;
  bench(B, mat, glows, lamps, m, bx, -D / 2 + 0.04);
  // ---- the vertical boiler in the corner by the door (the window behind it would be hidden from the door), that drives the line shaft: a riveted drum on a firebox, a domed
  // top, its flue through the roof, a gauge, a water glass, a safety valve, pipes to the wall; the firebox door open a
  // crack on the coals
  const ox = -1.62, oz = 0.6, r0 = 0.34, hb = 1.05, fa = 0.88, fs = Math.sin(fa), fc = Math.cos(fa);   // fa: the way the firebox faces (the room's middle)
  const F = (d, y, side = 0) => [ox + fs * d + fc * side, y, oz + fc * d - fs * side];                          // a point d out from the axis that way, side to its left
  B.cyl(mat.brick, 0.48, 0.5, 0.18, 8, { p: [ox, 0.21, oz], m });
  B.cyl(mat.plate, r0, r0, hb, 24, { p: [ox, 0.3 + hb / 2, oz], m, uv: [2, 2] });
  for (const yy of [0.34, 0.62, 0.95, 1.3]) B.geo(mat.dark, new THREE.TorusGeometry(r0 + 0.004, 0.012, 5, 28), { p: [ox, yy, oz], r: [Math.PI / 2, 0, 0], m });
  B.geo(mat.plate, new THREE.SphereGeometry(r0, 24, 8, 0, TAU, 0, Math.PI / 2), { p: [ox, 0.3 + hb, oz], s: [1, 0.45, 1], m });
  B.cyl(mat.dark, 0.07, 0.07, H0 - hb + 0.4, 10, { p: [ox, 0.3 + hb + (H0 - hb + 0.4) / 2, oz], m });
  B.cyl(mat.brass, 0.03, 0.03, 0.12, 8, { p: F(-0.12, 0.3 + hb + 0.17, 0.1), m });                                          // the safety valve
  B.box(mat.dark, 0.26, 0.2, 0.04, { p: F(r0 + 0.02, 0.47, 0.12), r: [0, fa + 0.6, 0], m });                                // the door, swung open
  B.box(mat.dark, 0.3, 0.26, 0.03, { p: F(r0 - 0.005, 0.47), r: [0, fa, 0], m });                                            // its frame
  B.box(lamps.fire, 0.2, 0.15, 0.02, { p: F(r0 + 0.005, 0.46), r: [0, fa, 0], m });                                          // the coals inside
  const fd = at(...F(r0 + 0.04, 0.47)); glows.add(fd.x, fd.y, fd.z, 0xff7a2a, 0.3, 3);
  B.cyl(mat.brass, 0.075, 0.075, 0.03, 18, { p: F(r0 + 0.01, 1.08, -0.17), r: [Math.PI / 2, fa, 0], ord: 'YXZ', m }); B.cyl(mat.white, 0.062, 0.062, 0.01, 18, { p: F(r0 + 0.03, 1.08, -0.17), r: [Math.PI / 2, fa, 0], ord: 'YXZ', m });
  B.box(mat.dark, 0.005, 0.05, 0.004, { p: F(r0 + 0.037, 1.09, -0.17), r: [0, fa, -0.6], m });
  B.cyl(mat.glassD, 0.018, 0.018, 0.3, 8, { p: F(r0 + 0.04, 0.85, 0.17), m }); for (const yy of [0.69, 1.01]) B.cyl(mat.brass, 0.026, 0.026, 0.04, 8, { p: F(r0 + 0.04, yy, 0.17), m });
  B.beam(mat.copper, P(...F(0.2, 1.2, -0.25)), P(...F(0.2, 1.55, -0.25)), 0.04, { round: true }); B.beam(mat.copper, P(...F(0.2, 1.55, -0.25)), P(1.8, 1.55, -D / 2 + 0.3), 0.04, { round: true });
  // the line shaft along the back wall under the rafters, its pulleys
  B.beam(mat.steel, P(-W / 2 + 0.2, 1.55, -D / 2 + 0.3), P(W / 2 - 0.2, 1.55, -D / 2 + 0.3), 0.035, { round: true });
  for (const px of [-0.6, 1.3]) B.cyl(mat.iron, 0.14, 0.14, 0.06, 16, { p: [px, 1.55, -D / 2 + 0.3], r: [0, 0, Math.PI / 2], m });
  // coal: a heap by the firebox, a scuttle, a shovel leaning on the boiler
  B.geo(I(M.soot()), new THREE.SphereGeometry(0.3, 10, 6, 0, TAU, 0, Math.PI / 2), { p: F(0.75, 0.12, 0.35), s: [1, 0.45, 0.8], m });
  B.cyl(mat.dark, 0.13, 0.1, 0.16, 10, { p: F(0.65, 0.2, -0.3), m });
  B.beam(mat.woodL, P(...F(0.5, 0.14, 0.45)), P(...F(r0 + 0.05, 0.85, 0.3)), 0.025, { round: true }); B.box(mat.iron, 0.14, 0.01, 0.17, { p: F(0.55, 0.15, 0.5), r: [0.25, fa, 0], ord: 'YXZ', m });
  // sacks and a crate along the side wall, a drum of oil, a coil of rope on a peg
  for (let i = 0; i < 3; i++) B.geo(mat.sack, K.box(0.34, 0.22, 0.24, 0.08), { p: [W / 2 - 0.3, 0.24 + (i === 2 ? 0.2 : 0), -0.2 + (i % 2) * 0.3], r: [0, 0.3 * i, 0], m });
  B.cyl(mat.red, 0.17, 0.17, 0.45, 14, { p: [W / 2 - 0.35, 0.35, 0.35], m });
  B.box(mat.woodL, 0.5, 0.35, 0.4, { p: [W / 2 - 0.4, 0.3, 0.9], r: [0, 0.2, 0], m });

  // ---- the shaft of sun from the window: a box swept from the window along the light, faint, fading along its length
  // and at its edges, drawn only while the sun is low enough and on this side to come in
  const shaftU = { uA: { value: 0 }, uCol: { value: new THREE.Color(1, 0.8, 0.55) } };
  const sm = new THREE.ShaderMaterial({ uniforms: shaftU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: 'attribute vec2 st; varying vec2 vSt; void main(){ vSt = st; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA; uniform vec3 uCol; varying vec2 vSt; void main(){ float e = smoothstep(0.0, 0.35, vSt.x) * smoothstep(1.0, 0.65, vSt.x); float l = (1.0 - vSt.y) * (1.0 - vSt.y); gl_FragColor = vec4(uCol * uA * e * l, 1.0); }' });
  const shaft = new THREE.Mesh(new THREE.BufferGeometry(), sm); shaft.frustumCulled = false; shaft.renderOrder = 5;
  const corners = [[winU[0], winV[0]], [winU[1], winV[0]], [winU[1], winV[1]], [winU[0], winV[1]]].map(([u, v]) => at(-W / 2 + 0.05, 0.12 + v, u));
  // dust in the beam: motes at random places across the shaft (window-space a, b and s along the light), drifting
  // slowly and turning, each catching the light as it turns; drawn only inside the shaft, as bright as the shaft is
  const dustU = { uO: { value: new THREE.Vector3() }, uA0: { value: new THREE.Vector3() }, uB0: { value: new THREE.Vector3() }, uL: { value: new THREE.Vector3() }, uT: { value: 0 }, uA: { value: 0 }, uCol: shaftU.uCol, uPx: { value: 600 } };
  const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: dustU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec4 abs4; uniform vec3 uO, uA0, uB0, uL; uniform float uT, uA, uPx; varying float vK;
      void main(){ float ph = abs4.w * 6.2832; vec3 q = vec3(fract(abs4.x + 0.03 * sin(uT * 0.21 + ph)), fract(abs4.y - uT * 0.004 + 0.02 * sin(uT * 0.17 + ph * 2.0)), abs4.z);
        vec3 p = uO + uA0 * q.x + uB0 * q.y + uL * q.z; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float tw = pow(0.5 + 0.5 * sin(uT * (0.6 + abs4.w * 1.4) + ph * 3.0), 3.0);
        vK = uA * (0.25 + 0.75 * tw) * smoothstep(0.0, 0.12, q.x) * smoothstep(1.0, 0.88, q.x) * smoothstep(0.0, 0.12, q.y) * smoothstep(1.0, 0.88, q.y) * (1.0 - q.z);
        gl_PointSize = clamp(uPx * 0.006 / -mv.z, 1.0, 4.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying float vK; void main(){ vec2 c = gl_PointCoord - 0.5; float d = 1.0 - smoothstep(0.1, 0.5, length(c)); gl_FragColor = vec4(uCol * vK * d * 3.0, 1.0); }' }));
  { const n = 450, a4 = new Float32Array(n * 4), R = K.rng(23); for (let i = 0; i < n * 4; i++) a4[i] = (i % 4 === 2) ? Math.pow(R(), 1.6) : R();
    dust.geometry.setAttribute('abs4', new THREE.BufferAttribute(a4, 4)); dust.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); }
  dust.frustumCulled = false; dust.renderOrder = 6; shaft.add(dust);
  dustU.uO.value.copy(corners[0]); dustU.uA0.value.subVectors(corners[1], corners[0]); dustU.uB0.value.subVectors(corners[3], corners[0]);
  const inward = new THREE.Vector3(1, 0, 0).transformDirection(m);
  let lastKey = '';
  function shaftFor(sd) {
    // sd: toward the sun. The light runs along -sd; it enters only if that leads into the room
    const dir = sd.clone().negate(), enter = dir.dot(inward), key = dir.toArray().map((v) => v.toFixed(3)).join();
    if (key === lastKey) return enter; lastKey = key;
    const L = 3.2, pos = [], st = [];
    // four long faces, each a quad from window edge to its far end; st.x across the face, st.y along the light
    for (let i = 0; i < 4; i++) { const a = corners[i], b = corners[(i + 1) % 4], a2 = a.clone().addScaledVector(dir, L), b2 = b.clone().addScaledVector(dir, L);
      for (const [p, s0] of [[a, [0, 0]], [b, [1, 0]], [b2, [1, 1]], [a, [0, 0]], [b2, [1, 1]], [a2, [0, 1]]]) { pos.push(...p.toArray()); st.push(...s0); } }
    dustU.uL.value.copy(dir).multiplyScalar(L * 0.85);
    shaft.geometry.dispose(); shaft.geometry = new THREE.BufferGeometry();
    shaft.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shaft.geometry.setAttribute('st', new THREE.Float32BufferAttribute(st, 2));
    return enter;
  }
  // the camera: standing just inside the door, looking across the shop to the bench and the window beyond it
  const view = { p: at(1.8, 1.0, 1.32), t: at(-0.6, 0.55, -0.75) };
  const lampW = at(bx - 0.15, 1.0, -D / 2 + 0.45), fireW = at(...F(r0 + 0.25, 0.45)), tmp = new THREE.Vector3();
  // (its materials are its own, so after the town is built its meshes are found by them: hidden unless the camera is
  // near, as from anywhere else the shop is a closed hut and its twenty materials would be twenty draws and their shadows)
  const mats = new Set(cache.values()), centre = at(0, 1, 0);
  return { view, benchAt: at(bx, 0.12, -D / 2 + 0.42), shaft, mats, centre,
    update(L, camera, t) {
      if (!L) return;
      if (this.meshes) { const near = camera.position.distanceTo(centre) < 9; if (near !== this.near) { this.near = near; for (const o of this.meshes) o.visible = near; } }
      const sd = new THREE.Vector3(...L.sunDir).normalize(), enter = shaftFor(sd);
      // the shaft shows while the sun is up and comes in at the window; fainter as the light goes
      shaftU.uA.value = Math.max(0, enter - 0.15) * K.clamp(L.sunI / 4, 0, 1) * (1 - L.night * 0.6) * 0.22;
      shaftU.uCol.value.copy(L.sun);
      dustU.uA.value = shaftU.uA.value * 4; dustU.uT.value = t; dustU.uPx.value = innerHeight / Math.tan(camera.fov * Math.PI / 360);
      // the lamp burns brighter as the light fails; the fire flickers
      const fl = 0.85 + 0.1 * Math.sin(t * 7.3) + 0.06 * Math.sin(t * 13.1 + 1);
      SHOP_U.uLampV.value[0].copy(tmp.copy(lampW).applyMatrix4(camera.matrixWorldInverse)); SHOP_U.uLampC.value[0].setRGB(1.0, 0.64, 0.3).multiplyScalar(13 * (0.7 + L.night * 0.5));
      SHOP_U.uLampV.value[1].copy(tmp.copy(fireW).applyMatrix4(camera.matrixWorldInverse)); SHOP_U.uLampC.value[1].setRGB(1.0, 0.36, 0.1).multiplyScalar(3.2 * fl);
    } };
}

// The engineers' bench, its back against z = zb, centred at x = bx: a thick worn top on trestle legs, a vice, a
// blueprint of a Steam Walker pinned out, a half-built clockwork governor with its gears, callipers and spanners, an oil
// can, a mug; above it a tool board (hammers, saws, spanners on pegs, a gauge) and a shelf of jars; the hurricane lamp
// hung from a rafter.
function bench(B, mat, glows, lamps, m0, bx, zb) {
  const m = m0.clone().multiply(new THREE.Matrix4().makeTranslation(bx, 0.12, 0));
  const y = 0.44, w = 2.4, d = 0.62, z = zb + 0.08 + d / 2, P = (x, yy, zz) => new THREE.Vector3(x, yy, zz).applyMatrix4(m).toArray();
  B.rbox(mat.woodD, w, 0.08, d, 0.015, { p: [0, y, z], m, uv: [2, 2] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(mat.woodD, 0.08, y - 0.04, 0.08, { p: [sx * (w / 2 - 0.12), (y - 0.04) / 2, z + sz * (d / 2 - 0.08)], m });
  B.box(mat.woodD, w - 0.3, 0.04, 0.5, { p: [0, 0.1, z], m });
  B.box(mat.woodL, 0.4, 0.2, 0.3, { p: [-0.7, 0.22, z], m }); B.geo(mat.cloth, new THREE.TorusGeometry(0.12, 0.04, 6, 14), { p: [0.6, 0.16, z], r: [Math.PI / 2, 0, 0], m });
  // the vice
  B.box(mat.dark, 0.16, 0.12, 0.18, { p: [-w / 2 + 0.25, y + 0.1, z + d / 2 - 0.06], m }); B.box(mat.dark, 0.16, 0.12, 0.04, { p: [-w / 2 + 0.25, y + 0.1, z + d / 2 + 0.07], m });
  B.cyl(mat.steel, 0.012, 0.012, 0.26, 6, { p: [-w / 2 + 0.25, y + 0.08, z + d / 2 + 0.12], r: [0, 0, Math.PI / 2], m });
  // the blueprint, its corners weighed down
  const bp = new THREE.MeshStandardMaterial({ map: blueprintTex(), roughness: 0.9 });
  B.geo(inside(bp), new THREE.PlaneGeometry(0.78, 0.5), { p: [0.1, y + 0.042, z + 0.02], r: [-Math.PI / 2, 0, 0.08], m, keepUV: true });
  for (const [px, pz] of [[-0.26, -0.22], [0.48, -0.2], [-0.28, 0.27], [0.46, 0.27]]) B.cyl(mat.brass, 0.014, 0.014, 0.012, 6, { p: [px, y + 0.048, z + pz * 0.9], m });
  // the governor under repair and its loose gears
  const gx = 0.8, gz = z - 0.08;
  B.cyl(mat.brass, 0.08, 0.1, 0.03, 16, { p: [gx, y + 0.055, gz], m }); B.cyl(mat.steel, 0.01, 0.01, 0.26, 8, { p: [gx, y + 0.19, gz], m });
  for (const s of [-1, 1]) { B.beam(mat.brass, P(gx, y + 0.3, gz), P(gx + s * 0.09, y + 0.2, gz), 0.008, { round: true }); B.geo(mat.brass, new THREE.SphereGeometry(0.028, 12, 8), { p: [gx + s * 0.1, y + 0.19, gz], m }); }
  for (const [gx2, gz2, R0, t] of [[0.6, 0.18, 0.06, 14], [0.7, 0.22, 0.038, 10], [-0.55, 0.2, 0.075, 18]]) B.geo(mat.brass, K.gear(R0, R0 * 0.78, t, 0.014, R0 * 0.25), { p: [gx2, y + 0.048, z + gz2], r: [Math.PI / 2, 0, 0], m });
  for (let i = 0; i < 3; i++) B.box(mat.steel, 0.17 - i * 0.025, 0.007, 0.02, { p: [-0.72 + i * 0.05, y + 0.044, z + 0.16 - i * 0.05], r: [0, 0.3 + i * 0.2, 0], m });
  B.cyl(mat.copper, 0.045, 0.055, 0.08, 12, { p: [-0.92, y + 0.08, z - 0.12], m }); B.beam(mat.copper, P(-0.92, y + 0.11, z - 0.12), P(-0.83, y + 0.2, z - 0.05), 0.009, { round: true });
  B.cyl(mat.white, 0.028, 0.026, 0.065, 10, { p: [-0.35, y + 0.073, z - 0.2], m });
  // the tool board: a gauge, hammers (head and haft), two saws, spanners on pegs; a shelf of jars and tins above
  B.box(mat.woodL, 2.2, 0.62, 0.025, { p: [0, 0.98, zb + 0.06], m, uv: [1, 1] });
  B.cyl(mat.brass, 0.09, 0.09, 0.035, 20, { p: [-0.85, 1.12, zb + 0.09], r: [Math.PI / 2, 0, 0], m }); B.cyl(mat.white, 0.075, 0.075, 0.01, 20, { p: [-0.85, 1.12, zb + 0.11], r: [Math.PI / 2, 0, 0], m });
  B.box(mat.dark, 0.005, 0.06, 0.004, { p: [-0.85, 1.135, zb + 0.118], r: [0, 0, -0.7], m });
  for (let i = 0; i < 3; i++) { const tx = -0.5 + i * 0.13, hl = 0.24 - i * 0.03; B.cyl(mat.woodL, 0.011, 0.011, hl, 6, { p: [tx, 1.05 - hl / 2, zb + 0.09], m }); B.box(mat.iron, 0.09 - i * 0.012, 0.03, 0.03, { p: [tx, 1.06, zb + 0.09], m }); }
  for (let i = 0; i < 2; i++) { const tx = -0.05 + i * 0.32; B.box(mat.steel, 0.26, 0.09 - i * 0.015, 0.004, { p: [tx, 0.92 + i * 0.02, zb + 0.08], r: [0, 0, 0.05], m }); B.box(mat.woodL, 0.06, 0.08, 0.018, { p: [tx + 0.15, 0.93 + i * 0.02, zb + 0.085], m }); }
  for (let i = 0; i < 5; i++) { const tx = 0.6 + i * 0.07, hl = 0.1 + i * 0.025; B.box(mat.steel, 0.014, hl, 0.006, { p: [tx, 1.15 - hl / 2, zb + 0.08], m }); B.geo(mat.steel, new THREE.TorusGeometry(0.016, 0.006, 4, 10), { p: [tx, 1.15 - hl - 0.01, zb + 0.08], m }); }
  B.box(mat.woodL, 1.1, 0.025, 0.16, { p: [0.45, 1.34, zb + 0.1], m });
  for (let i = 0; i < 6; i++) B.cyl(i % 3 === 1 ? mat.glassD : i % 3 ? mat.copper : mat.red, 0.032, 0.032, 0.09 + (i % 2) * 0.03, 8, { p: [0.0 + i * 0.17, 1.4 + (i % 2) * 0.015, zb + 0.1], m });
  // the lamp: a hurricane lamp from the rafter on a wire, over the bench's middle
  B.cyl(mat.dark, 0.035, 0.045, 0.025, 8, { p: [-0.15, 0.94, z + 0.0], m }); B.cyl(lamps.gas, 0.03, 0.03, 0.08, 8, { p: [-0.15, 1.0, z], m }); B.cyl(mat.dark, 0.01, 0.04, 0.045, 8, { p: [-0.15, 1.06, z], m });
  for (const a of [0, 2.1, 4.2]) B.beam(mat.dark, P(-0.15 + Math.cos(a) * 0.033, 0.96, z + Math.sin(a) * 0.033), P(-0.15 + Math.cos(a) * 0.033, 1.04, z + Math.sin(a) * 0.033), 0.005);
  B.beam(mat.dark, P(-0.15, 1.08, z), P(-0.15, 1.62, z), 0.005, { round: true });
  const lp = new THREE.Vector3(-0.15, 1.0, z).applyMatrix4(m); glows.add(lp.x, lp.y, lp.z, 0xffc070, 0.22, 3);
  // a stool, pushed back
  B.cyl(mat.woodD, 0.11, 0.11, 0.03, 12, { p: [0.35, 0.32, z + 0.6], m }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; B.box(mat.woodD, 0.022, 0.3, 0.022, { p: [0.35 + Math.cos(a) * 0.075, 0.16, z + 0.6 + Math.sin(a) * 0.075], r: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12], m }); }
}

// a blueprint: pale lines on faded Prussian blue, a Steam Walker in side elevation with dimension lines and a title block;
// thumbed and sun-faded (paper, not a screen)
function blueprintTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640; const g = c.getContext('2d');
  g.fillStyle = '#2a4a6e'; g.fillRect(0, 0, 1024, 640);
  const R = K.rng(9); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,250,235' : '10,20,40'},${0.02 + R() * 0.04})`; g.fillRect(R() * 1024, R() * 640, 4 + R() * 60, 2 + R() * 30); }
  const gr = g.createRadialGradient(512, 320, 200, 512, 320, 640); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(60,50,30,0.35)'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 640);
  g.strokeStyle = 'rgba(200,220,255,0.14)'; g.lineWidth = 1; for (let x = 0; x < 1024; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 640); g.stroke(); } for (let y = 0; y < 640; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
  g.strokeStyle = 'rgba(225,235,250,0.85)'; g.lineWidth = 3; g.strokeRect(20, 20, 984, 600);
  g.lineWidth = 2.5;
  g.beginPath(); g.ellipse(420, 230, 150, 90, 0, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(420, 230, 40, 0, Math.PI * 2); g.stroke(); g.strokeRect(370, 120, 30, 40); g.strokeRect(470, 110, 22, 50);
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(420 + s * 60, 300); g.lineTo(420 + s * 110, 420); g.lineTo(420 + s * 70, 520); g.lineTo(420 + s * 120, 560); g.stroke();
    g.beginPath(); g.moveTo(420 + s * 60, 330); g.lineTo(420 + s * 100, 440); g.stroke(); g.beginPath(); g.arc(420 + s * 110, 420, 14, 0, Math.PI * 2); g.stroke(); }
  g.strokeRect(560, 210, 180, 22); g.strokeRect(560, 250, 180, 22); g.beginPath(); g.arc(560, 240, 30, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 1.2; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(420, 100); g.lineTo(420, 580); g.stroke(); g.setLineDash([]);
  g.beginPath(); g.moveTo(260, 590); g.lineTo(580, 590); g.stroke(); for (const x of [260, 580]) { g.beginPath(); g.moveTo(x, 580); g.lineTo(x, 600); g.stroke(); }
  g.font = '22px serif'; g.fillStyle = 'rgba(225,235,250,0.9)'; g.fillText('3 ft 6 in', 385, 580);
  g.strokeRect(760, 470, 230, 136); g.font = 'bold 24px serif'; g.fillText('STEAM WALKER', 775, 505); g.font = '18px serif'; g.fillText('Mk. IV  side elevation', 775, 535); g.fillText('Foundry drawing No. 1147', 775, 562); g.fillText('scale 1 : 12', 775, 590);
  g.font = 'italic 20px serif'; g.fillText('governor: check fly-ball arms', 640, 330); g.beginPath(); g.moveTo(640, 335); g.lineTo(520, 250); g.stroke();
  g.fillStyle = 'rgba(120,90,50,0.25)'; g.beginPath(); g.arc(880, 120, 46, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2a4a6e'; g.beginPath(); g.arc(880, 120, 38, 0, Math.PI * 2); g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1;   // a mug's ring
  const t = new THREE.CanvasTexture(halfBelowHigh(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
