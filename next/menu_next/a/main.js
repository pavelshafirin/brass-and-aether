// The menu: boots the scene (stage, land, town, railways, valley, the Court's edge, life), then runs the camera
// between the pages' places and the interface beside them (ui.js). Everything that moves is a function of one clock,
// so the tour film (tools/film.js) can draw any moment exactly.
import * as K from '../../view3d_demo/kit.js';
import { makeStage, lookFor, patchTree, patchFog, setHour, getHour, FOG_U } from './stage.js';
import { bakeTex } from './bake.js';
import { makeLand } from './land.js';
import { makeSmoke, makeGlows, makeLamps, makeTrail, makeBirds, makeRiverLights } from './fx.js';
import { makeTown } from './town.js';
import { makeRail, inclineS } from './rail.js';
import { makeValley } from './valley.js';
import { makeCourt } from './court.js';
import { makeGlades } from './glades.js';
import { makeLife } from './life.js';
import { makeCams } from './cams.js';
import { makeFlags } from './flags.js';
import { findModels, hasRig, UNFINISHED } from './cast.js';
import { makeUI } from './ui.js';
import { makeRigs } from './rigs.js';
import { makeCity, cityKinds, cityOwnKinds } from './city.js';
import { rigSource } from './cast.js';
import { standIn } from '../../view3d/actors.js';
import { makeForest } from './forest.js';
import { makeMuster } from './muster.js';
import { makeWatchers, giantSpots, woodKinds, woodOwnKinds } from './watchers.js';
import { gpuMemory } from '../../view3d/gpumem.js';
import { mergeStatic } from './merge.js';
import { paintGround } from './ground.js';
import { makeFurnish } from './furnish.js';
import { makeYards, yardPools } from './yards.js';
import { SITE, PLATEAU, riverX, riverW, WATER_Y, COURT_GLADES, GLADE_SHROOMS, nearCourtLens } from './layout.js';
const THREE = K.THREE, qs = new URLSearchParams(location.search);
window.ERR = null;
addEventListener('error', (e) => { window.ERR = String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno; });
addEventListener('unhandledrejection', (e) => { window.ERR = String(e.reason && e.reason.stack || e.reason); });

