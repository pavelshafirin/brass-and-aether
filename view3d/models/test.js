// A kit and rig sampler for checking the pipeline (every material, a turning arm, a skinned hose, leaf cards, a lamp,
// an aimed turret). Not part of the game.
export const meta = {
  id: 'test', name: 'Kit sampler', kind: 'unit', faction: 'concord', class: 'large', radius: 1.1,
  clips: { idle: { dur: 2, loop: true }, walk: { dur: 1, loop: true }, attack: { dur: 0.5, loop: true }, death: { dur: 1.2, loop: false } },
  aim: ['turret'],
  // a gun that pitches on the turret (a second driver under the first), a variant part, a socket
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0] }, { bone: 'wheelL', channel: 'trackL', axis: [1, 0, 0], rate: 1 / 0.12 }, { bone: 'wheelR', channel: 'trackR', axis: [1, 0, 0], rate: 1 / 0.12 }],
  variants: ['rails'],
  // two tread belts whose links scroll with each side's distance travelled (K.M.tread), a front wheel on each turning with them
  channels: ['trackL', 'trackR'], treadRate: 1,
};
// a belt round two wheels of radius r, centres len apart along z, w wide: v is the distance along the belt in tiles,
// increasing forward along the ground run
function belt(K, len, r, w, seg) {
  const P = [], UV = [], I = [], pts = [];
  const arc = (cz, a0, n) => { for (let i = 0; i <= n; i++) { const a = a0 + i / n * Math.PI; pts.push([cz + Math.sin(a) * r, r - Math.cos(a) * r]); } };
  arc(len / 2, 0, seg); arc(-len / 2, Math.PI, seg); pts.push(pts[0]);
  let d = 0;
  pts.forEach((p, i) => { if (i) d += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); for (const s of [-1, 1]) { P.push(s * w / 2, p[1], p[0]); UV.push(s < 0 ? 0 : 1, d); } });
  for (let i = 0; i + 1 < pts.length; i++) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new K.THREE.BufferGeometry(); g.setAttribute('position', new K.THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new K.THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
export function build(K, { lod }) {
  const M = K.M;
  K.bone('body', { pos: [0, 0.4, 0] });
  K.bone('arm', { parent: 'body', pos: [0.5, 0.4, 0] });
  K.bone('turret', { parent: 'body', pos: [-0.4, 0.45, 0] });
  const mats = [M.brass(), M.copper(), M.steel(), M.iron(), M.plate({ rep: [1, 1] }), M.paint(), M.brick({ rep: [2, 1] }), M.stone(), M.slate({ rep: [2, 2] }), M.wood(), M.bark(), M.leaf(), M.moss(), M.fur(), M.bone(), M.glow(K.PAL.fire, 3)];
  mats.forEach((m, i) => { const x = (i % 4 - 1.5) * 0.45, z = (Math.floor(i / 4) - 1.5) * 0.45;
    K.mesh(i % 2 ? K.box(0.3, 0.3, 0.3, 0.03) : K.ball(0.16, K.seg(24), K.seg(16)), m, { bone: 'body', pos: [x, -0.24, z] }); });
  K.mesh(K.cyl(0.05, 0.05, 0.5, K.seg(12)), M.steel(), { bone: 'arm', pos: [0.25, 0, 0], rot: [0, 0, Math.PI / 2] });
  K.mesh(K.box(0.25, 0.12, 0.4, 0.02), M.paint(), { bone: 'turret' });
  K.bone('gun', { parent: 'turret', pos: [0, 0, 0.15] });
  K.mesh(K.cyl(0.03, 0.03, 0.4, 8), M.darkIron(), { bone: 'gun', pos: [0, 0, 0.2], rot: [Math.PI / 2, 0, 0] });
  K.mesh(K.box(0.05, 0.05, 0.3, 0), M.brass(), { bone: 'turret', pos: [0.16, 0.05, 0.05], variant: 'rails' });
  K.socket('hook', { bone: 'gun', pos: [0, 0, 0.42] });
  for (const [sd, x] of [['L', 0.86], ['R', -0.86]]) {
    K.mesh(belt(K, 0.9, 0.13, 0.16, K.seg(10)), M.tread(sd, { side: 'double' }), { bone: 'body', pos: [x, -0.4, 0] });
    K.bone('wheel' + sd, { parent: 'body', pos: [x, -0.27, 0.45] });
    K.mesh(K.cyl(0.11, 0.11, 0.12, K.seg(12)), M.iron(), { bone: 'wheel' + sd, rot: [0, 0, Math.PI / 2] });
    K.mesh(K.box(0.125, 0.2, 0.03, 0), M.brass(), { bone: 'wheel' + sd });
  }
  // a hose from the body to the arm's tip, bending with the arm
  const pts = [[0.3, 0.75, 0.1], [0.55, 0.9, 0.12], [0.8, 0.85, 0.1], [1.0, 0.8, 0.05]];
  K.skin(K.tube(pts, 0.025, { seg: 16, radial: 6 }), M.rubber(), (i, x) => { const k = K.clamp((x - 0.45) / 0.4); return { body: 1 - k, arm: k }; });
  K.cards([{ p: [-0.5, 1.1, -0.4], s: 0.6 }, { p: [-0.3, 1.2, -0.5], s: 0.5 }], M.leaves(), { bone: 'body', center: [-0.4, 1.1, -0.45], radius: 0.4 });
  K.mesh(K.ball(0.06), M.lamp(), { bone: 'body', pos: [0, 0.5, 0.5] });
  K.light({ bone: 'body', pos: [0, 0.5, 0.55], color: K.PAL.lamp, size: 0.4 });
  K.emit('smoke', { bone: 'body', pos: [0, 0.6, -0.4], rate: { idle: 2, walk: 4 } });
}
export function pose(P, clip, phase, o) {
  const B = P.B, TAU = Math.PI * 2;
  if (clip === 'walk') { B.body.position.y += 0.05 * Math.abs(Math.sin(phase * TAU)); B.arm.rotation.z = 0.6 * Math.sin(phase * TAU); }
  else if (clip === 'attack') { B.arm.rotation.z = -0.8 * Math.sin(phase * TAU); }
  else if (clip === 'death') { B.body.rotation.z = 1.2 * P.K.smooth(phase); B.body.position.y -= 0.3 * phase; }
  else B.arm.rotation.z = 0.2 * Math.sin(phase * TAU);
}
