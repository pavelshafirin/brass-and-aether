// The 3D view's entry (window.V3), loaded on demand by view3d/boot.js. game.js calls it through V3B.mod:
//   start(G, canvas, { quality })  build the map in 3D for this game (async), then frame(now, dt) every frame
//   stop()                          drop it (another view chosen, the game over)
//   toWorld(mx, my)                 screen (CSS px) -> map px of the ground drawn there (ray against the terrain)
//   toScreen(x, y)                  map px (on the ground) -> screen px
//   pickEnt(wx, wy, ok)             what is drawn under the screen point that gave (wx, wy) (or null: ground rules)
//   inScreenBox(e, d, pad), onScreen(e), minimapFrame(mctx, s)
//   event(ev)                       the snapshot's effect events (forwarded to the effects module)
//   setQuality('auto' | 'high' | 'medium' | 'low'), tier(), timing()
//   prepare(kinds, onProgress)      a promise that settles when this battle's view is wholly ready for play: every
//                                   model of the players' sides, the map's neutral works, a mission's own kinds and
//                                   any `kinds` given (ids), the trees and rocks, the models' detail layers, and the
//                                   warm-up that compiles every shader program the battle can use (warmUp below).
//                                   onProgress(f, what) is called as it goes (f 0..1). The page waits for it behind
//                                   its loading screen before it tells the server it is ready: after it nothing is
//                                   compiled or loaded in play. Called before start(), it waits for the start too.
// Units are drawn by view3d/actors.js (the roster) when it exists, else by actors_stub.js; effects by view3d/fx.js
// when it exists, else not at all.
import { drawScale } from './drawscale.js';
import * as THREE from 'three';
import { makeCamera, TURN_DEG } from './camera.js';
import { makeStage, lightFor } from './stage.js';
import { makeTerrainSliced, fieldInWorker, overlayUniforms, themeOf } from './terrain.js';
import { groundLayers } from './textures.js';
import { makeScenery } from './scenery.js';
import { makeOverlay, unitHeight, bldHeight, AIR_ALT } from './overlay.js';
import * as stub from './actors_stub.js';
import { K, ENV, setRenderer, builtParts, dress } from './props.js';
import { bloomRenderer } from './bloom.js';   // (n-quad: the veins' picture written in parts)
import { sendRects } from './upload.js';
import { prepare as envPrepare } from './env/prepare.js';
import { makeNightGlow } from './nightglow.js';   // [n-fx]

