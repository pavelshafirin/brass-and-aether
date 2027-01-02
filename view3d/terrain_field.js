// The map's height field and painted ground colour, free of three.js so a worker can work them out while the page
// shows the loading screen (terrain_worker.js); terrain.js turns them into meshes. (Split from terrain.js: its header
// describes the method.)

const GROUND = 0, ROCK = 1, WATER = 2, CLIFF = 3, RAMP = 4, FOREST = 5, BRIDGE = 6;
const LH = 1.25;            // height of one level (tiles)
const Q = 5;                // height nodes per tile
const CH = 16;              // chunk size (tiles)
const WATER_DROP = 0.14;    // the water's surface below its level's ground
// a bridge's deck above its banks over the river, and how far the road ramps up to it from each end (tiles). At the
// banks' height the deck lay 0.2 above the water and the stone arches' crowns were under it: from the game camera
// every bridge was a slab on the water or the ice. The walkable surface (terrain.js heightAt) is the deck and the
// ramps, so units walk up and over
const BR_RISE = 0.95, BR_RAMP = 3.0;
// and the deck's hump over the river by the theme's bridge style (tiles at mid-span): a stone arch bridge rises to its
// crown, timber and iron decks have a slight camber. Its slope is what shows the deck's height from the high camera:
// the half toward the sun lit, the other half in shade (terrain.js bends the built bridge to the same curve)
const BR_HUMP = { stone: 0.45, wood: 0.14, iron: 0.1 };
// how far each style's deck runs on past the river's banks at its full height before the embanked road (env/built.js:
// a stone bridge's mass and its paved road reach half a tile onto each bank; timber and iron decks end at the bank).
// deckY holds the deck's height that far before ramping down, so the road meets the deck's end level: it began to fall
// at the bank, and at the end of a stone bridge's paving the road lay a tenth of a tile below it, a step that broke
// every ring and order line laid across it, with the feet of units walking there sunk into the paving.
const BR_OVER = { stone: 0.5, wood: 0, iron: 0 };

// The 2D painter's palette (render.js THEMES), sRGB 0..255, per level 0..2
const P = {
  temperate: {
    biome: [{ base: [64, 100, 56], v: [14, 16, 9], alt: [50, 86, 52], alt2: [90, 116, 62], dirt: [94, 84, 54] },
      { base: [136, 124, 68], v: [18, 15, 8], alt: [158, 140, 82], alt2: [114, 118, 62], dirt: [146, 116, 76] },
      { base: [140, 126, 104], v: [16, 14, 11], alt: [122, 114, 100], alt2: [130, 126, 90], dirt: [112, 98, 82] }],
    ramp: [150, 126, 86], face: [[150, 132, 104], [140, 128, 112], [138, 132, 122]], under: [[26, 44, 24], [40, 40, 20], [22, 34, 28]],
    scree: [[96, 90, 70], [134, 110, 74], [110, 100, 88]], bank: [[78, 68, 40], [166, 144, 96], [128, 118, 102]],
    shallow: [98, 136, 98], deep: [26, 66, 70], water: 'water', bridge: 'wood', dirtK: 0.6,
    bed: [56, 50, 36, 40, 48, 28], pebbles: 0.7,      // (the bed under water: silt, then weed; gravel over it)
  },
  autumn: {
    biome: [{ base: [100, 98, 54], v: [14, 13, 8], alt: [84, 90, 52], alt2: [126, 108, 56], dirt: [98, 76, 50] },
      { base: [152, 114, 62], v: [18, 13, 8], alt: [172, 130, 68], alt2: [130, 106, 60], dirt: [140, 100, 70] },
      { base: [132, 120, 106], v: [16, 14, 11], alt: [118, 108, 98], alt2: [142, 118, 86], dirt: [108, 92, 80] }],
    ramp: [156, 124, 84], face: [[142, 120, 96], [136, 122, 108], [134, 126, 118]], under: [[46, 36, 20], [58, 40, 20], [30, 32, 26]],
    scree: [[98, 84, 58], [134, 102, 70], [110, 100, 90]], bank: [[84, 70, 44], [150, 124, 84], [124, 114, 100]],
    shallow: [96, 124, 104], deep: [30, 58, 66], water: 'water', bridge: 'wood', dirtK: 0.6,
    bed: [60, 50, 36, 48, 44, 28], pebbles: 0.7,
  },
  snow: {
    biome: [{ base: [206, 216, 227], v: [9, 9, 7], alt: [224, 231, 239], alt2: [188, 202, 219], dirt: [176, 182, 190] },
      { base: [221, 228, 236], v: [8, 8, 6], alt: [236, 241, 246], alt2: [203, 215, 229], dirt: [188, 192, 198] },
      { base: [196, 208, 225], v: [10, 10, 8], alt: [216, 226, 238], alt2: [170, 190, 215], dirt: [134, 142, 158] }],
    ramp: [182, 190, 202], face: [[118, 124, 136], [124, 130, 142], [130, 136, 150]], under: [[150, 166, 182], [160, 174, 190], [146, 160, 180]],
    scree: [[150, 160, 176], [160, 170, 186], [150, 160, 180]], bank: [[226, 234, 242], [232, 238, 244], [220, 230, 242]],
    shallow: [208, 232, 240], deep: [112, 162, 196], water: 'ice', bridge: 'stone', dirtK: 0.4,
  },
  desert: {
    biome: [{ base: [200, 166, 114], v: [12, 12, 9], alt: [214, 182, 128], alt2: [184, 148, 102], dirt: [166, 126, 90] },
      { base: [188, 132, 88], v: [14, 11, 8], alt: [202, 148, 100], alt2: [170, 116, 80], dirt: [152, 104, 74] },
      { base: [158, 108, 80], v: [14, 10, 8], alt: [174, 122, 88], alt2: [140, 96, 74], dirt: [124, 90, 70] }],
    ramp: [208, 172, 124], face: [[196, 142, 98], [176, 118, 84], [150, 102, 78]], under: [[150, 124, 80], [150, 108, 72], [124, 88, 66]],
    scree: [[176, 140, 100], [160, 112, 78], [132, 90, 68]], bank: [[216, 190, 138], [206, 164, 116], [178, 130, 98]],
    // (an oasis: shallows greener and duller, the deep a quieter green-blue; the bright cyan read as a swimming pool)
    shallow: [118, 150, 124], deep: [34, 84, 90], water: 'water', bridge: 'stone', dirtK: 0.6,
    bed: [124, 104, 72, 74, 82, 50], pebbles: 0.2,
  },
  volcanic: {
    biome: [{ base: [68, 60, 56], v: [10, 8, 7], alt: [54, 48, 48], alt2: [84, 73, 65], dirt: [98, 60, 46] },
      { base: [86, 76, 68], v: [11, 9, 8], alt: [72, 64, 60], alt2: [104, 92, 80], dirt: [116, 74, 52] },
      { base: [56, 52, 58], v: [9, 8, 9], alt: [45, 42, 50], alt2: [74, 70, 76], dirt: [98, 68, 52] }],   // (rust, as below: khaki read as moss in camouflage blotches)
    ramp: [100, 88, 80], face: [[84, 76, 72], [78, 72, 70], [70, 66, 70]], under: [[30, 24, 22], [36, 28, 24], [26, 22, 24]],
    scree: [[56, 50, 48], [64, 54, 50], [50, 48, 54]], bank: [[34, 26, 24], [40, 30, 26], [32, 26, 28]],
    shallow: [255, 140, 40], deep: [200, 40, 10], water: 'lava', bridge: 'iron', dirtK: 0.6,
  },
};
const GROUND_NAME = { temperate: 'grass', autumn: 'grass', snow: 'snow', desert: 'sand', volcanic: 'ash' };
const themeOf = (t) => P[t] ? t : 'temperate';

