// The life of the valley: who is where and what they are doing, each a small true-to-the-game scene.
//   a Steam Walker pair patrolling the Concord's bank of the river; engineers cutting coal at the seam while the tubs
//   go up the incline; a squad of riflemen drilling in column round the drill yard; sentries at the bridge; a
//   pack of Dire Wolves watching the valley from a rock at the forest's edge, one restless;
//   Sprigs tending the Bloom before the Heart Grove; the Moonwell in its glade; a transport dirigible moored at the mast swinging to the wind
//   and another on its round over the ridge; and, every so often, the Nightrail coming out of the tunnel.
// Every actor comes from cast.js, so real models replace the stand-ins without touching this file.
import * as K from '../../view3d_demo/kit.js';
import { make, TEAM, hasRig, rigSource, unitScale } from './cast.js';
import { standIn } from '../../view3d/actors.js';
import { SITE, COURT_WAY, smoothPath, along } from './layout.js';
const THREE = K.THREE, TAU = Math.PI * 2;

export async function makeLife(ctx) {
  const { scene, heightAt, PATHS, town, rail, low } = ctx, actors = [];
  // A kind with a model for the new kit is drawn by rigs.js (instanced, with levels of detail) through a stand-in
  // root that the jobs below move as before; the rest are still the demo kit's figures.
  const rigActor = (id, team, o = {}) => {
    // (sc: the size the rig draws the kind at; every instance of a kind is drawn at its kind's scale, 1.15 unless the
    // actor asks for a kind of its own at another size (o.key, o.size: children), so the stride is measured at that size
    // or the feet slide)
    const key = o.key || 'm:' + id, src = rigSource(id, ctx.data, standIn), sc = o.size || (src.building ? 1.15 : unitScale(id, ctx.data));
    ctx.rigs.load(key, src.load, { kind: o.key ? null : src.kind, kindId: id, src: o.key ? (src.src || new URL('../../view3d/models/' + id + '.js', import.meta.url).href) : src.src, scale: sc, lodPx: src.building ? [700, 150] : [240, 50] });
    const inst = ctx.rigs.add(key, { team, clip: 'idle', seed: Math.random() }), root = new THREE.Object3D();
    let lt = null, ld = 0, v = 0;
    return { id, rig: true, root, inst, update(t, st) {
      inst.x = root.position.x; inst.z = root.position.z; inst.y = root.position.y; inst.yaw = root.rotation.y;
      const k = ctx.rigs.kinds.get(key); if (!k) return;
      const C = k.kind.clips, d = st.dist || 0;
      // the speed, as the game's actors take it (view3d/actors.js): given, or from how far the actor went since the
      // last frame; the gait (meta.gaits: a walk, a jog, a run by speed) is the one nearest it, its cycle laid down by
      // the distance walked so the feet stay where they are put
      if (st.speed != null) v = st.speed; else if (lt != null && t > lt) v = K.lerp(v, Math.abs(d - ld) / (t - lt), 0.2);
      lt = t; ld = d;
      const gaits = ((k.kind.meta && k.kind.meta.gaits) || k.kind.gaits || []).filter((g) => C[g.clip]);
      let clip = C.walk ? 'walk' : null;
      if (gaits.length) clip = gaits.reduce((a, g) => Math.abs(g.speed - v) < Math.abs(a.speed - v) ? g : a).clip;
      if (st.anim === 'walk' && st.clip && C[st.clip]) clip = st.clip;   // (a walk of its own: a Sprig carrying)
      if (st.anim === 'walk' && clip) { inst.clip = clip; inst.phase = (d / ((C[clip].dist || 1.4) * sc)) % 1; } else { inst.clip = st.clip && C[st.clip] ? st.clip : 'idle'; inst.phase = null; }
      // (a second clip blended in: a flyer's beat over its glide)
      inst.clip2 = st.clip2 && C[st.clip2] ? st.clip2 : null; inst.mix = st.mix || 0;
    } };
  };
  const add = async (id, team, o = {}) => { const a = ctx.rigs && hasRig(id) ? rigActor(id, team, o) : await make(id, team, o); scene.add(a.root); a.st = { anim: 'idle', dist: 0 }; a.scale = o.scale || 1; a.root.scale.setScalar(a.scale); actors.push(a); if (!a.rig) ctx.patch(a.root); return a; };
  const put = (a, x, z, yaw, dy = 0) => { a.root.position.set(x, heightAt(x, z) + dy, z); a.root.rotation.y = yaw; };
  const yawTo = (dx, dz) => Math.atan2(dx, dz);
  const jobs = [];      // (t) => void, run every frame

  // ---- buildings with models: the Steam Foundry in the works, the Heart Grove at the forest's edge
  const foundry = await add('foundry', TEAM.concord); put(foundry, SITE.foundry.x, SITE.foundry.z, SITE.foundry.yaw);
  foundry.st = { active: 1 };
  const grove = await add('heartgrove', TEAM.court, { scale: 1.25 }); put(grove, SITE.grove.x, SITE.grove.z, SITE.grove.yaw, -0.05);
  grove.st = { active: 1 };
  // the Moonwell in its glade, its front step toward the way in from the river (the Court's Online page looks at it)
  const well = await add('moonwell', TEAM.court); put(well, SITE.moonwell.x, SITE.moonwell.z, -0.85, -0.04);
  well.st = { active: 1 };

  // ---- the walker patrol: a loop up the west bank and back, two machines a little apart
  const loop = smoothPath([[-4, 36], [-5.2, 14], [-5.6, -8], [-4.2, -18], [-1.8, -14], [-0.8, 4], [-1.2, 26], [-2.6, 40], [-4, 36]], 0.4);
  const LL = loop[loop.length - 1].s;
  const walkers = [await add('walker', TEAM.concord), await add('walker', TEAM.concord)];
  jobs.push((t) => walkers.forEach((w, i) => { const s = ((t * 1.25 + 60 - i * 5.5) % LL + LL) % LL, p = along(loop, s); put(w, p.x, p.z, yawTo(p.dx, p.dz)); w.st = { anim: 'walk', dist: t * 1.25 - i * 5.5 + 100, speed: 1.25 }; }));

  // ---- wolves on their rock: three watching across the river, one pacing behind them
  const W = SITE.wolves, wolves = [];
  for (let i = 0; i < (low ? 2 : 4); i++) wolves.push(await add('wolf', TEAM.court, { scale: 1.15 }));
  const wp = [[-1.6, 0.6, -1.9], [0, -0.9, -1.45], [-0.6, 1.9, -1.6]];
  wolves.slice(0, 3).forEach((w, i) => { if (wp[i]) put(w, W.x + wp[i][0], W.z + wp[i][1], wp[i][2]); });
  if (wolves[3]) { const pace = smoothPath([[W.x + 1.6, W.z - 2.2], [W.x + 2.4, W.z + 0.5], [W.x + 1.4, W.z + 3], [W.x + 2.4, W.z + 0.5], [W.x + 1.6, W.z - 2.2]], 0.2), PL = pace[pace.length - 1].s;
    jobs.push((t) => { const c = (t * 0.9) % (PL + 6); const w = wolves[3];
      if (c < PL) { const p = along(pace, c); put(w, p.x, p.z, yawTo(p.dx, p.dz)); w.st = { anim: 'walk', dist: t * 0.9, speed: 0.9 }; } else { w.st = { anim: 'idle' }; } }); }

  // ---- engineers at the coal face beside the adit; one wheeling back and forth to the tubs
  const ad = rail.aditAt, engs = [];
  for (let i = 0; i < 3; i++) { const e = await add('engineer', TEAM.concord); const z = ad.z + 1.4 + i * 0.9; let x = ad.x + 0.6; while (heightAt(x - 0.15, z) < ad.y + 0.9 && x > ad.x - 3) x -= 0.1; put(e, x + 0.32, z, -Math.PI / 2); e.st = { anim: 'dig', phase: i * 0.55 }; engs.push(e); }
  { const e = await add('engineer', TEAM.concord), a = [ad.x + 1.2, ad.z - 0.2], b = [ad.x + 5.5, ad.z + 0.6], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    jobs.push((t) => { const c = (t * 0.7) % (L * 2 + 4); let k, dir;
      if (c < L) { k = c / L; dir = 1; } else if (c < L + 2) { k = 1; dir = 0; } else if (c < L * 2 + 2) { k = 1 - (c - L - 2) / L; dir = -1; } else { k = 0; dir = 0; }
      put(e, K.lerp(a[0], b[0], k), K.lerp(a[1], b[1], k), yawTo((b[0] - a[0]) * (dir || 1), (b[1] - a[1]) * (dir || 1)) + (dir ? 0 : Math.PI / 2)); e.st = dir ? { anim: 'walk', dist: t * 0.7 } : { anim: 'idle' }; }); }

  // ---- riflemen drilling: a column of twos marching round the yard behind their sergeant
  const D = SITE.drill, sq = smoothPath([[D.x - 4.2, D.z - 2.5], [D.x + 4.5, D.z - 2.5], [D.x + 5, D.z + 0.5], [D.x + 4.5, D.z + 3.5], [D.x - 4.2, D.z + 3.5], [D.x - 4.8, D.z + 0.5], [D.x - 4.2, D.z - 2.5]], 0.25), SL = sq[sq.length - 1].s;
  const squad = [];
  for (let i = 0; i < (low ? 6 : 12); i++) squad.push(await add('rifleman', TEAM.concord));
  const sgt = await add('rifleman', TEAM.concord);
  jobs.push((t) => { squad.forEach((r, i) => { const row = Math.floor(i / 2), sd = i % 2 ? 0.3 : -0.3, s = ((t * 1.0 - row * 0.75) % SL + SL) % SL, p = along(sq, s);
      put(r, p.x - p.dz * sd, p.z + p.dx * sd, yawTo(p.dx, p.dz)); r.st = { anim: 'walk', dist: t * 1.0 }; });
    const s = ((t * 1.0 + 1.4) % SL + SL) % SL, p = along(sq, s); put(sgt, p.x, p.z, yawTo(p.dx, p.dz)); sgt.st = { anim: 'walk', dist: t + 0.3 }; });
  // people going home along the high street at dusk: engineers off shift, a surgeon, soldiers on a pass; each walks
  // to the end of the street and back at their own pace, on their own side of it
  { const folk = [];
    for (const [id, sd, sp, ph] of [['engineer', -1.6, 0.8, 0], ['engineer', 1.5, 0.7, 7], ['surgeon', -1.4, 0.65, 13], ['rifleman', 1.7, 0.9, 4], ['engineer', -1.8, 0.75, 19], ['rifleman', 1.4, 0.85, 23]])
      folk.push([await add(id, TEAM.concord), sd, sp, ph]);
    const X0 = -37, X1 = -60, LL = X0 - X1;
    jobs.push((t) => folk.forEach(([a, sd, sp, ph]) => { const c = ((t * sp + ph) % (2 * LL) + 2 * LL) % (2 * LL), back = c > LL, x = back ? X1 + (c - LL) : X0 - c, z = 2 + (x + 36) * 0.03 + sd;
      put(a, x, z, back ? Math.PI / 2 : -Math.PI / 2); a.st = { anim: 'walk', dist: t * sp + ph }; })); }
  // the hill streets: a few people on the pavements of each, walking a stretch of it and back, at their own pace
  if (ctx.city && ctx.city.streets) for (const [si, z0] of [[0, 24], [1, 26], [1, 38], [1, -30], [2, 30], [0, -28], [3, 20]]) { const St = ctx.city.streets[si]; if (!St || low && si > 1) continue;
    const ids = ['engineer', 'surgeon', 'engineer', 'rifleman'];
    for (let k = 0; k < (low ? 2 : 5); k++) { const a = await add(ids[(si + k) % ids.length], TEAM.concord), sd = (k % 2 ? 1 : -1) * (1.3 + (k % 3) * 0.15), sp = 0.45 + k * 0.09, ph = k * 7.3 + si * 5, LL = 22;
      jobs.push((t) => { const c = ((t * sp + ph) % (2 * LL) + 2 * LL) % (2 * LL), back = c > LL, z = z0 + (back ? 2 * LL - c : c) - LL / 2, p = St.pts[Math.max(0, Math.min(St.pts.length - 1, Math.round((z - St.pts[0].z) / 0.5)))];
        put(a, p.x + p.tz * sd, p.z - p.tx * sd, yawTo(p.tx * (back ? -1 : 1), p.tz * (back ? -1 : 1))); a.root.position.y = p.y; a.st = { anim: 'walk', dist: t * sp + ph }; }); } }
  // the near hill streets, close to: people standing at their doors talking (two or three facing in, one turned to
  // speak), children running up the pavement and back, a carter leading a loaded cart up the setts at a walk, a woman
  // with a basket stopped at a shop. Each stands on its own side of the street at its own depth.
  if (ctx.city && ctx.city.streets && !low) { const R = K.rng(808);
    const onSt = (St, z, sd) => { const p = St.pts[Math.max(0, Math.min(St.pts.length - 1, Math.round((z - St.pts[0].z) / 0.5)))]; return { x: p.x + p.tz * sd, z: p.z - p.tx * sd, y: p.y, tx: p.tx, tz: p.tz }; };
    for (const [si, zs] of [[1, [21, 26.5, 31, 36]], [0, [20, 27, 33]]]) { const St = ctx.city.streets[si]; if (!St) continue;
      // talkers: a ring of two or three at a door
      for (const z0 of zs) { const sd = (R() < 0.5 ? -1 : 1) * 1.3, n = 2 + (R() < 0.4 ? 1 : 0), ids = ['engineer', 'surgeon', 'engineer', 'rifleman'];
        for (let k = 0; k < n; k++) { const a = await add(ids[(k + si + Math.round(z0)) % ids.length], TEAM.concord), ang = k / n * TAU + R() * 0.5, p = onSt(St, z0 + Math.cos(ang) * 0.32, sd + Math.sin(ang) * 0.32), c = onSt(St, z0, sd);
          put(a, p.x, p.z, yawTo(c.x - p.x, c.z - p.z) + (R() - 0.5) * 0.5); a.root.position.y = p.y; a.st = { anim: 'idle' }; } }
      // children: two or three, half size, at a run up the pavement and back, one a little behind the other
      for (let k = 0; k < 3; k++) { const a = await add('engineer', TEAM.concord, { key: 'child', size: 0.78 }), sd = (k === 2 ? -1 : 1) * (1.2 + k * 0.12), sp = 1.5, ph = k * 0.9 + si * 4, LL = 9, z0 = zs[1];
        jobs.push((t) => { const c = ((t * sp + ph) % (2 * LL) + 2 * LL) % (2 * LL), back = c > LL, z = z0 + (back ? 2 * LL - c : c) - LL / 2, p = onSt(St, z, sd);
          put(a, p.x, p.z, yawTo(p.tx * (back ? -1 : 1), p.tz * (back ? -1 : 1))); a.root.position.y = p.y; a.st = { anim: 'walk', dist: t * sp + ph, speed: sp }; }); }
    }
    // the carter: a cart from the camp's lines led up the middle of the second hill street and back, slowly
    const St = ctx.city.streets[1];
    if (St && ctx.rigs.kinds.get('wagon')) { const cart = ctx.rigs.add('wagon', { team: 0x5a4a3a, seed: 0.4 }), man = await add('engineer', TEAM.concord), sp = 0.55, LL = 20, z0 = 28;
      jobs.push((t) => { const c = ((t * sp + 5) % (2 * LL) + 2 * LL) % (2 * LL), back = c > LL, s = (back ? 2 * LL - c : c), dir = back ? -1 : 1, z = z0 + s - LL / 2, p = onSt(St, z, 0.35), q = onSt(St, z - dir * 0.95, 0.35);
        put(man, p.x + p.tz * 0.28, p.z - p.tx * 0.28, yawTo(p.tx * dir, p.tz * dir)); man.root.position.y = p.y; man.st = { anim: 'walk', dist: t * sp, speed: sp };
        cart.x = q.x; cart.z = q.z; cart.y = q.y; cart.yaw = yawTo(q.tx * dir, q.tz * dir); }); }
  }
  // a dog at the heels of the first of them: the wolf's model drawn small and brown, trotting a little ahead and to the side
  if (ctx.rigs && hasRig('wolf')) {
    const src = rigSource('wolf', ctx.data, standIn), DS = 0.55; ctx.rigs.load('dog', src.load, { src: new URL('../../view3d/models/wolf.js', import.meta.url).href, scale: DS, lodPx: [240, 50] });   // (its own bake, kept in this browser)
    const dog = ctx.rigs.add('dog', { team: 0x6a4a30, clip: 'walk', seed: 0.3 }), X0 = -37, X1 = -60, LL = X0 - X1;
    jobs.push((t) => { const c = ((t * 0.8 + 0.6) % (2 * LL) + 2 * LL) % (2 * LL), back = c > LL, x = back ? X1 + (c - LL) : X0 - c, z = 2 + (x + 36) * 0.03 - 1.6 + 0.45 + 0.15 * Math.sin(t * 1.3);
      dog.x = x; dog.z = z; dog.y = heightAt(x, z); dog.yaw = back ? Math.PI / 2 : -Math.PI / 2;
      const k = ctx.rigs.kinds.get('dog'), w = k && k.kind.clips.walk; dog.clip = 'walk'; dog.phase = w ? ((t * 0.8) / ((w.dist || 1.4) * DS)) % 1 : null; }); }
  // a Cinder Hauler (a steam tractor with a load on its back) grinding up the road from the valley to the town and back
  if (PATHS.road) { const rd = PATHS.road.filter((p) => p.x < -3), RLn = rd.length, h = await add('hauler', TEAM.concord), SP = 0.9;
    const cum = [0]; for (let i = 1; i < RLn; i++) cum.push(cum[i - 1] + Math.hypot(rd[i].x - rd[i - 1].x, rd[i].z - rd[i - 1].z)); const LR = cum[RLn - 1];
    const at = (s) => { let i = 1; while (i < RLn - 1 && cum[i] < s) i++; const a = rd[i - 1], b = rd[i], k = (s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: b.x - a.x, dz: b.z - a.z }; };
    jobs.push((t) => { const c = ((t * SP) % (2 * LR + 8) + 2 * LR + 8) % (2 * LR + 8);
      if (c < LR) { const p = at(c); put(h, p.x + p.dz * 0.04, p.z - p.dx * 0.04, yawTo(p.dx, p.dz)); h.st = { anim: 'walk', dist: t * SP }; }
      else if (c < LR + 4) h.st = { anim: 'idle' };
      else if (c < 2 * LR + 4) { const p = at(2 * LR + 4 - c); put(h, p.x - p.dz * 0.04, p.z + p.dx * 0.04, yawTo(-p.dx, -p.dz)); h.st = { anim: 'walk', dist: t * SP }; }
      else h.st = { anim: 'idle' }; }); }
  // sentries: two at the bridge's Concord end
  for (const [x, z, yaw] of [[-5.6, SITE.bridge.z - 1.3, Math.PI / 2], [-5.6, SITE.bridge.z + 1.5, Math.PI / 2 + 0.3]]) { const r = await add('rifleman', TEAM.concord); put(r, x, z, yaw); }

  // ---- Sprigs tending the Bloom before the Grove, and two on the path
  const G = SITE.grove, R = K.rng(9);
  const tend = { x: G.x - 7, z: G.z + 3 };            // one patch they work together, a little out from the Grove's roots
  for (let i = 0; i < (low ? 3 : 6); i++) { const a = i / 6 * TAU + R() * 0.6, r = 0.6 + R() * 1.3, s = await add('sprig', TEAM.court); put(s, tend.x + Math.cos(a) * r, tend.z + Math.sin(a) * r, a + Math.PI + (R() - 0.5)); s.st = { anim: 'tend', phase: R() * 6 }; }
  const pv = PATHS.pathV, PV = pv[pv.length - 1].s;
  for (let i = 0; i < 2; i++) { const s = await add('sprig', TEAM.court); jobs.push((t) => { const c = ((t * 0.55 + i * PV * 0.5) % (PV * 2)), back = c > PV, p = along(pv, back ? PV * 2 - c : c); put(s, p.x, p.z, yawTo(p.dx * (back ? -1 : 1), p.dz * (back ? -1 : 1))); s.st = { anim: 'walk', dist: t * 0.55 }; }); }

  // ---- the Court at home, along the way of stepping stones from the Moonwell to the Grove's door (COURT_WAY): a
  // Heartwood Shrine and Lanternshrooms where the way bends, Sprigs carrying seed back and forth along it, a Mossback
  // Behemoth lying in the Grove's clearing, and every so often a Dusk Owl crossing the glade low
  const way = smoothPath(COURT_WAY, 0.3), WL = way[way.length - 1].s;
  const shrine = await add('shrine', TEAM.court); put(shrine, SITE.shrine.x, SITE.shrine.z, SITE.shrine.yaw, -0.04); shrine.st = { active: 1 };
  const shrooms = [];
  for (const [x, z, yaw] of SITE.shrooms) { const m = await add('lanternshroom', TEAM.court); put(m, x, z, yaw, -0.03); m.st = { active: 1 }; shrooms.push(m); }
  for (let i = 0; i < (low ? 1 : 3); i++) { const s = await add('sprig', TEAM.court), sp = 0.5 + i * 0.07;
    jobs.push((t) => { const c = ((t * sp + i * WL * 0.66) % (WL * 2)), back = c > WL, p = along(way, back ? WL * 2 - c : c), off = back ? 0.32 : -0.32;
      put(s, p.x - p.dz * off, p.z + p.dx * off, yawTo(p.dx * (back ? -1 : 1), p.dz * (back ? -1 : 1))); s.st = { anim: 'walk', clip: 'carry', dist: t * sp, speed: sp }; }); }
  const behemoth = await add('behemoth', TEAM.court); put(behemoth, SITE.behemoth.x, SITE.behemoth.z, SITE.behemoth.yaw); behemoth.st = { anim: 'idle' };
  // The Dusk Owl on its round: a wide closed loop high over the Court's wood, out over the river and the Concord's
  // bank and back in over the Moonwell's glade, never ending and never out of the sky (it once flew from the wood to
  // the middle of the valley and vanished there: owner's note of 26 Dec). It rides lower over the water and the open
  // bank, high over the crowns; it beats its wings to climb and now and then to keep its way, and glides between,
  // the two blended so the wings never jump. Its loop keeps well south of the Court's Codex stage and its corridor.
  const owl = await add('duskowl', TEAM.court);
  { const W = [[46, -24], [31, -29], [14, -21], [0, -8], [-4, 8], [6, 24], [22, 33], [40, 31], [51, 14], [52, -8]];
    // a closed Catmull-Rom curve through W, resampled by length
    const N = W.length, raw = [];
    for (let i = 0; i < N; i++) for (let k = 0; k < 24; k++) { const t = k / 24, t2 = t * t, t3 = t2 * t, P = (j) => W[(j + N) % N];
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      raw.push([f(P(i - 1)[0], P(i)[0], P(i + 1)[0], P(i + 2)[0]), f(P(i - 1)[1], P(i)[1], P(i + 1)[1], P(i + 2)[1])]); }
    const cum = [0]; for (let i = 1; i <= raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i % raw.length][0] - raw[i - 1][0], raw[i % raw.length][1] - raw[i - 1][1]));
    const LL = cum[raw.length], at = (s) => { s = ((s % LL) + LL) % LL; let lo = 0, hi = raw.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
      const a = raw[lo], b = raw[(lo + 1) % raw.length], k = (s - cum[lo]) / Math.max(1e-6, cum[lo + 1] - cum[lo]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
    // its height over the ground: low over the water and the open bank, high over the wood (a crown of the old wood
    // can stand twenty tiles), rising and falling slowly as it goes
    const bankX = (z) => 4.5 + 4 * Math.sin(z * 0.032 + 0.4) + 1.3 * Math.sin(z * 0.087 + 2.1) + 3.2 + 0.6 * Math.sin(z * 0.05 + 1);
    const hAt = (s) => { const [x, z] = at(s), k = K.clamp((x - bankX(z) + 2) / 16, 0, 1), sm = k * k * (3 - 2 * k); return Math.max(heightAt(x, z), -0.7) + 9 + sm * 12 + Math.sin(s * 0.045) * 1.8; };
    const SP = 2.3;
    jobs.push((t) => { const s = t * SP + 40, [x, z] = at(s), [x2, z2] = at(s + 1.2), y = hAt(s), climb = (hAt(s + 2) - y) / 2;
      owl.root.position.set(x, y, z); owl.root.rotation.y = yawTo(x2 - x, z2 - z);
      // (wings beat to climb, and in a burst every so often; it glides the rest: mix is the weight of the beat)
      const burst = K.clamp((Math.sin(t * 0.37) - 0.55) * 4, 0, 1), mix = K.clamp(Math.max(burst, (climb - 0.02) * 25), 0, 1);
      owl.st = { anim: 'idle', clip: 'idle', clip2: 'fly', mix }; }); }

  // ---- a dirigible on its round over the valley (the moored one rides at the mast: city.js)
  const flyer = ctx.rigs.add('airship', { team: 0x3a5a8c, shadow: false });
  jobs.push((t) => { const a = t * 0.028 + 1, cx = -24, cz = -12, rx = 20, rz = 46;
    flyer.x = cx + Math.cos(a) * rx; flyer.z = cz + Math.sin(a) * rz; flyer.y = 19 + Math.sin(a * 2) * 1.5; flyer.yaw = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz); });

  // ---- the Nightrail: out of the tunnel and down the valley every so often; go() sends the next one now
  const cars = [await add('engine', TEAM.syndicate), await add('wagon', TEAM.syndicate), await add('gunwagon', TEAM.syndicate), await add('wagon', TEAM.syndicate)];
  const rp = PATHS.rail, RL = rp[rp.length - 1].s, sTun = rp.find((p) => p.z < SITE.tunnel.z).s, SPEED = 4.2, GAP = 0.3;
  const offs = []; { let o = 0; for (const c of cars) { offs.push(o + c.len / 2); o += c.len + GAP; } }
  const trainSmoke = ctx.trainSmoke;
  const train = { t0: 1, every: 34, go(t, delay = 1.2) { train.t0 = t + delay; } };   // (a train every half minute: the line is never long empty)
  jobs.push((t) => {
    let dt = t - train.t0; if (dt > train.every) { train.t0 += train.every * Math.floor(dt / train.every); dt = t - train.t0; }
    const head = sTun + 6 - dt * SPEED;       // (it starts a little inside the tunnel and runs south: s decreasing)
    cars.forEach((c, i) => { const sc = head + offs[i]; c.root.visible = dt >= 0 && sc > 2 && sc < sTun + 14;
      if (!c.root.visible) return;
      const f = along(rp, sc - c.len * 0.35), b = along(rp, sc + c.len * 0.35), y = (heightAt(f.x, f.z) + heightAt(b.x, b.z)) / 2;
      const fy = f.y !== undefined ? f.y : y, by = b.y !== undefined ? b.y : y;
      c.root.position.set((f.x + b.x) / 2, (fy + by) / 2 + 0.2, (f.z + b.z) / 2); c.root.rotation.set(0, Math.atan2(f.x - b.x, f.z - b.z), 0);
      c.root.rotation.x = -Math.atan2(fy - by, c.len * 0.7);
      c.st = { dist: dt * SPEED };
      if (i === 0 && c.chimney) { const v = c.chimney.clone(); c.root.localToWorld(v); trainSmoke.set(v, c.root.visible ? 1 : 0); } });
    if (!cars[0].root.visible) trainSmoke.set(null, 0);
  });
  // the engine's headlamp sweeping the track ahead at dusk and night: a long additive fan of light laid on the line in
  // front of it (moved with the engine each frame; no real light), brightest near the lamp, widening and fading out
  const beamU = { uI: { value: 0 } };
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 8).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new THREE.ShaderMaterial({ uniforms: beamU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `varying vec2 vU; void main(){ vU = vec2(position.x * 2.0, position.z); vec3 p = vec3(position.x * mix(1.0, 3.4, position.z), 0.0, position.z * 11.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uI; varying vec2 vU; void main(){ float a = (1.0 - smoothstep(0.35, 1.0, abs(vU.x))) * pow(1.0 - vU.y, 1.6) * smoothstep(0.0, 0.06, vU.y) * uI; if (a < 0.002) discard; gl_FragColor = vec4(vec3(1.0, 0.8, 0.5) * a, a); }` }));
  beam.frustumCulled = false; beam.renderOrder = 1; beam.visible = false; scene.add(beam);
  jobs.push(() => { const e = cars[0].root; beam.visible = e.visible && beamU.uI.value > 0.01; if (!beam.visible) return;
    beam.position.copy(e.position); beam.position.y -= 0.12; beam.rotation.set(e.rotation.x * 0.5, e.rotation.y, 0); beam.translateZ(cars[0].len * 0.45); });
  train.beamU = beamU;
  ctx.train = train; ctx.trainCars = cars;
  // a second airship on passage, crossing the vale high from the south-west to the north-east and round again
  // (on a great round of its own, high, crossing the vale from the south-west to the north-east and coming back far
  // out behind the hills, so it is never seen to start or stop: it used to fly a straight line and jump back)
  if (ctx.rigs && ctx.rigs.kinds.has('airship')) { const ship = ctx.rigs.add('airship', { x: 0, y: 30, z: 0, yaw: 0, team: 0x3a5a8c, shadow: false });
    jobs.push((t) => { const a = t * 0.0105 + 2.2, rx = 150, rz = 170, cx = -30, cz = -10, c = Math.cos(a), sn = Math.sin(a), u = 0.6, cu = Math.cos(u), su = Math.sin(u);
      // (an ellipse turned by u, so its near side runs from the south-west to the north-east over the valley)
      const ex = c * rx, ez = sn * rz, dx = -sn * rx, dz = c * rz;
      ship.x = cx + ex * cu - ez * su; ship.z = cz + ex * su + ez * cu; ship.y = 31 + Math.sin(a * 3) * 1.5 + Math.sin(t * 0.2) * 0.4;
      ship.yaw = Math.atan2(dx * cu - dz * su, dx * su + dz * cu) + Math.PI / 2; }); }

  return {
    actors, walkers, wolves, engs, squad, tend, foundry, grove, well, flyer, cars, shrine, shrooms, behemoth, way,
    update(t, L) {
      train.beamU.uI.value = Math.max(0, L.night - 0.3) * 0.5;
      for (const j of jobs) j(t);
      for (const a of actors) if (a.root.visible) a.update(t, Object.assign({ night: L.night, active: 1 }, a.st));
    },
  };
}
