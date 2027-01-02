// The Court's Bloom on the page. The simulation sends the Bloom as one owner byte per tile, and it changes in steps: a
// building finishing or a Healing Bloom claims a whole patch at once. This file keeps what the ground's shader draws it
// from, and holds that shader text (BLOOM_FS*, put into terrain.js's ground material):
//   * texture tBloom (one texel a tile, RGBA):
//     R presence, eased: every tile fades in and out by itself, each new tile waiting by how far it lies from Bloom that
//       was already there (so a patch grows outward from what it grew from), each lost tile by how far it lies from the
//       Bloom that stays (so it recedes from its edge inward).
//     G depth: how deep inside its patch a tile lies (0 at the edge .. 1 at 6 tiles in). The map's edge is not an edge
//       of the patch (the ground goes on past it, mirrored).
//     B distance from the nearest building that spreads the Bloom (SD_K steps a tile): the pulse runs out by it.
//   * texture tVein (a canvas, 8 px a tile, drawn in bloom_worker.js by bloom_veins.js): from every building that
//     spreads the Bloom, a tree of roots out to its reach, thick at the building, branching and thinning, ending in
//     fine rootlets at the edge. R: the root, G: a soft halo round it, B: clumps of moss and flowers.
//
// LAYERS ON THE GROUND, in the order BLOOM_FS lays them over the map's own ground (`base`, linear colour, after the
// ground's layers, patches, wear, cliffs and roads; before the lighting), each a mix() over what is below. One cover,
// the same everywhere inside the patch (nothing follows depth or the roots), so the whole patch reads at a glance as
// one kind of ground with one edge, and the map's own ground still shows through it:
//   1. the edge mask gIn: presence crossing a half, broken by noise, crisp at any zoom; past the map's edge the
//      textures are mirrored (as the skirt's land is) and the Bloom dies out within two tiles. Just outside it, a faint
//      seam (the open ground a shade darker)
//   2. the cover (BLOOM_LOOK by theme): off snow, the ground turned part way toward the cover's hue at its own
//      brightness (its grain, stones and relief show through); on snow, the snow wet and tinted (a multiplier), still
//      snow. Over it, fine growth in specks a few to a tile, evenly all over
//   3. the rim gRim: a band under a tile wide just inside the edge, strongest at the edge, where the growth is denser
//      and brighter; it glows a little at night, so the edge reads in the dark
//   4. the roots (gVein): a quiet overlay, the cover a little darker under them, raised a little (gRootN tilts the
//      normal, BLOOM_FS_NORMAL)
//   5. light (BLOOM_FS_EMIT, added): the cover's faint glow and the rim's at night, the roots' night glow, the pulse
//      running out along them (gPulse)
// Globals other ground code may read after BLOOM_FS: gBloom (0..1, inside the Bloom), gRim, gVein, thaw (snow: the
// wet, thawing cover, all of the patch), gPulse. Something drawn on the Bloom (tracks) should go before layer 4 to sit
// under the roots.
import * as THREE from 'three';

import { makeVeins, PX } from './bloom_veins.js';
// the renderer, for writing a part of the veins' picture into its texture (index.js: bloomRenderer)
let RENDERER = null;
export function bloomRenderer(r) { RENDERER = r; }
const STEP = 0.3;             // s per tile of distance before a tile starts to change
const FADE = 1.1;             // s a tile takes to come or go
export const SD_K = 6;        // the source distance's steps a tile (texture B: up to 42 tiles)


