// The country round the town, as the plan's land carries it (plain JavaScript, no three.js, so Node can read it too):
// the enclosed fields on the lower slopes of the ridge and the north hills, each a pasture, a hay meadow, rough
// grazing gone to rush or a ploughed strip, divided by dry-stone walls higher up and hedges lower down, with a gate
// left here and there; the open moor above the last wall (the head dyke), where heather, dead bracken and gorse take
// over; small woods in the hollows the runnels have cut (cloughs), trees standing in the hedges; and the streams that
// come down the hollows to the river, ending in a culvert where they reach the town. land.js paints the fields and
// the moor into the ground (tUse) and plants the trees; country.js builds the walls, hedges, gorse and streams.
import { heightAt, riverX, riverW, WATER_Y, QUARRY, codexHit, noise, fbm, rng, smooth, clamp, HG, GRID } from './plan.js';
import { HEAPS, PONDS } from './layout.js';

// the head dyke: above it the moor (a height that wanders with the hill)
export const moorLevel = (x, z) => 16.5 + 3.5 * (fbm(x * 0.03, z * 0.03, 61, 3) - 0.5) * 2;
// the uses a field is put to, by share, with its colour over the grass (multipliers, 1 is the grass itself)
const USES = [['pasture', 0.38, [1, 1, 1]], ['pasture', 0.18, [1.1, 1.16, 0.85]], ['meadow', 0.16, [1.35, 1.2, 0.72]],
  ['rough', 0.18, [0.8, 0.78, 0.55]], ['plough', 0.1, [1.55, 0.9, 0.65]]];

