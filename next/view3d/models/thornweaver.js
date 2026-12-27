// The Thornweaver (view3d/roster/court.md, U7): the Court's crowd-control caster, an ancient orb-weaver grown into
// the forest: eight bent legs round a great bark-plated abdomen, old enough for moss, fern and shelf fungus to grow
// on it, and lopsided with it (the growth is heavier on its left flank, a burl swells the right side of the
// abdomen, one hind leg is crooked from an old break). Nothing about it is machined, which is what tells it from the
// Clockwork Spider at a glance: the Spider is a low bright brass box on six thin straight legs; this is a high dark
// mound of bark on eight gnarled ones with a ring of mossy knees.
//
// The forelegs are its casting limbs: thicker than the others, root-tipped, carried raised before the face with a
// faint web of fey light strung between them (the thorns are flung from the web); for Grasping Roots it rears and
// drives them down into the ground. The owner's colour is a woven mantle laid over the abdomen's back (a cloth
// folium), dyed cords wound round the knees and a pennant of dyed silk on a thorn spine standing up from the
// front of the abdomen (its standard); never on the bark.
//
// Motion is the crawler rig (view3d/anim/crawler.js, preset 'thornweaver'): walks on six with the forelegs up,
// attack (thorn), roots, blight, hit, death (the legs curl in).
import * as CR from '../anim/crawler.js';
import * as BM from '../anim/bird_model.js';
import * as C from '../parts/court.js';

const P0 = CR.PRESETS.thornweaver, SK = CR.skeleton('thornweaver');
const ci = (c) => CR.clipInfo(c, P0);
const clipM = (c, fps, extra) => { const i = ci(c); return Object.assign({ dur: i.dur, loop: i.loop, fps }, i.hit !== undefined ? { hit: i.hit } : {}, i.stride ? { dist: i.stride } : {}, extra || {}); };
export const meta = {
  id: 'thornweaver', name: 'Thornweaver', kind: 'unit', faction: 'court', class: 'medium', radius: 0.5, height: 0.72,
  stride: P0.stride,
  clips: {
    idle: clipM('idle', 8), idle_v1: clipM('idle', 8), walk: clipM('walk', 30), attack: clipM('attack', 20), hit: clipM('hit', 20), death: clipM('death', 24),
    cast_roots: clipM('roots', 24, { rig: 'roots' }), cast_blight: clipM('blight', 24, { rig: 'blight' }),
  },
};
const CLIP = { idle: 'idle', idle_v1: 'idle', walk: 'walk', attack: 'attack', hit: 'hit', death: 'death', cast_roots: 'roots', cast_blight: 'blight' };

const { H, T } = BM.joints(SK), { add, sub, mul, lerp3, len, norm } = BM.V3;
const PI = Math.PI, TAU = PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;

