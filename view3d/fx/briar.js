// The Thornwall's briar (fx.js thornwalls()): real geometry, so the wall reads from the game's camera as what it is, a
// thicket of woody thorned stems that nothing on foot can pass. The field is a whole disc in the simulation (no unit
// can stand anywhere in it), so the briar fills the disc rather than ringing it: a ring read as a pen a unit could be
// inside. One instanced mesh of a briar clump (six arched woody stems, thick at the base, with thorns and a few dark
// leaves, base at y = 0, about 1.3 tiles tall); each field is a dense rim of clumps leaning out, thorns first, and the
// inside filled on a sunflower spiral. Per clump per frame: rising out of the ground from the middle outward over the
// cast (grow), a slow sway, trampled (flat: the clumps in the massive unit's path crushed into the ground along its
// way, the rest bent aside) and withering at the end (wither: the bark greys and browns, the clump sags). Dark bark
// and no owner's colour: it blocks friend and foe alike. The withered tint is an instanced attribute of its own
// (aTint), not three's instance colour (see cocoon.js).
import * as THREE from 'three';

const TAU = Math.PI * 2, GOLD = Math.PI * (3 - Math.sqrt(5));
const rng = (seed) => { let s = (seed * 9301 + 49297) % 233280 || 1; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

// a part's triangles into the clump's arrays, coloured
function addPart(out, geo, m, col) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(m); g.computeVertexNormals();
  const p = g.attributes.position.array, nr = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 3) { out.p.push(p[i], p[i + 1], p[i + 2]); out.n.push(nr[i], nr[i + 1], nr[i + 2]); out.c.push(col[0], col[1], col[2]); }
  if (g !== geo) g.dispose(); geo.dispose();
}

// a stem that tapers from r0 at its foot to r1 at its tip (TubeGeometry is one radius all along)
function taperTube(curve, seg, r0, r1, radial) {
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false), p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const f = i / seg, r = r0 + (r1 - r0) * f, cp = curve.getPointAt(f);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j; c.fromBufferAttribute(p, k).sub(cp).multiplyScalar(r).add(cp); p.setXYZ(k, c.x, c.y, c.z);
    }
  }
  return g;
}

