import * as C from '../parts/concord.js';
import * as RS from '../parts/concord_refit.js';   // (n-wing: the refit's sheeting)
// The Steam Foundry (Brass Concord): a Victorian works where the Concord forges its war machines. A brick casting hall
// under a slate roof with a glazed lantern, its gable to the front round a great arched furnace door; an
// iron-ribbed barrel-vault assembly bay to the east, open at the front on a Steam Walker going together on its cradle,
// rails running out to a boiler on a trolley; behind, two brick stacks and the riveted iron cupola furnace; in the
// front yard a vertical boiler driving a horizontal mill engine and its flywheel, coal, pig iron, gas lamps.
// Ported from the look demo to the rig contract (MODELS.md). Everything that stands still is on the root bone; the
// engine (flywheel, crank, connecting rod, crosshead, governor), the two roof ventilators and the flag (a chain of
// four bones it is skinned to) move. Clips: idle (built, nothing in production: the engine stands, the furnace
// banked) and work (producing: the engine turns, the ventilators race, the furnace roars, a welder's arc flickers in
// the bay). The demo's live canvas textures became detail layers of the model's own: a soot / rust / damp decal atlas
// (see-through decal quads, the one blend draw) and the furnace mouth's glow (an emissive layer that flickers in the
// shader). Smoke, sparks and the boiler's whistle are emitters; the halos and the furnace's light are lights.
export const meta = {
  id: 'foundry', name: 'Steam Foundry', kind: 'building', faction: 'concord', class: 'building-large', size: 4, radius: 2.1, height: 4.2,
  clips: {
    // the loops are whole turns of everything that turns: idle, the ventilators once round (1.2 rad/s); work, the
    // flywheel once round (2.4 rad/s), the ventilators one and a half (3.6 rad/s, a whole number of blades), the
    // governor twice; the flag's waves are whole periods of both
    idle: { dur: 2 * Math.PI / 1.2, loop: true, fps: 15 },
    work: { dur: 2 * Math.PI / 2.4, loop: true, fps: 30 },
    // n-wing: the refit into the Heavy Foundry (phase = its progress): scaffold and sheeting go up round the assembly
    // bay; from REFIT_SWAP the Heavy Foundry's own model carries on under the same sheeting (heavyfoundry.js)
    refit: { dur: 1, loop: false, frames: 41 },
  },
  // damage: the library's ruin (fire, smoke, the roof fallen in, scorch) from 60 and 80 %
  variants: C.DMG.slice(),
};

const PI = Math.PI, TAU = PI * 2;
// The demo's yard was 3.72 tiles and its stacks and engine stood out past it; the whole works is drawn at the demo's
// measures and scaled by SCL so that it keeps within size - 0.3 (3.7 tiles) of its 4-tile footprint.
const SCL = 0.955;
const sp = (p) => p.map((v) => v * SCL);
// the engine (shared by build and pose)
const EZ = 1.2, EYc = 0.38, FX = -1.1, RC = 0.09, ROD = 0.3;
// the bay is tall enough for its door to pass a Steam Walker: the door's crown is at 2.30 tiles once scaled (below)
const BX0 = 0.35, BX1 = 1.8, BC = (BX0 + BX1) / 2, BY = 1.8, BRY = 0.7;
const HX = (-1.55 + 0.35) / 2, RY = 2.3, Z1 = 0.55;
const MAST = [HX, RY + 0.08, Z1 + 0.04], FW = 0.48, FH = 0.3, NF = 4;
const VENTS = [-0.6, 0.25];
const crankAt = (a) => { const px = FX + Math.cos(a) * RC, py = EYc + Math.sin(a) * RC, hx = px - Math.sqrt(ROD * ROD - (py - EYc) ** 2); return { px, py, hx }; };

// the refit's sheeting over the assembly bay (the Heavy Foundry's bay and gantry fit inside it): both models build it
// with these numbers (model space), so where the one hands over to the other they look the same
export const REFIT = { w: 1.62, d: 2.66, h: 2.74, pos: [1.04, 0, 0.015], off: 0.1, sides: ['front', 'back', 'right'], derrick: [-0.62, -1.12], mast: 1.0, boom: 1.25, seed: 47, name: 'rf', lean: true };   // (lean: the foundry has no triangles to spare)
export const REFIT_UP = [0, 0.08, 0.2];
export function pose(P, clip, phase, o) {
  if (clip === 'refit') RS.refitSheetPose(P, 'rf', phase, REFIT_UP, null, [0.17, 1.01]); else RS.refitSheetHide(P, 'rf');
  C.waveFlags(P, ['plotFlag'], clip === 'build' ? 0 : phase, 2);
  const B = P.B, t = o.t, work = clip === 'work' ? 1 : 0;
  const a = -t * 2.4 * work, c = crankAt(a);
  B.fly.rotation.z = a; B.crank.rotation.z = a;
  B.head.position.x = c.hx * SCL;
  B.rod.position.set((c.px + c.hx) / 2 * SCL, (c.py + EYc) / 2 * SCL, EZ * SCL);
  B.rod.rotation.z = Math.atan2(c.py - EYc, c.px - c.hx);
  B.gov.rotation.y = -a * 2;
  VENTS.forEach((_, i) => { B['vent' + i].rotation.y = t * (1.2 + 2.4 * work) + i * 1.3; });
  // the flag: a wave running out along it, stronger toward the free edge
  for (let k = 1; k <= NF; k++) {
    const e = k / NF;
    B['flag' + k].rotation.y = (0.28 * Math.sin(7.2 * t - k * 0.9) + 0.12 * Math.sin(2.4 * t - k * 0.5)) * (0.4 + 0.6 * e);
    B['flag' + k].rotation.z = -0.05 * e + 0.03 * Math.sin(7.2 * t - k * 1.1) * e;
  }
}

