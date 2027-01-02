// A material and helper sampler, to check the stage's lighting. Not part of the demo.
export const meta = { id: 'test', name: 'Kit sampler', kind: 'unit', stride: 1 };
export function build(K, { team }) {
  const root = new K.THREE.Group(), M = K.M;
  const mats = [M.brass(), M.copper(), M.steel(), M.iron(), M.plate({ rep: [1, 1] }), M.paint(team), M.brick({ rep: [2, 1] }), M.stone(), M.slate({ rep: [2, 2] }), M.wood(), M.bark(), M.leaf(), M.moss(), M.fur(), M.bone(), M.glow(K.PAL.fire, 3)];
  mats.forEach((m, i) => { const x = (i % 4 - 1.5) * 0.9, z = (Math.floor(i / 4) - 1.5) * 0.9;
    K.mesh(i % 2 ? K.box(0.6, 0.6, 0.6, 0.04) : K.ball(0.32, 32, 20), m, { pos: [x, 0.34, z], parent: root }); });
  K.mesh(K.loft([{ p: [0, 1.0, -0.6], r: 0.05 }, { p: [0, 1.15, -0.3], rx: 0.22, ry: 0.18 }, { p: [0, 1.2, 0.2], rx: 0.26, ry: 0.22, n: 3 }, { p: [0, 1.1, 0.6], r: 0.1 }]), M.fur(), { parent: root });
  K.mesh(K.gear(0.3, 0.24, 12, 0.08, 0.06), M.brass(), { pos: [1.2, 1.2, 0], parent: root });
  const smoke = K.puffs({ count: 14, life: 2.5, origin: [-1.2, 1.0, 0], vel: [0.1, 0.7, 0], spread: 0.15, size: [0.15, 0.7], color: 0x444444, color2: 0x999999, alpha: 0.7 });
  root.add(smoke.object);
  return { root, update(t, st) { smoke.update(t); } };
}
