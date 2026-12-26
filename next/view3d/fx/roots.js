// Grasping Roots (fx.js unitState and the 'entangle' event): real roots out of the ground, gripping what they hold.
// The spell was a flat painted curl of vines under each unit, which read as a decal and not as anything that could
// hold a soldier or a beast. Now each rooted unit has a ring of woody tendrils round it that break out of the soil,
// rise and hook inward over it (grow), sway a little as it strains (hold), and when it is let go sag outward, go grey
// and sink back (wither). The cast itself throws up a short burst of smaller roots across the spell's area.
// One instanced mesh of a single tendril (base at y = 0, about 1 tile tall, curling toward -x: inward when placed on a
// ring facing out), vertex coloured, lit by the scene like the ground it breaks; a per-instance tint (aTint) carries
// the withering, as in briar.js.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rng = (seed) => { let s = (Math.abs(Math.floor(seed)) * 9301 + 49297) % 233280 || 1; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; };

function addPart(out, geo, m, col, col2) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(m); g.computeVertexNormals();
  const p = g.attributes.position.array, nr = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 3) {
    // (darker at the foot, where it is wet with soil, lighter toward the tip: new wood)
    const k = col2 ? Math.min(1, Math.max(0, p[i + 1] / 0.9)) : 0, c = col2 ? col.map((v, j) => v + (col2[j] - v) * k) : col;
    out.p.push(p[i], p[i + 1], p[i + 2]); out.n.push(nr[i], nr[i + 1], nr[i + 2]); out.c.push(c[0], c[1], c[2]);
  }
  if (g !== geo) g.dispose(); geo.dispose();
}
function taperTube(curve, seg, r0, r1, radial) {
  const g = new THREE.TubeGeometry(curve, seg, 1, radial, false), p = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const f = i / seg, r = r0 + (r1 - r0) * Math.pow(f, 0.8), cp = curve.getPointAt(f);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; c.fromBufferAttribute(p, k).sub(cp).multiplyScalar(r).add(cp); p.setXYZ(k, c.x, c.y, c.z); }
  }
  return g;
}

function tendrilGeometry() {
  const R = rng(5), out = { p: [], n: [], c: [] }, m = new THREE.Matrix4();
  const SOIL = [0.04, 0.028, 0.018], ROOT = [0.075, 0.05, 0.03], TIP = [0.14, 0.11, 0.065], MOSS = [0.06, 0.09, 0.025];
  // the main root: out of the ground leaning in, up over the unit's side, its tip hooked down over it
  const pts = [[0.06, 0, 0], [0.02, 0.22, 0.02], [-0.06, 0.48, -0.02], [-0.2, 0.72, 0.03], [-0.36, 0.86, 0], [-0.48, 0.84, -0.03], [-0.54, 0.72, 0]];
  const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)));
  addPart(out, taperTube(curve, 14, 0.075, 0.012, 6), m.identity(), ROOT, TIP);
  // a twisting second strand wound round the first part of it (two roots braided read as a grip, one as a stick)
  const p2 = [];
  for (let k = 0; k <= 8; k++) { const f = k / 8 * 0.7, c = curve.getPointAt(f), a = f * 9; p2.push(new THREE.Vector3(c.x + Math.cos(a) * 0.05, c.y, c.z + Math.sin(a) * 0.05)); }
  addPart(out, taperTube(new THREE.CatmullRomCurve3(p2), 12, 0.035, 0.01, 4), m.identity(), ROOT, TIP);
  // side shoots off it, curling the same way
  for (let s = 0; s < 3; s++) {
    const f = 0.3 + s * 0.17, c = curve.getPointAt(f), a = (s % 2 ? 1 : -1) * (0.9 + R() * 0.5);
    const side = new THREE.CatmullRomCurve3([c, c.clone().add(new THREE.Vector3(-0.05, 0.1, Math.sin(a) * 0.14)), c.clone().add(new THREE.Vector3(-0.15, 0.12, Math.sin(a) * 0.2)), c.clone().add(new THREE.Vector3(-0.2, 0.05, Math.sin(a) * 0.18))]);
    addPart(out, taperTube(side, 6, 0.022, 0.006, 4), m.identity(), ROOT, TIP);
  }
  // rootlets spread over the ground at its foot, and the broken soil heaped round it
  for (let s = 0; s < 4; s++) {
    const a = s / 4 * TAU + R() * 0.6, l = 0.22 + R() * 0.12;
    const g = new THREE.CatmullRomCurve3([new THREE.Vector3(0.03, 0.03, 0), new THREE.Vector3(Math.cos(a) * l * 0.5, 0.05, Math.sin(a) * l * 0.5), new THREE.Vector3(Math.cos(a) * l, -0.01, Math.sin(a) * l)]);
    addPart(out, taperTube(g, 5, 0.03, 0.008, 4), m.identity(), SOIL, ROOT);
  }
  const heap = new THREE.SphereGeometry(0.15, 7, 4, 0, TAU, 0, Math.PI / 2); heap.scale(1, 0.45, 1);
  addPart(out, heap, m.makeTranslation(0.02, -0.01, 0), SOIL);
  // moss on the outer side of its foot
  addPart(out, new THREE.SphereGeometry(0.06, 5, 3), m.compose(new THREE.Vector3(0.07, 0.14, 0.03), new THREE.Quaternion(), new THREE.Vector3(0.8, 1.4, 0.8)), MOSS);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  return geo;
}

