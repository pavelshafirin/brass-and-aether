// The railway: the line up the west bank behind the town's front (ballast, sleepers, rails, telegraph poles and wires
// beside it, a home signal before the tunnel, the tunnel portal in the north hill). (The incline's timing is still
// exported for what reads it; the incline itself went with the cliff.)
import * as K from '../../view3d_demo/kit.js';
import { builder, frame } from './build.js';
import { SITE, INCLINE, crestX, along } from './layout.js';
import { makeWires } from './wires.js';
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
  // ballast: broken stone, angular chips of grey limestone and darker slag packed together, soot-dark between them,
  // painted here (a mottled grey read as flat colour up close); its own height is its bump
  const ballastTex = (() => { const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), RB = K.rng(41);
    g.fillStyle = '#2c2a27'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { const cx = RB() * S, cy = RB() * S, r = 2.2 + RB() * 3.2, n = 5 + (RB() * 3 | 0), a0 = RB() * TAU, k = RB();
      const v = k < 0.12 ? 50 + RB() * 25 : 95 + RB() * 70, warm = (RB() - 0.4) * 10;
      for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { if (cx + dx < -8 || cx + dx > S + 8 || cy + dy < -8 || cy + dy > S + 8) continue;
        g.beginPath(); for (let j = 0; j < n; j++) { const a = a0 + j / n * TAU + (RB() - 0.5) * 0.5, rr = r * (0.7 + RB() * 0.45); const x = cx + dx + Math.cos(a) * rr, y = cy + dy + Math.sin(a) * rr; j ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fillStyle = `rgb(${v + warm | 0},${v | 0},${v - warm * 0.6 - 4 | 0})`; g.fill();
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.beginPath(); g.arc(cx + dx - r * 0.25, cy + dy - r * 0.25, r * 0.45, 0, TAU); g.fill(); } }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const ballastBump = ballastTex.clone(); ballastBump.colorSpace = THREE.NoColorSpace;
  const mat = { ballast: new THREE.MeshStandardMaterial({ color: 0xb8b2a8, roughness: 1, map: ballastTex, bumpMap: ballastBump, bumpScale: 3 }),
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
  // telegraph poles (plan.js): every ten tiles along the line on its town side, and from the line up the High Street's
  // south pavement to the telegraph office; four wires between them, sagging
  const wires = [], poles = ctx.PATHS.plan.poles.map((p) => [p.x, heightAt(p.x, p.z), p.z, p.a, p.grp]);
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
  // (ribbons that keep at least a pixel and a quarter and fade as they thin: wires.js; gl lines broke into crawling dashes)
  const wl = makeWires(wires, { color: 0x15161a, width: 0.016, opacity: 0.9 }); group.add(wl);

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
    glows.add(br.x, br.y + 0.5, br.z, 0xff7020, 1.3, 3); smoke.add(br.x, br.y + 0.5, br.z, { rate: 2.6, life: 5, rise: 0.4, size: [0.08, 0.9], spread: 0.12, dark: 0.4, alpha: 0.1 });   // (many faint puffs, not a few dense balls)
  }

  // ---- the yard's furniture: a water tower on the town side of the line (a riveted iron tank on a brick base, its
  // leather bag hanging from the swung-back arm), the signal box at the yard's throat (a brick base with the locking
  // room's small windows, the glazed cabin over it, a hipped slate roof, the stair at its end), and a buffer stop at the
  // end of each siding (a timber beam on rail-built struts, painted red)
  { const P = PATHS.plan, H = heightAt;
    { const x = -27.4, z = -22, y = H(x, z) - 0.1, m = frame(x, y, z, 0);
      B.box(mat.brick, 1.7, 1.5, 1.7, { p: [0, 0.75, 0], m });
      B.box(mat.stone, 1.85, 0.12, 1.85, { p: [0, 1.56, 0], m });
      B.box(mat.dark, 1.9, 1.0, 1.9, { p: [0, 2.12, 0], m });
      for (let i = 0; i < 5; i++) B.box(mat.iron, 1.94, 0.04, 1.94, { p: [0, 1.7 + i * 0.22, 0], m });
      B.box(mat.dark, 0.12, 0.12, 1.5, { p: [0.95, 2.3, 0], r: [0, 0, 0], m });
      B.cyl(mat.dark, 0.09, 0.12, 1.4, 8, { p: [0.95, 1.6, 0.72], m });
      B.cyl(mat.dark, 0.06, 0.06, 2.6, 6, { p: [-0.6, 1.3, 1.0], m }); }
    { const x = -26.4, z = -15.2, y = H(x, z) - 0.1, m = frame(x, y, z, Math.PI / 2);
      B.box(mat.brick, 2.4, 1.0, 1.3, { p: [0, 0.5, 0], m });
      for (const u of [-0.7, 0, 0.7]) B.box(mat.dark, 0.3, 0.32, 0.04, { p: [u, 0.62, 0.66], m });
      B.box(mat.woodD, 2.5, 0.9, 1.4, { p: [0, 1.45, 0], m });
      B.box(mat.white, 2.3, 0.08, 1.42, { p: [0, 1.12, 0], m });
      for (let k = -4; k <= 4; k++) B.box(mat.white, 0.05, 0.55, 1.44, { p: [k * 0.27, 1.5, 0], m });
      B.box(mat.dark, 2.34, 0.5, 1.36, { p: [0, 1.5, 0], m });
      B.roof(mat.dark, 2.5, 1.4, 1.9, 0.5, 0.18, { m });
      B.box(mat.woodD, 0.5, 0.06, 1.2, { p: [1.55, 0.55, 0], r: [0, 0, -0.75], m });
      B.box(mat.woodD, 0.6, 0.06, 0.6, { p: [1.45, 1.02, 0.4], m }); }
    for (const id of ['siding', 'spur']) { const r = P.road[id], p = r.d.p, [ax, az] = p[p.length - 2], [bx, bz] = p[p.length - 1], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L;
      const x = bx - dx * 0.3, z = bz - dz * 0.3, m = frame(x, H(x, z), z, Math.atan2(dx, dz));
      B.box(mat.red, 1.0, 0.22, 0.2, { p: [0, 0.42, 0], m });
      for (const u of [-0.3, 0.3]) { B.box(mat.rail, 0.06, 0.06, 0.8, { p: [u, 0.25, -0.35], r: [-0.55, 0, 0], m }); B.box(mat.rail, 0.06, 0.4, 0.06, { p: [u, 0.22, 0], m }); }
      B.box(mat.sleeper, 1.2, 0.08, 0.3, { p: [0, 0.04, -0.6], m }); } }
  // (the incline went with the cliff)
  const tubs = [], aditAt = new THREE.Vector3(-400, 0, -400);

  B.build(group);
  group.name = 'rail'; ctx.scene.add(group);
  return {
    group, aditAt, poles, moving: tubs,
    update() {},
  };
}
