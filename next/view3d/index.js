// The 3D view's entry (window.V3), loaded on demand by view3d/boot.js. game.js calls it through V3B.mod:
//   start(G, canvas, { quality })  build the map in 3D for this game (async), then frame(now, dt) every frame
//   stop()                          drop it (another view chosen, the game over)
//   toWorld(mx, my)                 screen (CSS px) -> map px of the ground drawn there (ray against the terrain)
//   toScreen(x, y)                  map px (on the ground) -> screen px
//   pickEnt(wx, wy, ok)             what is drawn under the screen point that gave (wx, wy) (or null: ground rules)
//   inScreenBox(e, d, pad), onScreen(e), minimapFrame(mctx, s)
//   event(ev)                       the snapshot's effect events (forwarded to the effects module)
//   setQuality('auto' | 'high' | 'medium' | 'low'), tier(), timing()
// Units are drawn by view3d/actors.js (the roster) when it exists, else by actors_stub.js; effects by view3d/fx.js
// when it exists, else not at all.
import { drawScale } from './drawscale.js';
import * as THREE from 'three';
import { makeCamera } from './camera.js';
import { makeStage, lightFor } from './stage.js';
import { makeTerrain, fieldInWorker, overlayUniforms, themeOf } from './terrain.js';
import { groundLayers } from './textures.js';
import { makeScenery } from './scenery.js';
import { makeOverlay, unitHeight, bldHeight, AIR_ALT } from './overlay.js';
import * as stub from './actors_stub.js';
import { K, ENV, setRenderer } from './props.js';
import { prepare as envPrepare } from './env/prepare.js';

const T = 32;
// (asked for first, so a module not written yet costs no console error)
async function optional(path) {
  const url = new URL(path, import.meta.url).href;
  try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); if (!r.ok) return null; } catch (e) { return null; }
  try { return await import(url); } catch (e) { console.warn('3D view: ' + path + ' failed to load', e); return null; }
}
const actorsMod = await optional('./actors.js');
const bakeryMod = actorsMod && await optional('./bakery.js');
const fxMod = await optional('./fx.js');

// the running view ({ G, stage, cam, terrain, scenery, actors, overlay, fx, ... }), and the game being built (S0: a
// newer start or a stop drops an older build still in progress)
let S = null, S0 = null;

