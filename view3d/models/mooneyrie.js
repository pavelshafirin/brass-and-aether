// The Moonlit Eyrie (the Skyroot Eyrie's conversion, size 3): the same dead giant on its stack, soaked through with
// moonlight: the wood silvered, the droppings and down pale, pearl eggs; moth cocoons (the Glimmerwings' chrysalises)
// spun on silk under the limbs, glowing faintly from within; moonstone pushed up through the stack's beds, its runes
// dim. No floating orb: the light is in the cocoons. Clips, damage and growth as eyrie.js.
import { eyrieBuild, pose as eyriePose, meta as M0, REFIT_SWAP } from './eyrie.js';
// (refitSwap: drawn from there on in the Skyroot Eyrie's conversion, when the old tree is down in the closed husk)
export const meta = Object.assign({}, M0, { id: 'mooneyrie', name: 'Moonlit Eyrie', refitSwap: REFIT_SWAP });
export function build(K, { lod }) { return eyrieBuild(K, lod, true); }
export const pose = eyriePose;
