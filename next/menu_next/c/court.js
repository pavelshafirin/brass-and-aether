// The Verdant Court's muster in the old forest on the east ridge, at first light. The same morning as the Concord's,
// but the sun is behind the Court (it rises over these trees), so the camp lies in the forest's long shadow, cool and
// misty, with shafts of sun coming through and the lanterns still lit. Read it as a place:
//  * the Heart Grove at its centre, its hall lit, its banners hanging still in the damp air;
//  * a wolf pack restless at its handler's feet: one being calmed under her hand, one pacing, one watching the valley;
//  * a Thornspear leaning on his spear, and a line of Briar Archers falling in before the march;
//  * the owl roost (Online) where messenger owls come and go with their message tubes, and its keeper writes them;
//    the archery butts (Tutorial); the seed keeper's stump table (Settings); a party at the forest's edge over the
//    railway (Co-op); the inspection line (Codex).
import * as K from '../../view3d_demo/kit.js';
import * as P from './props.js';
import { build as cast } from './cast.js';
import { makeFigure, ACT, mixPose } from './figure.js';
import { errand, along, yawTo, lerpYaw, makeBreath } from './life.js';
import { heightAt, SITE, fromUV } from './land.js';
import { mergeStatics } from './bake.js';
const THREE = K.THREE, { clamp, lerp, smooth } = K, TAU = Math.PI * 2;