function makeFog(w, h) {
  const cur = new Float32Array(w * h * 2), data = new Uint8Array(w * h * 2);
  const tex = new THREE.DataTexture(data, w, h, THREE.RGFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return { tex, cur, data, first: true, ver: -1, easing: true,
    // eased toward what the player sees now (a quarter second) and has ever seen; uploaded only when it moved;
    // nothing to do once it has arrived until the page's fog changes (G.fogVer: a new sight from the worker)
    update(G, dt) {
      if (!this.easing && this.ver === G.fogVer) return;
      this.ver = G.fogVer;
      const vis = G.vis, ex = G.explored, n = w * h, k = this.first ? 1 : Math.min(1, dt * 7);
      let moved = false;
      for (let i = 0; i < n; i++) {
        const tv = vis[i] ? 1 : 0, te = ex[i] ? 1 : 0;
        let a = cur[i * 2], b = cur[i * 2 + 1];
        if (a !== tv) { a += (tv - a) * k; if (Math.abs(a - tv) < 0.01) a = tv; cur[i * 2] = a; const v = (a * 255) | 0; if (data[i * 2] !== v) { data[i * 2] = v; moved = true; } }
        if (b !== te) { b += (te - b) * k; if (Math.abs(b - te) < 0.01) b = te; cur[i * 2 + 1] = b; const v = (b * 255) | 0; if (data[i * 2 + 1] !== v) { data[i * 2 + 1] = v; moved = true; } }
      }
      this.first = false;
      this.easing = moved;
      if (moved) tex.needsUpdate = true;
    } };
}

// the top of a thing as drawn (tiles above the ground): the model's own height when the roster has it
// (actors.js's baked kind: its bound's height times the draw scale it is drawn at, its flying height)
function modelOf(kind) { const k = S && S.actors && S.actors.kinds && S.actors.kinds.get(kind); return k && k.kind; }
function flyOf(kind) { const m = modelOf(kind); return m && m.meta && m.meta.fly != null ? m.meta.fly : (actorsMod && actorsMod.FLY[kind]) || AIR_ALT; }
function heightOf(e) {
  const m = modelOf(e.kind);
  if (m && m.bound && m.bound.height) return m.bound.height * (m.drawScale || 1);
  return e.isBld ? bldHeight(e.w) : e.isRes ? 0.4 : unitHeight(D.units[e.kind]);
}
function topOf(e) {
  if (e.isBld) { const p = e.extra && e.extra.p !== undefined ? Math.max(0.15, e.extra.p / 100) : 1; return heightOf(e) * p; }
  // an aircraft: over the model's top where the actors drew it this frame (their height is the model's flying height
  // scaled by its drawn size, and a model that lands flies higher still), else at the model's own flying height
  const a = e.air && S && S.actors.actor ? S.actors.actor(e.id) : null;
  if (a && a.y != null && a.g != null && !a.hidden) return a.y - a.g + heightOf(e);
  return heightOf(e) + (e.air ? flyOf(e.kind) : 0);
}
// how far a model reaches out from its centre, in tiles as drawn (for the overlay: where a flyer's bar goes)
function spanOf(e) { const m = modelOf(e.kind); return m && m.bound && m.bound.radius ? m.bound.radius * (m.drawScale || 1) : e.r / T; }
// what the ground is, in the effects' words (FX.md: grass, earth, dirt, sand, snow, mud, rock, ash, bloom, water)
const FX_SURF = { gravel: 'rock', lava: 'ash', ice: 'snow', bridge: 'rock', water: 'water' };
function fxSurface(x, z) {
  const tx = Math.floor(x), tz = Math.floor(z);
  // (the Bloom over snow is a faint lace on the snow: what a blast throws up there is snow, not the Bloom's green
  // dust, which lay round every hit near a Court base on the snow maps as olive blotches)
  const s0 = S.terrain.surfaceAt(x, z), s = FX_SURF[s0] || s0;
  // (and on a snow map the Bloom's thawed ground is mud: terrain.surfaceAt)
  if (s !== 'snow' && !(s === 'mud' && S.terrain.theme === 'snow') && S.G.bloom && tx >= 0 && tz >= 0 && tx < S.G.w && tz < S.G.h && S.G.bloom[tz * S.G.w + tx]) return 'bloom';
  return s;
}
// tracks in the snow: the page's record (tracks.js: our units' marks, and the enemy's only where the simulation says
// we saw them pass) read for the tiles marked since the last look, each laid as one ground mark (fx.track) where it
// was crossed, turned the way the walker went; the style codes are tracks.js's (boots, paws, hooves, wheel ruts,
// track ruts, the Walker's feet, spider legs, great pads)
const TRACK_TILE = ['BOOT', 'PAW', 'HOOF', 'RUT', 'TREAD', 'WALKER', 'WALKER', 'PAD'];
function prints(now) {
  if (!S.fx || !S.fx.track || !fxMod || typeof TRACKS === 'undefined' || !TRACKS.on || now - (S.trT || 0) < 100) return;
  S.trT = now;
  const { tm, ta, W, H } = TRACKS._cells(), G = S.G, gnow = (G.tick || 0) * 1000 / (G.hz || 30), seen = S.trSeen || (S.trSeen = new Float64Array(W * H).fill(-1e12));
  for (let i = 0; i < W * H; i++) {
    const t = tm[i]; if (t <= seen[i]) continue;
    seen[i] = t; if (gnow - t > 20000) continue;
    const a = ta[i], st = (a >> 4) & 7, sz = Math.max(1, (a >> 7) & 7) / 5, tx = i % W, ty = (i / W) | 0;
    const x = tx + (((a >> 13) & 7) * 4 + 2) / 32, z = ty + (((a >> 16) & 7) * 4 + 2) / 32, hd = (a & 15) / 16 * Math.PI * 2;
    const rut = st === 3 || st === 4, size = rut ? sz * 2.2 : Math.max(0.35, sz * 1.5);
    S.fx.track(x, z, hd, fxMod.DTILE[TRACK_TILE[st]], size, 'snow');
  }
}
// What the snapshot tells the models beyond place and facing (AGENTS.md, snapshot notes): the main gun's target
// (e.tgt) and each mount's (ab.wt, beside ab.wa its heading on the hull) give the barrels' pitch, with our own
// flight heights; fl bit 18 an anti-air gun fitted by research (variant 'aa'); extra.cv a refit under way and
// extra.q what a queue is making (channels 'refit' and 'queue', 0..1, and 'queueKind' as the kind's index).
function pitchTo(e, tid) {
  const t = tid != null && S.G.ents.get(tid); if (!t) return 0;
  const hA = S.terrain.heightAt, x0 = e.x / T, z0 = e.y / T, x1 = t.x / T, z1 = t.y / T;
  const y0 = hA(x0, z0) + (e.air ? flyOf(e.kind) : 0) + heightOf(e) * 0.6, y1 = hA(x1, z1) + (t.air ? flyOf(t.kind) : 0) + heightOf(t) * 0.5;
  return Math.atan2(y1 - y0, Math.max(0.3, Math.hypot(x1 - x0, z1 - z0)));
}
function aimFields(e) {
  if (e.isBld || e.isRes) return;
  e.pitch = e.tgt != null ? pitchTo(e, e.tgt) : 0;
  // whether the main gun's target flies (a Roc stoops on the ground, fights aircraft in the air)
  if (e.tgt != null) { const t = S0 && S0.ents.get(e.tgt); e.aimAir = t ? !!t.air : null; }
  else if (S0 && e.shotT != null && performance.now() - e.shotT < 3000) {
    // a kind whose snapshot row carries no target (the Roc, the Bog Spitter: the simulation sends `tgt` only for
    // turrets and the like): what its last shot was aimed at is the entity nearest where that shot went (e.shotX /
    // e.shotY, from the 'shot' event). Looked up once a shot, kept until the next
    if (e.aimShotT !== e.shotT) {
      let best = null, bd = 1.5 * T * 1.5 * T;
      for (const t of S0.ents.values()) { if (t === e || t.isRes) continue; const dx = t.x - e.shotX, dy = t.y - e.shotY, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = t; } }
      e.aimShotT = e.shotT; e.aimAirShot = best ? !!best.air : null;
    }
    e.aimAir = e.aimAirShot;
  } else e.aimAir = null;
  const ab = e.ab;
  if (ab && Array.isArray(ab.wa)) { e.turrets = ab.wa.map((a) => (e.face || 0) + a); e.pitches = (ab.wt || []).map((t) => pitchTo(e, t)); }
}
// A Mite seen for the first time during play, under one of its owner's aerostats, was just dropped from it: actors
// plays its 'drop' clip from e.dropT (MODELS.md "Dropped units"). Mites already there when the view starts are not.
function dropped(ents, now) {
  const seen = S.seenMites || (S.seenMites = new Set()), first = !S.mitesPrimed;
  for (const e of ents) {
    if (e.kind !== 'mite' || seen.has(e.id)) continue;
    seen.add(e.id);
    if (first || e.dropT) continue;
    for (const c of ents) if (c.owner === e.owner && c.air && c.kind !== 'mite' && D.units[c.kind] && D.units[c.kind].mites && Math.hypot(c.x - e.x, c.y - e.y) < 1.5 * T) { e.dropT = now; break; }
  }
  S.mitesPrimed = true;
  if (seen.size > 400) for (const id of seen) if (!S.G.ents.has(id)) seen.delete(id);
}
const qItem = (e) => { const q = e.extra && e.extra.q; if (!Array.isArray(q) || !q.length) return null; return Array.isArray(q[0]) ? q[0] : q; };
function actorChannel(e, name) {
  if (name === 'refit') { const c = e.extra && e.extra.cv; return c ? (c[1] || 0) / 100 : 0; }
  if (name === 'queue') { const q = qItem(e); return q && q[1] != null ? q[1] / 100 : 0; }
  if (name === 'queueKind') { const q = qItem(e); return q ? Object.keys(D.units).indexOf(q[0]) + 1 : 0; }
  return 0;
}
function actorVariants(e) { return e.fl & (1 << 18) ? ['aa'] : null; }
// what the effects ask the client (FX.md "ctx")
const BLD_MAT = { concord: 'stone', court: 'wood' };
function fxCtx() {
  const mine = ownCtx();
  if (!S.actors.fxCtx) return mine;
  const a = S.actors.fxCtx({ me: mine.me, isAlly, visible: mine.visible, color: mine.color });
  return Object.assign({}, a, {
    ent: (id) => a.ent(id) || mine.ent(id),
    muzzle: (id, w) => a.muzzle(id, w) || mine.muzzle(id, w),   // (w: the shot's weapon, so a multi-weapon model flashes from the gun that fired)
    target: (x, z, tid) => a.target(x, z, tid) || mine.target(x, z, tid),
  });
}
function ownCtx() {
  const G = S.G, hA = S.terrain.heightAt;
  return {
    me: G.me, isAlly,
    ent(id) {
      const e = G.ents.get(id); if (!e) return null;
      const x = e.x / T, z = e.y / T, g = hA(x, z);
      return { x, z, y: g + (e.air ? flyOf(e.kind) : 0), h: e.isRes ? 0.4 : heightOf(e), r: e.isBld ? e.w / 2 : e.r / T, face: e.face || 0 };
    },
    muzzle(id) { const w = S.actors.socket && S.actors.socket(id, 'muzzle'); return w ? [w.x, w.y, w.z] : null; },
    target(x, z, tid) {
      const e = tid != null ? G.ents.get(tid) : null, g = hA(x, z);
      if (!e) return { y: g, mat: 'earth', air: false };
      const info = e.isBld ? D.buildings[e.kind] : D.units[e.kind], tags = (info && info.tags) || [];
      const mat = e.isBld ? (BLD_MAT[info && info.faction] || 'stone') : tags.includes('machine') || tags.includes('mech') ? 'metal' : info && info.faction === 'court' ? 'fey' : 'flesh';
      return { y: g + (e.air ? flyOf(e.kind) : 0) + heightOf(e) * 0.5, mat, air: !!e.air };
    },
    visible: (x, z) => isVisible(x * T, z * T),
    color: (owner) => parseInt(String(myColor(owner)).slice(1, 7), 16) || 0xffffff,
    hasEmitters: () => false,
  };
}

