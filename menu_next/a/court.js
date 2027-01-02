// The Verdant Court's edge of the old wood: the moon's light and wisps at the Moonwell in its glade, fey lanterns hung on grown crooks along the Sprigs' path to the
// Grove, waystones with glowing runes, rings of glowing mushrooms at the feet of the old trees, the Bloom's small
// lights in the grass, and fireflies along the forest edge and over the water.
import * as K from '../../view3d_demo/kit.js';
import { builder } from './build.js';
import { SITE, COURT_WAY, treeLineX, riverX, riverW, smoothPath, inStage } from './layout.js';
import { palisadeX } from './plan.js';
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;

export function makeCourt(ctx) {
  const { heightAt, glows, lamps, mask, PATHS, trees, low } = ctx, B = builder(), group = new THREE.Group(), R = K.rng(61);
  const mat = { stone: M.stone({ color: 0x8a8e88 }), moss: M.moss({ color: 0x4e6e3a }), bark: M.bark({ rep: [1, 1] }), barkD: M.bark({ rep: [1, 1], color: 0x3a2c20 }), bone: M.bone(),
    rock: new THREE.MeshStandardMaterial({ color: 0x7a7e78, roughness: 0.95, map: K.tex('mottle', 2, 2), bumpMap: K.tex('rough', 2, 2), bumpScale: 4 }),
    // (a wood fungus's colours: a tawny cap, a dun stem gone earthy at its foot. The grey cap with a satin sheen and the pale
    // stem read close to a kind as pale blue-white pins in the litter, the sky caught on every cap)
    cap: new THREE.MeshStandardMaterial({ color: 0x3e2c1a, roughness: 0.92, emissive: 0x6affd0, emissiveIntensity: 0.6 }), stem: new THREE.MeshStandardMaterial({ color: 0x5e5240, roughness: 0.95 }),
  };
  // (by day a dull grey-green cap, as the fungus is: lit from within in full daylight, the rings at the old trees' feet
  // were rows of bright cyan pins across the ground behind the Thornspear and the Veilblade in the Codex; they glow as
  // the light fails)
  mat.cap.userData.r = [0.015, 2.2];
  // a stone carved and weathered: a rounded slab with its corners knocked off by noise
  const slab = (w, h, d, seed) => { const g = K.box(w, h, d, Math.min(w, d) * 0.3, 3), p = g.attributes.position, n = K.noise2(seed, 4);
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), f = 0.84 + n(x * 5 + 3, y * 3 + z * 5) * 0.32, top = (y / h + 0.5); p.setXYZ(k, x * f * (1 - top * 0.25), y, z * f * (1 - top * 0.15)); }
    g.computeVertexNormals(); return g; };

  // ---- the Moonwell is the game's model (life.js); here only what the night adds to it: the moon's glint on its pool
  // (the moon stands east-north-east, beyond the pool from the Online page's view) and wisps drifting round the glade
  const mw = SITE.moonwell, my = heightAt(mw.x, mw.z);
  // the pool itself (over the model's own water, which the game draws for a top-down camera): clear dark water that
  // shows its stone bed near the rim, mirrors the sky and holds the moon, by day as a pale ghost (the well's own
  // magic: the moon lives in it) and at night as the true reflection, with a slow ripple from the middle
  const PY = my - 0.04 + 0.12 * 1.15 + 0.006, PR = 0.9 * 1.15, pc = [mw.x + Math.sin(-0.85) * 0.04 * 1.15, mw.z + Math.cos(-0.85) * 0.04 * 1.15];
  const PU = { uTime: { value: 0 }, uNight: { value: 0 }, uMoon: { value: new THREE.Vector3(0.78, 0.36, -0.52).normalize() }, uSky: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uC: { value: new THREE.Vector3(pc[0], PY, pc[1]) }, uR: { value: PR } };
  const poolM = new THREE.ShaderMaterial({ uniforms: PU, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uNight, uR; uniform vec3 uMoon, uSky, uHor, uC; varying vec3 vW;
      void main(){
        vec2 q = vW.xz - uC.xz; float r = length(q) / uR;
        // rings spreading slowly from the middle, fading toward the rim
        float ring = sin(r * 26.0 - uTime * 1.6) * (1.0 - r) * 0.035;
        vec3 n = normalize(vec3(q.x / max(length(q), 1e-3) * ring, 1.0, q.y / max(length(q), 1e-3) * ring));
        vec3 v = normalize(vW - cameraPosition), rf = reflect(v, n);
        float fr = 0.04 + 0.96 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
        // (low rays find the willows and the glade's trees, not the sky: only what is nearly overhead shows bright)
        vec3 sky = mix(uHor, uSky, smoothstep(0.35, 0.85, rf.y));
        // the bed: dark slate, lighter where it shelves up to the coping, a little moss
        vec3 bed = mix(vec3(0.015, 0.03, 0.035), vec3(0.09, 0.11, 0.09), smoothstep(0.55, 1.0, r));
        vec3 col = mix(bed, sky, clamp(fr * 1.2 + 0.06, 0.0, 1.0));
        // the moon in the water: the true reflection where the reflected ray finds it, and the well's own moon (always
        // there, the pool's middle-far side) that only the Court sees by day
        float m = max(dot(rf, uMoon), 0.0);
        col += vec3(0.85, 0.92, 1.0) * (smoothstep(0.9993, 0.9997, m) * 3.0 + pow(m, 600.0) * 0.6) * (0.3 + uNight);
        vec2 mq = q / uR - vec2(0.18, -0.28); float md = length(mq * vec2(1.0, 1.6));
        col += vec3(0.75, 0.88, 1.0) * (smoothstep(0.17, 0.12, md) * (0.35 + uNight * 0.9) + smoothstep(0.6, 0.0, md) * 0.08 * (0.4 + uNight));
        col += vec3(0.4, 0.75, 1.0) * smoothstep(0.35, 0.0, r) * 0.05 * (0.3 + uNight);
        float a = smoothstep(1.0, 0.96, r);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  { const pm = new THREE.Mesh(new THREE.CircleGeometry(PR * 0.985, 64).rotateX(-Math.PI / 2), poolM); pm.position.set(pc[0], PY, pc[1]); pm.renderOrder = 3; ctx.scene.add(pm); }
  // the well's light: it lights the trees and stones round its glade at dusk and at night (one point light, shared by
  // the whole scene, out by day). Away from the home view it goes with the page: hung over whatever a close stop
  // looks at, a lantern's light in the town and fey light in the wood, so every stop reads at night (stopLight)
  const wellLight = new THREE.PointLight(0x9fd8ff, 0, 11, 1.6); wellLight.position.set(pc[0], PY + 1.1, pc[1]); ctx.scene.add(wellLight);
  glows.add(pc[0], PY + 0.25, pc[1], 0xa8d8ff, 0.9, 1);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + R() * 0.4, r = 2.2 + R() * 2.5; glows.add(mw.x + Math.cos(a) * r, my + 0.6 + R() * 1.4, mw.z + Math.sin(a) * r, 0xb8ffe0, 0.16 + R() * 0.1, 2); }

  // ---- fey lanterns on grown crooks along the path to the Grove, and at the forest edge facing the river
  // (none by the Online page's lens, where one would be a lamp the size of the well)
  const lantern = (x, z, h = 1.7, toward = null) => { if (Math.hypot(x - SITE.moonwell.x + 5.2, z - SITE.moonwell.z - 4.6) < 4) return; const y = heightAt(x, z), bend = toward == null ? R() * TAU : toward + (R() - 0.5) * 1.2;
    const pts = [[0, 0], [0.02, h * 0.5], [0.08, h * 0.85], [0.3, h], [0.48, h * 0.94]].map(([u, v]) => new THREE.Vector3(x + Math.cos(bend) * u, y + v, z + Math.sin(bend) * u));
    B.geo(mat.bark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.035, 5), { uv: 3 });
    const lx = x + Math.cos(bend) * 0.48, lz = z + Math.sin(bend) * 0.48, ly = y + h * 0.94 - 0.28;
    B.beam(mat.barkD, [lx, ly + 0.28, lz], [lx, ly + 0.1, lz], 0.01, { round: true });
    // (a light in a cage of grown withies, top to foot: the bare glowing ball with five hairline ribs over its crown read,
    // seen close from the Codex by day, as a flat green disc hung in the air: an unshaded lit ball has no form. Now a
    // small bud of light inside an open cage, the cage's ribs dark against it)
    B.geo(lamps.fey, new THREE.SphereGeometry(0.036, 10, 8), { p: [lx, ly, lz], s: [1, 1.3, 1] });
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3, ex = lx + Math.cos(a) * 0.085, ez = lz + Math.sin(a) * 0.085;
      B.beam(mat.barkD, [lx, ly + 0.12, lz], [ex, ly + 0.01, ez], 0.011, { round: true }); B.beam(mat.barkD, [ex, ly + 0.01, ez], [lx + Math.cos(a) * 0.02, ly - 0.11, lz + Math.sin(a) * 0.02], 0.009, { round: true }); }
    glows.stand(glows.add(lx, ly, lz, 0xb0ffd0, 0.9, 4));
  };
  const pv = PATHS.pathV;
  // (none by the Online page's lens: SITE.onlineEye)
  for (let i = 4; i < pv.length; i += 9) { const p = pv[i], sd = (i / 9) % 2 ? 1 : -1, x = p.x + p.dz * sd * 1.3, z = p.z - p.dx * sd * 1.3; if (Math.hypot(x - mw.x + 5.2, z - mw.z - 4.6) > 3.5) lantern(x, z); }
  // (the edge's stand on the bank in front of the grown palisade, their crooks reaching out over the river side: set
  // into the briar, as they were, the thorn hid the crook and the lamp hung over the wall from nothing, owner's note 195)
  for (let z = -40; z < 40; z += 9 + R() * 6) { const x = palisadeX(z) - 0.75 - R() * 0.3; if (mask.at(x, z)[0] < 0.1 && !inStage(x, z, 0.5)) lantern(x, z, 1.5 + R() * 0.6, Math.PI); }
  // ---- waystones where the Court's paths meet open ground
  for (const [x, z] of [[17.2, 13.5], [16, -21], [18.5, 30]]) { const y = heightAt(x, z), a = R() * TAU;
    B.geo(mat.stone, slab(0.4, 1.3, 0.28, 120 + x | 0), { p: [x, y + 0.55, z], r: [0, a, (R() - 0.5) * 0.12] });
    B.box(lamps.fey, 0.03, 0.7, 0.02, { p: [x + Math.sin(a) * 0.12, y + 0.7, z + Math.cos(a) * 0.12], r: [0, a, 0] });
    glows.stand(glows.add(x + Math.sin(a) * 0.2, y + 0.75, z + Math.cos(a) * 0.2, 0x9dffc8, 0.8, 1)); }
  // ---- the way from the Moonwell to the Grove: flat stepping stones sunk in the moss, a stride apart and set a little
  // either side of the line as feet would want them, mossed at their edges; old roots arching across and along it, worn
  // smooth on top where they are stepped over
  { const way = smoothPath(COURT_WAY, 0.25), WL = way[way.length - 1].s, R3 = K.rng(17);
    for (let d = 0.4, k = 0; d < WL - 0.3; d += 0.55 + R3() * 0.12, k++) {
      const p = way[Math.min(way.length - 1, Math.round(d / 0.25))], side = (k % 2 ? 1 : -1) * (0.12 + R3() * 0.08), x = p.x - p.dz * side, z = p.z + p.dx * side, w = 0.55 + R3() * 0.2, dd = 0.42 + R3() * 0.14;
      B.geo(R3() < 0.3 ? mat.moss : mat.stone, slab(w, 0.14, dd, 300 + k), { p: [x, heightAt(x, z) + 0.01, z], r: [(R3() - 0.5) * 0.06, Math.atan2(p.dx, p.dz) + (R3() - 0.5) * 0.7, (R3() - 0.5) * 0.06] });
    }
    // (the roots come from the Grove at the way's end: thick where they leave it, tapering, half sunk in the moss,
    // humping over the stones)
    const G = SITE.grove;
    for (let i = 0; i < 7; i++) {
      const p = way[Math.min(way.length - 1, Math.floor((0.62 + i * 0.05) * way.length))], ax = G.x + (R3() - 0.5) * 1.5, az = G.z + 1.5 + (R3() - 0.5) * 2, bx = p.x + (R3() - 0.5) * 2.5, bz = p.z + (R3() - 0.5) * 1.5;
      // (winding across the line from the Grove and diving under the moss and out again: nine points on a gentle wave,
      // all standing a little proud, made seven roots seen from the Grove's Codex view at dusk into a run of straight
      // parallel pipes, a railway on the moss)
      const L0 = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L0, nz = (bx - ax) / L0, pts = [];
      for (let k = 0; k <= 16; k++) { const u = k / 16, w = (Math.sin(u * 5.3 + i * 1.7) * 0.4 + Math.sin(u * 13 + i * 2.9) * 0.12) * Math.min(1, u * 4), x = ax + (bx - ax) * u + nx * w, z = az + (bz - az) * u + nz * w;
        pts.push(new THREE.Vector3(x, heightAt(x, z) - 0.03 + Math.sin(u * 8.5 + i * 2) * 0.07 * (1 - u * 0.5), z)); }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 1, 7), pa = tube.attributes.position, c = new THREE.CatmullRomCurve3(pts);
      // (taper: each ring pulled toward its point on the curve by how far along it is)
      for (let k = 0; k < pa.count; k++) { const seg = Math.floor(k / 8), u = Math.min(1, seg / 40), q = c.getPointAt(u), r = 0.16 * (1 - u * 0.8) * (0.85 + 0.15 * Math.sin(u * 17 + i)); pa.setXYZ(k, q.x + (pa.getX(k) - q.x) * r, q.y + (pa.getY(k) - q.y) * r * 0.75 - r * 0.35, q.z + (pa.getZ(k) - q.z) * r); }
      tube.computeVertexNormals();
      B.geo(i % 3 ? mat.bark : mat.barkD, tube, { uv: 3 });
    }
    // the Lanternshrooms' gills light the way at night
    for (const [x, z] of SITE.shrooms) glows.add(x, heightAt(x, z) + 1.0, z, 0xffd890, 1.6, 1);
  }
  // ---- mossy boulders round the wolves' lookout
  { const w = SITE.wolves;
    for (let i = 0; i < 7; i++) { const a = R() * TAU, r = 1.2 + R() * 2.4, x = w.x + Math.cos(a) * r, z = w.z + Math.sin(a) * r, s = 0.4 + R() * 0.7;
      B.geo(i % 2 ? mat.rock : mat.moss, new THREE.IcosahedronGeometry(1, 2), { p: [x, heightAt(x, z) + s * 0.2, z], s: [s * 1.3, s * 0.7, s], r: [0, R() * 6, 0] }); } }

  // ---- glowing mushrooms at the feet of the old trees nearest the edge, and round the Grove (their halo low and no
  // wider than the cluster: a larger one, seen close from the Codex across a dark bank, was a pale ball in the air; and
  // a ring's light goes with its tree where the Codex leaves the tree out, fade.js shownOf)
  const caps = [], stems = [], RM = K.rng(67);
  const ring = (x, z, n, r0, tree = null) => { for (let k = 0; k < n; k++) { const a = k / n * TAU + R() * 0.5, r = r0 * (0.8 + R() * 0.4), mx = x + Math.cos(a) * r, mz = z + Math.sin(a) * r, my = heightAt(mx, mz), s = 0.6 + R() * 0.8;
    stems.push({ p: [mx, my + 0.05 * s, mz], s: [s, s, s] }); caps.push({ p: [mx, my + 0.1 * s, mz], s: [s, s * 0.55, s], r: [(R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3] }); if (k % 3 === 0) glows.tie(glows.add(mx, my + 0.1, mz, 0x6affd0, 0.2, 1), tree);
    // (and round each a few smaller ones of the same flush, leaning out from it: one to a spot, evenly spaced round the
    // tree, they read from the Codex as pins stuck in the ground, not fungus. A hash of their own, so the rest is as it was.)
    const m = 1 + Math.floor(RM() * 3);   // (caps of fewer facets than before, so the ring costs what it did)
    for (let j = 0; j < m; j++) { const b = RM() * TAU, d = 0.05 + RM() * 0.07, cx = mx + Math.cos(b) * d, cz = mz + Math.sin(b) * d, cy = heightAt(cx, cz), q = s * (0.35 + RM() * 0.45), lx = Math.sin(b) * 0.35, lz = -Math.cos(b) * 0.35;
      stems.push({ p: [cx, cy + 0.05 * q, cz], s: [q, q, q], r: [lx, 0, lz] }); caps.push({ p: [cx + Math.cos(b) * 0.035 * q, cy + 0.095 * q, cz + Math.sin(b) * 0.035 * q], s: [q, q * 0.55, q], r: [lx, 0, lz] }); } } };
  let nr = 0;
  for (const [ti, [, x, z, s]] of trees.place.entries()) { if (nr > (low ? 20 : 60)) break; if (x < treeLineX(z) + 12 && z > -60 && z < 50 && R() < 0.35) { ring(x, z, 6 + (R() * 6 | 0), 0.7 * s, trees.trees[ti]); nr++; } }
  ring(SITE.grove.x - 3.5, SITE.grove.z + 3, 9, 1.0); ring(SITE.grove.x - 4, SITE.grove.z - 4, 7, 0.8);
  // ---- the Court's lit hollows: its people live in the old trees, and at night a lamp burns at a door in the roots or
  // hangs from a low bough, honey-gold as the Heart Grove's windows, so that the wood is lived in after dark as the town
  // is, a lamp showing here and there between the crowns (owner, 31 Dec: the Court's side read as dark silhouettes at
  // night). Sparse and dim, and each comes on at its own moment as the town's lamps do (fx.js glows, a lamp's kind);
  // the ones at a door throw a little light on the ground (main.js adds them to the pools).
  const hollows = [];
  { const ok = ([, x, z, s]) => x > treeLineX(z) + 3 && z > -78 && z < 56 && s > 0.85 && !inStage(x, z, 1.5);
    const n = trees.place.filter(ok).length, want = low ? 22 : 46, RH = K.rng(83);
    for (const [ti, t] of trees.place.entries()) { if (!ok(t) || RH() > want / Math.max(n, 1)) continue; const [, x, z, s] = t, g = heightAt(x, z);
      const dl = Math.hypot(3 - x, 64 - z), dx = (3 - x) / dl, dz = (64 - z) / dl, side = (RH() - 0.5) * 0.8, hung = RH() < 0.35;
      const r = hung ? 1.1 + RH() * 0.9 : 0.42 * s + 0.15, h = hung ? 2.6 + RH() * 1.8 : 0.45 + RH() * 0.5, lx = x + (dx - dz * side) * r, lz = z + (dz + dx * side) * r;
      // (tied to its tree: where the Codex leaves the tree out, its lamp goes with it, fade.js shownOf)
      glows.tie(glows.add(lx, g + h, lz, hung ? 0xffd49a : 0xffb262, hung ? 1.0 : 0.9, 0), trees.trees[ti]);
      if (!hung) hollows.push([lx, heightAt(lx, lz) + 0.05, lz, 1.5, 1.0, 0.62, 0.3, 0.55]); } }
  K.scatter(new THREE.CylinderGeometry(0.012, 0.018, 0.1, 5), mat.stem, stems, group).castShadow = false;
  K.scatter(new THREE.SphereGeometry(0.045, 7, 3, 0, TAU, 0, Math.PI / 2), mat.cap, caps, group).castShadow = false;

  // ---- the Bloom's lights in the grass: tiny glowing buds wherever the Bloom has spread, a few of them haloed
  const buds = [];
  for (let i = 0; i < (low ? 700 : 2200); i++) { const x = 8 + R() * 32, z = -40 + R() * 70, m = mask.at(x, z); if (m[1] < 0.55 || m[0] > 0.3) continue;
    const y = heightAt(x, z); buds.push({ p: [x, y + 0.06 + R() * 0.08, z], s: 0.4 + R() * 0.7 }); if (R() < 0.03) glows.add(x, y + 0.12, z, 0x9dffc8, 0.25, 1); }
  K.scatter(new THREE.SphereGeometry(0.02, 6, 4), lamps.fey, buds, group).castShadow = false;
  // ---- fireflies: along the forest edge, round the moonwell and the Grove, and low over the river
  for (let i = 0; i < (low ? 80 : 220); i++) { const z = -45 + R() * 90, x = treeLineX(z) - 4 + R() * 12; glows.add(x, heightAt(x, z) + 0.5 + R() * 2, z, 0xd8ff80, 0.14, 2); }
  // (round the glade's rim, not in it: the Online page looks across the glade at the well, and a firefly drifting a few
  // feet from the lens is a blot the size of the well)
  for (let i = 0; i < 30; i++) { const a = R() * TAU, r = 3.5 + R() * 3; glows.add(mw.x + Math.cos(a) * r, my + 0.4 + R() * 1.5, mw.z + Math.sin(a) * r, 0xc8ffa0, 0.1, 2); }
  for (let i = 0; i < 50; i++) { const z = -30 + R() * 70, x = riverX(z) + (R() - 0.5) * riverW(z) * 2.2; glows.add(x, -0.3 + R() * 1.2, z, 0xd8ff90, 0.12, 2); }

  B.build(group);
  group.name = 'court'; ctx.scene.add(group);
  const WP = wellLight.position.clone(), WC = wellLight.color.clone(), cWood = new THREE.Color(0xc8f0d0), cTown = new THREE.Color(0xffc488);
  // p, t: the camera and what it looks at; town: on the Concord's side of the river
  // (out while the Codex shows a kind (codexstage.js sets ctx.codexAt; update, below): the Codex lights its kind with a
  // key and a rim of its own, set as shares of the moon, and this lamp hung three tiles over the kind lit a round of the
  // ground about it at several times the moon, warm: after dark every kind stood in a disc of day-bright lawn or pale
  // setts with the night beyond its edge, the lawn under the Mite brightest. Its intensity only: no light is added or
  // taken away, so nothing is compiled)
  const stopLight = (p, t, town) => { const d = p.distanceTo(t);
    if (d > 32) { wellLight.position.copy(WP); wellLight.color.copy(WC); wellLight.distance = 11; wellLight.userData.k = 1; return; }
    // (over the subject, a little toward the camera and to its left, so faces and fronts are lit and the shapes model)
    const dx = p.x - t.x, dz = p.z - t.z, L = Math.hypot(dx, dz) || 1;
    wellLight.position.set(t.x + (dx * 0.45 - dz * 0.3) / L * Math.min(d, 6) * 0.6, t.y + 3.2, t.z + (dz * 0.45 + dx * 0.3) / L * Math.min(d, 6) * 0.6);
    wellLight.color.copy(town ? cTown : cWood); wellLight.distance = 14; wellLight.userData.k = town ? 1.25 : 2.0; };
  return { group, stopLight, hollows, update(t, L) { PU.uTime.value = t; PU.uNight.value = L.night; PU.uSky.value.copy(L.zenE).lerp(L.horE, 0.3); PU.uHor.value.copy(L.ground).multiplyScalar(0.35); wellLight.intensity = Math.max(0, L.night - 0.3) * 9 * (wellLight.userData.k ?? 1) * (ctx.codexAt ? 0 : 1);
    // (the caps kindle only as the light goes: by the Court's day, its own night a little over nothing, a straight lerp left
    // them a faint cyan in full daylight, pale pins in the litter round the Boar and the Thornspear)
    for (const m of [mat.cap]) m.emissiveIntensity = K.lerp(m.userData.r[0], m.userData.r[1], THREE.MathUtils.smoothstep(L.night, 0.25, 0.9)) * (0.5 + L.glow * 0.6); } };
}