// boot stages: each logged with its time, and shown on the title screen as a line filling under the title; after each
// one the page gets a frame to paint it (a few milliseconds), so the title over its still is never a frozen screen
const T0 = performance.now(), STAGES = ['land', 'forest', 'town', 'models', 'city', 'ground', 'rail', 'furnish', 'valley', 'court', 'life', 'watchers', 'fx', 'wood', 'shaders'];
// (window.BOOT keeps each stage's time from the page's start, and window.GAPS every gap between animation frames over
// 50 ms: what the start-up costs the page's thread, measured from outside by the picture tools)
window.BOOT = []; window.GAPS = []; window.SLOW = []; window.KINDT = [];
{ let lf = performance.now(); const watch = (t) => { if (t - lf > 50) window.GAPS.push([Math.round(lf), Math.round(t - lf)]); lf = t; requestAnimationFrame(watch); }; requestAnimationFrame(watch); }
const tick = (n) => { console.log('boot ' + n + ' ' + Math.round(performance.now() - T0) + ' ms'); window.BOOT.push([n, Math.round(performance.now())]);
  const i = STAGES.indexOf(n.split(' ')[0]), bar = document.querySelector('.loading i.bar'); if (bar && i >= 0) bar.style.width = Math.round(260 * (i + 1) / STAGES.length) + 'px';
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
// (the detail: ?q= in the address, else the Settings page's choice, kept in the menu's own state)
const Q0 = qs.get('q') || (() => { try { return JSON.parse(localStorage.getItem('ba_menu_next') || '{}').q; } catch (e) { return null; } })();
const Q = ['low', 'medium'].includes(Q0) ? Q0 : 'high';
const [DATA, MAPS] = await Promise.all([fetch('../../data.json').then((r) => r.json()), fetch('maps.json').then((r) => r.json())]);
await document.fonts.ready; tick('data');

// Without WebGL2 the menu is the same, over a still picture of each place (stills/<page>-<side>.jpg)
const gl2 = (() => { if (qs.get('nogl')) return false; try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
if (!gl2) {
  document.body.classList.add('still'); document.getElementById('scene').remove();
  const bg = document.createElement('div'); bg.className = 'stillbg'; document.body.prepend(bg);
  const show = (p, side) => { const f = ['skirmish', 'online', 'codex'].includes(p) ? `${p}-${side}` : p; bg.style.backgroundImage = `url(stills/${f}.jpg)`; };
  let ui;
  ui = makeUI({ data: DATA, maps: MAPS, quality: 'still', go: (p) => show(p, ui ? ui.S.side : 'concord'), preview() {}, setSide: (s) => show(ui.page, s), setMotion() {}, codex: () => ({}), train() {} });
  show("home"); window.UI = ui; let last = performance.now();
  const loop = () => { const n = performance.now(); ui.update((n - last) / 1000, null, () => null, () => true); last = n; requestAnimationFrame(loop); }; loop();
  window.READY = true; document.body.classList.add("ready");
  await new Promise(() => {});      // (the rest of this module is the 3D scene: it never runs, and the page is complete)
}

const stage = makeStage(document.getElementById('scene'), { q: Q, w: innerWidth, h: innerHeight, keep: !!qs.get('keep') });
// the kit's kinds the town and the wood need, asked for first: their cached bakes load while the land is built
const rigs = makeRigs(stage, { lean: Q !== 'high', auto0: Q !== 'low', patch: patchFog, night: () => stage.look ? stage.look.night : 0.6 });
// (the menu's own kinds, the town's and the wood's, need nothing from the game's files: asked for before those are
// looked for, so their kept bakes are read while the page does the rest)
const own = Promise.all([cityOwnKinds(rigs), woodOwnKinds(rigs)]); own.catch(() => {}); tick('stage');
window.MODELS_FOUND = await findModels(Object.keys(DATA.units).concat(Object.keys(DATA.buildings))); tick('found');
const early = Promise.all([cityKinds({ data: DATA }, rigs), woodKinds(rigs, DATA)]); early.catch(() => {});
// The game's kinds the vale shows (the wood's watchers, the glades' warriors, the Court's buildings, the walkers and the
// train: life.js, glades.js, watchers.js) asked of the bakery now, not when those parts are built: each brings its
// detail layers, and every arrival after the first picture re-sent the rigs' detail arrays to the card, a stall of up
// to a second and a half. Asked first, they are in before the first frame (waited for below, a little).
const VALE_KINDS = ['archer', 'wolf', 'sentinel', 'oracle', 'sprig', 'moonwell', 'heartgrove', 'shrine', 'lanternshroom', 'glade', 'behemoth', 'hauler', 'engineer', 'surgeon', 'engine', 'gunwagon', 'duskowl'];
const valeEarly = Promise.all(VALE_KINDS.map((id) => { const s = rigSource(id, DATA, standIn); return s.kind ? s.kind().catch(() => null) : null; }));
const land = makeLand(stage, { q: Q, trees: false, noStreets: qs.get('nostreets') !== null }); await tick('land');
const lamps = makeLamps(), glows = makeGlows(), smoke = makeSmoke(), trainSmoke = makeTrail();
const ctx = { q: Q, renderer: stage.renderer, scene: stage.scene, heightAt: land.heightAt, PATHS: land.PATHS, mask: land.mask, trees: land.trees, lamps, glows, smoke, low: Q === 'low', inclineS, patch: patchTree, trainSmoke };
// (?nogiants, ?nostreets: leave the elders or the street plan out, to find what is slow or hangs at boot)
const GIANTS = qs.get('nogiants') !== null ? [] : giantSpots(); window.GIANTS = GIANTS; window.STREETS = land.PATHS.streets; const H0 = land.heightAt;
// the warm lamps low over the ground, for the pools of light they throw (furnish.js)
ctx.lampSpots = []; { const add0 = glows.add.bind(glows); glows.add = (x, y, z, c, sz, k = 0) => { if (!k && (new THREE.Color(c).r > 0.8)) ctx.lampSpots.push([x, y, z]); return add0(x, y, z, c, sz, k); }; }
// (the wood's plan now: where its trees stand is all the rest needs; its shapes are made ready in workers while the
// town goes up, and put up a set at a time between frames: forest.dress)
const forest = makeForest(ctx, stage, { extra: land.trees.place, giants: GIANTS, clear: (x, z, r) => GIANTS.some((g) => Math.hypot(x - g.x, z - g.z) < 4.5 + r) }); ctx.trees = forest;
const dressed = forest.dress(); dressed.catch((e) => { window.ERR = 'forest: ' + e; }); await tick('forest');
// the wood's canopy for the light through the leaves (stage.js, menuDapple): R how closed the crowns are overhead, from
// where the trees of the Court's bank stand and how big they are; G the ground's height. Half a tile a texel.
{ const X0c = -20, Z0c = -160, Wc = 260, Hc = 560, RS = 2, cov = new Float32Array(Wc * Hc), d = new Uint8Array(Wc * Hc * 4);
  for (const t of forest.trees) { if (t.x < riverX(t.z) + riverW(t.z) - 1 || t.kind === 'bare' || t.kind === 'elder_ghost') continue;
    const r = t.elder ? 6.5 * t.s : (t.kind === 'spruce' || t.kind === 'pine' ? 0.9 : 1.35) * t.s, ci = (t.x - X0c) * RS, cj = (t.z - Z0c) * RS, rr = r * RS;
    for (let j = Math.max(0, Math.floor(cj - rr)); j <= Math.min(Hc - 1, Math.ceil(cj + rr)); j++) for (let i = Math.max(0, Math.floor(ci - rr)); i <= Math.min(Wc - 1, Math.ceil(ci + rr)); i++) {
      const q = Math.hypot(i - ci, j - cj) / rr; if (q < 1) cov[j * Wc + i] += (t.elder ? 0.75 : 0.85) * Math.min(1, (1 - q) * 2.5); } }
  for (let j = 0; j < Hc; j++) for (let i = 0; i < Wc; i++) { const o = j * Wc + i, x = X0c + i / RS, z = Z0c + j / RS; d[o * 4] = Math.min(255, cov[o] * 255); d[o * 4 + 1] = K.clamp((H0(x, z) + 4) / 40, 0, 1) * 255; d[o * 4 + 3] = 255; }
  const ct = new THREE.DataTexture(d, Wc, Hc, THREE.RGBAFormat); ct.magFilter = THREE.LinearFilter; ct.minFilter = THREE.LinearFilter; ct.needsUpdate = true;
  FOG_U.uCanopy.value = ct; FOG_U.uCanopyR.value.set(X0c, Z0c, 1 / (Wc / RS), 1 / (Hc / RS));
  FOG_U.uLeaves.value = bakeTex(stage.renderer, 256, `c = vec4(pf(uv, 8.0, 4), pf(uv + 0.43, 16.0, 3), 0.0, 1.0);`, false);
  FOG_U.uDap.value.set(Q === 'low' ? 0 : 0.85, 4.5, 0, 0.16); }
const town = makeTown(ctx); ctx.town = town; await tick('town');
ctx.rigs = rigs; ctx.data = DATA;
const city = await makeCity(ctx, rigs); ctx.city = city; await tick('city');
paintGround(land.groundMasks, { city, giants: GIANTS, rng: K.rng(5), PATHS: land.PATHS }); await tick('ground');
// no tree in a street, on a pavement or in a house: the vale's trees were placed before the town's plan existed
{ const gm = land.groundMasks, inRow = (x, z) => city.rows.some((r) => { const dx = x - r.x, dz = z - r.z, c = Math.cos(r.yaw), sn = Math.sin(r.yaw), u = dx * c - dz * sn, v = dx * sn + dz * c; return Math.abs(u) < r.hx + 0.6 && v > -r.hz - 1.6 && v < r.hz + 0.6; });
  for (const t of forest.trees.concat(forest.under)) { if (t.elder) continue; const a = gm.at(t.x, t.z); if (a[0] + a[1] + a[5] > 0.25 || inRow(t.x, t.z)) forest.clearAround(t.x, t.z, 0.05); } }
// grass grows only where nobody walks: tufts on a street, pavement, the camp or the works go
if (land.grass) { const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), z0 = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const im of land.grass.children) { for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); const a = land.groundMasks.at(p.x, p.z); if (a[0] + a[1] + a[2] + a[5] + a[6] > 0.35 || (p.x > 20 && nearCourtLens(p.x, p.z))) im.setMatrixAt(i, z0); } im.instanceMatrix.needsUpdate = true; } }
const rail = makeRail(ctx); ctx.rail = rail; await tick('rail');
// light on the forest floor comes from things: moonlight through gaps in the canopy behind the giants, glow-worms in
// the litter (fey lights, breathing), besides the fungi and wisps of watchers.js
// (the moon's patches few, wide and faint: small bright ones read as spotlights, at dusk above all)
{ const R = K.rng(77); ctx.lightPools = GIANTS.filter((_, i) => i % 3 === 0).map((g) => { const x = g.x + 4 + R() * 3, z = g.z + (R() - 0.5) * 6; return [x, H0(x, z) + 0.05, z, 3.2 + R() * 1.5, 0.55, 0.68, 1.0, 0.55]; });
  // and in each of the Court's glades: the moon through the gap the clearing makes in the canopy, and the green-gold
  // light of the lanternshrooms round its rim (glades.js), so its floor shows at night
  for (const [gx, gz, gr] of COURT_GLADES.concat([[SITE.moonwell.x, SITE.moonwell.z, 5.2]])) {
    ctx.lightPools.push([gx + 0.6, H0(gx, gz) + 0.06, gz - 0.4, gr * 1.5, 0.6, 0.74, 1.0, 0.75]);
  }
  ctx.lightPools.push(...yardPools(H0));
  for (const [x, z] of GLADE_SHROOMS) ctx.lightPools.push([x, H0(x, z) + 0.06, z, 1.7, 0.8, 1.0, 0.55, 2.0]);
  for (let i = 0; i < 260; i++) { const z = -70 + R() * 130, x = riverX(z) + riverW(z) + 2 + R() * 24; glows.add(x, H0(x, z) + 0.04, z, 0x9dffb0, 0.05 + R() * 0.04, 1); } }
