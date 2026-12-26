// The Brass Concord's muster on the west ridge, at first light. Read it as a place:
//  * the Steam Foundry at the head of the camp, doors open and glowing (it worked through the night), smoke from its
//    stacks leaning east on the morning breeze; a coal heap and the woodpile from the felled forest beside it;
//  * in front of the camp, a Steam Walker being steamed up for the march: a donkey boiler on a cart feeds it through
//    a hose while its own fire draws, one engineer stokes the boiler, another oils the walker's knees; two more
//    walkers stand ready behind;
//  * a rifle section falls in by the brazier where it was warming its hands; its sergeant walks the line, and each
//    man comes to attention as he passes;
//  * the signal office (Online) with the telegraph line running north along the ridge, an operator at the key and a
//    runner carrying forms to the officer; the drill square (Tutorial) where recruits learn the manual of arms; the
//    quartermaster's wagon (Settings); a party at the ridge's edge over the railway (Co-op); the inspection line
//    (Codex), where each kind steps forward to be looked at.
import * as K from '../../view3d_demo/kit.js';
import * as P from './props.js';
import { build as cast, hasModel } from './cast.js';
import { makeFigure, ACT, mixPose } from './figure.js';
import { errand, along, yawTo, lerpYaw, makeBreath } from './life.js';
import { heightAt, SITE, fromUV } from './land.js';
import { mergeStatics } from './bake.js';
const THREE = K.THREE, { clamp, lerp, smooth } = K, TAU = Math.PI * 2;

