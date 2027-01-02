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
  console.log(`codex: ${full} of ${CODEX_LOTS.length} kinds in their own place with the full clear circle`);
  // (and a building's plot: its footprint, at the Codex's scale, 1.15, clear of every carriageway, pavement, path and
  // rail, of the water and of the scene's own footprints (its set piece apart), the ground under it stepping 0.35 at most
  // (owner's note 191: the Tenement stood in the High Street))
  const { inRect, riverX, riverW, heightAt } = await import('../plan.js'), fs = await import('fs');
  const D = JSON.parse(fs.readFileSync(new URL('../../../data.json', import.meta.url))); let plots = 0, nb = 0;
  for (const q of CODEX_LOTS) { const d = D.buildings[q.kind]; if (!d) continue; nb++;
    // (the lowest and highest ground start from the infinities, not from 9 and -9: the Dragon Roost stands on its crag at
    // 12.3, and starting from 9 its level plot was measured as a step of 3.27)
    const s = d.size * 1.15 / 2, c = Math.cos(q.yaw), sn = Math.sin(q.yaw); let road = 9, lo = Infinity, hi = -Infinity, wet = 9, blk = null;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const u = i / 4 * s, v = j / 4 * s, x = q.x + u * c + v * sn, z = q.z - u * sn + v * c, h = heightAt(x, z);
      road = Math.min(road, P.roadGap(x, z, { pave: true })); wet = Math.min(wet, Math.abs(x - riverX(z)) - riverW(z)); lo = Math.min(lo, h); hi = Math.max(hi, h);
      if (!blk) { const b = P.blocks.find((b) => !(q.piece && b.id === q.piece) && inRect(b, x, z, 0)); if (b) blk = b.name; } }
    const ok = road >= 0 && wet > 0.5 && !blk && (hi - lo <= 0.35 || q.piece);
    if (ok) plots++; if (!ok || process.argv.includes('--all')) console.log(`  ${q.kind} plot: road ${road.toFixed(2)}, water ${wet.toFixed(1)}, step ${(hi - lo).toFixed(2)}${blk ? ', in ' + blk : ''}`); }
  console.log(`codex: ${plots} of ${nb} buildings on a plot of their own (off the roads, rails and water, level enough)`); if (plots < nb) process.exitCode = 1;
  // (a unit on the ground on level ground: under its body the ground steps 0.1 at most, or a foot is sunk or hangs: the
  // Steam Walker's left foot was 0.11 in the drill yard's slope (owner's note 187))
  let lev = 0, nu = 0;
  for (const q of CODEX_LOTS) { const d = D.units[q.kind]; if (!d || q.fly != null) continue; nu++; const s = (d.radius || 0.4) * 1.3 + 0.2; let lo = Infinity, hi = -Infinity;
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const h = heightAt(q.x + i / 4 * s, q.z + j / 4 * s); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo <= 0.1) lev++; if (hi - lo > 0.1 || process.argv.includes('--all')) console.log(`  ${q.kind} ground: step ${(hi - lo).toFixed(2)} under its body`); }
  console.log(`codex: ${lev} of ${nu} units on the ground on level ground`); if (lev < nu) process.exitCode = 1; }
// --moving [secs]: every mover of life.js (plan.js P.movers, by P.moverAt) sampled every half second through `secs`
// (240: the longest cycle is under that) against every footprint, lamp, pole and fire and against every other mover
if (process.argv.includes('--moving')) { const i = process.argv.indexOf('--moving'), secs = +process.argv[i + 1] || 240, m = P.moving(secs), all = process.argv.includes('--all');
  console.log(`moving: ${m.movers} movers over ${m.secs} s every 0.5 s (${m.samples} samples): ${m.intersections} intersections`);
  const seen = new Map(); for (const b of m.bad) { const k = b.what; if (!seen.has(k)) seen.set(k, [0, b]); seen.get(k)[0]++; }
  for (const [k, [n, b]] of [...seen].slice(0, all ? 999 : 15)) console.log(`  ${k}: ${n} samples, first at ${b.t} s, ${b.x}, ${b.z}`);
  if (m.intersections) process.exitCode = 1; }