const furnish = makeFurnish(ctx, city); stage.scene.add(furnish.group); await tick('furnish');
const valley = makeValley(ctx); await tick('valley');
const court = makeCourt(ctx); const glades = makeGlades(ctx); ctx.glades = glades; await tick('court');
const life = await makeLife(ctx); await tick('life');
const yards = makeYards(ctx);
const flags = makeFlags(ctx, town.flags.concat([valley.flag])); stage.scene.add(flags.group);
window.MERGED = { town: mergeStatic(town.group, town.moving), rail: mergeStatic(rail.group, rail.moving), valley: mergeStatic(valley.group), court: mergeStatic(court.group) };
patchTree(stage.scene);
const H = land.heightAt, g = (x, z, dy = 0) => H(x, z) + dy, V = (x, y, z) => new THREE.Vector3(x, y, z);
const cams = makeCams(stage, H, { benchAt: town.benchAt, shopView: town.shopView });

// ---------------------------------------------------------------- the Codex: where each kind can be met in the vale
// Every unit and building of data.json has a home in the vale (muster.js); the Codex takes the camera there, close and
// at eye level. Kinds without a model are stand-ins, and the Codex says so.
ctx.life = life; ctx.groundMasks = land.groundMasks;
ctx.look = () => stage.look;
const muster = makeMuster(ctx, rigs, DATA);
const watchers = await makeWatchers(ctx, rigs, stage, DATA); await tick('watchers');
// rooks over the works, roosting on the rolling mill's roof (its ridge about two tiles up)
const birds = makeBirds(-46, H0(-46, -24) + 12, -24, [-48.5, H0(-48.5, -27) + 2.05, -27, 6]);
await city.lit; await tick('city lit');
// the town's lamps, the bridge's and the quay's in the river (those within sight of the water: the near half of the town)
const riverLights = makeRiverLights((ctx.lampSpots || []).filter(([x]) => x > -70).map(([x, y, z]) => [x, y, z, 1.0, 0.62, 0.3]), WATER_Y);
stage.scene.add(smoke.build(), glows.build(), trainSmoke.mesh, birds.mesh, riverLights.mesh); patchTree(stage.scene); await tick('fx');
// The static scenery's normals and vertex colours go to the graphics card as bytes, not floats (a quarter of the size; the
// card turns them back into floats as it reads them): the street things, yards and glades are hundreds of thousands of
// small boxes. Positions stay floats; the figures (rigs) and the wood (forest) pack their own.
{ const done = new Set();
  const pack = (a, signed) => { const A = signed ? Int8Array : Uint8Array, k = signed ? 127 : 255, o = new A(a.count * a.itemSize);
    for (let i = 0; i < o.length; i++) o[i] = Math.round(Math.max(signed ? -1 : 0, Math.min(1, a.array[i])) * k); return new THREE.BufferAttribute(o, a.itemSize, true); };
  const skip = new Set(['rigs', 'rig-shadows', 'forest']);
  const walk = (o) => { if (skip.has(o.name)) return;
    if (o.isMesh && !o.isSkinnedMesh && o.geometry && !done.has(o.geometry)) { const g = o.geometry; done.add(g);
      const n = g.attributes.normal, c = g.attributes.color;
      if (n && !n.isInterleavedBufferAttribute && n.array instanceof Float32Array && n.usage === THREE.StaticDrawUsage) g.setAttribute('normal', pack(n, true));
      if (c && !c.isInterleavedBufferAttribute && c.array instanceof Float32Array && c.usage === THREE.StaticDrawUsage && !o.material.isShaderMaterial) { let ok = true; for (let i = 0; i < c.array.length; i++) if (c.array[i] > 1 || c.array[i] < 0) { ok = false; break; } if (ok) g.setAttribute('color', pack(c, false)); } }
    for (const ch of o.children) walk(ch); };
  walk(stage.scene); }
