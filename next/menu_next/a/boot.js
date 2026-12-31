// The menu's first second: the interface up at once over a still picture of the home view at the hour, then the live
// scene (main.js) built behind it and cross-faded in when its first frame is drawn. Everything the interface needs is
// here or in ui.js and content.js (no three.js, no models), so the column, the lobbies, the Codex's text and the
// settings work, and Begin launches a battle, while the scene is still being built: the scene's hooks (api.go,
// api.codex, ...) are quiet stand-ins until main.js puts its own in their place (window.MENU_BOOT.api).
import { makeUI } from './ui.js';
const qs = new URLSearchParams(location.search);
// (?links: every program's compile and link timed, linkwatch.js, before anything can make one)
if (qs.has('links')) await import('./linkwatch.js');
window.ERR = null;
addEventListener('error', (e) => { window.ERR = String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno; });
addEventListener('unhandledrejection', (e) => { window.ERR = String(e.reason && e.reason.stack || e.reason); });
const T0 = performance.now();
// (window.GAPS: every gap between animation frames over 50 ms, from the page's first moment: what the start-up costs the
// interface, measured from outside by the picture tools)
window.BOOT = []; window.GAPS = []; window.SLOW = []; window.KINDT = [];
{ let lf = performance.now(); const watch = (t) => { if (t - lf > 50) window.GAPS.push([Math.round(lf), Math.round(t - lf)]); lf = t; requestAnimationFrame(watch); }; requestAnimationFrame(watch); }
const mark = (n) => { console.log('boot menu ' + n + ' ' + Math.round(performance.now() - T0) + ' ms'); window.BOOT.push([n, Math.round(performance.now())]); };

// the hour, as stage.js reads it (?time=, else the menu's setting, else the player's clock), for the still to show
const HOURS = ['day', 'dusk', 'night'];
const byClock = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60; return h >= 7 && h < 17 ? 'day' : (h >= 17 && h < 20) || (h >= 5 && h < 7) ? 'dusk' : 'night'; };
const hourNow = () => { const t = qs.get('time'); if (HOURS.includes(t)) return t; let s = null; try { s = localStorage.getItem('ba_menu_hour'); } catch (e) { } return HOURS.includes(s) ? s : byClock(); };

const Q0 = qs.get('q') || (() => { try { return JSON.parse(localStorage.getItem('ba_menu_next') || '{}').q; } catch (e) { return null; } })();
const Q = ['low', 'medium'].includes(Q0) ? Q0 : 'high';
const gl2 = (() => { if (qs.get('nogl')) return false; try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
// The kit's big programs compiled first in a worker (warmworker.js) while the scene is built: on a first visit each one
// held the page still for two to six seconds when main.js compiled it; after the worker the page's own compile of it
// takes a fraction of that. Firefox links every context's programs one after another, so anything of the page's that
// waits on the graphics card meanwhile waits for the worker's link in hand: main.js starts the worker (warm.start)
// as soon as its renderer is made, keeps the textures it paints on the card for later (bake.js deferBakes), and waits
// for warm.done before painting or compiling anything itself.
// (The sources are fetched now, quietly, so the worker finds them in the cache.)
const warm = { n: 0, k: 0, ms: [], w: null, on: gl2 && typeof OffscreenCanvas !== 'undefined' && !qs.has('nowarm'), url: new URL(`baked/programs-${Q}.json`, location.href).href };
warm.done = new Promise((res) => { warm.finish = res; });
if (!warm.on) warm.finish({ off: 1 }); else fetch(warm.url, { priority: 'low' }).catch(() => {});
warm.start = () => {
  if (!warm.on || warm.w) return;
  try {
    const w = warm.w = new Worker('warmworker.js');
    w.onmessage = (e) => { const m = e.data; if (m.n != null) warm.n = m.n; if (m.ms != null) { warm.k++; warm.ms.push(m.ms); } if (m.done) warm.finish(m); };
    w.onerror = () => warm.finish({ err: 1 });
    w.postMessage({ url: warm.url });
  } catch (e) { warm.finish({ err: String(e) }); }
};
warm.close = () => { if (warm.w) warm.w.postMessage({ close: 1 }); warm.w = null; };

// The backdrop while the scene is built: the home view's still at the hour (stills/home-<hour>.webp, made by
// tools/stills.js). Back from a battle the frame the player left stands there instead (index.html put it on the
// loading veil). Without WebGL2 it is the whole picture for good: each page's own still.
const bg = document.createElement('div'); bg.className = 'stillbg boot'; document.body.prepend(bg);
{ const veil = document.querySelector('.loading'), kept = veil && veil.style.backgroundImage;
  bg.style.backgroundImage = kept && kept.startsWith('url("data:') ? kept : `url(stills/home-${hourNow()}.webp), url(stills/home.jpg)`; }
// (Multiplayer and Settings stay on the home view, plan.js STOPS: their still is the home's)
const stillFor = (p, side) => `url(stills/${p === 'online' || p === 'settings' ? 'home' : ['skirmish', 'codex'].includes(p) ? `${p}-${side}` : p}.jpg)`;

const [DATA, MAPS] = await Promise.all([fetch('../../data.json').then((r) => r.json()), fetch('maps.json').then((r) => r.json())]);
mark('data');

// the scene's side of the interface: stand-ins until main.js has its scene (it assigns its own over these)
let ui = null;
const api = {
  data: DATA, maps: MAPS, quality: gl2 ? Q : 'still',
  go(p) { if (!gl2) bg.style.backgroundImage = stillFor(p, ui ? ui.S.side : 'concord'); },
  setSide(s) { if (!gl2 && ui) bg.style.backgroundImage = stillFor(ui.page, s); },
  setMotion() {}, setHour(h) { if (gl2 && HOURS.includes(h)) bg.style.backgroundImage = `url(stills/home-${h}.webp), url(stills/home.jpg)`; },
  codex: () => ({}), codexInfo: () => ({}), train() {}, hasModel: () => true,
  // (the frame of the scene a launch keeps for the game's loading screen: none until the scene draws)
  live: () => false,
};
ui = makeUI(api); window.UI = ui;
document.body.classList.add('uiup');
mark('interface');
// the interface's own frame loop (its panels fading in and out) until the scene's loop takes it over
const boot = { ui, api, DATA, MAPS, Q, T0, bg, hourNow, looping: true, warm };
window.MENU_BOOT = boot;
{ let last = performance.now(); const loop = () => { if (!boot.looping) return; const n = performance.now(); ui.update(Math.min(0.1, (n - last) / 1000)); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

if (!gl2) {
  document.body.classList.add('still'); document.getElementById('scene').remove(); api.go(ui.page);
  window.READY = true; document.body.classList.add('ready');
} else {
  // the scene once the interface has been painted (its modules are fetched meanwhile)
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  import('./main.js').catch((e) => { window.ERR = 'scene: ' + (e && e.stack || e); console.error(e); });
}
