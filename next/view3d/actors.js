// The roster: the client's entities become instances of baked rigs (rig.js), with a clip, a phase, a level of detail
// and a place in the frustum each, every frame.
//
//   const actors = makeActors(stage, { heightAt, data, quality });
//   await actors.preload(['walker', 'wolf', ...]);      // bakes the models those kinds need (stand-ins for the rest)
//   each frame: actors.sync(ents, now); actors.update(now, dt, camera);
//
// ents: the client's own entity list (game.js G.ents, interpolated each frame: x, y in map px, face, kind, owner, fl,
// fireT, castT, castAb, deathT, hp, maxhp, extra.p, turret, walk, wv ...). Times are ms (performance.now()), as there.
// World units are tiles: x east, z south (map y), y up; a model faces +z at face = south.
//
// With the effects layer: makeActors(stage, { ..., fx }) feeds the models' emitters to it; pass actors.fxCtx({ visible,
// me, isAlly }) as fx.js's ctx (where an entity is drawn, its muzzle, what a target is made of), and hand
// actors.died(id, timing) what fx.died() returns, so the model sinks, falls or fades as the effect expects.
//
// What it costs: each frame four passes over dense lists (motion; culling, chunk first; LOD, every few frames per
// instance; clip and fill), nothing allocated per instance; the batches upload only what changed. stats().split says
// where the time went (ms per frame since resetSplit()). The GPU does the rest: one draw call per kind and LOD on
// screen (plus one for leaf cards or glass where a model has them), and the same again, one LOD coarser, for the sun's
// shadow map.
import { fixCutoutMips } from './cutmips.js';
import * as THREE from 'three';
import * as RIG from './rig.js';
import { standIn } from './models/standin.js';
import { getBakery } from './bakery.js';
import { intact } from './health.js';
import { sendChanged } from './upload.js';
// [veil] The owner's note on the Veilblade: "make their model slightly transparent even when visible". A kind always
// cloaked is drawn a little see-through to whoever sees it (an enemy's detector, or uncloaked): about 75% opaque, its
// team colour plain, so it always reads as a cloaker; to its own side while cloaked, the glass look, clearer than
// other cloaked units (CLOAK_OP), so it is found at a glance in a crowd and its colour still reads.
// (the owner, 30 Dec: "make your own and detected veilblades both at 75%")
const SEEN_OP = { veilblade: 0.75 }, CLOAK_OP = { veilblade: 0.75 };
// the placement ghost's colours by the verdict (linear)
const PLACE_OK = new THREE.Color(0.25, 1.0, 0.3), PLACE_NO = new THREE.Color(1.0, 0.16, 0.08);
export { standIn };

const T = 32;                                   // map px per tile
// Kinds find their model by file name: view3d/models/<kind>.js, if it exists, is the kind's model, else the kind is
// drawn as a stand-in (bakery.hasModel). Nothing to edit when a model lands. MODEL_IDS is only the models known when
// this was written, kept for pages that order their loading by it (view3d/index.js); it decides nothing.
export const MODEL_IDS = ['walker', 'wolf', 'foundry', 'heartgrove', 'rifleman', 'engineer', 'flamer', 'rocketeer', 'surgeon', 'sniper',
  'roc', 'glade', 'lanternshroom', 'moonwell', 'duskowl', 'glimmerwing', 'swarm', 'ironclad', 'mortar', 'hall', 'barracks',
  'tenement', 'pump', 'hollow', 'den', 'thornspitter'];
// Quality knobs: lodBias (above 1 keeps finer LODs further out), shadowLod (how many LODs coarser the shadow casters
// are), shadows, maxInstances (drawn by the camera; the rest are skipped), fx (the preview glows and puffs)
export const QUALITY = {
  high: { lodBias: 1, shadowLod: 1, shadows: true, maxInstances: 4000, fx: true, cutout: 'a2c', triBudget: 1.5e6 },
  medium: { lodBias: 0.7, shadowLod: 2, shadows: true, maxInstances: 2000, fx: true, cutout: 'a2c', triBudget: 1.1e6 },
  low: { lodBias: 0.45, shadowLod: 2, shadows: false, maxInstances: 1000, fx: false, cutout: 'dither', triBudget: 0.7e6 },   // (Low has no multisampling: dithered card edges)
};
// LOD by the height a model's bounding sphere covers on screen (px), over lodBias: LOD 0 above LOD0_PX, LOD 2 below
// LOD2_PX. A unit changes LOD only once it is HYST past a threshold, so one standing at the border does not flicker.
const LOD0_PX = 240, LOD2_PX = 32, HYST = 0.15;
const LOD_EVERY = 4;                            // frames between LOD choices per instance (staggered by id)
// The triangle budget (QUALITY triBudget: DESIGN.md's 1.5 M on High, the whole main pass with its shadows, as the
// stage counts it) is held by pushing every model's screen size down by (1 + lodPush) before the LOD thresholds: the
// smallest and farthest cross a threshold first. The models' share is what the ground, trees and effects leave of the
// budget (at least UNIT_SHARE of it). Over it lodPush rises in proportion; it falls back slowly only below
// BUDGET_LOW of it, so between the two nothing moves (and each model's own HYST holds as well).
// Bosses and selected units count PROTECT times their size, so they are the last to drop.
const BUDGET_LOW = 0.85, PUSH_UP = 1.0, PUSH_DOWN = 0.004, PUSH_MAX = 6, PROTECT = 3, UNIT_SHARE = 0.4;
const TURN_HOLD = 0.15;                         // s: a turn-in-place clip stays on this long after the facing stops turning
const LUNGE_MAX = 0.6, LUNGE_IN = 0.25;          // tiles, s: a melee blow drawn reaching its target (drawOffset)
// px, and times the unit's speed in a frame: a step longer than PLACE_MAX is a jump (shown at once: a blink, a
// unit coming out of a transport); a shorter one over PLACE_K times what its legs carry it is a placement, eased
const PLACE_MAX = 96, PLACE_K = 3;
const LEAD_RAMP = 0.35;    // s: a halted heavy beast setting off again comes up to the simulation's pace over this (haltClip)
const SKID_TURN = 2.1, SKID_BACK = 0.4, SKID_FOLLOW = 3;         // rad, s: a skid begins on a reversal this sharp; the way back after it
const UNFOLD = 0.3;                             // s: a hatched beast growing from 0.6 of its size to full
const AIR_TURN = 5.0, AIR_LAG = 0.35;           // rad/s: an aircraft's drawn turn when its data gives none; s: the drawn
                                                // heading never falls further behind than this (the turn speeds up)
const TURN_LAG = 0.25, TURN_MAX = 8;          // the 'turn' channel's smoothing (s) and its limit (rad/s)
// A big ground body's drawn heading. The simulation turns most ground kinds with no turn rate of their own (data turn)
// at once (the Behemoth too, before it had one: setting off after a blow it swung 36 degrees in one frame, and reversing
// 116, a whirl no 2.5-tile beast makes). From HEAVY_R tiles of radius up (a Boar, a Walker) the drawn heading follows the simulation's, eased
// over HEAVY_TAU s and held to HEAVY_CAP rad/s at HEAVY_R, slower as the body grows (by radius^-1.5: a 1.15-tile body about
// 190 deg/s); turning where it stands, no faster than HEAVY_STEP times its turn clip's own pace, so the planted steps
// carry the turn (and faster on the move when far off its way, HEAVY_REV). A wind-up still turns it onto its mark by the release ([windup] below), and kinds the simulation
// already turns at their own rate (data turn: the Behemoth, the Landship, the Ironclad) follow it closely instead:
// eased over HEAVY_TURN_TAU s only, held to no less than twice their rate.
const HEAVY_R = 0.45, HEAVY_CAP = 12.5, HEAVY_TAU = 0.07, HEAVY_STEP = 3, HEAVY_REV = 1.7, HEAVY_TURN_TAU = 0.03;
const AIR_BANK = 0.65;                          // its 'steer' turning at that full rate (a model banks fully at about 0.6)
const BLEND = 0.2;                              // s: a new clip fades in over the old one
// Casts on the beat. The simulation announces a cast when it takes effect (the Thornwall stands, the heal lands), so
// a cast clip begun at the event threw its release `hit` x its length late. Instead it starts at the event already
// CAST_LEAD s (meta.clips[c].lead) short of its `hit` and fades in over CAST_BLEND, so the throw lands just after
// the effect appears and the follow-through plays whole. Where the game itself waits after the event (data
// <ability>.delay: the Stormcaller's storm breaks 1.4 s after his call), the release is put on that instead, and
// only what does not fit before it is skipped.
const CAST_LEAD = 0.1, CAST_BLEND = 0.08;
// A held attack (meta.attackHold: the Flame Trooper's jet): one burst lasts while the shots keep coming no further
// apart than the cooldown and HOLD_GAP s; it starts again after a pause of more than the cooldown and HOLD_BREAK s.
// After the last shot 'ready' is held HOLD_READY s before the unit stands at ease.
const HOLD_GAP = 0.15, HOLD_BREAK = 0.4, HOLD_READY = 1.0;
// Long idles (meta.idleLong: a beast that sits, lies down, sleeps when left alone). An actor is calm from the last
// time it moved, fired, worked, had an order or was hit; each stage begins `after` s into the calm, times 0.8 .. 1.3
// by the instance's seed (CALM_SPREAD), so a pack settles one by one. A stage's `exit` (standing up) plays before
// whatever comes next, run through in EXIT_MOVE s when the unit is already walking (the simulation does not wait for
// it) and in EXIT_CUT s when it is hit or fires; a stage without one is left over its `wake` s crossfade (WAKE_BLEND).
// A building's facing, as a simulation angle (0 = east, pi / 2 = south, down the screen): the simulation gives buildings
// none, and the models' fronts (+z: gates, doors, signs) are made to be seen, so they stand facing the camera. (They
// were drawn at 0, fronts to the right of the screen, until the owner noticed.)
// (?bturn=degrees turns every building's front that much toward the screen's right, for comparing: the owner asked to
// see whether a slight turn shows buildings better; 0 keeps them square to the map's tiles)
const BLD_TURN = (() => { try { return (+new URLSearchParams(location.search).get('bturn') || 0) * Math.PI / 180; } catch (e) { return 0; } })();
const BLD_FACE = Math.PI / 2 - BLD_TURN;
const CALM_SPREAD = 0.5, EXIT_MOVE = 0.4, EXIT_CUT = 0.15, LONG_BLEND = 1.0, WAKE_BLEND = 0.5;
const WALK_MIN = 5;                             // map px/s: slower than this a unit "moving" in the sim stands
const HURRY = 0.15;                             // s: a pose begun before the unit set off runs out this fast
// [windup] Attacks in time with the simulation's cycle (data pre, post: a unit stands, winds up for pre s, the blow or
// shot leaves, it recovers for post s; the page's 'wind' event marks the start, game.js handleEvent). The attack clip
// is laid on that cycle (windClip): the part of the clip before its blow (`hit`) plays over the wind-up so that the
// blow lands on the release, the rest over the recovery, each time-scaled within WIND_RATE; a clip with too little
// before its blow is reached by the crossfade from what played before. A wind-up the simulation calls off (its
// 'unwind' event: event()), or with no shot by WIND_LATE s after its release, is let go over the usual blend. WIND_SEG: a kind whose clip
// winds up at its end and starts again at its blow (its last and first poses the same: the Briar Archer's strike
// runs loose, nock, draw), as the phase w0 where the wind-up starts, held between shots in place of 'ready'.
// A diving pass at ground prey (the Roc: the simulation's glide_attack, its `diving` bit 18 of fl, set about
// DIVE_LEAD s before the strike): the ground attack clip (meta.attackClip ground, the stoop) from DIVE_FROM s before
// its rake, quickened, and held DIVE_HOLD s short of the rake (the talons reaching) till the shot, when attackClip
// plays the rake and the climb from it (the strike comes 0.6 to 1.7 s after the bit is set, as the bird lines up).
// Before, the stoop began at its rake on the shot, so no dive was ever seen.
const DIVE_LEAD = 0.6, DIVE_FROM = 1.0, DIVE_HOLD = 0.06;
const WIND_RATE = [0.6, 1.6], WIND_LATE = 0.3, WIND_CANCEL = 0.1, WIND_FIT = 1.3;
// (the Rifleman's loop: lever, cartridge, rifle lowered, then raised to the shoulder (0.74 - 0.84) and the aim held; the
// Rocketeer's strike: reload with the tube lowered, shouldered from 0.85; the Marksman's: bolt, eye off the sight,
// settled back into the aim from 0.86 (humanoid.js SNIPER)
// (a model may give its own as meta.windSeg: the Archer's, from humanoid.js BOW_T)
const WIND_SEG = { rifleman: { w0: 0.74 }, rocketeer: { w0: 0.85 }, sniper: { w0: 0.86 } };
// [court7] A change of clip on a figure that carries a long weapon (a model with a 'via' clip: humanoid.js viaPose) goes
// through that pose: the old clip blends into it over the first half of VIA_BLEND s and it into the new clip over the
// second, each eased. The shader mixes the two clips' bone matrices, so on a plain blend the weapon runs on a straight
// line between the two holds and can pass through a leg (the Archer's bow from her rest into the run); the via pose
// holds it clear, so it goes round. Not between a fighting stance and its blow (ready / attack: the wind-up's own
// crossfade times the shot), nor on a quick blend (a cast, a wind-up: blendNext).
const VIA_BLEND = 0.3;
const viaFam = (c) => (c === 'ready' || c === 'attack' ? 'f' : c.startsWith('attack_move') || c === 'ready_move' ? 'm' : c.replace(/_v\d+$/, ''));
const FADE = 1.5;                               // s: a corpse fades after its death clip, then goes
const TRACK_WRAP = 64;                          // tiles: trackL / trackR / walk channels wrap here (meta.trackWrap)
// culling chunks (tiles), padded by the largest bounding sphere (a size-8 building) for the camera and by a tall
// shadow more for the sun; top: the highest flyer plus its height
const CHUNK = 8, CHUNK_PAD = 6, SHADOW_PAD = 8, CHUNK_TOP = 12;
const FAIRY_MAX = 6;                            // a 'fairy' emitter's points that become fx emitters
// Flying heights (body centre above the ground, tiles; concord.md G.7: every aircraft clears the 2.8 building bulk).
// A model's meta.fly wins; these cover the kinds drawn by stand-ins.
export const FLY = { swarm: 3.0, gyro: 3.1, roc: 3.3, duskowl: 3.4, glimmerwing: 3.5, dropship: 3.6, courier: 3.7, balloon: 3.8, dragon: 3.9, dreadnought: 4.1 };

// the hit flash (hitFlash, in makeActors): strength, ms, the radius (tiles) above which a body flashes less, buildings'
// share, and repeats: each hit within `repeat` ms of the last divides it by 1 + again x (repeats so far)
export const HIT_FLASH = { lift: 0.25, ms: 90, pow: 2, r0: 0.6, bld: 0.4, repeat: 500, again: 1.5 };
// the Behemoth riders' draw before a volley that is due, and how long past due a drawn bow is held (s)
// The Dragon Roost's hatching progress (0..1, 0 while it does not hatch), eased toward the snapshot's whole percent
// (about one a second) once a frame, so the egg swells and glows smoothly (kept in the actor's st)
function hatchPh(e, c) {
  const st = c.a.st || (c.a.st = {}), x = e.extra || {}, on = x.ht != null && x.ht >= 0;
  const now = c.now || performance.now();
  if (st.phT === now) return st.ph;
  const goal = on ? Math.min(1, (x.hx || 0) / 100) : 0, dt = st.phT ? Math.min(1, (now - st.phT) / 1000) : 1;
  st.ph = st.ph == null || !on ? goal : st.ph + (goal - st.ph) * Math.min(1, dt * 1.5); st.phT = now;
  return st.ph;
}
const RIDER_DRAW = 0.35, RIDER_HOLD = 0.3, RIDER_VOLLEY = 250;
// s: how long a unit with a 'sink' clip that has left the list is held for a 'morph' event that may follow
const MORPH_WAIT = 0.25;
// An actor whose entity leaves the list with no death yet is held VANISH_GRACE s, drawn where it was, when the entity
// is gone from the game (not merely hidden or in a transport) and its last place is still in our sight: a 'die' event
// that comes a little later (a kill between ticks, a message split) still finds it. One the fog took goes at once.
// A removed actor is remembered REVIVE_FOR s, so a late 'die' brings it back to play its death (event()).
const VANISH_GRACE = 0.3, REVIVE_FOR = 1.5;
// Per-instance values from the game, by game kind: the one place to say how a kind's entity feeds a model's
// channels and variant bits beyond the standard ones (aim, tracks, damage, built ...; see channels() below).
//   kind: { ch: { name: (e, c) => number }, vb: { name: (e, c) => boolean }, atk: (e, c) => clip name,
//           clip: (e, c) => null | name (held while returned) | [name, ms started] (a one-shot, played once from then)
//                 | { clip, phase } (a phase the game gives: the Dreadnought's fuse) }
// `ch` feeds the model's channel `name` (meta.channels / drivers), `vb` sets the variant bit `name` (meta.variants) when
// it returns true (on top of the bit's own damage / built / upgrade rule and opt.variants), `atk` picks the clip for
// each new shot (instead of 'attack' and meta.attackClip; a name the model lacks plays 'attack'). c: { data (the kind's
// data.json entry), mine(owner) (whether that owner is the viewer's side), ent(id) (another entity this view knows, or null), a (the actor: keep any state of your own in
// a.st, an object made for the purpose) }. Read only what the snapshot carries (e.fl, e.extra, e.ab, e.tgt) or the
// client keeps (e.shotX / e.shotY / e.shotT: where its last shot went, from the 'shot' events, see event()). A name the
// model does not declare is skipped, so a model may lag its entry. Called each frame for instances on screen; keep
// them cheap. The viewer runs the same entries on a made-up entity (viewer.html ?ent=, shot3d --ent).
export const INSTANCE = {
  // Siege Mortar: the gun's elevation, 0 at its shortest shot (minRange) .. 1 at its longest (range), from where its
  // target stands (e.tgt) or, failing that, where its last shell went; held between shots, cranked over a second or so
  mortar: { ch: { range: (e, c) => crank(c.a, 'range', rangeFrac(e, c), 1.2) } },
  // Brood Hollow: one bit per stored brood charge (extra.ch, 0..6, fractional while one refills): c1..c6, the full pods
  // in the nest
  // Gyrocopter: its Sky Rockets clip for a shot at an aircraft once the research is fitted (fl bit 18), else the guns
  // (an aircraft circling its mark often has no target in the snapshot between passes: the shot's weapon then says)
  gyro: { atk: (e, c) => ((e.fl & (1 << 18)) && (airTarget(e, c) || (e.tgt == null && c.data.aaUp && e.shotW === c.data.aaUp.weapon)) ? 'rockets' : 'attack') },
  // Dreadnought: its flak (the aa weapon, fitted with the Flak Turret: fl bit 18, line `!e.data.mites && aa_weapon(e)`)
  // plays 'attack_flak'; 'self_destruct' over the fuse (snapshot ab.fuse = [seconds left, fuse]); the 'flak' bit
  dreadnought: {
    vb: { flak: (e) => !!(e.fl & (1 << 18)) },
    clip: (e, c) => { const f = e.ab && e.ab.fuse; return Array.isArray(f) && f[1] > 0 ? { clip: 'self_destruct', phase: 1 - f[0] / f[1] } : null; },
  },
  // Dragon Roost (snapshot extra from boss_extra(): sp Sprigs given, hx hatching %, ht seconds left or -1 before it
  // starts): a lit rune r1..r8 per Sprig; while it hatches the clip 'hatching' at the progress as its phase, the same
  // as the channel 'hatch' (the glow, the embers), eased so the whole percents the snapshot sends do not step; the
  // egg's rocking on the channels rockZ / rockX, harder as the end nears; cracks k1..k5 in the last quarter; and
  // 'hatch' once when the Dragon comes out (the hatching ends: ht goes back to -1 or the extra goes)
  roost: {
    vb: Object.assign(Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => ['r' + n, (e) => !!(e.extra && e.extra.sp >= n)])),
      Object.fromEntries([1, 2, 3, 4, 5].map((n) => ['k' + n, (e) => !!(e.extra && e.extra.ht >= 0 && e.extra.hx >= 70 + n * 5)]))),
    ch: { hatch: (e, c) => hatchPh(e, c),
      rockZ: (e, c) => { const p = hatchPh(e, c), t = (c.now || performance.now()) / 1000; return p > 0 ? (0.015 + 0.09 * p * p) * (Math.sin(t * 3.1 + c.a.id) + 0.4 * Math.sin(t * 11.3)) * (0.6 + 0.4 * Math.sin(t * 0.7)) : 0; },
      rockX: (e, c) => { const p = hatchPh(e, c), t = (c.now || performance.now()) / 1000; return p > 0 ? (0.01 + 0.06 * p * p) * Math.sin(t * 2.3 + 1 + c.a.id) : 0; } },
    clip: (e, c) => {
      // (the simulation removes the Roost as the Dragon comes out: sync keeps the actor for its 'hatch', a.gone)
      if (c.a.gone) return ['hatch', c.a.gone];
      const st = c.a.st || (c.a.st = {}), x = e.extra || {}, on = x.ht != null && x.ht >= 0;
      if (st.on && !on && st.hx >= 90) st.hatchT = c.now;
      st.on = on; if (on) st.hx = x.hx;
      if (st.hatchT && c.now - st.hatchT < 3000) return ['hatch', st.hatchT];
      return on ? { clip: 'hatching', phase: hatchPh(e, c) } : null;
    },
  },
  // Engineer: the aether canister in its back frame while it carries aether (fl bit 8)
  engineer: { vb: { aether: (e) => !!(e.fl & 8) } },
  // Sprig: the aether glowing in its basket while it carries aether (fl bit 8), as the Engineer's
  sprig: { vb: { aether: (e) => !!(e.fl & 8) } },
  // Ancient Spire (neutral; extra.ctrl: the holder, snapshot `if (e.ctrl != null) extra.ctrl = e.ctrl`): 'held' bit and
  // clip while a player holds it; drawn in the holder's colour (see sync)
  spire: { vb: { held: (e) => !!(e.extra && e.extra.ctrl != null) }, clip: (e) => (e.extra && e.extra.ctrl != null ? 'held' : null) },
  // Relic Engine (neutral, as the Spire: extra.ctrl the holder, drawn in its colour; and while a player's workers take
  // it, extra.cp the capture in % and extra.cpp who: the channel 'capture', 0..1, for a model that shows it)
  relic: { vb: { held: (e) => !!(e.extra && e.extra.ctrl != null) }, clip: (e) => (e.extra && e.extra.ctrl != null ? 'held' : null),
    ch: { capture: (e) => (e.extra && e.extra.cp != null ? e.extra.cp / 100 : 0) } },
  // Landmine: 'own', the owner's marker flag, shown to the mine's own side only (the viewer and allies: c.mine, from
  // opt.isAlly / opt.me or what fxCtx was given); an enemy who detects it sees the bare dome
  mine: { vb: { own: (e, c) => c.mine(e.owner) } },
  // Elder Dragon: on the ground (fl bit 23 landed or 29 held down: onGround) it fires the landed 'breath', in the air
  // 'attack'. The rest is the engine's, for any kind whose model has 'land' and 'takeOff' (K.lands; see `lands` in
  // install): ground or air by those bits, the transitions, 'deathLanded', no airborne flinch on the ground, and the
  // casts from the simulation's own 'roar' and 'inferno' events (event())
  // (aimMax: its neck's reach until the model's meta gives one: 1.2 rad of aim, 0.9 at the neck with its share 0.75)
  dragon: { atk: (e) => (onGround(e) ? 'breath' : 'attack'), aimMax: 1.2 },
  // Mossback Behemoth: its howdah archers shoot as hidden riders; the page marks the beast's riderT (game.js shot
  // handler). The channel 'rider' (0 at rest, 1 fully drawn): with volleys coming at a steady pace (the last gap
  // 0.6 .. 4 s) it eases up over RIDER_DRAW s before the next one is due and drops to 0 at the loose (a new riderT),
  // or at the latest RIDER_HOLD s past the time it was due; otherwise it eases up over 0.15 s after the shot and drops
  // to 0 0.15 s later
  behemoth: { ch: { rider: (e, c) => {
    const st = c.a.st || (c.a.st = {}), now = performance.now();
    // (its two riders loose a few frames apart: a riderT within RIDER_VOLLEY ms of the volley's first is the same
    // volley, so the pace is measured between volleys, st.vT)
    if (e.riderT !== st.rT) {
      if (!(st.vT && e.riderT && e.riderT - st.vT < RIDER_VOLLEY)) { st.gap = st.vT && e.riderT ? e.riderT - st.vT : 0; st.vT = e.riderT; }
      st.rT = e.riderT;
    }
    if (!st.rT) return 0;
    if (st.gap >= 600 && st.gap <= 4000) {
      const until = st.vT + st.gap - now;
      return until > RIDER_DRAW * 1000 || until < -RIDER_HOLD * 1000 ? 0 : smooth01(1 - until / (RIDER_DRAW * 1000));
    }
    const t = (now - st.rT) / 1000;
    return t < 0 || t >= 0.3 ? 0 : t < 0.15 ? smooth01(t / 0.15) : 1;
  } } },
  // Skywatch Aerostat (the simulation packs, for a kind with data.mites, the Mites on the rack in fl bits 13..15 and
  // bit 20 while one is being made: snapshot(), sim_bundle.js `fl |= (e.mites << 13) | ...`): a claw shows
  // a Mite per stored one, 'assemble' plays while one is being made ('cast_drop' is set by the drop event: event())
  balloon: {
    // (Mites stored: fl bits 13-15; bit 20: one being assembled)
    vb: { m1: (e) => ((e.fl >> 13) & 7) >= 1, m2: (e) => ((e.fl >> 13) & 7) >= 2, m3: (e) => ((e.fl >> 13) & 7) >= 3, m4: (e) => ((e.fl >> 13) & 7) >= 4, m5: (e) => ((e.fl >> 13) & 7) >= 5 },
    clip: (e) => ((e.fl & (1 << 20)) ? 'assemble' : null),
  },
  // transports (cargo load in fl bits 9..12: `fl |= min(15, cargo_load(e)) << 9`): 'load' / 'unload' once when the
  // load goes up / down, the 'loaded' bit while it carries any; the Dirigible's 'boost' while Afterburner runs (fl bit
  // 28: `if (e.boost_t > 0) fl |= 1 << 28`)
  dropship: { vb: { loaded: (e) => ((e.fl >> 9) & 15) > 0 }, clip: (e, c) => cargoClip(e, c) || ((e.fl & (1 << 28)) ? 'boost' : null) },
  duskowl: { vb: { loaded: (e) => ((e.fl >> 9) & 15) > 0 }, clip: (e, c) => cargoClip(e, c) },
  hollow: { vb: Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => ['c' + n, (e) => !!(e.extra && e.extra.ch >= n - 0.001)])) },
  // Landship Slipway and Airship Dock: the hull on the ways grows with the item in hand (extra.q[0][1], its % done):
  // the Slipway's way is empty when idle (s1..s4: keel and floors, lower plating, sides and deck, turret and funnels);
  // the Dock always shows a hull part-built (k1, k2), finished in two more stages while it works (k3, k4)
  slipway: { vb: { s1: (e) => qp(e) >= 0, s2: (e) => qp(e) >= 30, s3: (e) => qp(e) >= 60, s4: (e) => qp(e) >= 85 } },
  dock: { vb: { k1: () => true, k2: (e) => qp(e) < 0 || qp(e) >= 33, k3: (e) => qp(e) >= 66, k4: (e) => qp(e) >= 90 } },
};
// An aircraft on the ground: the Dragon landed (fl bit 23, boss_flags: from touchdown until its take-off is over) or
// held there (bit 29: an aircraft dragged down by Deep Roots, snapshot `e.ground_t > 0`, or a Dragon not airborne,
// boss_flags `bs.mode && !e.air`). (The page's e.air already reads bit 29; the kind's data alone says "air" always.)
const FL_LANDED = 1 << 23, FL_DOWN = 1 << 29;
const onGround = (e) => !!(e.fl & (FL_LANDED | FL_DOWN));
// how far along the item at the head of a building's queue is, in % (-1 with nothing in hand)
const qp = (e) => (e.extra && e.extra.q && e.extra.q[0] ? e.extra.q[0][1] : -1);
// a transport's load changing: ['load' | 'unload', ms it began] for the one-shot clip (state in c.a.st)
function cargoClip(e, c) {
  const st = c.a.st || (c.a.st = {}), n = (e.fl >> 9) & 15;
  if (st.cg == null) st.cg = n;
  if (n !== st.cg) { st.cgClip = n > st.cg ? 'load' : 'unload'; st.cgT = c.now; st.cg = n; }
  // (null once the clip is over, so a state clip after it, the Afterburner's, can play)
  const C = c.a.K && c.a.K.kind.clips[st.cgClip];
  return st.cgT && C && c.now - st.cgT < C.dur * 1000 ? [st.cgClip, st.cgT] : null;
}
// whether what it shoots at flies (e.aimAir from the client, else the target entity's own flag)
function airTarget(e, c) { if (e.aimAir != null) return !!e.aimAir; const t = e.tgt != null ? c.ent(e.tgt) : null; return !!(t && t.air); }
// the distance to what a gun aims at, as 0 (min range) .. 1 (max range); null when it has nothing to aim at
function rangeFrac(e, c) {
  const t = e.tgt != null ? c.ent(e.tgt) : null;
  const x = t ? t.x : e.shotX, y = t ? t.y : e.shotY;
  if (x == null) return null;
  const lo = (c.data.minRange || 0) * T, hi = (c.data.range || 1) * T, d = Math.hypot(x - e.x, y - e.y);
  return clamp01((d - lo) / Math.max(1, hi - lo));
}
// a value that follows its goal at a steady rate (per second), and stays put while the goal is null
function crank(a, key, goal, rate) {
  const st = a.st || (a.st = {}), now = performance.now(), v = st[key] == null ? (goal == null ? 0 : goal) : st[key];
  const dt = st[key + 'T'] ? Math.min(0.25, (now - st[key + 'T']) / 1000) : 0;
  st[key + 'T'] = now;
  if (goal == null) return (st[key] = v);
  return (st[key] = v + Math.max(-rate * dt, Math.min(rate * dt, goal - v)));
}
// an INSTANCE entry compiled against a baked kind: [[channel index, fn], ...] and [[bit, fn], ...]
function compileInstance(entry, baked) {
  if (!entry) return null;
  const ch = [], vb = [];
  for (const [nm, fn] of Object.entries(entry.ch || {})) { const i = baked.channels.indexOf(nm); if (i >= 0) ch.push([i, fn]); }
  for (const [nm, fn] of Object.entries(entry.vb || {})) { const i = baked.variants.indexOf(nm); if (i >= 0) vb.push([i, fn]); }
  return ch.length || vb.length ? { ch, vb } : null;
}
// the channels and variant bits an INSTANCE entry gives a made-up entity (the viewer): { ch: { name: v }, bits }
export function instanceValues(gameKind, baked, e, data = {}, ent = () => null) {
  const I = compileInstance(INSTANCE[gameKind], baked), out = { ch: {}, bits: 0 };
  if (!I) return out;
  const c = { data, ent, a: {} };
  for (const [i, fn] of I.ch) { out.ch[baked.channels[i]] = fn(e, c) || 0; }
  for (const [i, fn] of I.vb) if (fn(e, c)) out.bits |= 1 << i;
  return out;
}