export function buildConcord(stage, o = {}) {
  const team = o.team || K.PAL.concord, group = new THREE.Group(), ups = [], figs = [];
  stage.scene.add(group);
  // what never moves goes in `statics`, merged into a few meshes at the end (bake.js); models and figures go in group
  const statics = new THREE.Group(); group.add(statics);
  const at = (obj, x, z, yaw = 0, s = 1, parent = statics) => { obj.position.set(x, heightAt(x, z), z); obj.rotation.y = yaw; if (s !== 1) obj.scale.setScalar(s); parent.add(obj); return obj; };
  const prop = (p, x, z, yaw, s) => { at(p.root, x, z, yaw, s); if (p.update) ups.push(p); return p; };
  const fig = (opt) => { const f = makeFigure({ faction: 'concord', team, ...opt }); group.add(f.root); figs.push(f); return f; };
  const place = (f, x, z, yaw) => { f.root.position.set(x, heightAt(x, z), z); f.root.rotation.y = yaw; };

  // ---- the foundry and its yard
  const foundry = cast('foundry', K, { team });
  at(foundry.root, 7.5, -19.5, -0.25, 1.9, group);
  at(P.coalHeap(1.6, 0.7, 4), 2.4, -16.2);
  at(P.coalHeap(1.0, 0.45, 7), 0.9, -17.2);
  at(P.woodpile(1.6, 4), -3.0, -14.6, 0.3);
  at(P.woodpile(1.6, 3), -3.3, -13.0, 0.25);
  for (const [x, z, y] of [[3.9, -14.4, 0.2], [3.4, -14.8, 1.1], [4.3, -15.0, 2.5]]) at(P.barrel(0.11, 0.3), x, z, y);
  // a long plume from each stack, leaning east on the morning air (the foundry's own puffs are only its first breath)
  group.updateMatrixWorld(true);
  const plumes = [[-1.15, 4.18, -1.69], [-0.02, 3.42, -1.66]].map((q) => foundry.root.localToWorld(new THREE.Vector3(...q)).toArray()).map((p, i) => { const pf = K.puffs({ count: 24, life: 11, origin: p, vel: [0.32, 0.42, 0.06], spread: 0.1, rise: 0.0, size: [0.9, 7.5], color: 0x3e3a38, color2: 0xb0a49a, alpha: 0.3, jitter: 0.25, seed: 60 + i }); group.add(pf.object); return pf; });
  // the ground of a camp: puddles from the night's rain holding the dawn sky, stones and coal trodden into the mud
  {
    const R = K.rng(808), pud = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.03, metalness: 0.0 });
    for (const [x, z, w, d, a] of [[-0.4, 8.4, 0.9, 0.42, 0.3], [0.6, 9.4, 0.5, 0.25, -0.2], [-2.6, 6.2, 1.3, 0.5, 0.1], [4.4, 8.8, 0.8, 0.3, 0.6], [0.2, 1.8, 1.1, 0.4, 0.0], [-0.6, -5.6, 1.2, 0.45, 0.1], [6.4, 2.6, 0.7, 0.3, -0.4], [-4.6, 3.2, 0.9, 0.35, 0.8]]) {
      const geo = new THREE.CircleGeometry(1, 24), p = geo.attributes.position;
      for (let i = 1; i < p.count; i++) { const k = 0.8 + 0.35 * K.hash(i, x * 10); p.setXY(i, p.getX(i) * k, p.getY(i) * k); }
      const m = K.mesh(geo, pud, { rot: [-Math.PI / 2, 0, a], scale: [w, d, 1], shadow: false }); m.position.set(x, heightAt(x, z) + 0.012, z); m.receiveShadow = true; statics.add(m);
    }
    const st = [];
    for (let i = 0; i < 260; i++) { const x = -8 + R() * 18, z = -14 + R() * 26, s = 0.015 + R() * R() * 0.05; st.push({ p: [x, heightAt(x, z) + s * 0.3, z], r: [R() * 6, R() * 6, R() * 6], s: [s * 1.3, s * 0.7, s] }); }
    K.scatter(new THREE.DodecahedronGeometry(1, 0), K.M.stone({ color: 0x8a8478 }), st, statics);
    const cl = [];
    for (let i = 0; i < 160; i++) { const x = (R() - 0.5) * 3.2, z = -16 + R() * 12 + (R() < 0.3 ? 18 : 0), s = 0.012 + R() * 0.02; cl.push({ p: [x + (z > 0 ? 1.2 : 0), heightAt(x, z) + s * 0.3, z], r: [R() * 6, R() * 6, R() * 6], s }); }
    K.scatter(new THREE.DodecahedronGeometry(1, 0), K.M.iron({ color: 0x1b1a1c, rough: 0.5, metal: 0.1 }), cl, statics);
  }
  // two walkers ready behind, fresh from the foundry; their stacks smoke
  const walkers = [];
  for (const [x, z, yaw] of [[3.6, -10.6, 0.1], [7.6, -11.6, -0.3]]) { const w = cast('walker', K, { team }); at(w.root, x, z, yaw, 1, group); walkers.push(w); }

  // ---- the tents of the camp, in two rows either side of the lane to the foundry
  for (const [x, z, yaw] of [[-6.5, -6.0, 0.05], [-9.0, -6.2, 0.0], [-11.5, -6.0, -0.04], [-14.0, -6.3, 0.03], [-6.8, -2.0, 0.0],
    [-9.3, -2.1, 0.02], [-11.8, -2.0, -0.03], [7.6, -6.0, 0.02], [10.0, -7.2, -0.1]]) prop(P.wallTent({ w: 1.35, d: 1.75 }), x, z, yaw);
  for (const [x, z] of [[7.95, -12.06], [4.55, -13.1], [6.45, -7.26], [3.05, -8.34], [4.95, -3.0], [1.55, -3.54], [-2.2, 1.6], [7.6, 1.4]]) prop(P.gasLamp(1.25), x, z, 0);
  const flagA = prop(P.flag({ color: team, h: 3.4 }), 0.2, -5.0, 0);
  const BZ = [1.3, 0.3], brazier = prop(P.brazier(3), BZ[0], BZ[1], 0);
  // stores by the lane: crates, a rack of rifles, barrels
  for (const [x, z, yaw, s] of [[-3.6, -0.6, 0.1, 1], [-3.2, -0.3, -0.3, 0.9], [-3.45, -0.45, 0.2, 0.8]]) { const c = P.crate(0.36, 0.24, 0.28); at(c, x, z, yaw, s); }
  { const c = P.crate(0.36, 0.24, 0.28); c.position.set(-3.5, 0.24, -0.5); c.rotation.y = 0.15; statics.add(c); }

  // ---- the hero group: the walker being steamed up
  const W = [3.0, 4.4], hero = cast('walker', K, { team });
  at(hero.root, W[0], W[1], -1.0, 1, group);
  const boiler = prop(P.donkeyBoiler(), 1.25, 5.95, 0.5);
  // the hose from the boiler's feed to the walker's belly
  {
    group.updateMatrixWorld(true);
    const bw = boiler.root.localToWorld(new THREE.Vector3(0.12, 0.55, -0.18)), ww = hero.root.localToWorld(new THREE.Vector3(-0.12, 1.02, -0.2));
    const a = group.worldToLocal(bw.clone()), b = group.worldToLocal(ww.clone());
    P.hose([a.x, a.y, a.z], [b.x, b.y, b.z], statics);
  }
  const barrowO = P.barrow(); at(barrowO, 0.95, 6.75, 1.4);
  const stoker = fig({ role: 'engineer', tool: 'shovel', seed: 11 });
  const oiler = fig({ role: 'engineer', tool: 'oilcan', seed: 12 });
  const officer = fig({ role: 'officer', seed: 13, prop: 'slip' });

  // ---- the rifle section: eight men and a sergeant. They fall out to the brazier and fall in again, in a cycle;
  // in the line, a man is at ease until the sergeant comes along, then at attention.
  const LINE = [], NMEN = 8;
  for (let i = 0; i < NMEN; i++) LINE.push([2.6 + i * 0.5, -1.15 + i * 0.05]);
  const lineYaw = -0.2;                                         // facing south, toward the camp's lane
  const men = LINE.map((_, i) => fig({ role: 'rifle', seed: 30 + i }));
  const sergeant = fig({ role: 'officer', seed: 50, prop: 'none' });

  // ---- the signal office and the telegraph line north along the ridge
  const office = prop(P.signalOffice(), 11.2, -3.2, -1.2);
  const poles = [[12.6, -5.2], [17.4, -1.2], [22.2, 2.8], [27.0, 6.8], [31.8, 10.8]].map(([x, z]) => { const p = P.telegraphPole(2.6); at(p.root, x, z, 0.1); return p; });
  {
    group.updateMatrixWorld(true);
    const pairs = [];
    for (let i = 0; i < poles.length - 1; i++) for (const k of [0, 1, 2, 3]) pairs.push([poles[i].root.localToWorld(new THREE.Vector3(...poles[i].tops[k])).toArray(), poles[i + 1].root.localToWorld(new THREE.Vector3(...poles[i + 1].tops[k])).toArray()]);
    const ot = office.root.localToWorld(new THREE.Vector3(0, 0.95, -0.6)).toArray();
    pairs.push([poles[0].root.localToWorld(new THREE.Vector3(...poles[0].tops[0])).toArray(), ot]);
    P.wires(pairs, statics);
  }
  const opStool = P.stool(0.2); at(opStool, 10.82, -3.05, 0);
  const operator = fig({ role: 'clerk', seed: 60, prop: 'none' });
  const runner = fig({ role: 'runner', seed: 61 });

  // ---- the drill square: six recruits in two ranks and their drill sergeant
  const DR = [-10.5, 8.6], recruits = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) recruits.push({ f: fig({ role: 'recruit', seed: 70 + r * 3 + c }), x: DR[0] + c * 0.55, z: DR[1] + r * 0.6, late: r * 3 + c === 4 ? 0.45 : (r * 3 + c) * 0.03 });
  const drillSgt = fig({ role: 'officer', seed: 80, prop: 'none' });
  prop({ root: P.target({}) }, -10, 12.6, Math.PI);
  prop({ root: P.target({}) }, -8.8, 12.8, Math.PI);

  // ---- the quartermaster's wagon and bench
  at(P.wagon({}), -14.6, 4.2, 0.6);
  at(P.table(0.8, 0.4, 0.3), -12.6, 3.0, 0.4);
  const qmStool = P.stool(0.2); at(qmStool, -12.75, 3.4, 0);
  const qm = fig({ role: 'clerk', seed: 90 });
  const porter = fig({ role: 'rifle', seed: 91, prop: 'crate' });
  for (const [x, z, yaw] of [[-11.2, 4.7, 0.2], [-10.85, 4.6, -0.1], [-11.05, 4.65, 0.05]]) at(P.crate(0.32, 0.22, 0.26), x, z, yaw);
  { const c = P.crate(0.32, 0.22, 0.26); c.position.set(-11.0, heightAt(-11, 4.65) + 0.22, 4.65); c.rotation.y = 0.3; statics.add(c); }
  const qmLamp = P.gasLamp(1.1); prop(qmLamp, -12.0, 2.3, 0);

  // ---- the party at the ridge's edge over the railway (co-op): charges in a crate, a man kneeling at it, an officer
  // with the line in view, a sapper with the coil of fuse
  const EDGE = [21.5, -13.3];
  at(P.crate(0.34, 0.2, 0.26, 0x6a4a2a), EDGE[0] + 0.3, EDGE[1] + 0.4, 0.4);
  const raidOff = fig({ role: 'officer', seed: 100, prop: 'none' }), sapper = fig({ role: 'engineer', tool: 'none', seed: 101 }), raider = fig({ role: 'rifle', seed: 102 });

  // ---- the inspection line (Codex): every Concord kind in a row on the parade ground, facing south
  const codexIds = (o.roster || []);
  const codex = [];
  {
    let x = -8;
    for (const id of codexIds) {
      const d = (o.data && o.data[id]) || {}, r = d.radius || 0.4;
      x += Math.max(0.55, r * 2.1);
      const inst = cast(id, K, { team, faction: 'concord', data: d });
      const z = 15.5;
      inst.root.position.set(x, heightAt(x, z), z); group.add(inst.root);
      codex.push({ id, inst, x, z, r, home: [x, z], step: 0 });
      x += Math.max(0.55, r * 2.1);
    }
  }

  // ---- far beacons: the lights the other camp sees across the valley (see Scene.beacons)
  const beacons = [[6.6, 1.2, -15.8, 0xff9a40, 1.2], [9.4, 2.6, -18.5, 0xffb060, 0.6], [5.6, 2.6, -19.4, 0xffb060, 0.6], [BZ[0], 0.5, BZ[1], 0xff8030, 0.6], [6.45, 1.3, -7.26, 0xffc070, 0.4], [3.05, 1.3, -8.34, 0xffc070, 0.4],
    [4.95, 1.3, -3.0, 0xffc070, 0.4], [1.55, 1.3, -3.54, 0xffc070, 0.4], [7.6, 1.3, 1.4, 0xffc070, 0.4], [11.2, 0.5, -3.2, 0xffb060, 0.35], [-12, 1.1, 2.3, 0xffc070, 0.35], [1.25, 0.4, 5.95, 0xff7020, 0.4], [-2.2, 1.3, 1.6, 0xffc070, 0.4]];

  // ---- breath for the near figures
  const mouth = (f) => () => { if (!f.root.visible) return null; f.J.head.getWorldPosition(_v); return { x: _v.x, y: _v.y + 0.035, z: _v.z, yaw: f.root.rotation.y + (f._nyaw || 0) }; };
  const _v = new THREE.Vector3();
  const breath = makeBreath(group, [stoker, oiler, officer, sergeant, ...men.slice(0, 5), drillSgt, raidOff, runner].map(mouth));

  // ---- the codex: which kind is stepped forward (index, the moment it was chosen)
  const cx = { sel: -1, t0: -10, prev: -1, tPrev: -10 };

  let placed = false;
  function update(t, night, near = 1) {
    const st = { anim: 'idle', night, active: 1, dist: 0, speed: 0 };
    foundry.update(t, st);
    for (const pf of plumes) pf.update(t, { drift: [0.12, 0.02, 0.0] });
    hero.update(t, st);
    walkers.forEach((w, i) => w.update(t + i * 3.1, st));
    for (const u of ups) u.update(t, night, u === boiler ? boilerSt : undefined);
    // the camp's small life is only worked out when the camera is near (once at the start, so everyone has a place)
    if (!near && placed) { breath.update(-99); return; }
    placed = true;
    // the stoker: shovels for a while, then leans on the shovel; the fire door opens as each shovelful goes in
    {
      const cyc = (t % 26), working = cyc < 18;
      place(stoker, 1.52, 6.42, Math.PI + 0.5);
      if (working) { stoker.pose(ACT.shovel(t, stoker)); const u = ((t + stoker.phase) % 3.2) / 3.2; boilerSt.door = smooth((u - 0.5) / 0.08) * (1 - smooth((u - 0.82) / 0.1)); boilerSt.puff = boilerSt.door; }
      else { const P0 = ACT.idle(t, stoker); P0.rsx = -0.35; P0.rel = -0.9; P0.lsx = -0.45; P0.lel = -1.1; P0.lsz = -0.3; P0.up = 1; P0.grip = 0.55; P0.tilt = [0.25, 0]; P0.nyaw = 0.6; stoker.pose(P0); boilerSt.door = 0; boilerSt.puff = 0; }
    }
    // the oiler goes from one knee to the other
    {
      const e = errand(t, { path: [[2.89, 5.06], [2.35, 4.22]], period: 22, dwell: 8, speed: 0.5, homeAct: 'oil', awayAct: 'oil', homeYaw: 2.42, awayYaw: 1.85, offset: 3 });
      place(oiler, e.x, e.z, e.yaw); oiler.pose(e.act === 'walk' ? ACT.walk(t, oiler, e) : ACT.oil(t, oiler));
    }
    // the officer by the walker with the march orders; the runner brings forms from the signal office to him
    {
      const e = errand(t, { path: [[10.2, -2.4], [8, 1.5], [5.2, 5.4]], period: 48, dwell: 6, speed: 1.15, homeAct: 'idle', awayAct: 'idle', homeYaw: -2.2, awayYaw: -2.4, offset: 10 });
      place(runner, e.x, e.z, e.yaw); runner.pose(e.act === 'walk' ? ACT.walk(t, runner, e) : ACT.idle(t, runner));
      const listening = e.phase === 'away';
      place(officer, 4.75, 6.1, listening ? 1.2 : lerpYaw(-1.9, -1.2, smooth((t % 30) / 30 * 2 - 0.5)));
      const po = ACT.behind(t, officer); if (listening) { po.rsx = -0.6; po.rel = -1.1; po.rsz = 0.2; po.hide = 0; po.neck = 0.35; } officer.pose(po);
      officer._nyaw = 0;
    }
    // the section: fall in, stand the line, fall out to the brazier, warm their hands, fall in again (80 s)
    {
      const C = 80, u = t % C, sgtX = 0.5 + 0.5 * Math.sin(t * 0.09);
      const sx = lerp(LINE[0][0], LINE[NMEN - 1][0], sgtX), sz = lerp(LINE[0][1], LINE[NMEN - 1][1], sgtX) + 0.85;
      const inLine = u < 56;
      men.forEach((m, i) => {
        const B = [BZ[0] + Math.cos(i * 0.8 + 1) * 0.62, BZ[1] + Math.sin(i * 0.8 + 1) * 0.62], L = LINE[i];
        // walking times from the brazier to the line and back, staggered man by man
        const tin = 1 + i * 0.6, tout = 58 + (NMEN - i) * 0.5;
        const d = Math.hypot(L[0] - B[0], L[1] - B[1]), sp = 0.95;
        let x, z, yaw, act = 'idle', dist = 0;
        if (u < tin) { x = B[0]; z = B[1]; yaw = yawTo(BZ[0] - B[0], BZ[1] - B[1]); act = 'warm'; }
        else if (u < tin + d / sp) { const p = along(B, L, (u - tin) * sp); x = p.x; z = p.z; yaw = p.yaw; act = 'walk'; dist = (u - tin) * sp; }
        else if (u < tout) { x = L[0]; z = L[1]; yaw = lerpYaw(yawTo(L[0] - B[0], L[1] - B[1]), lineYaw, smooth((u - tin - d / sp) / 0.8)); act = 'line'; }
        else if (u < tout + d / sp) { const p = along(L, B, (u - tout) * sp); x = p.x; z = p.z; yaw = p.yaw; act = 'walk'; dist = (u - tout) * sp; }
        else { x = B[0]; z = B[1]; yaw = lerpYaw(yawTo(B[0] - L[0], B[1] - L[1]), yawTo(BZ[0] - B[0], BZ[1] - B[1]), smooth((u - tout - d / sp) / 0.8)); act = 'warm'; }
        place(m, x, z, yaw);
        if (act === 'walk') m.pose(ACT.walk(t, m, { dist }));
        else if (act === 'warm') { const p0 = ACT.idle(t, m); p0.lsx = -0.9; p0.lel = -0.9; p0.lsz = -0.25; p0.neck = 0.25; p0.y -= 0.004; m.pose(p0); }
        else { const near = smooth(1 - Math.abs(sx - L[0]) / 1.4) * (inLine ? 1 : 0); m.pose(mixPose(ACT.idle(t, m), ACT.attention(t, m), near)); }
      });
      // the sergeant walks the line while it stands; otherwise he waits by the brazier
      if (inLine && u > 10) { const dir = Math.cos(t * 0.09) > 0 ? 1 : -1; place(sergeant, sx, sz, lerpYaw(yawTo(dir * 1, -0.35 * dir), yawTo(-0.3, -1), smooth(1 - Math.abs(Math.cos(t * 0.09)) * 6))); sergeant.pose(Math.abs(Math.cos(t * 0.09)) > 0.15 ? ACT.walk(t, sergeant, { dist: (Math.sin(t * 0.09) * 0.5 + 0.5) * 4.7 }) : ACT.behind(t, sergeant)); }
      else { place(sergeant, 1.9, 0.1, -2.4); sergeant.pose(ACT.behind(t, sergeant)); }
    }
    // the signal office: the operator at the key
    place(operator, 10.82, -3.05, -1.2 + Math.PI); operator.pose(ACT.sitWrite(t, operator));
    // the drill: attention, present arms, attention, shoulder (rifle on the shoulder), each on the sergeant's word;
    // one recruit is always a little late
    {
      const seq = ['attention', 'present', 'attention', 'shoulder'];
      for (const r of recruits) {
        const u = ((t - r.late) % 12 + 12) % 12, k = Math.floor(u / 3), f = u - k * 3;
        place(r.f, r.x, r.z, Math.PI / 2);
        r.f.pose(mixPose(ACT[seq[(k + 3) % 4]](t, r.f), ACT[seq[k]](t, r.f), smooth(f / 0.5)));
      }
      const u = t % 12, word = (u % 3) > 2.6 || (u % 3) < 0.2;
      place(drillSgt, DR[0] + 3.1, DR[1] + 0.3, -Math.PI / 2);
      const ps = ACT.behind(t, drillSgt); if (word) { ps.neck = -0.15; ps.spine = -0.08; } drillSgt.pose(ps);
    }
    // the quartermaster writes; his man carries crates from the wagon to the stack
    place(qm, -12.75, 3.4, Math.PI + 0.4); qm.pose(ACT.sitWrite(t + 3, qm));
    {
      const e = errand(t, { path: [[-14.0, 5.1], [-11.55, 4.95]], period: 16, dwell: 1.2, speed: 0.7, homeAct: 'kneel', awayAct: 'kneel', homeYaw: -1.0, awayYaw: 1.6, offset: 2 });
      place(porter, e.x, e.z, e.yaw);
      const carrying = e.phase === 'out' || (e.phase === 'away' && e.at < 0.6) || (e.phase === 'home' && e.at > 1.5);
      const pp = e.act === 'walk' ? ACT.walk(t, porter, e) : ACT.kneel(t, porter);
      if (e.act === 'walk' && carrying) { pp.rsx = -0.7; pp.lsx = -0.7; pp.rel = -0.8; pp.lel = -0.8; pp.rsz = 0.25; pp.lsz = -0.25; pp.prop = [0.6, 0, 0]; pp.up = 0; pp.spine = -0.06; }
      pp.hide = carrying ? 0 : 1; porter.pose(pp);
    }
    // the raiding party at the edge: the officer looks out over the line, the sapper kneels at the crate, the rifleman
    // keeps watch to the south
    place(raidOff, EDGE[0] + 0.7, EDGE[1] - 0.6, 2.44); { const p0 = Math.sin(t * 0.2) > 0.3 ? ACT.point(t, raidOff) : ACT.behind(t, raidOff); p0.nyaw = 0.1; raidOff.pose(p0); }
    place(sapper, EDGE[0] + 0.25, EDGE[1] + 0.35, 1.2); sapper.pose(ACT.kneel(t, sapper));
    place(raider, EDGE[0] + 1.3, EDGE[1] + 0.2, 2.0); raider.pose(ACT.idle(t, raider));
    // the codex line: the chosen kind steps forward 1.6 tiles, turns to face the camera, and back when another is chosen
    for (let i = 0; i < codex.length; i++) {
      const c = codex[i], sel = i === cx.sel, was = i === cx.prev;
      const k = sel ? smooth((t - cx.t0) / 1.6) : was ? 1 - smooth((t - cx.tPrev) / 1.6) : 0;
      const z = c.home[1] + k * 1.6, x = c.home[0];
      c.inst.root.position.set(x, heightAt(x, z), z);
      const moving = (sel && t - cx.t0 < 1.6) || (was && t - cx.tPrev < 1.6);
      const ust = { anim: moving && c.inst.meta ? 'walk' : 'idle', dist: k * 1.6, speed: 1, night, active: 1, act: sel && !moving ? 'idle' : 'attention' };
      if (c.inst.fig && moving) ust.anim = 'walk';
      c.inst.update(t + i, ust);
    }
    breath.update(t);
  }
  const boilerSt = { door: 0, puff: 0 };

  mergeStatics(statics);

  // the camera's framings, by page: pos, target, fov, focus distance
  const shots = {
    home: { pos: [-1.3, 0.95, 11.2], target: [3.5, 1.45, -1.96], fov: 38, focus: 7.6 },
    skirmish: { pos: [0.6, 1.05, 5.6], target: [5.0, 0.75, -4.2], fov: 32, focus: 7.2 },
    online: { pos: [7.6, 0.9, -1.4], target: [12.6, 0.6, -4.9], fov: 36, focus: 5.4 },
    coop: { pos: [19.5, 3.0, -14.5], target: [...(([x, z]) => [x, -8.5, z])(fromUV(62, 14))], fov: 30, focus: 40 },
    tutorial: { pos: [-6.1, 0.85, 11.6], target: [-10.2, 0.45, 8.6], fov: 36, focus: 4.9 },
    settings: { pos: [-9.8, 0.9, 6.4], target: [-13.0, 0.45, 3.5], fov: 36, focus: 4.4 },
    codex: { pos: [0, 0.8, 21], target: [0, 0.6, 15.5], fov: 34, focus: 5.5 },
  };
  // the codex framing for item i: the camera stands in front of it, a little off-axis
  const codexShot = (i) => { const c = codex[i]; if (!c) return shots.codex; const r = Math.max(0.5, c.r), h = c.inst.meta && c.inst.meta.kind === 'unit' && c.id === 'walker' ? 1.0 : r * 1.1 + 0.25;
    const d = 2.4 + r * 3.2; return { pos: [c.x - d * 0.42, h + 0.25, c.z + 1.6 + d], target: [c.x + d * 0.12, h * 0.8, c.z + 1.6], fov: 32, focus: d + 0.2 }; };
  return { group, update, shots, codex, codexShot, beacons, center: [0, 0, 0],
    selectCodex(i, t) { if (i === cx.sel) return; cx.prev = cx.sel; cx.tPrev = t; cx.sel = i; cx.t0 = t; },
    walker: hero };
}
