// The Brass Concord's works town on the ridge: terraces of workers' houses along a high street, two tall works
// chimneys, the gasworks' holder (the gas that lights the street lamps), a rolling mill, the incline's winding house
// with its water tank and sheave, the airship mooring mast,
// the drill yard with its barracks hut and target butts, the engineers' workshop, and an iron railing along the
// cliff where the town comes to its edge. All static parts are baked by material (build.js); moving parts (the
// sheave, flags) are separate and turned in update().
import * as K from '../../view3d_demo/kit.js';
import { builder, frame } from './build.js';
import { makeWorkshop } from './workshop.js';
import { SITE } from './layout.js';
import { CODEX_LOTS } from './plan.js';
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
  const moving = [];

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


  // street lamps fed from the gasworks
  // a cast-iron lamp standard: a fluted base, a slim column with a collar and the lamplighter's cross-bar, and a square
  // lantern on top (four lit panes tapering to the foot, iron corner bars, a pyramid roof and a finial). The old one was a
  // thick pole under a lit drum, a toy at street level.
  const gasLamp = (x, z) => {
    const y = heightAt(x, z), ry = ((x * 7.3 + z * 3.1) % 1) * 0.3;
    B.cyl(mat.dark, 0.05, 0.075, 0.22, 8, { p: [x, y + 0.11, z] }); B.cyl(mat.dark, 0.06, 0.06, 0.03, 8, { p: [x, y + 0.235, z] });
    B.cyl(mat.dark, 0.02, 0.032, 1.0, 6, { p: [x, y + 0.75, z] }); B.cyl(mat.dark, 0.034, 0.034, 0.035, 6, { p: [x, y + 0.6, z] });
    B.box(mat.dark, 0.24, 0.018, 0.018, { p: [x, y + 1.12, z], r: [0, ry, 0] });
    B.cyl(mat.dark, 0.045, 0.022, 0.06, 4, { p: [x, y + 1.24, z], r: [0, ry + Math.PI / 4, 0] });
    B.cyl(lamps.gas, 0.075, 0.05, 0.17, 4, { p: [x, y + 1.355, z], r: [0, ry + Math.PI / 4, 0] });
    // (the corner bars on the lantern's corners, which lie at ry + 45 degrees and every quarter turn after)
    for (let k = 0; k < 4; k++) { const a = ry + Math.PI / 4 + k * Math.PI / 2;
      B.box(mat.dark, 0.012, 0.18, 0.012, { p: [x + Math.sin(a) * 0.063, y + 1.355, z + Math.cos(a) * 0.063], r: [0, a, 0] }); }
    B.cyl(mat.dark, 0.005, 0.1, 0.08, 4, { p: [x, y + 1.48, z], r: [0, ry + Math.PI / 4, 0] }); B.cyl(mat.dark, 0.008, 0.016, 0.05, 6, { p: [x, y + 1.54, z] });
    glows.add(x, y + 1.355, z, 0xffc070, 1.1, 0);
  };
  // (in rows along the streets' pavements at the kerb and at the corners of their junctions: plan.js lays them)
  for (const L of ctx.PATHS.plan.lamps) gasLamp(L.x, L.z);

  // (the incline and its winding house went with the cliff)
  const sheave = new THREE.Group(); sheave.userData.wheel = new THREE.Group();

  const mastTop = new THREE.Vector3();   // (the mast and its airship are models now: city.js)
  // (the telegraph office is a model now: city.js)

  // ---- the drill yard: a gravel square edged with whitewashed stones, a flagstaff, a barracks hut, the target
  // butts against an earth bank at the far end, a rack of rifles
  const flags = [];
  { const s = SITE.drill, y = heightAt(s.x, s.z), SPIDER = CODEX_LOTS.find((q) => q.kind === 'spider');
    for (let i = 0; i < 52; i++) { const t = i / 52, per = t * 4, side = Math.floor(per), k = per - side; const pts = [[-6.5, -5.5], [6.5, -5.5], [6.5, 5.5], [-6.5, 5.5]], a = pts[side], b = pts[(side + 1) % 4];
      const x = s.x + K.lerp(a[0], b[0], k), z = s.z + K.lerp(a[1], b[1], k); if (side === 0 && k > 0.85) continue;
      // (none along the yard's east side, where the Clockwork Spider stands in the Codex: turned a quarter either way its
      // lens came down a pace or two from the edge stones, and they filled the foot of its picture as big white blobs)
      if (Math.hypot(x - SPIDER.x, z - SPIDER.z) < 5.5) continue; B.rbox(mat.white, 0.22, 0.12, 0.16, 0.04, { p: [x, heightAt(x, z) + 0.05, z], r: [0, R() * 0.5, 0] }); }
    // the flagstaff with its halyard and a cleat, at the yard's south-west corner beside the butts' bank (at its
    // south-east corner it stood two paces from the Clockwork Spider's place in the Codex, and its pole and its stone
    // stood in the Spider's picture at a third of the way from the lens, tools/nearlens.js; here it is behind every
    // Codex kind of the yard or far to one side of it)
    const fx = s.x - 4.4, fz = s.z - 5.0, fy = heightAt(fx, fz);
    B.cyl(mat.white, 0.04, 0.07, 6.2, 8, { p: [fx, fy + 3.1, fz] }); B.cyl(mat.brass, 0.08, 0.08, 0.1, 8, { p: [fx, fy + 6.25, fz] });
    B.box(mat.stone, 0.5, 0.3, 0.5, { p: [fx, fy + 0.15, fz] });
    flags.push({ x: fx, y: fy + 5.2, z: fz, w: 1.4, h: 0.9, kind: 'concord' });
    // the butts: a turf bank with four targets on frames, a marker's trench in front (the bank's frustum is squared to
    // the axes before it is stretched along the butts, or the stretch shears it into a great diagonal slab)
    const bx = s.x - 4.9, bz = s.z;      // (at the yard's west end, the targets facing east down it)
    B.geo(new THREE.MeshStandardMaterial({ color: 0x5a6a3a, roughness: 1, map: K.tex('mottle', 2, 2) }), new THREE.CylinderGeometry(1.2, 2.2, 1.6, 4, 1).rotateY(Math.PI / 4), { p: [bx - 0.7, heightAt(bx, bz) + 0.7, bz], s: [0.6, 1, 2.9] });
    for (let i = 0; i < 4; i++) { const tz = bz - 3 + i * 2, ty = heightAt(bx, tz);
      B.box(mat.woodD, 0.06, 1.3, 0.06, { p: [bx + 0.4, ty + 0.65, tz - 0.4] }); B.box(mat.woodD, 0.06, 1.3, 0.06, { p: [bx + 0.4, ty + 0.65, tz + 0.4] });
      B.box(mat.canvas, 0.04, 0.8, 0.8, { p: [bx + 0.42, ty + 0.95, tz] });
      for (const [rr, mm] of [[0.32, mat.dark], [0.2, mat.white], [0.08, mat.dark]]) B.cyl(mm, rr, rr, 0.01, 20, { p: [bx + 0.45 + (0.32 - rr) * 0.05, ty + 0.95, tz], r: [0, 0, Math.PI / 2] }); }
    // a rifle rack by the hut door
    const rk = new THREE.Vector3(s.x + 3.5, heightAt(s.x + 3.5, s.z + 4.6), s.z + 4.6);
    B.box(mat.woodD, 1.0, 0.06, 0.1, { p: [rk.x, rk.y + 0.5, rk.z] }); B.box(mat.woodD, 1.0, 0.06, 0.18, { p: [rk.x, rk.y + 0.1, rk.z] });
    for (let i = 0; i < 6; i++) B.box(mat.woodD, 0.03, 0.62, 0.04, { p: [rk.x - 0.4 + i * 0.16, rk.y + 0.35, rk.z + 0.02], r: [0.12, 0, 0] });
  }

  // ---- the engineers' workshop, against the works: a closed shop, dark inside (workshop.js; the Settings page's place)
  const shop = makeWorkshop(ctx, B, SITE.bench, glows, lamps), benchAt = shop.benchAt; group.add(shop.shaft);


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