export function makeBloom(w, h) {
  const N = w * h;
  const tex8 = new Uint8Array(N * 4), tex = new THREE.DataTexture(tex8, w, h, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const want = new Uint8Array(N), cur = new Float32Array(N), start = new Float32Array(N), depth = new Uint8Array(N);
  const active = new Set();
  let clock = 0, first = true;

  // breadth-first distance (in tiles, 8-neighbour) from the tiles `from[0..nf)` over the tiles marked in `ok`, into
  // `dist` (-1: not reached). Buffers are kept between calls and only the tiles touched are reset: a grid change used to
  // allocate and walk whole-map arrays and Sets several times over, 15 ms at worst on a large map.
  const distA = new Int16Array(N).fill(-1), distB = new Int16Array(N).fill(-1), q = new Int32Array(N), seeds = new Int32Array(N);
  const addF = new Uint8Array(N), loseF = new Uint8Array(N), seedF = new Uint8Array(N), prev = new Uint8Array(N);
  let addL = new Int32Array(64), loseL = new Int32Array(64), touchA = 0, touchB = 0;
  function spread(dist, from, nf, ok) {
    let qn = 0;
    for (let k = 0; k < nf; k++) { const i = from[k]; if (dist[i] >= 0) continue; dist[i] = 0; q[qn++] = i; }
    for (let k = 0; k < qn; k++) {
      const i = q[k], x = i % w, y = (i / w) | 0, di = dist[i] + 1;
      for (let dy = -1; dy <= 1; dy++) { const ny = y + dy; if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue; const nx = x + dx; if (nx < 0 || nx >= w) continue;
          const j = ny * w + nx; if (dist[j] >= 0 || !ok[j]) continue; dist[j] = di; q[qn++] = j;
        }
      }
    }
    return qn;   // (q[0..qn) are the tiles it set, to reset afterwards)
  }
  function clearDist(dist, n) { for (let k = 0; k < n; k++) dist[q[k]] = -1; }
  // the tiles next to any tile of `list[0..n)` (8-neighbour) that pass `pick`, once each, into `seeds`
  function around(list, n, pick) {
    let ns = 0;
    for (let k = 0; k < n; k++) {
      const i = list[k], x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) { const ny = y + dy; if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) { const nx = x + dx; if ((!dx && !dy) || nx < 0 || nx >= w) continue; const j = ny * w + nx; if (!seedF[j] && pick(j)) { seedF[j] = 1; seeds[ns++] = j; } }
      }
    }
    for (let k = 0; k < ns; k++) seedF[seeds[k]] = 0;
    return ns;
  }
  function setGrid(arr) {
    prev.set(want);
    let na = 0, nl = 0;
    for (let i = 0; i < N; i++) {
      const on = arr[i] ? 1 : 0;
      if (on !== prev[i]) {
        if (on) { if (na === addL.length) { const t = new Int32Array(na * 2); t.set(addL); addL = t; } addL[na++] = i; addF[i] = 1; }
        else { if (nl === loseL.length) { const t = new Int32Array(nl * 2); t.set(loseL); loseL = t; } loseL[nl++] = i; loseF[i] = 1; }
      }
      want[i] = on;
    }
    // depth inside the patch: distance to the nearest tile without Bloom (two chamfer passes), up to 6
    for (let i = 0; i < N; i++) depth[i] = want[i] ? 6 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!depth[i]) continue; let m = depth[i];
      if (x > 0) m = Math.min(m, depth[i - 1] + 1); if (y > 0) m = Math.min(m, depth[i - w] + 1); depth[i] = m; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!depth[i]) continue; let m = depth[i];
      if (x < w - 1) m = Math.min(m, depth[i + 1] + 1); if (y < h - 1) m = Math.min(m, depth[i + w] + 1); depth[i] = m; }
    for (let i = 0; i < N; i++) tex8[i * 4 + 1] = Math.round(Math.min(1, depth[i] / 6) * 255);
    if (first) { first = false; for (let i = 0; i < N; i++) cur[i] = want[i]; flush(); }   // (the Bloom there when the game is joined is simply there)
    else {
      if (na) {
        // a new tile waits by its distance from the Bloom there before (through the new tiles): from the old tiles next
        // to new ones. A patch with nothing before it (a building's first Bloom) grows from its own deepest tiles
        const nf = around(addL, na, (j) => prev[j] && want[j]);
        const nA = spread(distA, seeds, nf, addF);
        let mx = -1, nr = 0;
        for (let k = 0; k < na; k++) { const i = addL[k]; if (distA[i] < 0 && depth[i] > mx) mx = depth[i]; }
        if (mx >= 0) for (let k = 0; k < na; k++) { const i = addL[k]; if (distA[i] < 0 && depth[i] === mx) seeds[nr++] = i; }
        // (spread() reuses q: the first walk's tiles are kept in distA until both are read)
        touchA = nA; const keepQ = q.slice(0, nA);
        const nB = nr ? spread(distB, seeds, nr, addF) : 0;
        for (let k = 0; k < na; k++) {
          const i = addL[k], d = distA[i] >= 0 ? distA[i] : Math.max(0, distB[i]);
          start[i] = clock + d * STEP; active.add(i);
        }
        clearDist(distB, nB); for (let k = 0; k < touchA; k++) distA[keepQ[k]] = -1;
      }
      if (nl) {
        // a lost tile waits by how far it is from the Bloom that stays (walked from the staying tiles next to lost
        // ones): the farthest go first, the edge recedes inward
        const nk = around(loseL, nl, (j) => want[j]);
        const nA = spread(distA, seeds, nk, loseF);
        let mx = 0; for (let k = 0; k < nl; k++) mx = Math.max(mx, distA[loseL[k]]);
        for (let k = 0; k < nl; k++) { const i = loseL[k], d = distA[i]; start[i] = clock + (d < 0 ? 0 : (mx - d) * STEP); active.add(i); }
        clearDist(distA, nA);
      }
    }
    for (let k = 0; k < na; k++) addF[addL[k]] = 0;
    for (let k = 0; k < nl; k++) loseF[loseL[k]] = 0;
  }
  function flush() { for (let i = 0; i < N; i++) tex8[i * 4] = Math.round(cur[i] * 255); tex.needsUpdate = true; }
  function tick(dt) {
    clock += dt;
    veins.tick(dt);
    if (!active.size) return;
    for (const i of active) {
      if (clock < start[i]) continue;
      const g = want[i];
      cur[i] = g ? Math.min(1, cur[i] + dt / FADE) : Math.max(0, cur[i] - dt / FADE);
      tex8[i * 4] = Math.round(cur[i] * 255);
      if (cur[i] === g) active.delete(i);
    }
    tex.needsUpdate = true;
  }

  // how far each tile lies from the nearest building that spreads the Bloom (texture B, SD_K steps a tile): the
  // shader's pulse of light runs outward along the veins by it. Worked out again only when the buildings change (two
  // chamfer passes over the map, about a millisecond on a 256-tile map), from their footprints.
  const sd = new Float32Array(N); let srcKey = null;
  function setSources(list, blk) {
    veins.setSources(list, blk);
    const k = list.map((s) => s[0] + ':' + Math.round(s[1] * 2) + ':' + Math.round(s[2] * 2)).sort().join(',');
    if (k === srcKey) return; srcKey = k;
    sd.fill(1e4);
    for (const [, x, z, rb] of list) {
      for (let ty = Math.max(0, Math.floor(z - rb)); ty < Math.min(h, Math.ceil(z + rb)); ty++)
        for (let tx = Math.max(0, Math.floor(x - rb)); tx < Math.min(w, Math.ceil(x + rb)); tx++) sd[ty * w + tx] = 0;
    }
    const D = Math.SQRT2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let m = sd[i];
      if (x > 0) m = Math.min(m, sd[i - 1] + 1); if (y > 0) { m = Math.min(m, sd[i - w] + 1); if (x > 0) m = Math.min(m, sd[i - w - 1] + D); if (x < w - 1) m = Math.min(m, sd[i - w + 1] + D); } sd[i] = m; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let m = sd[i];
      if (x < w - 1) m = Math.min(m, sd[i + 1] + 1); if (y < h - 1) { m = Math.min(m, sd[i + w] + 1); if (x < w - 1) m = Math.min(m, sd[i + w + 1] + D); if (x > 0) m = Math.min(m, sd[i + w - 1] + D); } sd[i] = m; }
    for (let i = 0; i < N; i++) tex8[i * 4 + 2] = Math.min(255, Math.round(sd[i] * SD_K));
    tex.needsUpdate = true;
  }

  const veins = veinLayer(w, h);
  return { tex, vtex: veins.vtex, setGrid, setSources, tick, cur, busy: () => active.size > 0, dispose() { tex.dispose(); veins.dispose(); } };
}