// Every K.tex() call makes its own texture of a shared canvas (the mottle, the rough...), and three.js uploads each one
// apart: a dozen copies of the same 512 x 512 picture. Textures of one canvas with the same tiling become one texture,
// and the rest share its picture (one upload), whatever their tiling.
{ const byKey = new Map(), bySrc = new Map();
  const one = (t) => { if (!t || !t.isTexture || t.isRenderTargetTexture || !(t.image instanceof HTMLCanvasElement)) return t;
    const k = [t.image, t.repeat.x, t.repeat.y, t.offset.x, t.offset.y, t.rotation, t.wrapS, t.wrapT, t.colorSpace, t.anisotropy].join('|');
    let c = byKey.get(t.image); if (!c) byKey.set(t.image, c = new Map());
    const same = c.get(k); if (same) return same; c.set(k, t);
    const src = bySrc.get(t.image); if (src) t.source = src; else bySrc.set(t.image, t.source); return t; };
  stage.scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const key of ['map', 'bumpMap', 'roughnessMap', 'normalMap', 'emissiveMap', 'alphaMap']) if (m[key]) m[key] = one(m[key]); }); }
let codexSel = null;
function codex(id, side) {
  codexSel = id;
  if (ui.page !== 'codex') return {};
  const kid = id && id.startsWith('b:') ? id.slice(2) : id, h = kid && muster.homes[kid];
  if (!h) { cams.go(cams.stopFor('codex', side), now); return {}; }
  const goTo = () => { if (codexSel !== id) return; const f = muster.frame(kid); cams.go({ p: V(f.p.x, f.p.y, f.p.z), t: V(f.t.x, f.t.y, f.t.z), fov: f.fov, fx: f.fx, light: side === 'court' ? 1 : -1 }, now); };
  // (a kind still loading: go to its place now, framed by its data's size, and frame it again when it comes)
  goTo(); if (!h.inst) muster.ensure(kid).then(goTo);
  return { where: h.where, standin: !h.model, unfinished: h.unfinished };
}

