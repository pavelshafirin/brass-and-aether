// The cast: every unit and building kind the menu shows, by id, and where its model comes from. This is the one
// file to touch when the real roster arrives: point an id at its model module (it must export build(K, { team }) ->
// { root, update(t, st) } and meta, as view3d_demo's models do) and the scene uses it everywhere that kind appears.
//
// Kinds with no model yet get a STAND-IN made here: a neutral, clay-coloured figure or vehicle of the right size and
// shape class, with the owner's colour only as a small accent, so it reads as a placeholder and never as finished
// art. Stand-ins share the models' interface (build -> { root, update(t, st) }) and answer st.anim with 'idle',
// 'walk' (st.dist), 'drill', 'dig', 'tend' and 'fly'.
import * as K from '../../view3d_demo/kit.js';
import { getBakery } from '../../view3d/bakery.js';
import { drawScale } from '../../view3d/drawscale.js';
const bakery = () => getBakery();
const THREE = K.THREE, M = K.M, TAU = Math.PI * 2;

export const MODELS = {
  walker: () => import('../../view3d_demo/models/walker.js'),
  wolf: () => import('../../view3d_demo/models/wolf.js'),
  foundry: () => import('../../view3d_demo/models/foundry.js'),
  heartgrove: () => import('../../view3d_demo/models/heartgrove.js'),
  // no models yet: these use the stand-ins below
  rifleman: null, engineer: null, sprig: null, dropship: null, engine: null, wagon: null, gunwagon: null,
};
// The new kit's models (view3d/MODELS.md), baked and instanced by rigs.js: the Codex's units and buildings where they
// live, the drilling squads, the pack. A kind listed here uses its model; any other kind of data.json is drawn as the
// view3d stand-in (a team-coloured capsule or block of the kind's own size), marked as such in the Codex. Point a new
// model at its id here and it appears everywhere that kind does.
// A kind's model is found by file name, as the engine finds it (view3d/actors.js): view3d/models/<id>.js, if it
// exists, is the kind's model. findModels() looks once at boot; RIG_MODELS only names exceptions.
export const RIG_MODELS = {};
// (the files of RIG_MODELS, for rigs.js's cache of their bakes)
const RIG_SRC = {};
const FOUND = new Set();
export const hasRig = (id) => FOUND.has(id) || !!RIG_MODELS[id];
export async function findModels(ids) {
  await Promise.all(ids.filter((id) => /^[a-z0-9_]+$/i.test(id) && id !== 'standin' && !RIG_MODELS[id]).map((id) =>
    fetch(new URL('../../view3d/models/' + id + '.js', import.meta.url)).then((r) => r.ok ? r.text() : '').then((t) => { if (/export\s+const\s+meta\b/.test(t)) FOUND.add(id); }).catch(() => {})));
  return [...FOUND];
}
// kinds whose model is not yet the finished unit: the Codex marks them
export const UNFINISHED = new Set();
export function rigSource(id, data, standIn) {
  const isB = !!(data.buildings && data.buildings[id]), d = (isB ? data.buildings : data.units)[id];
  const f = RIG_MODELS[id] || (FOUND.has(id) ? () => import(new URL('../../view3d/models/' + id + '.js', import.meta.url).href) : null);
  const stand = () => standIn(id, d, isB);
  // kind(): the ready kind from view3d's bakery (its baked file, this browser's cache, or its bake workers), so the
  // page never bakes a game kind itself; kept for the kit's own models and stand-ins (RIG_MODELS are the menu's own)
  const kind = RIG_MODELS[id] ? null : () => (FOUND.has(id) ? bakery().model(id) : bakery().stand(id, d, isB));
  return { model: !!f, load: f ? () => f().catch((e) => { console.warn('cast: ' + id + ' failed, stand-in', e); return stand(); }) : () => Promise.resolve(stand()), building: isB, kind, src: RIG_SRC[id] };
}
// The size a unit kind is drawn at in the vale. The game draws its people at 1.5 and its machines and beasts at their
// own scales (view3d/drawscale.js); the vale's houses are built for people drawn at 1.15, so every unit keeps the
// game's proportions to the others with people at 1.15. (Buildings: 1.15, the town's scale.)
export const unitScale = (id, data) => data && data.units && data.units[id] ? drawScale(id, data.units) * 1.15 / 1.5 : 1.15;
export const TEAM = { concord: K.PAL.concord, court: K.PAL.red, syndicate: 0x6a3a8a };

