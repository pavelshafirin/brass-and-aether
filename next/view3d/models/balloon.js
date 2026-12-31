// Skywatch Aerostat (Brass Concord): an observation balloon made free. A pear-shaped envelope of twelve doped-canvas
// gores (weathered, patched, the crown cap and a band in the owner's colour) in a diamond rope net gathered by load
// lines to a brass ring; a wicker basket under a laced canvas hood (no figures: 30 Dec), its big brass telescope, which
// sweeps the ground, coming up through a hatch ring; a signal lamp that blinks; a little engine on the basket's back driving the pusher on its
// outrigger by a belt; the canvas rudder on its boom; and under the floor the rack of five claws that hold the Mites.
// Built on the model contract (MODELS.md) with the Concord parts library. See roster/concord.md, "Skywatch Aerostat".
//
// Scale: the crew figure is 0.70 tall, so the envelope is 1.2 across (radius 0.6, the unit's footprint) and the
// basket 0.44 square and 0.36 deep (the rim at the observer's waist). The origin is the envelope's centre, flown at
// meta.fly (3.9). The rack holds each Mite's body centre at RACK_H above the ground: the Mite's own `drop` clip starts
// from the same height (mite.js DROP_H), so the engine's drop path begins where the claw lets go (socket `rack`).
// Variants m1..m5: the rack holds at least that many Mites (from the snapshot's mite count; the engine's INSTANCE).
import * as C from '../parts/concord.js';

const TAU = Math.PI * 2, PI = Math.PI;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const FLY = 3.9;
const ER = 0.6, EY = 1.05;                // the envelope's radius, its vertical stretch
const RING = -0.7;                        // the load ring under the neck
const RIM = -1.0, BF = -1.36, BW = 0.44;  // the basket: its rim, its floor, its width
const RACK_H = 2.4;                // a held Mite's centre above the ground (= mite.js BY + DROP_H)
const RACK = RACK_H - FLY;                // ... in the model's frame (-1.5)
const NM = 5, GORES = 12;

export const meta = {
  id: 'balloon', name: 'Skywatch Aerostat', kind: 'unit', faction: 'concord', class: 'medium', radius: 0.6, height: 1.95,
  fly: FLY,
  clips: {
    idle: { dur: 4, loop: true, fps: 15 },
    fly: { dur: 4, loop: true, fps: 15 },
    assemble: { dur: 8, loop: true, fps: 15 },
    // the Drop Mites command: played on the carrier as the cast 'drop' (e.castT, e.castAb = 'drop')
    cast_drop: { dur: 0.4, loop: false, fps: 30 },
    death: { dur: 1.6, loop: false, fps: 30 },
  },
  variants: ['m1', 'm2', 'm3', 'm4', 'm5'],
  // the basket lags behind turns; the rudder answers them
  drivers: [{ bone: 'basket', channel: 'steer', axis: [0, 0, 1], rate: -0.15 }, { bone: 'rudder', channel: 'steer', axis: [0, 1, 0], rate: 0.8 },
    { bone: 'basket', channel: 'climb', axis: [1, 0, 0], rate: -0.05 }],
};

