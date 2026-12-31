// The Muster: the menu's page logic. The scene (scene.js) is loaded only if WebGL2 works; without it the same
// interface stands over a still picture. Everything here is a working mock: rooms, seats, codes and chat behave as the
// game's lobby does (the rules are the server's, from the functional inventory), but nothing is sent anywhere.
//   ?q=high|medium|low   picture quality (else the saved setting, else high)
//   ?film=1              no clock of its own: a tool calls MENU.frame(t) and the page's actions use that t
//   ?still=1             force the still-picture fallback (to see it on a machine that has WebGL2)
//   #perf                a frame-time readout
const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const q = new URLSearchParams(location.search), DATA = window.GAME_DATA || { units: {}, buildings: {}, upgrades: {} };
const store = { get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked: not remembered */ } } };
const root = document.documentElement;

// ---------------------------------------------------------------------------------------------------------- state
const ROSTER = {
  concord: ['engineer', 'rifleman', 'flamer', 'rocketeer', 'surgeon', 'sniper', 'spider', 'walker', 'mortar', 'ironclad'],
  court: ['sprig', 'archer', 'sentinel', 'oracle', 'stormcaller', 'veilblade', 'wolf', 'boar', 'spitter', 'thornweaver', 'behemoth'],
};
const MODELLED = new Set(['walker', 'wolf']);      // the rest of the line-up are stand-ins until their models exist
const FA_NAMES = { concord: 'Brass Concord', court: 'Verdant Court', random: 'Random' };
const LV_NAMES = { easy: 'Easy', normal: 'Normal', hard: 'Hard', cheater: 'Cheater (+20% income)' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const TAGLINE = { concord: 'The Concord musters at first light. Steam is up in the Walkers; across the valley, the Court is awake.',
  court: 'The Court wakes in the old wood. The wolves are restless; across the valley, the Concord’s fires are lit.' };
let faction = store.get('ba_side', 'concord') === 'court' ? 'court' : 'concord';
let crossUntil = 0, page = 'home', S = null, now = 0, codexTab = 'units', codexSel = 0;
const me = { name: store.get('ba_name', '') };
const room = { name: '', mode: 'versus', map: 'CF', mapAuto: true, hosting: false, code: '', slots: [] };
const coop = { mission: 'CX', level: 'normal', slots: [] };
let MAPS = [];                                      // from the map worker (the game's own list)
const mapCache = new Map();

// ---------------------------------------------------------------------------------------------------------- settings
const SETTINGS = [
  { k: 'ba_menu_q', label: 'Picture quality', hint: 'For this menu’s scene. Low draws fewer grass blades and no depth of field. Applies on reload.', opts: [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], def: 'high', reload: true },
  { k: 'ba_reduce', label: 'Reduced motion', hint: 'Cuts between framings instead of flying; no drifting camera. Auto follows the system setting.', opts: [['auto', 'Auto'], ['on', 'On'], ['off', 'Off']], def: 'auto' },
  { k: 'ba_ui', label: 'Interface size', opts: [['0.9', 'Small'], ['1', 'Normal'], ['1.15', 'Large']], def: '1' },
  { sep: 'Sound' },
  { k: 'ba_vol', label: 'Sound volume', range: true, def: '0.6' },
  { k: 'ba_vol_ui', label: 'Voices & alerts', range: true, def: '0.6' },
  { k: 'ba_vol_music', label: 'Music volume', range: true, def: '0.5', vol: 'music' },
  { k: 'ba_music', label: 'Music', opts: [['1', 'On'], ['0', 'Off']], def: '1' },
  { sep: 'Battle' },
  { k: 'ba.view', label: 'View', hint: 'Also the \\ key in battle.', opts: [['oblique', 'Oblique'], ['topdown', 'Top-down']], def: 'oblique' },
  { k: 'ba.light', label: 'Lighting', hint: 'Auto steps down after sustained slow frames.', opts: [['auto', 'Auto'], ['full', 'Full'], ['simple', 'Simple'], ['off', 'Off']], def: 'auto' },
  { k: 'ba.hpbars', label: 'Health bars', hint: 'Hold Alt in battle for every bar.', opts: [['enemy', 'Enemies always'], ['all', 'All always'], ['sel', 'Hurt or selected']], def: 'enemy' },
  { k: 'ba_lock', label: 'Keep cursor inside the game', hint: 'On: the pointer cannot leave the game, so the view scrolls at every edge; the game then draws the pointer itself, which can lag behind the hand. Off (recommended): the system\'s own pointer, which never lags; play in Fullscreen.', opts: [['1', 'On'], ['0', 'Off']], def: '0' },
  { act: 'fullscreen', label: 'Fullscreen', hint: 'Unlocks every hotkey (Ctrl+number and the like).' },
];
const setting = (k) => { const s = SETTINGS.find((x) => x.k === k), v = store.get(k, s ? s.def : null); return k === 'ba.hpbars' && v === 'hurt' ? 'enemy' : v; };   // (the old default, 'hurt', is the new default)
const reducedMotion = () => { const v = setting('ba_reduce'); return v === 'on' || (v === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches); };

// ---------------------------------------------------------------------------------------------------------- scene
const film = q.get('film') === '1';
const clock = () => (film ? now : performance.now() / 1000);
async function boot() {
  root.style.setProperty('--ui', setting('ba_ui'));
  root.classList.toggle('reduced', reducedMotion());
  applySide(faction, true);
  const canvas = $('#scene');
  let gl2 = false;
  try { gl2 = !!document.createElement('canvas').getContext('webgl2'); } catch { gl2 = false; }
  if (q.get('still') === '1' || !gl2) { noGL(); return; }
  try {
    const { makeScene } = await import('./scene.js');
    const tier = q.get('q') || setting('ba_menu_q');
    S = await makeScene(canvas, { tier, capture: film, faction, page: 'home', reducedMotion });
    const fit = () => S.resize(innerWidth, innerHeight); fit(); addEventListener('resize', fit);
    $('#loading').remove();
    if (!film) loop();
  } catch (err) { console.warn('menu scene failed', err); noGL(); }
}
function noGL() {
  root.classList.add('nogl'); $('#loading').remove(); S = null; updateStill();
}
function updateStill() { if (!S) $('#still').src = `stills/${faction}-${page === 'codex' ? 'codex' : page}.jpg`; }
let perf = location.hash === '#perf' ? Object.assign(document.createElement('div'), { className: 'perf' }) : null;
if (perf) document.body.append(perf);
let last = 0, acc = [], hidden = false;
document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!hidden && S && !film) loop(); });
function loop() {
  if (hidden || !S) return;
  const t = clock(); S.frame(t); uiTick(t);
  if (perf) { acc.push(t - last); last = t; if (acc.length >= 30) { const ms = acc.reduce((a, b) => a + b) / acc.length * 1000; perf.textContent = `${ms.toFixed(1)} ms  ${(1000 / ms).toFixed(0)} fps  ${innerWidth}x${innerHeight}`; acc = []; } }
  requestAnimationFrame(loop);
}
const uiTick = (t) => { if (crossUntil && t > crossUntil) { crossUntil = 0; root.classList.remove('crossing'); } };
const camera = (p, opt = {}) => { if (S) S.go(p, opt, clock()); };

