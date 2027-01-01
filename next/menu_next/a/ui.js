// The interface: a menu column on the left (the wordmark, the six entries, the commander's name and the music), and
// one panel per entry on the right. Choosing an entry opens its panel at once (a short fade) while the camera travels
// behind it to the entry's place in the scene, which is only the backdrop: nothing waits for the camera. Every panel
// and the column scale with the window (the root font size follows the viewport, style.css), so a big screen gets big
// type and a small one still fits.
// The menu is the game's front door and starts no simulation itself: every panel's Begin builds a small launch
// descriptor and goes to the game page with it (launch(): ../../index.html#launch=<JSON>, read and checked by
// launch.js there, which plays the lobby's messages and comes back here, to the entry it was sent from, #at=<page>).
// Online rooms are on the game page (a live connection cannot cross a page): the Multiplayer panel gathers the name
// and whether to host or join. The settings the game also has (name, view, lighting, health bars, cursor lock,
// volumes, music) are kept in the game's own localStorage keys (GAME_KEYS), so the two are one store.
import { ORDER, FA, FA_ALL, LEVELS, COLORS, LESSONS, MISSIONS, ROLES, MATCH, KEYS } from './content.js';
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const crest = (f, n) => (typeof LOGO === 'function' ? LOGO(f, n) : '');
// the game's own localStorage keys for the settings both have (game.js, audio.js, music.js, view3d/boot.js,
// oblique/lighting.js); the rest of the menu's state is its own ('ba_menu_next')
const GAME_KEYS = { vol: { sfx: 'ba_vol', ui: 'ba_vol_ui', music: 'ba_vol_music' } };
// The view is kept under a key of its own since the 3D view became the default (view3d/boot.js VIEW_KEY): the older
// 'ba.view' was written by every earlier version, often with a 2D view nobody chose, and must not decide it any more.
const VIEW_KEY = 'ba.view.v2';
// Seat colours: a seat's own choice (a palette index) when it has made one, else its seat's colour, else the first
// one free; the server settles them by the same rule (server.js seat_colors), so the lobby shows what the game will.
export function seatColors(chosen) {
  const out = chosen.map(() => null), used = new Set();
  chosen.forEach((c, i) => { if (Number.isInteger(c) && c >= 0 && c < COLORS.length && !used.has(c)) { out[i] = c; used.add(c); } });
  chosen.forEach((c, i) => { if (out[i] != null) return; let k = i < COLORS.length && !used.has(i) ? i : 0; while (used.has(k)) k++; out[i] = k; used.add(k); });
  return out;
}
const COLOR_NAMES = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Teal'];

