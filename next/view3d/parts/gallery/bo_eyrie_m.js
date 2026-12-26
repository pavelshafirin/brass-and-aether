// Moonlit Eyrie block-out (the conversion of Eyrie A): the same tree soaked through with moonlight: silver bark,
// blue-silver needles, pearl eggs; moth cocoons (Glimmerwing chrysalises) spun on silk under the shelves, glowing
// faintly; moonstone crystals pushed up through the knoll. No floating moon: the light is in the cocoons and crystals.
import { boMeta } from './bo_kit.js';
import { tieredPine } from './bo_eyrie_a.js';
export const meta = boMeta('bo_eyrie_m', 'Moonlit Eyrie, block-out (Eyrie A converted)', 3, 2.6);
export { pose } from './bo_kit.js';
export function build(K) { tieredPine(K, true); }
