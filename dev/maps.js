// Map report: builds every fixed map (or the ones named), prints its design errors and the numbers a map designer
// looks at, and writes a picture of each layout (PNG, readable by any image viewer).
//   node dev/maps.js                         every fixed map, pictures in ./maps-out
//   node dev/maps.js . CF IE --out /tmp/m    some maps, pictures elsewhere
//   node dev/maps.js . WL --seed 7           the generated map for a seed
//   --scale n: pixels per tile (default 5)
// Numbers (distances are tiles walked, 8-way):
//   open      share of the map you can walk on
//   bases     how many of each kind (main / nat / third / far / mid)
//   rush      walking distance between the starts of the 1v1 seating (and, on bigger maps, nearest neighbours)
//   expand    from the first start to its nearest three bases (natural, third, ...)
//   routes    distinct ways between the two starts of the 1v1 seating that a Landship fits through, each
//             "length/narrowest width"; a way counts when it keeps at least 7 tiles from the ones found before
//             (away from the two home areas: the first 30% of the walk from each start) and is at most 1.6 times as
//             long as the shortest
//   bridges   bridge tiles and whether each has the level of the banks it joins
// Picture: ground by level (darker = lower), water blue, bridges tan, rock grey, cliffs dark, woods green,
// ramps light; halls white squares (mains ringed red), vents/coal yellow/black, spires cyan, relics magenta; the
// routes in orange, red, purple.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), zlib = require("zlib");
const args = process.argv.slice(2);
const opt = { out: "maps-out", scale: 5, seed: 1 };
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--out") opt.out = args[++i];
  else if (args[i] === "--scale") opt.scale = Number(args[++i]);
  else if (args[i] === "--seed") opt.seed = Number(args[++i]);
  else pos.push(args[i]);
}
const dir = path.resolve(pos[0] || path.join(__dirname, ".."));
globalThis.GAME_DATA = JSON.parse(fs.readFileSync(path.join(dir, "data.json"), "utf8"));
globalThis.self = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(dir, "sim_bundle.js"), "utf8"), { filename: "sim_bundle.js" });
const { MAPS, build_fixed_map, gen_map } = globalThis.SIM;
const ids = pos.length > 1 ? pos.slice(1) : Object.keys(MAPS).filter((k) => MAPS[k].fixed);
fs.mkdirSync(opt.out, { recursive: true });
const GROUND = 0, ROCK = 1, WATER = 2, CLIFF = 3, RAMP = 4, FOREST = 5, BRIDGE = 6;
const BLOCKING = [ROCK, WATER, CLIFF, FOREST];

// ---- PNG
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(file, w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const hdr = Buffer.alloc(13); hdr.writeUInt32BE(w, 0); hdr.writeUInt32BE(h, 4); hdr[8] = 8; hdr[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", hdr),
    chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

// ---- grids
// 8-way Dijkstra (no corner cutting) over tiles where ok[i]; returns distances (Infinity where unreached) and parents
function dijkstra(S, ok, srcs, cost) {
  const dist = new Float64Array(S * S).fill(Infinity), from = new Int32Array(S * S).fill(-1);
  const heap = [];
  const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  for (const s of srcs) if (s >= 0 && ok[s]) { dist[s] = 0; push(0, s); }
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    const x = i % S, y = (i / S) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue;
      const j = ny * S + nx;
      if (!ok[j]) continue;
      if (dx && dy && (!ok[y * S + nx] || !ok[ny * S + x])) continue;
      const nd = d + (dx && dy ? 1.414 : 1) * (cost ? cost[j] : 1);
      if (nd < dist[j]) { dist[j] = nd; from[j] = i; push(nd, j); }
    }
  }
  return { dist, from };
}
// distance (8-way, about Euclidean) from each tile to the nearest blocked tile or the map's edge
function clearance(S, blk) {
  const ok = new Uint8Array(S * S).fill(1), srcs = [];
  // seed from the blocked tiles; a tile next to the edge counts the edge as one step away
  const { dist } = dijkstra(S, ok, (() => { for (let i = 0; i < S * S; i++) if (blk[i]) srcs.push(i); return srcs; })());
  const c = new Float64Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const x = i % S, y = (i / S) | 0;
    c[i] = blk[i] ? 0 : Math.min(dist[i], x + 1, y + 1, S - x, S - y);
  }
  return c;
}
function nearest(S, ok, x, y) {
  let best = -1, bd = Infinity;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const xx = Math.floor(x) + dx, yy = Math.floor(y) + dy, d = dx * dx + dy * dy;
    if (xx >= 0 && yy >= 0 && xx < S && yy < S && ok[yy * S + xx] && d < bd) { bd = d; best = yy * S + xx; }
  }
  return best;
}
function trace(from, i) { const p = []; for (; i >= 0; i = from[i]) p.push(i); return p.reverse(); }