export function makeUI(api) {
  const store = (() => { try { return JSON.parse(localStorage.getItem('ba_menu_next') || '{}'); } catch (e) { return {}; } })();
  const S = Object.assign({ side: 'concord', name: 'Commander', music: true, vol: { sfx: 0.6, ui: 0.6, music: 0.5 }, view: '3d', q: 'high', light: 'auto', bars: 'enemy', lock: false,
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full', map: 'CF', hc: 0, myColor: null,
    seats: [{ ai: true, name: 'Automaton I', faction: 'court', level: 'normal', team: null, color: null }], mission: 'CX', diff: 'normal', ally: 'ai', allyColor: null, lessons: 0,
    codexTab: 'concord', codexSub: 'units', codexSel: 'walker', codexFold: false }, store);
  if (!['basics', 'concord', 'court'].includes(S.codexTab)) S.codexTab = 'concord';
  if (!['units', 'buildings', 'research'].includes(S.codexSub)) S.codexSub = 'units';
  // the settings the game shares, read from its keys (they win over the menu's own copy)
  const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
  // (the lock option was once saved as on by this menu itself: it is put back to off once, as game.js does; see LOCK there)
  if (LS.get('ba_lock_v2') !== '1') { LS.set('ba_lock', '0'); LS.set('ba_lock_v2', '1'); }
  { const n = LS.get('ba_name'), v = LS.get(VIEW_KEY), l = LS.get('ba.light'), b = LS.get('ba.hpbars'), k = LS.get('ba_lock'), m = LS.get('ba_music');
    if (n && n.trim()) S.name = n.trim().slice(0, 20);
    S.view = v === 'oblique' || v === 'topdown' ? v : '3d';
    if (['auto', 'full', 'simple', 'off'].includes(l)) S.light = l;
    if (b) S.bars = b === 'all' || b === 'sel' ? b : 'enemy';      // (the old default 'hurt' is the new default)
    if (k) S.lock = k === '1';                                     // (off unless chosen, as the game reads it: game.js LOCK)
    if (m) S.music = m !== '0';
    S.vol = Object.assign({}, S.vol);
    for (const [bus, key] of Object.entries(GAME_KEYS.vol)) { const x = parseFloat(LS.get(key)); if (!isNaN(x)) S.vol[bus] = Math.min(1, Math.max(0, x)); } }
  // (the game's keys, written whenever the menu's copy is: the game reads them when it starts)
  const save = () => {
    const own = Object.assign({}, S); for (const k of ['name', 'view', 'light', 'bars', 'lock', 'music', 'vol']) delete own[k];
    try { localStorage.setItem('ba_menu_next', JSON.stringify(own)); } catch (e) { }
    LS.set('ba_name', S.name); LS.set('ba.light', S.light); LS.set('ba.hpbars', S.bars); LS.set('ba_lock', S.lock ? '1' : '0'); LS.set('ba_music', S.music ? '1' : '0');
    for (const [bus, key] of Object.entries(GAME_KEYS.vol)) LS.set(key, String(S.vol[bus]));
    sound();
  };
  // (the view only when it is chosen here: the old key too, which the oblique view reads for its own two)
  const saveView = () => { LS.set(VIEW_KEY, S.view); LS.set('ba.view', S.view); };
  // The menu plays the game's title arrangement (music.js, on audio.js's mix, loaded by index.html): the context is
  // made at the first click or key, as the browser's autoplay rules ask (audio.js), and the switch and the volumes
  // are the game's own, so a change here is heard at once and kept for the battle.
  function sound() {
    if (typeof MUSIC !== 'undefined' && MUSIC.enabled !== S.music) MUSIC.setEnabled(S.music);
    if (typeof SFX !== 'undefined') for (const bus of Object.keys(GAME_KEYS.vol)) if (SFX.vol(bus) !== S.vol[bus]) SFX.setVolume(S.vol[bus], bus);
  }
  const D = api.data, MAPS = api.maps;
  let page = 'home';
  const LABEL = { skirmish: 'Play', online: 'Multiplayer', coop: 'Co-op missions', tutorial: 'Tutorial', codex: 'Codex', settings: 'Settings' };
  const TITLE = { skirmish: 'Skirmish', online: 'Multiplayer', coop: 'Co-op missions', tutorial: 'Tutorial', codex: 'Codex', settings: 'Settings' };
  const SIZE = { skirmish: 'wide', coop: 'wide', online: 'narrow', tutorial: 'narrow', settings: 'narrow', codex: 'list' };

  const ui = document.getElementById('ui');
  // The Codex is laid out as a book's index beside its page: the list of kinds in a column of its own next to the menu
  // column, the kind's card (its numbers) in a panel at the window's right edge, and the kind itself on show in the
  // open part between them. Neither ever stands over the scene: the kind is framed in the part of the window the
  // three leave open (freeRect), so nothing of the interface can come in front of it at any window size or with any
  // length of text (owner's note 50: the card over the subject). The card folds to its name line with one click or
  // the F key (left-hand keys only: owner's note 123), and stays as it was left.
  const CARD = `<section class="codexcard empty" aria-live="polite"><button class="cfold" title="Show or hide the details (F)" aria-label="Show or hide the details"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4.5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button><div class="cb"></div></section>`;
  ui.innerHTML = `
  <nav class="rail" aria-label="Menu">
    <button class="mark" data-go="home" title="Brass &amp; Aether"><span>Brass</span> <i>&amp;</i> <span>Aether</span></button>
    <div class="items">${ORDER.map((p, i) => `<button class="item ${p === 'skirmish' ? 'first' : ''}" data-go="${p}" aria-current="false" title="${LABEL[p]} (${i + 1})"><span>${LABEL[p]}</span></button>`).join('')}</div>
    <div class="railfoot">
      <label class="who"><span class="lbl">Commander</span><input class="nm" maxlength="20" spellcheck="false" aria-label="Commander name"></label>
      <button class="mus" aria-pressed="true" title="Music on or off (V)"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 15.5a2.5 2.5 0 1 1-2.5-2.5H7V3l10-1.5v11a2.5 2.5 0 1 1-2.5-2.5H17" fill="none" stroke="currentColor" stroke-width="1.6"/></svg><span>Music</span></button>
    </div>
  </nav>
  ${ORDER.map((p) => `<aside class="panel ${p} ${SIZE[p]}" data-page="${p}" aria-label="${TITLE[p]}"><header class="ph"><h2>${TITLE[p]}</h2><button class="back" data-go="home" title="Close (Esc)" aria-label="Close">✕</button></header><div class="pb"></div><footer class="pf"></footer></aside>`).join('')}
  <aside class="panel cardp" data-page="codex" aria-label="The kind on show">${CARD}</aside>
  <div class="turnhint" hidden>Drag to turn · double-click to reset</div>
  <div class="turngauge" aria-hidden="true"><i></i><b></b></div>
  <div class="modal" hidden></div>`;

  // ---------------------------------------------------------------- the column: name and music
  // (S.side is the faction last chosen in a lobby: the places behind the panels follow it; the home view does not)
  // (the Codex follows the allegiance: a Court player opening it found the Concord's Steam Walker standing in the Court's
  // dais glade; the other faction is a tab away)
  function setSide(s, quiet) { if (S.side !== s && S.codexTab !== 'basics') S.codexTab = s; S.side = s; save(); document.body.dataset.side = s; if (!quiet) api.setSide(s); }
  const mus = $('.mus', ui); const setMus = () => { mus.setAttribute('aria-pressed', String(S.music)); mus.querySelector('span').textContent = S.music ? 'Music' : 'Muted'; };
  mus.onclick = () => { S.music = !S.music; save(); setMus(); };
  // (the Codex's card folded or open, as the player left it)
  // (the first time the Codex shows a kind, a small hint that it can be turned, until it has been)
  const hint = $('.turnhint', ui), setHint = () => { const fr = freeRect(); hint.style.left = ((fr.x0 + fr.x1) / 2 * 100).toFixed(2) + '%'; hint.hidden = !(page === 'codex' && !S.codexTurned && S.codexTab !== 'basics' && S.codexSub !== 'research'); };
  const turned = () => { if (S.codexTurned) return; S.codexTurned = true; save(); setHint(); };
  // (while the view is turned round a kind, a thin gauge under it of how far it turns: the whole circle along the
  // track, the arc it may turn through lit on it, and where it is now; it fades in while turning and out after)
  const gEl = $('.turngauge', ui), gArc = $('i', gEl), gAt = $('b', gEl); let gOn = false;
  const gauge = (g) => { const on = !!(g && g.active && page === 'codex');
    if (on !== gOn) { gOn = on; gEl.classList.toggle('on', on); if (on) gEl.dataset.idle = ''; }
    // (nothing written while it is out of sight: a style changed every frame costs the page a restyle every frame)
    if (!g || (!on && gEl.dataset.idle)) return; gEl.dataset.idle = on ? '' : '1'; const fr = freeRect(), pc = (a) => (50 + 50 * Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) / Math.PI))).toFixed(2) + '%';
    gEl.style.left = ((fr.x0 + fr.x1) / 2 * 100).toFixed(2) + '%';
    if (g.arc) { gArc.style.left = pc(g.arc[0]); gArc.style.right = (100 - parseFloat(pc(g.arc[1]))).toFixed(2) + '%'; } else { gArc.style.left = '0%'; gArc.style.right = '0%'; }
    gAt.style.left = pc(g.at); };
  const cardEl = $('.codexcard', ui), setFold = () => { cardEl.classList.toggle('shut', !!S.codexFold); $('.cfold', cardEl).setAttribute('aria-expanded', String(!S.codexFold)); };
  $('.cfold', cardEl).onclick = () => { S.codexFold = !S.codexFold; save(); setFold(); }; setFold();
  function refreshNames() { const ni = $('.who .nm', ui); if (document.activeElement !== ni) ni.value = S.name; }
  // the commander's name, changed where it is shown (Enter or leaving the field keeps it; Esc puts it back)
  { const ni = $('.who .nm', ui);
    const keep = () => { const v = ni.value.replace(/\s+/g, ' ').trim().slice(0, 20); if (!v) { refuse(null, 'A commander needs a name: it is how friends and the battle log see you.'); ni.value = S.name; return; } S.name = v; save(); refreshNames(); if (page !== 'home' && page !== 'codex') renderPage(page); };
    ni.addEventListener('change', keep); ni.addEventListener('keydown', (e) => { if (e.key === 'Enter') ni.blur(); if (e.key === 'Escape') { ni.value = S.name; } }); }
  // ---- to the game: the launch descriptor (only what the game page needs; it checks every field again there)
  function launch(d) {
    if (leaving) return;
    leaving = true; save();
    d = Object.assign({ v: 1, name: S.name, look: S.side, from: page }, d);
    const url = '../../index.html#launch=' + encodeURIComponent(JSON.stringify(d));
    document.body.classList.add('leaving');
    // the game page's loading screen stands on the view the player has just left: this frame of the scene, without
    // the interface (taken in the frame's own animation callback, after the scene has drawn into it), kept for this
    // tab only; without WebGL, or before the scene has drawn, the place's still is used there instead
    const cv = document.getElementById('scene');
    if (cv && (!api.live || api.live())) requestAnimationFrame(() => { try { const w = Math.min(1280, cv.width), h = Math.round(cv.height * w / cv.width), c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(cv, 0, 0, w, h); sessionStorage.setItem('ba_launch_bg', c.toDataURL('image/jpeg', 0.8)); } catch (e) { try { sessionStorage.removeItem('ba_launch_bg'); } catch (e2) { } } });
    else try { sessionStorage.removeItem('ba_launch_bg'); } catch (e) { }
    setTimeout(() => location.assign(url), S.motion === 'reduced' ? 60 : 200);
  }
  let leaving = false;
  addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; document.body.classList.remove('leaving'); } });
  // a skirmish as the lobby has it; what the server would refuse is refused here first
  function skirmish(where) {
    const m = MAPS.find((q) => q.id === S.map) || MAPS[0], all = [{ team: S.myTeam == null ? null : S.myTeam }].concat(S.seats);
    const teams = all.map((q) => q.team).filter((t) => t != null);
    if (all.length > m.players) return refuse(where, `${m.name} has ${m.players} starts and there are ${all.length} commanders. Remove one or choose a larger map.`);
    if (all.length > 2 && teams.length === all.length && new Set(teams).size === 1) return refuse(where, 'Every commander is on one team, so there is nobody to fight. Put someone on another team or on none.');
    const many = all.length > 2;
    launch({ mode: 'skirmish', title: m.name, side: S.skSide === 'random' ? 'random' : S.side, map: m.fixed ? m.id : (S.mapCode || m.id), hc: S.hc || 0, team: many ? all[0].team : null,
      color: S.myColor == null ? null : S.myColor,
      ai: S.seats.map((q) => ({ faction: q.faction, level: q.level, team: many ? (q.team == null ? null : q.team) : null, color: q.color == null ? null : q.color })) });
  }
  // A refusal is said where the attempt was made (a line under the control, role alert) and in a toast, and stays
  // until the next change, so nothing is turned down unseen.
  function refuse(el, text) {
    toast(text, 'refuse');
    if (!el) return;
    let r = el.querySelector('.refusal'); if (!r) { r = document.createElement('p'); r.className = 'refusal'; r.setAttribute('role', 'alert'); el.appendChild(r); }
    r.textContent = text;
    r.scrollIntoView({ block: 'nearest' });
  }
  ui.addEventListener('click', (e) => { const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go === page && g.closest('.rail') && page !== 'home' ? 'home' : g.dataset.go); } });

  // ---------------------------------------------------------------- navigation
  // The panel is drawn and shown in the same frame as the click; the camera's journey runs behind it (main.js).
  function go(p, o = {}) {
    if (p === page && !o.force) return;
    const was = page; page = p;
    document.body.dataset.page = p; if (p !== 'codex') hint.hidden = true;
    $$('.rail .item', ui).forEach((b) => b.setAttribute('aria-current', String(b.dataset.go === p)));
    if (p !== 'home') renderPage(p);
    api.go(p, was);
    if (p !== 'home') setTimeout(() => { const f = $(`.panel.${p} .pb [autofocus], .panel.${p} .pb button, .panel.${p} .pb input`, ui); if (f && !o.noFocus) f.focus({ preventScroll: true }); }, 30);
    else setTimeout(() => { const b = $(`.rail [data-go="${was}"]`, ui) || $('.rail .item', ui); if (!o.noFocus) b.focus({ preventScroll: true }); }, 30);
  }
  addEventListener('keydown', (e) => {
    const typing = !!(e.target.matches && e.target.matches('input, select, textarea'));
    if (e.key === 'Escape') { if (!$('.modal', ui).hidden) { closeModal(); return; } if (typing) { e.target.blur(); return; } if (page !== 'home') go('home'); return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-6]$/.test(e.key) && !e.target.closest('.seat')) { go(ORDER[+e.key - 1]); return; }
    if (e.key === 'v' || e.key === 'V') { mus.click(); return; }
    if (page === 'codex' && (e.key === 'f' || e.key === 'F')) { $('.cfold', cardEl).click(); return; }
    if (page === 'home' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const bs = $$('.rail .item', ui), i = bs.indexOf(document.activeElement); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1) + (i < 0 ? 1 : 0)) % bs.length].focus(); e.preventDefault(); }
    if (page === 'codex' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const rs = $$('.panel.codex .entry', ui), i = rs.findIndex((r) => r.classList.contains('on')); const n = rs[Math.max(0, Math.min(rs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) { n.click(); n.focus(); } e.preventDefault(); }
    if (page === 'codex' && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && S.codexTab !== 'basics') { const ts = ['units', 'buildings', 'research'], i = ts.indexOf(S.codexSub); S.codexSub = ts[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3]; save(); renderPage('codex'); e.preventDefault(); }
    if (e.key === 'Enter' && !e.target.closest('button') && page !== 'home') { const p = $(`.panel.${page} .pf .primary`, ui); if (p) p.click(); }
  });

  // ---------------------------------------------------------------- shared bits
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const seg = (name, opts, val, cls = '') => `<div class="seg ${cls}" role="radiogroup" data-seg="${name}">${opts.map(([v, l, extra]) => `<button role="radio" data-v="${v}" aria-checked="${String(v) === String(val)}">${extra || ''}<span>${l}</span></button>`).join('')}</div>`;
  const sel = (name, opts, val, title) => `<select data-sel="${name}" title="${esc(title || '')}" aria-label="${esc(title || name)}">${opts.map(([v, l, dis]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''} ${dis ? 'disabled' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const field = (label, inner, note) => `<div class="field"><div class="lab">${label}</div>${inner}${note ? `<div class="note">${note}</div>` : ''}</div>`;
  const mapKind = (m) => m.teams ? '2 v 2' : m.players === 2 ? '1 v 1' : m.fixed ? m.players + ' players' : 'up to ' + m.players + ' players';
  function onSeg(el, name, f) { $$(`[data-seg="${name}"] button`, el).forEach((b) => b.onclick = () => { $$(`[data-seg="${name}"] button`, el).forEach((q) => q.setAttribute('aria-checked', String(q === b))); f(b.dataset.v); }); }
  function onSel(el, name, f) { $$(`[data-sel="${name}"]`, el).forEach((s) => s.onchange = () => f(s.value, s)); }
  // a seat's colours: its own ringed, those another seat has chosen dimmed (a colour another seat only holds by its
  // place is free to take: that seat moves to the next free one)
  function swatches(i, eff, chosen) {
    return `<div class="sw" role="radiogroup" aria-label="Colour">${COLORS.map((c, k) => { const taken = chosen.some((q, j) => j !== i && q === k);
      return `<button role="radio" data-sw="${i}:${k}" style="--s:${c}" aria-checked="${eff[i] === k}" aria-label="${COLOR_NAMES[k]}" title="${COLOR_NAMES[k]}${taken ? ' (taken)' : ''}" ${taken ? 'disabled' : ''}></button>`; }).join('')}</div>`;
  }
  // The commanders: one row each, everything about a seat in its row (colour, faction, team, skill or handicap).
  // seats[0] is the player; o.coop: two seats, no teams.
  function seatsHTML(seats, o = {}) {
    const n = seats.length, m = MAPS.find((q) => q.id === S.map) || MAPS[0], teams = n > 2 && !o.coop;
    const chosen = seats.map((s) => (s.color == null ? null : s.color)), eff = seatColors(chosen);
    return `<div class="seats" role="list">${seats.map((s, i) => `<div class="seat" role="listitem" style="--c:${COLORS[eff[i]]}">
      <div class="nm"><i></i><b>${esc(s.name)}</b>${s.you ? '<span class="tag">You</span>' : ''}${s.ai ? '<span class="tag dim">Automaton</span>' : ''}${swatches(i, eff, chosen)}
      ${s.ai && !o.lock ? `<button class="x" data-kick="${i}" title="Remove ${esc(s.name)}" aria-label="Remove ${esc(s.name)}">✕</button>` : ''}</div>
      <div class="cfg">${s.you ? `<span class="fa">${crest(s.faction, 20)}${FA[s.faction]}</span>` : sel('fa' + i, Object.entries(FA), s.faction, 'Faction')}
      ${s.ai ? sel('lv' + i, Object.entries(LEVELS), s.level, 'Automaton skill') : s.you && !o.coop ? sel('hc', Array.from({ length: 11 }, (_, k) => [k * 5, k ? `−${k * 5}% health` : 'No handicap']), S.hc, 'Handicap: your units have this much less health') : '<span></span>'}
      ${teams ? sel('tm' + i, [['', 'No team']].concat(Array.from({ length: m.players }, (_, k) => [k, 'Team ' + (k + 1)])), s.team == null ? '' : s.team, 'Allies share vision and win together') : ''}</div></div>`).join('')}</div>`;
  }
  // (the list shows the player first: its seat i is the automaton seats[i - 1]); setColor(i, k) for any seat
  function wireSeats(el, seats, rerender, setColor) {
    seats.forEach((s, j) => { const i = j + 1; onSel(el, 'fa' + i, (v) => { s.faction = v; save(); rerender(); }); onSel(el, 'tm' + i, (v) => { s.team = v === '' ? null : +v; save(); }); onSel(el, 'lv' + i, (v) => { s.level = v; save(); }); });
    onSel(el, 'tm0', (v) => { S.myTeam = v === '' ? null : +v; save(); });
    onSel(el, 'hc', (v) => { S.hc = +v; save(); });
    $$('[data-kick]', el).forEach((b) => b.onclick = () => { seats.splice(+b.dataset.kick - 1, 1); renumber(seats); save(); rerender(); });
    $$('[data-sw]', el).forEach((b) => b.onclick = () => { const [i, k] = b.dataset.sw.split(':').map(Number); setColor(i, k); save(); rerender(); const n = $(`[data-sw="${i}:${k}"]`, el); if (n) n.focus(); });
  }
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  function renumber(seats) { let k = 0; seats.forEach((s) => { if (s.ai) s.name = 'Automaton ' + ROMAN[k++]; }); }
  function mapCanvas(m, size, o = {}) { const c = document.createElement('canvas'); c.width = c.height = Math.round(size * (devicePixelRatio || 1)); c.style.width = c.style.height = size + 'px'; drawMap(c, m, o); return c; }
  // the lobby's footer: the secondary actions on the left, the one primary action large on the right
  const foot = (primary, extra = '') => `${extra}<button class="primary">${primary}</button>`;

  // ---------------------------------------------------------------- pages
  function renderPage(p) {
    const el = $(`.panel.${p}`, ui), pb = $('.pb', el), pf = $('.pf', el), keep = pb.scrollTop;
    if (p === 'skirmish') {
      const m = MAPS.find((q) => q.id === S.map) || MAPS[0], all = [{ you: true, name: S.name, faction: S.skSide === 'random' ? 'random' : S.side, team: S.myTeam == null ? null : S.myTeam, color: S.myColor }].concat(S.seats);
      const eff = seatColors(all.map((s) => (s.color == null ? null : s.color)));
      pb.innerHTML = `<div class="lobby"><div class="lcol">`
        + field('Your faction', seg('side', [['concord', 'Brass Concord', crest('concord', 28)], ['court', 'Verdant Court', crest('court', 28)], ['random', 'Random', crest('random', 28)]], S.skSide || S.side, 'big'))
        + field(`Commanders <span class="dim">${all.length} of ${m.players} starts</span>`, seatsHTML(all) + `<button class="ghost add" ${all.length >= Math.min(6, m.players) ? 'disabled' : ''}>+ Add automaton</button>`)
        + (all.length < 2 ? `<p class="warn">No opponent: nothing will attack you and the battle won’t end until you leave.</p>` : '')
        + field('Map', `<div class="mgrid" role="listbox" aria-label="Maps">${MAPS.map((q) => `<button role="option" data-map="${q.id}" aria-selected="${q.id === m.id}" ${q.players < all.length ? 'disabled title="Too small for this many commanders"' : `title="${esc(q.name)}"`}><span class="th"></span><b>${esc(q.name)}</b><small>${mapKind(q)}</small></button>`).join('')}</div>`)
        + `</div><div class="rcol"><figure class="mapbig"><div class="cv" title="Click for a larger map"></div><figcaption><b>${esc(m.name)}</b><span>${mapKind(m)} · ${m.players} starts${m.size ? ` · ${m.size} × ${m.size} tiles` : ''}</span></figcaption></figure>`
        + `<p class="mdesc">${esc(m.desc)}</p>`
        // (a map code only means something for a generated map: its number picks one layout, to play again or share)
        + (m.fixed ? '' : field('Map number', `<div class="row"><input class="mcode" maxlength="9" inputmode="numeric" placeholder="Random" value="${esc((S.mapCode || '').split('-')[1] || '')}" aria-label="Map number"><button class="usecode">Use</button></div>`, S.mapCode ? `Playing ${esc(S.mapCode)}.` : 'A new map each battle, unless you enter its number.'))
        + `</div></div>`;
      pf.innerHTML = foot('Begin battle', `<button class="ghost recent" title="Watch or save the battles kept in this browser">Recent battles</button>`);
      { const cv = $('.mapbig .cv', el), size = Math.max(160, Math.floor(cv.clientWidth || rem() * 20)); cv.appendChild(mapCanvas(m, size, { seats: all.length, colors: eff.map((k) => COLORS[k]) })); cv.onclick = () => bigMap(m, all.length, eff); }
      { const t = Math.round(rem() * 3.4); $$('.mgrid [data-map]', el).forEach((b) => { const q = MAPS.find((x) => x.id === b.dataset.map); b.querySelector('.th').appendChild(mapCanvas(q, t, { seats: 0, small: true })); }); }
      onSeg(el, 'side', (v) => { S.skSide = v; save(); if (v !== 'random') setSide(v); renderPage('skirmish'); });
      $$('[data-map]', el).forEach((b) => b.onclick = () => { if (S.map !== b.dataset.map) S.mapCode = ''; S.map = b.dataset.map; save(); renderPage('skirmish'); const n = $(`[data-map="${S.map}"]`, el); if (n) n.focus({ preventScroll: true }); });
      wireSeats(el, S.seats, () => renderPage('skirmish'), (i, k) => { const chosen = all.map((s) => s.color); if (chosen.some((q, j) => j !== i && q === k)) return; if (i === 0) S.myColor = k; else S.seats[i - 1].color = k; });
      $('.add', el).onclick = () => { S.seats.push({ ai: true, faction: S.seats.length % 2 ? 'concord' : 'court', level: 'normal', team: null, color: null }); renumber(S.seats); save(); renderPage('skirmish'); };
      // what the server would refuse is refused here first, and said above the button
      $('.primary', el).onclick = () => skirmish(pf);
      $('.recent', el).onclick = () => recent();
      const mc = $('.mcode', el);
      if (mc) {
        const useCode = () => {
          const c = mc.value.replace(/\D+/g, '');
          if (!c) { S.mapCode = ''; save(); return renderPage('skirmish'); }
          S.mapCode = m.id + '-' + c.slice(0, 9); save(); renderPage('skirmish'); toast(`${m.name}, number ${c}`);
        };
        $('.usecode', el).onclick = useCode; mc.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); useCode(); } };
      }
    }
    if (p === 'online') {
      // the name and the choice; the room (code, seats, map, talk, Begin) opens on the game page, which keeps the line
      pb.innerHTML = field('Commander name', `<input class="name" maxlength="20" value="${esc(S.name)}" spellcheck="false">`)
        + field('Host a game', `<div class="row"><input class="rname" maxlength="30" placeholder="${esc(S.name)}’s game" value="${esc(S.roomName || '')}" aria-label="Game name"><button class="host primary">Host</button></div>`)
        + field('Join a friend', `<div class="row"><input class="code" maxlength="12" placeholder="Game code, e.g. BA-7K3QX" spellcheck="false" aria-label="Game code"><button class="join primary">Join</button></div>`);
      pf.innerHTML = '';
      const name = () => { const v = $('.name', el).value.replace(/\s+/g, ' ').trim().slice(0, 20); if (!v) { refuse($('.name', el).parentNode, 'A commander needs a name: it is how friends see you.'); return null; } S.name = v; save(); refreshNames(); return v; };
      $('.name', el).onchange = () => name();
      $('.host', el).onclick = () => { if (!name()) return; S.roomName = $('.rname', el).value.replace(/\s+/g, ' ').trim().slice(0, 30); save(); launch({ mode: 'host', side: S.side, room: S.roomName, color: S.myColor == null ? null : S.myColor }); };
      const join = () => {
        if (!name()) return;
        const c = $('.code', el).value.toUpperCase().replace(/^BA-?/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8);
        if (c.length < 4) return refuse($('.code', el).closest('.field'), 'A game code has at least four letters or figures, as in BA-7K3QX.');
        launch({ mode: 'join', code: c, color: S.myColor == null ? null : S.myColor });
      };
      $('.join', el).onclick = join; $('.code', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); join(); } };
      $('.rname', el).onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); $('.host', el).click(); } };
    }
    if (p === 'coop') {
      const ms = MISSIONS.find((q) => q.id === S.mission) || MISSIONS[0];
      const ally = S.ally === 'friend' ? { name: 'A friend', faction: S.side === 'court' ? 'concord' : 'court', friend: true, color: null } : { ai: true, name: 'Automaton', faction: S.side === 'court' ? 'concord' : 'court', level: 'normal', color: S.allyColor };
      const two = [{ you: true, name: S.name, faction: S.side, color: S.myColor }, ally];
      pb.innerHTML = `<div class="lobby"><div class="lcol">`
        + field('Mission', `<div class="cards">${MISSIONS.map((q) => `<button class="card ${q.id === ms.id ? 'on' : ''}" data-ms="${q.id}" aria-pressed="${q.id === ms.id}"><b>${esc(q.title)}</b></button>`).join('')}</div>`)
        + field('Your faction', seg('cside', [['concord', 'Brass Concord', crest('concord', 28)], ['court', 'Verdant Court', crest('court', 28)]], S.side, 'big'))
        + field('Difficulty', seg('diff', Object.entries(ms.levels).map(([k, [n]]) => [k, n]), S.diff))
        + field('Your ally', seg('ally', [['ai', 'An automaton'], ['friend', 'A friend, online']], S.ally))
        + field('Commanders', seatsHTML(two.map((s) => (s.friend ? Object.assign({}, s, { ai: false }) : s)), { coop: true, lock: true }))
        + `</div><div class="rcol brief"><h3>${esc(ms.title)}</h3><p class="foe">Against the ${esc(ms.enemy)} · ${esc(ms.map)}</p><ol class="brief">${ms.brief.map((b) => `<li>${esc(b)}</li>`).join('')}</ol>`
        + `<p class="diffline"><b>${esc(ms.levels[S.diff] ? ms.levels[S.diff][0] : '')}:</b> ${esc(ms.levels[S.diff] ? ms.levels[S.diff][1] : '')}</p></div></div>`;
      pf.innerHTML = foot(S.ally === 'friend' ? 'Open the mission room' : 'Begin mission');
      $$('[data-ms]', el).forEach((b) => b.onclick = () => { S.mission = b.dataset.ms; save(); renderPage('coop'); });
      onSeg(el, 'diff', (v) => { S.diff = v; save(); renderPage('coop'); });
      onSeg(el, 'ally', (v) => { S.ally = v; save(); renderPage('coop'); });
      onSeg(el, 'cside', (v) => { setSide(v); renderPage('coop'); });
      // (only the ally automaton's faction is a select here: it follows the player's as the opposite one)
      $$('[data-sel="fa1"]', el).forEach((s) => { s.disabled = true; });
      if (ally.friend) $$('[data-sw^="1:"]', el).forEach((b) => { b.disabled = true; b.title = 'Your friend picks their own colour in the room'; });
      $$('[data-sel="lv1"]', el).forEach((s) => { s.disabled = true; s.title = 'The mission’s automaton ally plays at the mission’s difficulty'; });
      wireSeats(el, [], () => renderPage('coop'), (i, k) => { const ch = two.map((s) => s.color); if (ch.some((q, j) => j !== i && q === k)) return; if (i === 0) S.myColor = k; else if (!ally.friend) S.allyColor = k; });
      // with an automaton: straight in; with a friend: a co-op room on the game page, its code to send
      $('.primary', el).onclick = () => { api.train(); launch(S.ally === 'friend' ? { mode: 'host', coop: true, mission: ms.id, diff: S.diff, side: S.side, color: S.myColor == null ? null : S.myColor }
        : { mode: 'coop', mission: ms.id, diff: S.diff, side: S.side, color: S.myColor == null ? null : S.myColor, ai: [{ faction: ally.faction, level: 'normal', team: null, color: S.allyColor == null ? null : S.allyColor }] }); };
    }
    if (p === 'tutorial') {
      // How far the player has come: the game keeps it (tutorial.js, 'ba_tut': the furthest lesson reached, and
      // whether the outpost fell). The lessons before it are ticked, the list picks where to begin, and Begin says
      // what it will do: continue, begin again, or begin at the lesson picked.
      const T = (() => { try { const v = JSON.parse(LS.get('ba_tut') || 'null'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } })();
      const n = LESSONS.length, at = Number.isInteger(T.at) ? Math.max(0, Math.min(n - 1, T.at)) : 0, done = T.done === true;
      if (!Number.isInteger(S.lessonPick) || S.lessonPick < 0 || S.lessonPick >= n) S.lessonPick = done ? 0 : at;
      const pick = S.lessonPick;
      const state = done ? `<p class="tprog done"><b>Completed.</b> Take any lesson again, or begin from the first.</p>`
        : at > 0 ? `<p class="tprog"><b>${at} of ${n} lessons</b> behind you. You stopped at <em>${esc(LESSONS[at][0])}</em>.</p>`
        : '';
      pb.innerHTML = `${at > 0 || done ? '' : '<p class="lead">A guided first battle as the Brass Concord: twelve short lessons against a Court outpost.</p>'}${state}
        <ol class="lessons" role="listbox" aria-label="Lesson to begin at">${LESSONS.map(([t, d], i) => `<li role="option" tabindex="${i === pick ? 0 : -1}" data-l="${i}" aria-selected="${i === pick}" class="${done || i < at ? 'past' : ''} ${!done && i === at && at > 0 ? 'here' : ''}"><b>${esc(t)}</b><span>${esc(d)}</span></li>`).join('')}</ol>`;
      const what = pick === 0 ? (at > 0 || done ? 'Begin from the first lesson' : 'Begin the tutorial') : !done && pick === at ? `Continue: lesson ${pick + 1}` : `Begin at lesson ${pick + 1}`;
      pf.innerHTML = foot(what);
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
      // (two halves, side by side on a short window: style.css)
      pb.innerHTML = '<div class="scol">' + field('Commander name', `<input class="name" maxlength="20" value="${esc(S.name)}">`)
        + `<h4>Battle</h4>` + field('View', seg('view', [['3d', '3D'], ['oblique', 'Oblique 2D'], ['topdown', 'Top-down 2D']], S.view))
        + field('Lighting', seg('light', [['auto', 'Auto'], ['full', 'Full'], ['simple', 'Simple'], ['off', 'Off']], S.light))
        + field('Health bars', seg('bars', [['enemy', 'Enemies always, mine when hurt'], ['all', 'All always'], ['sel', 'Only when hurt or selected']], S.bars))
        + `<div class="field two"><label class="tog" title="On: the pointer cannot leave the game, so the view scrolls at every edge, even beside a second screen; the game then draws the pointer itself, and it can lag behind your hand a little, more in a big battle. Off (recommended): your system's own pointer, which never lags; play in Fullscreen and the screen's edges scroll the view."><input type="checkbox" class="lock" ${S.lock ? 'checked' : ''}><span>Keep the cursor inside the game (the game then draws the pointer, which can lag; recommended: off, with Fullscreen)</span></label><button class="ghost full">Fullscreen</button></div>`
        + '</div><div class="scol">' + `<h4>Sound</h4>` + [['sfx', 'Effects'], ['ui', 'Voices and alerts'], ['music', 'Music']].map(([k, l]) => `<label class="slide"><span>${l}</span><input type="range" min="0" max="1" step="0.05" value="${v[k]}" data-vol="${k}"><output>${Math.round(v[k] * 100)}</output></label>`).join('')
        + `<label class="tog"><input type="checkbox" class="mon" ${S.music ? 'checked' : ''}><span>Music on</span></label>`
        + `<h4>Menu</h4>` + field('Camera', seg('motion', [['full', 'Travels'], ['reduced', 'Cuts']], S.motion))
        + field('Time of day', seg('hour', [['cycle', 'Cycle'], ['day', 'Day'], ['dusk', 'Dusk'], ['night', 'Night']], !S.hour || S.hour === 'clock' ? 'cycle' : S.hour))
        + field('Scene detail', seg('q', [['high', 'High'], ['low', 'Low']], S.q === 'low' || S.q === 'high' ? S.q : api.quality), 'Takes effect the next time the menu opens.') + '</div>';
      pf.innerHTML = `<button class="ghost reset">Restore defaults</button>`;
      $('.name', el).onchange = (e) => { S.name = e.target.value.trim() || 'Commander'; save(); refreshNames(); };
      onSeg(el, 'view', (x) => { S.view = x; saveView(); }); onSeg(el, 'light', (x) => { S.light = x; save(); }); onSeg(el, 'bars', (x) => { S.bars = x; save(); });
      onSeg(el, 'motion', (x) => { S.motion = x; save(); api.setMotion(x); });
      onSeg(el, 'hour', (x) => { S.hour = x; save(); try { localStorage.setItem('ba_menu_hour', x); } catch (e) { } if (api.setHour) api.setHour(x); });
      onSeg(el, 'q', (x) => { S.q = x; save(); });
      $('.lock', el).onchange = (e) => { S.lock = e.target.checked; save(); }; $('.mon', el).onchange = (e) => { S.music = e.target.checked; save(); setMus(); };
      $('.full', el).onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast('Fullscreen was blocked by the browser.')); };
      $$('[data-vol]', el).forEach((r) => r.oninput = () => { S.vol[r.dataset.vol] = +r.value; r.nextElementSibling.textContent = Math.round(r.value * 100); save(); });
      $('.reset', el).onclick = () => { Object.assign(S, { view: '3d', light: 'auto', bars: 'enemy', lock: false, vol: { sfx: 0.6, ui: 0.6, music: 0.5 }, music: true }); save(); saveView(); setMus(); renderPage('settings'); };
    }
    pb.scrollTop = keep;
  }
  // ---------------------------------------------------------------- the codex
  // Basics, then one tab for each playable faction: its description first, then its Units, Buildings and Research.
  // (Only the two factions' own kinds: the co-op enemies and the map's neutral works are not in the Codex.)
  const BLURB = {
    concord: ['burns coal and pumps aether from vents for advanced tech. Drill infantry or forge machines, or blend both.'],
    court: ['drinks Aetherium straight from the vents with its Sprigs and digs coal for tech. It builds only on living Bloom, and Sprigs become the buildings.'],
  };
  const researchOf = (f) => { const out = []; for (const b of Object.values(D.buildings)) if (b.faction === f) for (const r of b.research || []) if (D.upgrades[r] && !out.includes(r)) out.push(r); return out; };
  const atOf = (r) => Object.entries(D.buildings).find(([, b]) => (b.research || []).includes(r));
  // The kinds' portraits in the list: the game's own pictures, baked from the models (hud/kinds_L.webp and kinds.json,
  // dev/portraits.js), fetched the first time the Codex opens. Each atlas cell holds the kind in black team paint and,
  // below it, the light that paint returns; it is painted here in the faction's accent by the rule the game uses for a
  // seat's colour (kindpics.js teamPaint, in linear light), once per kind, and kept as a small blob URL.
  const HUD = '../../hud/', PICS = new Map(); let atlas = null;
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const enc = (v) => Math.round(255 * (v <= 0.0031308 ? Math.max(0, v) * 12.92 : 1.055 * Math.pow(Math.min(1, v), 1 / 2.4) - 0.055));
  function teamPaint(hex) {   // (kindpics.js teamPaint: luminance held to 0.15, a yellow kept lighter, a little dulled)
    const n = parseInt(hex.slice(1), 16); let r = LIN[(n >> 16) & 255], g = LIN[(n >> 8) & 255], b = LIN[n & 255];
    const sm = (a, c, x) => { const t = Math.max(0, Math.min(1, (x - a) / (c - a))); return t * t * (3 - 2 * t); }, tx = Math.max(r, g, 1e-4);
    const y = sm(0.25, 0.45, Math.min(r, g) / tx) * (1 - sm(0.08, 0.25, b / tx)) * (r >= g ? 1 : 0); g += (Math.max(g, r * 0.68) - g) * y;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b, k = Math.min(1, (0.15 + 0.35 * y) / Math.max(l, 1e-4), (0.45 + 0.35 * y) / Math.max(r, g, b, 1e-4)); r *= k; g *= k; b *= k;
    const L2 = 0.2126 * r + 0.7152 * g + 0.0722 * b; return [L2 + (r - L2) * 0.925, L2 + (g - L2) * 0.925, L2 + (b - L2) * 0.925];
  }
  const PAINT = { concord: '#e8b46a', court: '#9fe2c0' };
  function loadAtlas() {
    if (!atlas) atlas = fetch(HUD + 'kinds.json').then((r) => r.json()).then((j) => new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res({ j, i }); i.onerror = () => rej(new Error('no portraits')); i.src = `${HUD}kinds_L.${j.ext}?v=${j.stamp || j.v}`; }))
      .catch((e) => { console.warn('[codex] ' + e.message + ': the list without portraits'); return null; });
    return atlas;
  }
  function portrait(A, kind, f) {
    const key = kind + f; if (PICS.has(key)) return PICS.get(key);
    const { j, i } = A, n = j.L, at = j.kinds[kind]; if (at == null) return null;
    const cx = (at % j.cols) * n, cy = Math.floor(at / j.cols) * n, c = document.createElement('canvas'); c.width = n; c.height = n * 2;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, cx, cy, n, n, 0, 0, n, n); x.drawImage(i, cx, cy + j.rows * n, n, n, 0, n, n, n);
    const im = x.getImageData(0, 0, n, n * 2), d = im.data, M = n * n * 4, P = teamPaint(PAINT[f] || '#999999');
    for (let p = 0; p < M; p += 4) { if (!d[p + 3]) continue; for (let ch = 0; ch < 3; ch++) { const m = d[M + p + ch] / 255; d[p + ch] = enc(LIN[d[p + ch]] + 2 * m * m * P[ch]); } }
    x.putImageData(im, 0, 0); const o = document.createElement('canvas'); o.width = o.height = n; o.getContext('2d').drawImage(c, 0, 0);
    const pr = new Promise((res) => o.toBlob((bl) => res(bl ? URL.createObjectURL(bl) : null), 'image/webp', 0.92)); PICS.set(key, pr); return pr;
  }
  // (the rows drawn before their pictures get them as each is made; a row drawn later gets its picture at once)
  function fillPics(el) {
    const todo = $$('.entry .pic[data-k]', el).filter((p) => p.dataset.k); if (!todo.length) return;
    loadAtlas().then((A) => { if (!A) return; for (const p of todo) { const u = portrait(A, p.dataset.k, p.dataset.f); if (u) u.then((url) => { if (url) { p.style.backgroundImage = `url(${url})`; p.classList.add('has'); } }); } });
  }
  // (the list's scroll shows as a soft fade at an edge it can still go to, set on scroll, never per frame)
  function edges(sc) { const t = sc.scrollTop > 2, b = sc.scrollTop + sc.clientHeight < sc.scrollHeight - 2; sc.classList.toggle('up', t); sc.classList.toggle('down', b); }
  function renderCodex(el) {
    const pb = $('.pb', el), pf = $('.pf', el), tab = S.codexTab, sub = S.codexSub;
    const units = (f) => Object.entries(D.units).filter(([, u]) => u.faction === f);
    const blds = (f) => Object.entries(D.buildings).filter(([, b]) => b.faction === f);
    const tabs = [['basics', 'Basics', 'Basics'], ['concord', 'Concord', FA.concord], ['court', 'Court', FA.court]];
    // a row: the kind's portrait, its name, and one short line (its role; a building's first sentence; where a research is made)
    const row = (attr, k, pic, name, line) => `<button class="entry" ${attr}="${k}" aria-current="false"><i class="pic" data-k="${pic}" data-f="${tab}" aria-hidden="true"></i><b>${esc(name)}</b><small>${esc(line)}</small></button>`;
    let body = '';
    if (tab === 'basics') body = `<div class="basics"><h4>Controls</h4><dl class="keys">${KEYS.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <h4>Damage and armour</h4><p>Each point of armour is ten per cent more effective health. Armour-piercing weapons halve or ignore it; tag bonuses are the anti-armour tools.</p></div>`;
    else {
      const fd = (D.factions && D.factions[tab]) || {}, rs = researchOf(tab);
      const list = sub === 'units' ? units(tab).map(([k, u]) => row('data-u', k, k, u.name, ROLES[k] || ''))
        : sub === 'buildings' ? blds(tab).map(([k, b]) => row('data-b', k, k, b.name, (b.desc || '').split('. ')[0].replace(/\.$/, '')))
        : rs.map((k) => { const u = D.upgrades[k], at = atOf(k); return row('data-r', k, at ? at[0] : '', u.name || k, at ? 'at the ' + at[1].name : ''); });
      body = `<div class="fdesc">${crest(tab, 44)}<div><h3>${esc(FA[tab])}</h3><p>${esc(fd.desc || '')} The ${esc(FA[tab])} ${esc(BLURB[tab][0])}</p></div></div>
        <nav class="subtabs" role="tablist">${[['units', 'Units'], ['buildings', 'Buildings'], ['research', 'Research']].map(([k, nm]) => `<button role="tab" data-sub="${k}" aria-selected="${k === sub}">${nm}</button>`).join('')}</nav>
        <div class="entries" role="list" aria-label="${esc(FA[tab])}: ${sub}">${list.join('')}</div>`;
    }
    pb.innerHTML = `<nav class="tabs" role="tablist">${tabs.map(([k, n, full]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}" title="${full}">${k !== 'basics' ? crest(k, 22) : ''}<span>${n}</span></button>`).join('')}</nav><div class="clist">${body}</div>`;
    pf.innerHTML = '';
    const pick = (b) => { $$('.entry', el).forEach((q) => { q.classList.toggle('on', q === b); q.setAttribute('aria-current', String(q === b)); }); b.scrollIntoView({ block: 'nearest' }); };
    $$('[data-tab]', el).forEach((b) => b.onclick = () => { S.codexTab = b.dataset.tab; save(); renderPage('codex'); });
    $$('[data-sub]', el).forEach((b) => b.onclick = () => { S.codexSub = b.dataset.sub; save(); renderPage('codex'); });
    $$('[data-u]', el).forEach((b) => b.onclick = () => { S.codexSel = b.dataset.u; save(); showUnit(b.dataset.u); pick(b); });
    $$('[data-b]', el).forEach((b) => b.onclick = () => { S.codexSel = 'b:' + b.dataset.b; save(); showBld(b.dataset.b); pick(b); });
    $$('[data-r]', el).forEach((b) => b.onclick = () => { showRes(b.dataset.r); pick(b); });
    const sc = $('.entries', el); if (sc) sc.onscroll = () => edges(sc);
    const card = $('.codexcard', ui);
    if (tab !== 'basics' && sub === 'units') { const shown = (q) => (!api.hasModel || api.hasModel(q)) && !(D.units[q].tags || []).includes('air'), k = D.units[S.codexSel] && D.units[S.codexSel].faction === tab ? S.codexSel : (units(tab).find(([q]) => shown(q)) || units(tab)[0])[0]; S.codexSel = k; const b = $(`[data-u="${k}"]`, el); if (b) pick(b); showUnit(k); }
    else if (tab !== 'basics' && sub === 'buildings') { const s = String(S.codexSel || ''), k = s.startsWith('b:') && D.buildings[s.slice(2)] && D.buildings[s.slice(2)].faction === tab ? s.slice(2) : D.factions[tab].hall; const b = $(`[data-b="${k}"]`, el); if (b) pick(b); showBld(k); }
    else if (tab !== 'basics' && sub === 'research') { const r = researchOf(tab)[0]; const b = r && $(`[data-r="${r}"]`, el); if (b) { pick(b); showRes(r); } }
    else { card.classList.add('empty'); $('.cb', card).innerHTML = ''; api.codex(null); }
    if (sc) edges(sc);
    fillPics(el);
    setHint();
  }
  function stat(l, v) { return v === undefined || v === null || v === '' ? '' : `<div><dt>${l}</dt><dd>${v}</dd></div>`; }
  function showUnit(k) {
    const u = D.units[k], card = $('.codexcard', ui), mt = MATCH[k], name = (q) => (D.units[q] || D.buildings[q] || { name: q }).name;
    card.classList.remove('empty');
    // (the card is filled before the scene is told, so the camera frames the kind once, for the card's final height)
    const info = (api.codexInfo && api.codexInfo(k)) || {};
    $('.cb', card).innerHTML = `<div class="eyebrow">${crest(u.faction, 18)} ${FA_ALL[u.faction]}</div><h3>${esc(u.name)}</h3><p class="role">${esc(ROLES[k] || '')}</p>
      <dl class="stats">${stat('Cost', `${u.cost[0]} <small>coal</small> · ${u.cost[1]} <small>aether</small>`)}${stat('Health', u.hp)}${stat('Armour', u.armor || 0)}${stat('Speed', u.speed)}${stat('Range', u.range)}${stat('Damage', u.dmg ? u.dmg + (u.cd ? ` <small>every ${u.cd} s</small>` : '') : '')}${stat('Supply', u.supply)}${stat('Build', u.time ? u.time + ' s' : '')}</dl>
      <p class="desc">${esc(u.desc || '')}</p>
      ${mt ? `<div class="vs"><div><h5>Beats</h5>${mt[0].map((q) => `<span>${esc(name(q))}</span>`).join('')}</div><div><h5>Beaten by</h5>${mt[1].map((q) => `<span>${esc(name(q))}</span>`).join('')}</div></div>` : ''}
      ${info.unfinished ? '<p class="src"><span class="tag dim">model in progress</span></p>' : info.standin ? '<p class="src"><span class="tag dim">stand-in: no model yet</span></p>' : ''}`;
    api.codex(k, u.faction);
  }
  function showBld(k) {
    const b = D.buildings[k], card = $('.codexcard', ui); card.classList.remove('empty');
    const info = (api.codexInfo && api.codexInfo('b:' + k)) || {};
    const trains = Object.values(D.buildings[k].trains || []).map((q) => (D.units[q] || { name: q }).name);
    $('.cb', card).innerHTML = `<div class="eyebrow">${crest(b.faction, 18)} ${FA_ALL[b.faction]}</div><h3>${esc(b.name)}</h3>
      <dl class="stats">${stat('Cost', `${b.cost[0]} <small>coal</small> · ${b.cost[1]} <small>aether</small>`)}${stat('Health', b.hp)}${stat('Armour', b.armor || 0)}${stat('Size', b.size ? b.size + ' × ' + b.size : '')}${stat('Build', b.time ? b.time + ' s' : '')}${stat('Supply', b.supply ? '+' + b.supply : '')}</dl>
      <p class="desc">${esc(b.desc || '')}</p>${trains.length ? `<div class="vs one"><div><h5>Trains</h5>${trains.map((q) => `<span>${esc(q)}</span>`).join('')}</div></div>` : ''}
      ${info.unfinished ? '<p class="src"><span class="tag dim">model in progress</span></p>' : info.standin ? '<p class="src"><span class="tag dim">stand-in: no model yet</span></p>' : ''}`;
    api.codex('b:' + k, b.faction);
  }
  function showRes(k) {
    const r = D.upgrades[k], card = $('.codexcard', ui), at = atOf(k); card.classList.remove('empty');
    // (the research's building stands for it behind the card, framed once the card is filled)
    $('.cb', card).innerHTML = `<div class="eyebrow">${at ? crest(at[1].faction, 18) + ' ' + FA_ALL[at[1].faction] : 'Research'}</div><h3>${esc(r.name || k)}</h3><dl class="stats">${stat('Cost', r.cost ? `${r.cost[0]} <small>coal</small> · ${r.cost[1]} <small>aether</small>` : '')}${stat('Time', r.time ? r.time + ' s' : '')}${stat('Tiers', r.tiers || '')}${stat('At', at ? esc(at[1].name) : '')}</dl><p class="desc">${esc(r.desc || '')}</p>`;
    if (at) api.codex('b:' + at[0], at[1].faction); else api.codex(null);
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
  function bigMap(m, seats, eff) { const md = $('.modal', ui); md.hidden = false; md.innerHTML = `<div class="sheet"><h3>${esc(m.name)}</h3><p class="dim">${mapKind(m)} · ${esc(m.desc)}</p><div class="cv"></div><p class="legend"><span class="k s"></span>start <span class="k c"></span>coal <span class="k v"></span>aether vent</p><button class="ghost close">Close (Esc)</button></div>`;
    $('.cv', md).appendChild(mapCanvas(m, Math.min(rem() * 40, innerHeight - rem() * 14), { seats, colors: eff && eff.map((k) => COLORS[k]) })); $('.close', md).onclick = closeModal; md.onclick = (e) => { if (e.target === md) closeModal(); }; $('.close', md).focus(); }
  function closeModal() { const md = $('.modal', ui); md.hidden = true; md.innerHTML = ''; }
  let toastT = 0; function toast(t, kind) { let el = $('.toast', ui); if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); ui.appendChild(el); } el.classList.toggle('bad', kind === 'refuse'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); }

  // ---------------------------------------------------------------- per frame: panels in and out
  // A panel is up within a frame or two of the click (a 0.12 s fade), whatever the camera is doing behind it.
  // (by element: the Codex has two panels, its list and its card)
  // (a panel at rest, fully in or out, is not written again: a style set every frame costs the page a restyle)
  const panels = $$('aside[data-page]', ui), pres = new Map(panels.map((e) => [e, -1]));
  function update(dt) {
    for (const el of panels) {
      const on = el.dataset.page === page, was = pres.get(el), p = Math.max(0, Math.min(1, Math.max(0, was) + (on ? dt / 0.12 : -dt / 0.1))); pres.set(el, p);
      if (p === was) continue;
      el.style.opacity = (p * p * (3 - 2 * p)).toFixed(3); el.style.visibility = p > 0.001 ? 'visible' : 'hidden';
      el.inert = !on;
    }
  }
  // Where the scene's subject should stand across the screen (0 left, 1 right): the middle of the part of the view
  // that the menu column and the page's panel leave open, so whatever the window's shape nothing that matters is
  // under the interface. (In the Codex, with its list on the left and its card on the right, it is freeRect's middle.)
  function focusX(p = page) {
    if (p === 'codex') { const f = freeRect(); return Math.max(0.2, Math.min(0.8, (f.x0 + f.x1) / 2)); }
    const W = innerWidth || 1, r = $('.rail', ui).getBoundingClientRect(), el = p !== 'home' && $(`.panel.${p}`, ui);
    const L = r.right, R = el ? el.getBoundingClientRect().left : W;
    return Math.max(0.2, Math.min(0.8, (L + Math.max(L + 40, R)) / 2 / W));
  }
  // The largest part of the window the interface leaves open in the Codex, in fractions of it ({ x0, y0, x1, y1 }): the
  // column, the list's panel and the card's panel cut the view's sides, keeping the larger part each time. The scene frames
  // the kind on show in it (muster.js). Measured afresh on each call, so a card just filled counts at once; when it
  // changes by itself (the window, the card's text reflowing as a font comes) the window gets a 'menulayout' event.
  function freeRect() {
    const W = innerWidth || 1, Hh = innerHeight || 1; let r = { x0: 0, y0: 0, x1: W, y1: Hh };
    const obs = [...$$('.rail, .panel.codex, .panel.cardp', ui)].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 4 && b.height > 4);
    const cut = (b) => { if (b.right <= r.x0 || b.left >= r.x1 || b.bottom <= r.y0 || b.top >= r.y1) return;
      const opts = [{ ...r, x1: Math.min(r.x1, b.left) }, { ...r, x0: Math.max(r.x0, b.right) }, { ...r, y1: Math.min(r.y1, b.top) }, { ...r, y0: Math.max(r.y0, b.bottom) }]
        .filter((o) => o.x1 - o.x0 > 40 && o.y1 - o.y0 > 40);
      if (opts.length) r = opts.reduce((a, o) => ((o.x1 - o.x0) * (o.y1 - o.y0) > (a.x1 - a.x0) * (a.y1 - a.y0) ? o : a)); };
    obs.sort((a, b) => b.height - a.height).forEach(cut);
    return { x0: r.x0 / W, y0: r.y0 / Hh, x1: r.x1 / W, y1: r.y1 / Hh };
  }
  { let last = null; const check = () => { const r = freeRect();
      if (last && Math.abs(r.x0 - last.x0) + Math.abs(r.x1 - last.x1) + Math.abs(r.y0 - last.y0) + Math.abs(r.y1 - last.y1) > 0.004) dispatchEvent(new CustomEvent('menulayout', { detail: r }));
      last = r; };
    if (window.ResizeObserver) { const ro = new ResizeObserver(check); $$('.rail, .panel.codex, .panel.cardp', ui).forEach((e) => ro.observe(e)); } else addEventListener('resize', check); }
  // a window resized: the lobby's map pictures are drawn for their size
  let rsT = 0; addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if (page === 'skirmish') renderPage(page); }, 200); });
  // back from a battle (#at=<page>&side=<faction>): the side just played
  { const m = /&side=(concord|court)$/.exec(location.hash); if (m) S.side = m[1]; }
  setSide(S.side, true); setMus(); refreshNames(); document.body.dataset.page = 'home';
  // back from the game: to the entry the battle was sent from (#at=<page>), once the scene has its first view
  { const at = /^#at=(\w+)(?:&side=(concord|court))?$/.exec(location.hash); if (at && ORDER.includes(at[1])) setTimeout(() => go(at[1], { noFocus: true }), 0); if (at) history.replaceState(null, '', location.pathname + location.search); }
  // open the Codex on one entry (tools and the film)
  function codexOpen(id) {
    const b = D.buildings[id] && !D.units[id], f = (b ? D.buildings[id] : D.units[id]).faction;
    if (f === 'concord' || f === 'court') { S.codexTab = f; S.codexSub = b ? 'buildings' : 'units'; S.codexSel = b ? 'b:' + id : id; }
    if (page !== 'codex') go('codex'); else renderPage('codex');
    const el = $(`[data-${b ? 'b' : 'u'}="${id}"]`, ui); if (el) el.click();
  }
  return { S, go, update, get page() { return page; }, setSide, toast, codexOpen, focusX, freeRect, turned, gauge };
}