// ---------------------------------------------------------------- the interface and what it asks of the scene
let now = 10, lightV = -0.55, lightTo = -0.55, lean = null, evV = 1, evTo = 1;
const stopOf = (p) => cams.stopFor(p, ui.S.side);
// (a stop may also open the exposure a little, ev, as a photographer would for a subject in the dark: the Moonwell)
function lightFor(stop) { evTo = stop.ev && getHour() !== 'day' ? stop.ev : 1; return stop.light === 'half' ? (ui.S.side === 'court' ? 0.55 : -0.55) : stop.light; }
const lookNow = () => { const L = lookFor(lightV); L.exposure *= evV; return L; };
const ui = makeUI({
  data: DATA, maps: MAPS, quality: Q,
  go(p, was) {
    arrived = null;
    if (p === 'codex') { return; }          // the codex page picks its own view when it shows its first entry
    const s = stopOf(p); cams.go(s, now); lightTo = lightFor(s);
    if (p === 'coop' && (life && ctx.train) && !trainRunning()) ctx.train.go(now, 1.8);
  },
  preview(p) { lean = p ? (p === 'online' ? cams.pinOnline[ui.S.side] : cams.pinFor(p, ui.S.side)) : null; cams.lean(lean); },
  setSide(s) { if (ui.page !== 'codex') arrived = null; if (ui.page === 'home') { const st = stopOf('home'); cams.go(st, now); lightTo = lightFor(st); } else if (ui.page === 'codex') { /* re-picked by the page */ } else { const st = stopOf(ui.page); cams.go(st, now); lightTo = lightFor(st); } },
  setMotion(m) { cams.motion(m); },
  // the hour (Settings): the light changes at once
  setHour(h) { setHour(h); stage.setLook(lookNow(), now, true); window.HOUR = getHour(); },
  // (the Court's units are shown in the last of the light, not the dead of night: the model has to read)
  codex(id, side) { const r = codex(id, side || ui.S.side); lightTo = (side || ui.S.side) === 'court' ? 1 : -1; evTo = (side || ui.S.side) === 'court' ? 1.2 : 1; return r; },   // (the Court's kinds stand under its trees: a little more exposure)
  train() { if (!trainRunning()) ctx.train.go(now, 0.5); },
  // (a Codex tab opens on its first kind with a finished model: a stand-in is no picture to arrive at)
  hasModel: (k) => hasRig(k) && !UNFINISHED.has(k),
});
if (qs.get('motion')) ui.S.motion = qs.get('motion');
cams.motion(ui.S.motion);
function trainRunning() { const dt = now - ctx.train.t0; return dt > -2 && dt < 40; }
// a page's panel comes in when the camera is most of the way there
// (and stays once it has come: within the Codex, choosing another entry moves the camera but keeps the panels)
let arrived = null;
const ready = (p) => { if (arrived === p) return true; if (cams.progress(now) > (p === 'home' ? 0.55 : 0.62)) { arrived = p; return true; } return false; };
cams.go(stopOf('home'), now); lightV = lightTo = lightFor(stopOf('home'));
stage.setLook(lookNow(), 0, true);
const fadeEl = document.createElement('div'); fadeEl.className = 'cut'; document.body.appendChild(fadeEl);
const pinPos = (p) => { if (p === 'online') return cams.project(cams.pinOnline[ui.S.side]); const v = cams.pinFor(p, ui.S.side); return v ? cams.project(v) : null; };

