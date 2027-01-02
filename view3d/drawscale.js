// How much larger than authored each unit is drawn (buildings are drawn as authored). DESIGN.md "Drawn size".
//
// Models are authored to their simulation radius, so drawn at one scale their sizes followed collision radii: a
// Rifleman was a speck beside its Barracks while an Ironclad (radius 1.1) was three quarters of the Landship's length.
// The radii are balance and stay; the drawing is tuned by class here, chosen from side-by-side pictures of the same
// staged scenes: people and small creatures large and chunky for their footprint (they still stand inside their
// selection rings, which keep to the simulation radius), machines and beasts of middling size a little over theirs,
// the Ironclad inside its own ring (a little over two Riflemen long), capital ships and bosses at the old 1.15, which
// leaves the Landship about twice the Ironclad's length and the Dreadnought the largest thing in the air.

export const CLASS_SCALE = { small: 1.5, medium: 1.1, capital: 1.15 };

// kinds that are not what their class (below) would make them
export const KIND_SCALE = { spider: 1.3, ironclad: 0.9, spitter: 1.3, wolf: 0.9, roc: 1.3, glimmerwing: 1.3, duskowl: 1.6, swarm: 1.7, dragon: 0.85 };
// (the Spitter: a pony's bulk; at 1.1 it read as a big dog. The Wolf: its sculpted body is long; at 1.5 a pack of eight
// was eight horses, at 0.9 eight keep to their rings. The Court's flyers: at 1.1 they were specks beside the Dragon and
// the Dreadnought, and the hornets of the Swarm barely showed. The Dusk Owl, 30 Dec, the owner: "make the owl bigger": at
// 1.6 it spans about 2.6 tiles, the largest of the Court's flyers after the Dragon, a carrier of troops a size above the
// Roc; its radius in the data, 0.7, is unchanged, so its drawing outgrows its ring and its collision. The Elder Dragon,
// 31 Dec: the Stinger Swarm's new small wasps were too faint to find at game zoom at 1.4; at 1.7 each is about 0.16 tile,
// still far under the old hornets' 0.44 (the owner: "way to big ... small silluets or even dots (if it portreys it well)")
// 30 Dec, the owner: "dragon a bit smaller", then "even smaller dragon": 0.85 instead of the capital class's 1.15, 26%
// smaller, judged beside the Landship, a Heartgrove and a line of Archers: still the Court's boss and the biggest flier
// but the Dreadnought, no longer a blanket over the units under it.)

const MEDIUM = new Set(['walker', 'mortar', 'gyro', 'balloon', 'dropship', 'boar', 'spitter', 'duskowl', 'glimmerwing', 'swarm', 'roc', 'thornweaver', 'courier']);
const CAPITAL = new Set(['dreadnought', 'landship', 'behemoth', 'dragon', 'colossus']);

// the class of a kind: named above, else by its data (a boss or a rail car is capital, a heavy or large one medium,
// anything else small)
export function drawClass(kind, d) {
  if (CAPITAL.has(kind)) return 'capital';
  if (MEDIUM.has(kind)) return 'medium';
  const tags = (d && d.tags) || [];
  if (d && (d.boss || tags.includes('rail'))) return 'capital';
  if (d && (tags.includes('heavy') || (d.radius || 0) >= 0.5)) return 'medium';
  return 'small';
}

// the draw scale of a unit kind (data: GAME_DATA.units)
export function drawScale(kind, units) {
  if (KIND_SCALE[kind] != null) return KIND_SCALE[kind];
  return CLASS_SCALE[drawClass(kind, units && units[kind])];
}
