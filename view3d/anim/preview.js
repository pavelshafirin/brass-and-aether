// The motion preview shared by preview_winged.html and preview_crawler.html: a mannequin with volume (lofted bodies,
// limbs, wing surfaces and membranes skinned to the rig's bones with three.js skinning) over a ground grid that
// scrolls at the travelling speed, seen from the side, front, top, three-quarter and the game camera, with an
// optional bone overlay drawn from the rig's own forward kinematics (so the overlay also checks the skinning).
//
// Everything renders on demand for any time t (window.PREV), like view3d_demo/scene.html, so dev/anim_winged.js can
// take frames out of order:
//   PREV.sheet(t, { w, h })                  the five views and a caption on one picture (JPEG data URL)
//   PREV.strip({ view, n, cols, t0, span })  n moments of the clip side by side
//   PREV.one(t, view, { w, h })              one view
//   PREV.set({ preset, clip, seq, bones })   switch what is shown;  PREV.info: lengths, clips, sequences
import * as THREE from 'three';
import * as K from '../../view3d_demo/kit.js';
import { makeStage } from '../../view3d_demo/stage.js';

const V = THREE.Vector3;
export { THREE, K };

// ---------------------------------------------------------------------------------------------------------------- skinning
// Parts are built in the rest pose (model space) and given bone weights; build() merges them into one SkinnedMesh.
export class Skin {
  constructor(skel) { this.skel = skel; this.ix = Object.fromEntries(skel.bones.map((b, i) => [b.name, i])); this.parts = []; }
  // geo: a BufferGeometry in rest model space; col: a colour or fn(pos, i) -> colour; wf: fn(pos, i) -> [[bone, w], ...]
  add(geo, col, wf, o = {}) {
    if (geo.index) geo = geo.toNonIndexed();
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const P = geo.attributes.position, n = P.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), cc = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const p = [P.getX(i), P.getY(i), P.getZ(i)];
      let w = (typeof wf === 'string' ? [[wf, 1]] : wf(p, i)).filter((x) => x[1] > 1e-4 && this.ix[x[0]] !== undefined);
      w.sort((a, b) => b[1] - a[1]); w = w.slice(0, 4);
      const s = w.reduce((a, x) => a + x[1], 0) || 1;
      w.forEach((x, j) => { si[i * 4 + j] = this.ix[x[0]]; sw[i * 4 + j] = x[1] / s; });
      if (!w.length) { si[i * 4] = 0; sw[i * 4] = 1; }
      c.set(typeof col === 'function' ? col(p, i) : col);
      if (o.shade) c.multiplyScalar(o.shade(p, i));
      cc[i * 3] = c.r; cc[i * 3 + 1] = c.g; cc[i * 3 + 2] = c.b;
    }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    this.parts.push({ geo, glow: !!o.glow, ghost: !!o.ghost });
    return this;
  }
  build() {
    const bones = this.skel.bones.map((b) => { const o = new THREE.Bone(); o.name = b.name; return o; });
    const by = Object.fromEntries(bones.map((o) => [o.name, o]));
    const roots = [];
    this.skel.bones.forEach((b, i) => {
      const ph = b.parent ? this.skel.bones[this.ix[b.parent]].head : [0, 0, 0];
      bones[i].position.set(b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]);
      bones[i].userData.rest = bones[i].position.clone();
      if (b.parent) by[b.parent].add(bones[i]); else roots.push(bones[i]);
    });
    const group = new THREE.Group();
    const kinds = [['solid', (p) => !p.glow && !p.ghost], ['glow', (p) => p.glow], ['ghost', (p) => p.ghost]];
    const meshes = [];
    for (const [kind, f] of kinds) {
      const gs = this.parts.filter(f).map((p) => p.geo);
      if (!gs.length) continue;
      const geo = K.BGU.mergeGeometries(gs);
      const mat = kind === 'solid' ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05, side: THREE.DoubleSide })
        : kind === 'glow' ? new THREE.MeshStandardMaterial({ vertexColors: true, color: 0x111111, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.5 })
          : new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
      if (kind === 'glow') mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;'); };
      const m = new THREE.SkinnedMesh(geo, mat);
      m.castShadow = kind !== 'ghost'; m.receiveShadow = kind === 'solid'; m.frustumCulled = false;
      meshes.push(m);
    }
    const holder = meshes[0];
    for (const r of roots) holder.add(r);
    group.add(...meshes);
    group.updateMatrixWorld(true);
    // (the inverse bind matrices are taken from the bones' world matrices now, in the rest pose)
    const skeleton = new THREE.Skeleton(bones);
    for (const m of meshes) m.bind(skeleton, new THREE.Matrix4());
    this.bones = bones;
    let tris = 0; for (const m of meshes) tris += m.geometry.attributes.position.count / 3;
    return { group, bones, skeleton, meshes, tris };
  }
}
// rest geometry helpers
export const W = {
  rigid: (b) => () => [[b, 1]],
  // weights along a chain of bones by the nearest point on their segments, blended over `blend` tiles at each joint
  chain(skel, names, blend = 0.06) {
    const by = Object.fromEntries(skel.bones.map((b) => [b.name, b])), seg = names.map((n) => [by[n].head, by[n].tail]);
    return (p) => {
      let best = 0, bd = 1e9, bt = 0;
      seg.forEach(([a, b], i) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1))), d = len(sub(p, add(a, mul(ab, t)))); if (d < bd - 1e-9) { bd = d; best = i; bt = t; } });
      const L = len(sub(seg[best][1], seg[best][0])) || 1, dEnd = (1 - bt) * L, dStart = bt * L;
      if (best < names.length - 1 && dEnd < blend) { const k = 0.5 - 0.5 * dEnd / blend; return [[names[best], 1 - k], [names[best + 1], k]]; }
      if (best > 0 && dStart < blend) { const k = 0.5 - 0.5 * dStart / blend; return [[names[best], 1 - k], [names[best - 1], k]]; }
      return [[names[best], 1]];
    };
  },
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
export const vec = { sub, add, mul, dot, len, lerp: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], norm: (a) => mul(a, 1 / (len(a) || 1)) };

