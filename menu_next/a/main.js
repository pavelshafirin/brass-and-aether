// The menu: boots the scene (stage, land, town, railways, valley, the Court's edge, life), then runs the camera
// between the pages' places and the interface beside them (ui.js). Everything that moves is a function of one clock,
// so the tour film (tools/film.js) can draw any moment exactly.
import * as K from '../../view3d_demo/kit.js';
import { makeStage, lookFor, cycleLook, cycleAt, startHour, CYCLE_S, patchTree, patchFog, setHour, getHour, FOG_U } from './stage.js';
import { markMoving, smoothCutout, smoothTextures } from './smooth.js';
import { bakeTex, deferBakes, runBakes } from './bake.js';
import { makeLand } from './land.js';
import { makeCountry } from './country.js';
import { makeSmoke, makeGlows, makeLamps, makeTrail, makeBirds, makeRiverLights } from './fx.js';
import { makeTown } from './town.js';
import { makeRail, inclineS } from './rail.js';
import { makeValley } from './valley.js';
import { makeCourt } from './court.js';
import { makeGlades } from './glades.js';
import { makeLife } from './life.js';
import { greatSolo } from './greatlight.js';
import { makeCams } from './cams.js';
import { makeFlags } from './flags.js';
import { findModels, hasRig, UNFINISHED } from './cast.js';
import { makeRigs } from './rigs.js';
import { makeCity, cityKinds, cityOwnKinds } from './city.js';
import { rigSource } from './cast.js';
import { standIn } from '../../view3d/actors.js';
import { makeForest } from './forest.js';
import { makeMuster } from './muster.js';
import { makeWatchers, giantSpots, woodKinds, woodOwnKinds } from './watchers.js';
import { gpuMemory } from '../../view3d/gpumem.js';
import { mergeStaticSliced } from './merge.js';
import { paintGround } from './ground.js';
import { makeFurnish } from './furnish.js';
import { makeSquare } from './square.js';
import { makeYards, yardPools } from './yards.js';
import { SITE, PLATEAU, riverX, riverW, WATER_Y, COURT_GLADES, GLADE_SHROOMS, nearCourtLens } from './layout.js';
import { palisadeX } from './plan.js';
const THREE = K.THREE, qs = new URLSearchParams(location.search);
// boot stages: each logged with its time, and shown on the loading screen's bar; after each one the page gets a frame to
// paint it (a few milliseconds), so the loading screen is never a frozen one
const BOOT0 = window.MENU_BOOT, T0 = BOOT0.T0, STAGES = ['land', 'forest', 'town', 'models', 'city', 'ground', 'rail', 'furnish', 'valley', 'court', 'life', 'watchers', 'fx', 'wood', 'shaders'];
// The loading bar (owner's notes 57 and 196): what is being made and how far, each step weighted by the time it took.
// The weights are this browser's own last load (kept at the reveal, ba_menu_load), else the milliseconds below (measured
// 1 Jan on High at 1920 x 1080, a first visit and a second averaged: the land's heights, the landmarks' models and the
// compiling of the programs the longest). Each step's weight is counted as done when its tick comes; the land, warmUp
// and the settling move the bar through their own shares as they go, so it never stands still for long.
const STEPW = [['scene modules', 555, 'Fetching the scene'], ['stage', 85, 'Setting the stage'], ['found', 85, 'Finding the models'], ['land', 9250, 'Raising the land'],
  ['forest', 180, 'Planting the old wood'], ['town', 375, 'Building the town'], ['city', 5, 'Building the works'], ['ground', 200, 'Paving the streets'], ['rail', 105, 'Laying the line'],
  ['furnish', 2000, 'Furnishing the streets'], ['valley', 180, 'Shaping the valley'], ['court', 160, 'Growing the Court'], ['life', 85, 'Waking the valley'], ['watchers', 125, 'The watchers in the wood'],
  ['city lit', 120, 'Lighting the lamps'], ['great', 3380, 'Unpacking the landmarks'], ['fx', 5, 'Smoke and mist'], ['wood dressed', 395, 'Dressing the wood'], ['smoothing', 7, 'Readying the textures'],
  ['shaders', 6530, 'Compiling the light'], ['menu kinds', 1, 'Last touches'], ['first frame', 66, 'Drawing the view'], ['steady', 550, 'Settling the view']];
// (the height field's share of the land, and the pauses it makes on the way: its progress is counted by them)
let HEIGHTS = { f: 0.9, pauses: 100 }; const PACE = { n: 0, furnish: 17 };
{ let kept = null; try { kept = JSON.parse(localStorage.getItem('ba_menu_load') || 'null'); } catch (e) { }
  if (kept && kept.v === 1 && kept.steps) { for (const s of STEPW) { const ms = kept.steps[s[0]]; if (ms > 0 && ms < 600000) s[1] = Math.max(1, ms); }
    if (kept.heights && kept.heights.pauses > 0) HEIGHTS = kept.heights; if (kept.furnish > 0) PACE.furnish = kept.furnish; } }
const STEPSUM = STEPW.reduce((a, s) => a + s[1], 0);
// (never backwards: boot.js may have moved it a little before this module came)
const barEl = document.querySelector('.bootbar');
let barDone = barEl ? +barEl.getAttribute('aria-valuenow') || 0 : 0, barLabel = null;
const bar = (f, label) => {
  const p = Math.max(barDone, Math.min(100, Math.round(f * 100))); if (label != null) barLabel = label;
  if (p === barDone && label == null) return; barDone = p; BOOT0.setBar(p, barLabel);
};
// (the bar part way through step k, whose tick ends it: f of its share)
const within = (k, f, label) => { const s = stepAt(k); bar((s.w - STEPW[s.i][1] * (1 - Math.min(1, Math.max(0, f)))) / STEPSUM, label); };
// (and where a step has only a few counts far apart, between them by the time it has taken against the time it took last
// (its weight), never past the next count given: on a first visit the landmarks take five seconds or more)
let tickAt = performance.now();
const creepIn = (k, f, next) => { const s = stepAt(k), w = STEPW[s.i][1], e = performance.now() - tickAt, c = e < w ? 0.85 * e / w : 0.85 + 0.14 * (1 - Math.exp(-(e - w) / (0.6 * w)));
  within(k, Math.max(f, Math.min(next, c))); };
const stepAt = (n) => { let w = 0, best = null; for (let i = 0; i < STEPW.length; i++) { w += STEPW[i][1]; const k = STEPW[i][0]; if ((n === k || n.startsWith(k + ' ')) && (!best || k.length > STEPW[best.i][0].length)) best = { i, w }; } return best; };
const tick = (n) => { console.log('boot menu ' + n + ' ' + Math.round(performance.now() - T0) + ' ms'); window.BOOT.push([n, Math.round(performance.now())]); tickAt = performance.now();
  const s = stepAt(n); if (s) { const nx = STEPW[s.i + 1]; bar(s.w / STEPSUM, nx ? nx[2] : 'Ready'); }
  return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };
// (the data, the detail and the interface: boot.js, which put the interface up before this module was fetched)
const { DATA, MAPS, Q } = BOOT0;
tick('scene modules');

const stage = makeStage(document.getElementById('scene'), { q: Q, w: innerWidth, h: innerHeight, keep: !!qs.get('keep') });
// The worker that compiles the kit's big programs (boot.js warm) starts now, while the scene is built; the textures the
// build paints on the card are only made once it has done (bake.js deferBakes, runBakes in warmUp): Firefox links
// every context's programs one after another, so a painting meanwhile waited for the worker's link in hand.
// (and the card's limits asked now, while it answers at once: three keeps the answer)
stage.renderer.capabilities.getMaxAnisotropy();
deferBakes(); BOOT0.warm.start(); stage.hold = true;   // (stage.hold: no sky light baked, no forest texture sent meanwhile)
// the kit's kinds the town and the wood need, asked for first: their cached bakes load while the land is built
// The kit's models (the town's rows and works, the game's kinds): their windows and lamps come on one by one at dusk and
// go out one by one at dawn, each at the moment its place in the model draws (the kit lights every pane together).
const RIG_GLOW = 'float glow = mix(aMisc.y, aMisc.z, uNight) / 16.0 * fl;';
// The kit's two outline lights on a unit (view3d/rig.js): the faint rim of its owner's colour and the moonlight on its
// outline at night. Both are light the surface gives off, set for the game's tone mapping (neutral, exposure 1 to 1.6);
// the menu's (ACES, which takes exposure / 0.6, at 1.05 to 1.85) gave them about twice that, a pale veil of the team's
// colour round every unit close up in the Codex, lilac on the Court's (owner's notes 182, 183). Here they are halved.
const RIG_RIM = ['rigRimT * (0.14 + 0.2 * uNight)', 'vec3(0.55, 0.68, 1.0) * (uUnit > 0.5 ? 0.45 : 0.3) * rigMoon'], RIM_K = '0.5';
const patchRig = (m) => {
  patchFog(m);
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    for (const t of RIG_RIM) { if (sh.fragmentShader.includes(t)) sh.fragmentShader = sh.fragmentShader.replace(t, t + ' * ' + RIM_K); else if (!patchRig.rimWarned && sh.fragmentShader.includes('rigRim')) { patchRig.rimWarned = 1; console.warn('menu: the kit\'s outline light has changed; not halved'); } }
    if (!sh.vertexShader.includes(RIG_GLOW)) { if (!patchRig.warned) { patchRig.warned = 1; console.warn('menu: the kit\'s night glow has changed; windows light all at once'); } return; }
    // (and not every window is lit at night: about a quarter stay dark all night, rooms nobody is in, and the rest
    // burn a little brighter or dimmer, a lamp turned up or down; the place is the instance's in the world, so two
    // copies of one house are not lit alike)
    sh.vertexShader = sh.vertexShader.replace(RIG_GLOW, `vec3 rigP = position;
  #ifdef USE_INSTANCING
  rigP = (instanceMatrix * vec4(position, 1.0)).xyz;
  #endif
  vec3 rigC = floor(rigP * 1.7); float rigOnTh = 0.2 + fract(sin(dot(rigC, vec3(12.9898, 78.233, 37.719))) * 43758.5453) * 0.3;
  float rigH = fract(sin(dot(rigC, vec3(39.3468, 11.135, 83.155))) * 24634.6345), rigK = step(0.26, rigH) * (0.65 + 0.6 * fract(rigH * 7.13));
  float glow = mix(aMisc.y, aMisc.z, uNight * rigK * smoothstep(rigOnTh - 0.04, rigOnTh + 0.04, uNight)) / 16.0 * fl;`);
  };
  m.customProgramCacheKey = () => key + '|on';
};
// (the detail arrays made with room for every layer the menu's kinds and all the Codex's bring: 169 on 2 Jan, with some
// to spare; outgrown, they were made anew and sent whole in one frame of 0.4 to 0.5 s as the Codex's kinds came. About
// 500 MB of the graphics card at 512, mipmaps included: what they come to anyway once every kind has been shown)
const rigs = makeRigs(stage, { detail: 184, lean: Q !== 'high', auto0: Q !== 'low', patch: patchRig, night: () => stage.look ? stage.look.night : 0.6 });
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
// (the land's own parts move the bar through its share: the height field by the pauses it makes, as many as last time,
// the rest by its parts' count)
const LANDP = ['heights', 'fields', 'masks', 'textures', 'ground', 'water+rocks', 'grass', 'trees'], landT0 = performance.now();
let landPauses = 0, landPart = -1;
const landStep = (n) => {
  if (n == null) { if (landPart < 0) { landPauses++; within('land', HEIGHTS.f * Math.min(0.97, landPauses / HEIGHTS.pauses)); } return; }
  landPart = LANDP.indexOf(n); window.BOOT.push(['land:' + n, Math.round(performance.now())]);
  if (n === 'heights') HEIGHTS = { f: HEIGHTS.f, pauses: HEIGHTS.pauses, now: { pauses: landPauses, ms: performance.now() - landT0 } };
  within('land', HEIGHTS.f + (1 - HEIGHTS.f) * (landPart + 1) / LANDP.length);
};
const land = await makeLand(stage, { q: Q, trees: false, noStreets: qs.get('nostreets') !== null, step: landStep }); await tick('land');
const lamps = makeLamps(), glows = makeGlows(), smoke = makeSmoke(), trainSmoke = makeTrail();
const ctx = { q: Q, renderer: stage.renderer, scene: stage.scene, heightAt: land.heightAt, PATHS: land.PATHS, mask: land.mask, trees: land.trees, lamps, glows, smoke, low: Q === 'low', inclineS, patch: patchTree, trainSmoke };
const country = makeCountry(ctx, land.fields); await tick('country');
// (?nogiants, ?nostreets: leave the elders or the street plan out, to find what is slow or hangs at boot)
const GIANTS = qs.get('nogiants') !== null ? [] : giantSpots(); window.GIANTS = GIANTS; window.STREETS = land.PATHS.streets; const H0 = land.heightAt;
// the warm lamps low over the ground, for the pools of light they throw (furnish.js)
ctx.lampSpots = []; { const add0 = glows.add.bind(glows); glows.add = (x, y, z, c, sz, k = 0) => { if (!k && (new THREE.Color(c).r > 0.8)) ctx.lampSpots.push([x, y, z]); return add0(x, y, z, c, sz, k); }; }
// (the wood's plan now: where its trees stand is all the rest needs; its shapes are made ready in workers while the
// town goes up, and put up a set at a time between frames: forest.dress)
const forest = makeForest(ctx, stage, { extra: land.trees.place, scrub: land.fields.gorse, giants: GIANTS, clear: (x, z, r) => GIANTS.some((g) => Math.hypot(x - g.x, z - g.z) < 4.5 + r) }); ctx.trees = forest;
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
  // (the standing-stone gate on the old road: a faint cold light in its stones and on the ground between them, so at
  // night the Court's way through its wall is found across the water)
  { const gx = palisadeX(SITE.bridge.z), gz = SITE.bridge.z; ctx.lightPools.push([gx + 0.5, H0(gx, gz) + 0.06, gz, 3.0, 0.55, 0.9, 0.8, 0.55]);
    for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) { const z = gz + sz * 2.9 + (R() - 0.5) * 0.3; glows.stand(glows.add(gx - 0.38, H0(gx, z) + 0.4 + i * 0.42, z, 0x9dffd0, 0.035 + R() * 0.03, 1)); } }
  for (let i = 0; i < 260; i++) { const z = -70 + R() * 130, x = riverX(z) + riverW(z) + 2 + R() * 24; glows.add(x, H0(x, z) + 0.04, z, 0x9dffb0, 0.05 + R() * 0.04, 1); } }
