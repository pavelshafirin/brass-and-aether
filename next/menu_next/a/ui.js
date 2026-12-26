// The interface: a top bar (the wordmark, where you are, your allegiance, your name, the music), the home page's list
// of places with their pins in the scene, and one panel per page docked beside its place. Panels fade and slide by
// the same clock as the scene (update()), so the tour film catches them exactly.
// The menu is the game's front door and starts no simulation itself: Play and every panel's Begin build a small
// launch descriptor and go to the game page with it (launch(): ../../index.html#launch=<JSON>, read and checked by
// launch.js there, which plays the lobby's messages and comes back here, to the stop it was sent from, #at=<page>).
// Online rooms are on the game page (a live connection cannot cross a page): the Online panel gathers the name and
// whether to host or join. The settings the game also has (name, view, lighting, health bars, cursor lock, volumes,
// music) are kept in the game's own localStorage keys (GAME_KEYS), so the two are one store.
import { PLACES, ORDER, FA, FA_ALL, LEVELS, COLORS, LESSONS, MISSIONS, ROLES, MATCH, KEYS } from './content.js';
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const crest = (f, n) => (typeof LOGO === 'function' ? LOGO(f, n) : '');
const placeName = (p, side) => { const n = PLACES[p].name; return typeof n === 'string' ? n : n[side]; };
const placeLine = (p, side) => { const n = PLACES[p].line; return typeof n === 'string' ? n : n[side]; };
// the game's own localStorage keys for the settings both have (game.js, audio.js, music.js, view3d/boot.js,
// oblique/lighting.js); the rest of the menu's state is its own ('ba_menu_next')
const GAME_KEYS = { vol: { sfx: 'ba_vol', ui: 'ba_vol_ui', music: 'ba_vol_music' } };