// ---- the veins' layer on the page: drawn in a worker (view3d/bloom_worker.js, an OffscreenCanvas), which sends each
// new picture back as an ImageBitmap. Drawn on the page (as it was) they held a 4-player game's frames for 100 ms 125
// times in 10 minutes, the worst 3.1 s (dev/hitch3d.js: terrain.bloomTick): every segment of every building's tree is a
// stroke with a blur filter, thousands a picture, ten pictures a second while veins grow or go. The page's share now is
// a message when the sources change and the texture's upload when a picture comes (at most ten a second while they
// move). Where a worker cannot draw (no OffscreenCanvas), the page draws as before.
function veinLayer(w, h) {
  const W = w * PX, H = h * PX;
  // (the texture starts from a black canvas of the full size, so a picture from the worker replaces it in place)
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  { const c = canvas.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, W, H); }
  const vtex = new THREE.CanvasTexture(canvas); vtex.minFilter = THREE.LinearMipmapLinearFilter; vtex.magFilter = THREE.LinearFilter; vtex.generateMipmaps = true;
  vtex.colorSpace = THREE.NoColorSpace; vtex.flipY = false;   // (row 0 is the map's north edge, as in the data textures)
  let worker = null, page = null, key = '', blkSent = null, old = null, upOnce = false;
  vtex.onUpdate = () => { upOnce = true; };
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      worker = new Worker(new URL('./bloom_worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        if (e.data.fail) { worker.terminate(); worker = null; key = ''; return; }   // (drawn on the page from the next change)
        // a part of the picture, as bytes: written into the texture in place (texSubImage2D, through three.js's state
        // cache for the binding) once the texture is on the GPU, the mipmaps made again there; before that, the worker
        // is asked for a whole picture (a part alone would be lost when the whole texture first goes up)
        const d = e.data;
        if (d.px) {
          const tp = RENDERER && upOnce ? RENDERER.properties.get(vtex) : null;
          if (tp && tp.__webglTexture) {
            const gl = RENDERER.getContext();
            RENDERER.state.bindTexture(gl.TEXTURE_2D, tp.__webglTexture);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, d.x, d.y, d.w, d.h, gl.RGBA, gl.UNSIGNED_BYTE, d.px);
            gl.generateMipmap(gl.TEXTURE_2D);
          } else worker.postMessage({ t: 'whole' });
          return;
        }
        const bm = d.bitmap; if (!bm) return;
        // (the last picture is let go once the new one is on the GPU)
        if (old) old.close();
        old = vtex.image && vtex.image.close ? vtex.image : null;
        vtex.image = bm; vtex.needsUpdate = true; upOnce = false; vtex.onUpdate = () => { upOnce = true; };
      };
      worker.onerror = () => { if (worker) worker.terminate(); worker = null; key = ''; };
      worker.postMessage({ t: 'init', w, h });
    }
  } catch (e) { worker = null; }
  function onPage() { if (!page) { page = makeVeins(w, h, canvas); key = ''; } return page; }
  return {
    vtex,
    setSources(list, blk) {
      const k = list.map((s) => s[0] + ':' + Math.round(s[1] * 2) + ':' + Math.round(s[2] * 2)).sort().join(',');
      if (k === key) return; key = k;
      if (!worker) { onPage().setSources(list, blk); return; }
      // (what veins go round: sent again only when the page's array is another one or has changed)
      let b = null;
      if (blk && (!blkSent || !sameBytes(blk, blkSent))) { b = blk.slice(); blkSent = b.slice(); }
      worker.postMessage({ t: 'src', list, blk: b }, b ? [b.buffer] : []);
    },
    tick(dt) { if (!worker && page && page.step(dt)) vtex.needsUpdate = true; },
    dispose() { if (worker) worker.terminate(); if (old) old.close(); if (vtex.image && vtex.image.close) vtex.image.close(); vtex.dispose(); },
  };
}
function sameBytes(a, b) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }


// ---- the Bloom on the ground: shader text for terrain.js's ground material (GROUND_FS_PARS, GROUND_FS_MAP after the
// map's own ground is made, GROUND_FS_NORMAL, GROUND_FS_EMIT). See the header for the layers and their order.

// The Bloom's look by theme (terrain.js spreads these into the ground's uniforms). One cover over the whole patch, so
// it reads at a glance as one kind of ground with one plain edge (the owner, after a look of soil and moss along the
// roots and "the rest": "two kinds of terrain now ... I want ... clear visible which area is bloom and which is not ...
// not fully overriding the terrain below"):
//   col   the cover's hue. Off snow the ground inside is turned toward it AT ITS OWN BRIGHTNESS, so its grain, stones and
//         relief still show; chosen to stand apart from the theme's own ground (on a green meadow a blue-green, never
//         just "greener"). On snow a multiplier instead: the snow wet, greyed and tinted, still snow
//   grow  the fine growth's colour (specks of moss and blades a few to a tile, evenly all over)
//   rim   the living rim's colour: the growth denser and brighter in a band under a tile wide just inside the edge
//   k     [how much of the ground's colour turns to the cover, brightness inside, how much growth, roots' strength]
//   r     [rim strength, rim width (in the edge ramp's units: about a tile at 0.5), the faint seam just outside, night glow]
const BLOOM_LOOK = {
  temperate: { col: 0x48a878, grow: 0x70b860, rim: 0x94d470, k: [0.45, 1.0, 0.4, 0.7], r: [0.85, 0.5, 0.2, 0.05] },
  autumn: { col: 0x4aa868, grow: 0x70b860, rim: 0x94d470, k: [0.45, 1.04, 0.4, 0.7], r: [0.85, 0.5, 0.2, 0.05] },
  desert: { col: 0x4a9a64, grow: 0x548e44, rim: 0x88c868, k: [0.45, 0.9, 0.45, 0.7], r: [0.85, 0.5, 0.22, 0.05] },
  volcanic: { col: 0x48b080, grow: 0x58a868, rim: 0x8ad888, k: [0.5, 1.6, 0.45, 0.7], r: [0.85, 0.5, 0.1, 0.04] },
  snow: { col: 0xc0dab0, grow: 0x3a7634, rim: 0x5ea84a, k: [0.85, 1.0, 0.55, 0.5], r: [0.85, 0.5, 0.12, 0.04] },
};
export function bloomUniforms(theme) {
  const L = BLOOM_LOOK[theme] || BLOOM_LOOK.temperate;
  return {
    uThaw: { value: theme === 'snow' ? 1 : 0 },
    uBloomCol: { value: new THREE.Color(L.col) }, uBloomGrow: { value: new THREE.Color(L.grow) }, uBloomRimC: { value: new THREE.Color(L.rim) },
    uBloomK: { value: new THREE.Vector4(...L.k) }, uBloomR: { value: new THREE.Vector4(...L.r) },
    // (the roots' glow at night: half as much on snow, where they stood out over the pale ground like a contour map)
    uVeinN: { value: theme === 'snow' ? 0.03 : theme === 'volcanic' ? 0.015 : 0.045 },
  };
}