function frame(t, dt, show = true) {
  now = t;
  // the light follows the place: quickly while travelling, never in a jump
  if (Math.abs(lightTo - lightV) > 1e-3 || Math.abs(evTo - evV) > 1e-3) { lightV += Math.sign(lightTo - lightV) * Math.min(Math.abs(lightTo - lightV), dt * 0.9); evV += Math.sign(evTo - evV) * Math.min(Math.abs(evTo - evV), dt * 0.6); stage.setLook(lookNow(), t); }
  const fade = cams.update(t, dt);
  fadeEl.style.opacity = fade.toFixed(3);
  stage.shadowAt(cams.cur.t, K.clamp(stage.camera.position.distanceTo(cams.cur.t) * 0.55, 10, 40));
  ui.update(dt, cams.cur, pinPos, ready);
  draw(t, show);
}
// Far small things are not drawn: the old figures of life.js (many meshes each) once smaller than a few pixels, and
// grass patches beyond where a blade could be seen. From the home view this drops several hundred draw calls.
const carSet = new Set(life.cars || []), _b = new THREE.Box3(), _sp = new THREE.Sphere(), _cv = new THREE.Vector3();
let noCull = false, demoShadows = null;
// The demo kit's meshes (the workshop, telegraph office, drill yard, knoll, railway, the train) cast shadows only in a
// close view: from afar their shadows are a few pixels and cost a draw call each.
function demoShadowsFor(close) {
  if (demoShadows === close) return; demoShadows = close;
  for (const g of [town.group, rail.group, valley.group, court.group, ...(life.cars || []).map((c) => c.root)]) g.traverse((o) => { if (!o.isMesh) return; if (o.userData.cast0 === undefined) o.userData.cast0 = o.castShadow; o.castShadow = close && o.userData.cast0; });
}
// (the town's street lamps, where its furniture is: furnish.detail)
let townLamps = null, valleyCast = null;
function cull() {
  if (!townLamps) townLamps = ctx.lampSpots.filter((s) => s[0] < -14);   // (the plateau's: the knoll's lantern and the bridge's lamps are not the town's)
  if (noCull) return;
  demoShadowsFor(stage.camera.position.distanceTo(cams.cur.t) < 30);
  // (the Codex's muster only on its page, and only the kind on show: near the parade every kind is a batch of its own)
  muster.show(ui.page === 'codex' ? codexSel : null);
  const cam = stage.camera, ppu = stage.H / (2 * Math.tan(cam.fov * Math.PI / 360));
  { const p = cam.position; let d = 1e9; for (const s of townLamps) { const q = (p.x - s[0]) ** 2 + (p.z - s[2]) ** 2; if (q < d) d = q; }
    furnish.detail(Math.sqrt(d) < 18 && p.y - H0(p.x, p.z) < 16, Math.sqrt(d) < 14); yards.near(p); glades.near(p);
    // (the bridge and the knoll cast shadows only for a camera near them: from the Court's glades at dusk the low sun's
    // shadow map reaches back over them, a score of draws for shadows out of sight)
    const vc = Math.hypot(p.x - SITE.knoll.x, p.z - SITE.knoll.z) < 34 || Math.hypot(p.x - riverX(SITE.bridge.z), p.z - SITE.bridge.z) < 34;
    if (valleyCast !== vc) { valleyCast = vc; valley.group.traverse((o) => { if (!o.isMesh) return; if (o.userData.cast0 == null) o.userData.cast0 = o.castShadow; o.castShadow = o.userData.cast0 && vc; }); } }
  for (const a of life.actors) {
    if (carSet.has(a) || a.rig) continue;   // the train's cars are shown and hidden by life.js as they run
    if (a._r === undefined) { _b.setFromObject(a.root); a._r = _b.isEmpty() ? 1 : _b.getBoundingSphere(_sp).radius; }
    const d = Math.max(0.1, a.root.getWorldPosition(_cv).distanceTo(cam.position));
    const px = a._r * 2 * ppu / d;
    a.root.visible = px > 22 && d < 45;
    if (a._sh === undefined) { a._sh = []; a.root.traverse((o) => { if (o.isMesh && o.castShadow) a._sh.push(o); }); }
    const sh = px > 90 && d < 25; if (a._shOn !== sh) { a._shOn = sh; for (const o of a._sh) o.castShadow = sh; }   // a figure casts a shadow only when close
  }
  if (land.grass && !noCull) for (const im of land.grass.children) im.visible = im.boundingSphere.center.distanceTo(cam.position) < 46 + im.boundingSphere.radius;
}
function draw(t, show = true) {
  const L = stage.look, t0 = performance.now();
  K.WIND.value = t; FOG_U.uDap.value.z = t;
  court.stopLight(stage.camera.position, cams.cur.t, cams.cur.t.x < riverX(cams.cur.t.z));
  land.update(t, L); lamps.update(L); court.update(t, L); glades.update(t, L); town.update(t, L, stage.camera); rail.update(t); life.update(t, L); flags.update(t, ui.S.side);
  forest.update(stage.camera, cams.cur.t, t); watchers.update(t, L); furnish.update(L); cull();
  rigs.update(t, stage.camera, cams.cur.t, K.clamp(stage.camera.position.distanceTo(cams.cur.t) * 0.35, 8, 30));
  smoke.update(t, L, stage); birds.update(t); riverLights.update(t, L, stage.H); glows.update(t, L, stage.H); trainSmoke.update(t, L, stage.H);
  const RI = stage.renderer.info, n0 = [RI.programs ? RI.programs.length : 0, RI.memory.geometries, RI.memory.textures];
  const t1 = performance.now(); if (show) stage.render(t);
  // (a long frame's two halves, for the start-up measurements: window.SLOW)
  const t2 = performance.now(); if (t2 - t0 > 80) window.SLOW.push(['frame: update ' + Math.round(t1 - t0) + ', render (new programs, geometries, textures ' + [RI.programs ? RI.programs.length - n0[0] : 0, RI.memory.geometries - n0[1], RI.memory.textures - n0[2]] + ')', Math.round(t0), Math.round(t2 - t1)]);
}
addEventListener('resize', () => stage.setSize(innerWidth, innerHeight));

// the live loop, or (for the film) frames drawn on demand at given times. A page asked for in the address is settled
// (the camera's cut, the light, the smoke rising) by stepping the world without drawing it: drawing those frames cost
// more than ten seconds on a slow card, for pictures nobody saw
let manual = !!qs.get('film'), last = performance.now();
// Below High the scenery's own materials lose their roughness maps, and on Low their relief (bump) maps too, before
// anything is uploaded: a fifth of the page's texture memory, for detail that reads only close to. (The rigs' models
// carry their detail in their own layers and are not touched.)
if (Q !== 'high') { const seen = new Set(); rigs.root.traverse((o) => { for (const m of [].concat(o.material || [])) seen.add(m); }); stage.scene.traverse((o) => { for (const m of [].concat(o.material || [])) { if (!m || !m.isMeshStandardMaterial || seen.has(m)) continue; seen.add(m);
  if (m.roughnessMap) { m.roughnessMap = null; m.needsUpdate = true; } if (Q === 'low' && m.bumpMap) { m.bumpMap = null; m.needsUpdate = true; } } }); }
