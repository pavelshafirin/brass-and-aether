// The Concord's stops seen close: what the nearest few yards of a working place hold. Goods stacked by the telegraph
// office's door, a water butt at its corner, posters pasted up beside the counter window, a handcart left by the mast,
// the messenger's dog; ammunition boxes, a butt and a handcart at the drill yard's hut; a stack of spare sleepers and
// coal dust along the line at the cutting; and along every wall's foot the weeds that come up between the flags (dock and
// grass). The ground under them is painted by ground.js (paintYards). Props are the menu's own models
// (models/yard.js) drawn by rigs.js; the posters and the weeds are made here, one draw call each.
import * as THREE from 'three';
import * as YARD from './models/yard.js';
import { SITE, riverX, riverW } from './layout.js';
import { BLD_SCALE as S } from './city.js';
import { PIECES } from './plan.js';
import { mergeStatic } from './merge.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
// the telegraph office in its own frame (models/works.js TG: 2.5 by 1.7, drawn at S); u along its front, v out of it
export const OFFICE = { W: 2.5, D: 1.7 };
export function officeAt(u, v) { const sg = SITE.signal, c = Math.cos(sg.yaw), sn = Math.sin(sg.yaw); return [sg.x + S * (u * c + v * sn), sg.z + S * (-u * sn + v * c)]; }
// the drill yard's hut (town.js): its middle and its frame (front toward +z)
export const HUT = { x: SITE.drill.x + 1, z: SITE.drill.z - 7.0, w: 7.2, d: 2.6 };   // (the hut is gone: its props stand at the yard's north edge)

// the Knoll's picket fire and the lineman's hut lamp at the cutting, where main.js lays their light on the ground
// (it builds the pools before this file's things are made)
export const FIRE = { x: SITE.knoll.x + 1.2, z: SITE.knoll.z - 6.4 };
export const HUT_LAMP = { x: SITE.tunnel.x - 5.0, z: SITE.tunnel.z + 12.3 };
export function yardPools(H) { return [...PIECES.filter((q) => q.name === 'a picket fire').map((q) => [q.x, H(q.x, q.z) + 0.05, q.z, 2.2, 1.0, 0.55, 0.22, 2.2]), [FIRE.x, H(FIRE.x, FIRE.z) + 0.05, FIRE.z, 3.4, 1.0, 0.55, 0.22, 2.8], [HUT_LAMP.x + 0.9, H(HUT_LAMP.x + 0.9, HUT_LAMP.z) + 0.05, HUT_LAMP.z, 1.8, 1.0, 0.66, 0.3, 1.8]]; }

