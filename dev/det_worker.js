// dev/det.js's runner in a browser: a Web Worker (as the game's simulation is) that loads the game data, the
// simulation and dev/det_run.js, then answers {spec, opt} with DET.run's result.
"use strict";
let loaded = fetch("../data.json").then((r) => r.json()).then((d) => {
  self.GAME_DATA = d;
  importScripts("../sim_bundle.js", "det_run.js");
});
onmessage = (ev) => {
  loaded.then(() => {
    try { postMessage({ ok: true, r: self.DET.run(ev.data.spec, ev.data.opt) }); }
    catch (e) { postMessage({ ok: false, err: String(e && e.stack || e) }); }
  });
};