// the wood dressed before the first picture: half the view appearing on its own a few seconds later reads as broken.
// (The vale's walking figures may still be coming: specks at the home view's distance, they step in as they come.)
await dressed; await tick('wood dressed');
// compile every material's program ahead, without drawing (the browser can do it off the main thread where it has
// the extension), so the first frames are not one long stall
if (stage.renderer.compileAsync) { const t = performance.now(); await stage.renderer.compileAsync(stage.scene, stage.camera); tick('shaders compiled (' + Math.round(performance.now() - t) + ' ms)'); }
if (qs.get('page')) { const [p, s] = qs.get('page').split(','); if (s) ui.setSide(s); ui.S.motion = 'reduced'; cams.motion('reduced'); ui.go(p); for (let i = 0; i < 30; i++) frame(now + 0.05, 0.05, false); cams.motion(ui.S.motion = qs.get('motion') || 'full'); }
function loop() { if (manual) return; const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; frame(now + dt, dt); requestAnimationFrame(loop); }
// (a short grace for the vale's own kinds, no longer 3 s: the engine now reserves its detail textures at full size, so a
// kind arriving after the first frame does not re-send them and stall a frame: the wait only delayed the first frame)
await Promise.race([valeEarly, new Promise((r) => setTimeout(r, 300))]); await tick('vale kinds');
tick('settling frames'); frame(now, 0); requestAnimationFrame(loop); rigs.live();
// The Codex's kinds load when the Codex asks for them (muster.ensure, the entry on show), not in the background:
// readying a kind to draw costs the page a few hundred milliseconds each, which on the home page was a hitch every
// half second for a minute.
tick('first frame');
rigs.settled().then(() => { window.BOOT.push(['all loaded', Math.round(performance.now())]); console.log('boot all loaded ' + Math.round(performance.now() - T0) + ' ms'); });
console.log('boot kinds ' + [...rigs.kinds.values()].map((K) => [K.key + (K.kind.source ? '(' + K.kind.source + ')' : '') + ':' + K.kind.wall, K.kind.cpu || 0]).sort((a, b) => b[1] - a[1]).slice(0, 25).map((a) => a.join(':')).join(' ') + ' | total ' + [...rigs.kinds.values()].reduce((a, K) => a + (K.kind.cpu || 0), 0) + ' ms (after the bake) in ' + rigs.kinds.size);
window.SETHOUR = (h) => { setHour(h); stage.setLook(lookNow(), now, true); return getHour(); }; window.WOOD = forest; window.UI = ui; window.RIGS = rigs; window.MUSTER = muster; window.CAMS = cams; window.STAGE = stage; window.TRAIN = ctx.train;
window.FILM = { start() { manual = true; }, frame(dt) { frame(now + dt, dt); }, ui, now: () => now };
window.STATS = () => ({ rigs: rigs.stats(), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, forest: forest.stats() });
// frame cost, from a quiet start: n frames of the whole loop (scene, camera, interface), synchronised with the GPU
window.BENCH = (n = 60) => { manual = true; const gl = stage.renderer.getContext(), px = new Uint8Array(4); frame(now + 1 / 60, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ts = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); frame(now + 1 / 60, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - a); }
  manual = false; last = performance.now(); requestAnimationFrame(loop); ts.sort((a, b) => a - b); return { mean: +(ts.reduce((a, b) => a + b) / n).toFixed(2), p50: +ts[n >> 1].toFixed(2), p95: +ts[Math.floor(n * 0.95)].toFixed(2) }; };
window.BOOT_MS = performance.now() - T0;
window.READY = true; document.body.classList.add("ready");
window.PROFA = (n = 20) => { const by = {}; for (const a of life.actors) { const k = a.id; const t0 = performance.now(); for (let i = 0; i < n; i++) a.update(now + i / 30, Object.assign({ night: 0.6, active: 1 }, a.st)); by[k] = (by[k] || 0) + (performance.now() - t0) / n; } for (const k in by) by[k] = +by[k].toFixed(3); return by; };
window.PROF = (n = 10) => { const r = {}; const T = (k, f) => { const a = performance.now(); for (let i = 0; i < n; i++) f(now + i / 30); r[k] = +((performance.now() - a) / n).toFixed(2); };
  T('land', (t) => land.update(t, stage.look)); T('town', (t) => town.update(t, stage.look)); T('rail', (t) => rail.update(t)); T('life', (t) => life.update(t, stage.look)); T('court', (t) => court.update(t, stage.look));
  T('fx', (t) => { smoke.update(t, stage.look, stage); glows.update(t, stage.look, stage.H); trainSmoke.update(t, stage.look, stage.H); });
  const gl = stage.renderer.getContext(), px = new Uint8Array(4);
  T('render', (t) => { stage.render(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); });
  stage.renderer.info.autoReset = false; stage.renderer.info.reset(); stage.renderer.render(stage.scene, stage.camera); r.calls = stage.renderer.info.render.calls; r.tris = stage.renderer.info.render.triangles; stage.renderer.info.autoReset = true;
  r.programs = stage.renderer.info.programs.length; return r; };
window.KT = () => [land.trees.kt, land.trees.perKind];
window.TRIS = () => { const out = {}; let calls = {};
  const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
  stage.scene.children.forEach((top, i) => { let s = 0, c = 0; top.traverse((o) => { if (o.isMesh || o.isPoints) { c++; s += tri(o.geometry) * (o.isInstancedMesh ? o.count : 1); } if (o.isSprite) c++; }); out[i + ':' + (top.type) + ':' + top.children.length] = [Math.round(s), c]; });
  const lg = land.group.children.map((o) => { let s = 0, c = 0; o.traverse((q) => { if (q.isMesh) { c++; s += tri(q.geometry) * (q.isInstancedMesh ? q.count : 1); } }); return [o.type, Math.round(s), c]; });
  return { out, lg }; };