// (the streets' furnishing moves the bar by the yields it makes, as many as last time (ba_menu_load), else as measured)
ctx.pace = () => { PACE.n++; within('furnish', Math.min(0.97, PACE.n / PACE.furnish)); };
const furnish = await makeFurnish(ctx, city); ctx.pace = null; stage.scene.add(furnish.group); await tick('furnish');
stage.scene.add(makeSquare(ctx, ctx.PATHS.plan).group);
const valley = makeValley(ctx); await tick('valley');
const court = makeCourt(ctx); const glades = makeGlades(ctx); ctx.glades = glades; await tick('court');
const life = await makeLife(ctx); for (const a of life.actors) if (!a.root.name) a.root.name = 'life'; await tick('life');
const yards = makeYards(ctx);
const flags = makeFlags(ctx, town.flags.concat([valley.flag])); stage.scene.add(flags.group);
{ const pause = () => new Promise((r) => setTimeout(r, 0));   // (a yield, not a frame: land.js makeLand says why)
  window.MERGED = { town: await mergeStaticSliced(town.group, town.moving, pause), rail: await mergeStaticSliced(rail.group, rail.moving, pause), valley: await mergeStaticSliced(valley.group, [], pause), court: await mergeStaticSliced(court.group, [], pause) }; }
patchTree(stage.scene);
const H = land.heightAt, g = (x, z, dy = 0) => H(x, z) + dy, V = (x, y, z) => new THREE.Vector3(x, y, z);
const cams = makeCams(stage, H, { benchAt: town.benchAt, shopView: town.shopView, plan: land.PATHS.plan });
// the plan's check (plan.js; tools/check.mjs runs it in Node): CHECK() in the console, ?check draws every route (vehicles
// orange, people blue, patrols red, the train grey) and marks each conflict with a red post
window.PLAN = land.PATHS.plan; window.CHECK = () => { const c = window.PLAN.check(); console.log('menu check ' + c.conflicts + ' conflicts'); return c; };
if (qs.get('check') !== null) { const c = window.CHECK(), g = new THREE.Group(), col = { vehicle: 0xff9a30, walker: 0x40a0ff, patrol: 0xff3030, train: 0x909090 };
  for (const r of window.PLAN.routes) { const P = r.d.p.map(([x, z]) => new THREE.Vector3(x, H(x, z) + 0.25, z)); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(P), new THREE.LineBasicMaterial({ color: col[r.kind] || 0xffffff }))); }
  for (const b of c.bad) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff0000 })); m.position.set(b.x, H(b.x, b.z) + 3, b.z); g.add(m); }
  stage.scene.add(g); }

// ---------------------------------------------------------------- the Codex: where each kind can be met in the vale
// Every unit and building of data.json has a home in the vale (muster.js); the Codex takes the camera there, close and
// at eye level. Kinds without a model are stand-ins, and the Codex says so.
ctx.life = life; ctx.groundMasks = land.groundMasks;
ctx.look = () => stage.look;
// (the target the scene is drawn into: none on Low, where it goes straight to the canvas; the Codex's own small draws
// follow it, muster.js asScene)
ctx.sceneTarget = () => (stage.sceneTarget ? stage.sceneTarget() : null);
const muster = makeMuster(ctx, rigs, DATA);
const watchers = await makeWatchers(ctx, rigs, stage, DATA); await tick('watchers');
// rooks over the works, roosting on the rolling mill's roof (its ridge about two tiles up)
const birds = makeBirds(-46, H0(-46, -24) + 12, -24, [-48.5, H0(-48.5, -27) + 2.05, -27, 6]);
await city.lit; await tick('city lit');
// the works' fires on the ground round them at night: under every flickering light of the works low enough to throw
// one (furnace mouths, forge doors, braziers), a pool of orange that breathes with the dark (furnish.js pools)
{ const sp = []; for (const inst of city.works || []) { const K2 = rigs.kinds.get(inst.key); if (!K2) continue;
    for (const l of K2.lights) { const w = rigs.worldOf(K2, inst, l), g = H0(w.x, w.z), h = w.y - g; if (h < 5) sp.push([w.x, g + 0.05, w.z, 1.6 + h * 0.5, 1.0, 0.45, 0.14, 1.3]); } }
  furnish.addPools(sp); window.FURNACE_POOLS = sp.length; }
// the Court's great landmarks' lamps (greatlight.js): a halo at each, a pool of their light on the glade's ground under
// the low ones, and a warm haze in the mist at the Heart Grove's foot
// (the bar through the landmarks' share as each one comes: on a first visit they are unpacked for seconds)
{ let got = false; life.great.then(() => { got = true; }, () => { got = true; }); const G = life.great.of;
  // (by time: the three models are unpacked side by side and come within moments of each other at the end, so their
  // count alone stood the bar still for seconds and then jumped)
  while (!got) { if (G && G.n) creepIn('great', G.done / G.n, 1); await new Promise((r) => setTimeout(r, 50)); } }
{ const sp = [], kinds = await life.great; tick('great');
  for (const K2 of kinds) { if (!K2 || !K2.great) continue;
    for (const l of K2.great.lamps) { const g = H0(l.x, l.z), h = l.y - g;
      // (each halo tied to the landmark it hangs on, the nearest of its kind: left out with it, fade.js shownOf)
      const own = rigs.list.filter((a) => a.key === K2.key || a.key.endsWith('_great')).reduce((b, a) => (!b || Math.hypot(a.x - l.x, a.z - l.z) < Math.hypot(b.x - l.x, b.z - l.z) ? a : b), null);
      glows.tie(glows.add(l.x, l.y, l.z, l.c.getHex(), l.halo || Math.min(0.9, 0.3 + l.s * 0.35), l.fey ? 1 : 0), own);
      if (h < 4) sp.push([l.x, g + 0.05, l.z, 1.4 + h * 0.6 + l.s * 0.8, l.c.r, l.c.g * 0.8, l.c.b * 0.5, 0.7]); } }
  // (and a lantern under each of the palisade's watch-trees, on the river side, with its light on the ground below)
  sp.push(...(court.hollows || []));
  for (const [x, y, z] of furnish.watch || []) { const lx = x - 0.85, lz = z + 0.25; glows.stand(glows.add(lx, y - 0.45, lz, 0xffc27a, 1.1, 0)); sp.push([lx, H0(lx, lz) + 0.05, lz, 3.2, 1.0, 0.62, 0.3, 0.6]); }
  const G = SITE.grove; if (kinds[0] && kinds[0].great) { const g = H0(G.x, G.z); glows.tie(glows.add(G.x, g + 1.4, G.z, 0xffb070, 3.2, 0), rigs.list.find((a) => a.key === 'm:heartgrove_great')); sp.push([G.x, g + 0.05, G.z, 9, 1.0, 0.6, 0.3, 0.35]); }
  furnish.addPools(sp); window.GREAT_LAMPS = kinds.map((K2) => K2 && K2.great ? K2.great.lamps.length : 0); }