export function makeActors(stage, opt = {}) {
  const heightAt = opt.heightAt || (() => 0);
  // the viewer's side (a Landmine's own flag): opt.isAlly(owner) / opt.me, else what fxCtx() is given
  const viewer = { me: opt.me, isAlly: opt.isAlly || null };
  const mineSide = (o) => (viewer.isAlly ? !!viewer.isAlly(o) : viewer.me != null && o === viewer.me);
  const data = opt.data || globalThis.GAME_DATA || { units: {}, buildings: {} };
  const q = Object.assign({}, QUALITY.high, typeof opt.quality === 'string' ? QUALITY[opt.quality] : opt.quality || {});
  // card edges: alpha to coverage where the stage multisamples, dithered where it does not (its Low tier); followed
  // each frame, as the tier can change in play
  const cutMode = () => opt.cutout || (stage.T && stage.T.msaa === 0 ? 'dither' : stage.T ? 'a2c' : q.cutout) || 'a2c';
  RIG.setCutoutMode(cutMode());
  // detail layers at 512 on High, 256 below (a quarter of their graphics memory), by the stage's tier unless given.
  // stage.detailTier, where the page sets it, is the tier the player chose (index.js: High for automatic quality):
  // the automatic steps between tiers leave the size alone, since a change of size makes every layer anew over
  // seconds of 60 to 110 ms frames (measured: the fight at 1080p after a step to Medium), and the size costs memory,
  // not frame time (the game camera never samples the top level).
  const detailSize = () => opt.detail || ((stage.detailTier || stage.tierName) ? ((stage.detailTier || stage.tierName) === 'high' ? 512 : 256) : q.detail || 512);
  RIG.setDetailSize(detailSize());
  const teamColor = opt.teamColor || ((owner) => (globalThis.COLORS && globalThis.COLORS[owner]) || ['#c0392b', '#2e6fd8', '#3f9d4b', '#d9a21b', '#8e4fc2', '#1fa3a0'][((owner | 0) % 6 + 6) % 6]);
  // units (not buildings) are drawn this much larger than authored (DESIGN.md "Drawn size")
  const unitScale = opt.unitScale || 1.15;
  const root = new THREE.Group(); root.name = 'actors'; stage.scene.add(root);
  const shadowRoot = new THREE.Group(); shadowRoot.name = 'actor-shadows'; stage.scene.add(shadowRoot);
  // (the batches never move: each instance is placed by the shader, so their matrices are made once when a kind is
  // installed, and the scene's per-frame update does not walk the ~700 groups and meshes under these two roots)
  root.matrixAutoUpdate = shadowRoot.matrixAutoUpdate = false;
  root.updateMatrixWorld = shadowRoot.updateMatrixWorld = function () {};
  const detach = RIG.attachShadows(stage, [shadowRoot]);
  // the effects layer (view3d/fx.js), when the page gives one: it draws the models' emitters and their deaths. Without
  // it the preview below draws lights and puffs (viewer, stress test); with it the preview keeps only the lights,
  // which fx.js does not draw.
  const FXL = opt.fx || null;
  // (opt.puffs: false keeps the preview to lights, as in the game, where fx.js draws the smoke)
  const fx = q.fx || FXL ? fxPreview(stage.scene, { puffs: !FXL && opt.puffs !== false, upgrades: opt.upgrades }) : null;
  // a soft dark disc on the ground under every flyer (one instanced draw)
  const blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false, alphaMap: blobTex() }), 256);
  blobs.count = 0; blobs.frustumCulled = false; blobs.userData.noAO = true; blobs.renderOrder = 1; stage.scene.add(blobs);
  const BM = blobs.instanceMatrix.array;

  const kinds = new Map();         // game kind -> { kind (baked), main: [3 batches], shad: [3], stand, ... (see install) }
  const pending = new Map();       // game kind -> promise of the above
  const urgent = new Set();        // game kinds asked for at prio 0 (on the screen) while loading
  const drops = [];                // recent 'drop' events: { x, y (map px), t }
  const actors = new Map();        // entity id -> actor
  const list = [];                 // the same actors, dense (each knows its index), for the per-frame passes
  let vis = [], visN = 0;          // this frame's actors in view or casting into it
  const teamCache = new Map();
  const st = { ms: 0, instances: 0, drawn: 0, culled: 0, tris: 0, calls: 0, shadowTris: 0, shadowCalls: 0, byLod: [0, 0, 0], kinds: 0, split: null };
  // where the time goes, ms per frame averaged since the last resetSplit(): sync, motion (ground walked, tracks,
  // placing), cull, lod, clip (clip choice and blend), fill (channels, variants, the batch writes, the preview), end
  // (batches closed, flyer shadows, the preview's buffers)
  const SPLIT = ['sync', 'motion', 'cull', 'lod', 'clip', 'fill', 'end'];
  let acc = null; const resetSplit = () => { acc = { frames: 0 }; for (const k of SPLIT) acc[k] = 0; }; resetSplit();
  const frustum = new THREE.Frustum(), shadowFrustum = new THREE.Frustum(), _m = new THREE.Matrix4();
  const camPos = new THREE.Vector3();
  let frameNo = 0, lastNow = 0, lodPush = 0, pushT = -99;

  const airTurnC = new Map();
  const airTurn = (k) => { let r = airTurnC.get(k); if (r == null) { const d = info(k) || {}; r = d.turn || (d.glide && d.glide.turn) || AIR_TURN; airTurnC.set(k, r); } return r; };
  const info = (k) => (data.units && data.units[k]) || (data.buildings && data.buildings[k]) || null;
  const isBld = (k) => !!(data.buildings && data.buildings[k]);
  function team(owner) {
    let c = teamCache.get(owner);
    if (!c) { c = new THREE.Color(teamColor(owner)); teamCache.set(owner, c); }   // a CSS colour is sRGB; Color keeps it linear, as rig wants
    return c;
  }

  // ---- kinds: a model file when there is one, else a stand-in baked from the kind's data. What the per-frame passes
  // need of a kind is worked out here once: its channels as codes, its idle variants, its emitters.
  const CH = { aim: 1, pitch: 3, trackL: 5, trackR: 6, steer: 7, walk: 8, climb: 10, damage: 11, built: 12, turn: 14 };
  function install(gameKind, baked, stand) {
    // unitScale is one number for every unit, or a function of the kind (the draw-scale table in index.js).
    RIG.setDrawScale(baked, isBld(gameKind) ? 1 : (typeof unitScale === "function" ? unitScale(gameKind) || 1.15 : unitScale));
    // (death clips' touchdown, where the model's meta gives none: RIG.deathTouch)
    if (!baked.meta.clips) baked.meta.clips = {};
    for (const [n, h] of Object.entries(RIG.deathTouch(baked))) { const m = baked.meta.clips[n] || (baked.meta.clips[n] = {}); if (m.hit == null) m.hit = h; }
    const C = baked.clips, MC = baked.meta.clips || {};
    // variants of any clip (X, X_v1, X_v2 ...: each instance keeps one, by its seed), clip events, state sequences
    const vars = {}, events = {};
    for (const nm of Object.keys(C)) {
      if (/_v\d+$/.test(nm)) continue;
      const v = [nm]; for (let i = 1; C[nm + '_v' + i]; i++) v.push(nm + '_v' + i);
      if (v.length > 1) vars[nm] = v;
    }
    for (const nm of Object.keys(C)) if (MC[nm] && MC[nm].events && MC[nm].events.length) events[nm] = MC[nm].events.slice().sort((x, y) => x.at - y.at);
    const states = {};
    for (const [nm, sq] of Object.entries(baked.meta.states || {})) if (sq && C[sq.loop || nm]) states[nm] = { enter: C[sq.enter] ? sq.enter : null, loop: sq.loop || nm, exit: C[sq.exit] ? sq.exit : null };
    const idles = vars.idle || ['idle'];
    // channel codes: 1 aim, 2 aimN, 3 pitch, 4 pitchN (the index in chArg), 5 trackL, 6 trackR, 7 steer, 8 walk, 9 opt.channels,
    // 10 climb, 11 damage, 12 built, 13 an INSTANCE function
    const chCode = new Uint8Array(baked.channels.length), chArg = new Uint8Array(baked.channels.length);
    baked.channels.forEach((nm, i) => {
      if (CH[nm]) chCode[i] = CH[nm];
      else if (/^aim\d$/.test(nm)) { chCode[i] = 2; chArg[i] = +nm[3]; }
      else if (/^pitch\d$/.test(nm)) { chCode[i] = 4; chArg[i] = +nm[5]; }
      else chCode[i] = 9;
    });
    // per-instance values from INSTANCE (by game kind): a channel it feeds takes code 13 (its function in instCh)
    const inst = compileInstance(INSTANCE[gameKind], baked), instCh = [];
    if (inst) for (const [i, fn] of inst.ch) { chCode[i] = 13; instCh[i] = fn; }
    const e = {
      kind: baked, stand, main: [0, 1, 2].map((l) => RIG.makeBatch(baked, l, 'main')), shad: [0, 1, 2].map((l) => RIG.makeBatch(baked, l, 'shadow')),
      vGroups: RIG.variantGroups(baked.meta),
      reach: baked.meta.reach || 0, rooted: !!baked.meta.rooted, pitches: baked.channels.includes('pitch'), pitchLim: baked.meta.pitchLim || null, aaTurret: !!((info(gameKind) || {}).aa && (info(gameKind) || {}).aa.turret), multiW: !!((info(gameKind) || {}).weapons || []).length, wClips: weaponClips(info(gameKind), baked.clips), aaCh: (info(gameKind) || {}).aa && (info(gameKind) || {}).aa.turret ? (baked.meta.aaChannel || (baked.channels.includes('aim0') ? 'aim0' : 'aim')) : null, flakClip: (info(gameKind) || {}).aa && (info(gameKind) || {}).aa.turret && baked.clips.attack_flak ? 'attack_flak' : null, rootMotion: baked.rootMotion || null,
      inst, instCh, instAtk: (INSTANCE[gameKind] && INSTANCE[gameKind].atk) || null, instClip: (INSTANCE[gameKind] && INSTANCE[gameKind].clip) || null, instC: { now: 0, data: info(gameKind) || {}, mine: mineSide, ent: (id) => { const o = actors.get(id); return o ? o.e : null; }, a: null },
      // (a model that lands: its 'land' and 'takeOff' carry the body between the flying height and the ground, and its
      // ground clips stand below its origin, so it is always placed at the flying height: the Dragon)
      lands: !!(C.land && C.takeOff),
      // (a unit with work clips: a worker, which plays them while it works; buildings have their own 'work')
      unitWork: !isBld(gameKind) && !!(C.work || C.work_coal || C.work_aether || C.work_build || C.work_repair),
      // (meta.aimMax, rad: the most an 'aim' channel may turn either way, a neck's reach: a target past it is looked
      // toward as far as it goes, not wrung round to)
      aimMax: baked.meta.aimMax > 0 ? baked.meta.aimMax : (INSTANCE[gameKind] && INSTANCE[gameKind].aimMax) || null,
      via: C.via ? RIG.frameOf(baked, 'via', 0) : -1,   // [court7] the pose a change of clip passes through (VIA_BLEND)
      idles, vars, events, states, hasHit: !!C.hit && baked.meta.flinch !== false, hitSlot: RIG.hitSlot(baked), chCode, chArg, wrap: baked.meta.trackWrap || TRACK_WRAP, ds: 1,
      // motion rigs (MODELS.md): the blow's phase in the attack and a 'ready' clip to hold between shots; turn-in-place
      // clips by the sign of their turn; gaits by speed
      hit: C.attack && baked.meta.clips.attack && baked.meta.clips.attack.hit != null ? baked.meta.clips.attack.hit : -1, ready: !!C.ready,
      // (meta.attackHold: a continuous attack, the Flame Trooper's jet, held as one burst while the shots keep coming)
      hold: !!baked.meta.attackHold,
      // [windup] the attack cycle (data pre, post) for windClip; none for a held attack, one fired on the move, a kind
      // that chooses its clip per shot (INSTANCE atk) or one without an attack clip
      halt: baked.meta.halt && C.halt_0 ? baked.meta.halt : null,
      // (a big body's drawn turn, HEAVY_*: its cap moving and standing, rad/s, and its easing, s; null for small ones)
      heavy: null,
      wind: (() => { const d = info(gameKind) || {}; return d.pre > 0 && !d.fireOnMove && !baked.meta.attackHold && C.attack && !(INSTANCE[gameKind] && INSTANCE[gameKind].atk) && !isBld(gameKind) ? { pre: d.pre, post: d.post || 0, cd: d.cd || 1, seg: baked.meta.windSeg || WIND_SEG[gameKind] || null } : null; })(),
      // (meta.idleLong: [{ after, enter, loop, exit, blend, wake }], the stages whose clips the model has)
      idleLong: (baked.meta.idleLong || []).filter((S) => S && C[S.loop]).map((S) => ({ after: S.after || 0, loop: S.loop, enter: C[S.enter] ? S.enter : null, exit: C[S.exit] ? S.exit : null, blend: S.blend || 0, wake: S.wake || 0 })).sort((x, y) => x.after - y.after),
      // the attack clip by what is attacked (meta.attackClip: { ground, air }, e.g. a Roc's stoop at ground targets),
      // and each attack clip's blow phase
      atkRule: baked.meta.attackClip || null, dmgAt: baked.meta.damagedAt != null ? baked.meta.damagedAt : 0.5,
      hitOf: Object.fromEntries(Object.keys(C).map((n) => [n, baked.meta.clips[n] && baked.meta.clips[n].hit != null ? baked.meta.clips[n].hit : -1])),
      // (a clip's held top of its wind-up, [from, to] in phases (meta clips windHold): windClip stretches it to fill a
      // wind-up longer than the clip's own)
      windHold: Object.fromEntries(Object.keys(C).filter((n) => baked.meta.clips[n] && baked.meta.clips[n].windHold).map((n) => [n, baked.meta.clips[n].windHold])),
      turnPos: null, turnNeg: null, turnPosA: 0, turnNegA: 0,
      gaits: (baked.meta.gaits || []).filter((g) => C[g.clip]).map((g) => ({ clip: g.clip, speed: g.speed, dist: C[g.clip].dist || 1 })),
      // blows on the move baked at several speeds (meta.moveStrikes: [{ clip, speed }], tiles/s), blended as the gaits
      strikes: (baked.meta.moveStrikes || []).filter((g) => C[g.clip]).map((g) => ({ clip: g.clip, speed: g.speed })).sort((x, y) => x.speed - y.speed),
      emitters: baked.emitters.filter((m) => m.when !== 'shot' && m.type !== 'muzzle'), muzzles: baked.emitters.filter((m) => m.when === 'shot' || m.type === 'muzzle'),
      mat: matOf(gameKind),
    };
    e.ds = baked.drawScale || 1;
    e.aims = baked.channels.includes('aim') || baked.channels.includes('pitch');
    for (const nm of ['turn_l', 'turn_r']) {
      const tc = baked.meta.clips[nm]; if (!C[nm] || !tc || !tc.turn) continue;
      if (tc.turn > 0) { e.turnPos = nm; e.turnPosA = tc.turn; } else { e.turnNeg = nm; e.turnNegA = -tc.turn; }
    }
    { const d = info(gameKind) || {}, r = d.radius || 0;
      if (r >= HEAVY_R && !isBld(gameKind) && !(d.tags || []).includes('air')) {
        const cap = HEAVY_CAP * Math.pow(HEAVY_R / r, 1.5), tn = e.turnPos || e.turnNeg, ta = e.turnPos ? e.turnPosA : e.turnNegA;
        e.heavy = { cap, still: tn && C[tn].dur ? Math.min(cap, HEAVY_STEP * ta / C[tn].dur) : cap, tau: HEAVY_TAU * Math.sqrt(r / HEAVY_R) };
        // (a kind the simulation turns at its own rate, data turn, is drawn where the simulation has it: only a light
        // smoothing, never held below twice that rate, so the pivot seen is the one the game plays)
        if (d.turn > 0) e.heavy = { cap: Math.max(cap, 2 * d.turn), still: Math.max(e.heavy.still, 2 * d.turn), tau: HEAVY_TURN_TAU };
      } }
    for (const b of e.main) root.add(b.group);
    for (const b of e.shad) shadowRoot.add(b.group);
    // (their matrices made once, here: see root above)
    for (const b of [...e.main, ...e.shad]) { b.group.traverse((o) => { o.matrixAutoUpdate = false; }); b.group.updateMatrixWorld(true); }
    // (a kind replaced by its hero level, or back: the old batches go)
    const old = kinds.get(gameKind);
    if (old && old !== e) { for (const b of old.main.concat(old.ghost || [], old.see || [])) { root.remove(b.group); b.dispose(); } for (const b of old.shad) { shadowRoot.remove(b.group); b.dispose(); } }
    e.hero = !!baked.meta.hero && /#hero$/.test(baked.name || '');
    kinds.set(gameKind, e); st.kinds = kinds.size;
    // actors that were waiting for this kind
    for (const a of list) if (a.kindName === gameKind) a.K = e;
    return e;
  }
  // bakes come from the bakery (view3d/bakery.js: baked files, the IndexedDB cache, else a pool of bake workers)
  const bakery = opt.bakery || getBakery();
  // a kind with a model file (opt.modelIds: a fixed list instead, for tests); the rest get stand-ins
  const hasModel = (k) => (opt.modelIds ? Promise.resolve(opt.modelIds.includes(k)) : bakery.hasModel(k));
  // (prio: 0 for a kind on the screen now, from sync; 1 for preloading. The bakery makes the urgent ones first, and a
  // preloading kind that shows up on the screen moves up: see bakery.js once())
  const bakeStand = (k, prio) => bakery.stand(k, info(k), isBld(k), prio).then((kd) => install(k, kd, true));
  function load(gameKind, prio = 0) {
    if (kinds.has(gameKind)) return Promise.resolve(kinds.get(gameKind));
    if (pending.has(gameKind)) {
      if (prio === 0 && !urgent.has(gameKind)) { urgent.add(gameKind); hasModel(gameKind).then((m) => (m ? bakery.model(gameKind, undefined, { prio: 0 }) : bakery.stand(gameKind, info(gameKind), isBld(gameKind), 0))).catch(() => {}); }
      return pending.get(gameKind);
    }
    if (prio === 0) urgent.add(gameKind);
    const p = hasModel(gameKind).then((m) => (m ? bakery.model(gameKind, undefined, { prio }).then((kd) => install(gameKind, kd, false)) : bakeStand(gameKind, prio)))
      .catch((e) => { console.error('[actors] ' + gameKind + ': ' + (e && e.message || e) + '; drawing a stand-in'); return bakeStand(gameKind, prio); })
      .finally(() => pending.delete(gameKind));
    pending.set(gameKind, p);
    return p;
  }
  // The hero level (lod -1: MODELS.md) for every instance of a kind, or back to the ordinary kind: only on request (the
  // menu's close-ups), never by the camera. Baked the first time it is asked for; resolves when it is drawn.
  function hero(gameKind, on = true) {
    return hasModel(gameKind).then((m) => !m ? null : bakery.model(gameKind, undefined, { hero: !!on }).then((kd) => { kd.name = gameKind + (on && kd.meta.hero ? '#hero' : ''); return install(gameKind, kd, false); }));
  }
  // what a kind is made of, for impacts (FX ctx.target)
  function matOf(k) {
    const d = info(k) || {}, tg = d.tags || [];
    if (isBld(k)) return d.faction === 'court' ? 'wood' : 'stone';
    return tg.includes('mech') ? 'metal' : tg.includes('fey') ? 'fey' : 'flesh';
  }

  // ---- the clip an entity shows (as oblique/view.js unitState decides it), into a.cClip and a.cPhase (no objects
  // made per frame)
  function hurry(a, f, t0, now) {                // a pose begun before the unit set off runs out over HURRY s
    if (!a.mvT || a.mvT < t0) return f;
    const k = (now - a.mvT) / 1000 / HURRY;
    return k >= 1 ? 1 : f + (1 - f) * k;
  }
  function idleOf(a, K, now) {
    a.cClip = 'idle'; a.cPhase = ((now / 1000 + a.seed * 7) / K.kind.clips[pick(K, 'idle', a.seed)].dur) % 1;
  }
  // the variant of a clip an instance keeps (by its seed); the clip itself when it has none
  function pick(K, nm, seed) { const v = K.vars[nm]; return v ? v[Math.floor(seed * 977) % v.length] : nm; }
  // Gaits (meta.gaits: [{ clip, speed }] by speed, tiles/s): the two that bracket the drawn speed, blended by where the
  // speed lies between theirs, on one shared phase that advances by the ground covered over the blended stride (so
  // the feet stay in step as the blend changes). Sets a.cClip / a.cPhase to the heavier gait and a.gB / a.gW to the
  // other's frame and weight.
  function gait(a, K) {
    // ([beasts6] in the model's tiles a second, as the gaits' speeds are; see strike)
    const G = K.gaits, v = a.wv / T / (K.ds || 1);
    let i = 0; while (i < G.length - 1 && v > G[i + 1].speed) i++;
    const g0 = G[i], g1 = G[Math.min(G.length - 1, i + 1)];
    const w = g1 === g0 ? 0 : clamp01((v - g0.speed) / (g1.speed - g0.speed)), dist = g0.dist + (g1.dist - g0.dist) * w;
    a.gPh = (a.gPh + a.dWalk / dist) % 1;
    const ph = (a.gPh + a.seed) % 1, heavy = w > 0.5 ? g1 : g0, light = w > 0.5 ? g0 : g1;
    // the clip shown is 'walk' whichever gait is heavier, so a change of gait is a blend, not a clip change
    a.cClip = 'walk'; a.cPhase = ph; a.gClip = heavy.clip; a.gName = 'walk';
    a.gB = RIG.frameOf(K.kind, light.clip, ph); a.gW = w > 0.5 ? 1 - w : w;
  }
  // Blows on the move by speed (meta.moveStrikes: [{ clip, speed }], tiles/s). attack_move is played by time (its hit
  // lands on the shot), so its legs keep pace with the ground at one speed only; a model bakes it at several speeds
  // (attack_move_slow, attack_move, attack_move_fast) and the two that bracket the drawn speed are blended at the same
  // phase, by where the speed lies between theirs, as the gaits are. The clip shown keeps the name chosen with the
  // shot (a.gName), so a change of weight is a blend, not a clip change. Called when a strike clip was chosen.
  function strike(a, K) {
    // ([beasts6] the speed in the MODEL's tiles a second, as the clips' speeds are: a kind drawn at 1.3, the Spider,
    // ran its fastest strike's legs 1.3 times faster than the ground went by, the feet sliding back)
    const S = K.strikes, v = a.wv / T / (K.ds || 1);
    let i = 0; while (i < S.length - 1 && v > S[i + 1].speed) i++;
    const s0 = S[i], s1 = S[Math.min(S.length - 1, i + 1)];
    const w = s1 === s0 ? 0 : clamp01((v - s0.speed) / (s1.speed - s0.speed)), heavy = w > 0.5 ? s1 : s0, light = w > 0.5 ? s0 : s1;
    a.gName = a.cClip; a.gClip = heavy.clip;
    a.gB = RIG.frameOf(K.kind, light.clip, a.cPhase); a.gW = w > 0.5 ? 1 - w : w;
  }
  // Sequences (meta.states: { state: { enter, loop, exit } }): entering the state plays `enter` once, then `loop`
  // (at the state's own phase, so an attack's loop keeps the shot timing), and leaving it plays `exit` once before
  // whatever comes next; changes between them blend as any clip change. 'ready' (the aim held between shots) counts
  // as the attack. A death ends a sequence at once.
  function sequence(a, K, now) {
    const st = a.cClip === 'ready' && a.seqName === 'attack' ? 'attack' : a.cClip, C = K.kind.clips;
    if (st === 'death') { a.seqName = null; return; }
    if (!a.seqName) { if (!K.states[st]) return; a.seqName = st; a.seqSeg = K.states[st].enter ? 0 : 1; a.seqT = now; }
    // ([windup] an `enter` begun by a wind-up runs quicker, up to WIND_RATE, so that it is done by the release: seqK)
    const S = K.states[a.seqName], el = (now - a.seqT) / 1000 * (a.seqSeg === 0 && a.seqK > 0 ? a.seqK : 1);
    if (st === a.seqName && a.seqSeg < 2) {
      if (a.seqSeg === 0 && el >= C[S.enter].dur) { a.seqSeg = 1; a.seqT = now; a.seqK = 1; }
      if (a.seqSeg === 0) { a.cClip = S.enter; a.cPhase = el / C[S.enter].dur; }
      else { const base = a.cClip; a.cClip = S.loop; a.cPhase = base === 'ready' ? 0 : a.cPhase; }   // (the held aim: the loop's first frame)
      return;
    }
    // leaving: the exit once, then the new state (which may start its own sequence)
    if (a.seqSeg < 2) { if (!S.exit) { a.seqName = null; if (K.states[st]) sequence(a, K, now); return; } a.seqSeg = 2; a.seqT = now; }
    const e2 = (now - a.seqT) / 1000;
    if (e2 < C[S.exit].dur) { a.cClip = S.exit; a.cPhase = e2 / C[S.exit].dur; return; }
    a.seqName = null;
    if (K.states[st]) sequence(a, K, now);
  }
  // Clip events (meta.clips[name].events: [{ at, name, bone, pos }]): when the phase of what plays passes `at`
  // (forward, across a loop's end, however many frames were skipped), opt.onEvent(entity, name, info) and the effects
  // layer's clipEvent(name, info) if it has one. Only for instances on screen.
  function clipEvents(a, K, clip, ph) {
    const list = K.events[clip], same = a.evClip === clip, p0 = same ? a.evPh : -1e-9;
    if (same && ph === p0) return;
    const wrapped = same && ph < p0 && K.kind.clips[clip].loop;
    for (const ev of list) {
      const hit = wrapped ? (ev.at > p0 || ev.at <= ph) : (ev.at > p0 && ev.at <= ph);
      if (!hit) continue;
      const info = { clip, at: ev.at, id: a.id, kind: a.kindName, owner: a.owner, x: a.x, y: a.y, z: a.z };
      if (ev.bone != null && K.kind.boneIdx[ev.bone] != null) {
        const v = bonePoint(K.kind, a.frame, K.kind.boneIdx[ev.bone], ev.pos || [0, 0, 0], a.x, a.y, a.z, Math.PI / 2 - a.face, a.ch, new THREE.Vector3());
        info.x = v.x; info.y = v.y; info.z = v.z;
      }
      if (opt.onEvent) opt.onEvent(a.e, ev.name, info);
      if (FXL && typeof FXL.clipEvent === 'function') FXL.clipEvent(ev.name, info);
    }
  }
  // Aim without a turret (infantry, beasts: a kind with an 'aim' channel whose entity has no e.turret): the angle
  // from the facing to what it shoots at (e.aimX / e.aimY in map px, or opt.aimAt(e) -> { x, y, h }; the game sets
  // neither today, so there the angle stays 0: the simulation faces the unit to its target), held for a cooldown and a second after the shot, then eased back to 0; 'pitch' the
  // elevation to it (e.aimH: tiles above the ground there). Eased so the body does not snap.
  const pitchOf = (a, K, th, dx, dy) => Math.atan2(th - (a.y - a.g) - K.kind.bound.height * K.ds * 0.75, Math.max(0.1, Math.sqrt(dx * dx + dy * dy) / T));
  function aimOf(e, a, K, sec, now) {
    let tx = null, ty = null, th = 0;
    // a free anti-air turret (data aa.turret: the Dreadnought's and the gun wagon's flak) aims at its own marks only
    // (aaA, the bearing of its last flak shot, for 4 s), not where the main guns fire: aaV / aaP, fed to the channel
    // K.aaCh (channels())
    if (K.aaTurret) {
      // ([sync6] on the flak's shot, its bearing: the simulation turns it onto each mark at once, and the eased turret's
      // first shot left from a barrel still swinging round)
      const on = e.aaT && now - e.aaT < 4000 && e.aaA != null, yaw = on ? Math.atan2(Math.sin(a.face - e.aaA), Math.cos(a.face - e.aaA)) : 0, k = on && now - e.aaT < SHOT_BEAR * 1000 ? 1 : Math.min(1, sec * 4);
      // (the short way round: the flak swings through a full circle)
      const dv = Math.atan2(Math.sin(yaw - a.aaV), Math.cos(yaw - a.aaV)); a.aaV = Math.atan2(Math.sin(a.aaV + dv * k), Math.cos(a.aaV + dv * k));
      a.aaP += ((on ? 0.5 : 0) - a.aaP) * k;
      if (e.turret != null || !K.aims) return;
    }
    if (e.aimX != null && e.fireT && now - e.fireT < (a.cd + 1) * 1000) { tx = e.aimX; ty = e.aimY; th = e.aimH || 0; }
    else if (opt.aimAt) { const t = opt.aimAt(e); if (t) { tx = t.x; ty = t.y; th = t.h || 0; } }
    // (else where its last shot went: a tower's 'shot' events, see event(); the simulation sends no target for buildings)
    if (tx == null && e.shotX != null && now - e.shotT < (a.cd + 1) * 1000) { tx = e.shotX; ty = e.shotY; th = e.shotH || 0; }
    let yaw = 0, pitch = 0;
    if (tx != null) {
      const f = a.face, dx = tx - e.x, dy = ty - e.y;   // (from the drawn facing: an aircraft's lags the simulation's)
      yaw = f - Math.atan2(dy, dx); if (yaw > Math.PI || yaw < -Math.PI) yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      pitch = pitchOf(a, K, th, dx, dy);
    }
    const k = Math.min(1, sec * 8), d = (e.isBld || isBld(e.kind)) && e.face != null ? info(e.kind) : null;
    // The frame a shot is made the aim holds still: the shot leaves from the muzzle as it was drawn (fx takes it from
    // the pose of the frame before), and a first shot at a mark the view learns of only with the shot (a Watcher's, a
    // Thornspitter's: the simulation sends no target for them) swung the gun a quarter of the way round in the shot's
    // own frame, so the spore came out of the air 13 px off the muzzle. The pose catches up from the next frame on.
    if (a.aimHold) { a.aimHold = false; if (!(d && d.turn)) return; }
    if (!(d && d.turn)) a.aimV += (yaw - a.aimV) * k;
    a.pitchV += (pitch - a.pitchV) * k;
    // A turreted tower (data turn: Gatling and Cannon Towers, the Blockhouse, the Keep): its guns are where the
    // simulation has turned them (its facing, which it turns at that rate and fires along only once the guns bear), not
    // swung onto each shot as it comes: the guns snapped round at the first shot of a fight and the shell left from where
    // the muzzle had been. Followed a little faster than they turn, so the drawn guns never lag a shot.
    if (d && d.turn) {
      const g = markAt(a, -1, e.face, now);
      // ([sync6] on a shot, put on its mark: markAt)
      if (g !== e.face) { a.aimV = Math.atan2(Math.sin(a.face - g), Math.cos(a.face - g)); a.pitchV = pitch; return; }
      const ty = Math.atan2(Math.sin(a.face - e.face), Math.cos(a.face - e.face)), dv = Math.atan2(Math.sin(ty - a.aimV), Math.cos(ty - a.aimV)), mx = d.turn * 1.5 * sec + 0.004;
      a.aimV = Math.atan2(Math.sin(a.aimV + Math.max(-mx, Math.min(mx, dv * Math.min(1, sec * 20)))), Math.cos(a.aimV + Math.max(-mx, Math.min(mx, dv * Math.min(1, sec * 20)))));
    }
  }
  // the time of the last shot (ms): fireT, or for a kind with an INSTANCE atk rule a free anti-air turret's shot
  // (aaT: game.js and event() set it instead of fireT for the Dreadnought's flak), whichever is later
  // Shot times by weapon. A kind with secondary weapons (data weapons: the Landship's and the Colossus's flamethrowers
  // and AA guns) plays its attack clip on its main weapon's shots alone (mainT, from event()), and a secondary weapon's
  // own clip where the model names one (attack_<weapon>: attack_flame, attack_autocannon) on that weapon's (wT[w]):
  // game.js sets fireT on every weapon's shot, and the flamethrowers' every 0.3 s held the main gun's recoil at its
  // first frames. A free anti-air turret (data aa.turret: the Dreadnought's and the gun wagon's flak) is marked aaT
  // instead (game.js and event()) and plays attack_flak when the model has it. The latest of these is the shot.
  // a kind's secondary weapons that have a clip of their own: { weapon: 'attack_<weapon>' }
  function weaponClips(d, clips) {
    const o = {}; for (const w of (d && d.weapons) || []) if (w.weapon !== d.weapon && clips['attack_' + w.weapon]) o[w.weapon] = 'attack_' + w.weapon;
    return o;
  }
  function shotTime(e, K) {
    let t = K.multiW ? e.mainT : e.fireT;
    if (K.multiW && e.wT) for (const w in K.wClips) if (e.wT[w] && !(e.wT[w] <= t)) t = e.wT[w];
    if (K.flakClip && e.aaT && !(e.aaT <= t)) t = e.aaT;
    return t;
  }
  // the clip for the shot at shotTime: whose time it is
  function shotClip(e, K, t) {
    if (K.flakClip && e.aaT === t) return K.flakClip;
    if (K.multiW && e.wT) for (const w in K.wClips) if (e.wT[w] === t && e.mainT !== t) return K.wClips[w];
    return 'attack';
  }
  // The attack clip for this shot: 'attack', or by meta.attackClip { ground, air } whether the target flies (e.aimAir
  // when the client knows it, else opt.targetAir(e), else e.aimH over 1.5 tiles). Chosen at each new shot and kept
  // until the next, so a long clip (a stoop) is not swapped halfway.
  function attackOf(e, a, K) {
    // a kind's own rule (INSTANCE atk: the Gyrocopter's Sky Rockets), chosen at each new shot as below
    if (K.instAtk) {
      const ft = shotTime(e, K);
      if (a.atkT !== ft) { a.atkT = ft; const c = K.instC; c.a = a; const n = K.instAtk(e, c); a.atkName = onMove(e, a, K, n && K.kind.clips[n] ? n : 'attack'); }
      return a.atkName || 'attack';
    }
    if (K.multiW || K.flakClip) { const t = shotTime(e, K); if (a.atkT !== t) { a.atkT = t; a.atkName = onMove(e, a, K, shotClip(e, K, t)); } return a.atkName || 'attack'; }
    const R = K.atkRule;
    // (by meta.attackClip: what this shot was aimed at, from the shot event's own end point (e.shotAir, event()) when
    // it is this shot's, else e.aimAir and the rest. Undecided, the choice is made again on the next few frames, as
    // the shot event or the target may come a moment after the fire time: the first shot of a fight played the
    // ground clip at aircraft)
    if (a.atkT !== e.fireT || (a.atkUnk > 0 && a.atkUnk-- > 0)) {
      if (a.atkT !== e.fireT) a.atkUnk = R ? 6 : 0;
      a.atkT = e.fireT;
      let n = 'attack';
      if (R) {
        const own = e.shotAir != null && e.shotT != null && Math.abs(e.shotT - e.fireT) < 100;
        const known = own || e.aimAir != null || !!opt.targetAir;
        const air = own ? e.shotAir : e.aimAir != null ? !!e.aimAir : opt.targetAir ? !!opt.targetAir(e) : (e.aimH || 0) > 1.5;
        if (known) a.atkUnk = 0;
        n = air ? R.air : R.ground; if (!(n && K.kind.clips[n])) n = 'attack';
      }
      a.atkName = onMove(e, a, K, n);
    }
    return a.atkName || 'attack';
  }
  // A blow struck on the move (MODELS.md attack_move): a unit moving at its shot plays the clip's `_move` version
  // where the model has one (attack_move: a one-stride lunge with its own hit), chosen with the shot and kept
  function onMove(e, a, K, n) {
    return (e.fl & 1) && a.wv > WALK_MIN && K.kind.clips[n + '_move'] ? n + '_move' : n;
  }
  // the phase 0..1 of a clip's blow (its `hit`), -1 where it has none
  function hitPh(K, n) { const h = K.hitOf[n]; if (h != null) return h; const m = K.kind.meta.clips && K.kind.meta.clips[n]; return m && m.hit != null ? m.hit : -1; }
  // what a building is doing: 'research', 'work' (production, or working of any other kind) or 'idle'
  // (the snapshot sets no working bit on buildings: a finished building works while its queue runs, not waiting for
  // supply (extra.q, extra.qw), while it hatches (extra.cc) or refits (extra.cv); researching when the item in hand is
  // an upgrade. Under construction it is idle: its own build clip or rising cut shows the work.)
  const upgradesData = data.upgrades || {};
  function workOf(e) {
    const x = e.extra;
    if (x && x.p != null) return 'idle';
    const q = x && Array.isArray(x.q) && x.q.length ? x.q[0] : null;
    // (a refit at 100 % is done: the snapshot before the kind changes is not work)
    const cv = x && Array.isArray(x.cv) && (x.cv[1] || 0) < 100 ? x.cv : null;
    if (!(e.fl & 64) && !(q && !x.qw) && !(x && (x.cc || cv))) return 'idle';
    return e.research || (opt.researching && opt.researching(e)) || (q && upgradesData[Array.isArray(q) ? q[0] : q]) ? 'research' : 'work';
  }
  // [windup] The attack laid on the simulation's cycle (WIND_RATE above): true or false as attackClip, null to leave it
  // to attackClip (a blow struck on the move). The clip's timeline in phases: h its blow; the wind-up from w0 to h
  // (w0 < h), or, for a clip that winds up at its end (WIND_SEG, and a looping clip, whose end runs into its start),
  // from w0 on through its end and round to h; the recovery from h to its end, or to w0 for those two. A loop made to
  // the kind's cooldown (most machines' and beasts' 'attack') plays its recovery at its own speed, as its whole cycle
  // is the cooldown; a one-shot clip is fitted to post.
  function windSeg(K, C, n) {
    // (w0 as a phase past h: beyond 1 for a looping clip, read modulo 1)
    const W = K.wind, c = C[n], dur = c.dur, h = Math.max(0, hitPh(K, n));
    if (W.seg && n === 'attack' && W.seg.w0 > h) return { h, w0: W.seg.w0, wrap: true, dur, own: false };
    // (a loop of another length than the cooldown, the Stinger Swarm's two stings a cycle, is left to attackClip)
    if (c.loop) { if (Math.abs(dur - W.cd) > 0.1) return null; const w = Math.min(0.9, W.pre / dur); return { h, w0: h + 1 - w, wrap: true, dur, own: true }; }
    return { h, w0: 0, wrap: false, dur, own: false };
  }
  // The halt (meta.halt: the Behemoth's clips halt_0.. from quadruped.js haltState): a heavy beast that was walking at
  // its full stride when the simulation stopped it (to strike, it stands for data settle first; or at the end of a
  // move) pulls up over the clip rather than cross-fading from mid-stride into a stand, its feet planted. It starts
  // the clip of the stride's phase just passed, part way in where that clip's stride (its root's travel, haltRoot)
  // reaches the phase it is at, so its first frame is the walk's own pose; the body carries on by the clip's travel
  // (drawOffset: a.leadX / leadZ, kept while it stands and walked off as it sets off again). True while it plays.
  function haltRoot(H, t) { const v = 2 * H.dist / H.brake; return t < H.brake ? v * (t - t * t / (2 * H.brake)) : H.dist; }
  // the body carried on by the halt's clip to this moment (map tiles: the model's own times its drawn scale), as the lead
  // past the simulation's place; set by drawOffset for the frame it draws, so the place and the pose are of one time
  function haltLead(a, e, K, now) {
    const H = K.halt, t = Math.min(haltTime(a, K, now), K.kind.clips['halt_' + a.haltK].dur), tr = (haltRoot(H, t) - a.haltS0) * (K.ds || 1);
    a.leadX = a.haltP0[0] + a.haltD[0] * tr - a.e.x / T; a.leadZ = a.haltP0[1] + a.haltD[1] * tr - a.e.y / T;
  }
  // The halt's own time (s into its clip). A Stomp ordered on the walk (meta.halt.stomp: haltStomp_.., the brake
  // flowing into the rear) is timed by its cast: the stamp, the clip's hit, on the cast event's time plus the game's
  // data stomp.delay, the time between the first frame and the stamp stretched or squeezed by the few hundredths the
  // clip was begun part way in or after the event.
  function haltTime(a, K, now) {
    const t = (now - a.haltT) / 1000;
    if (a.haltC === 'halt') return t;
    const n = a.haltC + '_' + a.haltK, hc = hitPh(K, n) * K.kind.clips[n].dur, rt = (now - a.haltCast) / 1000, D = a.haltDelay, s0 = a.haltS, t0 = a.haltT0;
    return rt >= D ? hc + rt - D : t0 + Math.max(0, rt - s0) * (hc - t0) / Math.max(0.05, D - s0);
  }
  function haltClip(e, a, K, C, now, moving) {
    const H = K.halt;
    if (moving || e.deathT || a.dead) { a.haltT = 0; return false; }
    // (a Stomp's cast under way: the halt that rears, from its start or switched to in its first frames)
    const sd = H.stomp && e.castT && e.castAb === 'stomp' && now - e.castT < 1000 ? castDelay(K, 'stomp') : 0;
    const toStomp = () => { a.haltC = H.stomp; a.haltCast = e.castT; a.haltDelay = sd; a.haltT0 = Math.max(0, (now - a.haltT) / 1000); a.haltS = Math.max(0, (now - e.castT) / 1000); };
    if (!a.haltT) {
      // (only from the full stride: the amble, at least most of the way up to its speed)
      const v = (a.wvPrev || 0) / T;
      if (a.cClip !== 'walk' || !(v > 0.7 * ((info(e.kind) || {}).speed || 9)) || a.gW > 0.3 || !(now - a.haltEnd > 1500 || !a.haltEnd)) return false;
      // (the stride's phase now: the last frame's and this frame's last bit of ground, which the walk has not shown)
      const ph = (((a.cPhase + (a.dWalk || 0) / (C.walk.dist || 1)) % 1) + 1) % 1, k = Math.floor(ph * H.n) % H.n, c = C['halt_' + k];
      if (!c) return false;
      // the clip's travel to the phase it is at (the stride is the walk clip's, model tiles); then the time into it
      const sIn = Math.min(H.dist * 0.98, (ph - k / H.n) * (C.walk.dist || 1)), v0 = 2 * H.dist / H.brake;
      const t0 = H.brake * (1 - Math.sqrt(Math.max(0, 1 - 2 * sIn / (v0 * H.brake))));
      a.haltT = now - t0 * 1000; a.haltK = k; a.haltS0 = haltRoot(H, t0); a.haltD = [Math.cos(e.face || 0), Math.sin(e.face || 0)];
      // (anchored where it is drawn now: whatever the simulation's place still does after this, the body goes by the clip)
      a.haltP0 = [e.x / T + (a.leadX || 0), e.y / T + (a.leadZ || 0)]; a.blendNext = 0.03; a.haltC = 'halt';
      if (sd > 0 && C[H.stomp + '_' + k]) toStomp();
    } else if (sd > 0 && a.haltC === 'halt' && now - a.haltT < 80 && C[H.stomp + '_' + a.haltK]) toStomp();
    const n = a.haltC + '_' + a.haltK, t = haltTime(a, K, now), u = t / C[n].dur;
    haltLead(a, e, K, now);
    // (a plain halt hands over to a cast once braked; the Stomp's own plays to its end)
    if (u >= 1 || (a.haltC === 'halt' && e.castT && now - e.castT < 3000 && t >= H.brake)) { a.haltEnd = now; a.haltT = 0; return false; }
    a.cClip = n; a.cPhase = u; return true;
  }
  function windClip(e, a, K, C, now, sinceShot, moving0) {
    // (an aircraft is always moving: its attack plays out whole, as its casts do)
    const W = K.wind, st = shotTime(e, K) || 0, R = WIND_RATE, moving = moving0 && !a.air;
    // the wind-up under way: begun since the last shot, its release not long past, not called off by a move
    if (e.windT && e.windT > st && a.windX !== e.windT && now < e.windRel + WIND_LATE * 1000) {
      if ((moving && now - e.windT > WIND_CANCEL * 1000) || (a.wSeq && a.uwSeq === a.wSeq)) { a.windX = e.windT; return false; }
      // the clip: by what is attacked where the kind has a rule (meta.attackClip: the Spitter's at aircraft)
      let n = 'attack';
      // (a model's first draw, meta.windSeg.first: the Archer up out of her crouch and drawing in one movement, for a
      // wind-up begun from rest; a crossfade from the crouch to the shot's own wind-up was a snap)
      if (W.seg && W.seg.first && C[W.seg.first] && /^idle/.test(a.clip || '') && sinceShot > W.cd + 0.4) n = W.seg.first;
      if (K.atkRule) { const t = e.windTg >= 0 ? actors.get(e.windTg) : null, m = t && t.air ? K.atkRule.air : K.atkRule.ground; if (m && C[m] && hitPh(K, m) >= 0) n = m; }
      if (!C[n]) return null;
      const S = windSeg(K, C, n), pre = Math.max(0.02, (e.windMs || W.pre * 1000) / 1000);
      if (!S) return null;
      const wd = (S.wrap ? 1 - S.w0 + S.h : S.h - S.w0) * S.dur, r = wd > 0 ? Math.min(R[1], Math.max(R[0], wd / pre)) : 1;
      const rem = Math.max(0, (e.windRel - now) / 1000), H = S.wrap ? 1 + S.h : S.h, MH = !S.wrap && K.windHold[n];
      let u;
      if (MH && pre > wd) {
        // [sync2] a wind-up longer than the clip's own (the Behemoth's slam: the owner found it "basically instant"): the
        // rise slowed by up to 1/WIND_RATE[0] with half the time to spare, the strike at its own speed on the release,
        // and the top (windHold) held for whatever is left, so the movement fills the wind-up whatever its length in data
        const [ha, hb] = MH, rise = (ha - S.w0) * S.dur, strike = (S.h - hb) * S.dur, spare = pre - wd;
        const rs = Math.min(rise / R[0], rise + spare * 0.5), hs = Math.max(0.01, pre - rs - strike), el = Math.max(0, pre - rem);
        u = el < rs ? S.w0 + (ha - S.w0) * el / rs : rem > strike ? ha + (hb - ha) * Math.min(1, (el - rs) / hs) : S.h - rem / S.dur;
      } else u = Math.max(S.w0, H - rem * r / S.dur);
      if (u >= 1) u -= Math.floor(u);
      // (the crossfade into it from what played before: finished before the release, quick for a quick blow)
      if (a.windS !== e.windT) {
        a.windS = e.windT; a.blendNext = Math.max(0.05, Math.min(BLEND, pre * 0.7));
        // (a kind that sets up to attack (meta.states attack.enter: the Mortar's deploy) sets up over the wind-up)
        const SE = K.states.attack && K.states.attack.enter;
        a.seqK = SE && a.seqName !== 'attack' ? Math.min(R[1], Math.max(1, C[SE].dur / pre)) : 1;
      }
      a.cClip = n; a.cPhase = u; a.windN = n; return true;
    }
    if (!st || sinceShot > W.cd + 0.4 + W.post) return false;
    // (a blow struck with no wind-up before it, the Roc's dive at ground prey, is attackClip's)
    if (!(e.windT && e.windT <= st && st - e.windT < (e.windMs || W.pre * 1000) + 600)) return null;
    // after the release: the clip from its blow on (the one this shot chose: attackOf)
    const n = attackOf(e, a, K);
    if (n.endsWith('_move') || !C[n]) return null;
    const S = windSeg(K, C, n);
    if (!S) return null;
    const sc = e.windMs && W.pre > 0 ? e.windMs / 1000 / W.pre : 1, post = Math.max(0.05, W.post * sc);
    // (a one-shot recovery a little longer than post is fitted to it, so the unit sets off as it ends; a longer one, a
    // reload, plays at its own speed while it fits before the next wind-up could begin, and lets go if the unit moves)
    const rd = ((S.wrap ? S.w0 : 1) - S.h) * S.dur, gap = Math.max(post, (W.cd - W.pre) * sc);
    const T1 = rd <= post * WIND_FIT ? post : Math.min(Math.max(rd, post), gap);
    const r = Math.min(R[1], Math.max(R[0], S.own ? 1 / sc : rd / T1));   // (research quickens the whole cycle: sc)
    const u = S.h + sinceShot * r / S.dur, end = S.wrap ? S.w0 : 1;
    if (u < end) {
      // (set off before it was over: let it go over the blend, and not again should the unit stop a moment later)
      if (moving || a.recX === st) { a.recX = st; return false; }
      a.cClip = n; a.cPhase = u >= 1 ? u - Math.floor(u) : u; a.inAtk = true; return true;
    }
    if (moving) return false;
    // between blows, standing: the clip's wind-up start held (a clip that winds up at its end; an aircraft's loop is not
    // held, its wings would stop), else 'ready'
    if (S.wrap && !a.air && sinceShot < W.cd + 0.4) { a.cClip = n; a.cPhase = S.w0 - Math.floor(S.w0); return true; }
    if (K.ready && sinceShot < W.cd + 0.4) { a.cClip = 'ready'; a.cPhase = ((now / 1000 + a.seed * 3) / C.ready.dur) % 1; return true; }
    return false;
  }
  function diveClip(e, a, K, C, now, sinceShot) {
    const n = K.atkRule && K.atkRule.ground, c = n && C[n];
    if (!a.air || !c || !(e.fl & (1 << 18)) || e.deathT || sinceShot < 0.3) { a.diveT = 0; return false; }
    // [sync2] (the owner: "rocs dive attack paths are pretty useless now") The stoop from flying height (the clip's
    // meta `dive`: the wings snapping in from the glide) through the prey and up, paced by how far the prey still is:
    // the strike comes when its edge is within reach (glide_attack: range + 0.4 tiles), so the time left is that gap
    // over the bird's speed, and the clip is run toward its rake over it (within 0.5 to 2.5 times its own speed: the
    // bird lines up and turns), held a hair short of the rake only if the strike is late. Before, the clip started
    // mid-fall a tile below the flying height and could hang for a second before the rake.
    const D = c.dur, h = Math.max(0, hitPh(K, n)), mc = K.kind.meta.clips[n], hold = h - DIVE_HOLD / D;
    if (!a.diveT) { a.diveT = now; a.diveN = now; a.diveU = mc && mc.dive != null ? mc.dive : Math.max(0, h - DIVE_FROM / D); }
    const dt = Math.min(0.1, Math.max(0, (now - a.diveN) / 1000)); a.diveN = now;
    const tg = e.tgt != null ? actors.get(e.tgt) : null, d = info(e.kind) || {};
    let rem = DIVE_LEAD;
    if (tg && tg.e && d.speed > 0) {
      const td = info(tg.e.kind) || {}, reach = (d.range || 0) + 0.4 + (d.radius || 0.5) + (td.radius || 0.3);
      rem = Math.max(0, (Math.hypot(a.x - tg.x, a.z - tg.z) - reach) / d.speed);
    }
    const rate = rem > 0.02 ? (hold - a.diveU) / rem : 2.5 / D;
    a.diveU = Math.min(hold, a.diveU + dt * Math.min(2.5 / D, Math.max(0.5 / D, rate)));
    a.cClip = n; a.cPhase = Math.max(0, a.diveU); a.inAtk = true; return true;
  }
  // the attack clip, while a shot's clip plays or the aim is held (units and armed buildings alike): true if it set one
  function attackClip(e, a, K, C, now, sinceShot, moving) {
    if (K.wind) { const w = windClip(e, a, K, C, now, sinceShot, moving); if (w !== null) return w; }
    const an = attackOf(e, a, K), CA = C[an], AH = hitPh(K, an);
    // a held attack (meta.attackHold): one burst while the shots keep coming, its loop's phase running on from the
    // burst's first shot (whose blow, `hit`, lands on it), moving or not; then 'ready' (HOLD_GAP ...)
    if (K.hold && CA) {
      const t = shotTime(e, K);
      if (t && t !== a.holdShot) { if (!a.holdShot || t - a.holdShot > (a.cd + HOLD_BREAK) * 1000) a.burstT = t; a.holdShot = t; }
      if (a.burstT && sinceShot < a.cd + HOLD_GAP) {
        // (on the move, the hold's walking version: its legs are the walk's, by ground covered, so the feet do not slide)
        if (moving && C.attack_hold_move) { a.cClip = 'attack_hold_move'; a.cPhase = ((a.walked / (C.attack_hold_move.dist || 1) + a.seed) % 1 + 1) % 1; a.inAtk = true; return true; }
        const hc = C.attack_hold ? 'attack_hold' : an, HC = C[hc], hh = Math.max(0, hitPh(K, hc)) * HC.dur, u = (hh + (now - a.burstT) / 1000) / HC.dur;
        a.cClip = hc; a.cPhase = HC.loop === false && hc !== an ? Math.min(1, u) : u % 1; a.inAtk = true; return true;
      }
      if (sinceShot < a.cd + HOLD_GAP + HOLD_READY) {
        if (moving) { if (C.ready_move) { a.cClip = 'ready_move'; a.cPhase = ((a.walked / (C.ready_move.dist || 1) + a.seed) % 1 + 1) % 1; return true; } return false; }
        if (K.ready) { a.cClip = 'ready'; a.cPhase = ((now / 1000 + a.seed * 3) / C.ready.dur) % 1; return true; }
      }
      return false;
    }
    if (CA && AH >= 0) {
      // a motion rig's attack: the blow (phase `hit`) lands on the shot; between shots the 'ready' stance is held,
      // and the wind-up of the next blow starts so that it would land when the cooldown is up
      const dur = CA.dur, h = AH * dur;
      // (a blow struck on the move plays out whatever the feet do: it is the stride; one begun standing is cut short
      // once the unit sets off)
      if (sinceShot < dur - h) { const f = an.endsWith('_move') ? (h + sinceShot) / dur : hurry(a, (h + sinceShot) / dur, shotTime(e, K), now); if (f < 1) { a.cClip = an; a.cPhase = f; a.inAtk = true; return true; } }
      if (!moving && sinceShot < a.cd + 0.4) {
        // (the next blow's wind-up: the standing one, whatever the last was)
        const sn = an.endsWith('_move') ? an.slice(0, -5) : an, SH = C[sn] && hitPh(K, sn) >= 0 ? hitPh(K, sn) : AH, sd = C[sn] ? C[sn].dur : dur;
        const lead = sinceShot - (a.cd - SH * sd);
        // (a turret still turning onto its mark fires only once it bears (the Ironclad: 12 frames late on a mark off to
        // the side), so the blow is not brought up to its moment before the gun bears: held a little short of it)
        let top = SH;
        if (e.turret != null && e.tgt != null) { const t = actors.get(e.tgt); if (t && t.e && Math.abs(Math.atan2(Math.sin(Math.atan2(t.e.y - e.y, t.e.x - e.x) - e.turret), Math.cos(Math.atan2(t.e.y - e.y, t.e.x - e.x) - e.turret))) > 0.12) top = SH * 0.6; }
        if (lead >= 0 || !K.ready) { a.cClip = C[sn] ? sn : an; a.cPhase = lead >= 0 ? Math.min(top, lead / sd) : 0; return true; }
        a.cClip = 'ready'; a.cPhase = ((now / 1000 + a.seed * 3) / C.ready.dur) % 1; return true;
      }
      // Between blows on the move (MODELS.md ready_move): the moving stance, its phase from the ground covered as the
      // walk's, and the wind-up of the next blow on the move (the `_move` clip's) so that it lands when the cooldown is up
      if (moving && sinceShot < a.cd + 0.4 && C.ready_move) {
        const sn = an.endsWith('_move') ? an : an + '_move';
        if (C[sn] && hitPh(K, sn) >= 0) { const MH = hitPh(K, sn), md = C[sn].dur, lead = sinceShot - (a.cd - MH * md); if (lead >= 0) { a.cClip = sn; a.cPhase = C[sn].loop ? (lead / md) % 1 : Math.min(MH, lead / md); return true; } }   // (a looping run-and-strike clip runs on if the shot is late: held at its hit phase its legs froze and slid)
        a.cClip = 'ready_move'; a.cPhase = ((a.walked / (C.ready_move.dist || 1) + a.seed) % 1 + 1) % 1; return true;
      }
    } else if (CA) {
      if (sinceShot < CA.dur) { const f = hurry(a, sinceShot / CA.dur, shotTime(e, K), now); if (f < 1) { a.cClip = an; a.cPhase = f; a.inAtk = true; return true; } }
      if (!moving && sinceShot < a.cd + 0.4 && CA.loop !== false) { a.cClip = an; a.cPhase = 0; return true; }    // holding the aim
    }
    return false;
  }
  // Long idles (meta.idleLong, LONG constants above): true if a stage's clip or its exit plays. a.calmT is kept by
  // sync() for every entity, on screen or not; a.ilCur is the stage shown (-1 none), a.ilSeg its part (0 enter,
  // 1 loop, 2 exit) and a.ilPh the part's phase, advanced by the frame's time (so an exit can be hurried).
  function longIdle(e, a, K, C, now, sinceShot, moving) {
    const L = K.idleLong, dt = a.ilLast ? Math.min(0.1, Math.max(0, now - a.ilLast) / 1000) : 0; a.ilLast = now;
    const busy = a.calmT === now;
    if (a.ilCur >= 0 && a.ilSeg < 2 && busy) {
      const S = L[a.ilCur];
      // (standing up from part way down: the exit is the enter played back, so it starts where the enter got to)
      // (an exit that does not start from the loop's pose, the Wolf's standing up from its sleep, fades in over `wake`)
      if (S.exit) { a.ilPh = a.ilSeg === 0 ? Math.max(0, 1 - a.ilPh) : 0; a.ilSeg = 2; a.blendNext = S.wake || BLEND; }
      else { a.ilCur = -1; a.blendNext = S.wake || WAKE_BLEND; }
    }
    if (a.ilCur >= 0 && a.ilSeg === 2) {
      const S = L[a.ilCur], X = C[S.exit];
      const cut = (e.hitT && now - e.hitT < 400) || sinceShot < 0.4, rate = cut ? Math.max(1, X.dur / EXIT_CUT) : moving ? Math.max(1, X.dur / EXIT_MOVE) : 1;
      a.ilPh += dt * rate / X.dur;
      if (a.ilPh < 1) { a.cClip = S.exit; a.cPhase = a.ilPh; return true; }
      a.ilCur = -1; a.ilSeg = 0;
    }
    if (busy) return false;
    const el = (now - a.calmT) / 1000 / (0.8 + CALM_SPREAD * a.seed);
    let s = -1; for (let i = 0; i < L.length; i++) if (el >= L[i].after) s = i;
    if (s < 0) return false;
    if (s !== a.ilCur) { a.ilCur = s; a.ilSeg = L[s].enter ? 0 : 1; a.ilPh = 0; a.blendNext = L[s].enter ? BLEND : L[s].blend || LONG_BLEND; }
    const S = L[s];
    if (a.ilSeg === 0) { a.ilPh += dt / C[S.enter].dur; if (a.ilPh < 1) { a.cClip = S.enter; a.cPhase = a.ilPh; return true; } a.ilSeg = 1; }
    a.cClip = S.loop; a.cPhase = ((now / 1000 + a.seed * 7) / C[S.loop].dur) % 1;
    return true;
  }
  // How much of a cast clip's wind-up is skipped (s of the clip) so that its release `hit` lands CAST_LEAD after the
  // event, or on the game's own delay (data <ability>.delay) where it has one (see CAST_LEAD). Kept per kind and clip.
  function castSkip(K, c, ab) {
    const memo = K.castSkip || (K.castSkip = {}), key = c + '|' + ab;
    if (memo[key] != null) return memo[key];
    const h = K.hitOf[c], CC = K.kind.clips[c], mc = K.kind.meta.clips && K.kind.meta.clips[c];
    if (!(h > 0) || !CC) return (memo[key] = 0);
    const spec = ab && K.instC.data && K.instC.data[ab], delay = spec && spec.delay > 0 ? spec.delay : 0;
    const lead = mc && mc.lead != null ? mc.lead : CAST_LEAD;
    // (on a game delay the release is put on the effect itself: the Stomp's feet land as the knock does)
    return (memo[key] = Math.max(0, h * CC.dur - (delay > 0 ? delay : lead)));
  }
  function castDelay(K, ab) { const spec = ab && K.instC.data && K.instC.data[ab]; return spec && spec.delay > 0 ? spec.delay : 0; }
  // a kind's own state clip (INSTANCE clip: the Aerostat assembling, a transport loading, the Afterburner, the Roost
  // hatching, the Spire held): true if it set one
  function instClipOf(e, a, K, C, now) {
    const c = K.instC; c.a = a; c.now = now; const r = K.instClip(e, c);
    if (!r) return false;
    const nm = Array.isArray(r) ? r[0] : r.clip || r, CC = C[nm];
    if (!CC) return false;
    if (r.clip) { a.cClip = nm; a.cPhase = clamp01(r.phase); return true; }
    if (!Array.isArray(r)) { a.cClip = nm; a.cPhase = ((now / 1000 + a.seed * 3) / CC.dur) % 1; return true; }
    const f = (now - r[1]) / 1000 / CC.dur; if (f >= 0 && f < 1) { a.cClip = nm; a.cPhase = f; return true; }
    return false;
  }
  // A working unit's clip, from its current order as the snapshot gives it (a unit's extra: its orders' points, the
  // first [type, x, y, kind?] being the one in hand: 'g' gather, 'b' build, 'r' repair; sim_bundle.js order_point):
  // gathering, work_coal or work_aether by the resource at that point (opt.resourceAt(x, y) -> 'coal' | 'aether', else
  // the page's own entities, G.ents); building, work_build; repairing, work_repair at a building and weld at a machine;
  // anything else (a medic healing), work. Each falls back to 'work'; null when the model has none of them. Kept per
  // order point (a.workK), as the answer does not change while it works there. Also sets a.workX / a.workY, the point,
  // which the drawn facing turns to (motion pass).
  function workOfUnit(e, a, K) {
    const C = K.kind.clips, o = Array.isArray(e.extra) && Array.isArray(e.extra[0]) ? e.extra[0] : null;
    const key = o ? o[0] + o[1] + ',' + o[2] : '-';
    if (a.workK === key) return a.workC;
    let nm = 'work';
    if (o && o[0] === 'g') { const r = resourceAt(o[1], o[2]); nm = r === 'coal' ? 'work_coal' : r === 'aether' ? 'work_aether' : 'work'; }
    else if (o && o[0] === 'b') nm = 'work_build';
    else if (o && o[0] === 'r') { let bd = 1e9, bl = true; for (const t of list) { const dx = t.e.x - o[1], dy = t.e.y - o[2], d = dx * dx + dy * dy; if (d < bd) { bd = d; bl = t.bld; } } nm = bl ? 'work_repair' : C.weld ? 'weld' : 'work_repair'; }
    a.workK = key; a.workC = C[nm] ? nm : C.work ? 'work' : null;
    a.workX = o ? o[1] : null; a.workY = o ? o[2] : null;
    return a.workC;
  }
  // the resource at a point (map px): 'coal' | 'aether' | null
  function resourceAt(x, y) {
    if (opt.resourceAt) return opt.resourceAt(x, y);
    // (the page's game state: game.js's top-level `G`, a global binding of a classic script, not a window property)
    let ents = null; try { ents = typeof G !== 'undefined' && G ? G.ents : null; } catch (e) { ents = null; }
    if (!ents) return null;
    let best = null, bd = 48 * 48;
    for (const r of ents.values()) { if (!r.isRes) continue; const dx = r.x - x, dy = r.y - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = r; } }
    if (!best) return null;
    const rk = (data.resources && data.resources[best.kind] && best.kind) || best.kind;
    return /coal/.test(rk) ? 'coal' : /aether|vent/.test(rk) ? 'aether' : null;
  }
  function clipOf(e, a, K, now) {
    a.gW = -1; a.inAtk = false; a.castFast = false;   // (inAtk: the shot's own clip plays, fxCtx.ownFlash; castFast: castSkip)
    const C = K.kind.clips;
    if (a.sinkT && C.sink) { a.cClip = 'sink'; a.cPhase = Math.min(1, (now - a.sinkT) / 1000 / C.sink.dur); return; }
    if (e.deathT || a.dead) {
      const t0 = e.deathT || a.dead;
      // (an aircraft that dies on the ground: its 'deathLanded' where the model has one; the Dragon's air death falls)
      // (a Sprig given to the Bloom dies in the simulation, after a 'morph' where it stood: it sinks instead)
      const dn = a.morphT && C.sink && Math.abs(a.morphT - t0) < 1500 ? 'sink' : a.gnd && C.deathLanded ? 'deathLanded' : 'death';
      if (C[dn]) { a.cClip = dn; a.cPhase = Math.min(1, (now - t0) / 1000 / C[dn].dur); } else { a.cClip = 'idle'; a.cPhase = 0; }
      return;
    }
    if (a.bld) {
      // construction and refit as clips whose phase is the progress, when the model has them
      const p = e.extra && e.extra.p != null ? e.extra.p / 100 : 1;
      if (p < 1 && C.build) { a.cClip = 'build'; a.cPhase = p; return; }
      // (a refit's progress: the snapshot's extra.cv = [into what, % done], or e.refit 0..1 where a client sets it)
      const rf = e.refit != null ? e.refit : e.extra && Array.isArray(e.extra.cv) ? (e.extra.cv[1] || 0) / 100 : null;
      // (through the last snapshot of a refit too, the one at 100 % before the kind changes: it fell through to workOf,
      // whose extra.cv made it 'work', and the finished building played its work clip for a frame)
      if (rf != null && C.refit) { a.cClip = 'refit'; a.cPhase = Math.min(1, rf); return; }
      // an armed building's shot (towers): its attack clip takes precedence over work and idle while it plays
      if (p >= 1 && e.fireT && attackClip(e, a, K, C, now, (now - e.fireT) / 1000, false)) return;
      if (p >= 1 && K.instClip && instClipOf(e, a, K, C, now)) return;
      // working: 'research' while the building researches (an upgrade in hand, e.research, or the researching(e)
      // option), else 'work' (workOf)
      const ws = workOf(e);
      if (ws !== 'idle') {
        const w = ws === 'research' && C.research ? 'research' : C.work ? 'work' : null;
        if (w) { a.cClip = w; a.cPhase = ((now / 1000 + a.seed * 3) / C[w].dur) % 1; return; }
      }
      idleOf(a, K, now); return;
    }
    // dropped from a carrier (e.dropT, set by the client when the unit appears under a 'rack' socket): the 'drop' clip
    // once, which carries the fall from the rack to the ground (MODELS.md, dropped units)
    if (e.dropT && C.drop && (now - e.dropT) / 1000 < C.drop.dur) { a.cClip = 'drop'; a.cPhase = (now - e.dropT) / 1000 / C.drop.dur; return; }
    // landing and taking off (a model that lands): the snapshot's ab.flight = [s left, s in all] while the simulation's
    // transition runs (taking off while fl bit 23 is still set, landing before it), its clock taken from the first one
    // seen so the clip runs smoothly between snapshots; else the one-shot begun by a 'flight' event or by roots
    if (K.lands) {
      const f = e.ab && e.ab.flight;
      if (Array.isArray(f) && f[1] > 0) {
        const nm = (e.fl & FL_LANDED) ? 'takeOff' : 'land';
        if (a.trClip !== nm || !a.trT || now - a.trT > (f[1] + 0.5) * 1000) { a.trClip = nm; a.trT = now - Math.max(0, f[1] - f[0]) * 1000; }
      }
      if (a.trT) {
        const k = (now - a.trT) / 1000 / C[a.trClip].dur;
        if (k < 1) { a.cClip = a.trClip; a.cPhase = clamp01(k); return; }
        a.trT = 0;
      }
    }
    if (K.instClip && instClipOf(e, a, K, C, now)) return;
    if (a.skidT && C.skid) { a.cClip = 'skid'; a.cPhase = Math.min(1, (now - a.skidT) / 1000 / C.skid.dur); return; }
    const st0 = shotTime(e, K), sinceShot = st0 ? Math.max(0, now - st0) / 1000 : 99, moving = !!(e.fl & 1) && a.wv > WALK_MIN;
    if (K.idleLong.length && longIdle(e, a, K, C, now, sinceShot, moving)) return;
    // (a halt before a cast too: the Stomp ordered on the walk brakes, planted, for the halt's braking, then rears)
    if (K.halt && haltClip(e, a, K, C, now, moving)) return;
    if (e.castT) {
      const c = e.castAb && C['cast_' + e.castAb] ? 'cast_' + e.castAb : C.cast ? 'cast' : null;
      // (a flyer's cast plays out whole: an aircraft is always moving, and the Inferno Sweep is itself a swoop)
      if (c) {
        const sk = castSkip(K, c, e.castAb), f0 = (sk + (now - e.castT) / 1000) / C[c].dur, f = a.air ? f0 : hurry(a, f0, e.castT, now);
        // (a cast that waits for its effect starts from the clip's beginning, or near it: the usual blend then)
        if (f >= 0 && f < 1) { a.cClip = c; a.cPhase = f; a.castFast = sk > 0 && !castDelay(K, e.castAb); return; }
      }
    }
    if (diveClip(e, a, K, C, now, sinceShot)) return;
    if (attackClip(e, a, K, C, now, sinceShot, moving)) { if (K.strikes.length > 1 && K.strikes.some((s) => s.clip === a.cClip)) strike(a, K); return; }
    if (a.air && C.fly) { a.cClip = 'fly'; a.cPhase = ((now / 1000 + a.seed * 5) / C.fly.dur) % 1; return; }
    // a worker carrying coal back (fl bit 4, snapshot `e.carry && e.ctype === "coal"`): its 'carry' clip (the loaded
    // run: the Engineer's sack over the shoulder) in place of the gaits, by distance like the walk. (Aether, bit 8,
    // rides in a back frame: the model's variant 'aether', INSTANCE below, with the ordinary gaits)
    // a working unit (fl bit 64, snapshot `e.working`: a worker mining, drawing aether, building or repairing; a medic
    // healing) plays its work clip, chosen by what it works at (workOfUnit), while it stands
    if (!moving && (e.fl & 64) && K.unitWork) { const w = workOfUnit(e, a, K); if (w) { a.cClip = w; a.cPhase = ((now / 1000 + a.seed * 3) / C[w].dur) % 1; return; } }
    if (moving && C.carry && (e.fl & 4)) { a.cClip = 'carry'; a.cPhase = ((a.walked / (C.carry.dist || 1) + a.seed) % 1 + 1) % 1; return; }
    if (moving && K.gaits.length) { gait(a, K); return; }
    if (moving && C.walk) { a.cClip = 'walk'; a.cPhase = ((a.walked / (C.walk.dist || 1) + a.seed) % 1 + 1) % 1; return; }
    // turning in place: the turn clip of that sense, played as fast as the facing actually turns (its frames carry no
    // root yaw; the drawn yaw is the facing), kept on TURN_HOLD s after the turn so a slow turn does not flicker
    if (!moving && (K.turnPos || K.turnNeg)) {
      // (a kind with one turn clip plays it backwards for the other way)
      const dy = a.dYaw;
      if (Math.abs(dy) > 1e-4) {
        let nm = dy > 0 ? K.turnPos : K.turnNeg, amt = dy > 0 ? K.turnPosA : K.turnNegA, back = false;
        if (!nm) { nm = dy > 0 ? K.turnNeg : K.turnPos; amt = dy > 0 ? K.turnNegA : K.turnPosA; back = true; }
        if (a.turnClip !== nm) { a.turnClip = nm; a.turnPh = 0; }
        const d = Math.abs(dy) / amt;
        a.turnPh = ((a.turnPh + (back ? -d : d)) % 1 + 1) % 1; a.turnT = now;
      }
      if (a.turnClip && now - a.turnT < TURN_HOLD * 1000) { a.cClip = a.turnClip; a.cPhase = a.turnPh; return; }
      a.turnClip = null;
    }
    idleOf(a, K, now);
  }

  // a new actor for an entity (every field the passes use, set here, so the object keeps one shape)
  function create(e, now) {
    const d = info(e.kind) || {};
    // every field the passes use, set here, so the object keeps one shape (and nothing is made per frame)
    const a = {
      id: e.id, e, idx: list.length, st: null, kindName: e.kind, K: kinds.get(e.kind) || null, seed: ((e.id * 0.6180339) % 1 + 1) % 1,
      bld: !!e.isBld || isBld(e.kind), airKind: false, air: false, gnd: false, alt: -1, trT: 0, trClip: null, trSeen: 0, workX: null, workY: null, morphT: 0, vanT: 0, sinkT: 0, workC: null, workK: null, cd: d.cd || 1,
      owner: e.owner, team: team(e.owner), px: e.x, py: e.y, walked: 0, wv: 0, mvT: 0, face: e.isBld || isBld(e.kind) ? BLD_FACE : e.face || 0,
      trackL: 0, trackR: 0, steer: 0, turnR: 0, faceV: 0, climb: 0, yPrev: null, ch: new Float32Array(12), bits: 0,
      x: 0, y: 0, z: 0, g: 0, wx: 0, wy: 0, wz: 0, yaw: 0, op: 1, sinkY: 0, inView: false, inShadow: false, hidden: false,
      lod: -1, cClip: 'idle', cPhase: 0, clip: null, frame: 0, prev: null, prevFrame: 0, blendT: 0, blendD: BLEND, castFast: false,
      dWalk: 0, dYaw: 0, turnT: 0, turnPh: 0, turnClip: null, gPh: 0, gB: 0, gW: -1, gClip: null, gName: 'walk', state: 'idle', seqName: null, seqSeg: 0, seqT: 0,
      evClip: null, evPh: 0, hitSeen: 0, hitStart: 0, hitW: 0, hitF: 0, aimV: 0, pitchV: 0, aaV: 0, aaP: 0, aimHold: false,
      fallK: 0, viaW: 0, viaH: 0, viaOn: false, dead: 0, dieT: 0, gone: 0, death: null, deathAt: 0, seen: 0, fxH: null, muzzleI: 0, dropFrom: null, ev: null, gBits: null, offX: 0, offZ: 0, lunge: 0, lungeTo: null, skidT: 0, skid0: null, fastT: 0, fastF: 0, popT: 0, atkT: null, atkName: null, atkUnk: 0, holdShot: 0, burstT: 0, calmT: now, ilCur: -1, ilSeg: 0, ilPh: 0, ilLast: 0, blendNext: 0, windX: 0, windS: 0, windN: null, recX: 0, seqK: 1,
    };
    // a unit the simulation has just dropped (a 'drop' event near it within the last second: the Aerostat's
    // Mites, which the simulation places at once on free ground round the carrier): its 'drop' clip plays from
    // now, and it is drawn moving from the carrier's point to its own over the fall (see the position pass)
    if (drops.length) { const pn = performance.now(); for (const D of drops) if (pn - D.t < 1000 && Math.abs(e.x - D.x) < 3 * T && Math.abs(e.y - D.y) < 3 * T) { if (!e.dropT) e.dropT = now; a.dropFrom = [D.x, D.y]; break; } }
    airState(a, e, d);
    actors.set(e.id, a); list.push(a);
    if (!a.K) load(e.kind);
    return a;
  }
  // ---- sync: note each entity; a new kind starts loading (its units appear once it is baked)
  let seen = 0;
  function sync(ents, now) {
    const t0 = performance.now();
    seen++;
    for (const e of (ents instanceof Map ? ents.values() : ents)) {
      if (!e || e.kind == null) continue;
      let a = actors.get(e.id);
      if (!a) a = create(e, now);
      // a kind changed in place (a tower or a factory converted, the Eyrie to the Moonlit Eyrie): the same id, a new
      // model. Its own clip, emitters, variant and muzzle state go with the old kind
      else if (a.kindName !== drawKind(e)) rekind(a, e, drawKind(e));
      // (what event() noted is kept on the actor too, as the client may hand a new entity object with each snapshot)
      if (a.e !== e && a.ev) { if (e.shotT == null && a.ev.shotT != null) { e.shotX = a.ev.shotX; e.shotY = a.ev.shotY; e.shotT = a.ev.shotT; e.shotW = a.ev.shotW; e.shotAir = a.ev.shotAir; e.shotH = a.ev.shotH; } if (e.aaT == null && a.ev.aaT != null) { e.aaT = a.ev.aaT; e.aaA = a.ev.aaA; } if (e.mainT == null && a.ev.mainT != null) e.mainT = a.ev.mainT; if (e.wT == null && a.ev.wT != null) e.wT = a.ev.wT; if (e.castT == null && a.ev.castT != null) { e.castT = a.ev.castT; e.castAb = a.ev.castAb; } }
      a.e = e; a.seen = seen; a.vanT = 0;
      // (calm since: the last time the unit moved, fired, worked, had an order or saw its own fire, cast or hit within
      // the second; for long idles, kept here for every unit, on screen or not)
      if (!a.bld && ((e.fl & 67) || (Array.isArray(e.extra) && e.extra.length) || now - Math.max(e.fireT || 0, e.castT || 0, e.hitT || 0) < 1000)) a.calmT = now;
      // (a neutral building held by a player, the Ancient Spire, takes the holder's colour: extra.ctrl)
      const tw = e.extra && e.extra.ctrl != null ? e.extra.ctrl : e.owner;
      if (tw !== a.owner) { a.owner = tw; a.team = team(tw); }
    }
    // gone from the list: a dying unit plays its death and fades; anything else goes at once
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      // (a building that hatched its boss: the simulation removes the Dragon Roost as the Dragon comes out, in the same
      // snapshot as the 'emerge' event. Gone from the list with its hatching at 90% or more (INSTANCE roost, st.hx), it
      // is kept for its 'hatch' clip, the egg bursting, then goes)
      if (a.seen !== seen && !a.dead && !a.gone && a.bld && a.st && a.st.on && a.st.hx >= 90 && a.K && a.K.kind.clips.hatch && !a.e.deathT) a.gone = performance.now();
      if (a.seen !== seen && !a.dead) {
        if (a.e.place) { remove(a); continue; }           // (the placement ghost: gone the moment placing ends)
        if (a.gone && a.K && performance.now() - a.gone < a.K.kind.clips.hatch.dur * 1000) continue;
        if (a.e.deathT || a.death || a.dieT) { a.dead = a.e.deathT || a.dieT || now || performance.now(); continue; }
        // A unit that gives itself up (a Sprig turned into a building or given to the Bloom: the simulation removes it
        // and sends 'morph' where the building or the patch is) plays its 'sink' and then goes. The event may come
        // just before or just after the unit leaves the list: one marked by a recent 'morph' sinks at once; any other
        // with a 'sink' clip is held MORPH_WAIT s in case the event follows (event()), then goes.
        const C = a.K && a.K.kind.clips, pn = performance.now();
        if (C && C.sink && !a.bld) {
          if (a.morphT && pn - a.morphT < 1000 && !a.sinkT) a.sinkT = pn;
          if (a.sinkT) { if (pn - a.sinkT < C.sink.dur * 1000) continue; }
        }
        if (!a.vanT) a.vanT = pn;
        const hold = Math.max(C && C.sink && !a.bld ? MORPH_WAIT : 0, mayDie(a) ? VANISH_GRACE : 0);
        if (pn - a.vanT < hold * 1000) continue;
        remove(a, true);
      }
    }
    acc.sync += performance.now() - t0;
  }
  function dieEvent(ev) {
    const [, id, kind, x, y, owner] = ev, pn = performance.now();
    let a = actors.get(id);
    if (!a) {
      const r = recent.get(id); recent.delete(id);
      if (r && pn - r.t < REVIVE_FOR * 1000) { a = r.a; a.idx = list.length; actors.set(id, a); list.push(a); a.dead = pn; }
    }
    if (!a) {
      let was = null; try { was = typeof G !== 'undefined' && G && G.gone ? G.gone.get(id) : null; } catch (err) { was = null; }
      if (!was && isBld(kind)) return;
      a = create(Object.assign({}, was || { id, kind, owner, face: 0, r: 8, hp: 0, maxhp: 1 }, { x, y, fl: 0 }), pn);
      a.dead = pn;
    }
    if (a.dead || a.e.deathT) { a.seen = seen; return; }
    a.dieT = pn;
    // (already gone from the list and held by the grace: it dies now)
    if (a.vanT) { a.dead = pn; a.vanT = 0; }
  }
  // n-wing (upgrades drawn as they happen): the model an entity is drawn with. While a building converts into another
  // kind (extra.cv = [into what, % done]) and that kind's model has a 'refit' clip, the new model is drawn from its
  // meta.refitSwap (0..1 of the conversion; default 0) on, playing 'refit' by the conversion's progress: its phase 0
  // looks like the old building (or the moment at which the old model's own 'refit' clip hands over, both hidden under
  // the same scaffold and sheeting or husk), its phase 1 like its own idle, so the building changes kind without a jump.
  // Until the new model is baked, or before the swap, the old one is drawn (with its own 'refit' clip, if any).
  function drawKind(e) {
    const cv = e.extra && e.extra.cv;
    if (!Array.isArray(cv) || !(e.isBld || isBld(e.kind)) || e.extra.p != null) return e.kind;
    const to = cv[0], KT = kinds.get(to);
    if (!KT) { load(to); return e.kind; }
    const C = KT.kind.clips, m = KT.kind.meta || {};
    return C && C.refit && (cv[1] || 0) / 100 >= (m.refitSwap || 0) ? to : e.kind;
  }
  function rekind(a, e, kind = e.kind) {
    const d = info(kind) || {};
    a.kindName = kind; a.K = kinds.get(kind) || null; if (!a.K) load(kind);
    a.bld = !!e.isBld || isBld(e.kind); airState(a, e, d); a.cd = d.cd || 1;
    if (a.fxH && FXL) for (const h of a.fxH) FXL.emitters.remove(h);
    a.fxH = null; a.st = null; a.clip = null; a.prev = null; a.cClip = 'idle'; a.cPhase = 0; a.evClip = null; a.seqName = null; a.seqSeg = 0;
    a.turnClip = null; a.gClip = null; a.gW = -1; a.gBits = null; a.bits = 0; a.atkT = null; a.atkName = null; a.muzI = null; a.muzzleI = 0;
    a.aimV = 0; a.pitchV = 0; a.aimHold = false; a.aaV = 0; a.aaP = 0; a.ch.fill(0); a.lod = -1; a.frame = 0; a.prevFrame = 0;
  }
  // an aircraft kind (its data: tags 'air'), and whether it flies now: not while it is on the ground (onGround)
  function airState(a, e, d) {
    a.airKind = !a.bld && !!(d.air || (d.tags || []).includes('air') || (e.air && !d.tags));
    a.gnd = a.airKind && onGround(e); a.air = a.airKind && !a.gnd; a.alt = -1; a.trT = 0;
  }
  // whether a vanished actor may yet get its 'die' event: its entity is gone from the game (not hidden, carried or
  // in the fog: then it is still in the page's G.ents) and its last place is in our sight (a death is only sent
  // for what we see). opt.liveEnt(id) and opt.entVisible(e) if the page gives them, else game.js's G and entVisible.
  function mayDie(a) {
    if (a.gone) return false;
    let live = null, vis = true;
    try { live = opt.liveEnt ? opt.liveEnt(a.id) : typeof G !== 'undefined' && G && G.ents ? G.ents.get(a.id) : null; } catch (err) { live = null; }
    if (live) return false;
    try { vis = opt.entVisible ? opt.entVisible(a.e) : typeof entVisible === 'function' ? entVisible(a.e) : true; } catch (err) { vis = true; }
    return !!vis;
  }
  const recent = new Map();        // id -> { a, t }: actors removed without a death, for a late 'die' (REVIVE_FOR)
  let progN = -1;                   // the renderer's program count last frame: see-through programs warmed again on a change (update)
  let warmAt = null;                // [x, y, z]: the next update draws every kind in every role there once (warm)
  function remove(a, vanished) {
    if (vanished && !a.dead) { const pn = performance.now(); recent.set(a.id, { a, t: pn }); if (recent.size > 64) for (const [id, r] of recent) if (pn - r.t > REVIVE_FOR * 1000) recent.delete(id); }
    const last = list.pop();
    if (last !== a) { list[a.idx] = last; last.idx = a.idx; }
    actors.delete(a.id);
    if (a.fxH && FXL) for (const h of a.fxH) FXL.emitters.remove(h);
    a.fxH = null;
  }
  // A death's timing from the effects layer (FX.md "Deaths": fx.died() returns it, and its 'die' event handler should
  // pass it here, or ctx.died does): { fade: [delay, s] } | { sink: [delay, s], wreck, hold } | { fall: [0, s], wreck,
  // hold }; delays from the moment of death. The model then follows it instead of fading after its death clip.
  function died(id, timing) {
    const a = actors.get(id); if (!a || !timing) return;
    a.death = timing; a.deathAt = a.e.deathT || lastNow;
  }

  // ---- update: clips, LOD, culling, and the instance buffers. Four passes over dense lists, each timed.
  // Culling goes chunk first: the map in CHUNK x CHUNK tile squares, each tested once a frame (out, partly in, wholly
  // in) against the camera's frustum and the sun's, so only units in chunks on a frustum's edge are tested one by one.
  const chunkStamp = new Map();    // chunk key -> frame tested << 4 | camera code << 2 | shadow code
  function chunkCode(cx, cz, useShadows) {
    const key = (cx + 4096) * 8192 + (cz + 4096), s = chunkStamp.get(key);
    if (s !== undefined && (s >> 4) === frameNo) return s & 15;
    // padded by the largest bounding sphere (camera) and by that plus a tall shadow (sun)
    _box.min.set(cx * CHUNK - CHUNK_PAD, -CHUNK_PAD, cz * CHUNK - CHUNK_PAD); _box.max.set((cx + 1) * CHUNK + CHUNK_PAD, CHUNK_TOP, (cz + 1) * CHUNK + CHUNK_PAD);
    const c = boxIn(frustum, _box);
    let sh = 0;
    if (useShadows) { _box.expandByScalar(SHADOW_PAD); sh = boxIn(shadowFrustum, _box); }
    chunkStamp.set(key, (frameNo << 4) | (c << 2) | sh);
    return (c << 2) | sh;
  }
  const _box = new THREE.Box3(), _s = new THREE.Sphere();
  function update(now, dt, camera) {
    RIG.detailArrays();              // (new kinds' detail layers into the shared arrays: once a frame at most)
    fixCutoutMips(stage.renderer);   // (alpha-cut layers keep their coverage down the mip levels: cutmips.js)
    RIG.setCutoutMode(cutMode()); RIG.setDetailSize(detailSize());
    const t0 = performance.now();
    frameNo = (frameNo + 1) & 0x3ffffff; lastNow = now;
    camera = camera || stage.camera;
    camPos.setFromMatrixPosition(camera.matrixWorld);
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(_m);
    const sc = stage.sun && stage.sun.shadow && stage.sun.shadow.camera, useShadows = !!(q.shadows && sc);
    if (useShadows) { sc.updateMatrixWorld(); _m.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse); shadowFrustum.setFromProjectionMatrix(_m); }
    stage.renderer.shadowMap.enabled = !!q.shadows;
    const H = stage.renderer.domElement.height, pxPerUnit = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 30) / 2));
    const night = stage.light ? stage.light.night : 0;
    RIG.setTime(now / 1000); RIG.setNight(night);
    const sec = dt > 0 ? dt : 1 / 60;
    let n = 0;

    // pass 1, motion: the ground walked and the drawn speed (game.js keeps e.walk and e.wv; otherwise they are
    // measured here), each side's ground covered (tracks, wheels) and the turn rate (steering), the place, deaths
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i], e = a.e, K = a.K;
      const dx = e.x - a.px, dy = e.y - a.py, step = Math.sqrt(dx * dx + dy * dy), jump = step > PLACE_MAX;
      // [sync2] a ground unit the simulation set down a little way off in one tick (pushed clear of a crowd or a wall:
      // a Rifleman 42 px, a Boar 75 px seen in AI games) is eased there over SKID_BACK rather than shown jumping or
      // running a stride in a frame: the step is taken into the drawn offset (drawOffset lets it go) and not walked
      const placed = !jump && !a.bld && !a.airKind && a.seen && step > 12 && step > PLACE_K * ((info(e.kind) || {}).speed || 3) * T * sec;
      if (placed) { a.offX -= dx / T; a.offZ -= dy / T; }
      a.px = e.x; a.py = e.y;
      a.wv = e.wv != null && !placed ? e.wv : jump || placed ? 0 : step / sec;
      // distance walked is kept in the MODEL's tiles (ground covered divided by the kind's drawn scale): a figure drawn
      // at 1.5 covers 1.5 times its stride per cycle, so clip phases, gait blends and wheel or track turns that divide
      // by a clip's `dist` stay planted at every drawn scale (before, feet slid by the scale's excess over 1)
      const w0 = a.walked, wds = (K && K.ds) || 1;
      // (game.js's walk clock counts a placement as walked: what it counted then is kept off for good, walkAdj)
      if (e.walk != null) { a.walked = e.walk / T / wds - (a.walkAdj || 0); if (placed) { a.walkAdj = (a.walkAdj || 0) + a.walked - w0; a.walked = w0; } }
      else a.walked += jump || placed ? 0 : step / T / wds;
      a.dWalk = jump || placed ? 0 : Math.max(0, a.walked - w0);
      // (a halted heavy beast's body carried on past its place (haltClip): walked off as it sets off again, its pace
      // rising from a standstill over the first strides while the simulation's runs at once; what it has not covered is
      // walked by the clips, so its feet stay planted. Sideways or backwards, it is let go more slowly.)
      if ((a.leadX || a.leadZ) && !a.haltT) {
        const lx = a.leadX, lz = a.leadZ;
        if (step > 0.01 && !jump && !placed) {
          if (!a.leadMv) a.leadMv = now;
          const ux = dx / step, uz = dy / step, along = lx * ux + lz * uz, ramp = Math.min(1, (now - a.leadMv) / 1000 / LEAD_RAMP);
          const take = Math.max(0, Math.min(along, step / T * (1 - ramp)));
          a.leadX -= ux * take; a.leadZ -= uz * take; a.walked -= take / wds; a.dWalk = Math.max(0, a.dWalk - take / wds);
          const k = Math.exp(-sec * 2); a.leadX -= (lx - ux * along) * (1 - k); a.leadZ -= (lz - uz * along) * (1 - k);
          if (ramp >= 1) { a.leadX *= Math.exp(-sec * 4); a.leadZ *= Math.exp(-sec * 4); }
          if (Math.abs(a.leadX) + Math.abs(a.leadZ) < 0.003) a.leadX = a.leadZ = 0;
        } else a.leadMv = 0;
      }
      if (!jump && !placed) { a.wvPrev = a.wvLast; a.wvLast = a.wv; }
      if (!a.bld && (e.fl & 1) && a.wv > WALK_MIN) { if (!a.mvT) a.mvT = now; } else a.mvT = 0;
      // an aircraft landing or taking off (onGround; kept as it was once dead, for its death clip). A model that lands
      // shows the change: by the flight transition the snapshot carries (ab.flight, clipOf), else, held down by roots
      // or let go, its 'land' or 'takeOff' from now
      if (a.airKind && !e.deathT && !a.dead) {
        const gd = onGround(e);
        if (e.ab && e.ab.flight) a.trSeen = now;
        if (gd !== a.gnd) {
          if (K && K.lands && now - a.trSeen > 500 && !(a.trT && now - a.trT < 2000)) { a.trT = now; a.trClip = gd ? 'land' : 'takeOff'; }
          a.gnd = gd; a.air = !gd;
        }
      }
      // An aircraft's facing in the simulation snaps (most turn with their path, at once), so it is drawn turning toward
      // it at its kind's turn rate (data turn / glide.turn, else AIR_TURN rad/s): a.face is the drawn facing, and the
      // bank ('steer') is the share of that rate it turns at, AIR_BANK at full rate (a hard turn banks fully)
      // (a building never turns: the simulation's face of an armed one is its gun's bearing, which the aim channel
      // shows; its body stays as built, at face 0 like every building that has not fired)
      let f = a.bld ? BLD_FACE : e.face || 0;
      // (a unit at work faces what it works at: the simulation turns a medic to its patient but leaves a worker as it
      // arrived)
      if (K && K.unitWork && (e.fl & 64) && !(e.fl & 1) && a.workK != null && a.workX != null) { const wx = a.workX - e.x, wy = a.workY - e.y; if (wx * wx + wy * wy > 16) f = Math.atan2(wy, wx); }
      let dFace = f - a.face;
      if (dFace > Math.PI || dFace < -Math.PI) dFace = Math.atan2(Math.sin(dFace), Math.cos(dFace));
      if (a.air && !jump) { const R = airTurn(e.kind), st = Math.max(R * sec, Math.abs(dFace) - R * AIR_LAG); if (dFace > st) dFace = st; else if (dFace < -st) dFace = -st; f = a.face + dFace; f = Math.atan2(Math.sin(f), Math.cos(f)); }
      // [windup] a unit winding up turns onto its mark (the simulation faces it there at once) over the wind-up, done a
      // moment before the release, so the blow or shot leaves along the facing drawn
      else if (!jump && K && K.wind && e.windT && e.windRel > now && now - e.windT < 3000 && a.windX !== e.windT) {
        const k = Math.min(1, sec / Math.max(sec, (e.windRel - now) / 1000 - 0.04));
        dFace *= k; f = a.face + dFace; f = Math.atan2(Math.sin(f), Math.cos(f)); a.faceV = dFace / sec;
      }
      // (a big body: its drawn turn eased in and out, HEAVY_*; its rate kept in a.faceV)
      else if (!jump && !placed && K && K.heavy && !a.dead && !e.deathT) {
        // (on the move the body travels the simulation's new way at once: the further its drawn facing is from that,
        // the faster it is turned, up to HEAVY_REV times its cap reversing, so it is seen walking backwards briefly)
        const H = K.heavy, mv = (e.fl & 1) && a.wv > WALK_MIN, off = Math.abs(dFace);
        const cap = mv ? H.cap * (1 + (HEAVY_REV - 1) * Math.max(0, Math.min(1, (off - 0.8) / 2.0))) : H.still;
        const want = Math.max(-cap, Math.min(cap, dFace / H.tau)), acc = cap / H.tau * sec;
        a.faceV += Math.max(-acc, Math.min(acc, want - a.faceV));
        let d = a.faceV * sec;
        if (d * dFace <= 0 && Math.abs(dFace) < 1e-3) { d = dFace; a.faceV = 0; }
        else if (Math.abs(d) > Math.abs(dFace) && d * dFace > 0) { d = dFace; a.faceV = dFace / sec; }
        dFace = d; f = a.face + d; f = Math.atan2(Math.sin(f), Math.cos(f));
      } else a.faceV = 0;
      a.face = f;
      a.dYaw = -dFace;                                     // yaw = pi / 2 - face: + is counter-clockwise seen from above
      if (!K) { if (a.dead) remove(a); continue; }
      if (!jump && !a.bld) {
        const hw = (K.kind.meta.trackWidth || K.kind.bound.radius) / 2, d = (e.fl & 1) ? step / T / wds : 0, w = K.wrap;   // (model tiles, as `walked`)
        // wrapped (meta.trackWrap tiles) so a long game never runs the channel out of float precision
        let l = a.trackL + d - dFace * hw, r = a.trackR + d + dFace * hw;
        if (l >= w || l < 0) l -= w * Math.floor(l / w);
        if (r >= w || r < 0) r -= w * Math.floor(r / w);
        a.trackL = l; a.trackR = r;
        const s = a.air ? dFace / sec / airTurn(e.kind) * AIR_BANK : dFace / sec * 0.3; a.steer += ((s > 0.6 ? 0.6 : s < -0.6 ? -0.6 : s) - a.steer) * Math.min(1, sec * 6);
        // 'turn': the turn rate in rad/s, + counter-clockwise seen from above (as yaw), smoothed over about TURN_LAG s
        // and held to TURN_MAX either way: a skirt or cape driven by it lags the body's turn and swings out after it
        const tr = -dFace / sec; a.turnR += ((tr > TURN_MAX ? TURN_MAX : tr < -TURN_MAX ? -TURN_MAX : tr) - a.turnR) * Math.min(1, sec / TURN_LAG);
      }
      // the end of a death: after the effects layer's timing, else after the death clip and FADE
      const kd = K.kind;
      a.op = 1; a.sinkY = 0; a.fallK = 0; a.collK = 0; a.cloak = false; a.veil = false;
      const dT = e.deathT || a.dead;
      if (!dT && a.death) a.death = null;                 // (back from the dead: a replay seek, a test)
      if (dT) {
        const el = (now - dT) / 1000, D = a.death, dC = a.gnd && kd.clips.deathLanded ? kd.clips.deathLanded : kd.clips.death, dDur = dC ? dC.dur : 0;
        if (D) {
          const tm = D.fade || D.sink || D.fall || [0, 1];
          let end = tm[0] + tm[1];
          // (a building's collapse: the shader folds it down by its own geometry over collapse[1] s, rig.js rigCollapse;
          // it then lies as its own wreck until its sink)
          if (D.collapse) a.collK = clamp01((el - D.collapse[0]) / D.collapse[1]);
          if (D.fade) a.op = 1 - clamp01((el - tm[0]) / tm[1]);
          else if (D.sink) {
            a.sinkY = clamp01((el - tm[0]) / tm[1]) * (kd.bound.size.y * K.ds + 0.1);
            // (a fallen building settles into the ground and fades as it goes: fadeSink)
            if (D.fadeSink) a.op = 1 - clamp01((el - tm[0] - tm[1] * 0.35) / (tm[1] * 0.65));
          }
          else if (D.fall) {                       // falls to the ground, lies there as a wreck, sinks over its last 3 s
            // (a flyer whose own death clip falls its flying height, meta.fly, is carried down by the clip: its
            // origin stays where the clip starts (see dying, below), else it would fall twice and end under the ground)
            end = tm[1] + Math.max(3, D.hold || 3); a.fallK = kd.meta.fly != null && dC ? 0 : clamp01(el / tm[1]);
            a.sinkY = clamp01((el - end + 3) / 3) * (kd.bound.size.y * K.ds + 0.1);
          }
          if (el > end && a.dead) { remove(a); continue; }
        } else {
          a.op = 1 - Math.min(1, Math.max(0, el - dDur) / FADE);
          if (a.dead && el > dDur + FADE) { remove(a); continue; }
        }
      } else if (SEEN_OP[e.kind] && (!(e.fl & (1 << 16)) || !mineSide(e.owner))) { a.op = SEEN_OP[e.kind]; a.veil = true; }   // [veil] a cloaker seen: always a little see-through
      else if (e.fl & (1 << 16)) { a.op = CLOAK_OP[e.kind] || (kd.meta.cloakOp != null ? kd.meta.cloakOp : 0.35); a.cloak = a.op < 0.999; }   // cloaked: seen by its own side, faintly
      // (unless its model says otherwise: a Landmine is always cloaked, and its owner must find it at a glance)
      n++;
      a.hidden = !!(e.fl & 16) && !e.deathT;               // inside a transport or a building
      let x = e.x / T, z = e.y / T;
      if (!a.bld && !a.air && !jump && (K.reach || kd.clips.skid || a.offX || a.offZ || a.leadX || a.leadZ || a.haltT)) { const o = drawOffset(a, e, K, x, z, now, sec); x += o[0]; z += o[1]; }
      const g = heightAt(x, z);
      // An aircraft flies at its height; on the ground (onGround) a model that lands stays placed there (its clips carry
      // the body down), any other is eased down until its lowest point touches (a Roc dragged down by roots) and back
      let y = g;
      if (a.airKind) {
        // (a model that lands has its ground meta.fly below its origin in its own units: scaled by the bake's scale and
        // the drawn scale, so that its feet meet the ground; it then flies that much higher too)
        // (dying, any flyer is placed as one that lands is: its death clip falls meta.fly of its own units, which the
        // scales magnify, so at its plain flying height a Roc drawn 1.3 times over would end a tile under the ground; it
        // is raised to that quickly as it starts to fall)
        const dying = (a.dead || e.deathT) && kd.meta.fly != null && !K.lands;
        const fh = kd.meta.fly != null ? kd.meta.fly * (K.lands || dying ? (kd.scale || 1) * K.ds : 1) : FLY[e.kind] || 3, goal = a.air || K.lands || dying ? fh : Math.max(0, -kd.bound.box.min.y * K.ds);
        a.alt = a.alt < 0 || jump ? goal : a.alt + (goal - a.alt) * Math.min(1, sec * (dying ? 8 : 2.5));
        y += a.alt;
      }
      if (a.fallK > 0) y -= (y - g) * a.fallK * a.fallK;   // an aircraft's fall (FX "fall"), accelerating
      y -= a.sinkY;
      // a dropped unit's fall (above): from under its carrier to where it landed, over the clip's fall (clips.drop.land,
      // the phase it touches down, default 0.55); the clip itself carries the height
      if (a.dropFrom && e.dropT && kd.clips.drop) {
        const D = kd.meta.clips && kd.meta.clips.drop, ph = (now - e.dropT) / 1000 / kd.clips.drop.dur, land = (D && D.land) || 0.55;
        if (ph < land) { const k = ph < 0 ? 0 : ph / land; x += (a.dropFrom[0] / T - x) * (1 - k); z += (a.dropFrom[1] / T - z) * (1 - k); }
        else if (ph >= 1) a.dropFrom = null;
      }
      // riding a socket of another instance (cargo, riders): placed there, one frame behind its carrier
      if (e.attach) { const w = socket(e.attach.to, e.attach.socket, _sock); if (w) { x = w.x; y = w.y; z = w.z; } }
      // climb: the vertical speed (tiles/s, + up; e.climb when the client gives it, else the drawn height's change,
      // eased like steer and kept to +-3), so a flyer can pitch its nose into a climb or a descent
      if (a.air || e.climb != null) {
        const c = e.climb != null ? e.climb : jump || a.yPrev == null || a.fallK > 0 ? 0 : (y - a.yPrev) / sec;
        a.climb += ((c > 3 ? 3 : c < -3 ? -3 : c) - a.climb) * Math.min(1, sec * 6);
      }
      a.yPrev = y;
      a.x = x; a.y = y; a.z = z; a.g = g;
    }
    let t1 = performance.now(); acc.motion += t1 - t0;

    // pass 2, cull: the chunk, then (on a chunk's edge) the bounding sphere against the camera's frustum and, for the
    // shadow, the sun's (the sphere stretched by the model's height, as a long shadow can fall into view from outside);
    // the sphere is bound.cull, which covers every clip (a stoop, a fall), not only the rest pose
    let culled = 0; visN = 0;
    if (vis.length < list.length) vis = new Array(list.length * 2);
    for (let i = 0; i < list.length; i++) {
      const a = list[i], K = a.K;
      a.inView = a.inShadow = false;
      if (!K || a.hidden || a.op <= 0) continue;
      const kd = K.kind, B = kd.bound, ds = K.ds;
      const code = chunkCode(Math.floor(a.x / CHUNK), Math.floor(a.z / CHUNK), useShadows), cc = code >> 2, sc2 = code & 3;
      let inView = cc === 2, inShadow = false;
      if (cc === 1) { const S = B.cull || B.sphere; _s.center.set(a.x, a.y + S.y * ds, a.z); _s.radius = (S.rr || S.r) * ds; inView = frustum.intersectsSphere(_s); }
      if (useShadows) {
        if (inView) inShadow = true;
        else if (sc2 === 2) inShadow = true;
        else if (sc2 === 1) { const S = B.cull || B.sphere; _s.center.set(a.x, a.y + S.y * ds, a.z); _s.radius = (S.rr || S.r) * ds + B.size.y * ds * 1.5 + (a.y - a.g); inShadow = shadowFrustum.intersectsSphere(_s); }
      }
      if (!inView) culled++;
      a.inView = inView; a.inShadow = inShadow;
      if (inView || inShadow) vis[visN++] = a;
    }
    let t2 = performance.now(); acc.cull += t2 - t1;

    // pass 3, LOD from the height on screen, with hysteresis; chosen again every LOD_EVERY frames per instance
    // (staggered by id) as screen size changes slowly
    // (the budget: last frame's main pass and shadows as the stage counted them, else this layer's own)
    // (the units' share: the budget less what the rest of the picture drew, the ground, trees and effects, but never
    // under UNIT_SHARE of it, so a heavy landscape does not drive every unit to its coarsest level)
    const own = (st.tris || 0) + (st.shadowTris || 0), frTris = stage.stats && stage.stats.tris != null ? stage.stats.tris : own;
    const budget = q.triBudget ? Math.max(q.triBudget * UNIT_SHARE, q.triBudget - (frTris - own)) : 0;
    // (a rise is judged again only once every instance has chosen its LOD under the last one, LOD_EVERY frames on, so
    // the push does not run on past what was needed while the LODs catch up)
    if (budget && own > budget) { if (frameNo - pushT > LOD_EVERY) { lodPush = Math.min(PUSH_MAX, lodPush + PUSH_UP * (own / budget - 1) + 0.05); pushT = frameNo; } }
    else if (budget && own < budget * BUDGET_LOW) lodPush = Math.max(0, lodPush - PUSH_DOWN);
    st.unitBudget = budget;
    st.lodPush = lodPush;
    let selSet = null; try { selSet = typeof G !== 'undefined' && G && G.sel instanceof Set ? G.sel : null; } catch (err) { selSet = null; }
    const bias = q.lodBias / (1 + lodPush);
    for (let i = 0; i < visN; i++) {
      const a = vis[i];
      if (a.K.hero) { a.lod = 0; continue; }                // (the hero level, asked for: always its finest)
      if (a.lod >= 0 && ((a.id + frameNo) % LOD_EVERY) !== 0) continue;
      const K = a.K, B = K.kind.bound, ds = K.ds;
      const dx = a.x - camPos.x, dy = a.y + B.sphere.y * ds - camPos.y, dz = a.z - camPos.z;
      const keep = lodPush > 0 && ((info(a.kindName) || {}).boss || (selSet && selSet.has(a.id))) ? Math.min(PROTECT, 1 + lodPush) : 1;
      const dist = Math.max(0.1, Math.sqrt(dx * dx + dy * dy + dz * dz)), px = B.sphere.r * ds * 2 * pxPerUnit / dist * bias * keep;
      let lod = a.lod;
      if (lod < 0) lod = px > LOD0_PX ? 0 : px > LOD2_PX ? 1 : 2;
      else if (lod === 0 && px < LOD0_PX * (1 - HYST)) lod = 1;
      else if (lod === 1 && px > LOD0_PX * (1 + HYST)) lod = 0;
      else if (lod === 1 && px < LOD2_PX * (1 - HYST)) lod = 2;
      else if (lod === 2 && px > LOD2_PX * (1 + HYST)) lod = 1;
      a.lod = lod;
    }
    let t3 = performance.now(); acc.lod += t3 - t2;

    // pass 4a, clip: the clip, and the old one fading out under it
    for (let i = 0; i < visN; i++) {
      const a = vis[i], kd = a.K.kind;
      const K = a.K, e = a.e;
      // damage and construction progress, for damaged clips, the 'damage' / 'built' channels, lights and emitters
      a.dmg = 1 - intact(e);                       // (a building site: against the health it would have: health.js)
      a.prog = a.bld && e.extra && e.extra.p != null ? e.extra.p / 100 : 1;
      clipOf(e, a, K, now);
      a.state = a.cClip;
      let clip = a.cClip, ph = a.cPhase;
      if (a.gW >= 0) clip = a.gClip;                       // gaits and blows on the move: their own blend
      else {
        if (a.seqName || K.states[clip]) { sequence(a, K, now); clip = a.cClip; ph = a.cPhase; }
        // a damaged version of the clip (X_dmg: a sagging roof, a limp) from meta.damagedAt (default 0.5) on
        if (a.dmg >= K.dmgAt && kd.clips[clip + '_dmg']) { const c0 = kd.clips[clip], c1 = kd.clips[clip + '_dmg']; if (!c1.loop) ph = Math.min(1, ph * c0.dur / c1.dur); clip += '_dmg'; }
        const v = pick(K, clip, a.seed);
        // a variant of a one-shot clip runs its own length (death_v1 may be longer than death)
        if (v !== clip) { const c0 = kd.clips[clip], c1 = kd.clips[v]; if (!c1.loop) ph = Math.min(1, ph * c0.dur / c1.dur); clip = v; }
      }
      const fr = RIG.frameOf(kd, clip, ph);
      if (K.events[clip]) clipEvents(a, K, clip, ph);
      a.evClip = clip; a.evPh = ph;
      if (a.clip !== (a.gW >= 0 ? a.gName : clip)) {
        // (a cast that starts at its release fades in quickly, or the throw would be lost in the blend: CAST_LEAD)
        if (a.clip) {
          // ([court7] a change in the middle of a change through the via pose starts from the nearer of the frames it
          // was between: the via pose once it is more than half there)
          const from = a.prev && a.viaW > 0.5 ? K.via : a.prev && a.viaW > 0 && a.viaH === 0 ? a.prevFrame : a.frame;
          a.prev = a.clip; a.prevFrame = from; a.blendT = now; a.blendD = a.castFast ? CAST_BLEND : a.blendNext || BLEND;
          a.viaOn = K.via >= 0 && K.hitSlot && !a.castFast && !a.blendNext && viaFam(a.prev) !== viaFam(a.gW >= 0 ? a.gName : clip);
          if (a.viaOn) a.blendD = VIA_BLEND;
        }
        a.blendNext = 0;
        a.clip = a.gW >= 0 ? a.gName : clip;
      }
      a.frame = fr;
      // no flinch on a hit: the owner wants none ("we dont need animations on damage taken", play-test 30 Dec), so a
      // kind's baked 'hit' clips are never blended in; the flash on a big hit stays (hitFlash), and the hit's slot
      // (rig.js hitSlot) still carries the via pose of a crossfade
      a.hitW = 0;
      if (a.prev && now - a.blendT > a.blendD * 1000) a.prev = null;
    }
    let t4 = performance.now(); acc.clip += t4 - t3;

    // pass 4b, fill: per-instance state into the batches
    for (const k of kinds.values()) { for (const b of k.main) b.begin(); for (const b of k.shad) b.begin(); if (k.ghost) for (const b of k.ghost) b.begin(); if (k.see) for (const b of k.see) b.begin(); }
    if (fx) { fx.begin(night, now / 1000); fx.setScale(pxPerUnit); }
    let drawn = 0, nb = 0;
    const byLod = st.byLod; byLod[0] = byLod[1] = byLod[2] = 0;
    const maxBlobs = blobs.instanceMatrix.count, tSec = now / 1000;
    for (let i = 0; i < visN; i++) {
      const a = vis[i], e = a.e, K = a.K, kd = K.kind, lod = a.lod;
      // the second frame: the clip fading out (0.2 s after a change), else the other gait
      let wb = 0, fb = a.prevFrame;
      if (a.prev) wb = 1 - (now - a.blendT) / 1000 / a.blendD;
      else if (a.gW > 0) { wb = a.gW; fb = a.gB; }
      // [court7] through the via pose (VIA_BLEND): the old clip into it, then it into the new one (the hit's slot carries
      // it; a hit landing meanwhile takes the slot and the change goes on as a plain blend)
      a.viaW = 0; a.viaH = 0;
      if (a.prev && a.viaOn && !(a.hitW > 0)) {
        const t = clamp01(1 - wb);
        if (t < 0.5) { const x = 2 * t; a.viaW = x * x * (3 - 2 * x); wb = 1; } else { const x = 2 * t - 1; a.viaW = 1 - x * x * (3 - 2 * x); a.viaH = 1; wb = 0; }
      }
      if (!K.hitSlot && a.hitW > wb) { wb = a.hitW; fb = a.hitF; }   // (no slot of its own: the hit borrows the blend)
      if ((K.aims && e.turret == null) || K.aaTurret) aimOf(e, a, K, sec, now);
      let ch = kd.channels.length ? channels(e, a, K, now) : null;
      // the hit's own slot (rig.js hitSlot: channels 10 and 11 carry its frame and weight)
      if (K.hitSlot) { ch = a.ch; ch[RIG.HIT_CH] = a.hitW > 0 ? a.hitF : a.viaW > 0 ? K.via : 0; ch[RIG.HIT_CH + 1] = a.hitW > 0 ? a.hitW : a.viaW; }
      const yaw = Math.PI / 2 - a.face, bits = kd.meta.variants ? variantBits(e, a, kd) : 0;
      a.bits = bits;
      // the rising cut of a building under construction, unless the model shows its own construction (a build clip)
      const built = a.collK > 0.001 ? 1 + a.collK : a.bld && !kd.clips.build && e.extra && e.extra.p != null && e.extra.p < 100 ? Math.max(0.02, e.extra.p / 100) : 1;
      a.wx = a.x; a.wy = a.y; a.wz = a.z; a.yaw = yaw;
      // (a wreck: past 1, the shader's burnt-out state, reached over WRECK_BURN s from its death as the fire takes it)
      // (a fallen building: blackened by its fire as far as the effects layer says, burn [share, seconds], keeping its
      // materials and the owner's colour in patches)
      const D = a.death, damage = D && D.wreck ? 1 + clamp01((now - a.deathAt) / 1000 / WRECK_BURN) : D && D.burn ? 1 + D.burn[0] * clamp01((now - a.deathAt) / 1000 / D.burn[1]) : a.dmg;
      a.burnK = damage > 1 ? damage - 1 : 0;   // (lightStrength: a wreck's lamps go out as the fire takes it)
      const flash = e.hitT ? hitFlash(e, a, K, now) : 0;
      // the placement ghost (index.js, e.place 1 can / 2 cannot): drawn see-through by its own batches (rig.js role
      // 'ghost'), its verdict's colour as its team colour and damage -1 telling the shader to wash it in that colour;
      // no shadow, lights, smoke or effects
      const place = e.place, op = a.op;
      // a hatched beast unfolds (hatched(): the effects layer saw its cocoon split): 0.6 of its size until the split,
      // then to full over UNFOLD s with a little overshoot
      let isc = 1;
      if (a.popT) { const t = (now - a.popT) / 1000; if (t >= UNFOLD) a.popT = 0; else if (t < 0) isc = 0.6; else { const k = t / UNFOLD - 1; isc = 0.6 + 0.4 * (1 + 2.4 * k * k * k + 1.4 * k * k); } }
      const iseed = RIG.instanceSeed(a.seed, isc);
      if (a.inView && drawn < q.maxInstances) {
        if (place) {
          // (its own see-through batches, made the first time the kind is placed: rig.js makeBatch role 'ghost')
          if (!K.ghost) { K.ghost = [0, 1, 2].map((l) => RIG.makeBatch(K.kind, l, 'ghost', 1)); for (const b of K.ghost) root.add(b.group); }
          K.ghost[lod].push(a.x, a.y, a.z, yaw, a.frame, fb, wb, bits, place === 1 ? PLACE_OK : PLACE_NO, 1, 1, -1, 0, iseed, ch);
          continue;
        }
        // see-through (cloaked, or a body at the end of its fade): its own batches (rig.js role 'see', made the first
        // time one of the kind is see-through), with the opacity as 2 + op for a cloak (the shader's glass look), 4 + op for
        // a Veilblade seen and 6 + op for one cloaked as its own side sees it (the seen Veilblade's look: rig.js rigSeeOut)
        if (op < 0.999) {
          if (!K.see) { K.see = [0, 1, 2].map((l) => RIG.makeBatch(K.kind, l, 'see', 4)); for (const b of K.see) root.add(b.group); }
          K.see[lod].push(a.x, a.y, a.z, yaw, a.frame, fb, wb, bits, a.team, a.cloak ? (CLOAK_OP[e.kind] ? 6 : 2) + op : a.veil ? 4 + op : op, built, damage, flash, iseed, ch);
        } else K.main[lod].push(a.x, a.y, a.z, yaw, a.frame, fb, wb, bits, a.team, op, built, damage, flash, iseed, ch);
        drawn++; byLod[lod]++;
        if (fx) fx.add(kd, a.frame, a.x, a.y, a.z, yaw, a.state, tSec, a.bld && a.state !== 'attack' ? workOf(e) : a.state, ch, e.fireT ? (now - e.fireT) / 1000 : 99, lod, a.team, a);
        if (a.air && nb < maxBlobs && op > 0.3) {
          // a scaled flat disc: the matrix written directly (scale r in x and z, 1 in y, at the ground)
          const r = kd.bound.radius * K.ds * 1.1, o = nb++ * 16;
          BM[o] = r; BM[o + 1] = 0; BM[o + 2] = 0; BM[o + 3] = 0; BM[o + 4] = 0; BM[o + 5] = 1; BM[o + 6] = 0; BM[o + 7] = 0;
          BM[o + 8] = 0; BM[o + 9] = 0; BM[o + 10] = r; BM[o + 11] = 0; BM[o + 12] = a.x; BM[o + 13] = a.g + 0.03; BM[o + 14] = a.z; BM[o + 15] = 1;
        }
      }
      if (place) continue;
      // (a Veilblade seen, its own side's cloaked one or an enemy's detected, casts its shadow: at its 0.75 it fell just
      // under the bar for one, and without it the figure floated, half lost on the ground it is drawn over)
      if (a.inShadow && (op > 0.75 || a.veil || (a.cloak && CLOAK_OP[e.kind]))) K.shad[Math.min(2, lod + q.shadowLod)].push(a.x, a.y, a.z, yaw, a.frame, fb, wb, bits, a.team, 1, built, 0, 0, iseed, ch);
      if (FXL && K.emitters.length) feedEmitters(a, K, tSec, night);
    }
    let t5 = performance.now(); acc.fill += t5 - t4;

    // A kind's see-through programs (rig.js role 'see': a body fading out, a cloaked unit) compiled as soon as its
    // model is in, with one instance far under the ground for a frame. Left to the first fade, the compile fell in
    // the first fight, and on a busy machine that one render held the page for seconds (dev/deaths3d.js saw 4 to
    // 43 s), the deaths under way lost in the freeze. (The programs are shared between kinds: only the first costs.)
    // Whenever the renderer has made new programs, every kind is warmed again: a change of the lights or the quality
    // tier makes all of them anew, and the see-through ones would otherwise wait for the next fade.
    const pN = (stage.renderer.info.programs || []).length, again = pN !== progN; progN = pN;
    for (const K of kinds.values()) if (!K.seeWarm || again) {
      K.seeWarm = true;
      if (!K.see) { K.see = [0, 1, 2].map((l) => RIG.makeBatch(K.kind, l, 'see', 4)); for (const b of K.see) root.add(b.group); }
      K.see[0].push(0, -1e4, 0, 0, 0, 0, 0, 0, team(0), 0, 1, 0, 0, 0, null);
    }
    // The battle's warm-up (index.js warmUp, behind the loading screen): one instance of every kind loaded, in every
    // role (drawn, shadow, see-through, placement ghost) at every level of detail, at warmAt, for one frame, so the
    // renderer compiles every program the roster can ask for before the clock starts and none in play.
    // (only: a set of kind names, the rest left out: index.js warmLate warms a model come after the clock, one kind a
    // frame, out of sight under the ground)
    if (warmAt) {
      const [wx, wy, wz, only] = warmAt; warmAt = null;
      for (const [name, K] of kinds) {
        if (only && !only.has(name)) continue;
        if (!K.see) { K.see = [0, 1, 2].map((l) => RIG.makeBatch(K.kind, l, 'see', 4)); for (const b of K.see) root.add(b.group); }
        if (!K.ghost && K.kind.meta && K.kind.meta.kind === 'building') { K.ghost = [0, 1, 2].map((l) => RIG.makeBatch(K.kind, l, 'ghost', 1)); for (const b of K.ghost) root.add(b.group); }
        for (const bs of [K.main, K.shad, K.see, K.ghost]) if (bs) for (const b of bs) b.push(wx, wy, wz, 0, 0, 0, 0, 0, bs === K.ghost ? PLACE_OK : team(0), bs === K.see ? 0.5 : 1, 1, 0, 0, 0, null);
        K.seeWarm = true;
      }
    }
    let tris = 0, calls = 0, sTris = 0, sCalls = 0;
    for (const K of kinds.values()) {
      for (const b of K.main) { b.end(); if (b.count) { tris += b.tris * b.count; calls += b.meshes.length; } }
      for (const b of K.shad) { b.end(); if (b.count) { sTris += b.tris * b.count; sCalls += b.meshes.length; } }
      if (K.ghost) for (const b of K.ghost) b.end();
      if (K.see) for (const b of K.see) { b.end(); if (b.count) { tris += b.tris * b.count; calls += b.meshes.length; } }
    }
    if (fx) fx.end();
    if (blobs.count || nb) { blobs.count = nb; blobs.instanceMatrix.clearUpdateRanges(); if (nb) blobs.instanceMatrix.addUpdateRange(0, nb * 16); blobs.instanceMatrix.needsUpdate = true; }
    const t6 = performance.now(); acc.end += t6 - t5; acc.frames++;
    st.ms = t6 - t0; st.instances = n; st.drawn = drawn; st.culled = culled; st.tris = tris; st.calls = calls; st.shadowTris = sTris; st.shadowCalls = sCalls;
  }

  // Driver channels by name (meta.channels / drivers): 'aim' and 'aim0'..'aim4' (face minus the turret's angle:
  // e.turret, e.turrets[i]), 'pitch' / 'pitch0'.. (e.pitch, e.pitches[i]), 'trackL' / 'trackR' (tiles each side
  // has covered, wrapped at meta.trackWrap), 'steer' (rad, from the turn rate), 'turn' (the turn rate itself, rad/s,
  // + counter-clockwise from above, smoothed: TURN_LAG), 'walk' (tiles walked, wrapped the
  // same way), 'climb' (tiles/s up, at most 3 either way: a driver's rate turns it into an angle), 'damage' (0 whole ..
  // 1 destroyed) and 'built' (construction 0..1): a roof that sags as the building is hurt; anything else from opt.channels(e, name). Codes worked out per kind at install (no names compared here).
  function channels(e, a, K, now) {
    const out = a.ch, code = K.chCode, arg = K.chArg, f = a.face, names = K.kind.channels;   // (turrets aim from the drawn facing)
    for (let i = 0; i < code.length; i++) {
      let v = 0;
      switch (code[i]) {
        case 1: v = e.turret != null ? f - turretAt(e, now, a) : K.aaCh === 'aim' ? a.aaV : a.aimV; break;
        case 2: { const t = e.turrets && markAt(a, arg[i], e.turrets[arg[i]], now); v = t != null ? f - t : K.aaCh === names[i] ? a.aaV : 0; break; }
        case 3: v = K.aaCh === 'aim' ? a.aaP : e.pitch != null ? e.pitch : a.pitchV;   // (the flak's own, when it turns on aim)
          // (meta.pitchLim [lo, hi]: the gun's drawn elevation held where it clears its own parapet; a mark closer in is
          // shot from the muzzle at the limit, as a gun on a wall cannot bear on its own foot)
          if (K.pitchLim) v = Math.min(K.pitchLim[1], Math.max(K.pitchLim[0], v));
          break;
        case 4: v = (e.pitches && e.pitches[arg[i]]) || 0; break;
        case 5: out[i] = a.trackL; continue;
        case 6: out[i] = a.trackR; continue;
        case 7: v = a.steer; break;
        case 14: out[i] = a.turnR; continue;
        case 10: out[i] = a.climb; continue;
        case 11: out[i] = a.dmg || 0; continue;
        case 12: out[i] = a.prog == null ? 1 : a.prog; continue;
        case 8: out[i] = a.walked - K.wrap * Math.floor(a.walked / K.wrap); continue;
        case 13: { const c = K.instC; c.a = a; out[i] = K.instCh[i](e, c) || 0; continue; }
        default: v = opt.channels ? opt.channels(e, names[i]) || 0 : 0;
      }
      out[i] = v > Math.PI || v < -Math.PI ? Math.atan2(Math.sin(v), Math.cos(v)) : v;   // (angles kept to -pi..pi)
      if (K.aimMax && (code[i] === 1 || code[i] === 2)) out[i] = out[i] > K.aimMax ? K.aimMax : out[i] < -K.aimMax ? -K.aimMax : out[i];
    }
    return out;
  }
  // The channels for the pose a shot is shown with (muzzle()): the last frame's, with the turrets' aim set where the
  // simulation has its guns at the shot (code 1 and 2: e.turret, e.turrets), as this frame will draw them.
  // [sync5] A turret's bearing as drawn (e.turret, the simulation's): on a shot of its main gun, for SHOT_BEAR s,
  // exactly on the shot's mark. The simulation fires once the gun is within 0.12 rad (7 degrees) of its mark and turns
  // it the rest of the way on the next tick, at 6 degrees a tick for the Ironclad: the first shell from rest left the
  // muzzle with the barrel still up to 7 degrees short of the target. The rest of the swing is shown with the shot.
  // [sync6] The same for every gun that turns: each turret of a kind with several (code 2, e.turrets: the Landship's
  // and the Colossus's mounts, fired once within 0.2 rad of their mark), a turreted tower's guns (data turn: fired
  // within 0.2 rad, drawn through aimV) and a free anti-air turret (the flak's aaV, eased toward each new mark). Each
  // shot's mark is kept per gun (shotMark: a.mk[slot] = [ms, bearing from the shot's start to its end]; slot -1 the
  // main gun, else the mount's index), so a mount's shot no longer borrows the last shot of another.
  const SHOT_BEAR = 0.07, SHOT_SNAP = 0.45;
  function shotMark(a, ev, t) {
    const e = a.e, d = info(e.kind) || {}, b = Math.atan2(ev[6] - ev[4], ev[5] - ev[3]);
    let slot = -1;
    if (ev[2] !== d.weapon && d.weapons && e.turrets) {
      // (mounts of one weapon: the one whose mount (data mount, tiles, hull frame) is nearest the shot's start, else
      // the one bearing nearest its line)
      let bd = Infinity;
      const c = Math.cos(e.face || 0), sn = Math.sin(e.face || 0);
      for (let i = 0; i < d.weapons.length && i < e.turrets.length; i++) {
        const w = d.weapons[i]; if (!w.turret || (w.weapon || w.id) !== ev[2] || e.turrets[i] == null) continue;
        const dd = w.mount ? Math.hypot(e.x + (w.mount[0] * c - w.mount[1] * sn) * T - ev[3], e.y + (w.mount[0] * sn + w.mount[1] * c) * T - ev[4])
          : Math.abs(Math.atan2(Math.sin(b - e.turrets[i]), Math.cos(b - e.turrets[i])));
        if (dd < bd) { bd = dd; slot = i; }
      }
      if (slot < 0) return;
    } else if (ev[2] !== d.weapon) return;
    const mk = a.mk || (a.mk = []); mk[slot + 1] = [t, b];
  }
  // a gun's bearing as drawn: t, or on its shot's mark for SHOT_BEAR s after the shot
  function markAt(a, slot, t, now) {
    const m = a.mk && a.mk[slot + 1];
    if (t == null || !m || !(now - m[0] < SHOT_BEAR * 1000)) return t;
    const d = Math.atan2(Math.sin(m[1] - t), Math.cos(m[1] - t));
    return Math.abs(d) < SHOT_SNAP ? m[1] : t;
  }
  function turretAt(e, now, a) { return a ? markAt(a, -1, e.turret, now) : e.turret; }
  const _shotCh = [];
  function shotCh(a) {
    const K = a.K, e = a.e, code = K.chCode, now = performance.now();
    if (!a.ch || !code || !e) return a.ch;
    const tower = e.turret == null && (a.bld || isBld(e.kind)) && (info(e.kind) || {}).turn;
    if (e.turret == null && !e.turrets && !tower && !(K.aaTurret && e.aaT && now - e.aaT < SHOT_BEAR * 1000)) return a.ch;
    _shotCh.length = a.ch.length;
    for (let i = 0; i < a.ch.length; i++) {
      let v = a.ch[i], t = null;
      if (code[i] === 1 && e.turret != null) t = turretAt(e, now, a);
      else if (code[i] === 1 && tower) t = markAt(a, -1, a.face - v, now);
      else if (code[i] === 2 && e.turrets) t = markAt(a, K.chArg[i], e.turrets[K.chArg[i]], now);
      // (a tower's gun lifted to the shot's mark too: the Keep's long barrel left its first shell from a level gun)
      else if (code[i] === 3 && tower && e.turret == null && e.pitch == null && K.aaCh !== 'aim' && e.shotX != null && now - e.shotT < SHOT_BEAR * 1000) v = pitchOf(a, K, 0, e.shotX - e.x, e.shotY - e.y);
      // (the flak: on its shot's bearing, aaA)
      if ((code[i] === 1 || code[i] === 2) && K.aaTurret && K.aaCh === K.kind.channels[i] && e.aaT && now - e.aaT < SHOT_BEAR * 1000 && e.aaA != null) t = e.aaA;
      if (t != null) { v = a.face - t; if (v > Math.PI || v < -Math.PI) v = Math.atan2(Math.sin(v), Math.cos(v)); if (K.aimMax) v = Math.max(-K.aimMax, Math.min(K.aimMax, v)); }
      _shotCh[i] = v;
    }
    return _shotCh;
  }
  // Where a ground unit is drawn off its simulated place (tiles, returned as [dx, dz]; it may also set a.face):
  // * a melee lunge (meta.reach: how far ahead of its centre the blow reaches, tiles, as drawn): the simulation keeps
  //   bodies apart and counts a bite from further than the jaws reach, so during a blow the body is drawn toward its
  //   target until the reach lands on the target's surface (its centre less its radius), eased in over the wind-up
  //   (the clip's hit phase: humanoid blows, else LUNGE_IN s) and back over the settle, at most LUNGE_MAX, never
  //   past another unit's centre;
  // * a skid (a 'skid' clip: a fast runner whose way reverses): the clip's own travel and turn (the model's
  //   rootMotion(clip, u) export, else the clip's dist and turn), so the feet do not slide, then eased back to the
  //   simulated place over SKID_BACK s.
  // The selection ring, health bar and the effects' ground marks stay on the simulated place; shadows follow the body.
  function drawOffset(a, e, K, x, z, now, sec) {
    const kd = K.kind, C = kd.clips, out = _off; let ox = 0, oz = 0;
    // the skid: begins when the facing swings by more than SKID_TURN within a moment of running fast
    if (C.skid) {
      const d = info(e.kind) || {}, fast = 0.7 * (d.speed || 3) * T;
      if (!a.skidT) {
        // (the running heading follows the facing at SKID_FOLLOW rad/s, so a turn the simulation makes over a few ticks
        // counts as one swing)
        let df = (e.face || 0) - a.fastF; df = Math.atan2(Math.sin(df), Math.cos(df));
        if (a.fastT && now - a.fastT < 400 && Math.abs(df) > SKID_TURN) { a.skidT = now; a.skid0 = [a.x, a.z, a.fastF]; }
        else if (a.wv >= fast && (e.fl & 1)) { const st = SKID_FOLLOW * sec; a.fastF += !a.fastT || now - a.fastT > 400 ? df : Math.max(-st, Math.min(st, df)); a.fastT = now; }
      }
      if (a.skidT) {
        const u = (now - a.skidT) / 1000 / C.skid.dur;
        if (u < 1) {
          const r = K.rootMotion ? K.rootMotion('skid', u) : { x: 0, z: (C.skid.dist || 0) * (1 - (1 - u) * (1 - u)), yaw: (C.skid.turn || Math.PI) * smooth01(u) };
          const [x0, z0, f0] = a.skid0, y0 = Math.PI / 2 - f0, cy = Math.cos(y0), sy = Math.sin(y0);
          a.offX = x0 + cy * r.x + sy * r.z - x; a.offZ = z0 - sy * r.x + cy * r.z - z;
          a.face = f0 - r.yaw;
          out[0] = a.offX; out[1] = a.offZ; return out;
        }
        a.skidT = 0; a.fastT = 0;
      }
    }
    // after a skid: back to the simulated place
    if (a.offX || a.offZ) { const k = Math.exp(-sec * 3 / SKID_BACK); a.offX *= k; a.offZ *= k; if (Math.abs(a.offX) + Math.abs(a.offZ) < 0.002) a.offX = a.offZ = 0; ox = a.offX; oz = a.offZ; }
    // a halted heavy beast's body, carried on past its place (haltClip)
    if (a.haltT && K.halt) haltLead(a, e, K, now);
    if (a.leadX || a.leadZ) { ox += a.leadX; oz += a.leadZ; x += a.leadX; z += a.leadZ; }
    // the lunge (not for a kind whose blow is struck from planted feet, meta.rooted: its clip carries the reach, and
    // the whole beast drawn on toward its target slid its planted feet over the ground)
    if (K.reach && !K.rooted) {
      let goal = 0, dx = 0, dz = 0, room = 0;
      // [windup] (a kind with an attack cycle reaches in over its wind-up, toward what it winds up at, and draws back
      // over its recovery)
      const since = e.fireT ? (now - e.fireT) / 1000 : 99, KW = K.wind;
      const wnd = KW && e.windT && e.windT > (e.fireT || 0) && a.windX !== e.windT && now < e.windRel + WIND_LATE * 1000;
      if (wnd && e.windTg >= 0 && actors.get(e.windTg)) a.lungeTo = e.windTg;
      const t = a.lungeTo != null ? actors.get(a.lungeTo) : null;
      if (t && t.e && !t.e.deathT && (since < a.cd + 0.5 || wnd) && !(e.fl & 1 && a.wv > WALK_MIN)) {
        dx = t.e.x / T - x; dz = t.e.y / T - z; const d = Math.hypot(dx, dz), rt = ((info(t.e.kind) || {}).radius || 0.4);
        room = Math.min(LUNGE_MAX, d - rt - K.reach);
        if (room > 0.01 && d > 0.01) {
          dx /= d; dz /= d;
          const an = attackOf(e, a, K), h = K.hitOf[an] > 0 ? K.hitOf[an] : 0, dur = C[an] ? C[an].dur : 0.6;
          const W = h > 0 ? h * dur : Math.min(LUNGE_IN, a.cd * 0.3), S = Math.min(0.5, (1 - h) * dur * 0.6);
          if (KW) {
            const pre = (e.windMs || KW.pre * 1000) / 1000, Wp = Math.max(0.05, Math.min(W, pre)), rem = wnd ? Math.max(0, (e.windRel - now) / 1000) : 99, Sp = Math.max(0.1, Math.min(S, KW.post));
            goal = Math.max(!wnd && since < Sp ? 1 - smooth01(since / Sp) : 0, wnd ? smooth01(1 - rem / Wp) : 0);
          } else goal = Math.max(since < S ? 1 - smooth01(since / S) : 0, a.cd - since < W ? smooth01(1 - (a.cd - since) / W) : 0);
          // never through another unit's centre: stop short of the first body on the way
          const me = ((info(e.kind) || {}).radius || 0.4);
          for (const o of list) {
            if (o === a || o === t || o.air || o.bld) continue;
            const px = o.e.x / T - x, pz = o.e.y / T - z, along = px * dx + pz * dz; if (along <= 0 || along > room + me) continue;
            if (Math.abs(px * dz - pz * dx) < me) room = Math.min(room, Math.max(0, along - me));
          }
          a.lungeDir = [dx, dz]; a.lungeRoom = room;
        }
      }
      a.lunge += (goal - a.lunge) * Math.min(1, sec * 14);
      if (a.lunge > 0.002 && a.lungeDir) { const m = a.lunge * Math.max(0, a.lungeRoom); ox += a.lungeDir[0] * m; oz += a.lungeDir[1] * m; }
    }
    out[0] = ox; out[1] = oz; return out;
  }
  // Variant bits (meta.variants: names, or { name, damage: [lo, hi], built: [lo, hi], upgrade: id }): set by name from
  // e.variants (names) or opt.variants(e), or by the instance's own damage, construction and its owner's upgrades
  // (opt.upgrades(owner) -> a Set of ids).
  function variantBits(e, a, kd) {
    const V = kd.meta.variants; if (!V.length) return 0;
    const named = e.variants || (opt.variants && opt.variants(e)) || null, dmg = 1 - intact(e), p = e.extra && e.extra.p != null ? e.extra.p / 100 : 1;
    let bits = 0;
    for (let i = 0; i < V.length; i++) {
      const v = V[i], nm = typeof v === 'string' ? v : v.name; let on = !!(named && named.includes(nm));
      if (typeof v === 'object') {
        if (v.damage) on = on || (dmg >= v.damage[0] && dmg <= v.damage[1]);
        if (v.built) on = on || (p >= v.built[0] && p <= v.built[1]);
        if (v.upgrade && opt.upgrades) { const u = opt.upgrades(e.owner); on = on || !!(u && u.has(v.upgrade)); }
      }
      if (on) bits |= 1 << i;
    }
    // variant groups (RIG.variantGroups: faces...): one bit of each, picked once from the entity's id; a group of which
    // a bit is named above keeps that one
    const K = a.K;
    if (K && K.vGroups.length) {
      if (a.gBits == null) a.gBits = RIG.groupBits(K.vGroups, kd.variants, e.id);
      let g = a.gBits;
      if (bits) for (const G of K.vGroups) { let m = 0; for (const b of G.bits) { const j = b != null ? kd.variants.indexOf(b) : -1; if (j >= 0) m |= 1 << j; } if (bits & m) g &= ~m; }
      bits |= g;
    }
    const I = a.K && a.K.inst;
    if (I && I.vb.length) { const c = a.K.instC; c.a = a; for (const [i, fn] of I.vb) if (fn(e, c)) bits |= 1 << i; }
    // a part's variant-unless pair (RIG.combosOf): on with its variant while the other is off
    if (kd.combos) for (const [c, v, u] of kd.combos) if (((bits >> v) & 1) && !((bits >> u) & 1)) bits |= 1 << c;
    return bits;
  }
  // A big hit's flash (e.hitT: game.js bigHit, for shells, stomps, dragon fire, a storm's bolts; damage over time sets
  // none): an additive lift toward warm white (the shader's emissive, vec3(1, 0.95, 0.85) x this) of HIT_FLASH.lift at
  // most, fading over HIT_FLASH.ms with a quick decay (k^pow); less on a big body (by its drawn radius over
  // HIT_FLASH.r0 tiles) and on buildings, and less again for each hit within HIT_FLASH.repeat ms of the last, so
  // sustained fire does not strobe. (It was 1, a flat white silhouette, for 150 ms.)
  function hitFlash(e, a, K, now) {
    const F = HIT_FLASH, t = now - e.hitT;
    if (e.hitT !== a.flT) { a.flRep = a.flT && e.hitT - a.flT < F.repeat ? (a.flRep || 0) + 1 : 0; a.flT = e.hitT; }
    if (t < 0 || t >= F.ms) return 0;
    const r = K.kind.bound.radius * K.ds, size = Math.min(1, F.r0 / Math.max(F.r0, r)) * (a.bld ? F.bld : 1), k = 1 - t / F.ms;
    return F.lift * size * Math.pow(k, F.pow) / (1 + F.again * (a.flRep || 0));
  }
  // a socket's place in the world for an entity drawn this frame or the last (null if unknown)
  const _sock = {}, _off = [0, 0], _sockV = new THREE.Vector3();
  function socket(id, name, out = {}) {
    const a = actors.get(id), K = a && a.K;
    return K && a.clip ? RIG.socketWorld(K.kind, name, a.frame, a.wx, a.wy, a.wz, a.yaw, out) : null;
  }

  // ---- the effects layer (opt.fx, view3d/fx.js). Each model emitter becomes an fx emitter that follows its bone
  // (get(): null while the instance is off screen, hidden or gone, so fx skips it); its rate follows the state.
  // Model emitter types map to fx kinds; 'fairy' (a list of points) becomes motes at up to FAIRY_MAX of them,
  // 'fireflies' (an area) fireflies over its radius; 'burst' ({ every, for }) switches the emitter on for `for` s of
  // every `every`; 'night' ones run only after dusk; 'team' tints the colour toward the owner's.
  const FX_KIND = { smoke: 'chimney', steam: 'steam', sparks: 'sparks', dust: 'dust', fire: 'fire', embers: 'embers', motes: 'motes', fireflies: 'fireflies', fairy: 'motes', torch: 'torch', furnace: 'furnace', exhaust: 'exhaust', steamjet: 'steamjet', hurtsmoke: 'hurtsmoke', plume: 'smoke' };   // (n-wing: 'plume', a dense dark working plume, fx.js's smoke)
  function fxEmitters(a, K) {
    const hs = [];
    for (const E of K.emitters) {
      const kindName = E.type === 'smoke' && !a.bld ? 'exhaust' : FX_KIND[E.type];
      if (!kindName) continue;
      const pts = E.type === 'fairy' && E.points ? E.points.slice(0, FAIRY_MAX) : [E.pos];
      for (const pos of pts) {
        const out = [0, 0, 0], v = new THREE.Vector3();
        const size = E.size ? (E.size[0] + E.size[1]) / 2 : 0.4;
        const h = FXL.emitters.add({
          kind: kindName, rate: 0, scale: Math.max(0.3, size / 0.4), dir: E.dir, radius: E.area ? Math.max(E.area[0], E.area[2]) / 2 : E.radius,
          col: E.color != null ? linCol(E.color, E.team ? a.team : null, E.team) : undefined,
          get: () => {
            if (!a.inView || a.hidden || !a.K) return null;
            bonePoint(K.kind, a.frame, E.b, pos, a.x, a.y, a.z, a.yaw, a.ch, v);
            out[0] = v.x; out[1] = v.y; out[2] = v.z; return out;
          },
        });
        h.spec = E; h.share = 1 / pts.length;
        hs.push(h);
      }
    }
    return hs;
  }
  const strengthOf = (E, kd, a, frame) => lightStrength(E, kd, a, frame, opt.upgrades);
  function feedEmitters(a, K, t, night) {
    if (!a.fxH) a.fxH = fxEmitters(a, K);
    const e = a.e, state = a.bld ? (a.state === 'attack' ? 'attack' : workOf(e)) : (e.fl & 1) && a.wv > WALK_MIN ? 'walk' : a.state === 'attack' ? 'attack' : (e.deathT || a.dead) ? 'death' : 'idle';
    // (concord6) a unit's boost (the Dirigible's Afterburner, snapshot fl bit 28) is a state of its own for the
    // emitters: rate.boost while it lasts (in place of the moving state's rate), when: 'boost' only then
    const boost = !a.bld && !!(e.fl & (1 << 28));
    for (const h of a.fxH) {
      const E = h.spec;
      let rate = typeof E.rate === 'number' ? E.rate : E.rate ? (boost && E.rate.boost != null ? E.rate.boost : E.rate[state] != null ? E.rate[state] : state === 'research' && E.rate.work != null ? E.rate.work : E.rate.idle || 0) : E.count ? E.count / 4 : 1;
      if (E.when === 'boost' && !boost) rate = 0;
      if (E.burst) { const ph = (t + a.seed * E.burst.every) % E.burst.every; if (ph > E.burst.for) rate = 0; }
      if (E.night && night < 0.5) rate = 0;
      if (E.when === 'work' && state !== 'work' && state !== 'research') rate = 0;
      if (E.when === 'research' && state !== 'research') rate = 0;
      if (rate > 0) rate *= strengthOf(E, K.kind, a, a.frame);
      h.rate = rate * h.share; h.on = rate > 0;
    }
  }
  // Where an instance's body is now, [bottom y, height] (tiles): its place and the model's height, except for a model
  // that lands (K.lands), whose geometry hangs below its origin (placed at the flying height, its clips carry the body
  // between the sky and the ground): its bounds are those of its rest pose on the ground (the bake's occlusion pose,
  // kind.aoFrame), so the bottom is moved by as much as its root bone ('lift', else bone 0) has moved from there
  const _bp = new THREE.Vector3(), _bq = new THREE.Vector3(), _bM = new THREE.Matrix4();
  function bodySpan(a) {
    const K = a.K, kd = K.kind, ds = K.ds;
    if (!K.lands) return [a.y, kd.bound.height * ds];
    const b = kd.boneIdx.lift != null ? kd.boneIdx.lift : 0;
    _bp.setFromMatrixPosition(kd.rest[b]); _bq.copy(_bp);
    const dy = _bp.applyMatrix4(RIG.boneMatrix(kd, a.frame, b, _bM)).y - _bq.applyMatrix4(RIG.boneMatrix(kd, kd.aoFrame || 0, b, _bM)).y;
    return [a.y + (kd.bound.box.min.y + dy) * ds, kd.bound.size.y * ds];
  }
  // ctx for fx.event / fx.sync (FX.md "ctx"): where an entity is drawn, its muzzle, what a target is made of, whether a
  // kind has its own emitters, and a hook for death timings. base: the client's own members (visible, color, me,
  // isAlly) that the actor layer does not know; color defaults to the team colours used here.
  function fxCtx(base = {}) {
    if (base.isAlly && !opt.isAlly) viewer.isAlly = base.isAlly;
    if (base.me != null && opt.me == null) viewer.me = base.me;
    return Object.assign({
      ent(id) {
        const a = actors.get(id); if (!a || !a.K) return null;
        const B = a.K.kind.bound, ds = a.K.ds;
        // (with its id: fx.js hands it back to muzzle(); without, every shot left from the stand-in point)
        const sp = bodySpan(a);
        return { id, kind: a.kindName, isBld: !!(a.e && a.e.isBld), air: !!a.air, x: a.x, z: a.z, y: sp[0], h: sp[1], r: B.radius * ds, face: a.face };
      },
      // the muzzle of the weapon (model emitters of type 'muzzle' or when 'shot'; several barrels take turns)
      // (the muzzles tagged with the shot's weapon, `weapon` on the emitter: the Landship's cannon, flame and
      // autocannon, the Dreadnought's cannon and mg; all of them when none match; barrels of one weapon take turns)
      // (tx, tz: where the shot goes, tiles. Muzzles of one weapon that point different ways, the Landship's two
      // flame sponsons, one to each flank, do not take turns: the shot leaves from the one on the target's side, the
      // nearest to it. Taking turns, every other jet left from the far flank, through the hull, and with one target
      // only one side's flame ever looked right)
      muzzle(id, w, tx, tz) {
        const a = actors.get(id); if (!a || !a.K || !a.clip) return null;
        // [sync2] the pose to take the muzzle from. A shot is applied before the actors are posed for the frame it shows
        // in, so a.frame is the last frame's pose; at a fast blow (a Spitter's head thrown up, a Boar's tusks) the shot
        // left 20 to 30 px (close zoom) from where the head is drawn with it. The clip lands its blow (hit) on the shot,
        // so while the attack clip runs up to its blow, or just past it, the blow's own pose is the one shown with it.
        const hc = a.evClip, hh = hc ? a.K.hitOf[hc] : -1, dph = hh >= 0 ? ((hh - a.evPh) % 1 + 1) % 1 : 1;
        let frame = hh >= 0 && (dph < 0.3 || dph > 0.95) ? RIG.frameOf(a.K.kind, hc, hh) : a.frame;
        // (a first shot from rest, a tower's or a Quillspire's: the last pose is the idle's or the stance's, but the
        // attack clip comes in at its blow on this very shot; its blow's pose, not the idle's, 9 to 25 px off at close
        // zoom. Main weapon only: a second gun's shot does not play the attack clip.)
        if (frame === a.frame && !/^attack/.test(hc || '') && !a.K.instAtk && a.K.kind.clips.attack && a.K.hitOf.attack >= 0 && (!w || w === (info(a.kindName) || {}).weapon)) frame = RIG.frameOf(a.K.kind, 'attack', a.K.hitOf.attack);
        // [sync5] (a turret, too, as the simulation has it at the shot: it fires only once its gun bears, but the last
        // frame drawn the turret was still swinging on; the Ironclad's first shell from rest left 5 to 12 degrees off
        // the target's bearing, from where the muzzle had been a frame before. The pose shown with the shot has it.)
        const ch = shotCh(a);
        // (no muzzle emitters: the model's socket named 'muzzle', if it has one: the Dragon's mouth, a Boar's)
        if (!a.K.muzzles.length) { const S = a.K.kind.sockets && a.K.kind.sockets.muzzle; if (!S) return null; const v = bonePoint(a.K.kind, frame, S.b, S.pos, a.x, a.y, a.z, a.yaw, ch, new THREE.Vector3()); return [v.x, v.y, v.z]; }
        const all = a.K.muzzles, wn = w || a.e.shotW, K = a.K;
        let set = wn ? (K.muzW || (K.muzW = new Map())).get(wn) : null;
        if (wn && !set) { set = all.filter((m) => m.weapon === wn); if (!set.length) set = all; K.muzW.set(wn, set); }
        if (!set) set = all;
        // (pointing apart, or set far apart on the hull: not barrels of one gun)
        if (set.spread === undefined) set.spread = set.some((p) => set.some((q) => (p.dir && q.dir && p.dir[0] * q.dir[0] + p.dir[1] * q.dir[1] + p.dir[2] * q.dir[2] < 0.3)
          || (p.pos && q.pos && Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[2]) > 0.8)));
        if (set.spread && tx != null) {
          let best = null, bd = 1e9;
          for (const M of set) {
            const v = bonePoint(a.K.kind, frame, M.b, M.pos, a.x, a.y, a.z, a.yaw, ch, new THREE.Vector3()), d = Math.hypot(v.x - tx, v.z - tz);
            if (d < bd) { bd = d; best = v; }
          }
          return [best.x, best.y, best.z];
        }
        const mi = a.muzI || (a.muzI = {}), key = set === all ? '' : wn, i = mi[key] = (mi[key] || 0) + 1;
        const M = set[(i - 1) % set.length];
        const v = bonePoint(a.K.kind, frame, M.b, M.pos, a.x, a.y, a.z, a.yaw, ch, new THREE.Vector3());
        return [v.x, v.y, v.z];
      },
      // a model socket's place now (the Archer's nocked arrow, for the glow of her empowered shot), null if the kind has none
      // (atShot: in the pose the shot is shown with, as muzzle() takes it, while the attack clip is at its blow, where the
      // last frame drawn may still be the draw or already the reach for the next arrow; a hair before the blow itself, on
      // whose frame a loosed arrow is already the next one, back in the quiver)
      sock(id, name, atShot) {
        const a = actors.get(id); if (!a || !a.K || !a.clip || a.K.stand) return null;
        const S = a.K.kind.sockets && a.K.kind.sockets[name]; if (!S) return null;
        let frame = a.frame;
        if (atShot) { const hc = a.evClip, hh = hc ? a.K.hitOf[hc] : -1, dph = hh >= 0 ? ((hh - a.evPh) % 1 + 1) % 1 : 1; if (hh >= 0 && (dph < 0.3 || dph > 0.95)) frame = RIG.frameOf(a.K.kind, hc, ((hh - 0.012) % 1 + 1) % 1); }
        const v = bonePoint(a.K.kind, frame, S.b, S.pos, a.x, a.y, a.z, a.yaw, a.ch, _sockV); return [v.x, v.y, v.z];
      },
      target(x, z, tid) {
        const a = tid != null ? actors.get(tid) : null; if (!a || !a.K) return null;
        const sp = bodySpan(a);
        return { y: sp[0] + sp[1] * 0.5, mat: a.K.mat, air: a.air };
      },
      // whether a kind's real model has a clip of that name (false for a stand-in or a kind not loaded yet)
      hasClip(kind, name) { const K = kinds.get(kind); return !!(K && !K.stand && K.kind.clips[name]); },
      // whether the instance plays its attack clip now (the model's own flash shows: the effects layer drops its knot)
      ownFlash(id) { const a = actors.get(id); return !!(a && a.K && !a.K.stand && a.inAtk); },
      hasEmitters(kind) { const K = kinds.get(kind); return !!(K && !K.stand && K.emitters.length); },
      died(id, timing) { died(id, timing); },
      // the length of the death clip the instance plays (its variant, its damaged version), s; 0 when unknown
      deathDur(id) {
        const a = actors.get(id), K = a && a.K; if (!K) return 0;
        const C = K.kind.clips; let c = a.gnd && C.deathLanded ? 'deathLanded' : C.death_dmg ? 'death_dmg' : 'death'; if (!C[c]) return 0;
        c = pick(K, c, a.seed); return (C[c] || C.death).dur;
      },
      // seconds from its death until that instance's death clip touches the ground (the clip's `hit` phase, authored
      // or measured by rig.js deathTouch, times the length of the clip it really plays: the same choice as deathDur);
      // -1 when unknown (a stand-in, a death that does not fall), and the effects fall back on their own guess
      deathHit(id) {
        const a = actors.get(id), K = a && a.K; if (!K || K.stand) return -1;
        const C = K.kind.clips; let c = a.gnd && C.deathLanded ? 'deathLanded' : C.death_dmg ? 'death_dmg' : 'death'; if (!C[c]) return -1;
        c = pick(K, c, a.seed); if (!C[c]) c = 'death';
        const mc = K.kind.meta && K.kind.meta.clips, h = K.hitOf[c] > 0 ? K.hitOf[c] : mc && mc[c] && mc[c].hit > 0 ? mc[c].hit : K.hitOf.death > 0 ? K.hitOf.death : -1;
        return h > 0 && C[c] ? h * C[c].dur : -1;
      },
      // a beast seen hatching (fx.js, when its cocoon is matched to it): it unfolds from the split, `delay` s from now
      hatched(id, delay = 0) { const a = actors.get(id); if (a) a.popT = (lastNow || performance.now()) + delay * 1000; },
      color(owner) { return new THREE.Color(teamColor(owner)).getHex(THREE.SRGBColorSpace); },
    }, base);
  }

  const preload = (list) => Promise.all([...new Set(list)].map((k) => load(k, 1)));
  const stats = () => {
    const o = Object.assign({ pending: pending.size, actors: actors.size }, st);
    o.split = {}; for (const k of SPLIT) o.split[k] = acc.frames ? +(acc[k] / acc.frames).toFixed(3) : 0;
    o.byLod = st.byLod.slice();
    return o;
  };
  function dispose() {
    detach();
    for (const a of list.slice()) remove(a);
    for (const K of kinds.values()) { for (const b of K.main) b.dispose(); for (const b of K.shad) b.dispose(); if (K.ghost) for (const b of K.ghost) b.dispose(); if (K.see) for (const b of K.see) b.dispose(); }
    stage.scene.remove(root); stage.scene.remove(shadowRoot); stage.scene.remove(blobs); blobs.geometry.dispose(); if (fx) fx.dispose();
    kinds.clear(); actors.clear();
  }
  // actor(id): the actor layer's state of one entity (its clip, frame, LOD...), for tools and tests
  // The game's events that the actors keep on the entity (index.js event() passes every snapshot event here):
  // 'shot' records where the shooter's shot went (e.shotX / e.shotY map px, e.shotT ms), for INSTANCE functions
  // such as the Siege Mortar's elevation.
  function event(ev) {
    // ["die", id, kind, x, y, owner]: the actor plays its death even if its entity left the list a moment before
    // (held by VANISH_GRACE, or brought back from `recent`), or never had one (it died as it came into sight: one is
    // made from the page's last copy, G.gone, or from the event). fx's ctx.died then gives it its timing.
    if (ev[0] === 'die') { dieEvent(ev); return; }
    if (ev[0] === 'drop') {
      const pn = performance.now(); while (drops.length && pn - drops[0].t > 1000) drops.shift(); drops.push({ x: ev[1], y: ev[2], t: pn });
      // the carrier (["drop", x, y, n] is sent from its place: sim_bundle.js handle_cmd 'drop') plays its cast_drop
      let best = null, bd = 16 * 16;
      for (const o of list) { if (!o.air || !o.K || !o.K.kind.clips.cast_drop) continue; const dx = o.e.x - ev[1], dy = o.e.y - ev[2], d = dx * dx + dy * dy; if (d < bd) { bd = d; best = o; } }
      if (best) { best.e.castT = pn; best.e.castAb = 'drop'; const r = best.ev || (best.ev = {}); r.castT = pn; r.castAb = 'drop'; }
      return;
    }
    // a boss's own events (the simulation sends these, not 'cast'): the Dragon's Roar and Inferno Sweep play its
    // cast_roar / cast_inferno (e.castT, e.castAb as a 'cast' sets them on the page); ["flight", id, 1 landing | 0
    // taking off] starts 'land' / 'takeOff' (ab.flight then times it, clipOf)
    // ["morph", x, y]: a Sprig gave itself (to a building, at the building's centre, or to the Bloom, where it stood):
    // the nearest unit with a 'sink' clip within 3.5 tiles, one just gone from the list first (sync holds it)
    if (ev[0] === 'morph') {
      const pn = performance.now(); let best = null, bd = (3.5 * T) ** 2;
      for (const o of list) {
        if (o.bld || o.sinkT || !o.K || !o.K.kind.clips.sink) continue;
        const dx = o.e.x - ev[1], dy = o.e.y - ev[2], d = dx * dx + dy * dy - (o.vanT ? 1e6 : 0);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) { best.morphT = pn; if (best.vanT) best.sinkT = pn; }
      return;
    }
    // [windup] the simulation's wind-ups as they start and as they are called off (sim atk_off: a new order, the mark
    // gone at the release, a Stomp, a knock): counted here in the events' own order, so that windClip lets go of a
    // wind-up called off at once, even an aircraft's (whose moving tells nothing), and never of one begun after it
    if (ev[0] === 'wind' || ev[0] === 'unwind') {
      const a = actors.get(ev[1]); if (!a) return;
      if (ev[0] === 'wind') a.wSeq = (a.wSeq || 0) + 1; else a.uwSeq = a.wSeq || 0;
      return;
    }
    if (ev[0] === 'roar' || ev[0] === 'inferno' || ev[0] === 'flight') {
      const a = actors.get(ev[1]); if (!a) return;
      const pn = performance.now(), r = a.ev || (a.ev = {});
      if (ev[0] === 'flight') { if (!(a.trT && pn - a.trT < 300)) { a.trT = pn; a.trClip = ev[2] ? 'land' : 'takeOff'; } return; }
      a.e.castT = r.castT = pn; a.e.castAb = r.castAb = ev[0];
      return;
    }
    if (ev[0] !== 'shot') return;
    const a = actors.get(ev[1]); if (!a) return;
    a.e.shotX = ev[5]; a.e.shotY = ev[6]; a.e.shotT = performance.now(); a.e.shotW = ev[2];
    shotMark(a, ev, a.e.shotT);
    a.aimHold = true;      // (aimOf: the aim holds still in the shot's own frame)
    // (whether it was aimed at an aircraft: the drawn unit nearest the shot's end, for attackOf; null if none is near)
    let sAir = null, sd = (1.5 * T) ** 2;
    if (a.K && a.K.atkRule) for (const o of list) { if (o === a || o.bld || o.dead) continue; const dx = o.e.x - ev[5], dy = o.e.y - ev[6], d = dx * dx + dy * dy; if (d < sd) { sd = d; sAir = o.air; } }
    a.e.shotAir = sAir;
    // (and for a gun that pitches, how high its mark flies: the drawn body nearest the shot's end, if it is an aircraft,
    // so a tower's gun elevates onto an aircraft overhead; the simulation sends no target height for buildings, and
    // without this a Gatling Tower's gun stayed depressed as for a ground mark while it shot a Gyrocopter above it)
    let sH = 0;
    if (a.K && a.K.pitches) { let hd = (1.5 * T) ** 2, near = null; for (const o of list) { if (o === a || o.bld || o.dead) continue; const dx = o.e.x - ev[5], dy = o.e.y - ev[6], d = dx * dx + dy * dy; if (d < hd) { hd = d; near = o; } } if (near && near.air) sH = Math.max(0, near.y - near.g); }
    a.e.shotH = sH;
    const r = a.ev || (a.ev = {}); r.shotX = ev[5]; r.shotY = ev[6]; r.shotT = a.e.shotT; r.shotW = ev[2]; r.shotAir = sAir; r.shotH = sH;
    // a free anti-air turret's shot (as game.js marks it: aaT / aaA instead of fireT)
    const d = info(a.e.kind) || {};
    if (d.weapons && d.weapons.length) { if (ev[2] === d.weapon) a.e.mainT = r.mainT = a.e.shotT; else { (a.e.wT || (a.e.wT = {}))[ev[2]] = a.e.shotT; r.wT = a.e.wT; } }
    if (d.aa && d.aa.turret && ev[2] === d.aa.weapon && ev[2] !== d.weapon) { a.e.aaT = r.aaT = a.e.shotT; a.e.aaA = r.aaA = Math.atan2(ev[6] - ev[4], ev[5] - ev[3]); }
    // a melee kind (meta.reach): what it bit, the instance nearest where the blow landed (for its lunge)
    if (a.K && a.K.reach) {
      let best = null, bd = 48 * 48;
      for (const o of list) { if (o === a || o.air) continue; const dx = o.e.x - ev[5], dy = o.e.y - ev[6], d = dx * dx + dy * dy; if (d < bd) { bd = d; best = o; } }
      a.lungeTo = best ? best.id : null;
    }
  }
  // audit(): per game kind, the instances pushed to its batches this frame and those the GPU draws (they must be
  // equal: an instance pushed but not drawn shows its ring and bar with no figure), and its actors in view. The
  // see-through batches count too (a cloaked unit, a body fading out: see, of them, the cloaked count): a kind seen
  // only through them, a player's own cloaked Veilblades, read as having no batch at all
  function audit() {
    const out = {};
    for (const [name, K] of kinds) {
      let pushed = 0, drawn = 0, sPushed = 0, sDrawn = 0, see = 0;
      for (const b of K.main) { pushed += b.count; drawn += b.drawn; }
      if (K.see) for (const b of K.see) { pushed += b.count; drawn += b.drawn; see += b.count; }
      for (const b of K.shad) { sPushed += b.count; sDrawn += b.drawn; }
      if (!pushed && !sPushed) continue;
      let inView = 0; for (const a of actors.values()) if (a.K === K && a.inView && !a.gone) inView++;
      // (tris: main-pass triangles drawn this frame; lods: instances at each level; lodTris: one instance's at each)
      out[name] = { pushed, drawn, see, shadowPushed: sPushed, shadowDrawn: sDrawn, inView, tris: K.main.reduce((t, b) => t + b.tris * b.count, 0), shadowTris: K.shad.reduce((t, b) => t + b.tris * b.count, 0),
        lods: K.main.map((b) => b.count), lodTris: K.main.map((b) => b.tris) };
    }
    return out;
  }
  // the kinds of the actors now known that are still on their way (the game page's loading screen waits for them)
  function waiting() { const w = new Set(); for (const a of list) if (!a.K && !a.dead) w.add(a.kindName); return w; }
  return { sync, update, preload, event, hero, stats, resetSplit, dispose, socket, died, fxCtx, audit, waiting, actor: (id) => actors.get(id) || null, quality: q, kinds, root,
    warm: (x, y, z, only = null) => { warmAt = x == null ? null : [x, y, z, only]; } };   // (null: called off)
}
const WRECK_BURN = 1.5;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth01 = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
// a frustum against a box: 0 outside, 1 crossing an edge, 2 wholly inside
// The strength (0..1, 0: off) of a light or an emitter on an instance (MODELS.md, "Lights and emitters as state"):
// all of its conditions must hold (damage: [lo, hi], built: [lo, hi], upgrade: id, variant: name shown, unless: name
// shown), then it follows its curve over the clip that plays (curve: { clip: [k0, k1, ...] evenly over the phase,
// looped for a looping clip; default: [...] for other clips }) and a channel (channel: name, k = base + rate x
// value, clamped 0..1), and it fades with its bone's scale (a part scaled to nothing gives no light).
// (a wreck's lamps and the model's own smoke and steam die with it, over its burn: a Mite's or a Spider's red eyes went
// on glowing from the burnt-out hull, the Landship's lit ports from a black wreck)
export function lightStrength(E, kd, a, frame, upgrades = null) {
  const k = lightStrength0(E, kd, a, frame, upgrades);
  // (and a building's go out as it falls: its chimney smoked on from where the stack had stood)
  const kc = a.collK ? k * Math.max(0, 1 - a.collK * 2.5) : k;
  return a.burnK ? kc * (1 - a.burnK) : kc;
}
function lightStrength0(E, kd, a, frame, upgrades) {
  // a building's lights and emitters stay dark while it is under construction, unless the model gives a `built` range
  // of its own (built: [0, 1] for one that shows throughout) or ties it to damage (smoke from a hurt building site)
  if (!E.built && !E.damage && a.prog != null && a.prog < 1 && kd.meta && kd.meta.kind === 'building') return 0;
  if (!E.cond) return 1;           // (no conditions, no curve, a bone that never scales: rig.js marks it)
  if (E.damage && ((a.dmg || 0) < E.damage[0] || (a.dmg || 0) > E.damage[1])) return 0;
  const p = a.prog == null ? 1 : a.prog;
  if (E.built && (p < E.built[0] || p > E.built[1])) return 0;
  if (E.variant || E.unless) {
    // (both may be given: shown with the variant while the other is off)
    const bits = a.bits || 0, bit = (n) => { const i = kd.variants.indexOf(n); return i >= 0 && ((bits >> i) & 1) === 1; };
    if (E.variant && !bit(E.variant)) return 0;
    if (E.unless && bit(E.unless)) return 0;
  }
  if (E.upgrade) { const u = upgrades && a.e && upgrades(a.e.owner); if (!(u && u.has(E.upgrade))) return 0; }
  let k = 1;
  if (E.curve) {
    const c = E.curve[a.clip] || E.curve[a.state] || E.curve.default;
    if (c && c.length) {
      const C = kd.clips[a.clip], ph = a.evPh == null ? 0 : a.evPh, x = (C && C.loop ? ph - Math.floor(ph) : Math.min(1, Math.max(0, ph))) * (C && C.loop ? c.length : c.length - 1);
      const i0 = Math.floor(x), f = x - i0, n = c.length, v0 = c[Math.min(n - 1, i0) % n], v1 = c[C && C.loop ? (i0 + 1) % n : Math.min(n - 1, i0 + 1)];
      k *= v0 + (v1 - v0) * f;
    }
  }
  if (E.channel) { const ci = kd.channels.indexOf(E.channel); const v = ci >= 0 && a.ch ? a.ch[ci] : 0; k *= Math.min(1, Math.max(0, (E.base || 0) + (E.chRate == null ? 1 : E.chRate) * v)); }
  if (E.scaled !== false && E.b != null) { const s = RIG.boneScale(kd, frame, E.b); if (s < 0.05) return 0; if (s < 1) k *= s; }
  return k;
}