// where the models came from: baked files, the browser's cache, bake workers or the page
function bakeSrc() { const b = bakeryMod && bakeryMod.getBakery().stats; return b ? `bin ${b.bin}, cache ${b.idb}, workers ${b.worker}, page ${b.page}` : 'stand-ins'; }
// The server's messages (game.js showMsg, #msgs at the top centre) are small gold text in the 2D view, where the ground
// behind them is flat and dark; over the 3D view's lit snow and stone they were easy to miss. In 3D each sits on a dark
// plate, larger, and refusals get a red edge. Still at the top, clear of the fight in the middle of the screen.
const MSG_CSS = `
#ui.v3d #msgs div { font-size: 21px; padding: 5px 18px 6px; margin-bottom: 6px; border-radius: 4px;
  background: rgba(18, 13, 8, 0.82); border: 1px solid rgba(201, 162, 90, 0.55); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6); }
#ui.v3d #msgs div.bad { border-color: rgba(255, 120, 90, 0.85); color: #ffb09a; }
#ui.v3d #msgs div.good { border-color: rgba(150, 220, 120, 0.7); }`;
function msgStyle(on) {
  const ui = document.getElementById('ui');
  if (on && !document.getElementById('v3d-msg-css')) { const st = document.createElement('style'); st.id = 'v3d-msg-css'; st.textContent = MSG_CSS; document.head.appendChild(st); }
  if (ui) ui.classList.toggle('v3d', on);
}