const T = 32;
// (asked for first, so a module not written yet costs no console error)
async function optional(path) {
  const url = new URL(path, import.meta.url).href;
  try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); if (!r.ok) return null; } catch (e) { return null; }
  try { return await import(url); } catch (e) { console.warn('3D view: ' + path + ' failed to load', e); return null; }
}
// ?hitch: the dev recorder of long frames and memory (view3d/hitch.js, dev/hitch3d.js); not loaded otherwise
const HITCH = /[?&]hitch\b/.test(location.search) ? await import('./hitch.js') : null;
// (the next animation frame, then out of it: what follows runs after the frame is drawn)
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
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
    // (only the rows that changed are sent, sendRows: the whole texture went up nearly every frame while units walked)
    update(G, dt, renderer) {
      if (!this.easing && this.ver === G.fogVer) return;
      this.ver = G.fogVer;
      const vis = G.vis, ex = G.explored, k = this.first ? 1 : Math.min(1, dt * 7);
      // (the texels that moved, by blocks of 16 x 16; each row of blocks sent as rectangles over its runs of changed
      // blocks: sight changes at the rims of the moving units' circles, a small part of the map, but rows or spans
      // joined across the map took most of it every frame)
      const BW = Math.ceil(w / 16), dirty = this.dirty || (this.dirty = new Uint8Array(BW * Math.ceil(h / 16)));
      let moved = false;
      for (let y = 0; y < h; y++) {
        const by = (y >> 4) * BW;
        for (let x = 0, i = y * w; x < w; x++, i++) {
          const tv = vis[i] ? 1 : 0, te = ex[i] ? 1 : 0;
          let a = cur[i * 2], b = cur[i * 2 + 1];
          if (a === tv && b === te) continue;
          let ch = false;
          if (a !== tv) { a += (tv - a) * k; if (Math.abs(a - tv) < 0.01) a = tv; cur[i * 2] = a; const v = (a * 255) | 0; if (data[i * 2] !== v) { data[i * 2] = v; ch = true; } }
          if (b !== te) { b += (te - b) * k; if (Math.abs(b - te) < 0.01) b = te; cur[i * 2 + 1] = b; const v = (b * 255) | 0; if (data[i * 2 + 1] !== v) { data[i * 2 + 1] = v; ch = true; } }
          if (ch) { dirty[by + (x >> 4)] = 1; moved = true; }
        }
      }
      const rects = [];
      if (moved) for (let r = 0, BH = Math.ceil(h / 16); r < BH; r++) for (let c = 0; c < BW; c++) {
        if (!dirty[r * BW + c]) continue;
        let e = c; while (e + 1 < BW && dirty[r * BW + e + 1]) e++;
        for (let q = c; q <= e; q++) dirty[r * BW + q] = 0;
        const x0 = c * 16, y0 = r * 16; rects.push(x0, y0, Math.min(w, (e + 1) * 16) - x0, Math.min(h, y0 + 16) - y0); c = e;
      }
      this.first = false;
      this.easing = moved;
      if (moved && !sendRects(renderer, tex, rects)) tex.needsUpdate = true;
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
// we saw them pass) read for the tiles marked since the last look, each laid as the prints of the walker's way through
// that tile (fx.trackCell: at the kind's stride and size, turned the way it went)
function prints(now) {
  if (!S.fx || !S.fx.track || !fxMod || typeof TRACKS === 'undefined' || !TRACKS.on || now - (S.trT || 0) < 100) return;
  S.trT = now;
  const { tm, ta, W, H } = TRACKS._cells(), G = S.G, gnow = (G.tick || 0) * 1000 / (G.hz || 30), seen = S.trSeen || (S.trSeen = new Float64Array(W * H).fill(-1e12));
  for (let i = 0; i < W * H; i++) {
    const t = tm[i]; if (t <= seen[i]) continue;
    seen[i] = t; if (gnow - t > 20000) continue;
    S.fx.trackCell(i % W, (i / W) | 0, ta[i], (gnow - t) / 1000);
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
  // (into arrays kept on the entity: two new arrays per gunned unit per frame before)
  if (ab && Array.isArray(ab.wa)) {
    const tu = e.turrets && e.turrets.length === ab.wa.length ? e.turrets : (e.turrets = new Array(ab.wa.length));
    for (let i = 0; i < tu.length; i++) tu[i] = (e.face || 0) + ab.wa[i];
    const wt = ab.wt || [], pi = e.pitches && e.pitches.length === wt.length ? e.pitches : (e.pitches = new Array(wt.length));
    for (let i = 0; i < pi.length; i++) pi[i] = pitchTo(e, wt[i]);
  }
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
    // (w: the shot's weapon, so a multi-weapon model flashes from the gun that fired; tx, tz: the target's place, so a
    //  model whose barrels of one weapon point apart (the Landship's two flame sponsons) fires from the one facing it.
    //  [fig13] They were dropped here, and the sponsons took turns: every other jet left the far side across the hull)
    muzzle: (id, w, tx, tz) => a.muzzle(id, w, tx, tz) || mine.muzzle(id, w),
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
  // (a new context, after a lost one or a switch of view: the detail arrays' bytes, let go after the last warm-up, are
  // asked for again, rig.js releaseDetail)
  import('./rig.js').then((m) => { if (m.detailRefill) m.detailRefill(); }).catch(() => {});
  const cam = makeCamera();
  const stage = makeStage(canvas, cam.camera);
  if (HITCH) HITCH.attachStage(stage);
  const want = opt.quality || 'auto';
  // (the session's profile: what selects shader programs, fixed for the battle; 'auto' begins at High and its steps
  // during play change only what needs no new program: stage.js)
  stage.fixProfile(want === 'auto' ? 'high' : want); stage.detailTier = stage.tierName;   // (actors.js: the detail layers' size)
  const co = G.coop && G.coop.info;
  const map = { w: G.w, h: G.h, ter: G.terrain, lev: G.levels, theme: G.theme, seed: G.seed, tracks: co && co.tracks };
  const ovU = overlayUniforms();
  // (the ground's textures are painted in a worker meanwhile; the map build takes a moment: let the page draw the
  // 2D view's frame first)
  const layers = groundLayers(themeOf(G.theme), 1);
  // (the theme's trees and rocks begin now, in their workers, beside the ground's: they were begun only once the ground
  // was up, and on a first visit their painting is the longest part of the loading; more() waits for them)
  const envFP = { k: 0 };
  const envP = envPrepare(themeOf(G.theme), { renderer: stage.renderer, lods: [1, 2], workers: 3, maxTex: { high: 1024, medium: 512, low: 256 }[stage.tierName] || 512, onProgress: (k) => { envFP.k = k; if (S && S.G === G) { S.load.fP = k * 0.9; S.load.pw = 'textures'; } } })
    .catch((e) => { console.warn('3D view: environment prepare', e); return null; });
  await new Promise((r) => setTimeout(r, 0));
  const t0 = performance.now();
  const extra = { tracks: co && co.tracks, roads: co && co.roads, overlay: ovU };
  const prog = opt.progress || (() => {});
  prog(0.02, 'terrain');
  const pre = await fieldInWorker(map, extra);
  prog(0.2, 'terrain');
  if (G !== S0) { stage.dispose(); return; }
  // (the ground's meshes built in slices with frames between them, and a frame between each part of the view after
  // it: the loading screen's bar and the page go on moving, where the whole of it was one freeze of 1.5 to 3 s)
  const terrain = await makeTerrainSliced(stage, map, Object.assign({ pre }, extra));
  if (G !== S0) { terrain.dispose(); stage.dispose(); return; }
  const t1 = performance.now(), parts = {}, step = async (name, f) => { const t = performance.now(), v = f(); parts[name] = Math.round(performance.now() - t); await nextFrame(); return v; };
  await nextFrame();
  setRenderer(stage.renderer); bloomRenderer(stage.renderer);
  const scenery = await step('scenery', () => makeScenery(stage, terrain, map, { blocked: (x, y) => !!(G.blocked && G.blocked[y * G.w + x]) }));
  cam.setGround(terrain.heightAt, terrain.hMin, terrain.hMax);
  const fx = await step('fx', () => fxMod ? fxMod.makeFx(stage, { sliced: true, bloom: terrain.shared, heightAt: terrain.heightAt, surfaceAt: (x, z) => fxSurface(x, z), data: GAME_DATA }) : null);
  const mk = actorsMod ? actorsMod.makeActors : stub.makeActors;
  // (the models' detail arrays made with room for the layers the match's kinds bring, about 2.45 a kind, measured: 162
  // for the 66 kinds of a Concord and Court match; outgrown, they were made anew and sent again halfway through the
  // load: rig.js reserveDetail)
  if (RIGM && RIGM.reserveDetail && actorsMod) RIGM.reserveDetail(Math.ceil(matchKinds(G).length * 2.6) + 8);
  const actors = await step('actors', () => mk(stage, { heightAt: terrain.heightAt, data: GAME_DATA, quality: stage.tierName, teamColor: (o) => myColor(o), me: G.me, isAlly, channels: actorChannel, variants: actorVariants, fx: fx || undefined,
    unitScale: (k) => drawScale(k, D.units) }));
  // The view covers its own start: the ground, the fog, the marks and the actors' layer are up as soon as the ground
  // is built (seconds), and start() resolves then, so the page shows the 3D picture (boot.js) and the server's count
  // can begin. The match's kinds (models and stand-ins of both sides' units and buildings, from the bakery: baked
  // files, the browser's cache, else its pool of bake workers) and the theme's trees and rocks go on loading behind
  // it (more()): a unit whose model has not come is a plain disc in its colour on the ground (overlay.js), the props
  // appear when built, and a small mark in the corner says models are still loading. Before, the whole build was
  // waited for, and on a busy machine the server's 15 s wait ran out first: the game began in the old 2D art and
  // turned into another game 45 s later.
  const overlay = await step('overlay', () => makeOverlay(stage, terrain, cam, ovU));
  if (G !== S0) { for (const o of [overlay, actors, fx, scenery, terrain]) if (o && o.dispose) o.dispose(); stage.dispose(); return; }
  const fog = makeFog(G.w, G.h);
  stage.setFog(fog.tex, G.w, G.h, G.blind);
  const t3 = performance.now();
  await layers.ready;
  const waitTex = performance.now() - t3;
  if (G !== S0) { for (const o of [overlay, actors, fx, scenery, terrain]) if (o && o.dispose) o.dispose(); stage.dispose(); return; }
  const buildMs = performance.now() - t0;
  S = { G, canvas, stage, cam, terrain, scenery, actors, fx, overlay, fog, quality: want, tod: null, gy: null, bloomVer: -1, ready: readyOf(G),
    probe: want === 'auto' ? newProbe() : null, times: [], buildMs, t0, last: performance.now(), load: { props: false, nM: 0, dM: 0, fP: envFP.k * 0.9 }, envP };
  overlay.hasModel = (k) => !actors.kinds || actors.kinds.has(k);
  // [n-fx] the pools of light on the ground at dusk and night (nightglow.js; ?nightglow=0: none, to measure them)
  if (!/[?&]nightglow=0\b/.test(location.search) && terrain.setNightGlow) { S.nightGlow = makeNightGlow(G.w, G.h, { heightAt: terrain.heightAt }); terrain.setNightGlow(S.nightGlow.tex); }
  if (HITCH) { HITCH.attach(S); Promise.all([import('./gpumem.js'), import('./rig.js')]).then(([gm, RIG]) => HITCH.modules({ gpuMemory: gm.gpuMemory, RIG, bakery: bakeryMod })); }
  stage.onTier.push((n, TT) => onTier(S, n, TT));
  S.gameT = 0; S.lastTick = G.tick; S.tickAt = performance.now();
  if (fx && fx.setQuality) fx.setQuality(stage.tierName);
  if (actorsMod && actors.quality) Object.assign(actors.quality, actorsMod.QUALITY[stage.tierName], { shadows: !!stage.T.shadows });
  scenery.setTier(stage.T);
  resize();
  frame(performance.now(), 0);
  prog(1, 'ground');
  console.info(`3D view: ground up in ${buildMs | 0} ms (heights ${terrain.times.field | 0}, painting ${terrain.times.paint | 0}, meshes ${terrain.times.mesh | 0}, waiting for textures ${waitTex | 0}; its longest slice ${terrain.slices.longest} ms (${terrain.slices.where}) of ${terrain.slices.pauses + 1}; then scenery ${parts.scenery}, effects ${parts.fx}, actors ${parts.actors}, overlay ${parts.overlay}); ${terrain.tris} ground triangles; models and props loading behind it`);
  more(S, t1);
}
// the match's kinds: the players' factions, the map's neutral works, and in a co-op mission its enemy's own kinds
function matchKinds(G) {
  const fs = new Set(G.players.map((p) => p && p.faction).filter(Boolean).concat(['neutral'], G.coop ? ['syndicate'] : [])), kinds = [];
  for (const [k, d] of Object.entries(D.units)) if (!d.faction || fs.has(d.faction)) kinds.push(k);
  for (const [k, d] of Object.entries(D.buildings)) if (!d.faction || fs.has(d.faction)) kinds.push(k);
  return kinds;
}
// the rest of the start, behind the picture: the match's models and the props
async function more(s, t1) {
  const { G, stage, actors, scenery, load } = s, live = () => S === s;
  let models = Promise.resolve(), preload = () => {};
  if (actors.preload && actorsMod) {
    const kinds = matchKinds(G);
    // (in order of need: the kinds on the screen are already asked for, by the first frame's sync; then this player's
    // own side, units before buildings as the data lists them, so what the player trains or builds first comes first;
    // then the other sides')
    const mine = G.players[G.me] && G.players[G.me].faction, own = (k) => (D.units[k] || D.buildings[k]).faction === mine;
    const list = [...new Set([...kinds.filter(own), ...actorsMod.MODEL_IDS.filter((k) => kinds.includes(k)), ...kinds])];
    load.nM = list.length;
    // (asked for at once, beside the trees and rocks: the clock now waits for all of it (game.js loadWait), so what
    // counts is when the last thing is in, not when the props are)
    preload = () => { models = Promise.all(list.map((k) => actors.preload([k]).catch((e) => console.warn('3D view: model ' + k, e)).finally(() => { load.dM++; }))); };
  }
  // the theme's trees, rocks and their textures made ready in the environment's workers (or taken from the browser's
  // cache or view3d/env/baked/), so prebuild only has to look them up
  preload();
  const envSt = await s.envP;
  if (!live()) return;
  if (envSt) console.info('3D view: environment props ready in ' + (envSt.ms.total | 0) + ' ms (painted ' + envSt.painted + ', baked ' + envSt.baked + ', from cache ' + envSt.fromCache + ', from files ' + envSt.fromFiles + ', ' + envSt.workers + ' workers)');
  const tPb = performance.now();
  // (with the counts for the loading screen: the props built n of m, then the map's chunks merged n of m)
  await scenery.prebuild((f, n, m, what) => { load.fP = 0.9 + 0.05 * f; load.pw = what; load.pn = n; load.pm = m; });
  s.prebuildMs = performance.now() - tPb;
  // (the environment maps of every hour, so the change to dusk or night in play does not make them: stage.js)
  if (stage.prepareLights) stage.prepareLights(['day', 'dusk', 'night'].map((t) => lightFor(t, G.theme)));
  if (!live()) return;
  // (the props' programs a few a frame, out of sight, before any is shown: shown at once, their first frame compiled
  // some forty programs, 0.5 to 0.8 s with the loading screen frozen; and the clock already running, warmNow, a
  // freeze in play)
  await warmPartsLate(s, (f, n, m) => { load.fP = 0.95 + 0.049 * f; load.pw = 'shaders'; load.pn = n; load.pm = m; });
  if (!live()) return;
  // (the effects' atlases, painted in steps meanwhile: fx.js sliced)
  if (s.fx && s.fx.ready) { load.pw = 'effects'; load.pn = load.pm = 0; await s.fx.ready; }
  if (!live()) return;
  load.props = true; load.fP = 1; scenery.setTier(stage.T);
  const t2 = performance.now();
  await models;
  if (!live()) return;
  // the models' detail layers (painted in workers as the kinds came: a layer still away is drawn plain meanwhile)
  const t3 = performance.now();
  while (!detailIn() && performance.now() - t3 < DETAIL_WAIT && live()) await new Promise((r) => setTimeout(r, 50));
  if (!live()) return;
  load.layers = true;
  // (the warm-up holds the page for a second or several: the loading screen first says so and shows its share)
  load.warming = true;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (!live()) return;
  const t4 = performance.now();
  // (after the cap, warmNow, the clock has started: what came since is warmed a kind a frame, out of sight, not in one
  // frame that holds the battle)
  const w = s.load.early ? await warmLate(s, s.load.early) : await warmLoad(s);
  load.warming = false;
  if (!live()) return;
  load.done = true; s.buildMs = performance.now() - s.t0;
  console.info(`3D view: everything loaded in ${s.buildMs | 0} ms (props ${(t2 - t1) | 0} of which their build ${s.prebuildMs | 0} and the merged scenery ${scenery.prepStats ? scenery.prepStats.ms + ' ms, ' + scenery.prepStats.MB + ' MB on the GPU' : '-'}, models ${(t3 - t1) | 0} (${bakeSrc()}), detail layers ${(t4 - t3) | 0}, warm-up ${w.ms | 0} ms: ${w.programs} programs compiled, ${w.total} in all, detail arrays' ${w.freed | 0} MB let go on the page); ${scenery.nTrees} trees`);
  s.ready.done();
}

// ---- the battle's warm-up and readiness (with the quality logic: stage.js's profile)
// Every shader program the battle can use is compiled behind the loading screen, once everything is loaded: three.js
// compiles a program synchronously the first time something is drawn with it, and in play that was a freeze of 0.2 s
// a program on a quiet machine, seconds on a busy one, in bursts of tens (dev/hitch3d.js: 43 of 103 programs made
// after the clock in a 2-player first visit, 105 of 137 with 4 players). One frame is drawn with: one instance of
// every kind loaded in every role and level of detail (actors.warm), every prop material built (trees, rocks,
// undergrowth, seams and vents, the Bloom's plants) as an instanced and as a plain mesh throwing shadows, and every
// object in the scene shown with frustum culling off (the effects' particles, decals, cocoons and roots, the overlay's
// rings, lines and placement block, water, lava, the ground's skirt), with its shadow pass, the fog of war and the
// whole post chain. (renderer.compileAsync is not used: in Firefox it blocked as long and longer, commit 1dd0c0f.)
// Then every program is pinned (pinPrograms), so one whose materials are disposed and made again in play (a rebuilt
// pass, a refilled batch) is found in three.js's cache instead of compiled anew.
const DETAIL_WAIT = 20000;
let RIGM = null;
import('./rig.js').then((m) => { RIGM = m; }).catch(() => {});
function detailIn() { return !RIGM || !RIGM.detailReady || RIGM.detailReady(); }
// the props' materials, each once as an instanced and as a plain (merged) mesh at (x, y, z): a group to add to the scene
function warmParts(x, y, z) {
  const tmp = new THREE.Group(), seen = new Set(), m4 = new THREE.Matrix4().makeTranslation(x, y, z);
  for (const part of builtParts()) {
    if (!part || !part.material || !part.geometry) continue;
    const ca = part.geometry.attributes.color, k = part.material.uuid + '|' + (part.depthMaterial ? part.depthMaterial.uuid : '') + '|' + (ca ? ca.itemSize : 0);
    if (seen.has(k)) continue;
    seen.add(k);
    const im = dress(new THREE.InstancedMesh(part.geometry, part.material, 1), part); im.setMatrixAt(0, m4);
    const pm = dress(new THREE.Mesh(part.geometry, part.material), part); pm.position.set(x, y, z);
    for (const o of [im, pm]) { o.castShadow = true; o.frustumCulled = false; tmp.add(o); }
  }
  return tmp;
}
function warmUp(s) {
  return new Promise((res) => {
    const { stage, actors, terrain, cam } = s, scene = stage.scene, r = stage.renderer, t0 = performance.now(), p0 = (r.info.programs || []).length;
    const x = cam.st.tx, z = cam.st.tz, y = terrain.heightAt(x, z);
    const tmp = warmParts(x, y, z);
    scene.add(tmp);
    if (actors.warm) actors.warm(x, y, z);
    if (s.overlay && s.overlay.warm) s.overlay.warm();
    // the frame: everything shown just before the scene is drawn (frame() calls s.preRender), put back after
    const shown = [], culled = [];
    s.preRender = () => {
      s.preRender = null;
      scene.traverse((o) => { if (!o.visible) { shown.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    };
    s.postRender = () => {
      s.postRender = null; s.preRender = null;
      otherPath(s);
      for (const o of shown) o.visible = false;
      for (const o of culled) o.frustumCulled = true;
      scene.remove(tmp);
      for (const o of tmp.children) if (o.isInstancedMesh) o.dispose();
      pinPrograms(r);
      // (everything is on the GPU now: the detail arrays' bytes on the page can go, rig.js releaseDetail)
      const freed = RIGM && RIGM.releaseDetail ? RIGM.releaseDetail() : 0;
      const p1 = (r.info.programs || []).length;
      res({ ms: performance.now() - t0, programs: p1 - p0, total: p1, freed });
    };
    frame(performance.now(), 0);
    if (s.postRender) s.postRender();       // (were the frame not drawn)
  });
}
// The loading's warm-up in steps (warmStaged: a few groups of things by material a frame, then the one frame with
// everything shown that warmUp draws, so the same programs are made): in one frame it held the page 2.4 s with 63
// programs on a loaded machine, the loading screen frozen. load.warmF counts it for the bar. Then, as warmUp, the
// detail arrays' bytes on the page are let go.
async function warmLoad(s) {
  s.load.warmF = 0;
  const t0 = performance.now(), p0 = (s.stage.renderer.info.programs || []).length;
  await warmKinds(s, (f) => { s.load.warmF = 0.6 * f; });
  const w = await warmStaged(s, (i, n) => { s.load.warmF = 0.6 + 0.4 * (n ? i / n : 1); });
  w.ms = performance.now() - t0; w.programs = w.total - p0;
  s.load.warmF = 1;
  if (w.cancelled) return w;
  w.freed = RIGM && RIGM.releaseDetail ? RIGM.releaseDetail() : 0;
  return w;
}
// every kind loaded drawn once in every role and level of detail, under the ground, a few kinds a frame (more while
// the frames come quickly, down to one when a program is slow to make), as warmLate does in play
async function warmKinds(s, onStep) {
  const { actors, cam } = s, ks = actors.kinds ? [...actors.kinds.keys()] : [];
  const frameOf = () => new Promise((res) => requestAnimationFrame((t) => res(t)));
  let per = 1, last = await frameOf();
  for (let i = 0; i < ks.length && S === s; i += per) {
    actors.warm(cam.st.tx, -1e4, cam.st.tz, new Set(ks.slice(i, i + per)));
    await frameOf(); const t = await frameOf(), ms = t - last; last = t;
    if (onStep) onStep(Math.min(1, (i + per) / ks.length));
    per = ms > 120 ? Math.max(1, per >> 1) : ms < 60 ? Math.min(8, per * 2) : per;
  }
}
// [qa9] Settings' Smoothing switches the temporal pass in play (stage.js setTAA), and the picture without it draws the
// see-through things with the rest and runs the fog and occlusion passes in the chain: other programs (11 on high,
// a 14.6 s freeze the first time it was switched off in a battle). Every warm-up frame is drawn a second time the
// other way, so both are compiled behind the loading screen.
function otherPath(s) {
  const st = s.stage;
  if (!st.setTAA || !st.getTAA || !st.T || !st.T.taa) return;
  const on = st.getTAA();
  st.setTAA(!on);
  try { st.render(); } finally { st.setTAA(on); }
}
// a program made is kept for the battle: three.js destroys one when the last material using it is disposed, and a
// material made again later (a refilled effects buffer, a pass rebuilt) then compiled it anew
function pinPrograms(r) { for (const p of r.info.programs || []) if (!p.__pinned) { p.__pinned = true; p.usedTimes++; } }
// ==== quality change: the warm-up in steps (n-quad) ====
// A new profile chosen in Settings during a battle needs its programs (shadows on or off, alpha-to-coverage, the
// post passes), and three.js compiles each one synchronously on the page's thread: in one frame, as at loading, that
// held the page 2 s on a quiet machine and 32 s on a busy one, the veil frozen and the game deaf. Here the frames go
// on: each draws only a few groups of things (by material: what selects a program) with everything else hidden, so
// each compiles a few programs, and the veil counts them; the number of groups a frame takes follows how long the last
// frame took (one at a time when a program takes long). A last frame with everything shown catches any program a
// combination asks for (one frame, as warmUp, but by then all is compiled). A newer choice (Cancel on the veil puts
// the old quality back, whose programs are kept: pinPrograms) supersedes one under way.
let warmGen = 0;
const GEO_PART = 24 << 20;
function warmStaged(s, onStep) {
  if (s.warmStop) s.warmStop();
  const gen = ++warmGen;
  return new Promise((res) => {
    const { stage, actors, terrain, cam } = s, scene = stage.scene, r = stage.renderer, t0 = performance.now(), progs = () => (r.info.programs || []).length, p0 = progs();
    const x = cam.st.tx, z = cam.st.tz, y = terrain.heightAt(x, z);
    const tmp = warmParts(x, y, z);
    scene.add(tmp);
    if (s.overlay && s.overlay.warm) s.overlay.warm();
    const drawable = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;
    // the groups, made at the first staged frame (the actors' warm instances are in the scene by then)
    let groups = null, gi = 0, per = 1, last = false, fT = 0, took = 0;
    const key = (o) => (Array.isArray(o.material) ? o.material.map((m) => m.uuid).join(',') : o.material ? o.material.uuid : '') + '|' + (o.isInstancedMesh ? 'i' : o.isBatchedMesh ? 'b' : '') + (o.castShadow ? 'c' : '') + (o.customDepthMaterial ? o.customDepthMaterial.uuid : '');
    let over = false;
    const finish = (cancelled) => {
      if (over) return; over = true;
      if (s.warmStop === stop) { s.warmStop = null; s.preRender = null; s.postRender = null; }
      if (cancelled && actors.warm) actors.warm(null);
      scene.remove(tmp);
      for (const o of tmp.children) if (o.isInstancedMesh) o.dispose();
      if (!cancelled) pinPrograms(r);
      res({ ms: performance.now() - t0, programs: progs() - p0, total: progs(), cancelled });
    };
    const stop = () => finish(true);
    s.warmStop = stop;
    const arm = () => {
      if (actors.warm) actors.warm(x, y, z);          // (one instance of every kind, in every role, in the next frame)
      let shown = [], culled = [];
      s.preRender = () => {
        if (gen !== warmGen) return;
        if (!groups) {
          const by = new Map();
          scene.traverse((o) => { if (!drawable(o)) return; const k = key(o); let g = by.get(k); if (!g) by.set(k, g = []); g.push(o); });
          // (a group's geometry goes up to the GPU in the frame that first draws it: a material shared by the merged
          // scenery's big meshes brought 190 MB in one frame, half a second. So a group is cut into parts of at most
          // GEO_PART bytes of geometry not counted before, each in a frame of its own; the programs are the same)
          const seen = new Set(), bytes = (o) => { let b = 0; const g = o.geometry;
            if (g && !seen.has(g)) { seen.add(g); for (const a of Object.values(g.attributes)) { const arr = a.array || (a.data && a.data.array); b += arr ? arr.byteLength : 0; } if (g.index && g.index.array) b += g.index.array.byteLength; }
            if (o.isInstancedMesh && o.instanceMatrix) b += o.instanceMatrix.array.byteLength; return b; };
          groups = [];
          for (const g of by.values()) { let part = [], b = 0; for (const o of g) { const ob = bytes(o); if (part.length && b + ob > GEO_PART) { part.b = b; groups.push(part); part = []; b = 0; } part.push(o); b += ob; } if (part.length) { part.b = b; groups.push(part); } }
        }
        // (per groups, fewer where their geometry to send passes GEO_PART)
        const on = new Set(); took = 0;
        if (!last) for (let k = gi, b = 0; k < Math.min(groups.length, gi + per) && (!took || b + groups[k].b <= GEO_PART); k++, took++) { b += groups[k].b; for (const o of groups[k]) on.add(o); }
        scene.traverse((o) => {
          const v = last || !drawable(o) || on.has(o);
          if (o.visible !== v) { shown.push([o, o.visible]); o.visible = v; }
          if (v && o.frustumCulled) { culled.push(o); o.frustumCulled = false; }
        });
        fT = performance.now();
      };
      s.postRender = () => {
        otherPath(s);                                  // [qa9] (both ways of drawing: see otherPath)
        const ms = performance.now() - fT;
        for (const [o, v] of shown) o.visible = v;
        for (const o of culled) o.frustumCulled = true;
        shown = []; culled = [];
        if (gen !== warmGen) { finish(true); return; }
        if (last) { finish(false); return; }
        gi += Math.max(1, took);
        // (about 50 ms a frame: more groups while they come cheap, down to one when a program is slow. [qa8] Was a
        // tenth of a second with doubling under 40 ms: frames of 200 to 390 ms in a change on FB at 1280x720, as a
        // doubled step met a run of new programs)
        per = ms > 60 ? Math.max(1, per >> 1) : ms < 20 ? Math.min(64, per * 2) : per;
        if (gi >= groups.length) last = true;
        if (onStep) onStep(Math.min(gi, groups.length), groups.length, progs() - p0);
        arm();
      };
    };
    arm();
  });
}
// a promise per game, settled by more() once everything is in and warm
function readyOf(G) { let done; const p = new Promise((r) => { done = r; }); return { p, done, G }; }
// The loading screen's cap reached with models still coming (a slow or busy machine): what is in is warmed now, so the
// battle does not open on a burst of compiles; the late models' programs are compiled when they come (one more
// warm-up, more() goes on). Resolves at once when the view is ready or no warm-up can run.
async function warmNow() {
  const s = S;
  // (what is in, even before the props: a busy machine's loading can pass the cap with the props still painting, and
  // the battle then opened with nothing warmed; the props and the models that come later are warmed in steps, more())
  if (!s || s.load.done || s.load.warming) return false;
  s.load.warming = true;
  try { await warmUp(s); s.load.early = new Set(s.actors.kinds ? s.actors.kinds.keys() : []); } finally { s.load.warming = false; }
  return true;
}
// The props' materials after warmNow (the battle under way), as warmUp shows them (warmParts), under the ground where
// nothing shows, a group of a material or two a frame: three.js compiles a program at an object's first draw, so each
// frame compiles a few, not all in one
async function warmPartsLate(s, onStep) {
  const { stage, cam } = s, scene = stage.scene;
  const tmp = warmParts(cam.st.tx, -1e4, cam.st.tz), by = new Map();
  for (const o of tmp.children) { const k = o.material.uuid; if (!by.has(k)) by.set(k, []); by.get(k).push(o); o.visible = false; }
  scene.add(tmp);
  const frameOf = () => new Promise((res) => requestAnimationFrame((t) => res(t)));
  // (several materials a frame while the frames come quickly, down to one when a program is slow to make)
  const groups = [...by.values()];
  let prev = [], per = 1, last = await frameOf();
  for (let i = 0; i < groups.length && S === s; i += per) {
    for (const o of prev) o.visible = false;
    prev = groups.slice(i, i + per).flat();
    for (const o of prev) o.visible = true;
    await frameOf(); const t = await frameOf(), ms = t - last; last = t;
    if (onStep) onStep(Math.min(1, (i + per) / groups.length), Math.min(groups.length, i + per), groups.length);
    per = ms > 120 ? Math.max(1, per >> 1) : ms < 60 ? Math.min(16, per * 2) : per;
  }
  scene.remove(tmp);
  for (const o of tmp.children) if (o.isInstancedMesh) o.dispose();
  pinPrograms(stage.renderer);
}
// The models that came after warmNow (the battle under way): each kind drawn once in every role and level of detail,
// under the ground where nothing shows, one kind a frame, so its programs (most kinds need none new: they share the
// rig's) are compiled a few at a time instead of all in one frame when more() finishes
async function warmLate(s, before) {
  const { actors, stage, cam } = s, r = stage.renderer, t0 = performance.now(), progs = () => (r.info.programs || []).length, p0 = progs();
  const late = actors.kinds ? [...actors.kinds.keys()].filter((k) => !before.has(k)) : [];
  const nextFrame = () => new Promise((res) => requestAnimationFrame(() => res()));
  for (const k of late) {
    if (S !== s) break;
    actors.warm(cam.st.tx, -1e4, cam.st.tz, new Set([k]));
    await nextFrame(); await nextFrame();
  }
  pinPrograms(r);
  const freed = RIGM && RIGM.releaseDetail ? RIGM.releaseDetail() : 0;
  return { ms: performance.now() - t0, programs: progs() - p0, total: progs(), freed };
}
// V3.prepare (see the header): what the page's loading gate waits for
async function prepare(kinds, onProgress) {
  const t0 = performance.now();
  while (!S && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 50));
  const s = S; if (!s) return false;
  let on = true;
  const tick = () => {
    if (!on || S !== s) return;
    const o = opening();
    if (o && onProgress) onProgress(Math.min(1, o.f), o.done ? 'ready' : !o.props ? 'trees and rocks' : o.dM < o.nM ? 'models' : !s.load.layers ? 'detail layers' : 'shaders');
    setTimeout(tick, 100);
  };
  tick();
  // (kinds asked for beyond the sides' rosters: loaded too, and warmed once in)
  const extra = (kinds || []).filter((k) => s.actors.preload && s.actors.kinds && !s.actors.kinds.has(k) && (D.units[k] || D.buildings[k]));
  await Promise.all([s.ready.p, ...extra.map((k) => Promise.resolve(s.actors.preload([k])).catch(() => {}))]);
  if (extra.length && S === s) await warmUp(s);
  on = false;
  if (onProgress && S === s) onProgress(1, 'ready');
  return S === s;
}

function stop() {
  S0 = null; loose = null;      // [qa9] (a zoom's loosened edge limit is not carried into the next battle)
  msgStyle(false);
  if (!S) return;
  const s = S; S = null;
  for (const k of ['overlay', 'actors', 'fx', 'scenery', 'terrain', 'nightGlow']) if (s[k] && s[k].dispose) s[k].dispose();
  s.stage.dispose();
}
function resize() {
  if (!S) return;
  const W = innerWidth, H = innerHeight;
  if (S.W === W && S.H === H && S.dpr === devicePixelRatio) return;
  S.W = W; S.H = H; S.dpr = devicePixelRatio;
  S.stage.setSize(W, H);
  return true;
}

const PLACE_ID = -2e9;    // (the placement ghost's entity: an id no entity or fog memory has)
// the ents the player may see this frame, with the remembered enemy buildings in the fog
// (one list kept and refilled each frame, and one stand-in per remembered building kept while that memory lasts: these
// were new arrays and objects every frame, garbage for the collector at 60 a second)
const ENTS = [], UNITS = [], GHOST_E = new WeakMap();
function visibleEnts(G) {
  const out = ENTS; out.length = 0;
  for (const e of G.ents.values()) {
    if (!entVisible(e)) continue;
    if (!e.isRes && e.col !== myColor(e.owner)) e.col = myColor(e.owner);
    out.push(e);
  }
  for (const [id, g] of G.ghosts) {
    const live = G.ents.get(id);
    if (live && entVisible(live)) continue;
    // (never over the building itself while it dies: the memory, a separate actor, stood intact over the collapse)
    const a = S.actors && S.actors.actor ? S.actors.actor(id) : null;
    if (a && (a.dead || a.dieT || a.death || a.vanT)) continue;
    let o = GHOST_E.get(g);
    if (!o) GHOST_E.set(g, o = { id: -id - 1, kind: g.kind, owner: g.owner, x: g.x, y: g.y, ox: g.ox, oy: g.oy, w: g.w, h: g.w, isBld: true, ghost: true, face: 0, fl: 0, hp: 1, maxhp: 1, extra: null, col: null });
    o.col = myColor(g.owner);
    out.push(o);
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
  if (dt > 0) S.cam.ease(dt);                    // (a turn of the view, eased: camera.js)
  S.cam.update(G.cam, innerWidth, innerHeight, hud, S.gy);
}
// A frame in two parts, which the game page may run as two tasks with a paint between them (game.js PACE: while the
// pointer is drawn by the page and frames are long, so the pointer moves twice in such a frame): frameA brings the
// scene up to date (camera, fog, actors, effects, scenery), frameB draws it and the marks over it. Nothing the page
// does between the two changes what frameB draws (snapshots wait for the next frame's clock; the camera is the one
// frameA set).
function frame(now, dt) { frameA(now, dt); frameB(now, dt); }
function frameA(now, dt) {
  if (!S) return;
  const G = S.G, st = S.stage, cam = S.cam;
  const f0 = performance.now();
  const sized = resize();
  if (OV.tod !== S.tod) { S.tod = OV.tod; st.setLight(lightFor(S.tod, G.theme)); }
  if (st.easeNight) st.easeNight(dt);
  st.time.value = now / 1000;
  // the game's own clock for effects and props (stands still while the game is paused or stalled)
  if (G.tick !== S.lastTick) { S.lastTick = G.tick; S.tickAt = now; }
  const gdt = G.paused || now - S.tickAt > 400 ? 0 : dt;
  S.gameT += gdt;
  ENV.uTime.value = now / 1000; ENV.uNight.value = st.night.value;
  syncCam(dt);
  if (G.vis) S.fog.update(G, dt, st.renderer);
  if (G.bloomVer !== S.bloomVer) { S.bloomVer = G.bloomVer; if (G.bloom) { S.terrain.setBloom(G.bloom); S.scenery.setBloom(G.bloom); } }
  const ents = visibleEnts(G);
  // the Bloom's veins grow from the buildings that spread it (terrain.js / bloom.js), and its tiles ease in and out
  if (G.bloom && S.terrain.bloomTick) {
    // (a remembered building in the fog stands in under the id -id - 1: its veins are the building's own, by its own
    // id, so the fog coming and going over it does not draw them back and grow them anew: bloom.js)
    const src = []; for (const e of ents) { const d = e.isBld && BLOOM_R(e.kind); if (d && !(e.extra && e.extra.p != null && e.extra.p < 100)) src.push([e.ghost ? -e.id - 1 : e.id, e.x / T, e.y / T, (e.w || 2) / 2, d]); }
    S.terrain.setBloomSources(src, G.blocked); S.terrain.bloomTick(Math.min(0.1, dt)); if (S.scenery.bloomGrow) S.scenery.bloomGrow(S.terrain.bloomCur(), S.terrain.bloomBusy());
  }
  // the ground worn round buildings: laid again when the set of buildings seen changes
  { let key = 0, n = 0; for (const e of ents) if (e.isBld) { key = (key * 31 + e.id * 7 + (e.w | 0)) | 0; n++; }
    if (key !== S.wearKey || n !== S.wearN) { S.wearKey = key; S.wearN = n;
      S.terrain.setWear(ents.filter((e) => e.isBld).map((e) => { const x = e.x / T, z = e.y / T, r = (e.w || 2) / 2; return [x - r, z - r, x + r, z + r]; }));
      if (S.terrain.setRelics) S.terrain.setRelics(ents.filter((e) => e.kind === 'relic').map((e) => [e.x / T, e.y / T])); } }
  if (S.nightGlow) S.nightGlow.update(ents, S.actors, now);   // [n-fx] (by day too: painted before dusk, nightglow.js)
  for (const e of ents) aimFields(e);
  dropped(ents, now);
  UNITS.length = 0; for (const e of ents) if (!e.isRes) UNITS.push(e);
  S.unitsOnly = UNITS;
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
  // [qa10] paused (or held for a player who fell behind: game.js clockStep), the figures hold still too: their clock
  // stops where the pause found it (breathing, a gait mid-stride, a turret's sway) and is the page's clock again
  // after (the events' times are the page's clock: game.js fireT, hitT, ...), so an idle loop steps on by the pause's
  // length on resuming, and a clip caught mid-way ends there; the world's own motion (water, wind in the trees) goes on. Owner's note 124.
  const held = !!(G.paused || G.lagHeld);
  if (held && S.heldAt == null) S.heldAt = now; else if (!held) S.heldAt = null;
  S.actors.update(held ? S.heldAt : now, held ? 0 : dt, cam.camera);
  if (S.fx) { const c = S.ctx || (S.ctx = fxCtx()); S.fx.sync(ents, c); prints(now); if (S.fx.zoom) S.fx.zoom(S.G.zoom || 1.12); S.fx.update(S.gameT, gdt, cam.camera); }
  if (S.load.props) S.scenery.update(cam.st, ents, cam.camera, st.night.value);
  S.overlay.update(now);
  st.fitShadow(cam.groundQuad(S.gy, false), S.terrain.hMin, S.terrain.hMax);
  S.aMs = performance.now() - f0;
  return !!sized;           // (a canvas just resized is blank until drawn: then frameB must follow in the same task)
}
function frameB(now, dt) {
  if (!S) return;
  const G = S.G, st = S.stage, cam = S.cam;
  const f0 = performance.now();
  // (the effects' camera shake, for this picture only: picking keeps the steady camera)
  const shake = S.shakeV || (S.shakeV = new THREE.Vector3());
  shake.set(0, 0, 0); if (S.fx && S.fx.shake) S.fx.shake(shake);
  cam.camera.position.add(shake);
  const r0 = performance.now(), tq = S.probe ? gpuTimerBegin() : null;
  if (S.preRender) S.preRender();
  if (st.setHaze) st.setHaze(cloakHazes(G), now / 1000);   // [cloak haze]
  st.render();
  if (S.postRender) S.postRender();
  if (S.probe) { S.probe.last = performance.now() - r0; if (tq) gpuTimerEnd(tq, S.probe.last); }
  cam.camera.position.sub(shake);
  // the marks over the picture, on the 2D canvas above
  const c2 = document.getElementById('view'), ctx = c2.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c2.width, c2.height);
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  S.overlay.drawScreen(ctx, now, topOf, spanOf);
  if (!S.load.done && (!S.load.props || shownWaiting(now))) loadingMark(ctx);
  const ms = (S.aMs || 0) + performance.now() - f0;          // (the two parts' work, not the paint between them)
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
// follows a stall (over 100 ms: a tab switch, a hitch elsewhere). Windows of 10 frames, then 30 frames without (the
// read stalls the pipeline, so it is not done on every frame: with 6 frames between windows, 10 frames in 16 waited
// for the GPU, 4.9 s of the page's time in 90 s of a busy game); each window's median is a sample. Where the browser
// has the GPU timer (gpuTimer below: Chromium) nothing waits and every frame counts. A step down needs every
// one of the last 8 samples over the tier's budget (high: 14 ms, medium: 22 ms), about 5 s of sustained slowness at 60
// frames a second (a sample every 40 frames; with the timer every 10);
// a step up needs 80% of the last 16 to say the tier above would take under 90% of its own budget (about 10 s), and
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
const PROBE = { down: { high: 14, medium: 22 }, up: { medium: 14 * UP_ROOM / UP_COST.medium, low: 22 * UP_ROOM / UP_COST.low }, nDown: 8, nUp: 16, gap: 250 };
function newProbe() { return { n: -120, ms: [], best: [], upWait: 1, lastUp: -1e9 }; }
function probe(now, dt) {
  const p = S.probe, G = S.G;
  if (G.countdown || !(G.tick > 30) || !S.load.done || G.paused) return;
  if (dt > 0.1) { p.ms = []; p.n = Math.min(p.n, -10); return; }
  p.n++;
  if (p.n < 0) return;
  if (S.gpuT) {
    // (the GPU's own timer: the pass's time on the graphics card, read a few frames later without waiting for it; the
    // larger of that and the render call's time on this thread, as the read below measured both)
    const r = gpuTimerResults(); if (!r.length) return;
    for (const v of r) p.ms.push(v);
    if (p.ms.length < 10) return;
    p.ms.length = 10;
  } else {
    // (one read at most every PROBE.gap ms, never on consecutive frames: the read waits for the card to finish the
    // frame, 3 to 4 ms of the page's thread each time, and ten reads in a row every thirty frames had it waiting on a
    // quarter of all frames; five spaced samples make one measure, so a step down still takes about ten seconds)
    if (now - (p.readT || 0) < PROBE.gap) return;
    p.readT = now;
    const gl = S.stage.renderer.getContext(), t0 = performance.now();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, PIX);
    p.ms.push((p.last || 0) + performance.now() - t0);
    if (p.ms.length < 5) return;
  }
  p.best.push(p.ms.slice().sort((a, b) => a - b)[p.ms.length >> 1]); p.ms = []; p.n = 0;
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
// The GPU timer (EXT_disjoint_timer_query_webgl2, where the browser offers it: Chromium does, Firefox keeps it from
// pages): the probe's measure with no wait. The one-pixel read above waits for the GPU to finish the frame, so the
// page's thread and the card stop overlapping for that frame (dev/hitch3d.js: 1,100 reads in 90 s of a busy game, 4.9 s
// of the page's time, the worst 181 ms).
function gpuTimer() {
  if (S.gpuT === undefined) { const gl = S.stage.renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); S.gpuT = ext ? { gl, ext, q: [], out: [] } : null; }
  return S.gpuT;
}
function gpuTimerBegin() {
  const T = gpuTimer(); if (!T || T.q.length > 6) return null;
  const q = T.gl.createQuery(); T.gl.beginQuery(T.ext.TIME_ELAPSED_EXT, q); return q;
}
function gpuTimerEnd(q, cpu) { const T = S.gpuT; T.gl.endQuery(T.ext.TIME_ELAPSED_EXT); T.q.push([q, cpu]); }
function gpuTimerResults() {
  const T = S.gpuT, gl = T.gl, out = [];
  const lost = gl.getParameter(T.ext.GPU_DISJOINT_EXT);
  while (T.q.length && gl.getQueryParameter(T.q[0][0], gl.QUERY_RESULT_AVAILABLE)) {
    const [q, cpu] = T.q.shift(), ns = gl.getQueryParameter(q, gl.QUERY_RESULT); gl.deleteQuery(q);
    if (!lost) out.push(Math.max(cpu, ns / 1e6));
  }
  return out;
}

// ---- input mappings
function toWorld(mx, my) { if (!S) return [0, 0]; syncCam(); return S.cam.toWorld(mx, my); }
// (a point behind the camera, far south of a zoomed-in view, projects flipped through the eye and would point the
// edge arrows and the attack alert's "on screen" test the wrong way: it is drawn in toward the aim point until it is
// in front, projected, and its offset from the aim's screen point scaled back out, which keeps its direction)
const VC = new THREE.Vector3();
function toScreen(x, y) {
  if (!S) return [0, 0];
  syncCam();
  const c = S.cam, tx = x / T, tz = y / T, h = S.terrain.heightAt(tx, tz), inv = c.camera.matrixWorldInverse, near = c.camera.near * 1.5;
  if (VC.set(tx, h, tz).applyMatrix4(inv).z < -near) { const p = c.project(tx, h, tz); return [p[0], p[1]]; }
  const ax = c.st.tx, az = c.st.tz, ay = c.st.ty, a = c.project(ax, ay, az), a0 = a[0], a1 = a[1];
  let k = 1;
  for (let i = 0; i < 30 && VC.set(ax + (tx - ax) * k, ay, az + (tz - az) * k).applyMatrix4(inv).z >= -near; i++) k *= 0.5;
  const p = c.project(ax + (tx - ax) * k, ay, az + (tz - az) * k);
  return [a0 + (p[0] - a0) / k, a1 + (p[1] - a1) / k];
}
// The camera's limits, from what the play area shows (game.js clampCam hands over to this in the 3D view). A grid of
// points over the play area, each the ground under it (on the level plane at the height of the land found there from
// where the camera is now): the share of them past the map's edge (counted in full past it, and in part within half a
// tile inside it, so the share changes smoothly as the camera moves) must stay under OFF_MAX. That holds at
// every yaw, pitch and zoom, so the land past the edge (terrain.js's skirt, under the haze) never fills the screen,
// while a base in a map corner can still be brought to the middle third of the frame. (Looking along the map's axes
// the corner itself comes about an eighth of the way in; turned, it may stay just past the screen's edge, since a
// turned frame showing it would show a wide wedge past both edges.) Moving the camera along the plane moves every point alike, so the grid's
// offsets from the aim are worked out once a call and the test is cheap. The allowed region is near enough convex:
// an aim pushed out of it stops where the way from the last allowed aim leaves it, then slides along its rim with
// what is left of the move (so a scroll along an edge keeps going and a scroll into a corner stops, with no pull
// sideways mid-map); after a zoom or a turn that leaves the last aim outside, it is drawn in toward the map's middle.
// Where the map is smaller than the view the middle itself may show more: then the limit is what the middle shows.
// Any base must also be able to come to the middle of the play area at every zoom and yaw (zoomed right out, a corner
// base sat up under the HUD): no base on any map lies nearer than about 11 tiles to an edge (dev/maps.js), so the
// limit is raised to what the view shows past the edges when it is centred on a point BASE_IN tiles in from each
// corner. Zoomed in that changes nothing (OFF_MAX is larger); zoomed out the camera goes that much farther past.
const OFF_MAX = 0.22, OFF_RAMP = 0.5, GRID_X = 16, GRID_Y = 10, BASE_IN = 10;
let held = null, offLim = OFF_MAX;                   // (the last allowed aim, [x, z] tiles; the limit last used)
// [qa9] Zooming in never pushes the camera: the limit shrinks as the zoom grows (the BASE_IN share), so a wheel step in
// near an edge often could not hold the cursor's ground. During a zoom in the limit is the loosest of the start zoom's,
// the target's and the share where the hold ends (loose.lim, a share; up to LOOSE_OVER more than the target's own, so
// zooming in again and again on ground past the edge cannot fill the picture with it), and it stays so while the
// camera rests there. The next move of the camera by any other means (a pan, a drag, the minimap: the plain
// clampCam(0)) brings the zoom's own limit back over LOOSE_MS, never as a jump: each frame the camera goes the share of
// the way to the strict answer that a smoothstep in time says (shrinking the limit itself instead stepped up to 78 px,
// as the way the allowed aim is found changes when the last one falls outside).
const LOOSE_MS = 500, LOOSE_OVER = 0.18;
let loose = null, wantShare = 0;                     // { lim, t0: when the easing back began, or 0; f: its smoothstep so far }
function looseFloor() { return loose ? loose.lim : 0; }
function clampCam(soft = 0) {
  if (!S) return false;
  syncCam();
  const want = [S.cam.st.tx, S.cam.st.tz];
  let to;
  if (loose && (loose.t0 || soft === 0)) {
    const now = performance.now();
    if (!loose.t0) { loose.t0 = now; loose.f = 0; }
    const k = Math.min(1, (now - loose.t0) / LOOSE_MS), f = k * k * (3 - 2 * k), step = (f - loose.f) / Math.max(1e-6, 1 - loose.f);
    const a = allowedAim(want, held, soft, loose.lim), b = allowedAim(want, held, soft, 0);
    loose.f = f;
    if (k >= 1) { loose = null; to = b; }
    else to = a === want && b === want ? want : [a[0] + (b[0] - a[0]) * step, a[1] + (b[1] - a[1]) * step];
  } else to = allowedAim(want, held, soft, looseFloor());
  held = to;
  if (to === want) return true;
  const G = S.G, z = G.cam.z, hud = typeof hudPx === 'function' ? hudPx() : 0;
  G.cam.x = to[0] * T - innerWidth / 2 / z; G.cam.y = to[1] * T - (innerHeight - hud) / 2 / z;
  return true;
}
// [qa8] A wheel zoom holds the ground under the cursor, and near an edge the limit above changes with the zoom (the
// BASE_IN share), so clamping every frame of the zoom's easing pulled the camera by up to 70 px. game.js asks once a
// wheel step where the zoom will end: the aim that keeps the cursor's ground at the target zoom, and how far the
// target zoom's own limit moves it (zoomPlan: [dx, dz] tiles, zero when it is allowed). The easing then holds the
// ground and adds that correction in step with the zoom (so a forbidden anchor is given up smoothly, never as a jump),
// and the limit is applied softly (clampCam(soft)) until the camera has settled.
function zoomPlan(g, mx, my, zTo) {
  if (!S || !g) return [0, 0];
  const G = S.G, c0 = { x: G.cam.x, y: G.cam.y, z: G.cam.z }, hud = typeof hudPx === 'function' ? hudPx() : 0;
  syncCam();
  // [qa9] the limit where the zoom starts (a zoom in may keep it: see loose above)
  const fl = looseFloor(), zin = zTo > c0.z + 1e-6;
  if (zin) allowedAim([S.cam.st.tx, S.cam.st.tz], held, 0, fl);
  const lim0 = offLim;
  const ox = G.cam.x + innerWidth / 2 / G.cam.z, oy = G.cam.y + (innerHeight - hud) / 2 / G.cam.z;
  G.cam.z = zTo; G.cam.x = ox - innerWidth / 2 / zTo; G.cam.y = oy - (innerHeight - hud) / 2 / zTo;
  dragTo(g, mx, my);
  syncCam();
  const want = [S.cam.st.tx, S.cam.st.tz];
  // (a zoom in shows only ground the start showed, but toward an edge a larger share of the picture is past it, so
  // even the start's limit would push there: the share where the zoom ends is let be too, within LOOSE_OVER)
  let fl1 = fl;
  if (zin) { allowedAim(want, held, 0, 0); fl1 = Math.max(fl, lim0, Math.min(offLim + LOOSE_OVER, wantShare)); }
  const to = allowedAim(want, held, 0, fl1);
  if (zin) loose = { lim: fl1, t0: 0 };              // (kept while the camera rests where the zoom ends)
  G.cam.x = c0.x; G.cam.y = c0.y; G.cam.z = c0.z; syncCam();
  return [to[0] - want[0], to[1] - want[1]];
}
// the allowed aim nearest the wanted one (from the camera's zoom, pitch and yaw as they stand), the same array if it is
// allowed; soft: that much more share past the edge is let be (while a zoom settles)
function allowedAim(want, from, soft, floor = 0) {
  const G = S.G, c = S.cam, st = c.st, W = st.W, PH = st.H - st.hud, ty = st.ty;
  const off = [];
  for (let j = 0; j < GRID_Y; j++) for (let i = 0; i < GRID_X; i++) {
    // (the height found by two rounds: the plane through the aim, then the land under each guess; enough at a steep
    // tilt, and close at the shallowest over plateaus)
    const sx = (i + 0.5) / GRID_X * W, sy = (j + 0.5) / GRID_Y * PH, hAt = (q) => S.terrain.heightAt(Math.max(0, Math.min(G.w - 0.01, q[0])), Math.max(0, Math.min(G.h - 0.01, q[1])));
    const p = c.onPlane(sx, sy, hAt(c.onPlane(sx, sy, hAt(c.onPlane(sx, sy, ty)))));
    off.push(p[0] - st.tx, p[1] - st.tz);
  }
  const n = off.length / 2, mw = G.w, mh = G.h;
  const share = (x, z) => {
    let o = 0;
    for (let k = 0; k < off.length; k += 2) {
      const px = x + off[k], pz = z + off[k + 1];
      const din = Math.min(px, mw - px, pz, mh - pz);
      if (din < OFF_RAMP) o += Math.min(1, 1 - din / OFF_RAMP);
    }
    return o / n;
  };
  const mx = mw / 2, mz = mh / 2, bx = Math.min(BASE_IN, mx), bz = Math.min(BASE_IN, mz);
  const lim = offLim = Math.max(OFF_MAX, share(mx, mz) + 0.02, share(bx, bz) + 0.005, share(mw - bx, bz) + 0.005, share(bx, mh - bz) + 0.005, share(mw - bx, mh - bz) + 0.005, floor) + soft;
  const ok = (x, z) => share(x, z) <= lim;
  wantShare = share(want[0], want[1]);
  // the farthest point from a (allowed) toward b that is still allowed
  const reach = (a, b) => {
    if (ok(b[0], b[1])) return b;
    let lo = 0, hi = 1;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (ok(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m)) lo = m; else hi = m; }
    return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
  };
  let to;
  if (ok(want[0], want[1])) to = want;
  else {
    // from the last allowed aim (or the map's middle) toward the wanted one, then along the rim: what is left of the
    // move less its part straight outward (the rim's way from the share's slope there), brought back onto the rim
    // from just inside it; a few rounds of that reach the nearest point after a long jump (a minimap click)
    let x = reach(from && ok(from[0], from[1]) ? from : [mx, mz], want);
    for (let it = 0; it < 8; it++) {
      const e = 0.2, gx = share(x[0] + e, x[1]) - share(x[0] - e, x[1]), gz = share(x[0], x[1] + e) - share(x[0], x[1] - e), gl = Math.hypot(gx, gz);
      if (gl < 1e-9) break;
      const ux = gx / gl, uz = gz / gl, rx = want[0] - x[0], rz = want[1] - x[1], d = Math.max(0, rx * ux + rz * uz);
      const tx = rx - ux * d, tz = rz - uz * d;
      if (Math.hypot(tx, tz) < 0.02) break;
      const inn = [x[0] - ux * 0.5, x[1] - uz * 0.5];
      if (!ok(inn[0], inn[1])) break;
      const y = reach(inn, [x[0] + tx, x[1] + tz]);
      if (Math.hypot(y[0] - x[0], y[1] - x[1]) < 0.01) break;
      x = reach(y, want);
    }
    to = x;
  }
  return to;
}
// the share of the play area that shows ground past the map's edge, as the limits count it (dev/camera3d.js)
function offShare() {
  if (!S) return 0;
  syncCam();
  const G = S.G, c = S.cam, st = c.st, PH = st.H - st.hud;
  let o = 0;
  for (let j = 0; j < GRID_Y; j++) for (let i = 0; i < GRID_X; i++) {
    const p = c.toGround((i + 0.5) / GRID_X * st.W, (j + 0.5) / GRID_Y * PH);
    if (p[0] < 0 || p[1] < 0 || p[0] > G.w || p[1] > G.h) o++;
  }
  return o / (GRID_X * GRID_Y);
}
// drag scrolling: grab() the ground under the cursor, then dragTo() moves G.cam so that point stays under it. The grab
// is held on the level plane through the point grabbed, so the view does not jump as the cursor crosses a cliff's edge
// (a translation of the camera moves that plane's point under a pixel by just as much: one step is exact while the
// camera's height stands; the frame then eases it over the hills, a few pixels at most)
function grab(mx, my) { if (!S) return null; syncCam(); const y = S.cam.toGround(mx, my)[2], p = S.cam.onPlane(mx, my, y); return { x: p[0], z: p[1], y }; }
function dragTo(g, mx, my) {
  if (!S || !g) return;
  syncCam();
  const p = S.cam.onPlane(mx, my, g.y);
  S.G.cam.x += (g.x - p[0]) * T; S.G.cam.y += (g.z - p[1]) * T;
}
// what is drawn under a screen point: aircraft first, then ground units (by their bodies), then buildings and
// resources (by their blocks)
// (run every frame for what is under the mouse: its list and box are kept, not made anew)
const PICK = [], PICK_BOX = new THREE.Box3(), PICK_V = new THREE.Vector3();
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
  const ents = PICK; ents.length = 0; for (const e of G.ents.values()) if (ok(e)) ents.push(e);
  for (const e of ents) if (e.air) { const y = hA(e.x / T, e.y / T) + flyOf(e.kind); tryCyl(e, e.r / T + 0.15, y - 0.2, y + heightOf(e) + 0.1); }
  if (best) return best;
  for (const e of ents) if (!e.isBld && !e.isRes && !e.air) { const y = hA(e.x / T, e.y / T); tryCyl(e, e.r / T + 0.1, y - 0.1, y + heightOf(e) + 0.05); }
  if (best) return best;
  const box = PICK_BOX, v = PICK_V;
  for (const e of ents) if (e.isBld || e.isRes) {
    const y = hA(e.x / T, e.y / T), top = e.isRes ? 0.5 : topOf(e);
    box.min.set(e.ox + 0.1, y - 0.3, e.oy + 0.1); box.max.set(e.ox + e.w - 0.1, y + top, e.oy + e.h - 0.1);
    if (ray.intersectBox(box, v)) { const t = v.distanceTo(o); if (t < bt - (e.kind === 'vent' ? -0.5 : 0)) { bt = t; best = e; } }
  }
  if (best && best.kind === 'vent') { const p = [...G.ents.values()].find((o2) => o2.kind === 'pump' && o2.ox === best.ox && o2.oy === best.oy && entVisible(o2)); if (p) return p; }
  return best;
}
const P = [0, 0, 0];
// [cloak haze] An enemy's cloaked unit that no detector of ours reveals, standing on ground we see, is drawn as a faint
// heat haze only (stage.setHaze): a player who watches closely sees something pass, never what or whose. Only where
// it is and how tall its kind stands are read: no outline, colour, bar, selection or minimap mark (entVisible stays
// false for it, so picking, the minimap and the actors never see it). Not a burrowed unit (bit 18: under the ground)
// nor a building (a Landmine). At most 8, the nearest the middle of the view first.
const HAZES = [], HZM = new Map();
function cloakHazes(G) {
  HAZES.length = 0;
  for (const e of G.ents.values()) {
    if (e.isBld || e.isRes || !(e.fl & (1 << 16)) || (e.fl & (1 << 18)) || isAlly(e.owner) || (e.det & (1 << G.me))) continue;
    if (!isVisible(e.x, e.y)) continue;
    const x = e.x / T, z = e.y / T, gy = S.terrain.heightAt(x, z) + (e.air ? AIR_ALT : 0), h = topOf(e) * 1.1;
    const p = S.cam.project(x, gy + h * 0.5, z, P);
    if (p[2] >= 1 || p[0] < -60 || p[1] < -60 || p[0] > innerWidth + 60 || p[1] > innerHeight + 60) continue;
    const q = S.cam.project(x, gy + h, z, P2);
    // (how fast it moves, eased over a quarter second: standing, the haze is fainter than on the move, as heat over a
    // road shows most where something passes. Sent in the phase's slot: phase + 8 x the strength in hundredths)
    const now = performance.now(), m = HZM.get(e.id) || { x: e.x, y: e.y, t: now, v: 0 };
    const ddt = Math.max(1, now - m.t), inst = Math.hypot(e.x - m.x, e.y - m.y) / ddt * 1000;
    m.v += (Math.min(inst, 200) - m.v) * (1 - Math.exp(-ddt / 250)); m.x = e.x; m.y = e.y; m.t = now; m.seen = now; HZM.set(e.id, m);
    // ([fig17] and by how much of the ground round her this player sees, as the fog's edge shades it: her haze, about a
    // tile and a half across, faded out as she nears the edge of sight, so it never shows over ground the player cannot
    // see. Nine points, the tile she stands on and eight a tile and a quarter round it)
    let seen = 1; for (let i = 0; i < 8; i++) if (isVisible(e.x + Math.cos(i * 0.785) * 40, e.y + Math.sin(i * 0.785) * 40)) seen++;
    // ([fig18] 0.4 standing to 0.7 on the move, was 0.45 to 1: filmed with the camera still at game zoom, on the move
    // her ripple changed the picture by 20 to 38 levels at the 95th percentile from frame to frame, a glitter that
    // found her at a glance; standing, 5 to 8)
    const k = (0.4 + 0.3 * Math.min(1, m.v / 45)) * seen / 9;
    HAZES.push([p[0], p[1], Math.max(14, Math.abs(p[1] - q[1]) * 1.35), (e.id % 17) * 0.37 + 8 * Math.round(k * 100)]);
  }
  if (HZM.size > 64) for (const [id, m] of HZM) if (performance.now() - m.seen > 5000) HZM.delete(id);
  if (HAZES.length > 8) { const cx = innerWidth / 2, cy = innerHeight / 2; HAZES.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy)); }
  return HAZES;
}
const P2 = [0, 0, 0];
function screenAt(e) { const x = e.x / T, z = e.y / T; return S.cam.project(x, S.terrain.heightAt(x, z) + topOf(e) * 0.5, z, P); }
function inScreenBox(e, d, pad) {
  if (!S) return false;
  const p = screenAt(e), k = Math.max(4, pad * S.cam.st.W / 1000);
  return p[2] < 1 && p[0] + k >= Math.min(d.x0, d.x1) && p[0] - k <= Math.max(d.x0, d.x1) && p[1] + k >= Math.min(d.y0, d.y1) && p[1] - k <= Math.max(d.y0, d.y1);
}
function onScreen(e) { if (!S) return false; const p = screenAt(e); return p[2] < 1 && p[0] > -10 && p[1] > -10 && p[0] < innerWidth + 10 && p[1] < innerHeight - hudPx() + 10; }
// the minimap's camera frame (the map north-up): the ground under the play area's four corners (on the terrain, as a
// click there would find it), a trapezoid turned by the camera's yaw
function minimapFrame(mctx, s) {
  if (!S) return;
  syncCam();
  const P = innerHeight - (typeof hudPx === 'function' ? hudPx() : 0), q = [[0, 0], [innerWidth, 0], [innerWidth, P], [0, P]].map(([x, y]) => S.cam.toGround(x, y));
  mctx.beginPath(); q.forEach(([x, z], i) => { const px = x * T * s, py = z * T * s; i ? mctx.lineTo(px, py) : mctx.moveTo(px, py); }); mctx.closePath();
  mctx.strokeStyle = '#fff'; mctx.lineWidth = 1; mctx.stroke();
}
// (the actors hear events too: a model may read them, as the Siege Mortar lays its barrel onto where its last shell went)
function event(ev) { if (S && S.actors && S.actors.event) S.actors.event(ev); if (S && S.fx) S.fx.event(ev, S.ctx || (S.ctx = fxCtx())); }
// the snapshot's Thornwalls (fd)
function fields(fd) { if (S && S.fx && S.fx.fields) S.fx.fields(fd); }
// A quality chosen in Settings during a battle: a new profile (stage.js), so new programs. They are compiled at once,
// with the warm-up, behind a short veil over the picture ("Applying quality"), rather than in bursts in the next
// minutes of play. A choice within the profile (Auto after High) is only a step.
function setQuality(q) {
  if (!S) return;
  const s = S, name = q === 'auto' ? 'high' : q;
  const was = s.quality;
  s.quality = q;
  s.probe = q === 'auto' ? newProbe() : null;
  if (s.stage.profile && s.stage.profile.name === name) {
    // (back to the profile in place: a change under way is called off, its veil taken down)
    if (s.applying) { if (s.warmStop) s.warmStop(); s.applying = null; applyingVeil(false); }
    s.stage.setTier(name); s.W = 0; resize(); return;
  }
  // (the quality to go back to on Cancel: the one before the first of a run of changes)
  const back = s.applying ? s.applying.back : was;
  s.applying = { back };
  s.reprofile = true; s.stage.fixProfile(name); s.reprofile = false;
  // [qa8] the detail layers keep their size (High 512, else 256: actors.js detailSize) for the rest of the battle,
  // as the automatic steps do: at a new size every layer is made anew and the arrays go up whole, 186 MB in one
  // frame of 480 ms on the way back to High (49 MB, 120 ms, to Medium), with seconds of 100-180 ms frames refilling
  // the layers. The size costs graphics memory, not looks at the game camera; the next battle loads at the new one.
  const detailTier = s.stage.detailTier;
  s.W = 0; resize();
  if (!s.load.done) { s.stage.detailTier = detailTier; s.applying = null; applyingVeil(false); return; }       // (still loading: the warm-up at its end covers it)
  applyingVeil(true, back);
  const a = s.applying;
  warmStaged(s, (i, n, p) => applyingVeil(true, back, i / n, p)).then((w) => {
    if (w.cancelled) return;
    s.stage.detailTier = detailTier;
    console.info(`3D view: quality ${q}: ${w.programs} programs compiled in ${w.ms | 0} ms`);
    if (s.applying === a) { s.applying = null; applyingVeil(false); }
  });
}
// the veil over the picture while a quality change compiles (the picture under it shows a few things at a time), with
// how far it is and a Cancel that puts the quality before back (game.js's setting too: V3B.setQuality)
function applyingVeil(on, back, f = 0, programs = 0) {
  let v = document.getElementById('v3d-applying');
  if (on && !v) {
    v = document.createElement('div'); v.id = 'v3d-applying';
    v.style.cssText = 'position:fixed;inset:0;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;z-index:50;background:rgba(10,8,6,0.92);color:#f3dc9a;font:600 20px "Alegreya Sans",system-ui,sans-serif;pointer-events:none';
    v.innerHTML = '<div class="t">Applying quality…</div><div style="width:260px;height:6px;border:1px solid rgba(201,162,90,0.6);border-radius:3px"><div class="b" style="height:100%;width:0;background:#c9a25a"></div></div>'
      + '<button type="button" style="pointer-events:auto;font:600 15px inherit;font-family:inherit;padding:4px 16px;color:#f3dc9a;background:rgba(40,30,18,0.9);border:1px solid rgba(201,162,90,0.7);border-radius:3px;cursor:pointer">Cancel</button>';
    document.body.appendChild(v);
  } else if (!on && v) { v.remove(); return; }
  if (!v) return;
  if (back) v.querySelector('button').onclick = () => { if (typeof V3B !== 'undefined' && V3B.setQuality) V3B.setQuality(back); else setQuality(back); };
  v.querySelector('.t').textContent = 'Applying quality… ' + Math.round(f * 100) + '%' + (programs ? ' (' + programs + ' shaders)' : '');
  v.querySelector('.b').style.width = Math.round(f * 100) + '%';
}