// ---- small numeric helpers
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const sstep = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
function hash2(x, y, s) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2147483647)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, s, o = 4) { let v = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { v += vnoise(x, y, s + i * 17) * a; n += a; x *= 2.03; y *= 2.03; a *= 0.5; } return v / n; }
// exact Euclidean distance transform (Felzenszwalb): distance from every node to the nearest set node, in nodes
function edt(mask, W, H, cap = 1e9) {
  const INF = 1e20, n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const out = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) out[i] = mask[i] ? 0 : INF;
  const pass = (len) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s;
      for (;;) { const p = v[k]; s = ((f[q] + q * q) - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k--; else break; }
      if (s <= z[k]) { v[0] = q; z[0] = -INF; z[1] = INF; k = 0; continue; }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + f[p]; }
  };
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = out[y * W + x]; pass(H); for (let y = 0; y < H; y++) out[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { const o = y * W; for (let x = 0; x < W; x++) f[x] = out[o + x]; pass(W); for (let x = 0; x < W; x++) out[o + x] = d[x]; }
  const r = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) r[i] = Math.min(cap, Math.sqrt(out[i]));
  return r;
}
// box blur of a float grid (in place, r nodes, two passes each way)
function blur(a, W, H, r) {
  const tmp = new Float32Array(Math.max(W, H)), k = 1 / (2 * r + 1);
  const run = (len, get, set) => {
    for (let i = 0; i < len; i++) tmp[i] = get(i);
    let acc = 0; for (let i = -r; i <= r; i++) acc += tmp[clamp(i, 0, len - 1)];
    for (let i = 0; i < len; i++) { set(i, acc * k); acc += tmp[Math.min(len - 1, i + r + 1)] - tmp[Math.max(0, i - r)]; }
  };
  for (let it = 0; it < 2; it++) {
    for (let y = 0; y < H; y++) run(W, (i) => a[y * W + i], (i, v) => { a[y * W + i] = v; });
    for (let x = 0; x < W; x++) run(H, (i) => a[i * W + x], (i, v) => { a[i * W + x] = v; });
  }
  return a;
}