// (a: an actor, or anything with its fields: dmg, prog, bits, clip, state, evPh (the phase), ch, e.owner)
function boxIn(fr, box) {
  let inside = 2;
  for (const p of fr.planes) {
    const n = p.normal;
    // the box corner furthest along the normal, and the nearest
    const fx = n.x > 0 ? box.max.x : box.min.x, fy = n.y > 0 ? box.max.y : box.min.y, fz = n.z > 0 ? box.max.z : box.min.z;
    if (n.x * fx + n.y * fy + n.z * fz + p.constant < 0) return 0;
    const nx = n.x > 0 ? box.min.x : box.max.x, ny = n.y > 0 ? box.min.y : box.max.y, nz = n.z > 0 ? box.min.z : box.max.z;
    if (n.x * nx + n.y * ny + n.z * nz + p.constant < 0) inside = 1;
  }
  return inside;
}
// an sRGB hex as fx.js's linear [r, g, b], pulled toward a team colour (linear THREE.Color) by k
function linCol(hex, teamC, k) {
  const c = new THREE.Color(hex);
  if (teamC && k) c.lerp(teamC, k === true ? 1 : k);
  return [c.r, c.g, c.b];
}
// A bone's point in the world: the baked matrix, the bone's drivers as the shader turns them, the draw scale, then
// the instance's place and facing. (For FX: emitters, lights, muzzles.)
const _M = new THREE.Matrix4(), _ax = new THREE.Vector3(), _pv = new THREE.Vector3();
export function bonePoint(kind, frame, b, pos, x, y, z, yaw, ch, out) {
  RIG.boneMatrix(kind, frame, b, _M); out.set(pos[0], pos[1], pos[2]).applyMatrix4(kind.rest[b]).applyMatrix4(_M);
  // the bone's drivers (rig.js: two texels each after the matrix rows), as the shader applies them
  const e = kind.frames, base = RIG.boneBase(kind.layout, Math.floor(frame), b) + 12, nc = kind.layout.ch[b];
  for (let k = 0; k < nc && ch; k++) {
    const o = base + k * 8; if (e[o] < 0.5) continue;
    const ang = (ch[e[o] - 1] || 0) * e[o + 7]; if (!ang) continue;
    _pv.set(e[o + 1], e[o + 2], e[o + 3]); _ax.set(e[o + 4], e[o + 5], e[o + 6]);
    out.sub(_pv).applyAxisAngle(_ax, ang).add(_pv);
  }
  out.multiplyScalar(kind.drawScale || 1);
  const s = Math.sin(yaw), co = Math.cos(yaw), ux = out.x, uz = out.z;
  return out.set(x + ux * co + uz * s, y + out.y, z - ux * s + uz * co);
}