const cache = {};
export async function load(id) {
  if (cache[id]) return cache[id];
  const f = MODELS[id];
  let mod = null;
  if (f) { try { mod = await f(); } catch (e) { console.warn('cast: no model for ' + id + ', using a stand-in', e); } }
  return (cache[id] = mod || { meta: { id, standin: true, ...STAND_META(id) }, build: (Kk, o) => standIn(id, o.team, o) });
}
// one instance: { root, update(t, st), meta }
export async function make(id, team, o = {}) {
  const mod = await load(id), inst = mod.build(K, { team, ...o });
  inst.meta = mod.meta; inst.id = id;
  return inst;
}

// ---------------------------------------------------------------- stand-ins
// sizes follow data.json's radius and view3d/DESIGN.md's height classes
const STAND_META = (id) => ({ rifleman: { stride: 0.62, speed: 1.1, h: 0.7 }, engineer: { stride: 0.58, speed: 1, h: 0.68 }, sprig: { stride: 0.4, speed: 0.8, h: 0.46 },
  dropship: { speed: 2 }, engine: {}, wagon: {}, gunwagon: {} }[id] || { stride: 0.6, speed: 1, h: 0.7 });
const CLAY = () => M.paint(0xb3aa98, { rough: 0.85, metal: 0 });
const CLAY_D = () => M.paint(0x7d766a, { rough: 0.85, metal: 0 });

export function standIn(id, team, o = {}) {
  if (id === 'dropship') return dirigible(team);
  if (id === 'engine' || id === 'wagon' || id === 'gunwagon') return railcar(id);
  if (id === 'sprig') return figure({ team, h: 0.46, kind: 'sprig' });
  if (id === 'engineer') return figure({ team, h: 0.68, kind: 'engineer' });
  if (id === 'rifleman') return figure({ team, h: 0.7, kind: 'rifleman' });
  if (o.tags && o.tags.includes('infantry')) return figure({ team, h: 0.7, kind: 'generic' });
  return block(team, o.radius || 0.6, o.tags || []);
}
// A STAND-IN for any other kind with no model: a clay block of the unit's footprint (data.json's radius) and height
// class, with an owner's-colour band; an aircraft hangs at its flying height over a shadow. It says only "something
// this big stands here".
function block(team, r, tags) {
  const root = new THREE.Group(), air = tags.includes('air'), heavy = tags.includes('heavy'), beast = tags.includes('beast') || tags.includes('fey');
  const h = heavy ? r * 1.4 : r * 1.2, body = new THREE.Group(); body.position.y = air ? 1.8 : 0; root.add(body);
  if (beast) {            // a body, a head held forward and low, four stumps of legs, a collar in the owner's colour
    K.mesh(K.ball(r, 18, 12), CLAY(), { pos: [0, r * 1.05, 0], scale: [0.85, 0.75, 1.25], parent: body });
    K.mesh(K.ball(r * 0.48, 14, 10), CLAY(), { pos: [0, r * 1.05, r * 1.35], scale: [0.9, 0.85, 1.15], parent: body });
    K.mesh(new THREE.TorusGeometry(r * 0.5, r * 0.07, 6, 20), M.paint(team, { rough: 0.6 }), { pos: [0, r * 1.05, r * 1.0], parent: body });
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) K.mesh(K.cyl(r * 0.16, r * 0.13, r * 0.7, 8), CLAY_D(), { pos: [sx * r * 0.45, r * 0.35, sz * r * 0.65], parent: body });
  } else {
    K.mesh(K.box(r * 1.6, h, r * 2, r * 0.18), CLAY(), { pos: [0, h / 2, 0], parent: body });
    K.mesh(K.box(r * 1.64, h * 0.12, r * 2.04, 0.01), M.paint(team, { rough: 0.6 }), { pos: [0, h * 0.62, 0], parent: body });
    K.mesh(K.box(r * 0.5, r * 0.4, r * 0.4, 0.04), CLAY_D(), { pos: [0, h * 0.8, r * 1.05], parent: body });
  }
  root.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return { root, update(t) { body.position.y = (air ? 1.8 + Math.sin(t * 1.2) * 0.08 : 0); } };
}

