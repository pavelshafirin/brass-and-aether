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

const PX = 8;                 // canvas pixels per tile
const STEP = 0.3;             // s per tile of distance before a tile starts to change
const FADE = 1.1;             // s a tile takes to come or go

const rng = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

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
    veinTick();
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

  // ---- veins
  const canvas = document.createElement('canvas'); canvas.width = w * PX; canvas.height = h * PX;
  const cx = canvas.getContext('2d');
  const vtex = new THREE.CanvasTexture(canvas); vtex.minFilter = THREE.LinearMipmapLinearFilter; vtex.magFilter = THREE.LinearFilter; vtex.generateMipmaps = true;
  vtex.colorSpace = THREE.NoColorSpace; vtex.flipY = false;   // (row 0 is the map's north edge, as in the data textures)
  let key = '';
  // one tree of veins, grown from a building out to the reach of its Bloom. Organic rather than drawn: each vein
  // meanders (its bend drifts), feels ahead and turns round what is in the way (cliffs, water, resources, buildings:
  // `blocked`, one byte a tile), and stops where it runs into another building's veins, joining them rather than
  // crossing them. A few strong primaries leave the building at uneven angles, with finer veins between them; every
  // vein sheds capillaries as it goes, and its width swells and thins along its length. Each segment keeps its
  // distance along the tree from the building (for growing it out and drawing it back) and a brightness.
  const OC = 2, ow = w * OC, occ = new Int32Array(w * OC * h * OC);   // which tree a half tile's vein belongs to (id + 1)
  let blocked = null;
  const isBlocked = (x, z) => { if (x < 0.5 || z < 0.5 || x > w - 0.5 || z > h - 0.5) return true; return !!(blocked && blocked[(z | 0) * w + (x | 0)]); };
  function tree(id, seed, x0, z0, rb, r) {
    const R = rng(seed), segs = [], blobs = [], me = id + 1, mine = [];
    const rr = (a, b) => a + R() * (b - a);
    const occAt = (x, z) => { const i = ((z * OC) | 0) * ow + ((x * OC) | 0); return i >= 0 && i < occ.length ? i : -1; };
    function grow(x, z, a, w0, len, lvl, d0) {
      let d = 0, cv = rr(-0.15, 0.15), wd = w0, joined = false;
      const ph = R() * 6.3, fq = rr(0.6, 1.4), reach = r * rr(0.82, 1.0), lit = rr(0.55, 1);
      while (d < len && !joined) {
        const l = lvl ? rr(0.22, 0.32) : rr(0.28, 0.4);
        // the bend drifts, so a vein meanders in long curves rather than zigzags; a soft pull keeps it going outward
        cv = cv * 0.82 + rr(-0.13, 0.13);
        const out = Math.atan2(z - z0, x - x0), off = Math.atan2(Math.sin(out - a), Math.cos(out - a));
        a += cv + off * (lvl ? 0.012 : 0.06);
        // feel ahead a tile: turn to the nearest clear heading, or stop
        let ok = false;
        for (const t of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
          const b = a + t * (cv >= 0 ? 1 : -1);
          if (!isBlocked(x + Math.cos(b) * 0.9, z + Math.sin(b) * 0.9) && !isBlocked(x + Math.cos(b) * l, z + Math.sin(b) * l)) { a = b; ok = true; break; }
        }
        if (!ok) break;
        const nx = x + Math.cos(a) * l, nz = z + Math.sin(a) * l;
        if (Math.hypot(nx - x0, nz - z0) > reach) break;
        // another building's vein here: run into it and stop (the two trees join up)
        const oi = occAt(nx, nz); if (oi >= 0 && occ[oi] && occ[oi] !== me) joined = true;
        const k = Math.pow(Math.max(0, 1 - (d + l) / len), 0.6), wob = 0.7 + 0.6 * (0.5 + 0.5 * Math.sin((d0 + d) * fq + ph));
        const w1 = Math.max(0.02, w0 * k * wob);
        segs.push([x, z, nx, nz, wd, w1, d0 + d, lit * (0.75 + 0.25 * wob)]);
        if (oi >= 0 && !occ[oi]) { occ[oi] = me; mine.push(oi); }
        // moss clumps along it, more along the thick ones
        if (R() < (0.12 + wd) * l) blobs.push([nx + rr(-0.5, 0.5), nz + rr(-0.5, 0.5), rr(0.2, 0.55) * Math.min(1, 0.4 + wd * 3), d0 + d]);
        x = nx; z = nz; d += l; wd = w1;
        // capillaries: often, at uneven angles, short and fine
        if (lvl < 4 && len - d > 0.8 && R() < (lvl === 0 ? 0.3 : lvl === 1 ? 0.22 : 0.14)) {
          const side = R() < 0.5 ? 1 : -1;
          grow(x, z, a + side * rr(0.7, 1.4), Math.max(0.03, wd * rr(0.3, 0.6)), Math.min(len - d, rr(0.8, 3.5) * (lvl ? 0.7 : 1.4)), lvl + 1, d0 + d);
        }
      }
    }
    // a few strong primaries at uneven angles, finer veins from the building between them
    const np = 3 + ((R() * 3) | 0) + Math.round(r / 10), ns = 4 + ((R() * 4) | 0) + Math.round(r / 5), roots = [];
    for (let i = 0; i < np; i++) roots.push([R() * Math.PI * 2, rr(0.24, 0.34), r * rr(0.75, 1)]);
    for (let i = 0; i < ns; i++) roots.push([R() * Math.PI * 2, rr(0.07, 0.14), r * rr(0.25, 0.7)]);
    for (const [a, w0, len] of roots) {
      const s0 = rb * 1.25 + 0.2;
      grow(x0 + Math.cos(a) * s0, z0 + Math.sin(a) * s0, a + rr(-0.3, 0.3), w0, len - s0, 0, 0);
    }
    return { segs, blobs, r, mine };
  }
  // the sources by id: { tree, born, gone } (clock times). A new building's veins grow out from it at VEIN_RATE
  // tiles a second; a lost one's are drawn back toward it the same way, its tips first
  const VEIN_RATE = 3.5, src = new Map();
  let drawnAt = -1, animating = false;
  function setSources(list, blk) {
    // list: [[id, x, z, building half size, reach]] (tiles); blk: what veins go round (one byte a tile)
    const k = list.map((s) => s[0] + ':' + Math.round(s[1] * 2) + ':' + Math.round(s[2] * 2)).sort().join(',');
    if (k === key) return; key = k;
    if (blk) blocked = blk;
    const ids = new Set();
    for (const [id, x, z, rb, r] of list) {
      ids.add(id); const o = src.get(id);
      if (o && !o.gone) continue;
      // (what stands when the game is joined is simply there)
      src.set(id, { tree: tree(id, id * 7919 + 13, x, z, rb, r), born: clock < 2 ? -1e3 : clock, gone: 0 });
    }
    for (const [id, o] of src) if (!ids.has(id) && !o.gone) { o.gone = clock; for (const i of o.tree.mine) if (occ[i] === id + 1) occ[i] = 0; }
    animating = true;
  }
  function drawVeins() {
    cx.globalCompositeOperation = 'source-over'; cx.filter = 'none'; cx.fillStyle = '#000'; cx.fillRect(0, 0, canvas.width, canvas.height);
    cx.globalCompositeOperation = 'lighter'; cx.lineCap = 'round';
    let busy = false; const L = [];
    for (const [id, o] of src) {
      let len = (clock - o.born) * VEIN_RATE;
      if (o.gone) { len = Math.min(len, o.tree.r - (clock - o.gone) * VEIN_RATE); if (len <= 0) { src.delete(id); continue; } busy = true; }
      if (len < o.tree.r) busy = true;
      L.push([o.tree, len]);
    }
    // G: the halo, wide and soft; B: the clumps of moss and flowers; R: the vein, sharp, tapering
    cx.filter = 'blur(' + (PX * 0.5) + 'px)'; cx.strokeStyle = 'rgb(0,110,0)';
    for (const [t, len] of L) for (const [x1, z1, x2, z2, w1, , d0] of t.segs) { if (d0 > len) continue; cx.lineWidth = (w1 * 3.5 + 0.3) * PX; cx.beginPath(); cx.moveTo(x1 * PX, z1 * PX); cx.lineTo(x2 * PX, z2 * PX); cx.stroke(); }
    cx.filter = 'blur(' + (PX * 0.25) + 'px)'; cx.fillStyle = 'rgb(0,0,230)';
    for (const [t, len] of L) for (const [x, z, rr, d0] of t.blobs) { if (d0 + 1.5 > len) continue; cx.beginPath(); cx.arc(x * PX, z * PX, rr * PX, 0, Math.PI * 2); cx.fill(); }
    cx.filter = 'blur(' + (PX * 0.07) + 'px)';
    for (const [t, len] of L) for (const [x1, z1, x2, z2, w1, w2, d0, lit] of t.segs) { if (d0 > len) continue; cx.strokeStyle = 'rgb(' + Math.round(255 * lit) + ',0,0)'; cx.lineWidth = Math.max(0.8, (w1 + w2) * 0.5 * PX); cx.beginPath(); cx.moveTo(x1 * PX, z1 * PX); cx.lineTo(x2 * PX, z2 * PX); cx.stroke(); }
    cx.globalCompositeOperation = 'source-over';
    vtex.needsUpdate = true;
    return busy;
  }
  // (each frame: the veins drawn again while any of them is growing or going, ten times a second)
  function veinTick() { if (animating && clock - drawnAt >= 0.1) { drawnAt = clock; animating = drawVeins(); } }
  return { tex, vtex, setGrid, setSources, tick, cur, busy: () => active.size > 0, dispose() { tex.dispose(); vtex.dispose(); } };
}