// the town's lamps, the bridge's and the quay's in the river (those within sight of the water: the near half of the town)
const riverLights = makeRiverLights((ctx.lampSpots || []).filter(([x]) => x > -70).map(([x, y, z]) => [x, y, z, 1.0, 0.62, 0.3]), WATER_Y);
stage.scene.add(smoke.build(), glows.build(), trainSmoke.mesh, birds.mesh, riverLights.mesh); patchTree(stage.scene); await tick('fx');
// what moves by itself (the train's cars, the demo kit's walking figures, the town's and the quarry's moving parts, the
// flags, the rooks) cancels the temporal pass's offset and takes no history there (smooth.js): no smear, no trail.
// (After patchTree: the clones keep the fog's uniforms.)
for (const a of life.actors) if (!a.rig) markMoving(a.root);
for (const o of [...(town.moving || []), ...(rail.moving || []), flags.group, birds.mesh]) if (o) markMoving(o);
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
let codexSel = null, codexAt = null, pickT = -1e9;
function codex(id, side, again = false) {
  codexSel = id; window.CODEX_SEL = id;   // (read by tools/codexlist.js)
  if (!again) pickT = performance.now();
  if (ui.page !== 'codex') { codexAt = null; return {}; }
  const kid = id && id.startsWith('b:') ? id.slice(2) : id, h = kid && muster.homes[kid];
  if (!h) { codexAt = null; goStop(cams.stopFor('codex', side)); return {}; }
  // (framed in the middle of the view the interface leaves open, not where the muster would put it on a bare screen)
  // (one move to each kind picked, about it (cams.js CODEX_TRAVEL); the same kind framed again, as its model comes,
  // once it can be measured, or when the card changes shape, bends that move's end rather than starting another:
  // owner's note 193, the camera went in, out and in again as each of three journeys started)
  const goTo = (bend) => { if (codexSel !== id) return; const f = muster.frame(kid), st = { p: V(f.p.x, f.p.y, f.p.z), t: V(f.t.x, f.t.y, f.t.z), fov: f.fov, fx: f.fx, light: side === 'court' ? 1 : -1 }, o = { about: V(f.c.x, f.c.y, f.c.z) };
    if (bend) cams.bend(st, now, o); else cams.go(st, now, o); codexAt = id; };
  // (a kind still loading: go to its place now, framed by the shipped table of its measures (muster.js tableFit), or by
  // its data's size for a kind the table does not know, and frame it again when it comes)
  goTo(again && codexAt === id); if (!h.inst) muster.ensure(kid).then(() => goTo(true));
  // (and the readying of the kinds ahead started, or turned towards those beside it in the list: preload below)
  readyNear(kid);
  return { where: h.where, standin: !h.model, unfinished: h.unfinished };
}

// Every Codex kind readied ahead, out of sight, while the player reads (owner's notes 193 and 194: the camera's move
// stuttered on a kind's first visit, in the frame that brought its model in): its model unpacked and built (ensure), its
// batches made and drawn once alone into a small target (muster.readySteps: geometry, bones' texture and detail slices
// on the graphics card). One step at a time, in a frame of its own, only while the camera stands still and the frames
// come quickly; the side on show first, nearest to the kind on show in its list, then the other side. A kind picked before
// it is ready is gone to at once and appears when whole, as before. Kept once readied (rigs.js lazy0), so a second visit
// costs nothing either. PRELOAD says how far it is (tools/codexmove.js).
const PRELOAD = window.PRELOAD = { done: 0, of: 0, busy: false, ms: 0, at: '' };
let preOn = false, lastFrameW = 0, frameGap = 0, gaps = [], leavingPage = false; addEventListener('pagehide', () => { leavingPage = true; });
const codexKinds = () => Object.keys(muster.homes).filter((k) => { const h = muster.homes[k], d = DATA.units[k] || DATA.buildings[k]; return h.world && d && (d.faction === 'concord' || d.faction === 'court'); });
// (the order: the list on show from the kind on show outwards, then the side on show, then the rest)
function preOrder() {
  const all = codexKinds(), side = ui.page === 'codex' && ui.S.codexTab === 'court' ? 'court' : ui.page === 'codex' && ui.S.codexTab === 'concord' ? 'concord' : ui.S.side;
  const rows = [...document.querySelectorAll('.panel.codex .entry')].map((e) => e.dataset.u || e.dataset.b).filter((k) => muster.homes[k]);
  // (before the Codex is first opened: the kind it will open on first, ui.S.codexSel)
  const sel = (codexSel || ui.S.codexSel || '').replace(/^b:/, '') || null, i = sel ? rows.indexOf(sel) : -1;
  const near = i >= 0 ? rows.map((k, j) => [k, Math.abs(j - i) + (j < i ? 0.5 : 0)]).sort((x, y) => x[1] - y[1]).map((x) => x[0]) : sel && muster.homes[sel] ? [sel, ...rows] : rows;
  const fac = (k) => (DATA.units[k] || DATA.buildings[k]).faction;
  return [...new Set([...near, ...all.filter((k) => fac(k) === side), ...all])].filter((k) => !muster.homes[k].warm && !muster.homes[k].failed);
}
// (a frame free for a step: the camera standing (no move, no turning by hand's run-on), the last frame no longer than
// this machine's usual one by half again (a slow card draws every frame slowly, evenly: 50 to 80 ms at 1920 x 1080 in
// the headless browser here), the page shown)
const gapUsual = () => { const v = gaps.slice().sort((x, y) => x - y); return v.length ? v[v.length >> 1] : 16; };
// (and a second's rest after a pick's move has ended, and after the pick itself: the kind just picked has its own
// settling then, its fit checked and its turning table begun (muster.js work), and a step of the readying on top of it
// made the first pick after the Codex opened end its move with a frame of 0.18 s (tools/codexmove.js --cases open))
// (the move's end is the first frame it is seen standing since the pick)
let standT = -1e9;
const preIdle = () => { const st = cams.progress(now) >= 1, t = performance.now(); if (!st || standT < pickT) standT = t; return st && t - standT > 1000 && preIdle0(); };
const preIdle0 = () => cams.progress(now) >= 1 && frameGap < Math.max(45, gapUsual() * 1.5) && !document.hidden && !(ui.page === 'codex' && muster.orbit.busy);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
async function preload() {
  if (preOn || qs.has('nopre')) return; preOn = true;   // (?nopre: none readied ahead, for measuring a cold pick)
  try {
    for (;;) {
      if (leavingPage) return;
      const todo = preOrder(); PRELOAD.of = codexKinds().length; PRELOAD.done = PRELOAD.of - todo.length;
      if (!todo.length) return;
      const k = todo[0], h = muster.homes[k];
      PRELOAD.at = k; while (!preIdle()) await nextFrame();
      const t0 = performance.now(); PRELOAD.busy = true;
      if (!h.inst) { await muster.ensure(k); if (!h.inst) { h.failed = true; PRELOAD.busy = false; continue; } await nextFrame(); }
      for (const _ of muster.readySteps(k)) { PRELOAD.busy = false; await nextFrame(); while (!preIdle()) await nextFrame(); PRELOAD.busy = true; }
      PRELOAD.busy = false; PRELOAD.ms += performance.now() - t0;
      await nextFrame();
    }
  } catch (e) { PRELOAD.err = String(e && e.stack || e); console.warn('menu: readying the Codex\'s kinds stopped', e); } finally { preOn = false; }
}
function readyNear() { if (BOOT0.api.live && BOOT0.api.live()) preload(); }