// A STAND-IN figure: legs and arms in two jointed parts each, a torso, a head with a hat that says what it is
// (a shako for a rifleman, a cap and goggles for an engineer, a crown of leaves for a sprig), and its tool. The
// parts are rigid, bound to a small skeleton and drawn as one skinned mesh in clay colours, so a whole squad costs a
// draw call a man.
const figMats = {};
function figure({ team, h, kind }) {
  const root = new THREE.Group(), s = h / 0.7, sprig = kind === 'sprig';
  const C = { clay: 0xb3aa98, dark: 0x6e675c, skin: sprig ? 0x5f7f44 : 0xb3aa98, acc: team, wood: 0x5a3e28, iron: 0x2b2d32, brass: 0xb8923e, leaf: 0x5a9a4a, eye: 0xc8ffd8 };
  const bones = [], parts = [];
  const bone = (parent, x, y, z) => { const b = new THREE.Bone(); b.position.set(x, y, z); if (parent) parent.add(b); bones.push(b); return b; };
  const part = (b, geo, col, o = {}) => { const m = new THREE.Mesh(geo); if (o.pos) m.position.set(...o.pos); if (o.rot) m.rotation.set(...o.rot); if (o.scale) typeof o.scale === 'number' ? m.scale.setScalar(o.scale) : m.scale.set(...o.scale); b.add(m); parts.push([m, col, !!o.glow]); return m; };
  const body = bone(null, 0, 0, 0); body.scale.setScalar(s);
  const seg = (len, r0, r1) => { const g = new THREE.CapsuleGeometry((r0 + r1) / 2, len, 3, 7); g.translate(0, -len / 2, 0); return g; };
  const limb = (x, y, len, r, col) => { const a = bone(body, x, y, 0); part(a, seg(len, r, r * 0.85), col); const b = bone(a, 0, -len, 0); part(b, seg(len, r * 0.85, r * 0.7), col); a.userData.lower = b; return a; };
  const hip = 0.36, legL = limb(-0.055, hip, 0.17, 0.042, sprig ? C.skin : C.dark), legR = limb(0.055, hip, 0.17, 0.042, sprig ? C.skin : C.dark);
  part(body, K.lathe([[0.001, 0], [0.085, 0.02], [0.09, 0.1], [0.105, 0.19], [0.095, 0.23], [0.05, 0.26], [0.001, 0.265]], 12), sprig ? C.skin : C.clay, { pos: [0, hip - 0.02, 0], scale: [1, 1, 0.72] });
  part(body, new THREE.CylinderGeometry(0.092, 0.092, 0.03, 12), C.acc, { pos: [0, hip + 0.06, 0], scale: [1, 1, 0.74] });      // the owner's colour: a sash at the waist
  const head = bone(body, 0, hip + 0.3, 0);
  part(head, new THREE.SphereGeometry(0.06, 12, 9), C.skin, { scale: [0.95, 1.08, 1] });
  if (kind === 'rifleman') { part(head, new THREE.CylinderGeometry(0.05, 0.058, 0.09, 10), C.dark, { pos: [0, 0.075, 0] }); part(head, new THREE.BoxGeometry(0.07, 0.008, 0.04), C.dark, { pos: [0, 0.035, 0.05] }); part(head, new THREE.SphereGeometry(0.014, 6, 4), C.acc, { pos: [0, 0.125, 0.02] }); }
  if (kind === 'engineer') { part(head, new THREE.CylinderGeometry(0.064, 0.066, 0.03, 10), C.dark, { pos: [0, 0.045, 0] }); part(head, new THREE.BoxGeometry(0.07, 0.008, 0.06), C.dark, { pos: [0, 0.035, 0.06] });
    for (const sx of [-0.024, 0.024]) part(head, new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), C.brass, { pos: [sx, 0.04, 0.055], rot: [Math.PI / 2, 0, 0] }); }
  if (sprig) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; part(head, new THREE.ConeGeometry(0.025, 0.09, 4), C.leaf, { pos: [Math.cos(a) * 0.04, 0.06, Math.sin(a) * 0.04], rot: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }); }
    for (const sx of [-0.022, 0.022]) part(head, new THREE.SphereGeometry(0.011, 6, 4), C.eye, { pos: [sx, 0.005, 0.052], glow: true }); }
  const armL = limb(-0.12, hip + 0.22, 0.13, 0.03, sprig ? C.skin : C.clay), armR = limb(0.12, hip + 0.22, 0.13, 0.03, sprig ? C.skin : C.clay);
  let tool = null;
  if (kind === 'rifleman' || kind === 'engineer') { tool = bone(armR.userData.lower, 0, -0.13, 0);
    if (kind === 'rifleman') { part(tool, new THREE.BoxGeometry(0.018, 0.026, 0.42), C.wood, { pos: [0, 0, 0.1] }); part(tool, new THREE.CylinderGeometry(0.006, 0.006, 0.22, 5), C.iron, { pos: [0, 0.012, 0.33], rot: [Math.PI / 2, 0, 0] }); }
    else { part(tool, new THREE.CylinderGeometry(0.008, 0.008, 0.36, 5), C.wood, { pos: [0, 0, 0.12], rot: [Math.PI / 2, 0, 0] }); part(tool, new THREE.BoxGeometry(0.012, 0.16, 0.022), C.iron, { pos: [0, 0, 0.29] }); } }
  // bake: every part into the root's frame with its bone's index and its colour, one geometry per material
  body.updateMatrixWorld(true);
  const groups = [[], []], col = new THREE.Color();
  for (const [m, c, glow] of parts) {
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry; g.applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count, bi = bones.indexOf(m.parent), cc = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    col.set(c); for (let i = 0; i < n; i++) { cc.set([col.r, col.g, col.b], i * 3); si[i * 4] = bi; sw[i * 4] = 1; }
    g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    groups[glow ? 1 : 0].push(g); m.parent.remove(m);
  }
  const skeleton = new THREE.Skeleton(bones);
  const mk = (gs, key, mat) => { if (!gs.length) return; const sm = new THREE.SkinnedMesh(K.BGU.mergeGeometries(gs), figMats[key] || (figMats[key] = mat)); sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false; return sm; };
  const main = mk(groups[0], 'clay', new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }));
  main.add(body); main.bind(skeleton); root.add(main);
  const eyes = mk(groups[1], 'eye', new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x111111, emissive: K.PAL.fey, emissiveIntensity: 2.5 }));
  if (eyes) { eyes.bind(skeleton); root.add(eyes); }
  const ph = Math.random() * 10, stride = STAND_META(kind).stride || 0.6;
  function update(t, st = {}) {
    const a = st.anim || 'idle';
    let lh = 0, rh = 0, lk = 0, rk = 0, la = 0.08, ra = 0.08, le = -0.15, re = -0.15, bob = 0, lean = 0, hd = 0, laz = 0.12, raz = -0.12;
    if (a === 'walk') { const p = (st.dist || 0) / stride * TAU; lh = Math.sin(p) * 0.45; rh = -lh; lk = Math.max(0, -Math.cos(p)) * 0.7; rk = Math.max(0, Math.cos(p)) * 0.7; la = -lh * 0.7; ra = lh * 0.7; bob = Math.abs(Math.cos(p)) * 0.012; lean = 0.05;
      if (kind === 'rifleman') { ra = -0.6; re = -1.3; raz = -0.3; } }
    else if (a === 'drill') { const k = K.smooth(Math.sin(t * 0.9 + (st.phase || 0)) * 0.6 + 0.5); ra = -0.4 - k * 0.9; re = -1.4 + k * 0.4; la = -0.2 - k * 0.9; le = -1.2; laz = 0.35; raz = -0.25; }
    else if (a === 'dig') { const c = ((t + (st.phase || 0)) % 1.7) / 1.7, up = c < 0.6 ? K.smooth(c / 0.6) : 1 - K.smooth((c - 0.6) / 0.15); ra = -0.3 - up * 2.4; la = -0.3 - up * 2.3; re = -0.3; le = -0.3; laz = 0.3; raz = -0.3; lean = 0.35 - up * 0.35; lk = rk = 0.25; lh = rh = -0.2; hd = 0.2; }
    else if (a === 'tend') { const k = Math.sin(t * 1.4 + (st.phase || 0)) * 0.5 + 0.5; lh = rh = -0.9; lk = rk = 1.6; lean = 0.5; ra = -0.9 - k * 0.4; la = -0.7 - (1 - k) * 0.4; re = le = -0.5; hd = 0.35; }
    else { const b = Math.sin(t * 1.3 + ph); bob = b * 0.003; la = 0.06 + b * 0.02; ra = 0.06 - b * 0.02; hd = Math.sin(t * 0.37 + ph) * 0.05;
      if (kind === 'rifleman') { ra = -0.1; re = -0.6; } }
    legL.rotation.x = -lh; legR.rotation.x = -rh; legL.userData.lower.rotation.x = lk; legR.userData.lower.rotation.x = rk;
    armL.rotation.set(la, 0, laz); armR.rotation.set(ra, 0, raz); armL.userData.lower.rotation.x = le; armR.userData.lower.rotation.x = re;
    body.position.y = a === 'tend' ? -0.1 * s : bob * s; body.rotation.x = lean; head.rotation.x = hd; head.rotation.y = a === 'idle' ? Math.sin(t * 0.21 + ph) * 0.25 : 0;
    if (tool && kind === 'rifleman') tool.rotation.x = a === 'drill' ? -1.2 : a === 'walk' ? -1.5 : -1.45;
    if (tool && kind === 'engineer') tool.rotation.x = a === 'dig' ? 0.3 : -1.2;
  }
  return { root, update };
}

