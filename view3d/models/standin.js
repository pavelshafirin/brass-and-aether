// A stand-in model, made from a kind's data (radius, size, air), for every kind that has no model file yet.
// Its own module, with no imports, so a bake worker can build one as well as the page.
// A kind without a model is drawn as a team-coloured capsule (units; aircraft hover) or a stone block with a broad band of
// team paint and a team-painted roof (buildings), of the kind's own size, its front marked by a nose: a game with every
// kind runs before every model exists.
export function standIn(id, d, bld) {
  d = d || {};
  const r = Math.max(0.15, d.radius || 0.35), size = d.size || 2, air = !!(d.air || (d.tags || []).includes('air'));
  const h = bld ? Math.min(2.6, 0.35 * size + 0.4) : Math.min(2.2, 0.5 + r * 1.3), stride = Math.max(0.4, r * 2);
  const cls = bld ? (size <= 2 ? 'building-small' : 'building-large') : r < 0.35 ? 'infantry' : r < 0.7 ? 'medium' : 'large';
  return {
    meta: { id: 'stand-' + id, name: 'stand-in for ' + id, kind: bld ? 'building' : 'unit', class: cls, radius: bld ? size / 2 : r, height: h, stride, size: bld ? size : undefined,
      air,
      clips: { idle: { dur: 2, loop: true, frames: 8 }, walk: { dur: 0.6, loop: true, frames: 8, dist: stride }, attack: { dur: 0.4, loop: true, frames: 8 }, death: { dur: 0.8, loop: false, frames: 8 }, work: { dur: 1, loop: true, frames: 8 } } },
    pose(P, clip, phase) {
      const b = P.B.body, w = Math.PI * 2 * phase;
      if (clip === 'walk') { b.position.y += 0.03 * Math.abs(Math.sin(w)); b.rotation.z = 0.05 * Math.sin(w); }
      else if (clip === 'attack') b.position.z -= 0.04 * Math.max(0, Math.cos(w));
      else if (clip === 'death') { b.rotation.z = 1.3 * phase; b.position.y -= h * 0.3 * phase; }
    },
    build(K, { lod }) {
      K.bone('body');
      if (bld) {
        const w = size - 0.36;
        K.mesh(K.box(w, h * 0.75, w, lod ? 0 : 0.04), K.M.stone(), { bone: 'body', pos: [0, h * 0.375, 0] });
        // (the roof and a broad band in the owner's colour: a stand-in must say whose it is from the game camera)
        K.mesh(K.box(w + 0.02, h * 0.22, w + 0.02, 0), K.M.paint(), { bone: 'body', pos: [0, h * 0.58, 0] });
        K.mesh(K.cone(w * 0.72, h * 0.3, 4), K.M.paint(), { bone: 'body', pos: [0, h * 0.9, 0], rot: [0, Math.PI / 4, 0] });
        K.mesh(K.box(w * 0.3, h * 0.4, 0.06, 0), K.M.wood(), { bone: 'body', pos: [0, h * 0.2, w / 2 + 0.02] });
      } else {
        K.mesh(K.lathe([[0, 0], [r * 0.8, 0.02], [r, h * 0.25], [r, h * 0.6], [r * 0.7, h * 0.92], [0, h]], [12, 8, 5][lod]), K.M.paint(), { bone: 'body' });
        K.mesh(K.box(r * 0.5, h * 0.18, r * 0.7, 0), K.M.darkIron(), { bone: 'body', pos: [0, h * 0.7, r * 0.75] });
      }
    },
  };
}
