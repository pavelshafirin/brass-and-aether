// The town's plan: the streets the terraces line. The plateau is flat; behind it the ground climbs to the west, so the
// streets there run along the hillside (north to south, across the slope) the way a hill town's do, each one levelled
// into the slope as a terrace of its own (land.js grades it before anything is built), with the cross streets
// climbing steeply between them. A street is a centre line with its height; the rows stand on both sides facing it,
// back to back with the next street's rows across a lane of yards (city.js); the ground painter puts cobbles only in
// the carriageway, flags on the pavements, and yards, gardens and allotments between (ground.js).
import { crestX } from './layout.js';

export const CARRIAGE = 1.15;      // half the carriageway (tiles)
export const PAVE = 0.7;           // a pavement's width
export const FRONT = CARRIAGE + PAVE;   // from a street's centre to the house fronts
export const SHELF = 3.9;          // half the levelled shelf a street stands on: street, pavements, the rows, a yard
// the cross streets (z), where the rows break and a steep lane of setts climbs between the levels
export const CROSS = [-42, -12, 22, 50, 77];

const sm = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// the streets: hill streets along the slope west of the hall, and two on the plateau south of the camp
const LINES = [
  { x: -67.5, z0: -62, z1: 90, k: 0.0 }, { x: -79, z0: -62, z1: 90, k: 1.7 }, { x: -90.5, z0: -58, z1: 88, k: 3.1 }, { x: -102, z0: -50, z1: 84, k: 4.6 },
  { x: -40.5, z0: 44, z1: 90, k: 2.2, flat: true }, { x: -52, z0: 44, z1: 90, k: 5.3, flat: true },
];
export const STREETS = [];
// natural: the land's height before anything is graded into it (land.js)
export function planStreets(natural) {
  STREETS.length = 0;
  for (const L of LINES) {
    const pts = [];
    for (let z = L.z0; z <= L.z1; z += 0.5) pts.push({ x: L.x + 1.3 * Math.sin(z * 0.043 + L.k) + 0.5 * Math.sin(z * 0.11 + L.k * 2), z });
    // the street's level: the ground along it, smoothed over a long window so it climbs gently along the hillside
    const raw = pts.map((p) => natural(p.x, p.z));
    pts.forEach((p, i) => { let s = 0, n = 0; for (let k = -16; k <= 16; k++) { const v = raw[Math.max(0, Math.min(raw.length - 1, i + k))]; s += v; n++; } p.y = s / n; });
    for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; pts[i].tx = dx / l; pts[i].tz = dz / l; }
    STREETS.push({ pts, flat: !!L.flat });
  }
  return STREETS;
}
// the point of a street nearest z (its lines run north to south, half a tile apart)
export function streetAt(S, z) { const p = S.pts; return p[Math.max(0, Math.min(p.length - 1, Math.round((z - p[0].z) / 0.5)))]; }
export { crestX, sm };
