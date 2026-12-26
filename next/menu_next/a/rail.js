// The railways: the Nightrail Syndicate's line up the valley (ballast, sleepers, rails, telegraph poles and wires
// beside it, a home signal before the tunnel, the tunnel portal in the north hill), and the Concord's rope-worked
// incline from the coal seam at the cliff foot up to the works (two tracks, rope rollers, two coal tubs that pass
// each other, an adit into the seam, the coal stockpile). The incline's timing is exported so the winding house's
// sheave turns with it.
import * as K from '../../view3d_demo/kit.js';
import { builder, frame } from './build.js';
import { SITE, INCLINE, crestX, along } from './layout.js';
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;
export const GAUGE = 0.6;

// a profile ([u, v] pairs: u across, v up) swept along a path of {x, y, z, dx, dz}; the profile stays upright
function sweep(path, prof, closed = false) {
  const pos = [], idx = [], n = prof.length;
  path.forEach((p) => { const nx = -p.dz, nz = p.dx; for (const [u, v] of prof) pos.push(p.x + nx * u, p.y + v, p.z + nz * u); });
  for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < n - (closed ? 0 : 1); k++) { const a = i * n + k, b = i * n + (k + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// the incline runs a cycle: wait loaded at the foot, haul up, wait while the full tub is tipped at the top, run down
export const INC = { L: Math.hypot(INCLINE.top[0] - INCLINE.foot[0], INCLINE.top[2] - INCLINE.foot[2]), wait: 7, run: 16 };
export function inclineK(t) {        // 0 .. 1: how far the up-bound tub is along (the other is at 1 - k)
  const c = (INC.wait + INC.run) * 2, x = ((t % c) + c) % c;
  if (x < INC.wait) return 0; if (x < INC.wait + INC.run) return K.smooth((x - INC.wait) / INC.run);
  if (x < INC.wait * 2 + INC.run) return 1; return 1 - K.smooth((x - INC.wait * 2 - INC.run) / INC.run);
}
// the rope paid out so far (for the sheave): total distance moved, always increasing
export function inclineS(t) { const c = (INC.wait + INC.run) * 2, n = Math.floor(t / c), k = inclineK(t), x = t - n * c; return (n * 2 + (x < INC.wait * 2 + INC.run ? k : 2 - k)) * INC.L; }

export function makeRail(ctx) {
  const { heightAt, PATHS, glows, smoke, lamps, low } = ctx, B = builder(), group = new THREE.Group(), R = K.rng(77);
  const mat = { ballast: new THREE.MeshStandardMaterial({ color: 0x6e6860, roughness: 1, map: K.tex('mottle', 1, 1), bumpMap: K.tex('rough', 1, 1), bumpScale: 4 }),
    sleeper: M.wood({ color: 0x4a3a2c }), rail: M.steel({ rough: 0.4 }), dark: M.darkIron(), iron: M.iron(), stone: M.stone({ color: 0x8e887c }), brick: M.brick({ color: 0x8a6a60 }),
    wood: M.wood(), woodD: M.wood({ color: 0x4e3524 }), white: M.paint(0xd8d4c8, { rough: 0.8, metal: 0 }), red: M.paint(0xa83024, { rough: 0.6 }), coal: new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.5, metalness: 0.2, map: K.tex('mottle', 3, 3) }),
    tunnel: new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1, side: THREE.BackSide }) };
  const rail = PATHS.rail.filter((p) => p.z > SITE.tunnel.z - 12);
  // ballast shoulders, then sleepers, then the two rails
  B.geo(mat.ballast, sweep(rail, [[-1.35, -0.25], [-0.8, 0.1], [0.8, 0.1], [1.35, -0.25]]), { uv: 0.8 });
  const sl = [];
  for (let s = rail[0].s; s < rail[rail.length - 1].s; s += 0.3) { const p = along(rail, s); sl.push({ p: [p.x, p.y + 0.13, p.z], r: [0, Math.atan2(p.dx, p.dz), 0], s: [1, 1, 1] }); }
  const slG = new THREE.BoxGeometry(1.1, 0.06, 0.12); slG.rotateY(Math.PI / 2);
  const sleepers = K.scatter(slG, mat.sleeper, sl, group); sleepers.castShadow = false;
  for (const sd of [-1, 1]) B.geo(mat.rail, sweep(rail, [[sd * GAUGE / 2 - 0.025, 0.16], [sd * GAUGE / 2 - 0.025, 0.21], [sd * GAUGE / 2 + 0.025, 0.21], [sd * GAUGE / 2 + 0.025, 0.16]], true), { uv: 1 });
  // telegraph poles every ten tiles on the cliff side of the line, four wires between them, sagging
  const wires = [], poles = [];
  for (let s = rail[0].s + 6; s < rail[rail.length - 1].s - 4; s += 10) { const p = along(rail, s), x = p.x + p.dz * 2.4, z = p.z - p.dx * 2.4, y = heightAt(x, z); poles.push([x, y, z, Math.atan2(p.dx, p.dz)]); }
  // and up the road to the telegraph office on the cliff
  for (let i = 0; i < PATHS.road.length && PATHS.road[i].x < -8; i += 18) { const p = PATHS.road[i], x = p.x - p.dz * 1.9, z = p.z + p.dx * 1.9; poles.push([x, heightAt(x, z), z, Math.atan2(p.dx, p.dz), 1]); }
  const tips = poles.map(([x, y, z, a]) => { const H = 2.7;
    B.cyl(mat.woodD, 0.045, 0.07, H, 7, { p: [x, y + H / 2, z] });
    B.box(mat.woodD, 0.9, 0.07, 0.08, { p: [x, y + H - 0.2, z], r: [0, a, 0] });
    const ca = Math.cos(a), sa = Math.sin(a), out = [];
    for (const u of [-0.38, -0.14, 0.14, 0.38]) { const px = x + ca * u, pz = z - sa * u; B.cyl(mat.white, 0.022, 0.022, 0.07, 6, { p: [px, y + H - 0.12, pz] }); out.push([px, y + H - 0.08, pz]); }
    return out; });
  const linkPoles = (a, b) => { for (let k = 0; k < 4; k++) { const A = tips[a][k], C = tips[b][k], L = Math.hypot(C[0] - A[0], C[2] - A[2]);
    for (let j = 0; j < 8; j++) { const t0 = j / 8, t1 = (j + 1) / 8, sag = (t) => -4 * t * (1 - t) * L * 0.018;
      wires.push(K.lerp(A[0], C[0], t0), K.lerp(A[1], C[1], t0) + sag(t0), K.lerp(A[2], C[2], t0), K.lerp(A[0], C[0], t1), K.lerp(A[1], C[1], t1) + sag(t1), K.lerp(A[2], C[2], t1)); } } };
  // (the road's line runs into the telegraph office's mast, city.js: the span of poles that passes it is cut there and
  // both ends meet the mast's top arm instead)
  const tg = ctx.city && ctx.city.telegraph, mi = tg ? tips.push(tg.tips) - 1 : -1;
  for (let i = 0; i < poles.length - 1; i++) {
    if (!poles[i][4] !== !poles[i + 1][4]) continue;
    if (tg && poles[i][4]) { const [ax, , az] = poles[i], [bx, , bz] = poles[i + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((tg.x - ax) * dx + (tg.z - az) * dz) / (dx * dx + dz * dz)));
      if (Math.hypot(ax + dx * t - tg.x, az + dz * t - tg.z) < 5) { linkPoles(i, mi); linkPoles(mi, i + 1); continue; } }
    linkPoles(i, i + 1);
  }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
  const wl = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x15161a, transparent: true, opacity: 0.75 })); group.add(wl);

  // ---- the tunnel portal: a dressed-stone face with a horseshoe arch, a keystone dated 1851, buttresses and wing
  // walls holding back the hill, and the dark bore behind it
  { const p = rail.find((q) => q.z < SITE.tunnel.z + 0.5) || rail[rail.length - 1], x = p.x, z = p.z, y = p.y, m = frame(x, y, z, Math.atan2(p.dx, p.dz) + Math.PI);
    const W = 8, H = 6.5, aw = 1.6, ah = 2.6;
    const sh = new THREE.Shape([new THREE.Vector2(-W / 2, -0.4), new THREE.Vector2(W / 2, -0.4), new THREE.Vector2(W / 2, H), new THREE.Vector2(-W / 2, H)]);
    const hole = new THREE.Path(); hole.moveTo(-aw, -0.4); hole.lineTo(-aw, ah); hole.absarc(0, ah, aw, Math.PI, 0, true); hole.lineTo(aw, -0.4); hole.lineTo(-aw, -0.4); sh.holes.push(hole);
    const fg = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }); fg.translate(0, 0, -0.45);
    B.geo(mat.stone, fg, { m, uv: 1.2 });
    for (let k = 0; k < 13; k++) { const a = Math.PI - k / 12 * Math.PI; B.box(mat.stone, 0.3, 0.42, 0.98, { p: [Math.cos(a) * (aw + 0.2), ah + Math.sin(a) * (aw + 0.2), 0], r: [0, 0, a - Math.PI / 2], m, uv: 1.2 }); }
    B.box(mat.stone, W + 0.5, 0.35, 1.2, { p: [0, H + 0.1, 0], m }); B.box(mat.stone, W + 0.3, 0.2, 1.05, { p: [0, H - 0.25, 0], m });
    for (const sx of [-1, 1]) { B.box(mat.stone, 0.7, H + 0.2, 1.3, { p: [sx * (W / 2 - 0.35), H / 2 - 0.2, 0.1], m });
      B.geo(mat.stone, new THREE.BoxGeometry(0.8, H * 0.8, 6), { p: [sx * (W / 2 + 1.6), H * 0.35, -0.5], r: [0, sx * 0.55, 0], m }); }
    B.geo(mat.tunnel, new THREE.CylinderGeometry(aw + 0.05, aw + 0.05, 14, 20, 1, true, Math.PI / 2, Math.PI), { p: [0, ah, -7], r: [Math.PI / 2, 0, 0], m, keepUV: true });
    B.geo(mat.tunnel, new THREE.BoxGeometry(aw * 2 + 0.1, ah + 0.4, 14), { p: [0, ah / 2 - 0.4, -7], m, keepUV: true });
    // the home signal, a hundred yards out: a lattice post, a red arm and its lamp, a ladder
    const sp = rail.find((q) => q.z < SITE.tunnel.z + 16), sx = sp.x - sp.dz * 1.5, sz = sp.z + sp.dx * 1.5, sy = heightAt(sx, sz);
    B.cyl(mat.white, 0.05, 0.08, 4.2, 8, { p: [sx, sy + 2.1, sz] }); B.cyl(mat.dark, 0.09, 0.1, 0.16, 8, { p: [sx, sy + 4.25, sz] });
    B.box(mat.red, 0.9, 0.16, 0.03, { p: [sx + 0.5, sy + 3.7, sz] }); B.box(mat.white, 0.06, 0.14, 0.035, { p: [sx + 0.75, sy + 3.7, sz] });
    B.box(mat.dark, 0.16, 0.2, 0.14, { p: [sx + 0.05, sy + 3.45, sz + 0.06] }); B.cyl(lamps.signalR, 0.04, 0.04, 0.02, 10, { p: [sx + 0.05, sy + 3.45, sz + 0.14], r: [Math.PI / 2, 0, 0] });
    glows.add(sx + 0.05, sy + 3.45, sz + 0.18, 0xff3020, 0.7, 0);
    for (let k = 0; k < 11; k++) B.box(mat.dark, 0.18, 0.02, 0.02, { p: [sx, sy + 0.3 + k * 0.33, sz + 0.09] });
    // a platelayers' hut by the line, a brazier glowing in front of it
    const hm = frame(sp.x - sp.dz * 3.6, heightAt(sp.x - sp.dz * 3.6, sp.z + sp.dx * 3.6 + 5), sp.z + sp.dx * 3.6 + 5, Math.atan2(sp.dx, sp.dz) + Math.PI / 2);
    B.box(mat.brick, 1.5, 1.2, 1.2, { p: [0, 0.6, 0], m: hm }); B.roof(M.slate({ color: 0x5e6672 }), 1.5, 1.2, 1.2, 0.4, 0.1, { m: hm }); for (const s2 of [-1, 1]) B.gable(mat.brick, s2 * 0.75, 1.2, 1.2, 0.4, 0.1, { m: hm });
    B.box(mat.woodD, 0.4, 0.8, 0.04, { p: [0.3, 0.4, 0.61], m: hm }); B.box(lamps.window, 0.3, 0.3, 0.04, { p: [-0.35, 0.75, 0.61], m: hm });
    const br = new THREE.Vector3(0.2, 0, 1.3).applyMatrix4(hm); B.cyl(mat.dark, 0.12, 0.09, 0.3, 8, { p: [br.x, br.y + 0.3, br.z], open: true }); B.cyl(lamps.fire, 0.11, 0.11, 0.02, 8, { p: [br.x, br.y + 0.4, br.z] });
    glows.add(br.x, br.y + 0.5, br.z, 0xff7020, 1.3, 3); smoke.add(br.x, br.y + 0.5, br.z, { rate: 0.8, life: 4, rise: 0.4, size: [0.1, 0.8], dark: 0.4, alpha: 0.3 });
  }

  // ---- the incline: two tracks down the cut in the cliff, rope rollers between the rails, the tubs
  const [ax, az, ay] = INCLINE.top, [bx, bz] = INCLINE.foot, inc = PATHS.incline, by = inc[inc.length - 1].y;
  const incG = (off) => inc.map((p) => ({ x: p.x, y: p.y, z: p.z + off, dx: (bx - ax) / INC.L, dz: 0 }));
  const IG = 0.42;
  for (const off of [-0.55, 0.55]) {
    const pth = incG(off);
    for (const sd of [-1, 1]) B.geo(mat.rail, sweep(pth, [[sd * IG / 2 - 0.02, 0.12], [sd * IG / 2 - 0.02, 0.16], [sd * IG / 2 + 0.02, 0.16], [sd * IG / 2 + 0.02, 0.12]], true), { uv: 1 });
    for (let k = 0; k < pth.length; k += 1) { const p = pth[k]; B.box(mat.sleeper, 0.1, 0.05, 0.7, { p: [p.x, p.y + 0.09, p.z] }); if (k % 6 === 3) B.cyl(mat.iron, 0.035, 0.035, 0.14, 8, { p: [p.x, p.y + 0.15, p.z], r: [Math.PI / 2, 0, 0] }); }
  }
  const slope = Math.atan2(ay - by, bx - ax);
  // the rope: from the sheave down each track to its tub (two lines, re-strung each frame)
  const ropeG = new THREE.BufferGeometry(); ropeG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
  const rope = new THREE.LineSegments(ropeG, new THREE.LineBasicMaterial({ color: 0x2a2620 })); rope.frustumCulled = false; group.add(rope);
  const tub = () => { const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    K.mesh(K.box(0.55, 0.32, 0.4, 0.02), M.plate({ color: 0x4a4440 }), { pos: [0, 0.3, 0], parent: body });
    K.mesh(K.box(0.5, 0.06, 0.36, 0.01), mat.coal, { pos: [0, 0.46, 0], parent: body });
    for (const sx of [-0.17, 0.17]) for (const sz of [-0.21, 0.21]) K.mesh(K.cyl(0.07, 0.07, 0.04, 12), M.darkIron(), { pos: [sx, 0.12, sz], rot: [Math.PI / 2, 0, 0], parent: body });
    group.add(g); return g; };
  const tubs = [tub(), tub()];
  // the adit into the seam: a timbered mouth set in the cliff foot beside the incline, a short track out of it, a
  // stockpile of coal and a tub on the stub
  const adZ = INCLINE.foot[1] - 4.5; let adX = INCLINE.foot[0];
  while (heightAt(adX - 0.25, adZ) < by + 1.5 && adX > INCLINE.foot[0] - 12) adX -= 0.25;
  { const y = by, m = frame(adX + 0.15, y, adZ, Math.PI / 2);
    for (const sx of [-0.55, 0.55]) B.box(mat.woodD, 0.16, 1.25, 0.16, { p: [sx, 0.62, 0], m });
    B.box(mat.woodD, 1.45, 0.18, 0.2, { p: [0, 1.3, 0], m }); B.box(new THREE.MeshStandardMaterial({ color: 0x050506, roughness: 1 }), 0.95, 1.2, 0.3, { p: [0, 0.6, -0.2], m });
    B.box(mat.woodD, 1.6, 0.1, 0.12, { p: [0, 1.45, 0.05], m });
    const lp = new THREE.Vector3(0.75, 1.2, 0.2).applyMatrix4(m); B.cyl(lamps.gas, 0.04, 0.04, 0.08, 6, { p: [lp.x, lp.y, lp.z] }); glows.add(lp.x, lp.y, lp.z, 0xffb060, 0.7, 3);
    const stub = []; for (let k = 0; k <= 12; k++) stub.push({ x: adX + 0.3 + k * 0.4, y: heightAt(adX + 0.3 + k * 0.4, adZ), z: adZ, dx: 1, dz: 0 });
    for (const sd of [-1, 1]) B.geo(mat.rail, sweep(stub, [[sd * IG / 2 - 0.02, 0.06], [sd * IG / 2 - 0.02, 0.1], [sd * IG / 2 + 0.02, 0.1], [sd * IG / 2 + 0.02, 0.06]], true), { uv: 1 });
    for (const p of stub) B.box(mat.sleeper, 0.08, 0.04, 0.6, { p: [p.x, p.y + 0.03, p.z] });
    // the stockpile, coal tipped from the tubs, and a shovel stuck in it
    const cx = INCLINE.foot[0] + 2.2, cz = adZ + 1.2, cy = heightAt(cx, cz);
    B.geo(mat.coal, new THREE.ConeGeometry(1.5, 1.0, 14, 3), { p: [cx, cy + 0.42, cz], s: [1.3, 1, 1] });
    B.beam(mat.woodD, [cx - 0.6, cy + 0.6, cz + 0.6], [cx - 0.95, cy + 1.25, cz + 0.95], 0.03, { round: true });
  }
  const aditAt = new THREE.Vector3(adX, by, adZ);

  B.build(group);
  ctx.scene.add(group);
  const pos = ropeG.attributes.position, sheaveP = new THREE.Vector3(ax + 1.4, ay + 1.6, az);
  return {
    group, aditAt, poles, moving: tubs,
    update(t) {
      const k = inclineK(t);
      [k, 1 - k].forEach((kk, i) => { const off = i ? 0.55 : -0.55, s = 0.04 + kk * 0.9, x = K.lerp(bx, ax, s), y = K.lerp(by, ay, s), z = az + off;
        tubs[i].position.set(x, y, z); tubs[i].rotation.z = slope;
        pos.setXYZ(i * 2, sheaveP.x, sheaveP.y, z * 0.3 + az * 0.7); pos.setXYZ(i * 2 + 1, x - 0.3, y + 0.22, z); });
      pos.needsUpdate = true;
    },
  };
}
