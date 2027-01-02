// The menu's opening: the interface made at once (this module, ui.js and content.js: no three.js, no models), then the
// live scene (main.js) built while a loading screen stands (index.html .loading), and the two shown together when the
// scene is drawn and steady (main.js reveal()). Owner's note 196: no still picture of the scene first with the live one
// swapped in after it; a loading screen whenever the menu cannot be shown live straight away, and none when it can (it
// waits a grace of 0.3 s unseen, style.css). Without WebGL2 the stills are the whole menu, shown as soon as the data is
// here. The scene's hooks (api.go, api.codex, ...) are quiet stand-ins until main.js puts its own in their place
// (window.MENU_BOOT.api); if the scene fails to build, the menu falls back to the stills (stillMenu below).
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

// The loading screen (loading.js, shared with the game page): the bar written through it, never backwards
const LD = window.LOADING;
let barMoved = performance.now();
const setBar = (p, label) => { barMoved = performance.now(); LD.set(p, label); };
// Leaving for a battle (ui.js launch() marks the page leaving, then goes on 0.2 s later): the loading screen fades in over
// the scene, at the battle's first step, and the game page opens with it already up: the same screen goes on
new MutationObserver(() => { const b = document.body.classList;
  if (b.contains('leaving') && !LD.leaving) { LD.leaving = true; LD.cover('Opening the field', ''); }
  else if (!b.contains('leaving')) LD.leaving = false; }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
// The picture without WebGL2 (and if the scene fails): each page's own still, for good. With WebGL2 none: the loading
// screen stands until the live scene is ready (owner's note 196).
let bg = null;
// (Multiplayer and Settings stay on the home view, plan.js STOPS: their still is the home's)
const stillFor = (p, side) => `url(stills/${p === 'online' || p === 'settings' ? 'home' : ['skirmish', 'codex'].includes(p) ? `${p}-${side}` : p}.jpg)`;
const stillBg = () => { if (!bg) { bg = document.createElement('div'); bg.className = 'stillbg'; document.body.prepend(bg); bg.style.backgroundImage = `url(stills/home-${hourNow()}.webp), url(stills/home.jpg)`; } return bg; };
const [DATA, MAPS] = await Promise.all([fetch('../../data.json').then((r) => r.json()), fetch('maps.json').then((r) => r.json())]);
mark('data'); if (gl2) setBar(1, 'Fetching the scene');

// the scene's side of the interface: stand-ins until main.js has its scene (it assigns its own over these)
let ui = null;
const api = {
  data: DATA, maps: MAPS, quality: gl2 ? Q : 'still',
  go(p) { if (bg) bg.style.backgroundImage = stillFor(p, ui ? ui.S.side : 'concord'); },
  setSide(s) { if (bg && ui) bg.style.backgroundImage = stillFor(ui.page, s); },
  setMotion() {}, setHour() {},
  codex: () => ({}), codexInfo: () => ({}), train() {}, hasModel: () => true,
  // (the frame of the scene a launch keeps for the game's loading screen: none until the scene draws)
  live: () => false,
};
ui = makeUI(api); window.UI = ui;
document.body.classList.add('uiup');
mark('interface');
// the interface's own frame loop (its panels fading in and out) until the scene's loop takes it over
const boot = { ui, api, DATA, MAPS, Q, T0, hourNow, looping: true, warm, setBar };
window.MENU_BOOT = boot;
{ let last = performance.now(); const loop = boot.loop = () => { if (!boot.looping) return; const n = performance.now(); ui.update(Math.min(0.1, (n - last) / 1000)); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop); }

// The menu on its stills: without WebGL2 from the start, or when the scene failed to build (its hooks put back to the
// stand-ins, its canvas gone, the loading screen off)
const still = ['go', 'setSide', 'setMotion', 'setHour', 'codex', 'codexInfo', 'train', 'hasModel', 'live'].reduce((o, k) => (o[k] = api[k], o), {});
function stillMenu() {
  stillBg(); Object.assign(api, still, { quality: 'still' });
  if (!boot.looping) { boot.looping = true; requestAnimationFrame(boot.loop); }
  document.body.classList.add('still'); const cv = document.getElementById('scene'); if (cv) cv.remove(); api.go(ui.page);
  boot.unveil(['ready']).then(() => { window.READY = true; });
}
// The loading screen off (loading.js: at once if it never showed, the menu being ready within its grace; else once it has
// stood its least time, in a fade; owner's note 196: nothing flashing up for a moment), with the classes that show what
// stands behind it (live: the scene and the interface; ready: the stills), the interface fading in as the screen fades off
boot.unveil = (cls) => LD.hide().then((up) => new Promise((res) => requestAnimationFrame(() => { document.body.classList.add(...cls); res(up); })));
boot.stillMenu = stillMenu;
if (!gl2) stillMenu();
else {
  // the scene once the interface has been made (its modules are fetched meanwhile)
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  // (and a build that stops without failing: the bar still for 90 s, longer than any step on a slow machine's first
  // visit, is taken for a hang and the menu goes to its stills; main.js then stands down if it ever finishes)
  const dog = setInterval(() => { const b = document.body.classList;
    if (b.contains('live') || b.contains('still')) clearInterval(dog);
    else if (performance.now() - barMoved > 90000) { clearInterval(dog); console.warn('menu: the live scene stopped loading; the menu is shown on its still pictures'); stillMenu(); } }, 5000);
  import('./main.js').catch((e) => {
    window.ERR = 'scene: ' + (e && e.stack || e); console.error(e);
    // (a failure after the scene went live leaves it live; before, the menu is shown on its stills, said in the console)
    if (document.body.classList.contains('live') || document.body.classList.contains('still')) return;
    console.warn('menu: the live scene could not be built; the menu is shown on its still pictures');
    try { stillMenu(); } catch (e2) { console.error(e2); }
  });
}
