// The Dire Wolf of the Verdant Court: a fast, fragile pack raider. A big grey wolf, heavy in the forequarters: a deep
// chest under a pale ruff, a dark saddle down the spine, war paint in the owner's colour (chevrons over the loin, claw
// marks on the shoulders and haunches, a blaze down the face, bands on the brush), a braided bark collar with leaves, a
// glowing fey seed and cloth streamers that trail in the run. Eyes glow faintly with fey light, strongly at night.
//
// How it is built: one skeleton (bones for the spine, neck, head, jaw, ears, tail, four legs and the streamers) and a
// handful of skinned meshes, one per material, so the body bends as one skin. Every surface is a smooth parametric
// loft (Surf) sampled densely; the coat is many curved, tapered locks laid along the flow of the fur and skinned with
// the surface they grow from. Legs are posed by a two-bone IK in the side plane with the pastern angle chosen per
// phase, so planted paws stay planted.
export const meta = { id: 'wolf', name: 'Dire Wolf', kind: 'unit', faction: 'court', stride: 1.8, speed: 3.6 };

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// a smooth curve through keys [[u, v], ...] (cubic Hermite, Catmull-Rom slopes inside, m0 / m1 at the ends)
function keys(u, k, m0 = 0, m1 = 0) {
  const n = k.length;
  if (u <= k[0][0]) return k[0][1];
  if (u >= k[n - 1][0]) return k[n - 1][1];
  let i = 0; while (u > k[i + 1][0]) i++;
  const [u0, v0] = k[i], [u1, v1] = k[i + 1], h = u1 - u0, x = (u - u0) / h;
  const tg = (j, def) => (j <= 0 || j >= n - 1) ? def : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]);
  const t0 = tg(i, m0) * h, t1 = tg(i + 1, m1) * h, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * v0 + (x3 - 2 * x2 + x) * t0 + (-2 * x3 + 3 * x2) * v1 + (x3 - x2) * t1;
}
const bump = (x, a, b) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return Math.sin(Math.PI * k); };

