// The Starlit Sanctum (Verdant Court tech, size 3: Silverthorn Tips, Farsight Runes), the owner's pick A of the
// block-outs: the star-fall henge. A ring of old weathered standing stones, open at the front, a trilithon at the back
// whose lintel is aligned on a star, round a shallow crater where a star fell long ago: a dark pitted lump of
// star-iron half sunk in it, cracked open, pale crystal grown out of the crack. Moss, ferns and grass have taken the
// ring; one stone has long since fallen. The Court keeps it: two poles at the way in hang long cloths in the owner's
// colour, and spirals are painted on the stones in the same colour, worn by weather. The crystal glows faintly at
// night and more while research runs; a light glints up it.
// The stones are not alike: one stands much taller, one leans hard, one split long ago down its length; three are
// wound with the owner's cloth. At night the fallen star's cold light falls on the ring's inner faces.
// Damage: 20% a cloth torn; 35% a stone tipped, litter; 60% the lintel down, crystals snapped; 85% two more stones
// down, the crystal dark, smoke.
// n-wing (dressed): the ring's floor is paved, old flags laid in three courses round the crater with moss in their
// joints, eight rays of pale moonstone inlaid from the crater's lip toward the stones (the star's fall), and a ring of
// runes cut round the lip that glow at night and brighten while research runs; columns of runes are carved down the
// inner faces of four stones; charms hang on cords from the trilithon's lintel and the way-in poles' arms (carved bark
// discs with a rune, feathers, crystal drops) and stir in the wind.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'sanctum', name: 'Starlit Sanctum', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.4, height: 1.8,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    work: { dur: 4, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth, clamp } = C;
const RR = 1.1, CZ = -0.08;                         // the ring's radius; the crater's centre z
// the standing stones round the ring (heading a: 0 = +x, PI/2 = the front), leaving the way in open; [a, w, h, lean]
const ST = [[2.35, 0.3, 0.95, 0.04], [2.95, 0.36, 1.6, -0.03], [3.55, 0.28, 0.9, 0.06], [5.85, 0.3, 1.0, -0.26], [0.1, 0.36, 1.2, 0.03, true], [0.65, 0.27, 0.85, 0.08], [1.2, 0.3, 0.98, -0.04]];   // [a, w, h, lean, split]; one much taller, one leaning hard, one split
const FALL = { 2: 'd85', 5: 'd85' };                // stones that fall at 85%
const TIP = 6;                                       // the stone that tips at 35%
const TRI = { z: -1.12, x: 0.33, h: 1.45 };          // the trilithon at the back

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(701), n3 = C.noise3(703);
  K.bone('ground');
  K.bone('stones');
  ST.forEach(([a], i) => K.bone('stone' + i, { parent: 'stones', pos: [Math.cos(a) * RR, 0, CZ + Math.sin(a) * RR * 0.95], rot: [0, -a - PI / 2, 0] }));
  K.bone('tri', { parent: 'stones' });
  K.bone('lintel', { parent: 'tri', pos: [0, TRI.h, TRI.z] });
  K.bone('iron');
  K.bone('crystal', { parent: 'iron' });
  K.bone('glint', { parent: 'crystal' });
  K.bone('props');
  K.bone('floor');
  K.bone('charms', { parent: 'lintel', pos: [0, 0.0, 0.16] });
  K.bone('charmsP');
  const growth = C.growthCocoon(K, { w: 1.3, d: 1.2, h: 0.8, roots: L(8, 5, 0), seed: 705, lod: Math.min(2, lod + 1) }).growth;

  // ---- the stones: weathered sarsen, grey and lichened, mossed at the foot; spirals painted on three in the owner's
  // colour, worn by weather
  const sarsen = C.col(K, 0x8c877a);
  const grey = (st, k = 0.45) => { const g = st && st.geo; if (!g || !g.attributes.color) return; const Cc = g.attributes.color; for (let i = 0; i < Cc.count; i++) { const c = new T.Color(Cc.getX(i), Cc.getY(i), Cc.getZ(i)).lerp(sarsen, k); Cc.setXYZ(i, c.r, c.g, c.b); } };
  const paint = K.M.custom({ name: 'sanctum.paint', color: 0x8a6a3a, team: 0.85, rough: 0.92, grime: 0.6 });
  const spiral = (bone, h, w, d, i) => {
    if (lod > 1) return;
    const pts = [], cy = h * 0.6, rmax = Math.min(w * 0.55, 0.1); for (let q = 0; q <= L(40, 20); q++) { const t = q / L(40, 20), a = t * TAU * 2.6, r = 0.012 + t * rmax; pts.push([Math.cos(a) * r, cy + Math.sin(a) * r * 1.2, d + 0.004]); }
    const g = C.strip(K, pts, (t) => 0.009 * (1 - 0.3 * t), { normal: [0, 0, 1], steps: L(40, 20) });
    C.paintVC(K, g, (x, y) => C.col(K, 0xffffff).multiplyScalar(0.55 + 0.35 * C.fbm3(n3, x * 30 + i, y * 30, i, 2)));
    K.mesh(g, paint, { bone, label: 'spiral' });
  };
  // cloth wound round three of the stones in the owner's colour, an end hanging (the stones are dressed like the poles)
  const WRAP = [1, 2, 5];
  const wrapCloth = (bone, h, w, i) => {
    const pts = []; for (let k = 0; k <= 18; k++) { const t = k / 18, an = t * TAU * 1.5, y = h * (0.42 + t * 0.2); pts.push([Math.cos(an) * (w / 2 + 0.012), y, Math.sin(an) * (w * 0.33 + 0.012)]); }
    const WB = new C.Batch(K), dye = M.dye('cloth', [3, 1], 0.9);
    WB.add(C.strip(K, pts, 0.06, { side: [0, 1, 0], steps: L(36, 18, 8), cols: 1 }), dye, { color: C.col(K, 0xd8d0c4) });
    if (lod < 2) WB.add(C.strip(K, [[w / 2, h * 0.56, 0.02], [w / 2 + 0.03, h * 0.4, 0.04], [w / 2 + 0.02, h * 0.22, 0.05]], 0.05, { side: [0, 0, 1], steps: L(5, 3), cols: 1 }), dye, { color: C.col(K, 0xd8d0c4) });
    WB.flush({ bone, label: 'stone cloth', unless: FALL[i] || (i === TIP ? 'd35' : undefined) });
  };
  ST.forEach(([a, w, h, lean, split], i) => {
    const bone = 'stone' + i, fall = FALL[i];
    if (split) {
      // split long ago down its length: two leaves of stone with a gap between, the outer one leaning away
      for (const sd of [-1, 1]) grey(C.limestone(K, { bone, pos: [sd * w * 0.27, h / 2 * (sd > 0 ? 0.92 : 1), 0], rot: [lean, 0, sd * 0.07], size: [w * 0.23, h / 2 * (sd > 0 ? 0.92 : 1), w * 0.33], box: 3.4, top: 0.7, cuts: 3, beds: 0.06, lump: 0.25, seed: 750 + (sd > 0), detail: [3, 2, 1], moss: 0.4, lichen: 0.5, lod }));
      return;
    }
    if (WRAP.includes(i)) wrapCloth(bone, h, w, i);
    const o = { pos: [0, h / 2, 0], size: [w / 2, h / 2, w * 0.33], box: 3.4, top: 0.7, cuts: 4, beds: 0.06, lump: 0.25, seed: 710 + i, detail: [3, 2, 1], moss: 0.35, lichen: 0.5, lod };
    grey(C.limestone(K, Object.assign({ bone, rot: [lean, 0, 0.04 * (i % 2 ? 1 : -1)] }, o, { unless: i === TIP ? 'd35' : fall })));
    if (i === TIP) grey(C.limestone(K, Object.assign({ bone, rot: [0.38, 0, 0.12] }, o, { bit: 'd35' })));
    if (fall) grey(C.limestone(K, Object.assign({ bone, rot: [PI / 2 - 0.08, 0, 0.1] }, o, { pos: [0, w * 0.3, h / 2 - 0.05], base: -1, bit: fall })));
    if (i % 3 === 0) { if (!fall) spiral(bone, h, w, w * 0.33, i); }
  });
  // n-wing: columns of runes carved down the inner faces of four stones (glyphs from the rune sheet, glowing at night)
  const runeCol = (bone, h, d, n, seed, bits) => {
    if (lod > 1) return;
    const B = new C.Batch(K), RR2 = C.rng(seed);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(RR2() * 16), sz = 0.075, q = new T.PlaneGeometry(sz, sz), U = q.attributes.uv, cu = (k % 4) / 4, cv = 1 - (Math.floor(k / 4) + 1) / 4;
      for (let j = 0; j < U.count; j++) U.setXY(j, cu + U.getX(j) / 4, cv + U.getY(j) / 4);
      B.add(q, M.rune(0xa8d4ff, 0.12, 2.2), { pos: [0, h * 0.82 - i * sz * 1.05, d + 0.012], rot: [-0.06, 0, 0] });
    }
    B.flush(Object.assign({ bone, label: 'runes' }, bits));
  };
  [[0, 0], [3, 0], [4, 0.06], [6, 0]].forEach(([i, dx]) => { const [, w, h] = ST[i]; runeCol('stone' + i, h, w * 0.33, Math.max(3, Math.round(h * 5)), 800 + i, i === TIP ? { unless: 'd35' } : FALL[i] ? { unless: FALL[i] } : {}); });

  // the trilithon: two uprights and the lintel, lintel fallen at 60%
  for (const s of [-1, 1]) grey(C.limestone(K, { bone: 'tri', pos: [s * TRI.x, TRI.h / 2, TRI.z], size: [0.16, TRI.h / 2, 0.12], box: 3.6, top: 0.9, cuts: 4, beds: 0.06, lump: 0.2, seed: 730 + (s > 0), detail: [3, 2, 1], moss: 0.3, lichen: 0.5, lod }));
  grey(C.limestone(K, { bone: 'lintel', pos: [0, 0.11, 0], size: [0.52, 0.11, 0.13], box: 3.6, top: 0.9, cuts: 4, beds: 0.05, lump: 0.2, seed: 733, detail: [3, 2, 1], moss: 0.2, lichen: 0.6, lod, unless: 'd60' }));
  grey(C.limestone(K, { bone: 'tri', pos: [0.35, 0.11, TRI.z + 0.4], rot: [0, 0.5, 0.15], size: [0.52, 0.11, 0.13], box: 3.6, top: 0.9, cuts: 4, beds: 0.05, lump: 0.2, seed: 733, detail: [3, 2, 1], moss: 0.2, lichen: 0.6, lod, bit: 'd60' }));
  spiral('tri', TRI.h * 0.75, 0.32, 0.12 + TRI.z, 9);
  // the stone that fell long ago, half in the turf
  grey(C.limestone(K, { bone: 'stones', pos: [1.02, 0.1, 0.45], rot: [0.05, 0.45, PI / 2 - 0.12], size: [0.13, 0.45, 0.1], base: -1, box: 3.2, top: 0.8, cuts: 4, beds: 0.06, lump: 0.25, seed: 740, detail: [3, 2, 1], moss: 0.6, lichen: 0.5, lod }));

  // ---- the crater: a shallow dish with a low rim, the star-iron half sunk in it
  {
    C.groundPatch(K, { bone: 'ground', pos: [0, 0, CZ], r: [0.62, 0.58], y: 0.008, color: 0x544c3e, seed: 745, lod });
    const rim = []; for (let i = 0; i <= 8; i++) { const t = i / 8; rim.push(new T.Vector2(0.42 + 0.3 * t, 0.05 * Math.sin(PI * Math.pow(t, 0.7)) - 0.005)); }
    const rg = new T.LatheGeometry(rim, L(28, 16, 10)), P = rg.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i); P.setY(i, Math.max(-0.004, y * (0.7 + 0.6 * C.fbm3(n3, x * 4, 0, z * 4, 2)))); }
    rg.computeVertexNormals(); C.paintVC(K, rg, (x, y, z) => C.col(K, 0x5e543e).lerp(C.col(K, 0x4e6030), clamp(y * 12)).multiplyScalar(0.85 + 0.25 * C.fbm3(n3, x * 9, 0, z * 9, 2)));
    K.mesh(rg, M.earth(), { bone: 'ground', pos: [0, 0, CZ], label: 'crater rim' });
    // the star-iron: a dark pitted lump, thumbprinted by its fall, cracked open on top
    const ig = new T.IcosahedronGeometry(1, L(4, 3, 1)), IP = ig.attributes.position;
    for (let i = 0; i < IP.count; i++) { const v = new T.Vector3(IP.getX(i), IP.getY(i), IP.getZ(i)).normalize(); const pit = Math.pow(Math.abs(Math.sin(v.x * 9 + 1) * Math.sin(v.y * 8 + 2) * Math.sin(v.z * 9 + 3)), 0.6); const k = 1 + 0.18 * C.fbm3(n3, v.x * 2, v.y * 2, v.z * 2, 3) - 0.06 * pit - (v.y > 0.55 && Math.abs(v.x + 0.15 * v.z) < 0.12 ? 0.25 : 0); IP.setXYZ(i, v.x * k * 0.4, Math.max(-0.045, v.y * k * 0.3), v.z * k * 0.36); }
    ig.computeVertexNormals();
    C.paintVC(K, ig, (x, y, z) => C.col(K, 0x2e2b28).lerp(C.col(K, 0x6a4a30), clamp(0.6 * C.fbm3(n3, x * 6, y * 6, z * 6, 2))).multiplyScalar(0.85 + 0.3 * (y > 0.1 ? 1 : 0)));
    K.mesh(ig, K.M.custom({ name: 'sanctum.iron', color: 0xffffff, layer: C.lay(K, 'rock'), bump: 2, rough: 0.5, metal: 0.55 }), { bone: 'iron', pos: [0, 0.06, CZ], rot: [0.1, 0.4, -0.08], label: 'star-iron' });
    // the crystal grown out of the crack: pale prisms, the light within them faint, a little stronger at night
    const cryM = K.M.custom({ name: 'sanctum.crystal', color: 0xb8d4e0, rough: 0.12, metal: 0.1, flat: true, emissive: 0xa8dcff, glow: 0.04, night: 0.7, grime: 0, ao: 0.3 });
    const cryD = K.M.custom({ name: 'sanctum.crystalDead', color: 0x5a646c, rough: 0.3, metal: 0.1, flat: true, grime: 0.4 });
    const prism = (B, m, h, r, pos, rot) => { const g = new T.CylinderGeometry(r, r * 1.05, h, 6).translate(0, h / 2, 0); g.merge ? 0 : 0; B.add(g, m, { pos, rot }); B.add(new T.ConeGeometry(r, r * 2.2, 6).translate(0, h + r * 1.1, 0), m, { pos, rot }); };
    const CB = new C.Batch(K), SB = new C.Batch(K), DB = new C.Batch(K), RC = C.rng(751);
    const list = []; for (let i = 0; i < L(9, 6, 3); i++) { const t = i / 8, x = (t - 0.5) * 0.24 + (RC() - 0.5) * 0.04, h = (i === 4 ? 0.62 : 0.2 + RC() * 0.3), r = i === 4 ? 0.05 : 0.025 + RC() * 0.015; list.push([h, r, [x, 0.22, CZ - 0.02 + (RC() - 0.5) * 0.05], [(RC() - 0.5) * 0.5, RC() * TAU, (t - 0.5) * 1.0]]); }
    list.forEach(([h, r, p, rot], i) => { prism(i % 2 || i === 4 ? CB : SB, cryM, h, r, p, rot); prism(DB, cryD, h * (i % 2 ? 0.5 : 1), r, p, rot); });
    CB.flush({ bone: 'crystal', label: 'crystal', unless: 'd85' });
    SB.flush({ bone: 'crystal', label: 'crystal', unless: 'd60' });
    DB.flush({ bone: 'crystal', label: 'crystal', bit: 'd85' });
    // snapped prisms lying in the crater at 60%
    const FB = new C.Batch(K); for (let i = 0; i < 3; i++) prism(FB, cryM, 0.18, 0.025, [0.3 - i * 0.25, 0.03, CZ + 0.3], [PI / 2, i, 0.2]);
    FB.flush({ bone: 'ground', label: 'snapped crystal', bit: 'd60', unless: 'd85' });
    K.light({ bone: 'crystal', pos: [0, 0.55, CZ], color: 0xb8dcff, size: 0.9, day: 0.0, night: 0.25, unless: 'd85' });
    // the fallen star's own cold light, falling on the inner faces of the ring at night
    K.light({ bone: 'crystal', pos: [0, 0.5, CZ], color: 0xb0c8ff, size: 0, range: 1.7, day: 0, night: 1.1, real: true, unless: 'd85' });
    K.light({ bone: 'crystal', pos: [0, 0.6, CZ], color: 0xd0e8ff, size: 1.3, day: 0.25, night: 0.8, when: 'work', unless: 'd85' });
    // the glint running up the tallest prism (its own bone: idle rests, at work it climbs)
    K.mesh(new T.SphereGeometry(0.018, 6, 4), M.glow(0xeaf6ff, 0.6, 2.2), { bone: 'glint', pos: [0, 0.3, CZ - 0.02], label: 'glint', unless: 'd85' });
  }

  // ---- n-wing: the ritual floor. Old flags laid in three courses round the crater, each a little tilted and worn,
  // moss in the joints (the ground under them shows dark green between); eight rays of pale moonstone inlaid from the
  // lip toward the stones; a ring of runes cut round the lip
  {
    const FB = new C.Batch(K), flagM = M.rock(2), courses = [[0.74, 0.93, 13], [0.95, 1.14, 17], [1.16, 1.36, 21]], RF = C.rng(811);
    const stoneC = [C.col(K, 0x8a8474), C.col(K, 0x7a7668), C.col(K, 0x96907e)];
    K.mesh(new T.RingGeometry(0.7, 1.4, L(40, 24, 12), 1).rotateX(-PI / 2), M.moss(), { bone: 'floor', pos: [0, 0.006, CZ], label: 'floor joints', color: C.col(K, 0x3e4a2a) });
    for (const [r0, r1, n] of courses) {
      const off = RF() * TAU;
      for (let i = 0; i < n; i++) {
        const a0 = off + i / n * TAU + 0.012 / r0 * 2, a1 = off + (i + 1) / n * TAU - 0.012 / r0 * 2, ra = r0 + 0.012, rb = r1 - 0.012, sub = L(3, 1, 1);
        // (the outermost course stops short of the stones' feet at the back, and of the trail at the front)
        const am = (a0 + a1) / 2, x = Math.cos(am), zz = Math.sin(am);
        if (r0 > 1.1 && zz > 0.82) continue;
        const pos = [], idx = [], ring = (r, y) => { const out = []; for (let k = 0; k <= sub; k++) { const a = lerp(a0, a1, k / sub); out.push([Math.cos(a) * r, y, Math.sin(a) * r * 0.97]); } return out; };
        const t = 0.022 + RF() * 0.012, tilt = (RF() - 0.5) * 0.012;
        const rows = lod ? [ring(ra, t), ring(rb, t + tilt)] : [ring(ra, 0), ring(ra + 0.006, t), ring(rb - 0.006, t + tilt), ring(rb, 0)];
        rows.forEach((row) => row.forEach((p) => pos.push(p[0] + (RF() - 0.5) * 0.004, p[1], p[2])));
        for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < sub; k++) { const a = j * (sub + 1) + k, b = a + sub + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const base = stoneC[i % 3].clone().multiplyScalar(0.85 + RF() * 0.25);
        C.paintVC(K, g, (px, py, pz) => base.clone().lerp(C.col(K, 0x5a6a3a), clamp(C.fbm3(n3, px * 7, 0, pz * 7, 2) * 1.4 - 0.75)));
        FB.raw(g, flagM);
      }
    }
    FB.flush({ bone: 'floor', label: 'flags', m: new T.Matrix4().makeTranslation(0, 0, CZ) });
    // the rays: pale moonstone strips from the lip outward, between the stones
    const RB = new C.Batch(K), ms = M.moonstone();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8, l = i === 2 || i === 1 ? 0.45 : 0.58; RB.add(new T.BoxGeometry(l, 0.012, 0.045), ms, { pos: [Math.cos(a) * (0.74 + l / 2), 0.034, CZ + Math.sin(a) * (0.74 + l / 2) * 0.97], rot: [0, -a, 0], color: C.col(K, 0xdce4ec) }); }
    RB.flush({ bone: 'floor', label: 'rays' });
    // the ring of runes round the lip
    if (lod < 2) {
      const GB = new C.Batch(K), RR3 = C.rng(815), n = L(24, 16);
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU, k = Math.floor(RR3() * 16), q = new T.PlaneGeometry(0.075, 0.075).rotateX(-PI / 2), U = q.attributes.uv, cu = (k % 4) / 4, cv = 1 - (Math.floor(k / 4) + 1) / 4;
        for (let j = 0; j < U.count; j++) U.setXY(j, cu + U.getX(j) / 4, cv + U.getY(j) / 4);
        GB.add(q, M.rune(0xa8d4ff, 0.15, 2.0), { pos: [Math.cos(a) * 0.83, 0.05, CZ + Math.sin(a) * 0.83 * 0.97], rot: [0, -a - PI / 2, 0] });
      }
      GB.flush({ bone: 'floor', label: 'rune ring', unless: 'd85' });
    }
    K.light({ bone: 'floor', pos: [0, 0.1, CZ], color: 0xa8d4ff, size: 1.9, day: 0.2, night: 0.5, when: 'work', unless: 'd85', label: 'rune ring' });
  }

  // ---- n-wing: charms on cords from the lintel and the poles' arms: carved bark discs with a rune, feathers, crystal drops
  const charm = (B, x, y, z, len, kind, seed) => {
    B.add(C.sweep(K, [[x, y, z], [x, y - len, z]], 0.0028, { seg: 3, steps: 1, cap: false }), M.cord(), { color: C.col(K, 0xd0c4a8) });
    const yb = y - len;
    if (kind === 0) {
      B.add(new T.CylinderGeometry(0.032, 0.032, 0.012, L(10, 7, 5)).rotateX(PI / 2), M.wood(), { pos: [x, yb - 0.03, z], color: C.col(K, 0x7a5a3a) });
      if (lod < 2) { const k = seed % 16, q = new T.PlaneGeometry(0.04, 0.04), U = q.attributes.uv, cu = (k % 4) / 4, cv = 1 - (Math.floor(k / 4) + 1) / 4; for (let j = 0; j < U.count; j++) U.setXY(j, cu + U.getX(j) / 4, cv + U.getY(j) / 4); B.add(q, M.rune(0xa8d4ff, 0.1, 1.6), { pos: [x, yb - 0.03, z + 0.008] }); }
    } else if (kind === 1) {
      for (const s of [-1, 1]) B.add(C.strip(K, [[x, yb, z], [x + s * 0.01, yb - 0.06, z + 0.004], [x + s * 0.016, yb - 0.11, z]], (t) => 0.014 * Math.sin(PI * Math.min(1, t * 1.2 + 0.1)), { side: [1, 0, 0], steps: L(4, 2, 1), cols: 1, normal: [0, 0, 1] }), M.linen(), { color: C.col(K, s > 0 ? 0xe8e0d0 : 0x8a7a68) });
    } else {
      B.add(new T.OctahedronGeometry(0.026, 0), K.M.custom({ name: 'sanctum.crystal', color: 0xb8d4e0, rough: 0.12, metal: 0.1, flat: true, emissive: 0xa8dcff, glow: 0.04, night: 0.7, grime: 0, ao: 0.3 }), { pos: [x, yb - 0.03, z], scale: [0.7, 1.4, 0.7] });
    }
  };
  {
    const CB = new C.Batch(K);
    [-0.36, -0.2, -0.04, 0.12, 0.28, 0.4].forEach((x, i) => charm(CB, x, 0, 0, 0.12 + ((i * 7) % 5) * 0.05, i % 3, 820 + i));
    CB.flush({ bone: 'charms', label: 'charms', unless: 'd60' });
    const PB = new C.Batch(K), z = CZ + RR * 0.95 + 0.04;
    for (const sd of [-1, 1]) [0.1, 0.2].forEach((f, i) => charm(PB, sd * (0.46 - f), 1.66, z - 0.02, 0.18 + i * 0.1, (i + (sd > 0 ? 1 : 0)) % 3, 830 + i + (sd > 0 ? 2 : 0)));
    PB.flush({ bone: 'charmsP', label: 'charms', unless: 'd85' });
  }

  // ---- the way in: two peeled poles at the gap with long cloths in the owner's colour
  const cloth = [];
  for (const s of [-1, 1]) {
    const x = s * 0.46, z = CZ + RR * 0.95 + 0.04, PB = new C.Batch(K);
    PB.add(C.sweep(K, [[x, -0.02, z], [x + 0.01 * s, 0.85, z], [x, 1.72, z]], [0.03, 0.02], { seg: L(6, 5, 4), steps: 3 }), M.wood(), { color: C.col(K, C.CPAL.withyPeeled) });
    PB.add(C.sweep(K, [[x, 1.66, z], [x - s * 0.28, 1.67, z + 0.01]], 0.012, { seg: 4, steps: 1 }), M.wood(), { color: C.col(K, C.CPAL.withy) });
    if (lod < 2) PB.add(new T.TorusGeometry(0.03, 0.006, 3, 6).rotateX(PI / 2), M.cord(), { pos: [x, 1.66, z], color: C.col(K, C.CPAL.cord) });
    PB.flush({ bone: 'props', label: 'poles' });
    cloth.push(C.banner(K, { bone: 'props', pos: [x - s * 0.14, 1.66, z + 0.015], w: 0.25, h: 1.3, tail: 0.1, sigil: s > 0, border: true, cords: false, seed: 760 + (s > 0), lod: Math.min(2, lod + 1), unless: s > 0 ? 'd20' : 'd85' }).cloth);
  }
  cloth.push(C.tornCloth(K, { bone: 'props', pos: [0.46 - 0.14, 1.64, CZ + RR * 0.95 + 0.055], w: 0.25, h: 0.85, strips: 4, seed: 762, lod, bit: 'd20' }).cloth);

  // ---- the ground: moss and grass have taken the ring, a trodden way in
  C.groundPatch(K, { bone: 'ground', r: [1.42, 1.36], color: 0x707250, seed: 771, lod });
  C.groundTrail(K, { bone: 'ground', path: [[0, CZ + 0.55], [0.03, 1.05], [-0.02, 1.38]], w: (t) => 0.32 - 0.08 * t, color: 0x6a5a40, seed: 773, lod });
  if (lod < 2) {
    for (const [x, z, r] of [[-0.75, -0.55, 0.14], [0.85, -0.45, 0.12], [-0.4, 0.55, 0.11], [0.55, 0.5, 0.1]].slice(0, L(4, 2))) C.mossCushion(K, { bone: 'ground', pos: [x, 0.01, z], r, seed: 775 + (x * 10 | 0), lod });
    for (const [x, z, l] of [[-1.25, 0.1, 0.22], [1.25, -0.2, 0.2], [-0.95, -0.95, 0.24], [0.75, -1.15, 0.2], [-0.62, 0.95, 0.18]].slice(0, L(5, 3))) C.fern(K, { bone: 'ground', pos: [x, 0, z], rot: [0, x * 4, 0], fronds: L(6, 4), length: l, seed: 780 + (x * 10 | 0), lod });
    // offerings at the crater's lip: a flat stone, a wooden bowl, a bundle of hazel twigs bound in the owner's cord
    C.fieldstone(K, { bone: 'props', pos: [-0.45, 0, CZ + 0.42], size: [0.16, 0.05, 0.12], moss: 0.2, sink: 0.02, seed: 790, lod: Math.min(2, lod + 1) });
    const OB = new C.Batch(K), bw = []; for (let i = 0; i <= 5; i++) { const t = i / 5; bw.push(new T.Vector2(0.015 + 0.045 * Math.sin(t * PI * 0.5), t * 0.035)); }
    OB.add(new T.LatheGeometry(bw, L(10, 6)), M.wood(), { pos: [-0.45, 0.05, CZ + 0.42], color: C.col(K, 0x6a4a2c) });
    for (let i = 0; i < 5; i++) OB.add(C.sweep(K, [[-0.3 + i * 0.008, 0.012, CZ + 0.5], [-0.12 + i * 0.006, 0.02, CZ + 0.54 + i * 0.006]], 0.005, { seg: 3, steps: 1 }), M.wood(), { color: C.col(K, C.CPAL.withy) });
    OB.add(new T.TorusGeometry(0.018, 0.005, 3, 6).rotateY(PI / 2), M.dye('cord', [1, 1], 0.9), { pos: [-0.21, 0.016, CZ + 0.52] });
    OB.flush({ bone: 'props', label: 'offerings', unless: 'd35' });
  }
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.1], r: 1.1, count: L(10, 6, 3), seed: 795, lod, bit: 'd35' });
  if (lod < 2) C.embers(K, { bone: 'ground', pos: [0.4, 0, 0.3], count: L(6, 3, 0), seed: 797, bit: 'd85' });
  K.emit('hurtsmoke', { bone: 'ground', pos: [0, 0.3, CZ], rate: 1.6, life: 3.5, size: [0.2, 0.8], damage: [0.6, 1] });
  K.emit('smoke', { bone: 'ground', pos: [0.4, 0.2, 0.3], area: [0.3, 0.1, 0.3], rate: 1, life: 2.5, size: [0.08, 0.3], speed: 0.05, color: 0xb8b0a0, alpha: 0.3, damage: [0.85, 1] });
  // motes of light rising off the crystal while research runs
  K.emit('motes', { bone: 'crystal', pos: [0, 0.6, CZ], area: [0.2, 0.2, 0.2], rate: { idle: 0, work: 3 }, life: 2.5, speed: 0.08, spread: 0.4, rise: 0.2, size: [0.02, 0.01], color: 0xeaf6ff, color2: 0xb8dcff, alpha: 1, glow: true, damage: [0, 0.85] });
  return { data: { growth, cloth } };
}

