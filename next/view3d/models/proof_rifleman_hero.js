// PROOF (n-anat): the close-up ("hero") level of proof_rifleman.js: at LOD 0 the base mesh's head at the sculpt's
// full density (view3d/base/human_m_hero.bin, about 3,900 triangles of head), for portraits and the viewer, where a
// figure fills a large part of the screen. LOD 1 and 2 are the game's. Not a game model.
import * as BASE from '../base.js';
import * as R from './proof_rifleman.js';

R.useHero(await BASE.load('human_m_hero'));
export const meta = Object.assign({}, R.meta, { id: 'proof_rifleman_hero', name: 'Rifleman (close-up level)', class: 'large' });
export function build(K, a) { return R.build(K, Object.assign({}, a, { options: Object.assign({}, a.options, { hero: true }) })); }
export const pose = R.pose;