// (the muster asks for the kind on show to be framed again once it can measure it, or when the panels change shape)
ctx.reframe = () => { if (ui.page !== 'codex' || !codexSel) return; const k = codexSel.replace(/^b:/, ''), d = DATA.units[k] || DATA.buildings[k]; codex(codexSel, d && d.faction, true); };

// ---------------------------------------------------------------- the interface and what it asks of the scene
let now = 10, lightV = -0.55, lightTo = -0.55, lean = null, evV = 1, evTo = 1, fogV = 1, fogTo = 1;
// (the home view is the Concord's, whatever side was last played: the Court's view from its own wood had nothing to do
// in it, owner's note of 26 Dec; the other places follow the faction chosen in a lobby)
const stopOf = (p) => cams.stopFor(p, p === 'home' ? 'concord' : ui.S.side);
// A stop is framed for the interface on screen now: its subject in the middle of what the menu column and the page's
// panel leave open (ui.focusX), at any window size. o.cut: a quick dim instead of a journey (a faction changed in a
// lobby: the backdrop swaps behind the panel, which stays up)
function goStop(s, o) { cams.go(Object.assign({}, s, { fx: ui.focusX(s.fxHome ? 'home' : undefined) }), now, o); lightTo = lightFor(s); fogTo = 1; }
// (a stop may also open the exposure a little, ev, as a photographer would for a subject in the dark: the Moonwell)
function lightFor(stop) { evTo = stop.ev && getHour() !== 'day' ? stop.ev : 1; return stop.light === 'half' ? -0.55 : stop.light; }
// The day's cycle (stage.js cycleLook): CYC.u0 is where on the loop the clock's zero stands, so the loop starts at the
// hour of the player's clock (the hour boot.js reads for the stills). ?cycle=<seconds> sets the loop's length (films: 30 for six times the speed;
// 0 holds the light where it is).
const CYC = { S: (() => { const v = new URLSearchParams(location.search).get('cycle'); return v != null && v !== '' && isFinite(+v) ? +v : CYCLE_S; })(), u0: cycleAt(startHour()), t0: 0 };
const cycleU = () => CYC.u0 + (CYC.S > 0 ? (now - CYC.t0) / CYC.S : 0);
// (in the Codex the haze is thinned (fogV): the kind on show is close, and the valley's haze and the pooled mist washed
// it and its surroundings pale; the Court's most, under its trees at the water)
const lookNow = () => {
  const cyc = getHour() === 'cycle', L = cyc ? cycleLook(lightV, cycleU()) : lookFor(lightV);
  // (a stop's opened exposure, ev, follows the dark: none by day, all of it by night)
  L.exposure *= cyc ? 1 + (evV - 1) * K.clamp((L.night - 0.15) / 0.45, 0, 1) : evV;
  if (fogV !== 1 && L.fog) { L.fog = L.fog.slice(); L.fog[0] *= fogV; L.fog[1] *= fogV; }
  return L;
};
// (the interface is boot.js's, up since the page opened: the scene's hooks go in place of its stand-ins)
const ui = BOOT0.ui;
Object.assign(BOOT0.api, {
  live: () => true,
  go(p, was) {
    if (p === 'codex') { return; }          // the codex page picks its own view when it shows its first entry
    codexAt = null; goStop(stopOf(p));
    if (p === 'coop' && (life && ctx.train) && !trainRunning()) ctx.train.go(now, 1.8);
  },
  // a faction chosen in a lobby: the place behind the panel swaps to that side's at once (a dim of a fifth of a
  // second, not a flight across the valley), and a quick second change only retargets the same dim
  setSide(s) { if (ui.page === 'home' || ui.page === 'codex') return; goStop(stopOf(ui.page), { cut: true }); },
  setMotion(m) { cams.motion(m); },
  // the hour (Settings): the light changes at once
  setHour(h) { setHour(h); if (getHour() === 'cycle') { CYC.u0 = cycleAt(startHour()); CYC.t0 = now; } stage.setLook(lookNow(), now, true); window.HOUR = getHour(); },
  // (the Court's units are shown in the last of the light, not the dead of night: the model has to read)
  codex(id, side) { const r = codex(id, side || ui.S.side, !!id && id === codexAt), ct = (side || ui.S.side) === 'court'; lightTo = ct ? 1 : -1; evTo = ct ? 1.2 : 1; fogTo = id ? (ct ? 0.35 : 0.6) : 1; return r; },   // (the Court's kinds stand under its trees: a little more exposure)
  train() { if (!trainRunning()) ctx.train.go(now, 0.5); },
  // (a Codex tab opens on its first kind with a finished model: a stand-in is no picture to arrive at)
  hasModel: (k) => hasRig(k) && !UNFINISHED.has(k),
  // (what the card says of a kind's model, asked before the card is filled and the kind framed)
  codexInfo(id) { const h = muster.homes[id && id.startsWith('b:') ? id.slice(2) : id]; return h ? { standin: !h.model, unfinished: h.unfinished } : {}; },
});
BOOT0.api.live = () => false;      // (true once the scene's first frame is drawn)
// the Codex frames its kind in the part of the window the interface leaves open, and again when that changes
ctx.freeRect = () => ui.freeRect();
// ---- turning the Codex's view (owner's note 50): drag in the open part of the view (or the arrow keys) to turn round the
// kind on show and tilt the eye; let go, it runs on and slows; a double-click takes it back (muster.js orbit)
{ const cv = stage.renderer.domElement, inOpen = (e) => { const r = ui.freeRect(), x = e.clientX / innerWidth, y = e.clientY / innerHeight; return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; };
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { if (ui.page !== 'codex' || !codexSel || e.button !== 0 || !inOpen(e)) return;
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (er) { } muster.orbit.grab(); document.body.classList.add('turning'); ui.turned(); });
  cv.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const t = performance.now(), Hh = innerHeight || 1;
    muster.orbit.drag((e.clientX - drag.x) / Hh, (e.clientY - drag.y) / Hh, (t - drag.t) / 1000); drag.x = e.clientX; drag.y = e.clientY; drag.t = t; });
  const up = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; muster.orbit.release(); document.body.classList.remove('turning'); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('dblclick', (e) => { if (ui.page === 'codex' && codexSel && inOpen(e)) muster.orbit.reset(); });
  // (Left and Right turn it, Shift with Up and Down tilts it: Up and Down alone step through the list, Shift with Left and
  // Right through its Units, Buildings and Research)
  addEventListener('keydown', (e) => { if (ui.page !== 'codex' || !codexSel || e.ctrlKey || e.metaKey || e.altKey || (e.target.matches && e.target.matches('input, select, textarea'))) return;
    const k = e.key; if (!e.shiftKey && (k === 'ArrowLeft' || k === 'ArrowRight')) { muster.orbit.push(k === 'ArrowLeft' ? 1.6 : -1.6, 0); ui.turned(); e.preventDefault(); }
    else if (e.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) { muster.orbit.push(0, k === 'ArrowUp' ? 0.9 : -0.9); ui.turned(); e.preventDefault(); e.stopImmediatePropagation(); } }, true); }
