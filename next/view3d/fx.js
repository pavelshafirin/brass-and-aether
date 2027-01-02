// Brass & Aether 3D: everything that is neither ground, unit nor building. Shots, shells and their trails, impacts,
// explosions, fire, smoke, steam, spells, deaths and wrecks, ground marks, chimney smoke and the like. The API is
// in view3d/FX.md; the three GPU layers it is made of are in fx/gpu.js and its textures in fx/atlas.js.
//
// How it is driven: the client hands it the simulation's events as they arrive (event(), the same arrays
// game.js's handleEvent reads) and its entity list every frame (sync(), for burning buildings, status marks and
// the like); models declare their own smoke and lights as emitters. Everything is timed by the game clock passed to
// update(), so effects pause with the game and a frame can be drawn at any time (the gallery's films do).
//
// Conventions: world units are tiles, x east, z south (the map's y), y up; events come in map pixels (T = 32 per
// tile). An effect is spawned whole when it starts: a shell's flight, its smoke trail and its blast are written
// at once, the later parts with birth times in the future, so nothing has to be remembered or timed on the CPU.
// Colours are linear RGB; a glowing particle's colour is its brightness too (values over 1 feed the bloom).
import * as THREE from 'three';
import { makeCocoons } from './fx/cocoon.js';
import { makeBriars } from './fx/briar.js';
import { makeRoots } from './fx/roots.js';
import { makeSwooshes } from './fx/swoosh.js';
import { paintParticles, paintDecals, paintAtlasesSliced, TILE, DTILE } from './fx/atlas.js';
import { makeShared, makeParticles, makeDecals, makeDebris, overdrawMaterial, lin } from './fx/gpu.js';
import { drawScale } from './drawscale.js';
import { intact } from './health.js';
export { TILE, DTILE };

const PX = 32, TAU = Math.PI * 2;
const rnd = Math.random, rr = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ---- quality tiers: how many of each thing may live at once, how many are spawned (mult), soft particles
export const TIERS = {
  high: { mult: 1, cap: 24576, frame: 2048, decals: 4096, tracks: 6144, debris: 2048, soft: 1 },
  medium: { mult: 0.7, cap: 16384, frame: 1536, decals: 3072, tracks: 4096, debris: 1024, soft: 1 },
  low: { mult: 0.42, cap: 8192, frame: 1024, decals: 1536, tracks: 2048, debris: 512, soft: 0 },
};

// ---- presets: the look of each kind of particle (colours in sRGB hex, turned linear here; glow: brightness)
// life [s], size [start, end] (tiles), g: upward acceleration (negative falls; smoke rises), drag (1/s: how fast it
// loses its speed and joins the wind), wind (how much the wind carries it), add (0 lit, 1 glowing), fin / fout
// (fade in by / fade out from, fractions of life), flags (1 stays above ground, 2 flickers, 4 soft at the ground)
function P_(o) {
  const c0 = o.c0 !== undefined ? lin(o.c0, o.glow || 1) : [1, 1, 1], c1 = o.c1 !== undefined ? lin(o.c1, o.glow1 !== undefined ? o.glow1 : o.glow || 1) : c0;
  return Object.assign({ mode: 0, life: [1, 1], size: [0.3, 0.3], fin: 0, fout: 0.6 }, o, { c0, c1 });
}
// [fig12] the Archer's loosed arrow: for its first ARROW_HANDOFF seconds a shaft the size of the one she held (the
// arrow sprite at ARROW_REAL of its game width), fading in the game-camera arrow over it meanwhile
const ARROW_HANDOFF = 0.1, ARROW_REAL = 0.22;
// [fig13] How far the Archer's loosed arrow is enlarged depends on how near the camera is (the owner: up close it was
// as long as her arm and several times thicker than the one on her string, and pale where hers is dark). At the
// game's own zoom and further out (a tile about 41 pixels of a screen 1080 high round the Archer; the close zoom 110) it is the game-camera
// arrow, pale and as large as it always was, so it shows on dark grass, Bloom and snow alike (her own dark arrow at its
// true size, a pixel across there, was lost on every ground; the coordinator, 31 Dec). From ARROW_NEAR[0] pixels a
// tile it blends, size and colour together, toward her own arrow, which it is from ARROW_NEAR[1] on (the close zoom).
const ARROW_NEAR = [50, 100];
// The empowered shot's glow (the owner: "glowing arrow instead of orb") does not follow the shaft: it is its full
// size at the game's zoom and further out, where it must be told from a plain arrow at a glance, and from GLOW_PPT
// pixels a tile in it keeps about the size on screen it had there, so up close it does not swell into a ball.
const GLOW_PPT = 44;
// (her arrow's own colour: the dark shaft of court_war.js's warArrow, its black fletching and horn head)
const ARROW_DARK = lin(0x3a3026, 1);
const mixLin = (a, b, f) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * f);
const PR = {
  smoke: P_({ tile: TILE.SMOKE, tiles: 8, life: [2.6, 4.6], size: [0.45, 1.8], sj: 0.7, g: 0.3, drag: 1.3, wind: 1, c0: 0x4a443e, c1: 0x7a746c, a: 0.7, fin: 0.05, fout: 0.4, spin: 0.6, flags: 4 }),
  smokeLight: P_({ tile: TILE.SMOKE, tiles: 8, life: [1.6, 3], size: [0.25, 1.1], sj: 0.4, g: 0.18, drag: 2.2, wind: 1, c0: 0xb6b0a6, c1: 0xcfcac2, a: 0.7, fin: 0.05, fout: 0.35, spin: 0.4, flags: 4 }),
  hurtSmoke: P_({ tile: TILE.SMOKE, tiles: 8, life: [2.5, 4], size: [0.18, 0.95], sj: 0.6, g: 0.35, drag: 1.4, wind: 1.1, c0: 0x45403b, c1: 0x777069, a: 0.55, fin: 0.1, fout: 0.35, spin: 0.3, flags: 4 }),
  chimney: P_({ tile: TILE.SMOKE, tiles: 8, life: [3, 5], size: [0.15, 1.0], sj: 0.4, g: 0.25, drag: 1.2, wind: 1.2, c0: 0x6a6660, c1: 0x9a968e, a: 0.55, fin: 0.08, fout: 0.35, spin: 0.3, flags: 4 }),
  steam: P_({ tile: TILE.SMOKE, tiles: 8, life: [0.9, 1.7], size: [0.15, 0.9], sj: 0.4, g: 0.7, drag: 2.4, wind: 0.9, c0: 0xeef2f2, c1: 0xffffff, a: 0.6, fin: 0.04, fout: 0.25, spin: 0.5, flags: 4 }),
  dust: P_({ tile: TILE.DUST, tiles: 2, life: [1.3, 2.6], size: [0.35, 1.5], sj: 0.5, g: 0.06, drag: 3.2, wind: 0.6, c0: 0x8e7d62, c1: 0xa89a80, a: 0.7, fin: 0.04, fout: 0.4, spin: 0.3, flags: 4 }),
  trail: P_({ tile: TILE.SMOKE, tiles: 8, life: [0.9, 1.6], size: [0.1, 0.55], sj: 0.4, g: 0.15, drag: 2.5, wind: 1, c0: 0xc8c3ba, c1: 0xd8d4cc, a: 0.75, fin: 0.02, fout: 0.3, spin: 0.6, flags: 4 }),
  haze: P_({ tile: TILE.HAZE, life: [3, 5], size: [2, 3], sj: 0.4, g: 0, drag: 2, wind: 0.5, c0: 0x3c4048, a: 0.6, fin: 0.2, fout: 0.6, spin: 0.15 }),
  fire: P_({ tile: TILE.FIREBALL, tiles: 2, life: [0.35, 0.6], size: [0.45, 1.25], sj: 0.4, g: 1.4, drag: 3.2, wind: 0.3, c0: 0xffa850, glow: 2.4, c1: 0xb83a0c, glow1: 0.8, add: 2, fout: 0.3, spin: 1.5, flags: 2 }),
  flame: P_({ tile: TILE.FLAME, tiles: 2, mode: 3, life: [0.35, 0.6], size: [0.22, 0.3], sj: 0.3, g: 0.6, drag: 2, wind: 0.2, c0: 0xffc070, glow: 3.2, c1: 0xf05a14, glow1: 1.6, add: 2, fin: 0.1, fout: 0.5, streak: 1.7, flags: 2 | 8 }),
  jet: P_({ tile: TILE.FIREBALL, tiles: 2, mode: 1, life: [0.2, 0.3], size: [0.07, 0.3], sj: 0.3, g: 0.4, drag: 2.2, c0: 0xfff0c0, glow: 4, c1: 0xff9030, glow1: 2.2, add: 2, fout: 0.4, streak: 0.05, flags: 2 }),
  soot: P_({ tile: TILE.SMOKE, tiles: 8, life: [1.2, 2], size: [0.3, 1.2], sj: 0.5, g: 0.5, drag: 1.6, wind: 1, c0: 0x1e1a17, c1: 0x4a4540, a: 0.75, fin: 0.08, fout: 0.35, spin: 0.7, flags: 4 }),
  shimmer: P_({ tile: TILE.WISP, life: [0.6, 0.9], size: [0.5, 0.9], g: 0.2, drag: 2, wind: 0.5, c0: 0xfff2e0, a: 0.1, fin: 0.25, fout: 0.4, spin: 1.2, wob: 0.08, wobF: 9, flags: 4 }),
  stream: P_({ tile: TILE.FIREBALL, tiles: 2, life: [0.42, 0.6], size: [0.14, 0.85], sj: 0.4, g: 1.2, drag: 2.2, wind: 0.2, c0: 0xffb060, glow: 2.4, c1: 0xc84010, glow1: 0.8, add: 2, fout: 0.45, spin: 2, flags: 2 }),
  flash: P_({ tile: TILE.FLASH, life: [0.07, 0.1], size: [1, 1.15], c0: 0xffb868, glow: 3.5, add: 1, fout: 0.15 }),
  glow: P_({ tile: TILE.GLOW, life: [0.3, 0.3], size: [1, 1.1], c0: 0xffa860, glow: 2, add: 1, fout: 0.15 }),
  pool: P_({ tile: TILE.GLOW, mode: 2, life: [0.3, 0.3], size: [1, 1.05], c0: 0xff8a40, glow: 0.9, add: 1, fout: 0.1 }),
  spark: P_({ tile: TILE.SPARK, mode: 1, life: [0.25, 0.6], size: [0.03, 0.022], g: -9, drag: 0.7, c0: 0xffd890, glow: 9, c1: 0xff6a20, glow1: 4, add: 1, streak: 0.04, fout: 0.5, flags: 1 }),
  ember: P_({ tile: TILE.EMBER, life: [1, 2.4], size: [0.07, 0.04], g: 0.8, drag: 1.6, wind: 1, c0: 0xffa040, glow: 6, c1: 0xc03008, glow1: 2, add: 1, wob: 0.12, wobF: 3, fout: 0.5, flags: 2 }),
  mark: P_({ tile: TILE.VINES, mode: 2, life: [1, 1], size: [1, 1], c0: 0x5a7a34, a: 1, fin: 0.1, fout: 0.75 }),
  shock: P_({ tile: TILE.RING, mode: 2, life: [0.32, 0.4], size: [0.4, 3.5], c0: 0xd6c8a8, a: 0.55, fout: 0.2 }),
  ringGlow: P_({ tile: TILE.SOFTRING, mode: 2, life: [0.5, 0.5], size: [0.5, 3], c0: 0xffd8a0, glow: 2, add: 1, fout: 0.3 }),
  clod: P_({ tile: TILE.CLOD, life: [0.6, 1.1], size: [0.09, 0.08], sj: 0.7, g: -12, drag: 0.4, c0: 0x4a3a2a, spin: 8, fout: 0.85, flags: 1 }),
  chip: P_({ tile: TILE.SHARD, life: [0.5, 0.9], size: [0.07, 0.06], sj: 0.6, g: -12, drag: 0.4, c0: 0x8a8478, spin: 12, fout: 0.8, flags: 1 }),
  splinter: P_({ tile: TILE.SPLINTER, life: [0.6, 1.1], size: [0.16, 0.14], sj: 0.6, g: -11, drag: 0.6, c0: 0x9a7a52, spin: 10, fout: 0.8, flags: 1 }),
  leaf: P_({ tile: TILE.LEAF, tiles: 2, life: [1.6, 3], size: [0.12, 0.11], sj: 0.5, g: -1.4, drag: 2.6, wind: 1, c0: 0x6aa040, c1: 0x4a7a2c, spin: 4, wob: 0.15, wobF: 4, fout: 0.7, flags: 1 }),
  deadLeaf: P_({ tile: TILE.LEAF, tiles: 2, life: [2, 3.4], size: [0.12, 0.1], sj: 0.5, g: -1.2, drag: 2.8, wind: 1, c0: 0x9a7a3a, c1: 0x6a5028, spin: 4, wob: 0.18, wobF: 3, fout: 0.7, flags: 1 }),
  mote: P_({ tile: TILE.MOTE, life: [0.8, 1.6], size: [0.13, 0.05], g: 0.5, drag: 1.6, wind: 0.3, c0: 0xc0ffc0, glow: 4, add: 1, wob: 0.1, wobF: 5, fout: 0.5, flags: 2 }),
  firefly: P_({ tile: TILE.MOTE, life: [3, 5], size: [0.09, 0.09], g: 0.05, drag: 2, wind: 0.2, c0: 0xd8ff90, glow: 5, add: 1, wob: 0.45, wobF: 1.3, fin: 0.2, fout: 0.7, flags: 2 }),
  glint: P_({ tile: TILE.GLINT, life: [0.12, 0.2], size: [0.35, 0.2], c0: 0xffffff, glow: 6, add: 1, fout: 0.3, rot: 0.3 }),
  spray: P_({ tile: TILE.SPRAY, life: [0.5, 0.9], size: [0.25, 0.7], sj: 0.4, g: -8, drag: 1.2, c0: 0xdae6ec, a: 0.85, fout: 0.4, spin: 1 }),
  drop: P_({ tile: TILE.DROP, mode: 1, life: [0.4, 0.8], size: [0.05, 0.04], g: -10, drag: 0.5, c0: 0xd8e8f0, a: 0.9, streak: -0.12, fout: 0.7, flags: 1 }),
  tracer: P_({ tile: TILE.TRACER, mode: 1, life: [0.1, 0.1], size: [0.16, 0.16], c0: 0xffc060, glow: 9, add: 1, streak: 0.03, fout: 0.92 }),
  // a small-arms round: a thin pale streak about a tile long, on screen for four to six frames (the owner: "I cant
  // actually see any projectiles"; at 0.035 wide, glow 2.2 and 110 tiles a second it crossed in two frames and was
  // lost against the ground; the glowing tracer at 45 tiles a second had read as a shell from the game's camera; at
  // 0.045 and glow 3, filmed at game zoom, it was a hair of a line the eye had to hunt for)
  bullet: P_({ tile: TILE.TRACER, mode: 1, life: [0.05, 0.05], size: [0.055, 0.055], c0: 0xffe8c8, glow: 3.8, add: 1, streak: 0.014, fin: 0, fout: 0.7 }),
  shell: P_({ tile: TILE.SHELL, life: [1, 1], size: [0.2, 0.2], c0: 0x2a2826, fout: 1 }),
  // the Bog Spitter's venom in flight: a small lit glob, dark saturated green (a wet sheen from its glow core)
  glob: P_({ tile: TILE.SHELL, life: [1, 1], size: [0.2, 0.17], c0: 0x2e6410, a: 1, fout: 1, spin: 4 }),
  hot: P_({ tile: TILE.EMBER, life: [1, 1], size: [0.28, 0.28], c0: 0xffb060, glow: 6, add: 1, fout: 1 }),
  arrow: P_({ tile: TILE.ARROW, mode: 1, life: [1, 1], size: [0.17, 0.17], c0: 0xd8c098, streak: -0.7, fout: 0.85 }),
  thorn: P_({ tile: TILE.THORN, mode: 1, life: [1, 1], size: [0.2, 0.2], c0: 0xa8c060, streak: -0.62, fout: 0.85 }),
  rocket: P_({ tile: TILE.ROCKET, mode: 1, life: [1, 1], size: [0.12, 0.12], c0: 0x8a7a58, streak: -0.34, fout: 1 }),
  casing: P_({ tile: TILE.CASING, life: [0.7, 1], size: [0.05, 0.05], g: -14, drag: 0.6, c0: 0xe0b050, spin: 25, fout: 0.8, flags: 1 }),
  vapour: P_({ tile: TILE.BEAM, mode: 4, life: [0.9, 0.9], size: [0.07, 0.2], c0: 0xe8eef2, a: 0.42, fin: 0.04, fout: 0.15 }),
  beam: P_({ tile: TILE.BEAM, mode: 4, life: [0.2, 0.2], size: [0.1, 0.1], c0: 0xfff4d0, glow: 4, add: 1, fout: 0.2 }),
  rain: P_({ tile: TILE.RAIN, mode: 1, life: [0.5, 0.7], size: [0.045, 0.045], g: -6, drag: 0, c0: 0xc0d0e8, glow: 1.1, add: 0.5, a: 0.6, streak: 0.07 }),
  petal: P_({ tile: TILE.PETAL, life: [1.6, 2.6], size: [0.08, 0.07], g: -0.6, drag: 2.5, wind: 1, c0: 0xf0e0f4, spin: 5, wob: 0.2, wobF: 3, fout: 0.7, flags: 1 }),
  feather: P_({ tile: TILE.FEATHER, life: [1.4, 2.4], size: [0.12, 0.1], g: -0.9, drag: 3, wind: 1, c0: 0x8a7a6a, spin: 4, wob: 0.15, wobF: 3, fout: 0.7, flags: 1 }),
  bark: P_({ tile: TILE.BARK, life: [0.6, 1], size: [0.22, 0.18], g: -9, drag: 0.8, c0: 0x8a6a40, spin: 9, fout: 0.75, flags: 1 }),
};
// how a print looks on each ground: the print texture is a grey dent (about 0.35) with a light rim, times col
const TRACK_LOOK = {
  // (snow: a pressed print, darker and bluer than the snow round it, its rim never brighter than the snow; at 1.75 to
  // 2.3 the prints were glowing pale-blue dashes, by night most of all)
  snow: { col: [0.8, 0.9, 1.15], a: 0.55, life: 24 }, mud: { col: lin(0x7a6450, 1.4), a: 0.7, life: 30 }, dirt: { col: lin(0x8a7458, 1.5), a: 0.45, life: 20 },
  sand: { col: lin(0xc8b088, 1.9), a: 0.4, life: 16 }, ash: { col: lin(0x6a6460, 1.6), a: 0.5, life: 20 },
};
const STORM_H = 9;        // where Call Lightning's bolts start over the ground, tiles (fading out upward: from 17, a white line crossed the whole frame)
                          // (there is no cloud: by day it read as smoke, at night as a dark disc over the units under it)
const smooth01 = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const C = {   // colours used by effects (linear)
  fireHot: lin(0xffe8b0, 8), orange: lin(0xff9a40, 2), fey: lin(0xb8ffb0, 4), feyViolet: lin(0xb8d8ff, 4), witch: lin(0xd0ffb0, 6), aether: lin(0x7fe8ff, 4),
  acid: lin(0x9cff50, 3), acidLit: lin(0x86c83a), bog: lin(0x3e7414), spore: lin(0xf0e0a0), heal: lin(0xa8ffb8, 4), storm: lin(0xc8d8ff, 10), red: lin(0xff4030, 4),
  steelSpark: lin(0xd8e8ff, 8), mark: lin(0x9ad0ff, 3), brass: lin(0xffc070, 3),
};

