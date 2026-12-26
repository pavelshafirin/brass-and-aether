// What the pages say: the places, the lessons, the missions, the units' roles. The numbers (costs, health, damage)
// come from the game's own data.json at load, so they always match play.
export const PLACES = {
  home: { name: 'Wealdmere Vale', line: 'The border: the Concord’s works on the ridge, the Court’s old wood across the river.' },
  skirmish: { page: 'Skirmish', name: { concord: 'The Commander’s Knoll', court: 'The War-Glade' }, line: { concord: 'Old watch-stones on a rise mid-valley: you can see both sides from here.', court: 'Where the Court’s warriors gather at the war-stone before the Glade Court.' }, key: '1' },
  online: { page: 'Online', name: { concord: 'The Telegraph Office', court: 'The Moonwell' }, line: { concord: 'The wires run from here down the valley and away: send for a friend.', court: 'Speak into the pool and the moon carries it to whoever listens.' }, key: '2' },
  coop: { page: 'Co-op', name: 'Nightrail Cutting', line: { concord: 'Where the Syndicate’s trains come out of the hill. Two commanders, one line to break.', court: 'From the trees across the river the wood watches the trains come out of the hill. Two commanders, one line to break.' }, key: '3' },
  tutorial: { page: 'Tutorial', name: { concord: 'The Drill Yard', court: 'The Training Ring' }, line: { concord: 'Where every recruit of the Concord learns to hold a line.', court: 'Inside the standing stones the young of the Court learn the spear and the bow.' }, key: '4' },
  codex: { page: 'Codex', name: 'Muster of the Vale', line: 'Walk the lines and meet every unit, building and research.', key: '5' },
  settings: { page: 'Settings', name: { concord: 'The Engineers’ Workshop', court: 'The Oracle’s Loom' }, line: { concord: 'Gauges, governors and a good lamp: tune the machine.', court: 'Every thread a choice: the Oracle weaves the wood’s ways to your liking.' }, key: '6' },
};
export const ORDER = ['skirmish', 'online', 'coop', 'tutorial', 'codex', 'settings'];
export const FA = { concord: 'Brass Concord', court: 'Verdant Court', random: 'Random' };
// (the Codex also shows the co-op missions' enemies and the vale's old buildings)
export const FA_ALL = Object.assign({ syndicate: 'The Syndicate', neutral: 'Of the vale' }, FA);
export const LEVELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard', cheater: 'Cheater (+20% income)' };
export const COLORS = ['#c0392b', '#2e6fd8', '#3f9d4b', '#d9a21b', '#8e4fc2', '#1fa3a0'];
export const LESSONS = [
  ['Mine coal', 'Send your Engineers to the coal seam.'], ['The camera', 'Scroll, zoom and jump home.'], ['More Engineers', 'Train workers at the Town Hall.'],
  ['Tenement', 'Build housing to raise your supply.'], ['Barracks', 'Raise a regiment hall.'], ['Aether Pump', 'Tap a vent for aether.'], ['Pump crew', 'Put Engineers on the pump.'],
  ['Riflemen', 'Train your first infantry.'], ['Army', 'Gather a force and group it.'], ['Royal Academy', 'Unlock the specialists.'], ['Rocketeers', 'Train the anti-armour troops.'], ['Attack', 'Take the Court’s outpost.'],
];
export const MISSIONS = [
  { id: 'CX', title: 'The Nightrail Run', enemy: 'Nightrail Syndicate', map: 'Nightrail Valley',
    brief: ['The Syndicate runs smuggled aether through the valley in armoured trains, from tunnel to tunnel, past the plateau you hold together.',
      'Wreck the engines before they reach the far tunnel. Each run is announced: which line, and from which side.',
      'Its two fortresses send raids up onto your plateau, patrols along the tracks and engineers who fortify the lines.',
      'Twice a courier airship crosses the valley: bring it down for its strongbox.'],
    levels: { casual: ['Casual', 'Wreck 6 trains; you lose if 4 escape. Gentler raids.'], normal: ['Normal', 'Wreck 7 trains; you lose if 3 escape.'],
      hard: ['Hard', 'Wreck 7 trains; you lose if 3 escape. Armoured escorts, researched raiders.'], brutal: ['Brutal', 'Wreck 9 trains; you lose if 2 escape. Four patrols, fortified lines.'] } },
  { id: 'CS', title: 'The Siege of Bellwether', enemy: 'Cinder Combine', map: 'Bellwether Pass',
    brief: ['The Cinder Combine is building a Colossus in the Cinderworks below Bellwether Pass, and its war camps are closing on the old star fort.',
      'Hold the Keep with Castellan Brack’s garrison, run his errands across the pass, and stop the Colossus before it walks.'],
    levels: { casual: ['Casual', 'Slower works, smaller camps.'], normal: ['Normal', 'The siege as written.'], hard: ['Hard', 'Faster works, stronger camps.'], brutal: ['Brutal', 'The Colossus comes early and angry.'] } },
];
// what each unit is for (the game's "Unit roles and counters" table, AGENTS.md; dev/duel.js roles checks it)
export const ROLES = {
  engineer: 'Worker: mines coal and aether, builds and repairs machines', rifleman: 'Core ranged infantry, anti-air', flamer: 'Anti-infantry splash',
  rocketeer: 'Anti-armour, anti-building', surgeon: 'Support: heals infantry nearby', sniper: 'Range-11 caster killer (Snipe)', spider: 'Fast raider, anti-infantry melee',
  walker: 'Armoured skirmisher, mobile anti-air', ironclad: 'Main battle tank, splash', mortar: 'Siege, range 11', gyro: 'Air raider; Sky Rockets against aircraft',
  dropship: 'Transport: carries 8 supply of ground units', dreadnought: 'Capital airship', balloon: 'Detector', mite: 'Tiny biting automaton from a Skywatch Aerostat',
  landship: 'Boss: siege and tank', sprig: 'Worker: drinks Aetherium, becomes the Court’s buildings', archer: 'Core ranged, fast, anti-air', sentinel: 'Line holder, bonus vs machines and beasts',
  oracle: 'Support: wall, heal, mark', stormcaller: 'Area burst (lightning, light piercing)', thornweaver: 'Crowd control: roots and blight', veilblade: 'Cloaked assassin',
  wolf: 'Fast swarm raider', boar: 'Armoured charger', spitter: 'Ranged anti-air and anti-armour', swarm: 'Air melee, pierces all armour', roc: 'Air superiority, diving raider',
  glimmerwing: 'Air siege, range 9', behemoth: 'Capital beast: splash, siege, tank', duskowl: 'Detector and transport', dragon: 'Boss: flying splash',
};
export const MATCH = {
  rifleman: [['rocketeer', 'sniper', 'wolf', 'gyro'], ['flamer', 'ironclad', 'walker', 'behemoth']], flamer: [['rifleman', 'archer', 'sentinel', 'wolf'], ['spider', 'walker', 'ironclad', 'boar']],
  rocketeer: [['walker', 'ironclad', 'behemoth', 'landship'], ['rifleman', 'wolf', 'spider', 'boar']], sniper: [['stormcaller', 'oracle', 'thornweaver', 'veilblade'], ['spider', 'wolf']],
  spider: [['flamer', 'rocketeer', 'sniper', 'mortar'], ['walker', 'sentinel', 'boar', 'ironclad']], walker: [['rifleman', 'archer', 'flamer', 'spider', 'wolf'], ['rocketeer', 'ironclad', 'sentinel', 'spitter']],
  ironclad: [['rifleman', 'flamer', 'archer', 'walker'], ['rocketeer', 'behemoth', 'spitter', 'gyro']], mortar: [['tower', 'cannontower', 'thornspitter'], ['spider', 'wolf', 'gyro']],
  gyro: [['flamer', 'ironclad', 'mortar', 'swarm'], ['rifleman', 'walker', 'archer', 'roc']], dreadnought: [['ironclad', 'boar', 'behemoth'], ['roc', 'gyro', 'walker', 'spitter']],
  archer: [['rocketeer', 'wolf', 'spitter', 'gyro'], ['flamer', 'ironclad', 'walker', 'sentinel']], sentinel: [['spider', 'walker', 'wolf', 'boar'], ['flamer', 'ironclad', 'stormcaller', 'behemoth']],
  stormcaller: [['sentinel', 'flamer', 'walker'], ['wolf', 'spider', 'sniper']], veilblade: [['engineer', 'sprig', 'oracle', 'stormcaller'], ['balloon', 'watchtower']],
  wolf: [['rocketeer', 'sniper', 'mortar', 'stormcaller'], ['flamer', 'rifleman', 'archer', 'walker']], boar: [['flamer', 'spider', 'rocketeer', 'wolf'], ['sentinel', 'archer', 'ironclad', 'spitter']],
  spitter: [['gyro', 'roc', 'flamer', 'boar'], ['rifleman', 'archer', 'sentinel', 'stormcaller']], swarm: [['ironclad', 'mortar', 'behemoth', 'landship'], ['rifleman', 'archer', 'walker']],
  roc: [['gyro', 'dreadnought', 'glimmerwing', 'swarm'], ['rifleman', 'archer', 'walker', 'spitter']], glimmerwing: [['tower', 'thornspitter', 'ironclad'], ['rifleman', 'archer', 'walker', 'spitter']],
  behemoth: [['rifleman', 'walker', 'ironclad', 'boar'], ['rocketeer', 'swarm', 'gyro', 'landship']],
};
export const KEYS = [
  ['Left-click / drag', 'select'], ['Right-click', 'move, attack, mine, repair'], ['A', 'attack-move'], ['S', 'stop'], ['H', 'hold position'], ['B', 'build (with workers)'],
  ['Ctrl + 1–9', 'set a group'], ['1–9', 'recall a group'], ['Shift + 1–9', 'add to a group'], ['Double-click', 'select all of a type'],
  ['Arrows / screen edge / middle-drag', 'scroll'], ['Wheel', 'zoom'], ['Space', 'last attack alert'], ['Backspace', 'home'], ['F1–F8 / Ctrl + F1–F8', 'camera places'],
  ['`', 'next idle worker'], ['Z', 'whole army'], ['Tab', 'next unit type’s abilities'], ['Q', 'all of the selected types'], ['F10 / Esc', 'menu'], ['Enter', 'chat'], ['\\', 'top-down / oblique view'],
];