export const BLOOM_FS_PARS = `
uniform vec3 uBloomCol, uBloomGrow, uBloomRimC; uniform vec4 uBloomK, uBloomR; uniform float uThaw, uVeinN;
float gPulse = 0.0; vec2 gRootN = vec2(0.0); float gRootK = 0.0; float gRim = 0.0;`;
export const BLOOM_FS = `
  // ---- the Court's Bloom (view3d/bloom.js)
  // (where on the Bloom's textures: past the map's edge the skirt mirrors the land, so the Bloom is mirrored with it and
  // dies out raggedly within two tiles; sampled straight, the edge's last texels were drawn out over the whole skirt
  // in stripes)
  vec2 bP = vWP.xz, bM = mapSize - abs(mapSize - abs(bP)), bUV = bM / mapSize;
  float bOut = max(max(-bP.x, bP.x - mapSize.x), max(-bP.y, bP.y - mapSize.y));
  float bN1 = texture2D(tMacro, bP * 0.55 + 0.13).g, bN2 = texture2D(tMacro, bP * 2.4 + 0.71).r;
  float bFade = bOut > 0.0 ? 1.0 - smoothstep(0.3, 2.0, bOut + (bN1 - 0.5) * 1.6) : 1.0;
  vec4 bt = texture2D(tBloom, bUV); bt.r *= bFade;
  vec3 bvn = texture2D(tVein, bUV).rgb * bFade;
  float sideK = 1.0 - wt.z * 0.7;
  // the edge: one ragged line where the eased presence crosses a half, crisp at any zoom (fwidth)
  float eF = bt.r + (bN1 - 0.5) * 0.26 + (bN2 - 0.5) * 0.14;
  float eW = clamp(fwidth(eF) * 0.8, 0.012, 0.12);
  float gIn = smoothstep(0.5 - eW, 0.5 + eW, eF) * sideK;
  float eIn = smoothstep(0.5, 0.85, eF);          // (0 at the edge, 1 a half tile or more in)
  gBloom = gIn;
  float dS = bt.b * 255.0 / ${SD_K.toFixed(1)};    // tiles from the nearest building that spreads it
  const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
  float by = dot(base, LUM);
  // the fine growth, the same everywhere inside (a few specks to a tile), and the rim: a band just inside the edge,
  // its width wandering, where the growth is denser and brighter. Nothing here depends on depth or on the roots: the
  // whole patch is one cover right up to its rim.
  float gN = texture2D(tMacro, bP * 0.75 + 0.17).r * 0.55 + texture2D(tMacro, bP * 0.43 + 0.61).g * 0.45;
  float rW = uBloomR.y * (0.7 + 0.6 * texture2D(tMacro, bP * 0.31 + 0.5).b);
  // (not on cliff faces, where the edge's ramp is drawn out down the face: there it lit the whole face like a halo)
  gRim = gIn * (1.0 - smoothstep(0.5 + rW * 0.35, 0.5 + rW, eF)) * uBloomR.x * (1.0 - wt.z);
  float gk = smoothstep(0.6 - 0.12 * gRim, 0.72 - 0.1 * gRim, gN) * gIn;
  // the seam: the open ground just outside the rim a shade darker, as if shaded by the growth's edge
  base *= 1.0 - (1.0 - gIn) * smoothstep(0.3, 0.5, eF) * sideK * uBloomR.z;
  float thaw = 0.0;
  if (uThaw < 0.5) {
    // the cover: the ground's own brightness in the cover's hue, part way (its grain, stones and shading show through)
    vec3 cov = uBloomCol * (by / max(1e-3, dot(uBloomCol, LUM))) * uBloomK.y;
    base = mix(base, cov, gIn * uBloomK.x);
    base = mix(base, mix(base, uBloomRimC * (by / max(1e-3, dot(uBloomRimC, LUM))) * 1.08, 0.4), gRim * (1.0 - gk));
  } else {
    // On snow the snow stays snow, evenly changed all over: wet, settled, greyed and tinted (a multiplier, so its
    // drifts and relief still show), with fine green coming through it everywhere and a denser, greener rim
    thaw = gIn;
    base *= mix(vec3(1.0), uBloomCol, gIn * uBloomK.x);
    base *= 1.0 - 0.25 * gRim * (1.0 - gk);
  }
  vec3 grC = mix(uBloomGrow, uBloomRimC, gRim) * (0.7 + 0.6 * alb.g) * (0.75 + 0.5 * gN);
  base = mix(base, grC, gk * mix(uBloomK.z, 0.8, gRim));
  // the roots: a quiet overlay on the cover, a little darker, the cover's grain going on under them; thick near each
  // building, thinning outward, ending a little inside the edge
  float vbrk = texture2D(tMacro, bP * 0.45).g;
  gVein = smoothstep(0.3, 0.7, bvn.r * (0.65 + 0.7 * vbrk)) * smoothstep(0.55, 0.7, eF) * sideK;
  // (raised a little: the slope of the vein picture tilts the ground's normal)
  { const float e = 1.0 / 16.0;
    float r0 = bvn.r / max(bFade, 1e-3), rx = texture2D(tVein, (bM + vec2(e, 0.0)) / mapSize).r, rz = texture2D(tVein, (bM + vec2(0.0, e)) / mapSize).r;
    gRootN = vec2(r0 - rx, r0 - rz) * gIn * bFade * uBloomK.w; }
  // the pulse: light running out from the buildings along the roots' cores, a soft front every 7 tiles at under a
  // tile a second, fading toward the edge
  float ph = fract(dS / 7.0 - uTime * 0.12);
  gPulse = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.08, 0.25, ph)) * gVein * smoothstep(0.55, 0.9, bvn.r) * (0.35 + 0.65 * eIn) * smoothstep(1.0, 2.5, dS);
  vec3 rootC = base * mix(vec3(0.42, 0.5, 0.44), vec3(0.62, 0.7, 0.6), vbrk);
  rootC = mix(rootC, uBloomRimC * 0.5, gPulse * 0.5 * (1.0 - uNight));
  base = mix(base, rootC, gVein * uBloomK.w);
  gRootK = gVein;
  diffuseColor.rgb = base * mix(1.0, vAO, 0.9);`;
// the roots raised (GROUND_FS_NORMAL, before the normal is made): their slope tilts the ground's normal
export const BLOOM_FS_NORMAL = `
  gNw = normalize(gNw + vec3(clamp(gRootN, -0.25, 0.25), 0.0).xzy * 1.6);`;
export const BLOOM_FS_EMIT = `
  // the Bloom's light at night: the whole cover the faintest glow, its rim more (so the edge reads in the dark), the
  // roots' thick parts a glow and the pulse running out along them (by day a glint)
  totalEmissiveRadiance += (uBloomGrow * gIn * 0.25 + uBloomRimC * gRim) * uNight * uBloomR.w;
  totalEmissiveRadiance += vec3(0.45, 0.9, 0.5) * gVein * smoothstep(0.55, 1.0, bvn.r) * uNight * uVeinN;
  totalEmissiveRadiance += vec3(0.5, 1.0, 0.6) * gPulse * smoothstep(0.7, 0.95, bvn.r) * (0.01 + 0.08 * uNight);`;