function tier() { return S ? S.stage.tierName : null; }
// [qa9] Settings' Smoothing and Sharpness (boot.js): switches only, no program is made (stage.js setTAA, setSharp)
function setSmooth(on) { if (S && S.stage.setTAA) S.stage.setTAA(on); }
function setSharp(v) { if (S && S.stage.setSharp) S.stage.setSharp(v); }
// A step of tier, automatic or chosen: within the profile (stage.js) it changes only what needs no new program; the
// actors keep the profile's shadows and the effects keep their buffers (fx.setQuality's density step)
function onTier(s, n, TT) {
  if (!s) return;
  s.scenery.setTier(TT);
  if (s.fx && s.fx.setQuality) s.fx.setQuality(n, !s.reprofile);
  if (actorsMod && s.actors.quality) Object.assign(s.actors.quality, actorsMod.QUALITY[n], { shadows: !!TT.shadows });
}

// For the game page's loading screen (game.js loadWait, launch.js): how many things the view knows (n), the kinds of
// what the player can see that are not drawn yet, whether the theme's trees and rocks are up (and how far they are,
// fP; what they are doing, pw: textures, props, chunks, shaders or effects, with its count pn of pm), and the whole
// load's progress (f, 0..1, as the corner mark counts it)
function opening() {
  if (!S) return null;
  const L = S.load, w = S.actors.waiting ? [...S.actors.waiting()] : [];
  // (f: the models 0.5, the props 0.3, the detail layers 0.08 and the shaders' warm-up the last 0.12: the bar does
  // not sit full while programs compile; warming: the warm-up is under way)
  return { n: S.unitsOnly ? S.unitsOnly.length : 0, wait: w, props: !!L.props, fP: L.fP, done: !!L.done, nM: L.nM, dM: L.dM, programs: (S.stage.renderer.info.programs || []).length,
    layers: !!L.layers, warming: !!L.warming, warmF: L.warmF || 0, pw: L.pw || '', pn: L.pn || 0, pm: L.pm || 0,
    f: (L.nM ? L.dM / L.nM : 1) * 0.5 + L.fP * 0.3 + (L.layers ? 0.08 : 0) + (L.done ? 0.12 : 0.11 * (L.warmF || 0)) };
}
function timing() {
  if (!S) return null;
  const a = S.times.slice().sort((x, y) => x - y), r = S.stage.renderer.info;
  return { avg: +(a.reduce((p, c) => p + c, 0) / Math.max(1, a.length)).toFixed(2), p95: +(a[Math.floor(a.length * 0.95)] || 0).toFixed(2), tier: S.stage.tierName,
    calls: S.stage.stats && S.stage.stats.calls, tris: S.stage.stats && S.stage.stats.tris, totalCalls: r.render.calls, buildMs: S.buildMs | 0, actors: S.actors.stats() };
}
// a building's Bloom reach (tiles) from the data, or 0
const BLOOM_R = (kind) => { const D = globalThis.GAME_DATA, b = D && D.buildings && D.buildings[kind]; return (b && b.bloom) || 0; };
export const V3 = { start, stop, frame, frameA, frameB, prepare, warmNow, toWorld, toScreen, clampCam, zoomPlan, offShare, offLim: () => offLim, loose: () => [loose && loose.lim, loose && loose.t0, wantShare], grab, dragTo, axes: () => (S ? S.cam.axes() : null),
  // turning the view (game.js Alt+drag: pixels dragged, right and down; Alt+Backspace, the compass), and where it stands (degrees)
  turn: (dx, dy) => { if (S) S.cam.turn(dx * TURN_DEG, dy * TURN_DEG); }, resetTurn: () => { if (S) S.cam.resetTurn(); }, setView: (yaw, pitch) => { if (S) S.cam.setView(yaw, pitch); },
  view: () => (S ? { yaw: S.cam.st.yaw * 180 / Math.PI, pitch: S.cam.st.pitch * 180 / Math.PI, yawT: S.cam.st.yawT * 180 / Math.PI, pitchT: S.cam.st.pitchT * 180 / Math.PI, turned: S.cam.turned() } : null), pickEnt, inScreenBox, onScreen, screenAt: (e) => (S ? [...screenAt(e)] : null), minimapFrame, event, fields, setQuality, setSmooth, setSharp, tier, timing, opening, get S() { return S && S.load.done ? S : null; }, loading: () => !!(S && !S.load.done) };   // (V3.S, for the dev tools, once everything is loaded)
window.V3 = V3;
if (HITCH) HITCH.attachV3(V3);