export function buildCourt(stage, o = {}) {
  const team = o.team || K.PAL.red, group = new THREE.Group(), ups = [], figs = [];
  const [CX, CZ] = SITE.court;
  stage.scene.add(group);
  // The camp is laid out in its own frame (x toward the forest's depth, -x toward the valley's edge), turned so that
  // its valley side faces the Concord across the valley. Positions in this file are in that frame.
  const ROT = 2.16, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const toW = (x, z) => [CX + x * cR + z * sR, CZ - x * sR + z * cR];
  const toL = (X, Z) => { const dx = X - CX, dz = Z - CZ; return [dx * cR - dz * sR, dx * sR + dz * cR]; };
  const camp = new THREE.Group(); camp.position.set(CX, 0, CZ); camp.rotation.y = ROT; group.add(camp);
  const H = (x, z) => heightAt(...toW(x, z));
  // what never moves goes in `statics`, merged into a few meshes at the end (bake.js)
  const statics = new THREE.Group(); camp.add(statics);
  // positions in this file are relative to the camp's centre
  const at = (obj, x, z, yaw = 0, s = 1, parent = statics) => { obj.position.set(x, H(x, z), z); obj.rotation.y = yaw; if (s !== 1) obj.scale.setScalar(s); parent.add(obj); return obj; };
  const prop = (p, x, z, yaw, s) => { at(p.root, x, z, yaw, s); if (p.update) ups.push(p); return p; };
  const fig = (opt) => { const f = makeFigure({ faction: 'court', team, ...opt }); camp.add(f.root); figs.push(f); return f; };
  const place = (f, x, z, yaw) => { f.root.position.set(x, H(x, z), z); f.root.rotation.y = yaw; };

  // ---- the Heart Grove
  const grove = cast('heartgrove', K, { team });
  at(grove.root, 5.5, -9.5, -0.45, 2.3, camp);
  // lanterns on crooks round the camp, standing stones, withy screens, ferns, a fallen log
  for (const [x, z, h] of [[-1.5, -2.6, 1.3], [2.8, 0.8, 1.2], [-4.8, 3.6, 1.25], [0.6, 6.2, 1.2], [-7.4, -1.2, 1.3], [7.2, 5.4, 1.3], [-3.2, 10.6, 1.2], [3.6, 10.8, 1.2], [-9.4, 7.6, 1.2]]) prop(P.crookLantern({ h }), x, z, K.hash(x * 9, z * 7) * 6);
  for (const [x, z, h, s] of [[-6.2, -4.6, 1.15, 4], [-8.4, 1.8, 0.9, 5], [8.8, 0.6, 1.3, 6]]) prop(P.standingStone(h, s), x, z, K.hash(x, z) * 6);
  for (const [x, z, yaw] of [[-2.6, 5.8, 0.2], [-1.2, 6.15, 0.05], [4.4, 2.4, -1.2]]) at(P.withyScreen(1.4, 0.42), x, z, yaw);
  for (const [x, z, s] of [[-3.4, 4.2, 1.1], [1.8, 6.8, 1.3], [-6, 5.2, 1.2], [6.2, 3.6, 1], [-8.8, -2.2, 1.3], [-0.4, -4.2, 1.1], [-10.5, 4.2, 1.2], [4.5, 8.5, 1.2], [-5.4, 9.4, 1.1], [9.6, 8.2, 1.4]])
    P.fernClump(statics, [x, H(x, z), z], Math.round(x * 13 + z), 9, s);
  { const log = K.loft([{ p: [0, 0.16, -1.3], r: 0.17 }, { p: [0.05, 0.17, 0], r: 0.18 }, { p: [0, 0.15, 1.3], r: 0.15 }], { seg: 12, uRep: 3, vRep: 1 }); const m = K.mesh(log, K.M.bark({ rep: [3, 2] })); at(m, -1.4, 7.6, 1.35); K.mesh(K.ball(0.16, 8, 6).scale(1.2, 0.4, 2.5), K.M.moss(), { pos: [0.02, 0.3, 0.2], parent: m }); }
  const flag = prop(P.flag({ color: team, h: 3.0, wind: 0.35, pole: K.M.bark({ color: 0x5a4632, rep: [0.3, 3] }) }), -0.6, -1.4, 0);

  // ---- the wolf pack and its handler
  const wolves = [0, 1, 2].map(() => cast('wolf', K, { team }));
  wolves.forEach((w) => camp.add(w.root));
  const handler = fig({ role: 'handler', seed: 201 });
  // ---- the Thornspear leaning on his spear, the archers falling in
  const spear = fig({ role: 'spear', seed: 202 });
  const spear2 = fig({ role: 'spear', seed: 203 });
  const LINE = []; for (let i = 0; i < 7; i++) LINE.push([-6.2 + i * 0.5, -0.4 + i * 0.22]);
  const archers = LINE.map((_, i) => fig({ role: 'archer', seed: 210 + i }));
  const captain = fig({ role: 'officer', seed: 220, prop: 'none' });

  // ---- the owl roost: a dead oak's trunk carved into a post with perches, its keeper at a stump table
  const ROOST = [8.6, 3.2];
  {
    const g = new THREE.Group(), bark = K.M.bark({ color: 0x6a5a48, rep: [1, 3] });
    K.mesh(K.loft([{ p: [0, -0.1, 0], r: 0.3 }, { p: [0, 0.3, 0], r: 0.2 }, { p: [0.05, 1.5, 0], r: 0.16 }, { p: [0.0, 2.7, 0.05], r: 0.12 }, { p: [-0.1, 3.1, 0.05], r: 0.06 }], { seg: 10, up: [0, 0, 1], uRep: 2, vRep: 1 }), bark, { parent: g });
    for (const [y, a, L] of [[1.6, 0.4, 0.6], [2.1, 2.6, 0.55], [2.6, 4.4, 0.5], [1.2, 5.6, 0.45]]) K.mesh(K.loft([{ p: [0, y, 0], r: 0.05 }, { p: [Math.cos(a) * L, y + 0.1, Math.sin(a) * L], r: 0.025 }], { seg: 6 }), bark, { parent: g });
    K.mesh(K.box(0.36, 0.3, 0.3, 0.03), K.M.wood({ color: 0x7a5a38 }), { pos: [0, 1.0, 0.24], parent: g });       // the message box
    at(g, ROOST[0], ROOST[1], -0.8);
  }
  const owls = [0, 1, 2].map(() => { const ow = P.standInOwl(); camp.add(ow.root); ow.root.scale.setScalar(1.6); return ow; });
  const perches = [[1.6, 0.4, 0.6], [2.1, 2.6, 0.55], [2.6, 4.4, 0.5]].map(([y, a, L]) => { const yaw = -0.8, c = Math.cos(yaw), s = Math.sin(yaw), lx = Math.cos(a) * L * 0.9, lz = Math.sin(a) * L * 0.9; return [ROOST[0] + lx * c + lz * s, H(ROOST[0], ROOST[1]) + y + 0.2, ROOST[1] - lx * s + lz * c]; });
  at(P.stumpTable(), 7.2, 4.6, 0.3);
  const keeper = fig({ role: 'clerk', seed: 230 });
  const kStool = P.stool(0.2); at(kStool, 7.0, 5.2, 0);

  // ---- the archery butts: three archers loosing at two targets
  const BUTT = [[-7.0, 14.0], [-5.4, 14.2]];
  for (const [x, z] of BUTT) at(P.target({ court: true }), x, z, Math.PI + 0.1);
  const bowmen = [[-7.6, 9.4], [-6.6, 9.3], [-5.6, 9.2]].map(([x, z], i) => ({ f: fig({ role: 'archer', seed: 240 + i }), x, z }));
  const arrows = bowmen.map(() => K.mesh(K.cyl(0.003, 0.003, 0.3, 4).rotateX(Math.PI / 2), K.M.wood({ color: 0xa08060 }), { parent: camp }));
  const tutor = fig({ role: 'spear', seed: 250 });

  // ---- the seed keeper's table (Settings): baskets, jars, the keeper with her ledger, a lantern
  at(P.stumpTable(), -10.6, -5.2, 0.8);
  prop(P.crookLantern({ h: 1.2 }), -11.6, -5.8, 0.5);
  const seedKeeper = fig({ role: 'clerk', seed: 260 });
  const skStool = P.stool(0.2); at(skStool, -10.35, -4.6, 0);
  for (const [x, z, s] of [[-9.8, -5.9, 1], [-9.5, -5.6, 0.8]]) { const b = K.mesh(K.lathe([[0, 0], [0.12, 0], [0.15, 0.12], [0.14, 0.13]], 14), K.M.wood({ color: 0x9a7a4c, rep: [6, 1] })); at(b, x, z, 0, s); }
  at(P.withyScreen(1.6, 0.5), -11.4, -4.0, 1.4);

  // ---- the party at the forest's edge over the railway (co-op): two archers kneeling behind a screen, a wolf, a scout
  const EDGE = [-3.6, -14.6];
  at(P.withyScreen(1.6, 0.4), EDGE[0], EDGE[1] - 0.9, Math.atan2(Math.sin(5.99), -Math.cos(5.99)));
  const raiders = [fig({ role: 'archer', seed: 270 }), fig({ role: 'archer', seed: 271 }), fig({ role: 'spear', seed: 272 })];
  const raidWolf = cast('wolf', K, { team }); camp.add(raidWolf.root);

  // ---- the inspection line (Codex)
  const codex = [];
  {
    let x = -9;
    for (const id of o.roster || []) {
      const d = (o.data && o.data[id]) || {}, r = d.radius || 0.4;
      x += Math.max(0.55, r * 2.1);
      const inst = cast(id, K, { team, faction: 'court', data: d });
      const z = 16;
      inst.root.position.set(x, H(x, z), z); camp.add(inst.root);
      codex.push({ id, inst, lx: x, lz: z, r, step: 0 });
      x += Math.max(0.55, r * 2.1);
    }
  }

  const beacons = [[5.5, 2.4, -9.5, 0x9dffb0, 1.0], [5.5, 5.5, -9.5, 0x9dffb0, 0.7], [-1.5, 1.4, -2.6, 0x9dffb0, 0.45], [2.8, 1.3, 0.8, 0x9dffb0, 0.45], [-4.8, 1.3, 3.6, 0x9dffb0, 0.45], [-7.4, 1.4, -1.2, 0x9dffb0, 0.45], [7.2, 1.3, 5.4, 0x9dffb0, 0.45], [-9.4, 1.3, 7.6, 0x9dffb0, 0.4], [3, 1.5, -6, 0xffc070, 0.5]]
    .map(([x, y, z, c, s]) => { const [X, Z] = toW(x, z); return [X, y, Z, c, s]; });
  const _v = new THREE.Vector3();
  const mouth = (f) => () => { if (!f.root.visible) return null; f.J.head.getWorldPosition(_v); return { x: _v.x, y: _v.y + 0.035, z: _v.z, yaw: f.root.rotation.y + ROT }; };
  const breath = makeBreath(group, [handler, spear, captain, ...archers.slice(0, 4), seedKeeper, keeper, tutor, ...raiders].map(mouth), { color: 0xeef4f6, alpha: 0.28 });
  const cx = { sel: -1, t0: -10, prev: -1, tPrev: -10 };
  const wolfAt = (w, x, z, yaw) => { w.root.position.set(x, H(x, z), z); w.root.rotation.y = yaw; };

  let placed = false;
  function update(t, night, near = 1) {
    const st = { anim: 'idle', night, active: 1, dist: 0, speed: 0 };
    grove.update(t, st);
    for (const u of ups) u.update(t, night);
    // the camp's small life is only worked out when the camera is near (once at the start, so everyone has a place)
    if (!near && placed) { breath.update(-99); return; }
    placed = true;
    // the pack: the first wolf stands at the handler's knee and takes the hand on its neck; the second paces a ring
    // round them, stopping now and then to look out over the valley; the third stands watching the far ridge
    {
      wolfAt(wolves[0], -1.25, 3.4, -1.25); wolves[0].update(t, st);
      place(handler, -0.75, 3.15, -1.65 - 0.3); handler.pose(ACT.crouchPat(t, handler));
      const C = 14, u = t % C, run = u < 9;
      if (run) { const r = 1.5, a = -u / 9 * TAU * 0.85 + 1.2, cx0 = -0.2, cz0 = 4.6, d = u * (r * TAU * 0.85 / 9);
        wolfAt(wolves[1], cx0 + Math.cos(a) * r, cz0 + Math.sin(a) * r, yawTo(Math.sin(a), -Math.cos(a)));
        wolves[1].update(t, { anim: 'walk', dist: d, speed: 0.75, night, active: 1 }); }
      else { const a = -TAU * 0.85 + 1.2, r = 1.5; wolfAt(wolves[1], -0.2 + Math.cos(a) * r, 4.6 + Math.sin(a) * r, lerpYaw(yawTo(Math.sin(a), -Math.cos(a)), -1.7, smooth((u - 9) / 1.2))); wolves[1].update(t, st); }
      wolfAt(wolves[2], -2.6, 4.7, -1.75 + Math.sin(t * 0.13) * 0.25); wolves[2].update(t + 5, st);
    }
    // the Thornspears lean on their spears and talk
    place(spear, -3.1, 1.6, -0.9); spear.pose(ACT.lean(t, spear));
    place(spear2, -3.6, 2.4, 2.4 + 0.2); spear2.pose(ACT.lean(t + 4, spear2));
    // the archers fall in one by one from the grove's door, and stand; the captain walks the line
    {
      const C = 90, u = t % C, door = [3.0, -5.5];
      archers.forEach((m, i) => {
        const L = LINE[i], tin = 0.5 + i * 1.6, d = Math.hypot(L[0] - door[0], L[1] - door[1]), sp = 0.9;
        const tout = 70 + i * 1.2;
        let x, z, yaw, act = 'line', dist = 0;
        if (u < tin) { x = door[0]; z = door[1]; yaw = 0; act = 'hidden'; }
        else if (u < tin + d / sp) { const p = along(door, L, (u - tin) * sp); x = p.x; z = p.z; yaw = p.yaw; act = 'walk'; dist = (u - tin) * sp; }
        else if (u < tout) { x = L[0]; z = L[1]; yaw = lerpYaw(yawTo(L[0] - door[0], L[1] - door[1]), -1.15, smooth((u - tin - d / sp) / 0.8)); }
        else if (u < tout + d / sp) { const p = along(L, door, (u - tout) * sp); x = p.x; z = p.z; yaw = p.yaw; act = 'walk'; dist = (u - tout) * sp; }
        else { x = door[0]; z = door[1]; act = 'hidden'; }
        m.root.visible = act !== 'hidden';
        place(m, x, z, yaw);
        if (act === 'walk') m.pose(ACT.walk(t, m, { dist }));
        else if (act === 'line') { const p0 = ACT.idle(t, m); p0.lsx = -0.15; p0.lel = -0.5; p0.up = 1; p0.tilt = [0.05, 0.1]; m.pose(p0); }
      });
      const k = 0.5 + 0.5 * Math.sin(t * 0.07);
      place(captain, lerp(LINE[0][0], LINE[6][0], k) - 0.6, lerp(LINE[0][1], LINE[6][1], k) - 0.6, lerpYaw(-1.15 + Math.PI, Math.cos(t * 0.07) > 0 ? 0.6 + Math.PI / 2 : -2.5, 0.4));
      captain.pose(Math.abs(Math.cos(t * 0.07)) > 0.2 ? ACT.walk(t, captain, { dist: k * 3.6 }) : ACT.behind(t, captain));
    }
    // owls: each sits a while on its perch, flies out over the valley with a message and comes back with another
    owls.forEach((ow, i) => {
      const C = 26, u = (t + i * 9) % C, p = perches[i];
      const fw = fromUV(82 - i * 4, -8 + i * 10), fl = toL(fw[0], fw[1]), far = [fl[0], 2 + i * 2, fl[1]];
      if (u < 12) { ow.root.position.set(...p); ow.root.rotation.set(0, -1.2 + Math.sin(t * 0.5 + i) * 0.4, 0); ow.update(t, { flap: 0 }); ow.root.visible = true; }
      else { const k = (u - 12) / 14, out = k < 0.5, kk = out ? k * 2 : 2 - k * 2, e = smooth(kk);
        const x = lerp(p[0], far[0], e), y = lerp(p[1], far[1], e) + Math.sin(e * Math.PI) * 2.5, z = lerp(p[2], far[2], e);
        ow.root.position.set(x, y, z); ow.root.rotation.set(out ? -0.15 : 0.15, yawTo(out ? far[0] - p[0] : p[0] - far[0], out ? far[2] - p[2] : p[2] - far[2]), 0);
        ow.update(t, { flap: kk < 0.15 || kk > 0.85 ? 1 : 0.55 + 0.45 * Math.sin(t * 1.3) }); ow.root.visible = kk < 0.92; }
    });
    place(keeper, 7.0, 5.2, Math.PI + 0.3 + Math.PI); keeper.pose(ACT.sitWrite(t + 1, keeper));
    // archery: each draws, holds, looses; the arrow flies to the butt and stays until the next
    bowmen.forEach((b, i) => {
      place(b.f, b.x, b.z, -0.05 + Math.PI * 0 - 1.57 + 1.57);
      const tl = t + i * 1.1, P0 = ACT.draw(tl, b.f); b.f.pose(P0);
      const u = ((tl + b.f.phase) % 3.6) / 3.6, tg = BUTT[i % 2];
      const k = clamp((u - 0.74) / 0.08);
      const from = [b.x + 0.1, H(b.x, b.z) + 0.55, b.z + 0.25], to = [tg[0] + (K.hash(i, Math.floor(tl / 3.6)) - 0.5) * 0.2, H(tg[0], tg[1]) + 0.5 + (K.hash(i + 5, Math.floor(tl / 3.6)) - 0.5) * 0.2, tg[1] - 0.05];
      const a = arrows[i];
      if (u < 0.74) { a.visible = false; }
      else { a.visible = true; a.position.set(lerp(from[0], to[0], k), lerp(from[1], to[1], k) + Math.sin(k * Math.PI) * 0.12, lerp(from[2], to[2], k)); a.lookAt(to[0], to[1], to[2]); }
    });
    place(tutor, -4.3, 10.2, -1.9); tutor.pose(ACT.lean(t + 2, tutor));
    place(seedKeeper, -10.35, -4.6, Math.PI + 0.8); seedKeeper.pose(ACT.sitWrite(t + 5, seedKeeper));
    // the edge party
    const ey = Math.atan2(Math.sin(5.99), -Math.cos(5.99));
    place(raiders[0], EDGE[0] - 0.4, EDGE[1] - 0.3, ey); raiders[0].pose(ACT.kneel(t, raiders[0]));
    place(raiders[1], EDGE[0] + 0.5, EDGE[1] - 0.4, ey + 0.2); raiders[1].pose(ACT.kneel(t + 1, raiders[1]));
    place(raiders[2], EDGE[0] + 0.2, EDGE[1] + 0.9, ey - 0.3); raiders[2].pose(ACT.lean(t, raiders[2]));
    wolfAt(raidWolf, EDGE[0] + 1.2, EDGE[1] + 0.3, ey + 0.4); raidWolf.update(t + 2, st);
    // codex
    for (let i = 0; i < codex.length; i++) {
      const c = codex[i], sel = i === cx.sel, was = i === cx.prev;
      const k = sel ? smooth((t - cx.t0) / 1.6) : was ? 1 - smooth((t - cx.tPrev) / 1.6) : 0;
      const lz = c.lz + k * 1.6;
      c.inst.root.position.set(c.lx, H(c.lx, lz), lz);
      const moving = (sel && t - cx.t0 < 1.6) || (was && t - cx.tPrev < 1.6);
      c.inst.update(t + i, { anim: moving ? 'walk' : 'idle', dist: k * 1.6, speed: 1, night, active: 1, act: sel && !moving ? 'idle' : 'attention' });
    }
    breath.update(t);
  }

  mergeStatics(statics);
  const W = (x, y, z) => { const [X, Z] = toW(x, z); return [X, H(x, z) + y, Z]; };
  const shots = {
    home: { pos: W(4.5, 1.0, 8.0), target: W(-4.0, 1.0, -1.0), fov: 36, focus: 6.4 },
    skirmish: { pos: W(1.8, 1.05, 6.4), target: W(-5.6, 0.7, -1.6), fov: 32, focus: 7.6 },
    online: { pos: W(4.2, 1.1, 8.6), target: W(8.6, 1.6, 3.4), fov: 38, focus: 6.4 },
    coop: { pos: W(-3.6, 2.6, -12.0), target: [...(([x, z]) => [x, -8.0, z])(fromUV(62, 6))], fov: 30, focus: 40 },
    tutorial: { pos: W(-2.4, 0.9, 8.0), target: W(-6.6, 0.5, 12.4), fov: 36, focus: 4.6 },
    settings: { pos: W(-7.4, 0.95, -2.0), target: W(-10.6, 0.5, -5.0), fov: 36, focus: 4.4 },
    codex: { pos: W(0, 0.8, 21.5), target: W(0, 0.6, 16), fov: 34, focus: 5.5 },
  };
  const codexShot = (i) => { const c = codex[i]; if (!c) return shots.codex; const r = Math.max(0.45, c.r), h = c.id === 'wolf' ? 0.45 : r * 1.1 + 0.25, d = 2.4 + r * 3.2;
    return { pos: W(c.lx - d * 0.42, h + 0.25, c.lz + 1.6 + d), target: W(c.lx + d * 0.12, h * 0.8, c.lz + 1.6), fov: 32, focus: d + 0.2 }; };
  return { group, update, shots, codex, codexShot, beacons, W, center: [CX, 1, CZ],
    selectCodex(i, t) { if (i === cx.sel) return; cx.prev = cx.sel; cx.tPrev = t; cx.sel = i; cx.t0 = t; } };
}
