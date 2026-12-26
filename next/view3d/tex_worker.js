// Paints a theme's ground layers off the page's thread (textures.js asks; tex_paint.js paints).
import { paintLayers } from './tex_paint.js';
onmessage = (e) => { const r = paintLayers(e.data.theme, e.data.seed); postMessage(r, [r.alb.buffer, r.nrm.buffer]); };
