// Builds the fixed maps for the menu's map pictures, off the page's thread: the game's own map builder
// (sim_bundle.js, SIM.build_fixed_map), so the picture is the map that will be played. Answers
//   {t: 'list'}       -> {t: 'list', maps: [{id, name, players, desc, theme, fixed, teams, hidden, coop, blind, size, seats}]}
//   {t: 'map', id}    -> {t: 'map', id, size, terrain (Uint8Array), level (Uint8Array), starts, bases, spires, relics, res}
self.window = self;
importScripts('../../../data.js', '../../../sim_bundle.js');
const SIM = self.SIM;
self.onmessage = (e) => {
  const m = e.data;
  if (m.t === 'list') {
    const maps = Object.keys(SIM.MAPS).map((id) => { const M = SIM.MAPS[id];
      return { id, name: M.name, players: M.players, desc: M.desc || '', theme: M.theme || 'wild', fixed: !!M.fixed, teams: !!M.team_map,
        hidden: !!M.hidden, coop: !!M.coop, blind: !!M.blind, size: M.size, seats: M.seats || null, fixedTeams: M.teams || null }; });
    self.postMessage({ t: 'list', maps });
  } else if (m.t === 'map') {
    const M = SIM.MAPS[m.id];
    if (!M || !M.fixed) { self.postMessage({ t: 'map', id: m.id, none: true }); return; }
    try {
      const gm = SIM.build_fixed_map(m.id), S = M.size;
      const terrain = new Uint8Array(gm.terrain), level = new Uint8Array(gm.level);
      self.postMessage({ t: 'map', id: m.id, size: S, terrain, level, starts: gm.starts.map(([x, y]) => [x + 2, y + 2]),
        bases: gm.bases.map(([x, y], k) => [x, y, gm.tags[k]]), spires: (gm.spires || []).map(([x, y]) => [x + 1, y + 1]),
        relics: (gm.relics || []).map(([x, y]) => [x + 1, y + 1]), res: gm.res.map(([kind, x, y, w, h]) => [kind === 'vent' ? 1 : 0, x, y, w, h]) });
    } catch (err) { self.postMessage({ t: 'map', id: m.id, none: true, err: String(err) }); }
  }
};