// A STAND-IN transport dirigible: an envelope of doped canvas on a framework (its gores show as seams), four tail
// fins with rudders, a gondola slung beneath with lit windows, two engine cars with turning propellers.
function dirigible(team) {
  const root = new THREE.Group(), L = 7.2, R0 = 1.05;
  const prof = []; for (let i = 0; i <= 24; i++) { const t = i / 24, r = R0 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.62); prof.push([Math.max(r, 0.001), (t - 0.5) * L]); }
  const env = K.mesh(K.lathe(prof, 32), M.cloth(0xc4bca6, { rough: 0.8 }), { rot: [Math.PI / 2, 0, 0], parent: root });
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, pts = prof.map(([r, y]) => [Math.cos(a) * (r + 0.006), y, Math.sin(a) * (r + 0.006)]);
    const g = K.tube(pts.filter((_, k) => k % 2 === 0), 0.012, { radial: 3 }); K.mesh(g, M.cloth(0x8a8270), { rot: [Math.PI / 2, 0, 0], parent: root, shadow: false }); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + Math.PI / 4, f = new THREE.Group(); f.rotation.z = a; f.position.z = -L * 0.38; root.add(f);
    K.mesh(K.box(0.04, 0.8, 1.3, 0.01), M.cloth(0xa89e86), { pos: [0, 0.7, 0], parent: f }); K.mesh(K.box(0.03, 0.7, 0.3, 0.01), M.paint(team, { rough: 0.6 }), { pos: [0, 0.68, -0.78], parent: f }); }
  const gon = new THREE.Group(); gon.position.set(0, -R0 - 0.28, 0.4); root.add(gon);
  K.mesh(K.box(0.5, 0.36, 2.0, 0.08), M.wood({ color: 0x6a4a30 }), { parent: gon });
  for (let i = 0; i < 5; i++) for (const sx of [-1, 1]) K.mesh(K.box(0.02, 0.12, 0.2, 0), M.glow(K.PAL.lamp, 1.2), { pos: [sx * 0.255, 0.04, -0.7 + i * 0.35], parent: gon });
  for (const sx of [-0.18, 0.18]) for (const sz of [-0.8, 0.8]) K.mesh(K.cyl(0.006, 0.006, 0.4, 4), M.darkIron(), { pos: [sx, 0.35, sz], parent: gon });
  const props = [];
  for (const sx of [-1, 1]) { const e = new THREE.Group(); e.position.set(sx * 1.05, -0.75, -0.6); root.add(e);
    K.mesh(K.lathe([[0.001, -0.35], [0.13, -0.25], [0.14, 0.15], [0.08, 0.35], [0.001, 0.38]], 12), M.brass(), { rot: [Math.PI / 2, 0, 0], parent: e });
    K.mesh(K.box(0.04, 0.04, 0.9, 0), M.darkIron(), { pos: [-sx * 0.4, 0.25, 0], rot: [0, 0, sx * 0.6], parent: e });
    const p = new THREE.Group(); p.position.z = -0.42; e.add(p); props.push(p);
    for (let k = 0; k < 4; k++) K.mesh(K.box(0.06, 0.55, 0.015, 0.005), M.wood({ color: 0x5a3e28 }), { pos: [0, 0, 0], rot: [0, 0, k / 4 * Math.PI], parent: p }); }
  // bake everything but the propellers
  const stat = new THREE.Group(); [...root.children].forEach((c) => { if (c.children.some((q) => props.includes(q))) return; stat.add(c); });
  const baked = K.merge(stat); root.add(baked);
  root.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return { root, update(t, st = {}) { for (const p of props) p.rotation.z = t * (st.anim === 'fly' ? 22 : 3); } };
}