export function build(K, { lod, heavy = false }) {
  // LOD 2 (see MODELS.md, "LOD 2"): LOD 1's outline and colour blocking. Its triangles go to the vault's curve, the
  // gables' arches and copings, the ventilator drums and the boiler's brass bands; what lies flat on a wall or a roof
  // inside the outline (pilasters, buttresses, skylight glazing, recessed glass) goes or becomes a flat shape.
  const THREE = K.THREE, M = K.M, PAL = K.PAL, V3 = THREE.Vector3;
  const L0 = lod === 0, L1 = lod <= 1, L2 = lod === 2;
  const SCM = new THREE.Matrix4().makeScale(SCL, SCL, SCL);
  // segment counts: the kit's fall-off, with lower floors far away (the LOD 2 budget is 2500 for the whole works)
  const S = (n, min = 3) => K.seg(n, L2 ? Math.min(min, 5) : min);

  // ---------------------------------------------------------------- the model's own detail layers
  // grime: soot, rust streaks, damp at the foot of walls, in four cells of one atlas (alpha = coverage)
  // cell 0 soot rising from an opening, 1 rust streaks running down, 2 damp and dirt at a wall's foot, 3 soot running
  // down from a top
  const GRIME = K.layer('foundry.grime', {
    alpha: true,
    albedo: (ctx, S2) => {
      const im = ctx.createImageData(S2, S2), D = im.data, n = K.noise2(5, 16), n2 = K.noise2(6, 64), h = S2 / 2;
      for (let j = 0; j < S2; j++) for (let i = 0; i < S2; i++) {
        // (cells as the demo's atlas laid them out: cy runs down the canvas, so 1 - v)
        const jj = j, cx = (i % h) / h, cy = (jj % h) / h, cell = (i >= h ? 1 : 0) + (jj >= h ? 2 : 0), q = (j * S2 + i) * 4;
        const f = K.fbm(n, cx * 6 + cell * 3, cy * 6, 4), st = n2(cx * 64 + cell * 7, cy * 3);
        let r = 22, g = 19, b = 17, a = 0;
        if (cell === 0) { const w = 1 - Math.abs(cx - 0.5) * 2; a = K.clamp(Math.pow(cy, 1.6) * (w * 1.6 - 0.2 + (f - 0.5) * 1.2) * 1.5) * (0.7 + st * 0.3); }
        else if (cell === 1) { r = 110; g = 58; b = 30; a = K.clamp((1 - cy) * 1.2 - 0.1) * K.clamp((st - 0.45) * 3) * (0.6 + f * 0.5) * K.clamp(Math.sin(cx * Math.PI) * 2); }
        else if (cell === 2) { r = 40; g = 34; b = 26; a = K.clamp(Math.pow(cy, 1.3) * (0.7 + (f - 0.5) * 1.6) + (st - 0.5) * 0.3 * cy); }
        else { a = K.clamp(Math.pow(1 - cy, 1.5) * (0.9 + (f - 0.5) * 1.2) + K.clamp((st - 0.55) * 2) * (1 - cy) * 0.6) * K.clamp(Math.sin(cx * Math.PI) * 3); }
        D[q] = r; D[q + 1] = g; D[q + 2] = b; D[q + 3] = K.clamp(Math.pow(a, 0.8) * 1.25) * 245;
      }
      ctx.putImageData(im, 0, 0);
    },
  });
  // the furnace mouth seen through the door: a glowing hearth under a sooty arch, firebars, embers below. The
  // emission is the material's glow times this picture; the shader's flicker makes it breathe.
  const FURNACE = K.layer('foundry.furnace', {
    albedo: (x, S2) => {
      x.save(); x.scale(S2 / 128, S2 / 192);
      x.fillStyle = '#0a0503'; x.fillRect(0, 0, 128, 192);
      const g = x.createLinearGradient(0, 192, 0, 40); g.addColorStop(0, '#fff2b0'); g.addColorStop(0.3, '#ffb040'); g.addColorStop(0.7, '#d0480c'); g.addColorStop(1, '#3a0a02');
      x.fillStyle = g; x.beginPath(); x.moveTo(18, 150); x.lineTo(18, 100); x.arc(64, 100, 46, PI, 0); x.lineTo(110, 150); x.fill();
      x.restore();
      const n = K.noise2(77, 16), im = x.getImageData(0, 0, S2, S2), D = im.data;
      for (let j = 0; j < S2; j++) for (let i = 0; i < S2; i++) { const k = 0.65 + K.fbm(n, i / S2 * 12.8, j / S2 * 7.4, 3) * 0.7, q = (j * S2 + i) * 4; D[q] *= k; D[q + 1] *= k * k; D[q + 2] *= k * k; }
      x.putImageData(im, 0, 0);
      x.save(); x.scale(S2 / 128, S2 / 192);
      x.fillStyle = '#1a0c06'; for (let i = 22; i < 110; i += 12) x.fillRect(i, 140, 5, 12);
      x.fillRect(0, 150, 128, 6);
      const g2 = x.createLinearGradient(0, 156, 0, 192); g2.addColorStop(0, '#ff9a30'); g2.addColorStop(1, '#601804');
      x.fillStyle = g2; x.fillRect(0, 156, 128, 36);
      x.restore();
    },
  });

  // ---------------------------------------------------------------- materials
  const mt = {
    // (less baked grime on brick and stone than the kit's default: the decals already dirty the walls)
    brick: M.brick({ color: 0xa08a80, grime: 0.4 }), stone: M.stone({ color: 0x9e9688, grime: 0.5 }), rubbed: M.stone({ color: 0xc87a5c, grime: 0.4 }),
    slate: M.slate({ color: 0x9a887a, rough: 0.8 }),
    // the roof slates: Welsh slate, a warm grey with a purple-brown cast (never reading as the blue owner's), with a broad
    // band of coloured slate in the owner's colour across each slope (roofTC), as on Victorian works roofs
    roof: M.slate({ color: 0x8a786c, rough: 0.85 }), roofTC: M.paint({ color: 0x6a6660, team: 1, rough: 0.7 }),
    // the vault's plates: painted, so less metallic than bare plate (at 0.8 the team colour went near black)
    // (painted iron in the owner's colour, as works painted their roofing iron: the vault is half the top-visible surface)
    vault: M.plate({ color: 0xc8c8c8, team: 0.8, metal: 0.3, rough: 0.55, side: 'double' }), paint: M.paint(), cloth: M.cloth(),
    dark: M.darkIron(), iron: M.iron(), cast: M.plate({ color: 0x4a4c50 }), brass: M.brass(), copper: M.copper(), steel: M.steel(), wood: M.wood(), soot: M.soot(),
    bone: M.bone(), hot: M.glow(PAL.fire, 2.4, { night: 3.2, flicker: 0.4 }),
    glass: M.glass({ color: 0x7a8a98, metal: 1, rough: 0.1, grime: 0 }),
    // (LOD 2's windows are flush with the wall, not recessed: darker glass stands in for the recess's shade)
    glassFlush: M.glass({ color: 0x1c2026, metal: 0.2, rough: 0.75, grime: 0, glow: 0 }),   // (matt, and dark by day: flush glass caught the sky and the lamp glow the recess hides)
    flag: C.bannerCloth(K, 'flag', FW / FH), crest: C.crestCard(K),
    furnace: M.custom({ name: 'furnace', color: 0x080504, rough: 1, layer: FURNACE, emissive: 0xffffff, glow: 1.4, night: 2.8, flicker: 0.6, grime: 0, ao: 0 }),
    grime: M.custom({ name: 'grime', color: 0xffffff, rough: 1, layer: GRIME, alpha: 'blend', grime: 0, ao: 0.5 }),
  };
  const BU = [1.5, 1.5];

  // ---------------------------------------------------------------- bones: the root carries the building; these move
  const c0 = crankAt(0);
  K.bone('fly', { pos: sp([FX, EYc, 1.02]) });
  K.bone('crank', { pos: sp([FX, EYc, 1.16]) });
  K.bone('rod', { pos: sp([(c0.px + c0.hx) / 2, EYc, EZ]) });
  K.bone('head', { pos: sp([c0.hx, EYc, EZ]) });
  K.bone('gov', { pos: sp([-1.72, EYc + 0.18, EZ]) });
  VENTS.forEach((z, i) => K.bone('vent' + i, { pos: sp([BC, BY + BRY + 0.08, z]) }));
  K.bone('flag0', { pos: sp([MAST[0] + 0.015, MAST[1] + 0.68, MAST[2]]) });
  for (let k = 1; k <= NF; k++) K.bone('flag' + k, { parent: 'flag' + (k - 1), pos: [k === 1 ? 0 : FW / NF * SCL, 0, 0] });

  // ---------------------------------------------------------------- helpers
  // UVs projected along the dominant axis of each face's normal, so bricks and slates keep one size on every part
  function projUV(g, su, sv, swap) {
    const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u, v;
      if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
      if (swap) [u, v] = [v, u];
      a[i * 2] = u * su; a[i * 2 + 1] = v * sv;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
  }
  function uvMul(g, su, sv) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return g; }
  // place a part: o { p, r, s, ord, parent (a wall frame: { m }), uv [su, sv] (projected in the parent's frame after
  // placing), luv (projected before), swap, bone, variant, unless }. Geometry ends in model space on the root, or in a bone's frame.
  function put(geo, m, o = {}) {
    const g = geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    if (o.luv) projUV(g, o.luv[0], o.luv[1], o.swap);
    const s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.r || [0, 0, 0]), o.ord || 'XYZ'));
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(...(o.p || [0, 0, 0])), q, new V3(...s)));
    if (o.uv) projUV(g, o.uv[0], o.uv[1], o.swap);
    if (o.parent) g.applyMatrix4(o.parent.m);
    g.applyMatrix4(SCM);
    return K.mesh(g, m, { bone: 'root', variant: o.variant, unless: o.unless });
  }
  // boxes: bevelled only up close (a chamfered box is 44 triangles, a plain one 12)
  const B = (w, h, d, r = 0) => K.box(w, h, d, L0 ? r : 0);
  const flat = (g) => { const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
  const cylX = (r, len, seg = 12, open = false) => K.cyl(r, r, len, seg, open).rotateZ(PI / 2);
  const cylZ = (r, len, seg = 12, open = false) => K.cyl(r, r, len, seg, open).rotateX(PI / 2);
  // a frame for a wall: local x runs along the wall, y up, +z outward
  const fr = (p, ry) => ({ m: new THREE.Matrix4().compose(new V3(...p), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), ry), new V3(1, 1, 1)) });
  const toS = (F, p) => new V3(...p).applyMatrix4(F.m).toArray();
  const v2 = (pts) => pts.map((p) => new THREE.Vector2(p[0], p[1]));
  const AN = L0 ? 12 : 6;          // points round an arch
  function archPts(cx, y0, w, ys, n = AN) {
    const r = w / 2, pts = [[cx + r, y0], [cx + r, ys]];
    for (let i = 1; i < n; i++) { const a = i / n * PI; pts.push([cx + Math.cos(a) * r, ys + Math.sin(a) * r]); }
    pts.push([cx - r, ys], [cx - r, y0]);
    return pts;
  }
  const circPts = (cx, cy, r, n = 20) => Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * r, cy + Math.sin(i / n * TAU) * r]);
  function wallGeo(outline, holes, d) {
    const sh = new THREE.Shape(v2(outline));
    for (const h of holes) sh.holes.push(new THREE.Path(v2(h)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 4 });
    return g.translate(0, 0, -d / 2);
  }
  // far away the windows are flat panes on solid walls (no holes to cut, no reveals to draw)
  const wall = (F, outline, holes, d, m = mt.brick) => put(wallGeo(outline, L2 ? [] : holes, d), m, { parent: F, uv: BU });
  // grime decals: a quad of one atlas cell, standing off the surface it dirties
  function decal(F, cell, p, w, h, rz = 0, ry = 0) {
    if (L2) return;
    const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv, cu = (cell % 2) * 0.5, cv = cell >= 2 ? 0 : 0.5;
    for (let i = 0; i < u.count; i++) u.setXY(i, cu + 0.004 + u.getX(i) * 0.492, cv + 0.004 + u.getY(i) * 0.492);
    g.rotateZ(rz); g.rotateY(ry);
    // a little further off the wall than the demo's (which had polygon offset): no z-fighting at game distances
    const off = new V3(0, 0, 0.004).applyAxisAngle(new V3(0, 1, 0), ry);
    g.translate(p[0] + off.x, p[1], p[2] + off.z);
    if (F) g.applyMatrix4(F.m);
    g.applyMatrix4(SCM);
    K.mesh(g, mt.grime, { bone: 'root', shadow: false });
  }
  const rivB = [], rivD = [];
  function ring(c, r, n, axis, out, a0 = 0) {
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      out.push(axis === 'y' ? [c[0] + ca, c[1], c[2] + sa] : axis === 'z' ? [c[0] + ca, c[1] + sa, c[2]] : [c[0], c[1] + ca, c[2] + sa]);
    }
  }
  // a tall arched window in a wall frame: recessed glass that lights at night, iron glazing bars, stone sill and voussoirs
  function windowAt(F, cx, y0, w, ys, d) {
    const r = w / 2, zg = -d / 2 + 0.04;
    if (L2) { put(new THREE.ShapeGeometry(new THREE.Shape(v2(archPts(cx, y0, w, ys, 4))), 1), mt.glassFlush, { p: [0, 0, d / 2 + 0.004], parent: F }); return; }
    put(new THREE.ShapeGeometry(new THREE.Shape(v2(archPts(cx, y0, w, ys, AN))), 1), mt.glass, { p: [0, 0, zg], parent: F });
    const zb = zg + 0.008;
    if (L0) {
      // cast-iron glazing: many small panes, a heavier transom and an iron frame round the opening
      const bw = 0.008, nv = Math.max(2, Math.round(w / 0.09)), ph = 0.1;
      for (let k = 1; k < nv; k++) { const x = cx - r + k * w / nv, dx = x - cx; const yt = ys + Math.sqrt(Math.max(0, r * r - dx * dx)); put(B(bw, yt - y0, bw), mt.dark, { p: [x, (y0 + yt) / 2, zb], parent: F }); }
      for (let y = y0 + ph; y < ys + r * 0.8; y += ph) { const hw = y <= ys ? r : Math.sqrt(r * r - (y - ys) ** 2); put(B(hw * 2, bw, bw), mt.dark, { p: [cx, y, zb], parent: F }); }
      put(new THREE.TorusGeometry(r - 0.006, 0.01, 3, 10, PI), mt.dark, { p: [cx, ys, zb], parent: F });
    }
    put(B(w, 0.018, 0.016), mt.dark, { p: [cx, ys, zb + 0.002], parent: F });
    // a stone sill, and up close a gauged arch of rubbed brick with a stone keystone
    put(B(w + 0.1, 0.035, 0.11, 0.008), mt.stone, { p: [cx, y0 - 0.015, d / 2 - 0.01], parent: F, uv: [2, 2] });
    if (L0) {
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const a = i / n * PI, key = i === n / 2, rr = r + (key ? 0.05 : 0.038);
        put(B(key ? 0.055 : 0.04, key ? 0.1 : 0.075, key ? 0.04 : 0.022, key ? 0.006 : 0), key ? mt.stone : mt.rubbed, { p: [cx + Math.cos(a) * rr, ys + Math.sin(a) * rr, d / 2 + (key ? 0.012 : 0.004)], r: [0, 0, a - PI / 2], parent: F, uv: [3, 3] });
      }
    }
    decal(F, 3, [cx, y0 - 0.14, d / 2 + 0.003], w + 0.04, 0.2);
  }
  function pilaster(F, a, y0, y1, w = 0.13, p = 0.05, d = 0.12) {
    if (L2) return;          // (brick on brick, a pixel proud: inside the outline)
    put(B(w, y1 - y0, p + 0.01), mt.brick, { p: [a, (y0 + y1) / 2, d / 2 + p / 2 - 0.005], parent: F, uv: BU });
    if (L2) return;
    put(B(w + 0.04, 0.05, p + 0.04), mt.stone, { p: [a, y1 + 0.02, d / 2 + p / 2], parent: F, uv: [2, 2] });
    put(B(w + 0.05, 0.14, p + 0.05), mt.stone, { p: [a, 0.07, d / 2 + p / 2], parent: F, uv: [2, 2] });
  }
  // a corbelled brick cornice along a wall's top, with a row of dentils under it
  function cornice(F, a0, a1, y, d = 0.12) {
    const L = a1 - a0, c = (a0 + a1) / 2;
    if (L1) put(B(L + 0.06, 0.05, d + 0.06), mt.brick, { p: [c, y - 0.12, 0], parent: F, uv: BU });
    if (L1) put(B(L + 0.12, 0.05, d + 0.12), mt.brick, { p: [c, y - 0.07, 0], parent: F, uv: BU });
    put(B(L + 0.18, 0.05, d + 0.2, 0.01), mt.stone, { p: [c, y - 0.02, 0], parent: F, uv: [1.5, 1.5] });
    if (L0) for (let a = a0 + 0.04; a < a1 - 0.02; a += 0.085) put(B(0.035, 0.04, 0.03), mt.brick, { p: [a, y - 0.165, d / 2 + 0.015], parent: F, uv: BU });
  }
  function gauge(F, p, r, face = 0) {
    if (!L1) return;
    const G = { m: F.m.clone().multiply(new THREE.Matrix4().compose(new V3(...p), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), face), new V3(1, 1, 1))) };
    put(cylZ(r, 0.03, S(16, 6)), mt.brass, { parent: G, p: [0, 0, 0.015] });
    put(new THREE.CircleGeometry(r * 0.8, S(16, 6)), mt.bone, { parent: G, p: [0, 0, 0.031] });
    if (L0) put(B(r * 0.08, r * 0.7, 0.005), mt.dark, { parent: G, p: [r * 0.15, r * 0.2, 0.034], r: [0, 0, -0.7] });
  }
  const ROOT = { m: new THREE.Matrix4() };
  // a hanging banner in the owner's colour on a brass rod, with a gear on it
  function banner(F, x, yt, len, w, z) {
    if (L1) put(cylX(0.012, w + 0.08, 6), mt.brass, { p: [x, yt, z], parent: F });
    if (L0) for (const s of [-1, 1]) { put(K.ball(0.018, 6, 4), mt.brass, { p: [x + s * (w / 2 + 0.045), yt, z], parent: F }); put(B(0.015, 0.015, z - 0.06), mt.dark, { p: [x + s * (w / 2 + 0.02), yt, (z + 0.06) / 2], parent: F }); }
    const g = K.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, -len], [0, -len + 0.09], [-w / 2, -len]], 0.01);
    if (L0) {
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const px = P.getX(i), py = P.getY(i); P.setZ(i, P.getZ(i) + 0.012 * Math.sin(px * 26 + 1) * K.smooth(-py / len) + 0.006 * Math.sin(py * 9)); }
      g.computeVertexNormals();
    }
    const g0 = g.clone();   // (put moves the geometry itself: the crest below is laid on the cloth's own shape)
    put(g, mt.cloth, { p: [x, yt - 0.015, z], parent: F });
    if (!L1) return;
    put(B(w, 0.022, 0.016), mt.brass, { p: [x, yt - 0.07, z + 0.006], parent: F });
    put(B(w, 0.012, 0.016), mt.brass, { p: [x, yt - len * 0.78, z + 0.008], parent: F });
    // the crest (crest.js) on a round card, where a plain brass boss was: a small grid laid on the cloth's front face
    // (each point lifted to the cloth under it, found on the cloth's front triangles, and a hair proud of it)
    const cg = new THREE.PlaneGeometry(w * 0.72, w * 0.72, L0 ? 4 : 1, L0 ? 4 : 1), cP = cg.attributes.position, gP = g0.attributes.position, gi = g0.index;
    const front = (px, py) => { let best = -1; const n = gi ? gi.count : gP.count;
      for (let t = 0; t < n; t += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => (gi ? gi.getX(t + k) : t + k)), A = [gP.getX(a), gP.getY(a), gP.getZ(a)], Bq = [gP.getX(b), gP.getY(b), gP.getZ(b)], Cq = [gP.getX(c), gP.getY(c), gP.getZ(c)];
        const d = (Bq[1] - Cq[1]) * (A[0] - Cq[0]) + (Cq[0] - Bq[0]) * (A[1] - Cq[1]); if (Math.abs(d) < 1e-9) continue;
        const l1 = ((Bq[1] - Cq[1]) * (px - Cq[0]) + (Cq[0] - Bq[0]) * (py - Cq[1])) / d, l2 = ((Cq[1] - A[1]) * (px - Cq[0]) + (A[0] - Cq[0]) * (py - Cq[1])) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        best = Math.max(best, l1 * A[2] + l2 * Bq[2] + l3 * Cq[2]);
      }
      return best; };
    for (let i = 0; i < cP.count; i++) cP.setZ(i, front(cP.getX(i), cP.getY(i) - len * 0.42 + 0.015) + 0.002);
    cg.computeVertexNormals();
    put(cg, mt.crest, { p: [x, yt - len * 0.42, z], parent: F });
  }
  // a gas lamp on an iron post; returns the lantern's position for its halo
  function lampPost(x, z, h = 0.82) {
    if (L0) put(K.cyl(0.05, 0.06, 0.08, 8), mt.dark, { p: [x, 0.04, z] });
    put(K.cyl(0.02, 0.026, h, L0 ? 8 : 4, true), mt.dark, { p: [x, h / 2 + 0.06, z] });
    if (L0) put(B(0.14, 0.014, 0.014), mt.dark, { p: [x, h - 0.05, z] });
    put(B(0.07, 0.11, 0.07), mt.glass, { p: [x, h + 0.12, z] });
    if (L0) for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(B(0.01, 0.12, 0.01), mt.dark, { p: [x + dx * 0.037, h + 0.12, z + dz * 0.037] });
    put(K.cone(0.07, 0.06, 4).rotateY(PI / 4), mt.dark, { p: [x, h + 0.21, z] });
    if (L0) { put(K.cyl(0.035, 0.04, 0.02, 8), mt.dark, { p: [x, h + 0.06, z] }); put(K.ball(0.016, 6, 4), mt.brass, { p: [x, h + 0.25, z] }); }
    return [x, h + 0.12, z];
  }

  // ---------------------------------------------------------------- dimensions
  const d = 0.12;
  const X0 = -1.55, X1 = 0.35, Z0 = -1.5, EY = 1.55;
  const BR = (BX1 - BX0) / 2, BZ0 = -1.25, BZ1 = 0.92;

  // ---------------------------------------------------------------- yard
  put(B(3.66, 0.04, 3.66, 0.015), mt.stone, { p: [0, 0.0, 0], uv: [1.6, 1.6] });
  if (L1) put(B(0.95, 0.02, 0.9), mt.stone, { p: [HX, 0.03, Z1 + 0.45], uv: [2.4, 2.4] });

  // ---------------------------------------------------------------- the casting hall
  // front gable: the furnace door, an oculus under the apex
  const F1 = fr([0, 0, Z1 - d / 2], 0);
  const DW = 0.72, DS = 0.72, DL = HX - DW / 2, DR = HX + DW / 2;
  {
    const out = [[X0, 0], [DL, 0]], na = L0 ? 14 : 7;
    for (let i = 0; i <= na; i++) { const a = PI - i / na * PI; out.push([HX + Math.cos(a) * DW / 2, DS + Math.sin(a) * DW / 2]); }
    out.push([DR, 0], [X1, 0], [X1, EY], [HX, RY], [X0, EY]);
    put(wallGeo(out, L2 ? [] : [circPts(HX, 1.86, 0.15, L0 ? 20 : 10)], d), mt.brick, { parent: F1, uv: BU });
  }
  put(B(DL - X0 + 0.04, 0.18, d + 0.06, 0.01), mt.stone, { p: [(X0 + DL) / 2 - 0.02, 0.09, 0], parent: F1, uv: [1.5, 1.5] });
  put(B(X1 - DR + 0.04, 0.18, d + 0.06, 0.01), mt.stone, { p: [(X1 + DR) / 2 + 0.02, 0.09, 0], parent: F1, uv: [1.5, 1.5] });
  for (const a of [X0 + 0.06, X1 - 0.06, -1.22, 0.02]) pilaster(F1, a, 0.14, EY - 0.08);
  put(B(X1 - X0 + 0.12, 0.06, d + 0.12, 0.01), mt.stone, { p: [HX, EY - 0.03, 0], parent: F1, uv: [1.5, 1.5] });
  if (L1) put(B(X1 - X0 + 0.06, 0.04, d + 0.06), mt.brick, { p: [HX, EY - 0.085, 0], parent: F1, uv: BU });
  // the furnace door's voussoirs, keystone and the plaque in the owner's colour
  if (L1) {
    const nv = L0 ? 10 : 6;
    for (let i = 0; i <= nv; i++) {
      const a = i / nv * PI, key = i === nv / 2, rr = DW / 2 + (key ? 0.08 : 0.065);
      put(B(key ? 0.11 : (L0 ? 0.085 : 0.14), key ? 0.17 : 0.13, key ? 0.07 : 0.045, key ? 0.008 : 0), mt.stone, { p: [HX + Math.cos(a) * rr, DS + Math.sin(a) * rr, d / 2 + (key ? 0.03 : 0.018)], r: [0, 0, a - PI / 2], parent: F1, uv: [2, 2] });
    }
    for (const s of [-1, 1]) put(B(0.1, DS, 0.04, 0.008), mt.stone, { p: [HX + s * (DW / 2 + 0.05), DS / 2 + 0.1, d / 2 + 0.015], parent: F1, uv: [2, 2] });
  } else put(new THREE.TorusGeometry(DW / 2 + 0.065, 0.06, 2, 6, PI), mt.stone, { p: [HX, DS, d / 2 + 0.01], parent: F1, uv: [2, 2] });
  put(K.extrude([[-0.14, 0.09], [0.14, 0.09], [0.14, -0.02], [0, -0.11], [-0.14, -0.02]], 0.025, L0 ? 0.006 : 0, 1), mt.paint, { p: [HX, 1.34, d / 2 + 0.015], parent: F1 });
  if (L1) put(cylZ(0.06, 0.016, L0 ? 10 : 8), mt.brass, { p: [HX, 1.345, d / 2 + 0.04], parent: F1 });
  if (L0) put(B(0.3, 0.02, 0.03), mt.brass, { p: [HX, 1.44, d / 2 + 0.02], parent: F1 });
  // the oculus: a wheel window with brass spokes
  put(new THREE.CircleGeometry(0.15, L0 ? 20 : 10), L2 ? mt.glassFlush : mt.glass, { p: [HX, 1.86, L2 ? d / 2 + 0.004 : -d / 2 + 0.04], parent: F1 });
  if (L1) put(new THREE.TorusGeometry(0.17, 0.035, L0 ? 6 : 3, L0 ? 24 : 10), mt.stone, { p: [HX, 1.86, d / 2], parent: F1, uv: [2, 2] });
  if (L1) for (let i = 0; i < 3; i++) put(B(0.3, 0.014, 0.014), mt.brass, { p: [HX, 1.86, -d / 2 + 0.05], r: [0, 0, i / 3 * PI], parent: F1 });
  if (L0) put(cylZ(0.035, 0.03, 12), mt.brass, { p: [HX, 1.86, -d / 2 + 0.05], parent: F1 });
  // banners either side of the door
  banner(F1, -1.22, 1.45, 0.78, 0.22, d / 2 + 0.09);
  banner(F1, 0.02, 1.45, 0.78, 0.22, d / 2 + 0.09);
  // a pressure board with gauges at the right corner
  if (L1) put(B(0.17, 0.3, 0.02, 0.005), mt.wood, { p: [0.205, 0.9, d / 2 + 0.06], parent: F1 });
  gauge(F1, [0.205, 0.99, d / 2 + 0.07], 0.05);
  gauge(F1, [0.205, 0.82, d / 2 + 0.07], 0.04);

  // the furnace mouth behind the door: a sooty tunnel, a glowing hearth at its back
  {
    const zb = -0.5, zm = (-d / 2 + zb) / 2, L = -d / 2 - zb;
    for (const s of [-1, 1]) put(B(0.05, 1.12, L), mt.soot, { p: [HX + s * (DW / 2 + 0.02), 0.56, zm], parent: F1 });
    put(B(DW + 0.1, 0.05, L), mt.soot, { p: [HX, 1.1, zm], parent: F1 });
    put(B(DW, 0.02, L + d), mt.soot, { p: [HX, 0.04, zm + d / 2], parent: F1 });
    put(new THREE.PlaneGeometry(DW, 1.08), mt.furnace, { p: [HX, 0.54, zb], parent: F1 });
    if (L1) {
      // a crucible of molten iron inside the door
      put(K.lathe([[0.0, 0], [0.07, 0], [0.09, 0.1], [0.095, 0.16], [0.08, 0.16], [0.0, 0.16]], S(14, 6)), mt.dark, { p: [HX + 0.2, 0.05, -0.28], parent: F1 });
      put(K.cyl(0.078, 0.078, 0.01, S(14, 6)), mt.hot, { p: [HX + 0.2, 0.205, -0.28], parent: F1 });
      // the threshold plate and an ingot mould by the door, still glowing
      put(B(DW + 0.04, 0.02, 0.2, 0.005), mt.dark, { p: [HX, 0.045, d / 2 + 0.08], parent: F1 });
      put(B(0.28, 0.05, 0.13, 0.01), mt.dark, { p: [HX - 0.12, 0.06, d / 2 + 0.36], parent: F1 });
      for (const dx of [-0.07, 0, 0.07]) put(B(0.05, 0.01, 0.09), mt.hot, { p: [HX - 0.12 + dx, 0.085, d / 2 + 0.36], parent: F1 });
    } else {
      // far away the two glows are what shows of them: the crucible's molten top and the ingots by the door
      put(new THREE.CircleGeometry(0.078, 6).rotateX(-PI / 2), mt.hot, { p: [HX + 0.2, 0.21, -0.28], parent: F1 });
      put(new THREE.PlaneGeometry(0.2, 0.09).rotateX(-PI / 2), mt.hot, { p: [HX - 0.12, 0.07, d / 2 + 0.36], parent: F1 });
    }
  }
  // the doors, swung open: planked leaves painted in the owner's colour, arched to the head, with long iron strap
  // hinges and studs on the face, ledges and a brace behind
  for (const s of [-1, 1]) {
    const phi = 2.25, sx = s < 0 ? 1 : -1, r = DW / 2;
    const g = { m: F1.m.clone().multiply(new THREE.Matrix4().compose(new V3(s < 0 ? DL : DR, 0.04, d / 2 + 0.03), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), s < 0 ? -phi : phi), new V3(1, 1, 1))) };
    if (L0) {
      const np = 5, pw = (r - 0.01) / np;
      for (let k = 0; k < np; k++) {
        const u = (k + 0.5) * pw, h = DS - 0.04 + Math.sqrt(Math.max(0, r * r - (r - u) ** 2)) - 0.02;
        put(B(pw - 0.006, h, 0.03), mt.paint, { p: [sx * u, h / 2, 0], parent: g });
      }
    } else {
      // the leaf in one piece: its outline up to the arch
      const pts = [[0, 0], [0, DS - 0.06]];
      for (let k = 0; k <= 4; k++) { const u = k / 4 * (r - 0.01); pts.push([u, DS - 0.06 + Math.sqrt(Math.max(0, r * r - (r - u) ** 2))]); }
      pts.push([r - 0.01, 0]);
      put(K.extrude(pts.map(([x, y]) => [sx * x, y]), 0.03), mt.paint, { parent: g });
    }
    if (!L1) continue;
    for (const y of [0.14, 0.5, 0.86]) {
      if (L0) put(B(r - 0.03, 0.05, 0.025), mt.wood, { p: [sx * (r / 2), y, -0.026], parent: g, luv: [2, 2] });
      put(L0 ? K.extrude([[0, -0.022], [r * 0.82, -0.012], [r * 0.9, 0], [r * 0.82, 0.012], [0, 0.022]], 0.008, 0.002, 1) : B(r * 0.85, 0.035, 0.008), mt.dark, { p: [L0 ? 0 : sx * r * 0.43, y, 0.02], s: [L0 ? sx : 1, 1, 1], parent: g });
      if (L0) for (let k = 0; k < 5; k++) rivD.push(toS(g, [sx * (0.04 + k * 0.06), y, 0.026]));
    }
    if (L0) { const a = Math.atan2(0.36, r - 0.06); put(B(Math.hypot(r - 0.06, 0.36), 0.045, 0.022, 0.006), mt.wood, { p: [sx * (r / 2), 0.32, -0.026], r: [0, 0, sx * a], parent: g, luv: [2, 2] }); }
  }

  // west wall: three tall arched windows between pilasters
  const F2 = fr([X0 + d / 2, 0, 0], -PI / 2);
  {
    const a0 = Z0 + d, a1 = Z1 - d, Lw = Z1 - Z0, wins = [], pil = [];
    for (let i = 0; i <= 3; i++) pil.push(Z0 + Lw * i / 3);
    for (let i = 0; i < 3; i++) wins.push((pil[i] + pil[i + 1]) / 2);
    wall(F2, [[a0, 0], [a1, 0], [a1, EY], [a0, EY]], wins.map((c) => archPts(c, 0.45, 0.3, 1.1)), d);
    for (const c of wins) windowAt(F2, c, 0.45, 0.3, 1.1, d);
    pil[0] += 0.06; pil[3] -= 0.06;
    for (const a of pil) pilaster(F2, a, 0.14, EY - 0.15);
    put(B(a1 - a0 + 0.2, 0.18, d + 0.06, 0.01), mt.stone, { p: [(a0 + a1) / 2, 0.09, 0], parent: F2, uv: [1.5, 1.5] });
    cornice(F2, Z0 - 0.02, Z1 + 0.02, EY);
  }
  // back gable: one great window
  const F3 = fr([0, 0, Z0 + d / 2], PI);
  wall(F3, [[-X1, 0], [-X0, 0], [-X0, EY], [-HX, RY], [-X1, EY]], [archPts(-HX, 0.5, 0.4, 1.3)], d);
  windowAt(F3, -HX, 0.5, 0.4, 1.3, d);
  put(B(X1 - X0 + 0.06, 0.18, d + 0.06, 0.01), mt.stone, { p: [-HX, 0.09, 0], parent: F3, uv: [1.5, 1.5] });
  put(B(X1 - X0 + 0.12, 0.06, d + 0.12, 0.01), mt.stone, { p: [-HX, EY - 0.03, 0], parent: F3, uv: [1.5, 1.5] });
  for (const a of [-X1 + 0.06, -X0 - 0.06]) pilaster(F3, a, 0.14, EY - 0.08);
  // east wall (mostly behind the bay)
  const F4 = fr([X1 - d / 2, 0, 0], PI / 2);
  wall(F4, [[-(Z1 - d), 0], [-(Z0 + d), 0], [-(Z0 + d), EY], [-(Z1 - d), EY]], [], d);
  cornice(F4, -Z1 - 0.02, -Z0 + 0.02, EY);

  // the roof: two slopes of slate with a coloured band, barge boards, gutters, a ridge roll and finials
  const ra = Math.atan2(RY - EY, HX - X0), ca = Math.cos(ra), sa = Math.sin(ra), Lr = Math.hypot(HX - X0, RY - EY), th = 0.06, ov = 0.14;
  const RZ0 = Z0 - 0.1, RZ1 = Z1 + 0.1, RD = RZ1 - RZ0, RZc = (RZ0 + RZ1) / 2, sc = (Lr - ov) / 2, Lb = Lr + ov;
  // point on a slope's top surface: side -1 west, +1 east; s along the slope from the wall line, z
  const slopeAt = (side, s, z, up = th) => [side < 0 ? X0 + ca * s - sa * up : X1 - ca * s + sa * up, EY + sa * s + ca * up, z];
  for (const side of [-1, 1]) {
    const rr = [0, 0, side < 0 ? ra : -ra];
    // the slating: a broad band of the owner's colour a quarter to a half of the way up each slope
    const bands = [[-ov, Lr * 0.25, mt.roof], [Lr * 0.25, Lr * 0.55, mt.roofTC], [Lr * 0.55, Lr + 0.005, mt.roof]];
    for (const [s0, s1, m] of bands) put(B(s1 - s0, th, RD, 0.004), m, { p: slopeAt(side, (s0 + s1) / 2, RZc, th / 2), r: rr, luv: [2.4, side < 0 ? 2.4 : -2.4], swap: true });
    // barge boards in the owner's colour with a cut drip edge (pegs up close)
    for (const z of [RZ1 + 0.015, RZ0 - 0.015]) {
      put(B(Lb, 0.09, 0.025, 0.006), mt.paint, { p: slopeAt(side, sc, z, -0.005), r: rr });
      if (L0) for (let s = -ov + 0.04; s < Lr - 0.05; s += 0.14) put(K.cyl(0.016, 0.016, 0.026, 4, true).rotateX(PI / 2), mt.paint, { p: slopeAt(side, s, z, -0.05), r: rr });
    }
    // an ogee iron gutter on brackets, downpipes with hopper heads
    const ge = slopeAt(side, -ov + 0.03, 0, -0.035);
    if (L1) put(cylZ(0.036, RD + 0.04, L0 ? 10 : 5, true).scale(1, 0.8, 1), mt.dark, { p: [ge[0], ge[1] - 0.005, RZc] });
    if (L0) { put(B(0.012, 0.02, RD + 0.04), mt.dark, { p: [ge[0] - side * 0.036, ge[1] + 0.02, RZc] }); for (let z = RZ0 + 0.1; z < RZ1; z += 0.3) put(B(0.07, 0.012, 0.012), mt.dark, { p: [ge[0] - side * 0.03, ge[1] - 0.035, z] }); }
    for (const z of [RZ1 - 0.08, RZ0 + 0.08]) {
      if (!L1) break;
      const x = ge[0], top = ge[1] - 0.06;
      put(K.cyl(0.05, 0.03, 0.08, 4).rotateY(PI / 4), mt.dark, { p: [x, top, z] });
      put(K.cyl(0.018, 0.018, top - 0.1, L0 ? 8 : 4, true), mt.dark, { p: [x, (top + 0.1) / 2, z] });
      if (L0) for (let y = 0.4; y < top - 0.1; y += 0.4) put(K.cyl(0.026, 0.026, 0.025, 8, true), mt.dark, { p: [x, y, z] });
      if (L0) put(K.tube([[x, 0.14, z], [x, 0.07, z], [x, 0.05, z + (z > 0 ? 0.06 : -0.06)]], 0.019, { seg: 4, radial: 6 }), mt.dark);
      decal(null, 1, [x, top - 0.35, z + (z > 0 ? -0.03 : 0.03)], 0.12, 0.5, 0);
    }
    // skylights low on each slope: an iron frame on an upstand, glazing bars
    for (const z of [-1.05, -0.05]) {
      if (L1) put(B(0.44, 0.008, 0.36), mt.dark, { p: slopeAt(side, 0.5, z, th + 0.004), r: rr });
      put(B(0.4, 0.04, 0.32, 0.006), mt.dark, { p: slopeAt(side, 0.5, z, th + 0.02), r: rr });
      put(L2 ? new THREE.PlaneGeometry(0.36, 0.28).rotateX(-PI / 2) : B(0.36, 0.012, 0.28), mt.glass, { p: slopeAt(side, 0.5, z, th + (L2 ? 0.042 : 0.036)), r: rr });
      if (L0) for (const dz of [-0.093, -0.047, 0, 0.047, 0.093]) put(B(0.37, 0.012, 0.01), mt.dark, { p: slopeAt(side, 0.5, z + dz, th + 0.043), r: rr });
    }
  }
  // the ridge: a row of terracotta roll tiles (one long roll further out)
  if (L0) for (let z = RZ0 + 0.05; z < RZ1 - 0.04; z += 0.115) {
    put(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 6, 1, true, -PI / 2, PI).rotateX(PI / 2), mt.rubbed, { p: [HX, RY + th - 0.01, z + 0.0575], uv: [3, 3] });
    put(K.cyl(0.054, 0.054, 0.012, 6, true).rotateX(PI / 2), mt.rubbed, { p: [HX, RY + th - 0.012, z + 0.002], uv: [3, 3] });
  } else put(new THREE.CylinderGeometry(0.05, 0.05, RD - 0.1, L1 ? 6 : 3, 1, true, -PI / 2, PI).rotateX(PI / 2), mt.rubbed, { p: [HX, RY + th - 0.01, RZc], uv: [3, 3] });
  // the lantern along the ridge: glazed sides, a zinc cap, painted ends
  {
    const ra2 = 0.42, LZ0 = -1.12, LZ1 = 0.12, LL = LZ1 - LZ0, Lc = (LZ0 + LZ1) / 2, hw = 0.2, y0 = RY - hw * Math.tan(ra) + 0.02, y1 = RY + 0.25;
    put(B(hw * 2, y1 - y0 + 0.05, LL), mt.dark, { p: [HX, (y0 + y1) / 2 - 0.03, Lc] });
    for (const s of [-1, 1]) {
      put(B(0.01, y1 - y0 - 0.14, LL - 0.06), mt.glass, { p: [HX + s * (hw + 0.006), (y0 + y1) / 2 + 0.05, Lc] });
      if (L1) {
        put(B(0.02, 0.02, LL), mt.dark, { p: [HX + s * (hw + 0.01), y0 + 0.11, Lc] });
        if (L0) for (let z = LZ0 + 0.03; z <= LZ1 - 0.02; z += 0.124) put(B(0.025, y1 - y0, 0.022), mt.dark, { p: [HX + s * (hw + 0.008), (y0 + y1) / 2, z] });
        put(B(0.03, 0.03, LL), mt.dark, { p: [HX + s * (hw + 0.008), y1, Lc] });
        put(B(0.04, 0.035, LL + 0.02), mt.stone, { p: [HX + s * (hw + 0.01), y0 + 0.01, Lc], uv: [2, 2] });
      }
      const Ls = (hw + 0.07) / Math.cos(ra2);
      // a zinc-sheeted cap with rolled seams
      put(B(Ls, 0.03, LL + 0.1, 0.006), mt.cast, { p: [HX + s * (hw + 0.07) / 2, y1 + 0.03 + (hw + 0.07) / 2 * Math.tan(ra2), Lc], r: [0, 0, -s * ra2], luv: [1.5, 1.5], swap: true });
      if (L0) for (let z = LZ0 - 0.03; z <= LZ1 + 0.04; z += 0.21) put(cylX(0.01, Ls, 4, true), mt.dark, { p: [HX + s * (hw + 0.07) / 2, y1 + 0.05 + (hw + 0.07) / 2 * Math.tan(ra2), z], r: [0, 0, -s * ra2] });
      // louvres below the glazing, for the casting hall's fumes
      if (L0) for (let z = LZ0 + 0.09; z < LZ1 - 0.05; z += 0.124) for (let k = 0; k < 2; k++) put(B(0.012, 0.03, 0.1), mt.dark, { p: [HX + s * (hw + 0.018), y0 + 0.06 + k * 0.035, z], r: [0, 0, s * 0.6] });
    }
    const yr = y1 + 0.05 + (hw + 0.07) * Math.tan(ra2);
    if (L1) put(cylZ(0.025, LL + 0.12, L0 ? 8 : 4, true), mt.brass, { p: [HX, yr, Lc] });
    for (const z of [LZ0 - 0.02, LZ1 + 0.02]) put(K.extrude([[-hw - 0.02, y0 - 0.05], [hw + 0.02, y0 - 0.05], [hw + 0.02, y1 + 0.02], [0, yr], [-hw - 0.02, y1 + 0.02]], 0.03, L0 ? 0.004 : 0, 1), mt.paint, { p: [HX, 0, z] });
    if (L0) for (const z of [LZ0 - 0.04, LZ1 + 0.04]) { put(K.cyl(0.008, 0.008, 0.12, 4, true), mt.brass, { p: [HX, yr + 0.06, z] }); put(K.ball(0.025, 8, 6), mt.brass, { p: [HX, yr + 0.12, z] }); }
  }
  // the back finial
  if (L1) { put(K.ball(0.04, L0 ? 10 : 6, L0 ? 8 : 4), mt.brass, { p: [HX, RY + 0.12, RZ0 + 0.03] }); put(K.cone(0.02, 0.18, L0 ? 8 : 4), mt.brass, { p: [HX, RY + 0.24, RZ0 + 0.03] }); }

  // ---------------------------------------------------------------- stacks
  // a tall square brick stack with a corbelled, iron-banded crown
  {
    const x = -1.15, z = -1.69, h = 4.15, rb = 0.27, rt = 0.205;
    const sq = (r0, r1, hh, open, m, y, uv) => put(flat(K.cyl(r0, r1, hh, 4, open).rotateY(PI / 4)), m, { p: [x, y, z], uv });
    sq(0.33, 0.35, 0.36, false, mt.stone, 0.18, [1.6, 1.6]);
    sq(rt, rb, h - 0.36, true, mt.brick, 0.36 + (h - 0.36) / 2, BU);
    const rAt = (y) => rb + (rt - rb) * (y - 0.36) / (h - 0.36);
    if (L1) for (const y of [1.9, 2.9, 3.55]) sq(rAt(y) + 0.012, rAt(y) + 0.012, 0.045, true, mt.dark, y);
    if (L1) sq(rt + 0.03, rt, 0.06, false, mt.stone, h - 0.32, [2, 2]);
    sq(rt + 0.07, rt + 0.03, 0.08, false, mt.brick, h - 0.25, BU);
    sq(rt + 0.07, rt + 0.07, 0.16, true, mt.brick, h - 0.13, BU);
    sq(rt + 0.1, rt + 0.1, 0.05, false, mt.stone, h - 0.03, [2, 2]);
    sq(rt + 0.03, rt + 0.03, 0.04, false, mt.soot, h - 0.03);
    sq(rt + 0.085, rt + 0.085, 0.07, !L0, mt.paint, h - 0.45);
  }
  // a round brick stack with iron hoops
  {
    const x = -0.02, z = -1.66, h = 3.4, rb = 0.2, rt = 0.155, n = S(20, 6);
    put(flat(K.cyl(0.27, 0.29, 0.34, 8)), mt.stone, { p: [x, 0.17, z], uv: [1.6, 1.6] });
    put(uvMul(K.cyl(rt, rb, h - 0.34, n, true), TAU * 0.18 * 1.5, (h - 0.34) * 1.5), mt.brick, { p: [x, 0.34 + (h - 0.34) / 2, z] });
    const rAt = (y) => rb + (rt - rb) * (y - 0.34) / (h - 0.34);
    if (L1) for (const y of [1.2, 1.9, 2.5, 2.95]) put(K.cyl(rAt(y) + 0.014, rAt(y) + 0.014, 0.028, n, true), mt.dark, { p: [x, y, z] });
    put(K.lathe(L1 ? [[rt, 0], [rt + 0.05, 0.06], [rt + 0.05, 0.1], [rt + 0.07, 0.14], [rt + 0.07, 0.2], [rt + 0.02, 0.2], [rt + 0.02, 0.16]] : [[rt, 0], [rt + 0.06, 0.08], [rt + 0.07, 0.2], [rt + 0.02, 0.2]], n), mt.dark, { p: [x, h - 0.2, z] });
    put(K.cyl(rt + 0.02, rt + 0.02, 0.01, n), mt.soot, { p: [x, h - 0.05, z] });
    put(L1 ? new THREE.TorusGeometry(rt + 0.06, 0.025, L0 ? 6 : 3, n).rotateX(PI / 2) : K.cyl(rt + 0.085, rt + 0.085, 0.05, n, true), mt.paint, { p: [x, h - 0.03, z] });
  }
  // the cupola furnace: a riveted iron drum on a brick hearth, banded, with a spark arrester and a charging door
  const CX = 1.42, CZ = -1.55, CN = S(20, 8);
  {
    put(uvMul(K.cyl(0.31, 0.33, 0.32, S(24, 8), true), TAU * 0.32 * 1.25, 0.32 * 1.25), mt.brick, { p: [CX, 0.16, CZ] });
    put(K.lathe([[0.34, 0], [0.34, 0.03], [0.32, 0.045], [0, 0.045]], S(24, 8)), mt.stone, { p: [CX, 0.31, CZ] });
    if (L1) { put(B(0.14, 0.16, 0.06, 0.01), mt.soot, { p: [CX - 0.08, 0.1, CZ + 0.3] }); put(B(0.1, 0.03, 0.03), mt.hot, { p: [CX - 0.08, 0.04, CZ + 0.32] }); }
    // the shell: courses of riveted plate, each lapped over the one below, a flanged seam and a rivet row at each lap
    const courses = [[0.36, 0.72, 0.245], [0.72, 1.08, 0.24], [1.08, 1.44, 0.235], [1.44, 1.8, 0.23], [1.8, 2.16, 0.225]];
    if (!L0) put(uvMul(K.cyl(0.225, 0.245, 1.8, CN, true), 3, 3.5), mt.cast, { p: [CX, 1.26, CZ] });
    else for (const [y0, y1, r] of courses) {
      put(uvMul(K.cyl(r, r + 0.004, y1 - y0, CN, true), 3, 0.7), mt.cast, { p: [CX, (y0 + y1) / 2, CZ] });
      put(K.cyl(r + 0.012, r + 0.012, 0.025, CN, true), mt.dark, { p: [CX, y0 + 0.012, CZ] });
      if (L0) ring([CX, y0 + 0.032, CZ], r + 0.004, 18, 'y', rivD, 0.1);
    }
    put(K.cyl(0.236, 0.236, 0.05, CN, true), mt.brass, { p: [CX, 1.1, CZ] });
    put(K.cyl(0.233, 0.233, 0.12, CN, true), mt.paint, { p: [CX, 1.6, CZ] });
    // the hood, the stack and its spark arrester
    put(K.lathe([[0.25, 0], [0.25, 0.04], [0.1, 0.24], [0.085, 0.26]], S(24, 8)), mt.cast, { p: [CX, 2.16, CZ] });
    if (L0) ring([CX, 2.19, CZ], 0.24, 16, 'y', rivD);
    put(uvMul(K.cyl(0.065, 0.072, 0.5, S(14, 6), true), 1, 0.8), mt.cast, { p: [CX, 2.66, CZ] });
    if (L1) for (const y of [2.5, 2.75]) put(K.cyl(0.078, 0.078, 0.02, S(14, 6), true), mt.dark, { p: [CX, y, CZ] });
    put(K.lathe([[0.075, 0], [0.13, 0.05], [0.13, 0.12], [0.08, 0.17], [0.0, 0.19]], S(14, 6)), mt.dark, { p: [CX, 2.9, CZ] });
    if (L0) for (let i = 0; i < 8; i++) put(B(0.008, 0.13, 0.008), mt.dark, { p: [CX + Math.cos(i / 8 * TAU) * 0.1, 2.88, CZ + Math.sin(i / 8 * TAU) * 0.1], r: [0, -i / 8 * TAU, 0.45] });
    decal(null, 3, [CX, 2.81, CZ + 0.074], 0.14, 0.22);
    // the charging gallery round it: a grating on brackets, a handrail on posts, the charging door glowing
    const GY = 1.5;
    put(K.lathe([[0.24, 0], [0.42, 0], [0.42, 0.025], [0.24, 0.025]], S(28, 8)), mt.dark, { p: [CX, GY, CZ] });
    if (L1) {
      const np = L0 ? 12 : 6;
      for (let i = 0; i < np; i++) {
        const a = i / np * TAU, cs = Math.cos(a), sn = Math.sin(a);
        put(B(0.012, 0.2, 0.012), mt.dark, { p: [CX + cs * 0.41, GY + 0.11, CZ + sn * 0.41] });
        if (L0) put(B(0.18, 0.012, 0.012), mt.dark, { p: [CX + cs * 0.33, GY - 0.06, CZ + sn * 0.33], r: [0, -a, -0.6] });
      }
      put(new THREE.TorusGeometry(0.41, 0.008, 3, L0 ? 28 : 10).rotateX(PI / 2), mt.dark, { p: [CX, GY + 0.21, CZ] });
      if (L0) put(new THREE.TorusGeometry(0.41, 0.006, 3, 28).rotateX(PI / 2), mt.dark, { p: [CX, GY + 0.11, CZ] });
    }
    put(B(0.15, 0.16, 0.04, 0.008), mt.dark, { p: [CX - 0.06, GY + 0.13, CZ + 0.225], r: [0, -0.25, 0] });
    put(B(0.11, 0.11, 0.02), mt.hot, { p: [CX - 0.06, GY + 0.13, CZ + 0.245], r: [0, -0.25, 0] });
    decal(null, 0, [CX - 0.06, GY + 0.33, CZ + 0.247], 0.24, 0.3);
    // rust running down from the seams
    for (const [a, y] of [[1.2, 1.05], [1.9, 0.7], [0.5, 1.8], [2.4, 1.4]]) decal(null, 1, [CX + Math.cos(a) * 0.256, y, CZ + Math.sin(a) * 0.256], 0.09, 0.35, 0, PI / 2 - a);
    // the ladder up its east side to the gallery and on to the hood
    if (L1) for (const dz of [-0.07, 0.07]) put(B(0.016, 2.1, 0.016), mt.dark, { p: [CX + 0.29, 1.1, CZ + dz] });
    if (L0) for (let y = 0.2; y < 2.1; y += 0.1) put(B(0.01, 0.01, 0.15), mt.dark, { p: [CX + 0.29, y, CZ] });
    if (L1) put(B(0.08, 0.04, 0.22, 0.008), mt.dark, { p: [CX - 0.25, 0.42, CZ + 0.22], r: [0.25, 0.6, 0] });
  }

  // (heavy: the Heavy Foundry builds this model without its assembly bay and puts its armoured bay there, models/
  // heavyfoundry.js; the bay's code stays as it is and its meshes are simply not made, since its dimensions are used
  // further down)
  const keepMesh = K.mesh, keepScatter = K.scatter;
  if (heavy) { K.mesh = () => null; K.scatter = () => null; }
  // ---------------------------------------------------------------- the assembly bay
  // east wall with three arched windows and buttresses
  const E = fr([BX1 - d / 2, 0, 0], PI / 2);
  {
    const a0 = -BZ1, a1 = -BZ0, wins = [-0.62, 0.0, 0.62].map((k) => (a0 + a1) / 2 + k);
    wall(E, [[a0, 0], [a1, 0], [a1, BY], [a0, BY]], wins.map((c) => archPts(c, 0.5, 0.26, 1.3)), d);
    for (const c of wins) windowAt(E, c, 0.5, 0.26, 1.3, d);
    for (const a of [a0 + 0.07, (wins[0] + wins[1]) / 2, (wins[1] + wins[2]) / 2, a1 - 0.07]) {
      if (L1) put(B(0.13, BY - 0.1, 0.09), mt.brick, { p: [a, (BY - 0.1) / 2, d / 2 + 0.04], parent: E, uv: BU });
      if (L1) put(B(0.15, 0.05, 0.12, 0.01), mt.stone, { p: [a, BY - 0.08, d / 2 + 0.04], parent: E, uv: [2, 2] });
    }
    put(B(a1 - a0 + 0.06, 0.16, d + 0.06, 0.01), mt.stone, { p: [(a0 + a1) / 2, 0.08, 0], parent: E, uv: [1.5, 1.5] });
  }
  // the short west wall in front of the hall
  put(B(d, BY, BZ1 - Z1), mt.brick, { p: [BX0 + d / 2, BY / 2, (BZ1 + Z1) / 2], uv: BU });
  // the iron-ribbed vault: painted riveted plate either side, a glazed crown, ribs, an iron eaves beam
  const vaultPt = (phi, z) => [BC + Math.cos(phi) * BR, BY + Math.sin(phi) * BRY, z];
  {
    const VZ0 = BZ0 - 0.04, VZ1 = BZ1 + 0.03, VL = VZ1 - VZ0, Vc = (VZ0 + VZ1) / 2, vs = L0 ? 14 : 7;
    const seg = (a, b, m, su, n, z0 = VZ0, z1 = VZ1, o = {}, r = BR) => { const L = z1 - z0, g = new THREE.CylinderGeometry(r, r, L, n, 1, true, a + PI / 2, b - a); g.rotateX(PI / 2); g.scale(1, BRY / BR, 1); uvMul(g, su, L * 1.4); g.translate(BC, BY, (z0 + z1) / 2); put(g, m, o); };
    // near ruin the vault is holed: the middle of its east side's plating gone between two ribs (the ribs left standing
    // across the gap, black inside), a torn plate hanging into it
    const HZ0 = VZ0 + VL * 0.3, HZ1 = VZ0 + VL * 0.62;
    // (LOD 2, at its budget, keeps the side whole)
    if (L2) seg(0, 0.39 * PI, mt.vault, 1.2, vs);
    else { seg(0, 0.39 * PI, mt.vault, 1.2, vs, VZ0, HZ0); seg(0, 0.39 * PI, mt.vault, 1.2, vs, HZ1, VZ1); seg(0, 0.39 * PI, mt.vault, 1.2, vs, HZ0, HZ1, { unless: 'dmg4' }); }
    seg(0.61 * PI, PI, mt.vault, 1.2, vs);
    if (!L2) seg(0.04 * PI, 0.39 * PI, mt.dark, 1, Math.max(3, vs >> 1), HZ0, HZ1, { variant: 'dmg4' }, BR - 0.12);
    if (!L2) { const p = vaultPt(0.26 * PI, (HZ0 + HZ1) / 2); put(B(0.32, 0.012, 0.36), mt.vault, { p: [p[0] - 0.05, p[1] - 0.12, p[2]], r: [0.3, 0, 1.2], variant: 'dmg4' }); }
    seg(0.39 * PI, 0.61 * PI, mt.glass, 1, Math.max(2, vs >> 1));
    if (L1) for (let k = 0; k <= 6; k += L0 ? 1 : 2) { const phi = (0.39 + 0.22 * k / 6) * PI, p = vaultPt(phi, Vc); put(B(0.016, 0.016, VL), mt.dark, { p: [p[0], p[1] + 0.006, p[2]], r: [0, 0, phi - PI / 2] }); }
    const nr = 8, an = L0 ? 10 : L2 ? 4 : 5;   // (n-wing: LOD 1 five, room for the refit sheeting)
    for (let i = 0; i <= nr; i++) {
      const z = VZ0 + 0.02 + (VL - 0.04) * i / nr, end = i === 0 || i === nr;
      if (!L0 && !end && (L2 || i % 2)) continue;          // (LOD 2: the two end ribs, which make the outline)
      // a rolled iron rib: a flat arch standing proud of the skin outside and below it inside, riveted along its crown
      const o = end ? 0.06 : 0.04, ii = end ? 0.07 : 0.05, pts = [];
      for (let k = 0; k <= an; k++) { const a = k / an * PI; pts.push([Math.cos(a) * (BR + o), Math.sin(a) * (BRY + o)]); }
      for (let k = an; k >= 0; k--) { const a = k / an * PI; pts.push([Math.cos(a) * (BR - ii), Math.sin(a) * (BRY - ii)]); }
      put(K.extrude(pts, end ? 0.05 : 0.03), mt.dark, { p: [BC, BY, z] });
      if (L0) for (let k = 1; k < 12; k++) { const a = k / 12 * PI; rivB.push([BC + Math.cos(a) * (BR + o * 0.55), BY + Math.sin(a) * (BRY + o * 0.55), z + (end ? 0.03 : 0.019)]); }
      // tie rods across the springing with a turnbuckle, every other rib
      if (L1 && !end && i % 2 === 0) {
        put(cylX(0.009, BR * 2 - 0.06, L0 ? 6 : 3, true), mt.dark, { p: [BC, BY - 0.04, z] });
        if (L0) put(cylX(0.02, 0.09, 8), mt.dark, { p: [BC, BY - 0.04, z] });
      }
    }
    for (const s of [-1, 1]) put(B(0.07, 0.07, VL + 0.04, 0.01), mt.dark, { p: [BC + s * (BR - 0.02), BY + 0.02, Vc] });
    // ventilators' collars on the crown
    for (const z of VENTS) put(K.cyl(0.06, 0.07, 0.08, S(12, 6), true), mt.dark, { p: [BC, BY + BRY + 0.03, z] });
  }
  // the front end: brick round the great doorway, which rises into the vault's gable on a flattened arch (its crown at
  // OH + ORV = 2.42, 2.31 tiles scaled: a Steam Walker, 2.2 tall, walks in under it), voussoirs round it, a painted
  // plaque at its crown, quoins up its jambs
  const FB = fr([0, 0, BZ1 - d / 2], 0);
  const OX0 = 0.55, OX1 = 1.6, OH = 1.8, ORV = 0.62, OC = (OX0 + OX1) / 2, ORH = (OX1 - OX0) / 2;
  const doorPt = (a, dr = 0) => [OC + Math.cos(a) * (ORH + dr), OH + Math.sin(a) * (ORV + dr)];
  {
    const gn = L0 ? 16 : 8, dn = L0 ? 14 : 7;
    const out = [[BX0, 0], [OX0, 0], [OX0, OH]];
    for (let i = dn - 1; i > 0; i--) out.push(doorPt(i / dn * PI));
    out.push([OX1, OH], [OX1, 0], [BX1, 0], [BX1, BY]);
    for (let i = 1; i < gn; i++) { const a = i / gn * PI; out.push([BC + Math.cos(a) * BR, BY + Math.sin(a) * BRY]); }
    out.push([BX0, BY]);
    wall(FB, out, [], d);
    // the voussoirs: wedges of stone round the arch, a keystone at its crown under a plaque in the owner's colour
    if (L1) {
      const nv = L0 ? 9 : 5;
      for (let i = 0; i < nv; i++) {
        const a = (i + 0.5) / nv * PI, p = doorPt(a, 0.035), tg = Math.atan2(Math.cos(a) * ORV, -Math.sin(a) * ORH), key = i === (nv - 1) / 2;
        put(B(PI * (ORH + ORV) / 2 / nv * 0.92, key ? 0.1 : 0.07, d + (key ? 0.05 : 0.03)), mt.stone, { p: [p[0], p[1], 0.005], r: [0, 0, tg], parent: FB, uv: [2, 2] });
      }
    }
    put(B(0.22, 0.05, 0.02, 0.005), mt.paint, { p: [OC, OH + ORV + 0.03, d / 2 + 0.04], parent: FB });
    for (const s of [-1, 1]) {
      const x = s < 0 ? (BX0 + OX0) / 2 : (OX1 + BX1) / 2, w = s < 0 ? OX0 - BX0 : BX1 - OX1;
      put(B(w + 0.04, 0.16, d + 0.06, 0.01), mt.stone, { p: [x, 0.08, 0], parent: FB, uv: [1.5, 1.5] });
      if (L0) for (let y = 0.25; y < OH; y += 0.22) put(B(0.06, 0.1, 0.03), mt.stone, { p: [s < 0 ? OX0 - 0.03 : OX1 + 0.03, y, d / 2 + 0.01], parent: FB, uv: [2, 2] });
    }
    // a coping along the gable's curve
    const nc = L0 ? 16 : 6;
    for (let i = 0; i < nc; i++) {
      const a = (i + 0.5) / nc * PI, p = [BC + Math.cos(a) * (BR + 0.01), BY + Math.sin(a) * (BRY + 0.01)], tg = Math.atan2(Math.cos(a) * BRY, -Math.sin(a) * BR);
      put(B(L0 ? 0.16 : 0.16 * 16 / nc * 1.05, 0.05, d + 0.07), mt.stone, { p: [p[0], p[1], 0], r: [0, 0, tg], parent: FB, uv: [2, 2] });
    }
    gauge(FB, [OX1 + 0.12, 0.85, d / 2 + 0.005], 0.045);
  }
  // the back end, solid, with a forge glowing on its inside face
  const FBB = fr([0, 0, BZ0 + d / 2], PI);
  {
    const out = [[-BX1, 0], [-BX0, 0], [-BX0, BY]], gn = L0 ? 16 : 8;
    for (let i = 1; i < gn; i++) { const a = i / gn * PI; out.push([-BC + Math.cos(a) * BR, BY + Math.sin(a) * BRY]); }
    out.push([-BX1, BY]);
    wall(FBB, out, [], d);
    if (L1) put(new THREE.PlaneGeometry(0.5, 0.72), mt.furnace, { p: [-BC, 0.4, -d / 2 - 0.005], r: [0, PI, 0], parent: FBB });
  }
  // the floor, the rails running out of the door, sleepers
  put(B(BX1 - BX0 - 0.1, 0.02, BZ1 - BZ0), mt.stone, { p: [BC, 0.03, (BZ0 + BZ1) / 2], uv: [2.2, 2.2] });
  const RL0 = -0.85, RL1 = 1.84;
  for (const s of [-1, 1]) put(B(0.03, 0.03, RL1 - RL0), mt.steel, { p: [BC + s * 0.2, 0.06, (RL0 + RL1) / 2] });
  if (L0) for (let z = RL0 + 0.05; z < RL1; z += 0.16) put(B(0.56, 0.025, 0.07), mt.wood, { p: [BC, 0.035, z], r: [0, (K.hash(z * 100 | 0, 3) - 0.5) * 0.08, 0], luv: [1, 1] });

  // a Steam Walker going together on its cradle just inside the door
  if (L1) {
    const wx = BC, wz = 0.45, hy = 0.74;
    for (const s of [-1, 1]) {
      for (const dz of [-0.14, 0.14]) put(B(0.035, 0.62, 0.035), mt.dark, { p: [wx + s * 0.27, 0.31, wz + dz], r: [0, 0, s * 0.12] });
      put(B(0.06, 0.05, 0.4), mt.dark, { p: [wx + s * 0.23, 0.62, wz] });
    }
    put(B(0.56, 0.04, 0.05), mt.dark, { p: [wx, 0.6, wz - 0.12] });
    // the copper boiler-hull with an armour band in the owner's colour and a viewport
    put(K.lathe([[0, -0.2], [0.12, -0.18], [0.19, -0.1], [0.2, 0.02], [0.17, 0.13], [0.1, 0.2], [0, 0.22]], S(18, 8)), mt.copper, { p: [wx, hy + 0.12, wz] });
    put(K.cyl(0.215, 0.21, 0.1, S(18, 8), true), mt.paint, { p: [wx, hy + 0.06, wz] });
    if (L0) ring([wx, hy + 0.11, wz], 0.215, 12, 'y', rivB);
    put(cylZ(0.065, 0.05, S(14, 6)), mt.brass, { p: [wx, hy + 0.17, wz + 0.17] });
    put(new THREE.CircleGeometry(0.05, S(14, 6)), mt.glass, { p: [wx, hy + 0.17, wz + 0.196] });
    if (L0) put(K.cyl(0.03, 0.035, 0.14, 8), mt.dark, { p: [wx - 0.06, hy + 0.38, wz - 0.06] });
    // one leg built, hip to foot; the other a bare thigh, its shin on the floor
    const leg = (s, full) => {
      const hip = [wx + s * 0.17, hy - 0.02, wz], knee = [wx + s * 0.2, 0.36, wz + 0.1], ank = [wx + s * 0.2, 0.1, wz - 0.02];
      if (L0) put(K.ball(0.055, 12, 8), mt.brass, { p: hip });
      const sg = (a, b, w, m) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); put(B(w, L, w * 0.9, 0.01), m, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [Math.atan2(dz, dy), 0, -Math.atan2(dx, Math.hypot(dy, dz))], ord: 'ZXY' }); };
      sg(hip, knee, 0.075, mt.cast);
      if (L0) put(cylX(0.045, 0.1, 12), mt.brass, { p: knee });
      if (full) {
        sg(knee, ank, 0.06, mt.cast);
        if (L0) put(cylX(0.022, 0.22, 8), mt.steel, { p: [knee[0] + s * 0.05, 0.24, wz + 0.04], r: [0, 0, PI / 2 + 0.25] });
        put(B(0.13, 0.04, 0.2, 0.012), mt.dark, { p: [ank[0], 0.06, wz + 0.02] });
      } else {
        put(B(0.06, 0.06, 0.24, 0.01), mt.cast, { p: [wx + s * 0.38, 0.07, wz + 0.25], r: [0, 0.5, 0] });
      }
    };
    leg(-1, true); leg(1, false);
    // the hoist chain from the crown
    put(K.cyl(0.008, 0.008, BY + BRY - hy - 0.3, 4, true), mt.dark, { p: [wx, (BY + BRY + hy + 0.3) / 2, wz] });
    if (L0) put(new THREE.TorusGeometry(0.03, 0.008, 3, 8), mt.dark, { p: [wx, hy + 0.32, wz] });
  }
  else {
    // far away the walker on its cradle is its copper hull and the band of paint (seen through the door)
    put(K.ball(0.2, 6, 4).scale(1, 1.05, 1), mt.copper, { p: [BC, 0.86, 0.45] });
    put(K.cyl(0.215, 0.21, 0.1, 6, true), mt.paint, { p: [BC, 0.8, 0.45] });
  }
  // a boiler on a flat trolley on the rails outside
  {
    const tz = 1.42, ty = 0.1;
    put(B(0.5, 0.06, 0.52, 0.01), L2 ? mt.wood : mt.dark, { p: [BC, ty + 0.04, tz] });   // (LOD 2: its planked top is what shows)
    if (L1) put(B(0.56, 0.03, 0.56, 0.01), mt.wood, { p: [BC, ty + 0.085, tz], luv: [1.5, 1.5] });
    if (L0) for (const s of [-1, 1]) for (const dz of [-0.17, 0.17]) put(cylX(0.055, 0.035, 14), mt.dark, { p: [BC + s * 0.2, 0.13, tz + dz] });
    if (L0) for (const dz of [-0.15, 0.15]) put(B(0.36, 0.08, 0.05, 0.01), mt.wood, { p: [BC, ty + 0.13, tz + dz] });
    const prof = L0 ? [[0.0, -0.27], [0.0675, -0.2606], [0.1169, -0.235], [0.135, -0.2], [0.135, 0.2], [0.1169, 0.235], [0.0675, 0.2606], [0.0, 0.27]] : [[0.0, -0.27], [0.1169, -0.235], [0.135, -0.2], [0.135, 0.2], [0.1169, 0.235], [0.0, 0.27]];
    put(L2 ? cylZ(0.135, 0.5, 6, true) : K.lathe(prof, L0 ? 14 : 8).rotateX(PI / 2), mt.brass, { p: [BC, ty + 0.25, tz] });
    for (const dz of L0 ? [-0.17, 0, 0.17] : L1 ? [0] : []) { if (L0) ring([BC, ty + 0.25, tz + dz], 0.136, 14, 'z', rivD); put(cylZ(0.137, 0.012, S(28, 8), true), mt.copper, { p: [BC, ty + 0.25, tz + dz + 0.012] }); }
    put(cylZ(0.138, 0.06, S(28, 8), true), mt.paint, { p: [BC, ty + 0.25, tz + 0.085] });
    if (L1) put(K.lathe([[0.05, 0], [0.05, 0.05], [0.04, 0.07], [0.0, 0.08]], S(16, 6)), mt.copper, { p: [BC, ty + 0.37, tz - 0.08] });
    if (L0) for (const dz of [-0.2, 0.2]) put(cylZ(0.03, 0.02, 8), mt.cast, { p: [BC, ty + 0.25, tz + dz * 1.33] });
  }

  if (heavy) { K.mesh = keepMesh; K.scatter = keepScatter; }
  // n-wing: the refit's scaffold and sheeting over the bay (hidden but in a refit clip; the Heavy Foundry has it too)
  RS.refitSheet(K, 'root', REFIT);
  // ---------------------------------------------------------------- the engine yard
  // a vertical boiler at the corner, its steam to a horizontal engine whose flywheel turns at the front
  const BLX = -1.66, BLZ = 0.8;
  put(B(0.96, 0.08, 0.86, 0.01), mt.stone, { p: [-1.37, 0.05, 1.03], uv: [1.6, 1.6] });
  if (L1) put(B(0.74, 0.04, 0.12), mt.soot, { p: [FX, 0.08, 1.02] });
  {
    const bn = S(28, 8);
    // firebox: a cast-iron base on feet, its door ajar and glowing
    put(L2 ? K.cyl(0.21, 0.215, 0.26, 6, true).translate(0, 0.13, 0) : K.lathe(L0 ? [[0.215, 0], [0.215, 0.03], [0.2, 0.04], [0.2, 0.22], [0.21, 0.235], [0.21, 0.26], [0, 0.26]] : [[0.215, 0], [0.2, 0.04], [0.2, 0.22], [0.21, 0.26], [0, 0.26]], S(24, 8)), mt.cast, { p: [BLX, 0.08, BLZ] });
    if (L0) ring([BLX, 0.32, BLZ], 0.212, 16, 'y', rivD);
    put(B(0.1, 0.08, 0.03, 0.005), mt.hot, { p: [BLX, 0.21, BLZ + 0.19] });
    if (L1) put(B(0.13, 0.11, 0.02, 0.005), mt.dark, { p: [BLX + 0.115, 0.21, BLZ + 0.215], r: [0, -1.0, 0] });
    if (L0) put(B(0.14, 0.02, 0.06, 0.004), mt.dark, { p: [BLX, 0.12, BLZ + 0.22] });
    // the barrel: lagged in timber staves held by brass bands, a riveted brass crown and a manhole on the front
    put(uvMul(K.cyl(0.172, 0.172, 0.56, bn, true), 6.5, 1.2), mt.wood, { p: [BLX, 0.62, BLZ] });
    for (const y of L0 ? [0.36, 0.55, 0.72, 0.89] : [0.36, 0.89]) put(K.cyl(0.178, 0.178, 0.022, L2 ? 6 : bn, true), mt.brass, { p: [BLX, y, BLZ] });
    put(K.cyl(0.176, 0.176, 0.07, bn, true), mt.paint, { p: [BLX, 0.64, BLZ] });
    put(L2 ? K.lathe([[0.168, 0], [0.13, 0.13], [0, 0.2]], 6) : K.lathe([[0.168, 0], [0.168, 0.04], [0.15, 0.1], [0.11, 0.16], [0.06, 0.19], [0, 0.2]], S(24, 8)), mt.brass, { p: [BLX, 0.9, BLZ] });
    if (L0) ring([BLX, 0.925, BLZ], 0.17, 16, 'y', rivD);
    put(K.cyl(0.05, 0.06, 0.08, S(14, 6)), mt.brass, { p: [BLX, 1.1, BLZ] });
    if (L1) put(K.cyl(0.065, 0.065, 0.015, S(14, 6)), mt.brass, { p: [BLX, 1.145, BLZ] });
    if (L1) {
      const mh = { m: new THREE.Matrix4().compose(new V3(BLX, 0.46, BLZ), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), 0.15), new V3(1, 1, 1)) };
      put(cylZ(1, 0.025, S(18, 8)).scale(0.07, 0.05, 1), mt.dark, { p: [0, 0, 0.175], parent: mh });
      if (L0) { put(cylZ(1, 0.02, 12).scale(0.05, 0.035, 1), mt.cast, { p: [0, 0, 0.19], parent: mh }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rivB.push(toS(mh, [Math.cos(a) * 0.06, Math.sin(a) * 0.043, 0.19])); } put(B(0.11, 0.014, 0.02, 0.003), mt.dark, { p: [0, 0, 0.205], parent: mh }); }
    }
    // the whistle on its valve and the weighted safety valve on the crown
    if (L1) {
      put(K.cyl(0.012, 0.012, 0.12, 6, true), mt.brass, { p: [BLX, 1.21, BLZ] });
      put(K.lathe([[0.012, 0], [0.032, 0.012], [0.03, 0.1], [0.034, 0.11], [0.018, 0.125], [0, 0.13]], S(14, 6)), mt.brass, { p: [BLX, 1.26, BLZ] });
      put(K.cyl(0.02, 0.025, 0.06, 6), mt.brass, { p: [BLX + 0.07, 1.18, BLZ + 0.02] });
      put(B(0.2, 0.012, 0.012), mt.dark, { p: [BLX + 0.12, 1.22, BLZ + 0.02], r: [0, 0, 0.08] });
      put(K.cyl(0.024, 0.024, 0.04, 6), mt.dark, { p: [BLX + 0.21, 1.215, BLZ + 0.02] });
    }
    if (L0) put(new THREE.TorusGeometry(0.025, 0.006, 3, 8).rotateX(PI / 2), mt.brass, { p: [BLX, 1.21, BLZ] });
    // the flue up the hall's corner on wall brackets, with a cowl
    put(K.tube([[BLX - 0.05, 1.08, BLZ - 0.08], [BLX - 0.06, 1.2, BLZ - 0.14], [BLX - 0.04, 1.4, BLZ - 0.19], [BLX - 0.04, 2.0, BLZ - 0.19]], 0.035, { seg: L0 ? 10 : L1 ? 5 : 3, radial: L0 ? 8 : 4 }), mt.dark);
    if (L0) for (const y of [1.55, 1.85]) { put(K.cyl(0.042, 0.042, 0.02, 8, true), mt.dark, { p: [BLX - 0.04, y, BLZ - 0.19] }); put(B(0.012, 0.012, 0.06), mt.dark, { p: [BLX - 0.04, y, BLZ - 0.23] }); }
    put(K.lathe([[0.04, 0], [0.06, 0.03], [0.06, 0.05], [0.025, 0.08], [0, 0.08]], L0 ? 12 : 5), mt.dark, { p: [BLX - 0.04, 2.0, BLZ - 0.19] });
    decal(null, 0, [BLX - 0.04, 1.45, Z1 + 0.003], 0.18, 0.5);
    // gauges and the water glass with its brass cocks
    gauge(ROOT, [BLX + 0.07, 0.82, BLZ + 0.16], 0.045, 0.4);
    gauge(ROOT, [BLX - 0.07, 0.82, BLZ + 0.165], 0.035, -0.4);
    if (L0) { put(K.cyl(0.01, 0.01, 0.17, 6), mt.glass, { p: [BLX - 0.09, 0.62, BLZ + 0.19] }); for (const y of [0.53, 0.71]) put(B(0.03, 0.025, 0.05, 0.004), mt.brass, { p: [BLX - 0.09, y, BLZ + 0.175] }); }
    // steam: a flanged copper pipe with a stop valve to the engine, the main up and along the hall front on brackets
    const flange = (p, ax, r = 0.042) => { if (L0) put(ax === 'x' ? cylX(r, 0.018, 10) : ax === 'z' ? cylZ(r, 0.018, 10) : K.cyl(r, r, 0.018, 10), mt.brass, { p }); };
    if (L1) put(K.tube([[BLX + 0.12, 0.98, BLZ + 0.08], [BLX + 0.2, 0.92, BLZ + 0.2], [-1.62, 0.66, EZ], [-1.62, 0.53, EZ]], 0.022, { seg: L0 ? 12 : 6, radial: L0 ? 6 : 4 }), mt.copper);
    if (L0) {
      put(K.cyl(0.03, 0.03, 0.08, 8), mt.brass, { p: [-1.62, 0.7, EZ - 0.02] });
      put(K.cyl(0.006, 0.006, 0.08, 4, true), mt.steel, { p: [-1.62, 0.77, EZ - 0.02] });
      put(new THREE.TorusGeometry(0.035, 0.006, 3, 10).rotateX(PI / 2), mt.dark, { p: [-1.62, 0.81, EZ - 0.02] });
    }
    put(K.tube([[BLX + 0.05, 1.05, BLZ - 0.1], [BLX + 0.1, 1.3, Z1 + 0.07], [-1.3, 1.34, Z1 + 0.06], [-0.3, 1.33, Z1 + 0.06], [0.25, 1.33, Z1 + 0.06], [0.3, 1.33, Z1 - 0.02]], 0.026, { seg: L0 ? 30 : L1 ? 10 : 6, radial: L0 ? 7 : L1 ? 4 : 3, tension: 0.1 }), mt.copper);
    if (L0) for (const x of [-1.36, -0.9, -0.3, 0.12]) { put(B(0.025, 0.07, 0.05), mt.dark, { p: [x, 1.33, Z1 + 0.025] }); put(B(0.012, 0.075, 0.075), mt.dark, { p: [x, 1.33, Z1 + 0.06] }); }
    for (const x of [-1.06, -0.04]) { flange([x, 1.33, Z1 + 0.06], 'x'); flange([x + 0.02, 1.33, Z1 + 0.06], 'x'); }
    // a stop valve with its handwheel on the main by the door
    if (L1) {
      put(K.ball(0.04, S(10, 6), S(8, 4)), mt.brass, { p: [0.15, 1.33, Z1 + 0.06] });
      put(K.cyl(0.007, 0.007, 0.1, 4, true), mt.steel, { p: [0.15, 1.33, Z1 + 0.11], r: [PI / 2, 0, 0] });
      put(new THREE.TorusGeometry(0.05, 0.008, 3, L0 ? 14 : 8), mt.dark, { p: [0.15, 1.33, Z1 + 0.16] });
      if (L0) for (let i = 0; i < 3; i++) put(B(0.1, 0.008, 0.008), mt.dark, { p: [0.15, 1.33, Z1 + 0.16], r: [0, 0, i / 3 * PI] });
      // a drain pipe from the main down past the gauge board
      put(K.tube([[0.27, 1.33, Z1 + 0.06], [0.3, 1.25, Z1 + 0.05], [0.31, 0.5, Z1 + 0.05], [0.31, 0.06, Z1 + 0.05]], 0.016, { seg: L0 ? 10 : 4, radial: L0 ? 6 : 4, tension: 0.2 }), mt.copper);
    }
    flange([0.31, 0.75, Z1 + 0.05], 'y', 0.03);
  }
  // the engine: cylinder on its bed, slide bars, pillow blocks; the crank, rod and flywheel move
  {
    const en = S(24, 8);
    put(uvMul(cylX(0.11, 0.22, en, true), 3, 1), mt.wood, { p: [-1.72, EYc, EZ] });
    if (L1) for (const x of [-1.79, -1.65]) put(cylX(0.114, 0.016, en, true), mt.brass, { p: [x, EYc, EZ] });
    for (const x of L2 ? [] : [-1.84, -1.6]) { put(cylX(0.125, 0.028, en), mt.cast, { p: [x, EYc, EZ] }); if (L0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; rivB.push([x + (x < -1.7 ? -0.015 : 0.015), EYc + Math.cos(a) * 0.105, EZ + Math.sin(a) * 0.105]); } }
    if (L1) put(cylX(0.05, 0.03, S(14, 6)), mt.brass, { p: [-1.575, EYc, EZ] });
    put(B(0.17, 0.08, 0.11, 0.01), mt.cast, { p: [-1.72, EYc + 0.14, EZ] });
    if (L1) put(B(0.19, 0.015, 0.13, 0.004), mt.dark, { p: [-1.72, EYc + 0.185, EZ] });
    if (L0) put(K.cyl(0.006, 0.006, 0.14, 4, true).rotateZ(PI / 2), mt.steel, { p: [-1.57, EYc + 0.14, EZ] });
    put(B(0.26, 0.24, 0.16, 0.01), mt.stone, { p: [-1.72, 0.18, EZ], uv: [2, 2] });
    if (L1) for (const dy of [-0.05, 0.05]) put(B(0.3, 0.018, 0.05), mt.steel, { p: [-1.44, EYc + dy, EZ] });
    put(B(0.32, 0.22, 0.08, 0.01), mt.dark, { p: [-1.44, 0.19, EZ] });
    for (const z of [0.94, 1.12]) { put(B(0.12, EYc - 0.05, 0.08, 0.01), mt.dark, { p: [FX, (EYc - 0.05) / 2 + 0.06, z] }); if (L1) put(B(0.13, 0.06, 0.1, 0.01), mt.brass, { p: [FX, EYc - 0.03, z] }); }
    put(cylZ(0.03, 0.4, S(10, 5)), mt.steel, { p: [FX, EYc, 1.06] });
  }
  // stock: pig iron in crossed layers, coal heap and shovel, crates and barrels, a hand cart
  {
    for (let l = 0; l < (L0 ? 4 : L1 ? 2 : 1); l++) for (let i = 0; i < 3; i++) {
      const a = l % 2 ? PI / 2 : 0, o = (i - 1) * 0.075, x = -1.58 + (l % 2 ? o : 0), z = 1.68 + (l % 2 ? 0 : o);
      put(B(0.24, 0.045, 0.06), l === 3 ? mt.copper : mt.cast, { p: [x, 0.05 + l * 0.047, z], r: [0, a + 0.05 * (i - 1), 0] });
    }
    if (L1) put(B(0.26, 0.04, 0.12, 0.01), mt.cast, { p: [-1.3, 0.04, 1.72], r: [0, 0.3, 0] });
    // coal: a heap and, up close, lumps on it
    put(L2 ? K.cone(0.3, 0.22, 6).translate(0, 0.11, 0) : K.lathe([[0.3, 0], [0.26, 0.06], [0.17, 0.15], [0.07, 0.21], [0, 0.22]], S(18, 6)), mt.soot, { p: [0.13, 0.02, 1.25], s: [1, 1, 0.75] });
    if (L0) {
      const R = K.rng(41), lumps = [], lump = new THREE.OctahedronGeometry(0.035);
      for (let i = 0; i < 60; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.29, h = 0.22 * (1 - (r / 0.3) ** 1.6); lumps.push({ p: [0.13 + Math.cos(a) * r, 0.02 + Math.max(0, h), 1.25 + Math.sin(a) * r * 0.75], r: [R() * 6, R() * 6, R() * 6], s: 0.4 + R() * 0.5 }); }
      K.scatter(lump, mt.dark, lumps, { bone: 'root', m: SCM });
      put(B(0.012, 0.42, 0.012), mt.wood, { p: [0.0, 0.33, 1.18], r: [0.3, 0, 0.5] });
      put(B(0.08, 0.1, 0.012), mt.dark, { p: [0.1, 0.12, 1.14], r: [0.3, 0, 0.5] });
    }
    // crates and barrels east of the rails
    const crate = (x, y, z, s, ry) => {
      put(B(s, s, s, 0.01), mt.wood, { p: [x, y + s / 2, z], r: [0, ry, 0], luv: [1.2, 1.2] });
      if (L0) for (const dy of [-0.4, 0.4]) put(B(s + 0.012, s * 0.1, s + 0.012), mt.dark, { p: [x, y + s / 2 + dy * s, z], r: [0, ry, 0] });
    };
    crate(1.62, 0.02, 1.5, 0.24, 0.2); if (L1) { crate(1.64, 0.26, 1.48, 0.18, 0.6); crate(1.66, 0.02, 1.76, 0.17, -0.3); }
    const barrel = (x, z) => { if (!L0) { put(K.cyl(0.09, 0.08, 0.24, 6, true), mt.wood, { p: [x, 0.14, z] }); return; } put(K.lathe([[0.075, 0], [0.09, 0.06], [0.095, 0.12], [0.09, 0.18], [0.075, 0.24], [0, 0.24]], S(10, 5)), mt.wood, { p: [x, 0.02, z] }); if (L0) for (const y of [0.05, 0.19]) put(K.cyl(0.093, 0.093, 0.014, 10, true), mt.dark, { p: [x, 0.02 + y, z] }); };
    barrel(1.62, 1.12); barrel(1.7, 0.95); barrel(-0.88, 0.75);
    // a hand cart of ore by the door
    if (L1) {
      const cg = { m: new THREE.Matrix4().compose(new V3(-0.04, 0, 1.6), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), 0.5), new V3(1, 1, 1)) };
      put(B(0.26, 0.09, 0.2, 0.01), mt.wood, { p: [0, 0.16, 0], parent: cg, luv: [1.4, 1.4] });
      for (const s of [-1, 1]) {
        put(cylX(0.1, 0.02, S(14, 6)), mt.wood, { p: [s * 0.14, 0.1, 0.02], parent: cg });
        if (L0) put(new THREE.TorusGeometry(0.1, 0.01, 3, 14).rotateY(PI / 2), mt.dark, { p: [s * 0.15, 0.1, 0.02], parent: cg });
        put(B(0.014, 0.014, 0.34), mt.wood, { p: [s * 0.09, 0.16, -0.22], r: [-0.25, 0, 0], parent: cg });
      }
      if (L0) { const R2 = K.rng(7); for (let i = 0; i < 10; i++) { const p = toS(cg, [(R2() - 0.5) * 0.2, 0.21 + R2() * 0.03, (R2() - 0.5) * 0.14]); put(new THREE.OctahedronGeometry(0.03 * (0.8 + R2() * 0.5)), mt.copper, { p, r: [R2() * 6, R2() * 6, 0] }); } }
    }
  }
  const lampA = L2 ? [-0.86, 0.94, 1.62] : lampPost(-0.86, 1.62), lampB = L2 ? [0.48, 0.94, 1.1] : lampPost(0.48, 1.1);

  // the flag mast at the gable's apex
  put(K.cyl(0.016, 0.022, 0.85, L0 ? 8 : 4, !L0), mt.dark, { p: [MAST[0], MAST[1] + 0.42, MAST[2]] });
  if (L1) put(K.ball(0.03, L0 ? 10 : 6, L0 ? 8 : 4), mt.brass, { p: [MAST[0], MAST[1] + 0.87, MAST[2]] });
  if (L0) for (const y of [0.3, 0.6]) put(new THREE.TorusGeometry(0.02, 0.005, 3, 8).rotateX(PI / 2), mt.brass, { p: [MAST[0], MAST[1] + y, MAST[2]] });

  // ---------------------------------------------------------------- weathering
  // damp and dirt splashed up the foot of every wall, soot over the furnace mouth, the stacks black at the top,
  // rust run down from the bay's ironwork
  const band = (F, a0, a1, z, h = 0.4) => { for (let a = a0; a < a1 - 0.01; a += 0.6) { const w = Math.min(0.6, a1 - a); decal(F, 2, [a + w / 2, 0.17 + h / 2, z], w, h); if (L0) decal(F, 2, [a + w / 2, 0.09, z + 0.031], w, 0.18); } };
  band(F1, X0 + 0.02, DL - 0.02, d / 2 + 0.003); band(F1, DR + 0.02, X1 - 0.02, d / 2 + 0.003);
  if (L0) for (const a of [X0 + 0.06, X1 - 0.06, -1.22, 0.02]) decal(F1, 2, [a, 0.25, d / 2 + 0.053], 0.13, 0.5);
  decal(F1, 0, [HX, 1.4, d / 2 + 0.003], 1.0, 0.5);
  decal(F1, 0, [HX, 1.33, d / 2 + 0.06], 0.32, 0.3);
  band(F2, Z0 + d, Z1 - d, d / 2 + 0.003); band(F3, -X1 + 0.02, -X0 - 0.02, d / 2 + 0.003);
  band(E, -BZ1, -BZ0, d / 2 + 0.003);
  band(FB, BX0 + 0.02, OX0 - 0.02, d / 2 + 0.003); band(FB, OX1 + 0.02, BX1 - 0.02, d / 2 + 0.003);
  for (let a = -BZ1 + 0.15; a < -BZ0; a += 0.27) decal(E, 1, [a, BY - 0.22, d / 2 + 0.004], 0.12, 0.4);
  for (let k = 0; k < 4; k++) { const ry = k * PI / 2; const hw = 0.165; decal(null, 3, [-1.15 + Math.sin(ry) * hw, 3.5, -1.69 + Math.cos(ry) * hw], 0.3, 0.6, 0, ry); }
  for (let k = 0; k < 7; k++) { const ry = k / 7 * TAU; decal(null, 3, [-0.02 + Math.sin(ry) * 0.175, 2.85, -1.66 + Math.cos(ry) * 0.175], 0.1, 0.7, 0, ry); }
  decal(FB, 0, [OC, OH + ORV - 0.12, d / 2 + 0.003], 0.7, 0.3);

  // rivets: three-faced studs (a few pixels even up close), only at LOD 0
  if (L0) {
    const rg = new THREE.TetrahedronGeometry(0.013);
    K.scatter(rg, mt.brass, rivB.map((p) => ({ p })), { bone: 'root', m: SCM });
    K.scatter(rg, mt.dark, rivD.map((p) => ({ p })), { bone: 'root', m: SCM });
  }

  // ---------------------------------------------------------------- moving parts (each in its bone's frame)
  // flywheel: brass rim and spokes, iron hub
  K.mesh(new THREE.TorusGeometry(0.3, 0.035, L0 ? 6 : 3, L0 ? 24 : L1 ? 12 : 8).scale(1, 1, 1.4), mt.brass, { bone: 'fly', m: SCM });
  for (let i = 0; i < 6; i += L2 ? 2 : 1) { const g = B(0.03, L2 ? 0.56 : 0.28, 0.025); if (!L2) g.translate(0, 0.14, 0); g.rotateZ(i / 6 * TAU); K.mesh(g, mt.brass, { bone: 'fly', m: SCM }); }
  K.mesh(cylZ(0.06, 0.08, S(14, 6)), mt.dark, { bone: 'fly', m: SCM });
  if (L0) K.mesh(new THREE.TorusGeometry(0.265, 0.012, 3, 32), mt.dark, { bone: 'fly', m: SCM });
  // the crank disc and pin turn with it; the con rod and crosshead follow
  K.mesh(cylZ(0.12, 0.03, S(16, 6)), mt.cast, { bone: 'crank', m: SCM });
  if (L1) K.mesh(cylZ(0.018, 0.08, 6).translate(0.09, 0, 0.04), mt.cast, { bone: 'crank', m: SCM });
  K.mesh(B(0.3, 0.035, 0.025, 0.008), mt.steel, { bone: 'rod', m: SCM });
  K.mesh(B(0.07, 0.08, 0.07, 0.01), mt.brass, { bone: 'head', m: SCM });
  K.mesh(cylX(0.016, 0.34, L1 ? 8 : 4, true).translate(-0.19, 0, 0), mt.brass, { bone: 'head', m: SCM });
  // the flyball governor on the valve chest
  if (L1) {
    K.mesh(K.cyl(0.008, 0.008, 0.14, 4, true).translate(0, 0.07, 0), mt.brass, { bone: 'gov', m: SCM });
    for (const s of [-1, 1]) {
      K.mesh(B(0.008, 0.1, 0.008).translate(0, -0.05, 0).rotateZ(s * 0.6).translate(0, 0.13, 0), mt.brass, { bone: 'gov', m: SCM });
      K.mesh(K.ball(0.022, L0 ? 8 : 5, L0 ? 6 : 3).translate(s * Math.sin(0.6) * 0.1, 0.13 - Math.cos(0.6) * 0.1, 0), mt.brass, { bone: 'gov', m: SCM });
    }
  }
  // two turbine ventilators on the vault's crown
  VENTS.forEach((_, vi) => {
    const bn = 'vent' + vi, nb = L0 ? 12 : L1 ? 2 : 0;   // (LOD 1: two blades, n-wing: room for the refit sheeting)
    for (let i = 0; i < nb; i++) { const g = B(0.012, 0.12, 0.05); g.rotateY(0.6); g.translate(0.07, 0.06, 0); g.rotateY(i / nb * TAU); K.mesh(g, mt.steel, { bone: bn, m: SCM }); }
    if (L2) K.mesh(K.cyl(0.07, 0.075, 0.12, 4).translate(0, 0.06, 0), mt.steel, { bone: bn, m: SCM });   // (the blades' drum and its cap)
    else K.mesh(K.lathe([[0.075, 0], [0.04, 0.02], [0, 0.02]], S(14, 6)).translate(0, 0.12, 0), mt.steel, { bone: bn, m: SCM });
    if (L0) K.mesh(K.lathe([[0.0, 0], [0.08, 0], [0.08, 0.01], [0, 0.01]], S(14, 6)), mt.steel, { bone: bn, m: SCM });
    if (L0) K.mesh(K.ball(0.016, 6, 4).translate(0, 0.15, 0), mt.steel, { bone: bn, m: SCM });
  });
  // the flag on its mast: a cloth skinned along a chain of bones (flag1..4), each a quarter of its width
  {
    const nx = L0 ? 12 : L1 ? 6 : 2, ny = L0 ? 4 : 1, g = new THREE.PlaneGeometry(FW, FH, nx, ny);
    g.translate(FW / 2, 0, 0);
    // a little standing sag toward the free corner, in the rest shape
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const k = P.getX(i) / FW; P.setY(i, P.getY(i) - 0.03 * k * k); }
    g.computeVertexNormals();
    g.applyMatrix4(SCM); g.applyMatrix4(K.restWorld('flag0'));
    const ox = (MAST[0] + 0.015) * SCL, fw = FW * SCL;
    // each quarter rides its own bone (the bones meet at the quarter lines, so the cloth stays whole)
    K.skin(g, mt.flag, (i, x) => ({ ['flag' + (Math.min(NF - 1, Math.floor(K.clamp((x - ox) / fw) * NF + 1e-4)) + 1)]: 1 }));
  }

  // ---------------------------------------------------------------- light, fire and smoke (data for the FX layer)
  K.light({ bone: 'root', pos: sp([HX, 0.5, Z1 + 0.25]), color: 0xff8a3a, size: 1.6, day: 0.35, night: 0.9, flicker: 0.5 });
  K.light({ bone: 'root', pos: sp([BC, 0.6, BZ1 + 0.05]), color: 0xffa858, size: 1.3, day: 0.2, night: 0.7, flicker: 0.1 });
  K.light({ bone: 'root', pos: sp([BC + 0.18, 0.66, 0.5]), color: 0x9fd8ff, size: 0.35, day: 1, night: 1, flicker: 1, when: 'work' });
  for (const p of [lampA, lampB]) K.light({ bone: 'root', pos: sp(p), color: 0xffc070, size: 0.6, day: 0.08, night: 0.88 });
  // the two that light the ground round them at night (FX may make them real point lights)
  K.light({ bone: 'root', pos: sp([HX, 0.55, Z1 + 0.45]), color: 0xff8a3a, size: 0, range: 3.2, day: 0.6, night: 4, flicker: 0.5, real: true });
  K.light({ bone: 'root', pos: sp([BC, 0.95, 0.35]), color: 0xffa050, size: 0, range: 2.8, day: 0.8, night: 3.4, flicker: 0.1, real: true });
  const smoke = (pos, v, life, size, color, color2, alpha, n) => {
    const spd = Math.hypot(...v), rate = n / life;
    K.emit('smoke', { bone: 'root', pos: sp(pos), dir: v.map((c) => c / spd), speed: spd, rate: { idle: rate * 0.35, work: rate }, life, spread: 0.1, rise: 0.05, size, color, color2, alpha });
  };
  smoke([-1.15, 4.18, -1.69], [0.12, 0.55, 0.02], 4.2, [0.35, 1.3], 0x3a3634, 0x8e8a86, 0.75, 6);
  smoke([-0.02, 3.42, -1.66], [0.12, 0.5, 0.0], 3.8, [0.3, 1.1], 0x4a4644, 0x9a9690, 0.65, 5);
  smoke([CX, 3.16, CZ], [0.1, 0.5, 0.0], 3.0, [0.22, 0.9], 0x2a2624, 0x7a7470, 0.7, 4);
  K.emit('sparks', { bone: 'root', pos: sp([HX, 0.35, Z1 + 0.15]), dir: [0, 0.85, 0.53], speed: 1.06, rate: { idle: 1.3, work: 6.7 }, life: 0.9, spread: 0.45, rise: -1.6, size: [0.07, 0.03], color: 0xffd080, color2: 0xff5a10, alpha: 1 });
  K.emit('sparks', { bone: 'root', pos: sp([CX, 3.1, CZ]), dir: [0.06, 1, 0], speed: 0.8, rate: { work: 2.5 }, life: 1.1, spread: 0.25, rise: -0.4, size: [0.06, 0.03], color: 0xffc070, color2: 0xff4a10, alpha: 1 });
  // the boiler's whistle: short bursts of steam while it works (every 5.5 s for about a second in the demo)
  K.emit('steam', { bone: 'root', pos: sp([BLX, 1.4, BLZ]), dir: [0.05, 1, 0.05], speed: 0.9, rate: { work: 0.8 }, burst: { every: 5.5, for: 0.9 }, life: 1.0, spread: 0.15, rise: -0.2, size: [0.08, 0.45], color: 0xffffff, color2: 0xe0e4ea, alpha: 0.8 });
  // the plot: the building owns its whole footprint, so its ground is paved out to the edge and walled
  C.plot(K, 'root', { size: 4, ground: 'setts', edge: 'wall', gate: 1.4, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 4, fires: [sp([-0.6, 2.25, -0.5]), sp([1.1, 2.45, -0.4]), sp([-1.2, 1.9, 0.2])], name: 'ruin' });
}