addEventListener('menulayout', () => ctx.reframe());
// (the muster measures the kind on show, its table checked and the orbit's fits round it, only while the view stands:
// during a pick's move it would stutter, muster.js work)
ctx.codexStill = () => cams.progress(now) >= 1;
if (qs.get('motion')) ui.S.motion = qs.get('motion');
cams.motion(ui.S.motion);
function trainRunning() { const dt = now - ctx.train.t0; return dt > -2 && dt < 40; }
// (the page the player is on by now, perhaps not the home: opened while the scene was being built)
goStop(stopOf(ui.page)); lightV = lightTo;
stage.setLook(lookNow(), 0, true);
const fadeEl = document.createElement('div'); fadeEl.className = 'cut'; document.body.appendChild(fadeEl);

function frame(t, dt, show = true) {
  now = t; { const w = performance.now(); frameGap = w - lastFrameW; lastFrameW = w; gaps.push(frameGap); if (gaps.length > 30) gaps.shift(); }
  // the light follows the place: quickly while travelling, never in a jump
  const lightMoves = Math.abs(lightTo - lightV) > 1e-3 || Math.abs(evTo - evV) > 1e-3 || Math.abs(fogTo - fogV) > 1e-3;
  if (lightMoves) { fogV += Math.sign(fogTo - fogV) * Math.min(Math.abs(fogTo - fogV), dt * 0.8); lightV += Math.sign(lightTo - lightV) * Math.min(Math.abs(lightTo - lightV), dt * 0.9); evV += Math.sign(evTo - evV) * Math.min(Math.abs(evTo - evV), dt * 0.6); }
  // (in the day's cycle the light changes every frame anyway)
  if (lightMoves || getHour() === 'cycle') stage.setLook(lookNow(), t);
  // (the Codex: the camera held on the kind on show as the player turns round it, muster.js orbitStop)
  if (ui.page === 'codex' && codexSel) { const st = muster.orbitStop(codexSel, t, dt, ui.S.motion === 'reduced'); if (st) cams.follow(st); ui.gauge && ui.gauge(st ? muster.orbit.gauge : null); }
  else if (ui.gauge) ui.gauge(null);
  const fade = cams.update(t, dt);
  fadeEl.style.opacity = fade.toFixed(3);
  stage.shadowAt(cams.cur.t, K.clamp(stage.camera.position.distanceTo(cams.cur.t) * 0.55, 10, 40));
  ui.update(dt);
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
  muster.show(ui.page === 'codex' ? codexSel : null, now, stage.camera);
  greatSolo(ui.page === 'codex' ? codexSel : null);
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
addEventListener('resize', () => { stage.setSize(innerWidth, innerHeight); const s = ui.page !== 'codex' && stopOf(ui.page); cams.refx(ui.focusX(s && s.fxHome ? 'home' : undefined)); });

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
// Every material's program compiled and every texture sent ahead, behind the still and a slice at a time, so neither
// the first frame (it was one stall of 3 to 19 s on a busy machine: sixty programs linked at once) nor the interface
// waits: one object for each material and kind of drawing is compiled, and its program's link waited for there and then
// (getUniforms: the driver links lazily, so without it the wait comes at the first draw), until about 40 ms have gone,
// then the page gets a frame. (renderer.compile, not compileAsync: Firefox has no parallel-compile extension and
// compileAsync blocks there.)
// (the bar through the compiling's share: 0 .. 1 of it)
const WARM = (f, label) => { const s = stepAt('smoothing'); bar((s.w + f * STEPW[s.i + 1][1]) / STEPSUM, label || STEPW[s.i + 1][2]); };
async function warmUp() {
  const r = stage.renderer, seen = new Set(r.info.programs || []), reps = new Map(), texs = new Set();
  const texOf = (m) => { for (const k in m) { const v = m[k]; if (v && v.isTexture) texs.add(v); } for (const k in m.userData || {}) { const v = m.userData[k]; if (v && v.isTexture) texs.add(v); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture) texs.add(v); } };
  stage.scene.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
    for (const m of [].concat(o.material)) { const k = m.uuid + (o.isInstancedMesh ? 'i' : '') + (o.isSkinnedMesh ? 's' : '') + (o.isBatchedMesh ? 'b' : ''); if (!reps.has(k)) { reps.set(k, o); texOf(m); } } });
  // (none compiled until the worker that compiles the kit's big programs first has done (boot.js, warmworker.js):
  // Firefox links every context's programs one after another, so the page's own compile would wait behind the worker's,
  // frozen; until then the page asks nothing of the graphics card and the bar counts the worker's programs. Then the
  // rest, a few milliseconds to a few tens each, and the kit's programs last, each in a slice of its own)
  const big = (o) => [].concat(o.material).some((m) => m.customProgramCacheKey && m.customProgramCacheKey().includes('ba-rig'));
  const all = [...new Set(reps.values())], objs = all.filter((o) => !big(o)).concat(all.filter(big)), nSmall = all.filter((o) => !big(o)).length;
  // (the Codex's framing and its check draw the rigs with the scene's own lights and no clipping planes (muster.js solo,
  // its ground cut a depth-only sheet compiled here with the rest), so they need no programs of their own)
  const T = [...texs].filter((t) => !t.isRenderTargetTexture && !(t.image && t.image.isRenderTarget));
  let i = 0, j = 0, n = 0; const t0 = performance.now(), W = BOOT0.warm; let wDone = false; W.done.then(() => { wDone = true; });
  // (compiled for the target the scene is drawn into, the composer's, not the canvas: a program's tone mapping and
  // colour space follow the target, so programs made for the canvas were all made again at the first frame)
  const target = stage.sceneTarget ? stage.sceneTarget() : null;
  const share = () => 0.45 * (wDone ? 1 : W.k / Math.max(1, W.n)) + 0.2 * Math.min(i, nSmall) / Math.max(1, nSmall) + 0.15 * Math.max(0, i - nSmall) / Math.max(1, objs.length - nSmall) + 0.05 * j / Math.max(1, T.length);
  const tw = performance.now();
  while (!wDone) { WARM(share(), W.n ? `Compiling the light \u00b7 ${W.k} of ${W.n}` : null); await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0))); }
  const waited = Math.round(performance.now() - tw);
  // (the card free again: the sky's light baked, before anything is compiled since every lit program depends on it)
  stage.hold = false; stage.setLook(lookNow(), now, true);
  const baked = await runBakes();
  while (i < objs.length || j < T.length) {
    const t = performance.now(), prevT = r.getRenderTarget(); r.setRenderTarget(target);
    const one = () => { const o = objs[i++]; r.compile(o, stage.camera, stage.scene); for (const p of r.info.programs) if (!seen.has(p)) { seen.add(p); n++; p.getUniforms(); } };
    let did = false;
    while (performance.now() - t < 40) {
      if (i < nSmall) one();
      else if (j < T.length) { try { r.initTexture(T[j]); } catch (e) { } j++; }
      else if (i < objs.length && !did) { one(); break; }   // (a big one in a slice of its own)
      else break;
      did = true;
    }
    r.setRenderTarget(prevT);
    WARM(share());
    await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
  }
  W.close();
  // then the programs only a drawing makes (the shadow pass's depth materials, the passes after the scene's): the scene
  // drawn behind the still with its materials let in a dozen at a time, and the draw waited for each time
  const mats = [...new Set(objs.flatMap((o) => [].concat(o.material)))].filter((m) => m.visible), gl = r.getContext(), px = new Uint8Array(4), p1 = r.info.programs.length;
  mats.forEach((m) => { m.visible = false; });
  // (every mesh casting meanwhile: figures cast only when close, the valley and the street things by the view, and a
  // caster first seen in the tour wanted a shadow program of its own then)
  const casts = []; stage.scene.traverse((o) => { if (o.isMesh && !o.castShadow) { casts.push(o); o.castShadow = true; } });
  // (first with none of them, for the passes' own programs; then a dozen at a time)
  try { for (let k = -1; k < mats.length;) { if (k < 0) k = 0; else for (let c = 0; c < 12 && k < mats.length; c++) mats[k++].visible = true; r.shadowMap.needsUpdate = true; stage.render(now); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); WARM(0.85 + 0.15 * k / mats.length); await new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0))); } }
  finally { mats.forEach((m) => { m.visible = true; }); casts.forEach((o) => { o.castShadow = false; }); }
  return { programs: n, drawn: r.info.programs.length - p1, objects: objs.length, textures: T.length, ms: Math.round(performance.now() - t0), worker: W.ms.join('+'), waited, baked };
}
// (before anything is compiled or sent: cut-outs with mip-aware alpha and, on High, alpha to coverage; every picture
// texture with mipmaps and anisotropic filtering: smooth.js, against the flicker the owner saw)
{ const cut = new Set(); stage.scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (smoothCutout(m, Q === 'high')) cut.add(m); });
  tick('smoothing ' + JSON.stringify(Object.assign({ cutouts: cut.size }, smoothTextures(stage.scene, stage.renderer)))); }
{ const w = await warmUp(); tick('shaders compiled ' + JSON.stringify(w)); }
if (qs.get('page')) { const [p, s] = qs.get('page').split(','); if (s) ui.setSide(s); ui.S.motion = 'reduced'; cams.motion('reduced'); ui.go(p); for (let i = 0; i < 30; i++) frame(now + 0.05, 0.05, false); cams.motion(ui.S.motion = qs.get('motion') || 'full'); }
function loop() { if (manual) return; const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; frame(now + dt, dt); requestAnimationFrame(loop); }
// (a short grace for the vale's own kinds, no longer 3 s: the engine now reserves its detail textures at full size, so a
// kind arriving after the first frame does not re-send them and stall a frame: the wait only delayed the first frame)
await Promise.race([valeEarly, new Promise((r) => setTimeout(r, 300))]); await tick('menu kinds');
// (the menu gone to its stills meanwhile, taking the build for hung (boot.js): the scene stands down)
if (document.body.classList.contains('still')) throw new Error('menu: the scene came after the menu had gone to its stills');
tick('settling frames'); BOOT0.looping = false; frame(now, 0); requestAnimationFrame(loop); rigs.live();
// the hand-over: the scene's loop drives the interface now, and the Codex frames what it shows
BOOT0.api.live = () => true;
if (ui.page === 'codex' && ui.S.codexSel) BOOT0.api.codex(ui.S.codexSel, ui.S.codexTab === 'court' ? 'court' : 'concord');
// The reveal (owner's note 196): the loading screen stands until the live view is drawn and its frames come steadily
// (the first ones after the hand-over still send the last textures and fill the shadow map: a hitch shown to the player
// reads as a stumble), then gives way to it and the interface in one fade. Steady: the last STEADY_N frames each within
// half as long again as their median (and under STEADY_MS, or the machine's own pace where that is slower: a slow
// card draws every frame slowly, evenly); never held longer than STEADY_MAX after the first frame, whatever the
// machine. The screen's own rules (its grace, its least time up) are boot.js unveil's.
const STEADY_N = 8, STEADY_MS = 40, STEADY_MAX = 1400;
function reveal() {
  return new Promise((res) => {
    const t1 = performance.now(), dts = []; let lt = t1, run = 0;
    const step = (t) => {
      dts.push(t - lt); lt = t; if (dts.length > STEADY_N) dts.shift();
      const md = dts.slice().sort((a, b) => a - b)[dts.length >> 1], lim = Math.min(200, Math.max(STEADY_MS, md * 1.5));
      run = dts.length === STEADY_N && dts.every((d) => d <= lim) ? STEADY_N : Math.max(0, dts.length - 1 - dts.map((d) => d > lim).lastIndexOf(true));
      const waited = t - t1, f = Math.max(Math.min(1, run / STEADY_N), Math.min(1, waited / STEADY_MAX));
      within('steady', f);
      if (run < STEADY_N && waited < STEADY_MAX) { requestAnimationFrame(step); return; }
      tick('steady ' + JSON.stringify({ frames: run, ms: Math.round(waited) }));
      // (this load's steps kept for the next one's weights: the time from the step before to each step's tick)
      try { const B = window.BOOT, at = (k) => { const e = B.find((x) => x[0] === k || x[0].startsWith(k + ' ')); return e ? e[1] : null; }, steps = {}; let prev = 0;
        for (const [k] of STEPW) { const t = at(k); if (t != null) { steps[k] = Math.round(t - prev); prev = t; } }
        const lt = at('land'), l0 = at('found'), hn = HEIGHTS.now;
        localStorage.setItem('ba_menu_load', JSON.stringify({ v: 1, steps, heights: hn && lt > l0 ? { f: Math.min(0.98, hn.ms / (lt - l0)), pauses: Math.max(1, hn.pauses) } : HEIGHTS, furnish: PACE.n || PACE.furnish })); } catch (e) { }
      BOOT0.unveil(['live']).then((up) => {
        window.BOOT.push(['revealed', Math.round(performance.now())]); console.log('boot menu revealed ' + Math.round(performance.now() - T0) + ' ms');
        // (the interface could not take the focus while hidden: the home's first item gets it, as ui.go gives it)
        if (ui.page === 'home' && (!document.activeElement || document.activeElement === document.body)) { const it = document.querySelector('#ui .rail .item'); if (it) it.focus({ preventScroll: true }); }
        setTimeout(res, up ? 450 : 0);
      });
    };
    requestAnimationFrame(step);
  });
}
const revealed = reveal();
// (the Codex's kinds readied from a little after the menu is up, whatever page it is on: readyNear above)
revealed.then(() => setTimeout(preload, 1500));
// (The Codex's kinds are readied in the background one step a frame, in frames where the camera stands (preload above):
// loaded all at once they cost the page a few hundred milliseconds each, which on the home page was a hitch every half
// second for a minute.)
tick('first frame');
rigs.settled().then(() => { window.BOOT.push(['all loaded', Math.round(performance.now())]); console.log('boot all loaded ' + Math.round(performance.now() - T0) + ' ms'); });
// Once the menu is idle, the battle's files are fetched into the browser's cache, quietly and one at a time: every
// baked model, its shipped detail layers and the scenery's textures, the faction last chosen first (the game page's
// bakery then reads them from the cache instead of the network, which on a first visit to the site is most of its
// wait behind the loading screen). The game page still holds its clock until all of it is unpacked (game.js loadWait).
const PREFETCH = { n: 0, bytes: 0, done: false };
window.PREFETCH = PREFETCH;
rigs.settled().then(() => new Promise((r) => setTimeout(r, 1500))).then(async () => {
  const V3 = new URL('../../view3d/', location.href), side = ui.S.side, other = side === 'court' ? 'concord' : 'court';
  const order = (f) => (f === side ? 0 : f === other ? 1 : 2);
  const kinds = [...Object.entries(DATA.units), ...Object.entries(DATA.buildings)].sort((a, b) => order(a[1].faction) - order(b[1].faction)).map(([k]) => k);
  const urls = [];
  const lay = await fetch(new URL('baked/layers/manifest.json', V3)).then((r) => r.ok ? r.json() : null).catch(() => null);
  for (const k of kinds) {
    urls.push(new URL('baked/' + k + '.bin', V3).href);
    if (lay) for (const L of Object.values(lay.layers)) if ((L.kinds || [])[0] === k) for (const f of [L.c, L.m, L.al]) if (f) urls.push(new URL('baked/layers/' + f, V3).href);
  }
  const env = await fetch(new URL('env/baked/manifest.json', V3)).then((r) => r.ok ? r.json() : null).catch(() => null);
  if (env) for (const t of Object.values(env.tex || {})) for (const f of [t.file, t.alpha]) if (f) urls.push(new URL('env/baked/' + f, V3).href);
  for (const u of new Set(urls)) {
    if (leavingPage) break;
    try { const r = await fetch(u, { priority: 'low' }); if (r.ok) { PREFETCH.bytes += (await r.arrayBuffer()).byteLength; PREFETCH.n++; } } catch (e) { }
  }
  PREFETCH.done = true;
});
console.log('boot kinds ' + [...rigs.kinds.values()].map((K) => [K.key + (K.kind.source ? '(' + K.kind.source + ')' : '') + ':' + K.kind.wall, K.kind.cpu || 0]).sort((a, b) => b[1] - a[1]).slice(0, 25).map((a) => a.join(':')).join(' ') + ' | total ' + [...rigs.kinds.values()].reduce((a, K) => a + (K.kind.cpu || 0), 0) + ' ms (after the bake) in ' + rigs.kinds.size);
window.SETHOUR = (h) => { setHour(h); if (getHour() === 'cycle') { CYC.u0 = cycleAt(startHour()); CYC.t0 = now; } stage.setLook(lookNow(), now, true); return getHour(); };
// (tools: the cycle put at a point of its loop, u 0 .. 1, and held there or let run: films, the contact sheet)
window.SETCYCLE = (u, run = false) => { setHour('cycle'); CYC.u0 = u; CYC.t0 = now; if (!run) CYC.S = 0; else if (!CYC.S) CYC.S = CYCLE_S; stage.setLook(lookNow(), now, true); return u; };
window.CYCSPEED = (k) => { const u = cycleU(); CYC.S = CYCLE_S / k; CYC.u0 = u; CYC.t0 = now; return CYC.S; };
window.CYCLE = () => ({ u: ((cycleU() % 1) + 1) % 1, S: CYC.S, hour: getHour() }); window.WOOD = forest; window.UI = ui; window.RIGS = rigs; window.MUSTER = muster; window.CAMS = cams; window.STAGE = stage; window.TRAIN = ctx.train; window.HEIGHTAT = H;
window.PREIDLE = () => [Math.round(frameGap), Math.round(gapUsual()), cams.progress(now), muster.orbit.busy, document.hidden];   // (why the readying waits: tools)
window.FILM = { start() { manual = true; }, frame(dt) { frame(now + dt, dt); }, ui, now: () => now };
window.STATS = () => ({ rigs: rigs.stats(), calls: stage.renderer.info.render.calls, tris: stage.renderer.info.render.triangles, forest: forest.stats() });
// frame cost, from a quiet start: n frames of the whole loop (scene, camera, interface), synchronised with the GPU
window.BENCH = (n = 60) => { manual = true; const gl = stage.renderer.getContext(), px = new Uint8Array(4); frame(now + 1 / 60, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const ts = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); frame(now + 1 / 60, 1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - a); }
  manual = false; last = performance.now(); requestAnimationFrame(loop); ts.sort((a, b) => a - b); return { mean: +(ts.reduce((a, b) => a + b) / n).toFixed(2), p50: +ts[n >> 1].toFixed(2), p95: +ts[Math.floor(n * 0.95)].toFixed(2) }; };
window.BOOT_MS = performance.now() - T0;
// (READY once the loading screen has gone: the tools that wait for it take their pictures of the live menu)
revealed.then(() => { window.READY = true; document.body.classList.add("ready"); });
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
window.VIEW = (p, t, side = 'concord', fov = 40, fx = 0.5, light = side === 'court' ? 1 : -1) => { const s = { p: V(...p), t: V(...t), fov, fx, light }; cams.go(s, now); lightTo = lightFor(s); };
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