async function start(G, canvas, opt = {}) {
  stop();
  S0 = G;
  msgStyle(true);
  const cam = makeCamera();
  const stage = makeStage(canvas, cam.camera);
  const want = opt.quality || 'auto';
  stage.setTier(want === 'auto' ? 'high' : want); stage.detailTier = stage.tierName;   // (actors.js: the detail layers' size)
  const co = G.coop && G.coop.info;
  const map = { w: G.w, h: G.h, ter: G.terrain, lev: G.levels, theme: G.theme, seed: G.seed, tracks: co && co.tracks };
  const ovU = overlayUniforms();
  // (the ground's textures are painted in a worker meanwhile; the map build takes a moment: let the page draw the
  // 2D view's frame first)
  const layers = groundLayers(themeOf(G.theme), 1);
  await new Promise((r) => setTimeout(r, 0));
  const t0 = performance.now();
  const extra = { tracks: co && co.tracks, roads: co && co.roads, overlay: ovU };
  const prog = opt.progress || (() => {});
  prog(0.02, 'terrain');
  const pre = await fieldInWorker(map, extra);
  prog(0.2, 'terrain');
  if (G !== S0) { stage.dispose(); return; }
  const terrain = makeTerrain(stage, map, Object.assign({ pre }, extra));
  const t1 = performance.now();
  setRenderer(stage.renderer);
  const scenery = makeScenery(stage, terrain, map, { blocked: (x, y) => !!(G.blocked && G.blocked[y * G.w + x]) });
  cam.setGround(terrain.heightAt, terrain.hMin, terrain.hMax);
  const fx = fxMod ? fxMod.makeFx(stage, { heightAt: terrain.heightAt, surfaceAt: (x, z) => fxSurface(x, z), data: GAME_DATA }) : null;
  const mk = actorsMod ? actorsMod.makeActors : stub.makeActors;
  const actors = mk(stage, { heightAt: terrain.heightAt, data: GAME_DATA, quality: stage.tierName, teamColor: (o) => myColor(o), me: G.me, isAlly, channels: actorChannel, variants: actorVariants, fx: fx || undefined,
    unitScale: (k) => drawScale(k, D.units) });
  // The view covers its own start: the ground, the fog, the marks and the actors' layer are up as soon as the ground
  // is built (seconds), and start() resolves then, so the page shows the 3D picture (boot.js) and the server's count
  // can begin. The match's kinds (models and stand-ins of both sides' units and buildings, from the bakery: baked
  // files, the browser's cache, else its pool of bake workers) and the theme's trees and rocks go on loading behind
  // it (more()): a unit whose model has not come is a plain disc in its colour on the ground (overlay.js), the props
  // appear when built, and a small mark in the corner says models are still loading. Before, the whole build was
  // waited for, and on a busy machine the server's 15 s wait ran out first: the game began in the old 2D art and
  // turned into another game 45 s later.
  const overlay = makeOverlay(stage, terrain, cam, ovU);
  const fog = makeFog(G.w, G.h);
  stage.setFog(fog.tex, G.w, G.h, G.blind);
  const t3 = performance.now();
  await layers.ready;
  const waitTex = performance.now() - t3;
  if (G !== S0) { for (const o of [overlay, actors, fx, scenery, terrain]) if (o && o.dispose) o.dispose(); stage.dispose(); return; }
  const buildMs = performance.now() - t0;
  S = { G, canvas, stage, cam, terrain, scenery, actors, fx, overlay, fog, quality: want, tod: null, gy: null, bloomVer: -1,
    probe: want === 'auto' ? newProbe() : null, times: [], buildMs, t0, last: performance.now(), load: { props: false, nM: 0, dM: 0, fP: 0 } };
  overlay.hasModel = (k) => !actors.kinds || actors.kinds.has(k);
  stage.onTier.push((n, TT) => { scenery.setTier(TT); if (fx && fx.setQuality) fx.setQuality(n); if (actorsMod && actors.quality) Object.assign(actors.quality, actorsMod.QUALITY[n]); });
  S.gameT = 0; S.lastTick = G.tick; S.tickAt = performance.now();
  if (fx && fx.setQuality) fx.setQuality(stage.tierName);
  scenery.setTier(stage.T);
  resize();
  frame(performance.now(), 0);
  prog(1, 'ground');
  console.info(`3D view: ground up in ${buildMs | 0} ms (heights ${terrain.times.field | 0}, painting ${terrain.times.paint | 0}, meshes ${terrain.times.mesh | 0}, waiting for textures ${waitTex | 0}); ${terrain.tris} ground triangles; models and props loading behind it`);
  more(S, t1);
}
// the rest of the start, behind the picture: the match's models and the props
async function more(s, t1) {
  const { G, stage, actors, scenery, load } = s, live = () => S === s;
  let models = Promise.resolve(), preload = () => {};
  if (actors.preload && actorsMod) {
    const fs = new Set(G.players.map((p) => p && p.faction).filter(Boolean)), kinds = [];
    for (const [k, d] of Object.entries(D.units)) if (!d.faction || fs.has(d.faction)) kinds.push(k);
    for (const [k, d] of Object.entries(D.buildings)) if (!d.faction || fs.has(d.faction)) kinds.push(k);
    // (in order of need: the kinds on the screen are already asked for, by the first frame's sync; then this player's
    // own side, units before buildings as the data lists them, so what the player trains or builds first comes first;
    // then the other sides')
    const mine = G.players[G.me] && G.players[G.me].faction, own = (k) => (D.units[k] || D.buildings[k]).faction === mine;
    const list = [...new Set([...kinds.filter(own), ...actorsMod.MODEL_IDS.filter((k) => kinds.includes(k)), ...kinds])];
    load.nM = list.length;
    // (asked for once the trees and rocks are up: the opening waits for those and for the kinds on the screen, and the
    // rest of the roster, all asked for at once, took the page's time from the props: they came 6 to 13 s later)
    preload = () => { models = Promise.all(list.map((k) => actors.preload([k]).catch((e) => console.warn('3D view: model ' + k, e)).finally(() => { load.dM++; }))); };
  }
  // the theme's trees, rocks and their textures made ready in the environment's workers (or taken from the browser's
  // cache or view3d/env/baked/), so prebuild only has to look them up
  const envSt = await envPrepare(themeOf(G.theme), { renderer: stage.renderer, lods: [1, 2], workers: 3, maxTex: { high: 1024, medium: 512, low: 256 }[stage.tierName] || 512, onProgress: (k) => { load.fP = k * 0.9; } }).catch((e) => { console.warn('3D view: environment prepare', e); return null; });
  if (!live()) return;
  if (envSt) console.info('3D view: environment props ready in ' + (envSt.ms.total | 0) + ' ms (painted ' + envSt.painted + ', baked ' + envSt.baked + ', from cache ' + envSt.fromCache + ', from files ' + envSt.fromFiles + ', ' + envSt.workers + ' workers)');
  await scenery.prebuild((f) => { load.fP = 0.9 + 0.1 * f; });
  if (!live()) return;
  load.props = true; load.fP = 1; scenery.setTier(stage.T);
  const t2 = performance.now();
  preload();
  await models;
  if (!live()) return;
  load.done = true; s.buildMs = performance.now() - s.t0;
  console.info(`3D view: everything loaded in ${s.buildMs | 0} ms (props ${(t2 - t1) | 0}, models ${(performance.now() - t1) | 0} (${bakeSrc()})); ${scenery.nTrees} trees`);
}
function stop() {
  S0 = null;
  msgStyle(false);
  if (!S) return;
  const s = S; S = null;
  for (const k of ['overlay', 'actors', 'fx', 'scenery', 'terrain']) if (s[k] && s[k].dispose) s[k].dispose();
  s.stage.dispose();
}
function resize() {
  if (!S) return;
  const W = innerWidth, H = innerHeight;
  if (S.W === W && S.H === H && S.dpr === devicePixelRatio) return;
  S.W = W; S.H = H; S.dpr = devicePixelRatio;
  S.stage.setSize(W, H);
}

