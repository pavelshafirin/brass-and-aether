// The Brass Concord's works town on the ridge: terraces of workers' houses along a high street, two tall works
// chimneys, the gasworks' holder (the gas that lights the street lamps), a rolling mill, the incline's winding house
// with its water tank and sheave, the airship mooring mast,
// the drill yard with its barracks hut and target butts, the engineers' workshop, and an iron railing along the
// cliff where the town comes to its edge. All static parts are baked by material (build.js); moving parts (the
// sheave, flags) are separate and turned in update().
import * as K from '../../view3d_demo/kit.js';
import { builder, frame } from './build.js';
import { makeWorkshop } from './workshop.js';
import { SITE, PLATEAU, crestX, INCLINE } from './layout.js';
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;

export function makeTown(ctx) {
  const { heightAt, lamps, glows, smoke, low } = ctx, B = builder(), group = new THREE.Group(), R = K.rng(41);
  const mat = {
    brick: M.brick({ color: 0xa88a7c }), brickD: M.brick({ color: 0x8a6a60 }), stone: M.stone({ color: 0xa49c8c }), slate: M.slate({ color: 0x5e6672, rough: 0.75 }),
    wood: M.wood(), woodD: M.wood({ color: 0x4e3524 }), iron: M.iron(), dark: M.darkIron(), plate: M.plate({ color: 0x55504c }), rust: M.plate({ color: 0x6a4a3a }),
    door: M.paint(0x2d4a3c, { rough: 0.6 }), door2: M.paint(0x5a2a26, { rough: 0.6 }), pot: M.brick({ color: 0xc88860 }), brass: M.brass(), copper: M.copper(),
    glassD: new THREE.MeshStandardMaterial({ color: 0x1c2228, metalness: 0.6, roughness: 0.15 }), white: M.paint(0xd8d4c8, { rough: 0.8, metal: 0 }), soot: M.soot(), canvas: M.cloth(0xb8ad94),
    gravel: new THREE.MeshStandardMaterial({ color: 0x8a8274, roughness: 1, map: K.tex('mottle', 4, 4) }),
  };
  const P = PLATEAU, moving = [];

  // ---- a terrace of n houses, front toward local +z, centred on x. Each house: a door with a lit fanlight, a
  // window up and down with stone sills and lintels, a step; chimney stacks on the party walls with pots.
  function terrace(m, n, seed) {
    const r = K.rng(seed), w = 1.6, d = 2.6, eave = 1.9, rh = 0.85, L = n * w, x0 = -L / 2;
    B.box(mat.stone, L + 0.06, 0.16, d + 0.06, { p: [0, 0.08, 0], m });
    B.box(mat.brick, L, eave - 0.16, d, { p: [0, 0.16 + (eave - 0.16) / 2, 0], m });
    B.roof(mat.slate, L, d, eave, rh, 0.14, { m });
    B.cyl(mat.pot, 0.06, 0.06, L + 0.1, 6, { p: [0, eave + rh + 0.04, 0], r: [0, 0, Math.PI / 2], m });
    for (const sx of [-1, 1]) B.gable(mat.brick, sx * L / 2, d, eave, rh, 0.14, { m });
    B.cyl(mat.dark, 0.035, 0.035, L + 0.2, 6, { p: [0, eave - 0.02, d / 2 + 0.12], r: [0, 0, Math.PI / 2], m });     // gutter
    for (let i = 0; i < n; i++) {
      const cx = x0 + w * (i + 0.5), fz = d / 2, lit = (q) => r() < q ? lamps.window : r() < 0.5 ? lamps.windowDim : mat.glassD, flip = i % 2 ? 1 : -1;
      const dx = cx + flip * 0.42, wx = cx - flip * 0.3;
      // the door: a panelled leaf set in a stone surround under a fanlight
      B.box(mat.stone, 0.5, 0.96, 0.05, { p: [dx, 0.62, fz + 0.02], m });
      B.box(r() < 0.5 ? mat.door : mat.door2, 0.36, 0.74, 0.04, { p: [dx, 0.53, fz + 0.04], m });
      B.box(lit(0.6), 0.34, 0.12, 0.03, { p: [dx, 0.99, fz + 0.045], m });
      B.box(mat.stone, 0.52, 0.07, 0.24, { p: [dx, 0.04, fz + 0.12], m });
      B.cyl(mat.brass, 0.018, 0.018, 0.02, 6, { p: [dx + 0.12, 0.52, fz + 0.07], r: [Math.PI / 2, 0, 0], m });
      // windows, down and up
      for (const [wy, hh] of [[0.72, 0.62], [1.45, 0.54]]) {
        B.box(lit(wy < 1 ? 0.55 : 0.35), 0.44, hh, 0.03, { p: [wx, wy, fz + 0.01], m });
        B.box(mat.white, 0.03, hh, 0.035, { p: [wx, wy, fz + 0.025], m }); B.box(mat.white, 0.44, 0.03, 0.035, { p: [wx, wy + hh * 0.1, fz + 0.025], m });
        B.box(mat.stone, 0.56, 0.05, 0.1, { p: [wx, wy - hh / 2 - 0.02, fz + 0.04], m });
        B.box(mat.stone, 0.54, 0.08, 0.05, { p: [wx, wy + hh / 2 + 0.04, fz + 0.02], m });
      }
      // the back: a lit scullery window here and there, a privy door in the yard wall
      if (r() < 0.6) B.box(lit(0.5), 0.36, 0.4, 0.03, { p: [cx, 0.8, -fz - 0.01], m });
      B.box(mat.brickD, w - 0.05, 0.55, 0.08, { p: [cx, 0.27, -fz - 1.1], m });
      if (i % 2 === 0) B.box(mat.brickD, 0.08, 0.55, 1.1, { p: [cx - w / 2, 0.27, -fz - 0.55], m });
    }
    // chimney stacks on the party walls and the ends, astride the ridge, with pots; most are smoking
    for (let i = 0; i <= n; i++) {
      const cx = x0 + w * i, cy = eave + rh - 0.05;
      B.box(mat.brick, 0.42, 0.62, 0.5, { p: [cx, cy + 0.31, 0], m });
      B.box(mat.stone, 0.48, 0.06, 0.56, { p: [cx, cy + 0.63, 0], m });
      for (const pz of [-0.12, 0.12]) {
        B.cyl(mat.pot, 0.05, 0.065, 0.2, 8, { p: [cx, cy + 0.76, pz], m });
        if (r() < 0.45) { const v = new THREE.Vector3(cx, cy + 0.86, pz).applyMatrix4(m); smoke.add(v.x, v.y, v.z, { rate: 0.25, life: 5, rise: 0.35, size: [0.08, 0.55], spread: 0.1, dark: 0.8, alpha: 0.09 }); }
      }
    }
  }
  const tN = low ? 7 : 11;

  // a short row facing the foundry yard, and one behind, closing the street's west end

  // street lamps fed from the gasworks, both sides of the street and down the road
  const gasLamp = (x, z) => {
    const y = heightAt(x, z);
    B.cyl(mat.dark, 0.035, 0.05, 1.25, 8, { p: [x, y + 0.62, z] }); B.cyl(mat.dark, 0.08, 0.1, 0.08, 8, { p: [x, y + 0.04, z] });
    B.box(mat.dark, 0.05, 0.05, 0.3, { p: [x, y + 1.15, z] });
    B.cyl(lamps.gas, 0.08, 0.06, 0.16, 6, { p: [x, y + 1.33, z] }); B.cyl(mat.dark, 0.01, 0.11, 0.07, 6, { p: [x, y + 1.44, z] });
    glows.add(x, y + 1.34, z, 0xffc070, 1.1, 0);
  };
  for (let x = -34; x > -52; x -= 4) { gasLamp(x, 1.45); gasLamp(x - 2, 3.6); }
  for (const [x, z] of [[-31.5, -2], [-30, 9]]) gasLamp(x, z);
  // the parade's lamps on its cliff side, between the places where the Codex's soldiers stand (city.js, muster.js): at
  // night a figure on show stands in a lamp's light, not in the dark
  for (let z = 14.5; z < 48; z += 6) gasLamp(-28.6, z);

  // ---- the incline's winding house at the top of the cliff: an engine house, its boiler stack, the sheave wheel
  // over the cliff edge that the rope runs round, and a water tank on piers for the boiler
  const sheave = new THREE.Group();
  { const s = SITE.winding, y = heightAt(s.x, s.z), m = frame(s.x - 2.2, y, s.z, 0);
    B.box(mat.stone, 3.2, 0.18, 2.6, { p: [0, 0.09, 0], m }); B.box(mat.brick, 3, 2.3, 2.4, { p: [0, 1.25, 0], m });
    B.roof(mat.slate, 3, 2.4, 2.4, 0.8, 0.14, { m }); for (const sx of [-1, 1]) B.gable(mat.brick, sx * 1.5, 2.4, 2.4, 0.8, 0.14, { m });
    for (const wz of [-0.6, 0.6]) { B.box(lamps.window, 0.04, 0.9, 0.42, { p: [1.51, 1.4, wz], m }); B.geo(mat.stone, new THREE.CylinderGeometry(0.23, 0.23, 0.06, 12, 1, false, 0, Math.PI), { p: [1.52, 1.85, wz], r: [0, 0, -Math.PI / 2], m }); }
    B.box(lamps.window, 0.04, 0.9, 0.42, { p: [-1.51, 1.4, 0], m });
    const sx = s.x - 2.2 - 0.8, sz = s.z - 1.6; B.box(mat.brickD, 0.6, 4.6, 0.6, { p: [sx, y + 2.3, sz] }); B.box(mat.soot, 0.5, 0.06, 0.5, { p: [sx, y + 4.62, sz] });
    smoke.add(sx, y + 4.7, sz, { rate: 1.2, life: 7, rise: 0.5, size: [0.3, 2.2], dark: 0.85, alpha: 0.5 });
    // the headgear: two raking timber legs and a back stay carrying the sheave's axle over the head of the incline
    const hx = INCLINE.top[0] + 1.2, hz = s.z, hy = y;
    for (const dz of [-0.75, 0.75]) { B.beam(mat.woodD, [hx - 0.8, hy, hz + dz], [hx + 0.2, hy + 2.3, hz + dz * 0.45], 0.16); B.beam(mat.woodD, [hx + 1.2, hy, hz + dz], [hx + 0.2, hy + 2.3, hz + dz * 0.45], 0.14); }
    B.beam(mat.woodD, [hx + 0.2, hy + 1.2, hz - 0.6], [hx + 0.2, hy + 1.2, hz + 0.6], 0.1);
    sheave.position.set(hx + 0.2, hy + 2.3, hz);
    const wheel = new THREE.Group(); sheave.add(wheel);
    K.mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 40), M.iron(), { parent: wheel });
    for (let k = 0; k < 8; k++) K.mesh(K.box(0.03, 1.48, 0.03, 0), M.iron(), { rot: [0, 0, k / 8 * Math.PI], parent: wheel });
    K.mesh(K.cyl(0.09, 0.09, 0.5, 10), M.darkIron(), { rot: [Math.PI / 2, 0, 0], parent: wheel });
    sheave.userData.wheel = wheel; group.add(sheave);
    // the water tank
    const tx = s.x - 2.5, tz = s.z + 3.2;
    for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) B.box(mat.brickD, 0.32, 2.2, 0.32, { p: [tx + dx, y + 1.1, tz + dz] });
    B.box(mat.rust, 2.0, 1.0, 2.0, { p: [tx, y + 2.7, tz], uv: 1 }); B.box(mat.dark, 2.08, 0.08, 2.08, { p: [tx, y + 2.22, tz] });
    B.cyl(mat.dark, 0.06, 0.06, 2.4, 8, { p: [tx + 1.08, y + 1.4, tz] }); }

  const mastTop = new THREE.Vector3();   // (the mast and its airship are models now: city.js)
  // (the telegraph office is a model now: city.js)

  // ---- the drill yard: a gravel square edged with whitewashed stones, a flagstaff, a barracks hut, the target
  // butts against an earth bank at the far end, a rack of rifles
  const flags = [];
  { const s = SITE.drill, y = heightAt(s.x, s.z);
    for (let i = 0; i < 52; i++) { const t = i / 52, per = t * 4, side = Math.floor(per), k = per - side; const pts = [[-6.5, -5.5], [6.5, -5.5], [6.5, 5.5], [-6.5, 5.5]], a = pts[side], b = pts[(side + 1) % 4];
      const x = s.x + K.lerp(a[0], b[0], k), z = s.z + K.lerp(a[1], b[1], k); if (side === 0 && k > 0.85) continue; B.rbox(mat.white, 0.22, 0.12, 0.16, 0.04, { p: [x, heightAt(x, z) + 0.05, z], r: [0, R() * 0.5, 0] }); }
    // the flagstaff with its halyard and a cleat
    const fx = s.x - 4.5, fz = s.z - 4.2, fy = heightAt(fx, fz);
    B.cyl(mat.white, 0.04, 0.07, 6.2, 8, { p: [fx, fy + 3.1, fz] }); B.cyl(mat.brass, 0.08, 0.08, 0.1, 8, { p: [fx, fy + 6.25, fz] });
    B.box(mat.stone, 0.5, 0.3, 0.5, { p: [fx, fy + 0.15, fz] });
    flags.push({ x: fx, y: fy + 5.2, z: fz, w: 1.4, h: 0.9, kind: 'concord' });
    // the barracks hut along the north side
    const hm = frame(s.x + 1, y, s.z - 7.8, 0);
    B.box(mat.stone, 7.2, 0.25, 2.6, { p: [0, 0.12, 0], m: hm }); B.box(mat.wood, 7, 1.5, 2.4, { p: [0, 1.0, 0], m: hm, uv: [1, 1] });
    B.roof(mat.slate, 7, 2.4, 1.75, 0.7, 0.18, { m: hm }); for (const sx of [-1, 1]) B.gable(mat.wood, sx * 3.5, 2.4, 1.75, 0.7, 0.1, { m: hm });
    for (let i = 0; i < 5; i++) { B.box(lamps.window, 0.55, 0.55, 0.04, { p: [-2.8 + i * 1.4, 1.1, 1.21], m: hm }); B.box(mat.white, 0.62, 0.05, 0.07, { p: [-2.8 + i * 1.4, 0.8, 1.24], m: hm }); }
    B.box(mat.door, 0.45, 0.9, 0.04, { p: [3.0, 0.7, 1.21], m: hm }); B.box(mat.wood, 0.9, 0.12, 0.5, { p: [3.0, 0.31, 1.45], m: hm });
    B.box(mat.brick, 0.35, 0.8, 0.35, { p: [-2, 2.3, 0], m: hm });
    // the butts: a turf bank with four targets on frames, a marker's trench in front (the bank's frustum is squared to
    // the axes before it is stretched along the butts, or the stretch shears it into a great diagonal slab)
    const bx = s.x + 7.8, bz = s.z;
    B.geo(new THREE.MeshStandardMaterial({ color: 0x5a6a3a, roughness: 1, map: K.tex('mottle', 2, 2) }), new THREE.CylinderGeometry(1.2, 2.2, 1.6, 4, 1).rotateY(Math.PI / 4), { p: [bx + 0.6, heightAt(bx, bz) + 0.7, bz], s: [0.75, 1, 2.9] });
    for (let i = 0; i < 4; i++) { const tz = bz - 3 + i * 2, ty = heightAt(bx, tz);
      B.box(mat.woodD, 0.06, 1.3, 0.06, { p: [bx - 0.4, ty + 0.65, tz - 0.4] }); B.box(mat.woodD, 0.06, 1.3, 0.06, { p: [bx - 0.4, ty + 0.65, tz + 0.4] });
      B.box(mat.canvas, 0.04, 0.8, 0.8, { p: [bx - 0.42, ty + 0.95, tz] });
      for (const [rr, mm] of [[0.32, mat.dark], [0.2, mat.white], [0.08, mat.dark]]) B.cyl(mm, rr, rr, 0.01, 20, { p: [bx - 0.45 - (0.32 - rr) * 0.05, ty + 0.95, tz], r: [0, 0, Math.PI / 2] }); }
    // a rifle rack by the hut door
    const rk = new THREE.Vector3(4.2, 0, 1.5).applyMatrix4(hm);
    B.box(mat.woodD, 1.0, 0.06, 0.1, { p: [rk.x, rk.y + 0.5, rk.z] }); B.box(mat.woodD, 1.0, 0.06, 0.18, { p: [rk.x, rk.y + 0.1, rk.z] });
    for (let i = 0; i < 6; i++) B.box(mat.woodD, 0.03, 0.62, 0.04, { p: [rk.x - 0.4 + i * 0.16, rk.y + 0.35, rk.z + 0.02], r: [0.12, 0, 0] });
  }

  // ---- the engineers' workshop, against the works: a closed shop, dark inside (workshop.js; the Settings page's place)
  const shop = makeWorkshop(ctx, B, SITE.bench, glows, lamps), benchAt = shop.benchAt; group.add(shop.shaft);

  // ---- an iron railing along the cliff edge where the town meets it, and dry-stone walls round the yards
  for (let z = -36; z < 17; z += 1.2) {
    const x = crestX(z) - 1.3; if (Math.abs(z - SITE.winding.z) < 2.2) continue;
    const y = heightAt(x, z), x2 = crestX(z + 1.2) - 1.3, y2 = heightAt(x2, z + 1.2);
    B.cyl(mat.dark, 0.025, 0.025, 0.55, 5, { p: [x, y + 0.27, z] });
    for (const yy of [0.5, 0.28]) B.beam(mat.dark, [x, y + yy, z], [x2, y2 + yy, z + 1.2], 0.022, { round: true });
  }
  for (let x = -60; x < -30; x += 1.1) { const z = -31.5 + Math.sin(x * 0.3) * 0.2, y = heightAt(x, z); B.rbox(mat.stone, 1.15, 0.6, 0.45, 0.06, { p: [x, y + 0.25, z], r: [0, (R() - 0.5) * 0.08, 0] }); }

  B.build(group);
  shop.meshes = group.children.filter((o) => o.isMesh && shop.mats.has(o.material));
  group.name = 'town'; ctx.scene.add(group);
  return {
    group, flags, benchAt, shopView: shop.view, mastTop, moving: [sheave, shop.shaft],
    update(t, L, camera) {
      if (camera) shop.update(L, camera, t);
      // the sheave turns while the incline runs (see the incline's wagons in rail.js: same cycle)
      sheave.userData.wheel.rotation.z = -ctx.inclineS(t) / 0.75;
    },
  };
}