// ---------------------------------------------------------------- a map drawn the way the atlas would: hill shading
// by level, water and lava, woods stippled, rock hatched, starts in the seats' colours, coal and vents marked
const THEME = { temperate: ['#5d6b45', '#788656', '#94a06a'], autumn: ['#6b5d3e', '#87744c', '#a28d5c'], snow: ['#8b97a2', '#aab5be', '#cdd5da'], desert: ['#9a8358', '#b39b6a', '#cbb582'], volcanic: ['#4a4442', '#5e5753', '#77706a'] };
export function drawMap(cv, m, o = {}) {
  const g = cv.getContext('2d'), W = cv.width, N = 64, c = W / N, T = THEME[m.theme] || THEME.temperate;
  g.fillStyle = '#1a1c20'; g.fillRect(0, 0, W, W);
  if (!m.cells) {           // the generated map: unknown until scouted
    g.fillStyle = '#2a2e34'; g.fillRect(0, 0, W, W); g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 1; for (let i = 0; i < W; i += W / 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, W); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); }
    g.fillStyle = 'rgba(236,230,218,0.75)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.small) { g.font = `italic ${W / 2.2}px "Noto Serif Display", serif`; g.fillText('?', W / 2, W / 2); return; }
    g.font = `italic ${W / 10}px "Noto Serif Display", serif`; g.fillText('Uncharted', W / 2, W / 2); g.font = `${W / 22}px "Fira Sans", sans-serif`; g.fillText('a new land each battle', W / 2, W / 2 + W / 10); return;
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
  if (!o.small) (m.starts || []).forEach(([x, y], i) => { const px = x * W, py = y * W, r = W / 30, used = i < (o.seats ?? 2);
    g.fillStyle = used ? (o.colors || COLORS)[i] : 'rgba(30,30,34,0.7)'; g.strokeStyle = '#f3ede0'; g.lineWidth = Math.max(1.5, W / 220);
    g.beginPath(); g.arc(px, py, r, 0, 6.3); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `600 ${r * 1.2}px "Fira Sans", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), px, py + r * 0.05); });
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, W - 1);
}
