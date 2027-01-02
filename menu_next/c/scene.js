// The scene behind the menu: the valley, both musters, the air, and a camera that moves between framings.
//   const S = await makeScene(canvas, { tier, capture, faction, page })
//   S.go(page, { faction, codex })   eases the camera to a page's framing (interruptible; a cut with reduced motion)
//   S.frame(t)                       draws one frame at time t (seconds); the page's loop or the film tool calls it
// Everything that moves is a function of t, so a frame can be drawn on its own (the film tool steps t itself).
import * as K from '../../view3d_demo/kit.js';
import { makeStage, DAWN, mixDawn, SUN_DIR } from './stage.js';
import { makeLand, makeMist, makeShafts, heightAt, SITE, fromUV } from './land.js';
import { buildConcord } from './concord.js';
import { buildCourt } from './court.js';
import { standInTrain } from './props.js';
const THREE = K.THREE, { clamp, lerp, smooth } = K;
const V = (a) => new THREE.Vector3(...a);

// the roster each camp lines up for the Codex, in the order of the game's command card
export const ROSTER = {
  concord: ['engineer', 'rifleman', 'flamer', 'rocketeer', 'surgeon', 'sniper', 'spider', 'walker', 'mortar', 'ironclad'],
  court: ['sprig', 'archer', 'sentinel', 'oracle', 'stormcaller', 'veilblade', 'wolf', 'boar', 'spitter', 'thornweaver', 'behemoth'],
};