export function makeYards(ctx) {
  const { heightAt: H, rigs, scene, lamps, glows, smoke } = ctx, R = rng(911), group = new THREE.Group(); group.name = 'yards';
  const SRC = new URL('./models/yard.js', import.meta.url).href;
  const put = (key, x, z, yaw, o = {}) => { rigs.load(key, YARD[key], { src: SRC, scale: S, lodPx: [300, 60] }); return rigs.add(key, { x, y: H(x, z) + (o.dy || 0), z, yaw, team: 0x3a5a8c, seed: R() }); };
  const sg = SITE.signal, yaw = sg.yaw;

  // ---- the telegraph office: goods by the door (left of it), the water butt at the left corner, the handcart on
  // the mast's side with its shafts down, the dog by the step
  { let p = officeAt(-1.12, 1.02); put('goods', p[0], p[1], yaw + 0.25);
    p = officeAt(-1.38, 0.62); put('butt', p[0], p[1], yaw);
    p = officeAt(1.35, 1.45); put('handcart', p[0], p[1], yaw - 2.2);
    p = officeAt(-0.25, 1.32);
    rigs.add('dog', { x: p[0], y: H(p[0], p[1]), z: p[1], yaw: yaw + 0.9, team: 0x6a4a30, clip: 'idle', seed: 0.7, rate: 0.6 }); }
  // kerbstones round the setts apron (ground.js paints it), so it ends at an edge and not in a smear
  { const kerb = new THREE.MeshStandardMaterial({ color: 0x7a746a, roughness: 0.82 }), list = [];
    const run = (u0, v0, u1, v1) => { const n = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) * S / 0.42)); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; list.push([u0 + (u1 - u0) * k, v0 + (v1 - v0) * k, Math.atan2(u1 - u0, v1 - v0)]); } };
    run(-1.7, 2.5, 1.1, 2.5); run(-1.7, 0.9, -1.7, 2.5); run(1.1, 1.42, 1.1, 2.5);
    const g = new THREE.BoxGeometry(0.1, 0.09, 0.4 * 1.0), im = new THREE.InstancedMesh(g, kerb, list.length), o = new THREE.Object3D();
    list.forEach(([u, v, a], i) => { const [x, z] = officeAt(u, v); o.position.set(x, H(x, z) + 0.015, z); o.rotation.set((R() - 0.5) * 0.04, yaw + a, (R() - 0.5) * 0.05); o.scale.set(1, 1, 0.95 + R() * 0.1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.receiveShadow = true; im.castShadow = true; group.add(im); }
  // (each place's small things in a group of its own, merged by material at the end: one draw call or two a place,
  // and a place out of view is not drawn)
  const sites = [], site = () => { const g = new THREE.Group(); group.add(g); sites.push(g); return g; };
  let cur = site();
  // the posters: pasted to the front wall right of the counter window, one over another's torn corner; and a bill on
  // the mast's foot
  { const tex = posterTex(), mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, transparent: false, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const quad = (u0, u1, v0, v1, w, h) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0)); return g; };
    const gy = H(sg.x, sg.z), fz = OFFICE.D / 2 + 0.006;
    const add = (g, u, y, rz) => { const [x, z] = officeAt(u, fz), m = new THREE.Mesh(g, mat); m.position.set(x, gy + y * S, z); m.rotation.set(0, yaw, rz); m.receiveShadow = true; cur.add(m); };
    add(quad(0, 0.33, 0, 1, 0.3 * S, 0.44 * S), 1.02, 0.55, 0.02);
    add(quad(0.33, 0.66, 0.35, 1, 0.24 * S, 0.24 * S), 1.06, 0.2, -0.04);
    const [mx, mz] = officeAt(2.05, -0.25 + 0.075), mm = new THREE.Mesh(quad(0.66, 1, 0, 1, 0.16 * S, 0.24 * S), mat);
    mm.position.set(mx, H(mx, mz) + 0.45 * S, mz); mm.rotation.y = yaw; cur.add(mm); }

  // ---- the drill yard: ammunition boxes and a butt by the hut's door; a handcart, more boxes and a butt by the
  // yard's near edge
  { const hy = (u, v) => [HUT.x + u, HUT.z + v];
    let p = hy(2.4, 1.6); put('goods', p[0], p[1], 0.3);
    p = hy(-3.75, 1.45); put('butt', p[0], p[1], 0.1);
    // (inside the whitewashed stones on the near side, between the column's way and the Tutorial page's camera)
    const d = SITE.drill; put('handcart', d.x + 0.7, d.z + 4.95, 1.25); put('goods', d.x - 1.2, d.z + 4.55, -0.4); put('butt', d.x - 2.3, d.z + 5.0, 0); }

  // ---- the cutting: a stack of spare sleepers on the cess beside the line, short of the tunnel (the coal dust along
  // the line is ground.js's)
  { const tu = SITE.tunnel, wood = new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 0.95 });
    const bx = tu.x + 2.4, bz = tu.z + 19, by = H(bx, bz), g = new THREE.BoxGeometry(2.6, 0.14, 0.26);
    const im = new THREE.InstancedMesh(g, wood, 9), o = new THREE.Object3D();
    for (let i = 0; i < 9; i++) { const row = Math.floor(i / 3), k = i % 3; o.position.set(bx + (k - 1) * 0.3, by + 0.07 + row * 0.14, bz + (R() - 0.5) * 0.12); o.rotation.set(0, Math.PI / 2 + (row % 2 ? 0 : 0) + (R() - 0.5) * 0.06, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
    im.castShadow = im.receiveShadow = true; group.add(im);
  }

  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.9 }), woodD = new THREE.MeshStandardMaterial({ color: 0x2e241c, roughness: 0.95 }),
    stone = new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: 0x2a2826, roughness: 0.6, metalness: 0.5 }),
    ash = new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 1 }), slate = new THREE.MeshStandardMaterial({ color: 0x3c4048, roughness: 0.8 });
  const box = (m, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; cur.add(o); return o; };
  const cyl = (m, r0, r1, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 8) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.castShadow = o.receiveShadow = true; cur.add(o); return o; };

  // ---- the Knoll: a picket fire before the map table, a ring of stones round its ash with a few logs burning down
  // and a kettle on an iron crane; ration boxes and a log to sit on beside it; a handcart left where the track comes up
  cur = site();
  // (a camp fire for a dozen men, not a brew-up: from the Knoll's stop the fire is a few yards off and must read as fire,
  // its flames standing up out of the logs, not a glow on the grass)
  const ember = new THREE.MeshStandardMaterial({ color: 0x200804, emissive: 0xff5a14, emissiveIntensity: 2.2, roughness: 0.9 });
  const flame = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const FL = [flame(0xff6a1a, 0.75), flame(0xffb040, 0.8), flame(0xffe2a0, 0.85)];
  function campfire(x, z, f, glowK = 1) { const y = H(x, z);
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + R() * 0.25; const o = new THREE.Mesh(new THREE.DodecahedronGeometry((0.11 + R() * 0.05) * f, 0), stone); o.position.set(x + Math.cos(a) * 0.42 * f, y + 0.05, z + Math.sin(a) * 0.42 * f); o.rotation.set(R() * 3, R() * 3, R() * 3); o.scale.y = 0.7; o.castShadow = o.receiveShadow = true; cur.add(o); }
    cyl(ash, 0.38 * f, 0.4 * f, 0.03, x, y + 0.015, z);
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; cyl(woodD, 0.045 * f, 0.05 * f, 0.62 * f, x + Math.cos(a) * 0.13 * f, y + 0.16, z + Math.sin(a) * 0.13 * f, 1.05, -a + Math.PI / 2, 0, 6); }
    cyl(ember, 0.16 * f, 0.2 * f, 0.06, x, y + 0.05, z, 0, 0, 0, 10);
    // the flames: tongues of light, brightest at the root, leaning a little with the draught (one mesh per colour)
    const G3 = [[], [], []], o = new THREE.Object3D();
    const cone = (k, w, h, n, px, py, pz, rx, ry, rz) => { o.position.set(px, py, pz); o.rotation.set(rx, ry, rz); o.updateMatrix(); G3[k].push(new THREE.ConeGeometry(w, h, n, 1, true).applyMatrix4(o.matrix)); };
    for (let i = 0; i < 7; i++) { const a = R() * TAU, r = (i ? 0.1 + R() * 0.12 : 0) * f, h = (0.5 + R() * 0.45) * f * (i ? 0.8 : 1.15), w = (0.09 + R() * 0.05) * f;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      cone(i % 3, w, h, 6, px, y + 0.1 + h / 2, pz, (R() - 0.5) * 0.3, R() * 3, (R() - 0.5) * 0.3 + 0.08);
      cone(2, w * 0.5, h * 0.6, 5, px, y + 0.1 + h * 0.3, pz, 0, 0, 0); }
    G3.forEach((gs, k) => { if (!gs.length) return; const m = new THREE.Mesh(mergeGeometries(gs, false), FL[k]); m.renderOrder = 3 + (k === 2); cur.add(m); });
    glows.add(x, y + 0.35, z, 0xff8a30, 1.5 * glowK, 3); glows.stand(glows.add(x + 0.05, y + 0.6, z - 0.04, 0xffb050, 0.9 * glowK, 3)); glows.add(x - 0.08, y + 0.2, z + 0.06, 0xff6020, 1.1 * glowK, 3);
    // (wood smoke as a column of many faint puffs overlapping, torn thin as it climbs: five or six strong puffs alive at a
    // time, each as dense as the one before, read from the home view and the Play page as cotton balls strung over the bank)
    if (smoke) smoke.add(x, y + 1.0, z, { rate: 3.2, life: 7, rise: 0.45, size: [0.12, 1.5], spread: 0.16, dark: 0.3, alpha: 0.1 });
    return y; }
  // the picket fires along both banks (plan.js PIECES 'a picket fire'): smaller, a log or two beside each
  { const knoll = cur; for (const pc of PIECES.filter((q) => q.name === 'a picket fire')) { cur = site(); campfire(pc.x, pc.z, 1.15, 0.8); cyl(woodD, 0.09, 0.1, 1.0, pc.x - 0.95, H(pc.x, pc.z) + 0.09, pc.z + 0.3, Math.PI / 2, 0.5, 0, 8); } cur = knoll; }
  { const { x, z } = FIRE, f = 1.7, y = campfire(x, z, f);
    // the crane: two forked sticks and a bar, the kettle hung over the flame
    for (const s2 of [-1, 1]) cyl(wood, 0.022, 0.026, 1.25, x + s2 * 0.5 * f, y + 0.62, z, 0, 0, s2 * 0.05, 5);
    cyl(iron, 0.014, 0.014, 1.05 * f, x, y + 1.22, z, 0, 0, Math.PI / 2, 5);
    cyl(iron, 0.004, 0.004, 0.2, x + 0.3, y + 1.12, z, 0, 0, 0, 4);
    const kt = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8).scale(1, 0.8, 1), iron); kt.position.set(x + 0.3, y + 0.95, z); kt.castShadow = true; cur.add(kt);
    cyl(woodD, 0.13, 0.14, 1.3, x - 1.35, y + 0.12, z - 0.2, Math.PI / 2, 0.2, 0, 10);
    put('goods', x + 1.7, z + 0.4, 2.2);
    put('handcart', SITE.knoll.x + 2.4, SITE.knoll.z + 2.2, 1.2); }

  // ---- the cutting: the lineman's hut on the bank by the line (brick, a slate lean-to roof, a stovepipe, its lamp
  // lit over the door), a platelayers' trolley on the cess with tools on it, and the signal wires on their stakes
  // running along the line's side to the signal
  cur = site();
  { const tu = SITE.tunnel, { x, z } = HUT_LAMP, y = H(x, z) - 0.1, yaw = Math.PI / 2 - 0.1, c = Math.cos(yaw), sn = Math.sin(yaw);
    const L = (u, v) => [x + u * c + v * sn, z - u * sn + v * c];
    const brick = new THREE.MeshStandardMaterial({ color: 0x7a4436, roughness: 0.9 });
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; cur.add(g);
    const gb = (m, w, h, d, u, yy, v, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(u, yy, v); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    gb(stone, 1.9, 0.4, 1.5, 0, 0.1, 0); gb(brick, 1.7, 1.25, 1.3, 0, 0.92, 0); gb(slate, 1.9, 0.06, 1.6, 0, 1.62, 0.05, -0.2);
    gb(woodD, 0.5, 0.9, 0.04, -0.3, 0.75, 0.66); gb(lamps.windowDim, 0.4, 0.32, 0.03, 0.45, 1.0, 0.66);
    gb(iron, 0.08, 0.5, 0.08, -0.6, 1.9, -0.3);
    gb(lamps.gas, 0.1, 0.14, 0.1, -0.3, 1.38, 0.74);
    glows.add(...((p) => [p[0], y + 1.38, p[1]])(L(-0.3, 0.76)), 0xffc070, 0.5, 0);
    if (smoke) { const [sx, sz] = L(-0.6, -0.3); smoke.add(sx, y + 2.2, sz, { rate: 1.2, life: 6, rise: 0.3, size: [0.05, 0.6], spread: 0.06, dark: 0.6, alpha: 0.09 }); }
    // the trolley: a flat deck on four small wheels, on the cess beside the rails, a pick, shovels and a keying hammer
    const tx = tu.x + 2.2, tz = tu.z + 13.5, ty = H(tx, tz);
    box(wood, 1.3, 0.06, 0.9, tx, ty + 0.3, tz, 0.05); for (const a of [-1, 1]) for (const b of [-1, 1]) cyl(iron, 0.14, 0.14, 0.05, tx + a * 0.5, ty + 0.14, tz + b * 0.42, Math.PI / 2, 0, 0, 12);
    for (let i = 0; i < 3; i++) box(woodD, 1.1, 0.03, 0.04, tx + 0.05, ty + 0.35, tz - 0.25 + i * 0.2, 0.05 + (R() - 0.5) * 0.2);
    box(iron, 0.22, 0.03, 0.16, tx + 0.55, ty + 0.36, tz - 0.05, 0.3);
    // the signal wires: two lines on short stakes with pulley wheels every few yards, beside the line from the signal
    for (let k = 0; k < 7; k++) { const wz = tu.z + 9 + k * 3.2, wx = tu.x - 1.85 + (k * 0.04), wy = H(wx, wz);
      box(woodD, 0.06, 0.38, 0.06, wx, wy + 0.19, wz); cyl(iron, 0.05, 0.05, 0.02, wx + 0.05, wy + 0.32, wz, 0, 0, Math.PI / 2, 10);
      if (k) { const pz = wz - 3.2, px = wx - 0.04, py = H(px, pz); for (const dy of [0.3, 0.34]) { const L2 = Math.hypot(3.2, wy - py, 0.04); const o = cyl(iron, 0.006, 0.006, L2, (wx + px) / 2 + 0.06, (wy + py) / 2 + dy, (wz + pz) / 2, Math.PI / 2 - Math.atan2(wy - py, 3.2), 0, 0, 3); o.castShadow = false; } } } }

  // (plain coloured parts, the most of them, share one material with their colour in the vertices, so a place merges
  // into two or three draws and not one per colour)
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.05 });
  for (const g of sites) g.traverse((o) => { const m = o.material; if (!o.isMesh || o.isInstancedMesh || !m || !m.isMeshStandardMaterial || m.transparent || m.map || m.vertexColors || (m.emissive && m.emissive.getHex() && m.emissiveIntensity > 0)) return;
    let ge = o.geometry; if (ge.index) ge = ge.toNonIndexed(); const n = ge.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([m.color.r, m.color.g, m.color.b], i * 3);
    ge.setAttribute('color', new THREE.BufferAttribute(col, 3)); o.geometry = ge; o.material = vc; });
  for (const g of sites) mergeStatic(g);

  // ---- weeds at the foot of walls: the office's, the hut's, and the town's rows (front and back), dock leaves and a
  // tuft of grass in the crack where the flags meet the wall
  { const spots = [];
    const along = (x0, z0, x1, z1, n, out) => { const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;
      for (let i = 0; i < n; i++) { const k = R(), x = x0 + dx * k + nx * out, z = z0 + dz * k + nz * out; spots.push([x, H(x, z), z, 0.6 + R() * 0.7]); } };
    const box = (cx, cz, yw, hx, hz, n) => { const c = Math.cos(yw), sn = Math.sin(yw), P = (u, v) => [cx + u * c + v * sn, cz - u * sn + v * c];
      const q = [P(-hx, -hz), P(hx, -hz), P(hx, hz), P(-hx, hz)]; for (let i = 0; i < 4; i++) along(...q[i], ...q[(i + 1) % 4], n, -0.08); };
    box(sg.x, sg.z, yaw, OFFICE.W / 2 * S, OFFICE.D / 2 * S, 7);
    box(HUT.x, HUT.z, 0, HUT.w / 2, 1.3, 10);
    for (const r of (ctx.city && ctx.city.rows) || []) if (r.hx) box(r.x, r.z, r.yaw, r.hx, r.hz, Math.max(2, Math.round(r.hx * 1.2)));
    // the near ground of the Knoll's view (cams.js; the Cutting's went with the old layout): the bank and the turf in the frame's foot were a
    // plain wash of colour; tufts and loose stones in the wedge the camera looks down, thicker near it
    const stones = [], near = [];
    for (const [px, pz, tx, tz, n] of [[SITE.knoll.x + 6.5, SITE.knoll.z + 9, -14, 12, 170]]) {
      const yaw = Math.atan2(tx - px, tz - pz);
      for (let i = 0; i < n; i++) { const d = 2.5 + Math.pow(R(), 1.6) * 20, a = yaw + (R() - 0.5) * 1.1 * (1 - d / 40), x = px + Math.sin(a) * d, z = pz + Math.cos(a) * d;
        const m = ctx.mask ? ctx.mask.at(x, z) : [0, 0, 0, 0];
        if (m[0] > 0.2 || m[2] > 0.15 || Math.abs(x - riverX(z)) < riverW(z) + 0.8) continue;
        if (ctx.PATHS && ctx.PATHS.rail && ctx.PATHS.rail.some((q) => Math.hypot(q.x - x, q.z - z) < 2.4)) continue;
        if (i % 4 === 0) stones.push([x, H(x, z), z, 0.05 + R() * R() * 0.22]); else near.push([x, H(x, z), z, 1.0 + R() * 1.4]); } }
    if (near.length) { const t = tufts(near); t.name = 'near tufts'; group.add(t); }
    if (stones.length) { const sg = new THREE.DodecahedronGeometry(1, 0), sm = new THREE.MeshStandardMaterial({ color: 0x8a8274, roughness: 0.95, flatShading: true });
      const im = new THREE.InstancedMesh(sg, sm, stones.length), o = new THREE.Object3D(), c = new THREE.Color();
      stones.forEach(([x, y, z, r], i) => { o.position.set(x, y + r * 0.15, z); o.rotation.set(R() * 3, R() * 3, R() * 3); o.scale.set(r * (1 + R() * 0.6), r * 0.55, r); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHSL(0.08 + R() * 0.04, 0.06 + R() * 0.06, 0.2 + R() * 0.12)); });
      im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.name = 'near stones'; group.add(im); }
    const im = weeds(spots); group.add(im); }

  if (ctx.patch) ctx.patch(group);
  scene.add(group);
  // each place's things drawn only when the camera is within reach of it (they are small, and seen from the home views
  // they are specks that each cost a draw call or two)
  for (const g of sites) { const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()); g.userData.c = c; g.userData.r = b.getSize(new THREE.Vector3()).length() / 2; }
  const near = (p) => { for (const g of sites) g.visible = p.distanceTo(g.userData.c) < 40 + g.userData.r; };
  return { group, near };
}