// ---------------------------------------------------------------- heights
function buildField(map, bridges) {
  const { w, h, ter, lev } = map, nw = w * Q + 1, nh = h * Q + 1, N = nw * nh, seed = map.seed | 0;
  const T = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? -1 : y * w + x;
  // the tiles a node touches (one, two or four), as a small list reused per call
  const touch = new Int32Array(4);
  const tilesOf = (i, j) => {
    let n = 0;
    const xs = i % Q === 0 ? [i / Q - 1, i / Q] : [Math.floor(i / Q)], ys = j % Q === 0 ? [j / Q - 1, j / Q] : [Math.floor(j / Q)];
    for (const y of ys) for (const x of xs) { const t = T(Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))); touch[n++] = t; }
    return n;
  };
  const touches8 = (t, test) => { const x = t % w, y = (t / w) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = T(x + dx, y + dy); if (u >= 0 && test(u)) return true; } return false; };

  const H = new Float32Array(N), Lc = new Float32Array(N), rampK = new Float32Array(N), band = new Float32Array(N);
  // where a node lies in a cliff's profile, 0 at the foot to 1 at the rim (-1 off the cliffs): the ground shader draws
  // the face's beds, the turf breaking off at the lip and the talus at the foot by it
  const prof = new Float32Array(N).fill(-1);
  const nseed = seed % 9973;
  let maxLev = 0; for (let t = 0; t < w * h; t++) maxLev = Math.max(maxLev, lev[t]);
  for (let k = 1; k <= Math.min(2, maxLev); k++) {
    // per tile: 0 low, 1 high, 2 cliff band, 3 ramp band
    const cls = new Uint8Array(w * h);
    for (let t = 0; t < w * h; t++) {
      const L = lev[t], tt = ter[t];
      if (tt === CLIFF && L >= k && touches8(t, (u) => lev[u] < k)) cls[t] = 2;
      else if (tt === RAMP && L < k && touches8(t, (u) => lev[u] >= k && ter[u] !== RAMP)) cls[t] = 3;
      else cls[t] = L >= k ? 1 : 0;
    }
    const mA = new Uint8Array(N), mB = new Uint8Array(N), mR = new Uint8Array(N);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      const n = tilesOf(i, j), q = j * nw + i;
      let a = 0, b = 0, r = 0;
      for (let c = 0; c < n; c++) { const v = cls[touch[c]]; if (v === 1) a = 1; else if (v === 0) b = 1; else if (v === 3) r = 1; }
      mA[q] = a; mB[q] = b && !a ? 1 : 0; mR[q] = r;
    }
    const dR = edt(mR, nw, nh, 40);
    // round a ramp the walkable ground joins the slope (ER tiles), so it runs out gently at its foot and top
    const ER = 1.4 * Q;
    for (let q = 0; q < N; q++) if (dR[q] < ER && (mA[q] || mB[q])) {
      // (keep the far ends anchored: only nodes nearer the ramp than ER)
      mA[q] = 0; mB[q] = 0;
    }
    // the masks follow tile edges, a staircase along diagonal cliffs: fill their inner corners (never taking ground
    // away from a walkable tile), so the cliff's line runs smoothly as the 2D painter draws it
    for (const M of [mA, mB]) {
      const bl = blur(Float32Array.from(M), nw, nh, Math.round(Q * 0.7));
      for (let q = 0; q < N; q++) if (!M[q] && bl[q] > 0.5 && !mR[q] && !(M === mB && mA[q])) M[q] = 1;
    }
    const dA = edt(mA, nw, nh, 60), dB = edt(mB, nw, nh, 60);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      const q = j * nw + i;
      let s;
      if (mA[q]) s = 1; else if (mB[q]) s = 0;
      else { const a = dA[q], b = dB[q]; s = b / Math.max(1e-6, a + b); }
      const r = 1 - sstep(0.5 * Q, 2.2 * Q, dR[q]);
      const x = i / Q, y = j / Q;
      // a rock face with one ledge whose height wanders along the cliff, and a toe of fallen rock at the foot
      const n1 = fbm(x * 0.35, y * 0.35, nseed + 31 * k, 3) - 0.5, n2 = fbm(x * 1.3, y * 1.3, nseed + 7 + k, 2) - 0.5;
      const ledge = 0.5 + n1 * 0.35;
      const cliffP = clamp(ledge * sstep(0.06, 0.42 + n2 * 0.08, s) + (1 - ledge) * sstep(0.54 + n2 * 0.06, 0.96, s) + sstep(0.0, 0.12, s) * 0.03 * (1 - s));
      const rampP = s * s * (3 - 2 * s) * 0.35 + s * 0.65;
      const p = cliffP + (rampP - cliffP) * r;
      H[q] += LH * p; Lc[q] += p;
      if (!mA[q] && !mB[q]) { band[q] = Math.max(band[q], (1 - r) * (s > 0.02 && s < 0.98 ? 1 : 0)); rampK[q] = Math.max(rampK[q], r); if (r < 0.5 && s > 0.0 && s < 1) prof[q] = s; }
    }
  }
  // ---- per-node masks of the other ground kinds (fraction of the touched tiles), blurred into soft shapes
  const mRock = new Float32Array(N), mWat = new Float32Array(N), mFor = new Float32Array(N), mBr = new Float32Array(N), mRampT = new Float32Array(N), mCliffT = new Float32Array(N);
  const wLev = new Float32Array(N).fill(-1);
  // (a bridge's tiles past the river's banks are dry ground under its approaches: the 2D maps lay a crossing as a
  // rectangle longer than the river is wide, and carving all of it out made the river swell into a basin round the deck)
  const dryBr = new Uint8Array(w * h);
  for (const b of bridges || []) for (const t of b.tiles) {
    const p = (t % w + 0.5 - b.cx) * b.ux + (((t / w) | 0) + 0.5 - b.cy) * b.uy;
    if (p < b.wa0 - 0.3 || p > b.wa1 + 0.3) dryBr[t] = 1;
  }
  // (cliff tiles two or more tiles from any ground a unit could stand on are no cliff face but a mass of rock: the
  // sealed pockets the map builder fills, and wide cliff corners at the map's edges. They rise as rock outcrops, as
  // rock tiles do; drawn by the cliff profile they lay as a flat grey floor of bedded rock)
  const deepR = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (ter[y * w + x] !== CLIFF) continue;
    let open = false;
    for (let dy = -2; dy <= 2 && !open; dy++) for (let dx = -2; dx <= 2; dx++) { const u = T(x + dx, y + dy); if (u >= 0 && (ter[u] === GROUND || ter[u] === RAMP || ter[u] === BRIDGE)) { open = true; break; } }
    if (!open) deepR[y * w + x] = 1;
  }
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const n = tilesOf(i, j), q = j * nw + i;
    let r = 0, wa = 0, f = 0, br = 0, rp = 0, cl = 0;
    for (let c = 0; c < n; c++) {
      const t = touch[c], tt = ter[t];
      if (tt === ROCK || deepR[t]) r++; else if (tt === WATER) wa++; else if (tt === FOREST) f++; else if (tt === BRIDGE) { br++; if (!dryBr[t]) wa++; } else if (tt === RAMP) rp++; else if (tt === CLIFF) cl++;
      if (tt === WATER || (tt === BRIDGE && !dryBr[t])) wLev[q] = Math.max(wLev[q], lev[t]);
    }
    mRock[q] = r / n; mWat[q] = wa / n; mFor[q] = f / n; mBr[q] = br / n; mRampT[q] = rp / n; mCliffT[q] = cl / n;
  }
  // ramps as roads: per ramp (a connected patch of ramp tiles) its uphill direction (toward the higher level beside
  // it) and, per node round it, where the node lies across the road (rampX: -1 one verge, 0 the middle, 1 the other;
  // NaN off the ramps) and how far it is from the middle of the nearest wheel track (rampD, tiles), for the ground
  // shader's ruts, paving and verges. Beside a ramp, on the cliff tiles that
  // flank it, the ground is banked up a little, so the road reads as cut into the slope (never on the ramp's own
  // tiles: what units walk on keeps its height).
  const rampX = new Float32Array(N).fill(NaN), rampD = new Float32Array(N).fill(NaN), rampU = [];
  { const seenR = new Uint8Array(w * h);
    for (let t0 = 0; t0 < w * h; t0++) {
      if (ter[t0] !== RAMP || seenR[t0]) continue;
      const tiles = [t0]; seenR[t0] = 1;
      for (let k = 0; k < tiles.length; k++) { const t = tiles[k], x = t % w, y = (t / w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = T(x + dx, y + dy); if (u >= 0 && ter[u] === RAMP && !seenR[u]) { seenR[u] = 1; tiles.push(u); } } }
      let ux = 0, uy = 0, mx = 0, my = 0;
      for (const t of tiles) { const x = t % w, y = (t / w) | 0; mx += x + 0.5; my += y + 0.5;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const u = T(x + dx, y + dy); if (u < 0 || ter[u] === RAMP || ter[u] === CLIFF) continue; const d = lev[u] - lev[t] - 0.5; ux += dx * d; uy += dy * d; } }
      mx /= tiles.length; my /= tiles.length;
      const ul = Math.hypot(ux, uy); if (ul < 1e-3) continue; ux /= ul; uy /= ul;
      let b0 = 1e9, b1 = -1e9, a0 = 1e9, a1 = -1e9;
      for (const t of tiles) { const x = t % w, y = (t / w) | 0; for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) { const b = -(cx - mx) * uy + (cy - my) * ux, a = (cx - mx) * ux + (cy - my) * uy; b0 = Math.min(b0, b); b1 = Math.max(b1, b); a0 = Math.min(a0, a); a1 = Math.max(a1, a); } }
      const bc = (b0 + b1) / 2, hw = Math.max(0.8, (b1 - b0) / 2);
      rampU.push({ cx: mx, cy: my, ux, uy, a0, a1, bc, hw });
      const i0 = Math.max(0, Math.floor((mx - 9) * Q)), i1 = Math.min(nw - 1, Math.ceil((mx + 9) * Q)), j0 = Math.max(0, Math.floor((my - 9) * Q)), j1 = Math.min(nh - 1, Math.ceil((my + 9) * Q));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i / Q - mx, y = j / Q - my, a = x * ux + y * uy, b = (-x * uy + y * ux - bc) / hw, q = j * nw + i;
        if (a < a0 - 2.2 || a > a1 + 2.2 || Math.abs(b) > 1.6) continue;
        if (Number.isNaN(rampX[q]) || Math.abs(b) < Math.abs(rampX[q])) {
          // (a narrow road has one track down its middle, a wide one a track each side: wheel ruts a cart's gauge apart)
          rampX[q] = b; const bt = b * hw, lane = hw > 1.7 ? hw * 0.45 : 0;
          rampD[q] = Math.min(Math.abs(bt - lane), Math.abs(bt + lane));
        }
        // the bank: on the cliff tiles beside the road only, rising over its first half tile
        if (mCliffT[q] >= 1 && mRampT[q] === 0 && Math.abs(b) > 1 && a > a0 - 0.2 && a < a1 + 0.2) H[q] += 0.16 * sstep(1, 1 + 0.5 / hw, Math.abs(b)) * (1 - sstep(1.25, 1.6, Math.abs(b)));
      }
    }
  }
  // water: carved below its surface, deeper away from the shore; the land just round it slopes down to the water.
  // The shore is drawn from a signed distance to the simulation's water edge (tiles, positive in the water), rounded
  // and then wandered by low noise, so pools and rivers have bays and points rather than the outline of a blurred
  // tile mask (which made every pond a capsule). It strays at most about a third of a tile from the tile edge either
  // way, nothing near a bridge, and less where the water is narrow, so a one-tile channel is never pinched shut.
  const land = new Uint8Array(N), wet = new Uint8Array(N);
  const wsd = new Float32Array(N), thin = new Float32Array(N); let wideA;
  { const notFull = new Uint8Array(N), any = new Uint8Array(N);
    for (let q = 0; q < N; q++) { notFull[q] = mWat[q] < 1 ? 1 : 0; any[q] = mWat[q] > 0 ? 1 : 0; }
    const dA = edt(notFull, nw, nh, 8 * Q), dB = edt(any, nw, nh, 8 * Q);
    for (let q = 0; q < N; q++) wsd[q] = (dA[q] - dB[q]) / Q;
    // how wide the water is round a node (the deepest point of the distance within a tile and a half), and how near
    // a bridge: the noise fades with both
    // (wide: within a tile and a half, for the noise; near: within 0.7 tile, for how narrow the water is right here,
    // so a brook is a brook up to where it opens into a pool and not a shallow film over its last tile)
    const maxF = (R) => {
      const o = Float32Array.from(wsd, (v) => Math.max(0, v)), tmp = new Float32Array(Math.max(nw, nh));
      for (let pass = 0; pass < 2; pass++) for (let a = 0; a < (pass ? nw : nh); a++) {
        const len = pass ? nh : nw, at = (k) => pass ? k * nw + a : a * nw + k;
        for (let k = 0; k < len; k++) tmp[k] = o[at(k)];
        for (let k = 0; k < len; k++) { let m = 0; for (let d = Math.max(0, k - R); d <= Math.min(len - 1, k + R); d++) if (tmp[d] > m) m = tmp[d]; o[at(k)] = m; }
      }
      return o;
    };
    const wide = maxF(Math.round(1.5 * Q)), near = maxF(Math.round(0.7 * Q)); wideA = wide;
    // (rounding: a tile staircase along a slanting river becomes a straight bank, and square corners round off)
    blur(wsd, nw, nh, 4);
    // a channel a tile wide (or a staircase of single tiles on a slant) is widened a little, so it stays one stream:
    // rounded off, it broke in two and each half ended in a rounded cap, a river stopping in the middle of a field
    for (let q = 0; q < N; q++) if (near[q] > 0) { thin[q] = 1 - sstep(0.4, 1.0, near[q]); wsd[q] += 0.2 * thin[q]; }
    const brM = new Uint8Array(N); for (let q = 0; q < N; q++) brM[q] = mBr[q] > 0 ? 1 : 0;
    const dBr = edt(brM, nw, nh, 4 * Q);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      const q = j * nw + i; if (Math.abs(wsd[q]) > 1.2) continue;
      const x = i / Q, y = j / Q;
      const n = (fbm(x * 0.24, y * 0.24, nseed + 131, 3) - 0.5) * 1.2 + (vnoise(x * 0.6, y * 0.6, nseed + 132) - 0.5) * 1.2 + (vnoise(x * 1.1, y * 1.1, nseed + 133) - 0.5) * 0.3;
      const amp = 0.34 * sstep(0.35, 1.1, wide[q]) * sstep(1.2 * Q, 3 * Q, dBr[q]) * (1 - thin[q]);
      wsd[q] += clamp(n, -1, 1) * amp;
    }
  }
  for (let q = 0; q < N; q++) { wet[q] = wsd[q] > 0 ? 1 : 0; land[q] = 1 - wet[q]; }
  // Brooks (water a tile or so wide) run: each one's direction along its length, for the water's ripples to travel
  // (flow: x, z per node; flowK: how much of a brook a node is). The direction is the slope of the distance along the
  // brook from one of its ends (the node farthest from any start), so it keeps one sense round every bend; which
  // end is upstream does not matter on flat water.
  const flow = new Float32Array(N * 2), flowK = new Float32Array(N);
  { const st = new Uint8Array(N), g = new Float32Array(N).fill(-1), done = new Uint8Array(N), qu = new Int32Array(N);
    for (let q = 0; q < N; q++) if (wsd[q] > -0.15 && thin[q] > 0.15) st[q] = 1;
    const bfs = (seed) => {
      let h = 0, t = 0; qu[t++] = seed; g[seed] = 0;
      while (h < t) {
        const q = qu[h++], i = q % nw;
        for (const nb of [i > 0 ? q - 1 : -1, i < nw - 1 ? q + 1 : -1, q - nw, q + nw]) if (nb >= 0 && nb < N && st[nb] && g[nb] < 0) { g[nb] = g[q] + 1; qu[t++] = nb; }
      }
      return t;
    };
    for (let q0 = 0; q0 < N; q0++) {
      if (!st[q0] || done[q0]) continue;
      let n = bfs(q0), far = q0; for (let k = 0; k < n; k++) if (g[qu[k]] > g[far]) far = qu[k];
      for (let k = 0; k < n; k++) g[qu[k]] = -1;
      n = bfs(far); for (let k = 0; k < n; k++) done[qu[k]] = 1;
      for (let k = 0; k < n; k++) {
        const q = qu[k], i = q % nw, gl = i > 0 && g[q - 1] >= 0 ? g[q - 1] : g[q], gr = i < nw - 1 && g[q + 1] >= 0 ? g[q + 1] : g[q];
        const gu = q >= nw && g[q - nw] >= 0 ? g[q - nw] : g[q], gd = q + nw < N && g[q + nw] >= 0 ? g[q + nw] : g[q];
        flow[q * 2] = gr - gl; flow[q * 2 + 1] = gd - gu; flowK[q] = sstep(0.15, 0.6, thin[q]);
      }
    }
    const fx = new Float32Array(N), fz = new Float32Array(N);
    for (let q = 0; q < N; q++) { fx[q] = flow[q * 2]; fz[q] = flow[q * 2 + 1]; }
    blur(fx, nw, nh, 3); blur(fz, nw, nh, 3); blur(flowK, nw, nh, 2);
    for (let q = 0; q < N; q++) { const l = Math.hypot(fx[q], fz[q]); if (l > 1e-4) { flow[q * 2] = fx[q] / l; flow[q * 2 + 1] = fz[q] / l; } else { flow[q * 2] = flow[q * 2 + 1] = 0; flowK[q] = 0; } }
  }
  const dIn = edt(land, nw, nh, 6 * Q), dOut = edt(wet, nw, nh, 3 * Q);
  // how fast the bed falls from the waterline, by low noise round each pool: a wide shallow on one side, a steep bank
  // on another (an even shelf all round drew every small pond as a bullseye, a pale ring round a blue disc). The
  // waterline itself is not moved by it.
  const shelf = new Float32Array(N);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const q = j * nw + i; if (wsd[q] < -0.7) continue;
    shelf[q] = Math.exp(Math.log(2.2) * (2 * sstep(0.3, 0.7, fbm(i / Q * 0.16, j / Q * 0.16, nseed + 141, 2) * 0.35 + vnoise(i / Q * 0.5, j / Q * 0.5, nseed + 142) * 0.65) - 1) * (1 - thin[q]));
  }
  // the water's level spreads a little onto the shore nodes, so the surface reaches the bank
  let wY = new Float32Array(N).fill(-99);
  for (let q = 0; q < N; q++) if (wLev[q] >= 0) wY[q] = wLev[q] * LH - WATER_DROP;
  // (seven nodes: past the shore drawn below, so the water's mesh always reaches under the bank and its edge is
  // where the bank rises out of it, not where its quads stop)
  for (let it = 0; it < 7; it++) {
    const nx = Float32Array.from(wY);
    for (let j = 1; j < nh - 1; j++) for (let i = 1; i < nw - 1; i++) {
      const q = j * nw + i; if (wY[q] > -50) continue;
      const m = Math.max(wY[q - 1], wY[q + 1], wY[q - nw], wY[q + nw]); if (m > -50) nx[q] = m;
    }
    wY = nx;
  }
  // rock outcrops rise as lumpy mounds
  const rockB = blur(Float32Array.from(mRock), nw, nh, Math.round(Q * 0.45));
  const forB = blur(Float32Array.from(mFor), nw, nh, Q);
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const q = j * nw + i, x = i / Q, y = j / Q;
    // a faint swell on open ground (not near water, not on cliffs and ramps)
    const calm = (1 - band[q]) * sstep(0.5 * Q, 2 * Q, dOut[q]) * (1 - rampK[q]);
    H[q] += (fbm(x * 0.09, y * 0.09, nseed + 77, 3) - 0.5) * 0.22 * calm + (fbm(x * 0.6, y * 0.6, nseed + 78, 2) - 0.5) * 0.05 * calm;
    if (rockB[q] > 0.02) H[q] += sstep(0.05, 0.85, rockB[q]) * (0.55 + fbm(x * 0.9, y * 0.9, nseed + 91, 3) * 0.6);
    H[q] += forB[q] * 0.06;
    if (wet[q] || dOut[q] < 0.75 * Q) {
      const base = wY[q] > -50 ? wY[q] + WATER_DROP : Math.round(Lc[q]) * LH;
      // (a shallow shelf first, the bed seen through it, then deeper toward the middle: a bed that fell away at the
      // edge drew every pool as a basin with a wall round it; a narrow brook drops faster, or it would barely show)
      // (deep from a little way in, sooner in a small pond than a lake: by its own width, or a pond three tiles
      // across was all shelf, a pale ring round a blue disc; the shelf's width only sets how soon, so a pond on the
      // wide-shallow side of the noise still has its deep middle and does not read as a dry hollow)
      if (wet[q]) { const ws = wsd[q] * shelf[q], dEnd = clamp(0.75 * wideA[q] + 0.2, 0.6, 1.8); H[q] = Math.min(H[q], base - WATER_DROP - 0.18 * (1 + 2 * thin[q]) * ws - 0.8 * sstep(0.25, dEnd, wsd[q] * Math.max(shelf[q], 0.9)) * (0.75 + 0.5 * fbm(x * 0.5, y * 0.5, nseed + 5, 2))); }
      else H[q] -= 0.16 * (1 - sstep(0, 0.75 * Q, dOut[q]));          // the bank's slope down to the water
    }
  }
  // the shore itself: a gentle bank through the water's surface, set by the shore's distance, so the line where the
  // bank meets the water is the smooth, wandering curve above (wet/dry per node drew it in a saw-tooth along the grid)
  for (let q = 0; q < N; q++) {
    if (wY[q] < -50) continue;
    // (in a brook the bank is steeper and its bed deeper, a stream a hand's depth in its own small channel: on the
    // pools' gentle slope it was a film of water over pebbles, dry from the game camera)
    const d = wsd[q], k = 1 - Math.abs(d) / 0.65, sl = d > 0 ? 0.18 * (1 + 3.5 * thin[q]) * shelf[q] : 0.18 * (1 + 0.8 * thin[q]);
    if (k <= 0) continue;
    H[q] += (wY[q] - Math.min(d * sl, 0.3) - H[q]) * sstep(0, 1, k * 1.6);
  }
  // a bridge's approaches: the ground under its dry ends raised to the deck as an embankment with sloping sides,
  // ending in the abutments at the banks (the walkable surface there was the deck's height already)
  for (const b of bridges || []) {
    const i0 = Math.max(0, Math.floor((b.cx - 15) * Q)), i1 = Math.min(nw - 1, Math.ceil((b.cx + 15) * Q));
    const j0 = Math.max(0, Math.floor((b.cy - 15) * Q)), j1 = Math.min(nh - 1, Math.ceil((b.cy + 15) * Q));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = i / Q, y = j / Q, p = (x - b.cx) * b.ux + (y - b.cy) * b.uy, sd = -(x - b.cx) * b.uy + (y - b.cy) * b.ux;
      if (p > b.wa0 - 0.3 && p < b.wa1 + 0.3) continue;
      // (along the road the embankment runs on past the patch as far as the ramp reaches)
      const e0 = Math.min(b.a0, b.s0 - (b.over || 0) - (b.ramp || 0)), e1 = Math.max(b.a1, b.s1 + (b.over || 0) + (b.ramp || 0));
      const out = Math.max(b.b0 - sd, sd - b.b1, e0 - p, p - e1, 0), k = 1 - sstep(0, 1.1, out);
      if (k <= 0) continue;
      const q = j * nw + i, top = deckY(b, x, y) - 0.02;
      if (top > H[q]) H[q] += (top - H[q]) * k;
    }
  }
  return { w, h, nw, nh, N, H, Lc, rampK, band, prof, rampX, rampD, rampU, mRock, mWat, mFor, mBr, mRampT, mCliffT, wLev, wY, wsd, shelf, flow, flowK, deepR, dIn, dOut, rockB, forB, br: bridges || [] };
}

