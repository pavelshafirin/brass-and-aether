// The Codex's two stages (layout.js STAGES): the floors the kinds are shown on, laid level over the ground, and what
// stands round them, all of it outside the camera's corridor. muster.js puts the kind on show there.
//   The Concord's: a railway turntable sunk in setts on the open plateau north of the airfield, its deck of oak baulks
// on iron girders turning under the subject (turn()), a ring rail round its pit, two gas floodlamps on posts at the
// back and a gantry's legs and beam beyond, so a machine reads as brought out to be looked over.
//   The Court's: an old round dais of mossy stone in a glade of its own, carved in rings, a crescent of seven
// standing stones behind it with a faint light between them, the moon's light on it at night.
import * as THREE from 'three';
import { STAGES } from './layout.js';
const TAU = Math.PI * 2;

function canvas(n, paint) { const c = document.createElement('canvas'); c.width = c.height = n; paint(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// the turntable's deck seen from above: oak baulks across, worn and oiled along the rails, iron edges and bolts
function deckTex() {
  return canvas(1024, (g, n) => { const R = rnd(7);
    g.fillStyle = '#2a241e'; g.fillRect(0, 0, n, n);
    const bw = n / 22;
    for (let i = 0; i < 22; i++) { const y = i * bw, v = 70 + R() * 40;
      g.fillStyle = `rgb(${v + 22 | 0},${v + 8 | 0},${v - 12 | 0})`; g.fillRect(0, y + 2, n, bw - 4);
      for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(30,20,12,${0.08 + R() * 0.12})`; g.lineWidth = 1 + R() * 2; const yy = y + 4 + R() * (bw - 8); g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(n * 0.3, yy + (R() - 0.5) * 6, n * 0.6, yy + (R() - 0.5) * 6, n, yy + (R() - 0.5) * 4); g.stroke(); }
      for (const x of [n * 0.18, n * 0.82]) { g.fillStyle = '#5a5650'; g.beginPath(); g.arc(x, y + bw / 2, 5, 0, TAU); g.fill(); } }
    // the running rails across the deck, and the oil and soot along them
    for (const x of [n * 0.44, n * 0.56]) { const gr = g.createLinearGradient(x - 60, 0, x + 60, 0); gr.addColorStop(0, 'rgba(10,8,6,0)'); gr.addColorStop(0.5, 'rgba(10,8,6,0.55)'); gr.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = gr; g.fillRect(x - 60, 0, 120, n);
      g.fillStyle = '#3e3a36'; g.fillRect(x - 7, 0, 14, n); g.fillStyle = '#7a746c'; g.fillRect(x - 2, 0, 4, n); }
    // the deck's iron rim
    g.strokeStyle = '#3a3836'; g.lineWidth = 26; g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 13, 0, TAU); g.stroke();
    for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; g.fillStyle = '#6a6660'; g.beginPath(); g.arc(n / 2 + Math.cos(a) * (n / 2 - 13), n / 2 + Math.sin(a) * (n / 2 - 13), 4, 0, TAU); g.fill(); }
  });
}
// the dais's top: worn stone in rings of slabs, a carved band of runes, moss in the joints and spreading from the edge
function daisTex() {
  return canvas(1024, (g, n) => { const R = rnd(11), c = n / 2;
    g.fillStyle = '#5c5e58'; g.fillRect(0, 0, n, n);
    const rings = [0, 0.16, 0.34, 0.52, 0.72, 0.86, 1.0];
    for (let r = 0; r < rings.length - 1; r++) { const r0 = rings[r] * c, r1 = rings[r + 1] * c, k = Math.max(1, Math.round(TAU * (r0 + r1) / 2 / 120));
      for (let i = 0; i < k; i++) { const a0 = i / k * TAU + r * 0.37, a1 = (i + 1) / k * TAU + r * 0.37, v = 82 + R() * 34;
        g.fillStyle = `rgb(${v | 0},${v + 3 | 0},${v - 6 | 0})`; g.beginPath(); g.arc(c, c, r1 - 3, a0 + 0.006, a1 - 0.006); g.arc(c, c, Math.max(0, r0 + 3), a1 - 0.006, a0 + 0.006, true); g.closePath(); g.fill();
        for (let q = 0; q < 30; q++) { const a = a0 + R() * (a1 - a0), rr = r0 + R() * (r1 - r0); g.fillStyle = `rgba(${R() < 0.5 ? '30,32,28' : '150,150,140'},${0.05 + R() * 0.08})`; g.beginPath(); g.arc(c + Math.cos(a) * rr, c + Math.sin(a) * rr, 2 + R() * 9, 0, TAU); g.fill(); } } }
    // the carved band: runes round the fourth ring
    g.save(); g.translate(c, c); g.strokeStyle = 'rgba(28,32,30,0.8)'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 36; i++) { g.save(); g.rotate(i / 36 * TAU); g.translate(0, -0.62 * c); const s = 16;
      g.beginPath(); g.moveTo(0, -s); g.lineTo(0, s); const kind = (i * 7) % 5;
      if (kind === 0) { g.moveTo(0, -s * 0.4); g.lineTo(s * 0.6, -s); } else if (kind === 1) { g.moveTo(-s * 0.6, -s * 0.2); g.lineTo(s * 0.6, s * 0.4); } else if (kind === 2) { g.moveTo(0, 0); g.lineTo(s * 0.6, -s * 0.5); g.moveTo(0, 0); g.lineTo(-s * 0.6, -s * 0.5); } else if (kind === 3) { g.moveTo(s * 0.5, -s); g.lineTo(s * 0.5, s); g.moveTo(0, -s); g.lineTo(s * 0.5, 0); } else { g.moveTo(-s * 0.5, s * 0.5); g.lineTo(s * 0.5, -s * 0.5); }
      g.stroke(); g.restore(); } g.restore();
    // moss: in the joints and creeping in from the rim
    for (let i = 0; i < 2600; i++) { const a = R() * TAU, rr = c * (1 - Math.pow(R(), 2.2) * 0.9), x = c + Math.cos(a) * rr, y = c + Math.sin(a) * rr;
      g.fillStyle = `rgba(${50 + R() * 30 | 0},${80 + R() * 40 | 0},${30 + R() * 20 | 0},${0.12 + R() * 0.25})`; g.beginPath(); g.arc(x, y, 2 + R() * 7, 0, TAU); g.fill(); }
  });
}
function side(tex, rep) { const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, 1); t.needsUpdate = true; return t; }

export function makeStages(ctx) {
  const H = ctx.heightAt, group = new THREE.Group(); group.name = 'codex-stages';
  const out = {};
  // the floor is level: its top a little over the highest ground under it, its skirt down below the lowest
  const level = (s, r) => { let hi = -1e9, lo = 1e9; for (let i = 0; i < 48; i++) for (const k of [0.35, 0.7, 1]) { const a = i / 48 * TAU, y = H(s.x + Math.cos(a) * r * k, s.z + Math.sin(a) * r * k); hi = Math.max(hi, y); lo = Math.min(lo, y); } return [Math.max(hi, H(s.x, s.z)), lo]; };
  { // ---- the Concord's turntable
    const s = STAGES.concord, R0 = 3.6, [hi, lo] = level(s, R0 + 0.8), top = hi + 0.12; s.y = top;
    const iron = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.55, metalness: 0.75 }), stone = new THREE.MeshStandardMaterial({ color: 0x6e6a62, roughness: 0.92 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0, 0.16, 72), [new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 0.8, metalness: 0.4 }), new THREE.MeshStandardMaterial({ map: deckTex(), roughness: 0.78 }), iron]);
    deck.position.set(0, top - 0.08, 0); deck.receiveShadow = true;
    const turn = new THREE.Group(); turn.position.set(s.x, 0, s.z); turn.add(deck);
    // the pit's kerb: a ring of dressed stone round the deck with the ring rail on it, and the pit wall below
    const kerb = new THREE.Mesh(new THREE.RingGeometry(R0 + 0.05, R0 + 0.75, 72, 1).rotateX(-Math.PI / 2), stone); kerb.position.set(s.x, top - 0.02, s.z); kerb.receiveShadow = true;
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R0 + 0.75, R0 + 0.9, top - lo + 0.4, 72, 1, true), stone); wall.position.set(s.x, (top + lo - 0.4) / 2 - 0.02, s.z);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(R0 + 0.3, 0.045, 6, 96).rotateX(Math.PI / 2), iron); rail.position.set(s.x, top + 0.01, s.z);
    group.add(turn, kerb, wall, rail);
    // the approach road: two rails running off the deck to the north-east, the way machines are brought on
    // (behind the subject, low: it reads as a yard and not as clutter)
    const back = s.az + Math.PI, bx = Math.sin(back), bz = Math.cos(back);
    for (const off of [-0.35, 0.35]) { const L = 9, cx = s.x + bx * (R0 + 0.8 + L / 2) + Math.cos(back) * off, cz = s.z + bz * (R0 + 0.8 + L / 2) - Math.sin(back) * off;
      const r = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, L), iron); r.position.set(cx, H(cx, cz) + 0.04, cz); r.rotation.y = back; group.add(r); }
    // floodlamps: two gas lamps on tall iron posts at the back corners, their heads turned on the deck
    out.lamps = [];
    for (const da of [-1.05, 1.05]) { const a = back + da, x = s.x + Math.sin(a) * 6.3, z = s.z + Math.cos(a) * 6.3, y0 = H(x, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8), iron); post.position.set(x, y0 + 2.1, z);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.42, 10), iron); head.position.set(x, y0 + 4.25, z); head.lookAt(s.x, top + 1, s.z); head.rotateX(Math.PI / 2);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), new THREE.MeshBasicMaterial({ color: 0xffd8a0 })); glass.position.copy(head.position).lerp(new THREE.Vector3(s.x, top + 1, s.z), 0.04); glass.lookAt(s.x, top + 1, s.z);
      group.add(post, head, glass); if (ctx.glows) ctx.glows.add(glass.position.x, glass.position.y, glass.position.z, 0xffd090, 0.9, 0); out.lamps.push(glass.position.clone()); }
    // a gantry beyond: two lattice legs and a beam, well back, against the sky
    { const a = back, d = 12, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, px = Math.cos(a), pz = -Math.sin(a), y0 = H(x, z);
      for (const o of [-5, 5]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 0.35), iron); leg.position.set(x + px * o, y0 + 3.1, z + pz * o); group.add(leg); }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.45, 0.4), iron); beam.position.set(x, y0 + 6.2, z); beam.rotation.y = a + Math.PI / 2; group.add(beam);
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 4), iron); hook.position.set(x + px * 1.5, y0 + 5.0, z + pz * 1.5); group.add(hook); }
    out.concord = { turn: (a) => { turn.rotation.y = a; }, top };
  }
  { // ---- the Court's dais
    const s = STAGES.court, R0 = 3.5, [hi, lo] = level(s, R0), top = hi + 0.3; s.y = top;
    const tex = daisTex(), moss = new THREE.MeshStandardMaterial({ color: 0x55604c, roughness: 0.95 });
    const sideT = canvas(256, (g, n) => { const R = rnd(5); g.fillStyle = '#4c4e48'; g.fillRect(0, 0, n, n); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${R() < 0.6 ? '70,96,46' : '30,32,30'},${0.2 + R() * 0.3})`; g.beginPath(); g.arc(R() * n, n * Math.pow(R(), 0.5), 3 + R() * 10, 0, TAU); g.fill(); } });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(R0, R0 + 0.25, top - lo + 0.3, 72), [new THREE.MeshStandardMaterial({ map: side(sideT, 12), roughness: 0.95 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), moss]);
    dais.position.set(s.x, (top + lo - 0.3) / 2, s.z); dais.receiveShadow = true; dais.castShadow = true; group.add(dais);
    // a lower step round it, half sunk in the moss
    const step = new THREE.Mesh(new THREE.CylinderGeometry(R0 + 0.75, R0 + 0.95, top - lo + 0.05, 60), [new THREE.MeshStandardMaterial({ map: side(sideT, 14), roughness: 0.95 }), moss, moss]);
    step.position.set(s.x, (top - 0.18 + lo - 0.25) / 2, s.z); step.receiveShadow = true; group.add(step);
    // the standing stones: a crescent of seven behind, open to the camera's side
    const back = s.az + Math.PI;
    if (ctx.rigs) for (let i = 0; i < 7; i++) { const a = back + (i - 3) * 0.33, x = s.x + Math.sin(a) * 6.2, z = s.z + Math.cos(a) * 6.2; ctx.rigs.add('menhir', { x, y: H(x, z) - 0.1, z, yaw: a + Math.PI, team: 0x6a4a8a }); }
    if (ctx.glows) { ctx.glows.add(s.x + Math.sin(back) * 5.2, top + 0.5, s.z + Math.cos(back) * 5.2, 0x9fd8ff, 1.4, 1); ctx.glows.add(s.x, top + 0.05, s.z, 0xb8ffd8, 2.2, 1); }
    out.court = { turn() {}, top };
  }
  ctx.scene.add(group);
  out.group = group;
  // ---- the key light: whichever stage has a kind on show is lit from the camera's side and above, a warm lamp's light
  // on the Concord's, a cold moonish one on the Court's, so the subject reads at dusk and at night as well as by day.
  // One light for both stages, in the scene from the start (intensity 0 while the Codex is shut), so opening the Codex
  // does not change the scene's lights and with them every material's program.
  { const key = new THREE.SpotLight(0xffe6c0, 0, 26, 0.42, 0.7, 1.2); key.castShadow = false; group.add(key, key.target);
    out.key = (name, size, look) => { const st = name && STAGES[name];
      if (!st) { key.intensity = 0; return; }
      const b = st.az + 0.35, d = 9 + size * 0.8, n = look ? look.night || 0 : 0, dusk = look ? Math.min(1, Math.max(0, (4.2 - look.sunI) / 3)) : 0;
      key.position.set(st.x + Math.sin(b) * d, st.y + 5 + size * 0.6, st.z + Math.cos(b) * d); key.target.position.set(st.x, st.y + size * 0.4, st.z); key.target.updateMatrixWorld();
      key.color.set(name === 'court' ? (n > 0.5 ? 0xbcd4ff : 0xe8f0ff) : 0xffe2b8); key.distance = d * 2.4; key.angle = Math.min(0.9, Math.atan((size * 0.75 + 1) / d) * 1.3);
      // (by day a touch to fill the shade; at dusk and night the lamp the scene needs)
      key.intensity = (name === 'court' ? 32 : 70) * (0.2 + 0.9 * Math.max(dusk, n)) * (1 + d / 12); };
  }
  return out;
}