// the posters: a recruiting bill, the telegraph's tariff and a railway company's warning, on old paper, weathered
function posterTex() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 384; const g = c.getContext('2d');
  const paper = (x, w, col) => { g.fillStyle = col; g.fillRect(x + 6, 6, w - 12, 372); g.globalAlpha = 0.18; for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < 0.5 ? '#000' : '#fff'; g.fillRect(x + 6 + Math.random() * (w - 12), 6 + Math.random() * 372, 2, 2); } g.globalAlpha = 1; };
  const txt = (s, x, y, size, col, font = 'serif', wt = 'bold') => { g.fillStyle = col; g.font = `${wt} ${size}px ${font}`; g.textAlign = 'center'; g.fillText(s, x, y); };
  // a recruiting bill (left third)
  paper(0, 256, '#e4d6b0');
  txt('THE CONCORD', 128, 52, 30, '#7a1a14'); g.fillStyle = '#7a1a14'; g.fillRect(30, 64, 196, 4);
  txt('WANTS', 128, 112, 40, '#1c1a18'); txt('MEN', 128, 160, 52, '#1c1a18');
  txt('FOR THE AETHER', 128, 205, 22, '#1c1a18'); txt('FRONTIER', 128, 232, 22, '#1c1a18');
  g.strokeStyle = '#7a1a14'; g.lineWidth = 3; g.beginPath(); g.arc(128, 290, 34, 0, TAU); g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = '#7a1a14'; g.fillRect(128 + Math.cos(a) * 40 - 4, 290 + Math.sin(a) * 40 - 4, 8, 8); }
  txt('ENQUIRE WITHIN', 128, 356, 18, '#3a3028', 'sans-serif');
  // the tariff (middle: its lower two thirds are what shows)
  paper(256, 256, '#d8dcd0');
  txt('TELEGRAMS', 384, 150, 32, '#1f3a2a'); txt('TO ANY STATION', 384, 186, 20, '#1c1a18');
  txt('ONE PENNY', 384, 240, 34, '#1c1a18'); txt('A WORD', 384, 276, 26, '#1c1a18'); txt('Night letters at half rate', 384, 330, 16, '#3a3028', 'serif', 'italic');
  // the railway company's warning (right third), half torn away at its foot
  paper(512, 256, '#e8e0c4');
  txt('NOTICE', 640, 60, 38, '#1c1a18'); g.fillStyle = '#1c1a18'; g.fillRect(540, 74, 200, 3);
  txt('TRESPASS ON THE', 640, 120, 20, '#1c1a18'); txt('NIGHTRAIL LINE', 640, 150, 26, '#7a1a14'); txt('IS FORBIDDEN', 640, 180, 20, '#1c1a18');
  txt('By Order', 640, 230, 18, '#3a3028', 'serif', 'italic');
  g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(512, 300); for (let x = 512; x <= 768; x += 16) g.lineTo(x, 290 + Math.random() * 40); g.lineTo(768, 384); g.lineTo(512, 384); g.closePath(); g.fill();
  // weather: rain streaks and grime down every bill, corners curling away
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.22;
  for (let i = 0; i < 90; i++) { const x = Math.random() * 768, h = 40 + Math.random() * 200; const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(60,50,40,0)'); gr.addColorStop(1, 'rgba(60,50,40,1)'); g.fillStyle = gr; g.fillRect(x, 384 - h, 2 + Math.random() * 4, h); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out';
  for (const x of [6, 250, 262, 506, 518, 762]) for (const y of [6, 378]) { g.beginPath(); g.arc(x, y, 6 + Math.random() * 12, 0, TAU); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// tufts: rough grass standing up out of the turf, dark at the root and paler, drier at the tips; [x, y, z, size]
function tufts(spots) {
  const pos = [], col = [], R = rng(23);
  for (let i = 0; i < 16; i++) { const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), r = R() * 0.05, h = 0.1 + R() * 0.12, w = 0.009 + R() * 0.005, lean = 0.03 + R() * 0.06;
    const bx = c * r, bz = s * r, dry = R() < 0.25, root = [0.12, 0.17, 0.07], tip = dry ? [0.5, 0.45, 0.26] : [0.3, 0.38, 0.14];
    pos.push(bx - s * w, 0, bz + c * w, bx + s * w, 0, bz - c * w, bx + c * lean, h, bz + s * lean); col.push(...root, ...root, ...tip); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(g, m, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, y, z, sz], i) => { o.position.set(x, y - 0.01, z); o.rotation.set(0, R() * TAU, 0); o.scale.set(sz, sz * (0.8 + R() * 0.5), sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = false; im.receiveShadow = true; im.userData.noAO = true; im.computeBoundingSphere(); return im;
}
// weeds: one instanced clump of dock leaves, grass blades and (in some) a dandelion; [x, y, z, size]
function weeds(spots) {
  const pos = [], col = [];
  const tri = (a, b, c, k) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(...k); };
  const dock = [0.22, 0.32, 0.12], blade = [0.34, 0.42, 0.18], dry = [0.45, 0.4, 0.22];
  // dock leaves: broad, lying out from the middle, a little cupped
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, c = Math.cos(a), s = Math.sin(a), L = 0.11 + (i % 2) * 0.04, W = 0.035;
    const b = [0, 0.01, 0], m1 = [c * L * 0.5 - s * W, 0.05, s * L * 0.5 + c * W], m2 = [c * L * 0.5 + s * W, 0.05, s * L * 0.5 - c * W], t = [c * L, 0.035, s * L];
    tri(b, m1, t, dock); tri(b, t, m2, dock); }
  // grass blades
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, c = Math.cos(a), s = Math.sin(a), h = 0.09 + (i % 3) * 0.03, w = 0.008;
    tri([-s * w, 0, c * w], [s * w, 0, -c * w], [c * 0.04, h, s * 0.04], i % 3 ? blade : dry); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(g, m, spots.length), o = new THREE.Object3D(), R = rng(17);
  spots.forEach(([x, y, z, s], i) => { o.position.set(x, y - 0.005, z); o.rotation.set(0, R() * TAU, 0); o.scale.setScalar(s * 1.2); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = false; im.receiveShadow = true; im.userData.noAO = true; im.computeBoundingSphere(); return im;
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
