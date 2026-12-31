// The town's streets as the older parts read them (furnish.js's kerbs and retaining walls, ground.js's setts, life.js's
// walkers): plan.js lays the network; here each street and the High Street is a dense centre line with its level and
// direction. Each street is levelled into the slope as a shelf (plan.js grades it: carriageway, pavements and the row
// in front of the yards), so where the slope is steep the shelf's edge is held by a retaining wall (furnish.js).
import { crestX } from './layout.js';

export const CARRIAGE = 1.2;       // half a street's carriageway (tiles; the High Street's is 1.5)
export const PAVE = 0.85;          // a pavement's width
export const FRONT = CARRIAGE + PAVE;   // from a street's centre to the house fronts
export const SHELF = FRONT + 2.2;  // half the levelled shelf a street stands on (plan.js grade)
// (the old plan's cross streets: none now, the network has its own junctions)
export const CROSS = [];

const sm = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const STREETS = [];
// the plan's streets and High Street, half a tile apart, each with its level (y), its direction (tx, tz), half its
// carriageway (hw) and its pavements' outer edge (pw)
export function planStreets(P) {
  STREETS.length = 0;
  for (const r of P.roads) { if (r.kind !== 'main' && r.kind !== 'street') continue;
    const pts = r.d.p.map(([x, z], i) => ({ x, z, y: r.ys[i] }));
    for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; pts[i].tx = dx / l; pts[i].tz = dz / l; }
    STREETS.push({ id: r.id, name: r.name, pts, hw: r.hw, pw: r.pw, flat: false });
  }
  return STREETS;
}
// the point of a street nearest (z) along a north-south street, or nearest (x, z) on any street
export function streetAt(S, z, x) {
  let best = S.pts[0], bd = 1e9;
  for (const p of S.pts) { const d = x === undefined ? Math.abs(p.z - z) : Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p; } }
  return best;
}
export { crestX, sm };