export function build(K, { lod }) {
  const THREE = K.THREE, M = C.mats(K), Lz = (a, b, c) => (lod === 0 ? a : lod === 1 ? b : c), S = (n, min) => K.seg(n, min);
  // (the kit makes 'root' at the origin, as the rig's own root is)
  for (const b of SK.bones) if (b.parent) K.bone(b.name, { parent: b.parent, pos: sub(b.head, H(b.parent)) });
  const bark = M.bark('oak'), bare = C.barkColor(K, { species: 'oak', moss: 0, lichen: 0.55, seed: 7 });
  // (the moss a clear green on the back only; the flanks and plates bare bark with pale lichen)
  const mossG = new THREE.Color(0x5a9a2e), mossL = new THREE.Color(0x8cc04a);
  const barkC = (x, y, z, nx, ny, nz) => { const c = bare(x, y, z, nx, ny, nz), m = 0.5 + 0.5 * Math.sin(x * 37 + z * 23) * Math.sin(z * 41 - y * 17);
    return c.lerp(new THREE.Color().copy(mossG).lerp(mossL, m), Math.max(0, Math.min(1, (ny - 0.62) * 3.5 + (m - 0.5) * 0.8))); };
  const legC = C.barkColor(K, { species: 'oak', moss: 0.1, lichen: 0.15, seed: 11 });
  // a leg segment's colour: darker, wet-looking bark in the creases at each joint
  const segC = (h, t) => { const L0 = len(sub(t, h)); return (x, y, z, nx, ny, nz) => { const p = [x, y, z], k = Math.min(len(sub(p, h)), len(sub(p, t))) / L0;
    return legC(x, y, z, nx, ny, nz).multiplyScalar(0.45 + 0.4 * Math.min(1, k / 0.22)); }; };
  const dark = (fn, k) => (x, y, z, nx, ny, nz) => fn(x, y, z, nx, ny, nz).multiplyScalar(k);
  const put = (g, m, bone, color) => { if (color !== undefined) C.paintVC(K, g, color); K.mesh(g, m, { bone, space: 'model' }); };
  const tube = (pts, r, o = {}) => C.sweep(K, pts, r, Object.assign({ seg: Lz(8, 6, 4), steps: Lz(6, 3, 2), rough: Lz(0.06, 0.03, 0), noise: 5, uRep: 1, vRep: 2 }, o));

  // ---- the prosoma: a low domed shield of bark plates, the face at its front
  {
    const z0 = -0.1, z1 = 0.2, rings = [[-0.11, 0.24, 0.07, 0.06], [-0.06, 0.25, 0.12, 0.09], [0.02, 0.255, 0.135, 0.1], [0.1, 0.25, 0.12, 0.09], [0.16, 0.235, 0.09, 0.075], [0.2, 0.215, 0.05, 0.05]];
    void z0; void z1;
    const g = K.loft(rings.map(([z, y, rx, ry]) => ({ p: [0, y, z], rx, ry, n: 2.2 })), { seg: S(16, 6), caps: true, uRep: 2, vRep: 2 });
    put(g, bark, 'body', dark(barkC, 0.8));
    // eight eyes in two rows on the brow, the two big medial ones forward: pale fey green
    const mEye = M.glow(0x9dffb0, 0.35, 2.4, { color: 0x0e1a12, rough: 0.1 });
    for (const [x, y, z, r] of [[0.025, 0.32, 0.165, 0.016], [0.055, 0.31, 0.155, 0.011], [0.03, 0.335, 0.13, 0.01], [0.07, 0.325, 0.12, 0.009]]) for (const s of [1, -1]) {
      if (lod === 2 && r < 0.015) continue;
      K.mesh(K.ball(r, S(8, 4), S(6, 3)), mEye, { bone: 'body', space: 'model', pos: [x * s, y - 0.02, z + 0.02] });
    }
    // the chelicerae: two heavy bark-sheathed jaws under the face, each with a folded horn fang
    for (const [b, s] of [['chel_l', 1], ['chel_r', -1]]) {
      put(tube([H(b), lerp3(H(b), T(b), 0.5), T(b)], [0.035, 0.022], { steps: 2 }), bark, b, dark(legC, 0.6));
      if (lod < 2) K.mesh(K.cone(0.01, 0.06, 4), M.horn(), { bone: b, space: 'model', pos: add(T(b), [-0.008 * s, 0.0, -0.01]), rot: [PI * 0.85, 0, 0.4 * s] });
    }
    // the pedipalps: short feelers
    for (const n of ['palp_l1', 'palp_l2', 'palp_r1', 'palp_r2']) if (lod < 2) put(tube([H(n), T(n)], [0.016, 0.011], { steps: 1, seg: 5 }), bark, n, legC);
  }

  // ---- the abdomen: a great lopsided egg of bark on the pedicel, mossed over the back and left flank, a burl on
  // its right side, ferns from the moss and a shelf of fungus on the left
  const AB0 = H('abdomen'), AB1 = T('abdomen');
  const abRing = (v) => {
    // v 0 (pedicel) .. 1 (spinnerets): centre, rx (right +x is the model's left), ry
    const p = lerp3(AB0, AB1, v), sw = Math.sin(PI * Math.pow(v, 0.8));
    return { p: add(p, [0.012 * sw, 0.1 * sw - 0.03 * v, 0]), rx: 0.04 + 0.16 * sw, ry: 0.035 + 0.13 * sw };
  };
  {
    const n = Lz(12, 8, 5), R = [];
    for (let i = 0; i <= n; i++) R.push(abRing(i / n));
    const g = K.loft(R.map((r) => ({ p: r.p, rx: r.rx, ry: r.ry, n: 2.1 })), { seg: S(20, 8), caps: true, uRep: 3, vRep: 3 });
    // (the burl: the right flank swollen near the middle)
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), v = (z - AB0[2]) / (AB1[2] - AB0[2]);
      const b = Math.exp(-(((v - 0.5) / 0.18) ** 2)) * Math.max(0, -x / 0.18) * Math.max(0, 1 - Math.abs(y - 0.4) / 0.2);
      P.setX(i, x * (1 + 0.28 * b)); P.setY(i, y + 0.02 * b);
    }
    g.computeVertexNormals();
    put(g, bark, 'abdomen', barkC);
    // bark plates: raised overlapping shields down the back in staggered rows, so the light catches their edges
    const plates = Lz(14, 6, 0), rng = ((s) => () => ((s = (s * 16807) % 2147483647) / 2147483647))(5);
    for (let i = 0; i < plates; i++) {
      const v = 0.18 + 0.68 * (i / plates) + (rng() - 0.5) * 0.06, a = ((i % 3) - 1) * 0.65 + (rng() - 0.5) * 0.25, r = abRing(v);
      const c = add(r.p, [Math.sin(a) * r.rx * 0.97, Math.cos(a) * r.ry * 0.97, 0]), w = 0.07 + 0.03 * rng();
      const pg = K.ball(1, 6, 3).scale(w, 0.018, w * 1.3);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.25, 0, -a, 'YXZ'));
      pg.applyQuaternion(q).translate(...c);
      put(pg, bark, 'abdomen', dark(bare, 0.95));   // (the plates bare and lichened: the moss lies between them)
    }
  }
  // the growth (all on the abdomen's frame): moss over the back and down the left flank, ferns, a shelf fungus
  const abM = K.restWorld('abdomen').clone().invert();
  {
    const at = (v, a, out = 0) => { const r = abRing(v); return add(r.p, [Math.sin(a) * (r.rx + out), Math.cos(a) * (r.ry + out), 0]); };
    for (const [v, a, r, h] of Lz([[0.45, 1.0, 0.12, 0.055], [0.7, 1.2, 0.09, 0.045], [0.25, 0.75, 0.07, 0.035], [0.85, 0.55, 0.06, 0.03]], [[0.45, 1.0, 0.12, 0.055], [0.7, 1.2, 0.09, 0.045]], [[0.45, 1.0, 0.12, 0.055]])) {
      const p = at(v, a, -0.02);
      C.mossCushion(K, { bone: 'abdomen', m: abM, pos: p, rot: [0, 0, -a], r, h, seed: (v * 100) | 0 });
    }
    if (lod < 2) {
      C.fern(K, { bone: 'abdomen', m: abM, pos: at(0.4, 0.95, 0.01), rot: [0, 0, -0.95], length: 0.2, fronds: 7, seed: 3 });
      C.fern(K, { bone: 'abdomen', m: abM, pos: at(0.72, 0.9, 0.0), rot: [0, 0, -0.9], length: 0.14, fronds: 5, seed: 8 });
      if (lod === 0) C.bracketFungus(K, { bone: 'abdomen', m: abM, pos: at(0.55, 1.45, -0.01), rot: [0, PI / 2, 0], size: 0.06, count: 3, seed: 4 });
      if (lod === 0) C.bracketFungus(K, { bone: 'abdomen', m: abM, pos: at(0.38, -1.5, -0.01), rot: [0, -PI / 2, 0], size: 0.045, count: 2, seed: 9 });
      if (lod === 0) C.bracketFungus(K, { bone: 'abdomen', m: abM, pos: at(0.8, -1.3, -0.01), rot: [0, -PI / 2 - 0.4, 0], size: 0.04, count: 2, seed: 12 });
    }
    // the mantle: a worn woven cloth in the owner's colour laid over the back, a leaf's shape (the folium), off centre to
    // the right where the moss leaves room, about half the back; a fringe hangs from its long edges, and a darker
    // woven hourglass sits in its middle
    const mlay = K.layer('thornweaver.mantle2', { alpha: true,
      albedo: (c, Sz) => { c.clearRect(0, 0, Sz, Sz); const f = Sz * 0.1;
        c.fillStyle = '#b4ac9e'; c.fillRect(f, 0, Sz - 2 * f, Sz);
        // the weave: fine crossing threads
        for (let i = 0; i < Sz; i += 4) { c.fillStyle = i % 8 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)'; c.fillRect(f, i, Sz - 2 * f, 2); c.fillRect(i, 0, 2, Sz); }
        // wear: grimy, faded blotches and the hourglass woven darker in the middle
        for (let i = 0; i < 14; i++) { const x = f + Math.abs(Math.sin(i * 7.3)) * (Sz - 2 * f), y = Math.abs(Math.sin(i * 3.1)) * Sz, r = Sz * (0.04 + 0.05 * Math.abs(Math.sin(i * 1.7)));
          const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(70,60,40,0.35)'); g.addColorStop(1, 'rgba(70,60,40,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
        c.fillStyle = 'rgba(40,30,24,0.55)'; c.beginPath(); const cx = Sz / 2, cy = Sz * 0.48, w = Sz * 0.09, h = Sz * 0.13;
        c.moveTo(cx - w, cy - h); c.lineTo(cx + w, cy - h); c.lineTo(cx, cy); c.lineTo(cx + w, cy + h); c.lineTo(cx - w, cy + h); c.lineTo(cx, cy); c.closePath(); c.fill();
        // the fringe: hanging threads on both sides
        c.fillStyle = '#d8d0c0'; for (let y = 0; y < Sz; y += 6) { const l = f * (0.6 + 0.4 * Math.abs(Math.sin(y * 0.37))); c.fillRect(f - l, y, l, 3); c.fillRect(Sz - f, y + 3, l, 3); }
        // a few frayed holes
        for (let i = 0; i < 5; i++) { c.clearRect(f + Math.abs(Math.sin(i * 5.7)) * (Sz - 2 * f), Math.abs(Math.sin(i * 2.3)) * Sz, 6, 4); } },
      team: (c, Sz) => { c.fillStyle = '#fff'; c.fillRect(0, 0, Sz, Sz); } });
    const mMantle = K.M.custom({ name: 'thornweaver.mantle2', color: 0xffffff, team: 0.9, layer: mlay, alpha: 'cutout', side: 'double', rough: 0.92, bump: 0.8, emissive: 0xffffff, teamGlow: true, glow: 0, night: 0.08 });
    const nu = Lz(10, 6, 3), nv = Lz(10, 6, 3), pos = [], uv = [], idx = [], E = 0.12;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const uu = -E + (1 + 2 * E) * i / nu, u = Math.max(0, Math.min(1, uu)), hang = Math.max(0, -uu, uu - 1), v = j / nv, vv = lerp(0.08, 0.95, v);
      const half = 1.05 * Math.sin(PI * Math.pow(v, 0.85)) + 0.08, a = -0.3 + (u * 2 - 1) * half;
      const p = add(at(vv, a, 0.034 + 0.01 * Math.sin(PI * u)), [0, -hang * 0.55, 0]);   // (laid over the plates)
      pos.push(...p); uv.push(i / nu, v);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    put(g, mMantle, 'abdomen', 0xffffff);
    // (the hourglass's own faint light in the owner's hue: a woven mark, not a lamp)
    if (lod < 2) K.mesh(K.ball(0.018, 6, 3).scale(1, 0.25, 1.5), K.M.custom({ name: 'thornweaver.hourglass', color: 0x000000, team: 0.4, emissive: 0xffffff, teamGlow: true, glow: 0.06, night: 0.5 }), { bone: 'abdomen', space: 'model', pos: at(0.52, -0.3, 0.046), rot: [0, 0, 0.3] });
    // the standard (26 Dec: without the ring under it the mantle alone, lying flat in the moss, told its side poorly at
    // night): a thorn spine grown up out of the moss at the front of the abdomen, raked back, a crook at its top from
    // which hangs a swallow-tailed pennant of the owner's dyed silk. Upright, so the camera sees its face at any
    // heading; it rides the abdomen, so it sways with the walk
    {
      const base = at(0.2, 0.55, -0.01), top = add(base, [0.03, 0.46, -0.13]), crook = add(top, [-0.01, -0.02, -0.07]);
      put(tube([base, lerp3(base, top, 0.55), top, crook], [0.022, 0.007], { steps: Lz(6, 3, 2), seg: Lz(6, 4, 3) }), bark, 'abdomen', dark(legC, 0.75));
      const silk = M.dye('cloth', [1, 1]), W = 0.22, nu = Lz(4, 2, 1), nv = Lz(5, 3, 1), pos = [], uv = [], idx = [];
      // (hung from the spine's upper third: its leading edge on the spine, the fly streaming back and drooping, the
      // fly's end cut into a swallowtail)
      const p0 = lerp3(base, top, 0.97), p1 = lerp3(base, top, 0.36);
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const u = i / nu, v = j / nv, lead = lerp3(p0, p1, v);
        const tail = u * W * (1 - 0.22 * Math.sin(PI * v) * (u > 0.7 ? 1 : 0)), droop = u * u * 0.06, wave = Math.sin(u * PI * 1.5) * 0.022;
        pos.push(lead[0] + wave, lead[1] - droop, lead[2] - tail); uv.push(u, v);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      put(g, silk, 'abdomen');
    }
  }
  // the spinnerets and a trailing thread
  put(tube([H('spin1'), T('spin1')], [0.035, 0.02], { steps: 2 }), bark, 'spin1', dark(legC, 0.7));
  if (lod < 2) for (const n of ['spin2', 'spin3']) K.mesh(K.cyl(0.003, 0.003, len(sub(T(n), H(n))), 3).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(sub(T(n), H(n)))))).translate(...lerp3(H(n), T(n), 0.5)), M.glow(0xe8fff0, 0.3, 1.2), { bone: n, space: 'model' });

  // ---- the legs: gnarled bark-sheathed tubes tapering to the tarsus, knuckled at the knees; the forelegs heavier and
  // root-tipped. Moss cushions on some knees (more on the left); dyed cords round the knees
  const cord = M.dye('cord');
  for (let L = 1; L <= 8; L++) {
    const n = (k) => 'leg_' + L + '_' + k, fore = L <= 2, s = L % 2 ? 1 : -1, w = fore ? 1.35 : 1;
    const rs = [[0.042, 0.034], [0.034, 0.026], [0.026, 0.016], [0.016, 0.006]];
    ['a', 'b', 'c', 'd'].forEach((k, i) => {
      if (lod === 2 && k === 'd' && !fore) return;   // (the tarsi: too fine to see at the far view)
      const h = H(n(k)), t = T(n(k)), d = sub(t, h);
      // (a slight bow in each segment, outward and up, so the leg is gnarled, not straight rods)
      const mid = add(lerp3(h, t, 0.5), [0.012 * s * (i % 2 ? -1 : 1), 0.01, 0]);
      const crook = L === 7 && k === 'c' ? [0.03, 0, 0.02] : [0, 0, 0];   // the old break in the left hind leg
      put(tube([h, add(mid, crook), t], [rs[i][0] * w, rs[i][1] * w], { steps: Lz(4, 1, 1), seg: Lz(7, 4, 3) }), bark, n(k), segC(h, add(t, crook.map(() => 0))));
      if (i < 2 && lod < 2) put(K.ball(rs[i][1] * w * 1.35, S(7, 4), S(5, 3)).translate(...t), bark, n(k), (x, y, z, nx, ny, nz) => legC(x, y, z, nx, ny, nz).lerp(new THREE.Color(0xb8b098), 0.35));   // (the knuckles paler, so the ring of knees reads)
      void d;
    });
    // knees: moss on some, cords on all but the forelegs' (which carry the web)
    const knee = T(n('a'));
    if (lod === 0 && [1, 3, 5, 6, 8].includes(L)) C.mossCushion(K, { bone: n('a'), m: K.restWorld(n('a')).clone().invert(), pos: add(knee, [0, 0.02, 0]), r: 0.035 + (s > 0 ? 0.012 : 0), h: 0.025, seed: L });
    if (!fore && lod < 2) {
      const h = H(n('b')), t = T(n('b')), c = lerp3(h, t, 0.25), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...norm(sub(t, h))));
      K.mesh(K.cyl(0.031, 0.031, 0.035, S(8, 5), true).applyQuaternion(q).translate(...c), cord, { bone: n('b'), space: 'model' });
    }
    // the forelegs' root tips: three rootlets splaying from the tarsus, for driving into the ground
    if (fore) {
      const h = H(n('d')), t = T(n('d')), d = norm(sub(t, h));
      for (const [a, l] of Lz([[0, 0.07], [2.1, 0.05], [4.2, 0.055]], [[0, 0.07], [2.1, 0.05]], [])) {
        const side = norm([Math.cos(a), 0.3, Math.sin(a)]), e = add(add(t, mul(d, l)), mul(side, l * 0.5));
        put(tube([sub(t, mul(d, 0.02)), lerp3(t, e, 0.5), e], [0.012, 0.002], { steps: 2, seg: 4 }), bark, n('d'), dark(legC, 0.6));
      }
    }
  }
  // ---- the web between the forelegs' tips: strands of fey light (a cutout card), strung from the lower legs
  if (lod < 2) {
    // the web's strands, radial and spiral, fine
    const webPaint = (lw) => (c, Sz) => {
      c.clearRect(0, 0, Sz, Sz); c.strokeStyle = 'rgba(230,255,236,1)'; c.lineWidth = Sz * lw; const cx = Sz / 2, cy = Sz / 2;
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * Sz, cy + Math.sin(a) * Sz); c.stroke(); }
      c.lineWidth = Sz * lw * 0.75; for (let r = Sz * 0.05; r < Sz * 0.5; r += Sz * 0.045) { c.beginPath(); for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); } };
    const layD = K.layer('thornweaver.webDim', { alpha: true, albedo: webPaint(0.005) });
    // (by day a faint glimmer of threads, a soft light at night)
    const mWeb = K.M.custom({ name: 'thornweaver.webDim3', color: 0xc4d4c6, layer: layD, alpha: 'cutout', side: 'double', emissive: 0x9dffb0, glow: 0.02, night: 0.45, grime: 0, ao: 0 });
    const n = 4, pos = [], uv = [], idx = [], wts = [];
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const u = i / n, v = j / n, a = lerp3(T('leg_1_d'), H('leg_1_c'), v * 0.85), b = lerp3(T('leg_2_d'), H('leg_2_c'), v * 0.85);
      pos.push(...lerp3(a, b, u)); uv.push(u, v);
      const wl = 1 - u; wts.push(v < 0.3 ? { leg_1_d: wl, leg_2_d: 1 - wl } : { leg_1_c: wl, leg_2_c: 1 - wl });
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    K.skin(g, mWeb, (q) => wts[q], { label: 'web' });
  }
  K.light({ bone: 'body', pos: [0, 0.1, 0.2], color: 0x9dffb0, size: 0.35, day: 0.1, night: 0.6 });
  K.light({ bone: 'abdomen', pos: sub(lerp3(AB0, AB1, 0.5), H('abdomen')), color: 0xc0ffd0, size: 0.3, day: 0.05, night: 0.4, flicker: 0.2, teamGlow: true });
  // (the thorn shot leaves from the web's middle, between the raised forelegs)
  K.socket('muzzle', { bone: 'body', pos: [0, 0.26, 0.42] });
  return { data: {} };
}

export function pose(P, clip, phase, o) {
  // (idle_v1 is the rig's idle on another seed: other glances, other legs shifted, the web tested at other times)
  const out = CR.pose(CLIP[clip] || 'idle', phase, P0, { seed: clip === 'idle_v1' ? 5 : 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const t = out[n].t, p0 = B.userData.p0;
    B.quaternion.set(...out[n].q);
    B.position.set(p0.x + t[0], p0.y + t[1], p0.z + t[2]);
  }
}