// ---------------------------------------------------------------- bridges
// A bridge is a connected patch of bridge tiles over water. Its long axis (principal axis of the tiles) runs across
// the river; the deck spans from bank to bank at the banks' height, a little longer than the patch so it rests on
// both banks.
function findBridges(map, tracks) {
  const hump = BR_HUMP[P[themeOf(map.theme)].bridge] || 0, over = BR_OVER[P[themeOf(map.theme)].bridge] || 0;
  const { w, h, ter, lev } = map, seen = new Uint8Array(w * h), out = [];
  for (let t0 = 0; t0 < w * h; t0++) {
    if (ter[t0] !== BRIDGE || seen[t0]) continue;
    const tiles = [t0]; seen[t0] = 1;
    for (let k = 0; k < tiles.length; k++) {
      const t = tiles[k], x = t % w, y = (t / w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const u = ny * w + nx; if (ter[u] === BRIDGE && !seen[u]) { seen[u] = 1; tiles.push(u); } }
    }
    let mx = 0, my = 0;
    for (const t of tiles) { mx += t % w + 0.5; my += ((t / w) | 0) + 0.5; }
    mx /= tiles.length; my /= tiles.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const t of tiles) { const dx = t % w + 0.5 - mx, dy = ((t / w) | 0) + 0.5 - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    let a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    let ux = Math.cos(a), uy = Math.sin(a);
    // the axis must run from land to land, with water off both sides. The principal axis alone is not enough: the
    // co-op maps' crossings are as wide as they are long, or wider (a stretch of river decked over), and their axis
    // came out at any angle, the deck lying across the river at a slant. So try directions round the half circle (the
    // principal axes among them) and keep the one whose ends, walked out along a few parallel lines from the patch,
    // come to dry ground and whose sides come to water; of equals a square or diagonal one, then the shorter.
    const first = (x0, y0, ax, ay) => { for (let r = 0; r < 24; r += 0.5) { const x = Math.floor(x0 + ax * r), y = Math.floor(y0 + ay * r); if (x < 0 || y < 0 || x >= w || y >= h) return -1; const tt = ter[y * w + x]; if (tt !== BRIDGE) return tt === WATER ? 0 : 1; } return -1; };
    const score = (ax, ay) => {
      let s = 0, n = 0;
      for (const o of [-1, 0, 1]) for (const sgn of [-1, 1]) {
        const ox = mx - ay * o, oy = my + ax * o, px = mx + ax * o, py = my + ay * o;
        // (a side counts as water when it, or the tile a step either way along the axis, meets water: rivers drift)
        const e = first(ox, oy, ax * sgn, ay * sgn), sd = [-1, 0, 1].some((k) => first(px + ax * k, py + ay * k, -ay * sgn, ax * sgn) === 0);
        s += (e === 1 ? 1 : 0) + (sd ? 1 : 0); n += 2;
      }
      let p0 = 1e9, p1 = -1e9, q0 = 1e9, q1 = -1e9;
      for (const t of tiles) { const dx = t % w + 0.5 - mx, dy = ((t / w) | 0) + 0.5 - my, p = dx * ax + dy * ay, q = -dx * ay + dy * ax; p0 = Math.min(p0, p); p1 = Math.max(p1, p); q0 = Math.min(q0, q); q1 = Math.max(q1, q); }
      // (a square or diagonal crossing, as the 2D views draw it and the co-op rails run, rather than a few degrees off)
      const sq = Math.abs(Math.sin(4 * Math.atan2(ay, ax))) < 0.05 ? 0.012 : 0;
      // (of crossings that work, the one with the smallest deck, and one longer than it is wide: a wide patch on a
      // diagonal river was decked corner to corner across it, a flat square nine tiles a side over dry banks)
      return s / n - (p1 - p0 + 1) * (q1 - q0 + 1) * 0.003 - Math.max(0, (q1 - q0) / Math.max(1, p1 - p0) - 1) * 0.05 + sq;
    };
    let best = -1e9;
    for (const th of [a, a + Math.PI / 2, ...Array.from({ length: 24 }, (_, i) => i * Math.PI / 24)]) {
      const vx = Math.cos(th), vy = Math.sin(th), sc = score(vx, vy);
      if (sc > best + 1e-6) { best = sc; ux = vx; uy = vy; }
    }
    // a crossing that carries a mission's railway runs along the rails, whatever the river does there (the rails are
    // what the bridge is for, and they would otherwise cross its deck at a slant)
    if (tracks && tracks.length) {
      const on = new Set(tiles); let most = 0;
      for (const tr of tracks) {
        // (a track is a fine polyline: its points on the patch, first to last, give the rails' direction there)
        const inP = tr.pts.filter(([x, y]) => on.has(Math.floor(y / 32) * w + Math.floor(x / 32)));
        if (inP.length < 3) continue;
        const [x0, y0] = inP[0], [x1, y1] = inP[inP.length - 1], L = Math.hypot(x1 - x0, y1 - y0);
        if (L > 2 * 32 && inP.length > most) { most = inP.length; ux = (x1 - x0) / L; uy = (y1 - y0) / L; }
      }
    }
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const t of tiles) {
      const x = t % w, y = (t / w) | 0;
      for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
        const dx = cx - mx, dy = cy - my, p = dx * ux + dy * uy, q = -dx * uy + dy * ux;
        a0 = Math.min(a0, p); a1 = Math.max(a1, p); b0 = Math.min(b0, q); b1 = Math.max(b1, q);
      }
    }
    // where the river runs under the deck, in the axis's measure: water beside the deck on either flank (a crossing
    // on a slant meets the banks at different places on its two sides: the union). A stretch decked over, or no water
    // beside it at all: the whole length
    // (where water lies off both flanks, give or take a tile along the axis for a river that drifts: a crossing whose
    // patch runs on along the bank, water off one side only, was decked over that stretch too, a bridge laid on dry
    // land beside the river. Off one flank only, the stretch is the embanked road. Failing that, the union.)
    let wa0 = 1e9, wa1 = -1e9, u0 = 1e9, u1 = -1e9;
    const wetAt = (p, sds) => { for (const sd of sds) for (const dp of [-1, -0.5, 0, 0.5, 1]) { const x = Math.floor(mx + ux * (p + dp) - uy * sd), y = Math.floor(my + uy * (p + dp) + ux * sd); if (x >= 0 && y >= 0 && x < w && y < h && ter[y * w + x] === WATER) return true; } return false; };
    for (let p = a0; p <= a1; p += 0.25) {
      const l = wetAt(p, [b0 - 0.5, b0 - 1.5]), r = wetAt(p, [b1 + 0.5, b1 + 1.5]);
      if (l && r) { wa0 = Math.min(wa0, p); wa1 = Math.max(wa1, p); }
      if (l || r) { u0 = Math.min(u0, p); u1 = Math.max(u1, p); }
    }
    if (!(wa1 - wa0 >= 1.5)) { wa0 = u0; wa1 = u1; }
    if (!(wa1 - wa0 >= 1.5)) { wa0 = a0 - 0.7; wa1 = a1 + 0.7; }
    // on each flank, the stretch along the deck with nothing walkable beside it for a tile and a half: only there may a
    // parapet stand (terrain.js, env/built.js). A river meets a crossing at a slant, or narrows, and the bank runs up
    // beside the deck on one side over part of the span; units walk that bank right against the deck's edge, and a
    // parapet laid the span's whole length on both sides was walked through there (the owner: "edjes of bridges have
    // walls that can be walked through")
    const openAt = (p, sd0, sg) => { for (const k of [0.25, 0.75, 1.25, 1.75]) for (const dp of [-0.6, -0.3, 0, 0.3, 0.6]) { const sd = sd0 + sg * k, x = Math.floor(mx + ux * (p + dp) - uy * sd), y = Math.floor(my + uy * (p + dp) + ux * sd); if (x < 0 || y < 0 || x >= w || y >= h) continue; const tt = ter[y * w + x]; if (tt !== WATER && tt !== BRIDGE) return true; } return false; };
    // (the longest unbroken run of such places, a little short of where the bank begins at each end)
    const sides = [[b0, -1], [b1, 1]].map(([sd0, sg]) => {
      let best = null, run = null;
      for (let p = a0; p <= a1 + 1e-6; p += 0.25) {
        if (!openAt(p, sd0, sg)) { run = run ? [run[0], p] : [p, p]; if (!best || run[1] - run[0] > best[1] - best[0]) best = run.slice(); } else run = null;
      }
      return best && best[1] - best[0] >= 1.4 ? [best[0] + 0.2, best[1] - 0.2] : null;
    });
    // the banks' levels at the two ends
    const endLev = (sgn) => { for (let r = 0; r < 14; r += 0.5) { const x = Math.floor(mx + ux * sgn * ((sgn > 0 ? a1 : -a0) + r)), y = Math.floor(my + uy * sgn * ((sgn > 0 ? a1 : -a0) + r)); if (x < 0 || y < 0 || x >= w || y >= h) break; const tt = ter[y * w + x]; if (tt !== WATER && tt !== BRIDGE) return lev[y * w + x]; } return lev[t0]; };
    const l0 = endLev(-1), l1 = endLev(1);
    // the width: the patch's middle cross-section (its ends are often ragged where the deck meets the bank)
    const bw = (b1 - b0);
    const A0 = a0 - 0.7, A1 = a1 + 0.7, W0 = Math.max(A0, wa0), W1 = Math.min(A1, wa1);
    // (s0, s1: the built bridge's ends, the river's width under it, banks to banks: terrain.js builds it over these)
    out.push({ tiles, cx: mx, cy: my, ux, uy, a0: A0, a1: A1, b0, b1, wa0: W0, wa1: W1, width: bw, y0: l0 * LH + 0.07, y1: l1 * LH + 0.07,
      s0: Math.max(A0, W0 - 0.3), s1: Math.min(A1, W1 + 0.3), rise: BR_RISE, ramp: BR_RAMP, over, hump, sides });
  }
  return out;
}
// the deck's height at a point on a bridge (linear from end to end), raised by b.rise over the built span s0..s1 and
// b.over past each end (the deck's own reach onto the bank), and ramped down to the banks over b.ramp beyond (the ramps are the embanked road: buildField raises the ground)
function deckY(b, x, y) {
  const p = (x - b.cx) * b.ux + (y - b.cy) * b.uy, f = clamp((p - b.a0) / (b.a1 - b.a0));
  const o = b.over || 0, up = b.rise ? b.rise * sstep(b.s0 - o - b.ramp, b.s0 - o, p) * (1 - sstep(b.s1 + o, b.s1 + o + b.ramp, p)) : 0;
  return b.y0 + (b.y1 - b.y0) * f + up + bridgeHump(b, p - (b.s0 + b.s1) / 2);
}
// the hump at a distance x along the deck from mid-span: a parabola, nothing past the built ends
function bridgeHump(b, x) { const u = 2 * x / ((b.s1 - b.s0) || 1); return b.hump && Math.abs(u) < 1 ? b.hump * (1 - u * u) : 0; }