// A STAND-IN for the Nightrail Syndicate's armoured train: an engine with a plated boiler, a cab, six driving wheels
// on coupling rods and a headlamp; an aether tank wagon with a glowing gauge glass; a gun wagon with a turret. Dull
// iron and tarpaulin, the Syndicate's violet only in thin stripes. st.dist turns the wheels.
function railcar(kind) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const plate = M.plate({ color: 0x3e3c42 }), dark = M.darkIron(), stripe = M.paint(0x6a3a8a, { rough: 0.6 }), wheels = [];
  const L = kind === 'engine' ? 3.6 : 3.2, W = 1.15;
  K.mesh(K.box(W * 0.95, 0.16, L, 0.02), dark, { pos: [0, 0.42, 0], parent: body });
  const nW = kind === 'engine' ? 3 : 2;
  for (let i = 0; i < nW; i++) for (const sx of [-1, 1]) { const w = K.mesh(K.cyl(kind === 'engine' ? 0.3 : 0.22, kind === 'engine' ? 0.3 : 0.22, 0.06, 18), dark, { pos: [sx * 0.33, kind === 'engine' ? 0.3 : 0.22, (i - (nW - 1) / 2) * (kind === 'engine' ? 0.72 : 1.9)], rot: [0, 0, Math.PI / 2], parent: body }); wheels.push(w);
    K.mesh(K.box(0.02, 0.5, 0.04, 0), M.steel(), { pos: [0, 0, 0.15], parent: w }); }
  let lamp = null, chimney = null;
  if (kind === 'engine') {
    K.mesh(K.cyl(0.44, 0.44, 2.3, 20), plate, { pos: [0, 1.0, 0.45], rot: [Math.PI / 2, 0, 0], parent: body });
    for (let i = 0; i < 4; i++) K.mesh(K.cyl(0.455, 0.455, 0.05, 20), dark, { pos: [0, 1.0, -0.5 + i * 0.6], rot: [Math.PI / 2, 0, 0], parent: body });
    K.mesh(K.cyl(0.46, 0.46, 0.4, 20), dark, { pos: [0, 1.0, 1.65], rot: [Math.PI / 2, 0, 0], parent: body });
    K.mesh(K.cyl(0.12, 0.15, 0.45, 12), dark, { pos: [0, 1.62, 1.5], parent: body }); chimney = new THREE.Vector3(0, 1.9, 1.5);
    K.mesh(K.lathe([[0.15, 0], [0.16, 0.1], [0.1, 0.22], [0.001, 0.24]], 12), M.brass(), { pos: [0, 1.4, 0.6], parent: body });
    K.mesh(K.box(1.15, 1.1, 1.0, 0.03), plate, { pos: [0, 1.15, -1.25], parent: body }); K.mesh(K.box(1.25, 0.06, 1.15, 0.02), dark, { pos: [0, 1.73, -1.25], parent: body });
    for (const sx of [-1, 1]) K.mesh(K.box(0.02, 0.28, 0.36, 0), M.glow(0xffa040, 1.5), { pos: [sx * 0.58, 1.3, -1.2], parent: body });
    K.mesh(K.box(1.0, 0.06, 2.3, 0), stripe, { pos: [0, 0.6, 0.4], parent: body });
    lamp = K.mesh(K.cyl(0.1, 0.12, 0.12, 12), M.glow(0xfff0c0, 6), { pos: [0, 1.0, 1.88], rot: [Math.PI / 2, 0, 0], parent: body });
    for (const sx of [-1, 1]) K.mesh(K.box(0.04, 0.04, 1.3, 0), M.steel(), { pos: [sx * 0.42, 0.3, 0], parent: body });
  } else if (kind === 'wagon') {
    K.mesh(K.cyl(0.5, 0.5, 2.7, 20), plate, { pos: [0, 1.05, 0], rot: [Math.PI / 2, 0, 0], parent: body });
    for (const z of [-1.35, 1.35]) K.mesh(K.ball(0.5, 16, 8), plate, { pos: [0, 1.05, z], scale: [1, 1, 0.3], parent: body });
    for (let i = 0; i < 3; i++) K.mesh(K.cyl(0.515, 0.515, 0.06, 20), dark, { pos: [0, 1.05, -0.9 + i * 0.9], rot: [Math.PI / 2, 0, 0], parent: body });
    K.mesh(K.box(0.02, 0.5, 0.08, 0), M.glow(0x5fe0ff, 2.5), { pos: [0.5, 1.05, 0.45], parent: body });
    K.mesh(K.cyl(0.14, 0.14, 0.2, 10), dark, { pos: [0, 1.6, 0], parent: body });
  } else {
    K.mesh(K.box(1.15, 0.85, 3.0, 0.03), plate, { pos: [0, 0.95, 0], parent: body });
    K.mesh(K.box(1.17, 0.07, 3.02, 0.01), stripe, { pos: [0, 0.75, 0], parent: body });
    for (let i = 0; i < 4; i++) K.mesh(K.box(1.18, 0.1, 0.04, 0), M.glow(0xff9040, 0.6), { pos: [0, 1.15, -1.1 + i * 0.75], parent: body });
    const tur = new THREE.Group(); tur.position.set(0, 1.4, 0.4); body.add(tur);
    K.mesh(K.cyl(0.42, 0.48, 0.38, 16), plate, { parent: tur }); K.mesh(K.cyl(0.07, 0.09, 1.2, 10), dark, { pos: [0, 0.05, 0.75], rot: [Math.PI / 2, 0, 0], parent: tur });
  }
  root.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
  return { root, chimney, lamp, len: L, update(t, st = {}) { for (const w of wheels) w.rotation.x = -(st.dist || 0) / 0.3; } };
}