// the flyer's ground shadow: dark in the middle, fading out
let blobT = null;
function blobTex() {
  if (blobT) return blobT;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#bbb'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (blobT = new THREE.CanvasTexture(c));
}

// For each light of a kind, its point in the model (draw scale applied) when its bone is the same in every frame and
// no driver turns it, else null: worked out once per kind, so a building's lamps cost no matrices per frame.
function staticLights(kind) {
  if (kind._staticLights && kind._staticLightsScale === kind.drawScale) return kind._staticLights;
  const F = kind.frames, Lt = kind.layout, v = new THREE.Vector3();
  const still = (b) => {
    if (Lt.ch[b] > 0) return false;                                       // driven
    const o0 = RIG.boneBase(Lt, 0, b);
    for (let f = 1; f < kind.nf; f++) { const o = RIG.boneBase(Lt, f, b); for (let j = 0; j < 12; j++) if (Math.abs(F[o + j] - F[o0 + j]) > 1e-6) return false; }
    return true;
  };
  const memo = {};
  kind._staticLights = kind.lights.map((L) => {
    if (!(L.b in memo)) memo[L.b] = still(L.b);
    if (!memo[L.b]) return null;
    bonePoint(kind, 0, L.b, L.pos, 0, 0, 0, 0, null, v);                // (yaw 0: no turn, the model's own axes)
    return [v.x, v.y, v.z];
  });
  kind._staticLightsScale = kind.drawScale;
  return kind._staticLights;
}

