// The cast: which model draws each unit and building kind in the menu. This is the one place to repoint when the
// real roster arrives (view3d/models/<id>.js): change the import path or add a line. Every entry is
// id -> build(K, { team, faction }) returning { root, update(t, st) }, the look demo's model contract
// (view3d_demo/kit.js): st = { anim: 'idle' | 'walk' | 'attack', dist, speed, night, active }.
//
// Kinds with no model yet get a STAND-IN (see standIn below): infantry as the jointed mannequin of figure.js, machines
// and beasts as a tarpaulin-covered shape of the right size. They are marked `standIn: true` so the interface can
// say so in the Codex.
import * as walker from '../../view3d_demo/models/walker.js';
import * as wolf from '../../view3d_demo/models/wolf.js';
import * as foundry from '../../view3d_demo/models/foundry.js';
import * as heartgrove from '../../view3d_demo/models/heartgrove.js';
import { makeFigure, ACT } from './figure.js';
import { tarpCover } from './props.js';

export const MODELS = {
  walker: { build: walker.build, meta: walker.meta },
  wolf: { build: wolf.build, meta: wolf.meta },
  foundry: { build: foundry.build, meta: foundry.meta },
  heartgrove: { build: heartgrove.build, meta: heartgrove.meta },
};

// which stand-in a kind without a model gets: a figure role, or a covered machine
const INFANTRY = { rifleman: 'rifle', flamer: 'rifle', rocketeer: 'rifle', surgeon: 'officer', sniper: 'rifle', engineer: 'engineer',
  archer: 'archer', sentinel: 'spear', oracle: 'officer', stormcaller: 'officer', thornweaver: 'officer', veilblade: 'spear', sprig: 'handler' };

// build(id, K, { team, faction, data }) -> { root, update(t, st), standIn, kind }
export function build(id, K, o = {}) {
  const m = MODELS[id];
  if (m) { const inst = m.build(K, { team: o.team }); inst.kind = id; inst.meta = m.meta; softenSmoke(inst); return inst; }
  return standIn(id, K, o);
}
export const hasModel = (id) => !!MODELS[id];

// The game's models carry a few large smoke puffs sized for the game camera; seen from a step away they read as
// separate dark blobs. Here they are drawn thinner and wider so they run together into smoke (a menu-only tweak, done
// after the model's own update so the model files stay as they are).
function softenSmoke(inst) {
  const up = inst.update; let sprites = [], n = -1;
  inst.update = (t, st) => {
    up(t, st);
    let c = 0; inst.root.traverse((o) => { if (o.isSprite) c++; });
    if (c !== n) { n = c; sprites = []; inst.root.traverse((o) => { if (o.isSprite && o.material.blending === 1) sprites.push(o); }); }
    for (const s of sprites) { s.material.opacity *= 0.42; s.scale.x *= 1.7; s.scale.y *= 1.7; }
  };
}

// STAND-IN for a kind with no model: sized from data.json (radius, air) so the Codex line has the right rhythm
export function standIn(id, K, o = {}) {
  const d = o.data || {}, THREE = K.THREE;
  if (INFANTRY[id]) {
    const f = makeFigure({ faction: o.faction, team: o.team, role: INFANTRY[id], seed: id.length * 7 });
    return { root: f.root, fig: f, standIn: true, kind: id, update(t, st = {}) { f.pose(ACT[st.anim === 'walk' ? 'walk' : (st.act || 'attention')](t, f, st)); } };
  }
  const air = (d.tags || []).includes('air'), r = Math.max(0.35, d.radius || 0.6), h = air ? r * 0.9 : Math.min(2.2, r * 1.5);
  const root = new THREE.Group(), cover = tarpCover(r, h, o.faction === 'court' ? 0x5a5a40 : 0x6a6458, id.length);
  root.add(cover);
  return { root, standIn: true, kind: id, update() { } };
}
