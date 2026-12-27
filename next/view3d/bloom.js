// The Court's Bloom on the page (terrain.js draws it; this keeps what it draws from). The simulation sends the Bloom
// as one owner byte per tile, and it changes in steps: a building finishing or a Healing Bloom claims a whole patch at
// once. Drawn straight, a large patch of ground changed in one frame, and its veins were contour lines of a noise
// (thin pale lines with small closed loops all over a base: a contour map). Here:
//   * presence, eased (texture R): every tile fades in and out by itself, each new tile waiting by how far it lies
//     from Bloom that was already there (so a patch grows outward from what it grew from, a little under a tile in
//     0.3 s), each lost tile by how far it lies from the Bloom that stays (so it recedes from its edge inward). The
//     shader shows the veins from a low presence and the tint and moss only from a high one: veins first, then the rest.
//   * depth (texture G): how deep inside its patch a tile lies (0 at the edge .. 1 at 6 tiles in), so the ground's tint
//     is strongest round the buildings and fades out toward the edge.
//   * veins (a canvas, 8 px a tile): from every building that spreads the Bloom, a tree of roots running out to its
//     reach, thick at the building and tapering outward, branching as they go (trees: no closed loops), with moss and
//     flowers in clumps along them. R: the vein itself, G: a soft halo round it, B: the clumps. Drawn from the building's
//     id, so a building's veins are the same every time they are drawn; the eased presence masks them, so they only
//     ever show where the Bloom is.
import * as THREE from 'three';

import { makeVeins, PX } from './bloom_veins.js';
const STEP = 0.3;             // s per tile of distance before a tile starts to change
const FADE = 1.1;             // s a tile takes to come or go


export function makeBloom(w, h) {
  const N = w * h;
  const tex8 = new Uint8Array(N * 2), tex = new THREE.DataTexture(tex8, w, h, THREE.RGFormat);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const want = new Uint8Array(N), cur = new Float32Array(N), start = new Float32Array(N), depth = new Uint8Array(N);
  const active = new Set();
  let clock = 0, first = true;

  // breadth-first distance (in tiles, 8-neighbour) from the tiles in `from` over the tiles allowed by `ok`
  function spread(from, ok) {
    const d = new Int16Array(N).fill(-1), q = [];
    for (const i of from) { d[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) {
      const i = q[k], x = i % w, y = (i / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx; if (d[j] >= 0 || !ok(j)) continue; d[j] = d[i] + 1; q.push(j);
      }
    }
    return d;
  }
  function setGrid(arr) {
    const prev = want.slice(), add = [], lose = [];
    for (let i = 0; i < N; i++) { const on = arr[i] ? 1 : 0; if (on !== prev[i]) (on ? add : lose).push(i); want[i] = on; }
    // depth inside the patch: distance to the nearest tile without Bloom (two chamfer passes), up to 6
    for (let i = 0; i < N; i++) depth[i] = want[i] ? 6 : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!depth[i]) continue; let m = depth[i];
      if (x > 0) m = Math.min(m, depth[i - 1] + 1); if (y > 0) m = Math.min(m, depth[i - w] + 1); if (x === 0 || y === 0 || x === w - 1 || y === h - 1) m = Math.min(m, 1); depth[i] = m; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!depth[i]) continue; let m = depth[i];
      if (x < w - 1) m = Math.min(m, depth[i + 1] + 1); if (y < h - 1) m = Math.min(m, depth[i + w] + 1); depth[i] = m; }
    for (let i = 0; i < N; i++) tex8[i * 2 + 1] = Math.round(Math.min(1, depth[i] / 6) * 255);
    if (first) { first = false; for (let i = 0; i < N; i++) cur[i] = want[i]; flush(); return; }   // (the Bloom there when the game is joined is simply there)
    if (add.length) {
      // a new tile waits by its distance from the Bloom there before (through the new tiles); a patch with nothing
      // before it (a building's first Bloom) grows from its own deepest tiles
      const was = []; for (let i = 0; i < N; i++) if (prev[i] && want[i]) was.push(i);
      let from = was.filter((i) => { const x = i % w, y = (i / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && want[ny * w + nx] && !prev[ny * w + nx]) return true; } return false; });
      const addSet = new Set(add), d = spread(from, (j) => addSet.has(j));
      // (new tiles out of reach of the old Bloom: from their own deepest tiles)
      const rest = add.filter((i) => d[i] < 0);
      if (rest.length) { const mx = Math.max(...rest.map((i) => depth[i])); const d2 = spread(rest.filter((i) => depth[i] === mx), (j) => addSet.has(j)); for (const i of rest) d[i] = Math.max(0, d2[i]); }
      for (const i of add) { start[i] = clock + Math.max(0, d[i]) * STEP; active.add(i); }
    }
    if (lose.length) {
      // a lost tile waits by how far it is from the Bloom that stays: the farthest go first, the edge recedes inward
      const keep = []; for (let i = 0; i < N; i++) if (want[i]) keep.push(i);
      const loseSet = new Set(lose), d = keep.length ? spread(keep, (j) => loseSet.has(j)) : new Int16Array(N).fill(-1);
      let mx = 0; for (const i of lose) mx = Math.max(mx, d[i]);
      for (const i of lose) { start[i] = clock + (d[i] < 0 ? 0 : (mx - d[i]) * STEP); active.add(i); }
    }
  }
  function flush() { for (let i = 0; i < N; i++) tex8[i * 2] = Math.round(cur[i] * 255); tex.needsUpdate = true; }
  function tick(dt) {
    clock += dt;
    veins.tick(dt);
    if (!active.size) return;
    for (const i of active) {
      if (clock < start[i]) continue;
      const g = want[i];
      cur[i] = g ? Math.min(1, cur[i] + dt / FADE) : Math.max(0, cur[i] - dt / FADE);
      tex8[i * 2] = Math.round(cur[i] * 255);
      if (cur[i] === g) active.delete(i);
    }
    tex.needsUpdate = true;
  }

  const veins = veinLayer(w, h);
  return { tex, vtex: veins.vtex, setGrid, setSources: veins.setSources, tick, cur, busy: () => active.size > 0, dispose() { tex.dispose(); veins.dispose(); } };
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
  let worker = null, page = null, key = '', blkSent = null, old = null;
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      worker = new Worker(new URL('./bloom_worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        if (e.data.fail) { worker.terminate(); worker = null; key = ''; return; }   // (drawn on the page from the next change)
        const bm = e.data.bitmap; if (!bm) return;
        // (the last picture is let go once the new one is on the GPU)
        if (old) old.close();
        old = vtex.image && vtex.image.close ? vtex.image : null;
        vtex.image = bm; vtex.needsUpdate = true;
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