export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the stones heave up out of the turf one after another, the crater opens, the crystal grows, the cloths are hung
    for (let i = 0; i < 7; i++) B['stone' + i].scale.set(1, s(0.5 + i * 0.03, 0.7 + i * 0.03), 1);
    B.tri.scale.set(1, s(0.6, 0.82), 1); B.lintel.scale.setScalar(s(0.82, 0.9));
    B.iron.scale.setScalar(s(0.55, 0.75)); B.crystal.scale.setScalar(s(0.75, 0.92));
    B.ground.scale.set(s(0.5, 0.7), 1, s(0.5, 0.7)); B.props.scale.setScalar(s(0.9, 1));
    B.floor.scale.set(s(0.6, 0.78), 1, s(0.6, 0.78)); B.charms.scale.setScalar(s(0.9, 0.96)); B.charmsP.scale.setScalar(s(0.92, 1));
    B.glint.scale.setScalar(tiny);
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  for (const c of d.cloth) C.clothPose(P, c, phase, 0.6);
  // the charms stir
  B.charms.rotation.set(0.06 * Math.sin(w * 2), 0, 0.03 * Math.sin(w * 3 + 1));
  // the glint: resting low and dim when idle; at work it climbs the tall prism again and again
  if (clip === 'work') { const t = (phase * 2) % 1; B.glint.position.y += 0.45 * t; B.glint.scale.setScalar(Math.max(tiny, Math.sin(PI * t))); }
  else B.glint.scale.setScalar(Math.max(tiny, 0.3 + 0.2 * Math.sin(w)));
}
