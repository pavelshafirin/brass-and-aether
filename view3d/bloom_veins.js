// The Bloom's veins (view3d/bloom.js): drawn on the worker's OffscreenCanvas (bloom_worker.js) or, where a worker
// cannot draw, on the page's canvas. No three.js here: a worker has no import map to find it by.
export const PX = 8;                 // canvas pixels per tile

// The veins themselves (on the worker's OffscreenCanvas, or the page's canvas): makeVeins(w, h, canvas) ->
// { setSources(list, blocked), step(dt) -> whether it drew, busy, rect (what that picture changed) }
export function makeVeins(w, h, canvas) {
  const rng = (seed) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const cx = canvas.getContext('2d');
  let key = '', clock = 0;
  // one tree of veins, grown from a building out to the reach of its Bloom. Organic rather than drawn: each vein
  // meanders (its bend drifts), feels ahead and turns round what is in the way (cliffs, water, resources, buildings:
  // `blocked`, one byte a tile), and stops where it runs into another building's veins, joining them rather than
  // crossing them. A few strong primaries leave the building at uneven angles, with finer veins between them; every
  // vein sheds capillaries as it goes, and its width swells and thins along its length. Each segment keeps its
  // distance along the tree from the building (for growing it out and drawing it back) and a brightness.
  const OC = 2, ow = w * OC, occ = new Int32Array(w * OC * h * OC);   // which tree a half tile's vein belongs to (id + 1)
  let blocked = null;
  // (veins run right up to the map's edge: past it the ground's shader mirrors them, as the land is mirrored; they
  // used to stop half a tile short, which left a bare band along the edge)
  const isBlocked = (x, z) => { if (x < 0.02 || z < 0.02 || x > w - 0.02 || z > h - 0.02) return true; return !!(blocked && blocked[(z | 0) * w + (x | 0)]); };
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
        // feel ahead a tile: turn to the nearest clear heading, or stop. At the map's edge it stops, without turning:
        // turned there it ran along the edge in a straight line (the ground's shader mirrors it on past the edge)
        { const ex = x + Math.cos(a) * 0.9, ez = z + Math.sin(a) * 0.9; if (ex < 0 || ez < 0 || ex > w || ez > h) break; }
        let ok = false;
        for (const t of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
          const b = a + t * (cv >= 0 ? 1 : -1);
          if (!isBlocked(x + Math.cos(b) * 0.9, z + Math.sin(b) * 0.9) && !isBlocked(x + Math.cos(b) * l, z + Math.sin(b) * l)) { a = b; ok = true; break; }
        }
        if (!ok) break;
        const nx = x + Math.cos(a) * l, nz = z + Math.sin(a) * l;
        if (Math.hypot(nx - x0, nz - z0) > reach) {
          // at the Bloom's edge a vein ends in a few fine rootlets fanning out, feeling ahead of the spread
          if (lvl < 3) for (let f = 0, nf = 2 + ((R() * 2) | 0); f < nf; f++) {
            let fx = x, fz = z, fa = a + rr(-0.7, 0.7), fd = 0;
            const fl = rr(0.5, 1.3);
            while (fd < fl) { const st = 0.2; fa += rr(-0.25, 0.25); const gx = fx + Math.cos(fa) * st, gz = fz + Math.sin(fa) * st; if (isBlocked(gx, gz)) break;
              segs.push([fx, fz, gx, gz, 0.035 * (1 - fd / fl) + 0.012, 0.035 * (1 - (fd + st) / fl) + 0.012, d0 + d + fd, lit * 0.7]); fx = gx; fz = gz; fd += st; }
          }
          break;
        }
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
  const VEIN_RATE = 3.5, src = new Map(), trees = new Map();
  let drawnAt = -1, animating = false, drew = false, full = true, rect = null;
  // a tree's box in canvas pixels: its segments and blobs, widened by the widest stroke and its blur
  function treeBox(t) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const sg of t.segs) { x0 = Math.min(x0, sg[0], sg[2]); x1 = Math.max(x1, sg[0], sg[2]); z0 = Math.min(z0, sg[1], sg[3]); z1 = Math.max(z1, sg[1], sg[3]); }
    for (const b of t.blobs) { x0 = Math.min(x0, b[0] - b[2]); x1 = Math.max(x1, b[0] + b[2]); z0 = Math.min(z0, b[1] - b[2]); z1 = Math.max(z1, b[1] + b[2]); }
    const m = 2.5;   // (tiles: half the widest halo stroke, about 0.34 x 3.5 / 2, and three blur radii of half a tile)
    return [(x0 - m) * PX, (z0 - m) * PX, (x1 + m) * PX, (z1 + m) * PX];
  }
  function setSources(list, blk) {
    // list: [[id, x, z, building half size, reach]] (tiles); blk: what veins go round (one byte a tile)
    const k = list.map((s) => s[0] + ':' + Math.round(s[1] * 2) + ':' + Math.round(s[2] * 2)).sort().join(',');
    if (k === key) return; key = k;
    if (blk) blocked = blk;
    const ids = new Set();
    for (const [id, x, z, rb, r] of list) {
      ids.add(id); const o = src.get(id);
      if (o && !o.gone) continue;
      // (one back while its veins were being drawn in: they grow out again from where they had got to)
      if (o && o.x === x && o.z === z) {
        const len = Math.max(0, Math.min((clock - o.born) * VEIN_RATE, o.tree.r - (clock - o.gone) * VEIN_RATE));
        o.born = clock - len / VEIN_RATE; o.gone = 0; for (const i of o.tree.mine) if (!occ[i]) occ[i] = id + 1;
        continue;
      }
      // (what stands when the game is joined is simply there; a building's tree is kept by id and place, so one seen
      // again is not grown anew)
      const ck = id + ':' + x + ':' + z;
      let t = trees.get(ck);
      if (!t) { t = tree(id, id * 7919 + 13, x, z, rb, r); trees.set(ck, t); if (trees.size > 400) trees.delete(trees.keys().next().value); }
      else for (const i of t.mine) if (!occ[i]) occ[i] = id + 1;
      src.set(id, { tree: t, x, z, born: clock < 2 ? -1e3 : clock, gone: 0 });
    }
    for (const [id, o] of src) if (!ids.has(id) && !o.gone) { o.gone = clock; for (const i of o.tree.mine) if (occ[i] === id + 1) occ[i] = 0; }
    animating = true;
  }
  function drawVeins() {
    cx.globalCompositeOperation = 'source-over'; cx.filter = 'none'; cx.fillStyle = '#000'; cx.fillRect(0, 0, canvas.width, canvas.height);
    cx.globalCompositeOperation = 'lighter'; cx.lineCap = 'round';
    let busy = false; const L = [];
    // (what changed since the last picture: the trees whose drawn length moved, or that went: their boxes, in canvas
    // pixels; the page uploads that rectangle alone, bloom.js)
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    const touch = (t) => { const b = t.bb || (t.bb = treeBox(t)); bx0 = Math.min(bx0, b[0]); by0 = Math.min(by0, b[1]); bx1 = Math.max(bx1, b[2]); by1 = Math.max(by1, b[3]); };
    for (const [id, o] of src) {
      let len = (clock - o.born) * VEIN_RATE;
      if (o.gone) { len = Math.min(len, o.tree.r - (clock - o.gone) * VEIN_RATE); if (len <= 0) { src.delete(id); touch(o.tree); continue; } busy = true; }
      if (len < o.tree.r) busy = true;
      const shown = Math.min(len, o.tree.r);
      if (shown !== o.drawn) { o.drawn = shown; touch(o.tree); }
      L.push([o.tree, len]);
    }
    rect = full ? null : bx1 < bx0 ? [0, 0, 0, 0] : (() => {
      const x0 = Math.max(0, Math.floor(bx0)), y0 = Math.max(0, Math.floor(by0)), x1 = Math.min(canvas.width, Math.ceil(bx1)), y1 = Math.min(canvas.height, Math.ceil(by1));
      return [x0, y0, Math.max(0, x1 - x0), Math.max(0, y1 - y0)];
    })();
    full = false;
    // G: the halo, wide and soft; B: the clumps of moss and flowers; R: the vein, sharp, tapering
    cx.filter = 'blur(' + (PX * 0.5) + 'px)'; cx.strokeStyle = 'rgb(0,110,0)';
    for (const [t, len] of L) for (const [x1, z1, x2, z2, w1, , d0] of t.segs) { if (d0 > len) continue; cx.lineWidth = (w1 * 3.5 + 0.3) * PX; cx.beginPath(); cx.moveTo(x1 * PX, z1 * PX); cx.lineTo(x2 * PX, z2 * PX); cx.stroke(); }
    cx.filter = 'blur(' + (PX * 0.25) + 'px)'; cx.fillStyle = 'rgb(0,0,230)';
    for (const [t, len] of L) for (const [x, z, rr, d0] of t.blobs) { if (d0 + 1.5 > len) continue; cx.beginPath(); cx.arc(x * PX, z * PX, rr * PX, 0, Math.PI * 2); cx.fill(); }
    cx.filter = 'blur(' + (PX * 0.07) + 'px)';
    for (const [t, len] of L) for (const [x1, z1, x2, z2, w1, w2, d0, lit] of t.segs) { if (d0 > len) continue; cx.strokeStyle = 'rgb(' + Math.round(255 * lit) + ',0,0)'; cx.lineWidth = Math.max(0.8, (w1 + w2) * 0.5 * PX); cx.beginPath(); cx.moveTo(x1 * PX, z1 * PX); cx.lineTo(x2 * PX, z2 * PX); cx.stroke(); }
    cx.globalCompositeOperation = 'source-over';
    drew = true;
    return busy;
  }
  // (the veins drawn again while any of them is growing or going, ten times a second); true when it drew
  function step(dt) { clock += dt; drew = false; if (animating && clock - drawnAt >= 0.1) { drawnAt = clock; animating = drawVeins(); } return drew; }
  // rect: what the last picture changed, [x, y, w, h] in canvas pixels, or null for the whole (the first picture)
  return { setSources, step, get busy() { return animating; }, get rect() { return rect; }, whole() { full = true; animating = true; drawnAt = -1e9; } };
}
