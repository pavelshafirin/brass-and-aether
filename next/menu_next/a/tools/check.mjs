// The plan's check (plan.js): every route walked every half tile against every building's footprint and every lamp,
// pole, tree and stone; every lamp, pole and footprint against every carriageway. Prints the count, the worst rows, and
// the camera's travel times between the stops.  node menu_next/a/tools/check.mjs [--all] [--json]
import { makePlan, STOPS, stopCam, travelTime, TRAVEL } from '../plan.js';
const t0 = Date.now(), P = await makePlan(), c = P.check(), all = process.argv.includes('--all');
console.log(`plan made in ${Date.now() - t0} ms: ${c.rows} rows, ${c.blocks} footprints, ${c.lamps} lamps, ${c.poles} poles, ${c.routes} routes (${c.length} tiles, ${c.samples} samples)`);
console.log(`check: ${c.conflicts} conflicts`);
for (const b of c.bad.slice(0, all ? 999 : 12)) console.log('  ' + b.what + ' at ' + b.x.toFixed(1) + ', ' + b.z.toFixed(1));
if (process.argv.includes('--travel')) for (const side of ['concord', 'court']) {
  const pages = Object.keys(STOPS.concord), cam = (k) => stopCam(STOPS[side][k] || STOPS.concord[k]);
  const dist = (a, b) => { const A = cam(a), B = cam(b), d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]); return d(A.p, B.p) + d(A.t, B.t) * 0.5; };
  console.log(side + ' travel, seconds (D: a dissolve):\n' + ['', ...pages].map((p) => p.slice(0, 7).padStart(8)).join(''));
  for (const a of pages) console.log(a.slice(0, 7).padStart(8) + pages.map((b) => { const d = dist(a, b); return (a === b ? '-' : d > TRAVEL.cut ? 'D' : travelTime(d).toFixed(2)).padStart(8); }).join(''));
}
process.exitCode = c.conflicts ? 1 : 0;
// --codex: every Codex lot (plan.js CODEX_LOTS, layout.js ANCHORS) measured: its clear circle against what it needs,
// and for a building on the ground the step of the ground under its footprint (0.3 at most)
if (process.argv.includes('--codex')) { const { CODEX_LOTS } = await import('../plan.js'); let full = 0;
  for (const q of CODEX_LOTS) { const c = P.clearRadius(q.x, q.z, 24, q.bld ? (q.clear - 2) / 4 : 0.5, q), ok = c.r >= q.clear && (!q.bld || c.step <= 0.3 || q.piece);
    if (ok) full++; if (!ok || process.argv.includes('--all')) console.log(`  ${q.kind}: clear ${c.r.toFixed(2)} of ${q.clear}, step ${c.step.toFixed(2)} at ${q.x}, ${q.z}${c.by ? ' (' + c.by + ')' : ''}`); }
  console.log(`codex: ${full} of ${CODEX_LOTS.length} kinds in their own place with the full clear circle`); }
// --moving [secs]: every mover of life.js (plan.js P.movers, by P.moverAt) sampled every half second through `secs`
// (240: the longest cycle is under that) against every footprint, lamp, pole and fire and against every other mover
if (process.argv.includes('--moving')) { const i = process.argv.indexOf('--moving'), secs = +process.argv[i + 1] || 240, m = P.moving(secs), all = process.argv.includes('--all');
  console.log(`moving: ${m.movers} movers over ${m.secs} s every 0.5 s (${m.samples} samples): ${m.intersections} intersections`);
  const seen = new Map(); for (const b of m.bad) { const k = b.what; if (!seen.has(k)) seen.set(k, [0, b]); seen.get(k)[0]++; }
  for (const [k, [n, b]] of [...seen].slice(0, all ? 999 : 15)) console.log(`  ${k}: ${n} samples, first at ${b.t} s, ${b.x}, ${b.z}`);
  if (m.intersections) process.exitCode = 1; }