export async function makeScene(canvas, o = {}) {
  const stage = makeStage(canvas, { tier: o.tier, capture: o.capture });
  const data = (window.GAME_DATA && window.GAME_DATA.units) || {};
  const T = stage.tier;
  const land = makeLand(stage, { grass: T.grass, trees: o.tier === 'low' ? 70 : 120,
    keepOut: (x, z) => Math.hypot(x - SITE.court[0], z - SITE.court[1]) < 17 });
  const camps = {
    concord: buildConcord(stage, { team: K.PAL.concord, roster: ROSTER.concord, data }),
    court: buildCourt(stage, { team: K.PAL.red, roster: ROSTER.court, data }),
  };

  // ---- the air: mist banks in the valley and in each camp, smoke haze on the Concord's side, light through the trees
  const R = K.rng(5), mistItems = [];
  for (let i = 0; i < 30; i++) { const v = -70 + R() * 120, [x, z] = fromUV(SITE.riverU(v) - 14 + R() * 26, v); mistItems.push({ p: [x, heightAt(x, z) + 0.8 + R() * 1.6, z], s: 14 + R() * 16, a: 0.16, v: 0.25 + R() * 0.2 }); }
  for (let i = 0; i < 18; i++) { const x = SITE.court[0] - 12 + R() * 26, z = SITE.court[1] - 14 + R() * 24; mistItems.push({ p: [x, heightAt(x, z) + 0.25 + R() * 0.5, z], s: 4 + R() * 5, a: 0.12, v: 0.08, flat: 0.25 }); }
  for (let i = 0; i < 10; i++) { const x = -16 + R() * 30, z = -14 + R() * 30; mistItems.push({ p: [x, heightAt(x, z) + 0.3 + R() * 0.6, z], s: 5 + R() * 5, a: 0.14, v: 0.08, flat: 0.25 }); }
  const mist = makeMist(stage, mistItems, { color: 0xffffff, dir: [0.5, 0.4] });
  const shaftItems = [];
  for (let i = 0; i < 16; i++) { const x = SITE.court[0] - 14 + R() * 24, z = SITE.court[1] - 14 + R() * 22; shaftItems.push({ p: [x, heightAt(x, z), z], w: 0.7 + R() * 1.4, len: 9 + R() * 6, a: 0.045 + R() * 0.04 }); }
  const shafts = makeShafts(stage, shaftItems, { color: 0xffe6b8 });
  const smokeShafts = makeShafts(stage, [[-4, -9], [-9, -13], [2, -5], [-12, -6]].map(([x, z], i) => ({ p: [x, 0, z], w: 2.5 + i * 0.6, len: 14, a: 0.05 })), { color: 0xffc890 });

  // ---- far beacons: the other camp's lamps and fires seen across the valley. The real lamps are a few pixels at
  // that distance, lost in the haze; these keep each to a soft point of a fixed size on the screen, and show only
  // from the far side.
  const beacons = new THREE.Group(); stage.scene.add(beacons);
  const glowT = K.tex('glow');
  for (const side of ['concord', 'court']) for (const [x, y, z, col, s] of camps[side].beacons) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    sp.position.set(x, heightAt(x, z) + y, z); sp.userData = { side, s, noAO: true }; sp.renderOrder = 5; beacons.add(sp);
  }

  // ---- the train (STAND-IN until the co-op mission's engine and wagons have models): a Syndicate run along the
  // valley line. It passes every 70 s; opening the Co-op page calls the next one up, so it comes into view then.
  const train = standInTrain(4); stage.scene.add(train.root); stage.scene.add(train.smoke.object);
  train.root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  const TSPEED = 4.5, TV0 = 150, TV1 = -220;
  let trainT0 = 0;
  const _a = new THREE.Vector3();
  function placeTrain(t) {
    let head = TV0 - pmod((t - trainT0) * TSPEED, TV0 - TV1 + 200);
    let v = head;
    train.root.visible = head > TV1 - 20 && head < TV0;
    if (!train.root.visible) { train.smoke.object.visible = false; return; }
    for (const { c, len } of train.cars) {
      const vm = v - len / 2, [x, z] = SITE.rail(vm), [x2, z2] = SITE.rail(vm - 0.5);
      c.position.set(x, land.railY(vm) - 0.02, z); c.rotation.y = Math.atan2(x2 - x, z2 - z);
      v -= len + 0.15;
    }
    const e = train.cars[0].c; _a.set(0, 1.45, 0.8).applyEuler(e.rotation).add(e.position);
    train.smoke.object.visible = true; train.smoke.object.position.copy(_a);
    const dx = Math.sin(e.rotation.y) * TSPEED, dz = Math.cos(e.rotation.y) * TSPEED;
    train.smoke.update(t, { drift: [-dx * 0.6, 0, -dz * 0.6] });
  }
  const pmod = (a, b) => ((a % b) + b) % b;

  // ---- the camera: a pose is { pos, target, fov, focus }; a move eases from wherever the camera is now
  const cam = { pos: V(camps.concord.shots.home.pos), target: V(camps.concord.shots.home.target), fov: 38, focus: 8 };
  let move = null, faction = o.faction || 'concord', page = o.page || 'home', light = DAWN[faction], codexSel = -1;
  const shotOf = (f, p, ci) => (p === 'codex' && ci >= 0 ? camps[f].codexShot(ci) : camps[f].shots[p] || camps[f].shots.home);
  const pose = (s) => ({ pos: V(s.pos), target: V(s.target), fov: s.fov, focus: s.focus });
  Object.assign(cam, pose(shotOf(faction, page, -1)));
  const reduced = () => !!o.reducedMotion && o.reducedMotion();

  function go(p, opt = {}, now) {
    const f = opt.faction || faction, cross = f !== faction;
    const to = pose(shotOf(f, p, opt.codex === undefined ? -1 : opt.codex));
    const from = { pos: cam.pos.clone(), target: cam.target.clone(), fov: cam.fov, focus: cam.focus };
    const prevFaction = faction;
    page = p; faction = f;
    // the co-op page: the next train is on its way into the cutting below
    if (p === 'coop') { const ahead = 4, vIn = f === 'concord' ? 22 : 14; trainT0 = now + ahead - (TV0 - vIn) / TSPEED; }
    if (reduced()) { Object.assign(cam, to); move = { cut: true, t0: now, dur: 0.45, from: prevFaction, to: f }; light = DAWN[f]; return; }
    if (cross) {
      // the crossing: up out of the camp, over the valley in its mist, and down into the other side's muster, while the
      // air turns from one morning to the other
      const mid = from.pos.clone().lerp(to.pos, 0.5); mid.y = Math.max(from.pos.y, to.pos.y) + 16;
      const c1 = from.pos.clone().lerp(mid, 0.55); c1.y = from.pos.y + 10;
      const c2 = to.pos.clone().lerp(mid, 0.55); c2.y = to.pos.y + 10;
      const [mx, mz] = SITE.river(0), tm = new THREE.Vector3(mx, -6, mz);
      move = { t0: now, dur: 4.4, from, to, path: [from.pos, c1, c2, to.pos], tmid: tm, cross: true, la: DAWN[prevFaction], lb: DAWN[f] };
    } else {
      const d = from.pos.distanceTo(to.pos) + from.target.distanceTo(to.target) * 0.5;
      // a move over open ground rises a little to keep clear of what stands between
      move = { t0: now, dur: clamp(0.9 + d * 0.06, 1.1, 2.6), from, to, lift: clamp(d * 0.05, 0, 1.2) };
    }
  }
  const bez = (P, k) => { const a = 1 - k; return P[0].clone().multiplyScalar(a * a * a).addScaledVector(P[1], 3 * a * a * k).addScaledVector(P[2], 3 * a * k * k).addScaledVector(P[3], k * k * k); };
  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  let veil = 0;
  function stepCamera(t) {
    veil = 0;
    if (!move) return;
    const k = clamp((t - move.t0) / move.dur);
    if (move.cut) { veil = 1 - smooth(k); light = DAWN[faction]; if (k >= 1) move = null; return; }
    const e = ease(k), f = move.from, to = move.to;
    if (move.cross) {
      cam.pos.copy(bez(move.path, e));
      // look ahead along the flight in the middle of it, at the valley's mist, then at the new target
      const look = f.target.clone().lerp(move.tmid, smooth(k * 2.2)).lerp(to.target, smooth((k - 0.45) / 0.55));
      cam.target.copy(look);
      cam.fov = lerp(f.fov, to.fov, e) + Math.sin(k * Math.PI) * 10;
      cam.focus = lerp(f.focus, to.focus, e) + Math.sin(k * Math.PI) * 40;
      light = mixDawn(move.la, move.lb, smooth((k - 0.25) / 0.5));
    } else {
      cam.pos.lerpVectors(f.pos, to.pos, e); cam.pos.y += Math.sin(e * Math.PI) * move.lift;
      cam.target.lerpVectors(f.target, to.target, e);
      cam.fov = lerp(f.fov, to.fov, e); cam.focus = lerp(f.focus, to.focus, e);
    }
    if (k >= 1) { move = null; light = DAWN[faction]; }
  }

  const _p = new THREE.Vector3(), _t = new THREE.Vector3();
  let lastLight = null;
  function frame(t) {
    K.WIND.value = t;
    stepCamera(t);
    // the hand-held drift of a camera on the ground: very slow, very small, off with reduced motion
    _p.copy(cam.pos); _t.copy(cam.target);
    if (!reduced() && !move) { _p.x += Math.sin(t * 0.21) * 0.04; _p.y += Math.sin(t * 0.33) * 0.02; _t.x += Math.sin(t * 0.17 + 1) * 0.03; }
    if (light !== lastLight) { stage.setLight(light); lastLight = light; }
    const night = stage.light.night;
    stage.place(_p, _t, cam.fov, cam.focus);
    stage.veil(veil, faction === 'court' ? 0x0c1412 : 0x120c08);
    // each camp works whatever happens; the small life of the camp the camera is not in is skipped
    const dC = _p.distanceTo(V(camps.concord.center)), dG = _p.distanceTo(V(camps.court.center));
    camps.concord.update(t, night, dC < 45 ? 1 : 0);
    camps.court.update(t, night, dG < 45 ? 1 : 0);
    land.update(t);
    placeTrain(t);
    mist.update(t, 1);
    shafts.update(t, clamp((40 - dG) / 15));
    smokeShafts.update(t, clamp((40 - dC) / 15));
    for (const b of beacons.children) {
      const d = b.position.distanceTo(_p), far = smooth((d - 45) / 20);
      b.visible = far > 0.01; if (!b.visible) continue;
      const s = d * 0.0045 * b.userData.s * (1 + night * 0.5);
      b.scale.set(s, s, 1); b.material.opacity = far * (0.45 + 0.4 * night) * (0.85 + 0.15 * Math.sin(t * 3 + d));
    }
    stage.render(t);
  }

  return {
    stage, camps, land, frame,
    go: (p, opt, now) => go(p, opt || {}, now),
    // a framing set directly (tools: close looks at one spot)
    peek(pos, target, fov = 30, focus) { move = null; cam.pos.set(...pos); cam.target.set(...target); cam.fov = fov; cam.focus = focus || cam.pos.distanceTo(cam.target); },
    selectCodex(i, now) { codexSel = i; camps[faction].selectCodex(i, now); go('codex', { codex: i }, now); },
    get faction() { return faction; }, get page() { return page; }, get moving() { return !!move; },
    resize(w, h) { stage.setSize(w, h); },
    info() { const r = stage.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, programs: r.programs.length, geometries: r.memory.geometries, textures: r.memory.textures }; },
  };
}