export function makeFx(stage, opts = {}) {
  const heightAt = opts.heightAt || (() => 0), surfaceAt = opts.surfaceAt || (() => 'earth');
  const DATA = opts.data || globalThis.GAME_DATA || { units: {}, buildings: {}, upgrades: {} };
  const scene = opts.parent || stage.scene;
  const shared = makeShared();
  // (opts.sliced: the atlases painted in steps with frames between, the battle's loading: fx.ready says when they are)
  const sliced = opts.sliced ? paintAtlasesSliced() : null;
  const atlasP = sliced ? sliced.particles : paintParticles(), atlasD = sliced ? sliced.decals : paintDecals();
  let Q = TIERS.medium, tier = 'medium';
  let P, DC, DB, DT;
  // prints and ruts have a mesh of their own (DT), so they fade with the zoom (uTrackK: the owner, "zooming out tracks
  // ... look different and strange in the zoom out, lets just make them only visible on the zoom-in case") and give way
  // on the Bloom to a faint pressed trail (the terrain's tBloom, passed in as opts.bloom: terrain.shared); a print a stride rather than one
  // per tile, so they need a budget of their own (TIERS .tracks: the oldest go first when it runs out)
  const trackU = { tBloom: (opts.bloom && opts.bloom.tBloom) || { value: null }, mapSize: (opts.bloom && opts.bloom.mapSize) || { value: new THREE.Vector2(1, 1) }, k: { value: 1 } };
  let zoomK = 1;
  const group = new THREE.Group(); group.name = 'fx'; scene.add(group);
  function build() {
    if (P) { group.remove(P.mesh, DC.mesh, DB.mesh, DT.mesh); P.dispose(); DC.dispose(); DB.dispose(); DT.dispose(); }
    P = makeParticles(shared, atlasP.tex, Q.cap, Q.frame);
    // a budget for battle smoke: in a big fight every blast, shell and death left its smoke and together they stood
    // over the middle of the fight as one grey cloud that hid it (at night a violet haze). The more smoke has been born
    // in the last few seconds, the thinner and shorter-lived each new puff is (down to 40 % and 55 %)
    const emit0 = P.emit;
    P.emit = (pr, x, y, z, vx, vy, vz, t0, sc, o) => {
      if (pr === PR.smoke || pr === PR.soot || pr === PR.hurtSmoke) {
        smokeLoad += 1;
        const k = clamp(1.25 - smokeLoad / SMOKE_BUDGET, 0.4, 1);
        if (k < 1) { o = o ? Object.assign({}, o) : {}; o.a = (o.a !== undefined ? o.a : pr.a) * k; o.life = (o.life !== undefined ? o.life : rr(pr.life[0], pr.life[1])) * (0.55 + 0.45 * k); }
      }
      return emit0(pr, x, y, z, vx, vy, vz, t0, sc, o);
    };
    DC = makeDecals(shared, atlasD.tex, Q.decals, heightAt);
    DT = makeDecals(shared, atlasD.tex, Q.tracks, heightAt, trackU);
    DB = makeDebris(shared, Q.debris);
    group.add(DT.mesh, DC.mesh, DB.mesh, P.mesh);
    shared.uSoft.value = Q.soft;
  }
  let smokeLoad = 0;          // smoke puffs born lately (decays by half every 1.5 s of game time)
  const SMOKE_BUDGET = 400;
  build();
  const CC = makeCocoons(); group.add(CC.mesh);
  const BR = makeBriars(); group.add(BR.mesh);
  const RT = makeRoots(); group.add(RT.mesh);
  const SW = makeSwooshes(shared); group.add(SW.mesh);
  const rootBursts = [];      // Grasping Roots casts: { x, z, r, gy, t0, seed } (fx/roots.js burst)
  let now = 0, shakeA = 0, shakeT = 0, extTrack = -1e9;
  const shakeV = new THREE.Vector3();
  const H = (x, z) => heightAt(x, z);
  const n = (k) => Math.max(1, Math.round(k * Q.mult)), n0 = (k) => { const v = k * Q.mult, f = Math.floor(v); return f + (rnd() < v - f ? 1 : 0); };
  let ctx = {};
  // ctx.ent gives where a thing is drawn ({ x, z, y, h, r, face }), not what it is: its kind, owner and whether it is a
  // building come from the entity list the client syncs each frame (without them every shooter was nameless, so
  // effects chosen by kind, the Veilblade's cut or the Landship's blast, and the shooter's drawn size, never applied)
  const known = new Map();
  const ent = (id) => {
    const o = id != null && ctx.ent ? ctx.ent(id) : null; if (!o || o.kind != null) return o;
    const k = known.get(id); return k ? Object.assign({}, o, { id, kind: k.kind, owner: k.owner, isBld: !!k.isBld }) : o;
  };
  const visible = (x, z) => !ctx.visible || ctx.visible(x, z);
  const unitData = (k) => DATA.units[k], bldData = (k) => DATA.buildings[k];
  const facOf = (kind) => { const d = unitData(kind) || bldData(kind); return d ? d.faction : 'neutral'; };
  // a random direction: in the upper half (up > 0), or a cone round the up axis (spread 0..1)
  const dir = (spread = 1) => { const a = rnd() * TAU, c = 1 - rnd() * spread, s = Math.sqrt(1 - c * c); return [Math.cos(a) * s, c, Math.sin(a) * s]; };
  const flat = () => { const a = rnd() * TAU; return [Math.cos(a), Math.sin(a)]; };
  // what an entity is made of, for its hits: metal, stone (Concord buildings), wood (Court buildings), flesh, fey
  function matOf(kind) {
    const u = unitData(kind), b = bldData(kind);
    if (u) { const tg = u.tags || []; return tg.includes('mech') ? 'metal' : tg.includes('fey') ? 'fey' : 'flesh'; }
    if (b) return b.faction === 'court' ? 'wood' : b.faction === 'neutral' ? 'stone' : 'stone';
    return null;
  }
  // a unit's body: how tall, for marks over it and hits on it (the model's own figure when the caller gives one)
  function heightOf(kind) {
    const u = unitData(kind); if (!u) { const b = bldData(kind); return b ? Math.min(2.8, 0.65 * (b.size || 2)) : 0.6; }
    const tg = u.tags || [], r = u.radius || 0.35;
    return tg.includes('infantry') ? 0.72 : tg.includes('mech') ? Math.min(2.2, r * 1.9) : Math.min(2, r * 1.3 + 0.15);
  }

  // ===================================================================================================================
  // building blocks
  // ===================================================================================================================
  // a flash is seen for two or three frames, about the size of what made it; it keeps its colour (never blown to
  // white): the given colour is scaled so its brightest channel is at most 4
  function flash(x, y, z, size, col, t = now, life) {
    let c = col;
    if (c) { const mx = Math.max(c[0], c[1], c[2]); if (mx > 4) c = [c[0] * 4 / mx, c[1] * 4 / mx, c[2] * 4 / mx]; }
    P.emit(PR.flash, x, y, z, 0, 0, 0, t, size, c ? { c0: c, life } : life ? { life } : null);
  }
  // a pool of light on the ground (the "light" a flash throws on its surroundings: no real lights are used)
  // a pool of light on the ground (the stand-in for a blast's or a muzzle's light). At night the dark ground makes
  // the same pool read far stronger (real games: a fight's pools washed the whole base orange), so it is dimmer and
  // smaller the darker the hour
  function pool(x, z, size, col, life, t = now, gy) {
    if (gy === undefined) gy = H(x, z);
    const nk = shared.uNight.value, c = col || PR.pool.c0, k = 1 - 0.5 * nk;
    P.emit(PR.pool, x, gy + 0.04, z, 0, 0, 0, t, size * 0.85 * (1 - 0.25 * nk), { c0: [c[0] * k, c[1] * k, c[2] * k], life, gy });
  }
  function sparks(x, y, z, k, t = now, col, speed = 1, up = 0.6) {
    const gy = H(x, z);
    for (let i = 0, m = n0(k); i < m; i++) { const d = dir(up), s = rr(2.5, 7) * speed; P.emit(PR.spark, x, y, z, d[0] * s, d[1] * s, d[2] * s, t + rnd() * 0.03, 1, col ? { c0: col, c1: col, gy } : { gy }); }
  }
  function smokePuffs(pr, x, y, z, k, spread, t = now, sc = 1, vy = 0.3, o = null) {
    const gy = H(x, z);
    for (let i = 0, m = n0(k); i < m; i++) { const [fx, fz] = flat(), r = rnd() * spread; P.emit(pr, x + fx * r, y + rnd() * spread * 0.5, z + fz * r, fx * r * 0.6, vy * rr(0.5, 1.5), fz * r * 0.6, t + rnd() * 0.08, sc, o ? Object.assign({ gy }, o) : { gy }); }
  }
  function debris(x, y, z, k, kind, t = now, speed = 1, col, life = 3) {
    const gy = H(x, z);
    for (let i = 0, m = n0(k); i < m; i++) {
      const d = dir(0.8), s = rr(2, 5.5) * speed;
      let sc, c, o;
      if (kind === 'metal') { const p = rnd() < 0.5; sc = p ? [rr(0.1, 0.2), 0.02, rr(0.08, 0.16)] : [0.04, rr(0.06, 0.1), 0.04]; c = col && rnd() < 0.4 ? col : lin(pick([0x4d5158, 0x3a3c40, 0x8a6a2c, 0x6a5040])); o = { metal: 0.7, rough: 0.45, bounce: 0.35, hot: rnd() < 0.4 ? 1 : 0 }; }
      // the ground's own: pebbles and torn turf (or clods of snow), in the surface's clod colour and greys
      else if (kind === 'turf') { const tf = rnd() < 0.5; sc = tf ? [rr(0.08, 0.14), rr(0.03, 0.05), rr(0.07, 0.12)] : [rr(0.05, 0.1), rr(0.04, 0.07), rr(0.05, 0.09)]; c = tf && col ? col : lin(pick([0x8f897a, 0x6e6a60, 0x7a7468, 0x5a5048])); o = { bounce: 0.2 }; }
      else if (kind === 'stone') { sc = [rr(0.07, 0.15), rr(0.05, 0.09), rr(0.06, 0.12)]; c = lin(pick([0x7a5444, 0x7a756a, 0x5e4a40, 0x6a665e])); o = { bounce: 0.2 }; }
      else if (kind === 'wood') { sc = [0.04, rr(0.16, 0.32), 0.04]; c = lin(pick([0x7b5433, 0x5c4733, 0x8a6a44])); o = { bounce: 0.3 }; }
      else if (kind === 'bough') { sc = [0.06, rr(0.3, 0.55), 0.06]; c = lin(pick([0x5c4733, 0x3a2c20])); o = { bounce: 0.15 }; }
      else { sc = [rr(0.05, 0.1), rr(0.04, 0.07), rr(0.05, 0.09)]; c = lin(pick([0x4a3a2a, 0x5a4632, 0x3a2e22])); o = { bounce: 0.15 }; }
      DB.add(x, y, z, d[0] * s, d[1] * s * 1.2, d[2] * s, t + rnd() * 0.03, life * rr(0.8, 1.2), sc, rr(4, 14), c, gy, o);
    }
  }
  // dust and earth thrown by something hitting the ground, coloured by the ground
  // (snow's spray and clods brighter than white, cool, as the snow prints are: the dust tile's own shading times plain
  // white came out a warm mid grey, and over the blue-white snow that read as olive-green blotches round every blast)
  const GROUND = {
    earth: { dust: lin(0x8e7d62), clod: lin(0x4a3a2a) }, grass: { dust: lin(0x8a8060), clod: lin(0x3e3a26) }, dirt: { dust: lin(0x9a8466), clod: lin(0x5a4632) },
    sand: { dust: lin(0xd0bc90), clod: lin(0xa89468) }, snow: { dust: [1.55, 1.72, 2.0], clod: lin(0xe0e8f0, 1.3) }, ash: { dust: lin(0x6a6460), clod: lin(0x3a3634) },
    rock: { dust: lin(0x9a9488), clod: lin(0x6a665e) }, bloom: { dust: lin(0x7a9a70), clod: lin(0x3e5a32) }, mud: { dust: lin(0x6a5a44), clod: lin(0x3a2e22) },
  };
  function groundBurst(x, z, size, t = now, s) {
    s = s || surfaceAt(x, z) || 'earth';
    const gy = H(x, z);
    if (s === 'water') {
      for (let i = 0, m = n(3 + size * 4); i < m; i++) { const [fx, fz] = flat(); P.emit(PR.spray, x + fx * size * 0.2, gy + 0.05, z + fz * size * 0.2, fx * size * 1.5, rr(2.5, 5) * Math.sqrt(size + 0.2), fz * size * 1.5, t + rnd() * 0.05, size + 0.3, { gy }); }
      for (let i = 0, m = n(6 + size * 8); i < m; i++) { const d = dir(0.5), sp = rr(2, 5); P.emit(PR.drop, x, gy + 0.05, z, d[0] * sp, d[1] * sp * 1.4, d[2] * sp, t, 1, { gy }); }
      P.emit(PR.shock, x, gy + 0.03, z, 0, 0, 0, t, 0.5 + size, { c0: lin(0xd8e4ea), a: 0.6, life: 0.8 });
      return;
    }
    // (a kick of the ground's dust that falls back within a second: long-lived it stood round every hit as a blob)
    const G = GROUND[s] || GROUND.earth;
    for (let i = 0, m = n(2 + size * 3); i < m; i++) { const [fx, fz] = flat(), sp = rr(0.4, 1.4) * size; P.emit(PR.dust, x + fx * 0.1, gy + 0.08, z + fz * 0.1, fx * sp, rr(0.8, 2) * (0.5 + size), fz * sp, t + rnd() * 0.05, 0.35 + size * 0.5, { c0: G.dust, c1: G.dust, gy, life: rr(0.6, 1.1), a: 0.6, fout: 0.3 }); }
    for (let i = 0, m = n0(3 + size * 6); i < m; i++) { const d = dir(0.6), sp = rr(2, 5) * Math.sqrt(size + 0.1); P.emit(PR.clod, x, gy + 0.05, z, d[0] * sp, d[1] * sp * 1.3, d[2] * sp, t, 0.6 + size * 0.5, { c0: G.clod, gy }); }
  }
  // a hit on something: what flies off depends on what it is made of
  function impact(x, y, z, mat, size = 0.5, t = now, from) {
    size *= SS; const gy = H(x, z);
    hitMark(x, y, z, mat, t, 0.7 + size);
    if (!mat) { groundBurst(x, z, size, t); return; }
    if (mat === 'metal') {
      sparks(x, y, z, 4 + size * 10, t, null, 0.8 + size);
      P.emit(PR.glint, x, y, z, 0, 0, 0, t, 0.5 + size, null);
      if (size > 0.3) smokePuffs(PR.smokeLight, x, y, z, 1 + size * 2, 0.1, t + 0.02, 0.5 + size * 0.5, 0.4);
    } else if (mat === 'stone') {
      for (let i = 0, m = n(2 + size * 6); i < m; i++) { const d = dir(1), sp = rr(1.5, 4.5); P.emit(PR.chip, x, y, z, d[0] * sp, d[1] * sp, d[2] * sp, t, 0.8 + size, { c0: lin(pick([0x7a5444, 0x7a756a, 0x6a665e])), gy }); }
      smokePuffs(PR.dust, x, y, z, 1 + size * 2, 0.1, t, 0.3 + size * 0.6, 0.2, { c0: lin(0xa09684), c1: lin(0xb0a898) });
      if (size > 0.3) sparks(x, y, z, 2 + size * 3, t);
    } else if (mat === 'wood') {
      for (let i = 0, m = n(2 + size * 6); i < m; i++) { const d = dir(1), sp = rr(1.5, 4); P.emit(PR.splinter, x, y, z, d[0] * sp, d[1] * sp, d[2] * sp, t, 0.8 + size, { gy }); }
      for (let i = 0, m = n0(1 + size * 3); i < m; i++) { const d = dir(1); P.emit(PR.leaf, x, y + 0.1, z, d[0], d[1] * 1.5, d[2], t, 1, { gy }); }
      smokePuffs(PR.dust, x, y, z, 1 + size, 0.1, t, 0.25 + size * 0.5, 0.2, { c0: lin(0x8a7a5a), c1: lin(0x9a8a6a) });
    } else if (mat === 'fey') {
      for (let i = 0, m = n(3 + size * 6); i < m; i++) { const d = dir(1), sp = rr(0.8, 2.2); P.emit(PR.mote, x, y, z, d[0] * sp, d[1] * sp, d[2] * sp, t, 0.8, { c0: rnd() < 0.6 ? C.fey : C.feyViolet }); }
      smokePuffs(PR.dust, x, y - 0.1, z, 1, 0.08, t, 0.3 + size * 0.4, 0.2, { c0: lin(0x8a9a78), c1: lin(0x9aa88a), a: 0.4 });
    } else {   // flesh: a puff of dust off the hide, no blood
      smokePuffs(PR.dust, x, y, z, 1 + size * 2, 0.08, t, 0.25 + size * 0.5, 0.25, { c0: lin(0x8e806a), c1: lin(0xa09480), a: 0.5 });
    }
  }
  // what makes a small-arms hit read from the game camera: a bright pin of light on hard things, a pale kick of
  // dust off the ground or a hide, held a little longer than the impact's own pieces
  function hitMark(x, y, z, mat, t, k = 1) {
    if (mat === 'metal' || mat === 'stone') P.emit(PR.glint, x, y, z, 0, 0, 0, t, 0.5 * k, { c0: lin(0xffc880, 6), life: 0.09, rot: rnd() * TAU });
    else if (mat === 'fey') P.emit(PR.glint, x, y, z, 0, 0, 0, t, 0.3 * k, { c0: lin(0xc8ffc0, 4), life: 0.08 });
    else { const gy = H(x, z), yy = mat ? y : gy + 0.08; P.emit(PR.dust, x, yy, z, (rnd() - 0.5) * 0.6, 0.9, (rnd() - 0.5) * 0.6, t, 0.32 * k, { life: 0.6, a: 0.85, gy, c0: lin(0xc8b898), c1: lin(0xd8ccb0), drag: 4 }); }
  }
  // the classic blast, in the order the eye expects, crisp and short (the Warcraft III read): a white-hot core for a
  // few frames, a fireball that rolls up and darkens into soot lit on its sun side, debris and sparks thrown on arcs,
  // a pale shock ring racing out along the ground, a low skirt of dust that settles at once, and a scorch (a crater
  // for a big one) that stays. Smoke thins within a second or two: the old blast's long brown billows hung over a
  // fight like painted blobs and hid the units under them.
  // r: the blast's radius in tiles (a rocket 0.5, a tank shell 0.6-1.1, a mortar about 1.1, a mine 1.4)
  function explosion(x, y, z, r, o = {}) {
    const t = now + (o.delay || 0), gy = H(x, z), air = y - gy > Math.max(0.6, r * 0.9);
    const surf = air ? null : (o.surf || surfaceAt(x, z) || 'earth'), water = surf === 'water', snow = surf === 'snow';
    const hot = o.col || null, G = GROUND[surf] || GROUND.earth;
    // the core: a hard white-yellow flash, a few frames, and the wider warm bloom round it
    flash(x, y + r * 0.3, z, 0.35 + r * 0.9, hot || lin(0xfff2c8, 4), t, 0.045 + r * 0.015);
    P.emit(PR.glow, x, y + r * 0.3, z, 0, 0, 0, t, 0.7 + r * 1.5, { life: 0.12 + r * 0.06, c0: hot || lin(0xffa050, 1.3) });
    if (!air) pool(x, z, 1 + r * 1.6, null, 0.14 + r * 0.08, t, gy);
    // the fireball: billows of differing size pushed up and out, burning from yellow to deep red in a third of a
    // second; each one leaves its soot where it burnt out, so the fire turns into smoke rather than being replaced by
    // a cloud. (o.long: a boss's hull going up burns a little longer)
    const fl = o.long ? [0.45, 0.8] : air ? [0.3, 0.48] : [0.24, 0.4], nF = n(air ? 4 + r * 4 : 4 + r * 4);
    for (let i = 0; i < nF; i++) {
      const d = dir(air ? 2 : 0.85), sp = rr(0.9, 2.2) * (0.6 + r * 0.8), off = r * rr(0.05, 0.3), lf = rr(fl[0], fl[1]) * (1 + r * 0.15);
      const sz = (0.45 + r * 0.8) * rr(0.65, 1.2), up = air ? d[1] * sp : (Math.abs(d[1]) + 0.35) * sp;
      const fx0 = x + d[0] * off, fy0 = y + Math.abs(d[1]) * off + r * 0.15, fz0 = z + d[2] * off;
      P.emit(PR.fire, fx0, fy0, fz0, d[0] * sp * 0.8, up, d[2] * sp * 0.8, t + rnd() * 0.04, sz, hot ? { c0: hot, life: lf } : { life: lf });
      // where it burns out (drag 3.2, a little lift): its soot, lit from below by the fire for its first moments
      const k = (1 - Math.exp(-3.2 * lf)) / 3.2, sx = fx0 + d[0] * sp * 0.8 * k, sy = fy0 + up * k + 0.3 * lf, sz2 = fz0 + d[2] * sp * 0.8 * k;
      P.emit(PR.soot, sx, sy, sz2, d[0] * 0.3, rr(0.5, 1.1) * (0.6 + r * 0.4), d[2] * 0.3, t + lf * 0.6, sz * rr(0.8, 1.05),
        { gy, flags: 20, life: rr(0.9, 1.4) * (0.8 + r * 0.25), a: 0.8, s0: sz * 0.8, s1: sz * 1.3, fout: 0.25 });
    }
    // tongues of fire thrown out of the ball (stretched along their flight)
    for (let i = 0, m = n(3 + r * 4); i < m; i++) {
      const d = dir(air ? 2 : 0.75), sp = rr(4, 8) * (0.5 + r * 0.6);
      P.emit(PR.jet, x, y + r * 0.1, z, d[0] * sp, d[1] * sp, d[2] * sp, t + rnd() * 0.03, (0.8 + r * 1.2) * rr(0.7, 1.2), { gy, life: rr(0.12, 0.2), drag: 5 });
    }
    // sparks and hot fragments thrown high on arcs, falling back
    sparks(x, y + r * 0.2, z, 6 + r * 12, t + 0.01, null, 1.1 + r * 0.6, 0.85);
    if (!air && !water) {
      if (o.mat !== 'none') debris(x, gy + 0.1, z, 3 + r * 5, o.mat || (surf === 'rock' ? 'stone' : 'earth'), t + 0.01, 0.8 + r * 0.45, null, 2.5 + r);
      groundBurst(x, z, r, t + 0.01, surf);
      // the shock: a thin bright ring racing out over the ground (reads from above at any hour), and a slower, wider,
      // fainter one behind it
      const sc = snow ? lin(0xf4f8ff, 1.3) : lin(0xf0e6cc, 1.15);
      P.emit(PR.shock, x, gy + 0.05, z, 0, 0, 0, t + 0.01, 1, { s0: 0.3 + r * 0.4, s1: 1.4 + r * 3.2, a: 0.65, life: 0.26 + r * 0.06, c0: sc });
      if (r >= 0.5) P.emit(PR.shock, x, gy + 0.04, z, 0, 0, 0, t + 0.06, 1, { s0: 0.6 + r * 0.5, s1: 2 + r * 4.2, a: 0.25, life: 0.5 + r * 0.1, c0: sc });
      // a skirt of fine dust (snow on snow, smaller and fainter: bright snow puffs read as cotton) blown out low and
      // fast, settling within a second: no cloud
      const dc = snow ? G.dust : paleDust(G.dust);
      for (let i = 0, m = n(7 + r * 6); i < m; i++) {
        const a = i / m * TAU + rnd() * 0.4, sp = rr(3.5, 6) * (0.5 + r * 0.8);
        P.emit(PR.dust, x + Math.cos(a) * r * 0.25, gy + 0.08, z + Math.sin(a) * r * 0.25, Math.cos(a) * sp, rr(0.1, 0.4), Math.sin(a) * sp, t + 0.02 + rnd() * 0.04, (0.3 + r * 0.35) * rr(0.8, 1.2) * (snow ? 0.75 : 1),
          { c0: dc, c1: dc, gy, drag: 6, a: snow ? 0.45 : 0.6, life: rr(0.55, 0.9), fout: 0.3 });
      }
      // the mark that stays: a scorch (a melt with a slush rim on snow), and a crater under a big one
      if (r >= 0.25) groundMark(pick([DTILE.SCORCH, DTILE.SCORCH2, DTILE.SCORCH3]), x, z, 0.6 + r * 1.4, t, 24 + r * 12, { glow: r > 0.5 ? 0.35 : 0.2, glowT: 0.4 + r * 0.4, fout: 10, alpha: 0.85 });
      if (r >= 0.8 && o.crater !== false) groundMark(DTILE.CRATER, x, z, r * 0.95, t, 40, { alpha: 0.75, fout: 12 });
    } else if (water) groundBurst(x, z, r * 1.5, t, 'water');
    // a little grey smoke after a big one, thin and rising off the field
    for (let i = 0, m = r >= 0.7 ? n(1 + r * 1.5) : 0; i < m; i++) {
      const [fx, fz] = flat(), rad = rnd() * r * 0.4;
      P.emit(PR.smoke, x + fx * rad, y + r * rr(0.4, 0.8), z + fz * rad, fx * r * 0.4, rr(0.8, 1.4), fz * r * 0.4, t + rr(0.25, 0.4), 0.45 + r * 0.5, { gy, flags: 20, a: 0.4, life: rr(1.3, 1.9), g: 0.6 });
    }
    if (o.shake !== false && r >= 0.9) shake(x, y, z, Math.min(0.12, r * 0.045), t);
  }
  // (t: when it starts, so a shell's blast shakes when it lands, not when it is fired)
  function shake(x, y, z, amount, t = now) {
    const cam = shared.cam; let k = 1;
    if (cam) { const d = cam.position.distanceTo(new THREE.Vector3(x, y, z)); k = clamp(1.6 - d / 40); }
    const cur = now < shakeT ? 0 : shakeA * Math.exp(-(now - shakeT) * 7);
    if (amount * k > cur * Math.exp(-(t - now) * 7)) { shakeA = amount * k; shakeT = t; }
  }
  // [fig13] screen pixels a tile covers at p from the camera, on a screen 1080 pixels high (null without a perspective
  // camera: the shot's things then keep their game-camera size)
  function pxPerTile(p) {
    const cam = shared.cam; if (!cam || !cam.isPerspectiveCamera) return null;
    const d = Math.hypot(cam.position.x - p[0], cam.position.y - p[1], cam.position.z - p[2]);
    return d > 1e-3 ? 1080 / (2 * Math.tan(cam.fov * Math.PI / 360) * d) : null;
  }
  // a line of puffs along a path p(t) from t = 0 to T, every `every` seconds, each born when the shot passes
  function trailAlong(pr, path, T, every, t0, sc, o) {
    const m = Math.max(2, Math.round(T / every * Math.max(0.5, Q.mult)));
    for (let i = 0; i < m; i++) { const ti = (i + rnd() * 0.5) / m * T, p = path(ti); P.emit(pr, p[0], p[1], p[2], (rnd() - 0.5) * 0.15, rnd() * 0.15, (rnd() - 0.5) * 0.15, t0 + ti, sc, o); }
  }
  // the velocity and gravity of a lobbed shot from a to b taking T seconds and rising about `apex` over the straight line
  function lob(a, b, T, apex) {
    const g = -8 * apex / (T * T);
    return { v: [(b[0] - a[0]) / T, (b[1] - a[1] - 0.5 * g * T * T) / T, (b[2] - a[2]) / T], g,
      at: (t) => [a[0] + (b[0] - a[0]) * t / T, a[1] + ((b[1] - a[1] - 0.5 * g * T * T) / T) * t + 0.5 * g * t * t, a[2] + (b[2] - a[2]) * t / T] };
  }

  // ===================================================================================================================
  // shots, weapon by weapon (data.json's weapon names)
  // ===================================================================================================================
  // where a shot leaves: the model's muzzle (ctx.muzzle), else a point out along the aim at the body's height
  let muzReal = false;     // whether the last muzzleOf came from the model
  function muzzleOf(sh, w, x1, z1, x2, z2) {
    muzReal = false;
    if (ctx.muzzle && sh) { const m = ctx.muzzle(sh.id != null ? sh.id : sh, w, x2, z2); if (m) { muzReal = true; return m; } }
    // riders on a beast's back (hidden, so not drawn: no ent) shoot from its howdah, not from inside its body
    if (!sh || sh.hidden) { const b = carrier(x1, z1); if (b) return [x1 + (x2 - x1) * 0.02, (b.y !== undefined ? b.y : H(b.x, b.z)) + (b.h || heightOf(b.kind)) * 0.92, z1 + (z2 - z1) * 0.02]; }
    const ang = Math.atan2(z2 - z1, x2 - x1), r = sh ? (sh.r || 0.35) : 0.3;
    const base = sh && sh.y !== undefined ? sh.y : H(x1, z1);
    const h = sh ? (sh.isBld ? (sh.h || 1.2) * 0.85 : (sh.h || heightOf(sh.kind)) * 0.6) : 0.5;
    return [x1 + Math.cos(ang) * r * 0.9, base + h, z1 + Math.sin(ang) * r * 0.9];
  }
  // the drawn unit carrying riders that stands at (x, z) (the Behemoth): riders' shots leave from its back
  function carrier(x, z) {
    for (const e0 of lastSync) {
      if (e0.isBld || e0.isRes || Math.abs(e0.x / PX - x) > 0.8 || Math.abs(e0.y / PX - z) > 0.8) continue;
      const d0 = DATA.units[e0.kind]; if (!d0 || !(d0.transport || d0.cargo || d0.riders || e0.kind === 'behemoth')) continue;
      const w = ent(e0.id); if (w) return Object.assign({ kind: e0.kind }, w);
    }
    return null;
  }
  // where it lands: the target's body (ctx.target: { y, mat, air }), else the ground
  function targetOf(x2, z2, tid) {
    const tg = ctx.target ? ctx.target(x2, z2, tid) : null;
    if (tg) return tg;
    return { y: H(x2, z2) + 0.3, mat: null, ground: true };
  }
  const FLAK = new Set(['dreadnought', 'landship', 'colossus', 'gunwagon']);
  const MUZ = {   // muzzle flash: size, light radius, colour
    rifle: [0.17, 0.6, 0xffc070], gatling: [0.2, 0.8, 0xffc878], mg: [0.18, 0.8, 0xffc878], autocannon: [0.36, 1.2, 0xffb860],
    cannon: [1.1, 3, 0xffb050], mortar: [0.9, 2.4, 0xffb050], rocket: [0.45, 1.6, 0xffb060], grenade: [0.4, 1.2, 0xffb060],
    sniper: [0.22, 0.8, 0xffd890], snipe: [0.7, 2.2, 0xfff0c8],
  };
  // A shot's flash, tracer and hit marks follow the shooter's drawn size (view3d/drawscale.js), relative to the
  // 1.15 every unit was drawn at when they were tuned: infantry fire grows with the larger figures, the Ironclad's
  // shrinks a little; buildings and capital units keep theirs. Explosions and ground shocks go by splash radius.
  let SS = 1;
  const shotScale = (sh) => (sh && !sh.isBld && unitData(sh.kind) ? drawScale(sh.kind, DATA.units) / 1.15 : 1);
  const emitS = (pr, x, y, z, vx, vy, vz, t, size, o) => P.emit(pr, x, y, z, vx, vy, vz, t, size * SS, o);
  function muzzleFlash(m, w, ang, t = now) {
    const f0 = MUZ[w]; if (!f0) return;
    const f = [f0[0] * SS, f0[1] * SS, f0[2]];
    // a crisp star at the barrel (bright, small, two frames), a faint glow round it and a little light on the ground
    P.emit(PR.glint, m[0] + Math.cos(ang) * f[0] * 0.2, m[1], m[2] + Math.sin(ang) * f[0] * 0.2, 0, 0, 0, t, f[0] * 1.3, { c0: lin(f[2], 7), life: 0.05, rot: ang });
    P.emit(PR.flash, m[0], m[1], m[2], 0, 0, 0, t, f[0] * 0.8, { c0: lin(f[2], 3.5), life: 0.05 + f[0] * 0.03, rot: rnd() * TAU });
    P.emit(PR.glow, m[0], m[1], m[2], 0, 0, 0, t, f[0] * 1.5, { c0: lin(f[2], 1.4), life: 0.07 });
    // (a model with its own muzzle light lights the ground itself: no pool then)
    if (f0[0] >= 0.45 && !muzReal) pool(m[0], m[2], f[1] * 1.1, lin(f[2], 0.7), 0.1 + f[0] * 0.05, t);
  }
  function shot(ev) {
    const [, aid, w, px1, py1, px2, py2, tid] = ev;
    const x1 = px1 / PX, z1 = py1 / PX, x2 = px2 / PX, z2 = py2 / PX;
    if (!visible(x1, z1) && !visible(x2, z2)) return;
    const sh = ent(aid), ang = Math.atan2(z2 - z1, x2 - x1), ca = Math.cos(ang), sa = Math.sin(ang);
    if (w === 'lightning') { if (sh) castFlourish(sh, 'lightning'); return; }
    SS = shotScale(sh);
    try { shotBody(ev, aid, w, x1, z1, x2, z2, tid, sh, ang, ca, sa); } finally { SS = 1; }
  }
  // the shot's target: the sim's shot events carry only where it aims (the glimmer alone adds the target's id), so the
  // entity standing there is looked up; without it every hit was put at the ground under the target, as 'earth'
  // (marks under a hull, hidden; no sparks off armour)
  function aimedAt(x2, z2, aid) {
    const sk = known.get(aid), own = sk ? sk.owner : -9;
    let best = null, bd = 0.6;
    for (const e0 of lastSync) {
      if (e0.id === aid || e0.isRes) continue;
      const d = Math.hypot(e0.x / PX - x2, e0.y / PX - z2) - (e0.owner === own ? 0.3 : 0);
      if (d < bd) { bd = d; best = e0; }
    }
    return best ? best.id : null;
  }
  // A shot that flies in the simulation (data projSpeed: shells, rockets, the Glimmerwing's cast) is drawn flying for the simulation's own time: fire there sends it off max(0.15, distance / speed) s ahead
  // and update_projectiles counts that down a tick at a time from the tick it left, so its damage lands k - 1 ticks
  // after the shot, k the ticks the count takes to pass zero. (Each effect used to keep its own speed: the
  // Glimmerwing's cloud reached its mark up to 0.4 s after the bite, an arrow 0.4 s after the wound.)
  const SIM_DT = 1 / 30, PSPEED = DATA.projSpeed || {};
  // (floor: the shortest flight; the Colossus's siege mortars, SiegeDirector.lob_shell, take 0.5 s, every other 0.15)
  function simFlight(w, ev, floor = 0.15) {
    const sp = PSPEED[w]; if (!sp) return 0;
    let tt = Math.max(floor, Math.hypot(ev[5] - ev[3], ev[6] - ev[4]) / (sp * PX)), k = 0;
    do { tt -= SIM_DT; k++; } while (tt > 0);
    return (k - 1) * SIM_DT;
  }
  // Arrows, the Bog Spitter's venom and the Quillspire's spores deal their damage in the simulation at the release (a
  // flight there would change who beats whom), so they are drawn as a quick streak that reaches the target as drawn
  // a moment later: about 33 tiles a second and never more than 0.15 s, so the health bar never drops much before the
  // arrow or the gob is seen to strike (drawn at 8-11 tiles a second they struck 0.3-0.45 s after the wound).
  const QUICK_SPEED = 33, QUICK_MAX = 0.15;
  const quickFlight = (d) => Math.max(0.03, Math.min(QUICK_MAX, d / QUICK_SPEED));
  // Its landing is the simulation's 'boom' at that tick, which names the weapon: the flight drawn from the shot leaves
  // its impact here (expectLanding), and the boom plays it where the shot really came down (a homing one on its target
  // as it stands then) and then, in place of the plain blast every landing used to add (a fireball under the
  // Glimmerwing's cast, a second blast beside a shell's own). The boom closest to the time the flight was drawn to
  // end takes it.
  const flights = [];
  function expectLanding(w, tLand, x, z, tid, land) { if (flights.length > 300) flights.shift(); flights.push({ w, tLand, x, z, tid, land }); }
  function landingOf(w, X, Z) {
    let bi = -1, bs = 1e9;
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]; if (now - f.tLand > 3) { flights.splice(i, 1); continue; }
      if (f.w !== w) continue;
      const e = f.tid != null ? ent(f.tid) : null;
      if (Math.hypot(f.x - X, f.z - Z) > 3 && !(e && Math.hypot(e.x - X, e.z - Z) < 3)) continue;
      const sc = Math.abs(f.tLand - now); if (sc < bs) { bs = sc; bi = i; }
    }
    return bi < 0 ? null : flights.splice(bi, 1)[0];
  }
  // where a shot lands on what stands there: its height on the body (a homing shot's target by id)
  const landY = (X, Z, tid) => targetOf(X, Z, tid).y;
  // the Glimmerwing's cast biting where it landed: a soft pale flash and a ring of light, no burst (a fiery bloom here
  // read as an explosion), and the cloud settled over the target, haze and motes hanging there and drifting up for
  // about a second and a half after the bite
  function glimmerBite(X, Y, Z) {
    const nk = shared.uNight.value, dk = 1 - nk, gy = H(X, Z), cw = lin(0xe0ffe8, 3 + 2 * dk), ms = 1 + 0.35 * dk, t = now;
    flash(X, Y + 0.1, Z, 0.6, lin(0xe0fff0, 3), t, 0.1);
    pool(X, Z, 2, lin(0x90e8c8, 0.8), 0.5, t, gy);
    P.emit(PR.ringGlow, X, gy + 0.04, Z, 0, 0, 0, t, 1, { s0: 0.4, s1: 2, c0: lin(0xc8ffe0, 1.2), life: 0.5 });
    for (let i = 0; i < 2; i++) P.emit(PR.haze, X + (rnd() - 0.5) * 0.4, Y - 0.1, Z + (rnd() - 0.5) * 0.4, 0, 0.15, 0, t + i * 0.1, 1, { life: 1.5, drag: 0, g: 0, c0: lin(0xb4f0d4, 1.2), add: 0.5 - 0.25 * dk, a: 0.3 + 0.2 * dk, s0: 1.1, s1: 1.6, fin: 0.1, fout: 0.4 });
    for (let i = 0, k = n(20); i < k; i++) { const a = rnd() * TAU, r0 = rr(0.1, 0.6); P.emit(PR.mote, X + Math.cos(a) * r0, Y + rr(-0.3, 0.3), Z + Math.sin(a) * r0, -Math.sin(a) * 0.2, rr(0.05, 0.25), Math.cos(a) * 0.2, t + rnd() * 0.3, rr(1.6, 2.4) * ms, { c0: rnd() < 0.6 ? cw : lin(0xffffff, 4 + 2 * dk), life: rr(1.2, 1.8), g: 0 }); }
  }
  // the dev tools' record of when each drawn shot lands (globalThis.FX_TRACE, an array a test puts there):
  // ['fly', weapon, attacker, target, the effects' clock at the shot, drawn flight in s], for the first round of a shot
  let flyEv = null;
  function traceFly(T) { const tr = globalThis.FX_TRACE; if (tr && flyEv) { tr.push(['fly', flyEv[2], flyEv[1], flyEv[7] ?? null, now, T]); flyEv = null; } }
  function shotBody(ev, aid, w, x1, z1, x2, z2, tid, sh, ang, ca, sa) {
    flyEv = ev;
    if (tid == null) tid = aimedAt(x2, z2, aid);
    // (a marksman's shot ends on its target as drawn now: the sim's event carries where the target stood when the shot
    // was decided, and a walking target had moved on, so the white tracer ended in the empty ground beside it)
    if ((w === 'sniper' || w === 'snipe') && tid != null) { const te = ent(tid); if (te && Math.hypot(te.x - x2, te.z - z2) < 3) { x2 = te.x; z2 = te.z; } }
    const m = muzzleOf(sh, w, x1, z1, x2, z2), tg = targetOf(x2, z2, tid);
    const hit = [x2, tg.y, z2], d = Math.hypot(hit[0] - m[0], hit[2] - m[2]) + 1e-3, d3 = Math.hypot(d, hit[1] - m[1]);
    const gyT = H(x2, z2), t = now;
    const toward = (sp) => [(hit[0] - m[0]) / d3 * sp, (hit[1] - m[1]) / d3 * sp, (hit[2] - m[2]) / d3 * sp];
    const sideX = -sa, sideZ = ca;
    switch (w) {
      case 'rifle': {
        // a rifle's shot is a small, quick thing: a pin of flame at the barrel, a puff of smoke, a hair-thin streak
        // that crosses in two or three frames, a tick of dust or a spark where it hits (the old glowing tracer, slowed
        // to 45 tiles a second to be seen, read as a shell, and twenty of them as a light show)
        muzzleFlash(m, w, ang);
        for (let i = 0, k = n(2); i < k; i++) P.emit(PR.smokeLight, m[0] + ca * 0.08, m[1], m[2] + sa * 0.08, ca * rr(0.6, 1.4), rr(0, 0.25), sa * rr(0.6, 1.4), t + i * 0.03, 0.3, { gy: H(m[0], m[2]), a: 0.5, life: rr(0.8, 1.3) });
        const T = Math.max(0.05, d3 / 90), v = toward(d3 / T);   // (90 tiles a second, see PR.bullet: the damage is dealt as it leaves, so at 65 the round reached its mark 80 ms after the wound at full range)
        traceFly(T);
        emitS(PR.bullet, m[0], m[1], m[2], v[0], v[1], v[2], t, 1, { life: T });
        impact(hit[0], hit[1], hit[2], tg.mat, 0.1, t + T);
        // the reload (1.3 s): a wisp curling from the barrel while the bolt is worked, the spent case thrown out
        // to the side at about half way, a last thread of smoke as the next round goes in
        if (sh && !sh.isBld && rnd() < Q.mult) {
          const gy = H(m[0], m[2]);
          for (let i = 0; i < 2; i++) P.emit(PR.smokeLight, m[0] - ca * 0.05, m[1] + 0.02, m[2] - sa * 0.05, ca * 0.1, rr(0.25, 0.45), sa * 0.1, t + 0.15 + i * 0.3, 0.22, { gy, a: 0.25 - i * 0.08 });
          P.emit(PR.casing, m[0] - ca * 0.25, m[1] - 0.04, m[2] - sa * 0.25, sideX * rr(0.9, 1.4) - ca * 0.3, rr(1.2, 1.8), sideZ * rr(0.9, 1.4) - sa * 0.3, t + 0.55, 0.6, { gy });
        }
        break;
      }
      case 'gatling': case 'mg': {
        // the big machines' anti-aircraft guns fire flak: shells set to burst round the aircraft, not on it
        if (tg.air && sh && FLAK.has(sh.kind)) {
          for (let k = 0; k < 3; k++) {
            const tk = t + k * 0.07, hx = hit[0] + (rnd() - 0.5) * 0.9, hy = hit[1] + rr(-0.2, 0.5), hz = hit[2] + (rnd() - 0.5) * 0.9;
            muzzleFlash(m, w, ang, tk);
            const T = Math.max(0.06, Math.hypot(hx - m[0], hy - m[1], hz - m[2]) / 80);      // (at 30 the burst came a quarter second after the hit)
            traceFly(T);
            emitS(PR.tracer, m[0], m[1], m[2], (hx - m[0]) / T, (hy - m[1]) / T, (hz - m[2]) / T, tk, 1, { life: T });
            flakBurst(hx, hy, hz, tk + T, 1);
          }
          if (rnd() < 0.5) P.emit(PR.smokeLight, m[0], m[1], m[2], ca * 0.8, 0.3, sa * 0.8, t, 0.35, { a: 0.4 });
          break;
        }
        for (let k = 0; k < 3; k++) {
          const tk = t + k * 0.06, j = 0.18;
          const hx = hit[0] + (rnd() - 0.5) * j, hy = hit[1] + (rnd() - 0.5) * j * 0.6, hz = hit[2] + (rnd() - 0.5) * j;
          muzzleFlash(m, w, ang, tk);
          // (rounds as thin quick streaks, a little warmer than a rifle's: a gun's tracer belt)
          const T = Math.max(0.05, Math.hypot(hx - m[0], hy - m[1], hz - m[2]) / 100), vx = (hx - m[0]) / T, vy = (hy - m[1]) / T, vz = (hz - m[2]) / T;
          traceFly(T);
          emitS(PR.bullet, m[0], m[1], m[2], vx, vy, vz, tk, 1.2, { life: T, c0: lin(0xffd8a0, 2.6) });
          if (rnd() < 0.6 * Q.mult) P.emit(PR.casing, m[0] - ca * 0.15, m[1] - 0.05, m[2] - sa * 0.15, sideX * rr(1.2, 2) - ca * 0.5, rr(1.5, 2.5), sideZ * rr(1.2, 2) - sa * 0.5, tk, 0.8, { gy: H(m[0], m[2]) });
          impact(hx, hy, hz, tg.mat, 0.1, tk + T);
        }
        if (rnd() < 0.4) P.emit(PR.smokeLight, m[0], m[1], m[2], ca * 0.8, 0.3, sa * 0.8, t, 0.28, { a: 0.35 });
        break;
      }
      case 'autocannon': {
        if (tg.air && sh && FLAK.has(sh.kind)) {
          for (let k = 0; k < 2; k++) {
            const tk = t + k * 0.1, m2 = muzReal && k ? ctx.muzzle(sh.id, w, hit[0], hit[2]) || m : m, hx = hit[0] + (rnd() - 0.5) * 1.1, hy = hit[1] + rr(-0.2, 0.6), hz = hit[2] + (rnd() - 0.5) * 1.1;
            muzzleFlash(m2, w, ang, tk);
            const T = Math.max(0.06, Math.hypot(hx - m2[0], hy - m2[1], hz - m2[2]) / 80);
            traceFly(T);
            emitS(PR.tracer, m2[0], m2[1], m2[2], (hx - m2[0]) / T, (hy - m2[1]) / T, (hz - m2[2]) / T, tk, 1.2, { life: T, c0: lin(0xffb060, 9) });
            flakBurst(hx, hy, hz, tk + T, 1.4);
          }
          break;
        }
        for (let k = 0; k < 2; k++) {
          // the model's barrels take turns (ctx.muzzle hands out the next each call); without a model, two offsets
          const tk = t + k * 0.08, real = muzReal, m2 = real ? (k === 0 ? m : ctx.muzzle(sh.id, w, hit[0], hit[2]) || m) : [m[0] + sideX * (k ? 0.12 : -0.12), m[1], m[2] + sideZ * (k ? 0.12 : -0.12)];
          muzzleFlash(m2, w, ang, tk);
          // (a light cannon: a thicker, warmer streak than a rifle's and a small bright burst where it lands, still well
          // short of a tank shell)
          const T = Math.max(0.05, Math.hypot(hit[0] - m2[0], hit[2] - m2[2]) / 95), v = [(hit[0] - m2[0]) / T, (hit[1] - m2[1]) / T, (hit[2] - m2[2]) / T];
          traceFly(T);
          emitS(PR.bullet, m2[0], m2[1], m2[2], v[0], v[1], v[2], tk, 2, { life: T, c0: lin(0xffc890, 3.5), streak: 0.012 });
          P.emit(PR.casing, m2[0] - ca * 0.2, m2[1], m2[2] - sa * 0.2, sideX * (k ? 2 : -2), 2.2, sideZ * (k ? 2 : -2), tk, 1.3, { gy: H(m2[0], m2[2]) });
          const hx = hit[0] + (rnd() - 0.5) * 0.15, hz = hit[2] + (rnd() - 0.5) * 0.15;
          flash(hx, hit[1], hz, 0.35, lin(0xffc080, 6), tk + T, 0.05);
          impact(hx, hit[1], hz, tg.mat || null, 0.25, tk + T);
          if (!tg.mat) smokePuffs(PR.smoke, hx, hit[1], hz, 1, 0.05, tk + T + 0.03, 0.35, 0.4, { a: 0.5 });
        }
        P.emit(PR.smokeLight, m[0], m[1], m[2], ca * 0.8, 0.3, sa * 0.8, t + 0.05, 0.4, { a: 0.5 });
        break;
      }
      case 'broadside': case 'cannon': {
        // (the Colossus's main gun is the Great Bombard; its broadside guns, a module, fire ordinary cannon shells)
        if (w === 'cannon' && sh && sh.kind === 'colossus') { bombard(sh, m, hit, ang, t, simFlight('cannon', ev)); break; }
        muzzleFlash(m, w, ang);
        // the Landship's main gun rocks the ground under its bow: the blast's shock, no stones
        if (sh && sh.kind === 'landship') groundShock(m[0] + ca * 0.5, m[2] + sa * 0.5, 1.6, t, ang, 0.7, false);
        // the blast out of the barrel: a forward cone of smoke and a shove of dust under it
        for (let i = 0, k = n(6); i < k; i++) { const sp = rr(2, 5), spr = (rnd() - 0.5) * 0.8; P.emit(PR.smokeLight, m[0], m[1], m[2], Math.cos(ang + spr) * sp, rr(0, 0.6), Math.sin(ang + spr) * sp, t + rnd() * 0.04, rr(0.6, 1), { drag: 3.5, gy: H(m[0], m[2]) }); }
        const gyM = H(m[0], m[2]);
        if (m[1] - gyM < 1.6) for (let i = 0, k = n(3); i < k; i++) { const [fx, fz] = flat(); P.emit(PR.dust, m[0] + ca * 0.4, gyM + 0.1, m[2] + sa * 0.4, fx * 1.5 + ca, 0.2, fz * 1.5 + sa, t, 0.6, { gy: gyM, a: 0.5 }); }
        const T = simFlight('cannon', ev), L = lob(m, hit, T, d * 0.04);
        traceFly(T);
        P.emit(PR.hot, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 0.8, { life: T, g: L.g });
        emitS(PR.tracer, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 1.5, { life: T, g: L.g, c0: lin(0xffa040, 5), streak: 0.03 });
        trailAlong(PR.trail, L.at, T, 0.03, t, 0.5, { a: 0.5, life: 0.7 });
        const sp = w === 'broadside' ? 0.7 : (unitData(sh && sh.kind) || bldData(sh && sh.kind) || {}).splash;
        // (a tank shell's blast at the game camera: 0.6 to 1.1 tiles by the gun's splash; at 0.35-0.5 it was a spark)
        // (the blast where the shell lands, when it lands: the boom, expectLanding)
        expectLanding('cannon', t + T, x2, z2, tid, (X, Z) => { const tg1 = targetOf(X, Z, tid), Y = tg1.y;
          explosion(X, Y, Z, Math.max(0.6, (sp || 0.5) * 0.9), { crater: (sp || 0) >= 1, mat: tg1.mat === 'metal' ? 'metal' : undefined });
          if (tg1.mat) impact(X, Y, Z, tg1.mat, 0.8, now); });
        break;
      }
      case 'mortar': case 'grenade': {
        const big = w === 'mortar';
        muzzleFlash(m, w, ang);
        // the lob: a tall cough of smoke straight up out of the tube, the shell climbing on a thin pale thread (the
        // whistle's arc, seen from above as a line that lingers), a ring closing on the spot it falls toward
        for (let i = 0, k = n(big ? 7 : 2); i < k; i++) P.emit(PR.smokeLight, m[0], m[1], m[2], ca * rr(0, 0.8) + (rnd() - 0.5) * 0.8, rr(2, 4.5), sa * rr(0, 0.8) + (rnd() - 0.5) * 0.8, t + rnd() * 0.05, big ? rr(0.8, 1.2) : 0.5, { drag: 2.5 });
        if (big) { const gyM = H(m[0], m[2]); for (let i = 0, k = n(5); i < k; i++) { const [fx, fz] = flat(); P.emit(PR.dust, m[0] + fx * 0.3, gyM + 0.08, m[2] + fz * 0.3, fx * 2.2, 0.15, fz * 2.2, t, 0.7, { gy: gyM, a: 0.5, drag: 4 }); } }
        const T = simFlight(w, ev, sh && sh.kind === 'colossus' ? 0.5 : 0.15), gp = [x2, gyT + 0.1, z2], L = lob(m, gp, T, big ? Math.max(2.5, d * 0.45) : d * 0.2);
        traceFly(T);
        P.emit(PR.shell, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, big ? 1.1 : 0.7, { life: T, g: L.g });
        P.emit(PR.hot, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 0.35, { life: T, g: L.g, c0: lin(0xffc060, 5) });
        trailAlong(PR.trail, L.at, T, big ? 0.025 : 0.05, t, big ? 0.28 : 0.35, big ? { a: 0.42, life: 1.6, s1: 0.32 } : { a: 0.35 });
        if (big) {
          // the incoming shell's mark on the ground: a ring closing on the spot as it falls (as the 2D client's)
          P.emit(PR.ringGlow, x2, gyT + 0.05, z2, 0, 0, 0, t, 1, { s0: 3.2, s1: 0.6, life: T, c0: lin(0xff8040, 1.5), tile: TILE.TARGET });
        }
        const sp = (unitData(sh && sh.kind) || {}).splash || (big ? 1.4 : 0.6);
        // (the burst with the boom, expectLanding; a heavy shell buries itself before it bursts: a column of earth
        // thrown up and falling back round the crater)
        expectLanding(w, t + T, x2, z2, null, (X, Z) => { explosion(X, H(X, Z) + 0.05, Z, sp * (big ? 0.8 : 0.6)); if (big) earthColumn(X, Z, sp * 0.8, now); });
        break;
      }
      case 'rocket': {
        muzzleFlash(m, w, ang);
        // the back-blast: out of the rear of the tube, a short flash and a cone of smoke and dust driven back along
        // the ground (the rocket weapon is shoulder-fired, so it is at about the soldier's height)
        const bx = m[0] - ca * 0.4, bz = m[2] - sa * 0.4, gyB = H(bx, bz);
        flash(bx, m[1], bz, 0.35 * SS, lin(0xffb060, 3), t, 0.05);
        for (let i = 0, k = n(6); i < k; i++) { const spr = (rnd() - 0.5) * 0.9, sp = rr(2, 4.5); P.emit(PR.smokeLight, bx, m[1], bz, -Math.cos(ang + spr) * sp, rr(0, 0.5), -Math.sin(ang + spr) * sp, t + rnd() * 0.03, rr(0.7, 1.1) * SS, { drag: 3.5, gy: gyB }); }
        for (let i = 0, k = n(3); i < k; i++) { const spr = (rnd() - 0.5) * 1.2, sp = rr(1.5, 3); P.emit(PR.dust, bx - ca * 0.2, gyB + 0.06, bz - sa * 0.2, -Math.cos(ang + spr) * sp, 0.2, -Math.sin(ang + spr) * sp, t + 0.02, 0.6 * SS, { gy: gyB, a: 0.6, drag: 4 }); }
        const T = simFlight('rocket', ev), v = toward(d3 / T);
        traceFly(T);
        P.emit(PR.rocket, m[0], m[1], m[2], v[0], v[1], v[2], t, 1, { life: T });
        P.emit(PR.hot, m[0], m[1], m[2], v[0], v[1], v[2], t, 0.9, { life: T, c0: lin(0xffc060, 9) });
        P.emit(PR.glow, m[0], m[1], m[2], v[0], v[1], v[2], t, 1.1, { life: T, c0: lin(0xff9a40, 1.6), fout: 1 });
        emitS(PR.jet, m[0], m[1], m[2], v[0], v[1], v[2], t, 0.7, { life: T, drag: 0, g: 0, streak: -0.35, c0: lin(0xffe0a0, 4), c1: lin(0xff8a30, 3) });
        // the trail wanders a little either side of the line (the motor's wobble): a dense white thread that
        // swells, greys and drifts for a couple of seconds
        const wob = rr(0, 6), path = (ti) => { const f = ti / T, s = Math.sin(ti * 26 + wob) * 0.07 * Math.min(1, f * 4); return [m[0] + (hit[0] - m[0]) * f + sideX * s, m[1] + (hit[1] - m[1]) * f + Math.cos(ti * 19 + wob) * 0.04, m[2] + (hit[2] - m[2]) * f + sideZ * s]; };
        trailAlong(PR.trail, path, T, 0.012, t, 1.3, { life: rr(1.8, 2.4), s1: 0.7, a: 0.45 });
        // and a continuous thread under the puffs: short lit segments, each laid as the rocket passes (puffs alone
        // read as a dotted line from the game's camera)
        for (let i = 0, k = Math.max(3, Math.round(T / 0.025)); i < k; i++) {
          const ta = i / k * T, a = path(ta), b = path((i + 1) / k * T);
          P.emit(PR.vapour, a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], t + ta, 0.1 * SS, { s1: 0.4 * SS, life: rr(1.4, 1.8), a: 0.55 });
        }
        // the burst is shaped: a small blast, and a jet of fire and sparks driven on through the target along the
        // rocket's flight
        const u = [v[0] / (d3 / T), v[1] / (d3 / T), v[2] / (d3 / T)];
        expectLanding('rocket', t + T, x2, z2, tid, (X, Z) => { const tg1 = targetOf(X, Z, tid), Y = tg1.y, gy1 = H(X, Z);
          explosion(X, Y, Z, 0.48, { crater: false, mat: tg1.mat === 'metal' ? 'metal' : undefined });
          for (let i = 0, k = n(5); i < k; i++) { const s = rr(3, 6), j = 0.35; P.emit(PR.jet, X, Y, Z, (u[0] + (rnd() - 0.5) * j) * s, (u[1] + rnd() * j) * s, (u[2] + (rnd() - 0.5) * j) * s, now, rr(1.2, 1.8), { gy: gy1, life: rr(0.15, 0.25), streak: 0.06 }); }
          for (let i = 0, k = n(8); i < k; i++) { const s = rr(4, 9), j = 0.6; P.emit(PR.spark, X, Y, Z, (u[0] + (rnd() - 0.5) * j) * s, (u[1] + rnd() * j) * s, (u[2] + (rnd() - 0.5) * j) * s, now, 1.2, { gy: gy1 }); } });
        break;
      }
      case 'sniper': case 'snipe': {
        // a single sharp crack (one hard star at the muzzle, a ring of smoke round it), and a thin vapour line hanging
        // along the bullet's path that thickens and fades (lit, not glowing: it is air, not light)
        const big = w === 'snipe';
        P.emit(PR.glint, m[0] + ca * 0.08, m[1], m[2] + sa * 0.08, 0, 0, 0, t, (big ? 0.95 : 0.4) * SS, { c0: lin(0xfff0d0, big ? 8 : 5), life: 0.04, rot: ang });
        P.emit(PR.flash, m[0], m[1], m[2], 0, 0, 0, t, (big ? 0.45 : 0.2) * SS, { c0: lin(0xffd890, 3.5), life: 0.04 });
        for (let i = 0, k = n(big ? 7 : 4); i < k; i++) { const a = i / k * TAU, sp = rr(0.6, 1); P.emit(PR.smokeLight, m[0] + ca * 0.1, m[1], m[2] + sa * 0.1, ca * 1.2 + Math.cos(a) * sideX * sp, Math.sin(a) * sp * 0.6, sa * 1.2 + Math.cos(a) * sideZ * sp, t, 0.35 * SS, { drag: 5, a: 0.55, life: rr(0.7, 1.1), gy: H(m[0], m[2]) }); }
        const T = big ? 0.06 : 0.05;
        // (the plain shot's line hair-thin and gone in about half a second; Snipe's heavier and longer, as an ability)
        P.emit(PR.vapour, m[0], m[1], m[2], hit[0] - m[0], hit[1] - m[1], hit[2] - m[2], t, (big ? 0.11 : 0.04) * SS, { s1: (big ? 0.32 : 0.12) * SS, life: big ? 1.3 : 0.55, a: big ? 0.42 : 0.3 });
        P.emit(PR.beam, m[0], m[1], m[2], hit[0] - m[0], hit[1] - m[1], hit[2] - m[2], t, (big ? 0.07 : 0.025) * SS, { life: big ? 0.06 : 0.04, c0: lin(0xfff4e0, big ? 3 : 1.8) });
        const v = toward(d3 / T);
        emitS(big ? PR.tracer : PR.bullet, m[0], m[1], m[2], v[0], v[1], v[2], t, big ? 0.6 : 1.2, big ? { life: T, c0: lin(0xfff0d0, 8), streak: 0.02 } : { life: T, streak: 0.005 });
        sparks(hit[0], hit[1], hit[2], big ? 10 : 2, t + T, lin(0xffe8c0, 7), big ? 1.2 : 0.8);
        if (big) { flash(hit[0], hit[1], hit[2], 0.55, lin(0xffe0b0, 4), t + T, 0.06); }
        impact(hit[0], hit[1], hit[2], tg.mat, big ? 0.6 : 0.15, t + T);
        break;
      }
      case 'flame': {
        // a jet of burning fuel, not a puff: a narrow white-yellow rod out of the nozzle that breaks up a little way
        // out into rolling tongues, orange to deep red at the far end, black soot boiling off its top and tail, a
        // faint wavering of hot air over it; what it reaches catches, and the ground is left scorched
        const big = sh && (sh.kind === 'landship' || sh.kind === 'colossus'), J = big ? 1.5 : 1;
        P.emit(PR.glow, m[0], m[1], m[2], 0, 0, 0, t, 0.5 * SS * J, { c0: lin(0xffa040, 2.5), life: 0.22 });
        pool(m[0] + ca * d * 0.6, m[2] + sa * d * 0.6, (1 + d * 0.35) * J, lin(0xff7a30, 0.75), 0.3, t);
        // (Tr: the jet's head reaches the target in that time; the burn is dealt as the trigger is pulled, so at 0.32 s the
        // fire was seen arriving a third of a second after the wound)
        const K = 2.2, Tr = 0.12, need = d3 * K / (1 - Math.exp(-K * Tr)), up0 = (hit[1] - m[1]) / d3;
        // the rod: streaks drawn along their flight, long while fast and shrinking as the fuel slows and spreads
        for (let i = 0, k = n(6); i < k; i++) {
          const ti = (i + rnd()) * 0.045, spr = (rnd() - 0.5) * 0.07, sp = need * rr(0.95, 1.06);
          emitS(PR.jet, m[0] + ca * 0.08, m[1], m[2] + sa * 0.08, Math.cos(ang + spr) * sp, (up0 + rr(0, 0.05)) * sp, Math.sin(ang + spr) * sp, t + ti, rr(0.9, 1.1) * J, { gy: gyT });
        }
        // the tongues: they start thin at the nozzle and roll out wider and redder the farther they go
        for (let i = 0, k = n(11); i < k; i++) {
          const ti = rnd() * 0.26, spr = (rnd() - 0.5) * 0.22, sp = need * rr(0.82, 1.08), up = up0 + rr(-0.04, 0.12);
          emitS(PR.stream, m[0] + ca * 0.12, m[1], m[2] + sa * 0.12, Math.cos(ang + spr) * sp, up * sp, Math.sin(ang + spr) * sp, t + ti, rr(0.85, 1.15) * J, { gy: gyT });
        }
        // soot off the far half (lit from below by the fire while young), and the shimmer of hot air over the jet
        for (let i = 0, k = n0(big ? 1.6 : 2.4); i < k; i++) {
          const f = rr(0.45, 1), x = m[0] + (hit[0] - m[0]) * f, z = m[2] + (hit[2] - m[2]) * f;
          P.emit(PR.soot, x + (rnd() - 0.5) * 0.3, m[1] + (hit[1] - m[1]) * f + 0.25, z + (rnd() - 0.5) * 0.3, ca * 0.4, rr(0.7, 1.2), sa * 0.4, t + 0.12 + f * 0.2, rr(0.8, 1.2), { gy: gyT, flags: 20, a: 0.6, life: rr(0.9, 1.5) });
        }
        if (rnd() < 0.7 * Q.mult) { const f = rr(0.3, 0.8); P.emit(PR.shimmer, m[0] + (hit[0] - m[0]) * f, m[1] + 0.35, m[2] + (hit[2] - m[2]) * f, 0, 0.9, 0, t + 0.1, J, { gy: gyT }); }
        // what it touches burns: tongues of flame standing on the ground, embers
        for (let i = 0, k = n(3); i < k; i++) P.emit(PR.flame, hit[0] + (rnd() - 0.5) * 0.5, gyT + 0.02, hit[2] + (rnd() - 0.5) * 0.5, 0, 0, 0, t + 0.1 + rnd() * 0.15, rr(1, 1.6) * J, { gy: gyT });
        for (let i = 0, k = n0(2); i < k; i++) P.emit(PR.ember, hit[0], hit[1], hit[2], (rnd() - 0.5) * 1.5, rr(0.5, 1.5), (rnd() - 0.5) * 1.5, t + 0.3, 1);
        // the scorched patch: blackened ground under the jet's far end, glowing a moment (one about every second of fire)
        if (rnd() < 0.3) { const f = rr(0.7, 1.05); groundMark(pick([DTILE.SCORCH, DTILE.SCORCH3]), m[0] + (x2 - m[0]) * f + (rnd() - 0.5) * 0.4, m[2] + (z2 - m[2]) * f + (rnd() - 0.5) * 0.4, rr(0.6, 0.9) * J, t + 0.3, 22, { glow: 0.6, glowT: 1.2, alpha: 0.7, fout: 8 }); }
        break;
      }
      case 'thorn': {
        const kind = sh && sh.kind, weaver = kind === 'thornweaver', tower = kind === 'thornspitter';
        // (an Archer whose empowered arrow was showing up to the shot: est's empT, set while the flag stood)
        const es = sh && sh.id != null ? est.get(sh.id) : null, emp = kind === 'archer' && !!es && es.empT !== undefined && now - es.empT < 0.3;
        const vol = tower ? 3 : 1;
        // [fig12] (31 Dec: the flying arrow must leave from the nocked arrow's place and along its line) The Archer's
        // arrow leaves from the arrow on her string, as the pose of the loose holds it: its head at the nocked arrow's
        // head (the 'arrowHead' socket) and, for its first tenth of a second, a shaft of the nocked arrow's own length
        // and weight (aLen, from 'arrowNock'), which the arrow drawn for the game's camera, heavier and longer, takes
        // over from in flight. It left from the bow's grip at that size: an arrow twice the one she held, its
        // fletching where the head had been.
        let m0 = m, aLen = 0;
        if (kind === 'archer' && ctx.sock && sh && sh.id != null) {
          const ah = ctx.sock(sh.id, 'arrowHead', true), an = ah && ctx.sock(sh.id, 'arrowNock', true);
          if (ah && an) { m0 = ah; aLen = Math.hypot(ah[0] - an[0], ah[1] - an[1], ah[2] - an[2]) + 0.03; }
        }
        // [fig13] the Archer's arrow as this camera needs it (ARROW_NEAR): e how far it is the game-camera arrow (1 at
        // the game's zoom and out: pale, 1 / ARROW_REAL as wide as hers; 0 up close: her own size and dark colour), kw
        // and kl its width and length over hers; gk the plain trail's size, gg the empowered glow's (GLOW_PPT)
        const ppt = pxPerTile(m0), realL = aLen || 0.45, sm = (x) => x * x * (3 - 2 * x);
        const e = !aLen || !ppt ? 1 : sm(Math.max(0, Math.min(1, (ARROW_NEAR[1] - ppt) / (ARROW_NEAR[1] - ARROW_NEAR[0]))));
        const kw = 1 + (1 / ARROW_REAL - 1) * e, kl = 1 + (0.6 / realL - 1) * e;
        const arrC = mixLin(ARROW_DARK, PR.arrow.c0, Math.sqrt(e)), gk = 0.3 + 0.7 * e, gg = !ppt ? 1 : Math.min(1, GLOW_PPT / ppt);
        for (let k = 0; k < vol; k++) {
          // (a Thornspitter's volley: the later thorns leave a little after the first and fly a little faster, so the
          // whole volley strikes by the time the first does, when the wound was dealt plus quickFlight)
          const tk = t + k * 0.03, hx = hit[0] + (k ? (rnd() - 0.5) * 0.3 : 0), hz = hit[2] + (k ? (rnd() - 0.5) * 0.3 : 0);
          // (quickFlight: the wound is dealt at the release, so the arrow must strike within a few frames; it keeps a
          // shallow arc and its shaft and trail, so it reads as an arrow loosed and not as a line drawn at once)
          const m = m0, T = Math.max(0.03, quickFlight(d) - k * 0.03), L = lob(m, [hx, hit[1], hz], T, d * 0.035);
          traceFly(T);
          const stick = tg.ground || tg.mat === 'wood' || tg.mat === 'stone' ? 1.4 : tg.mat === 'metal' ? 0.45 : 0.8;
          // (an arrow is a real shaft for the camera, about two thirds of a tile long and a tenth across, pale with a dark
          // rim and a pale fletching (fx/atlas.js), lit, no glow, so it shows over grass and snow alike; with green motes
          // trailing a volley read as a light show, and drawn as a hair down its strip it was not seen at all (the owner,
          // 30 Dec: "I cannot see the arrow of the archer in game ... I want some small visual of the projectile"))
          if (weaver || tower || !aLen) P.emit(weaver || tower ? PR.thorn : PR.arrow, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], tk, (weaver || tower ? 0.85 : 0.95) * SS, { life: T + stick, g: L.g, stop: T, streak: weaver || tower ? -0.48 : -0.6 });
          else {
            // (her arrow at the size this camera needs: from the nocked arrow's place at its own size, the enlarged one
            //  faded in over ARROW_HANDOFF where it is enlarged at all)
            const big = kw > 1.15;
            P.emit(PR.arrow, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], tk, 0.95 * SS * ARROW_REAL * kw, { life: T + stick, g: L.g, stop: T, streak: -realL * kl, c0: arrC, fin: big ? Math.min(0.5, ARROW_HANDOFF / (T + stick)) : 0 });
            if (big) P.emit(PR.arrow, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], tk, 0.95 * SS * ARROW_REAL, { life: Math.min(T, ARROW_HANDOFF * 1.6), g: L.g, streak: -aLen, c0: ARROW_DARK, fout: 0.45 });
          }
          // (its trail: a short soft pale line behind the shaft for the whole flight, faint, so a volley is seen in the
          // air from the game's camera without glowing (at 0.6 and fading from half way it was not seen at all; at 1.3
          // fading from 15 % of the way it was still hard to find))
          if (!weaver && !tower) emitS(PR.bullet, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], tk, 1.1 * (aLen ? gk : 1), { life: T, g: L.g, c0: lin(0xfff4dc, 1.9), streak: 0.025 * (aLen ? gk : 1), fout: 0.4 });
          // (the empowered arrow, loosed from the glowing nock: it flies glowing, a green trail behind it, and flares where
          // it strikes)
          if (emp) { emitS(PR.bullet, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], tk, 2.4 * gg, { life: T, g: L.g, c0: C.fey, streak: 0.12 * gg, fout: 0.2 }); trailAlong(PR.mote, L.at, T, 0.03, tk, 0.5 * gg, { c0: C.fey, life: 0.4 }); P.emit(PR.mote, hx, hit[1], hz, 0, 0.4, 0, tk + T, 1.6, { c0: C.fey, life: 0.35 }); }
          if (weaver || tower) trailAlong(PR.mote, L.at, T, 0.05, tk, 0.45, { c0: C.fey, life: 0.3 });
          impact(hx, hit[1], hz, tg.mat, 0.1, tk + T);
          if (tg.mat !== 'metal') for (let i = 0, kk = n0(1.5); i < kk; i++) P.emit(PR.leaf, hx, hit[1], hz, (rnd() - 0.5) * 1.5, rr(0.5, 1.5), (rnd() - 0.5) * 1.5, tk + T, 0.7, { gy: H(hx, hz) });
        }
        break;
      }
      case 'acid': {
        // the Bog Spitter's venom: a thick gob thrown in a high arc (a dark wet core in a green glow), dripping as it
        // flies; a wet splash where it lands, and on armour a sizzle that lingers
        // (a compact glob of dark, saturated bog-green: lit like a wet thing, with only a small glow at its heart; the
        // big additive pale-green ball it was read washed out and far too large)
        // (quickFlight: the venom burns at the release in the simulation, so the gob is thrown flat and fast and its
        // splash comes as it lands)
        const T = quickFlight(d), L = lob(m, hit, T, Math.min(0.5, d * 0.06));
        traceFly(T);
        P.emit(PR.glob, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 1, { life: T, g: L.g });
        P.emit(PR.hot, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 0.32, { life: T, g: L.g, c0: lin(0x58c018, 1.6), tile: TILE.FIREBALL });
        // a modest sickly glow round it (the owner: "add a bit of glow to bog spitter attack projectile"): a soft
        // yellow-green halo a little over twice the glob's size, faint by day and somewhat stronger by night, so the
        // glob reads as venom in flight without turning into a bright ball; and by night a faint green light on the
        // ground under it, carried along the arc as a row of short-lived pools
        { const nk = shared.uNight.value;
          P.emit(PR.glow, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 0.5, { life: T, g: L.g, c0: lin(0xa8d838, 0.32 + 0.38 * nk), fin: 0.05, fout: 0.92 });
          if (nk > 0.05) {
            const st = Math.max(3, Math.round(T / 0.06));
            for (let i = 0; i < st; i++) { const ti = i / st * T, p = L.at(ti), gy = H(p[0], p[2]), up = p[1] - gy; if (up > 3) continue; P.emit(PR.pool, p[0], gy + 0.04, p[2], 0, 0, 0, t + ti, 0.9 + up * 0.25, { c0: lin(0x78c028, 0.3 * nk * (1 - up / 3.5)), life: T / st * 2.2, gy, fin: 0.3, fout: 0.5 }); }
          } }
        for (let i = 0, k = n(2); i < k; i++) { const dd = dir(0.6); P.emit(PR.drop, m[0], m[1], m[2], dd[0] * 1.2 + L.v[0] * 0.2, dd[1], dd[2] * 1.2 + L.v[2] * 0.2, t, 1, { c0: C.bog, gy: H(m[0], m[2]) }); }
        // a short wet trail: drips falling off it along the first part of the arc only
        trailAlong(PR.drop, (ti) => L.at(ti), T, 0.05, t, 1, { c0: C.bog, life: 0.35 });
        acidSplash(hit[0], hit[1], hit[2], 0.45, t + T, tg);
        for (let i = 0, k = n(6); i < k; i++) { const a = rnd() * TAU, sp = rr(1.2, 2.4); P.emit(PR.drop, hit[0], hit[1], hit[2], Math.cos(a) * sp, rr(0.8, 2), Math.sin(a) * sp, t + T, 1.1, { c0: C.bog, gy: gyT }); }
        if (tg.mat === 'metal') { const hx = hit[0], hy = hit[1], hz = hit[2];
          addTimed({ t0: t + T, dur: 2.2, rate: 9, fn: (tt, f) => {
            P.emit(PR.steam, hx + (rnd() - 0.5) * 0.5, hy + rr(-0.1, 0.2), hz + (rnd() - 0.5) * 0.5, 0, rr(0.3, 0.6), 0, tt, rr(0.4, 0.7), { c0: lin(0xd0f0a0), c1: lin(0xe8f8d8), a: 0.55 * (1 - f) });
            if (rnd() < 0.5) P.emit(PR.glint, hx + (rnd() - 0.5) * 0.4, hy + rr(-0.1, 0.2), hz + (rnd() - 0.5) * 0.4, 0, 0, 0, tt, 0.25, { c0: lin(0xb0ff60, 4), life: 0.08 }); } }); }
        break;
      }
      case 'spore': {
        const T = quickFlight(d), L = lob(m, hit, T, d * 0.03);     // (quickFlight: dealt at the release)
        traceFly(T);
        P.emit(PR.haze, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 0.18, { life: T, g: L.g, c0: C.spore, a: 0.9, s0: 0.35, s1: 0.4 });
        P.emit(PR.glow, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 0.5, { life: T, g: L.g, c0: lin(0xffe0a0, 1.2) });
        trailAlong(PR.mote, L.at, T, 0.05, t, 0.6, { c0: lin(0xffe8a0, 2), life: 0.6 });
        for (let i = 0, k = n(5); i < k; i++) { const d2 = dir(1); P.emit(PR.dust, hit[0], hit[1], hit[2], d2[0] * 0.8, d2[1] * 0.5, d2[2] * 0.8, t + T, 0.6, { c0: lin(0xe0d090), c1: lin(0xf0e8c0), a: 0.6, gy: gyT }); }
        break;
      }
      case 'glimmer': {
        // the moon moth's cast: not a bolt but a drifting cloud of the motes its wings shed (the model's own 'motes'
        // emitters, #e0ffe8 to white) that rides to its mark and settles over it as it bites. It flies for the
        // simulation's own time (simFlight, 12 tiles a second) and, as the simulation's cast does, follows its mark: the
        // cloud's head is laid each frame on the line to where the target is drawn then, so it bites a walking target
        // and not the ground it left. The bite (glimmerBite) comes with the landing's boom.
        // (by day the motes are brighter and larger and the haze denser and a cooler mint: added to bright ground, the
        // pale motes vanished and the cast could not be seen at the game camera; by night as before)
        const nk = shared.uNight.value, dk = 1 - nk;
        const T = simFlight('glimmer', ev), cw = lin(0xe0ffe8, 3 + 2 * dk), ms = 1 + 0.35 * dk, apex = Math.max(0.5, d * 0.08);
        traceFly(T);
        const e0 = tid != null ? ent(tid) : null, base = (e) => (e.y !== undefined ? e.y : H(e.x, e.z)), off = e0 ? hit[1] - base(e0) : 0;
        const at = (f) => {
          const e = tid != null ? ent(tid) : null, tx = e ? e.x : hit[0], tz = e ? e.z : hit[2], ty = e ? base(e) + off : hit[1];
          return [m[0] + (tx - m[0]) * f, m[1] + (ty - m[1]) * f + apex * 4 * f * (1 - f), m[2] + (tz - m[2]) * f];
        };
        // the cloud gathering at the wings as it leaves
        for (let i = 0, k = n(14); i < k; i++) { const o = dir(1), sp = rr(0.2, 0.6); P.emit(PR.mote, m[0] + o[0] * 0.3, m[1] + o[1] * 0.3, m[2] + o[2] * 0.3, o[0] * sp, o[1] * sp, o[2] * sp, t + rnd() * 0.08, rr(1.6, 2.6) * ms, { c0: rnd() < 0.7 ? cw : lin(0xffffff, 4 + 2 * dk), life: rr(0.25, 0.45), g: 0, drag: 2 }); }
        // the cloud in flight: a soft glow at its head, the haze it rides in, and motes shed loose round it, left
        // hanging and fading behind as a short strung-out trail
        addTimed({ t0: t, dur: T, rate: 48 * Math.max(0.5, Q.mult), fn: (tt, f) => {
          const p = at(f);
          P.emit(PR.glow, p[0], p[1], p[2], 0, 0, 0, tt, 1.5, { life: 0.07, c0: lin(0xa0f0d0, 0.7) });
          if (rnd() < 0.35) P.emit(PR.haze, p[0], p[1], p[2], 0, 0.1, 0, tt, 1, { life: 0.4, drag: 0, g: 0, c0: lin(0xb4f0d4, 1.2), add: 0.5 - 0.25 * dk, a: 0.3 + 0.25 * dk, s0: 0.7, s1: 1.1, fin: 0.1, fout: 0.6 });
          for (let i = 0; i < 2; i++) { const o = dir(1), r0 = rr(0.05, 0.4), sp = rr(0.05, 0.3); P.emit(PR.mote, p[0] + o[0] * r0, p[1] + o[1] * r0, p[2] + o[2] * r0, o[0] * sp, o[1] * sp + 0.1, o[2] * sp, tt, rr(1.6, 2.6) * ms, { c0: rnd() < 0.7 ? cw : lin(0xffffff, 4 + 2 * dk), life: rr(0.25, 0.5), g: 0, drag: 1 }); }
        } });
        expectLanding('glimmer', t + T, x2, z2, tid, (X, Z) => glimmerBite(X, landY(X, Z, tid), Z));
        break;
      }
      case 'arc': arcShot(m, hit, tg, t, muzReal && !!(ctx.ownFlash && ctx.ownFlash(aid))); break;
      case 'dragonfire': case 'breath': breath(sh, w, m, hit, tg); break;
      // the Behemoth's foot comes down in front of it, between it and its target (the shock at the target's own feet
      // was hidden under the target's body); the ring still reaches the splash radius round the target
      case 'stomp': { const sp = (unitData(sh && sh.kind) || {}).splash || 1, fr = sh ? Math.min(d, (sh.r || 1) + 0.25) : d;
        const fx0 = sh ? sh.x + ca * fr : x2, fz0 = sh ? sh.z + sa * fr : z2;
        groundShock(fx0, fz0, sp + Math.max(0, d - fr) * 0.8, t, ang); break; }
      default: {
        // a blow lands on the near side of the target's body, not at its middle (inside a hull its marks were hidden)
        const te = tid != null ? ent(tid) : null, tr = te ? (te.r || 0.3) : 0.25, back = Math.min(tr * 0.8, d * 0.5);
        const hb = [hit[0] - ca * back, te && te.h ? Math.max(hit[1], (te.y !== undefined ? te.y : gyT) + te.h * 0.7) : hit[1], hit[2] - sa * back];
        melee(w, sh, m, hb, tg); break;
      }
    }
  }
  function melee(w, sh, m, hit, tg) {
    const t = now + 0.02, [x, y, z] = hit;
    // (the Veilblade's cut and the Thornspear's thrust are their own strokes below: a swipe across them made a cross)
    if (!sh || (sh.kind !== 'veilblade' && sh.kind !== 'sentinel')) slash(sh, x, y, z, w, t);
    if (w === 'wrench') { sparks(x, y, z, 3, t, C.steelSpark, 0.5); P.emit(PR.glint, x, y, z, 0, 0, 0, t, 0.25, { c0: lin(0xc8e0ff, 4) }); return; }
    if (w === 'sting') {
      // the hornets' spear: nine stings, one after another at its point, each a pinprick of light where it goes in
      // (sparks off armour, a puff off anything else) after a short dark dart down the line of the dive; no projectile
      const a0 = sh ? Math.atan2(z - sh.z, x - sh.x) : rnd() * TAU, ux = Math.cos(a0), uz = Math.sin(a0);
      for (let i = 0; i < 9; i++) {
        const ti = t + i * 0.035 + rnd() * 0.02, o = (rnd() - 0.5) * 0.35, sx = x - ux * 0.12 - uz * o, sz = z - uz * 0.12 + ux * o, sy = y + rr(-0.15, 0.2);
        P.emit(PR.tracer, sx - ux * 0.5, sy + 0.45, sz - uz * 0.5, ux * 6, -5.4, uz * 6, ti - 0.08, 0.35, { life: 0.08, c0: lin(0x3a2a10, 1), add: 0, a: 0.9, streak: 0.04 });
        P.emit(PR.glint, sx, sy, sz, 0, 0, 0, ti, 0.3, { c0: lin(0xfff0b0, 5), life: 0.12 });
        if (tg.mat === 'metal') sparks(sx, sy, sz, 1, ti, lin(0xffe0a0, 6), 0.35);
        else if (i % 2) P.emit(PR.smokeLight, sx, sy, sz, 0, 0.3, 0, ti, 0.25, { a: 0.4, life: 0.4 });
      }
      return;
    }
    if (w === 'talon') { roc(sh, x, y, z, tg, t); return; }
    if (w === 'gore') {
      // the Boar's gore: the tusks hooking up through the target (two pale strokes rising), a heavy hit, and the charge's
      // weight in the ground: a shock at the target and earth thrown back from its forefeet
      const a0 = sh ? Math.atan2(z - sh.z, x - sh.x) : rnd() * TAU;
      for (const sk of [-1, 1]) P.emit(PR.tracer, x - Math.cos(a0) * 0.3 + Math.sin(a0) * sk * 0.08, y - 0.15, z - Math.sin(a0) * 0.3 - Math.cos(a0) * sk * 0.08, Math.cos(a0) * 4, 5, Math.sin(a0) * 4, t + (sk > 0 ? 0.03 : 0), 0.7, { life: 0.09, c0: lin(0xfff4e0, 3), streak: 0.06 });
      impact(x, y, z, tg.mat, 0.7, t);
      groundShock(x, z, 0.75, t, a0, 0.7);
      if (sh) { const gx = sh.x + Math.cos(a0) * (sh.r || 0.6) * 0.5, gz = sh.z + Math.sin(a0) * (sh.r || 0.6) * 0.5; groundBurst(gx, gz, 0.3, t - 0.05);
        for (let i = 0, k = n(6); i < k; i++) { const sp = rr(1.5, 3); P.emit(PR.clod, gx, H(gx, gz) + 0.05, gz, -Math.cos(a0) * sp + (rnd() - 0.5), rr(1.5, 3), -Math.sin(a0) * sp + (rnd() - 0.5), t - 0.05, 1, { gy: H(gx, gz) }); } }
      return;
    }
    if (w === 'bite') {
      // the lunge: a kick of earth (or snow) under the biter's forefeet, and the jaws' snap as a pale glint
      impact(x, y, z, tg.mat || 'flesh', 0.3, t);
      if (sh && !sh.air) { const gx = sh.x + (x - sh.x) * 0.3, gz = sh.z + (z - sh.z) * 0.3; groundBurst(gx, gz, 0.14, t - 0.02); }
      P.emit(PR.glint, x, y + 0.05, z, 0, 0, 0, t, 0.3, { c0: lin(0xfff0e0, 4), life: 0.05 });
      return;
    }
    const kind = sh && sh.kind;
    if (kind === 'veilblade') {
      // the cut: one curved ribbon of pale violet light where her sabre passed (fx/swoosh.js), swept with the blade and
      // gone just behind it: the stroke is drawn in 0.09 s and each part of it glows 0.12 s after the edge has passed
      // (about a fifth of a second in all, four or five frames of light at the game's camera). It follows her clip's
      // own cut (anim/humanoid.js, BLADES attack): the sabre always falls from high at her right to low at her left,
      // the body turning through it, so the ribbon runs round her along a circle through the target, from her right
      // side and above her shoulder to her left side and below her hip. (It was two straight strokes crossed and held
      // a third of a second; the owner, 30 Dec: "it persists too long and feels to straight".)
      const a0 = sh ? Math.atan2(z - sh.z, x - sh.x) : rnd() * TAU, gy = H(x, z);
      // (her own height: the blade comes down from above her right shoulder to below her left hip, about her middle
      // where it meets the target; the target's height does not move it, over a Steam Walker's top it hung in the air)
      const fy = sh && sh.y !== undefined ? sh.y : gy, hh = sh && sh.h ? Math.min(1.2, sh.h) : 0.8, top = fy + hh * 1.1, bot = Math.max(gy + 0.1, fy + hh * 0.25);
      const R = sh ? Math.max(0.4, Math.min(1, Math.hypot(x - sh.x, z - sh.z))) : 0.7, ox = x - Math.cos(a0) * R, oz = z - Math.sin(a0) * R;
      // (+ is her right: facing a0, her right hand is at (-sin a0, cos a0), the turn toward larger angles)
      const A0 = 1.2, A1 = -1.0, W = 0.24 * SS, sweep = 0.09, glow = 0.12;
      SW.add((f) => {
        const a = a0 + A0 + (A1 - A0) * f, ca = Math.cos(a), sa = Math.sin(a);
        const yo = top + (bot - top) * (f * f * (3 - 2 * f));
        const w = W * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, f * 1.15)));
        const ro = R + 0.1, ri = ro - w;
        return [[ox + ca * ri, yo + w * 0.3, oz + sa * ri], [ox + ca * ro, yo, oz + sa * ro]];
      }, { t0: t - 0.03, sweep, glow, c: lin(0xc4b2ff, 1.45), a: 1, taper: 0.6, head: 2 });
      // a glint where the edge meets the target as the stroke passes it, a breath of her shadow and a few motes torn off
      P.emit(PR.glint, x, fy + hh * 0.6, z, 0, 0, 0, t + 0.01, 0.5, { c0: lin(0xe8e0ff, 5), life: 0.07 });
      const px = -Math.sin(a0), pz = Math.cos(a0);
      for (let i = 0, k = n(3); i < k; i++) P.emit(PR.smokeLight, x, y + 0.1, z, -px * rr(0.4, 1.2) + Math.cos(a0) * rr(0.2, 0.6), rr(0.1, 0.4), -pz * rr(0.4, 1.2) + Math.sin(a0) * rr(0.2, 0.6), t + 0.03, 0.6, { c0: lin(0x4a3a6a), c1: lin(0x8a7ab0), a: 0.35, life: 0.35 });
      for (let i = 0, k = n(4); i < k; i++) { const d = dir(1); P.emit(PR.mote, x, fy + hh * 0.6, z, d[0] * 1.2 - px * 1.2, d[1] * 0.6 + 0.3, d[2] * 1.2 - pz * 1.2, t + 0.03, 0.6, { c0: C.feyViolet, life: rr(0.25, 0.4) }); }
    }
    if (kind === 'sprig') { impact(x, y, z, tg.mat, 0.15, t); return; }
    if (kind === 'sentinel') {
      // the Thornspear's thrust: a pale line driving along the spear into the target, held a moment, and a sharp hit
      const a0 = sh ? Math.atan2(z - sh.z, x - sh.x) : rnd() * TAU, L = 0.75 * SS;
      P.emit(PR.beam, x - Math.cos(a0) * L, y + 0.05, z - Math.sin(a0) * L, Math.cos(a0) * (L + 0.15), -0.05, Math.sin(a0) * (L + 0.15), t, 0.9 * SS, { life: 0.12, c0: lin(0xfff8e8, 2.5) });
      P.emit(PR.glint, x, y, z, 0, 0, 0, t + 0.02, 0.5 * SS, { c0: lin(0xffffff, 5), life: 0.07 });
      impact(x, y, z, tg.mat || 'metal', 0.4, t + 0.02);
      return;
    }
    impact(x, y, z, tg.mat || 'metal', 0.25, t);
  }
  // the Roc's strike. On a flying target, a raking pass (feathers, the target's own hit); on the ground, the stoop:
  // wind streaks coming down onto the spot, the downdraught blowing a ring of dust (snow, leaves) out from it, the
  // talons' hit and a scatter of feathers
  function roc(sh, x, y, z, tg, t) {
    const gy = H(x, z), gx = sh ? sh.x : x, gz = sh ? sh.z : z;
    for (let i = 0, k = n(4); i < k; i++) P.emit(PR.feather, x, y + 0.2, z, (rnd() - 0.5) * 2, rr(0.5, 1.5), (rnd() - 0.5) * 2, t + rnd() * 0.1, 1, { gy });
    if (tg.air) { impact(x, y, z, tg.mat || 'flesh', 0.4, t); return; }
    for (let i = 0; i < 3; i++) {
      const ox = (rnd() - 0.5) * 0.6, oz = (rnd() - 0.5) * 0.6, sy = y + 2.2, T = 0.1;
      P.emit(PR.tracer, gx * 0.5 + x * 0.5 + ox, sy, gz * 0.5 + z * 0.5 + oz, (x + ox * 0.3 - (gx * 0.5 + x * 0.5 + ox)) / T, (y + 0.4 - sy) / T, (z + oz * 0.3 - (gz * 0.5 + z * 0.5 + oz)) / T, t - 0.1 + i * 0.02, 0.7, { life: T, c0: lin(0xf0f4ff, 1.6), streak: 0.06 });
    }
    const surf = surfaceAt(x, z), dc = surf === 'snow' ? lin(0xe8eef6) : surf === 'sand' ? lin(0xc8b088) : lin(0x9a8a6a);
    for (let i = 0, k = n(12); i < k; i++) { const a = i / k * TAU + rnd() * 0.3, sp = rr(2.5, 4); P.emit(PR.dust, x + Math.cos(a) * 0.4, gy + 0.08, z + Math.sin(a) * 0.4, Math.cos(a) * sp, rr(0.1, 0.4), Math.sin(a) * sp, t + 0.02, rr(0.7, 1), { gy, c0: dc, a: 0.45 }); }
    P.emit(PR.ringGlow, x, gy + 0.04, z, 0, 0, 0, t, 1, { s0: 0.4, s1: 2.6, c0: lin(0xd8d0c0, 0.25), life: 0.35 });
    impact(x, y, z, tg.mat || 'flesh', 0.5, t + 0.02);
  }
  // the swipe of a melee blow, so it reads from above: two or three short curved strokes of pale light across the
  // target, at right angles to the attacker's line and bowed toward it as a claw or blade sweeps (claws three, blades
  // and spears one or two), each drawn in a twentieth of a second and gone a moment later (fx/swoosh.js). (They were
  // straight streaks held a tenth of a second: the owner found the Veilblade's like it "too straight" and too long.)
  function slash(sh, x, y, z, w, t) {
    const a0 = sh ? Math.atan2(z - sh.z, x - sh.x) : rnd() * TAU, ca = Math.cos(a0), sa = Math.sin(a0), px = -sa, pz = ca;
    const k = w === 'bite' || w === 'melee' && sh && sh.kind === 'spider' ? 3 : w === 'gore' || w === 'sting' ? 1 : 2;
    const col = w === 'sting' ? lin(0xe8c0ff, 2.2) : sh && sh.kind === 'sprig' ? lin(0xd8ffe0, 2.2) : lin(0xfff4e0, 2.2);
    const sd = rnd() < 0.5 ? -1 : 1, L = 0.5 * SS, W = 0.09 * SS;
    for (let i = 0; i < k; i++) {
      const o = (i - (k - 1) / 2) * 0.13, y0 = y + 0.2 + (rnd() - 0.5) * 0.15 + i * 0.04;
      SW.add((f) => {
        const s = (f - 0.5) * L * sd, b = 0.16 * (1 - (2 * f - 1) * (2 * f - 1)), fx = x + ca * (o - b) + px * s, fz = z + sa * (o - b) + pz * s, fy = y0 + 0.12 - 0.24 * f;
        const w2 = W * (0.4 + 0.6 * Math.sin(Math.PI * f));
        return [[fx - ca * w2, fy + w2 * 0.4, fz - sa * w2], [fx, fy, fz]];
      }, { t0: t + i * 0.025, sweep: 0.045, glow: 0.07, c: col, a: 0.9, taper: 0.7, head: 1.5 });
    }
  }
  function acidSplash(x, y, z, size, t, tg) {
    const gy = H(x, z);
    // (a small wet splash: dark green drops, a wisp of fume, a brief green flash the size of the glob)
    for (let i = 0, k = n(5 + size * 4); i < k; i++) { const d = dir(0.8), sp = rr(1.2, 3) * (0.5 + size * 0.7); P.emit(PR.drop, x, y, z, d[0] * sp, d[1] * sp * 1.2, d[2] * sp, t, 1, { c0: rnd() < 0.6 ? C.bog : C.acidLit, gy }); }
    for (let i = 0, k = n(2); i < k; i++) P.emit(PR.steam, x + (rnd() - 0.5) * 0.25, y, z + (rnd() - 0.5) * 0.25, 0, 0.4, 0, t + 0.05 + rnd() * 0.3, 0.4, { c0: lin(0xb8d890), c1: lin(0xd0e4b8), a: 0.35, gy });
    flash(x, y, z, 0.3 + size * 0.3, lin(0x70d020, 3), t, 0.06);
    pool(x, z, 0.6 + size, lin(0x60c020, 0.45), 0.3, t, gy);
    if (!tg || tg.ground || !tg.mat) DC.add(DTILE.ACID, x, z, rr(0.6, 0.9), rnd() * TAU, t, 9, { glow: 0.5, glowT: 3, glowC: lin(0x90ff40), fout: 3 });
    // on a body on the ground, what runs off it pools at its feet now and then (smaller, a little later): in a fight
    // nearly every gob hits a unit, and the venom never showed on the ground
    else if (!tg.air && rnd() < 0.5) DC.add(DTILE.ACID, x + (rnd() - 0.5) * 0.4, z + (rnd() - 0.5) * 0.4, rr(0.4, 0.6), rnd() * TAU, t + 0.3, 7, { glow: 0.45, glowT: 2.5, glowC: lin(0x90ff40), fin: 0.4, fout: 3 });
  }
  function witchBurst(x, y, z, r, t) {
    const gy = H(x, z);
    flash(x, y + 0.2, z, 1, lin(0xd8f0ff, 4), t, 0.08);
    pool(x, z, 3.5, lin(0x80c8ff, 1.2), 0.6, t, gy);
    for (let i = 0, k = n(16); i < k; i++) { const d = dir(1), sp = rr(1, 3.5); P.emit(PR.mote, x, y, z, d[0] * sp, d[1] * sp, d[2] * sp, t, 1, { c0: rnd() < 0.5 ? C.feyViolet : C.witch }); }
    for (let i = 0, k = n(5); i < k; i++) { const d = dir(1), sp = rr(0.6, 1.6); P.emit(PR.fire, x, y + 0.1, z, d[0] * sp, d[1] * sp, d[2] * sp, t, 0.6, { c0: lin(0xc0f0d0, 5), c1: lin(0x2a70a0, 0.8) }); }
    P.emit(PR.ringGlow, x, gy + 0.04, z, 0, 0, 0, t, 1, { s0: 0.4, s1: r * 4, c0: lin(0xb0e8ff, 2.5), life: 0.45 });
    if (y - gy < 0.8) DC.add(DTILE.SCORCH2, x, z, r * 1.6, rnd() * TAU, t, 18, { col: lin(0x607890), glow: 0.9, glowT: 2.5, glowC: lin(0x60c0ff), alpha: 0.7 });
  }
  // The Elder Dragon's breath: a jet of fire out of its mouth to the target, the Flame Trooper's jet made bigger,
  // hotter and longer, lasting most of a second (a single puff was never caught in a frame in play), its root read from
  // the model's muzzle socket at every step (the head moves, and the model's flying height is not fixed), with the
  // ground burning where it lands. 'breath' is the landed one (heavier), 'dragonfire' the one from the air.
  function breath(sh, w, m0, hit, tg) {
    const big = w === 'breath', id = sh && sh.id, real = muzReal, J = big ? 2.2 : 1.8, dur = big ? 0.95 : 0.8, gyT = H(hit[0], hit[2]);
    let m = m0;
    const step = (tt, f) => {
      if (id != null && ctx.muzzle && real) { const mm = ctx.muzzle(id, w); if (mm) m = mm; }
      const dx = hit[0] - m[0], dy = hit[1] - m[1], dz = hit[2] - m[2], d3 = Math.hypot(dx, dy, dz) + 1e-3, ux = dx / d3, uy = dy / d3, uz = dz / d3;
      const K = 2.2, Tr = 0.12, need = d3 * K / (1 - Math.exp(-K * Tr));      // (reaching the target as the burn is dealt: at 0.34 s it came a third of a second late)
      P.emit(PR.glow, m[0], m[1], m[2], 0, 0, 0, tt, 0.9 * J, { c0: lin(0xffb050, 3), life: 0.08 });
      // the rod: white-hot streaks out of the mouth
      for (let i = 0; i < 2; i++) { const s0 = (rnd() - 0.5) * 0.06, sp = need * rr(0.95, 1.05); P.emit(PR.jet, m[0], m[1], m[2], (ux - uz * s0) * sp, uy * sp + rr(0, 0.3), (uz + ux * s0) * sp, tt + rnd() * 0.02, rr(0.9, 1.1) * J, { gy: gyT, c0: lin(0xfff8e0, 5) }); }
      // the tongues rolling out wider and redder
      for (let i = 0; i < 3; i++) { const spr = (rnd() - 0.5) * (big ? 0.3 : 0.22), c = Math.cos(spr), sn = Math.sin(spr), sp = need * rr(0.8, 1.05); P.emit(PR.stream, m[0], m[1], m[2], (ux * c - uz * sn) * sp, uy * sp + rr(-0.2, 0.3), (ux * sn + uz * c) * sp, tt + rnd() * 0.02, rr(0.85, 1.15) * J, { gy: gyT, life: rr(0.45, 0.65) }); }
      // soot off the far half, fire standing where it lands, a pool of light
      if (rnd() < 0.5) { const g = rr(0.5, 1); P.emit(PR.soot, m[0] + dx * g, m[1] + dy * g + 0.3, m[2] + dz * g, ux * 0.4, rr(0.8, 1.4), uz * 0.4, tt + 0.15 + g * 0.2, rr(1, 1.6), { gy: gyT, flags: 20, a: 0.6, life: rr(1, 1.6) }); }
      if (rnd() < 0.6) P.emit(PR.flame, hit[0] + (rnd() - 0.5) * 1.2, gyT + 0.02, hit[2] + (rnd() - 0.5) * 1.2, 0, 0, 0, tt + 0.12, rr(1.4, 2.2) * (big ? 1.3 : 1), { gy: gyT });
      if (rnd() < 0.25) P.emit(PR.ember, hit[0], gyT + 0.3, hit[2], (rnd() - 0.5) * 2, rr(1, 2.5), (rnd() - 0.5) * 2, tt + 0.15, 1.2);
      if (f === 0) pool(m[0] + dx * 0.6, m[2] + dz * 0.6, 2 + d3 * 0.4, lin(0xff7a30, 1), dur, tt);
    };
    step(now, 0);
    addTimed({ dur, rate: 36, fn: step });
    explosion(hit[0], hit[1], hit[2], big ? 1.1 : 0.8, { delay: 0.12, mat: 'none', crater: false, shake: big });
    burningGround(hit[0], hit[2], big ? 1.1 : 0.9, big ? 2.5 : 1.8, now + 0.12);
  }
  // a heavy blow's ground shock ([groundShock]: the Mossback Behemoth's stomp, the Thornback Boar's gore, the
  // Landship's main gun): the hit carried by the ground, for blows whose animation the body hides. A ring of dust
  // racing out to the blow's splash radius R in about a third of a second, a low rolling dust that lingers, a brief
  // warm flash on the ground (stronger by night), pebbles and turf thrown, and a long low scuff along the blow's
  // direction (ang; a dark scrape, no scorch). k scales the throw (the Landship's gun: no stones, the ground only
  // rocks). Timed to the event: the actors land an attack clip's `hit` phase on the shot.
  function groundShock(x, z, R, t, ang, k = 1, stones = true) {
    const s = surfaceAt(x, z) || 'earth', gy = H(x, z), nk = shared.uNight.value;
    if (s === 'water') { groundBurst(x, z, R * 0.6, t, s); return; }
    const G = GROUND[s] || GROUND.earth, dc = G.dust;
    // (no flat ring sprite: from above, a pale ring of one colour read as a decal stamped on the ground, not as dust)
    // the racing dust: puffs of the ground's own dust thrown out unevenly to about R, billowing up as they slow
    const dk = (f) => [dc[0] * f, dc[1] * f, dc[2] * f];
    for (let i = 0, m = n(8 + R * 12); i < m; i++) { const a = rnd() * TAU, sp = R * rr(3.2, 6), r0 = R * rr(0.1, 0.3); P.emit(PR.dust, x + Math.cos(a) * r0, gy + rr(0.05, 0.25), z + Math.sin(a) * r0, Math.cos(a) * sp, rr(0.4, 1.1), Math.sin(a) * sp, t + rnd() * 0.05, (0.5 + R * 0.6) * rr(0.7, 1.35) * Math.sqrt(k), { gy, drag: 3.5, c0: dk(rr(0.85, 1.15)), c1: dk(1.05), a: rr(0.6, 0.8), life: rr(0.9, 1.4), s1: 1.8 }); }
    // the slow roll behind it: thicker billows of the same dust, some rising a little, lingering
    for (let i = 0, m = n(4 + R * 5); i < m; i++) { const a = rnd() * TAU, r0 = R * rr(0.15, 0.8), sp = rr(0.3, 0.9); P.emit(PR.dust, x + Math.cos(a) * r0, gy + rr(0.1, 0.4), z + Math.sin(a) * r0, Math.cos(a) * sp, rr(0.15, 0.6), Math.sin(a) * sp, t + 0.05 + rnd() * 0.15, (0.8 + R * 0.6) * rr(0.8, 1.3) * Math.sqrt(k), { gy, drag: 2, c0: dk(0.9), a: 0.55, life: 1.6 + R * 0.5, s1: 2 }); }
    // the flash on the ground (a light, not a fire: brief, warm, and only a glimmer by day)
    P.emit(PR.pool, x, gy + 0.05, z, 0, 0, 0, t, R * 1.9, { c0: lin(0xffdcb0, (0.2 + 0.65 * nk) * k), life: 0.13, gy });
    P.emit(PR.flash, x, gy + 0.12, z, 0, 0, 0, t, (0.35 + R * 0.35) * k, { c0: lin(0xfff0d8, 1.4), life: 0.06 });
    if (stones) { debris(x, gy + 0.08, z, (4 + R * 8) * k, 'turf', t, 0.55 + R * 0.3, G.clod, 2.5); groundBurst(x, z, R * 0.5 * k, t, s); }
    // the scuff: long and low along the blow, dark, no burn (none for a gun's blast, which strikes nothing: from above
    // it read as a black ring under the barrel)
    if (stones) DC.add(DTILE.CRATER, x + Math.cos(ang) * R * 0.25, z + Math.sin(ang) * R * 0.25, R * 0.9, -ang - Math.PI / 2, t, 18, { sz: R * 2.2, alpha: 0.3 * Math.min(1, k + 0.3), fout: 6 });
    shake(x, gy, z, (0.015 + R * 0.025) * k);
  }
  // a heavy shell's earth: a column of soil and turf thrown up out of the crater, dark and solid at first, falling back
  // round it in a ring of clods while the fine dust hangs (the ground's own colour)
  function earthColumn(x, z, r, t) {
    const s = surfaceAt(x, z) || 'earth'; if (s === 'water') return;
    const G = GROUND[s] || GROUND.earth, gy = H(x, z), dk = [G.clod[0] * 1.3, G.clod[1] * 1.3, G.clod[2] * 1.3];
    for (let i = 0, m = n(5 + r * 6); i < m; i++) { const [fx, fz] = flat(), o = rnd() * r * 0.25; P.emit(PR.dust, x + fx * o, gy + 0.1, z + fz * o, fx * rr(0.3, 1.2), rr(3.5, 6.5) * Math.sqrt(r), fz * rr(0.3, 1.2), t + rnd() * 0.06, (0.32 + r * 0.25) * rr(0.8, 1.2), { gy, c0: dk, c1: G.dust, a: 0.85, g: -6, drag: 1.2, life: rr(0.75, 1.05), fout: 0.35 }); }
    for (let i = 0, m = n(10 + r * 10); i < m; i++) { const d = dir(0.35), sp = rr(3.5, 7) * Math.sqrt(r); P.emit(PR.clod, x, gy + 0.1, z, d[0] * sp * 0.5, d[1] * sp, d[2] * sp * 0.5, t + rnd() * 0.08, 1 + r * 0.6, { c0: G.clod, gy, life: rr(1, 1.6) }); }
    debris(x, gy + 0.1, z, 4 + r * 6, 'turf', t, 0.9 + r * 0.4, G.clod, 3 + r);
    // a little fine dust left over the crater, thin and gone in a couple of seconds (it hung for four, two tiles
    // wide, and hid the units it fell on)
    for (let i = 0, m = n(1 + r); i < m; i++) { const [fx, fz] = flat(), o = rnd() * r * 0.5; P.emit(PR.dust, x + fx * o, gy + 0.3 + rnd() * r * 0.5, z + fz * o, fx * 0.3, rr(0.1, 0.3), fz * 0.3, t + rr(0.5, 0.8), (0.6 + r * 0.4), { gy, c0: paleDust(G.dust), a: 0.28, life: rr(1.4, 2), drag: 1.5 }); }
  }
  // flak: shells set to burst in the air near an aircraft: a hard flash and a black ball of smoke that hangs
  function flakBurst(x, y, z, t, k = 1) {
    flash(x, y, z, 0.8 * k, lin(0xffc070, 4), t, 0.05);
    sparks(x, y, z, 4 * k, t, null, 0.9, 1);
    for (let i = 0, m = n(3); i < m; i++) { const d = dir(2); P.emit(PR.smoke, x + d[0] * 0.15, y + d[1] * 0.15, z + d[2] * 0.15, d[0] * 0.8, d[1] * 0.5, d[2] * 0.8, t + 0.02, 0.85 * k, { c0: lin(0x161412), c1: lin(0x3a3632), a: 0.85, life: rr(1.6, 2.4), g: 0.05, drag: 3, flags: 0 }); }
  }
  // the Colossus's Great Bombard, the biggest gun in the game: a long tongue of fire and smoke out of the barrel, a
  // pressure ring racing over the ground under it, a shell you can follow, and at the far end a blast with a crater,
  // a column of earth and a shock that rolls out wide
  function bombard(sh, m, hit, ang, t, T) {
    const ca = Math.cos(ang), sa = Math.sin(ang), gyM = H(m[0], m[2]), gyT = H(hit[0], hit[2]);
    flash(m[0] + ca * 0.9, m[1], m[2] + sa * 0.9, 1.5, lin(0xffc070, 4), t, 0.08);
    P.emit(PR.glow, m[0] + ca * 1.2, m[1], m[2] + sa * 1.2, 0, 0, 0, t, 2.6, { c0: lin(0xff9a50, 1.3), life: 0.2 });
    pool(m[0] + ca * 2.5, m[2] + sa * 2.5, 4, lin(0xffa050, 0.6), 0.2, t, gyM);
    for (let i = 0, k = n(14); i < k; i++) { const spr = (rnd() - 0.5) * 0.22, sp = rr(9, 16); P.emit(PR.jet, m[0] + ca * 0.3, m[1], m[2] + sa * 0.3, Math.cos(ang + spr) * sp, rr(-0.3, 0.6), Math.sin(ang + spr) * sp, t + rnd() * 0.06, rr(2.5, 4), { gy: gyM, drag: 3, life: rr(0.28, 0.42), streak: 0.07 }); }
    for (let i = 0, k = n(8); i < k; i++) { const spr = (rnd() - 0.5) * 0.5, sp = rr(3, 8); P.emit(PR.fire, m[0] + ca * 0.5, m[1], m[2] + sa * 0.5, Math.cos(ang + spr) * sp, rr(0, 1), Math.sin(ang + spr) * sp, t + rnd() * 0.05, rr(1.4, 2.2), { drag: 4.5 }); }
    for (let i = 0, k = n(16); i < k; i++) { const spr = (rnd() - 0.5) * 0.7, sp = rr(2, 9); P.emit(PR.smoke, m[0] + ca * 0.6, m[1], m[2] + sa * 0.6, Math.cos(ang + spr) * sp, rr(0.1, 0.9), Math.sin(ang + spr) * sp, t + 0.03 + rnd() * 0.1, rr(1.2, 2), { gy: gyM, drag: 2.6, flags: 20, life: rr(3, 5) }); }
    // the pressure ring: the grass flattened in a ring of pale dust racing out under the muzzle
    P.emit(PR.shock, m[0] + ca * 1.2, gyM + 0.05, m[2] + sa * 1.2, 0, 0, 0, t, 1, { s0: 0.6, s1: 11, life: 0.45, a: 0.75, c0: lin(0xe8e0cc) });
    groundShock(m[0] + ca * 1.4, m[2] + sa * 1.4, 2.6, t, ang, 1, false);
    // the shell: a dark slug in a hot glow with a heat streak, and a thick trail
    const d3 = Math.hypot(hit[0] - m[0], hit[1] - m[1], hit[2] - m[2]), d = Math.hypot(hit[0] - m[0], hit[2] - m[2]);
    // (T: the simulation's flight, simFlight; the far end's blast is drawn here whole, so its boom is taken with nothing
    // more to add)
    const L = lob(m, hit, T, d * 0.06);
    expectLanding('cannon', t + T, hit[0], hit[2], null, () => {});
    P.emit(PR.shell, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 2.6, { life: T, g: L.g });
    P.emit(PR.hot, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 1.4, { life: T, g: L.g, c0: lin(0xffa040, 4) });
    P.emit(PR.tracer, m[0], m[1], m[2], L.v[0], L.v[1], L.v[2], t, 3, { life: T, g: L.g, c0: lin(0xffa040, 4), streak: 0.04 });
    trailAlong(PR.trail, L.at, T, 0.012, t, 1.1, { a: 0.6, life: rr(1.6, 2.2), s1: 1.1 });
    // the far end: the biggest blast, its crater, the earth and a second, slower shock rolling out
    const R = 2.2, tH = t + T;
    // a white-hot core for the first quarter second, then a ring of debris thrown low and wide, before the cloud
    flash(hit[0], gyT + 0.8, hit[2], 4.5, lin(0xfff0c8, 4), tH, 0.12);
    P.emit(PR.glow, hit[0], gyT + 0.6, hit[2], 0, 0, 0, tH, 6, { c0: lin(0xffc070, 3), life: 0.28 });
    for (let i = 0, k = n(7); i < k; i++) { const d = dir(1), sp = rr(1.5, 4); P.emit(PR.fire, hit[0] + d[0] * 0.3, gyT + 0.4 + Math.abs(d[1]) * 0.4, hit[2] + d[2] * 0.3, d[0] * sp, Math.abs(d[1]) * sp, d[2] * sp, tH + rnd() * 0.04, rr(2.2, 3.2), { c0: lin(0xffe0a0, 4), life: rr(0.2, 0.3) }); }
    for (let i = 0, k = n(26); i < k; i++) { const a = i / k * TAU + rnd() * 0.2, sp = rr(6, 10); DB.add(hit[0], gyT + 0.3, hit[2], Math.cos(a) * sp, rr(1.5, 3.5), Math.sin(a) * sp, tH + rnd() * 0.04, rr(3, 4.5), [rr(0.1, 0.2), rr(0.06, 0.12), rr(0.08, 0.16)], rr(4, 12), lin(pick([0x5a4632, 0x6e6a60, 0x4a3a2a, 0x3a3634])), gyT, { bounce: 0.25 }); }
    for (let i = 0, k = n(30); i < k; i++) { const a = rnd() * TAU, sp = rr(5, 9); P.emit(PR.clod, hit[0], gyT + 0.2, hit[2], Math.cos(a) * sp, rr(1, 3), Math.sin(a) * sp, tH, 1.4, { gy: gyT, life: rr(0.8, 1.2) }); }
    explosion(hit[0], gyT + 0.1, hit[2], R, { delay: T, shake: false });
    earthColumn(hit[0], hit[2], R, t + T);
    groundShock(hit[0], hit[2], R * 1.6, t + T + 0.05, ang, 1.2, true);
    P.emit(PR.shock, hit[0], gyT + 0.06, hit[2], 0, 0, 0, t + T + 0.15, 1, { s0: 2, s1: 16, life: 1.1, a: 0.5, c0: lin(0xd8ccb0) });
    groundMark(DTILE.CRATER, hit[0], hit[2], R * 1.2, t + T, 50, { alpha: 0.8, fout: 16 });
    shake(m[0], m[1], m[2], 0.06);
    shake(hit[0], gyT, hit[2], 0.22, t + T);
  }
  function stomp(x, z, r, t = now) {
    const gy = H(x, z);
    // the Behemoth's slam: the ground shock of its blows (groundShock) at the ability's own reach, then the wide ring
    groundShock(x, z, r * 0.8, t, rnd() * TAU, 1.2);
    // (the wide ring is dust of the ground's colour with volume, thrown unevenly: a pale flat ring read as a decal)
    const dc = (GROUND[surfaceAt(x, z)] || GROUND.earth).dust;
    for (let i = 0, m = n(10 + r * 8); i < m; i++) { const a = rnd() * TAU, sp = rr(2, 4.2) * (0.5 + r); P.emit(PR.dust, x + Math.cos(a) * 0.3, gy + rr(0.1, 0.3), z + Math.sin(a) * 0.3, Math.cos(a) * sp, rr(0.4, 1.2), Math.sin(a) * sp, t + rnd() * 0.06, (0.6 + r * 0.6) * rr(0.75, 1.3), { gy, drag: 3.5, c0: [dc[0] * rr(0.85, 1.1), dc[1] * rr(0.85, 1.1), dc[2] * rr(0.85, 1.1)], a: 0.7, life: rr(1, 1.5), s1: 1.9 }); }
    groundBurst(x, z, r * 0.8, t);
    groundMark(DTILE.CRATER, x, z, r * 1.2, t, 14, { alpha: 0.4, fout: 5 });
    shake(x, gy, z, 0.04);
  }

  // ===================================================================================================================
  // spells, abilities and other events
  // ===================================================================================================================
  const timed = [];          // effects with a duration that spawn as they go (storms, blight, burning ground...)
  function addTimed(o) { o.t0 = o.t0 === undefined ? now : o.t0; o.acc = 0; timed.push(o); return o; }
  const storms = [], marks = new Map(), pings = [];
  let fields = [];
  function castFlourish(e, ab) {
    const x = e.x, z = e.z, y = (e.y !== undefined ? e.y : H(x, z)), h = e.h || heightOf(e.kind), court = facOf(e.kind) === 'court';
    const c = court ? (ab === 'lightning' ? lin(0xb8d0ff, 5) : C.fey) : C.brass;
    for (let i = 0, k = n(8); i < k; i++) { const a = rnd() * TAU, r = rr(0.2, 0.45); P.emit(PR.mote, x + Math.cos(a) * r, y + rr(0.1, h), z + Math.sin(a) * r, -Math.sin(a) * 0.8, rr(0.5, 1.4), Math.cos(a) * 0.8, now + rnd() * 0.15, 1, { c0: c }); }
    P.emit(PR.glow, x, y + h * 0.75, z, 0, 0, 0, now, 0.9, { c0: c, life: 0.4 });
    P.emit(PR.ringGlow, x, y + 0.04, z, 0, 0, 0, now, 1, { tile: court ? TILE.RUNE : TILE.GEAR, s0: 1.4, s1: 1.7, c0: court ? lin(0xb8ffb0, 1.5) : lin(0xffc070, 1.2), life: 0.7 });
  }
  // Call Lightning's strike is the event of the storm, so it is drawn to be seen by day over bright grass as well as at
  // night: a white core two to three pixels wide at the game camera (the beam texture's core is about a fifth of its
  // quad once it saturates: 0.45 tiles of quad, 32 px a tile) in a soft cold blue-white glow some fifteen times as wide,
  // forked, held three frames, then an afterimage of the same channel fading over a quarter second, with one quick
  // re-strike down it. The hairline it was (a hundredth of a tile of core) could not be seen against day grass.
  // (white-blue, the colour of a real strike: the glow and its dark edge were violet, and on snow by day, where the
  // white core and glow vanish into the ground, the violet edge band was all that showed: the bolt read violet)
  const BOLT_EDGE = lin(0x1c2534), BOLT_CORE = lin(0xf6f9ff, 6), BOLT_AFTER = lin(0xdce6ff, 1.6), BOLT_GLOW = lin(0x9cb8ff, 0.75);
  function lightningBolt(x, z, k, t = now, r = 1.5) {
    // Restrained (the owner: "much less prominent, I don't want it to take the whole screen"): a thin sharp bolt that
    // comes down out of the air over the storm, brightest near the ground and fading out upward, so the eye reads where
    // it strikes and not a line across the screen; its forks stay inside the storm's circle; a brief small flash and
    // a spark or two where it lands. No light over the whole scene, no shake, no wide glow: the units under it stay
    // readable, and two or three storms at once stay calm.
    const gy = H(x, z), top = gy + STORM_H, nk = shared.uNight.value;
    const beam = (a, b, w, c, t1, life, fout) => P.emit(PR.beam, a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], t1, w, { c0: c, life, fout });
    // the channel: a narrow core (held 0.05 s), a dimmer afterimage, a narrow soft glow; and the re-strike. Each part's
    // brightness falls off with height (f: 1 at the ground, 0 at the top)
    const cw = 2.2 - 0.5 * nk, core = BOLT_CORE.map((v) => v * (0.8 - 0.3 * nk));
    const sn = surfaceAt(x, z) === 'snow', da = (sn ? 0.35 : 0.12) * (1 - nk);
    const seg = (a, b, w, t1, f) => {
      const c = core.map((v) => v * (0.25 + 0.75 * f)), g = BOLT_GLOW.map((v) => v * 0.5 * f);
      if (da > 0.01 && f > 0.3) P.emit(PR.beam, a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], t1, 4 * w, { c0: BOLT_EDGE, a: da * f, add: 0, life: 0.15, fout: 0.3 });
      beam(a, b, cw * w, c, t1, 0.05, 0.85);
      beam(a, b, 1.4 * w, BOLT_AFTER.map((v) => v * 0.6 * f), t1 + 0.04, 0.18, 0);
      beam(a, b, 4 * w, g, t1, 0.1, 0.2);
      beam(a, b, cw * 0.8 * w, c, t1 + 0.11, 0.035, 0.8);   // (the re-strike down the same channel)
    };
    const path = (a, b, steps, jit) => { const pts = [a]; let ox = 0, oz = 0; for (let i = 1; i < steps; i++) { const f = i / steps; ox += (rnd() - 0.5) * jit; oz += (rnd() - 0.5) * jit; ox *= 0.8; oz *= 0.8; pts.push([a[0] + (b[0] - a[0]) * f + ox, a[1] + (b[1] - a[1]) * f + (rnd() - 0.5) * 0.2, a[2] + (b[2] - a[2]) * f + oz]); } pts.push(b); return pts; };
    const w0 = k ? 0.8 : 1;
    const pts = path([x + (rnd() - 0.5) * r * 0.6, top, z + (rnd() - 0.5) * r * 0.6], [x, gy + 0.02, z], 10, 0.6);
    const fh = (p) => clamp(1 - (p[1] - gy) / STORM_H);
    for (let i = 0; i + 1 < pts.length; i++) seg(pts[i], pts[i + 1], w0, t, Math.pow(fh(pts[i]), 1.5));
    // one short fork low down, kept inside the storm's circle
    { const i0 = 6 + Math.floor(rnd() * 2), a = pts[i0], len = rr(0.4, 0.8) * r, ang = rnd() * TAU;
      const bx = x + (a[0] - x) * 0.5 + Math.cos(ang) * len * 0.7, bz = z + (a[2] - z) * 0.5 + Math.sin(ang) * len * 0.7;
      const br = path(a, [bx, Math.max(gy + 0.5, a[1] - len * 0.8), bz], 3, 0.3);
      for (let i = 0; i + 1 < br.length; i++) seg(br[i], br[i + 1], w0 * 0.45 * (1 - i / (br.length + 1)), t, Math.pow(fh(br[i]), 1.5) * 0.7); }
    // where it lands: a brief small flash, a small cold spot of light on the ground (within the storm), a thin ring
    // racing to the storm's edge, a spark or two, a scorch that fades in a few seconds
    flash(x, gy + 0.3, z, k ? 0.6 : 0.8, lin(0xf0f0ff, 3), t, 0.06);
    P.emit(PR.pool, x, gy + 0.04, z, 0, 0, 0, t, Math.min(1.1, r * 0.75), { c0: lin(0xd8e4ff, 1.1 - 0.5 * nk), life: 0.08, gy, fout: 0.5 });
    P.emit(PR.ringGlow, x, gy + 0.05, z, 0, 0, 0, t, 1, { tile: TILE.RING, s0: 0.3, s1: Math.min(1.6, r * 1.05), life: 0.16, c0: lin(0xc8d8ff, 0.5 - 0.25 * nk), glow: 0, fout: 0.2 });
    sparks(x, gy + 0.1, z, k ? 3 : 5, t, lin(0xe0e4ff, 6), 0.8);
    groundBurst(x, z, k ? 0.2 : 0.3, t);
    DC.add(DTILE.SCORCH3, x, z, k ? 0.6 : 0.8, rnd() * TAU, t, 4, { glow: 0.5, glowT: 0.6, glowC: lin(0x90b0ff), alpha: 0.6, fout: 3 });
  }
  function healBeam(a, b, t = now) {
    if (!a || !b) return;
    const ha = a.h || heightOf(a.kind), hb = b.h || heightOf(b.kind);
    const A = [a.x, (a.y !== undefined ? a.y : H(a.x, a.z)) + ha * 0.65, a.z], B = [b.x, (b.y !== undefined ? b.y : H(b.x, b.z)) + hb * 0.5, b.z];
    P.emit(PR.beam, A[0], A[1], A[2], B[0] - A[0], B[1] - A[1], B[2] - A[2], t, 1.4, { c0: lin(0x70ff90, 1.4), life: 0.45 });
    P.emit(PR.beam, A[0], A[1], A[2], B[0] - A[0], B[1] - A[1], B[2] - A[2], t, 0.4, { c0: lin(0xe8ffe8, 4), life: 0.45 });
    for (let i = 0, k = n(5); i < k; i++) { const f = rnd() * 0.3; P.emit(PR.mote, A[0], A[1], A[2], (B[0] - A[0]) * 2.2, (B[1] - A[1]) * 2.2, (B[2] - A[2]) * 2.2, t + f, 0.8, { c0: C.heal, life: 0.4, drag: 0 }); }
    for (let i = 0, k = n(6); i < k; i++) { const a2 = rnd() * TAU, r = rr(0.15, 0.4); P.emit(PR.mote, B[0] + Math.cos(a2) * r, B[1] - hb * 0.4, B[2] + Math.sin(a2) * r, 0, rr(0.6, 1.2), 0, t + 0.1 + rnd() * 0.3, 0.8, { c0: C.heal, tile: TILE.CROSS }); }
  }
  function arc(a, b, t = now, col = lin(0xc8e0ff, 5), life = 0.22) {
    const pts = [a]; for (let i = 1; i < 6; i++) { const f = i / 6; pts.push([a[0] + (b[0] - a[0]) * f + (rnd() - 0.5) * 0.35, a[1] + (b[1] - a[1]) * f + (rnd() - 0.5) * 0.25, a[2] + (b[2] - a[2]) * f + (rnd() - 0.5) * 0.35]); } pts.push(b);
    for (let i = 0; i + 1 < pts.length; i++) { const p = pts[i], q = pts[i + 1]; P.emit(PR.beam, p[0], p[1], p[2], q[0] - p[0], q[1] - p[1], q[2] - p[2], t, 0.5, { c0: col, life }); P.emit(PR.beam, p[0], p[1], p[2], q[0] - p[0], q[1] - p[1], q[2] - p[2], t, 1.8, { c0: lin(0x80b0ff, 1.2), life }); }
    sparks(b[0], b[1], b[2], 4, t, col, 0.6);
  }
  // the 'arc' weapon (the Thornspitter's storm-struck tree, or any shooter): a quick forked bolt from the muzzle to
  // the target, drawn twice with a new jag each time (0.07 s apiece) so it crackles. The bolt has body: a pale core
  // about 0.12 tiles wide in a soft cold blue glow four times as wide (white-blue as the storm's bolts: violet read as a spell) (beam width = 0.1 x scale), few and large jags so
  // it has a shape, one strong fork toward the ground and two short dying branches; a bright knot where it leaves, a
  // hard flash, a burst of sparks and a scorch that glows for a second where it lands, and at night the ground along
  // its path lit for its 0.15 s. Glows are kept low per particle (they add up): eight towers at once do not white
  // out. Unlike the Stormcaller's strikes from the sky it runs across, low; about 60 particles a shot.
  function arcShot(m, hit, tg, t, own) {
    const nk = shared.uNight.value, core = lin(0xf4f8ff, 3.2), glow = lin(0x8cacff, 0.9 + 0.3 * nk);
    const d = Math.hypot(hit[0] - m[0], hit[1] - m[1], hit[2] - m[2]);
    const steps = Math.max(3, Math.min(6, Math.round(d * 0.7))), jit = Math.min(1, 0.3 + d * 0.09);
    const seg = (a, b, w, t1, life) => {
      P.emit(PR.beam, a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], t1, w * 4, { c0: glow, life });
      P.emit(PR.beam, a[0], a[1], a[2], b[0] - a[0], b[1] - a[1], b[2] - a[2], t1, w, { c0: core, life });
    };
    const branch = (a, len, down, w, t1, life, n) => {
      let p = a;
      for (let i = 0; i < n; i++) { const q = [p[0] + (rnd() - 0.5) * len, p[1] - rr(0.3, 1) * down, p[2] + (rnd() - 0.5) * len]; seg(p, q, w * (1 - i / (n + 1)), t1, life); p = q; }
    };
    for (const k of [0, 1]) {
      const t1 = t + k * 0.07, pts = [m];
      for (let i = 1; i < steps; i++) { const f = i / steps, j = jit * Math.sin(f * Math.PI); pts.push([m[0] + (hit[0] - m[0]) * f + (rnd() - 0.5) * j * 2, m[1] + (hit[1] - m[1]) * f + (rnd() - 0.2) * j, m[2] + (hit[2] - m[2]) * f + (rnd() - 0.5) * j * 2]); }
      pts.push(hit);
      for (let i = 0; i + 1 < pts.length; i++) seg(pts[i], pts[i + 1], 1.2, t1, 0.08);
      // the strong fork, from the bolt's first half toward the ground, and two short dying branches
      const pf = pts[1 + Math.floor(rnd() * Math.max(1, Math.floor(steps / 2)))];
      branch(pf, 0.9, Math.max(0.3, (pf[1] - H(pf[0], pf[2])) * 0.5), 0.8, t1, 0.08, 3);
      for (let b = 0; b < 2; b++) branch(pts[1 + Math.floor(rnd() * (steps - 1))], 0.5, 0.3, 0.45, t1, 0.05, 2);
    }
    // the knot where it leaves, unless the model flashes there itself on this shot (ctx.ownFlash: the Stormwarden
    // Oak's gathering point swells and its shot light fires when its attack clip plays; two flashes read as two events)
    if (!own) {
      P.emit(PR.glow, m[0], m[1], m[2], 0, 0, 0, t, 1.1, { c0: lin(0xc4d2ff, 2.2), life: 0.16 });
      P.emit(PR.glint, m[0], m[1], m[2], 0, 0, 0, t, 0.9, { c0: lin(0xf4f0ff, 4), life: 0.08, rot: rnd() * TAU });
    }
    // where it lands: a hard flash, a spark burst, a scorch that glows for a second
    flash(hit[0], hit[1], hit[2], 1.1, lin(0xeef4ff, 4), t, 0.1);
    P.emit(PR.glint, hit[0], hit[1], hit[2], 0, 0, 0, t, 1.2, { c0: lin(0xffffff, 4), life: 0.07, rot: rnd() * TAU });
    sparks(hit[0], hit[1], hit[2], 10, t, lin(0xe8eeff, 6), 0.9);
    const gy = H(hit[0], hit[2]);
    if (!tg || tg.ground || !tg.mat || hit[1] - gy < 0.8) DC.add(DTILE.SCORCH2, hit[0], hit[2], rr(0.45, 0.6), rnd() * TAU, t, 10, { glow: 1, glowT: 1, glowC: lin(0x90a8e8), alpha: 0.6, fout: 4 });
    // light on the ground along its path (it reads by night; by day it is all but gone)
    const lk = 0.12 + 0.75 * nk;
    for (let i = 0; i <= 3; i++) { const f = i / 3, x = m[0] + (hit[0] - m[0]) * f, z = m[2] + (hit[2] - m[2]) * f; P.emit(PR.pool, x, H(x, z) + 0.04, z, 0, 0, 0, t, i === 3 ? 2.6 : 1.9, { c0: lin(0xa0b4ff, lk), life: 0.16, gy: H(x, z) }); }
  }
  function fieldFx(kind, x, z, r) {
    const gy = H(x, z), m = n(kind === 'fieldbreak' ? 28 : kind === 'fieldup' ? 18 : 12);
    for (let i = 0; i < m; i++) {
      const a = rnd() * TAU, rad = r * rr(0.85, 1.1), px = x + Math.cos(a) * rad, pz = z + Math.sin(a) * rad;
      if (kind === 'fieldup') { P.emit(PR.mote, px, gy + rr(0, 0.6), pz, 0, rr(0.6, 1.6), 0, now + rnd() * 0.3, 1, { c0: rnd() < 0.5 ? C.fey : lin(0xe8ffd0, 4) }); if (i % 2) P.emit(PR.leaf, px, gy + 0.2, pz, Math.cos(a) * 0.5, rr(1.5, 3), Math.sin(a) * 0.5, now, 1, { gy }); }
      else if (kind === 'fieldbreak') { const sp = rr(2, 4); P.emit(i % 3 ? PR.splinter : PR.leaf, px, gy + rr(0.2, 1), pz, Math.cos(a) * sp, rr(1, 3), Math.sin(a) * sp, now, 1, { gy }); }
      else P.emit(PR.deadLeaf, px, gy + rr(0.3, 1.2), pz, 0, 0, 0, now + rnd() * 0.5, 1, { gy });
    }
    if (kind === 'fieldbreak') { const path = trampler(x, z, r); for (const f of fields) if (Math.hypot(f.x - x, f.z - z) < 0.5) { f.broke = true; f.brokeT = now; f.end = Math.max(f.end, now + 1.6); f.path = path; }
      P.emit(PR.shock, x, gy + 0.04, z, 0, 0, 0, now, 1, { s0: r * 1.6, s1: r * 2.8, life: 0.4, a: 0.6, c0: lin(0x8a7a52) });
      for (let i = 0, k = n(16); i < k; i++) { const a = rnd() * TAU, sp = rr(1.5, 3.5); P.emit(PR.leaf, x + Math.cos(a) * r, gy + rr(0.3, 1.2), z + Math.sin(a) * r, Math.cos(a) * sp, rr(1.5, 3), Math.sin(a) * sp, now + rnd() * 0.1, 1.3, { gy }); }
      for (let i = 0, k = n(6); i < k; i++) { const a = rnd() * TAU; P.emit(PR.dust, x + Math.cos(a) * r, gy + 0.1, z + Math.sin(a) * r, Math.cos(a), 0.3, Math.sin(a), now, 0.9, { gy }); } debris(x, gy + 0.5, z, 6, 'bough', now, 0.6, null, 3); }
    // the briar bursting out of the ground: soil and clods thrown off its edge as it rises, the dust pale enough to
    // show from above. No glowing ring: any light here (even a faint additive one) read as a bright torus over the
    // briar rising and hid it
    if (kind === 'fieldup') {
      const dk = paleDust((GROUND[surfaceAt(x, z)] || GROUND.earth).dust);
      for (let i = 0, k = n(14 + r * 6); i < k; i++) { const a = i / k * TAU + rnd() * 0.3, sp = rr(1, 2.2), t1 = now + 0.08 + rnd() * 0.25; P.emit(PR.dust, x + Math.cos(a) * r * 0.9, gy + 0.1, z + Math.sin(a) * r * 0.9, Math.cos(a) * sp, rr(0.2, 0.5), Math.sin(a) * sp, t1, rr(0.8, 1.2), { gy, c0: dk, a: 0.55, drag: 3 }); }
      for (let i = 0, k = n(10 + r * 4); i < k; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, sp = rr(1, 2.5); P.emit(PR.clod, x + Math.cos(a) * d, gy + 0.1, z + Math.sin(a) * d, Math.cos(a) * sp, rr(2, 4), Math.sin(a) * sp, now + rnd() * 0.3, 1.2, { gy }); }
    }
  }
  // the massive unit that broke a Thornwall (the nearest one at its edge): its heading and half width, so the briar in
  // its way is crushed along its path and the rest bent aside; null if none is seen (then all is laid outward)
  function trampler(x, z, r) {
    let best = null, bd = 1e9;
    for (const e0 of lastSync) {
      if (e0.isBld || e0.isRes) continue;
      const d0 = DATA.units[e0.kind]; if (!d0 || !(d0.massive || d0.rail) || d0.air) continue;
      const ex = e0.x / PX, ez = e0.y / PX, d = Math.hypot(ex - x, ez - z) - (d0.radius || 1);
      if (d < r + 1.5 && d < bd) { bd = d; best = { e0, ex, ez, rad: d0.radius || 1 }; }
    }
    if (!best) return null;
    // its facing (the snapshot's face, radians in map x, y); without one, toward the field
    let hx = best.e0.face !== undefined ? Math.cos(best.e0.face) : x - best.ex, hz = best.e0.face !== undefined ? Math.sin(best.e0.face) : z - best.ez;
    const L = Math.hypot(hx, hz) || 1;
    return [hx / L, hz / L, best.rad + 0.3];
  }
  function flare(h, x, z, r, dur) {
    const gy = H(x, z), hx = h ? h.x : x, hz = h ? h.z : z, hy = h ? (h.y !== undefined ? h.y : H(hx, hz)) + (h.h || 2) : gy + 2;
    const rise = 0.6, top = [x, gy + 6, z], L = lob([hx, hy, hz], top, rise, 2.5);
    P.emit(PR.hot, hx, hy, hz, L.v[0], L.v[1], L.v[2], now, 0.4, { life: rise, g: L.g, c0: lin(0xfff0c0, 8) });
    trailAlong(PR.trail, L.at, rise, 0.03, now, 0.35, { a: 0.5 });
    trailAlong(PR.spark, L.at, rise, 0.02, now, 1, { life: 0.3 });
    const t1 = now + rise;
    flash(top[0], top[1], top[2], 3, lin(0xfff0d0, 8), t1, 0.15);
    sparks(top[0], top[1], top[2], 20, t1, lin(0xffe0a0, 8), 1.2, 2);
    // the star itself drifts down on its parachute as it burns, lighting a circle the size of what it reveals
    const T = Math.max(1, dur - rise);
    P.emit(PR.hot, top[0], top[1], top[2], 0, -(5.2 / T), 0, t1, 0.45, { life: T, c0: lin(0xfff4d8, 10), g: 0, drag: 0 });
    P.emit(PR.glow, top[0], top[1], top[2], 0, -(5.2 / T), 0, t1, 1.6, { life: T, c0: lin(0xffe0a0, 1.5), g: 0, drag: 0 });
    // (its light on the ground soft and dim, dimmer by night: at 0.3 it lay as a flat beige disc over dark grass)
    const nk = shared.uNight.value;
    P.emit(PR.pool, x, gy + 0.05, z, 0, 0, 0, t1, r * 2.4, { life: T, c0: lin(0xffe0b0, 0.2 - 0.09 * nk), gy });
    addTimed({ dur: T, t0: t1, rate: 12, fn: (tt, f) => { const y = top[1] - 5.2 * f; P.emit(PR.trail, x + (rnd() - 0.5) * 0.05, y + 0.1, z, 0, 0.1, 0, tt, 0.4, { a: 0.35, life: 2 }); } });
  }
  function bloomPatch(x, z, r, dur, t = now) {
    // the Bloom takes the ground: moss and flowers spread out from the middle, each flower opening in turn
    const m = Math.round(r * r * 1.6 * Math.max(0.5, Q.mult));
    for (let i = 0; i < m; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, gy = H(px, pz), tt = t + d / r * 1.6 + rnd() * 0.3;
      DC.add(DTILE.BLOOM, px, pz, rr(0.9, 1.6), rnd() * TAU, tt, dur, { fin: 0.8, fout: 3, alpha: 0.9 });
      for (let k = 0; k < 2; k++) P.emit(PR.petal, px + (rnd() - 0.5) * 0.4, gy + 0.03, pz + (rnd() - 0.5) * 0.4, 0, 0, 0, tt + 0.3, 1, { tile: TILE.FLOWER, life: dur - 0.5, s0: 0.02, s1: rr(0.09, 0.15), g: 0, drag: 0, c0: lin(pick([0xf4f0f8, 0xf8e070, 0xe0a8f0, 0xffffff])), gy });
    }
    for (let i = 0, k = n(20); i < k; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r; P.emit(PR.mote, x + Math.cos(a) * d, H(x, z) + 0.1, z + Math.sin(a) * d, 0, rr(0.4, 1), 0, t + rnd() * 1.5, 1, { c0: C.fey }); }
  }
  // ---- events by name (the snapshot's ev arrays; game.js handleEvent has the same list)
  const EV = {
    shot,
    boom(ev) { const [, x, y, r, w] = ev; const X = x / PX, Z = y / PX;
      // a flying shot's landing (the simulation names the weapon): the impact its drawn flight left for it, or, for one
      // never drawn (fired out of sight), the Glimmerwing's bite or the plain blast
      const fl = w && PSPEED[w] ? landingOf(w, X, Z) : null;
      if (!visible(X, Z)) return;
      if (fl) { fl.land(X, Z); return; }
      if (w === 'glimmer') { glimmerBite(X, landY(X, Z, null), Z); return; }
      // (a Dreadnought's Self-Destruct comes as a boom where the ship is, its fuse run out: the ship's own blast)
      const sd = r / PX >= 2 ? lastSync.find((e0) => e0.kind === 'dreadnought' && e0.ab && e0.ab.fuse && Math.hypot(e0.x / PX - X, e0.y / PX - Z) < 1.5) : null;
      if (sd) { const e = ent(sd.id); sdIds.set(sd.id, now); selfDestruct(e ? e.x : X, e && e.y !== undefined ? e.y : H(X, Z) + 3, e ? e.z : Z, r / PX, ctx.color && sd.owner != null ? lin(ctx.color(sd.owner)) : null, e ? e.face || 0 : 0); return; }
      explosion(X, H(X, Z) + 0.1, Z, Math.max(0.3, r / PX)); },
    blight(ev) {
      // Blight: a low sick miasma that creeps over the ground for the spell's time. Many broad, faint puffs of haze kept
      // inside the radius and hugging the ground (a knee-high layer with soft edges, drifting round slowly), thin
      // wisps curling up out of it, and a few dim spores; under it the ground stained and wet. (Smoke puffs of one
      // green, seen from above, read as green blotches painted on the ground.)
      const [, px, py, pr, dur] = ev, x = px / PX, z = py / PX, r = pr / PX, T = dur / 1000, gy = H(x, z);
      if (!visible(x, z)) return;
      const nk = shared.uNight.value;
      // (the stain: dark, sick ground with a soft ragged edge, then a sallow wet sheen inside it: readable at game zoom as
      // ground that hurts, for both sides, under the haze)
      DC.add(DTILE.SCORCH2, x, z, r * 2.25, rnd() * TAU, now, T + 1, { col: lin(0x1e200a), alpha: 0.75, fin: 1.0, fout: 1.5 });
      DC.add(DTILE.ACID, x, z, r * 1.8, rnd() * TAU, now, T + 1, { col: lin(0x5e6a1a), alpha: 0.6, fin: 1.4, fout: 1.5 });
      const sick = [lin(0x7a8c30), lin(0x5a6a28), lin(0x6a4a6e), lin(0x8a9c3c)];
      const puff = (tt, life, d0) => {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * d0, px2 = x + Math.cos(a) * d, pz2 = z + Math.sin(a) * d, g2 = H(px2, pz2);
        // (it turns slowly about the middle, and the puffs near the edge grow less: the layer's edge stays at r)
        const sw = rr(0.15, 0.3), edge = 1 - 0.45 * d / r;
        P.emit(PR.haze, px2, g2 + rr(0.15, 0.45), pz2, -Math.sin(a) * sw, rr(0.02, 0.08), Math.cos(a) * sw, tt, 1, { c0: pick(sick), a: rr(0.32, 0.46) * (1 - 0.35 * nk), s0: r * 0.55 * edge, s1: r * 0.8 * edge, life, g: 0, drag: 0.6, wind: 0.15, fin: 0.3, fout: 0.45, gy: g2 });
      };
      // the layer rolls in from the middle over the first second, then is kept up
      for (let i = 0, k = n(10 + r * 4); i < k; i++) puff(now + rnd() * 0.8, rr(2.2, 3.2), 0.4 + 0.5 * rnd());
      addTimed({ dur: Math.max(0.5, T - 1.5), rate: (4 + r * 2) * Q.mult, fn: (tt) => puff(tt, rr(2.4, 3.4), 0.85) });
      addTimed({ dur: T - 0.5, rate: 3 + r * 1.5, fn: (tt) => {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.85, px2 = x + Math.cos(a) * d, pz2 = z + Math.sin(a) * d, g2 = H(px2, pz2);
        P.emit(PR.shimmer, px2, g2 + 0.2, pz2, 0, rr(0.45, 0.8), 0, tt, rr(0.8, 1.2), { tile: TILE.WISP, c0: rnd() < 0.6 ? lin(0xa8b860) : lin(0x8a6a90), a: 0.65, s0: 0.55, s1: 1.6, life: rr(1.8, 2.6), g: 0.1, gy: g2 });
        if (rnd() < 0.35) P.emit(PR.mote, px2, g2 + 0.25, pz2, 0, 0.3, 0, tt, 0.6, { c0: lin(0xc8e070, 1.6 * (1 - 0.5 * nk)), gy: g2 });
      } });
    },
    bloomheal(ev) {
      const [, px, py, pr, dur] = ev, x = px / PX, z = py / PX, r = pr / PX, T = dur / 1000, gy = H(x, z);
      if (!visible(x, z)) return;
      // (the pool of green light under it dimmed by night, where the same added light filled the circle like a lamp)
      const nk = shared.uNight.value;
      // (the pool of light kept inside the ring: it reached past it, and over sand the added green read as a yellow stain)
      P.emit(PR.pool, x, gy + 0.05, z, 0, 0, 0, now, r * 1.75, { life: T, c0: lin(0x80ff90, 0.35 * (1 - 0.65 * nk)), gy });
      P.emit(PR.ringGlow, x, gy + 0.05, z, 0, 0, 0, now, 1, { s0: r * 1.7, s1: r * 2.05, life: T, c0: lin(0xc0ffb0, 0.55 * (1 - 0.4 * nk)), tile: TILE.RUNE });
      addTimed({ dur: T, rate: 14 + r * 4, fn: (tt) => { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.9; P.emit(rnd() < 0.7 ? PR.mote : PR.petal, x + Math.cos(a) * d, gy + 0.05, z + Math.sin(a) * d, 0, rr(0.3, 0.9), 0, tt, 1, { c0: rnd() < 0.7 ? C.heal : lin(0xf0f8e0, 3), gy }); } });
    },
    bloomseed(ev) { const [, px, py, pr, dur] = ev, x = px / PX, z = py / PX; if (visible(x, z)) bloomPatch(x, z, pr / PX, dur / 1000); },
    cast(ev) { const e = ent(ev[1]); if (e && visible(e.x, e.z) && ev[2] !== 'stomp') castFlourish(e, ev[2]); },
    mark(ev) { const [, id, dur] = ev; marks.set(id, now + dur / 1000); const e = ent(id); if (e) P.emit(PR.ringGlow, e.x, (e.y !== undefined ? e.y : H(e.x, e.z)) + 0.05, e.z, 0, 0, 0, now, 1, { s0: 2.2, s1: 0.8, c0: lin(0x9ad0ff, 1), life: 0.4 }); },
    // (the storm's warning is drawn by stormFrame, a ring laid on the ground: the flat target ring this drew stood
    // over sloping ground as a white half-disc; 'storm' comes in the same snapshot)
    warn() {},
    storm(ev) {
      // Call Lightning has no cloud (twice it caused trouble: smoke-like by day, a dark disc hiding the units under it at
      // night). Where the storm is shows on the ground: the ground darkens and goes wet, a thin ring of cold light marks
      // its edge (stormFrame), a little rain falls and static crackles low inside it; when it strikes, the bolts.
      const [, px, py, pr, warn, dur] = ev, x = px / PX, z = py / PX, r = pr / PX, gy = H(x, z), W = warn / 1000, D = dur / 1000, T = W + D + 1.2;
      const st = { x, z, r, gy, t0: now, warn: W, dur: D, end: now + T, boltT: -9 };
      storms.push(st);
      if (!visible(x, z)) return;
      DC.add(DTILE.OIL, x, z, r * 2.3, rnd() * TAU, now + W * 0.7, D + W * 0.3 + 3, { col: lin(0x262c36), alpha: 0.45, fin: 0.8, fout: 2.5 });
      // thin rain from just over the units' heads (fine streaks: they never hide a unit), and its splashes
      const fall = 3 / 15;
      addTimed({ dur: D + 0.4, t0: now + W * 0.8, rate: (24 + r * 14) * Q.mult, fn: (tt) => {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r, sx = x + Math.cos(a) * d - 1.6 * fall * 0.5, sz = z + Math.sin(a) * d, ly = H(sx, sz);
        P.emit(PR.rain, sx, ly + 3, sz, 1.6, -15, 0.3, tt, 1, { life: fall, gy: -1e4, a: 0.45 });
        if (rnd() < 0.6) { const lx = sx + 1.6 * fall, lz = sz + 0.3 * fall, gy2 = H(lx, lz); P.emit(PR.spray, lx, gy2 + 0.03, lz, 0, rr(0.8, 1.4), 0, tt + fall, 0.35, { life: 0.25, a: 0.55, gy: gy2, c0: lin(0xd8e2ee) }); }
      } });
      // static: short crackling arcs low over the ground, now and then
      addTimed({ dur: D, t0: now + W * 0.5, rate: 2 + r, fn: (tt) => {
        const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.95, px2 = x + Math.cos(a) * d, pz2 = z + Math.sin(a) * d, b2 = rnd() * TAU, l = rr(0.4, 0.8), qx = px2 + Math.cos(b2) * l, qz = pz2 + Math.sin(b2) * l;
        arc([px2, H(px2, pz2) + rr(0.05, 0.25), pz2], [qx, H(qx, qz) + rr(0.05, 0.3), qz], tt, lin(0xc8dcff, 3), 0.12);
      } });
      // gusts: low dust and torn leaves blown round the edge
      addTimed({ dur: D, t0: now + W, rate: 4, fn: (tt) => { const a = rnd() * TAU, d = r * rr(0.8, 1.2); P.emit(PR.dust, x + Math.cos(a) * d, gy + 0.1, z + Math.sin(a) * d, -Math.sin(a) * 1.5, 0.1, Math.cos(a) * 1.5, tt, 0.7, { a: 0.3, gy }); if (rnd() < 0.5) P.emit(PR.deadLeaf, x + Math.cos(a) * d, gy + 0.3, z + Math.sin(a) * d, -Math.sin(a) * 2.5, rr(0.5, 1.5), Math.cos(a) * 2.5, tt, 1, { gy }); } });
    },
    bolt(ev) {
      const [, px, py, k] = ev, x = px / PX, z = py / PX;
      let rr0 = 1.5;
      for (const s of storms) if (Math.hypot(s.x - x, s.z - z) <= s.r + 0.2) { s.boltT = now; rr0 = s.r; }
      if (visible(x, z)) lightningBolt(x, z, k, now, rr0);
    },
    heal(ev) { const a = ent(ev[1]), b = ent(ev[2]); if (a && b && visible(b.x, b.z)) healBeam(a, b); },
    chain(ev) { const [, px1, py1, px2, py2] = ev, x1 = px1 / PX, z1 = py1 / PX, x2 = px2 / PX, z2 = py2 / PX; arc([x1, H(x1, z1) + 0.5, z1], [x2, H(x2, z2) + 0.45, z2]); },
    fieldup(ev) { const [k, px, py, pr] = ev; fieldFx(k, px / PX, py / PX, pr / PX); },
    fieldbreak(ev) { EV.fieldup(ev); }, fieldgone(ev) { EV.fieldup(ev); },
    entangle(ev) {
      const [, px, py, pr] = ev, x = px / PX, z = py / PX, r = pr / PX, gy = H(x, z);
      if (!visible(x, z)) return;
      // The roots are wood and earth, lit by the scene like the ground they break; the fey magic in them is only an
      // accent: a thin ring of pale green running out to the edge and a few motes. (The ring grew from the middle as a
      // filled disc of green light: by day a green lamp-glow over the snow, at night a lamp. Glows add light, so by
      // night they are dimmed, where the scene round them is dark.)
      const nk = shared.uNight.value, mg = 1 - 0.6 * nk;
      rootBursts.push({ x, z, r, gy, t0: now, seed: (x * 31 + z * 17) | 0 });
      P.emit(PR.ringGlow, x, gy + 0.05, z, 0, 0, 0, now, 1, { tile: TILE.RING, s0: r * 1.7, s1: r * 2.2, c0: lin(0xb8ff90, 0.6 * mg), life: 0.45 });
      for (let i = 0, m = n(7); i < m; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r; P.emit(PR.mote, x + Math.cos(a) * d, gy + 0.1, z + Math.sin(a) * d, 0, rr(0.8, 1.8), 0, now + rnd() * 0.3, 1, { c0: lin(0xb8ffb0, 3 * mg) }); }
      for (let i = 0, m = n(14); i < m; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r; P.emit(PR.clod, x + Math.cos(a) * d, gy + 0.05, z + Math.sin(a) * d, Math.cos(a), rr(2, 3.5), Math.sin(a), now + rnd() * 0.2, 1, { gy }); }
      for (let i = 0, m = n(8); i < m; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r; P.emit(PR.leaf, x + Math.cos(a) * d, gy + 0.1, z + Math.sin(a) * d, 0, rr(1.5, 2.5), 0, now + rnd() * 0.3, 1, { gy }); }
      DC.add(DTILE.CRATER, x, z, r * 1.8, rnd() * TAU, now, 5, { alpha: 0.35, fout: 1.5 });
    },
    blink(ev) {
      const [, px1, py1, px2, py2] = ev;
      [[px1, py1, -1], [px2, py2, 1]].forEach(([px, py, s]) => { const x = px / PX, z = py / PX, gy = H(x, z); if (!visible(x, z)) return;
        for (let i = 0, k = n(12); i < k; i++) { const d = dir(1), sp = rr(1.5, 3); const o = [x + d[0] * 0.6, gy + 0.4 + d[1] * 0.4, z + d[2] * 0.6]; P.emit(PR.mote, s < 0 ? o[0] : x, s < 0 ? o[1] : gy + 0.4, s < 0 ? o[2] : z, d[0] * sp * s * (s < 0 ? -0.6 : 1), d[1] * sp * 0.5, d[2] * sp * s * (s < 0 ? -0.6 : 1), now, 0.8, { c0: C.feyViolet, life: 0.4 }); }
        flash(x, gy + 0.4, z, 1, lin(0xc0e0ff, 6), now, 0.1); });
    },
    morph(ev) { const [, px, py] = ev, x = px / PX, z = py / PX, gy = H(x, z); if (!visible(x, z)) return;
      for (let i = 0, k = n(16); i < k; i++) { const a = i / 16 * TAU, r = 0.35; P.emit(PR.mote, x + Math.cos(a) * r, gy + 0.1, z + Math.sin(a) * r, -Math.sin(a) * 1.2, rr(0.8, 1.8), Math.cos(a) * 1.2, now + rnd() * 0.3, 1, { c0: rnd() < 0.5 ? C.fey : C.feyViolet }); }
      groundBurst(x, z, 0.2); },
    drop(ev) { const [, px, py] = ev, x = px / PX, z = py / PX; if (visible(x, z)) { groundBurst(x, z, 0.3); smokePuffs(PR.dust, x, H(x, z) + 0.1, z, 3, 0.3, now, 0.6); } },
    flare(ev) { const [, hid, px, py, r, dur, owner] = ev; flare(ent(hid), px / PX, py / PX, r, dur); },
    roar(ev) { const [, id, px, py, pr] = ev, x = px / PX, z = py / PX, r = pr / PX, gy = H(x, z); if (!visible(x, z)) return;
      for (let k = 0; k < 2; k++) P.emit(PR.shock, x, gy + 0.05, z, 0, 0, 0, now + k * 0.15, 1, { s0: 1, s1: r * 2, life: 0.7, c0: lin(0xffb080), a: 0.6 });
      for (let i = 0, m = n(20); i < m; i++) { const a = i / m * TAU, sp = r * 1.3; P.emit(PR.dust, x + Math.cos(a), gy + 0.1, z + Math.sin(a), Math.cos(a) * sp, 0.3, Math.sin(a) * sp, now + 0.05, 0.9, { gy, drag: 2.5 }); }
      const e = ent(id); if (e) for (let i = 0, m = n(10); i < m; i++) { const d = dir(0.4); P.emit(PR.ember, e.x, (e.y || gy) + (e.h || 1.5) * 0.8, e.z, d[0] * 3, d[1] * 2, d[2] * 3, now, 1.2); } },
    touch(ev) { const [, id, px, py, pr] = ev, x = px / PX, z = py / PX, r = pr / PX, gy = H(x, z);
      for (let i = 0, m = n(14); i < m; i++) { const a = i / m * TAU; P.emit(PR.dust, x + Math.cos(a) * r * 0.5, gy + 0.1, z + Math.sin(a) * r * 0.5, Math.cos(a) * 3, 0.4, Math.sin(a) * 3, now, 1.2, { gy, drag: 3 }); }
      shake(x, gy, z, 0.04); },
    flight(ev) { const e = ent(ev[1]); if (!e) return; const gy = H(e.x, e.z); for (let i = 0, m = n(12); i < m; i++) { const a = i / m * TAU; P.emit(PR.dust, e.x + Math.cos(a) * 0.8, gy + 0.1, e.z + Math.sin(a) * 0.8, Math.cos(a) * 3.5, 0.6, Math.sin(a) * 3.5, now, 1, { gy, drag: 2.5 }); } },
    sacrifice(ev) { const [, bid, px, py] = ev, b = ent(bid), x = px / PX, z = py / PX, gy = H(x, z); if (!b || !visible(x, z)) return;
      const by = (b.y !== undefined ? b.y : H(b.x, b.z)) + (b.h || 1.5) * 0.6;
      for (let i = 0, k = n(14); i < k; i++) { const T = rr(0.5, 0.8), L = lob([x, gy + 0.3, z], [b.x + (rnd() - 0.5), by, b.z + (rnd() - 0.5)], T, rr(0.5, 1.5)); P.emit(PR.mote, x, gy + 0.3, z, L.v[0], L.v[1], L.v[2], now + rnd() * 0.2, 1, { g: L.g, drag: 0, life: T, c0: rnd() < 0.5 ? C.fey : C.feyViolet }); } },
    emerge(ev) { const [, id, kind, px, py] = ev, x = px / PX, z = py / PX, gy = H(x, z); if (!visible(x, z)) return;
      explosion(x, gy + 0.2, z, 1, { mat: kind === 'dragon' ? 'stone' : 'metal' });
      for (let i = 0, k = n(24); i < k; i++) { const d = dir(1), s = rr(2, 4); P.emit(kind === 'dragon' ? PR.mote : PR.spark, x, gy + 0.5, z, d[0] * s, d[1] * s, d[2] * s, now, 1, { c0: kind === 'dragon' ? lin(0xf0e8c8, 4) : undefined }); }
      for (let i = 0, k = n(10); i < k; i++) { const a = rnd() * TAU, d = rr(0, 2); P.emit(kind === 'dragon' ? PR.dust : PR.smoke, x + Math.cos(a) * d, gy + 0.3, z + Math.sin(a) * d, 0, 0.6, 0, now + rnd() * 0.3, 1.4, { gy }); } },
    inferno(ev) {
      const [, id, px1, py1, px2, py2] = ev, x1 = px1 / PX, z1 = py1 / PX, x2 = px2 / PX, z2 = py2 / PX;
      const sp = (unitData('dragon') && unitData('dragon').inferno) || {}, len = Math.hypot(x2 - x1, z2 - z1), sweep = sp.speed ? len / sp.speed : 0.65;   // (the fire front travels at the Dragon's own speed along the line: data inferno.speed, tiles a second)
      const N = Math.max(1, Math.round(len / (sp.spacing || 1.2)) + 1), dur = sp.duration || 5, rad = sp.radius || 1.3;
      // the streak races along the line, then each patch it crossed burns on
      // (a wide sweep: the streak is a band about two burning patches wide, not a thread)
      const nx = -(z2 - z1) / (len || 1), nz = (x2 - x1) / (len || 1);
      for (let i = 0, k = n(len * 18); i < k; i++) { const f = rnd(), w2 = (rnd() - 0.5) * rad * 2.4, x = x1 + (x2 - x1) * f + nx * w2, z = z1 + (z2 - z1) * f + nz * w2, gy = H(x, z); P.emit(PR.fire, x, gy + 0.2, z, (rnd() - 0.5), rr(0.5, 2.2), (rnd() - 0.5), now + f * sweep, rr(1, 1.7), { gy }); }
      for (let i = 0; i < N; i++) { const f = N > 1 ? i / (N - 1) : 0.5; for (const sd of [-1, 1]) burningGround(x1 + (x2 - x1) * f + nx * sd * rad * 0.7, z1 + (z2 - z1) * f + nz * sd * rad * 0.7, rad * 0.7, dur * 0.8, now + f * sweep + 0.05); }
      for (let i = 0; i < N; i++) { const f = N > 1 ? i / (N - 1) : 0.5; burningGround(x1 + (x2 - x1) * f, z1 + (z2 - z1) * f, rad, dur, now + f * sweep); }
    },
    overdrive(ev) {
      // Boiler Overdrive: the boilers blow off. A thick burst of steam out of the hull, billowing up and rolling out
      // low over the ground toward the edge of its reach (each puff set at the ground where it is, so nothing is cut
      // off by a cliff or a slope as the flat glowing disc was), a hot flash at the vents and a few sparks.
      const [, id, px, py, pr] = ev, x = px / PX, z = py / PX, r = pr / PX, gy = H(x, z); if (!visible(x, z)) return;
      const e = ent(id), top = e ? (e.y !== undefined ? e.y : gy) + (e.h || 1.5) * 0.85 : gy + 1.3;
      for (let i = 0, k = n(18); i < k; i++) { const d = dir(0.5), sp = rr(1, 2.5); P.emit(PR.steam, x + d[0] * 0.4, top, z + d[2] * 0.4, d[0] * sp, rr(2, 4), d[2] * sp, now + rnd() * 0.25, rr(1.6, 2.6), { life: rr(1.4, 2.2), gy }); }
      for (let i = 0, k = n(30); i < k; i++) {
        const a = i / k * TAU + rnd() * 0.2, sp = rr(3, 5.5), d0 = rr(0.8, 1.4), sx = x + Math.cos(a) * d0, sz = z + Math.sin(a) * d0;
        P.emit(PR.steam, sx, H(sx, sz) + rr(0.25, 0.6), sz, Math.cos(a) * sp, rr(0.3, 1.1), Math.sin(a) * sp, now + rnd() * 0.12, rr(2.2, 3.2), { life: rr(1.3, 2), drag: 1.6, gy: H(sx, sz) });
      }
      // (the reach: a ring of low steam rolling out to its edge, a little after, each puff on the ground it is over)
      for (let i = 0, k = n(22); i < k; i++) {
        const a = rnd() * TAU, d0 = r * rr(0.55, 0.95), sx = x + Math.cos(a) * d0, sz = z + Math.sin(a) * d0, g2 = H(sx, sz);
        P.emit(PR.steam, sx, g2 + 0.2, sz, Math.cos(a) * 0.6, rr(0.3, 0.7), Math.sin(a) * 0.6, now + 0.25 + d0 / r * 0.5, rr(2, 2.8), { life: rr(1.2, 1.8), a: 0.35, gy: g2 });
      }
      flash(x, top, z, 1.4, lin(0xffc080, 4), now, 0.12); sparks(x, top, z, 10, now, lin(0xffc070, 8));
    },
    stomp(ev) { const [, id, px, py, pr] = ev, x = px / PX, z = py / PX; if (visible(x, z)) stomp(x, z, Math.max(0.6, pr / PX * 0.5)); },
    ward(ev) { const e = ent(ev[1]); if (!e) return; wards.set(ev[1], now); const y = (e.y !== undefined ? e.y : H(e.x, e.z)), r = (e.r || 1) * 1.6;
      for (let i = 0, k = n(16); i < k; i++) { const a = i / k * TAU; P.emit(PR.bark, e.x + Math.cos(a) * r * 1.5, y + rr(0.3, 1.2), e.z + Math.sin(a) * r * 1.5, -Math.cos(a) * 3, 0.5, -Math.sin(a) * 3, now, 1, { g: 0, drag: 3, life: 0.45 }); } },
    wardbreak(ev) { const e = ent(ev[1]); if (!e) return; wards.delete(ev[1]); const y = (e.y !== undefined ? e.y : H(e.x, e.z)), r = (e.r || 1) * 1.5;
      for (let i = 0, k = n(22); i < k; i++) { const a = rnd() * TAU, sp = rr(2.5, 4.5); P.emit(i % 3 ? PR.bark : PR.leaf, e.x + Math.cos(a) * r, y + rr(0.3, 1.4), e.z + Math.sin(a) * r, Math.cos(a) * sp, rr(1, 2.5), Math.sin(a) * sp, now, 1, { gy: H(e.x, e.z) }); }
      flash(e.x, y + 1, e.z, 2, lin(0xd0ffb0, 4), now, 0.1); },
    die(ev) { const [, id, kind, px, py, owner] = ev; const x = px / PX, z = py / PX, e = ent(id);
      // (a unit dying alone takes its own sight with it: the fog closes over the spot in the same snapshot, and our
      // scouts and lone machines died without a sound. A death plays where it is seen, or for one of ours, or for any
      // unit whose model is still drawn)
      if (!visible(x, z) && !e && !(ctx.isAlly && ctx.isAlly(owner))) return;
      // the timing goes to the model layer (actors.died) so the body sinks, falls or fades as the effect expects
      const tm = died({ id, kind, owner, x, z, face: e ? e.face : rnd() * TAU, y: e ? e.y : undefined, h: e ? e.h : undefined });
      if (tm && ctx.died) ctx.died(id, tm); },
    coop(ev) { if (ev[1] === 'ping') ping(ev[2] / PX, ev[3] / PX, ev[4], ev[5] || 6); },
  };
  const wards = new Map();
  // A mark burnt or blasted into the ground (scorch, crater): tinted by the ground it lies on (soot on grass and earth,
  // a dark wet melt on snow, pale ash on rock and ash, a darker tan on sand) and capped where marks pile up: a fight's
  // blasts laid disc on disc into a black blot. A spot already holding MARK_CAP live marks within the new one's reach
  // takes no more.
  const MARK_CAP = 3, markList = [];
  // tint by ground (times the soot texture's dark grey) and strength by ground: on grass soot lost itself in the
  // grass's own dark mottling (a notch stronger there); on snow the melt is a dark wet patch, blue-grey, not soot
  const MARK_TINT = { snow: [1.6, 1.95, 2.6], rock: [1.3, 1.3, 1.3], ash: [1.05, 1, 0.96], sand: [2.4, 2, 1.5], mud: [0.9, 0.85, 0.8], water: null };
  // (on basalt and ash the pale ash tint all but vanished on the dark ground: a darker soot, stronger)
  const MARK_A = { grass: 1.3, bloom: 1.3, earth: 1.15, dirt: 1.15, ash: 1.5, rock: 1.35, snow: 0.9 };
  function groundMark(tile, x, z, size, t, life, o = {}) {
    const surf = surfaceAt(x, z) || 'earth';
    if (surf === 'water') return;
    const reach = Math.max(0.6, size * 0.35);
    let k = 0;
    for (let i = markList.length - 1; i >= 0; i--) { const m = markList[i]; if (m.end < now) { markList.splice(i, 1); continue; } if (Math.abs(m.x - x) < reach && Math.abs(m.z - z) < reach && ++k >= MARK_CAP) return; }
    markList.push({ x, z, end: t + life * 0.7 });
    const tint = MARK_TINT[surf], c = o.col || [1, 1, 1];
    const col = tint ? [c[0] * tint[0], c[1] * tint[1], c[2] * tint[2]] : c;
    // on snow the melt has a pale wet rim: slush pushed out round it, wider than the melt, grey-blue and faint, laid
    // first so the melt lies on it
    if (surf === 'snow') DC.add(pick([DTILE.SCORCH2, DTILE.SCORCH3]), x, z, size * 1.5, rnd() * TAU, t, life * 0.85, { col: [5, 5.6, 6.8], alpha: 0.5, fout: life * 0.4 });
    DC.add(tile, x, z, size, rnd() * TAU, t, life, Object.assign({}, o, { col, alpha: Math.min(1, (o.alpha !== undefined ? o.alpha : 1) * (MARK_A[surf] || 1)) }));
  }
  // rubble takes the ground's colour into its gaps and dust: on snow pale and dusted, on dark basalt darker
  const RUBBLE_TINT = { snow: [1.15, 1.2, 1.35], rock: [0.85, 0.85, 0.88], ash: [0.8, 0.78, 0.76], sand: [1.25, 1.15, 1] };
  function burningGround(x, z, r, dur, t0) {
    const gy = H(x, z);
    groundMark(pick([DTILE.SCORCH, DTILE.SCORCH2]), x, z, r * 1.6, t0, dur + 20, { glow: 1.6, glowT: dur * 0.6, fout: 8, alpha: 0.85 });
    P.emit(PR.pool, x, gy + 0.05, z, 0, 0, 0, t0, r * 3, { life: dur, c0: lin(0xff8030, 1.2), gy });
    addTimed({ t0, dur, rate: 16 * r, fn: (tt, f) => {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = 1 - f * 0.6;
      P.emit(PR.flame, px, gy, pz, 0, 0, 0, tt, rr(1.2, 2) * k, { gy });
      if (rnd() < 0.3) P.emit(PR.smoke, px, gy + 0.6, pz, 0, 0.5, 0, tt + 0.2, rr(0.5, 0.8), { gy, a: 0.6, flags: 20 });
      if (rnd() < 0.25) P.emit(PR.ember, px, gy + 0.3, pz, (rnd() - 0.5), 1, (rnd() - 0.5), tt, 1);
    } });
  }
  function ping(x, z, kind, dur) {
    const gy = H(x, z);
    pings.push({ x, z, gy, end: now + dur, col: kind === 'danger' || kind === 'raid' ? lin(0xff6040, 2) : lin(0xffd870, 2) });
  }

  // ===================================================================================================================
  // deaths: what is left and how it goes. Returns the timing for the model engine (see FX.md: "deaths")
  // ===================================================================================================================
  // Every death clip now carries its touchdown (meta clips.death.hit, death_vN, deathLanded: a phase), handed to us as
  // seconds from the death by ctx.deathHit(id) (the clip the instance really plays). Without it (a stand-in, a client
  // that does not give it) the old guesses: for a flyer the share of the clip at which it touched the ground, by eye
  // from films (LAND, else LAND_K); for a body six tenths of its clip.
  const LAND = { gyro: 0.68, dropship: 0.7, dreadnought: 0.72, balloon: 0.9, courier: 0.75, glimmerwing: 0.95, roc: 0.56, duskowl: 0.56, swarm: 0.6 };
  const LAND_K = 0.7;
  function died(o) {
    const { kind, x, z } = o, u = unitData(kind), b = bldData(kind), gy = H(x, z);
    const face = o.face || 0, team = ctx.color && o.owner != null ? lin(ctx.color(o.owner)) : null;
    if (b) return collapse(o, b, team);
    if (!u) { explosion(x, gy + 0.2, z, 0.5); return { fade: [0, 0.5] }; }
    const tg = u.tags || [], r = u.radius || 0.4, y = o.y !== undefined ? o.y : gy, h = o.h || heightOf(kind), air = y - gy > 0.5;
    const dd = ctx.deathDur ? ctx.deathDur(o.id) || 0 : 0, fx0 = Math.cos(face), fz0 = Math.sin(face);
    const dh0 = ctx.deathHit ? ctx.deathHit(o.id) : -1, dh = dh0 > 0 && dh0 < 12 ? dh0 : -1;
    if (kind === 'landship' || kind === 'colossus') return bossWreck(o, u, r, team, face, dh);
    if (kind === 'dragon') {
      // in the air its clip (4.5 s) falls, and it touches down half way through, 3.3 tiles on along its heading; on
      // the ground ('deathLanded', 2.5 s) it slumps where it stands, about half way through too
      const tl = dh >= 0 ? dh : air ? (dd || 4.5) * 0.5 : (dd || 2.5) * 0.5, fwd = air ? 3.3 : 0.4, lx = x + fx0 * fwd, lz = z + fz0 * fwd, lgy = H(lx, lz);
      if (air) addTimed({ dur: tl, rate: 26, fn: (tt, f) => { const k = f * f; P.emit(PR.smoke, x + fx0 * fwd * f, y - (y - lgy) * k, z + fz0 * fwd * f, 0, 0.3, 0, tt, 1.1, { gy: lgy, a: 0.6 }); if (rnd() < 0.4) P.emit(PR.ember, x + fx0 * fwd * f, y - (y - lgy) * k, z + fz0 * fwd * f, (rnd() - 0.5), 0.5, (rnd() - 0.5), tt, 1.2); } });
      heavyLanding(lx, lz, lgy, r * 1.6, now + tl, face, true);
      for (let i = 0, k = n(20); i < k; i++) { const d = dir(1); P.emit(PR.ember, lx + d[0], lgy + 1, lz + d[2], d[0] * 2, d[1] * 2, d[2] * 2, now + tl + rnd(), 1.3); }
      wreck(lx, lz, r * 3, 80, face, now + tl, 1.2, 'beast');
      // (it lies a while after its fall, then sinks: a minute was too long a wall in the middle of the fight; before
      // that it began to sink at 1.6 s, before its clip had even brought it down)
      return { sink: [tl + 1, 2.5], wreck: true, hold: 80 };
    }
    if (kind === 'dreadnought' && sdIds.has(o.id)) {
      // blown up by its own Self-Destruct (selfDestruct() has drawn the blast): what is left of the hull falls
      // burning by its death clip, trailing fire and a column of black smoke, and comes down with a second blast
      sdIds.delete(o.id);
      const T = dh >= 0 ? dh : (dd || 1.6) * (LAND[kind] || LAND_K);
      addTimed({ dur: T, rate: 40, fn: (tt, f) => { const yy = y - (y - gy) * f * f; P.emit(PR.flame, x + (rnd() - 0.5) * r, yy, z + (rnd() - 0.5) * r, 0, 0, 0, tt, rr(2.4, 3.4), { gy: yy }); P.emit(PR.smoke, x, yy + 0.3, z, 0, 0.6, 0, tt + 0.05, rr(1.4, 2), { gy, flags: 20, a: 0.85, c0: lin(0x24201c), c1: lin(0x4a4540) }); if (rnd() < 0.5) P.emit(PR.ember, x, yy, z, (rnd() - 0.5) * 2, 1, (rnd() - 0.5) * 2, tt, 1.3); } });
      explosion(x, gy + 0.3, z, 1.5, { delay: T, mat: 'metal', long: true });
      heavyLanding(x, z, gy, r * 1.2, now + T, face, false);
      wreck(x, z, r * 3, 45, face, now + T, 2);
      // the smoke column over the crash: thick and dark, rising high and leaning with the wind, guttering over 25 s,
      // with fire in the wreck for the first half
      addTimed({ t0: now + T, dur: 25, rate: 9, fn: (tt, f) => {
        if (rnd() < f * 0.6) return;
        P.emit(PR.smoke, x + (rnd() - 0.5) * r, gy + 0.6, z + (rnd() - 0.5) * r, 0, rr(1.6, 2.6), 0, tt, rr(2, 3) * (1 - f * 0.4), { gy, flags: 20, a: 0.8, life: rr(4, 6), c0: lin(0x2a2622), c1: lin(0x5a5650) });
        if (f < 0.5 && rnd() < 0.6) P.emit(PR.flame, x + (rnd() - 0.5) * r * 1.2, gy + 0.1, z + (rnd() - 0.5) * r * 1.2, 0, 0, 0, tt, rr(2, 3) * (1 - f), { gy });
      } });
      return { sink: [T + 1, 2], wreck: true, hold: 45 };
    }
    if (tg.includes('mech')) {
      // a machine: its boiler bursts (steam and a flash of fire), bolts and plates fly, it leaves a smoking wreck
      const yy = air ? y : gy + h * 0.5, rB = 0.35 + r * 0.6;
      explosion(x, yy, z, rB, { mat: 'metal', crater: !air });
      boilerBurst(x, yy, z, r, team, now + 0.05);
      if (air) {
        // it falls by its own clip (the model engine no longer drops it too: the two together buried it), trailing
        // smoke, and it lands with a second blast where the clip brings it down
        const T = dh >= 0 ? dh : (dd || 1.6) * (LAND[kind] || LAND_K);
        addTimed({ dur: T, rate: 30, fn: (tt, f) => { P.emit(PR.smoke, x, y - (y - gy) * f * f, z, 0, 0.3, 0, tt, 0.6 + r * 0.6, { gy }); } });
        explosion(x, gy + 0.2, z, rB * 1.1, { delay: T, mat: 'metal' });
        heavyLanding(x, z, gy, r, now + T, face, false);
        const hold = tg.includes('heavy') ? 40 : 30;
        wreck(x, z, r * 2.6, hold, face, now + T, 1);
        // (the hull lies a few seconds and goes into the ground; its scorch and oil stay: a wreck that units walked
        // through for half a minute was in the way of the fight)
        return { sink: [T + 1, 2], wreck: true, hold };
      }
      wreck(x, z, r * 2.6, tg.includes('heavy') ? 40 : 25, face, now + 0.1, r);
      // (the burnt-out hull is gone into the ground within 3.5 s of the death: standing 12 to 20 s, units walked
      // through it; its scorch and oil stay)
      return { sink: [1.5, 2], wreck: true, hold: tg.includes('heavy') ? 40 : 25 };
    }
    // a creature or a soldier: no gore, but a clear beat. It falls (the death clip): a kick of dust where the body
    // lands, thrown out to the side it falls to; a soldier drops his weapon, which tumbles and lies there until the
    // body fades; Court creatures shed leaves and petals, birds feathers, fey folk motes. The body lies some seconds
    const fey = tg.includes('fey'), beast = tg.includes('beast'), court = (u.faction || '') === 'court' || fey, big = r >= 1;
    // the body lands about six tenths into the model's death clip (ctx.deathDur, when the client knows it); a flyer's
    // clip brings it down (LAND)
    const tl = dh >= 0 ? dh : air ? (dd || 1.6) * (LAND[kind] || LAND_K) : dd ? dd * 0.6 : 0.45, sx0 = Math.cos(face + Math.PI * 0.5), sz0 = Math.sin(face + Math.PI * 0.5);
    const G = GROUND[surfaceAt(x, z)] || GROUND.earth;
    if (big) heavyLanding(x + sx0 * r * 0.4, z + sz0 * r * 0.4, gy, r, now + tl, face, true);
    const kick = beast ? 5 + r * 6 : 4;
    for (let i = 0, k = n(kick); i < k; i++) {
      const [ax, az] = flat(), sp = rr(0.8, 2.2) * (0.6 + r);
      P.emit(PR.dust, x + sx0 * r * 0.6, gy + 0.08, z + sz0 * r * 0.6, ax * sp + sx0 * 1.2, rr(0.3, 0.9), az * sp + sz0 * 1.2, now + tl + rnd() * 0.08, 0.45 + r * 0.7, { c0: G.dust, c1: G.dust, gy, a: 0.8, drag: 3.5, life: rr(1, 1.8) });
    }
    for (let i = 0, m = n(3 + r * 4); i < m; i++) { const [ax, az] = flat(), sp = rr(1, 2.5); P.emit(PR.clod, x + sx0 * r * 0.5, gy + 0.05, z + sz0 * r * 0.5, ax * sp, rr(1.2, 2.6), az * sp, now + tl, 0.8, { c0: G.clod, gy }); }
    // (the body lies this long, then fades over 2 s: before, it faded at 2.5 s, as it came to rest)
    // (a big body, the Behemoth's, is a wreck to walk through: it goes within about 4 s too)
    const lie = (big ? 1.5 : beast ? 8 : 7) + tl;
    if (!beast && !air && !tg.includes('mech')) {
      // the dropped weapon: a long thin piece, metal for the Concord, wood for the Court
      const wc = court ? lin(0x6a4a2a) : lin(0x2e2c2a), len = u.weapon === 'rocket' || u.weapon === 'flame' ? 0.42 : 0.5;
      DB.add(x, gy + h * 0.55, z, sx0 * rr(0.6, 1.2) + (rnd() - 0.5) * 0.4, rr(1.2, 2), sz0 * rr(0.6, 1.2) + (rnd() - 0.5) * 0.4, now + 0.15, lie + 1.5, [len, 0.05, 0.05], 6, wc, gy, { bounce: 0.25, metal: court ? 0 : 0.6, rough: 0.6 });
    }
    if (fey) for (let i = 0, k = n(12); i < k; i++) { const a = rnd() * TAU; P.emit(PR.mote, x + Math.cos(a) * 0.2, (air ? y : gy) + rr(0.1, h), z + Math.sin(a) * 0.2, 0, rr(0.4, 1.2), 0, now + 0.4 + rnd() * 1.2, 1, { c0: rnd() < 0.6 ? C.fey : lin(0xe8ffe0, 4), life: rr(1.2, 2) }); }
    if (court && !air) for (let i = 0, k = n(beast ? 8 : 5); i < k; i++) P.emit(rnd() < 0.7 ? PR.leaf : PR.petal, x, gy + h * rr(0.3, 0.8), z, (rnd() - 0.5) * 1.5, rr(0.5, 1.4), (rnd() - 0.5) * 1.5, now + rr(0.1, 0.6), 1.2, { gy });
    if (air && !fey && kind !== 'swarm') for (let i = 0, k = n(10); i < k; i++) P.emit(PR.feather, x, y, z, (rnd() - 0.5) * 2, rr(0, 1), (rnd() - 0.5) * 2, now + rnd() * 0.2, 1.4, { gy });
    DC.add(DTILE.SCORCH3, x + sx0 * r * 0.4, z + sz0 * r * 0.4, 0.6 + r * 1.2, rnd() * TAU, now + tl, lie + 8, { col: G.dust, alpha: 0.4, fin: 1, fout: 6 });
    return { fade: [lie, 2] };
  }
  // The Dreadnought's Self-Destruct: the biggest blast in the game after the bosses' ends. A white flash that lights
  // the field, the hull going up in a chain of blasts along its length over a quarter second, then one great fireball
  // rolling up and out and leaving a towering black cloud; a pressure ring racing over the ground under it at its
  // blast radius and a slower ring of dust behind; plates and burning pieces raining down; a wide scorch where it
  // was; a hard shake. The hull itself falls burning (died(), sdIds) and leaves a smoke column where it lands.
  const sdIds = new Map();
  function selfDestruct(x, y, z, R, team, face) {
    const gy = H(x, z), t = now, fx0 = Math.cos(face), fz0 = Math.sin(face);
    flash(x, y, z, 4 + R * 2.5, lin(0xfff6e0, 4), t, 0.12);
    P.emit(PR.glow, x, y, z, 0, 0, 0, t, 6 + R * 3, { life: 0.5, c0: lin(0xffb060, 2.2) });
    pool(x, z, 4 + R * 3, lin(0xff9a50, 1.6), 0.9, t, gy);
    for (let i = 0; i < 4; i++) { const k = i / 3 - 0.5; explosion(x + fx0 * k * 2.4, y + rr(-0.3, 0.3), z + fz0 * k * 2.4, rr(1.1, 1.5), { delay: i * 0.06, mat: 'metal', shake: false, long: true }); }
    explosion(x, y, z, 2.6, { delay: 0.22, mat: 'metal', long: true, shake: false });
    // the great fireball: big slow billows burning down to soot, the cloud standing over the place
    for (let i = 0, k = n(22); i < k; i++) {
      const d = dir(1.6), sp = rr(1.2, 3.4), sz = rr(2.2, 3.6), lf = rr(0.7, 1.1), tt = t + 0.2 + rnd() * 0.12;
      P.emit(PR.fire, x + d[0] * 0.6, y + d[1] * 0.4, z + d[2] * 0.6, d[0] * sp, d[1] * sp + 0.8, d[2] * sp, tt, sz, { life: lf });
      const kk = (1 - Math.exp(-3.2 * lf)) / 3.2;
      P.emit(PR.soot, x + d[0] * (0.6 + sp * kk), y + d[1] * sp * kk + 0.8 * lf + 0.4, z + d[2] * (0.6 + sp * kk), d[0] * 0.4, rr(0.6, 1.2), d[2] * 0.4, tt + lf * 0.6, sz * 1.1, { gy, flags: 20, life: rr(3, 5), a: 0.85, s0: sz, s1: sz * 1.8, fout: 0.4 });
    }
    for (let i = 0, k = n(10); i < k; i++) P.emit(PR.smoke, x + (rnd() - 0.5) * 2, y + rr(0.5, 1.5), z + (rnd() - 0.5) * 2, (rnd() - 0.5) * 0.8, rr(0.8, 1.6), (rnd() - 0.5) * 0.8, t + rr(0.8, 1.6), rr(2.5, 3.5), { gy, flags: 20, a: 0.75, life: rr(5, 8), c0: lin(0x2e2a26), c1: lin(0x6a665e) });
    // tongues and sparks thrown far
    for (let i = 0, m = n(18); i < m; i++) { const d = dir(1.8), sp = rr(7, 12); P.emit(PR.jet, x, y, z, d[0] * sp, d[1] * sp, d[2] * sp, t + 0.2 + rnd() * 0.05, rr(2, 3), { gy, life: rr(0.18, 0.3), drag: 4 }); }
    sparks(x, y, z, 60, t + 0.21, null, 2.4, 1);
    // plates and burning pieces raining down round it
    debris(x, y, z, 26, 'metal', t + 0.22, 2.2, team, 8);
    for (let i = 0, k = n(16); i < k; i++) { const d = dir(1.2), sp = rr(2, 5); P.emit(PR.ember, x, y, z, d[0] * sp, d[1] * sp + 2, d[2] * sp, t + 0.25 + rnd() * 0.2, rr(1.6, 2.4), { g: -4, life: rr(1.6, 2.6), gy }); }
    // under it: the pressure ring at its reach, a slower ring of the ground's dust behind, a wide scorch
    const G = GROUND[surfaceAt(x, z)] || GROUND.earth, pd = paleDust(G.dust);
    P.emit(PR.shock, x, gy + 0.06, z, 0, 0, 0, t + 0.24, 1, { s0: 1, s1: R * 2.6, a: 0.75, life: 0.45, c0: lin(0xfff0d8, 1.3) });
    P.emit(PR.shock, x, gy + 0.05, z, 0, 0, 0, t + 0.3, 1, { s0: 1.5, s1: R * 3.4, a: 0.35, life: 0.9, c0: lin(0xf0e6cc, 1.1) });
    for (let i = 0, m = n(26); i < m; i++) { const a = i / m * TAU + rnd() * 0.2, sp = rr(4, 6.5); P.emit(PR.dust, x + Math.cos(a) * 1.2, gy + 0.1, z + Math.sin(a) * 1.2, Math.cos(a) * sp, rr(0.2, 0.6), Math.sin(a) * sp, t + 0.28 + rnd() * 0.06, rr(1.3, 2), { c0: pd, c1: G.dust, gy, drag: 2.6, a: 0.6, life: rr(1.6, 2.6) }); }
    groundMark(DTILE.SCORCH2, x, z, R * 2.2, t + 0.25, 60, { glow: 0.4, glowT: 2, fout: 20, alpha: 0.8 });
    shake(x, y, z, 0.16, t + 0.22);
  }
  // something heavy hitting the ground (a big beast's body, an aircraft, the Dragon): a ring of dust rolling out, a
  // pale cloud thrown up, clods and turf, a ground shock and, for the biggest, a shake
  function heavyLanding(x, z, gy, r, t, face, soft) {
    const G = GROUND[surfaceAt(x, z)] || GROUND.earth, pale = paleDust ? paleDust(G.dust) : G.dust;
    for (let i = 0, k = n(10 + r * 8); i < k; i++) { const a = i / k * TAU + rnd() * 0.3, sp = rr(1.5, 3.2) * (0.6 + r * 0.5); P.emit(PR.dust, x + Math.cos(a) * r * 0.6, gy + 0.1, z + Math.sin(a) * r * 0.6, Math.cos(a) * sp, rr(0.2, 0.7), Math.sin(a) * sp, t + rnd() * 0.06, 0.7 + r * 0.6, { c0: pale, c1: G.dust, gy, a: 0.75, life: rr(1.6, 2.8) }); }
    for (let i = 0, k = n(3 + r * 2); i < k; i++) P.emit(PR.dust, x + (rnd() - 0.5) * r, gy + 0.3, z + (rnd() - 0.5) * r, 0, rr(0.6, 1.2), 0, t + rnd() * 0.15, 1 + r * 0.8, { c0: pale, gy, a: 0.55, life: rr(2, 3.5) });
    debris(x, gy + 0.2, z, 4 + r * 6, 'turf', t, 0.5 + r * 0.25, G.clod, 4);
    P.emit(PR.shock, x, gy + 0.03, z, 0, 0, 0, t, 0.8 + r * 1.4, { c0: pale, a: 0.5, life: 0.7 });
    if (r >= 1) shake(x, gy, z, soft ? 0.03 + r * 0.02 : 0.05, t);
  }
  // the bosses' end (Landship, Colossus): blasts going off through the hull over two seconds, the boiler bursting, fire
  // and black smoke standing over the wreck for a long while, the wreck lying a minute before it sinks
  function bossWreck(o, u, r, team, face, dh = -1) {
    const { x, z } = o, gy = H(x, z), big = r > 2, h = o.h || (big ? 4 : 1.8);
    // (the blasts burst out of the top and the sides of the hull: set inside it, the model hid every one of them)
    const nB = big ? 7 : 5;
    for (let i = 0; i < nB; i++) { const a = rnd() * TAU, d = rr(0.4, 1) * r, top = rnd() < 0.5; explosion(x + Math.cos(a) * d * (top ? 0.5 : 1), gy + h * (top ? rr(0.85, 1.05) : rr(0.35, 0.7)), z + Math.sin(a) * d * (top ? 0.5 : 1), rr(1, 1.5) * (big ? 1.4 : 1), { delay: i * 0.32 + rnd() * 0.12, mat: 'metal', shake: i === nB - 1, long: true }); }
    boilerBurst(x, gy + h * 0.9, z, 1.6, team, now + 0.3);
    explosion(x, gy + h * 0.95, z, big ? 2.6 : 2, { delay: nB * 0.32 + 0.1, mat: 'metal', long: true });
    // (the hull settles when its clip brings it down: the Colossus falls its full height, at 0.6 of its 4 s clip)
    const tLand = dh >= 0 ? dh : nB * 0.32 + 0.2;
    heavyLanding(x, z, gy, r, now + tLand, face, false);
    if (dh >= 0 && big) { heavyLanding(x, z, gy, r * 1.2, now + tLand + 0.05, face, true); shake(x, gy, z, 0.12, now + tLand); }
    wreck(x, z, r * 3.2, 80, face, now + Math.min(0.4, tLand), 2.2);
    // fires on the hull, a few, out before it sinks
    for (let j = 0; j < (big ? 4 : 3); j++) {
      const a = rnd() * TAU, d = rr(0.2, 0.7) * r, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d, fy = gy + h * rr(0.6, 0.95);
      addTimed({ t0: now + 0.6 + j * 0.3, dur: Math.max(1, tLand + 1.2 - j * 0.3), rate: 10, fn: (tt, f) => {
        if (rnd() < f * 0.7) return;
        P.emit(PR.flame, fx + (rnd() - 0.5) * 0.5, fy, fz + (rnd() - 0.5) * 0.5, 0, 0, 0, tt, rr(2, 3) * (1 - f * 0.5), { gy: fy });
        if (rnd() < 0.5) P.emit(PR.smoke, fx, fy + 0.6, fz, 0, 0.8, 0, tt + 0.15, rr(1, 1.6), { gy, flags: 20 });
        if (rnd() < 0.15) P.emit(PR.ember, fx, fy + 0.3, fz, (rnd() - 0.5), 1.2, (rnd() - 0.5), tt, 1);
      } });
    }
    // (the hull goes into the ground within a few seconds of coming down: a minute and more, it stood as a wall in
    // the middle of the fight; the wreck mark and a smouldering stay)
    return { sink: [tLand + 0.8, 2.5], wreck: true, hold: 80 };
  }
  function boilerBurst(x, y, z, r, team, t) {
    // (the steam thin and quick, greyed by soot: big white puffs read as a heap of cotton balls over every wreck)
    for (let i = 0, k = n(4 + r * 3); i < k; i++) { const d = dir(1.2), sp = rr(3, 6) * (0.6 + r * 0.5); P.emit(PR.steam, x, y, z, d[0] * sp, d[1] * sp * 0.6 + 0.5, d[2] * sp, t + 0.05 + rnd() * 0.1, 0.45 + r * 0.3, { drag: 3.5, a: 0.25, life: rr(0.5, 0.9), c0: lin(0xc8c8c4), c1: lin(0xa8a6a0) }); }
    debris(x, y, z, 5 + r * 8, 'metal', t, 0.8 + r * 0.4, team, 6);
  }
  function wreck(x, z, size, life, face, t, heat, what) {
    const gy = H(x, z);
    // (the glow is the hot metal in the first seconds: strong and long, it lay round every wreck as an orange disc)
    DC.add(DTILE.WRECK, x, z, size, -face, t, life, { glow: 0.3 * Math.min(1.5, heat), glowT: 1.5 + Math.min(1.5, heat) * 1.5, fout: life * 0.4 });
    if (what !== 'beast') DC.add(DTILE.OIL, x + (rnd() - 0.5) * size * 0.3, z + (rnd() - 0.5) * size * 0.3, size * 0.6, rnd() * TAU, t + 1, life, { alpha: 0.8, fin: 3, fout: life * 0.4 });
    // pieces that settle and stay on the ground round it, sinking away at the end
    debris(x, gy + 0.3, z, 3 + size * 2, what === 'beast' ? 'bough' : 'metal', t, 0.35, null, life * 0.5);
    // it smoulders: a thread of dark smoke, thinning as it cools, embers after dark
    addTimed({ t0: t, dur: life * 0.6, rate: 3 + heat * 3, fn: (tt, f) => {
      if (rnd() > 1 - f * 0.8) return;
      P.emit(PR.hurtSmoke, x + (rnd() - 0.5) * size * 0.4, gy + 0.3, z + (rnd() - 0.5) * size * 0.4, 0, 0.4, 0, tt, 0.8 + heat * 0.4, { gy });
      if (rnd() < 0.3 * (1 - f)) P.emit(PR.ember, x + (rnd() - 0.5) * size * 0.4, gy + 0.2, z + (rnd() - 0.5) * size * 0.4, 0, 0.8, 0, tt, 1);
      if (f < 0.4 && rnd() < 0.15) P.emit(PR.flame, x + (rnd() - 0.5) * size * 0.3, gy, z + (rnd() - 0.5) * size * 0.3, 0, 0, 0, tt, 1 + heat * 0.3, { gy });
    } });
  }
  // a building comes down in stages: the first blasts (Concord) or the cracking of the trunk (Court), then it sinks
  // into its own dust as masonry, slates and beams or boughs and leaves come off it, then rubble and smoke remain
  // a building's collapse dust: not even puffs but billows, thrown out of a few places along the foot where the walls
  // give (one wave after another), uneven in size and speed, some rolling out low and some boiling up past the roof
  // line, then settling in two or three seconds (it hung for up to six and hid the fight round the building; thick, it
  // hid the fall itself, which the building's own model now shows: thinner, and most of it low). Its colour is what the building was made of: brick-red, mortar grey and
  // soot for the Concord's brick and iron; pale wood dust, pollen, leaves and motes for the Court's living buildings
  // (brick dust is mostly mortar and grit: a warm grey-buff with a trace of red in one gust in four. Brick-red billows
  // stood over a fallen house as an orange cloud, on snow and at dusk most of all)
  const DUST_CONCORD = [0x9c8476, 0xa8988a, 0x9a8c7a, 0x94705e, 0x4a4440].map((c) => lin(c));
  const DUST_COURT = [0xc8b48c, 0xd8c8a0, 0xa89a70, 0xc0b880].map((c) => lin(c));
  // pieces of a Concord building: its brick, mortar, slate and iron, muted and dusty (bright brick-red and pale chips
  // read as orange and white confetti from the game camera, on dark volcanic ground most of all)
  const CHIP_CONCORD = [0x6e5246, 0x6a645a, 0x4e4440, 0x3e4048, 0x5a4a40];
  function collapseDust(x, z, gy, half, h, s, tw, court, w, G) {
    // (all of it scaled by the footprint: a Thornspitter's or a tower's fall raised the cloud of a Town Hall's; and the
    // Court's thinner, as most of what falls there is leaves and wood, not masonry)
    const cols = court ? DUST_COURT : DUST_CONCORD, gusts = 1 + (rnd() < 0.5 ? 1 : 0) + (s > 2 ? 1 : 0) + (s > 3 ? 1 : 0);
    const sz = 0.3 + s * 0.2, al = court ? 0.55 : 1;
    for (let j = 0; j < gusts; j++) {
      const a0 = rnd() * TAU, bx = x + Math.cos(a0) * half * rr(0.5, 1.05), bz = z + Math.sin(a0) * half * rr(0.5, 1.05), col = pick(cols);
      const tall = rnd() < 0.3, k = n((tall ? 2 : 3) + s * 1.1), t1 = tw + rnd() * 0.25;
      for (let i = 0; i < k; i++) {
        const a = a0 + (rnd() - 0.5) * 1.4, sp = (tall ? rr(0.2, 0.8) : rr(0.8, 2.4)) * (0.6 + s * 0.12), up = tall ? rr(1.4, 2.8) * (0.7 + s * 0.1) : rr(0.2, 0.9);
        const c = rnd() < 0.3 ? pick(cols) : col, cc = paleDust(c);
        P.emit(PR.smoke, bx + (rnd() - 0.5) * 0.4, gy + rr(0.1, 0.6), bz + (rnd() - 0.5) * 0.4, Math.cos(a) * sp, up, Math.sin(a) * sp, t1 + rnd() * 0.35, rr(0.7, 2) * sz,
          { gy, c0: c, c1: [(c[0] + cc[0]) * 0.5, (c[1] + cc[1]) * 0.5, (c[2] + cc[2]) * 0.5], a: rr(0.2, 0.38) * al, g: -0.22, drag: rr(0.9, 1.8), life: rr(1.8, 3), fout: 0.4 });
      }
      // grit thrown out of the gust: chips (Concord) or splinters and bark (Court) that fall back at once
      for (let i = 0, m = n(3 + s); i < m; i++) { const d = dir(0.5), sp2 = rr(1.5, 3.5); P.emit(court ? PR.splinter : PR.chip, bx, gy + rr(0.2, h * 0.6), bz, d[0] * sp2, d[1] * sp2, d[2] * sp2, t1 + rnd() * 0.2, rr(0.7, 1.2), { gy, c0: court ? lin(0x9a7a52) : lin(pick(CHIP_CONCORD)) }); }
    }
    // the low skirt rolling out from the whole foot, thicker on the first wave
    // (in the ground's own colour: the walls' dust settles into what they were thrown on)
    for (let i = 0, k = n((w ? 3 : 6) + s * 2.2); i < k; i++) { const a = rnd() * TAU, sp = rr(1.2, 3) * (0.4 + s * 0.15), c = G && rnd() < 0.7 ? G.dust : pick(cols); P.emit(PR.dust, x + Math.cos(a) * half, gy + 0.15, z + Math.sin(a) * half, Math.cos(a) * sp, rr(0.1, 0.5), Math.sin(a) * sp, tw + rnd() * 0.3, rr(0.9, 1.6) * sz * 1.3, { gy, c0: c, c1: paleDust(c), a: rr(0.3, 0.5) * al, life: rr(1.8, 3.2) }); }
    // the Court's: motes of its light drifting out of the dust and settling, and pollen hanging in it
    if (court) for (let i = 0, k = n(6 + s * 2); i < k; i++) { const a = rnd() * TAU, d = half * rr(0.2, 1.2); P.emit(PR.mote, x + Math.cos(a) * d, gy + rr(0.3, h), z + Math.sin(a) * d, Math.cos(a) * 0.3, rr(0.1, 0.5), Math.sin(a) * 0.3, tw + rnd() * 1.5, 1, { c0: rnd() < 0.6 ? C.fey : lin(0xf0e8a0, 3), life: rr(2, 3.5), g: -0.05 }); }
  }
  function collapse(o, b, team) {
    const { x, z } = o, gy = H(x, z), s = b.size || 2, half = s * 0.42, h = Math.min(3, 0.7 * s), court = b.faction === 'court';
    // The building comes down by its own model (rig.js rigCollapse, driven by the timing returned below): a lurch, then
    // its walls fold over and its roof drops into the shell, part after part, over `dur` s (2.6 for a tower, 3 for a
    // Town Hall: at 1.9 s the fall was over before the eye had found it in a fight). It then lies as its own wreck,
    // in its materials and the owner's colour, blackened as far as `burn` says, and sinks away after `hold` s; the
    // rubble decal and the settled pieces stay longer. Here: what goes with the fall.
    // (a small building, a tower, takes a little longer than its size says: its topple has to last long enough to be
    // seen at game zoom, where it is a few dozen pixels tall)
    // The owner: from the death to nothing standing in 3 to 4 s, whatever the size (units walked through chest-high
    // wreckage for a minute). So the fall is quick (1.8 s for a tower or a Barracks, 2.3 for a Town Hall or a Heart
    // Grove) and what has fallen settles into the ground and fades over the next second or so (3 s in all for the
    // small, 4 for the largest); flat marks, a few low pieces, embers and a thin wisp of smoke stay longer.
    const dur = s <= 2 ? 1.8 : s <= 3 ? 2 : 2.3, t = now, hold = dur + 0.2, sinkS = s <= 2 ? 1 : s <= 3 ? 1.2 : 1.5;
    const G = GROUND[surfaceAt(x, z)] || GROUND.earth, gd = paleDust(G.dust);
    // the first blow: blasts inside it (Concord: its boilers and stores going up), or the trunk cracking open (Court:
    // a hard green flash and a burst of its light)
    if (!court) for (let i = 0; i < 1 + Math.floor(s / 2); i++) explosion(x + (rnd() - 0.5) * half * 1.4, gy + h * rr(0.35, 0.8), z + (rnd() - 0.5) * half * 1.4, rr(0.6, 0.9) + s * 0.08, { delay: i * 0.22 + rnd() * 0.08, mat: 'stone', shake: false, crater: false });
    else { flash(x, gy + h * 0.6, z, 1 + s * 0.6, lin(0xc0ffb0, 2.5), t, 0.2); for (let i = 0, k = n(16 + s * 5); i < k; i++) { const d = dir(1); P.emit(PR.mote, x + d[0] * half, gy + rr(0.2, h), z + d[2] * half, d[0] * 1.5, rr(0.6, 1.8), d[2] * 1.5, t + rnd() * dur, 1, { c0: rnd() < 0.5 ? C.fey : C.feyViolet }); } }
    shake(x, gy, z, 0.04 + s * 0.012);
    shake(x, gy, z, 0.03 + s * 0.012, t + dur * 0.62);
    // The beat that says "it is going": what the eye catches at game zoom however small the building. Concord: a hot
    // flash and a fountain of sparks from where it breaks, as the top starts to go; Court: a crack (splinters flung out
    // of the trunk) and its crown let go in a burst of leaves, big enough to read from afar, drifting down round it
    const tb = t + dur * 0.22;
    if (!court) {
      flash(x, gy + h * 0.5, z, 1.6 + s * 0.6, lin(0xffc070, 5), tb, 0.18);
      sparks(x, gy + h * 0.45, z, n(14 + s * 4), tb, null, 1.8, 1.3);
      for (let i = 0, k = n(5 + s * 2); i < k; i++) { const d = dir(0.6), sp = rr(2, 4.5); P.emit(PR.ember, x + d[0] * half * 0.5, gy + h * rr(0.3, 0.6), z + d[2] * half * 0.5, d[0] * sp, d[1] * sp + 1, d[2] * sp, tb + rnd() * 0.2, 1.3); }
    } else {
      for (let i = 0, k = n(8 + s * 3); i < k; i++) { const d = dir(0.3), sp = rr(2.5, 5); P.emit(PR.splinter, x + d[0] * half * 0.3, gy + h * rr(0.25, 0.5), z + d[2] * half * 0.3, d[0] * sp, d[1] * sp + 1.5, d[2] * sp, t + dur * 0.08 + rnd() * 0.1, rr(1.1, 1.6), { gy }); }
      for (let i = 0, k = n(30 + s * 14); i < k; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * half * 1.4, sp = rr(0.3, 1.6);
        P.emit(rnd() < 0.55 ? PR.leaf : PR.deadLeaf, x + Math.cos(a) * d, gy + h * rr(0.8, 1.5), z + Math.sin(a) * d, Math.cos(a) * sp, rr(0.2, 1.4), Math.sin(a) * sp, t + dur * rr(0.04, 0.4), rr(1.8, 2.8), { gy, life: rr(3, 5) }); }
    }
    // the fall in three waves, as the shader's parts go (most land between a third and nine tenths of `dur`): pieces
    // thrown off where walls break, a gust of dust out of the foot, sparks and fire (Concord) or splinters, bark and
    // leaves (Court)
    for (let w = 0; w < 3; w++) {
      const tw = t + dur * (0.3 + w * 0.27);
      for (let i = 0, k = n(4 + s * 2.5); i < k; i++) {
        const a = rnd() * TAU, px = x + Math.cos(a) * half * rr(0.6, 1.05), pz = z + Math.sin(a) * half * rr(0.6, 1.05), py = gy + h * rr(0.25, 0.8) * (1 - w * 0.25);
        const kind = court ? (rnd() < 0.6 ? 'bough' : 'wood') : (rnd() < 0.75 ? 'stone' : 'wood'), sp = rr(0.6, 1.8);
        DB.add(px, py, pz, Math.cos(a) * sp, rr(0.4, 1.6), Math.sin(a) * sp, tw + rnd() * 0.25, hold + sinkS + rr(-0.5, 1.5), kind === 'stone' ? [rr(0.1, 0.2), rr(0.07, 0.12), rr(0.08, 0.16)] : kind === 'bough' ? [0.07, rr(0.35, 0.6), 0.07] : [0.05, rr(0.25, 0.45), 0.05], rr(3, 8),
          lin(kind === 'stone' ? pick(CHIP_CONCORD) : kind === 'bough' ? pick([0x5c4733, 0x3a2c20]) : pick([0x6a5038, 0x4e3524])), gy, { bounce: 0.2 });
      }
      collapseDust(x, z, gy, half, h, s, tw, court, w, G);
      if (court) {
        for (let i = 0, k = n(6 + s * 3); i < k; i++) { const d = dir(0.4), sp = rr(1.5, 3.5); P.emit(PR.splinter, x + d[0] * half, gy + h * rr(0.3, 0.8), z + d[2] * half, d[0] * sp, d[1] * sp + 1, d[2] * sp, tw + rnd() * 0.2, rr(0.9, 1.4), { gy }); }
        for (let i = 0, k = n(3 + s); i < k; i++) { const d = dir(0.4), sp = rr(1.2, 2.5); P.emit(PR.bark, x + d[0] * half * 0.7, gy + h * rr(0.3, 0.7), z + d[2] * half * 0.7, d[0] * sp, d[1] * sp + 1.5, d[2] * sp, tw + rnd() * 0.2, 1, { gy }); }
        for (let i = 0, k = n(10 + s * 4); i < k; i++) P.emit(w ? PR.deadLeaf : PR.leaf, x + (rnd() - 0.5) * half * 2.2, gy + h * rr(0.7, 1.3), z + (rnd() - 0.5) * half * 2.2, (rnd() - 0.5), rr(0, 0.5), (rnd() - 0.5), tw + rnd() * 0.5, 1.3, { gy, life: rr(2.5, 4.5) });
      } else {
        for (let i = 0; i < 2; i++) { const a = rnd() * TAU; sparks(x + Math.cos(a) * half * 0.8, gy + h * rr(0.3, 0.7), z + Math.sin(a) * half * 0.8, n(6 + s * 2), tw + rnd() * 0.3, null, 1.2, 0.9); }
        // (tongues of fire standing in the broken shell, not fireballs: round orange billows over every wreck read as cotton)
        for (let i = 0, k = n(6 + s * 2); i < k; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * half * 0.8, fy = gy + h * rr(0.08, 0.3); P.emit(PR.flame, x + Math.cos(a) * d, fy, z + Math.sin(a) * d, 0, 0, 0, tw + rnd() * 0.5, rr(0.7, 1.1), { gy: fy }); }
      }
    }
    // what remains once the wreck has gone into the ground: flat marks (a rubble decal over the footprint in the
    // ground's colour and a scorch, about a minute), a few low pieces no taller than the grass, embers, and a thin wisp
    // of smoke that dies out in about 20 s (and for the Concord a little fire guttering in the shell while it stands)
    const te = t + dur;
    { const rt = RUBBLE_TINT[surfaceAt(x, z)] || [1, 1, 1], rc = court ? lin(0x8a8a6a) : [0.56, 0.52, 0.5];   // (darker under the wreck: brick-red pieces of the decal round it read as flat paint)
      const rcol = [rc[0] * rt[0], rc[1] * rt[1], rc[2] * rt[2]], r0 = rnd() * TAU;
      DC.add(DTILE.RUBBLE, x, z, s * 1.25, r0, t + dur * 0.5, 60, { fin: 1.2, fout: 20, col: rcol });
      if (surfaceAt(x, z) === 'snow') DC.add(DTILE.SCORCH3, x, z, s * 1.4, rnd() * TAU, te + 2, 58, { fin: 4, fout: 20, col: [6.4, 6.7, 7.4], alpha: 0.45 }); }
    groundMark(pick([DTILE.SCORCH, DTILE.SCORCH2]), x, z, s * 1.35, t, 60, { glow: court ? 0 : 0.2, glowT: 3, fout: 20, alpha: 0.6 });
    // (flat pieces: the tallest about a tenth of a tile, laid as the wreck goes down)
    for (let i = 0, k = n(3 + s * 1.5); i < k; i++) { const a = rnd() * TAU, d = half * rr(0.5, 1.3); DB.add(x + Math.cos(a) * d, gy + 0.05, z + Math.sin(a) * d, 0, 0, 0, t + hold, rr(35, 55), court ? [0.05, rr(0.25, 0.45), 0.05] : [rr(0.08, 0.16), rr(0.04, 0.08), rr(0.07, 0.14)], 0, lin(court ? pick([0x5c4733, 0x3a2c20, 0x55683a]) : pick(CHIP_CONCORD)), gy, { bounce: 0 }); }
    addTimed({ t0: t + dur * 0.5, dur: 20, rate: 1.2 + s * 0.5, fn: (tt, f) => {
      if (rnd() < f * 0.8) return;
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * half * 0.7, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = gy + (tt < t + hold ? h * 0.2 : 0.05);
      P.emit(court ? PR.dust : PR.hurtSmoke, px, py, pz, 0, 0.45, 0, tt, 0.55 + s * 0.12, { gy, a: court ? 0.22 : 0.42, c0: court ? gd : undefined });
      if (!court && tt < t + hold + 2 && rnd() < 0.6) P.emit(PR.flame, px + (rnd() - 0.5) * 0.3, py - 0.05, pz + (rnd() - 0.5) * 0.3, 0, 0, 0, tt + rnd() * 0.1, rr(0.5, 0.8), { gy });
      if (!court && rnd() < 0.4 * (1 - f)) P.emit(PR.ember, px, gy + 0.1, pz, 0, 0.6, 0, tt, 0.8);
      if (court && f < 0.3 && rnd() < 0.3) P.emit(PR.mote, px, py, pz, 0, 0.4, 0, tt, 0.8, { c0: C.fey, life: rr(1, 2) });
    } });
    // as it settles: a last low skirt of dust round the foot, in the ground's colour, so it goes into its own dust
    for (let i = 0, k = n(5 + s * 2); i < k; i++) { const a = rnd() * TAU, sp = rr(0.4, 1.2); P.emit(PR.dust, x + Math.cos(a) * half * rr(0.6, 1), gy + 0.1, z + Math.sin(a) * half * rr(0.6, 1), Math.cos(a) * sp, rr(0.05, 0.3), Math.sin(a) * sp, t + hold + rnd() * sinkS * 0.6, rr(0.8, 1.3) * (0.3 + s * 0.2), { gy, c0: G.dust, c1: gd, a: rr(0.25, 0.4) * (court ? 0.6 : 1), life: rr(1.5, 2.5) }); }
    // (burn: the Concord's wreck blackens to half over the few seconds it stands, keeping its brick, iron and colour in
    // patches; the Court's withers but chars little)
    return { collapse: [0.05, dur], sink: [hold, sinkS], fadeSink: true, burn: court ? [0.08, 6] : [0.5, 5], rubble: true };
  }

  // ===================================================================================================================
  // emitters: smoke, steam, lights and motes that models declare (on a bone), batched into the same particles
  // ===================================================================================================================
  const EMIT = {
    chimney: (e, x, y, z, t) => P.emit(PR.chimney, x + (rnd() - 0.5) * 0.04, y, z + (rnd() - 0.5) * 0.04, (e.dir ? e.dir[0] : 0) + (rnd() - 0.5) * 0.1, rr(0.5, 0.9) * (e.power || 1), (e.dir ? e.dir[2] : 0) + (rnd() - 0.5) * 0.1, t, e.scale || 1, e.gy !== undefined ? { gy: e.gy } : null),
    smoke: (e, x, y, z, t) => P.emit(PR.smoke, x, y, z, 0, rr(0.4, 0.8), 0, t, (e.scale || 1) * 0.5, e.col ? { gy: e.gy, c0: e.col } : { gy: e.gy }),   // (n-wing: col, for a model's 'plume')
    steam: (e, x, y, z, t) => P.emit(PR.steam, x, y, z, (e.dir ? e.dir[0] : 0) + (rnd() - 0.5) * 0.2, (e.dir ? e.dir[1] : 0.6) + rnd() * 0.3, (e.dir ? e.dir[2] : 0) + (rnd() - 0.5) * 0.2, t, (e.scale || 1) * 0.6, { gy: e.gy }),
    steamjet: (e, x, y, z, t) => { const d = e.dir || [0, 1, 0], s = rr(2, 3.5); P.emit(PR.steam, x, y, z, d[0] * s + (rnd() - 0.5) * 0.4, d[1] * s, d[2] * s + (rnd() - 0.5) * 0.4, t, (e.scale || 1) * 0.5, { drag: 4, life: rr(0.5, 0.9), gy: e.gy }); },
    exhaust: (e, x, y, z, t) => P.emit(PR.smoke, x, y, z, (e.dir ? e.dir[0] : 0) * 0.5, rr(0.3, 0.6), (e.dir ? e.dir[2] : 0) * 0.5, t, (e.scale || 1) * 0.35, { a: 0.55, life: rr(1.4, 2.2), gy: e.gy }),
    furnace: (e, x, y, z, t) => { P.emit(PR.glow, x, y, z, 0, 0, 0, t, (e.scale || 1) * 0.8, { c0: lin(0xff8030, 1.2 + rnd()), life: 0.35 }); if (rnd() < 0.25) P.emit(PR.ember, x, y, z, (rnd() - 0.5) * 0.4, rr(0.6, 1.2), (rnd() - 0.5) * 0.4, t, 0.8); },
    torch: (e, x, y, z, t) => { P.emit(PR.flame, x, y, z, 0, 0, 0, t, (e.scale || 1) * 0.6, { life: rr(0.3, 0.45) }); if (rnd() < 0.2) P.emit(PR.ember, x, y + 0.1, z, 0, 0.6, 0, t, 0.6); if (rnd() < 0.3) P.emit(PR.glow, x, y + 0.08, z, 0, 0, 0, t, (e.scale || 1) * 0.7, { c0: lin(0xffa050, 0.5), life: 0.3 }); },
    // (a fire: tongues with sparks, dark smoke over it lit from below, and after dark a soft flicker of its light on
    // the ground round it)
    fire: (e, x, y, z, t) => { const s = e.scale || 1; P.emit(PR.flame, x + (rnd() - 0.5) * 0.2 * s, y, z + (rnd() - 0.5) * 0.2 * s, 0, 0, 0, t, s * rr(1, 1.6), { gy: e.gy }); if (rnd() < 0.3) P.emit(PR.ember, x, y + 0.2, z, (rnd() - 0.5) * 0.5, 1, (rnd() - 0.5) * 0.5, t, 1); if (rnd() < 0.35) P.emit(PR.hurtSmoke, x, y + 0.45 * s, z, 0, 0.5, 0, t + 0.1, s, { gy: e.gy, flags: 20, c0: lin(0x2c2824), c1: lin(0x5a544e) }); const nk = shared.uNight.value; if (nk > 0.2 && rnd() < 0.25) P.emit(PR.pool, x, (e.gy !== undefined ? e.gy : H(x, z)) + 0.04, z, 0, 0, 0, t, s * rr(1.6, 2.2), { c0: lin(0xff8a40, 0.35 * nk), life: 0.35, fin: 0.3, fout: 0.5, gy: e.gy }); },
    embers: (e, x, y, z, t) => P.emit(PR.ember, x + (rnd() - 0.5) * 0.3, y, z + (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.4, rr(0.5, 1), (rnd() - 0.5) * 0.4, t, e.scale || 1),
    sparks: (e, x, y, z, t) => sparks(x, y, z, 2, t, e.col, 0.6),
    motes: (e, x, y, z, t) => { const a = rnd() * TAU, r = rnd() * (e.radius || 0.3); P.emit(PR.mote, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, rr(0.2, 0.6), 0, t, e.scale || 0.8, { c0: e.col || C.fey, life: rr(1.2, 2.2) }); },
    fireflies: (e, x, y, z, t) => { const a = rnd() * TAU, r = rnd() * (e.radius || 1.5); P.emit(PR.firefly, x + Math.cos(a) * r, y + rr(0, 0.8), z + Math.sin(a) * r, 0, 0, 0, t, e.scale || 1); },
    hurtsmoke: (e, x, y, z, t) => P.emit(PR.hurtSmoke, x, y, z, 0, 0.4, 0, t, e.scale || 1, { gy: e.gy }),
    // dust off tracks and feet: low, pale, in the ground's colour, thrown back along the way the vehicle goes and
    // laid as a short streak of small puffs behind it, settling within a second (big brown puffs that hung for two
    // and a half seconds stood behind every Ironclad as blobs)
    dust: (e, x, y, z, t) => {
      const gy = H(x, z), sf = surfaceAt(x, z) || 'earth'; if (sf === 'water') return;
      const G = GROUND[sf] || GROUND.earth, dc = sf === 'snow' ? G.dust : paleDust(G.dust), vx = e.vx || 0, vz = e.vz || 0, v = Math.hypot(vx, vz);
      const ux = v > 0.05 ? vx / v : 0, uz = v > 0.05 ? vz / v : 0, sc = Math.min(1.2, e.scale || 0.6) * 0.6;
      for (let i = 0; i < 2; i++) {
        const b = rr(0.05, 0.35) * (i + 1);
        P.emit(PR.dust, x - ux * b + (rnd() - 0.5) * 0.08, gy + 0.04, z - uz * b + (rnd() - 0.5) * 0.08, -ux * v * rr(0.15, 0.35) + (rnd() - 0.5) * 0.3, rr(0.05, 0.25), -uz * v * rr(0.15, 0.35) + (rnd() - 0.5) * 0.3, t, sc * rr(0.8, 1.2),
          { gy, c0: dc, c1: dc, a: 0.42, life: rr(0.6, 1), drag: 3.5, fout: 0.3, g: 0 });
      }
    },
  };
  const emitters = new Set();
  const emitterApi = {
    // add({ kind, x, y, z, rate (per second), scale, dir: [x, y, z], col, radius, power, get: () => [x, y, z] }):
    // returns a handle: h.set(x, y, z), h.rate = n, emitters.remove(h)
    add(spec) { const h = Object.assign({ rate: 5, acc: rnd(), on: true }, spec); h.set = (x, y, z) => { h.x = x; h.y = y; h.z = z; }; if (h.gy === undefined && h.x !== undefined) h.gy = H(h.x, h.z); emitters.add(h); return h; },
    remove(h) { emitters.delete(h); },
    clear() { emitters.clear(); },
    get size() { return emitters.size; },
    kinds: Object.keys(EMIT),
  };
  function runEmitter(h, dt, rate, fn) {
    h.acc += rate * dt;
    while (h.acc >= 1) { h.acc -= 1; fn(now - rnd() * dt); }
  }

  // ===================================================================================================================
  // state from the entity list: burning buildings, building work, status marks, exhaust, prints in snow and mud
  // ===================================================================================================================
  const est = new Map();            // per entity: what the effects remember between frames
  let fd = [];
  const FL = { cloak: 1 << 16, root: 1 << 24, slow: 1 << 25, shred: 1 << 26, boost: 1 << 28, weak: 1 << 30, landed: 1 << 23, empower: 1 << 21, tonic: 32, aim: 256, work: 64, moved: 1 };
  // prints: the style of each kind as tracks.js has it (0 boots, 1 paws, 2 hooves, 3 wheel ruts, 4 track ruts, 5 the
  // Walker's feet, 6 spider legs, 7 great pads), and per style how a print is laid in the 3D view, in units of the
  // walker's radius R: the decal's width w and length l (the print fills about half to three quarters of it), the step
  // from one print to the next along the way, and how far left and right of the line the feet fall. Measured against the
  // models as drawn (drawscale.js), top-down beside their own prints: a Rifleman's boot about 0.15 tile, the Walker's
  // three-toed foot 0.35, the Behemoth's pad about 0.33 with its feet 0.38 either side of its line (at one print per tile
  // crossed and 1.5 x R, the Behemoth's were 1.8-tile blots: the owner, "behemoth tracks in snow are way too big"); ruts
  // the decal's width across both (the texture's ruts at +-0.55 of its half width): the Mortar's driving wheels 0.44
  // either side, the Ironclad's belts 0.46, the Landship's 0.6
  const TRACK_STYLE = { wolf: 1, spitter: 1, boar: 2, mortar: 3, ironclad: 4, landship: 4, walker: 5, spider: 6, mite: 6, behemoth: 7, dragon: 7 };
  const FEET = [
    { tile: DTILE.BOOT, w: 0.45, l: 0.48, step: 0.95, lat: 0.15, mirror: true },
    { tile: DTILE.PAW, w: 0.36, l: 0.36, step: 0.85, lat: 0.2 },
    { tile: DTILE.HOOF, w: 0.32, l: 0.34, step: 0.75, lat: 0.24 },
    { tile: DTILE.RUT, w: 2.6, rut: true },
    { tile: DTILE.TREAD, w: 1.45, rut: true },
    { tile: DTILE.WALKER, w: 0.7, l: 0.7, step: 1.25, lat: 0.36 },
    { tile: DTILE.SPIDER, w: 2.6, l: 1.4, step: 0.8, lat: 0 },
    { tile: DTILE.PAD, w: 0.48, l: 0.48, step: 0.55, lat: 0.32 },
  ];
  function trackStyle(kind) { const u = unitData(kind); if (!u) return -1; const tg = u.tags || []; if ((tg.includes('air') && !u.flight) || tg.includes('rail') || u.noTracks) return -1; return kind in TRACK_STYLE ? TRACK_STYLE[kind] : tg.includes('infantry') || tg.includes('fey') ? 0 : tg.includes('beast') ? 1 : 4; }
  // the prints of one stretch of a walker's way: from (x0, z0) to (x1, z1), its style st and radius R; prints fall at
  // whole steps along the line (the same for every stretch of it, so stretches join), left and right in turn; ruts are
  // one strip the stretch's length
  // (pad: how far a rut strip runs past the stretch's ends; trackCell's stretches are each a tile's piece of a line
  // through a rounded point at a rounded heading, so they are padded to overlap rather than show as dashes)
  function layPrints(x0, z0, x1, z1, st, R, surf, age, pad = 0.06) {
    const F = FEET[st], dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
    if (!F || L < 1e-3) return;
    const c = dx / L, s = dz / L, hd = Math.atan2(dz, dx);
    if (F.rut) { api.track((x0 + x1) / 2, (z0 + z1) / 2, hd, F.tile, F.w * R, surf, L + pad, age); return; }
    const step = F.step * R, lat = F.lat * R, q0 = x0 * c + z0 * s;
    for (let n = Math.ceil(q0 / step); n * step < q0 + L; n++) {
      const u = n * step - q0, side = n & 1 ? 1 : -1;
      api.track(x0 + c * u - s * lat * side, z0 + s * u + c * lat * side, hd, F.tile, F.w * R * (F.mirror ? side : 1), surf, F.l * R, age);
    }
  }
  let lastSync = [];
  function sync(ents, c) {
    if (c) ctx = c;
    lastSync = ents;
    known.clear(); for (const e of ents) known.set(e.id, e);
  }
  function stateFrame(dt) {
    P.frame(); RT.begin();
    const tNow = now, seen = new Set();
    for (const e0 of lastSync) {
      const e = toWorld(e0); if (!e) continue;
      seen.add(e.id);
      let s = est.get(e.id); if (!s) { s = { k: e.kind, p: e.p, hp: e.hp, acc: rnd(), acc2: rnd(), lx: e.x, lz: e.z, side: 1 }; est.set(e.id, s); if (!e.isBld) hatched(e); }
      if (!visible(e.x, e.z) && !e.mine) { s.k = e.kind; continue; }
      if (e.isBld) bldState(e, s, dt);
      else unitState(e, s, dt);
      s.k = e.kind; s.p = e.p; s.hp = e.hp;
    }
    for (const id of est.keys()) if (!seen.has(id)) est.delete(id);
    cocoonFrame();
    // fields, storms, pings, marks: drawn this frame in the per-frame block
    BR.night(shared.uNight.value); thornwalls(); stormFrame(); pingFrame();
    for (let i = rootBursts.length - 1; i >= 0; i--) { const b = rootBursts[i], age = now - b.t0; if (age > 2) { rootBursts.splice(i, 1); continue; } RT.burst(Object.assign(b, { age, h0: H })); }
    RT.night(shared.uNight.value); RT.end();
    for (const [id, until] of marks) if (until < tNow) marks.delete(id);
  }
  // the client's entity (map pixels) as the effects see it (tiles)
  function toWorld(e) {
    if (e.isRes) return null;
    const x = e.x / PX, z = e.y / PX;
    const w = ctx.ent ? ctx.ent(e.id) : null;
    const y = w && w.y !== undefined ? w.y : H(x, z);
    const b = bldData(e.kind);
    return { id: e.id, kind: e.kind, owner: e.owner, x: w ? w.x : x, z: w ? w.z : z, y, h: w && w.h ? w.h : heightOf(e.kind), r: (e.r || 0) / PX || (unitData(e.kind) || {}).radius || 0.4, face: e.face || 0,
      fl: e.fl || 0, hp: e.hp, maxhp: e.maxhp, isBld: !!e.isBld, size: b ? b.size : 0, p: e.extra && e.extra.p, extra: e.extra, ab: e.ab, mine: e.owner === ctx.me, ally: ctx.isAlly ? ctx.isAlly(e.owner) : true };
  }
  function bldState(e, s, dt) {
    const b = bldData(e.kind) || {}, court = b.faction === 'court', size = b.size || 2, half = size * 0.36, h = e.h;
    // finished: the scaffold struck (Concord: dust and planks) or the last growth (Court: motes)
    if (s.p !== undefined && e.p === undefined) built(e, b);
    if (s.k !== e.kind) { refitDone(e); built(e, b); }
    // n-wing (buildings at work): a conversion called off (its extra.cv gone with the kind unchanged) strikes its
    // scaffold and sheeting or husk at once, as a finished construction does, so the old building's return is covered
    const cv = e.extra && Array.isArray(e.extra.cv) ? e.extra.cv : null;
    if (s.cv && !cv && s.k === e.kind) built(e, b);
    s.cv = cv ? cv[1] : 0;
    // a Court conversion regrows the building: motes rise round the husk all the while (as over a construction)
    if (cv && court) runEmitterLike(s, 'accR', dt, 3, (t) => { const a = rnd() * TAU; P.emit(PR.mote, e.x + Math.cos(a) * half, e.y + 0.1, e.z + Math.sin(a) * half, 0, rr(0.4, 0.9), 0, t, 0.8, { c0: lin(0xd8f0ff, 1.3) }); });
    // a unit just finished (the item in hand was a unit and its progress fell back, or the queue shortened from near
    // done): the Concord's steam blown off over the roof, the Court's motes thrown up from it
    const qh = e.extra && e.extra.q && e.extra.q.length ? e.extra.q[0] : null, ql = e.extra && e.extra.q ? e.extra.q.length : 0;
    if (s.qk && !(DATA.upgrades || {})[s.qk] && !(DATA.buildings || {})[s.qk] && !cv && e.p === undefined && s.qp >= 75 && (ql < s.ql || (qh && qh[1] < s.qp - 30))) unitOut(e, court);
    s.qk = qh ? qh[0] : null; s.qp = qh ? qh[1] : 0; s.ql = ql;
    if (b.brood) hollowState(e, s);
    if (e.p !== undefined) {
      const p = e.p / 100;
      if (court) growthCocoon(e, s, b, p);
      runEmitterLike(s, 'acc', dt, court ? 2 : 3, (t) => {
        const a = rnd() * TAU, px = e.x + Math.cos(a) * half, pz = e.z + Math.sin(a) * half;
        if (court) P.emit(PR.mote, px, e.y + 0.1, pz, 0, rr(0.4, 0.9), 0, t, 0.7, { c0: lin(0xe8d8a8, 1.2) });
        // Concord: the work is at the top course (the walls' rising cut, actors.js): mortar dust shaken off it and
        // the odd hammer spark there, a little dust at the foot where the stone is dressed
        else {
          const top = e.y + Math.max(0.1, h * p), ex = e.x + (rnd() - 0.5) * half * 2, ez = e.z + (rnd() - 0.5) * half * 2, r3 = rnd();
          if (r3 < 0.4) P.emit(PR.dust, ex, top, ez, 0, -0.1, 0, t, 0.45, { gy: e.y, a: 0.35, c0: lin(0xb8a888) });
          else if (r3 < 0.75) sparks(ex, top, ez, 2, t, null, 0.4);
          else P.emit(PR.dust, px, e.y + 0.1, pz, 0, 0.2, 0, t, 0.5, { gy: e.y, a: 0.4 });
        }
      });
      return;
    }
    // research under way (the owner's and allies' only: it gives the research away): a turning cog over a furnace
    // glow with a puff of steam each turn (Concord), a ring of glyphs over a green heart with motes rising (Court)
    const q0 = e.extra && e.extra.q && !e.extra.qw ? e.extra.q[0] : null;
    if (q0 && e.ally && (DATA.upgrades || {})[q0[0]]) {
      const y = e.y + h + 0.25, k = 0.5 + 0.5 * Math.sin(now * 4.4);
      P.put(court ? TILE.RUNE : TILE.GEAR, 2, e.x, y, e.z, 1.1, court ? lin(0xc0ffb0, 1.2 + k) : lin(0xffc070, 1 + k * 0.6), 1, 1, now * (court ? 0.6 : 1.4));
      P.put(TILE.GLOW, 0, e.x, y, e.z, 1.4, court ? lin(0x90ff90, 0.6 + 0.4 * k) : lin(0xff8a30, 0.6 + 0.4 * k), 1, 1);
      runEmitterLike(s, 'acc2', dt, court ? 4 : 1.4, (t) => court ? P.emit(PR.mote, e.x + (rnd() - 0.5) * 0.6, y, e.z + (rnd() - 0.5) * 0.6, 0, rr(0.4, 0.9), 0, t, 0.8, { c0: C.fey }) : P.emit(PR.steam, e.x, y, e.z, 0, 0.8, 0, t, 0.6));
    }
    // a Court hall that has burnt coal lately breathes embers (fl bit 18)
    if (court && (e.fl & (1 << 18)) && b.townhall) runEmitterLike(s, 'acc3', dt, 3, (t) => P.emit(PR.ember, e.x + (rnd() - 0.5) * half, e.y + h * 0.8, e.z + (rnd() - 0.5) * half, 0, 0.8, 0, t, 1));
    // damage: a thread of smoke below two-thirds health, a fire below half, a blaze below a quarter, at spots fixed
    // per building so the fire stays where it started (a site by the damage it has taken, not by its rising health)
    const hf = intact(e);
    if (hf < 0.66 && !b.neutral && e.kind !== 'mine') {
      const nSpots = hf < 0.25 ? 3 : hf < 0.45 ? 2 : 1;
      for (let i = 0; i < nSpots; i++) {
        const fx = e.x + (((e.id * 0.37 + i * 0.41) % 1) - 0.5) * half * 1.4, fz = e.z + (((e.id * 0.61 + i * 0.29) % 1) - 0.5) * half * 1.4, fy = e.y + h * (0.55 + 0.35 * ((e.id * 0.13 + i * 0.7) % 1));
        const key = 'd' + i;
        s[key] = (s[key] || rnd()) + dt * (hf < 0.25 ? 3 : hf < 0.5 ? 2.2 : 1.2) * Q.mult;
        while (s[key] >= 1) { s[key] -= 1; const t = now - rnd() * dt; P.emit(PR.hurtSmoke, fx, fy + 0.2, fz, 0, 0.4, 0, t, hf < 0.25 ? 1.3 : hf < 0.5 ? 1 : 0.7, { gy: e.y, flags: hf < 0.5 ? 20 : 4 }); }
        if (hf < 0.5) {
          const kk = 'f' + i; s[kk] = (s[kk] || rnd()) + dt * (hf < 0.25 ? 9 : 5) * Q.mult;
          while (s[kk] >= 1) { s[kk] -= 1; const t = now - rnd() * dt; P.emit(PR.flame, fx + (rnd() - 0.5) * 0.15, fy - 0.05, fz + (rnd() - 0.5) * 0.15, 0, 0, 0, t, hf < 0.25 ? rr(1.4, 2) : rr(0.9, 1.3)); if (rnd() < 0.2) P.emit(PR.ember, fx, fy + 0.2, fz, 0, 1, 0, t, 1); }
          P.put(TILE.GLOW, 0, fx, fy + 0.1, fz, hf < 0.25 ? 1.6 : 1.1, lin(0xff7a30, 0.9 + 0.3 * Math.sin(now * 13 + i * 2) * Math.sin(now * 7.3 + i)), 1, 1);
        }
      }
    }
  }
  // ---- cocoons (fx/cocoon.js). A Brood Hollow's queue (extra.cc) losing a cocoon marks a hatching; the beast that
  // appears near it within a moment, of that owner and a kind hatched from charges, is shown splitting out of a
  // cocoon of its own size at the spot where it stands (court.md B7: 0.5 for a wolf .. 2.0 for the Behemoth)
  const hatchWait = [], hatches = [];
  function hollowState(e, s) {
    const n = e.extra && e.extra.cc ? e.extra.cc.length : 0;
    if (s.cc !== undefined && n < s.cc) for (let k = n; k < s.cc; k++) hatchWait.push({ owner: e.owner, x: e.x, z: e.z, t: now });
    s.cc = n;
  }
  function hatched(e) {
    const u = unitData(e.kind); if (!u || !u.charges) return;
    const k = hatchWait.findIndex((w) => w.owner === e.owner && now - w.t < 2 && Math.hypot(w.x - e.x, w.z - e.z) < 12);
    if (k < 0) return;
    // the model layer unfolds the beast from the cocoon's split (0.3 s on: actors.js ctx.hatched), the pack's too
    if (ctx.hatched) ctx.hatched(e.id, 0.3);
    // a pack hatches together (wolves): one cocoon for the pack, the rest only burst motes
    const w = hatchWait[k]; if (!w.done) { w.done = true; w.n = 0; } w.n++;
    if (w.n > 1 && hatches.some((h) => Math.hypot(h.x - e.x, h.z - e.z) < 1.5 && now - h.t0 < 0.3)) return;
    if (w.n >= (u.pack || 1)) hatchWait.splice(k, 1);
    hatch(e.x, e.z, e.y, Math.max(0.5, Math.min(2, (u.radius || 0.5) * 2.2)), e.owner, !!(u.tags || []).includes('air'));
  }
  function teamGlow(owner) { const t = ctx.color && owner != null ? lin(ctx.color(owner)) : lin(0xb8ffb0); const m = Math.max(t[0], t[1], t[2], 0.05); return [t[0] / m * 0.6 + 0.25, t[1] / m * 0.6 + 0.35, t[2] / m * 0.6 + 0.2]; }
  // one hatching: the cocoon swells out of the ground (0.3 s), splits (0.3..0.7), lies open and sinks (to 2.6 s);
  // silk shreds, sap and motes as it splits, a wet stain left on the ground
  function hatch(x, z, y, sc, owner, flyer) {
    const col = teamGlow(owner), h = { x, z, y: y === undefined ? H(x, z) : Math.min(y, H(x, z) + 0.1), r: 0.42 * sc, h: 0.9 * sc, t0: now, col, spin: rnd() * TAU, popped: false };
    hatches.push(h);
    for (let i = 0, k = n(8); i < k; i++) P.emit(PR.mote, x + (rnd() - 0.5) * h.r * 2, h.y + 0.05, z + (rnd() - 0.5) * h.r * 2, 0, rr(0.2, 0.5), 0, now + rnd() * 0.3, 0.7, { c0: C.fey });
    DC.add(DTILE.ACID, x, z, h.r * 3.2, rnd() * TAU, now + 0.35, 14, { alpha: 0.55, col: lin(0x3a4a20), fout: 6 });
    if (flyer) for (let i = 0, k = n(6); i < k; i++) P.emit(PR.dust, x, h.y + 0.1, z, (rnd() - 0.5) * 2.5, 0.3, (rnd() - 0.5) * 2.5, now + 0.6 + rnd() * 0.2, 0.8 * sc, { gy: h.y, c0: lin(0x9a9070), a: 0.35 });
  }
  function hatchPop(h) {
    const k = n(Math.round(10 + 8 * h.h));
    for (let i = 0; i < k; i++) { const a = rnd() * TAU, sp = rr(0.6, 1.8); P.emit(PR.drop, h.x + Math.cos(a) * h.r * 0.6, h.y + h.h * rr(0.3, 0.8), h.z + Math.sin(a) * h.r * 0.6, Math.cos(a) * sp, rr(0.8, 2.2), Math.sin(a) * sp, now, 0.8, { c0: lin(0x9ab850, 1.2), gy: h.y }); }
    for (let i = 0; i < k; i++) { const a = rnd() * TAU; P.emit(PR.mote, h.x + Math.cos(a) * h.r, h.y + h.h * rr(0.2, 1), h.z + Math.sin(a) * h.r, Math.cos(a) * 0.6, rr(0.6, 1.6), Math.sin(a) * 0.6, now + rnd() * 0.2, 0.9, { c0: lin([h.col[0] * 0.8, h.col[1], h.col[2] * 0.8], 4) }); }
    for (let i = 0, kk = n(6); i < kk; i++) { const a = rnd() * TAU; DB.add(h.x + Math.cos(a) * h.r, h.y + h.h * rr(0.4, 0.9), h.z + Math.sin(a) * h.r, Math.cos(a) * 1.2, rr(1, 2.4), Math.sin(a) * 1.2, now, rr(1.5, 2.5), [0.02, rr(0.12, 0.22) * h.h, 0.05], rr(4, 9), lin(0xd8d0b0), h.y, { bounce: 0.1, rough: 0.9 }); }
    flash(h.x, h.y + h.h * 0.5, h.z, 0.6 + h.r * 1.5, lin(h.col, 1.6), now, 0.2);
  }
  function cocoonFrame() {
    CC.begin();
    for (let i = hatches.length - 1; i >= 0; i--) {
      const h = hatches[i], t = now - h.t0;
      if (t > 2.6) { hatches.splice(i, 1); continue; }
      if (!h.popped && t >= 0.3) { h.popped = true; hatchPop(h); }
      const glow = (t < 0.3 ? 1 + 3 * t / 0.3 : Math.max(0, 4 - (t - 0.3) * 4)) * 1.3;   // (the seam map is a 0.5 grey)
      CC.put({ x: h.x, y: h.y, z: h.z, r: h.r, h: h.h, swell: Math.min(1, t / 0.3), open: smooth01((t - 0.3) / 0.4), sink: smooth01((t - 1.4) / 1.2), glow, col: h.col, spin: h.spin });
    }
    for (const g of growing) CC.put(g);
    growing.length = 0;
    for (let i = hatchWait.length - 1; i >= 0; i--) if (now - hatchWait[i].t > 2) hatchWait.splice(i, 1);
    CC.end();
  }
  const growing = [];
  // the Court's growth over a plot under construction ([growthCocoon], court.md "Construction"): a low mound of woven
  // roots and heaped soil in bark and earth colours that rises over the first 30%, a faint warmth in its seams (never
  // brighter than the finished building, nor in the owner's colour), and from a quarter of the way parts and slowly
  // sinks back into the earth while the building grows out of it through the rising cut (as the models' own cocoons
  // do: growthPose, no step in it anywhere). A model that brings its own growth (a
  // `build` clip: the Hollow, the Den, the Stormwarden Oak ...) is left to it.
  const OWN_GROWTH = new Set(['lanternshroom', 'glade', 'moonwell', 'hollow', 'den', 'thornspitter']);
  const ownGrowth = (kind) => (ctx.hasClip ? ctx.hasClip(kind, 'build') : OWN_GROWTH.has(kind));
  const WARM = [1, 0.62, 0.32];
  function growthCocoon(e, s, b, p) {
    if (ownGrowth(e.kind)) return;
    const size = b.size || 2, r = size * 0.42, h = Math.min(size * 0.3, Math.max(0.45, e.h * 0.35));
    if (s.spin === undefined) s.spin = rnd() * TAU;
    const glow = (0.8 + 0.2 * Math.sin(now * 1.3 + e.id)) * (1 - smooth01((p - 0.3) / 0.4)) * (0.12 + 0.1 * shared.uNight.value);
    growing.push({ x: e.x, y: e.y, z: e.z, r, h, swell: 0.15 + 0.85 * smooth01(p / 0.3), open: smooth01((p - 0.25) / 0.55) * 0.6, sink: smooth01((p - 0.45) / 0.5), glow, col: WARM, spin: s.spin });
  }
  // graphics memory the layer holds (MB): the instance buffers of the three layers and the cocoons, the atlases with
  // their mipmaps and the cocoon's two textures (256 x 256)
  function gpuMB() {
    const tx = (t) => { const im = t && t.image; return im && im.width ? im.width * im.height * 4 * 4 / 3 : 0; };
    const b = P.cap * 8 * 16 + DC.cap * 7 * 16 + DT.cap * 7 * 16 + DB.cap * 6 * 16 + CC.mesh.instanceMatrix.array.length * 4 * 4 / 3 + tx(atlasP.tex) + tx(atlasD.tex) + 2 * 256 * 256 * 4 * 4 / 3;
    return +(b / 1048576).toFixed(2);
  }
  function runEmitterLike(s, key, dt, rate, fn) { s[key] = (s[key] || 0) + dt * rate * Q.mult; while (s[key] >= 1) { s[key] -= 1; fn(now - rnd() * dt); } }
  function built(e, b) {
    const s = b.size || 2, half = s * 0.45;
    if (b.faction === 'court') { for (let i = 0, k = n(12); i < k; i++) { const a = rnd() * TAU; P.emit(PR.mote, e.x + Math.cos(a) * half, e.y + rr(0, e.h), e.z + Math.sin(a) * half, Math.cos(a) * 0.5, rr(0.5, 1.5), Math.sin(a) * 0.5, now, 0.8, { c0: lin(0xe8d8a8, 1.6) }); }
      // the flourish (court.md "Construction"): a faint warm ring runs out over the plot and the soil settles (it is
      // the building's moment, not the effect's: nothing here outshines it, by night least of all)
      P.emit(PR.ringGlow, e.x, e.y + 0.05, e.z, 0, 0, 0, now, 1, { s0: 0.5, s1: s * 1.3, c0: lin(0xe0c890, 0.45 - 0.2 * shared.uNight.value), life: 0.6 });
      for (let i = 0, k = n(8); i < k; i++) { const a = i / k * TAU; P.emit(PR.dust, e.x + Math.cos(a) * half, e.y + 0.1, e.z + Math.sin(a) * half, Math.cos(a) * 0.5, 0.15, Math.sin(a) * 0.5, now, 0.8, { gy: e.y, c0: lin(0x6a5238), a: 0.45 }); }
      return; }
    if (e.kind === 'mine') return;
    for (let i = 0, k = n(12); i < k; i++) { const a = i / k * TAU; P.emit(PR.dust, e.x + Math.cos(a) * half, e.y + 0.1, e.z + Math.sin(a) * half, Math.cos(a) * 0.8, 0.2, Math.sin(a) * 0.8, now, 0.9, { gy: e.y, c0: lin(0xb09c7a), a: 0.5 }); }
    for (let i = 0, k = n(12); i < k; i++) { const a = rnd() * TAU; DB.add(e.x + Math.cos(a) * half, e.y + e.h * rr(0.3, 0.9), e.z + Math.sin(a) * half, Math.cos(a) * 0.6, rr(0, 1), Math.sin(a) * 0.6, now, rr(2.5, 4), [0.04, rr(0.3, 0.5), 0.06], rr(2, 6), lin(pick([0xa07a48, 0x5a3e22])), e.y, { bounce: 0.25 }); }
  }
  // n-wing: a unit out of a building (bldState): a short puff of steam over the roof (Concord), a little fountain of
  // motes (Court); light, so a busy base does not boil with it
  function unitOut(e, court) {
    const y = e.y + e.h * 0.85;
    if (court) { for (let i = 0, k = n(10); i < k; i++) { const a = rnd() * TAU; P.emit(PR.mote, e.x + Math.cos(a) * 0.2, y, e.z + Math.sin(a) * 0.2, Math.cos(a) * 0.6, rr(0.8, 1.6), Math.sin(a) * 0.6, now + rnd() * 0.2, 0.9, { c0: lin(0xfff0c0, 1.5) }); } return; }
    for (let i = 0, k = n(5); i < k; i++) P.emit(PR.steam, e.x + (rnd() - 0.5) * 0.3, y, e.z + (rnd() - 0.5) * 0.3, 0, rr(0.8, 1.3), 0, now + rnd() * 0.25, 1.0);
  }
  function refitDone(e) {
    const half = (e.size || 3) * 0.4;
    for (let i = 0, k = n(14); i < k; i++) P.emit(PR.steam, e.x + (rnd() - 0.5) * half * 2, e.y + e.h * rr(0.3, 1), e.z + (rnd() - 0.5) * half * 2, 0, 0.8, 0, now + rnd() * 0.2, 1.2);
    for (let i = 0; i < 4; i++) sparks(e.x + (rnd() - 0.5) * half * 2, e.y + e.h * rr(0.3, 1), e.z + (rnd() - 0.5) * half * 2, 6, now, lin(0xffd890, 8));
    flash(e.x, e.y + e.h * 0.6, e.z, 1.6, lin(0xffc890, 2.5), now, 0.2);
  }
  // dust raised off the ground, paler than the ground it comes from (dust the ground's own colour does not show from
  // the game's camera; a real cloud catches the light)
  const PALE = lin(0xe8e0d0);
  const paleDust = (dc) => [dc[0] * 0.4 + PALE[0] * 0.6, dc[1] * 0.4 + PALE[1] * 0.6, dc[2] * 0.4 + PALE[2] * 0.6];
  function unloadDust(e, gy) {
    const dc = (GROUND[surfaceAt(e.x, e.z)] || GROUND.earth).dust, R = Math.max(1, e.r * 1.6), dk = paleDust(dc);
    for (let i = 0, k = n(18); i < k; i++) { const a = i / k * TAU + rnd() * 0.3, sp = rr(2.2, 3.6); P.emit(PR.dust, e.x + Math.cos(a) * 0.3, gy + 0.08, e.z + Math.sin(a) * 0.3, Math.cos(a) * sp, rr(0.1, 0.3), Math.sin(a) * sp, now + rnd() * 0.05, rr(1, 1.4), { gy, c0: dk, a: 0.75, drag: 3.2 }); }
    for (let i = 0, k = n(8); i < k; i++) { const a = rnd() * TAU, sp = rr(2, 3.5); P.emit(rnd() < 0.5 ? PR.leaf : PR.deadLeaf, e.x + Math.cos(a) * 0.4, gy + 0.1, e.z + Math.sin(a) * 0.4, Math.cos(a) * sp, rr(0.5, 1.2), Math.sin(a) * sp, now, 1.2, { gy }); }
    P.emit(PR.shock, e.x, gy + 0.04, e.z, 0, 0, 0, now, 1, { s0: 0.3, s1: R * 2.6, life: 0.45, a: 0.7, c0: dk });
    for (let i = 0, k = n(4); i < k; i++) P.emit(PR.feather, e.x, e.y + 0.3, e.z, (rnd() - 0.5) * 1.5, rr(0, 0.6), (rnd() - 0.5) * 1.5, now + rnd() * 0.2, 1, { gy });
  }
  function footfall(e, gy, side, t) {
    const f = Math.cos(e.face), g = Math.sin(e.face), r = Math.max(0.5, e.r), x = e.x + f * r * 0.3 - g * side * r * 0.8, z = e.z + g * r * 0.3 + f * side * r * 0.8;
    const ox = -g * side, oz = f * side;   // outward, to the foot's side
    const sf = surfaceAt(x, z) || 'earth', G = GROUND[sf] || GROUND.earth, gy2 = H(x, z);
    if (sf === 'water') { groundBurst(x, z, 0.3, t, sf); return; }
    const dk = paleDust(G.dust);
    // (a low flat splash of pale dust out from under the foot, to its side and forward with the stride, gone within
    // a second: the old fat puffs read from above as large brown blobs round a walking Behemoth)
    for (let i = 0, k = n(7); i < k; i++) { const a = rnd() * TAU, sp = rr(1.4, 2.8); P.emit(PR.dust, x, gy2 + 0.04, z, Math.cos(a) * sp * 0.45 + ox * sp * 0.8 + f * sp * 0.5, rr(0.05, 0.2), Math.sin(a) * sp * 0.45 + oz * sp * 0.8 + g * sp * 0.5, t, rr(0.35, 0.55), { gy: gy2, c0: dk, c1: dk, a: 0.5, drag: 4.5, life: rr(0.55, 0.9), fout: 0.3, g: 0 }); }
    debris(x, gy2 + 0.05, z, n0(4), 'turf', t, 0.45, G.clod, 1.2);
    shake(x, gy2, z, 0.006);
  }
  const ARROW_GLOW = lin(0xe8ffd8, 6);
  const STATUS_C = { root: lin(0x5a8a30), slow: lin(0x80c8ff, 1.4), shred: lin(0xa0ff50, 3), tonic: lin(0xc080ff, 1.4), weak: lin(0xff6040, 3), cloak: lin(0xa8d8ff, 1.2) };
  // the unit a Marksman aims Snipe at: of the units hostile to him in reach, the one nearest his line of sight
  function snipeTarget(e, cx, cz) {
    const ally = (o) => (ctx.isAlly ? ctx.isAlly(o) : true);
    let best = null, bs = 1e9;
    for (const o of lastSync) {
      if (o.isBld || o.isRes || o.owner == null || o.owner < 0 || o.owner === e.owner || ally(o.owner) === ally(e.owner)) continue;
      const dx = o.x / PX - e.x, dz = o.y / PX - e.z, f = dx * cx + dz * cz; if (f < 0.3 || f > 14) continue;
      const side = Math.abs(dx * -cz + dz * cx), sc = side / f;
      if (sc < 0.35 && sc < bs) { bs = sc; best = o.id; }
    }
    return best;
  }
  function unitState(e, s, dt) {
    const u = unitData(e.kind) || {}, tg = u.tags || [], fl = e.fl, gy = H(e.x, e.z), cx = Math.cos(e.face), cz = Math.sin(e.face);
    const air = e.y - gy > 0.3, top = e.y + e.h, rad = Math.max(0.3, e.r);
    // a hurt flying machine trails smoke (below half health), as in 2D; beasts of the air do not
    if (air && e.hp && e.maxhp && e.hp < e.maxhp * 0.5 && tg.includes('mech')) {
      const k = 1 - e.hp / (e.maxhp * 0.5);
      runEmitterLike(s, 'hs', dt, 4 + 10 * k, (t) => { P.emit(PR.hurtSmoke, e.x, e.y + e.h * 0.5, e.z, 0, 0.3, 0, t, 0.5 + 0.4 * k); if (k > 0.5 && rnd() < 0.3) sparks(e.x, e.y + e.h * 0.5, e.z, 1, t); });
    }
    // a transport setting a unit down (the load in fl bits 9-12 drops): the downdraught's ring of dust under it and a
    // puff where the passenger lands
    if (u.capacity) { const ld = (fl >> 9) & 15; if (s.ld != null && ld < s.ld && visible(e.x, e.z)) unloadDust(e, gy); s.ld = ld; }
    // a massive beast walking: each footfall shakes up dust and a little earth beside it, left and right in turn
    if (u.massive && !air && !tg.includes('mech') && (fl & FL.moved)) runEmitterLike(s, 'ff', dt, 2.4 / Q.mult, (t) => { s.fs = -(s.fs || 1); footfall(e, gy, s.fs, t); });
    // statuses (the per-frame block: drawn at the unit wherever it is this frame)
    // (the vines lit as the ground is; their glow a faint pulse in the grain, a fifth of what it was by night: added
    // light, it turned every rooted unit into a green lamp in the dark)
    // Grasping Roots: real roots break out of the ground round the unit and hook over it (fx/roots.js), and wither
    // back when it is let go; under them only churned dark soil and a few leaves and motes. (Flat vines painted on the
    // ground read as a decal that could hold nothing.)
    if (fl & FL.root) { if (!s.rootOn) { s.rootOn = true; s.rootT = now; } }
    else if (s.rootOn) { s.rootOn = false; s.rootOff = now; }
    if (s.rootOn || (s.rootOff && now - s.rootOff < 0.7)) {
      const nk = shared.uNight.value, mg = 1 - 0.75 * nk, wither = s.rootOn ? 0 : clamp((now - s.rootOff) / 0.7);
      RT.grip({ x: e.x, z: e.z, gy, h0: H, r: rad, h: air ? Math.min(2.4, e.y - gy + e.h * 0.6) : e.h, grow: clamp((now - s.rootT) / 0.45), wither, t: now, seed: e.id });
      P.put(TILE.DUST, 2, e.x, gy + 0.04, e.z, rad * 2.6, lin(0x2a2014), 0.4 * (1 - wither), 0, e.id);
      if (s.rootOn) runEmitterLike(s, 'rt', dt, 2, (t) => { const a = rnd() * TAU, lf = rnd() < 0.7; P.emit(lf ? PR.leaf : PR.mote, e.x + Math.cos(a) * rad, gy + 0.1, e.z + Math.sin(a) * rad, 0, rr(0.3, 0.8), 0, t, 0.8, lf ? { gy } : { gy, c0: lin(0xb8ffb0, 2 * mg) }); });
    }
    if (fl & FL.slow) P.put(TILE.SOFTRING, 2, e.x, gy + 0.05, e.z, rad * 3, STATUS_C.slow, 0.8, 1, now * 0.5);
    if (fl & FL.shred) { P.put(TILE.MOTE, 0, e.x + rad * 0.5, top, e.z, 0.25, STATUS_C.shred, 1, 1); runEmitterLike(s, 'sh', dt, 2, (t) => P.emit(PR.drop, e.x + (rnd() - 0.5) * rad, e.y + e.h * 0.6, e.z + (rnd() - 0.5) * rad, 0, 0, 0, t, 0.8, { c0: C.acidLit, gy })); }
    if (fl & FL.tonic) P.put(TILE.GLOW, 2, e.x, gy + 0.05, e.z, rad * 3, STATUS_C.tonic, 0.6 + 0.2 * Math.sin(now * 6 + e.id), 1);
    if (fl & FL.weak) P.put(TILE.STAR, 0, e.x, top + 0.35 + Math.sin(now * 4 + e.id) * 0.04, e.z, 0.3, STATUS_C.weak, 1, 1, Math.PI);
    if (fl & FL.cloak) {
      // (the body itself is drawn as cool glass, actors.js and rig.js role 'see'; under it only a faint ring that
      // breathes, and a rare glint: a bright disc here read as a spotlight on every cloaked unit)
      P.put(TILE.RING, 2, e.x, gy + 0.05, e.z, rad * 2.2, STATUS_C.cloak, 0.05 + 0.025 * Math.sin(now * 3 + e.id), 1, now * 0.4);
      runEmitterLike(s, 'ck', dt, 2, (t) => { const a = rnd() * TAU, hh = rr(0.1, 1) * (e.h || 1); P.emit(PR.mote, e.x + Math.cos(a) * rad * 0.8, e.y + hh, e.z + Math.sin(a) * rad * 0.8, 0, 0.25, 0, t, 0.6, { c0: lin(0xc8e4ff, 1.2), life: 0.5 }); });
    }
    // Patient Hunter's empowered arrow ready (30 Dec, the owner: "the archers exta damage shot being ready is currently
    // marked by a random glowing orb next to them, make it a glowing arrow held ready in their bow"): the arrow on her
    // string glows, shaft and head, in the Court's green, a soft halo round it that breathes, a brighter point at the
    // head, now and then a mote drifting off it; seen from the game's camera by day and at night (the night's own glow
    // is kept lower so it does not bloom into a lamp). Gone the moment she looses: the flag clears with the shot, and
    // that shot's arrow flies glowing (the 'thorn' shot, s.empT). A kind without the sockets (a stand-in) shows nothing.
    if (fl & FL.empower) {
      s.empT = now;
      const a = ctx.sock && ctx.sock(e.id, 'arrowNock'), b = a && ctx.sock(e.id, 'arrowHead');
      if (a && b) {
        const nk = shared.uNight.value, pulse = 0.85 + 0.15 * Math.sin(now * 5 + e.id), g = (1 - 0.45 * nk) * pulse;
        const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
        P.put(TILE.BEAM, 4, a[0], a[1], a[2], 0.05, C.fey.map((v) => v * 0.55 * g), 0.9, 1, 0, dx, dy, dz);
        P.put(TILE.BEAM, 4, a[0], a[1], a[2], 0.016, ARROW_GLOW.map((v) => v * g), 1, 1, 0, dx, dy, dz);
        P.put(TILE.GLOW, 0, b[0], b[1], b[2], 0.22, C.fey.map((v) => v * 0.6 * g), 0.9, 1);
        P.put(TILE.GLOW, 0, a[0] + dx * 0.5, a[1] + dy * 0.5, a[2] + dz * 0.5, 0.42, C.fey.map((v) => v * 0.16 * g), 0.7, 1);
        runEmitterLike(s, 'em', dt, 3, (t) => { const f = rnd(); P.emit(PR.mote, a[0] + dx * f, a[1] + dy * f, a[2] + dz * f, 0, rr(0.1, 0.3), 0, t, 0.35, { c0: C.fey, life: 0.6 }); });
      }
    }
    // Snipe's aim: a red line from the rifle to the target, following it as it walks until the shot. The snapshot does
    // not say whom the Marksman aims at: the enemy nearest his line of sight when the aim begins is taken and kept
    // (a fixed line along his facing stayed on the spot where the target had been)
    if ((fl & FL.aim) && e.kind === 'sniper') {
      const y = e.y + e.h * 0.62, x0 = e.x + cx * 0.4, z0 = e.z + cz * 0.4;
      let tg = s.snId != null ? ent(s.snId) : null;
      if (!tg) { s.snId = snipeTarget(e, cx, cz); tg = s.snId != null ? ent(s.snId) : null; }
      const col = lin(0xff3020, 2 + Math.sin(now * 20));
      if (tg) { const ty = (tg.y !== undefined ? tg.y : H(tg.x, tg.z)) + (tg.h || 0.7) * 0.55; P.put(TILE.BEAM, 4, x0, y, z0, 0.025, col, 1, 1, 0, tg.x - x0, ty - y, tg.z - z0); }
      else P.put(TILE.BEAM, 4, x0, y, z0, 0.025, col, 1, 1, 0, cx * 7, 0, cz * 7);
    } else s.snId = null;
    const mk = marks.get(e.id);
    // Wisp Mark: a wisp of pale blue light hovering over the marked unit, bobbing, with three motes circling it, and two
    // thin rings on the ground turning opposite ways, bright enough to pick the unit out of a crowd at game zoom (a soft
    // ring of light rad x 2.8 across, even dimmed, lay under the target as a white plate, on sand most of all: these
    // are lines, not a fill; and at a third of this the mark was lost at game zoom)
    if (mk && mk > now) {
      const wy = top + 0.6 + Math.sin(now * 2.2 + e.id) * 0.08, ph = now * 2.4 + e.id, fl2 = 0.85 + 0.15 * Math.sin(now * 7 + e.id), pu = 0.5 + 0.5 * Math.sin(now * 3 + e.id);
      P.put(TILE.GLOW, 0, e.x, wy, e.z, 0.75, lin(0x8ac8ff, 1.5 * fl2), 1, 1);
      P.put(TILE.MOTE, 0, e.x, wy, e.z, 0.3, lin(0xeaf6ff, 3.6 * fl2), 1, 1);
      for (let k = 0; k < 3; k++) { const a = ph + k * TAU / 3; P.put(TILE.MOTE, 0, e.x + Math.cos(a) * 0.38, wy + Math.sin(a * 1.7) * 0.09, e.z + Math.sin(a) * 0.38, 0.12, lin(0xb8e0ff, 2.8), 1, 1); }
      P.put(TILE.RING, 2, e.x, gy + 0.05, e.z, rad * 2.3, lin(0x8ac8ff, 0.3 + 0.1 * pu), 1, 1, now * 0.4);
      P.put(TILE.RING, 2, e.x, gy + 0.06, e.z, rad * 1.75, lin(0xb8e0ff, 0.16 + 0.08 * (1 - pu)), 1, 1, -now * 0.6);
    }
    // Bark Ward: plates of glowing bark circling the beast, thinner as the ward wears down
    if (e.ab && e.ab.ward && e.ab.ward[0] > 0) {
      const f = Math.max(0.15, e.ab.ward[0] / (e.ab.ward[3] || 1)), R = rad * 1.7, N = 12;
      for (let k = 0; k < N; k++) { if (k / N > f + 0.15) continue; const a = k / N * TAU + now * 0.5; P.put(TILE.BARK, 0, e.x + Math.cos(a) * R, e.y + e.h * (0.35 + 0.25 * Math.sin(a * 2 + now)), e.z + Math.sin(a) * R, 0.55, lin(0xa08050), 0.9, 0.2, a); }
      P.put(TILE.SOFTRING, 2, e.x, gy + 0.05, e.z, R * 2.3, lin(0x90c070, 0.4 * f), 1, 1);
    }
    // the Dreadnought's self-destruct fuse: a red blast ring on the ground, flashing lamps, smoke and sparks
    const fuse = e.ab && e.ab.fuse, sd = u.selfDestruct;
    if (fuse && sd) {
      const k = 1 - Math.max(0, fuse[0]) / (fuse[1] || 1), pulse = 0.5 + 0.5 * Math.sin(now * (8 + k * 22));
      P.put(TILE.SOFTRING, 2, e.x, gy + 0.06, e.z, sd.radius * 2.1, lin(0xff3020, 0.2 + 0.45 * pulse), 0.8, 1);
      P.put(TILE.SOFTRING, 2, e.x, gy + 0.06, e.z, (sd.radius * (1 - k) + 0.3) * 2.1, lin(0xffc060, 0.4 * pulse), 0.8, 1);
      if (pulse > 0.5) P.put(TILE.GLOW, 0, e.x, e.y + e.h * 0.5, e.z, rad * 2, lin(0xff2010, 3), 1, 1);
      runEmitterLike(s, 'fz', dt, 6 + 20 * k, (t) => { P.emit(PR.smoke, e.x + (rnd() - 0.5) * rad * 1.5, e.y + e.h * 0.5, e.z + (rnd() - 0.5) * rad * 1.5, 0, 0.5, 0, t, 0.6, { gy }); if (rnd() < 0.5) sparks(e.x, e.y + e.h * 0.5, e.z, 2, t); });
    }
    // the Landship's Boiler Overdrive while it lasts: its reach as a hot ring and steam wisps inside it
    const od = e.kind === 'landship' && e.ab && e.ab.overdrive, ods = u.overdrive;
    if (od && od[0] > 0 && ods && od[1] <= ods.duration + 0.5) {
      // (steam blowing off the hull, and now and then a low wisp drifting over the ground within its reach: a flat
      // glowing ring on the ground was cut off where the ground fell away at a cliff)
      runEmitterLike(s, 'od', dt, 8, (t) => { const d = dir(0.4); P.emit(PR.steam, e.x + d[0] * e.r * 0.6, e.y + e.h * 0.9, e.z + d[2] * e.r * 0.6, d[0], rr(1.2, 2.2), d[2], t, rr(0.8, 1.3), { gy }); });
      runEmitterLike(s, 'od2', dt, 3, (t) => { const a = rnd() * TAU, d = Math.sqrt(rnd()) * ods.radius, sx = e.x + Math.cos(a) * d, sz = e.z + Math.sin(a) * d, g2 = H(sx, sz); P.emit(PR.steam, sx, g2 + 0.15, sz, 0, 0.35, 0, t, 0.8, { a: 0.3, gy: g2 }); });
    }
    // a worker at work: sparks off the Concord's tools, motes round the Court's hands
    if ((fl & FL.work) && tg.includes('worker')) runEmitterLike(s, 'wk', dt, 5, (t) => u.faction === 'court' ? P.emit(PR.mote, e.x + cx * 0.3, e.y + 0.3, e.z + cz * 0.3, 0, 0.6, 0, t, 0.6, { c0: C.fey }) : sparks(e.x + cx * 0.3, e.y + 0.3, e.z + cz * 0.3, 1, t, null, 0.4));
    // exhaust and funnel smoke where the model has not declared its own emitters (ctx.hasEmitters(kind))
    if (!(ctx.hasEmitters && ctx.hasEmitters(e.kind))) {
      const moving = fl & FL.moved;
      if (e.kind === 'walker' || e.kind === 'ironclad' || e.kind === 'mortar') runEmitterLike(s, 'ex', dt, moving ? 6 : 1.5, (t) => { const back = e.kind === 'walker' ? -0.15 : -0.5; P.emit(PR.smoke, e.x + cx * back, e.y + e.h * 0.9, e.z + cz * back, -cx * 0.3, 0.5, -cz * 0.3, t, e.kind === 'ironclad' ? 0.45 : 0.3, { a: 0.55, life: rr(1.4, 2.2), gy }); });
      else if (e.kind === 'landship') runEmitterLike(s, 'ex', dt, moving ? 9 : 3, (t) => { const sy = rnd() < 0.5 ? -0.16 : 0.16; P.emit(PR.smoke, e.x - cx * 0.45 - sy * cz, e.y + e.h * 1.05, e.z - cz * 0.45 + sy * cx, -cx * 0.3, 0.7, -cz * 0.3, t, 0.6, { gy }); });
      else if (e.kind === 'dragon' && (fl & FL.landed)) runEmitterLike(s, 'ex', dt, 1.5, (t) => P.emit(PR.smoke, e.x + cx * e.r * 1.1, e.y + e.h * 0.5, e.z + cz * e.r * 1.1, cx * 0.3, 0.3, cz * 0.3, t, 0.3, { a: 0.5, gy }));
      else if (air && tg.includes('mech') && e.kind !== 'gyro') runEmitterLike(s, 'ex', dt, 2, (t) => P.emit(PR.smokeLight, e.x - cx * e.r * 1.2, e.y + e.h * 0.4, e.z - cz * e.r * 1.2, -cx * 0.3, 0.1, -cz * 0.3, t, 0.4, { a: 0.4 }));
    }
    // prints in snow and mud, laid stretch by stretch along the way it walked (layPrints)
    if (!air) {
      const dx = e.x - s.lx, dz = e.z - s.lz, dd = Math.hypot(dx, dz), st = trackStyle(e.kind);
      if (dd > 3 || st < 0) { s.lx = e.x; s.lz = e.z; }
      else if (dd >= 0.5) {
        const surf = surfaceAt(e.x, e.z);
        // (left to the client when it lays its own from tracks.js through trackCell())
        if ((surf === 'snow' || surf === 'mud' || surf === 'sand') && now - extTrack > 30) { const u = unitData(e.kind); layPrints(s.lx, s.lz, e.x, e.z, st, (u && u.radius) || 0.3, surf, 0); }
        s.lx = e.x; s.lz = e.z;
      }
    }
  }
  // Thornwalls (snapshot.fd: [id, x, y, r, ms left, ms in all, owner]): a ring of briar panels standing round the
  // spot, rising when it springs up and withering when it goes, with a faint green shimmer behind the thorns
  function setFields(list) {
    const old = new Map(fields.map((f) => [f.id, f]));
    fields = (list || []).map(([id, x, y, r, left, dur, owner]) => ({ id, x: x / PX, z: y / PX, r: r / PX, dur: dur / 1000, end: now + left / 1000, born: old.has(id) ? old.get(id).born : now - (dur - left) / 1000, gy: H(x / PX, y / PX) }));
    // a wall the snapshot no longer has (trampled or spent) withers over half a second rather than vanishing
    const ids = new Set(fields.map((f) => f.id));
    for (const f of old.values()) if (!ids.has(f.id) && now < f.end + 0.8) fields.push(f.gone ? f : Object.assign(f, { gone: true, end: Math.min(f.end, now + 0.5) }));
  }
  function thornwalls() {
    // the wall itself is briar (fx/briar.js): two rows of woody thorned clumps round the field's radius, rising over
    // the cast, swaying, laid flat when trampled, withering at the end; under it a dark ring of churned soil and
    // roots so its footprint reads, and only a faint fey shimmer (the old translucent panels read as a green disc)
    BR.begin();
    const nightK = 1 - 0.5 * shared.uNight.value;
    for (const f of fields) {
      if (now > f.end + 0.8 || !visible(f.x, f.z)) continue;
      const grow = clamp((now - f.born) / 0.6), wither = f.broke ? clamp((now - (f.brokeT || now) - 0.3) / 0.8) : clamp(1 - (f.end - now) / 0.8);
      const flat = f.broke ? clamp((now - (f.brokeT || now)) / 0.35) : 0, k = Math.min(grow, 1 - wither);
      BR.field({ x: f.x, z: f.z, gy: f.gy, r: f.r, grow, flat, path: f.path || null, wither, t: now, seed: f.id || 1, h: H });
      // (the churned ground ends at the field's edge: at r + 0.5 it ran half a tile under the units held against it)
      P.put(TILE.VINES, 2, f.x, f.gy + 0.03, f.z, (f.r + 0.08) * 2, lin(0x2a2014), 0.75 * Math.max(grow, 0.3), 0, f.id || 0);
      // the footprint's edge: a band of dark, wet, broken soil under the root line, laid as a chain of dark spots each on
      // the ground under it (one flat ring at the middle's height sank into rising ground and stood over falling ground)
      { const R = f.r - 0.12, nd = Math.max(24, Math.round(R * TAU / 0.13)), ek = Math.max(grow, 0.2) * (1 - 0.6 * wither);
        if (!f.edgeY || f.edgeY.length !== nd) { f.edgeY = []; for (let j = 0; j < nd; j++) { const a = j / nd * TAU; f.edgeY.push(H(f.x + Math.cos(a) * R, f.z + Math.sin(a) * R)); } }
        for (let j = 0; j < nd; j++) { const a = j / nd * TAU; P.put(TILE.GLOW, 2, f.x + Math.cos(a) * R, f.edgeY[j] + 0.035, f.z + Math.sin(a) * R, 0.46, lin(0x140c06), 0.8 * ek, 0); }
        // by night the dark band sank into the dark ground (a black clump on black moss): a faint fey glimmer runs along
        // the field's edge instead, the Oracle's light in the briars, low enough to stay a line and not a glowing disc
        const nk = shared.uNight.value * ek;
        if (nk > 0.02) for (let j = 0; j < nd; j++) { const a = (j + 0.5) / nd * TAU, Rg = f.r - 0.04; P.put(TILE.GLOW, 2, f.x + Math.cos(a) * Rg, f.edgeY[j] + 0.05, f.z + Math.sin(a) * Rg, 0.3, lin(0x8ee090, 0.22 * nk * (0.85 + 0.15 * Math.sin(now * 1.7 + j * 0.9))), 1, 1); } }
      P.put(TILE.SOFTRING, 2, f.x, f.gy + 0.04, f.z, f.r * 2.25, lin(0x70c050, 0.12 * k * nightK), 1, 1);
    }
    BR.end();
    fields = fields.filter((f) => now < f.end + 1);
  }
  // Call Lightning's area, drawn every frame on the ground (nothing over the units but the bolts): the warning's
  // target ring, then a thin ring of cold light at its edge for the storm's life that flares when a bolt strikes,
  // brighter at night where the wet dark ground alone would not show
  function stormFrame() {
    const nightK = shared.uNight.value;
    for (let i = storms.length - 1; i >= 0; i--) {
      const s = storms[i]; if (now > s.end) { storms.splice(i, 1); continue; }
      if (!visible(s.x, s.z)) continue;
      const age = now - s.t0, warn = age < s.warn, fade = clamp((s.end - now) / 1.2), k = Math.min(clamp(age / 0.4), fade);
      // (the ring is a chain of soft spots each laid on the ground under it: one flat ring at the middle's height sank
      // into rising ground on one side and stood over falling ground on the other, a white half-disc)
      const hit = Math.max(0, 1 - (now - s.boltT) / 0.35), l = (warn ? 0.45 + 0.25 * Math.sin(now * 10) : 0.24 + 0.2 * nightK) * (1 + 1.2 * hit * hit);
      const R = s.r * 1.02, nd = Math.max(20, Math.round(R * 18)), sp = R * TAU / nd * 2.4;
      if (s.ringY === undefined || s.ringN !== nd) { s.ringN = nd; s.ringY = []; for (let j = 0; j < nd; j++) { const a = j / nd * TAU; s.ringY.push(H(s.x + Math.cos(a) * R, s.z + Math.sin(a) * R)); } }
      for (let j = 0; j < nd; j++) { const a = j / nd * TAU + age * 0.15; const jj = Math.floor(((a % TAU) + TAU) % TAU / TAU * nd) % nd; P.put(TILE.GLOW, 2, s.x + Math.cos(a) * R, s.ringY[jj] + 0.06, s.z + Math.sin(a) * R, sp, [0.35 * l, 0.45 * l, 0.7 * l], 0.7 * k, 1); }
    }
  }
  function pingFrame() {
    for (let i = pings.length - 1; i >= 0; i--) {
      const p = pings[i]; if (now > p.end) { pings.splice(i, 1); continue; }
      const f = (now % 1.2) / 1.2;
      P.put(TILE.SOFTRING, 2, p.x, p.gy + 0.05, p.z, 1 + f * 4, p.col.map((v) => v * (1 - f)), 1, 1);
      P.put(TILE.BEAM, 4, p.x, p.gy, p.z, 0.35, p.col.map((v) => v * 0.6), 1, 1, 0, 0, 5, 0);
    }
  }

  // ===================================================================================================================
  // the frame
  // ===================================================================================================================
  const v3 = new THREE.Vector3(), col3 = new THREE.Color();
  // how much of the ground in view is snow (0..1), sampled every half second on a few points round where the camera's
  // look meets the ground, eased in
  let snowK = 0, snowT = -9;
  const SNOW_BOUNCE = new THREE.Color(), SNOW_PALE = new THREE.Color(0.62, 0.66, 0.72);
  function snowView() {
    const cam = shared.cam; if (!cam || Math.abs(now - snowT) < 0.5) return; snowT = now;
    const p = cam.position, d = v3.set(0, 0, -1).applyQuaternion(cam.quaternion); if (d.y > -0.05) return;
    const tt = -(p.y - H(p.x, p.z)) / d.y, cx = p.x + d.x * tt, cz = p.z + d.z * tt;
    let sn = 0; for (const [ox, oz] of [[0, 0], [6, 0], [-6, 0], [0, 4], [0, -4]]) if (surfaceAt(cx + ox, cz + oz) === 'snow') sn++;
    snowK += (sn / 5 - snowK) * (snowK === 0 && snowT < 1 ? 1 : 0.5);
  }
  function lightFromStage() {
    snowView();
    const L = stage.light; if (!L) return;
    const sunC = new THREE.Color(L.sun), skyC = new THREE.Color(L.sky), gC = new THREE.Color(L.ground);
    // (the stage's colours are THREE.Colors in linear already; the lights' irradiance / PI as MeshStandardMaterial)
    const k = 1 / Math.PI, env = 0.35 * (L.env || 1);
    shared.uSun.value.set(sunC.r * L.sunI * k, sunC.g * L.sunI * k, sunC.b * L.sunI * k);
    shared.uSky.value.set(skyC.r * L.hemiI * k + skyC.r * env * 0.25, skyC.g * L.hemiI * k + skyC.g * env * 0.25, skyC.b * L.hemiI * k + skyC.b * env * 0.25);
    // the light thrown up from below is the ground's own: over snow a pale cold bounce, not the hour's olive earth
    // (dust and smoke thrown up off snow came out olive-green on their shaded underside). How much of the ground in
    // view is snow is sampled now and then where the camera looks (snowView)
    if (snowK > 0.01) gC.lerp(SNOW_BOUNCE.copy(skyC).lerp(SNOW_PALE, 0.5).multiplyScalar(1.2), Math.min(0.85, snowK));
    shared.uGnd.value.set(gC.r * L.hemiI * k, gC.g * L.hemiI * k, gC.b * L.hemiI * k);
    if (stage.sunDir) shared.uSunDir.value.copy(stage.sunDir);
    shared.uNight.value = L.night || 0;
    const fog = stage.scene.fog;
    if (fog) { shared.uFogCol.value.set(fog.color.r, fog.color.g, fog.color.b); shared.uFogNear.value = fog.near; shared.uFogFar.value = fog.far; }
  }
  const api = {
    group, TILE, DTILE, emitters: emitterApi,
    // the simulation's events, as game.js gets them; ctx: see FX.md
    event(ev, c) { if (c) ctx = c; if (globalThis.FX_TRACE && (ev[0] === 'shot' || ev[0] === 'boom')) globalThis.FX_TRACE.push(['ev', now].concat(ev)); const f = EV[ev[0]]; if (f) f(ev); },
    // the client's entity list, every frame (positions interpolated): drives burning buildings, statuses, exhaust...
    sync,
    // the snapshot's Thornwall list (snapshot.fd) whenever it comes
    fields: setFields,
    // direct calls, for the model engine and the client (world tiles)
    died: (o) => died(o), explosion: (x, y, z, r, o) => explosion(x, y, z, r, o || {}), impact: (x, y, z, mat, size) => impact(x, y, z, mat, size),
    bloom: (x, z, r, dur) => bloomPatch(x, z, r, dur), ping: (x, z, kind, dur) => ping(x, z, kind, dur),
    marker(x, z, col = 0x60ff60, attack = false) { const gy = H(x, z), c = lin(col, 3); P.emit(PR.ringGlow, x, gy + 0.05, z, 0, 0, 0, now, 1, { tile: TILE.CHEVRON, s0: 1.4, s1: 0.4, c0: c, life: 0.7 }); if (attack) P.emit(PR.ringGlow, x, gy + 0.06, z, 0, 0, 0, now, 1, { tile: TILE.TARGET, s0: 0.5, s1: 0.45, c0: c, life: 0.5 }); },
    // a beast hatching from a cocoon of its size (scale 0.5 .. 2) at x, z; the game calls this itself (Brood Hollows)
    hatch: (x, z, scale = 1, owner = null, flyer = false) => hatch(x, z, undefined, scale, owner, flyer),
    // a print or rut, looked up by the ground under it (the caller's surface is only a fallback): in snow a soft,
    // shallow, slightly blue shadow with a pale pushed-up rim; in mud dark and wet; in sand a faint dent
    // one tile of the page's record of tracks in the snow (tracks.js: tile tx, tz; a: its packed mark, heading, style,
    // size, where in the tile it was crossed; age: seconds since): the prints of the walker's way through that tile
    trackCell(tx, tz, a, age = 0) {
      const st = (a >> 4) & 7, R = Math.max(1, (a >> 7) & 7) / 5, hd = (a & 15) / 16 * TAU, c = Math.cos(hd), s = Math.sin(hd);
      const px = tx + (((a >> 13) & 7) * 4 + 2) / 32, pz = tz + (((a >> 16) & 7) * 4 + 2) / 32;
      // the stretch of the line through (px, pz) along (c, s) that lies in the tile
      let u0 = -2, u1 = 2;
      if (Math.abs(c) > 1e-6) { const p = (tx - px) / c, q = (tx + 1 - px) / c; u0 = Math.max(u0, Math.min(p, q)); u1 = Math.min(u1, Math.max(p, q)); }
      if (Math.abs(s) > 1e-6) { const p = (tz - pz) / s, q = (tz + 1 - pz) / s; u0 = Math.max(u0, Math.min(p, q)); u1 = Math.min(u1, Math.max(p, q)); }
      if (u1 > u0) layPrints(px + c * u0, pz + s * u0, px + c * u1, pz + s * u1, st, R, 'snow', age, 0.4);
    },
    // (size: the decal's width, tiles; len: its length along the way, size * 1.3 if not given; age: seconds since it
    // was made, for a print laid late)
    track(x, z, heading, tile, size, surf, len, age = 0) {
      const g = surfaceAt(x, z) || surf || 'snow', st = TRACK_LOOK[g] || TRACK_LOOK[surf] || TRACK_LOOK.snow;
      extTrack = now;
      if (age >= st.life) return;
      DT.add(tile, x, z, size, -heading - Math.PI / 2, now - age, st.life, { sz: len || size * 1.3, alpha: st.a, col: st.col, fout: st.life * 0.4 });
    },
    decal: (tile, x, z, size, rot, life, o) => DC.add(tile, x, z, size, rot, now, life, o || {}),
    // advance to game time `t` (seconds); dt is the frame's share of game time (0 while paused); camera for facing
    update(t, dt, camera) {
      smokeLoad *= Math.pow(0.5, Math.max(0, dt) / 1.5);
      now = t; shared.uTime.value = t;
      if (camera) {
        shared.cam = camera;
        camera.updateMatrixWorld();
        const m = camera.matrixWorld.elements;
        shared.uCamRight.value.set(m[0], m[1], m[2]).normalize(); shared.uCamUp.value.set(m[4], m[5], m[6]).normalize(); shared.uCamBack.value.set(m[8], m[9], m[10]).normalize();
      }
      lightFromStage();
      if (dt > 0) {
        for (const h of emitters) {
          if (!h.on) continue;
          if (h.get) {
            const p = h.get(); if (!p) continue;
            // (how the point moves, eased: dust behind tracks and feet is thrown back along it)
            if (h.x !== undefined && dt > 0) { const k = Math.min(1, dt * 6), vx = (p[0] - h.x) / dt, vz = (p[2] - h.z) / dt; if (Math.abs(vx) < 20 && Math.abs(vz) < 20) { h.vx = (h.vx || 0) + (vx - (h.vx || 0)) * k; h.vz = (h.vz || 0) + (vz - (h.vz || 0)) * k; } }
            h.x = p[0]; h.y = p[1]; h.z = p[2];
          }
          const fn = EMIT[h.kind]; if (!fn) continue;
          if (!visible(h.x, h.z)) continue;
          runEmitter(h, dt, h.rate * Q.mult, (tt) => fn(h, h.x, h.y, h.z, tt));
        }
        for (let i = timed.length - 1; i >= 0; i--) {
          const o = timed[i], age = now - o.t0;
          if (age > o.dur) { timed.splice(i, 1); continue; }
          if (age < 0) continue;
          o.acc += o.rate * dt * Math.max(0.5, Q.mult);
          while (o.acc >= 1) { o.acc -= 1; const tt = now - rnd() * dt; o.fn(tt, clamp((tt - o.t0) / o.dur)); }
        }
      }
      stateFrame(dt);
      // the tracks' fade with the zoom (zoom(): the client's zoom, 0.55 far .. 1.7 near, 1.12 its default): whole from
      // 1.02 in, gone from 0.82 out, smoothly between (the client eases its zoom, so a wheel step never pops them)
      trackU.k.value = smooth01((zoomK - 0.82) / 0.2);
      P.upload(); DC.upload(); DB.upload(); DT.upload(); if (trackU.k.value <= 0.003) DT.mesh.visible = false;
    },
    // the camera's zoom as the client has it (G.zoom): the tracks show only zoomed in (see trackU)
    zoom(z) { zoomK = z; },
    // the camera shake to add this frame (tiles): only the biggest blasts make one, and it is slight
    shake(out = new THREE.Vector3()) {
      const a = now < shakeT ? 0 : shakeA * Math.exp(-(now - shakeT) * 7);
      if (a < 1e-4) return out.set(0, 0, 0);
      return out.set(Math.sin(now * 61) * a, Math.sin(now * 47 + 1) * a * 0.6, Math.sin(now * 53 + 2) * a);
    },
    // (density: a quality step during a battle changes only how much is emitted, keeping the buffers and their
    // materials, so no shader program is compiled in play: view3d/stage.js, the session's profile)
    setQuality(name, density) { if (!TIERS[name]) return; if (density && P) { tier = name; Q = Object.assign({}, Q, { mult: TIERS[name].mult }); return; } tier = name; Q = TIERS[name]; build(); },
    get quality() { return tier; },
    setWind(x, z) { shared.uWind.value.set(x, z); },
    stats() {
      return { tier, smokeLoad: Math.round(smokeLoad), drawCalls: (P.drawn > 0) + (DC.drawn > 0) + (DB.drawn > 0) + (CC.mesh.count > 0), particles: P.alive(now), particleCap: P.cap, frameSlots: P.frameUsed, decals: DC.alive(now), decalCap: DC.cap, debris: DB.alive(now), debrisCap: DB.cap,
        born: { particles: P.born, decals: DC.born, debris: DB.born }, uploaded: P.sent + DC.sent + DB.sent, emitters: emitters.size, timed: timed.length,
        drawn: { particles: P.drawn, decals: DC.drawn, debris: DB.drawn }, cocoons: CC.mesh.count, gpuMB: gpuMB(), triangles: P.drawn * 2 + DC.drawn * 32 + DB.drawn * 20 + CC.mesh.count * 120 };
    },
    // the clock starts again from zero after clear(), as a new game or a replay seek does
    clear() { shakeA = 0; now = 0; shared.uTime.value = 0; P.clear(); DC.clear(); DB.clear(); DT.clear(); timed.length = 0; storms.length = 0; markList.length = 0; pings.length = 0; fields = []; marks.clear(); est.clear(); emitters.clear(); hatches.length = 0; hatchWait.length = 0; growing.length = 0; CC.begin(); CC.end(); BR.begin(); BR.end(); RT.begin(); RT.end(); SW.clear(); rootBursts.length = 0; },
    dispose() { scene.remove(group); P.dispose(); DC.dispose(); DB.dispose(); DT.dispose(); CC.dispose(); BR.dispose(); RT.dispose(); SW.dispose(); atlasP.tex.dispose(); atlasD.tex.dispose(); },
    atlas: { particles: atlasP.canvas, decals: atlasD.canvas },
    ready: sliced ? sliced.ready : Promise.resolve(),
    // for the gallery and tools: the presets and building blocks
    overdrawMaterial: () => overdrawMaterial(P.mesh.material), particleMesh: () => P.mesh,
    _: { PR, C, explosion, impact, sparks, groundBurst, lightningBolt, healBeam, arc, burningGround, bloomPatch, flare, collapse, died, stomp, flash, pool, P: () => P, DC: () => DC, DB: () => DB, DT: () => DT },
  };
  return api;
}