// ---------------------------------------------------------------------------------------------------------- pages
function go(p, opt = {}) {
  if (p === page && !opt.force) return;
  page = p; root.dataset.page = p;
  for (const s of $$('.page')) s.classList.toggle('on', s.id === 'p-' + p);
  if (p === 'skirmish') { ensureRoom(); renderRoom(); }
  if (p === 'coop') renderCoop();
  if (p === 'online') renderOnline();
  if (p === 'codex') renderCodex();
  if (p === 'settings') renderSettings();
  showPlate(p === 'skirmish' ? room.map : p === 'coop' ? coop.mission : null);
  if (p === 'codex' && codexTab === 'units' && S) { const i = ROSTER[faction].indexOf(codexUnits()[codexSel]); if (i >= 0) { S.selectCodex(i, clock()); updateStill(); return; } }
  camera(p); updateStill();
  // focus: the page's first control, so the keyboard carries on where the eye goes
  const first = $('#p-' + p + (p === 'home' ? ' .play' : ' .back'));
  if (first && !opt.keepFocus) first.focus({ preventScroll: true });
}
function back() {
  if ($('#bigmap').classList.contains('on')) { $('#bigmap').classList.remove('on'); return; }
  if (page !== 'home') go('home');
}
function applySide(f, first) {
  if (!first && f === faction) return;
  faction = f; root.dataset.faction = f; store.set('ba_side', f);
  for (const b of $$('.sides button')) b.setAttribute('aria-pressed', String(b.dataset.side === f));
  $('#tagline').textContent = TAGLINE[f];
  if (!first) {
    // the crossing: the words leave while the camera flies over the valley, and come back in the other camp
    if (!reducedMotion() && S) { root.classList.add('crossing'); crossUntil = clock() + 3.2; }
    const mine = room.slots.find((s) => s.you); if (mine) mine.faction = f;
    const mc = coop.slots.find((s) => s.you); if (mc) mc.faction = f;
    codexSel = 0;
    if (page === 'codex') renderCodex();
    if (page === 'skirmish') renderRoom();
    if (page === 'coop') renderCoop();
    if (S) { if (page === 'codex' && codexTab === 'units') { S.go('codex', { faction: f, codex: 0 }, clock()); setTimeout(() => S && S.selectCodex(0, clock()), 4500); } else S.go(page, { faction: f }, clock()); }
    updateStill();
  }
  updatePlaySub();
}
const toast = (text) => { const t = $('#toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3200); };

// ---------------------------------------------------------------------------------------------------------- the room (skirmish)
function ensureRoom() {
  if (room.slots.length) return;
  room.name = (me.name || 'Commander') + '’s game';
  room.slots = [{ name: me.name || 'Commander', you: true, host: true, faction, team: null, hc: 0 },
    { name: 'Automaton I', ai: true, level: 'normal', faction: faction === 'concord' ? 'court' : 'concord', team: null }];
}
const mapOf = (id) => MAPS.find((m) => m.id === id) || { id, name: id, players: 2, desc: '', fixed: false };
const kindOf = (m) => (m.teams ? '2v2' : m.blind ? 'up to ' + m.players : m.players === 2 ? '1v1' : m.players + ' players');
function autoMap() {
  // the server's rule: while the host has not picked one, the map follows the number of seats
  if (!room.mapAuto) return;
  const n = room.slots.length;
  room.map = n <= 2 ? 'CF' : n === 3 ? 'TS' : n === 4 ? 'FB' : 'HX';
}
function renderRoom() {
  autoMap();
  const n = room.slots.length, M = mapOf(room.map);
  $('#roomTitle').textContent = room.hosting ? room.name : 'Skirmish';
  $('#roomCount').textContent = `${n} of ${M.players} starts` + (room.hosting ? ` · open as ${room.code}` : '');
  const box = $('#seats'); box.innerHTML = '';
  const fixedTeams = M.fixedTeams && M.fixedTeams[n];
  room.slots.forEach((s, i) => {
    const el = document.createElement('div'); el.className = 'seat'; el.setAttribute('role', 'listitem');
    el.innerHTML = `<span class="sw" style="background:${SEAT[i]}"></span><span class="nm">${esc(s.name)}${s.host ? '<span class="tag">HOST</span>' : ''}${s.ai ? '<span class="tag">AI</span>' : ''}${s.you ? '<span class="tag you">YOU</span>' : ''}</span>`;
    const opts = document.createElement('div'); opts.className = 'opts';
    const mayEdit = s.you || s.ai;
    opts.append(mayEdit ? sel(FA_NAMES, s.faction, (v) => { s.faction = v; if (s.you && v !== 'random' && v !== faction) applySide(v); renderRoom(); }, 'Faction') : ro(FA_NAMES[s.faction]));
    if (fixedTeams) opts.append(ro('Team ' + (fixedTeams[i] + 1)));
    else if (n > 2) { const T = { '': 'No team' }; for (let k = 0; k < M.players; k++) T[k] = 'Team ' + (k + 1);
      opts.append(mayEdit ? sel(T, s.team == null ? '' : String(s.team), (v) => { s.team = v === '' ? null : +v; renderRoom(); }, 'Allies share vision and win together') : ro(s.team == null ? '–' : 'Team ' + (s.team + 1))); }
    if (s.ai) opts.append(sel(LV_NAMES, s.level, (v) => { s.level = v; }, 'Automaton skill'));
    else if (s.you) { const H = { 0: 'No handicap' }; for (let h = 5; h <= 50; h += 5) H[h] = `−${h}% health`; opts.append(sel(H, String(s.hc), (v) => { s.hc = +v; }, 'Handicap: your units have this much less health')); }
    else if (s.hc) opts.append(ro(`Handicap −${s.hc}%`));
    el.append(opts);
    if (s.ai) { const k = document.createElement('button'); k.className = 'kick'; k.textContent = '×'; k.title = k.ariaLabel = 'Remove ' + s.name;
      k.onclick = () => { room.slots.splice(i, 1); renameAIs(room.slots); renderRoom(); }; el.append(k); }
    box.append(el);
  });
  $('#addAI').disabled = n >= 6;
  $('#seatNote').textContent = n >= 6 ? 'Six commanders: the most a battle takes.' : '';
  // maps: the game's list; maps with fewer starts than seats can't be chosen
  const ul = $('#maps'); ul.innerHTML = '';
  for (const m of MAPS.filter((m) => !m.hidden)) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.innerHTML = `<span>${esc(m.name)}</span><span class="k">${kindOf(m)}</span>`;
    b.setAttribute('aria-pressed', String(m.id === room.map)); b.disabled = m.players < n;
    b.title = m.players < n ? `${m.name} is a map for ${m.players} players.` : m.desc;
    b.onclick = () => { room.map = m.id; room.mapAuto = false; renderRoom(); showPlate(m.id); };
    li.append(b); ul.append(li);
  }
  $('#mapKind').textContent = M.name + ' · ' + kindOf(M);
  $('#mapAuto').textContent = room.mapAuto ? 'The map follows the number of commanders until you pick one.' : M.fixed ? '' : 'A fresh map each game.';
  if (page === 'skirmish') showPlate(room.map);
  updatePlaySub();
}
function renameAIs(slots) { let k = 0; for (const s of slots) if (s.ai) s.name = 'Automaton ' + ROMAN[k++]; }
const SEAT = ['#c0392b', '#2e6fd8', '#3f9d4b', '#d9a21b', '#8e4fc2', '#1fa3a0'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function sel(opts, val, on, title) {
  const s = document.createElement('select'); s.className = 'field'; s.title = title || ''; s.ariaLabel = title || '';
  for (const [k, v] of Object.entries(opts)) { const o = document.createElement('option'); o.value = k; o.textContent = v; s.append(o); }
  s.value = val; s.onchange = () => on(s.value); return s;
}
const ro = (text) => Object.assign(document.createElement('span'), { className: 'ro', textContent: text });
function updatePlaySub() {
  const M = mapOf(room.map), foes = room.slots.length ? room.slots.filter((s) => !s.you).length : 1;
  $('#playSub').textContent = `Skirmish as the ${FA_NAMES[faction]} · ${M.name || 'Copperfen'} · ${foes ? foes + ' Automaton' + (foes > 1 ? 's' : '') : 'no opponent'}`;
}
let armed = 0;
function start() {
  const n = room.slots.length, M = mapOf(room.map), btn = $('#startBtn');
  if (n < 2) {
    if (!armed) { armed = setTimeout(() => { armed = 0; btn.classList.remove('armed'); btn.firstElementChild.textContent = 'Commence battle'; $('#soloWarn').hidden = true; }, 5000);
      btn.classList.add('armed'); btn.firstElementChild.textContent = 'No opponent! Click again to play alone'; $('#soloWarn').hidden = false; return; }
    clearTimeout(armed); armed = 0;
  }
  if (n > M.players) { roomSay(`${M.name} is a map for ${M.players} players.`); return; }
  if (n > 2 && !M.teams) { const t = room.slots.map((s) => s.team); if (t.every((x) => x != null && x === t[0])) { roomSay('Everyone is on the same team: put someone on another team (or no team).'); return; } }
  toast(`Prototype: here the battle would start on ${M.name}.`);
}
function roomSay(text, who = 'Club') { const log = $('#roomChat'); const d = document.createElement('div'); d.className = who === 'Club' ? 'club' : ''; d.innerHTML = `<b>${esc(who)}</b>${esc(text)}`; log.append(d); log.scrollTop = 1e6; if (who === 'Club') toast(text); }

// ---------------------------------------------------------------------------------------------------------- the map plate
function showPlate(id) {
  const plate = $('#plate');
  if (!id) { plate.classList.remove('on'); return; }
  plate.classList.add('on');
  const M = mapOf(id);
  $('#plateName').textContent = M.name; $('#plateKind').textContent = M.coop ? 'co-op' : kindOf(M);
  $('#plateDesc').textContent = M.desc;
  paintPlate($('#mapCv'), id);
}
function owners(id) {
  const M = mapOf(id);
  if (M.coop) return [0, 1];
  const n = room.slots.length, order = M.seats && M.seats[n];
  const out = []; if (order) order.forEach((startIdx, seat) => { out[startIdx] = seat; });
  return out;
}
let worker = null;
async function mapData(id) {
  if (mapCache.has(id)) return mapCache.get(id);
  const p = new Promise((res) => { const h = (e) => { if (e.data.t === 'map' && e.data.id === id) { worker.removeEventListener('message', h); res(e.data); } }; worker.addEventListener('message', h); worker.postMessage({ t: 'map', id }); });
  mapCache.set(id, p); return p;
}
async function paintPlate(cv, id) {
  const { paintMap, paintBlank } = await import('./ui/mapart.js');
  const M = mapOf(id);
  if (!worker || !M.fixed) { paintBlank(cv, M.blind ? 'Unexplored' : 'No picture'); cv.ariaLabel = 'No preview: the map is unexplored'; return; }
  const m = await mapData(id);
  if (m.none) { paintBlank(cv, 'No picture'); return; }
  paintMap(cv, m, { theme: M.theme, owners: owners(id) });
  cv.ariaLabel = `Map preview: ${m.starts.length} starts`;
}

// ---------------------------------------------------------------------------------------------------------- online
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => 'BA-' + Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
const cleanCode = (s) => s.toUpperCase().replace(/^BA-?/, '').replace(/[^A-Z0-9]/g, '').slice(0, 8);
function renderOnline() {
  $('#hosting').hidden = !room.hosting;
  const ul = $('#games'); ul.innerHTML = '';
  if (room.hosting) { const li = document.createElement('li'); li.innerHTML = `<span>${esc(room.name)} <span class="muted small">(${room.slots.length}/6) · yours</span></span>`;
    const b = Object.assign(document.createElement('button'), { className: 'btn small', textContent: 'Open' }); b.onclick = () => go('skirmish'); li.append(b); ul.append(li); }
  else ul.innerHTML = '<li class="list-empty" style="display:block">No engagements on this page yet. To play with a friend, one of you hosts and sends the other the game code or invite link.</li>';
}
function host() {
  ensureRoom(); room.name = $('#hostName').value.trim() || (me.name || 'Commander') + '’s game';
  room.hosting = true; room.code = ''; renderOnline();
  $('#inviteState').textContent = 'Opening your game to friends…'; $('#inviteCode').textContent = ''; $('#copyLink').disabled = true;
  setTimeout(() => { room.code = newCode(); $('#inviteState').textContent = 'Friends join with the code'; $('#inviteCode').textContent = room.code; $('#copyLink').disabled = false; }, 900);
}
function join() {
  const code = cleanCode($('#joinCode').value), st = $('#netStatus');
  st.className = 'status';
  if (code.length < 4) { st.textContent = 'A game code has five letters or digits, like BA-7K3QX.'; return; }
  st.textContent = `Looking for game BA-${code}…`;
  setTimeout(() => { st.className = 'status bad'; st.textContent = `No game with the code BA-${code} is open right now.`; }, 1600);
}

// ---------------------------------------------------------------------------------------------------------- co-op
const MISSIONS = {
  CX: { title: 'The Nightrail Run', map: 'Nightrail Junction', enemy: ['Nightrail Syndicate', '#a04be0'],
    levels: { casual: [6, 4], normal: [7, 3], hard: [7, 3], brutal: [9, 2] },
    goal: (L) => `Destroy <b>${L[0]}</b> Nightrail trains. The mission fails if <b>${L[1]}</b> get through.`,
    brief: ['The Nightrail Syndicate runs smuggled aether through the valley in armoured trains, from tunnel to tunnel, past the plateau you hold together.',
      'Wreck the engines before they reach the far tunnel. Each run is announced: which line, and from which side.',
      'Its two fortresses, the Nightrail Depot in the north and the Coaling Yard in the south, are too strong to storm. They send out raids, patrols along the tracks and engineers who fortify the lines.',
      'Your natural lies below the plateau on your side; the far bases are held by Syndicate outposts: clear one to take it.',
      'Twice a courier airship crosses the valley: bring it down for its strongbox.'] },
  CS: { title: 'The Siege of Bellwether', map: 'Bellwether Pass', enemy: ['Cinder Combine', '#ef7d1a'],
    levels: { casual: [25], normal: [22], hard: [21], brutal: [20] },
    goal: (L) => `Destroy the Colossus before it breaks Bellwether Keep. It marches in <b>${L[0]}</b> minutes.`,
    brief: ['The Cinder Combine is building a Colossus in its Cinderworks at the north end of the pass, to break Bellwether Keep at the south end. Castellan Brack’s garrison cannot stop it alone.',
      'While it is built, the Combine sends out errands that each make the final attack stronger: a ranging tower, convoys of armour and powder, a siphon rig, forward camps. Spoil them.',
      'When it is finished the Colossus walks the Causeway to the Keep. Destroy it before it breaks the walls.',
      'Combine raiders march on your bases now and then; the Cinderworks itself is too strong to storm.'] },
};
function renderCoop() {
  if (!coop.slots.length) coop.slots = [{ name: me.name || 'Commander', you: true, host: true, faction }];
  const box = $('#missions'); box.innerHTML = '';
  for (const [id, m] of Object.entries(MISSIONS)) {
    const b = document.createElement('button'); b.setAttribute('aria-pressed', String(id === coop.mission));
    b.innerHTML = `<span class="t">${m.title}</span><span class="s">${m.map} · against the ${m.enemy[0]}</span>`;
    b.onclick = () => { coop.mission = id; renderCoop(); showPlate(id); }; box.append(b);
  }
  const lv = $('#coopLevel'); lv.innerHTML = '';
  for (const k of ['casual', 'normal', 'hard', 'brutal']) { const b = document.createElement('button'); b.textContent = k[0].toUpperCase() + k.slice(1); b.setAttribute('aria-pressed', String(k === coop.level)); b.onclick = () => { coop.level = k; renderCoop(); }; lv.append(b); }
  const M = MISSIONS[coop.mission];
  $('#coopGoal').innerHTML = M.goal(M.levels[coop.level]);
  $('#coopEnemy').innerHTML = `Against the <i style="background:${M.enemy[1]}"></i>${M.enemy[0]}`;
  $('#coopBrief').innerHTML = M.brief.map((s) => `<li>${esc(s)}</li>`).join('');
  $('#coopCount').textContent = `${coop.slots.length} of 2 commanders`;
  const seats = $('#coopSeats'); seats.innerHTML = '';
  coop.slots.forEach((s, i) => {
    const el = document.createElement('div'); el.className = 'seat';
    el.innerHTML = `<span class="sw" style="background:${SEAT[i]}"></span><span class="nm">${esc(s.name)}${s.host ? '<span class="tag">HOST</span>' : ''}${s.ai ? '<span class="tag">AI</span>' : ''}${s.you ? '<span class="tag you">YOU</span>' : ''}</span>`;
    const opts = document.createElement('div'); opts.className = 'opts';
    opts.append(sel(FA_NAMES, s.faction, (v) => { s.faction = v; if (s.you && v !== 'random' && v !== faction) applySide(v); }, 'Faction'));
    el.append(opts);
    if (s.ai) { const k = document.createElement('button'); k.className = 'kick'; k.textContent = '×'; k.title = k.ariaLabel = 'Remove ' + s.name; k.onclick = () => { coop.slots.splice(i, 1); renderCoop(); }; el.append(k); }
    seats.append(el);
  });
  if (coop.slots.length < 2) { const el = document.createElement('div'); el.className = 'seat open'; el.innerHTML = `<span class="sw" style="background:transparent;border:1px dashed var(--line)"></span><span class="nm">Open seat</span><div class="opts"><span class="ro">a friend can join it, or an Automaton takes it when you begin</span></div>`; seats.append(el); }
  $('#coopAI').disabled = coop.slots.length >= 2;
  if (page === 'coop') showPlate(coop.mission);
}

// ---------------------------------------------------------------------------------------------------------- tutorial
const LESSONS = ['Mine coal', 'The camera', 'More Engineers', 'Tenement', 'Barracks', 'Aether Pump', 'Pump crew', 'Riflemen', 'Army', 'Royal Academy', 'Rocketeers', 'Attack'];
$('#lessons').innerHTML = LESSONS.map((l) => `<li>${l}</li>`).join('');

// ---------------------------------------------------------------------------------------------------------- codex
const ROLE = {
  rifleman: ['rocketeer, marksman, aircraft but the Dragon, wolf, casters', 'flamer, ironclad, walker, behemoth, splash'],
  flamer: ['rifleman, archer, thornspear, wolf', 'spider, walker, ironclad, boar, spitter, air'],
  rocketeer: ['walker, ironclad, behemoth, landship, towers', 'cheap infantry, wolf, spider, boar'],
  sniper: ['stormcaller, oracle, thornweaver, veilblade, glimmerwing', 'anything that reaches it'],
  spider: ['flamer, rocketeer, marksman, mortar, casters, workers', 'walker, thornspear, boar, ironclad'],
  walker: ['rifleman, archer, flamer, spider, wolf, all aircraft', 'rocketeer, ironclad, thornspear, lightning, venom'],
  ironclad: ['all light ground, walker', 'rocketeer, behemoth, venom spitter, every aircraft'],
  mortar: ['towers and buildings, standing clumps', 'everything that gets close, air'],
  archer: ['rocketeer, aircraft but the Dragon, wolf, spitter', 'flamer, ironclad, walker, thornspear, boar, behemoth'],
  sentinel: ['spider, walker, wolf, boar, spitter, rocketeer', 'flamer, ironclad, lightning, behemoth, air'],
  stormcaller: ['thornspear, flamer, walker, clumps behind a front line', 'wolf, spider, marksman, air'],
  veilblade: ['workers, casters, anything without a detector', 'everything once detected'],
  wolf: ['rocketeer, marksman, mortar, stormcaller, spider', 'flamer, rifleman, archer, thornspear, walker, boar'],
  boar: ['flamer, spider, rocketeer, wolf', 'thornspear, massed archers, ironclad, spitter, behemoth, air'],
  spitter: ['aircraft, flamer, boar; armour with Venom', 'rifleman, archer, thornspear, lightning'],
  thornweaver: ['supports; roots pin aircraft', 'everything alone'],
  behemoth: ['all light ground, walker, ironclad, boar, towers', 'rocketeer, stinger swarm, every aircraft, landship'],
};
const codexUnits = () => { const R = ROSTER[faction]; const rest = Object.keys(DATA.units).filter((k) => DATA.units[k].faction === faction && !R.includes(k) && !DATA.units[k].hidden); return [...R.filter((k) => DATA.units[k]), ...rest]; };
const cost = (c) => { if (!c) return ''; const n = faction === 'court' ? ['coal root', 'aetherium'] : ['coal', 'aether']; return [0, 1].filter((i) => c[i]).map((i) => c[i] + ' ' + n[i]).join(' \u00b7 ') || 'nothing'; };
function renderCodex() {
  for (const b of $$('#codexTabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === codexTab));
  const body = $('#codexBody');
  if (codexTab === 'units') {
    const list = codexUnits(); codexSel = Math.min(codexSel, list.length - 1);
    const id = list[codexSel], u = DATA.units[id] || {}, inLine = ROSTER[faction].includes(id), role = ROLE[id];
    body.innerHTML = `<ul class="roster">${list.map((k, i) => `<li><button data-unit="${i}" aria-pressed="${i === codexSel}"><span>${esc(DATA.units[k].name)}</span><span class="k">${DATA.units[k].hotkey || ''}</span></button></li>`).join('')}</ul>
      <div class="card"><div class="meta"><span>${(u.tags || []).join(' · ')}</span>${inLine ? (MODELLED.has(id) ? '' : '<span class="standin" title="This unit’s model is not made yet: a marked stand-in steps forward">stand-in model</span>') : '<span class="muted">not in the line-up</span>'}</div>
      <h2>${esc(u.name || id)}</h2><p class="lede">${esc(u.desc || '')}</p>
      <div class="stats"><div><b>${u.hp ?? '–'}</b><span>health</span></div><div><b>${u.armor ?? 0}</b><span>armour</span></div><div><b>${u.dmg ?? '–'}</b><span>damage</span></div><div><b>${u.range ?? '–'}</b><span>range</span></div>
        <div><b>${u.speed ?? '–'}</b><span>speed</span></div><div><b>${u.cd ?? '–'}</b><span>s / shot</span></div><div><b>${u.supply ?? 0}</b><span>supply</span></div><div><b>${u.time ?? '–'}</b><span>s to train</span></div></div>
      <p class="small muted">Costs ${cost(u.cost)}${u.targets ? ' · fires at ' + (u.targets === 'both' ? 'ground and air' : u.targets) : ''}${u.splash ? ' · splash ' + u.splash : ''}</p>
      ${role ? `<div class="vs"><div><b>Beats</b>${role[0]}</div><div><b>Loses to</b>${role[1]}</div></div>` : ''}</div>`;
    $$('[data-unit]', body).forEach((b) => (b.onclick = () => { codexSel = +b.dataset.unit; renderCodex(); const k = ROSTER[faction].indexOf(codexUnits()[codexSel]); if (S && k >= 0) S.selectCodex(k, clock()); }));
  } else if (codexTab === 'buildings') {
    const ids = Object.keys(DATA.buildings).filter((k) => DATA.buildings[k].faction === faction && DATA.buildings[k].buildable !== false);
    body.innerHTML = ids.map((k) => { const b = DATA.buildings[k]; return `<div class="set"><label><b>${esc(b.name)}</b> <span class="muted small">${b.hotkey || ''}</span></label><span class="muted small">${cost(b.cost)}</span>
      <span class="hint">${esc(b.desc || '')}${b.trains ? ' Trains: ' + b.trains.map((u) => (DATA.units[u] || {}).name || u).join(', ') + '.' : ''}</span></div>`; }).join('');
  } else if (codexTab === 'research') {
    const by = Object.entries(DATA.buildings).filter(([, b]) => b.faction === faction && b.research);
    body.innerHTML = by.map(([, b]) => `<h3>${esc(b.name)}</h3>` + b.research.map((r) => { const u = DATA.upgrades[r] || {}; return `<div class="set"><label>${esc(u.name || r)}</label><span class="muted small">${cost(u.cost)}</span><span class="hint">${esc(u.desc || '')}</span></div>`; }).join('')).join('');
  } else {
    const K = [['Ctrl+1–9', 'set a control group'], ['1–9 / Shift+1–9', 'select / add a group'], ['Ctrl+F1–F8, F1–F8', 'save / jump to a camera place'], ['`  (Ctrl+`)', 'next idle worker (all idle workers)'], ['Z', 'the whole army'], ['Tab', 'next unit type in the selection'], ['Q', 'select all of the same type'], ['Space', 'the last attack alert'], ['Backspace', 'home'], ['\\', 'top-down or oblique view'], ['Alt (held)', 'every health bar'], ['F10 or Esc', 'the Field Office menu'], ['?', 'this Codex, in battle'], ['F9', 'online link read-out'], ['Pause', 'pause (three per commander online)']];
    body.innerHTML = `<h3>Keys in battle</h3><table class="keys">${K.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      <h3>How a battle works</h3><p class="lede">Mine coal and pump aether, keep supply ahead of your army, and pick a doctrine. Armour takes a tenth off each hit per point; armour-piercing weapons and tag bonuses are how you answer it. Aircraft need anti-air; cloaked units need a detector.</p>
      <h3>Keys in this menu</h3><table class="keys">${[['Enter or P', 'Play'], ['O C T M S', 'Online, Co-op, Tutorial, Codex, Settings'], ['F', 'switch side'], ['Esc', 'back'], ['↑ ↓', 'move between entries']].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`;
  }
}

// ---------------------------------------------------------------------------------------------------------- settings
function renderSettings() {
  const body = $('#settingsBody'); body.innerHTML = '';
  for (const s of SETTINGS) {
    if (s.sep) { body.insertAdjacentHTML('beforeend', `<h3>${s.sep}</h3>`); continue; }
    const row = document.createElement('div'); row.className = 'set';
    row.innerHTML = `<label>${s.label}</label>`;
    if (s.range) { const r = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1, step: 0.05, value: setting(s.k) }); r.ariaLabel = s.label; if (s.vol) r.dataset.vol = s.vol;
      r.oninput = () => { store.set(s.k, r.value); syncVol(r); }; row.append(r); }
    else if (s.act === 'fullscreen') { const b = Object.assign(document.createElement('button'), { className: 'btn small', textContent: document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen' });
      b.onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else { await root.requestFullscreen(); if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock().catch(() => {}); } } catch { toast('Fullscreen was blocked by the browser.'); } renderSettings(); }; row.append(b); }
    else { const seg = document.createElement('div'); seg.className = 'seg'; seg.setAttribute('role', 'group'); seg.ariaLabel = s.label;
      for (const [v, l] of s.opts) { const b = document.createElement('button'); b.textContent = l; b.setAttribute('aria-pressed', String(setting(s.k) === v));
        b.onclick = () => { store.set(s.k, v); applySetting(s); renderSettings(); }; seg.append(b); }
      row.append(seg); }
    if (s.hint) row.insertAdjacentHTML('beforeend', `<span class="hint">${s.hint}</span>`);
    body.append(row);
  }
}
function applySetting(s) {
  if (s.k === 'ba_ui') root.style.setProperty('--ui', setting('ba_ui'));
  if (s.k === 'ba_reduce') root.classList.toggle('reduced', reducedMotion());
  if (s.k === 'ba_music') syncMusic();
  if (s.reload) toast('Quality applies when the page is loaded again.');
}
function syncVol(src) { for (const r of $$(`input[data-vol="${src.dataset.vol}"]`)) if (r !== src) r.value = src.value; }
function syncMusic() { const on = setting('ba_music') === '1'; $('#musicBtn').textContent = on ? 'Music on' : 'Music off'; $('#musicBtn').setAttribute('aria-pressed', String(on)); }

// ---------------------------------------------------------------------------------------------------------- wiring
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); go(g.dataset.go); return; }
  if (e.target.closest('[data-back]')) { back(); return; }
  const sd = e.target.closest('[data-side]'); if (sd && sd.dataset.side !== faction) applySide(sd.dataset.side);
  const tab = e.target.closest('#codexTabs [data-tab]'); if (tab) { codexTab = tab.dataset.tab; renderCodex(); if (codexTab === 'units' && S) { const k = ROSTER[faction].indexOf(codexUnits()[codexSel]); if (k >= 0) S.selectCodex(k, clock()); } }
});
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'range';
  if (e.key === 'Escape') { if (typing) document.activeElement.blur(); else back(); e.preventDefault(); return; }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'f') { applySide(faction === 'concord' ? 'court' : 'concord'); return; }
  if (page === 'home') {
    const to = { p: 'skirmish', o: 'online', c: 'coop', t: 'tutorial', m: 'codex', s: 'settings' }[k];
    if (to) { go(to); return; }
  }
  if (page === 'codex' && codexTab === 'units' && (k === 'arrowdown' || k === 'arrowup' || k === 'arrowleft' || k === 'arrowright') && document.activeElement.closest('.roster')) {
    const n = codexUnits().length, d = k === 'arrowdown' ? 2 : k === 'arrowup' ? -2 : k === 'arrowright' ? 1 : -1;
    codexSel = (codexSel + d + n) % n; renderCodex(); $(`[data-unit="${codexSel}"]`).focus(); const j = ROSTER[faction].indexOf(codexUnits()[codexSel]); if (S && j >= 0) S.selectCodex(j, clock()); e.preventDefault(); return;
  }
  if (k === 'arrowdown' || k === 'arrowup') {
    // move along the page's buttons in reading order
    const list = $$(`#p-${page} button:not(:disabled), #p-${page} input, #p-${page} select`).filter((b) => b.offsetParent);
    const i = list.indexOf(document.activeElement); const j = i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + (k === 'arrowdown' ? 1 : -1)));
    if (list[j]) { list[j].focus(); e.preventDefault(); }
  }
});
$('#nameInput').value = me.name;
$('#nameInput').addEventListener('change', (e) => { me.name = e.target.value.trim(); store.set('ba_name', me.name); for (const s of [...room.slots, ...coop.slots]) if (s.you) s.name = me.name || 'Commander'; });
$('#nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('#musicVol').value = setting('ba_vol_music');
$('#musicVol').addEventListener('input', (e) => { store.set('ba_vol_music', e.target.value); syncVol(e.target); });
$('#musicBtn').onclick = () => { store.set('ba_music', setting('ba_music') === '1' ? '0' : '1'); syncMusic(); };
syncMusic();
$('#addAI').onclick = () => { if (room.slots.length >= 6) return; room.slots.push({ name: '', ai: true, level: 'normal', faction: faction === 'concord' ? 'court' : 'concord', team: null }); renameAIs(room.slots); renderRoom(); };
$('#startBtn').onclick = start;
$('#roomChatIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.value.trim()) { roomSay(e.target.value.trim(), me.name || 'Commander'); e.target.value = ''; } });
$('#lobbyChatIn').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.value.trim()) { const log = $('#lobbyChat'); log.insertAdjacentHTML('beforeend', `<div><b>${esc(me.name || 'Commander')}</b>${esc(e.target.value.trim())}</div>`); e.target.value = ''; } });
$('#hostBtn').onclick = host;
$('#unhost').onclick = () => { room.hosting = false; room.code = ''; renderOnline(); };
$('#joinBtn').onclick = join;
$('#joinCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
$('#copyLink').onclick = async () => { const link = location.href.split('#')[0] + '#join=' + room.code.slice(3); try { await navigator.clipboard.writeText(link); $('#copyLink').textContent = 'Copied!'; } catch { prompt('Invite link:', link); } };
$('#coopAI').onclick = () => { if (coop.slots.length < 2) { coop.slots.push({ name: 'Automaton I', ai: true, faction: 'random' }); renderCoop(); } };
$('#coopStart').onclick = () => { if (coop.slots.length < 2) { coop.slots.push({ name: 'Automaton I', ai: true, faction: 'random' }); renderCoop(); }
  toast(`Prototype: here ${MISSIONS[coop.mission].title} would begin (${coop.level}).`); };
$('#tutStart').onclick = () => toast('Prototype: here the tutorial would begin on the Training Grounds.');
const openBig = async () => { const id = page === 'coop' ? coop.mission : room.map; $('#bigmap').classList.add('on'); await paintPlate($('#bigCv'), id); };
$('#mapCv').onclick = openBig;
$('#mapCv').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { openBig(); e.preventDefault(); } });
$('#bigmap').onclick = () => $('#bigmap').classList.remove('on');
// an invite link opens the Online page with its code
if (location.hash.startsWith('#join=')) { $('#joinCode').value = 'BA-' + cleanCode(location.hash.slice(6)); setTimeout(() => { go('online'); join(); }, 300); }

// the game's map list, from the worker that also paints them
try {
  worker = new Worker('ui/mapworker.js');
  worker.addEventListener('message', (e) => { if (e.data.t === 'list') { MAPS = e.data.maps; if (page === 'skirmish') renderRoom(); updatePlaySub(); } });
  worker.addEventListener('error', () => { worker = null; });
  worker.postMessage({ t: 'list' });
} catch { worker = null; }

// for tools: drive the page without a clock of its own
window.MENU = { go, back, side: applySide, frame(t) { now = t; if (S) S.frame(t); uiTick(t); }, get S() { return S; }, get page() { return page; },
  codex(i) { codexSel = i; renderCodex(); const k = ROSTER[faction].indexOf(codexUnits()[codexSel]); if (S && k >= 0) S.selectCodex(k, clock()); },
  ready: false };
boot().then(() => { window.MENU.ready = true; });
