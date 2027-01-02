// The Concord's town on the western ridge, as real buildings (models/*.js, baked and instanced by rigs.js): streets of
// terraces and tenements on the plateau and climbing the hills behind it, shops along the high street, the works and
// gasworks to the north, the army's camp and gun park on the open ground above the cliff, the airfield beyond the
// works. Each district is a list of rows; a row is one instance of a whole-terrace model, so the town is a few hundred
// instances in a dozen draw calls.
import * as K from '../../view3d_demo/kit.js';
import * as HOUSES from './models/houses.js';
import * as WORKS from './models/works.js';
import { SITE, PLATEAU, crestX, ROAD, STREET, polyDist } from './layout.js';
import { STREETS } from './streets.js';
import { rigSource, unitScale } from './cast.js';
import { standIn } from '../../view3d/actors.js';

export const BLD_SCALE = 1.15;          // buildings drawn at the units' drawn scale, so doors and people agree
const S = BLD_SCALE;
// footprint half sizes (tiles, unscaled): along the row (x) and across it (z), with the yard behind
// (the depth is the walls' own: the front wall's foot is at +hz, so a pavement laid from there meets the doors)
import { ROWS } from './plan.js';

const GAME = ['hall', 'barracks', 'tenement', 'pump', 'foundry', 'rifleman', 'wagon'];
// the town's kinds, asked for at the start of the boot (main.js) so their loading overlaps the land's building
// the town's own kinds (houses and works): they need nothing from the game's data, so main.js asks for them first of all
export function cityOwnKinds(rigs) {
  return Promise.all([...[...Object.keys(ROWS), 'outshut'].map((k) => rigs.load(k, HOUSES[k], { src: new URL('./models/houses.js', import.meta.url).href, scale: S, lit: 0.62, seed: k.length * 7 + 3, lodPx: [1100, 420] })),
    ...Object.keys(WORKS).map((k) => rigs.load(k, WORKS[k], { src: new URL('./models/works.js', import.meta.url).href, scale: k === 'fieldgun' ? S * 2 : S, lit: 0.5, seed: 5, lodPx: [900, 260] }))]);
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
  const P = ctx.PATHS.plan, rows = [], works = [];
  const put = (kind, x, z, yaw = 0, r = 0, dy = 0) => { const y = heightAt(x, z) + dy; const inst = rigs.add(kind, { x, y, z, yaw, team: 0x3a5a8c, seed: R() }); works.push(inst); inst.r = r; if (r) hold(x, z, r); return inst; };
  const G = (id, x, z, yaw, r, team = 0x3a5a8c) => { const inst = rigs.add('m:' + id, { x, y: heightAt(x, z) - 0.05, z, yaw, team, seed: R() }); works.push(inst); inst.r = r || 1; if (r) hold(x, z, r); return inst; };
  // ---- the set pieces, each on its own lot of the plan (plan.js PIECES): the Town Hall on the square's north side
  // facing down it, the telegraph office on the High Street, the works and gasholders at the town's north edge, the
  // Foundry, the Barracks at the head of the drill yard, Aether Pumps on the ridge, the yard's crane and coal, the gun
  // park's guns and machines under tarpaulins pointed across the river. (The workshop is town.js's, the station,
  // goods shed, airship shed and observation post are block-ins of the front's and the yard's own, still to come.)
  // (the Steam Foundry, life:foundry, is life.js's: it works)
  // (the field guns at twice the kit's size: at its own they stood knee-high to the cottages, toys, not guns with
  // wheels as high as a man's chest)
  // (each piece's instance by its id: the Codex hides the one standing on a kind's place while it shows that kind
  // there, muster.js)
  ctxOut.pieces = {};
  for (const pc of P.pieces) {
    if (pc.kind.startsWith('m:')) ctxOut.pieces[pc.id] = G(pc.kind.slice(2), pc.x, pc.z, pc.yaw, Math.max(pc.w, pc.d) / 2);
    // (the picket fires are yards.js's camp fires: logs burning in a ring of stones, flames standing up, a pool of light)
    else if (pc.name === 'a picket fire') continue;
    else if (WORKS[pc.kind] || pc.kind === 'shops') ctxOut.pieces[pc.id] = put(pc.kind, pc.x, pc.z, pc.yaw, Math.max(pc.w, pc.d) / 2);
  }
  { const h = P.pieces.find((p) => p.id === 'hall'); ctxOut.hall = { x: h.x, z: h.z }; }
  // the telegraph office: its mast's top arm, where the line's wires (rail.js) come in
  { const sg = SITE.signal, c = Math.cos(sg.yaw), sn = Math.sin(sg.yaw);
    ctxOut.telegraph = { x: sg.x, z: sg.z, tips: WORKS.telegraph.tips.map(([u, v, w]) => [sg.x + S * (u * c + w * sn), heightAt(sg.x, sg.z) + S * v, sg.z + S * (-u * sn + w * c)]) }; }
  // a rake of wagons on the yard siding waiting to be loaded at the goods shed
  { const sd = P.road.siding; for (let i = 0; i < 4; i++) { const z = -44 - i * 2.6, x = -18.6; rigs.add('m:wagon', { x, y: heightAt(x, z) + 0.12, z, yaw: 0, team: 0x3a3a3a, seed: R() }); } }
  // ---- the airfield on the ridge's shoulder: the mooring mast and the dirigible riding at it
  { const yaw = 2.5, L = 4.2 * S / 2 + 0.3, top = heightAt(SITE.mast.x, SITE.mast.z) + 8.3 * S;
    put('airship', SITE.mast.x - Math.sin(yaw) * L, SITE.mast.z - Math.cos(yaw) * L, yaw, 0, top - heightAt(SITE.mast.x - Math.sin(yaw) * L, SITE.mast.z - Math.cos(yaw) * L));
    ctxOut.mastTop = { x: SITE.mast.x, y: top, z: SITE.mast.z }; }
  // ---- the army's camp between South Street and the parade ground: tent lines with their cook fires and piled arms
  const CAMP = P.camp, FIRES = [];
  for (const t of P.tents) put(t.kind, t.x, t.z, t.yaw, 1.0);
  for (const f of P.fires) { put('cookfire', f.x, f.z, R() * 6, 0.6); FIRES.push([f.x, f.z]); put('armspile', f.x + 0.1, f.z + 1.1, R() * 6, 0); }
  // soldiers at the cook fires (the drilling squad is life.js's, on the drill yard)
  for (let i = 0; i < 14; i++) { const a = R() * Math.PI * 2, [fx, fz] = FIRES[i % FIRES.length], x = fx + Math.cos(a) * 0.75, z = fz + Math.sin(a) * 0.75;
    rigs.add('m:rifleman', { x, y: heightAt(x, z), z, yaw: Math.atan2(fx - x, fz - z), team: 0x3a5a8c, seed: R(), rate: 0.6 }); }
  ctxOut.camp = CAMP;
  // ---- the rows of houses on their lots (plan.js lays them along the streets, fronts to the pavement)
  // the owner's colour on a house is its doors' and its paint's: each row its own (the Concord blue among the rest)
  const DOORS = [0x3a5a8c, 0x2c4a32, 0x6a2a26, 0x1e1e22, 0x4a3a5a, 0x5a4a2a];
  for (const r of P.rows) {
    const [hx, hz] = ROWS[r.kind], ex = hx * S, ez = hz * S;
    const inst = rigs.add(r.kind, { x: r.x, y: r.y - 0.03, z: r.z, yaw: r.yaw, team: DOORS[r.door], seed: r.seed }); inst.hx = ex; inst.hz = ez; inst.lo = r.lo; inst.kind = r.kind;
    // (the street's point in front of it, for the setts and the shop awnings)
    const fx = Math.sin(r.yaw), fz = Math.cos(r.yaw), st = P.road[r.street], d = ez + st.pw - st.hw + st.hw;
    inst.street = { x: r.x + fx * d, z: r.z + fz * d, tx: Math.cos(r.yaw), tz: -Math.sin(r.yaw), hw: st.hw, pw: st.pw };
    rows.push(inst); hold(r.x, r.z, Math.max(ex, ez) * 0.85);
  }
  // the back kitchens behind the terrace houses (plan.js places them where the yards have room)
  for (const o of P.outshuts || []) rigs.add('outshut', { x: o.x, y: o.y - 0.03, z: o.z, yaw: o.yaw, team: 0x3a5a8c, seed: R() });
  const lit = kindsReady.then(() => {
  // the lamps on the house fronts (each halo and each stack's smoke tied to its house or works: where the Codex leaves
  // the building out, or puts it away for the kind shown on its place, they go with it, fade.js shownOf)
  for (const inst of rows) { const K2 = rigs.kinds.get(inst.key); for (const l of K2.lights) { const w = rigs.worldOf(K2, inst, l); ctx.glows.tie(ctx.glows.add(w.x, w.y, w.z, 0xffc070, 0.32, 0), inst); } }
  // chimney smoke: most hearths cold by day, here one in eight a thin grey wisp leaning off with the one wind (more in
  // the streets nearest the works, where the houses' fires bank up all day); never a white puff over every stack
  for (const inst of rows) {
    const K2 = rigs.kinds.get(inst.key), near = inst.z < -26 ? 2.2 : 1;
    for (const e of K2.emitters) if (R() < (low ? 0.04 : 0.11) * near) { const w = rigs.worldOf(K2, inst, e); smoke.tie(smoke.add(w.x, w.y, w.z, { rate: 0.9, life: 9, rise: 0.22, size: [0.05, 0.8], spread: 0.05, dark: 0.75, alpha: 0.1 }), inst); }
  }
  // (many fainter puffs overlapping: a column, not a string of discs; a big stack's kept narrow and let spread only
  // slowly, so the wind draws it out into a thin leaning ribbon rather than swelling it into a cloud over the works)
  for (const inst of works) {
    const K2 = rigs.kinds.get(inst.key);
    for (const e of K2.emitters) { const w = rigs.worldOf(K2, inst, e); const big = e.size && e.size[1] > 1; smoke.tie(smoke.add(w.x, w.y, w.z, big ? { rate: 11, life: 14, rise: 0.7, size: [0.3, 2.9], spread: 0.13, dark: 1, alpha: 0.22 } : { rate: 2, life: 6, rise: 0.4, size: [0.1, 0.9], spread: 0.1, dark: 0.6, alpha: 0.1 }), inst); }
    for (const l of K2.lights) { const w = rigs.worldOf(K2, inst, l); ctx.glows.tie(ctx.glows.add(w.x, w.y, w.z, l.color || 0xffb060, Math.min(0.7, (l.size || 0.6) * S * 0.55), l.flicker ? 3 : 0), inst); }
  }
  });
  return Object.assign(ctxOut, { rows, works, hold, streets: STREETS, lit });
}