function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { y: 0, sway: 0, roll: 0, scope: 0, scopeP: 0, prop: t * TAU * 9, claw: 0, gone: 0, die: -1, bend: 0, look: 0 };
  s.y = 0.04 * Math.sin(t * TAU / 4); s.sway = 0.04 * Math.sin(t * TAU / 4 + 1); s.roll = 0.025 * Math.sin(t * TAU / 5.3);
  if (clip === 'idle' || clip === 'fly') {
    // the observer sweeps the ground below with his telescope: a slow pan, a pause, back
    s.scope = 1.1 * Math.sin(phase * TAU); s.scopeP = 0.08 * Math.sin(phase * TAU * 2); s.look = s.scope * 0.6;
  } else if (clip === 'assemble') {
    // bent over the bench at the rail, winding a Mite: the bench side, a nod with each turn of the key
    s.bend = 0.35 + 0.06 * Math.sin(phase * TAU * 16); s.look = -1.2; s.scope = -0.4;
  } else if (clip === 'cast_drop') {
    // the claws spring open; the Mites they held are gone at once (the Mite units, placed under the rack by the
    // engine, fall from here with their own clip)
    s.claw = smooth(phase / 0.25); s.gone = 1;
  } else if (clip === 'death') {
    // the envelope rips and empties, the basket falls; the aether flares out (fx)
    s.die = phase; const k = smooth(phase / 0.7); s.y = -FLY * k * k * 0.9; s.sway = 0.5 * k; s.gone = 1;
  }
  return s;
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.position.y += s.y;
  B.basket.rotation.x += s.sway; B.basket.rotation.z += s.roll;
  B.scope.rotation.y = s.scope; B.scope.rotation.x = s.scopeP;
  B.observer.rotation.y = s.look; B.observer.rotation.x = s.bend;
  B.prop.rotation.z = s.prop;
  for (let i = 1; i <= NM; i++) {
    B['claw_' + i].rotation.x = -1.0 * s.claw;
    if (s.gone) B['mite_' + i].scale.setScalar(1e-4);
  }
  if (s.die >= 0) {
    // the envelope collapses: flattened, shrinking, tilting over its rip
    const k = smooth(s.die / 0.6);
    B.env.scale.set(1 - 0.45 * k, 1 - 0.75 * k, 1 - 0.35 * k); B.env.rotation.z = 0.7 * k; B.env.position.y += 0.25 * k;
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2, M = K.M, m = C.mats(K);
  const seg = (n, min = 3) => Math.max(min, Math.round(n * [1, 0.5, 0.3][lod]));
  // doped canvas: the library's airship canvas (C.dope, palette C.DOPE), shared with the moored ships at the Aerodrome and the Dock
  const mCanvas = C.dope(K, C.DOPE.buff), mCanvas2 = C.dope(K, C.DOPE.tan), mPatch = C.dope(K, C.DOPE.patch), mTC = M.cloth(0xb0a898, { team: 0.9 });
  const mRope = m.rope, mWicker = M.wood({ color: 0x9a7a44, rough: 0.95 }), mWickerD = M.wood({ color: 0x6e5430, rough: 0.95 });
  const mLens = M.glow(0x9ff0ff, 1.4, { night: 3, color: 0x2a6070, rough: 0.1 }), mLamp = M.lamp(K.PAL.lamp, 0.1, 2.5), mRed = M.glow(0xff3a20, 2.5, { night: 4 });
  const mCase = M.plate({ color: 0x5e6266, rep: [1, 1] });
  K.bone('body', { pos: [0, 0, 0] });
  K.bone('env', { parent: 'body' });
  K.bone('basket', { parent: 'body', pos: [0, RING, 0] });
  const by = (y) => y - RING;                 // a height in the model's frame, in the basket's
  K.bone('observer', { parent: 'basket', pos: [-0.07, by(BF + 0.02), -0.04] });
  K.bone('scope', { parent: 'basket', pos: [0.12, by(RIM + 0.1), 0.12] });
  K.bone('prop', { parent: 'basket', pos: [0, by(RIM - 0.02), -0.56] });
  K.bone('rudder', { parent: 'basket', pos: [0, by(RIM + 0.04), -0.66] });
  for (let i = 1; i <= NM; i++) {
    const a = (i - 0.5) / NM * TAU;
    K.bone('claw_' + i, { parent: 'basket', pos: [Math.sin(a) * 0.1, by(BF - 0.08), Math.cos(a) * 0.1], rot: [0, a, 0] });
    K.bone('mite_' + i, { parent: 'basket', pos: [Math.sin(a) * 0.17, by(RACK), Math.cos(a) * 0.17], rot: [0, a, 0] });
  }
  K.socket('rack', { bone: 'basket', pos: [0, by(RACK), 0] });
  const E = C.part(K, 'env', {}, 'env'), Bk = C.part(K, 'basket', {}, 'basket'), on = (b) => C.part(K, b, {}, b);
  const rod = (P, a, b, r, mat, n = 4) => P.rod(a, b, r, mat, { seg: L2 ? 3 : n, open: true });

  // ================================================================ the envelope
  // a pear: round above, drawn in to the neck; each gore its own strip so the canvas can alternate (weathered) and
  // bulge a little between the seams
  const prof = (u) => { const a = u * PI; return [Math.sin(a) * ER * (u > 0.5 ? 0.6 + 0.4 * Math.sin(u * PI) : 1), Math.cos(a) * ER * EY]; };   // u 0 top .. 1 neck
  const nr = [22, 11, 6][lod], ng = L2 ? 1 : GORES, per = [4, 2, 10][lod];
  const capU = 0.2;                                                     // the crown cap down to here (the owner's colour)
  for (let gI = 0; gI < ng; gI++) {
    const th0 = gI / ng * TAU, th1 = (gI + 1) / ng * TAU;
    for (const [u0, u1, mat] of [[0, capU, mTC], [capU, 1, gI % 2 ? mCanvas2 : mCanvas]]) {
      const pos = [], idx = [], rows = Math.max(2, Math.round(nr * (u1 - u0)));
      for (let i = 0; i <= rows; i++) {
        const u = u0 + (u1 - u0) * i / rows, [r, y] = prof(u);
        for (let j = 0; j <= per; j++) { const v = j / per, th = th0 + (th1 - th0) * v, f = 1 + (L2 ? 0 : 0.03 * Math.sin(v * PI) * Math.sin(u * PI)); pos.push(Math.cos(th) * r * f, y, Math.sin(th) * r * f); }
      }
      // (wound so the outside faces out: wound the other way, the near half of the envelope was culled and its inside
      // showed through, the owner's note 94: 'the front side on the transport and the spotter')
      for (let i = 0; i < rows; i++) for (let j = 0; j < per; j++) { const a = i * (per + 1) + j, b = a + per + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      E.add(g, mat, { uv: false });
    }
  }
  // the band at the equator in the owner's colour, and the seams (a raised cord along each gore line)
  { const pts = []; for (const u of [0.43, 0.5]) pts.push(prof(u)); E.add(K.lathe(pts.map(([r, y]) => [r * 1.035, y]).reverse(), seg(36, 10)), mTC, { uv: false }); }
  if (!L2) for (let gI = 0; gI < GORES; gI += L0 ? 1 : 2) {
    const th = gI / GORES * TAU, pts = []; for (let i = 0; i <= 12; i++) { const [r, y] = prof(0.04 + i / 12 * 0.9); pts.push([Math.cos(th) * (r + 0.004), y, Math.sin(th) * (r + 0.004)]); }
    E.add(K.tube(pts, 0.004, { seg: L0 ? 14 : 10, radial: 3 }), mRope, { uv: false });
  }
  // patches: squares of darker canvas sewn over old tears (stitched borders up close)
  if (!L2) for (const [u, th, sz] of [[0.32, 0.6, 0.09], [0.58, 2.3, 0.07], [0.4, 3.9, 0.1], [0.66, 5.2, 0.06], [0.28, 4.6, 0.05]]) {
    const [r, y] = prof(u), n = [Math.cos(th) * Math.sin(u * PI), Math.cos(u * PI) / EY, Math.sin(th) * Math.sin(u * PI)];
    E.add(new THREE.PlaneGeometry(sz, sz * 1.2), mPatch, { pos: [Math.cos(th) * (r + 0.012), y, Math.sin(th) * (r + 0.012)], q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...n).normalize()), uv: false });
  }
  // the diamond net over the upper envelope: cords spiralling both ways from the crown to the equator, gathered at the
  // bottom into the load lines (LOD 1: meridian cords only)
  if (L0) for (const dir of [1, -1]) for (let k = 0; k < 12; k++) {
    const pts = []; for (let i = 0; i <= 10; i++) { const u = 0.06 + i / 10 * 0.5, th = k / 12 * TAU + dir * u * 2.2, [r, y] = prof(u); pts.push([Math.cos(th) * (r + 0.008), y, Math.sin(th) * (r + 0.008)]); }
    E.add(K.tube(pts, 0.0035, { seg: 12, radial: 3 }), mRope, { uv: false });
  }
  // the load lines: from the net's foot round the equator down to the load ring
  const nl = L0 ? 12 : L1 ? 8 : 0;
  for (let k = 0; k < nl; k++) { const th = (k + 0.5) / nl * TAU, [r, y] = prof(0.56); rod(E, [Math.cos(th) * (r + 0.008), y, Math.sin(th) * (r + 0.008)], [Math.cos(th) * 0.22, RING, Math.sin(th) * 0.22], 0.004, mRope, 3); }
  // the crown: a brass valve with the aether lens on top, a pennant on a short staff
  E.add(K.cyl(0.08, 0.1, 0.05, seg(14, 6)), m.brass, { pos: [0, ER * EY - 0.005, 0] });
  E.add(K.ball(0.05, seg(12, 5), seg(8, 4)), mLens, { pos: [0, ER * EY + 0.05, 0] });
  if (!L2) { rod(E, [0.07, ER * EY, 0], [0.07, ER * EY + 0.22, 0], 0.005, m.dark); E.add(K.extrude([[0, 0], [-0.24, 0.025], [0, 0.07]], 0.004, 0), mTC, { pos: [0.07, ER * EY + 0.14, 0], rot: [0, PI / 2, 0] }); }
  // the neck under the envelope (the appendix the gas is let in by) and the valve line down to the basket
  E.add(K.cyl(0.07, 0.1, 0.08, seg(12, 5), true), mCanvas2, { pos: [0, -ER * EY + 0.01, 0] });
  if (!L2) rod(E, [0.03, -ER * EY, 0], [0.03, RIM + 0.05, 0.05], 0.003, mRope, 3);

  // ================================================================ the load ring and the basket
  if (!L2) Bk.add(new THREE.TorusGeometry(0.24, 0.014, 4, seg(18, 6)), m.brass, { rot: [PI / 2, 0, 0], uv: false });
  const h = BW / 2;
  for (const [x, z] of [[h, h], [-h, h], [h, -h], [-h, -h]]) rod(Bk, [x * 0.75, 0, z * 0.75], [x, by(RIM), z], 0.006, mRope);
  // the basket: woven sides (stakes and weave bands up close), a leather rim, the floor rails under it
  if (L2) Bk.add(C.cbox(K, BW, RIM - BF, BW, 0), mWicker, { pos: [0, by((RIM + BF) / 2), 0] });
  else for (const [sx, sz, w, d] of [[h, 0, 0.03, BW], [-h, 0, 0.03, BW], [0, h, BW, 0.03], [0, -h, BW, 0.03]]) Bk.add(C.cbox(K, w, RIM - BF, d, 0), mWicker, { pos: [sx * 0.97, by((RIM + BF) / 2), sz * 0.97] });
  Bk.add(C.cbox(K, BW - 0.02, 0.02, BW - 0.02, 0), mWickerD, { pos: [0, by(BF + 0.01), 0] });
  if (L0) for (let k = 0; k < 4; k++) for (const [sx, sz, w, d] of [[h, 0, 0.006, BW], [-h, 0, 0.006, BW], [0, h, BW, 0.006], [0, -h, BW, 0.006]]) Bk.add(new THREE.BoxGeometry(w + 0.01, 0.018, d + 0.01), mWickerD, { pos: [sx * 0.97, by(BF + 0.06 + k * 0.08), sz * 0.97], uv: false });
  if (!L2) for (const [sx, sz, w, d] of [[h, 0, 0.05, BW + 0.04], [-h, 0, 0.05, BW + 0.04], [0, h, BW + 0.04, 0.05], [0, -h, BW + 0.04, 0.05]]) Bk.add(new THREE.BoxGeometry(w, 0.03, d), m.leather, { pos: [sx, by(RIM), sz], uv: false });
  if (!L2) for (const sd of [-1, 1]) Bk.add(new THREE.BoxGeometry(0.03, 0.03, BW + 0.06), m.oak, { pos: [sd * 0.14, by(BF - 0.02), 0], uv: false });
  // ballast sacks hung over the rim, the signal lamp on its bracket at the front corner
  if (!L2) for (const [x, z] of [[h + 0.04, 0.08], [h + 0.04, -0.1], [-h - 0.04, -0.04], [0.1, -h - 0.04]]) Bk.add(K.ball(0.045, L0 ? 7 : 5, L0 ? 5 : 3), mPatch, { pos: [x, by(RIM - 0.08), z], scale: [0.8, 1.3, 0.8] });
  Bk.add(K.cyl(0.03, 0.035, 0.07, seg(8, 4)), m.brass, { pos: [h - 0.02, by(RIM + 0.06), h - 0.02] });
  Bk.add(K.ball(0.026, L2 ? 4 : 6, L2 ? 2 : 4), mLamp, { pos: [h - 0.02, by(RIM + 0.11), h - 0.02] });
  // the bench at the port rail where Mites are wound, a Mite on it with its key out
  Bk.add(C.cbox(K, 0.12, 0.02, 0.16, 0), m.oak, { pos: [-h + 0.08, by(RIM - 0.04), 0.1] });
  if (!L2) { Bk.add(C.cbox(K, 0.06, 0.045, 0.08, 0), mCase, { pos: [-h + 0.08, by(RIM), 0.1] }); Bk.add(K.cyl(0.004, 0.004, 0.05, 4), m.brass, { pos: [-h + 0.08, by(RIM), 0.02], rot: [PI / 2, 0, 0] }); }
  // (30 Dec, the owner: no figures on the machines) the basket covered: a laced canvas hood over it with a hatch ring
  // where the telescope's post comes through, the instrument case at the front (a barometer's dial and a compass in
  // its brass-bound lid), so the telescope is worked from inside and the basket does not read as left empty
  Bk.add(C.cbox(K, BW - 0.01, 0.04, BW - 0.01, L0 ? 0.015 : 0), mCanvas2, { pos: [0, by(RIM + 0.025), 0] });
  if (!L2) Bk.add(C.cbox(K, BW * 0.7, 0.03, BW * 0.7, L0 ? 0.012 : 0), mCanvas2, { pos: [0, by(RIM + 0.055), 0] });
  if (L0) for (const sd of [-1, 1]) for (let k = -2; k <= 2; k++) { Bk.add(new THREE.BoxGeometry(0.006, 0.04, 0.006), mRope, { pos: [sd * (h - 0.002), by(RIM + 0.02), k * 0.08], uv: false }); Bk.add(new THREE.BoxGeometry(0.006, 0.04, 0.006), mRope, { pos: [k * 0.08, by(RIM + 0.02), sd * (h - 0.002)], uv: false }); }
  if (!L2) Bk.add(K.cyl(0.045, 0.05, 0.03, seg(12, 6)), m.brass, { pos: [0.12, by(RIM + 0.07), 0.12] });
  Bk.add(C.cbox(K, 0.1, 0.07, 0.08, L0 ? 0.006 : 0), mCase, { pos: [-0.08, by(RIM + 0.09), h - 0.06] });
  if (!L2) {
    Bk.add(K.cyl(0.026, 0.026, 0.008, seg(10, 6)), m.brass, { pos: [-0.08, by(RIM + 0.095), h - 0.018], rot: [PI / 2, 0, 0] });
    Bk.add(K.cyl(0.02, 0.02, 0.004, seg(10, 6)), M.custom({ name: 'dial', color: 0xe8e0c8, rough: 0.5 }), { pos: [-0.08, by(RIM + 0.095), h - 0.013], rot: [PI / 2, 0, 0] });
    Bk.add(K.cyl(0.022, 0.022, 0.012, seg(10, 6)), m.brass, { pos: [-0.08, by(RIM + 0.13), h - 0.06] });
  }
  // the telescope on its pivot post (its objective an aether lens)
  rod(Bk, [0.12, by(RIM - 0.02), 0.12], [0.12, by(RIM + 0.1), 0.12], 0.012, m.dark);
  const Sc = on('scope');
  Sc.add(K.cyl(0.03, 0.045, 0.44, seg(12, 5)), m.brass, { pos: [0, 0.01, 0.12], rot: [PI / 2 + 0.45, 0, 0] });
  if (!L2) for (const z of [-0.03, 0.12, 0.27]) Sc.add(K.cyl(0.048, 0.048, 0.02, seg(12, 5)), m.dark, { pos: [0, 0.01 - (z - 0.12) * 0.43, z], rot: [PI / 2 + 0.45, 0, 0] });
  Sc.add(K.cyl(0.044, 0.044, 0.01, seg(12, 5)), mLens, { pos: [0, -0.08, 0.32], rot: [PI / 2 + 0.45, 0, 0] });
  // ---- the engine on the basket's back: a little boiler and its stack, the belt up to the pusher on its outrigger
  Bk.add(K.cyl(0.06, 0.06, 0.16, seg(10, 5)), m.copper, { pos: [0, by(RIM - 0.08), -h - 0.07] });
  Bk.add(C.cbox(K, 0.1, 0.05, 0.08, 0), m.dark, { pos: [0, by(RIM - 0.18), -h - 0.07] });
  Bk.add(K.cyl(0.015, 0.02, 0.16, 5, true), m.dark, { pos: [0.05, by(RIM + 0.06), -h - 0.07] });
  if (!L2) Bk.add(K.cyl(0.04, 0.04, 0.02, seg(10, 5)), m.brass, { pos: [-0.06, by(RIM - 0.12), -h - 0.07], rot: [0, 0, PI / 2] });
  for (const sd of [-1, 1]) rod(Bk, [sd * 0.08, by(RIM), -h], [0, by(RIM - 0.02), -0.56], 0.01, m.oak);
  rod(Bk, [0, by(BF + 0.05), -h], [0, by(RIM - 0.02), -0.54], 0.008, m.dark);
  if (!L2) { rod(Bk, [-0.065, by(RIM - 0.1), -h - 0.07], [-0.02, by(RIM - 0.02), -0.53], 0.004, m.leather, 3); rod(Bk, [-0.065, by(RIM - 0.14), -h - 0.07], [-0.02, by(RIM - 0.06), -0.53], 0.004, m.leather, 3); }
  Bk.add(K.cyl(0.035, 0.035, 0.03, seg(10, 5)), m.brass, { pos: [0, by(RIM - 0.02), -0.53], rot: [PI / 2, 0, 0] });
  const Pr = on('prop');
  for (let i = 0; i < 2; i++) Pr.add(C.cbox(K, 0.035, 0.3, 0.012, 0), m.walnut, { rot: [0.3, 0, i * PI / 2] });
  Pr.add(K.ball(0.025, 6, 4), m.brass, { pos: [0, 0, -0.01] });
  rod(Bk, [0, by(RIM - 0.02), -0.56], [0, by(RIM + 0.04), -0.66], 0.008, m.oak);
  const Rd = on('rudder');
  Rd.add(K.extrude([[0, -0.1], [-0.2, -0.07], [-0.2, 0.16], [0, 0.13]], 0.005, 0), mTC, { rot: [0, PI / 2, 0] });
  if (!L2) Rd.add(K.cyl(0.005, 0.005, 0.24, 3, true), m.oak, { pos: [0, 0.02, 0] });
  // ---- the Mite rack: a ring and five claws under the floor, each holding a Mite curled up (on with its variant bit)
  if (!L2) Bk.add(new THREE.TorusGeometry(0.12, 0.01, 4, seg(14, 6)), m.dark, { pos: [0, by(BF - 0.06), 0], rot: [PI / 2, 0, 0], uv: false });
  rod(Bk, [0, by(BF), 0], [0, by(BF - 0.07), 0], 0.014, m.dark);
  for (let i = 1; i <= NM; i++) {
    const Cl = on('claw_' + i);
    if (!L2) Cl.add(C.cbox(K, 0.014, 0.1, 0.014, 0), m.dark, { pos: [0, -0.05, 0.02] });
    if (!L2) for (const sd of [-1, 1]) Cl.add(C.cbox(K, 0.01, 0.012, 0.07, 0), m.steel, { pos: [sd * 0.035, -0.09, 0.06] });
    // the curled Mite: casing, the owner's stripe, the red lens, the key (as the Mite's far model)
    const Mt = on('mite_' + i), v = 'm' + i;
    Mt.add(C.cbox(K, 0.1, 0.075, 0.12, L0 ? 0.012 : 0), mCase, { variant: v });
    if (!L2) Mt.add(C.cbox(K, 0.03, 0.01, 0.12, 0), m.platePaint, { pos: [0, 0.04, 0], variant: v });
    if (!L2) Mt.add(K.ball(0.014, 5, 3), mRed, { pos: [0, 0, 0.065], variant: v });
    if (L0) Mt.add(C.cbox(K, 0.05, 0.01, 0.006, 0), m.brass, { pos: [0, 0.01, -0.075], variant: v });
  }
  // ---- lights and smoke
  K.light({ bone: 'env', pos: [0, ER * EY + 0.06, 0], color: 0x9ff0ff, size: 0.6, day: 0.25, night: 0.9 });
  K.light({ bone: 'env', pos: [0, 0.1, 0], color: 0x7fe0f0, size: 1.4, day: 0, night: 0.12 });       // the aether's faint glow through the canvas
  K.light({ bone: 'basket', pos: [h - 0.02, by(RIM + 0.11), h - 0.02], color: K.PAL.lamp, size: 0.35, day: 0.05, night: 0.9, curve: { default: [1, 1, 1, 0.1, 1, 0.1, 1, 1] } });
  K.emit('smoke', { bone: 'basket', pos: [0.05, by(RIM + 0.15), -h - 0.07], dir: [0, 0.4, -1], rate: { idle: 2, fly: 3, assemble: 2, death: 0 }, life: 1.2, speed: 0.3, spread: 0.1, size: [0.02, 0.12], color: 0x3a3634, color2: 0x9a9590, alpha: 0.35 });
  K.emit('motes', { bone: 'env', pos: [0, 0, 0], rate: { death: 60 }, curve: { death: [1, 1, 0.5, 0, 0, 0] }, life: 1.0, speed: 1.2, spread: 1, size: [0.04, 0.1], color: 0x7fe8ff, label: 'aether burst' });
}
