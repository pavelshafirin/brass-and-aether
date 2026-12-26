// The Concord's town on the western ridge, as real buildings (models/*.js, baked and instanced by rigs.js): streets of
// terraces and tenements on the plateau and climbing the hills behind it, shops along the high street, the works and
// gasworks to the north, the army's camp and gun park on the open ground above the cliff, the airfield beyond the
// works. Each district is a list of rows; a row is one instance of a whole-terrace model, so the town is a few hundred
// instances in a dozen draw calls.
import * as K from '../../view3d_demo/kit.js';
import * as HOUSES from './models/houses.js';
import * as WORKS from './models/works.js';
import { SITE, PLATEAU, crestX, ROAD, STREET, polyDist } from './layout.js';
import { STREETS, CROSS, FRONT, PAVE, streetAt } from './streets.js';
import { rigSource, unitScale } from './cast.js';
import { standIn } from '../../view3d/actors.js';

export const BLD_SCALE = 1.15;          // buildings drawn at the units' drawn scale, so doors and people agree
const S = BLD_SCALE;
// footprint half sizes (tiles, unscaled): along the row (x) and across it (z), with the yard behind
// (the depth is the walls' own: the front wall's foot is at +hz, so a pavement laid from there meets the doors)
const ROWS = { terrace: [3.3, 0.625], terraceB: [3.3, 0.625], terrace4: [2.2, 0.625], tenement: [2.4, 0.8], shops: [2.4, 0.7] };