const PLACE_ID = -2e9;    // (the placement ghost's entity: an id no entity or fog memory has)
// the ents the player may see this frame, with the remembered enemy buildings in the fog
function visibleEnts(G) {
  const out = [];
  for (const e of G.ents.values()) {
    if (!entVisible(e)) continue;
    if (!e.isRes && e.col !== myColor(e.owner)) e.col = myColor(e.owner);
    out.push(e);
  }
  for (const [id, g] of G.ghosts) {
    const live = G.ents.get(id);
    if (live && entVisible(live)) continue;
    out.push({ id: -id - 1, kind: g.kind, owner: g.owner, x: g.x, y: g.y, ox: g.ox, oy: g.oy, w: g.w, h: g.w, isBld: true, ghost: true, face: 0, fl: 0, hp: 1, maxhp: 1, extra: null, col: myColor(g.owner) });
  }
  return out;
}

// the camera, from the client's (G.cam is the one camera state): aimed at the smoothed ground height round its
// focus. Also run before every screen <-> map mapping, so a jump of G.cam (the minimap, Backspace, a zoom) counts at once.
function syncCam(dt = 0) {
  const G = S.G, hud = typeof hudPx === 'function' ? hudPx() : 0;
  const z = G.cam.z, tx = (G.cam.x + innerWidth / 2 / z) / T, tz = (G.cam.y + (innerHeight - hud) / 2 / z) / T;
  const gy = S.terrain.coarseAt(tx, tz);
  S.gy = S.gy == null ? gy : S.gy + (gy - S.gy) * Math.min(1, dt * 4);
  S.cam.update(G.cam, innerWidth, innerHeight, hud, S.gy);
}
function frame(now, dt) {
  if (!S) return;
  const G = S.G, st = S.stage, cam = S.cam;
  const f0 = performance.now();
  resize();
  if (OV.tod !== S.tod) { S.tod = OV.tod; st.setLight(lightFor(S.tod, G.theme)); }
  st.time.value = now / 1000;
  // the game's own clock for effects and props (stands still while the game is paused or stalled)
  if (G.tick !== S.lastTick) { S.lastTick = G.tick; S.tickAt = now; }
  const gdt = G.paused || now - S.tickAt > 400 ? 0 : dt;
  S.gameT += gdt;
  ENV.uTime.value = now / 1000; ENV.uNight.value = st.night.value;
  syncCam(dt);
  if (G.vis) S.fog.update(G, dt);
  if (G.bloomVer !== S.bloomVer) { S.bloomVer = G.bloomVer; if (G.bloom) { S.terrain.setBloom(G.bloom); S.scenery.setBloom(G.bloom); } }
  const ents = visibleEnts(G);
  // the Bloom's veins grow from the buildings that spread it (terrain.js / bloom.js), and its tiles ease in and out
  if (G.bloom && S.terrain.bloomTick) {
    const src = []; for (const e of ents) { const d = e.isBld && BLOOM_R(e.kind); if (d && !(e.extra && e.extra.p != null && e.extra.p < 100)) src.push([e.id, e.x / T, e.y / T, (e.w || 2) / 2, d]); }
    S.terrain.setBloomSources(src, G.blocked); S.terrain.bloomTick(Math.min(0.1, dt)); if (S.scenery.bloomGrow) S.scenery.bloomGrow(S.terrain.bloomCur(), S.terrain.bloomBusy());
  }
  // the ground worn round buildings: laid again when the set of buildings seen changes
  { let key = 0, n = 0; for (const e of ents) if (e.isBld) { key = (key * 31 + e.id * 7 + (e.w | 0)) | 0; n++; }
    if (key !== S.wearKey || n !== S.wearN) { S.wearKey = key; S.wearN = n;
      S.terrain.setWear(ents.filter((e) => e.isBld).map((e) => { const x = e.x / T, z = e.y / T, r = (e.w || 2) / 2; return [x - r, z - r, x + r, z + r]; })); } }
  for (const e of ents) aimFields(e);
  dropped(ents, now);
  S.unitsOnly = ents.filter((e) => !e.isRes);
  // the placement ghost: the building's own model where it would stand, once that model is in (actors.js, e.place);
  // until then the overlay's block. Only the model layer gets it: no effects, scenery or ground wear.
  { const pl = S.overlay.placing(now), K = pl && S.actors.kinds ? S.actors.kinds.get(pl.kind) : null;
    S.overlay.placeModel = !!(K && !K.stand);
    if (pl && !K && S.placeAsked !== pl.kind) { S.placeAsked = pl.kind; if (S.actors.preload) Promise.resolve(S.actors.preload([pl.kind])).catch(() => {}); }
    if (S.overlay.placeModel) {
      const g = S.placeE || (S.placeE = { id: PLACE_ID, owner: G.me, isBld: true, face: 0, fl: 0, hp: 1, maxhp: 1, extra: null });
      g.kind = pl.kind; g.place = pl.ok ? 1 : 2; g.owner = G.me; g.col = myColor(G.me);
      g.x = (pl.tx + pl.s / 2) * T; g.y = (pl.ty + pl.s / 2) * T; g.ox = pl.tx; g.oy = pl.ty; g.w = g.h = pl.s;
      S.unitsOnly.push(g);
    } }
  S.actors.sync(S.unitsOnly, now);   // (resources are scenery's)
  S.actors.update(now, dt, cam.camera);
  if (S.fx) { const c = S.ctx || (S.ctx = fxCtx()); S.fx.sync(ents, c); prints(now); S.fx.update(S.gameT, gdt, cam.camera); }
  if (S.load.props) S.scenery.update(cam.st, ents, cam.camera, st.night.value);
  S.overlay.update(now);
  st.fitShadow(cam.groundQuad(S.gy, false), S.terrain.hMin, S.terrain.hMax);
  // (the effects' camera shake, for this picture only: picking keeps the steady camera)
  const shake = S.shakeV || (S.shakeV = new THREE.Vector3());
  shake.set(0, 0, 0); if (S.fx && S.fx.shake) S.fx.shake(shake);
  cam.camera.position.add(shake);
  const r0 = performance.now();
  st.render();
  if (S.probe) S.probe.last = performance.now() - r0;
  cam.camera.position.sub(shake);
  // the marks over the picture, on the 2D canvas above
  const c2 = document.getElementById('view'), ctx = c2.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c2.width, c2.height);
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  S.overlay.drawScreen(ctx, now, topOf, spanOf);
  if (!S.load.done && (!S.load.props || shownWaiting(now))) loadingMark(ctx);
  const ms = performance.now() - f0;
  S.times.push(ms); if (S.times.length > 120) S.times.shift();
  if (S.probe) probe(now, dt);
}
// whether something on the screen is still drawn without its model (checked a few times a second): the rest of the
// roster loads quietly behind the opening, and a mark that said "Loading models" through the first minute of play
// read as a game not ready (play-test, Dec 2026)
function shownWaiting(now) {
  if (now - (S.waitAt || 0) > 250) { S.waitAt = now; S.waitN = S.actors.waiting ? S.actors.waiting().size : 0; }
  return S.waitN > 0;
}
// While models or props are still coming: a small mark at the top left, out of the way of the HUD, on a plate in the
// faction's palette like the rest of the page's panels (style.css "panels round a game")
const LOAD_PAL = { concord: { plate: 'rgba(16,12,9,0.8)', edge: 'rgba(184,147,78,0.75)', ink: '#f3dc9a', bar: '#e0bd6e' },
  court: { plate: 'rgba(5,13,9,0.8)', edge: 'rgba(138,160,140,0.8)', ink: '#d6efb0', bar: '#7dffcf' } };