// A surface from a grid of rest points (rows x cols, each [x,y,z]), double-sided by the material. Returns geometry.
export function sheet(rows) {
  const R = rows.length, C = rows[0].length, pos = [], idx = [];
  for (const r of rows) for (const p of r) pos.push(...p);
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < C - 1; j++) { const a = i * C + j, b = a + 1, c = a + C, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
// an ellipsoid at c with half sizes r = [rx, ry, rz]
export function ellipsoid(c, r, w = 14, h = 10) { const g = new THREE.SphereGeometry(1, w, h); g.scale(r[0], r[1], r[2]); g.translate(c[0], c[1], c[2]); return g; }
// a tapered round limb from a to b
export function limb(a, b, r0, r1, seg = 8) {
  const d = sub(b, a), L = len(d), g = new THREE.CylinderGeometry(r1, r0, L, seg, 3, false);
  g.translate(0, L / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(...d).normalize());
  g.applyQuaternion(q); g.translate(a[0], a[1], a[2]);
  return g;
}
// a cone from a pointing to b (claws, beaks, stings, horns)
export function spike(a, b, r, seg = 7) {
  const d = sub(b, a), L = len(d), g = new THREE.ConeGeometry(r, L, seg);
  g.translate(0, L / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), new V(...d).normalize())); g.translate(a[0], a[1], a[2]);
  return g;
}
// a loft through rings { p, rx, ry } along a path (kit.loft), as geometry
export const loft = (rings, o) => K.loft(rings, o);