window.HEIGHT = H; window.GMASK = land.groundMasks;
// for the picture tools: look from any point at any other in a side's light (VIEW([x,y,z], [x,y,z], 'court'))
window.VIEW = (p, t, side = 'concord', fov = 40) => { const s = { p: V(...p), t: V(...t), fov, fx: 0.5, light: side === 'court' ? 1 : -1 }; cams.go(s, now); lightTo = lightFor(s); };
// what one whole frame draws, shadow passes and post-processing included
window.COUNT = () => { const i = stage.renderer.info; i.autoReset = false; i.reset(); frame(now + 1 / 60, 1 / 60); const r = { calls: i.render.calls, tris: i.render.triangles, shadows: stage.renderer.shadowMap.enabled }; i.autoReset = true; return r; };
// what each part of the scene costs in a whole frame: drawn once without it (life's actors counted together)
window.COST = () => {
  const base = COUNT(); noCull = true;   // then each part is measured as the frame drew it: cull() leaves visibility alone
  const out = { all: base }, kids = stage.scene.children, act = new Set(life.actors.map((a) => a.root));
  const groups = [['land', [land.group]], ['forest', [forest.group]], ['town', [town.group]], ['rigs', [rigs.root]], ['watchers', [watchers.group]], ['court', [court.group]], ['valley', [valley.group]], ['rail', [rail.group]], ['flags', [flags.group]], ['fx', [smoke.mesh || null, glows.mesh || null]], ['actors', kids.filter((k) => act.has(k))]];
  for (const [n, gs] of groups) { const v = gs.map((g) => g && g.visible); gs.forEach((g) => g && (g.visible = false)); const c = COUNT(); gs.forEach((g, i) => g && (g.visible = v[i])); out[n] = { calls: base.calls - c.calls, tris: base.tris - c.tris }; }
  // and everything else at the top of the scene, one by one
  const known = new Set(groups.flatMap(([, gs]) => gs).filter(Boolean));
  stage.scene.children.forEach((k, i) => { if (known.has(k) || act.has(k) || !k.visible || k.isLight) return; k.visible = false; const c = COUNT(); k.visible = true; const d = base.calls - c.calls; if (d) out['other' + i + ':' + (k.name || k.type)] = { calls: d, tris: base.tris - c.tris }; });
  noCull = false; return out;
};
// graphics memory, estimated from what owns it (view3d/gpumem.js), plus the renderer's own counts
// gpumem.js counts a vertex buffer once per geometry; the rig batches share one kind's buffers between six geometries
// (three levels, main and shadow), so 'geometry, shared once' counts each buffer once and 'total, shared once' uses it.
window.GPUMEM = () => {
  const r = gpuMemory(stage); r.info = Object.assign({}, stage.renderer.info.memory);
  const seen = new Set(); let b = 0;
  stage.scene.traverse((o) => { const g = o.geometry; if (!g) return; for (const a of Object.values(g.attributes).concat(g.index ? [g.index] : [], o.instanceMatrix ? [o.instanceMatrix] : [])) { const ar = a.array || (a.data && a.data.array); if (ar && !seen.has(ar.buffer)) { seen.add(ar.buffer); b += ar.byteLength; } } });
  r.geometryShared = +(b / 1048576).toFixed(1);
  const tl = new Map(); stage.scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const k of Object.keys(m)) { const t = m[k]; if (t && t.isTexture && t.image && !tl.has(t)) { let p = o, nm = ''; while (p && !nm) { nm = p.name; p = p.parent; } tl.set(t, [(nm || o.type) + '.' + k, (t.image.width || 0) + 'x' + (t.image.height || 0), +((t.image.width || 0) * (t.image.height || 0) * 4 * (t.generateMipmaps ? 4 / 3 : 1) / 1048576).toFixed(1)]); } } });
  r.tex = [...tl.values()].sort((a, b) => b[2] - a[2]).slice(0, 25);
  r.totalShared = +(r.total - (r.groups.geometry || 0) - (r.groups['geometry (instanced)'] || 0) + r.geometryShared).toFixed(1);
  return r;
};
// draw calls of one frame by where they come from (the object's top-level ancestor in the scene, or the pass)
window.CALLS = () => {
  const r = stage.renderer, orig = r.renderBufferDirect, by = {};
  const top = (o) => { let p = o; while (p.parent && p.parent !== stage.scene) p = p.parent; return p.parent === stage.scene ? stage.scene.children.indexOf(p) + ':' + (p.name || p.type) : 'pass:' + (o.material && o.material.type); };
  r.renderBufferDirect = function (cam, scene, geo, mat, obj, grp) { const k = top(obj) + (cam.isOrthographicCamera ? ' (shadow)' : ''); by[k] = (by[k] || 0) + 1; return orig.apply(this, arguments); };
  try { frame(now + 1 / 60, 1 / 60); } finally { r.renderBufferDirect = orig; }
  return Object.fromEntries(Object.entries(by).sort((a, b) => b[1] - a[1]));
};