function loadingMark(ctx) {
  const L = S.load, f = (L.nM ? L.dM / L.nM : 1) * 0.6 + L.fP * 0.4, x = 14, y = 16 + (typeof hudTop === 'number' ? hudTop : 34);
  const g = document.getElementById('game'), P = LOAD_PAL[(g && g.dataset.faction) || 'concord'] || LOAD_PAL.concord;
  ctx.save();
  ctx.font = '600 12px "Alegreya Sans", system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const tw = ctx.measureText('Loading models\u2026 100%').width, w = tw + 58;
  ctx.fillStyle = P.plate; ctx.fillRect(x - 6, y - 11, w, 22);
  ctx.fillStyle = P.edge; ctx.fillRect(x - 6, y - 11, w, 1); ctx.fillRect(x - 6, y + 10, w, 1);
  ctx.fillStyle = P.ink; ctx.fillText('Loading models\u2026 ' + Math.round(f * 100) + '%', x, y);
  ctx.globalAlpha = 0.3; ctx.fillStyle = P.bar; ctx.fillRect(x + tw + 10, y - 1.5, 36, 3);
  ctx.globalAlpha = 1; ctx.fillRect(x + tw + 10, y - 1.5, 36 * f, 3);
  ctx.restore();
}
// Auto quality: what is timed is the 3D pass itself (the render call, then a one-pixel read that waits for the GPU
// to finish it), not the whole frame, so a busy page or machine counts against the GPU as little as can be. It runs
// for the whole game, never while models or props are loading or during the countdown, and never on a frame that
// follows a stall (over 100 ms: a tab switch, a hitch elsewhere). Windows of 10 frames, one window in 6 (the read
// stalls the pipeline, so it is not done on every frame); each window's median is a sample. A step down needs every
// one of the last 8 samples over the tier's budget (high: 14 ms, medium: 22 ms), about 2 s of sustained slowness at 60
// frames a second (a sample every 16 frames);
// a step up needs 80% of the last 16 to say the tier above would take under 90% of its own budget (about 4 s), and
// waits twice as long after each step up that had to be taken back. On a GPU shared with other programs, a few slow
// seconds no longer drop the game to Low for good. A choice made in the menu is kept (boot.js remembers it) and never
// probed.
// What the tier above costs against the one below (UP_COST), measured with the staged fight at 1080p on a GTX 1080
// (dev/fight3d.js's scene, the 3D pass to the GPU's end): 180 units, quiet, High 9.4 ms against Medium 7.3 and Low
// 5.0; 300 units on a busy machine, High 13.5 to 14.7 against Medium 7 to 9.6. The ratio grows with the battle; 1.4
// lies between. A step down needs every one of 8 samples over the budget, so a tier predicted at 90% of it holds. With
// 200 units on a busy machine (load 7) Medium measured 7 to 10 ms after a slow spell (80th percentile 8.3: High
// predicted 11.6) and went back up to High, which then held for two minutes at 9 to 14.6 ms; the old rule (every one of the last 16 on Medium under 6.8 ms) was never met on a machine that
// holds High at 9.4 ms with room to spare, so one slow spell left the game on Medium for good.
const UP_COST = { medium: 1.4, low: 1.5 }, UP_ROOM = 0.9;
const PROBE = { down: { high: 14, medium: 22 }, up: { medium: 14 * UP_ROOM / UP_COST.medium, low: 22 * UP_ROOM / UP_COST.low }, nDown: 8, nUp: 16, every: 6 };
function newProbe() { return { n: -120, ms: [], best: [], upWait: 1, lastUp: -1e9 }; }
function probe(now, dt) {
  const p = S.probe, G = S.G;
  if (G.countdown || !(G.tick > 30) || !S.load.done || G.paused) return;
  if (dt > 0.1) { p.ms = []; p.n = Math.min(p.n, -10); return; }
  p.n++;
  if (p.n < 0) return;
  if (p.ms.length === 0 && p.n % PROBE.every) return;
  const gl = S.stage.renderer.getContext(), t0 = performance.now();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PIX);
  p.ms.push((p.last || 0) + performance.now() - t0);
  if (p.ms.length < 10) return;
  p.best.push(p.ms.slice().sort((a, b) => a - b)[5]); p.ms = []; p.n = 0;
  if (p.best.length > PROBE.nUp * p.upWait) p.best.shift();
  const tier = S.stage.tierName, L = p.best, n = L.length;
  const last = (k) => L.slice(n - k);
  let to = null;
  if (PROBE.down[tier] && n >= PROBE.nDown && Math.min(...last(PROBE.nDown)) > PROBE.down[tier]) to = tier === 'high' ? 'medium' : 'low';
  else if (PROBE.up[tier] && n >= PROBE.nUp * p.upWait && last(PROBE.nUp * p.upWait).sort((a, b) => a - b)[Math.floor(PROBE.nUp * p.upWait * 0.8)] < PROBE.up[tier]) to = tier === 'low' ? 'medium' : 'high';
  if (!to) return;
  const m = (L.reduce((a, b) => a + b, 0) / n).toFixed(1);
  // (a step down soon after a step up: that tier was too much after all, so the next try waits longer)
  const down = tier === 'high' || to === 'low';
  if (!down) p.lastUp = now; else if (now - p.lastUp < 60000) p.upWait = Math.min(8, p.upWait * 2);
  S.stage.setTier(to);
  p.best = []; p.n = -60;
  console.info(`3D view: quality probe ${m} ms for the 3D pass at ${tier} -> ${to}`);
}
const PIX = new Uint8Array(4);