export function makeUI(api) {
  const store = (() => { try { return JSON.parse(localStorage.getItem('ba_menu_next') || '{}'); } catch (e) { return {}; } })();
  const S = Object.assign({ side: 'concord', name: 'Commander', music: true, vol: { sfx: 0.6, ui: 0.6, music: 0.5 }, view: '3d', q: 'high', light: 'auto', bars: 'all', lock: true,
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full', map: 'CF', hc: 0,
    seats: [{ ai: true, name: 'Automaton I', faction: 'court', level: 'normal', team: null }], mission: 'CX', diff: 'normal', ally: 'ai', lessons: 0,
    codexTab: 'concord', codexSel: 'walker' }, store);
  // the settings the game shares, read from its keys (they win over the menu's own copy)
  const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  { const n = LS.get('ba_name'), v = LS.get('ba.view'), l = LS.get('ba.light'), b = LS.get('ba.bars'), k = LS.get('ba_lock'), m = LS.get('ba_music');
    if (n && n.trim()) S.name = n.trim().slice(0, 20);
    if (v) S.view = v === '3d' || v === 'topdown' ? v : 'oblique';
    if (['auto', 'full', 'simple', 'off'].includes(l)) S.light = l;
    if (b) S.bars = b === 'hurt' ? 'hurt' : 'all';
    if (k) S.lock = k !== '0';
    if (m) S.music = m !== '0';
    S.vol = Object.assign({}, S.vol);
    for (const [bus, key] of Object.entries(GAME_KEYS.vol)) { const x = parseFloat(LS.get(key)); if (!isNaN(x)) S.vol[bus] = Math.min(1, Math.max(0, x)); } }
  // (the game's keys, written whenever the menu's copy is: the game reads them when it starts)
  const save = () => {
    const own = Object.assign({}, S); for (const k of ['name', 'view', 'light', 'bars', 'lock', 'music', 'vol']) delete own[k];
    try { localStorage.setItem('ba_menu_next', JSON.stringify(own)); } catch (e) { }
    LS.set('ba_name', S.name); LS.set('ba.view', S.view); LS.set('ba.light', S.light); LS.set('ba.bars', S.bars); LS.set('ba_lock', S.lock ? '1' : '0'); LS.set('ba_music', S.music ? '1' : '0');
    for (const [bus, key] of Object.entries(GAME_KEYS.vol)) LS.set(key, String(S.vol[bus]));
    sound();
  };
  // The menu plays the game's title arrangement (music.js, on audio.js's mix, loaded by index.html): the context is
  // made at the first click or key, as the browser's autoplay rules ask (audio.js), and the switch and the volumes
  // are the game's own, so a change here is heard at once and kept for the battle.
  function sound() {
    if (typeof MUSIC !== 'undefined' && MUSIC.enabled !== S.music) MUSIC.setEnabled(S.music);
    if (typeof SFX !== 'undefined') for (const bus of Object.keys(GAME_KEYS.vol)) if (SFX.vol(bus) !== S.vol[bus]) SFX.setVolume(S.vol[bus], bus);
  }
  const D = api.data, MAPS = api.maps;
  let page = 'home';

  const ui = document.getElementById('ui');
  ui.innerHTML = `
  <header class="bar" role="banner">
    <button class="mark" data-go="home" title="Back to the vale (Esc)"><span>Brass</span> <i>&amp;</i> <span>Aether</span></button>
    <nav class="crumbs" aria-label="Where you are"></nav>
    <div class="right">
      <div class="side" role="radiogroup" aria-label="Your allegiance (F)">
        <button role="radio" data-side="concord">${crest('concord', 22)}<span>Concord</span></button>
        <button role="radio" data-side="court">${crest('court', 22)}<span>Court</span></button>
      </div>
      <label class="who" title="Your commander's name: click to change"><span class="lbl">Commander</span><input class="nm" maxlength="20" spellcheck="false" aria-label="Commander name"></label>
      <button class="mus" aria-pressed="true" title="Music on or off (M)"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M7 15.5a2.5 2.5 0 1 1-2.5-2.5H7V3l10-1.5v11a2.5 2.5 0 1 1-2.5-2.5H17" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span>Music</span></button>
    </div>
  </header>
  <section class="home" data-page="home">
    <div class="brand"><div class="eyebrow">A war of the Aether Age</div><h1>Brass <i>&amp;</i> Aether</h1><p>Steam and steel against root and thorn</p></div>
    <button class="play" data-play title="Start a skirmish now (Enter or P)"><span class="pt">Play</span><span class="ps"></span></button>
    <nav class="dest" aria-label="Places">${ORDER.map((p) => `<button data-go="${p}"><span class="k">${PLACES[p].key}</span><span class="t">${PLACES[p].page}</span><span class="p"></span></button>`).join('')}</nav>
    <p class="where"></p>
  </section>
  <div class="pins" aria-hidden="true">${ORDER.map((p) => `<button class="pin ${p === 'settings' ? 'l' : ''}" data-side0="${p === 'settings' ? 'l' : 'r'}" style="--stem:${{ online: 92, settings: 58, tutorial: 20, coop: 30, skirmish: 40, codex: 40 }[p]}px" data-go="${p}" tabindex="-1"><i></i><span><b>${PLACES[p].page}</b><em></em><small></small></span></button>`).join('')}</div>
  ${ORDER.map((p) => `<aside class="panel ${p}" data-page="${p}" aria-label="${PLACES[p].page}"><header class="ph"><button class="back" data-go="home" title="Back (Esc)">← The vale</button><div class="eyebrow">${PLACES[p].page}</div><h2 class="place"></h2><p class="why"></p></header><div class="pb"></div><footer class="pf"></footer></aside>`).join('')}
  <aside class="panel codexcard" data-page="codex" aria-live="polite"><div class="cb"></div></aside>
  <footer class="hints" aria-hidden="true"></footer>
  <div class="modal" hidden></div>`;

  // ---------------------------------------------------------------- top bar, home and pins
  const sideBtns = $$('.side button', ui);
  function setSide(s, quiet) { S.side = s; if (S.codexTab === 'concord' || S.codexTab === 'court') S.codexTab = s; save(); document.body.dataset.side = s; sideBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.side === s))); if (quiet) { sideShown = s; refreshNames(); } if (!quiet) api.setSide(s); }
  // (a side switch is a move like any other: the open panel keeps the old side's words until it has faded out with the
  // camera's leaving (update()), then takes the new side's and fades in as the camera arrives)
  let sideShown = S.side;
  function showSide() { sideShown = S.side; refreshNames(); if (page === 'skirmish' || page === 'coop' || page === 'codex') renderPage(page); }
  sideBtns.forEach((b) => b.onclick = () => setSide(b.dataset.side));
  const mus = $('.mus', ui); const setMus = () => { mus.setAttribute('aria-pressed', String(S.music)); mus.querySelector('span').textContent = S.music ? 'Music' : 'Muted'; };
  mus.onclick = () => { S.music = !S.music; save(); setMus(); };
  function refreshNames() {
    const ni = $('.who .nm', ui); if (document.activeElement !== ni) ni.value = S.name; ni.size = Math.max(6, S.name.length + 1);
    $$('.dest button', ui).forEach((b) => { b.querySelector('.p').textContent = placeName(b.dataset.go, S.side); });
    $$('.pin', ui).forEach((b) => { b.querySelector('em').textContent = placeName(b.dataset.go, S.side); b.querySelector('small').textContent = placeLine(b.dataset.go, S.side); });
    for (const p of ORDER) { const el = $(`.panel.${p}`, ui); $('.place', el).textContent = placeName(p, S.side); $('.why', el).textContent = placeLine(p, S.side); }
    $('.home .where', ui).textContent = PLACES.home.name + ' · ' + PLACES.home.line;
    const m = MAPS.find((q) => q.id === S.map) || MAPS[0], foes = S.seats.filter((q) => q.ai).length;
    $('.play .ps', ui).textContent = `${S.skSide === 'random' ? 'Random side' : FA[S.side]} · ${m.name} · ${foes ? foes + ' automaton' + (foes > 1 ? 's' : '') + ', ' + String(LEVELS[(S.seats.find((q) => q.ai) || {}).level] || 'Normal').toLowerCase() : 'no opponent'}`;
  }
  // the commander's name, changed where it is shown (Enter or leaving the field keeps it; Esc puts it back)
  { const ni = $('.who .nm', ui);
    const keep = () => { const v = ni.value.replace(/\s+/g, ' ').trim().slice(0, 20); if (!v) { refuse(null, 'A commander needs a name: it is how friends and the battle log see you.'); ni.value = S.name; return; } S.name = v; save(); refreshNames(); };
    ni.addEventListener('change', keep); ni.addEventListener('keydown', (e) => { if (e.key === 'Enter') ni.blur(); if (e.key === 'Escape') { ni.value = S.name; } });
    ni.addEventListener('input', () => { ni.size = Math.max(6, ni.value.length + 1); }); }
  // ---- to the game: the launch descriptor (only what the game page needs; it checks every field again there)
  function launch(d) {
    if (leaving) return;
    leaving = true; save();
    d = Object.assign({ v: 1, name: S.name, look: S.side, from: page }, d);
    const url = '../../index.html#launch=' + encodeURIComponent(JSON.stringify(d));
    document.body.classList.add('leaving');
    // the game page's loading screen stands on the view the player has just left: this frame of the vale, without
    // the interface (taken in the frame's own animation callback, after the scene has drawn into it), kept for this
    // tab only; without WebGL the place's still is used there instead
    const cv = document.getElementById('scene');
    if (cv) requestAnimationFrame(() => { try { const w = Math.min(1280, cv.width), h = Math.round(cv.height * w / cv.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, 0, 0, w, h); sessionStorage.setItem('ba_launch_bg', c.toDataURL('image/jpeg', 0.8)); } catch (e) { try { sessionStorage.removeItem('ba_launch_bg'); } catch (e2) { } } });
    else try { sessionStorage.removeItem('ba_launch_bg'); } catch (e) { }
    setTimeout(() => location.assign(url), S.motion === 'reduced' ? 60 : 260);
  }
  let leaving = false;
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; document.body.classList.remove('leaving'); } });
  // a skirmish as the Skirmish page has it (also Home's Play); what the server would refuse is refused here first
  function skirmish(where) {
    const m = MAPS.find((q) => q.id === S.map) || MAPS[0], all = [{ team: S.myTeam == null ? null : S.myTeam }].concat(S.seats);
    const teams = all.map((q) => q.team).filter((t) => t != null);
    if (all.length > m.players) return refuse(where, `${m.name} has ${m.players} starts and there are ${all.length} commanders. Remove one or choose a larger map.`);
    if (all.length > 2 && teams.length === all.length && new Set(teams).size === 1) return refuse(where, 'Every commander is on one team, so there is nobody to fight. Put someone on another team or on none.');
    const many = all.length > 2;
    launch({ mode: 'skirmish', title: m.name, side: S.skSide === 'random' ? 'random' : S.side, map: S.mapCode || m.id, hc: S.hc || 0, team: many ? all[0].team : null,
      ai: S.seats.map((q) => ({ faction: q.faction, level: q.level, team: many ? (q.team == null ? null : q.team) : null })) });
  }
  // the one large action: a skirmish at once, with the last settings (the Skirmish page changes them)
  function play() { skirmish(null); }
  $('.play', ui).onclick = play;
  // A refusal is said where the attempt was made (a line under the control, role alert) and in a toast, and stays
  // until the next change, so nothing is turned down unseen.
  function refuse(el, text) {
    toast(text, 'refuse');
    if (!el) return;
    let r = el.querySelector('.refusal'); if (!r) { r = document.createElement('p'); r.className = 'refusal'; r.setAttribute('role', 'alert'); el.appendChild(r); }
    r.textContent = text;
    r.scrollIntoView({ block: 'nearest' });
  }
  ui.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); } });
  // hovering a place in the list leans the view toward it and lights its pin
  ui.addEventListener('pointerover', (e) => { const g = e.target.closest('.dest [data-go], .pin'); hover(g ? g.dataset.go : null); });
  ui.addEventListener('focusin', (e) => { const g = e.target.closest('.dest [data-go]'); if (g) hover(g.dataset.go); });
  let hov = null;
  function hover(p) { if (p === hov) return; hov = p; $$('.pin', ui).forEach((b) => b.classList.toggle('hot', b.dataset.go === p)); $$('.dest button', ui).forEach((b) => b.classList.toggle('hot', b.dataset.go === p)); if (page === 'home') api.preview(p); }

  // ---------------------------------------------------------------- navigation
  function go(p, o = {}) {
    if (p === page && !o.force) return;
    const was = page; page = p;
    document.body.dataset.page = p;
    if (p !== 'home') renderPage(p);
    hints();
    api.go(p, was);
    if (p !== 'home') setTimeout(() => { const f = $(`.panel.${p} .pb [autofocus], .panel.${p} .pb button, .panel.${p} .pb input`, ui); if (f && !o.noFocus) f.focus({ preventScroll: true }); }, 30);
    else setTimeout(() => { const b = $(`.dest [data-go="${was}"]`, ui) || $('.dest button', ui); b.focus({ preventScroll: true }); }, 30);
  }
  function hints() {
    const H = { home: [['1–6', 'go to a place'], ['↑ ↓', 'choose'], ['Enter', 'go'], ['F', 'change allegiance'], ['M', 'music']],
      skirmish: [['Esc', 'back'], ['F', 'change allegiance'], ['Enter', 'begin battle']], online: [['Esc', 'back'], ['F', 'change allegiance (and place)']],
      coop: [['Esc', 'back'], ['Enter', 'begin mission']], tutorial: [['Esc', 'back'], ['Enter', 'begin']], codex: [['Esc', 'back'], ['↑ ↓', 'next entry'], ['← →', 'tab']], settings: [['Esc', 'back']] }[page];
    $('.hints', ui).innerHTML = H.map(([k, v]) => `<span><kbd>${k}</kbd> ${v}</span>`).join('') + `<span class="q">${api.quality === 'low' ? 'Scene: low detail' : api.quality === 'still' ? 'Still pictures: this browser has no WebGL2' : ''}</span>`;
  }
  addEventListener('keydown', (e) => {
    const typing = !!(e.target.matches && e.target.matches('input, select, textarea'));
    if (e.key === 'Escape') { if (!$('.modal', ui).hidden) { closeModal(); return; } if (typing) { e.target.blur(); return; } if (page !== 'home') go('home'); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (page === 'home' && /^[1-6]$/.test(e.key)) { go(ORDER[+e.key - 1]); return; }
    if (page === 'home' && (e.key === 'p' || e.key === 'P' || (e.key === 'Enter' && !e.target.closest('button')))) { play(); return; }
    if (e.key === 'f' || e.key === 'F') { setSide(S.side === 'concord' ? 'court' : 'concord'); return; }
    if (e.key === 'm' || e.key === 'M') { mus.click(); return; }
    if (page === 'home' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const bs = $$('.dest button', ui), i = bs.indexOf(document.activeElement); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1) + (i < 0 ? 1 : 0)) % bs.length].focus(); e.preventDefault(); }
    if (page === 'codex' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const rs = $$('.panel.codex .entry', ui), i = rs.findIndex((r) => r.classList.contains('on')); const n = rs[Math.max(0, Math.min(rs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { n.click(); n.focus(); } e.preventDefault(); }
    if (page === 'codex' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const ts = ['basics', 'concord', 'court', 'buildings', 'research'], i = ts.indexOf(S.codexTab); S.codexTab = ts[(i + (e.key === 'ArrowRight' ? 1 : 4)) % 5]; renderPage('codex'); e.preventDefault(); }
    if (e.key === 'Enter' && !e.target.closest('button') && page !== 'home') { const p = $(`.panel.${page} .pf .primary`, ui); if (p) p.click(); }
  });

  // ---------------------------------------------------------------- shared bits
  const seg = (name, opts, val, cls = '') => `<div class="seg ${cls}" role="radiogroup" data-seg="${name}">${opts.map(([v, l, extra]) => `<button role="radio" data-v="${v}" aria-checked="${String(v) === String(val)}">${extra || ''}<span>${l}</span></button>`).join('')}</div>`;
  const sel = (name, opts, val, title) => `<select data-sel="${name}" title="${esc(title || '')}" aria-label="${esc(title || name)}">${opts.map(([v, l, dis]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''} ${dis ? 'disabled' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const field = (label, inner, note) => `<div class="field"><div class="lab">${label}</div>${inner}${note ? `<div class="note">${note}</div>` : ''}</div>`;
  const mapKind = (m) => m.teams ? '2 v 2' : m.players === 2 ? '1 v 1' : m.fixed ? m.players + ' players' : 'up to ' + m.players;
  function onSeg(el, name, f) { $$(`[data-seg="${name}"] button`, el).forEach((b) => b.onclick = () => { $$(`[data-seg="${name}"] button`, el).forEach((q) => q.setAttribute('aria-checked', String(q === b))); f(b.dataset.v); }); }
  function onSel(el, name, f) { $$(`[data-sel="${name}"]`, el).forEach((s) => s.onchange = () => f(s.value, s)); }
  function seatsHTML(seats, o = {}) {
    const n = seats.length, m = MAPS.find((q) => q.id === S.map) || MAPS[0], teams = n > 2 && !o.coop;
    return `<div class="seats" role="list">${seats.map((s, i) => `<div class="seat" role="listitem" style="--c:${COLORS[i]}">
      <div class="nm"><i></i><b>${esc(s.name)}</b>${s.you ? '<span class="tag">You</span>' : ''}${s.host ? '<span class="tag">Host</span>' : ''}${s.ai ? '<span class="tag dim">Automaton</span>' : ''}</div>
      <div class="cfg">${s.you ? `<span class="fa">${crest(s.faction, 18)}${FA[s.faction]}</span>` : (s.ai || o.host) && !s.human ? sel('fa' + i, Object.entries(FA), s.faction, 'Faction') : `<span class="fa">${crest(s.faction, 18)}${FA[s.faction]}</span>`}
      ${teams ? sel('tm' + i, [['', 'No team']].concat(Array.from({ length: m.players }, (_, k) => [k, 'Team ' + (k + 1)])), s.team == null ? '' : s.team, 'Allies share vision and win together') : ''}
      ${s.ai ? sel('lv' + i, Object.entries(LEVELS), s.level, 'Automaton skill') : s.you ? sel('hc', Array.from({ length: 11 }, (_, k) => [k * 5, k ? `−${k * 5}% health` : 'No handicap']), S.hc, 'Handicap: your units have this much less health') : '<span class="dim">—</span>'}
      ${s.ai && !o.lock ? `<button class="x" data-kick="${i}" title="Remove ${esc(s.name)}" aria-label="Remove ${esc(s.name)}">✕</button>` : '<span></span>'}</div></div>`).join('')}</div>`;
  }
  // (the list shows the player first: its seat i is the automaton seats[i - 1])
  function wireSeats(el, seats, rerender) {
    seats.forEach((s, j) => { const i = j + 1; onSel(el, 'fa' + i, (v) => { s.faction = v; save(); rerender(); }); onSel(el, 'tm' + i, (v) => { s.team = v === '' ? null : +v; save(); }); onSel(el, 'lv' + i, (v) => { s.level = v; save(); }); });
    onSel(el, 'tm0', (v) => { S.myTeam = v === '' ? null : +v; save(); });
    onSel(el, 'hc', (v) => { S.hc = +v; save(); });
    $$('[data-kick]', el).forEach((b) => b.onclick = () => { seats.splice(+b.dataset.kick - 1, 1); renumber(seats); save(); rerender(); });
  }
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  function renumber(seats) { let k = 0; seats.forEach((s) => { if (s.ai) s.name = 'Automaton ' + ROMAN[k++]; }); }
  function mapCanvas(m, size, o = {}) { const c = document.createElement('canvas'); c.width = c.height = size * (devicePixelRatio || 1); c.style.width = c.style.height = size + 'px'; drawMap(c, m, o); return c; }

  // ---------------------------------------------------------------- pages
  function renderPage(p) {
    const el = $(`.panel.${p}`, ui), pb = $('.pb', el), pf = $('.pf', el);
    if (p === 'skirmish') {
      const m = MAPS.find((q) => q.id === S.map) || MAPS[0], all = [{ you: true, name: S.name, faction: S.skSide === 'random' ? 'random' : S.side, team: S.myTeam == null ? null : S.myTeam }].concat(S.seats);
      pb.innerHTML = field('Your side', seg('side', [['concord', 'Brass Concord', crest('concord', 20)], ['court', 'Verdant Court', crest('court', 20)], ['random', 'Random', crest('random', 20)]], S.skSide || S.side, 'big'))
        + field('Battlefield', `<div class="maps"><div class="mlist" role="listbox" aria-label="Maps">${MAPS.map((q) => `<button role="option" data-map="${q.id}" aria-selected="${q.id === m.id}" ${q.players < all.length ? 'disabled title="Too small for this many commanders"' : ''}><b>${esc(q.name)}</b><span>${mapKind(q)}</span><i class="th ${q.theme}"></i></button>`).join('')}</div>
            <figure class="mpv"><div class="cv" title="Click for a larger map"></div><figcaption>${esc(m.name)} \u00b7 ${mapKind(m)}</figcaption></figure><p class="mdesc">${esc(m.desc)}${m.fixed ? '' : ' A fresh map each game.'}</p></div>`)
        + field('Map code', `<div class="row"><input class="mcode" maxlength="14" placeholder="e.g. CF or WL-48213" value="${esc(S.mapCode || '')}" aria-label="Map code"><button class="usecode">Use</button></div>`, S.mapCode ? `Playing the exact map ${esc(S.mapCode)}.` : 'Every battle ends with its map’s code: enter one here to play that exact map again.')
        + field(`Commanders <span class="dim">${all.length} of ${m.players} starts</span>`, seatsHTML(all) + `<button class="ghost add" ${all.length >= Math.min(6, m.players) ? 'disabled' : ''}>+ Add automaton</button>`)
        + (all.length < 2 ? `<p class="warn">You have no opponent: nothing will attack you and the battle won’t end until you leave. Add an automaton for a real battle.</p>` : '');
      pf.innerHTML = `<button class="primary">Begin battle</button><span class="sub">${esc(m.name)} · ${all.length} commanders</span><button class="ghost recent" title="Watch or save the battles kept in this browser">Recent battles</button>`;
      const cv = $('.mpv .cv', el); cv.appendChild(mapCanvas(m, 150, { seats: all.length })); cv.onclick = () => bigMap(m, all.length);
      onSeg(el, 'side', (v) => { S.skSide = v; save(); if (v !== 'random') setSide(v); });
      $$('[data-map]', el).forEach((b) => b.onclick = () => { S.map = b.dataset.map; save(); renderPage('skirmish'); $(`[data-map="${S.map}"]`, el).focus(); });
      wireSeats(el, S.seats, () => renderPage('skirmish'));
      $('.add', el).onclick = () => { S.seats.push({ ai: true, faction: S.seats.length % 2 ? 'concord' : 'court', level: 'normal', team: null }); renumber(S.seats); save(); renderPage('skirmish'); };
      // what the server would refuse is refused here first, and said under the button
      $('.primary', el).onclick = () => skirmish(pf);
      $('.recent', el).onclick = () => recent();
      { const d = $('.mdesc', el); d.onclick = () => d.classList.add('open'); if (d.scrollHeight <= d.clientHeight + 2) d.classList.add('open'); }
      // a map code (from the end of a battle, or a friend): the map's letters, and for a generated map its number
      const mc = $('.mcode', el), useCode = () => {
        const c = mc.value.toUpperCase().replace(/\s+/g, ''), mm = /^([A-Z]{2})(?:-(\d{1,9}))?$/.exec(c), q = mm && MAPS.find((x) => x.id === mm[1]);
        if (!c) { S.mapCode = ''; save(); return renderPage('skirmish'); }
        if (!mm) return refuse(mc.parentNode.parentNode, `“${c}” is not a map code. A code is a map’s two letters, with a number after a dash for a generated map: CF, or WL-48213.`);
        if (!q) return refuse(mc.parentNode.parentNode, `No map has the letters ${mm[1]}. The maps are ${MAPS.map((x) => x.id).join(', ')}.`);
        if (q.fixed && mm[2]) return refuse(mc.parentNode.parentNode, `${q.name} is drawn by hand and has no numbered versions: its code is just ${q.id}.`);
        S.map = q.id; S.mapCode = mm[2] ? q.id + '-' + mm[2] : ''; save(); renderPage('skirmish'); toast(mm[2] ? `${q.name}, the one generated from ${mm[2]}` : `${q.name}`);
      };
      $('.usecode', el).onclick = useCode; mc.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); useCode(); } };
    }
    if (p === 'online') {
      // the name and the choice; the room (code, seats, map, talk, Begin) opens on the game page, which keeps the line
      pb.innerHTML = field('Commander name', `<input class="name" maxlength="20" value="${esc(S.name)}" spellcheck="false">`, 'How friends will see you.')
        + `<p class="lead">Online play links your browser straight to a friend’s. One of you hosts and sends the other the game code or the invite link.</p>`
        + field('Host a game', `<div class="row"><input class="rname" maxlength="30" placeholder="${esc(S.name)}’s game" value="${esc(S.roomName || '')}"><button class="host">Host</button></div>`, 'You get a code and an invite link to send. Keep the tab open while you host.')
        + field('Join a friend', `<div class="row"><input class="code" maxlength="12" placeholder="Game code, e.g. BA-7K3QX" spellcheck="false"><button class="join">Join</button></div>`, 'Or just open the invite link they sent you.')
        + `<p class="lead dim">Games here are private: nobody can see or join yours without its code, and there is no public list to wait on.</p>`;
      pf.innerHTML = '';
      const name = () => { const v = $('.name', el).value.replace(/\s+/g, ' ').trim().slice(0, 20); if (!v) { refuse($('.name', el).parentNode, 'A commander needs a name: it is how friends see you.'); return null; } S.name = v; save(); refreshNames(); return v; };
      $('.name', el).onchange = () => name();
      $('.host', el).onclick = () => { if (!name()) return; S.roomName = $('.rname', el).value.replace(/\s+/g, ' ').trim().slice(0, 30); save(); launch({ mode: 'host', side: S.side, room: S.roomName }); };
      const join = () => {
        if (!name()) return;
        const c = $('.code', el).value.toUpperCase().replace(/^BA-?/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8);
        if (c.length < 4) return refuse($('.code', el).closest('.field'), 'A game code has at least four letters or figures, as in BA-7K3QX.');
        launch({ mode: 'join', code: c });
      };
      $('.join', el).onclick = join; $('.code', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); join(); } };
    }
    if (p === 'coop') {
      const ms = MISSIONS.find((q) => q.id === S.mission) || MISSIONS[0];
      pb.innerHTML = field('Mission', `<div class="cards">${MISSIONS.map((q) => `<button class="card ${q.id === ms.id ? 'on' : ''}" data-ms="${q.id}" aria-pressed="${q.id === ms.id}"><b>${esc(q.title)}</b><span>against the ${esc(q.enemy)}</span></button>`).join('')}</div>`)
        + `<ol class="brief">${ms.brief.map((b) => `<li>${esc(b)}</li>`).join('')}</ol>`
        + field('Difficulty', seg('diff', Object.entries(ms.levels).map(([k, [n]]) => [k, n]), S.diff), esc(ms.levels[S.diff][1]))
        + field('Your ally', seg('ally', [['ai', 'An automaton'], ['friend', 'A friend, online']], S.ally), S.ally === 'friend' ? 'You host the mission: its room opens with a code and an invite link to send your friend.' : 'An automaton commander holds the other half of the plateau.')
        + field('Your side', seg('cside', [['concord', 'Brass Concord', crest('concord', 18)], ['court', 'Verdant Court', crest('court', 18)]], S.side));
      pf.innerHTML = `<button class="primary">Begin mission</button><span class="sub">${esc(ms.map)} · two commanders</span>`;
      $$('[data-ms]', el).forEach((b) => b.onclick = () => { S.mission = b.dataset.ms; save(); renderPage('coop'); });
      onSeg(el, 'diff', (v) => { S.diff = v; save(); renderPage('coop'); });
      onSeg(el, 'ally', (v) => { S.ally = v; save(); renderPage('coop'); });
      onSeg(el, 'cside', (v) => setSide(v));
      // with an automaton: straight in; with a friend: a co-op room on the game page, its code to send
      $('.primary', el).onclick = () => { api.train(); launch(S.ally === 'friend' ? { mode: 'host', coop: true, mission: ms.id, diff: S.diff, side: S.side } : { mode: 'coop', mission: ms.id, diff: S.diff, side: S.side }); };
    }
    if (p === 'tutorial') {
      // How far the player has come: the game keeps it (tutorial.js, 'ba_tut': the furthest lesson reached, and
      // whether the outpost fell). The lessons before it are ticked, the list picks where to begin, and Begin says
      // what it will do: continue, begin again, or begin at the lesson picked.
      const T = (() => { try { const v = JSON.parse(LS.get('ba_tut') || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
      const n = LESSONS.length, at = Number.isInteger(T.at) ? Math.max(0, Math.min(n - 1, T.at)) : 0, done = T.done === true;
      if (!Number.isInteger(S.lessonPick) || S.lessonPick < 0 || S.lessonPick >= n) S.lessonPick = done ? 0 : at;
      const pick = S.lessonPick;
      const state = done ? `<p class="tprog done"><b>Completed.</b> The outpost fell. Take any lesson again, or begin from the first.</p>`
        : at > 0 ? `<p class="tprog"><b>${at} of ${n} lessons</b> behind you. You stopped at <em>${esc(LESSONS[at][0])}</em>.</p>`
        : '';
      pb.innerHTML = `${at > 0 || done ? '' : '<p class="lead">New to command? A guided first battle on the Training Grounds, as the Brass Concord: twelve short lessons against a Court outpost, at your own pace. You can skip any lesson but the last.</p>'}${state}
        <ol class="lessons" role="listbox" aria-label="Lesson to begin at">${LESSONS.map(([t, d], i) => `<li role="option" tabindex="${i === pick ? 0 : -1}" data-l="${i}" aria-selected="${i === pick}" class="${done || i < at ? 'past' : ''} ${!done && i === at && at > 0 ? 'here' : ''}"><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol>`;
      const what = pick === 0 ? (at > 0 || done ? 'Begin from the first lesson' : 'Begin the tutorial') : !done && pick === at ? `Continue: lesson ${pick + 1}` : `Begin at lesson ${pick + 1}`;
      const sub = pick === 0 ? '' : `<span class="sub">${esc(LESSONS[pick][0])}, with the base the earlier lessons build</span>`;
      pf.innerHTML = `<button class="primary">${what}</button>${sub}<button class="ghost" data-go="codex">Read the basics</button>`;
      const choose = (i) => { S.lessonPick = i; save(); renderPage('tutorial'); const li = $(`.lessons [data-l="${i}"]`, el); if (li) li.focus(); };
      $$('.lessons [data-l]', el).forEach((li) => {
        li.onclick = () => choose(+li.dataset.l);
        li.onkeydown = (e) => {
          const i = +li.dataset.l;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); choose(Math.max(0, Math.min(n - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))); }
        };
      });
      $('.primary', el).onclick = () => launch(pick ? { mode: 'tutorial', side: 'concord', lesson: pick } : { mode: 'tutorial', side: 'concord' });
      // (the lesson picked in view in its list, which scrolls on a short screen)
      { const li = $(`.lessons [data-l="${pick}"]`, el); if (li && pick > 0) requestAnimationFrame(() => li.scrollIntoView({ block: 'nearest' })); }
    }
    if (p === 'codex') renderCodex(el);
    if (p === 'settings') {
      const v = S.vol;
      pb.innerHTML = field('Commander name', `<input class="name" maxlength="20" value="${esc(S.name)}">`)
        + `<h4>Battle</h4>` + field('View', seg('view', [['3d', 'Full 3D'], ['oblique', 'Oblique'], ['topdown', 'Top-down']], S.view), 'Also \\ in battle.')
        + field('Lighting', seg('light', [['auto', 'Auto'], ['full', 'Full'], ['simple', 'Simple'], ['off', 'Off']], S.light), 'Auto steps down by itself if battles run slowly.')
        + field('Health bars', seg('bars', [['all', 'Always'], ['hurt', 'When hurt or selected']], S.bars), 'Hold Alt to see every bar.')
        + `<div class="field two"><label class="tog"><input type="checkbox" class="lock" ${S.lock ? 'checked' : ''}><span>Keep the cursor inside the game</span></label><button class="ghost full">Fullscreen</button></div>`
        + `<h4>Sound</h4>` + [['sfx', 'Effects'], ['ui', 'Voices and alerts'], ['music', 'Music']].map(([k, l]) => `<label class="slide"><span>${l}</span><input type="range" min="0" max="1" step="0.05" value="${v[k]}" data-vol="${k}"><output>${Math.round(v[k] * 100)}</output></label>`).join('')
        + `<label class="tog"><input type="checkbox" class="mon" ${S.music ? 'checked' : ''}><span>Music on</span></label>`
        + `<h4>This menu</h4>` + field('Motion', seg('motion', [['full', 'Camera travels'], ['reduced', 'Cut between places']], S.motion), 'Follows your system’s reduced-motion setting until you choose.')
        + field('Hour in the vale', seg('hour', [['clock', 'Your clock'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], S.hour || 'clock'), 'By your own clock: day from seven to five, dusk until eight, then night.')
        + field('Scene detail', seg('q', [['high', 'High'], ['low', 'Low']], S.q === 'low' || S.q === 'high' ? S.q : api.quality), 'Low drops post-processing, grass and half the trees. Used from the next time the vale is opened.');
      pf.innerHTML = `<button class="ghost reset">Restore defaults</button>`;
      $('.name', el).onchange = (e) => { S.name = e.target.value.trim() || 'Commander'; save(); refreshNames(); };
      onSeg(el, 'view', (x) => { S.view = x; save(); }); onSeg(el, 'light', (x) => { S.light = x; save(); }); onSeg(el, 'bars', (x) => { S.bars = x; save(); });
      onSeg(el, 'motion', (x) => { S.motion = x; save(); api.setMotion(x); });
      onSeg(el, 'hour', (x) => { S.hour = x; save(); try { localStorage.setItem('ba_menu_hour', x); } catch (e) { } if (api.setHour) api.setHour(x); });
      onSeg(el, 'q', (x) => { S.q = x; save(); toast(x === 'low' ? 'Low detail: the vale uses it the next time it is opened.' : 'High detail: the vale uses it the next time it is opened.'); });
      $('.lock', el).onchange = (e) => { S.lock = e.target.checked; save(); }; $('.mon', el).onchange = (e) => { S.music = e.target.checked; save(); setMus(); };
      $('.full', el).onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast('Fullscreen was blocked by the browser.')); };
      $$('[data-vol]', el).forEach((r) => r.oninput = () => { S.vol[r.dataset.vol] = +r.value; r.nextElementSibling.textContent = Math.round(r.value * 100); save(); });
      $('.reset', el).onclick = () => { Object.assign(S, { view: '3d', light: 'auto', bars: 'all', lock: true, vol: { sfx: 0.6, ui: 0.6, music: 0.5 }, music: true }); save(); setMus(); renderPage('settings'); };
    }
  }
  // ---------------------------------------------------------------- the codex
  function renderCodex(el) {
    const pb = $('.pb', el), pf = $('.pf', el), tab = S.codexTab;
    const units = (f) => Object.entries(D.units).filter(([, u]) => u.faction === f);
    const tabs = [['basics', 'Basics'], ['concord', 'Concord'], ['court', 'Court'], ['syndicate', 'Syndicate'], ['buildings', 'Buildings'], ['research', 'Research']];
    let list = '';
    if (tab === 'basics') list = `<div class="basics"><h4>Controls</h4><dl class="keys">${KEYS.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <h4>The two sides</h4><p><b>The Brass Concord</b> burns coal and pumps aether from vents for advanced tech. Drill infantry or forge machines, or blend both.</p>
      <p><b>The Verdant Court</b> drinks Aetherium straight from the vents with its Sprigs and digs coal for tech. It builds only on living Bloom, and Sprigs become the buildings.</p>
      <h4>Damage and armour</h4><p>Each point of armour is ten per cent more effective health. Armour-piercing weapons halve or ignore it; tag bonuses are the anti-armour tools.</p></div>`;
    else if (tab === 'concord' || tab === 'court' || tab === 'syndicate') list = `<div class="entries">${units(tab).map(([k, u]) => `<button class="entry" data-u="${k}"><b>${esc(u.name)}</b><span>${esc(ROLES[k] || '')}</span></button>`).join('')}</div>`;
    else if (tab === 'buildings') list = ['concord', 'court', 'syndicate', 'neutral'].map((f) => `<h4>${FA[f] || { syndicate: 'The Nightrail Syndicate', neutral: 'Old works of the vale' }[f]}</h4><div class="entries">${Object.entries(D.buildings).filter(([, b]) => b.faction === f).map(([k, b]) => `<button class="entry" data-b="${k}"><b>${esc(b.name)}</b><span>${esc((b.desc || '').split('. ')[0])}</span></button>`).join('')}</div>`).join('');
    else list = `<div class="entries">${Object.entries(D.upgrades).slice(0, 60).map(([k, u]) => `<button class="entry" data-r="${k}"><b>${esc(u.name || k)}</b><span>${esc(u.cost ? u.cost.join(' coal · ') + ' aether' : '')}</span></button>`).join('')}</div>`;
    pb.innerHTML = `<nav class="tabs" role="tablist">${tabs.map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${k === 'concord' || k === 'court' ? crest(k, 16) : ''}${n}</button>`).join('')}</nav><div class="clist">${list}</div>`;
    pf.innerHTML = '';
    $$('[data-tab]', el).forEach((b) => b.onclick = () => { S.codexTab = b.dataset.tab; save(); renderPage('codex'); });
    $$('[data-u]', el).forEach((b) => b.onclick = () => { S.codexSel = b.dataset.u; save(); showUnit(b.dataset.u); $$('.entry', el).forEach((q) => q.classList.toggle('on', q === b)); });
    $$('[data-b]', el).forEach((b) => b.onclick = () => { showBld(b.dataset.b); $$('.entry', el).forEach((q) => q.classList.toggle('on', q === b)); });
    $$('[data-r]', el).forEach((b) => b.onclick = () => { showRes(b.dataset.r); $$('.entry', el).forEach((q) => q.classList.toggle('on', q === b)); });
    const card = $('.codexcard', ui);
    if (tab === 'concord' || tab === 'court' || tab === 'syndicate') { const shown = (q) => (!api.hasModel || api.hasModel(q)) && !(D.units[q].tags || []).includes('air'), k = D.units[S.codexSel] && D.units[S.codexSel].faction === tab ? S.codexSel : (units(tab).find(([q]) => shown(q)) || units(tab)[0])[0]; S.codexSel = k; const b = $(`[data-u="${k}"]`, el); if (b) b.classList.add('on'); showUnit(k); }
    else if (tab === 'buildings') { const b = $('[data-b="foundry"]', el); b.classList.add('on'); showBld('foundry'); }
    else { card.classList.add('empty'); $('.cb', card).innerHTML = ''; api.codex(null); }
  }
  function stat(l, v) { return v === undefined || v === null || v === '' ? '' : `<div><dt>${l}</dt><dd>${v}</dd></div>`; }
  function showUnit(k) {
    const u = D.units[k], card = $('.codexcard', ui), mt = MATCH[k], name = (q) => (D.units[q] || D.buildings[q] || { name: q }).name;
    card.classList.remove('empty');
    const info = api.codex(k, u.faction) || {};
    $('.cb', card).innerHTML = `<div class="eyebrow">${crest(u.faction, 16)} ${FA_ALL[u.faction]}</div><h3>${esc(u.name)}</h3><p class="role">${esc(ROLES[k] || '')}</p>
      <dl class="stats">${stat('Cost', `${u.cost[0]} <small>${u.faction === 'court' ? 'coal' : 'coal'}</small> · ${u.cost[1]} <small>aether</small>`)}${stat('Health', u.hp)}${stat('Armour', u.armor || 0)}${stat('Speed', u.speed)}${stat('Range', u.range)}${stat('Damage', u.dmg ? u.dmg + (u.cd ? ` <small>every ${u.cd} s</small>` : '') : '')}${stat('Supply', u.supply)}${stat('Build', u.time ? u.time + ' s' : '')}</dl>
      <p class="desc">${esc(u.desc || '')}</p>
      ${mt ? `<div class="vs"><div><h5>Beats</h5>${mt[0].map((q) => `<span>${esc(name(q))}</span>`).join('')}</div><div><h5>Beaten by</h5>${mt[1].map((q) => `<span>${esc(name(q))}</span>`).join('')}</div></div>` : ''}
      <p class="src">${info.where ? esc(info.where) : ''}${info.unfinished ? ' <span class="tag dim">model in progress</span>' : info.standin ? ' <span class="tag dim">stand-in: no model yet</span>' : ''}</p>`;
  }
  function showBld(k) {
    const b = D.buildings[k], card = $('.codexcard', ui); card.classList.remove('empty');
    const info = api.codex('b:' + k, b.faction) || {};
    $('.cb', card).innerHTML = `<div class="eyebrow">${crest(b.faction, 16)} ${FA_ALL[b.faction]}</div><h3>${esc(b.name)}</h3>
      <dl class="stats">${stat('Cost', `${b.cost[0]} <small>coal</small> · ${b.cost[1]} <small>aether</small>`)}${stat('Health', b.hp)}${stat('Size', b.size ? b.size + ' × ' + b.size : '')}${stat('Build', b.time ? b.time + ' s' : '')}${stat('Supply', b.supply ? '+' + b.supply : '')}</dl>
      <p class="desc">${esc(b.desc || '')}</p><p class="src">${info.where ? esc(info.where) : ''}${info.unfinished ? ' <span class="tag dim">model in progress</span>' : info.standin ? ' <span class="tag dim">stand-in: no model yet</span>' : ''}</p>`;
  }
  function showRes(k) {
    const r = D.upgrades[k], card = $('.codexcard', ui); card.classList.remove('empty'); api.codex(null);
    $('.cb', card).innerHTML = `<div class="eyebrow">${r.faction ? crest(r.faction, 16) + ' ' + FA_ALL[r.faction] : 'Research'}</div><h3>${esc(r.name || k)}</h3><dl class="stats">${stat('Cost', r.cost ? `${r.cost[0]} <small>coal</small> · ${r.cost[1]} <small>aether</small>` : '')}${stat('Time', r.time ? r.time + ' s' : '')}${stat('At', r.at ? esc((D.buildings[r.at] || {}).name || r.at) : '')}</dl><p class="desc">${esc(r.desc || '')}</p>`;
  }

  // ---------------------------------------------------------------- recent battles: the replays the game keeps
  // The game keeps every finished or left battle against automatons or friends as a replay (the last ten, in this
  // browser's IndexedDB "brass-aether", store "replays": game.js RSTORE). Here they are listed to watch (on the game
  // page) or save as a file, and a replay file can be opened: it joins the list, then plays.
  function replayDB() {
    return new Promise((res, rej) => { const rq = indexedDB.open('brass-aether', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('replays', { keyPath: 'id', autoIncrement: true }); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
  }
  async function replayTx(mode, f) { const db = await replayDB(); return new Promise((res, rej) => { const t = db.transaction('replays', mode), st = t.objectStore('replays'); let out; t.oncomplete = () => res(out); t.onerror = () => rej(t.error); f(st, (v) => { out = v; }); }); }
  const mapName = (id) => (MAPS.find((q) => q.id === id) || { name: { TU: 'Training Grounds', CX: 'Nightrail Junction', CS: 'Bellwether Pass' }[id] || id }).name;
  function download(name, obj) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' })); a.download = name;
    document.body.appendChild(a); a.click(); a.parentNode.removeChild(a); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function recent() {
    const md = $('.modal', ui); md.hidden = false;
    md.innerHTML = `<div class="sheet recentsheet" role="dialog" aria-label="Recent battles"><h3>Recent battles</h3><p class="dim">Every battle you finish or leave is kept here, the last ten, in this browser.</p><div class="rlist"><p class="status"><i class="spin"></i>Reading…</p></div>
      <div class="racts"><button class="ghost open">Open a replay file…</button><input type="file" accept=".json,application/json" hidden><button class="ghost close">Close (Esc)</button></div></div>`;
    $('.close', md).onclick = closeModal; md.onclick = (e) => { if (e.target === md) closeModal(); };
    const inp = $('input[type=file]', md), box = $('.rlist', md);
    $('.open', md).onclick = () => inp.click();
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
      if (f.size > 64e6) return refuse(box, 'That file is too large to be a replay.');
      let rp; try { rp = JSON.parse(await f.text()); } catch (e) { return refuse(box, 'That file isn’t a replay: it could not be read as one.'); }
      if (!rp || rp.v !== 1 || !rp.spec || typeof rp.spec !== 'object') return refuse(box, 'That file isn’t a replay of this game.');
      try {
        const names = (Array.isArray(rp.spec.slots) ? rp.spec.slots : []).map((q) => String(q && q.name || '')).join(', ');
        const id = await replayTx('readwrite', (st, out) => { const rq = st.add({ date: Date.now(), map: String(rp.spec.map || ''), names, ticks: +rp.ticks || 0, rp }); rq.onsuccess = () => out(rq.result);
          const kq = st.getAllKeys(); kq.onsuccess = () => { for (const k of kq.result.slice(0, Math.max(0, kq.result.length - 10))) st.delete(k); }; });
        launch({ mode: 'replay', replay: id });
      } catch (e) { refuse(box, 'This browser would not keep the replay, so it cannot be played from here.'); }
    };
    let list;
    try { list = (await replayTx('readonly', (st, out) => { const rq = st.getAll(); rq.onsuccess = () => out(rq.result); })).reverse(); }
    catch (e) { box.innerHTML = '<p class="empty">Replays can’t be kept in this browser.</p>'; return; }
    if (!list.length) { box.innerHTML = '<p class="empty">No battles kept yet.</p>'; return; }
    box.innerHTML = list.map((it) => `<div class="rrow"><div><b>${esc(mapName(it.map))}</b><span>${esc(new Date(it.date).toLocaleString())} · ${Math.max(1, Math.round(it.ticks / 30 / 60))} min</span><small>${esc(it.names)}</small></div>
      <button class="ghost" data-watch="${+it.id}">Watch</button><button class="ghost" data-save="${+it.id}">Save</button></div>`).join('');
    $$('[data-watch]', box).forEach((b) => b.onclick = () => launch({ mode: 'replay', replay: +b.dataset.watch }));
    $$('[data-save]', box).forEach((b) => b.onclick = () => {
      const it = list.find((q) => q.id === +b.dataset.save); if (!it) return;
      download(`brass-aether-replay-${it.map || 'game'}-${new Date(it.date).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`, it.rp);
    });
    const w = $('[data-watch]', box); if (w) w.focus();
  }

  // ---------------------------------------------------------------- the large map and toasts
  function bigMap(m, seats) { const md = $('.modal', ui); md.hidden = false; md.innerHTML = `<div class="sheet"><h3>${esc(m.name)}</h3><p class="dim">${mapKind(m)} · ${esc(m.desc)}</p><div class="cv"></div><p class="legend"><span class="k s"></span>start <span class="k c"></span>coal <span class="k v"></span>aether vent</p><button class="ghost close">Close (Esc)</button></div>`;
    $('.cv', md).appendChild(mapCanvas(m, Math.min(640, innerHeight - 260), { seats })); $('.close', md).onclick = closeModal; md.onclick = (e) => { if (e.target === md) closeModal(); }; $('.close', md).focus(); }
  function closeModal() { const md = $('.modal', ui); md.hidden = true; md.innerHTML = ''; }
  let toastT = 0; function toast(t, kind) { let el = $('.toast', ui); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); ui.appendChild(el); } el.classList.toggle('bad', kind === 'refuse'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

  // ---------------------------------------------------------------- per frame: panels in and out, pins on their places
  const pres = {}; [...$$('[data-page]', ui)].forEach((e) => { pres[e.dataset.page + (e.classList.contains('codexcard') ? '+' : '')] = 0; });
  // The pins are the home page's menu; nothing may overlap anything. Each label may stand above its dot (a few stem
  // heights, on its own side, then the other), hang below it, or sit beside it; it may not touch the title block (the
  // wordmark and Play as one block, with a margin: a label beside the title reads as part of it), the strip of keys,
  // the top bar, any other pin's dot, or a label already placed. The one under the pointer or the keyboard is placed
  // first, then the rest by how few places they have (the town's pins crowd under the title: placed in a fixed order,
  // the first took the room the others needed). A label with no room left shows only its dot.
  const pinStems = { online: 92, settings: 58, tutorial: 20, coop: 30, skirmish: 40, codex: 40 };
  function placePins() {
    const box = (el, m = 6) => { const r = el.getBoundingClientRect(); return r.width ? [r.left - m, r.top - m, r.right + m, r.bottom + m] : null; };
    const title = ['.home .brand', '.home .play'].map((q) => $(q, ui)).filter(Boolean).map((e) => box(e, 14)).filter(Boolean);
    const fixed = ['.home .dest', 'header.bar', '.hints'].map((q) => $(q, ui)).filter(Boolean).map((e) => box(e)).filter(Boolean);
    if (title.length) fixed.push([Math.min(...title.map((t) => t[0])), Math.min(...title.map((t) => t[1])), Math.max(...title.map((t) => t[2])) + 48, Math.max(...title.map((t) => t[3]))]);
    const over = (r, t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1];
    const pins = $$('.pin', ui).filter((b) => b.style.visibility === 'visible' && b._s);
    const dots = pins.map((b) => [b, [b._s.x - 8, b._s.y - 8, b._s.x + 8, b._s.y + 8]]);
    // every place a label could take, kept if it clears the fixed things and the other pins' dots
    for (const b of pins) {
      // (sizes as last measured while shown: a label hidden for want of room measures nothing, and placing it as a
      // point would put it back over whatever hid it, so it would flicker between the two)
      const sp = b.querySelector('span'); if (sp.offsetWidth) { b._w = sp.offsetWidth; b._h = sp.offsetHeight; }
      const w = b._w || 160, h = b._h || 40, { x, y } = b._s, base = pinStems[b.dataset.go] || 40, opts = [];
      for (const how of ['up', 'down', 'side']) for (const left of [b.dataset.side0 === 'l', b.dataset.side0 !== 'l']) for (const stem of how === 'side' ? [0] : how === 'down' ? [24, 48, 80, 120] : [base, base + 36, base + 72, Math.max(12, base - 24), base + 110, base + 150]) {
        const x0 = left ? x + 2 - w : x - 2, r = how === 'side' ? (left ? [x - 14 - w, y - h / 2, x - 14, y + h / 2] : [x + 14, y - h / 2, x + 14 + w, y + h / 2])
          : how === 'down' ? [x0, y + stem + 10, x0 + w, y + stem + 10 + h] : [x0, y - stem - 10 - h, x0 + w, y - stem - 10];
        const st = how === 'side' ? null : how === 'down' ? [x - 1, y + 9, x + 1, y + stem + 10] : [x - 1, y - stem - 10, x + 1, y - 9];
        if (r[0] < 4 || r[2] > innerWidth - 4 || r[1] < 4 || r[3] > innerHeight - 4) continue;
        if (fixed.some((t) => over(r, t) || (st && over(st, t))) || dots.some(([o, d]) => o !== b && (over(r, d) || (st && over(st, d))))) continue;
        opts.push({ how, left, stem, r, st });
      }
      b._opts = opts;
    }
    // A small search for the arrangement that labels the most pins (each pin's places in its order of preference, the
    // most constrained pin first; at most a few thousand steps), redone only when the pins have moved: on the home
    // page the view only breathes, a pixel or two.
    const key = pins.map((b) => b.dataset.go + (b.classList.contains('hot') ? '!' : '') + Math.round(b._s.x / 6) + ',' + Math.round(b._s.y / 6)).join(';') + innerWidth + 'x' + innerHeight;
    let best = placePins.key === key ? placePins.best : null;
    if (!best) {
      const order = pins.slice().sort((a, b) => (b.classList.contains('hot') - a.classList.contains('hot')) || (a._opts.length - b._opts.length));
      let steps = 0, bestN = -1; best = new Map(); const cur = new Map(), placed = [];
      const dfs = (i, n) => {
        if (n + (order.length - i) <= bestN || steps > 4000) return;
        if (i === order.length) { bestN = n; best = new Map(cur); return; }
        const b = order[i];
        for (const q of b._opts) { steps++; if (placed.some((t) => over(q.r, t) || (q.st && over(q.st, t)))) continue;
          cur.set(b, q); placed.push(q.r, q.st || q.r); dfs(i + 1, n + 1); placed.length -= 2; cur.delete(b); if (bestN === order.length) return; }
        if (!b.classList.contains('hot')) dfs(i + 1, n);
      };
      dfs(0, 0); placePins.key = key; placePins.best = best;
    }
    for (const b of pins) { const o = best.get(b);
      if (!o) { b.classList.add('nolabel'); continue; }
      b.classList.toggle('l', o.left); b.classList.toggle('d', o.how === 'down'); b.classList.toggle('s', o.how === 'side'); b.style.setProperty('--stem', o.stem + 'px'); b.classList.remove('nolabel'); }
  }
  // The breadcrumb names the place whose panel is up: it fades out with the old panel, changes while nothing is shown,
  // and fades in with the new one, so one place's name never stands over another's picture.
  let crumbAt = null, crumbP = 0;
  function update(dt, cam, project, ready) {
    if (sideShown !== S.side && !(pres[page] > 0)) showSide();
    for (const el of $$('[data-page]', ui)) {
      const key = el.dataset.page + (el.classList.contains('codexcard') ? '+' : ''), on = el.dataset.page === page && sideShown === S.side && ready(el.dataset.page);
      const p = pres[key] = Math.max(0, Math.min(1, pres[key] + (on ? dt / 0.35 : -dt / 0.18)));
      const e = p * p * (3 - 2 * p), dir = el.classList.contains('home') || el.classList.contains('codex') ? -1 : 1;
      el.style.opacity = e.toFixed(3); el.style.transform = `translateX(${((1 - e) * 28 * dir).toFixed(1)}px)`; el.style.visibility = p > 0.001 ? 'visible' : 'hidden';
      el.inert = !on;
    }
    const want = page === 'home' ? '' : page + '|' + sideShown, crumbs = $('.crumbs', ui);
    if (crumbAt !== want) { crumbP = Math.max(0, crumbP - dt / 0.18); if (crumbP === 0) { crumbAt = want; crumbs.innerHTML = page === 'home' ? '' : `<button data-go="home">${esc(PLACES.home.name)}</button><span>/</span><b>${PLACES[page].page}</b><span class="pl">${esc(placeName(page, sideShown))}</span>`; } }
    else crumbP = page === 'home' ? 0 : pres[page] || 0;
    crumbs.style.opacity = (crumbP * crumbP * (3 - 2 * crumbP)).toFixed(3);
    // pins: only on the home page, placed by the camera, fading at the edges
    const ph = pres.home;
    for (const b of $$('.pin', ui)) {
      const s = project(b.dataset.go);
      if (!s || ph < 0.01) { b.style.opacity = 0; b.style.visibility = 'hidden'; continue; }
      b.style.visibility = 'visible'; b.style.opacity = (ph * s.a).toFixed(3); b.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      b._s = s;
    }
    if (ph > 0.01) placePins();
  }
  // back from a battle (#at=<page>&side=<faction>): the vale wakes on the side just played
  { const m = /&side=(concord|court)$/.exec(location.hash); if (m) S.side = m[1]; }
  setSide(S.side, true); setMus(); refreshNames(); document.body.dataset.page = 'home'; hints();
  // back from the game: to the stop the battle was sent from (#at=<page>), once the scene has its first view
  { const at = /^#at=(\w+)(?:&side=(concord|court))?$/.exec(location.hash); if (at && ORDER.includes(at[1])) setTimeout(() => go(at[1], { noFocus: true }), 0); if (at) history.replaceState(null, '', location.pathname + location.search); }
  // open the Codex on one entry (tools and the film)
  function codexOpen(id) {
    const b = D.buildings[id] && !D.units[id];
    S.codexTab = b ? 'buildings' : D.units[id].faction; if (!b) S.codexSel = id;
    if (page !== 'codex') go('codex'); else renderPage('codex');
    const el = $(`[data-${b ? 'b' : 'u'}="${id}"]`, ui); if (el) el.click();
  }
  return { S, go, update, get page() { return page; }, setSide, toast, codexOpen };
}

// ---------------------------------------------------------------- a map drawn the way the atlas would: hill shading
// by level, water and lava, woods stippled, rock hatched, starts numbered in the seats' colours, coal and vents marked
const THEME = { temperate: ['#5d6b45', '#788656', '#94a06a'], autumn: ['#6b5d3e', '#87744c', '#a28d5c'], snow: ['#8b97a2', '#aab5be', '#cdd5da'], desert: ['#9a8358', '#b39b6a', '#cbb582'], volcanic: ['#4a4442', '#5e5753', '#77706a'] };
export function drawMap(cv, m, o = {}) {
  const g = cv.getContext('2d'), W = cv.width, N = 64, c = W / N, T = THEME[m.theme] || THEME.temperate;
  g.fillStyle = '#1a1c20'; g.fillRect(0, 0, W, W);
  if (!m.cells) {           // the generated map: unknown until scouted
    g.fillStyle = '#2a2e34'; g.fillRect(0, 0, W, W); g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; for (let i = 0; i < W; i += W / 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, W); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
    g.fillStyle = 'rgba(236,230,218,0.75)'; g.font = `italic ${W / 10}px "Noto Serif Display", serif`; g.textAlign = 'center'; g.fillText('Uncharted', W / 2, W / 2); g.font = `${W / 22}px "Fira Sans", sans-serif`; g.fillText('the land is unknown until scouted', W / 2, W / 2 + W / 12); return;
  }
  const at = (x, y) => m.cells[Math.max(0, Math.min(N - 1, y)) * N + Math.max(0, Math.min(N - 1, x))];
  const lev = (ch) => ch >= '0' && ch <= '2' ? +ch : ch === 'f' ? 0 : ch === 'r' ? 2 : ch === 'b' ? 0 : -1;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const ch = at(x, y); let col;
    if (ch === 'w') col = '#2f4f6a'; else if (ch === 'l') col = '#b84a1a'; else if (ch === 'b') col = '#8a7a5a'; else if (ch === 'r') col = '#55504a'; else if (ch === 'f') col = '#33452c'; else col = T[+ch];
    g.fillStyle = col; g.fillRect(x * c, y * c, c + 0.6, c + 0.6);
    // light from the north-west: an edge facing it is lit, the other side shaded
    const l = lev(ch), ln = lev(at(x - 1, y - 1));
    if (l >= 0 && ln >= 0 && l !== ln) { g.fillStyle = l > ln ? 'rgba(255,250,230,0.16)' : 'rgba(0,0,0,0.28)'; g.fillRect(x * c, y * c, c + 0.6, c + 0.6); }
    if (ch === 'f' && (x + y) % 2 === 0) { g.fillStyle = 'rgba(20,35,18,0.7)'; g.beginPath(); g.arc(x * c + c / 2, y * c + c / 2, c * 0.32, 0, 6.3); g.fill(); }
  }
  for (const [k, x, y] of m.res || []) { const px = x * W, py = y * W; if (k) { g.fillStyle = '#7fd4ff'; g.shadowColor = '#7fd4ff'; g.shadowBlur = W / 60; g.beginPath(); g.arc(px, py, W / 110, 0, 6.3); g.fill(); g.shadowBlur = 0; } else { g.fillStyle = '#18181c'; g.beginPath(); g.ellipse(px, py, W / 80, W / 120, 0, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(200,200,215,0.6)'; g.lineWidth = Math.max(1, W / 400); g.stroke(); } }
  (m.starts || []).forEach(([x, y], i) => { const px = x * W, py = y * W, r = W / 34, used = i < (o.seats || 2);
    g.fillStyle = used ? ['#c0392b', '#2e6fd8', '#3f9d4b', '#d9a21b', '#8e4fc2', '#1fa3a0'][i] : 'rgba(30,30,34,0.7)'; g.strokeStyle = '#f3ede0'; g.lineWidth = Math.max(1.5, W / 220);
    g.beginPath(); g.arc(px, py, r, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `600 ${r * 1.2}px "Fira Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), px, py + r * 0.05); });
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, W - 1);
}
