// How whole an entity is, 0 (destroyed) .. 1 (unhurt), for everything drawn from damage: scorch, damaged clips and
// variants, smoke and fire. A building site does not start at full health: the simulation gives it a tenth of its
// health when it is placed and nine tenths more as it is built (sim_bundle.js, update_building), so hp / maxhp would
// make every fresh site look ruined and burning. A site is measured instead against the health it would have now had
// nobody hurt it, so an untouched site is whole and one under attack still smokes and burns.
export function intact(e) {
  if (!e || !e.maxhp) return 1;
  const p = e.isBld !== false && e.extra && e.extra.p != null && e.extra.p < 100 ? e.extra.p : null;
  if (p == null) return Math.max(0, Math.min(1, e.hp / e.maxhp));
  // (the snapshot rounds progress to a whole percent and health up; reckoning from 0.6% less keeps an untouched site
  // at 1 whichever way the rounding fell)
  const want = e.maxhp * (0.1 + 0.9 * Math.max(0, p - 0.6) / 100);
  return Math.max(0, Math.min(1, e.hp / want));
}