// ---------------------------------------------------------------------------------------------------------------- the page
// lib: the rig module (skeleton, pose, PRESETS, CLIPS, clipDur, fk); mannequin(preset, skel) -> Skin;
// travel(preset, clip, phase) -> speed factor of the ground under it (1 = the preset's speed); seqs: named sequences
export async function run(lib, mannequin, opt = {}) {
  const q = new URLSearchParams(location.search);
  window.ERR = null;
  window.addEventListener('error', (e) => { window.ERR = String(e.message) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno; });
  const W0 = +q.get('w') || 1280, H0 = +q.get('h') || 720;
  const stage = makeStage(document.getElementById('c'), { w: W0, h: H0, shadowBox: 9, fogNear: 60, fogFar: 260, ao: 0 });
  stage.renderer.autoClear = false;
  // ground: a grid of one-tile squares (a heavier line every five) on pale earth
  const gc = document.createElement('canvas'); gc.width = gc.height = 512;
  { const x = gc.getContext('2d'); x.fillStyle = '#8f8a74'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i <= 5; i++) { x.fillStyle = i % 5 ? 'rgba(40,36,28,.35)' : 'rgba(30,26,20,.7)'; const w = i % 5 ? 2 : 4, y = i * 512 / 5; x.fillRect(0, y - w / 2, 512, w); x.fillRect(y - w / 2, 0, w, 512); }
    x.fillStyle = 'rgba(120,40,30,.6)'; x.fillRect(250, 0, 12, 40); }
  const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace; gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(40, 40); gt.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; stage.scene.add(ground);
  // a figure for scale: a Rifleman is 0.70 tiles tall
  const dummy = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.44, 4, 8), new THREE.MeshStandardMaterial({ color: 0x3b5ba8, roughness: 0.7 }));
  dummy.position.set(-1.6, 0.35, 0.6); dummy.castShadow = true; stage.scene.add(dummy);

  const state = { preset: q.get('preset') || opt.preset, clip: q.get('clip') || opt.clip || 'idle', seq: q.get('seq') || '', bones: q.get('bones') === '1', seed: +q.get('seed') || 0, model: null };
  const overlay = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe040, depthTest: false, transparent: true }));
  overlay.renderOrder = 10; overlay.frustumCulled = false; stage.scene.add(overlay);
  const joints = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xff5030, size: 5, sizeAttenuation: false, depthTest: false }));
  joints.renderOrder = 11; joints.frustumCulled = false; stage.scene.add(joints);

  function load() {
    if (state.model) { stage.scene.remove(state.model.group); }
    const p = lib.PRESETS[state.preset];
    const skel = lib.skeleton(p);
    const m = mannequin(p, skel).build();
    m.skel = skel; m.p = p;
    stage.scene.add(m.group);
    state.model = m;
  }
  load();

  // what the creature is doing at time t: a single clip (looped or held at its end) or a sequence
  function at(t) {
    const p = state.model.p, seqs = opt.seqs ? opt.seqs(p) : {};
    if (state.seq && seqs[state.seq]) {
      const S = seqs[state.seq]; let t0 = 0; const tot = S.reduce((a, s) => a + s.dur, 0); t = ((t % tot) + tot) % tot;
      for (let i = 0; i < S.length; i++) {
        const s = S[i];
        if (t < t0 + s.dur || i === S.length - 1) {
          const k = Math.min(1, (t - t0) / s.dur), D = lib.clipDur(s.clip, p);
          const ph = s.phase ? s.phase(k, t - t0) : (lib.CLIPS[p.rig][s.clip].loop ? ((t - t0) / D) % 1 : k);
          const o = Object.assign({ seed: state.seed }, s.o ? s.o(k) : {});
          let pose = lib.pose(s.clip, ph, p, o);
          // blend in from the previous segment's end over its first `blend` seconds (as the engine would cross-fade)
          if (i > 0 && s.blend && t - t0 < s.blend) {
            const pr = S[i - 1], Dp = lib.clipDur(pr.clip, p), php = pr.phase ? pr.phase(1, pr.dur) : (lib.CLIPS[p.rig][pr.clip].loop ? (pr.dur / Dp) % 1 : 1);
            pose = blendPose(lib.pose(pr.clip, php, p, Object.assign({ seed: state.seed }, pr.o ? pr.o(1) : {})), pose, (t - t0) / s.blend, lib);
          }
          return { pose, clip: s.clip, ph, travel: s.travel ? s.travel(k) : 1, label: state.seq + ': ' + s.clip, o };
        }
        t0 += s.dur;
      }
    }
    const c = lib.CLIPS[p.rig][state.clip], D = lib.clipDur(state.clip, p), ph = c.loop ? ((t / D) % 1 + 1) % 1 : Math.min(1, Math.max(0, t / D));
    const o = Object.assign({ seed: state.seed }, opt.clipO ? opt.clipO(p, state.clip) : {});
    return { pose: lib.pose(state.clip, ph, p, o), clip: state.clip, ph, travel: opt.travel ? opt.travel(p, state.clip, ph) : 0, label: state.clip, o };
  }
  // distance travelled by time t (integrated numerically, so speed changes inside one-shot clips are honoured)
  function distance(t) {
    const p = state.model.p, n = Math.max(2, Math.ceil(Math.abs(t) * 30)); let d = 0;
    for (let i = 0; i < n; i++) d += at((i + 0.5) / n * t).travel * (p.speed || 1) * (t / n);
    return d;
  }
  function apply(t) {
    const m = state.model, a = at(t);
    for (const b of m.bones) {
      const l = a.pose[b.name], r = b.userData.rest;
      if (l) { b.position.set(r.x + l.t[0], r.y + l.t[1], r.z + l.t[2]); b.quaternion.set(l.q[0], l.q[1], l.q[2], l.q[3]); }
      else { b.position.copy(r); b.quaternion.identity(); }
    }
    m.group.updateMatrixWorld(true);
    const W = lib.fk(m.skel, a.pose);
    if (state.bones) {
      const pos = [], jp = [];
      for (const b of m.skel.bones) { const w = W[b.name]; pos.push(...w.p, ...w.tail); jp.push(...w.p); }
      overlay.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); joints.geometry.setAttribute('position', new THREE.Float32BufferAttribute(jp, 3));
    }
    overlay.visible = joints.visible = state.bones;
    const d = distance(t);
    ground.position.z = -(d % 5);
    dummy.position.z = 0.6 - (d % 40) + (d % 40 > 20 ? 40 : 0); dummy.position.x = -1.6 * Math.max(1, (state.model.p.radius || 0.5) * 1.6);
    const fn = (typeof opt.focus === 'function' ? opt.focus(state.model.p) : opt.focus) || (W.body ? 'body' : 'root'), c = W[fn] ? W[fn].p : [0, 0.5, 0];
    return { a, focus: c, d };
  }
  const VIEWS = {
    side: { az: 90, el: 4, label: 'side' }, front: { az: 0, el: 6, label: 'front' }, top: { az: 0, el: 89.5, label: 'top' },
    q34: { az: 38, el: 22, label: 'three-quarter' }, game: { az: 160, el: 55, label: 'game camera (55°, far)', game: true },
    back: { az: 180, el: 12, label: 'back' }, under: { az: 20, el: -30, label: 'from below' },
  };
  function camFor(view, focus, size) {
    const v = VIEWS[view] || VIEWS.side;
    if (v.game) return { target: [focus[0], focus[1] * 0.5, focus[2]], az: v.az, el: 55, dist: opt.gameDist ? opt.gameDist(state.model.p) : 24, fov: 30, shadowAt: [focus[0], 0, focus[2]] };
    return { target: focus, az: v.az, el: v.el, dist: size, fov: 30, shadowAt: [focus[0], 0, focus[2]] };
  }
  const out = document.createElement('canvas'), ctx = out.getContext('2d');
  // draw a list of cells [{ view, t, label }] into a grid; returns a JPEG data URL
  function grid(cells, cols, cw, ch, caption) {
    const rows = Math.ceil(cells.length / cols), Wt = cw * cols, Ht = ch * rows + (caption ? 26 : 0);
    if (stage.W !== Wt || stage.H !== Ht) stage.setSize(Wt, Ht);
    out.width = Wt; out.height = Ht;
    const r = stage.renderer;
    r.setScissorTest(true);
    r.setClearColor(0x101114, 1); r.setScissor(0, 0, Wt, Ht); r.setViewport(0, 0, Wt, Ht); r.clear();
    const labels = [];
    cells.forEach((c, i) => {
      const { a, focus } = apply(c.t);
      const size = opt.viewDist ? opt.viewDist(state.model.p, c.view) : 6;
      const cam = camFor(c.view, focus, size);
      stage.look(cam);
      stage.camera.aspect = cw / ch; stage.camera.updateProjectionMatrix();
      const x = (i % cols) * cw, y = Ht - (Math.floor(i / cols) + 1) * ch - (caption ? 26 : 0);
      r.setViewport(x, y, cw, ch); r.setScissor(x, y, cw, ch);
      stage.dome.position.copy(stage.camera.position);
      r.render(stage.scene, stage.camera);
      labels.push([(i % cols) * cw, Math.floor(i / cols) * ch, c.label || ((VIEWS[c.view] || {}).label + '  ' + a.label + ' ' + a.ph.toFixed(2))]);
    });
    r.setScissorTest(false);
    ctx.drawImage(r.domElement, 0, 0);
    ctx.font = '600 13px sans-serif'; ctx.textBaseline = 'top';
    for (const [x, y, s] of labels) { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x + 4, y + 4, ctx.measureText(s).width + 10, 19); ctx.fillStyle = '#f3e6c4'; ctx.fillText(s, x + 9, y + 7); }
    if (caption) { ctx.fillStyle = '#16171b'; ctx.fillRect(0, Ht - 26, Wt, 26); ctx.fillStyle = '#e8dcc0'; ctx.font = '13px sans-serif'; ctx.fillText(caption, 8, Ht - 20); }
    return out.toDataURL('image/jpeg', 0.9);
  }
  const SHEET = ['side', 'front', 'top', 'q34', 'game', 'back'];
  window.PREV = {
    get info() { const p = state.model.p; return { preset: state.preset, rig: p.rig, clips: lib.clips ? lib.clips(p) : Object.keys(lib.CLIPS[p.rig]), seqs: Object.keys(opt.seqs ? opt.seqs(p) : {}), presets: Object.keys(lib.PRESETS).filter((k) => !opt.only || opt.only(lib.PRESETS[k])), tris: state.model.tris, bones: state.model.skel.bones.length, dur: Object.fromEntries(Object.keys(lib.CLIPS[p.rig]).map((c) => [c, lib.clipDur(c, p)])), cycle: Object.fromEntries(Object.keys(lib.CLIPS[p.rig]).map((c) => [c, lib.cycleOf ? lib.cycleOf(c, p) : lib.clipDur(c, p)])), seqDur: Object.fromEntries(Object.entries(opt.seqs ? opt.seqs(p) : {}).map(([k, s]) => [k, s.reduce((a, x) => a + x.dur, 0)])) }; },
    set(o) { if (o.preset && o.preset !== state.preset) { state.preset = o.preset; load(); } if (o.clip !== undefined) state.clip = o.clip; if (o.seq !== undefined) state.seq = o.seq; if (o.bones !== undefined) state.bones = !!o.bones; if (o.seed !== undefined) state.seed = o.seed; return this.info; },
    sheet(t, o = {}) { const a = at(t); return grid(SHEET.map((v) => ({ view: v, t })), 3, (o.w || 1280) / 3 | 0, (o.h || 720) / 2 | 0, state.preset + '  ' + a.label + '  t ' + t.toFixed(2) + ' s  phase ' + a.ph.toFixed(3) + (o.note ? '  ' + o.note : '')); },
    // n moments spread over `span` seconds from t0 (default: one cycle of the clip), from one view
    strip(o = {}) {
      const p = state.model.p, n = o.n || 10, D = state.seq ? this.info.seqDur[state.seq] : lib.clipDur(state.clip, p), span = o.span || D, t0 = o.t0 || 0, loop = state.seq || lib.CLIPS[p.rig][state.clip].loop;
      const cells = []; for (let i = 0; i < n; i++) { const t = t0 + (loop ? i / n : i / (n - 1)) * span; cells.push({ view: o.view || 'side', t, label: (o.view || 'side') + '  t ' + t.toFixed(2) + '  ' + at(t).label + ' ' + at(t).ph.toFixed(2) }); }
      return grid(cells, o.cols || Math.min(n, 5), o.cw || 320, o.ch || 240, state.preset + ' ' + (state.seq || state.clip) + '  ' + (o.view || 'side') + ', ' + n + ' frames over ' + span.toFixed(2) + ' s');
    },
    one(t, view = 'q34', o = {}) { return grid([{ view, t }], 1, o.w || 960, o.h || 720); },
    views: Object.keys(VIEWS),
  };
  window.READY = true;
  if (!q.get('still')) {
    const t0 = performance.now(), sp = +q.get('speed') || 1;
    const loop = () => { if (!window.PAUSE) { const t = (performance.now() - t0) / 1000 * sp; grid([{ view: q.get('view') || 'q34', t }], 1, W0, H0); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
}
// a cross-fade between two poses (per bone: rotations slerped, offsets mixed)
export function blendPose(a, b, k, lib) {
  k = Math.max(0, Math.min(1, k)); k = k * k * (3 - 2 * k);
  const o = {}, I = { q: [0, 0, 0, 1], t: [0, 0, 0] };
  for (const n of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[n] || I, y = b[n] || I; o[n] = { q: lib.qslerp(x.q, y.q, k), t: x.t.map((v, i) => v + (y.t[i] - v) * k) }; }
  return o;
}