const GAME = ['hall', 'barracks', 'tenement', 'pump', 'foundry', 'ironclad', 'walker', 'rifleman', 'mortar', 'wagon'];
// the town's kinds, asked for at the start of the boot (main.js) so their loading overlaps the land's building
// the town's own kinds (houses and works): they need nothing from the game's data, so main.js asks for them first of all
export function cityOwnKinds(rigs) {
  return Promise.all([...Object.keys(ROWS).map((k) => rigs.load(k, HOUSES[k], { src: new URL('./models/houses.js', import.meta.url).href, scale: S, lit: 0.62, seed: k.length * 7 + 3, lodPx: [1100, 420] })),
    ...Object.keys(WORKS).map((k) => rigs.load(k, WORKS[k], { src: new URL('./models/works.js', import.meta.url).href, scale: S, lit: 0.5, seed: 5, lodPx: [900, 260] }))]);
}
export function cityKinds(ctx, rigs) {
  return Promise.all([cityOwnKinds(rigs),
  // the game's own buildings and machines (view3d/models): the Town Hall, Barracks, Tenements, Aether Pumps, a second
  // Foundry, and Ironclads, Walkers and riflemen for the vehicle park and the camp. Same keys as the Codex's (muster.js),
  // so the batches are shared.
  ...GAME.map((id) => { const src = rigSource(id, ctx.data, standIn); return rigs.load('m:' + id, src.load, Object.assign({ kind: src.kind, kindId: id, src: src.src, scale: src.building ? S : unitScale(id, ctx.data), lodPx: src.building ? [700, 150] : [240, 50] }, src.building ? { lit: 0.6, seed: id.length } : {})); })]);
}
export async function makeCity(ctx, rigs) {
  const ctxOut = {};
  const { heightAt, smoke, low } = ctx, R = K.rng(1871);
  // (the town is laid out at once, while its kinds are still baking or unpacking: an instance waits for its kind, and
  // only the lamps and smoke, which come from the kinds' own emitters, wait for them below (city.lit), so a first
  // visit's boot goes on with the ground, the rails and the rest meanwhile)
  const kindsReady = cityKinds(ctx, rigs);
  const keep = [];                       // places other parts of the town hold: [x, z, r]
  const hold = (x, z, r) => keep.push([x, z, r]);
  hold(SITE.foundry.x, SITE.foundry.z, 7); hold(SITE.drill.x, SITE.drill.z, 8); hold(SITE.mast.x, SITE.mast.z, 12); hold(SITE.signal.x, SITE.signal.z, 4);
  hold(SITE.winding.x, SITE.winding.z, 5); hold(-51, -13.5, 6); hold(-48.5, -27, 7); hold(SITE.bench.x, SITE.bench.z, 3);
  for (const c of ctx.holds || []) hold(...c);
  const free = (x, z, r) => {
    if (x > crestX(z) - 3) return false;
    for (const [hx, hz, hr] of keep) if (Math.hypot(x - hx, z - hz) < hr + r) return false;
    if (polyDist(ROAD, x, z).d < 1.6 + r * 0.5 && x > -48) return false;
    return true;
  };
  const rows = [], works = [];
  const put = (kind, x, z, yaw = 0, r = 0, dy = 0) => { const y = heightAt(x, z) + dy; const inst = rigs.add(kind, { x, y, z, yaw, team: 0x3a5a8c, seed: R() }); works.push(inst); inst.r = r; if (r) hold(x, z, r); return inst; };
  // ---- the works, north of the high street: the rolling mill, chimneys, gasholders, coal heaps and cranes by the
  // sidings at the incline's head
  put('mill', -48.5, -27, 0, 5); put('millstack', -41.5, -16.5, 0, 1.5); put('millstack', -55, -31.5, 0, 1.5); put('millstack', -38.5, -36, 0, 1.5);
  put('gasholder', -51, -13.5, 0, 4); put('gasholder', -58.5, -18, 0, 4);
  put('coalheap', -33, -22, 0.4, 2); put('coalheap', -35.5, -31, 1.2, 2); put('crane', -32.5, -34.5, 2.2, 2); put('crane', -42, -22.5, 0.8, 2);
  // ---- the telegraph office at the head of the cliff road, its front to the road and the mast toward the edge; the
  // line's wires (rail.js) come up the road's poles to the mast's top arm
  { const sg = SITE.signal; put('telegraph', sg.x, sg.z, sg.yaw, 0); const c = Math.cos(sg.yaw), sn = Math.sin(sg.yaw);
    ctxOut.telegraph = { x: sg.x, z: sg.z, tips: WORKS.telegraph.tips.map(([u, v, w]) => [sg.x + S * (u * c + w * sn), heightAt(sg.x, sg.z) + S * v, sg.z + S * (-u * sn + w * c)]) }; }
  // ---- the goods siding below the pithead (its track is furnish.js's): a rake of wagons waiting to be loaded, coal
  // stacked along it
  { const rp = ctx.PATHS && ctx.PATHS.rail, railX = (z) => { let b = rp[0]; for (const p of rp) if (Math.abs(p.z - z) < Math.abs(b.z - z)) b = p; return b.x; };
    if (rp) { for (let i = 0; i < 4; i++) { const z = -50 + i * 2.6, x = railX(z) - 2.3; rigs.add('m:wagon', { x, y: heightAt(x, z) + 0.12, z, yaw: 0, team: 0x3a3a3a, seed: R() }); }
      for (let i = 0; i < 3; i++) { const z = -49 + i * 4.5, x = railX(z) - 4.6; put('coalheap', x, z, R() * 3, 0); } } }
  // ---- the game's buildings, placed before the streets so the rows fill round them
  const G = (id, x, z, yaw, r, team = 0x3a5a8c) => { const inst = rigs.add('m:' + id, { x, y: heightAt(x, z) - 0.05, z, yaw, team, seed: R() }); works.push(inst); inst.r = r || 1; if (r) hold(x, z, r); return inst; };
  // the Town Hall on its square, facing down the high street toward the cliff
  hold(-55, 2, 6); G('hall', -61.5, 2, Math.PI / 2, 4); ctxOut.hall = { x: -61.5, z: 2 };
  // the Barracks at the head of the drill yard
  G('barracks', SITE.drill.x - 7.5, SITE.drill.z - 0.5, Math.PI / 2, 3);
  // a second Foundry and its stacks in the works quarter, beside the mill
  G('foundry', -58, -31, 0, 4.5);
  // Aether Pumps working on the slopes west of the works, where the vents are
  for (const [x, z, a] of [[-68, -40, 0.4], [-74, -27, 1.2], [-64, -50, -0.3], [-79, -44, 0.9]]) G('pump', x, z, a, 3);
  // ---- the airfield beyond the works: the mooring mast and the dirigible riding at it (a block-in of our own until
  // the Dreadnought's model exists)
  const mastI = put('mast', SITE.mast.x, SITE.mast.z, 0, 12);
  { const yaw = 2.5, L = 4.2 * S / 2 + 0.3, top = heightAt(SITE.mast.x, SITE.mast.z) + 8.3 * S;
    put('airship', SITE.mast.x - Math.sin(yaw) * L, SITE.mast.z - Math.cos(yaw) * L, yaw, 0, top - heightAt(SITE.mast.x - Math.sin(yaw) * L, SITE.mast.z - Math.cos(yaw) * L));
    ctxOut.mastTop = { x: SITE.mast.x, y: top, z: SITE.mast.z }; }
  // ---- the army's camp on the open ground above the cliff, south of the town: tent lines with their cook fires,
  // the gun park, machines parked under tarpaulins
  const CAMP = { x: -43, z: 25 };
  // four lines of bell tents, each pair facing across a lane with the section's cook fires, piled arms and a lantern
  // or two lit inside; the camp's main walk (duckboards, furnish.js) runs between the backs of the inner lines
  const FIRES = [];
  // (lines kept by eye, not by a rule: each tent a little off, a gap where one is struck, canvas old and new)
  for (const [dx, face] of [[-6, 1], [-2.2, -1], [2.2, 1], [6, -1]]) for (let i = 0; i < 5; i++) {
    if (R() < 0.15) continue;
    const x = CAMP.x + dx + (R() - 0.5) * 0.5, z = CAMP.z - 9.4 + i * 2.25 + (R() - 0.5) * 0.6, q = R();
    put(q < 0.28 ? 'belltentlit' : q < 0.6 ? 'belltentold' : 'belltent', x, z, face * Math.PI / 2 + (R() - 0.5) * 0.5, 1.0);
  }
  // more wagons drawn up at the camp's west end (the drill yard at its head is kept clear: the squads drill there), and the horse lines beside them (a picket rope on posts: furnish.js)
  put('wagon', CAMP.x - 9.6, CAMP.z - 8.2, 1.3, 1.2); put('wagon', CAMP.x - 9.8, CAMP.z - 5.6, 1.7, 1.2);
  for (const fx of [-4.1, 4.1]) for (const fz of [-8.2, -3.7]) { const x = CAMP.x + fx, z = CAMP.z + fz; put('cookfire', x, z, R() * 6, 0.6); FIRES.push([x, z]);
    put('armspile', x + 0.1, z + 1.1, R() * 6, 0); }
  put('wagon', CAMP.x - 9.5, CAMP.z - 3, 1.5, 1.2);
  for (let i = 0; i < 5; i++) put('fieldgun', CAMP.x - 5 + i * 1.5, CAMP.z + 3.6, 0, 1);
  for (let i = 0; i < 3; i++) put('tarpwalker', CAMP.x + 4 + i * 1.9, CAMP.z + 3.8, 0.1 * i, 1.2);
  for (let i = 0; i < 2; i++) put('tarpironclad', CAMP.x - 3 + i * 2.8, CAMP.z + 7.4, 0, 1.8);
  // the vehicle park at the camp: Ironclads and Walkers in rows, a Siege Mortar, the crews about them
  for (let i = 0; i < 3; i++) G('ironclad', CAMP.x - 3.5 + i * 2.6, CAMP.z + 11.2, Math.PI, 0);
  for (let i = 0; i < 4; i++) G('walker', CAMP.x + 3.8 + i * 1.6, CAMP.z + 11.4, Math.PI + 0.1 * i, 0);
  G('mortar', CAMP.x - 6.5, CAMP.z + 7.6, Math.PI / 2, 0);
  // soldiers at the cook fires and standing about the lines (the drilling squad is life.js's, on the drill yard)
  for (let i = 0; i < 14; i++) { const a = R() * Math.PI * 2, [fx, fz] = FIRES[i % FIRES.length], x = fx + Math.cos(a) * 0.75, z = fz + Math.sin(a) * 0.75;
    rigs.add('m:rifleman', { x, y: heightAt(x, z), z, yaw: Math.atan2(fx - x, fz - z), team: 0x3a5a8c, seed: R(), rate: 0.6 }); }
  hold(CAMP.x, CAMP.z, 14); hold(CAMP.x, CAMP.z - 13, 3); ctxOut.camp = CAMP;
  // the parade between the camp and the cliff, where the Codex meets the soldiers and machines (muster.js)
  for (let z = CAMP.z - 12; z <= CAMP.z + 22; z += 3) hold(-35, z, 3.5);
  // a row at (x, z) facing yaw (0: south). Kept if its corners and middle are free and the ground under it is near
  // level (the streets are levelled into the hill, so it is), then set on its lowest corner; furnish.js gives it a
  // plinth down to the ground and its yard behind
  // the owner's colour on a house is its doors' and its paint's: each row its own (the Concord blue among the rest)
  const DOORS = [0x3a5a8c, 0x2c4a32, 0x6a2a26, 0x1e1e22, 0x4a3a5a, 0x5a4a2a];
  function row(kind, x, z, yaw, street) {
    const [hx, hz] = ROWS[kind], ex = hx * S, ez = hz * S;
    const c = Math.cos(yaw), sn = Math.sin(yaw), at = (u, v) => [x + u * c + v * sn, z - u * sn + v * c];
    const pts = [at(-ex, -ez), at(ex, -ez), at(-ex, ez), at(ex, ez), [x, z]];
    if (!pts.every(([px, pz]) => free(px, pz, 0.45))) return null;
    const hs = pts.map(([px, pz]) => heightAt(px, pz)), lo = Math.min(...hs), hi = Math.max(...hs);
    if (hi - lo > 1.1) return null;
    hold(x, z, Math.max(ex, ez) * 0.85);
    // the floor at the front's level (the street's), so the door opens onto the pavement; the back may stand on a
    // plinth where the hill falls away
    const yf = Math.min(heightAt(...at(-ex, ez)), heightAt(...at(ex, ez)));
    const inst = rigs.add(kind, { x, y: yf - 0.03, z, yaw, team: DOORS[(R() * DOORS.length) | 0], seed: R() }); inst.hx = ex; inst.hz = ez; inst.lo = lo; inst.street = street || null; inst.kind = kind;
    rows.push(inst);
    return inst;
  }
  // rows end to end along a line: walk from s0 to s1 (tiles along the line) laying rows that touch, the line given as
  // pos(s) -> {x, z, tx, tz} (its direction), side +1 / -1 for which side of it they stand, facing it from off
  function line(pos, s0, s1, side, off, pick, breaks = []) {
    let s = s0, first = true;
    while (s < s1) {
      let kind = pick(first), L = ROWS[kind][0] * S * 2;
      // (near the end, a short row of four if the picked one would run over; and if that does not fit either, stop)
      if (s + L > s1) { kind = 'terrace4'; L = ROWS[kind][0] * S * 2; if (s + L > s1) break; }
      const br = breaks.find((b) => b + 1.6 > s && b - 1.6 < s + L);
      if (br !== undefined) { s = br + 1.6; first = true; continue; }
      const p = pos(s + L / 2), nx = p.tz, nz = -p.tx, d = off + ROWS[kind][1] * S;
      const x = p.x + side * nx * d, z = p.z + side * nz * d, yaw = Math.atan2(-side * nx, -side * nz);
      if (row(kind, x, z, yaw, p)) { s += L + 0.02; first = false; } else { s += 0.8; first = true; }
    }
  }
  const pickHouse = (corner) => corner && R() < 0.45 ? 'shops' : R() < 0.08 ? 'tenement' : R() < 0.35 ? 'terrace4' : R() < 0.5 ? 'terraceB' : 'terrace';
  // the high street: shops and tenements both sides, from the road up to the Hall's square
  { const z0 = 2, pos = (s) => ({ x: -34 - s, z: z0 + (s) * 0.03, tx: -1, tz: 0.03 });
    for (const side of [-1, 1]) line(pos, 0, 22, side, FRONT, () => R() < 0.55 ? 'shops' : 'tenement'); }
  // the town's face to the valley: tall rows along the cliff's edge, their fronts to the river, touching
  { const pos = (s) => { const z = -6 + s, x = crestX(z) - 2.2, x2 = crestX(z + 0.5) - 2.2; const l = Math.hypot(x2 - x, 0.5); return { x, z, tx: (x2 - x) / l, tz: 0.5 / l }; };
    line(pos, 0, 82, -1, 0, () => R() < 0.6 ? 'tenement' : 'shops'); }
  // the Tenements of the game (the model the player builds) up the first hill street behind the Hall, side by side
  if (STREETS.length) { const S0 = STREETS[0];
    for (const side of [-1, 1]) for (let z = -15; z < 17; z += 2.35) { if (CROSS.some((c) => Math.abs(c - z) < 2.6)) continue;
      const p = streetAt(S0, z), nx = p.tz, nz = -p.tx, d = FRONT + 1.05, x = p.x + side * nx * d, zz = p.z + side * nz * d;
      if (!free(x, zz, 1.05)) continue; G('tenement', x, zz, Math.atan2(-side * nx, -side * nz), 1.1).street = p; } }
  // the streets: rows on both sides of each, broken by the cross streets
  for (const S0 of STREETS) {
    const P = S0.pts, sOf = (z) => z - P[0].z, pos = (s) => streetAt(S0, P[0].z + s);
    for (const side of [-1, 1]) line(pos, 1, P[P.length - 1].z - P[0].z - 1, side, FRONT, pickHouse, CROSS.map(sOf));
  }
  const lit = kindsReady.then(() => {
  // the lamps on the house fronts
  for (const inst of rows) { const K2 = rigs.kinds.get(inst.key); for (const l of K2.lights) { const w = rigs.worldOf(K2, inst, l); ctx.glows.add(w.x, w.y, w.z, 0xffc070, 0.32, 0); } }
  // chimney smoke from the near streets (far ones are lost in the haze anyway)
  for (const inst of rows) {
    const K2 = rigs.kinds.get(inst.key);
    for (const e of K2.emitters) if (R() < (low ? 0.12 : 0.42)) { const w = rigs.worldOf(K2, inst, e); smoke.add(w.x, w.y, w.z, { rate: 1.4, life: 8, rise: 0.3, size: [0.12, 1.7], spread: 0.08, dark: 0.75, alpha: 0.22 }); }
  }
  // (many fainter puffs overlapping: a column, not a string of discs)
  for (const inst of works) {
    const K2 = rigs.kinds.get(inst.key);
    for (const e of K2.emitters) { const w = rigs.worldOf(K2, inst, e); const big = e.size && e.size[1] > 1; smoke.add(w.x, w.y, w.z, big ? { rate: 5, life: 11, rise: 0.65, size: [0.35, 3.4], spread: 0.22, dark: 0.95, alpha: 0.26 } : { rate: 2, life: 6, rise: 0.4, size: [0.1, 0.9], spread: 0.1, dark: 0.6, alpha: 0.1 }); }
    for (const l of K2.lights) { const w = rigs.worldOf(K2, inst, l); ctx.glows.add(w.x, w.y, w.z, l.color || 0xffb060, Math.min(0.7, (l.size || 0.6) * S * 0.55), l.flicker ? 3 : 0); }
  }
  });
  return Object.assign(ctxOut, { rows, works, hold, streets: STREETS, lit });
}
