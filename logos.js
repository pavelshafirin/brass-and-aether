// The two factions' crests on the page: LOGO(faction, size) gives SVG markup (the lobby's faction pick in game.js, the
// Field Manual, the menu's Codex and lobby). The art itself is in view3d/parts/crest.js, which the models' flags and
// banners paint from too, so the interface and the flags show one crest. A module: it runs once the page is parsed,
// before anything that draws a crest (the callers check that LOGO is there).
import { crestMarkup } from "./view3d/parts/crest.js";
window.LOGO = crestMarkup;