export function makeRoots(cap = 700) {
  const geo = tendrilGeometry(), tintA = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  geo.setAttribute('aTint', tintA);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }), lift = { value: 0 };
  // aTint: rgb the withered colour, a how far withered; uLift: paler by night (as the briar), so the roots read on dark
  // ground and do not turn into black scribbles
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec4 aTint;\nvarying vec4 vTint;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vTint = aTint;');
    sh.uniforms.uLift = lift;
    sh.fragmentShader = 'varying vec4 vTint;\nuniform float uLift;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vTint.rgb, vTint.a) * (1.0 + uLift);');
  };
  mat.customProgramCacheKey = () => 'fx-roots';
  const mesh = new THREE.InstancedMesh(geo, mat, cap);
  mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'fx-roots';
  mesh.userData.noAO = true;
  const M = new THREE.Matrix4(), A = new THREE.Matrix4(), ta = tintA.array;
  let n = 0;
  function one(x, y, z, out, h, w, g, wither, sway, curl) {
    if (n >= cap || g <= 0.001) return;
    // grow: up out of the ground, the hook closing over (curl) as it rises; wither: sags outward and sinks
    const gs = g * g * (3 - 2 * g), sink = wither * 0.35 * h;
    M.makeTranslation(x, y - 0.03 - sink, z).multiply(A.makeRotationY(-out));
    M.multiply(A.makeRotationZ(-(0.35 * (1 - gs) + 0.45 * wither) + sway + curl));
    M.multiply(A.makeScale(w * (0.5 + 0.5 * gs), h * Math.max(0.02, gs) * (1 - 0.3 * wither), w * (0.5 + 0.5 * gs)));
    mesh.setMatrixAt(n, M);
    ta[n * 4] = 0.22; ta[n * 4 + 1] = 0.19; ta[n * 4 + 2] = 0.14; ta[n * 4 + 3] = Math.min(1, wither * 0.9);
    n++;
  }
  return {
    mesh,
    night(k) { lift.value = 0.8 * k; },
    begin() { n = 0; },
    // the roots holding one unit: centre x, z, ground gy, its radius r and height h (tiles), grow 0..1 (since it was
    // rooted), wither 0..1 (since it was let go), t (s), seed (its id)
    grip(o) {
      const R = rng(o.seed * 7 + 3), k = Math.max(5, Math.min(14, Math.round(5 + o.r * 5)));
      // (a small unit's few roots are thick, so the grip still reads at game zoom; and a knot of root-bark heaps up at its feet)
      const small = o.r < 0.55, reach = Math.min(2.4, Math.max(small ? 0.6 : 0.45, o.h * (small ? 0.9 : 0.8))), w = small ? 1.35 : Math.max(0.7, Math.min(2.2, o.r * 2.2));
      if (small) for (let i = 0; i < 4; i++) {
        const a = R() * TAU, d = o.r * (0.2 + R() * 0.3), x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
        one(x, o.h0 ? o.h0(x, z) : o.gy, z, a + Math.PI, 0.22 + R() * 0.1, 1.7 + R() * 0.4, Math.min(1, o.grow * 1.5), o.wither, 0, 0);
      }
      for (let i = 0; i < k; i++) {
        const a = (i + R() * 0.5) / k * TAU, d = o.r * (0.75 + R() * 0.35), x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d;
        const lag = R() * 0.35, g = Math.min(1, Math.max(0, (o.grow - lag) / (1 - lag)));
        // (the unit straining: the roots shiver, each out of step)
        const sway = Math.sin(o.t * 7 + i * 1.9) * 0.04 * (1 - o.wither);
        one(x, o.h0 ? o.h0(x, z) : o.gy, z, a, reach * (0.8 + R() * 0.4), w * (0.8 + R() * 0.4), g, o.wither, sway, (R() - 0.5) * 0.25);
      }
    },
    // the burst of the cast: smaller roots breaking out across the disc and sinking back. age (s since the cast), r
    burst(o) {
      const R = rng(o.seed * 13 + 1), k = Math.max(6, Math.round(o.r * o.r * 2.2));
      for (let i = 0; i < k; i++) {
        const a = R() * TAU, d = Math.sqrt(R()) * o.r, x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d, t0 = d / o.r * 0.25 + R() * 0.1;
        const g = Math.min(1, Math.max(0, (o.age - t0) / 0.3)), wither = Math.min(1, Math.max(0, (o.age - t0 - 0.9) / 0.6));
        if (wither >= 1) continue;
        one(x, o.h0 ? o.h0(x, z) : o.gy, z, R() * TAU, 0.3 + R() * 0.35, 0.6 + R() * 0.4, g, wither, 0, (R() - 0.5) * 0.4);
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