// (async, a frame given to the page every 40 ms: in the browser it held the page a second and more at once)
export async function makeFields(P, pause = async () => {}) { let T = Date.now();
  const R = rng(1871), out = { fields: [], walls: [], trees: [], copses: [], gorse: [], streams: [] };
  // (outside the town by a margin: no road, footprint, open place or Codex place near; not the works' heaps, the
  // quarry, the ponds, the river's margin)
  const away = (x, z, r) => {
    if (x > riverX(z) - riverW(z) - 6) return false;
    if (x > -88 && z > -78 && z < 58) return false;                // the town itself
    if (P && !P.clear(x, z, r)) return false;
    if (codexHit(x, z, r)) return false;
    for (const [hx, hz, hr] of HEAPS) if (Math.hypot(x - hx, z - hz) < hr * 1.6 + r) return false;
    for (const [px, pz, pr] of PONDS) if (Math.hypot(x - px, z - pz) < pr + r) return false;
    const c = Math.cos(QUARRY.yaw), s = Math.sin(QUARRY.yaw), u = ((x - QUARRY.x) * c - (z - QUARRY.z) * s) / (QUARRY.a + r + 3), v = ((x - QUARRY.x) * s + (z - QUARRY.z) * c) / (QUARRY.b + r + 3);
    if (u * u + v * v < 1) return false;
    return x > GRID.X0 + 4 && z > GRID.Z0 + 4 && z < GRID.Z1 - 4;
  };
  // ---- the field grid: corners on a jittered grid, longer along the contour than down the fall (on the ridge the
  // contour runs north-south, on the north hills east-west)
  const X0 = -148, Z0 = -158, SX = 9, SZ = 12, NI = 13, NJ = 24, C = [];
  for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) { const x = X0 + i * SX + (R() - 0.5) * 4, z = Z0 + j * SZ + (R() - 0.5) * 6; C.push([x, z]); }
  const corner = (i, j) => C[j * (NI + 1) + i];
  const cellUse = new Map();
  for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) { if (Date.now() - T > 40) { await pause(); T = Date.now(); }
    const poly = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
    const cx = poly.reduce((a, p) => a + p[0], 0) / 4, cz = poly.reduce((a, p) => a + p[1], 0) / 4, y = heightAt(cx, cz);
    // (a field only where all of it is country, below the moor, and not too steep to wall)
    if (!poly.concat([[cx, cz]]).every(([x, z]) => away(x, z, 1.5))) continue;
    if (y > moorLevel(cx, cz) || y < WATER_Y + 1) continue;
    let r = R(), use = USES[0]; for (const u of USES) { if ((r -= u[1]) <= 0) { use = u; break; } }
    if (use[0] === 'plough' && y > 11) use = USES[0];               // (ploughing only on the lower, gentler ground)
    const br = 0.86 + R() * 0.24, tint = use[2].map((v) => v * br * (0.97 + R() * 0.06));
    const f = { i, j, poly, cx, cz, y, use: use[0], tint, furrow: R() * Math.PI }; out.fields.push(f); cellUse.set(i + ',' + j, f);
  }
  // ---- the boundaries: every edge with a field on at least one side; stone where the ground is high and stony,
  // hedge lower down; a gap for a gate in some; broken off where the ground is not country
  const edge = (a, b, f1, f2) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.5), ym = heightAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    const kind = ym > 11.5 + 3 * (noise(a[0] * 0.05, a[1] * 0.05, 63) - 0.5) ? 'wall' : 'hedge';
    const gate = R() < 0.45 ? 0.15 + R() * 0.7 : -1, broken = kind === 'wall' && R() < 0.25 ? 0.2 + R() * 0.6 : -1;
    let run = null;
    for (let k = 0; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      const ok = away(x, z, 0.8) && Math.abs(t - gate) * L > 0.8 && !(broken > 0 && Math.abs(t - broken) * L < 1.2);
      if (ok) { if (!run) { run = { kind, pts: [] }; out.walls.push(run); } run.pts.push([x, z]); } else run = null; }
    // (hedgerow trees: an oak or an ash every so often along a hedge)
    if (kind === 'hedge') for (let s = 4 + R() * 10; s < L - 2; s += 12 + R() * 22) { const t = s / L, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; if (away(x, z, 1.5)) out.trees.push([x, z, 0.8 + R() * 0.45]); }
  };
  for (let j = 0; j <= NJ; j++) for (let i = 0; i <= NI; i++) { if (Date.now() - T > 40) { await pause(); T = Date.now(); }
    const here = cellUse.get(i + ',' + j);
    if (i < NI && (here || cellUse.get(i + ',' + (j - 1)))) edge(corner(i, j), corner(i + 1, j));
    if (j < NJ && (here || cellUse.get((i - 1) + ',' + j))) edge(corner(i, j), corner(i, j + 1));
  }
  out.walls = out.walls.filter((w) => w.pts.length > 2);
  // ---- the cloughs: small woods down the hollows of the ridge and the north hills (where the ground lies lower than
  // its surroundings), thickest part-way down, none on the tops; and thorn, birch and gorse on the moor's edge
  const hollow = (x, z, r) => { let s = 0; for (let k = 0; k < 8; k++) s += heightAt(x + Math.cos(k * 0.785) * r, z + Math.sin(k * 0.785) * r); return s / 8 - heightAt(x, z); };
  for (let n = 0; n < 9000 && out.copses.length < 420; n++) { if (Date.now() - T > 40) { await pause(); T = Date.now(); }
    const x = -148 + R() * 120, z = -156 + R() * 290; if (!away(x, z, 2)) continue;
    const y = heightAt(x, z), hl = hollow(x, z, 3.5);
    if (hl < 0.35 + R() * 0.5 || y > moorLevel(x, z) + 2 || y < 3) continue;
    out.copses.push([x, z, 0.75 + R() * 0.5]);
  }
  for (let n = 0; n < 6000 && out.gorse.length < 900; n++) { if (Date.now() - T > 40) { await pause(); T = Date.now(); }
    const x = -148 + R() * 130, z = -156 + R() * 290; if (!away(x, z, 0.6)) continue;
    const y = heightAt(x, z), m = moorLevel(x, z), sl = Math.hypot(heightAt(x + 0.5, z) - heightAt(x - 0.5, z), heightAt(x, z + 0.5) - heightAt(x, z - 0.5));
    // (gorse in clumps on the moor's lower edge and on broken ground: the patch noise decides where)
    if (y < m - 4 && sl < 0.45) continue; if (noise(x * 0.12, z * 0.12, 65) < 0.55) continue;
    out.gorse.push([x, z, 0.5 + R() * 0.7, R() < 0.3 ? 1 : 0]);
  }
  for (let n = 0; n < 2000 && out.trees.length < 200; n++) { if (Date.now() - T > 40) { await pause(); T = Date.now(); }         // (lone thorns on the moor, bent by the wind)
    const x = -148 + R() * 130, z = -156 + R() * 290; if (!away(x, z, 2) || heightAt(x, z) < moorLevel(x, z) - 1 || R() < 0.85) continue; out.trees.push([x, z, 0.55 + R() * 0.25, 'thorn']); }
  // ---- the streams: from springs under the moor's edge, down the steepest way (into the hollows) to the river or to
  // the town's edge, where they go into a culvert; each a dense line [x, z, y, width]
  const slopeDown = (x, z) => { let best = null; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, nx = x + Math.cos(a) * 0.6, nz = z + Math.sin(a) * 0.6, y = heightAt(nx, nz); if (!best || y < best[2]) best = [nx, nz, y]; } return best; };
  for (const [sx, sz] of [[-122, -36], [-126, 22], [-118, 66], [-74, -126], [-104, -116], [-128, -66]]) {
    let x = sx, z = sz, y = heightAt(x, z), pts = [], wid = 0.18;
    for (let k = 0; k < 900; k++) { const nb = slopeDown(x, z); if (nb[2] > y - 0.002) { // a hollow: spread out over the flat to the lower side
        const ny = heightAt(x + 0.6, z); nb[0] = x + 0.6; nb[1] = z; nb[2] = Math.min(ny, y); }
      [x, z, y] = nb; wid = Math.min(0.55, wid + 0.0012);
      if (!away(x, z, 0.4) || y < WATER_Y + 0.05) break;
      pts.push([x, z, y, wid]); }
    if (pts.length > 30) out.streams.push(pts);
  }
  return out;
}

// cut the streams' beds into the plan's height field (a narrow channel, a hand deep), so their water lies in the ground
export function cutStreams(F) {
  const { X0, Z0, ST, NX, NZ } = GRID;
  for (const s of F.streams) for (const [x, z, y, w] of s) { const ci = Math.round((x - X0) / ST), cj = Math.round((z - Z0) / ST);
    for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue;
      const d = Math.hypot(X0 + i * ST - x, Z0 + j * ST - z), k = j * NX + i; if (d < w + 0.6) HG[k] = Math.min(HG[k], y - 0.12 * smooth(w + 0.6, w * 0.4, d) + Math.max(0, d - w) * 0.25); } }
  // (the line's height is read again after the cut)
  for (const s of F.streams) for (const p of s) p[2] = heightAt(p[0], p[1]);
}