export function build(K, { team }) {
  const THREE = K.THREE, V3 = THREE.Vector3, TAU = Math.PI * 2, PI = Math.PI, { clamp, lerp, smooth } = K;
  const root = new THREE.Group(); root.name = 'wolf';
  const R = K.rng(4242), n2 = K.noise2(77, 16), rnd = (a, b) => a + (b - a) * R();
  const C = {}; for (const [k, h] of Object.entries({ grey: 0x7c766d, dark: 0x302d2e, black: 0x1a1819, pale: 0xd4ccba, cream: 0xbfa985, tan: 0xa18867,
    mouth: 0x4e1719, gum: 0x6e2a2e, tongue: 0xa84a52, inner: 0x86605c, nose: 0x101011, horn: 0x2e2926, lid: 0x151415 })) C[k] = new THREE.Color(h);
  const mix = (a, b, k) => a.clone().lerp(b, clamp(k));

  // ---------------------------------------------------------------- skeleton (bind pose = standing, bones unrotated)
  const bones = [], B = {};
  function bone(name, parent, w) {
    const b = new THREE.Bone(); b.name = name; b.userData.w = new V3(...w);
    b.position.copy(b.userData.w).sub(parent ? B[parent].userData.w : new V3());
    b.userData.p0 = b.position.clone(); b.userData.i = bones.length;
    (parent ? B[parent] : root).add(b); B[name] = b; bones.push(b); return b;
  }
  const JT = { pelvis: [0, .57, -.34], spine: [0, .565, -.11], chest: [0, .57, .10], ribs: [0, .50, .06], neck: [0, .60, .33], head: [0, .76, .45], jaw: [0, .736, .468] };
  bone('pelvis', null, JT.pelvis); bone('spine', 'pelvis', JT.spine); bone('chest', 'spine', JT.chest); bone('ribs', 'chest', JT.ribs);
  bone('neck', 'chest', JT.neck); bone('head', 'neck', JT.head); bone('jaw', 'head', JT.jaw);
  const TAILJ = [[0, .607, -.54], [0, .594, -.65], [0, .579, -.76], [0, .564, -.87]];
  TAILJ.forEach((p, i) => bone('tail' + i, i ? 'tail' + (i - 1) : 'pelvis', p));
  const SIDES = [['L', 1], ['R', -1]];
  const FORE = (sd) => ({ scap: [.085 * sd, .64, .19], hum: [.105 * sd, .47, .265], fore: [.112 * sd, .33, .19], meta: [.10 * sd, .12, .20], paw: [.10 * sd, .045, .225] });
  const HIND = (sd) => ({ fem: [.10 * sd, .53, -.36], tib: [.115 * sd, .34, -.26], meta: [.105 * sd, .175, -.405], paw: [.10 * sd, .045, -.38] });
  for (const [S, sd] of SIDES) {
    const f = FORE(sd), h = HIND(sd);
    bone('scap' + S, 'chest', f.scap); bone('hum' + S, 'scap' + S, f.hum); bone('fore' + S, 'hum' + S, f.fore); bone('metaF' + S, 'fore' + S, f.meta); bone('pawF' + S, 'metaF' + S, f.paw);
    bone('fem' + S, 'pelvis', h.fem); bone('tib' + S, 'fem' + S, h.tib); bone('metaH' + S, 'tib' + S, h.meta); bone('pawH' + S, 'metaH' + S, h.paw);
    bone('ear' + S, 'head', [.066 * sd, .848, .456]);
  }

  // ---------------------------------------------------------------- geometry sinks: one skinned mesh per material
  const G = {};
  const sink = (key) => G[key] || (G[key] = { p: [], n: [], uv: [], c: [], si: [], sw: [], ix: [] });
  function wv(w) {
    const e = Object.entries(w).filter(([, x]) => x > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((a, [, x]) => a + x, 0);
    const I = [0, 0, 0, 0], W = [0, 0, 0, 0]; e.forEach(([n, x], i) => { I[i] = B[n].userData.i; W[i] = x / s; }); return [I, W];
  }
  const WHITE = new THREE.Color(1, 1, 1);
  function vert(g, p, n, u, v, c, IW) { g.p.push(p.x, p.y, p.z); g.n.push(n.x, n.y, n.z); g.uv.push(u, v); g.c.push(c.r, c.g, c.b); g.si.push(...IW[0]); g.sw.push(...IW[1]); }
  // any BufferGeometry already placed in root space: w weights {bone: wt}, col a Color or fn(p) -> Color
  function addGeo(key, geo, w, col = WHITE) {
    const g = sink(key), base = g.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, IW = wv(w), p = new V3(), n = new V3();
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); N ? n.fromBufferAttribute(N, i) : n.set(0, 1, 0); vert(g, p, n, U ? U.getX(i) : 0, U ? U.getY(i) : 0, typeof col === 'function' ? col(p) : col, IW); }
    if (geo.index) for (const i of geo.index.array) g.ix.push(base + i); else for (let i = 0; i < P.count; i++) g.ix.push(base + i);
  }
  const place = (geo, pos, quat, scale) => { const m = new THREE.Matrix4().compose(new V3(...pos), quat || new THREE.Quaternion(), new V3(...(Array.isArray(scale) ? scale : [scale || 1, scale || 1, scale || 1]))); return geo.applyMatrix4(m); };
  const aim = (from, dir) => new THREE.Quaternion().setFromUnitVectors(new V3(...from).normalize(), dir.clone().normalize());

  // ---------------------------------------------------------------- parametric skins
  // ctrl rings: { p, rx, ru (half height above / in front), rd (below / behind), n (squareness), kb / kt (width at the
  // bottom / top), w }. The rings are joined by Catmull-Rom curves, so any (s, th) on the skin can be sampled: s is the
  // ring index (0 .. N-1), th the angle round (0 = the side vector, PI/2 = up).
  function Surf(ctrl, o = {}) {
    ctrl = ctrl.map((q) => ({ p: q.p, rx: (q.rx ?? q.r) * (o.sx || 1), ru: q.ru ?? q.ry ?? q.r ?? q.rx, rd: q.rd ?? q.ry ?? q.r ?? q.rx, n: q.n ?? 2, kb: q.kb ?? 1, kt: q.kt ?? 1, w: q.w || o.w }));
    const N = ctrl.length, up0 = new V3(...(o.up || [0, 1, 0])), F = ['rx', 'ru', 'rd', 'n', 'kb', 'kt'];
    function ring(s) {
      s = clamp(s, 0, N - 1);
      const i = Math.min(Math.floor(s), N - 2), t = s - i, a = ctrl[Math.max(i - 1, 0)], b = ctrl[i], c = ctrl[i + 1], d = ctrl[Math.min(i + 2, N - 1)];
      const r = { p: new V3(cr(a.p[0], b.p[0], c.p[0], d.p[0], t), cr(a.p[1], b.p[1], c.p[1], d.p[1], t), cr(a.p[2], b.p[2], c.p[2], d.p[2], t)), w: {} };
      for (const f of F) r[f] = cr(a[f], b[f], c[f], d[f], t);
      for (const f of ['rx', 'ru', 'rd']) r[f] = Math.max(r[f], 2e-4);
      for (const [q, k] of [[b, 1 - t], [c, t]]) for (const nm in q.w) r.w[nm] = (r.w[nm] || 0) + q.w[nm] * k;
      return r;
    }
    function tangent(s) { return ring(s + 0.02).p.sub(ring(s - 0.02).p).normalize(); }
    function point(s, th) {
      const r = ring(s), t = tangent(s), sd = new V3().crossVectors(up0, t).normalize(), up = new V3().crossVectors(t, sd).normalize();
      const c = Math.cos(th), sn = Math.sin(th), e = 2 / r.n;
      let x = Math.sign(c) * Math.pow(Math.abs(c), e) * r.rx * (sn < 0 ? lerp(1, r.kb, -sn) : lerp(1, r.kt, sn));
      let y = Math.sign(sn) * Math.pow(Math.abs(sn), e) * (sn >= 0 ? r.ru : r.rd);
      if (o.shape) [x, y] = o.shape(s / (N - 1), th, x, y);
      if (o.bump) { const k = 1 + o.bump(s / (N - 1), th); x *= k; y *= k; }
      return r.p.addScaledVector(sd, x).addScaledVector(up, y);
    }
    function normal(s, th) {
      const e = 0.003, n = new V3().crossVectors(point(s, th + e).sub(point(s, th - e)), point(s + e * 3, th).sub(point(s - e * 3, th)));
      if (n.lengthSq() < 1e-16) return tangent(s).multiplyScalar(s < (N - 1) / 2 ? -1 : 1);
      return n.normalize();
    }
    // the skin over [s0, s1] x [th0, th1]; off pushes it out along the normal; col(sn, th, p) colours the vertices
    function mesh(key, m = {}) {
      const s0 = m.s0 ?? 0, s1 = m.s1 ?? N - 1, ns = Math.max(2, Math.ceil((s1 - s0) * (m.per ?? 4))), seg = m.seg ?? 16, th0 = m.th0 ?? 0, th1 = m.th1 ?? TAU;
      const g = sink(key), base = g.p.length / 3; let len = 0, prev = null;
      for (let i = 0; i <= ns; i++) {
        const s = lerp(s0, s1, i / ns), r = ring(s), IW = wv(m.w ? m.w(s, r.w) : r.w);
        if (prev) len += r.p.distanceTo(prev); prev = r.p;
        for (let k = 0; k <= seg; k++) {
          const th = lerp(th0, th1, k / seg), p = point(s, th), n = normal(s, th);
          if (m.off) p.addScaledVector(n, m.off);
          vert(g, p, n, k / seg * (m.uRep || 1), len * (m.vRep || 1), m.col ? m.col(s / (N - 1), th, p, n) : (o.col ? o.col(s / (N - 1), th, p, n) : WHITE), IW);
        }
      }
      const W = seg + 1;
      for (let i = 0; i < ns; i++) for (let k = 0; k < seg; k++) { const a = base + i * W + k, b = a + 1, c = a + W, d = c + 1; g.ix.push(a, b, c, b, d, c); }
    }
    // a painted stroke: f(u) -> [s, th] the centre line, h(u) -> [ds, dth] the half width, tapering to points
    function stroke(key, f, h, o2 = {}) {
      const nu = o2.nu || 14, g = sink(key), base = g.p.length / 3, tp = o2.taper ?? 0.6;
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, [s, th] = f(u), [ds, dt] = h(u), k = o2.ring ? 1 : Math.pow(Math.max(Math.sin(PI * u), 0.02), tp);
        for (let j = -1; j <= 1; j++) {
          const ss = s + ds * j * k, tt = th + dt * j * k, p = point(ss, tt), n = normal(ss, tt);
          p.addScaledVector(n, o2.off ?? 0.0035);
          vert(g, p, n, 0, 0, WHITE, wv(ring(ss).w));
        }
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < 2; j++) { const a = base + i * 3 + j, b = a + 1, c = a + 3, d = c + 1; g.ix.push(a, b, c, b, d, c); }
    }
    // a lock of fur growing at (s, th): flows along the skin (flow sign along s, plus down), lifted by `lift`
    function lock(s, th, L, Wd, o2 = {}) {
      const p = point(s, th), n = normal(s, th), t = tangent(s).multiplyScalar(o.flow || -1);
      const dn = new V3(0, -1, 0); dn.addScaledVector(n, -dn.dot(n));
      const d = t.addScaledVector(dn, o2.down || 0); if (o2.dir) d.add(o2.dir);
      d.addScaledVector(n, -d.dot(n)).normalize();
      const lift = o2.lift ?? 0.3; d.multiplyScalar(Math.cos(lift)).addScaledVector(n, Math.sin(lift)).normalize();
      const c = o2.col || (o.col ? o.col(s / (N - 1), th, p, n) : WHITE);
      strand(p, d, n, L, Wd, c, o2.tip || (o2.tipK ? c.clone().multiplyScalar(o2.tipK) : c), ring(s).w, o2.curl ?? 0.35, o2.key || 'lock');
    }
    return { ring, point, normal, tangent, mesh, stroke, lock, N };
  }
  // one lock of fur: a flattened, tapered, gently curving ribbon with a soft ridge, shaded with the skin's normal so it
  // melts into the coat instead of reading as a faceted cone
  function strand(p, d, n, L, Wd, c0, c1, w, curl, key) {
    const g = sink(key), base = g.p.length / 3, IW = wv(w);
    const side = new V3().crossVectors(n, d).normalize(), up = new V3().crossVectors(d, side).normalize();
    const rows = [[0, 1], [0.55, 0.62]];
    for (const [k, wk] of rows) {
      const c = p.clone().addScaledVector(n, -0.004).addScaledVector(d, L * k).addScaledVector(n, -L * curl * k * k * 0.6);
      const cc = mix(c0, c1, k * k).multiplyScalar(0.84), hw = Wd * 0.5 * wk;
      const nn = n.clone().multiplyScalar(0.8).addScaledVector(up, 0.4).normalize();
      vert(g, c.clone().addScaledVector(side, hw).addScaledVector(up, -hw * 0.15), nn.clone().addScaledVector(side, 0.3).normalize(), 0, k, cc, IW);
      vert(g, c.clone().addScaledVector(up, hw * 0.28), nn, 0.5, k, cc, IW);
      vert(g, c.clone().addScaledVector(side, -hw).addScaledVector(up, -hw * 0.15), nn.clone().addScaledVector(side, -0.3).normalize(), 1, k, cc, IW);
    }
    const tip = p.clone().addScaledVector(n, -0.004).addScaledVector(d, L).addScaledVector(n, -L * curl * 0.6);
    vert(g, tip, n, 0.5, 1, c1, IW);
    for (let j = 0; j < 2; j++) { const a = base + j, b = a + 1, c = a + 3, dd = c + 1; g.ix.push(a, b, c, b, dd, c); }
    const t0 = base + 3, tp = base + 6; g.ix.push(t0, t0 + 1, tp, t0 + 1, t0 + 2, tp);
  }
  const nz = (p, f = 9) => n2(p.x * f + p.y * 5 + 3, p.z * f + p.y * 3);

  // ---------------------------------------------------------------- torso: rump, loin, deep chest, neck
  const TOR = Surf([
    { p: [0, .586, -.588], r: .014, w: { pelvis: 1 } },
    { p: [0, .59, -.568], rx: .085, ru: .075, rd: .08, w: { pelvis: 1 } },
    { p: [0, .586, -.51], rx: .135, ru: .105, rd: .125, w: { pelvis: 1 } },
    { p: [0, .577, -.41], rx: .158, ru: .118, rd: .148, kb: .85, w: { pelvis: 1 } },
    { p: [0, .572, -.3], rx: .152, ru: .108, rd: .138, kb: .8, w: { pelvis: .85, spine: .15 } },
    { p: [0, .569, -.18], rx: .138, ru: .097, rd: .118, kb: .72, w: { pelvis: .4, spine: .6 } },
    { p: [0, .564, -.09], rx: .148, ru: .10, rd: .148, kb: .68, w: { spine: .9, chest: .1 } },
    { p: [0, .56, 0], rx: .166, ru: .113, rd: .19, kb: .6, w: { spine: .45, chest: .35, ribs: .2 } },
    { p: [0, .562, .12], rx: .18, ru: .13, rd: .215, kb: .56, w: { chest: .6, ribs: .4 } },
    { p: [0, .572, .235], rx: .178, ru: .14, rd: .222, kb: .58, w: { chest: .75, ribs: .25 } },
    { p: [0, .592, .33], rx: .155, ru: .13, rd: .198, kb: .68, w: { chest: .8, neck: .2 } },
    { p: [0, .638, .4], rx: .122, ru: .115, rd: .15, w: { neck: .7, chest: .3 } },
    { p: [0, .70, .44], rx: .10, ru: .095, rd: .10, w: { neck: .7, head: .3 } },
    { p: [0, .765, .462], rx: .075, ru: .065, rd: .065, w: { neck: .3, head: .7 } },
  ], {
    flow: -1, sx: 1.08,
    // the shoulder blades ride high either side of the withers, the ribs bulge behind the elbow, the loin is tucked
    bump: (sn, th) => { const up = Math.sin(th), sideK = Math.abs(Math.cos(th));
      return 0.09 * bump(sn, .6, .78) * Math.exp(-Math.pow((up - .72) / .2, 2)) + 0.035 * bump(sn, .45, .68) * sideK * (up < .3 ? 1 : 0.4)
        + 0.05 * bump(sn, .14, .38) * Math.exp(-Math.pow((up - .35) / .4, 2)); },
    col: (sn, th, p) => {
      const up = Math.sin(th), z = p.z, k = nz(p);
      let c = mix(C.grey, C.cream, 0.4 * smooth((0.15 - up) / 0.5));
      c.lerp(C.pale, smooth((-up - 0.25) / 0.45));
      c.lerp(C.pale, smooth((z - 0.22) / 0.14) * smooth((0.5 - up) / 0.6));
      const sad = smooth((up - 0.12 + (k - 0.5) * 0.5) / 0.32) * smooth((z + 0.56) / 0.1) * (1 - smooth((z - 0.38) / 0.12));
      c.lerp(C.dark, sad * 0.85);
      return c.multiplyScalar(0.88 + k * 0.24);
    },
  });
  TOR.mesh('fur', { per: 3.5, seg: 32, uRep: 3, vRep: 7 });

  // ---------------------------------------------------------------- head and jaw
  const EYE = []; // filled below, needed by the head colours
  const HEAD = Surf([
    { p: [0, .79, .392], r: .03 },
    { p: [0, .795, .415], rx: .1, ru: .082, rd: .082 },
    { p: [0, .797, .455], rx: .13, ru: .092, rd: .09, kb: .85 },
    { p: [0, .794, .505], rx: .126, ru: .09, rd: .084, kb: .78 },
    { p: [0, .79, .552], rx: .095, ru: .074, rd: .072, n: 2.3 },
    { p: [0, .77, .6], rx: .07, ru: .05, rd: .058, n: 2.6, kb: .92 },
    { p: [0, .761, .648], rx: .064, ru: .046, rd: .05, n: 2.6, kb: .92 },
    { p: [0, .755, .69], rx: .056, ru: .042, rd: .044, n: 2.4 },
    { p: [0, .752, .72], rx: .042, ru: .035, rd: .035 },
    { p: [0, .751, .733], r: .008 },
  ], {
    w: { head: 1 }, flow: -1,
    // brow ridges over the eyes, cheekbones, a crease at the stop, the lips flaring over the canines
    bump: (sn, th) => { const up = Math.sin(th), c = Math.cos(th);
      return 0.16 * bump(sn, .36, .52) * Math.exp(-Math.pow((up - .78) / .18, 2)) * (0.4 + 0.6 * Math.abs(c) / 0.6)
        + 0.10 * bump(sn, .16, .44) * Math.exp(-Math.pow(up / .3, 2))
        - 0.06 * bump(sn, .5, .6) * Math.exp(-Math.pow((up - .9) / .25, 2))
        + 0.07 * bump(sn, .62, .86) * Math.exp(-Math.pow((up + .55) / .25, 2)); },
    col: (sn, th, p) => {
      const up = Math.sin(th), k = nz(p, 14);
      let c = mix(C.grey, C.dark, smooth((up - 0.45) / 0.4) * (1 - smooth((p.z - 0.6) / 0.06)) * 0.8);
      c.lerp(C.pale, smooth((0.1 - up) / 0.5) * 0.9);
      if (p.z > 0.58) { c.lerp(C.cream, 0.45 * smooth((0.6 - up) / 0.5)); c.lerp(C.tan, smooth((up - 0.5) / 0.4) * 0.5); }
      c.lerp(C.pale, smooth((p.z - 0.5) / 0.06) * (1 - smooth((p.z - 0.6) / 0.05)) * smooth((0.3 - up) / 0.4));
      for (const e of EYE) { const d = p.distanceTo(e); c.lerp(C.black, (1 - smooth((d - 0.014) / 0.016)) * 0.9); }
      if (p.z > 0.52) c.lerp(C.black, smooth((-up - 0.55) / 0.15));     // the lips
      if (p.z > 0.55 && up < -0.85) c.copy(C.mouth);
      return c.multiplyScalar(0.9 + k * 0.2);
    },
  });
  for (const sd of [1, -1]) { const th = sd > 0 ? 0.62 : PI - 0.62; EYE.push(HEAD.point(4.15, th)); }
  HEAD.mesh('fur', { per: 4.5, seg: 28, uRep: 2, vRep: 9 });
  const JAW = Surf([
    { p: [0, .742, .452], rx: .05, ru: .025, rd: .025 },
    { p: [0, .728, .51], rx: .066, ru: .026, rd: .034, kb: .7 },
    { p: [0, .718, .585], rx: .058, ru: .022, rd: .031, kb: .7 },
    { p: [0, .714, .64], rx: .05, ru: .019, rd: .027, kb: .75 },
    { p: [0, .712, .685], rx: .04, ru: .016, rd: .022 },
    { p: [0, .712, .705], r: .007 },
  ], { w: { jaw: 1 }, flow: -1,
    col: (sn, th, p) => { const up = Math.sin(th); let c = mix(C.pale, C.grey, smooth((p.z - 0.6) / 0.1) * 0.3); c.lerp(C.black, smooth((up - 0.2) / 0.2)); if (up > 0.7) c.copy(C.gum); return c; } });
  JAW.mesh('fur', { per: 4, seg: 16, uRep: 1, vRep: 9 });
  // the tongue lies in the lower jaw
  Surf([{ p: [0, .735, .5], rx: .038, ru: .008, rd: .01 }, { p: [0, .73, .6], rx: .036, ru: .009, rd: .01 }, { p: [0, .727, .655], rx: .029, ru: .008, rd: .01 }, { p: [0, .726, .675], r: .005 }],
    { w: { jaw: 1 } }).mesh('wet', { per: 5, seg: 10, col: () => C.tongue });
  // nose pad, eyes with dark lids, teeth
  addGeo('wet', place(K.ball(1, 16, 10), [0, .762, .724], null, [.033, .024, .021]), { head: 1 }, C.nose);
  for (const sd of [1, -1]) {
    addGeo('wet', place(K.ball(1, 8, 6), [.015 * sd, .76, .74], null, [.007, .005, .004]), { head: 1 }, new THREE.Color(0x040404));   // nostrils
    const e = EYE[sd > 0 ? 0 : 1], en = HEAD.normal(4.15, sd > 0 ? 0.62 : PI - 0.62), look = en.clone().add(new V3(0, 0, 1.1)).normalize();
    const q = aim([0, 0, 1], look); q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), sd * 0.38));
    addGeo('glow', place(K.ball(1, 12, 8), e.clone().addScaledVector(en, -0.004).toArray(), q, [.0155, .0078, .01]), { head: 1 });
    // lids: a dark rim round the almond
    addGeo('wet', place(new THREE.TorusGeometry(1, 0.22, 6, 18), e.clone().addScaledVector(en, -0.002).toArray(), q, [.0165, .0088, .011]), { head: 1 }, C.lid);
  }
  const tooth = (pos, dir, len, r, w) => addGeo('bone', place(K.cone(r, len, 8), pos, aim([0, 1, 0], dir)), w);
  for (const sd of [1, -1]) {
    tooth([.036 * sd, .707, .683], new V3(0, -1, .25), .034, .0075, { head: 1 });        // upper fangs
    tooth([.03 * sd, .722, .665], new V3(0, 1, .2), .026, .0062, { jaw: 1 });          // lower fangs
    for (let i = 0; i < 3; i++) tooth([(.045 + i * .004) * sd, .709, .645 - i * .032], new V3(0, -1, 0), .014, .006, { head: 1 });
    for (let i = 0; i < 3; i++) tooth([(.04 + i * .006) * sd, .725, .625 - i * .038], new V3(0, 1, 0), .012, .005, { jaw: 1 });
    for (let i = 0; i < 3; i++) tooth([(.008 + i * .009) * sd, .709, .712 - i * .007], new V3(0, -1, .2), .012, .0035, { head: 1 });
  }
  // the ears: cupped, with thickness, a pale fold inside
  for (const [S, sd] of SIDES) {
    const EA = Surf([
      { p: [.066 * sd, .838, .46], rx: .042, ru: .026, rd: .022 },
      { p: [.075 * sd, .89, .452], rx: .037, ru: .022, rd: .019 },
      { p: [.084 * sd, .94, .444], rx: .025, ru: .015, rd: .014 },
      { p: [.09 * sd, .975, .438], rx: .009, ru: .007, rd: .006 },
      { p: [.092 * sd, .99, .436], r: .002 },
    ], { w: { ['ear' + S]: 1 }, up: [0, 0, 1], flow: 1,
      shape: (sn, th, x, y) => { const s = Math.sin(th); if (s > 0) y -= 0.034 * (1 - sn * 0.8) * Math.pow(s, 1.4); return [x, y]; },
      col: (sn, th) => { const s = Math.sin(th); return s > 0.35 ? mix(C.inner, C.pale, smooth((0.25 - sn) / 0.25) * 0.6) : mix(C.dark, C.grey, 0.3 * (1 - sn)); } });
    EA.mesh('fur', { per: 4, seg: 12, uRep: 1, vRep: 6 });
    for (let i = 0; i < 16; i++) EA.lock(rnd(0, 1.4), PI / 2 + rnd(-0.7, 0.7), rnd(.03, .055), .006, { lift: 0.35, col: C.cream, tip: C.pale, curl: 0.1 });
    for (let i = 0; i < 6; i++) EA.lock(rnd(0, 0.6), -PI / 2 + rnd(-1, 1), .03, .016, { lift: 0.25, curl: 0.2 });
  }

  // ---------------------------------------------------------------- legs and paws
  const legCol = (sd, fore) => (sn, th, p) => {
    const front = Math.sin(th), out = Math.cos(th) * sd, k = nz(p, 12);
    let c = mix(C.grey, C.tan, smooth((0.42 - p.y) / 0.2) * 0.8);
    c.lerp(C.pale, smooth((-out + 0.1) / 0.6) * 0.5 + smooth((front - 0.5) / 0.5) * 0.3 * smooth((0.35 - p.y) / 0.15));
    if (!fore) c.lerp(C.pale, smooth((-front - 0.3) / 0.4) * smooth((p.y - 0.3) / 0.1) * 0.7);   // the britches
    c.lerp(C.cream, smooth((0.12 - p.y) / 0.06) * 0.6);
    c.lerp(mix(C.grey, C.dark, 0.6), smooth((p.y - 0.56) / 0.08) * smooth((out + 0.2) / 0.6));
    return c.multiplyScalar(0.9 + k * 0.2);
  };
  const LEGS = [], LEGSURF = {};
  for (const [S, sd] of SIDES) {
    const f = FORE(sd), h = HIND(sd), w = (o) => { const r = {}; for (const k in o) r[k === 'c' ? 'chest' : k === 'p' ? 'pelvis' : k + S] = o[k]; return r; };
    const FL = Surf([
      { p: [.08 * sd, .70, .185], rx: .035, ru: .06, rd: .06, w: w({ c: 1 }) },
      { p: [.096 * sd, .62, .212], rx: .064, ru: .085, rd: .098, w: w({ c: .6, scap: .4 }) },
      { p: [.106 * sd, .54, .248], rx: .071, ru: .086, rd: .096, w: w({ scap: 1 }) },
      { p: [.111 * sd, .465, .262], rx: .067, ru: .07, rd: .10, w: w({ scap: .4, hum: .6 }) },
      { p: [.118 * sd, .395, .225], rx: .065, ru: .06, rd: .1, w: w({ hum: 1 }) },
      { p: [.118 * sd, .335, .195], rx: .052, ru: .045, rd: .066, w: w({ hum: .45, fore: .55 }) },
      { p: [.112 * sd, .27, .192], rx: .047, ru: .05, rd: .042, w: w({ fore: 1 }) },
      { p: [.106 * sd, .19, .196], rx: .037, ru: .037, rd: .034, w: w({ fore: 1 }) },
      { p: [.10 * sd, .125, .20], rx: .035, ru: .034, rd: .036, w: w({ fore: .5, metaF: .5 }) },
      { p: [.10 * sd, .085, .21], rx: .029, ru: .026, rd: .028, w: w({ metaF: 1 }) },
      { p: [.10 * sd, .05, .222], rx: .025, ru: .023, rd: .025, w: w({ metaF: .5, pawF: .5 }) },
      { p: [.10 * sd, .036, .228], r: .01, w: w({ pawF: 1 }) },
    ], { up: [0, 0, 1], flow: 1, col: legCol(sd, true) });
    FL.mesh('fur', { per: 3, seg: 12, uRep: 1, vRep: 7 });
    const HL = Surf([
      { p: [.07 * sd, .66, -.37], rx: .04, ru: .08, rd: .08, w: w({ p: 1 }) },
      { p: [.095 * sd, .59, -.37], rx: .07, ru: .13, rd: .12, w: w({ p: .7, fem: .3 }) },
      { p: [.11 * sd, .51, -.35], rx: .08, ru: .14, rd: .128, w: w({ p: .25, fem: .75 }) },
      { p: [.118 * sd, .43, -.31], rx: .072, ru: .115, rd: .105, w: w({ fem: 1 }) },
      { p: [.12 * sd, .355, -.275], rx: .055, ru: .07, rd: .085, w: w({ fem: .5, tib: .5 }) },
      { p: [.118 * sd, .295, -.305], rx: .05, ru: .05, rd: .082, w: w({ tib: 1 }) },
      { p: [.112 * sd, .23, -.355], rx: .037, ru: .036, rd: .054, w: w({ tib: 1 }) },
      { p: [.106 * sd, .178, -.402], rx: .027, ru: .029, rd: .046, w: w({ tib: .5, metaH: .5 }) },
      { p: [.104 * sd, .13, -.397], rx: .028, ru: .027, rd: .028, w: w({ metaH: 1 }) },
      { p: [.10 * sd, .075, -.387], rx: .025, ru: .026, rd: .025, w: w({ metaH: 1 }) },
      { p: [.10 * sd, .048, -.381], rx: .022, ru: .022, rd: .022, w: w({ metaH: .5, pawH: .5 }) },
      { p: [.10 * sd, .036, -.377], r: .01, w: w({ pawH: 1 }) },
    ], { up: [0, 0, 1], flow: 1, col: legCol(sd, false),
      bump: (sn, th) => 0.06 * bump(sn, .1, .45) * Math.max(0, Math.cos(th) * sd) });   // the haunch muscle bulges outward
    HL.mesh('fur', { per: 3, seg: 12, uRep: 1, vRep: 7 });
    LEGSURF['F' + S] = FL; LEGSURF['H' + S] = HL;
    // paws: a pad with four toes, each with a dark claw, and black pads underneath
    for (const [fz, big, pb, mb] of [[f.paw[2], 1.08, 'pawF' + S, 'metaF' + S], [h.paw[2], 1, 'pawH' + S, 'metaH' + S]]) {
      const x = .10 * sd;
      Surf([
        { p: [x, .034, fz - .032], r: .012 * big, w: { [mb]: .4, [pb]: .6 } },
        { p: [x, .035, fz - .018], rx: .029 * big, ru: .03 * big, rd: .033, w: { [mb]: .2, [pb]: .8 } },
        { p: [x, .034, fz + .014], rx: .04 * big, ru: .03 * big, rd: .033, n: 2.6 },
        { p: [x, .03, fz + .042], rx: .041 * big, ru: .024 * big, rd: .029, n: 2.6 },
        { p: [x, .026, fz + .06], rx: .03 * big, ru: .016, rd: .025 },
        { p: [x, .025, fz + .068], r: .006 },
      ], { w: { [pb]: 1 }, col: (sn, th, p) => p.y < 0.006 ? C.black : mix(C.cream, C.tan, 0.3) }).mesh('fur', { per: 2.5, seg: 10, uRep: 1, vRep: 8 });
      [[-.03, .05], [-.0105, .064], [.0105, .064], [.03, .05]].forEach(([dx, dz], i) => {
        const tz = fz + dz * big, tx = x + dx * big;
        addGeo('fur', place(K.ball(1, 7, 4), [tx, .028, tz], null, [.0165 * big, .021, .022 * big]), { [pb]: 1 }, (p) => p.y < 0.008 ? C.black : mix(C.cream, C.tan, 0.2 + 0.1 * i % 2));
        addGeo('horn', place(K.cone(.0055, .026, 6), [tx, .022, tz + .02], aim([0, 1, 0], new V3(dx * 2, -0.65, 1))), { [pb]: 1 });
      });
    }
    // leg locks: elbow tufts, the britches behind the thighs, feathering down the forearms
    for (let i = 0; i < 22; i++) FL.lock(rnd(3.6, 5.4), -PI / 2 + rnd(-.9, .9), rnd(.05, .085), rnd(.014, .02), { lift: 0.35, dir: new V3(0, 0, -0.8), curl: 0.3 });
    for (let i = 0; i < 26; i++) FL.lock(rnd(1.2, 4.2), rnd(-PI, PI), rnd(.04, .06), rnd(.014, .02), { lift: 0.12, curl: 0.25 });
    for (let i = 0; i < 18; i++) FL.lock(rnd(5.5, 8.2), -PI / 2 + rnd(-.8, .8), rnd(.035, .05), .016, { lift: 0.3, dir: new V3(0, 0, -0.4) });
    for (let i = 0; i < 46; i++) HL.lock(rnd(1.2, 5.6), -PI / 2 + rnd(-1.2, 1.2), rnd(.06, .1), rnd(.015, .022), { lift: 0.28, dir: new V3(0, 0, -0.5), curl: 0.35 });
    for (let i = 0; i < 30; i++) HL.lock(rnd(1.4, 4.6), rnd(-PI / 2, PI / 2) + (sd > 0 ? 0 : PI), rnd(.045, .065), rnd(.015, .021), { lift: 0.1, dir: new V3(0, 0, -0.5), curl: 0.25 });
  }

  // ---------------------------------------------------------------- tail: a heavy brush
  const TAIL = Surf([
    { p: [0, .614, -.515], r: .035, w: { pelvis: .5, tail0: .5 } },
    { p: [0, .609, -.56], rx: .046, ru: .048, rd: .048, w: { tail0: 1 } },
    { p: [0, .598, -.64], rx: .056, ru: .06, rd: .058, w: { tail0: .6, tail1: .4 } },
    { p: [0, .583, -.73], rx: .063, ru: .067, rd: .065, w: { tail1: .6, tail2: .4 } },
    { p: [0, .568, -.82], rx: .062, ru: .066, rd: .064, w: { tail2: .7, tail3: .3 } },
    { p: [0, .556, -.91], rx: .05, ru: .052, rd: .052, w: { tail3: 1 } },
    { p: [0, .55, -.97], r: .028, w: { tail3: 1 } },
    { p: [0, .548, -1], r: .005, w: { tail3: 1 } },
  ], { flow: 1, col: (sn, th, p) => { const up = Math.sin(th); let c = mix(C.grey, C.pale, smooth((-up + 0.1) / 0.6)); c.lerp(C.dark, smooth((up - 0.2) / 0.5) * 0.7); return c.lerp(C.black, smooth((sn - 0.72) / 0.12)).multiplyScalar(0.9 + nz(p) * 0.2); } });
  TAIL.mesh('fur', { per: 4, seg: 14, uRep: 2, vRep: 7 });

  // ---------------------------------------------------------------- war paint (the owner's colour)
  for (const sc of [3.85, 4.85, 5.8]) TOR.stroke('paint', (u) => [sc + 0.42 * Math.sin(PI * u), lerp(0.3, PI - 0.3, u)], () => [0.2, 0], { nu: 22, taper: 0.5 });
  TOR.stroke('paint', (u) => [lerp(7.2, 11.3, u), PI / 2], (u) => [0, 0.16 * (1 - u * 0.4)], { nu: 18, taper: 0.4 });   // a stripe down the spine to the collar
  HEAD.stroke('paint', (u) => [lerp(1.6, 6.6, u), PI / 2], (u) => [0, lerp(0.3, 0.14, u)], { nu: 18, taper: 0.7 });  // the blaze
  for (const sd of [1, -1]) {
    const T = (th) => sd > 0 ? th : PI - th;
    HEAD.stroke('paint', (u) => [lerp(4.5, 2.6, u), T(lerp(0.1, -0.35, u))], () => [0.22, 0], { nu: 10 });   // under the eye
    const FLs = LEGSURF[sd > 0 ? 'FL' : 'FR'], HLs = LEGSURF[sd > 0 ? 'HL' : 'HR'], O = sd > 0 ? 0 : PI;
    for (let k = 0; k < 3; k++) FLs.stroke('paint', (u) => [lerp(1.6, 4.2, u) + k * 0.15, O + (sd > 0 ? 1 : -1) * (lerp(0.8, -0.3, u) - k * 0.42)], () => [0.12, 0], { nu: 12 });   // claw marks on the shoulder
    for (let k = 0; k < 2; k++) HLs.stroke('paint', (u) => [lerp(1.4, 3.6, u) + k * 0.2, O + (sd > 0 ? 1 : -1) * (lerp(-0.9, 0.6, u) + k * 0.5)], () => [0.16, 0], { nu: 12 });   // slashes on the haunch
  }
  for (const sc of [3.2, 4.6]) TAIL.stroke('paint', (u) => [sc, u * TAU], () => [0.18, 0], { nu: 24, ring: true, off: 0.004 });

  // ---------------------------------------------------------------- the coat: locks laid along the flow
  const inPaint = (s, th) => { const up = Math.sin(th); return (s > 3.5 && s < 6.6 && up > 0.25) || (s > 7 && s < 11.4 && Math.abs(th - PI / 2) < 0.2); };
  // body coat: guard hairs lying back over the barrel and haunches, dark-tipped on the saddle, pale-tipped below
  for (let i = 0; i < 640; i++) {
    const s = rnd(0.8, 10.6), th = rnd(-PI, PI); if (inPaint(s, th)) continue;
    const up = Math.sin(th);
    TOR.lock(s, th, rnd(.045, .07) * (up < -0.3 ? 1.25 : 1), rnd(.014, .02), { lift: rnd(.05, .14), down: 0.3, curl: 0.25, tipK: up > 0.3 ? 0.55 : 1.18 });
  }
  // belly fringe: longer pale locks hanging from the underside of the chest and belly
  for (let i = 0; i < 110; i++) { const s = rnd(5.6, 10.2), th = -PI / 2 + rnd(-1.0, 1.0); TOR.lock(s, th, rnd(.065, .1), rnd(.016, .024), { lift: 0.3, down: 1.4, curl: 0.25, tipK: 1.2 }); }
  // the ruff: layered long locks round the neck and over the shoulders, cream below, grey and dark-tipped on top
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 150; i++) {
    const s = rnd(9.4 + layer * 0.9, 10.9 + layer * 0.9), th = rnd(-PI, PI), up = Math.sin(th);
    if (Math.abs(th - PI / 2) < 0.22 && s < 11.4) continue;
    const L = rnd(.085, .13) * (1 - layer * 0.12) * (up < 0 ? 1.15 : 1), v = R();
    const col = up > 0.4 ? mix(C.grey, C.dark, v * 0.6) : mix(C.pale, C.cream, v * 0.8).lerp(C.grey, smooth(up + 0.4) * 0.6 + 0.15 * R());
    TOR.lock(s, th, L, rnd(.014, .021), { lift: rnd(.25, .5), down: up < 0 ? 0.6 : 0.15, curl: 0.45, col, tip: up > 0.4 ? C.black : mix(col, C.grey, 0.35) });
  }
  // hackles: dark-tipped locks raised along the withers and neck
  for (let i = 0; i < 80; i++) { const s = rnd(6.8, 12.4), th = PI / 2 + rnd(-.55, .55); if (inPaint(s, th)) continue; TOR.lock(s, th, rnd(.055, .09), rnd(.015, .022), { lift: rnd(.35, .6), curl: 0.3, tip: C.black }); }
  // cheeks and throat: a fringe sweeping back from the jaw
  for (let i = 0; i < 90; i++) { const s = rnd(1.2, 3.6), th = (R() < 0.5 ? 0 : PI) + rnd(-1.1, 0.6) * (R() < 0.5 ? 1 : -1); HEAD.lock(s, th, rnd(.05, .085), rnd(.016, .022), { lift: 0.28, down: 0.3, curl: 0.3, tipK: 1.15 }); }
  for (let i = 0; i < 16; i++) { const sd = R() < 0.5 ? 1 : -1; HEAD.lock(rnd(3.6, 4.4), sd > 0 ? rnd(.75, 1.1) : PI - rnd(.75, 1.1), .026, .01, { lift: 0.45, col: C.dark, tip: C.black, curl: 0.2 }); }
  for (let i = 0; i < 40; i++) HEAD.lock(rnd(0.6, 3.2), PI / 2 + rnd(-1.1, 1.1), rnd(.035, .05), .014, { lift: 0.15, curl: 0.25, tipK: 0.7 });
  // the brush: long locks all round the tail, pointing to the tip
  for (let i = 0; i < 200; i++) { const s = rnd(0.6, 6.3); if (Math.abs(s - 3.2) < 0.22 || Math.abs(s - 4.6) < 0.22) continue; TAIL.lock(s, rnd(-PI, PI), rnd(.065, .1) * (1 - s / 12), rnd(.018, .026), { lift: 0.25, curl: 0.2, tipK: 0.8 }); }

  // ---------------------------------------------------------------- the fey harness: braided bark collar, leaves, a glowing seed, streamers
  const CS = 10.75, cw = TOR.ring(CS).w;
  const loopPts = (off, wob = 0, ph = 0, n = 40) => { const pts = []; for (let i = 0; i < n; i++) { const th = i / n * TAU, p = TOR.point(CS + wob * Math.sin(th * 9 + ph), th); pts.push(p.addScaledVector(TOR.normal(CS, th), off).toArray()); } return pts; };
  for (let k = 0; k < 3; k++) addGeo('bark', K.tube(loopPts(0.026, 0.07, k * TAU / 3), 0.0085, { closed: true, seg: 66, radial: 4 }), cw);   // a three-strand braid
  addGeo('leather', K.tube(loopPts(0.018), 0.014, { closed: true, seg: 48, radial: 6 }), cw);
  for (let i = 0; i < 18; i++) {
    const th = i / 18 * TAU + 0.05, p = TOR.point(CS, th), n = TOR.normal(CS, th), t = TOR.tangent(CS).negate();
    if (Math.abs(th - PI / 2) < 0.3) continue;
    const d = t.multiplyScalar(0.9).addScaledVector(n, 0.2).add(new V3(0, -0.3, 0)).normalize();
    const q = aim([0, 0, 1], d); q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), rnd(-0.6, 0.6)));
    addGeo('leaf', place(K.ball(1, 6, 4), p.addScaledVector(n, 0.03).addScaledVector(d, 0.025).toArray(), q, [.013, .004, .03]), cw);
  }
  // the seed pendant at the throat: a cord, two bone beads, a glowing seed
  const thr = TOR.point(CS, -PI / 2).addScaledVector(TOR.normal(CS, -PI / 2), 0.03);
  const seedP = thr.clone().add(new V3(0, -0.06, 0.04));
  addGeo('leather', K.tube([thr.toArray(), thr.clone().lerp(seedP, 0.5).add(new V3(0, 0, .01)).toArray(), seedP.toArray()], 0.0035, { seg: 8, radial: 5 }), cw);
  for (const k of [0.35, 0.7]) addGeo('bone', place(K.ball(.009, 8, 6), thr.clone().lerp(seedP, k).add(new V3(0, 0, .006)).toArray()), cw);
  addGeo('glow', place(new THREE.OctahedronGeometry(1, 1), seedP.clone().add(new V3(0, -.018, 0)).toArray(), null, [.016, .026, .016]), cw);
  addGeo('bark', place(K.cone(.014, .02, 8), seedP.clone().add(new V3(0, .002, 0)).toArray(), aim([0, 1, 0], new V3(0, -1, 0))), cw);
  // streamers: two long cloth tails knotted on top of the collar, each on a chain of four bones
  const RIB = [];
  for (const [S, sd] of SIDES) {
    const th = PI / 2 - sd * 0.42, k0 = TOR.point(CS, th).addScaledVector(TOR.normal(CS, th), 0.035), len = sd > 0 ? 0.44 : 0.38, segL = len / 4, chain = [];
    for (let i = 0; i < 4; i++) chain.push(bone('rib' + S + i, i ? 'rib' + S + (i - 1) : 'neck', [k0.x, k0.y, k0.z - i * segL]));
    RIB.push({ S, sd, chain });
    addGeo('leather', place(K.ball(1, 8, 6), k0.toArray(), null, [.02, .016, .02]), cw);
    const g = sink('cloth'), base = g.p.length / 3, NS = 16, wd = 0.058;
    for (let i = 0; i <= NS; i++) {
      const u = i / NS, z = -u * len, bi = Math.min(3, Math.floor(u * 4)), fr = u * 4 - bi, w = {};
      w['rib' + S + bi] = 1 - (bi < 3 ? smooth(fr) * 0.5 : 0); if (bi < 3) w['rib' + S + (bi + 1)] = smooth(fr) * 0.5;
      for (let j = -1; j <= 1; j++) {
        // a fold down the middle of the cloth, and a swallowtail notch at the end
        const notch = i === NS && j === 0 ? 0.035 : 0, x = j * wd * 0.5 * (1 - u * 0.15), y = (j === 0 ? -0.006 : 0.002) + 0.004 * Math.sin(u * 19 + j);
        vert(g, new V3(k0.x + x + sd * u * 0.02, k0.y + y, k0.z + z + notch), new V3(0, 1, 0), (j + 1) / 2, u, WHITE, wv(w));
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < 2; j++) { const a = base + i * 3 + j, b = a + 1, c = a + 3, d = c + 1; g.ix.push(a, b, c, b, d, c); }
    // a hem stitched along both edges
    addGeo('leather', K.tube([[k0.x - sd * 0.01, k0.y + .004, k0.z + .012], [k0.x + sd * 0.012, k0.y + .01, k0.z - .005]], .006, { seg: 2, radial: 5 }), cw);
  }

  // ---------------------------------------------------------------- materials and skinned meshes
  const furMat = K.M.fur({ rep: [3, 7] }).clone(); furMat.color.set(0xffffff); furMat.vertexColors = true; furMat.bumpScale = 1.6;
  const lockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, bumpMap: K.tex('furB', 1, 1), bumpScale: 1.2 });
  const paintMat = new THREE.MeshStandardMaterial({ color: team, roughness: 0.78, emissive: team, emissiveIntensity: 0.04, side: THREE.DoubleSide, bumpMap: K.tex('rough', 3, 3), bumpScale: 1.5 });
  const glowMat = K.lampMat(0xc8ff8a, 0.5, 3.4);
  const MATS = {
    fur: furMat, lock: lockMat, paint: paintMat, glow: glowMat,
    wet: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }),
    cloth: K.M.cloth(team, { side: THREE.DoubleSide }), bone: K.M.bone(), horn: K.M.bone({ color: 0x2e2926, rough: 0.4 }),
    bark: K.M.bark({ rep: [1, 6] }), leaf: K.M.leaf(), leather: K.M.hide({ color: 0x5a3f2a }),
  };
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(bones);
  for (const key in G) {
    const g = G[key], geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(g.c, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(g.si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(g.sw, 4));
    geo.setIndex(g.ix);
    const m = new THREE.SkinnedMesh(geo, MATS[key]); m.name = key;
    m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    root.add(m); m.updateMatrixWorld(true); m.bind(skel);
  }
  // halos round the eyes and the seed, seen at night
  const halos = [];
  for (const e of EYE) halos.push(K.halo(0xc8ff8a, 0.07, B.head, e.clone().sub(B.head.userData.w).toArray()));
  halos.push(K.halo(0x9dffb0, 0.1, B.neck, seedP.clone().add(new V3(0, -.018, 0)).sub(B.neck.userData.w).toArray()));

  // ---------------------------------------------------------------- legs: lengths and bind angles for the IK
  const yz = (p) => [p[1], p[2]], dist = (a, b) => Math.hypot(a[1] - b[1], a[2] - b[2]), segPitch = (a, b) => Math.atan2(-(b[2] - a[2]), -(b[1] - a[1]));
  const LEG = {};
  for (const [S, sd] of SIDES) {
    const f = FORE(sd), h = HIND(sd);
    LEG['F' + S] = { fore: true, b: ['hum', 'fore', 'metaF', 'pawF'].map((n) => B[n + S]), scap: B['scap' + S], l1: dist(f.hum, f.fore), l2: dist(f.fore, f.meta), lm: dist(f.meta, f.paw), a1: segPitch(f.hum, f.fore), a2: segPitch(f.fore, f.meta), am: segPitch(f.meta, f.paw), P0: yz(f.paw) };
    LEG['H' + S] = { fore: false, b: ['fem', 'tib', 'metaH', 'pawH'].map((n) => B[n + S]), l1: dist(h.fem, h.tib), l2: dist(h.tib, h.meta), lm: dist(h.meta, h.paw), a1: segPitch(h.fem, h.tib), a2: segPitch(h.tib, h.meta), am: segPitch(h.meta, h.paw), P0: yz(h.paw) };
  }
  const _v = new V3(), _inv = new THREE.Matrix4();
  const jointYZ = (b) => { _v.setFromMatrixPosition(b.matrixWorld).applyMatrix4(_inv); return [_v.y, _v.z]; };
  function ik2(A, T, l1, l2, bend) {
    const dy = T[0] - A[0], dz = T[1] - A[1], d = clamp(Math.hypot(dy, dz), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4), base = Math.atan2(dz, dy);
    const al = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), a1 = base + bend * al;
    const J = [A[0] + l1 * Math.cos(a1), A[1] + l1 * Math.sin(a1)], Tp = [A[0] + d * Math.cos(base), A[1] + d * Math.sin(base)];
    return [wrap(a1 - PI), wrap(Math.atan2(Tp[1] - J[1], Tp[0] - J[0]) - PI)];
  }
  // pose one leg: T = { y, z (the fetlock, root space), m (pastern pitch), pw (paw pitch) }, parentW the pitch of the bone above
  function solve(L, T, parentW) {
    const A = jointYZ(L.b[0]), tgt = [T.y + L.lm * Math.cos(T.m), T.z + L.lm * Math.sin(T.m)];
    const [p1, p2] = ik2(A, tgt, L.l1, L.l2, L.fore ? 1 : -1), r1 = p1 - L.a1, r2 = p2 - L.a2, rm = T.m - L.am;
    L.b[0].rotation.x = wrap(r1 - parentW); L.b[1].rotation.x = wrap(r2 - r1); L.b[2].rotation.x = wrap(rm - r2); L.b[3].rotation.x = wrap(T.pw - rm);
  }

  // ---------------------------------------------------------------- the gallop: hind pair lands, then the fore pair,
  // then a long flight with the legs gathered under. [touchdown phase, centre of the stance (z), duty]
  const ST = meta.stride, GAIT = { HL: [0, -.31, .26], HR: [.07, -.31, .26], FL: [.42, .24, .22], FR: [.49, .24, .22] }, Lp = 0.055;
  function gallopFoot(id, ph) {
    const L = LEG[id], fore = L.fore, [p0, zc, D] = GAIT[id], q = K.fract(ph - p0), Ds = D * ST, zA = zc + Ds / 2, zB = zc - Ds / 2, Py = L.P0[0];
    const heel = (pw) => [Lp * Math.sin(pw), -Lp * (1 - Math.cos(pw))], lean = (z) => (zc - z) / 0.45;
    const pwE = 0.75, mE = L.am + 0.8 * lean(zB) + 0.4 * pwE, mS = L.am + 0.8 * lean(zA);
    if (q < D) { const u = q / D, z = zA - u * Ds, pw = pwE * smooth((u - 0.6) / 0.4), [hy, hz] = heel(pw); return { y: Py + hy, z: z + hz, m: L.am + 0.8 * lean(z) + 0.4 * pw, pw, u: 0 }; }
    const u = (q - D) / (1 - D), [hyE, hzE] = heel(pwE), vz = -ST * (1 - D), span = zA - zB;
    return {
      z: keys(u, [[0, zB + hzE], [fore ? 0.35 : 0.4, zB + span * 0.3], [0.82, zA + 0.035], [1, zA]], vz * 0.5, vz),
      y: keys(u, [[0, Py + hyE], [fore ? 0.32 : 0.38, Py + (fore ? 0.17 : 0.13)], [0.68, Py + (fore ? 0.12 : 0.09)], [1, Py]], 0.3, -0.25),
      m: keys(u, fore ? [[0, mE], [0.32, 1.8], [0.66, 0.35], [0.86, -0.45], [1, mS]] : [[0, mE], [0.3, 0.95], [0.62, 0.05], [0.86, -0.35], [1, mS]]),
      pw: keys(u, [[0, pwE], [0.3, fore ? 1.35 : 1.0], [0.72, 0.1], [1, 0]]), u,
    };
  }

  // ---------------------------------------------------------------- update
  function update(t, st = {}) {
    const anim = st.anim || 'idle', night = clamp(st.night || 0);
    for (const b of bones) { b.position.copy(b.userData.p0); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); }
    const P = { dy: 0, dz: 0, pitch: 0, flex: 0, neck: 0, neckYaw: 0, headW: 0, headYaw: 0, headRoll: 0, jaw: 0.03, ear: [0, 0], earYaw: [0, 0], tail: [0, 0, 0, 0], tailYaw: [0, 0, 0, 0], breath: 0, scap: { FL: 0, FR: 0 } };
    const feet = {};
    for (const id in LEG) feet[id] = { y: LEG[id].P0[0], z: LEG[id].P0[1], m: LEG[id].am, pw: 0 };
    let rib = (i, sd) => [0, 0];
    if (anim === 'walk') {
      const ph = (st.dist || 0) / ST, φ = K.fract(ph), w = TAU * φ;
      P.dy = -0.025 + 0.022 * Math.cos(2 * TAU * (φ - 0.37)) + 0.014 * Math.cos(TAU * (φ - 0.86));
      P.pitch = -0.085 * Math.cos(TAU * (φ - 0.17));
      P.flex = 0.17 * Math.cos(TAU * (φ - 0.9));
      P.neck = 0.3 + 0.07 * Math.sin(w - 1.2); P.headW = -0.12 - 0.05 * Math.sin(w - 0.5);
      P.jaw = 0.16 + 0.06 * Math.sin(w * 2);
      P.ear = [-0.55, -0.55]; P.earYaw = [0.15, -0.15];
      for (let i = 0; i < 4; i++) { P.tail[i] = (i ? -0.02 : 0.2) + 0.09 * Math.sin(w - 1.1 - i * 0.9); P.tailYaw[i] = 0.05 * Math.sin(w * 0.5 + t * 2 - i); }
      for (const id in LEG) { feet[id] = gallopFoot(id, ph); }
      for (const id of ['FL', 'FR']) P.scap[id] = 0.35 * clamp((GAIT[id][1] - feet[id].z) / 0.25, -1, 1);
      rib = (i, sd) => [(i ? 0.0 : -0.12) + 0.16 * Math.sin(t * 13 + ph * 6 - i * 1.5 + sd) * (0.25 + i * 0.2), 0.1 * Math.sin(t * 9 - i * 1.3 + sd * 2) * i * 0.4 - (i ? 0 : 0.1 * sd)];
    } else if (anim === 'attack') {
      const a = K.fract(t / 0.8);
      const c = smooth(a / 0.32) * (1 - smooth((a - 0.34) / 0.1));                   // crouch, gathering
      const L = smooth((a - 0.32) / 0.2) * (1 - smooth((a - 0.68) / 0.3));            // the spring forward and back
      const J = smooth((a - 0.3) / 0.18) * (1 - smooth((a - 0.52) / 0.05));           // jaws gape, then snap
      const shake = bump(a, 0.55, 0.8);
      P.dz = 0.2 * L - 0.04 * c; P.dy = -0.075 * c + 0.035 * L - 0.02 * shake;
      P.pitch = 0.08 * c - 0.2 * L * (1 - shake) + 0.08 * shake; P.flex = 0.12 * c - 0.14 * L;
      P.neck = 0.4 * c + 0.3 * L; P.headW = -0.1 * c - 0.35 * J + 0.3 * shake;
      P.headRoll = 0.18 * Math.sin(a * 60) * shake; P.headYaw = 0.12 * Math.sin(a * 40) * shake;
      P.jaw = 0.03 + 0.75 * J; P.ear = [-0.6 * (c + L) - 0.1, -0.6 * (c + L) - 0.1];
      for (let i = 0; i < 4; i++) P.tail[i] = (i ? 0.05 : -0.5 + 0.7 * L - 0.2 * c) + 0.12 * Math.sin(t * 8 - i);
      const lift = bump(a, 0.33, 0.72), step = bump(a, 0.74, 0.97), fwd = 0.24 * (smooth((a - 0.33) / 0.22) * (1 - smooth((a - 0.74) / 0.23)));
      for (const id of ['FL', 'FR']) { const f = feet[id]; f.z += fwd; f.y += 0.2 * lift + 0.04 * step; f.m += 1.2 * lift; f.pw = 0.9 * lift; }
      for (const id of ['HL', 'HR']) { const f = feet[id], k = smooth(P.dz / 0.2); f.m += 0.55 * k; f.pw = 0.45 * k; f.y += Lp * Math.sin(f.pw); f.z -= Lp * (1 - Math.cos(f.pw)); }
      rib = (i, sd) => [(i ? 0.05 : -0.25) + 0.15 * L + 0.12 * Math.sin(t * 9 - i * 1.3 + sd) * (0.3 + 0.3 * i), -0.25 * sd * (i ? 0.2 : 1)];
    } else {
      const br = Math.sin(TAU * t / 2.6);
      P.breath = br; P.dz = 0.012 * Math.sin(t * 0.9); P.dy = -0.004 + 0.003 * br; P.pitch = 0.012 * Math.sin(t * 0.9 + 1);
      const look = 0.42 * Math.sin(t * 0.37) + 0.18 * Math.sin(t * 0.83 + 1);
      P.neckYaw = look * 0.4; P.headYaw = look * 0.6; P.headW = 0.06 * Math.sin(t * 0.5 + 2) - 0.02; P.neck = 0.03 * Math.sin(t * 0.31);
      P.headRoll = 0.06 * Math.sin(t * 0.43 + 0.5);
      P.jaw = 0.03 + 0.12 * smooth((Math.sin(t * 0.7) - 0.3) / 0.5);
      for (let e = 0; e < 2; e++) {
        const k = t / 2.3 + e * 0.37, i = Math.floor(k), f = k - i, flick = hash01(i, e) < 0.55 ? bump(f, 0.3, 0.42) : 0;
        P.ear[e] = 0.08 * Math.sin(t * 0.6 + e) - 0.45 * flick; P.earYaw[e] = (e ? -1 : 1) * (0.1 + 0.25 * flick);
      }
      for (let i = 0; i < 4; i++) { P.tail[i] = i ? 0.22 : -1.02; P.tailYaw[i] = 0.14 * Math.sin(t * 1.3 - i * 0.6); }
      rib = (i, sd) => [(i ? -0.08 : -0.3) + 0.04 * Math.sin(t * 1.7 - i + sd), -sd * (i ? 0.08 : 0.35) + 0.03 * Math.sin(t * 1.1 - i)];
    }

    // apply: spine, neck, head
    const pelvisW = P.pitch - 0.6 * P.flex, chestW = P.pitch + 0.6 * P.flex;
    B.pelvis.position.y += P.dy; B.pelvis.position.z += P.dz;
    B.pelvis.rotation.x = pelvisW; B.spine.rotation.x = 0.6 * P.flex; B.chest.rotation.x = 0.6 * P.flex;
    B.ribs.scale.set(1 + 0.03 * P.breath, 1 + 0.025 * P.breath, 1);
    B.neck.rotation.set(P.neck, P.neckYaw, 0);
    B.head.rotation.set(P.headW - (chestW + P.neck), P.headYaw, P.headRoll);
    B.jaw.rotation.x = P.jaw;
    B.earL.rotation.set(P.ear[0], P.earYaw[0], 0); B.earR.rotation.set(P.ear[1], P.earYaw[1], 0);
    for (let i = 0; i < 4; i++) B['tail' + i].rotation.set(P.tail[i], P.tailYaw[i], 0);
    for (const r of RIB) r.chain.forEach((b, i) => { const [x, y] = rib(i, r.sd); b.rotation.set(x, y, 0); });
    B.scapL.rotation.x = P.scap.FL; B.scapR.rotation.x = P.scap.FR;
    root.updateMatrixWorld(true);
    _inv.copy(root.matrixWorld).invert();
    for (const id in LEG) solve(LEG[id], feet[id], LEG[id].fore ? chestW + P.scap[id] : pelvisW);
    glowMat.userData.set(night);
    paintMat.emissiveIntensity = 0.04 + 0.3 * night;
    for (const h of halos) { h.visible = night > 0.05; h.material.opacity = 0.9 * night; }
  }
  const hash01 = (i, j) => K.hash(i, j + 11);
  update(0, { anim: 'idle' });
  return { root, update };
}