function clumpGeometry() {
  const R = rng(7), out = { p: [], n: [], c: [] };
  // dark, wet-looking bark (it must read against grass, dirt and snow alike), pale hard thorns, few dark leaves
  const BARK = [0.07, 0.045, 0.028], BARK2 = [0.1, 0.062, 0.036], THORN = [0.5, 0.44, 0.32], LEAF = [0.05, 0.1, 0.025], LEAF2 = [0.08, 0.13, 0.035];
  const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  for (let s = 0; s < 6; s++) {
    // an arched stem from the ground out and up, falling over at its tip; the inner ones stand straighter and taller
    const a = s / 6 * TAU + R() * 0.7, inner = s % 3 === 0, lean = inner ? 0.12 + R() * 0.1 : 0.28 + R() * 0.25, top = inner ? 1.15 + R() * 0.25 : 0.8 + R() * 0.35;
    const pts = [];
    for (let k = 0; k <= 6; k++) {
      const f = k / 6, out1 = lean * f + 0.22 * f * f, y = top * Math.sin(f * Math.PI * 0.62) / Math.sin(Math.PI * 0.62);
      pts.push(new THREE.Vector3(Math.cos(a) * out1 + (R() - 0.5) * 0.04 * f, y, Math.sin(a) * out1 + (R() - 0.5) * 0.04 * f));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    addPart(out, taperTube(curve, 7, inner ? 0.075 : 0.06, 0.018, 5), m.identity(), s % 2 ? BARK2 : BARK);
    // a side shoot off the stem, thorned too
    const f0 = 0.35 + R() * 0.25, p0 = curve.getPointAt(f0), a2 = a + (R() < 0.5 ? 1 : -1) * (0.8 + R() * 0.6);
    const side = new THREE.CatmullRomCurve3([p0, p0.clone().add(new THREE.Vector3(Math.cos(a2) * 0.18, 0.12, Math.sin(a2) * 0.18)), p0.clone().add(new THREE.Vector3(Math.cos(a2) * 0.36, 0.06, Math.sin(a2) * 0.36))]);
    addPart(out, taperTube(side, 4, 0.03, 0.01, 4), m.identity(), BARK2);
    // thorns along it, pointing out of the stem: big enough to read as hooks from the game's camera
    for (let k = 0; k < 10; k++) {
      const f = 0.08 + k / 10 * 0.86, p = curve.getPointAt(f), tg = curve.getTangentAt(f), r = (inner ? 0.075 : 0.06) * (1 - f) + 0.018 * f;
      const dir = new THREE.Vector3(Math.cos(a + k * 2.1), (R() - 0.3) * 0.8, Math.sin(a + k * 2.1)).cross(tg).normalize().addScaledVector(tg, -0.35).normalize();
      q.setFromUnitVectors(up, dir);
      m.compose(p.clone().addScaledVector(dir, r * 0.8 + 0.04), q, new THREE.Vector3(1, 1, 1));
      addPart(out, new THREE.ConeGeometry(0.024, 0.11, 3, 1, true), m, THORN);
    }
    for (let k = 0; k < 3; k++) {
      const f = 0.25 + R() * 0.6, p = side.getPointAt(Math.min(1, f + 0.2)), tg = side.getTangentAt(0.5);
      const dir = new THREE.Vector3(R() - 0.5, R() - 0.2, R() - 0.5).cross(tg).normalize();
      q.setFromUnitVectors(up, dir); m.compose(p.clone().addScaledVector(dir, 0.03), q, new THREE.Vector3(1, 1, 1));
      addPart(out, new THREE.ConeGeometry(0.016, 0.08, 3, 1, true), m, THORN);
    }
    // a couple of leaves
    for (let k = 0; k < 2; k++) {
      const f = 0.4 + k * 0.3 + R() * 0.1, p = curve.getPointAt(f);
      q.setFromEuler(new THREE.Euler(R() * 1.2 - 0.6, a + R(), R() * 0.8));
      m.compose(p, q, new THREE.Vector3(1, 1, 1));
      addPart(out, new THREE.PlaneGeometry(0.15, 0.08).translate(0.08, 0, 0), m, k ? LEAF : LEAF2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  return geo;
}

// where the clumps of a field of radius r stand: [x, z (from the centre), how far out (0..1), ring (0 the root line,
// 1 the rim, 2 the second rim, 3 the inside), the outward angle]
// The edge is drawn where the simulation's edge is (a body stops with its rim at r: fields.js field_push): the rim's
// clumps stand far enough in, and are narrow enough, that their stems end at r and do not spill over it; at r itself a
// line of root crowns laid almost flat on the ground, dark woody stems radiating, so the footprint has a hard, dark
// edge from the game's camera. (The rim stood at r - 0.1 leaning out, its stems and thorns reaching 0.6 past the edge,
// over the units held against it, and the field's edge read as a soft haze: the owner, "thornwall edges are not clear
// enough".) Behind the rim a second, taller ring, then the inside on a sunflower spiral.
function layout(r, R) {
  const spots = [];
  const ring = (k, rr0, gap, jit) => {
    const n = Math.max(8, Math.round(TAU * rr0 / gap)), a0 = R() * TAU;
    for (let i = 0; i < n; i++) { const a = a0 + (i + (R() - 0.5) * 0.4) / n * TAU, rr = rr0 + (R() - 0.5) * jit; spots.push([Math.cos(a) * rr, Math.sin(a) * rr, rr / r, k, a]); }
  };
  ring(0, r - 0.22, 0.27, 0.03);
  ring(1, r - 0.44, 0.3, 0.05);
  if (r > 1.0) ring(2, r - 0.8, 0.36, 0.08);
  const ri = r - 1.05, nIn = ri > 0.1 ? Math.max(1, Math.round(Math.PI * ri * ri / 0.24)) : 0;
  for (let i = 0; i < nIn; i++) {
    const d = ri * Math.sqrt((i + 0.5) / nIn), a = i * GOLD + R() * 0.3;
    spots.push([Math.cos(a) * d, Math.sin(a) * d, d / r, 3, a]);
  }
  return spots;
}

export function makeBriars(cap = 900) {
  const geo = clumpGeometry(), tintA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  geo.setAttribute('aTint', tintA);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), lift = { value: 0 };
  // aTint: rgb the withered colour, a how far withered (the clump's own colours mixed toward it)
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aTint;\nvarying vec4 vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTint = aTint;');
    // uLift: by night the bark and leaves are made paler (more of the moon's light given back), so the thicket reads
    // as briar and not a black hole in the ground with the units round it
    sh.uniforms.uLift = lift;
    sh.fragmentShader = 'varying vec4 vTint;\nuniform float uLift;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb, vTint.a) * (1.0 + uLift);');
  };
  mat.customProgramCacheKey = () => 'fx-briar';
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'fx-briars';
  mesh.userData.noAO = true;
  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), ta = tintA.array, lay0 = new Map();
  let n = 0;
  return {
    mesh,
    // how dark the hour is (0 day .. 1 night)
    night(k) { lift.value = 0.9 * k; },
    begin() { n = 0; },
    // one field: centre (x, gy, z), radius r, grow 0..1, flat 0..1 (trampled), path: the trampling walker's heading
    // [dx, dz] (unit) and half width w, or null; wither 0..1, t (seconds, for the sway), seed (the field's id: its
    // clumps stand in the same places every frame), h(x, z): the ground's height (clumps follow uneven ground)
    field(o) {
      const R = rng(o.seed + 11);
      let spots = lay0.get(o.seed + ':' + o.r); if (!spots) { spots = layout(o.r, R); lay0.set(o.seed + ':' + o.r, spots); if (lay0.size > 64) lay0.delete(lay0.keys().next().value); }
      const Rv = rng(o.seed + 23);
      for (let i = 0; i < spots.length && n < cap; i++) {
        const [dx, dz, d, ring, a] = spots[i], rim = ring <= 1, root = ring === 0, rot = Rv() * TAU, ph = Rv() * 6, moss = Rv();
        // (spread: how far its stems reach out round it; the root crowns low and wide, the rim narrow so its stems end
        // at the edge, the second rim the tallest)
        const sc = (0.85 + Rv() * 0.3) * (root ? 0.5 : ring === 1 ? 0.62 : ring === 2 ? 0.9 : 1), tall = root ? 0.12 : ring === 1 ? 1.25 : ring === 2 ? 1.12 : 1;
        const x = o.x + dx, z = o.z + dz;
        // rising: from the middle outward, each clump a little behind the one inside it, so the thicket grows rather
        // than pops
        const g = Math.min(1, Math.max(0, o.grow * 1.5 - d * 0.5));
        const gs = g * g * (3 - 2 * g), sway = Math.sin(o.t * 1.3 + ph) * 0.04 * (1 - o.flat);
        // trampled: in the walker's path crushed flat along its way; off it bent aside, away from the path
        let la = rim ? a : Math.atan2(dz, dx), lay = (root ? 0 : ring === 1 ? 0.06 : 0.05) + (root ? 0 : sway), sy = 1;
        if (o.flat > 0) {
          if (o.path) {
            const [px, pz] = o.path, across = dx * -pz + dz * px;
            if (Math.abs(across) < o.path[2]) { la = Math.atan2(pz, px); lay += o.flat * 1.45; sy = 1 - 0.55 * o.flat; }
            else { const sg = Math.sign(across); la = Math.atan2(sg * px + 0.5 * pz, -sg * pz + 0.5 * px); lay += o.flat * 0.75; }
          } else lay += o.flat * 1.3;
        }
        const sag = 1 - 0.35 * o.wither, gy = o.h ? o.h(x, z) : o.gy;
        M.makeTranslation(x, gy - 0.05, z).multiply(A.makeRotationY(-la));
        M.multiply(A.makeRotationZ(-lay));
        M.multiply(A.makeRotationY(rot)).multiply(A.makeScale(sc * (0.6 + 0.4 * gs), Math.max(0.02, gs) * Math.max(sc, 0.62) * tall * sag * sy, sc * (0.6 + 0.4 * gs)));
        mesh.setMatrixAt(n, M);
        // withered: toward dry grey-brown; standing, some clumps a little mossier than others, so the thicket is not
        // one flat dark mass
        const w = Math.min(1, o.wither + o.flat * 0.35);
        if (w > 0.02) { ta[n * 4] = 0.2; ta[n * 4 + 1] = 0.16; ta[n * 4 + 2] = 0.1; ta[n * 4 + 3] = w * 0.8; }
        else if (root) { ta[n * 4] = 0.035; ta[n * 4 + 1] = 0.025; ta[n * 4 + 2] = 0.015; ta[n * 4 + 3] = 0.5; }   // (the root line darkest, wet with soil)
        else { ta[n * 4] = 0.1; ta[n * 4 + 1] = 0.13; ta[n * 4 + 2] = 0.05; ta[n * 4 + 3] = moss * 0.45; }
        n++;
      }
    },
    end() {
      mesh.count = n; mesh.visible = n > 0;
      if (n) { mesh.instanceMatrix.needsUpdate = true; tintA.needsUpdate = true; }
      return n;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}
