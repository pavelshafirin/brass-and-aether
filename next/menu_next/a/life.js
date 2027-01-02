// The life of the valley: who is where and what they are doing, each a small true-to-the-game scene.
//   a Steam Walker pair patrolling the Concord's bank of the river; engineers cutting coal at the seam while the tubs
//   go up the incline; a squad of riflemen drilling in column round the drill yard; sentries at the bridge; a
//   pack of Dire Wolves watching the valley from a rock at the forest's edge, one restless;
//   Sprigs tending the Bloom before the Heart Grove; the Moonwell in its glade; a transport dirigible moored at the mast swinging to the wind
//   and another on its round over the ridge; and, every so often, the Nightrail coming out of the tunnel.
// Every actor comes from cast.js, so real models replace the stand-ins without touching this file.
import { dressGreat, greatUpdate } from './greatlight.js';
import { palisadeX, riverX, riverW, GROVE_SIZE, COURT_LANDMARKS } from './plan.js';
import * as K from '../../view3d_demo/kit.js';
import { make, TEAM, hasRig, rigSource, unitScale } from './cast.js';
import * as FOLK from './models/folk.js';
const FOLK_SRC = new URL('./models/folk.js', import.meta.url).href;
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
    const key = FOLK[id] ? id : o.key || 'm:' + id, src = FOLK[id] ? { load: FOLK[id], src: FOLK_SRC, kind: null } : rigSource(id, ctx.data, standIn), sc = o.size || (src.building ? 1.15 : unitScale(id, ctx.data));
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
  const add = async (id, team, o = {}) => { const a = ctx.rigs && (hasRig(id) || FOLK[id]) ? rigActor(id, team, o) : await make(id, team, o); scene.add(a.root); a.st = { anim: 'idle', dist: 0 }; a.scale = o.scale || 1; a.root.scale.setScalar(a.scale); actors.push(a); if (!a.rig) ctx.patch(a.root); return a; };
  const put = (a, x, z, yaw, dy = 0) => { a.root.position.set(x, heightAt(x, z) + dy, z); a.root.rotation.y = yaw; };
  const yawTo = (dx, dz) => Math.atan2(dx, dz);
  const jobs = [];      // (t) => void, run every frame

  // ---- buildings with models: the Steam Foundry in the works, the Heart Grove at the forest's edge
  const foundry = await add('foundry', TEAM.concord); put(foundry, SITE.foundry.x, SITE.foundry.z, SITE.foundry.yaw);
  foundry.st = { active: 1 };
  // (the Heart Grove three times the game's size, the east bank's landmark over the crowns (plan.js COURT_LANDMARKS);
  // a kind of its own at that size. The Codex shows the game's size on the same spot: this one is put away meanwhile,
  // as the town's set pieces are, muster.js)
  const grove = await add('heartgrove', TEAM.court, { key: 'm:heartgrove_great', size: GROVE_SIZE }); put(grove, SITE.grove.x, SITE.grove.z, SITE.grove.yaw, -0.05);
  grove.st = { active: 1 };
  if (ctx.city && ctx.city.pieces && grove.inst) ctx.city.pieces.grove = grove.inst;
  // the Court's other tall things: the Skyroot Eyrie and the Quillspires, the watch trees along its palisade
  for (const q of COURT_LANDMARKS) { const a = await add(q.kind, TEAM.court, { key: 'm:' + q.kind + '_great', size: q.size }); put(a, q.x, q.z, q.yaw, -0.05); a.st = { active: 1 }; q.actor = a; }
  // (and their night is the menu's own, greatlight.js: the crown dark and its own, a living glow, cloth dimmed, the
  // galleries' lamps lighting what is near them; the page adds the lamps' halos and the light at their feet)
  const at = (a) => ({ x: a.root.position.x, y: a.root.position.y, z: a.root.position.z, yaw: a.root.rotation.y });
  // (the watchers' lanterns on them, hung against the trunk on the side the home view sees, so that at night they read
  // as the Court's own posts across the wood as the town's lamps do across the water: on a Quillspire one at the cord
  // where its cloth hangs and one at its foot, on the Eyrie two up its trunk and one at its foot. Honey-gold, the
  // colour of the Grove's lamps: the wood's fey light is green-white and sinks into the moonlit blue at a distance)
  const greatLanterns = (q) => { const E = [3, 64], g = heightAt(q.x, q.z), dl = Math.hypot(E[0] - q.x, E[1] - q.z), dx = (E[0] - q.x) / dl, dz = (E[1] - q.z) / dl;
    const on = (h, r, side, s) => [q.x + dx * r - dz * side, g + h, q.z + dz * r + dx * side, s, 0xffc27a, false, 0.6 + s * 0.6];
    return q.kind === 'eyrie' ? [on(2.4, 0.95, 0.4, 0.8), on(5.2, 0.7, -0.5, 0.7), on(0.9, 1.6, -0.3, 0.6)] : [on(5.9, 0.3, 0.1, 0.75), on(0.9, 0.9, 0.3, 0.6)]; };
  // (greatOf: how many of them have come, for the menu's loading bar while it waits for them)
  const greatOf = { n: 0, done: 0 }, counted = (ps) => { greatOf.n = ps.length; for (const p of ps) p.then(() => { greatOf.done++; }, () => { greatOf.done++; }); return ps; };
  const great = ctx.rigs ? Promise.all(counted([
    dressGreat(ctx.rigs, 'm:heartgrove_great', at(grove), { crown: [0, 3.6, -0.2, 1.4], bloom: 11, rimWall: 2, rim: 0.6, cloth: ['heartgrove.banner', 'heartgrove.awning'] }),
    // (the Eyrie and the Quillspires stand out of the mist into clear air: the sky's fill a little raised on them and
    // the moon on their bark, so they are not black cut-outs; the Eyrie's moon-lights lit)
    ...COURT_LANDMARKS.map((q) => dressGreat(ctx.rigs, 'm:' + q.kind + '_great', at(q.actor), q.kind === 'eyrie' ? { fill: 0.8, rimWall: 3, rim: 0.6, minNight: 0.2, lamp: 1.4, extra: greatLanterns(q) } : { fill: 0.6, rimWall: 3, rim: 0.6, team: 0xe4ffc8, extra: greatLanterns(q), vane: 0.28, lamp: 0.4 })),
  ])).catch((e) => { console.warn('menu: the great landmarks keep the game\'s night', e); return []; }) : Promise.resolve([]);
  great.of = greatOf;
  // the Moonwell in its glade, its front step toward the way in from the river (the Court's Online page looks at it)
  const well = await add('moonwell', TEAM.court); put(well, SITE.moonwell.x, SITE.moonwell.z, -0.85, -0.04);
  well.st = { active: 1 };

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
  // ---- everyone who moves through the town and along the banks walks a route of plan.js: people on the pavements,
  // carts and lorries in their lane, patrols on their own bank, Sprigs on the wood's paths. Each route is laid on the
  // street network and walked by check() against every building, lamp and pole, so nobody passes through anything.
  // pingpong: to the end, a pause, and back along its other side; loop: round and round.
  { const P = PATHS.plan, R = K.rng(808);
    // (the pavements' walkers are townsfolk, men and women (models/folk.js); soldiers only on the patrols, the camp,
    // the yard and the front)
    const cast = { walker: ['townswoman', 'townsman', 'townsman', 'townswoman', 'townsman'], patrol: ['rifleman'], vehicle: ['hauler'] };
    // (each mover's place at time t is the plan's, P.moverAt: the same the moving check walks, so what is drawn is what
    // was checked: each on its own side of its line, none passing through another or through anything that stands)
    for (const m of P.movers) { const r = m.r;
      if (low && r.kind === 'walker' && R() < 0.5) continue;
      const court = r.pts[0][0] > 0, ids = court ? (r.kind === 'patrol' ? ['archer'] : ['sprig']) : cast[r.kind] || cast.walker, team = court ? TEAM.court : TEAM.concord, sp = r.speed;
      const id = ids[m.k % ids.length], a = await add(id, FOLK[id] ? 0x4a4038 : team);
      jobs.push((t) => { const q = P.moverAt(m, t); put(a, q.x, q.z, yawTo(q.hx, q.hz)); a.st = q.walking ? { anim: 'walk', dist: t * sp, speed: sp } : { anim: 'idle' }; });
    } }
  // sentries: two at the bridge's Concord end
  for (const [x, z, yaw] of [[-11.2, SITE.bridge.z - 2.4, Math.PI / 2], [-11.2, SITE.bridge.z + 2.6, Math.PI / 2 + 0.3]]) { const r = await add('rifleman', TEAM.concord); put(r, x, z, yaw); }
  // and along the front, at ease but watching: the Concord's on the trench's firing step facing the water, the Court's
  // archers behind the palisade and at the stone gate facing them back (the pause in hostilities told by how they stand)
  // (the Concord's on the step at the trench's front face, 4.7 back from the water, head and shoulders over the parapet;
  // a pair at the gun park's river side, one at each end of the guns; a marksman with his glass at the observation post
  // and an engineer at its foot. The Court's on the platforms of the three watch-trees, furnish.js, high enough to see
  // over their own wall, and two at the stone gate; each side turned a little towards the nearest of the other's.)
  const step = (z) => riverX(z) - riverW(z) - 4.7;
  for (const z of [-46, -30, -14, 36]) { const r = await add('rifleman', TEAM.concord); put(r, step(z), z, Math.PI / 2 + (z > 0 ? -0.2 : 0.2)); }
  for (const z of [9, 20]) { const r = await add('rifleman', TEAM.concord); put(r, -15.4, z, Math.PI / 2 + (z > 15 ? -0.25 : 0.15)); }
  { const op = SITE.op, s = await add('sniper', TEAM.concord), e = await add('engineer', TEAM.concord); put(s, op.x + 1.5, op.z - 0.4, Math.PI / 2 - 0.1); put(e, op.x + 0.6, op.z + 1.7, Math.PI / 2 + 0.6); }
  for (const [z, dx] of [[-4.4, 1.6], [4.6, 1.4], [-26, 1.3], [33, 1.3]]) { const a = await add('archer', TEAM.court); put(a, palisadeX(z) + dx, z, -Math.PI / 2 + (z > 0 ? 0.2 : -0.2)); }
  // (the platform stands hP 4.2 up the trunk, 0.06 thick: furnish.js; the archer a little off the trunk, riverward)
  for (const z of [-34, 9, 41]) { const x = palisadeX(z) + 4.6 - 0.55, a = await add('archer', TEAM.court); put(a, x, z + 0.3, -Math.PI / 2 + (z > 0 ? 0.15 : -0.15), 4.26 + heightAt(x + 0.55, z) - heightAt(x, z + 0.3)); }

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
  for (const [x, z, yaw] of SITE.shrooms) { const m = await add('lanternshroom', TEAM.court); put(m, x, z, yaw, -0.03); m.st = { active: 1 }; shrooms.push(m); if (ctx.glows && m.inst) ctx.glows.tieAt(x, z, m.inst); }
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
  { const W = [[46, -24], [31, -29], [19, -21], [13, -8], [12, 8], [17, 24], [27, 33], [40, 31], [51, 14], [52, -8]];   // (its own side only: over its bank, never across the water: 30 Dec)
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
  jobs.push((t) => { const a = t * 0.022 + 1, cx = -58, cz = -10, rx = 26, rz = 42;   // (over the town and the ridge: never over the water)
    flyer.x = cx + Math.cos(a) * rx; flyer.z = cz + Math.sin(a) * rz; flyer.y = 25 + Math.sin(a * 2) * 1.5; flyer.yaw = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz); });

  // ---- the Nightrail: out of the tunnel and down the valley every so often; go() sends the next one now
  // (in a railway's livery, deep green-black, not the Syndicate's violet: it stands at the town's own station)
  const LIVERY = 0x26332a, cars = [await add('engine', LIVERY), await add('wagon', LIVERY), await add('gunwagon', LIVERY), await add('wagon', LIVERY)];
  const rp = PATHS.rail, RL = rp[rp.length - 1].s, sTun = rp.find((p) => p.z < SITE.tunnel.z).s, SPEED = 4.2, GAP = 0.3;
  // (the cars are the game's rail kinds drawn by rigs.js, which give no length: each is as long as its footprint's
  // diameter in data.json; without it the train's places were NaN and it was never drawn)
  for (const c of cars) if (!(c.len > 0)) { const u = ctx.data && ctx.data.units && ctx.data.units[c.id]; c.len = u && u.radius ? u.radius * 1.9 : 2.4; }
  const offs = []; { let o = 0; for (const c of cars) { offs.push(o + c.len / 2); o += c.len + GAP; } }
  const trainSmoke = ctx.trainSmoke;
  // (the train calls at the station: out of the tunnel at speed, braking to a stand with its middle at the platform,
  // standing there a while blowing off steam, then away, gathering speed, and on down the valley; the brakes and the
  // pull away are eased, the same acceleration each way)
  const TL = offs[offs.length - 1] + cars[cars.length - 1].len / 2, st = rp.reduce((b, p) => Math.hypot(p.x + 26.4, p.z + 9) < Math.hypot(b.x + 26.4, b.z + 9) ? p : b, rp[0]);
  const H0 = sTun + 6, HS = Math.min(H0 - 12, st.s - TL / 2), ACC = 0.75, DB = SPEED * SPEED / (2 * ACC), TB = SPEED / ACC;
  const TA = Math.max(0, (H0 - HS - DB) / SPEED), STAND = 16, TOUT = (HS - 2 + TL + DB) / SPEED + TB;
  // the distance run at dt seconds from the tunnel (and whether it stands)
  const run = (dt) => { if (dt < TA) return [dt * SPEED, 1];
    if (dt < TA + TB) { const u = dt - TA; return [TA * SPEED + SPEED * u - ACC * u * u / 2, 1 - u / TB]; }
    if (dt < TA + TB + STAND) return [H0 - HS, 0];
    const u = dt - TA - TB - STAND; return [H0 - HS + (u < TB ? ACC * u * u / 2 : DB + (u - TB) * SPEED), Math.min(1, u / TB)]; };
  // (the menu opens with the train standing at the platform: it is in the first view, and its shadows' programs are
  // made with everything else before the first frame rather than the first time it comes out of the tunnel)
  const train = { t0: -(TA + TB + 4), every: TA + TB + STAND + TOUT + 4, tNow: 0, go(t, delay = 1.2) { train.t0 = t + delay; },
    // (for the pictures: the train standing at the platform a few seconds into its stand)
    atStation() { train.t0 = train.tNow - (TA + TB + 3); } };
  jobs.push((t) => { train.tNow = t;
    let dt = t - train.t0; if (dt > train.every) { train.t0 += train.every * Math.floor(dt / train.every); dt = t - train.t0; }
    const [ran, pull] = run(Math.max(0, dt)), head = H0 - ran;       // (it starts a little inside the tunnel and runs south: s decreasing)
    cars.forEach((c, i) => { const sc = head + offs[i]; c.root.visible = dt >= 0 && sc > 2 && sc < sTun + 14;
      if (!c.root.visible) return;
      const f = along(rp, sc - c.len * 0.35), b = along(rp, sc + c.len * 0.35), y = (heightAt(f.x, f.z) + heightAt(b.x, b.z)) / 2;
      const fy = f.y !== undefined ? f.y : y, by = b.y !== undefined ? b.y : y;
      c.root.position.set((f.x + b.x) / 2, (fy + by) / 2 + 0.2, (f.z + b.z) / 2); c.root.rotation.set(0, Math.atan2(f.x - b.x, f.z - b.z), 0);
      c.root.rotation.x = -Math.atan2(fy - by, c.len * 0.7);
      c.st = { dist: ran };
      // (standing, the engine only simmers: a thin plume; working hard as it pulls away, a thick one)
      if (i === 0 && c.chimney) { const v = c.chimney.clone(); c.root.localToWorld(v); trainSmoke.set(v, c.root.visible ? 0.3 + 0.7 * pull : 0); } });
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
  train.beamU = beamU; train.cars = cars;
  ctx.train = train; ctx.trainCars = cars;
  // a second airship on passage, high over the Concord's own country (every flier keeps to its side: 30 Dec, its round
  // used to carry it over the wood), coming down the ridge from the north and round behind the hills
  // (on a great round of its own, high, crossing the vale from the south-west to the north-east and coming back far
  // out behind the hills, so it is never seen to start or stop: it used to fly a straight line and jump back)
  if (ctx.rigs && ctx.rigs.kinds.has('airship')) { const ship = ctx.rigs.add('airship', { x: 0, y: 30, z: 0, yaw: 0, team: 0x3a5a8c, shadow: false });
    jobs.push((t) => { const a = t * 0.0105 + 2.2, rx = 58, rz = 170, cx = -96, cz = -10, c = Math.cos(a), sn = Math.sin(a), u = 0.12, cu = Math.cos(u), su = Math.sin(u);
      // (an ellipse turned by u, so its near side runs from the south-west to the north-east over the valley)
      const ex = c * rx, ez = sn * rz, dx = -sn * rx, dz = c * rz;
      ship.x = cx + ex * cu - ez * su; ship.z = cz + ex * su + ez * cu; ship.y = 31 + Math.sin(a * 3) * 1.5 + Math.sin(t * 0.2) * 0.4;
      ship.yaw = Math.atan2(dx * cu - dz * su, dx * su + dz * cu) + Math.PI / 2; }); }

  return {
    great, actors, walkers: [], wolves, engs, squad, tend, foundry, grove, well, flyer, cars, shrine, shrooms, behemoth, way,
    update(t, L) {
      greatUpdate(L);
      train.beamU.uI.value = Math.max(0, L.night - 0.3) * 0.5;
      for (const j of jobs) j(t);
      for (const a of actors) if (a.root.visible) a.update(t, Object.assign({ night: L.night, active: 1 }, a.st));
    },
  };
}