// ---------------------------------------------------------------------------------------------- a preview of FX data
// Models give their lights and emitters as data (K.light, K.emit); the FX layer (view3d/fx.js) is what draws them in
// the game. This is a small stand-in for the viewer and the stress test: glow sprites for lights, and puffs for smoke
// and steam whose ages are a function of time (no particle state). Muzzle emitters ('shot') are left to FX.
export function fxPreview(scene, o = {}) {
  const puffs = o.puffs !== false;
  // (the glows flicker in the shader, from the instance's place and the time: their buffers then hold what changes only
  // when a lamp comes, goes or moves, and end() uploads only that; computed on the page, every lit lamp's colour was
  // rewritten and sent every frame)
  const mk = (max, additive) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
    if (additive) g.setAttribute('flick', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uScale: { value: 600 }, uT: { value: 0 } },
      // flick: the lamp's flicker amount and its instance's x and z; the strength (color.a) is clamped and the faint
      // dropped here, after the flicker, as the page did
      vertexShader: additive ? `attribute float size; attribute vec4 color; attribute vec3 flick; varying vec4 vC; uniform float uScale, uT;
        void main() { float k = color.a * (1.0 - flick.x * 0.25 * (1.0 + sin(uT * 23.0 + flick.y * 7.0) * sin(uT * 7.3 + flick.z)));
          if (k <= 0.01) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          vC = vec4(color.rgb, min(1.0, k)); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uScale / -mv.z; }`
        : `attribute float size; attribute vec4 color; varying vec4 vC; uniform float uScale;
        void main() { vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = size * uScale / -mv.z; }`,
      fragmentShader: `varying vec4 vC; void main() { vec2 d = gl_PointCoord * 2.0 - 1.0; float r = dot(d, d); if (r > 1.0) discard;
        float a = ${additive ? 'pow(1.0 - r, 2.0)' : 'smoothstep(1.0, 0.2, r)'}; gl_FragColor = vec4(vC.rgb * ${additive ? 'a' : '1.0'}, vC.a * a); }`,
    });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.userData.noAO = true; p.renderOrder = 10; scene.add(p);
    return { p, g, n: 0, max };
  };
  const glow = mk(4096, true), puff = mk(16384, false);
  const M = new THREE.Matrix4(), v = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Color(), c2 = new THREE.Color(), cc = new THREE.Color();
  let night = 0;
  const put = (L, x, y, z, col, a, size, fl = 0, fx = 0, fz = 0) => {
    if (L.n >= L.max) return;
    const i = L.n++, P = L.g.attributes.position.array, C = L.g.attributes.color.array;
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; C[i * 4] = col.r; C[i * 4 + 1] = col.g; C[i * 4 + 2] = col.b; C[i * 4 + 3] = a; L.g.attributes.size.array[i] = size;
    const F = L.g.attributes.flick; if (F) { F.array[i * 3] = fl; F.array[i * 3 + 1] = fx; F.array[i * 3 + 2] = fz; }
  };
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const world = bonePoint, gateUp = o.upgrades || null;
  return {
    begin(n) { night = n || 0; glow.n = puff.n = 0; },
    // one instance: its kind and frame, place and facing, the clip it plays, the time (s), its state ('idle', 'walk',
    // 'attack', 'work', 'death'), its driver channels, and seconds since its last shot (for lights that show only at a shot)
    add(kind, frame, x, y, z, yaw, clip, t, state, ch = null, sinceShot = 99, lod = 0, team = null, inst = null) {
      glow.p.material.uniforms.uT.value = t;
      const SL = kind.lights.length ? staticLights(kind) : null, sy = Math.sin(yaw), cy = Math.cos(yaw);
      for (let i = 0; i < kind.lights.length; i++) {
        const L = kind.lights[i];
        if (L.when === 'shot') { if (sinceShot > 0.06) continue; }   // (whatever clip plays: a tower without an attack clip flashes too)
        else if (L.when === 'work' && state !== 'work' && state !== 'research') continue;
        else if (L.when === 'research' && state !== 'research') continue;
        else if (L.when === 'cast' && !(inst && inst.cClip && inst.cClip.startsWith('cast'))) continue;   // (a caster's flare while the cast plays)
        else if (L.when === 'boost' && !(inst && inst.e && !inst.bld && (inst.e.fl & (1 << 28)))) continue;   // (concord6: while a boost lasts)
        const sk = inst ? lightStrength(L, kind, inst, frame, gateUp) : 1;
        if (sk <= 0.01) continue;
        // a light on a bone that never moves: its point in the model, turned and placed (no matrices)
        if (SL[i]) { const P = SL[i]; v.set(x + P[0] * cy + P[2] * sy, y + P[1], z - P[0] * sy + P[2] * cy); }
        else world(kind, frame, L.b, L.pos, x, y, z, yaw, ch, v);
        if (L.color !== L._hex) { L._hex = L.color; L._c = new THREE.Color(L.color); }
        // (the flicker, 1 - flicker x 0.25 x (1 + sin(23 t + 7 x) sin(7.3 t + z)), is the shader's: it can only lower k,
        // so a lamp too faint before it is left out here and the shader drops one the flicker takes under 0.01)
        const k = L.day + (L.night - L.day) * night;
        // team: true (the owner's colour) or a mix amount 0..1
        const col = L.team && team ? cc.copy(L._c).lerp(team, L.team === true ? 1 : L.team) : L._c;
        if (k * sk > 0.01) put(glow, v.x, v.y, v.z, col, k * sk, L.size, L.flicker || 0, x, z);
      }
      // (puffs only for instances drawn at LOD 0 or 1: further out they are a few pixels)
      if (!puffs || lod > 1) return;
      for (const E of kind.emitters) {
        if (E.when === 'shot' || !E.rate || (E.night && night < 0.5)) continue;   // ('night' ones only after dusk, as feedEmitters)
        const bst = !!(inst && inst.e && !inst.bld && (inst.e.fl & (1 << 28)));   // (concord6: a boost, as feedEmitters)
        if (E.when === 'boost' && !bst) continue;
        const rate = typeof E.rate === 'number' ? E.rate : bst && E.rate.boost != null ? E.rate.boost : E.rate[state] != null ? E.rate[state] : E.rate.idle || 0;
        if (!rate || (inst && lightStrength(E, kind, inst, frame, gateUp) <= 0)) continue;   // (gated as in the game)
        world(kind, frame, E.b, E.pos, x, y, z, yaw, ch, v);
        d.set(E.dir[0], E.dir[1], E.dir[2]).normalize();
        const s = Math.sin(yaw), co = Math.cos(yaw), dx = d.x * co + d.z * s, dz = -d.x * s + d.z * co;
        const life = E.life || 1.5, n = Math.min(24, Math.ceil(rate * life)), seed = Math.floor(x * 13 + z * 7);
        c.set(E.color || 0x777777); c2.set(E.color2 || E.color || 0x999999);
        if (E.team && team) { const m = E.team === true ? 1 : E.team; c.lerp(team, m); c2.lerp(team, m); }
        for (let i = 0; i < n; i++) {
          const age = ((t * rate + i + hash(seed + i)) / rate) % life, k = age / life, sp = (E.speed || 0.4) * age;
          const jx = (hash(i * 3 + seed) - 0.5) * (E.spread || 0.1) * age * 4, jz = (hash(i * 5 + seed) - 0.5) * (E.spread || 0.1) * age * 4;
          const sz = E.size ? E.size[0] + (E.size[1] - E.size[0]) * Math.sqrt(k) : 0.3;
          put(puff, v.x + dx * sp + jx, v.y + d.y * sp + (E.rise || 0) * age * age, v.z + dz * sp + jz, cc.copy(c).lerp(c2, k), (E.alpha || 0.5) * (1 - k) * Math.min(1, k * 8), sz);
        }
      }
    },
    // (only the sprites laid this frame go up: the whole buffers, 4096 glows and 16384 puffs, were 640 kB sent to the
    // GPU every frame even with no puffs at all, two thirds of all the game's buffer uploads: dev/hitch3d.js)
    // (and of those, only what changed: sendChanged)
    end() { for (const L of [glow, puff]) { if (L.n) for (const a of Object.values(L.g.attributes)) sendChanged(a, L.n * a.itemSize); L.g.setDrawRange(0, L.n); L.p.visible = L.n > 0; } },
    // px per world unit at distance 1 (the stage's height over 2 tan(fov / 2)), so sprite sizes are in tiles
    setScale(px) { glow.p.material.uniforms.uScale.value = px; puff.p.material.uniforms.uScale.value = px; },
    dispose() { for (const L of [glow, puff]) { scene.remove(L.p); L.g.dispose(); L.p.material.dispose(); } },
  };
}