// ---------------------------------------------------------------- the ground's colour and layer weights
function paintGround(map, F, theme, extra) {
  const { w, h, ter, lev } = map, { nw, nh, N, H, Lc, rampK, band, mRock, mWat, mFor, dOut, rockB, forB, wsd } = F;
  const PT = P[theme], ns = (map.seed | 0) % 9973;
  const col = new Uint8Array(N * 4), mat = new Uint8Array(N * 4);
  // nearness to cliffs and rock, and to woods, per node (soft)
  const edge = new Float32Array(N); for (let q = 0; q < N; q++) edge[q] = Math.max(F.mCliffT[q], mRock[q]);
  blur(edge, nw, nh, Math.round(Q * 0.8));
  const nearFor = forB;
  // roads and rails (co-op maps): worn ground along the polylines
  const worn = new Float32Array(N);
  const stamp = (pts, hw, k) => {
    for (let s = 0; s + 1 < pts.length; s++) {
      const [x0, y0] = pts[s], [x1, y1] = pts[s + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1;
      const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - hw - 1) * Q)), i1 = Math.min(nw - 1, Math.ceil((Math.max(x0, x1) + hw + 1) * Q));
      const j0 = Math.max(0, Math.floor((Math.min(y0, y1) - hw - 1) * Q)), j1 = Math.min(nh - 1, Math.ceil((Math.max(y0, y1) + hw + 1) * Q));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = i / Q, py = j / Q, t = clamp(((px - x0) * (x1 - x0) + (py - y0) * (y1 - y0)) / (L * L));
        const d = Math.hypot(px - x0 - (x1 - x0) * t, py - y0 - (y1 - y0) * t), q = j * nw + i;
        worn[q] = Math.max(worn[q], k * (1 - sstep(hw * 0.7, hw + 0.35, d + (vnoise(px * 2, py * 2, ns + 3) - 0.5) * 0.3)));
      }
    }
  };
  for (const r of extra.roads || []) stamp(r.pts.map(([x, y]) => [x / 32, y / 32]), r.w || 1.2, 0.9);
  for (const r of extra.tracks || []) stamp(r.pts.map(([x, y]) => [x / 32, y / 32]), 1.1, 0.75);
  // the road over a bridge's embanked approaches and a little way on beyond them
  for (const b of F.br || []) {
    const at = (p) => [b.cx + b.ux * p, b.cy + b.uy * p], hw = (b.b1 - b.b0) * 0.36;
    if (b.wa0 - 0.3 > b.a0) stamp([at(b.a0 - 1.6), at(b.wa0 + 0.2)], hw, 0.85);
    if (b.wa1 + 0.3 < b.a1) stamp([at(b.wa1 - 0.2), at(b.a1 + 1.6)], hw, 0.85);
  }
  const cA = [0, 0, 0], cB = [0, 0, 0];
  const bio = (B, out, tone, pa, pb, pd) => { for (let c = 0; c < 3; c++) { let v = B.base[c] + (tone - 0.5) * B.v[c] * 2.6; v += (B.alt[c] - B.base[c]) * pa; v += (B.alt2[c] - v) * pb; v += (B.dirt[c] - v) * pd; out[c] = v; } };
  // the height field's own normals (before any horizontal roughening), for steepness
  for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
    const q = j * nw + i, x = i / Q, y = j / Q;
    const hx = (H[j * nw + Math.min(nw - 1, i + 1)] - H[j * nw + Math.max(0, i - 1)]) * Q / 2, hy = (H[Math.min(nh - 1, j + 1) * nw + i] - H[Math.max(0, j - 1) * nw + i]) * Q / 2;
    const ny = 1 / Math.hypot(hx, hy, 1), slope = 1 - ny;
    const tone = fbm(x / 13, y / 13, ns, 4), pa = sstep(0.5, 0.62, fbm(x / 4.6 + 50, y / 4.6, ns + 3, 4)) * 0.72;
    const pb = sstep(0.54, 0.66, fbm(x / 6.3, y / 6.3 + 80, ns + 5, 4)) * 0.7, pd = sstep(0.63, 0.75, fbm(x / 3.1 + 20, y / 3.1 + 20, ns + 9, 4)) * PT.dirtK;
    const L = clamp(Lc[q], 0, 2), l0 = Math.min(1, Math.floor(L)), f = L - l0;
    bio(PT.biome[l0], cA, tone, pa, pb, pd);
    if (f > 0.001) { bio(PT.biome[l0 + 1], cB, tone, pa, pb, pd); for (let c = 0; c < 3; c++) cA[c] += (cB[c] - cA[c]) * f; }
    const Lr = Math.round(L);
    let r = cA[0], g = cA[1], b = cA[2];
    // scree by cliffs and rock, the bank by water, the woods' floor, worn ramps and roads
    const e = clamp(edge[q] * 2.2 - 0.15 + (vnoise(x * 1.7, y * 1.7, ns + 21) - 0.5) * 0.3) * (1 - rampK[q]);
    if (e > 0) { const S = PT.scree[Lr]; const k = e * 0.62; r += (S[0] - r) * k; g += (S[1] - g) * k; b += (S[2] - b) * k; }
    // (under the water too: the wet bank goes on down into the shallows and turns into the bed below)
    // (the bank's width wanders, half a tile to well over one, and it shows in stretches: even, it drew a ring round
    // every small pond)
    const bw = 0.45 + 0.9 * vnoise(x * 0.45, y * 0.45, ns + 69), ew = clamp((1 - dOut[q] / (bw * Q)) * 1.2) * (0.3 + 0.7 * clamp((vnoise(x * 0.7, y * 0.7, ns + 70) - 0.32) * 2.6)), sw = wsd[q], swS = sw * (F.shelf ? F.shelf[q] : 1);
    if (ew > 0) { const S = PT.bank[Lr]; r += (S[0] - r) * ew * 0.6; g += (S[1] - g) * ew * 0.6; b += (S[2] - b) * ew * 0.6; }
    // a dark wet band where the water laps, ragged along the bank (sand or mud, not the theme's ground)
    // (on the bank and just under the waterline: further in, the bed is seen clean through clear shallow water; dark
    // there too, every pool was ringed by a soft grey halo)
    const wb = clamp((1 - dOut[q] / (0.3 * Q)) * 1.3 + (vnoise(x * 2.3, y * 2.3, ns + 61) - 0.5) * 0.5) * (1 - sstep(0.04, 0.2, sw));
    // (warm: wet sand and mud darken without going grey)
    if (wb > 0 && PT.water === 'water') { r *= 1 - wb * 0.3; g *= 1 - wb * 0.32; b *= 1 - wb * 0.36; }
    // round an oasis: damp sand darkening toward the water, and a little green in patches on it
    if (theme === 'desert') {
      const dm = clamp(1 - dOut[q] / (bw * Q) + (vnoise(x * 1.3, y * 1.3, ns + 63) - 0.5) * 0.6);   // (within a tile: further out the
      // distance field's octagons showed as square patches)
      r *= 1 - dm * 0.12; g *= 1 - dm * 0.12; b *= 1 - dm * 0.12;
      const gr = dm * clamp((vnoise(x * 0.9, y * 0.9, ns + 64) - 0.42) * 3) * 0.4;
      r += (92 - r) * gr; g += (112 - g) * gr; b += (52 - b) * gr;
    }
    // the bed: from the wet bank at the waterline to the theme's silt, sand or mud over the shallow shelf, darker and
    // greener with weed deeper in, and gravel in patches on the shelf
    let pebble = 0;
    if (sw > 0 && PT.water === 'water') {
      const B = PT.bed, kb = sstep(0.15, 0.9, swS) * (0.75 + 0.5 * vnoise(x * 0.9, y * 0.9, ns + 65)), kw = sstep(0.5, 1.6, swS) * clamp((vnoise(x * 0.7, y * 0.7, ns + 66) - 0.3) * 2);
      r += (B[0] - r) * kb; g += (B[1] - g) * kb; b += (B[2] - b) * kb;
      r += (B[3] - r) * kw; g += (B[4] - g) * kw; b += (B[5] - b) * kw;
      pebble = (0.35 + 0.65 * clamp((vnoise(x * 1.6, y * 1.6, ns + 67) - 0.45) * 3)) * sstep(0, 0.15, sw) * PT.pebbles;
    }
    const ef = clamp(nearFor[q] * 1.6);
    if (ef > 0) { const S = PT.under[Lr]; r += (S[0] - r) * ef * 0.55; g += (S[1] - g) * ef * 0.55; b += (S[2] - b) * ef * 0.55; }
    const rp = rampK[q] * clamp(F.mRampT[q] * 2 + 0.4);
    if (rp > 0) { const S = PT.ramp; r += (S[0] - r) * rp * 0.55; g += (S[1] - g) * rp * 0.55; b += (S[2] - b) * rp * 0.55; }
    if (worn[q] > 0) { const S = PT.biome[Lr].dirt; r += (S[0] - r) * worn[q] * 0.7; g += (S[1] - g) * worn[q] * 0.7; b += (S[2] - b) * worn[q] * 0.7; }
    // rock: cliff faces and outcrops take the rock's own colour
    const rk = clamp(sstep(0.32, 0.62, slope) * (1 - rampK[q] * 0.85) + sstep(0.25, 0.7, rockB[q]));
    if (rk > 0) { const S = PT.face[Lr]; const n = 0.85 + vnoise(x * 0.8, y * 0.8 + H[q], ns + 41) * 0.3; r += (S[0] * n - r) * rk; g += (S[1] * n - g) * rk; b += (S[2] * n - b) * rk; }
    // baked occlusion: hollows (lower than the ground round them) and the feet of faces are darker
    const o = q * 4;
    col[o] = clamp(r, 0, 255); col[o + 1] = clamp(g, 0, 255); col[o + 2] = clamp(b, 0, 255);
    // layer weights: worn, rock, scree; the theme's ground takes the rest
    const wRock = rk;
    const wWorn = clamp(Math.max(pd * 0.6, rp * 0.8, worn[q], ew * 0.5) * (1 - wRock)) * (1 - sstep(-0.1, 0.08, sw));   // (no cracked mud or flags under water)
    const wScree = clamp(e * 0.9 * (1 - wRock) * (1 - wWorn * 0.5) + (theme === 'volcanic' ? 0.1 : 0) + pebble);
    const wG = clamp(1 - wRock - wWorn - wScree);
    const sum = wG + wWorn + wRock + wScree || 1;
    mat[o] = wG / sum * 255; mat[o + 1] = wWorn / sum * 255; mat[o + 2] = wRock / sum * 255; mat[o + 3] = wScree / sum * 255;
  }
  // occlusion into colour alpha: the ground below the average of its surroundings
  const Hb = blur(Float32Array.from(H), nw, nh, Q);
  // (a pool's bed and its banks are a hollow too, but the water does that darkening: there only a little, or every
  // pool had a grey ring round it)
  for (let q = 0; q < N; q++) col[q * 4 + 3] = 255 * clamp(1 - clamp((Hb[q] - H[q]) * 0.9, 0, 0.55) * (0.3 + 0.7 * sstep(0, 1.5, -wsd[q])));
  return { col, mat, worn };
}


export { BRIDGE, CH, CLIFF, FOREST, GROUND, GROUND_NAME, LH, P, Q, RAMP, ROCK, WATER, WATER_DROP, blur, buildField, clamp, deckY, bridgeHump, edt, fbm, findBridges, hash2, paintGround, sstep, themeOf, vnoise };
