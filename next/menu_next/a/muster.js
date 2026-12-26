// The Codex's muster: every unit and building of data.json has a place in the vale where it lives, and the Codex takes
// the camera there, close and at eye level (the way concept C frames its units). The Concord's soldiers stand at the
// head of the camp on the ridge, its machines in the gun park, its aircraft at the airfield; the Court's people wait
// at the forest's edge and in the Bloom, its beasts on the rocks and by the water, its flyers over the Grove; the
// Syndicate's trains stand in the sidings under the north hill. Models come from cast.js (RIG_MODELS); a kind without
// one is drawn as the view3d stand-in and marked so.
import * as THREE from 'three';
import { standIn } from '../../view3d/actors.js';
import { rigSource, UNFINISHED, unitScale } from './cast.js';
import { SITE, riverX, riverW, crestX, RAIL } from './layout.js';

const TEAMS = { concord: 0x3a5a8c, court: 0x5e3a58, syndicate: 0x5a3a7a, neutral: 0x8a8070 };
const FLY = { gyro: 3.1, dropship: 3.6, dreadnought: 4.1, balloon: 3.8, glimmerwing: 3.5, swarm: 2.4, roc: 3.3, duskowl: 3.4, dragon: 0, courier: 3.7 };

export function makeMuster(ctx, rigs, data) {
  const H = ctx.heightAt, homes = {}, U = data.units, B = data.buildings;
  const bank = (z) => riverX(z) + riverW(z);
  const home = (id, x, z, yaw, where, o = {}) => { homes[id] = Object.assign({ id, x, z, yaw, where, building: !!B[id] }, o); };
  // ---- the Concord: soldiers at the head of the camp, facing the valley; machines in the gun park; aircraft by the mast
  const C = ctx.city.camp;
  // (south of where the town's road goes down the cliff: seen from the west, nothing of the road, its lamps or its
  // poles stands between them and the vale)
  ['engineer', 'rifleman', 'flamer', 'rocketeer', 'surgeon', 'sniper'].forEach((id, i) => home(id, -34.8, C.z - 5 + i * 1.7, Math.PI / 2 - 0.25, 'At the head of the camp on the ridge'));
  home('spider', -33.6, C.z + 5.4, Math.PI / 2, 'In the gun park, its springs wound');
  home('walker', -33.4, C.z + 8.2, Math.PI / 2 - 0.3, 'In the gun park, steam up');
  home('mite', -35.2, C.z + 10.6, Math.PI / 2, 'Underfoot in the gun park');
  home('ironclad', -33.2, C.z + 12.6, Math.PI / 2, 'In the gun park, guns run out');
  home('mortar', -36.4, C.z + 15.6, Math.PI / 2 + 0.2, 'In the gun park, trained on the forest');
  home('landship', -38.5, C.z + 20.5, Math.PI / 2 - 0.15, 'At the south end of the camp, too big for the park');
  const Ms = SITE.mast;
  home('gyro', Ms.x + 7, Ms.z + 3, 2.2, 'On its pad at the airfield');
  home('balloon', Ms.x - 6, Ms.z + 6, 0, 'Tethered over the airfield, watching');
  home('dreadnought', Ms.x - 4, Ms.z - 12, 2.6, 'Riding high over the airfield');
  home('dropship', Ms.x + 9, Ms.z - 6, 2.0, 'Over the airfield, waiting for its troops');
  // ---- the Syndicate: in the sidings under the north hill; its courier over the tunnel mouth
  const rx = (z) => { for (let i = 0; i < RAIL.length - 1; i++) { const [ax, az] = RAIL[i], [bx, bz] = RAIL[i + 1]; if ((z - az) * (z - bz) <= 0) return ax + (bx - ax) * (z - az) / (bz - az); } return -10; };
  ['engine', 'wagon', 'gunwagon', 'hauler', 'colossus'].forEach((id, i) => { const z = -52 - i * 6.5; home(id, rx(z) - 4.2, z, Math.PI, 'In the Syndicate’s sidings under the north hill'); });
  // (the Colossus is several storeys tall: the fan of views stood too close and cut it off at the knees; it is seen
  // from the west with the sun behind the camera, three-quarters on, the whole of it standing clear)
  { const c = homes.colossus, y = H(c.x, c.z); c.view = { p: { x: c.x - 13, y: y + 4.6, z: c.z + 6 }, t: { x: c.x, y: y + 3.4, z: c.z }, fov: 44, fx: 0.47 }; }
  home('courier', SITE.tunnel.x + 3, SITE.tunnel.z - 5, 0.6, 'Over the hill above the tunnel');    // (not over the cutting: the Co-op view looks down it)
  // ---- the Court: at the forest's edge, in the Bloom, by the water, on the rocks
  const G = SITE.grove, W = SITE.wolves, V = SITE.showV;
  // (in the Moonwell's glade, where the light comes down, facing it: under the Grove's trees, among the others at their
  // baskets, it was a dark shape in a dark wood)
  home('sprig', SITE.moonwell.x - 2.4, SITE.moonwell.z + 0.6, -1.05, 'Fetching water from the Moonwell for the Bloom', { camA: 0.45 });
  ['archer', 'sentinel', 'oracle', 'veilblade', 'stormcaller', 'thornweaver'].forEach((id, i) => { const z = -30 + i * 4.2; home(id, bank(z) + 3.2 + (i % 2) * 0.8, z, -Math.PI / 2 + 0.2, 'At the forest’s edge, among the trunks'); });
  home('wolf', 14.5, 5.5, -Math.PI / 2 - 0.3, 'Watching the valley from the bank below the rocks');      // (on the knoll itself the rocks swallow it)
  home('boar', W.x + 2.5, W.z + 4.5, -Math.PI / 2, 'Rooting at the forest’s edge');
  home('spitter', bank(10) + 1.2, 10, -Math.PI / 2, 'In the reeds by the water');
  home('behemoth', G.x + 2, G.z + 13, -Math.PI / 2 - 0.2, 'Grazing in the Grove’s clearing');
  home('swarm', V.x + 2, V.z + 3, -Math.PI / 2, 'Humming over the Bloom');
  home('roc', G.x + 4, G.z - 8, -Math.PI / 2, 'Circling over the Grove');
  home('glimmerwing', G.x - 3, G.z - 6, -Math.PI / 2 + 0.4, 'Drifting over the Grove');
  home('duskowl', G.x - 4, G.z + 7, -Math.PI / 2, 'On the wing at the forest’s edge');
  // (the Elder Dragon on the wing over the river bend, low over the water and crossing the view three-quarters on,
  // wings out and neck long: it is a flyer, and perched among the bank's stones it read as a dark lump. Seen from the
  // Concord's bank with the sun behind the camera, so it is lit whole against the shade of the Court's wood)
  home('dragon', 2.5, -41, 0.3, 'On the wing over the bend of the river', { y0: -0.7 + 3.4, clip: 'fly', view: { p: { x: -6.4, y: 2.5, z: -33.4 }, t: { x: 2.5, y: 2.6, z: -41 }, fov: 44, fx: 0.47 } });
  // ---- buildings: the Concord's along Foundry Lane north of the high street, the Court's in the glades round the
  // Grove, the Syndicate's and the old ones along the railway north
  const CB = Object.keys(B).filter((k) => B[k].faction === 'concord'), VB = Object.keys(B).filter((k) => B[k].faction === 'court'), NB = Object.keys(B).filter((k) => !['concord', 'court'].includes(B[k].faction));
  let lx = -36;
  for (const id of CB) { if (id === 'foundry') { home(id, SITE.foundry.x, SITE.foundry.z, SITE.foundry.yaw, 'The works on the ridge'); continue; } const s = B[id].size * 1.15; home(id, lx - s / 2, -7.5 - s / 2, 0, 'On Foundry Lane, behind the high street'); lx -= s + 1.2; }
  let gz = -46;
  for (const id of VB) { if (id === 'heartgrove') { home(id, G.x, G.z, G.yaw, 'At the forest’s edge, facing the valley'); continue; } if (id === 'moonwell') { home(id, SITE.moonwell.x, SITE.moonwell.z, -0.85, 'In its glade at the forest’s edge'); continue; }
    const s = B[id].size, x = bank(gz) + 6 + s / 2 + ((gz | 0) % 2 ? 2 : 0); home(id, x, gz, -Math.PI / 2, 'In a glade at the forest’s edge'); gz -= s + 2.2; }
  let nz = -34;
  for (const id of NB) { const s = B[id].size; home(id, rx(nz) - 5 - s / 2 - (s > 5 ? 3 : 0), nz, Math.PI / 2, B[id].faction === 'syndicate' ? 'Beside the Syndicate’s line, north' : 'In the old ground by the line, north'); nz -= s + 2.5; }
  // Drawn up to be looked at. The Concord's soldiers and machines on the parade face into the low sun (south-west), and
  // the Codex stands west of each, looking east past it over the cliff's edge: the subject lit three-quarters from the
  // front, the vale and the Court's wood golden behind it. The Court's people at the forest's edge face the moon (east
  // north-east) and are seen from the wood's side, the river and the town's lit windows behind them.
  // (on the parade's east side, toward the cliff's edge: the camera then stands on the parade itself, clear of the tent
  // lines behind it)
  for (const id of ['engineer', 'rifleman', 'flamer', 'rocketeer', 'surgeon', 'sniper', 'spider', 'walker', 'mite', 'ironclad', 'mortar', 'landship']) if (homes[id]) Object.assign(homes[id], { x: id === 'landship' ? -31.5 : -30.5, yaw: -0.93, camA: -0.5 });
  for (const id of ['archer', 'sentinel', 'oracle', 'veilblade', 'stormcaller', 'thornweaver', 'spitter', 'boar', 'wolf']) if (homes[id]) Object.assign(homes[id], { yaw: 2.16, camA: -0.59 });
  // anything data.json has that is not placed above: at its side's showing place
  for (const id of [...Object.keys(U), ...Object.keys(B)]) if (!homes[id]) { const d = U[id] || B[id], sp = d.faction === 'court' ? SITE.showV : SITE.showC; home(id, sp.x, sp.z, 0, 'At the showing place'); }

  // place every home: the kind loads in the background (stand-ins are quick), its instance appears when baked
  const queue = [];
  for (const h of Object.values(homes)) {
    const d = U[h.id] || B[h.id], src = rigSource(h.id, data, standIn), fly = !h.building && (FLY[h.id] != null ? FLY[h.id] : (d.tags || []).includes('air') ? 3.2 : 0);
    h.fly = fly; h.model = src.model && !UNFINISHED.has(h.id); h.unfinished = UNFINISHED.has(h.id); h.r = h.building ? d.size / 2 : (d.radius || 0.4); h.team = TEAMS[d.faction] || TEAMS.neutral;
    h.y = h.y0 != null ? h.y0 : H(h.x, h.z) + fly;
    if (h.building && ctx.trees && ctx.trees.clearAround && d.faction === 'court') ctx.trees.clearAround(h.x, h.z, d.size * 0.75 + 1.2);
    if (h.id === 'dragon' && ctx.trees && ctx.trees.clearAround) ctx.trees.clearAround(h.x, h.z, 7);
    // the foundry, the Grove, the Moonwell, the Shrine, a Lanternshroom and the Behemoth already stand in the vale (life.js): the Codex visits those rather than a second copy
    const live = ctx.life && { foundry: ctx.life.foundry, heartgrove: ctx.life.grove, moonwell: ctx.life.well, shrine: ctx.life.shrine, lanternshroom: ctx.life.shrooms && ctx.life.shrooms[0], behemoth: ctx.life.behemoth, glade: ctx.glades && ctx.glades.live.glade }[h.id];
    if (live && live.rig) { h.x = live.root.position.x; h.z = live.root.position.z; h.y = live.root.position.y; h.yaw = live.root.rotation.y;
      queue.push(h.job = () => rigs.load('m:' + h.id, src.load, { kind: src.kind, kindId: h.id, src: src.src }).then((K) => { h.inst = live.inst; h.h = K.kind.bound.height * 1.15; h.R = K.kind.bound.radius * 1.15; }).catch(() => {})); continue; }
    queue.push(h.job = () => (rigs.load('m:' + h.id, src.load, { kind: src.kind, kindId: h.id, src: src.src, scale: h.building ? 1.15 : unitScale(h.id, data), lodPx: h.building ? [700, 150] : [240, 50], lazy0: true }).then((K) => {
      // (a flyer's origin is its flying height, its ground meta.fly below: one shown on the ground is lifted by that;
      // one given its own height (y0) is in the air, where its flying clip carries the body up to the origin)
      const lift = !h.fly && h.y0 == null && K.kind.meta && K.kind.meta.fly ? K.kind.meta.fly * (K.kind.drawScale || 1) : 0;
      h.inst = rigs.add('m:' + h.id, { x: h.x, y: h.y + lift, z: h.z, yaw: h.yaw, team: h.team, ...(h.clip ? { clip: h.clip } : {}), hidden: h.id !== (shown && shown.startsWith('b:') ? shown.slice(2) : shown) }); h.own = true; if (!h.inst.hidden) rigs.need0('m:' + h.id);
      const sc = h.building ? 1.15 : unitScale(h.id, data), mt = K.kind.meta || {}; h.h = (K.kind.bound.height > 0.05 ? K.kind.bound.height : mt.height || 1) * sc; h.R = K.kind.bound.radius * sc;
    }).catch(() => {})));
  }
  // Loaded after the first picture, so the page comes up first; four at a time, in the Codex's order (its first
  // entries first), each the next as one comes: asked for all at once, seventy kinds shared the bakery's time between them, and the Engineer, the Codex's first page, came after twenty
  // seconds or more. When every kind has come, done() is told: the page readies them to draw (main.js).
  let done = null, active = 0;
  const run = (job) => { active++; Promise.resolve(job()).finally(() => { active--; pump(); }); };
  const pump = () => { while (queue.length && active < 4) run(queue.shift()); if (!queue.length && !active && done) { const d = done; done = null; d(Object.values(homes).filter((h) => h.own && h.inst).map((h) => h.inst.key)); } };
  const start = (onDone) => { done = onDone; requestAnimationFrame(pump); };

  // the Codex's view of a kind: in front of it and a little to its right, at eye level for its size, close
  // The camera stands a little to the subject's front, at eye level. Of a fan of directions round that, it takes the
  // first whose ground is near the subject's own and whose line of sight passes no other model or tree trunk, so a
  // close-up never opens inside a terrace or behind a tent.
  function blocked(cx, cy, cz, h, tx, ty, tz) {
    for (const a of rigs.list) {
      if (a === h.inst || a.hidden) continue; const K = rigs.kinds.get(a.key); if (!K) continue;
      const B = K.kind.bound, ds = K.kind.drawScale || 1, r = B.sphere.r * ds * 0.8, sy = a.y + B.sphere.y * ds;
      if (segHit(cx, cy, cz, tx, ty, tz, a.x, sy, a.z, r)) return true;
      // (nor from inside something: the line's ends are not tested above, and a camera in a terrace sees bricks)
      if (Math.hypot(cx - a.x, cz - a.z) < B.radius * ds * 1.1 + 0.3 && cy < a.y + B.height * ds + 0.3) return true;
    }
    // (trees and ferns on the line of sight are left out by forest.js in a close-up)
    // nor across a street, a pavement or a yard: where the town's rows stand, with their washing lines and walls
    const gm = ctx.groundMasks;
    if (gm && !h.building) for (let u = 0; u <= 0.85; u += 0.1) { const a = gm.at(cx + (tx - cx) * u, cz + (tz - cz) * u); if (a[0] + a[1] + a[5] > 0.25) return true; }
    return false;
  }
  function frame(id) {
    const h = homes[id]; if (!h) return null;
    if (h.view) return h.view;
    const ht = h.h || (h.building ? 2 : 0.8), r = h.R || h.r;
    // (a big machine or beast is taken with a wider lens from nearer, so less of the town comes between)
    const fov = !h.building && ht > 1.4 ? 40 : 32, zoom = Math.tan(16 * Math.PI / 180) / Math.tan(fov * Math.PI / 360);
    const d = (h.building ? 2.2 + r * 2.4 + ht * 0.8 : 1.6 + ht * 2.0 + r * 2.2) * zoom, ty = h.y + ht * (h.building ? 0.42 : 0.5);
    let best = null;
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const a = h.yaw + (h.camA != null ? h.camA : 0.5) + k * 0.42, cx = h.x + Math.sin(a) * d, cz = h.z + Math.cos(a) * d, gy = h.fly ? h.y : Math.max(H(cx, cz), H(h.x, h.z) - 0.4);
      const eye = h.fly ? h.y + ht * 0.5 + 0.2 : gy + Math.max(0.55, ht * (h.building ? 0.45 : 0.62));
      const c = { p: { x: cx, y: eye, z: cz }, t: { x: h.x, y: ty, z: h.z }, fov, fx: 0.47 };
      if (!best) best = c;
      if (!h.fly && Math.abs(H(cx, cz) - H(h.x, h.z)) > 0.7) continue;
      if (!blocked(cx, eye, cz, h, h.x, ty, h.z)) return c;
    }
    return best;
  }
  // load one kind now (a Codex entry chosen before the background got to it)
  function ensure(id) { const h = homes[id]; if (!h || h.inst) return Promise.resolve(h); const i = queue.indexOf(h.job); if (i >= 0) { queue.splice(i, 1); run(h.job); } return rigs.load('m:' + id, rigSource(id, data, standIn).load).then(() => { if (!h.inst) { const K = rigs.kinds.get('m:' + id); h.inst = rigs.add('m:' + id, { x: h.x, y: h.y, z: h.z, yaw: h.yaw, team: h.team }); h.own = true; h.h = K.kind.bound.height * 1.15; h.R = K.kind.bound.radius * 1.15; } return h; }); }
  // The muster is the Codex's: from afar (the home view, the other pages) its hundred kinds would be a hundred more
  // batches of specks, so they show only in the Codex and when the camera is close by.
  // In the Codex only the kind on show stands in its place, so it is met alone on a clear patch, not in a row of the
  // others. show(id): that kind's home shown (an id, or 'b:' and a building's), the rest hidden; show(null): none.
  let shown = null;
  // the Elder Dragon's hide is charcoal and the far bank behind it is dark wood: a bank of pale river mist hangs behind
  // it while it is on show, so its wings and neck read as a shape against it (fog-coloured, fainter as night comes)
  let veil = null; const PALE = new THREE.Color(0xd8e0dc);
  { const h = homes.dragon, v = h && h.view; if (v && ctx.scene) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const dx = v.t.x - v.p.x, dz = v.t.z - v.p.z, L = Math.hypot(dx, dz);
    veil = new THREE.Mesh(new THREE.PlaneGeometry(26, 11), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: 0xc4cfcc, transparent: true, depthWrite: false, fog: false }));
    veil.position.set(v.t.x + dx / L * 8, v.t.y + 1.2, v.t.z + dz / L * 8); veil.lookAt(v.p.x, v.t.y + 1.2, v.p.z); veil.visible = false; veil.renderOrder = 2;
    veil.onBeforeRender = () => { const L2 = ctx.look && ctx.look(); const n = L2 ? L2.night : 0; veil.material.opacity = 0.75 - n * 0.55; if (L2 && L2.fogE != null) veil.material.color.set(L2.fogE).lerp(PALE, 0.5 - n * 0.4); };
    ctx.scene.add(veil); } }
  // (a kind of the Codex's own has its finest level only while it is the one shown: rigs.js lazy0)
  function show(sel) { if (sel === shown) return; shown = sel; const k = sel && sel.startsWith('b:') ? sel.slice(2) : sel; if (veil) veil.visible = k === 'dragon';
    for (const h of Object.values(homes)) if (h.own && h.inst) { h.inst.hidden = h.id !== k; if (h.id === k) rigs.need0('m:' + h.id); else rigs.drop0('m:' + h.id); } }
  return { homes, frame, ensure, start, show };
}
// does the segment from c to t pass within r of the point p (flat: only in plan, for tree trunks)
function segHit(cx, cy, cz, tx, ty, tz, px, py, pz, r, flat) {
  const dx = tx - cx, dy = flat ? 0 : ty - cy, dz = tz - cz, L = dx * dx + dy * dy + dz * dz || 1;
  let u = ((px - cx) * dx + (flat ? 0 : (py - cy) * dy) + (pz - cz) * dz) / L; if (u < 0.04 || u > 0.92) return false;
  const qx = cx + dx * u - px, qy = flat ? 0 : cy + dy * u - py, qz = cz + dz * u - pz;
  return qx * qx + qy * qy + qz * qz < r * r;
}