// ---- input mappings
function toWorld(mx, my) { if (!S) return [0, 0]; syncCam(); return S.cam.toWorld(mx, my); }
function toScreen(x, y) { if (!S) return [0, 0]; syncCam(); const tx = x / T, tz = y / T, p = S.cam.project(tx, S.terrain.heightAt(tx, tz), tz); return [p[0], p[1]]; }
// what is drawn under a screen point: aircraft first, then ground units (by their bodies), then buildings and
// resources (by their blocks)
function pickEnt(wx, wy, ok) {
  if (!S) return undefined;
  const sp = S.cam.screenOf(wx, wy);
  if (!sp) return undefined;
  const ray = S.cam.rayAt(sp[0], sp[1]), o = ray.origin, d = ray.direction, hA = S.terrain.heightAt;
  let best = null, bt = 1e9;
  const tryCyl = (e, r, y0, y1) => {
    // the ray against an upright cylinder round the unit
    const cx = e.x / T, cz = e.y / T, ox = o.x - cx, oz = o.z - cz;
    const a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r, disc = b * b - 4 * a * c;
    if (disc < 0) return;
    for (const t of [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)]) {
      const y = o.y + d.y * t;
      if (y >= y0 && y <= y1 && t < bt) { bt = t; best = e; return; }
    }
    // through the top cap
    const t = (y1 - o.y) / d.y, x = o.x + d.x * t - cx, z = o.z + d.z * t - cz;
    if (t > 0 && x * x + z * z <= r * r && t < bt) { bt = t; best = e; }
  };
  const ents = [...G.ents.values()].filter((e) => ok(e));
  for (const e of ents) if (e.air) { const y = hA(e.x / T, e.y / T) + flyOf(e.kind); tryCyl(e, e.r / T + 0.15, y - 0.2, y + heightOf(e) + 0.1); }
  if (best) return best;
  for (const e of ents) if (!e.isBld && !e.isRes && !e.air) { const y = hA(e.x / T, e.y / T); tryCyl(e, e.r / T + 0.1, y - 0.1, y + heightOf(e) + 0.05); }
  if (best) return best;
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const e of ents) if (e.isBld || e.isRes) {
    const y = hA(e.x / T, e.y / T), top = e.isRes ? 0.5 : topOf(e);
    box.min.set(e.ox + 0.1, y - 0.3, e.oy + 0.1); box.max.set(e.ox + e.w - 0.1, y + top, e.oy + e.h - 0.1);
    if (ray.intersectBox(box, v)) { const t = v.distanceTo(o); if (t < bt - (e.kind === 'vent' ? -0.5 : 0)) { bt = t; best = e; } }
  }
  if (best && best.kind === 'vent') { const p = [...G.ents.values()].find((o2) => o2.kind === 'pump' && o2.ox === best.ox && o2.oy === best.oy && entVisible(o2)); if (p) return p; }
  return best;
}
const P = [0, 0, 0];
function screenAt(e) { const x = e.x / T, z = e.y / T; return S.cam.project(x, S.terrain.heightAt(x, z) + topOf(e) * 0.5, z, P); }
function inScreenBox(e, d, pad) {
  if (!S) return false;
  const p = screenAt(e), k = Math.max(4, pad * S.cam.st.W / 1000);
  return p[2] < 1 && p[0] + k >= Math.min(d.x0, d.x1) && p[0] - k <= Math.max(d.x0, d.x1) && p[1] + k >= Math.min(d.y0, d.y1) && p[1] - k <= Math.max(d.y0, d.y1);
}
function onScreen(e) { if (!S) return false; const p = screenAt(e); return p[2] < 1 && p[0] > -10 && p[1] > -10 && p[0] < innerWidth + 10 && p[1] < innerHeight - hudPx() + 10; }
// the minimap's camera frame: the ground the play area shows, a trapezoid
function minimapFrame(mctx, s) {
  if (!S) return;
  const q = S.cam.groundQuad(S.gy, true);
  mctx.beginPath(); q.forEach(([x, z], i) => { const px = x * T * s, py = z * T * s; i ? mctx.lineTo(px, py) : mctx.moveTo(px, py); }); mctx.closePath();
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1; mctx.stroke();
}
// (the actors hear events too: a model may read them, as the Siege Mortar lays its barrel onto where its last shell went)
function event(ev) { if (S && S.actors && S.actors.event) S.actors.event(ev); if (S && S.fx) S.fx.event(ev, S.ctx || (S.ctx = fxCtx())); }
// the snapshot's Thornwalls (fd)
function fields(fd) { if (S && S.fx && S.fx.fields) S.fx.fields(fd); }
function setQuality(q) {
  if (!S) return;
  S.quality = q;
  if (q === 'auto') { S.probe = newProbe(); S.stage.setTier('high'); } else { S.probe = null; S.stage.setTier(q); }
  S.stage.detailTier = S.stage.tierName;
  S.W = 0; resize();
}
function tier() { return S ? S.stage.tierName : null; }
// For the game page's loading screen (game.js openingWait, launch.js): how many things the view knows (n), the kinds of
// what the player can see that are not drawn yet, whether the theme's trees and rocks are up (and how far they are,
// fP), and the whole load's progress (f, 0..1, as the corner mark counts it)
function opening() {
  if (!S) return null;
  const L = S.load, w = S.actors.waiting ? [...S.actors.waiting()] : [];
  return { n: S.unitsOnly ? S.unitsOnly.length : 0, wait: w, props: !!L.props, fP: L.fP, done: !!L.done, f: (L.nM ? L.dM / L.nM : 1) * 0.6 + L.fP * 0.4 };
}
function timing() {
  if (!S) return null;
  const a = S.times.slice().sort((x, y) => x - y), r = S.stage.renderer.info;
  return { avg: +(a.reduce((p, c) => p + c, 0) / Math.max(1, a.length)).toFixed(2), p95: +(a[Math.floor(a.length * 0.95)] || 0).toFixed(2), tier: S.stage.tierName,
    calls: S.stage.stats && S.stage.stats.calls, tris: S.stage.stats && S.stage.stats.tris, totalCalls: r.render.calls, buildMs: S.buildMs | 0, actors: S.actors.stats() };
}
// a building's Bloom reach (tiles) from the data, or 0
const BLOOM_R = (kind) => { const D = globalThis.GAME_DATA, b = D && D.buildings && D.buildings[kind]; return (b && b.bloom) || 0; };
export const V3 = { start, stop, frame, toWorld, toScreen, pickEnt, inScreenBox, onScreen, screenAt: (e) => (S ? [...screenAt(e)] : null), minimapFrame, event, fields, setQuality, tier, timing, opening, get S() { return S && S.load.done ? S : null; }, loading: () => !!(S && !S.load.done) };   // (V3.S, for the dev tools, once everything is loaded)
window.V3 = V3;