function report(id) {
  const t0 = Date.now();
  let gm;
  try { gm = MAPS[id].fixed ? build_fixed_map(id) : gen_map(opt.seed, id); } catch (e) { console.log(`${id}: FAILS: ${e.message}`); return; }
  const S = MAPS[id].size, N = S * S, ter = gm.terrain, lev = gm.level;
  const tags = gm.tags || gm.bases.map((b, i) => (i < gm.starts.length ? "main" : "far"));
  const blk = new Uint8Array(N);
  for (let i = 0; i < N; i++) blk[i] = BLOCKING.includes(ter[i]) ? 1 : 0;
  for (const [, ox, oy, w, h] of gm.res.concat((gm.spires || []).map(([x, y]) => ["s", x, y, 2, 2]), (gm.relics || []).map(([x, y]) => ["r", x, y, 2, 2]))) {
    for (let y = oy; y < oy + h; y++) for (let x = ox; x < ox + w; x++) blk[y * S + x] = 1;
  }
  for (const [ox, oy] of gm.starts) for (let y = oy; y < oy + 4; y++) for (let x = ox; x < ox + 4; x++) blk[y * S + x] = 1;
  let open = 0; for (let i = 0; i < N; i++) if (!BLOCKING.includes(ter[i])) open++;
  const ok = blk.map((v) => 1 - v);
  const clr = clearance(S, blk);
  const fit = new Uint8Array(N); for (let i = 0; i < N; i++) fit[i] = clr[i] >= 2 ? 1 : 0;      // a Landship-sized body fits here
  const mains = gm.bases.slice(0, gm.starts.length);
  const seats2 = (MAPS[id].seats && MAPS[id].seats[2]) || [0, 1];
  const counts = {}; for (const t of tags) counts[t] = (counts[t] || 0) + 1;
  const out = [`${id} ${MAPS[id].name} (${S}x${S}, ${MAPS[id].theme || "seeded theme"})`];
  out.push(`  errors: ${gm.errors && gm.errors.length ? gm.errors.join("; ") : "none"}`);
  out.push(`  open ${(100 * open / N).toFixed(0)}%  bases ${Object.entries(counts).map(([k, v]) => v + " " + k).join(", ")}  spires ${(gm.spires || []).length}  relics ${(gm.relics || []).length}`);
  // walking distances from each main
  const dm = mains.map(([x, y]) => dijkstra(S, ok, [nearest(S, ok, x, y + 3)]));
  const dAt = (k, x, y) => { const i = nearest(S, ok, x, y + 3); return i >= 0 ? dm[k].dist[i] : Infinity; };
  const [a, b] = seats2;
  const rush = dAt(a, mains[b][0], mains[b][1]);
  let line = `  rush ${a + 1}-${b + 1}: ${rush.toFixed(0)}`;
  if (mains.length > 2) {
    const others = mains.map((m, k) => [k, dAt(0, m[0], m[1])]).filter(([k]) => k);
    line += `  from start 1: ${others.map(([k, d]) => (k + 1) + ":" + d.toFixed(0)).join(" ")}`;
  }
  out.push(line);
  const exp = gm.bases.map((p, k) => [k, tags[k], dAt(0, p[0], p[1])]).filter(([k, t]) => t !== "main").sort((p, q) => p[2] - q[2]).slice(0, 4);
  out.push(`  expand from start 1: ${exp.map(([, t, d]) => t + " " + d.toFixed(0)).join(", ")}`);
  // is the expansion pattern the same for every start? (each start's nearest three bases)
  const pattern = mains.map((m, k) => gm.bases.map((p, j) => [tags[j], dAt(k, p[0], p[1])]).filter(([t]) => t !== "main").sort((p, q) => p[1] - q[1]).slice(0, 3).map(([t, d]) => t + Math.round(d)).join(" "));
  if (new Set(pattern).size > 1) out.push(`  (other starts: ${pattern.join(" | ")})`);
  // distinct routes between the 1v1 starts, for a Landship-sized body
  const sA = nearest(S, fit, mains[a][0], mains[a][1] + 3), sB = nearest(S, fit, mains[b][0], mains[b][1] + 3);
  const routes = [], allow = fit.slice();
  // (the ways only count as distinct in the middle of the map: the first 30% of the walk from either start, out of
  // the main and past the natural, is shared by every way out)
  const home = 0.3 * rush;
  const protect = (i) => dm[a].dist[i] < home || dm[b].dist[i] < home;
  // a way's width where it is narrowest: the widest open spot within 3 tiles of each step (the shortest way hugs
  // corners, so the step itself says little), as a diameter
  for (let r = 0; r < 5; r++) {
    const { dist, from } = dijkstra(S, allow, [sA]);
    if (sB < 0 || !Number.isFinite(dist[sB])) break;
    if (routes.length && dist[sB] > routes[0].len * 1.6) break;
    const p = trace(from, sB);
    let mn = Infinity;
    for (const i of p) {
      if (protect(i)) continue;
      const x = i % S, y = (i / S) | 0;
      let mx = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < S && yy < S && dx * dx + dy * dy <= 10) mx = Math.max(mx, clr[yy * S + xx]); }
      mn = Math.min(mn, mx);
    }
    routes.push({ len: dist[sB], p, w: Number.isFinite(mn) ? 2 * mn - 1 : 0 });
    for (const i of p) {
      if (protect(i)) continue;
      const x = i % S, y = (i / S) | 0;
      for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < S && yy < S && dx * dx + dy * dy <= 49 && !protect(yy * S + xx)) allow[yy * S + xx] = 0;
      }
    }
  }
  out.push(`  routes ${a + 1}-${b + 1}: ${routes.length}  (${routes.map((r) => r.len.toFixed(0) + "/w" + r.w.toFixed(0)).join(", ")})`);
  // bridges
  let nb = 0, badlv = 0;
  for (let i = 0; i < N; i++) {
    if (ter[i] !== BRIDGE) continue;
    nb++;
    const x = i % S, y = (i / S) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = (y + dy) * S + x + dx;
      if (x + dx >= 0 && y + dy >= 0 && x + dx < S && y + dy < S && (ter[j] === GROUND || ter[j] === RAMP) && lev[j] !== lev[i]) { badlv++; break; }
    }
  }
  if (nb) out.push(`  bridges: ${nb} tiles${badlv ? `, ${badlv} not level with their banks` : ", all level with their banks"}`);
  console.log(out.join("\n") + `  [${Date.now() - t0} ms]`);

  // ---- picture
  const sc = opt.scale, Wp = S * sc, rgb = Buffer.alloc(Wp * Wp * 3);
  const set = (px, py, c) => { if (px >= 0 && py >= 0 && px < Wp && py < Wp) { const o = (py * Wp + px) * 3; rgb[o] = c[0]; rgb[o + 1] = c[1]; rgb[o + 2] = c[2]; } };
  const theme = MAPS[id].theme;
  const GR = theme === "snow" ? [[150, 160, 170], [185, 192, 200], [220, 226, 232]] : theme === "volcanic" ? [[70, 58, 52], [104, 88, 76], [140, 122, 104]] : [[70, 98, 52], [104, 134, 74], [142, 168, 100]];
  const WA = theme === "snow" ? [120, 170, 215] : theme === "volcanic" ? [215, 85, 25] : [45, 95, 170];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const t = ter[y * S + x], L = Math.min(2, lev[y * S + x]);
    let c = t === WATER ? WA : t === BRIDGE ? [190, 150, 95] : t === ROCK ? [120, 116, 112] : t === CLIFF ? [40, 36, 34] : t === FOREST ? [24, 72, 30] : GR[L];
    if (t === RAMP) c = GR[L].map((v) => Math.min(255, v + 45));
    for (let py = 0; py < sc; py++) for (let px = 0; px < sc; px++) {
      // a faint tile grid every 8 tiles
      const g = (x % 8 === 0 && px === 0) || (y % 8 === 0 && py === 0);
      set(x * sc + px, y * sc + py, g ? c.map((v) => v * 0.85) : c);
    }
  }
  const box = (ox, oy, w, h, c) => { for (let y = oy * sc; y < (oy + h) * sc; y++) for (let x = ox * sc; x < (ox + w) * sc; x++) set(x, y, c); };
  const ring = (cx, cy, r, c) => { for (let a = 0; a < 6.283; a += 0.5 / (r * sc)) for (const rr of [r * sc, r * sc + 1]) set(Math.round(cx * sc + Math.cos(a) * rr), Math.round(cy * sc + Math.sin(a) * rr), c); };
  const RC = [[255, 150, 20], [230, 30, 30], [170, 60, 220], [40, 220, 220], [255, 255, 255]];
  routes.forEach((r, k) => { for (const i of r.p) { const x = i % S, y = (i / S) | 0; for (let d = -2; d <= 2; d++) { set(x * sc + (sc >> 1) + d, y * sc + (sc >> 1), RC[k]); set(x * sc + (sc >> 1), y * sc + (sc >> 1) + d, RC[k]); } } });
  for (const [k, ox, oy, w, h] of gm.res) box(ox, oy, w, h, k === "vent" ? [250, 220, 60] : [20, 20, 20]);
  gm.bases.forEach(([x, y], k) => { box(Math.round(x - 2), Math.round(y - 2), 4, 4, [255, 255, 255]); if (tags[k] === "main") { ring(x, y, 5, [230, 30, 30]); } else if (tags[k] === "mid") ring(x, y, 4, [255, 160, 0]); });
  for (const [x, y] of gm.spires || []) box(x, y, 2, 2, [40, 230, 240]);
  for (const [x, y] of gm.relics || []) box(x, y, 2, 2, [240, 40, 220]);
  const f = path.join(opt.out, id + ".png");
  png(f, Wp, Wp, rgb);
}
for (const id of ids) report(id);
console.log(`pictures in ${path.resolve(opt.out)}`);
