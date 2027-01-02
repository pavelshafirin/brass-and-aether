// A broad-leaved tree for the demo's scenery: a trunk with root flares that forks into boughs, branches and twigs,
// carrying leaf-sprig cards (K.foliage). makeTree(K, seed) gives a new one for each seed.
export const meta = { id: 'tree', name: 'Oak', kind: 'building', faction: 'neutral' };
export function makeTree(K, seed, o = {}) {
  const THREE = K.THREE, V = THREE.Vector3, R = K.rng(seed), TAU = Math.PI * 2, lerp = K.lerp;
  const bark = new THREE.Group(), cards = [], barkM = K.M.bark({ rep: [2, 1] }), twigM = K.M.bark({ rep: [1, 1], color: 0x4f3f2e });
  const H = o.height || 2.2 + R() * 0.9, r0 = 0.25 + R() * 0.09, lean = [(R() - 0.5) * 0.5, (R() - 0.5) * 0.5], maxDepth = o.depth === undefined ? 3 : o.depth;
  const tp = (k) => new V(lean[0] * k * k + Math.sin(k * 3 + seed) * 0.07, H * k, lean[1] * k * k + Math.cos(k * 2.3 + seed) * 0.07);
  // the trunk: flared at the foot, a slight bend, thinner toward the fork
  const tr = [[0, 1.75], [0.05, 1.32], [0.13, 1.1], [0.3, 0.98], [0.55, 0.9], [0.8, 0.84], [1, 0.8]];
  K.mesh(K.loft(tr.map(([k, r]) => ({ p: tp(k).toArray(), r: r0 * r, twist: k * 0.6 })), { up: [0, 0, 1], seg: 12, uRep: 2, vRep: 0.8 }), barkM, { parent: bark });
  for (let i = 0; i < 5; i++) {                                    // roots running out from the foot
    const a = i / 5 * TAU + R() * 0.8, c = Math.cos(a), s = Math.sin(a), L = 0.8 + R() * 0.7;
    K.mesh(K.loft([{ p: [c * r0 * 0.5, 0.5, s * r0 * 0.5], r: r0 * 0.4 }, { p: [c * r0 * 1.5, 0.16, s * r0 * 1.5], rx: r0 * 0.3, ry: r0 * 0.36 }, { p: [c * r0 * (1.5 + L), 0.02, s * r0 * (1.5 + L)], r: r0 * 0.16 }, { p: [c * r0 * (2.3 + L), -0.06, s * r0 * (2.3 + L)], r: r0 * 0.05 }], { seg: 6, uRep: 1, vRep: 1 }), barkM, { parent: bark });
  }
  const perp = (d) => { const a = Math.abs(d.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0); return new V().crossVectors(d, a).normalize(); };
  function branch(p0, dir, len, rad, depth) {
    const n = depth < 2 ? 4 : 3, pts = [p0.clone()], d = dir.clone().normalize(), up = perp(d);
    let p = p0.clone();
    for (let i = 1; i <= n; i++) {
      d.x += (R() - 0.5) * 0.4; d.z += (R() - 0.5) * 0.4; d.y += (R() - 0.5) * 0.3 + (depth >= 2 ? -0.07 : 0.05); d.normalize();
      p = p.clone().addScaledVector(d, len / n); pts.push(p);
    }
    K.mesh(K.loft(pts.map((q, i) => ({ p: q.toArray(), r: rad * lerp(1, 0.5, i / n) })), { seg: depth < 1 ? 8 : depth < 2 ? 6 : 4, up: up.toArray(), uRep: 1, vRep: 1 }), depth < 2 ? barkM : twigM, { parent: bark });
    if (depth >= 2 || depth === maxDepth) {                       // leaves along the outer part and a tuft at the tip
      for (let i = depth === maxDepth ? 1 : 2; i <= n; i++) for (let j = 0; j < (i === n ? 3 : 1); j++)
        cards.push({ p: [pts[i].x + (R() - 0.5) * 0.6, pts[i].y + (R() - 0.3) * 0.5, pts[i].z + (R() - 0.5) * 0.6], s: 0.75 + R() * 0.55 });
    }
    if (depth < maxDepth) {
      const kids = depth === 0 ? 3 : 2 + (R() < 0.35 ? 1 : 0), a0 = R() * TAU, side = perp(d), side2 = new V().crossVectors(d, side);
      for (let k = 0; k < kids; k++) {
        const az = a0 + k / kids * TAU + (R() - 0.5) * 0.7, sp = 0.45 + R() * 0.5;
        const nd = d.clone().multiplyScalar(Math.cos(sp)).addScaledVector(side, Math.sin(sp) * Math.cos(az)).addScaledVector(side2, Math.sin(sp) * Math.sin(az));
        if (depth >= 1) nd.y += 0.12;
        branch(pts[k === 0 ? n : n - 1 - (k % 2)], nd, len * (0.6 + R() * 0.16), rad * (k === 0 ? 0.62 : 0.5), depth + 1);
      }
    }
  }
  const top = tp(1), nb = 4 + (R() < 0.5 ? 1 : 0), a0 = R() * TAU;
  for (let i = 0; i < nb; i++) {
    const a = a0 + i / nb * TAU + (R() - 0.5) * 0.5, e = 0.5 + R() * 0.5;
    branch(tp(0.78 + (i / nb) * 0.22), new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), 1.45 + R() * 0.5, r0 * 0.52, 0);
  }
  branch(top, new V(lean[0] * 0.5, 1, lean[1] * 0.5), 1.5 + R() * 0.4, r0 * 0.62, 0);      // the leader goes on up
  // the crown's centre and reach, for the leaves' rounded shading; lighter, yellower leaves toward the top and outside
  const c = new V(), bb = new THREE.Box3();
  cards.forEach((q) => bb.expandByPoint(new V(...q.p))); bb.getCenter(c);
  const rad = Math.max(...cards.map((q) => new V(...q.p).distanceTo(c)));
  // thin the inside and underside of the crown, so the boughs show from below and light gets in
  for (let i = cards.length - 1; i >= 0; i--) { const q = cards[i], d = new V(...q.p).distanceTo(c) / rad; if ((d < 0.5 && R() < 0.75) || (q.p[1] < c.y - rad * 0.25 && d < 0.75 && R() < 0.6)) cards.splice(i, 1); }
  const tints = [new THREE.Color(0xc9dcae), new THREE.Color(0xffffff), new THREE.Color(0xf2f6c4)];
  cards.forEach((q, i) => { const k = K.clamp((q.p[1] - bb.min.y) / (bb.max.y - bb.min.y)); q.c = tints[0].clone().lerp(tints[1 + (i % 2)], k * 0.8 + R() * 0.2).getHex(); });
  const root = new THREE.Group();
  root.add(K.merge(bark));
  K.foliage(cards, { center: c.toArray(), radius: rad, color: o.color !== undefined ? o.color : [0x4c8a36, 0x578f3a, 0x3f7d3a][seed % 3], seed, parent: root });
  return root;
}
export function build(K, o) { return { root: makeTree(K, 7), update() { } }; }
