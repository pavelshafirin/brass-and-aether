// The arms against human joint limits, frame by frame, from the rig alone (no browser):
//   node dev/joints3d.mjs [--unit archer] [--clips idle,idle:1,idle:2,drawIn,attack,ready,jog,walk] [--fps 60] [--all 1]
// For each arm: elbow flexion (0 straight .. 150) and its sideways bend (a hinge has none), the forearm's whole twist
// from the elbow to the hand (pronation and supination, 90 each way; the rest pose, thumb forward, is 0) and how much of
// it sits in the wrist alone, the wrist's bend (flexion 75, extension 70) and side bend (to the thumb 20, to the little
// finger 35), the upper arm's own turn against the chest (80 each way) and the fastest turn of the hand in one frame.
const ROOT = process.env.WT || new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const H = await import(ROOT + '/view3d/anim/humanoid.js');
const o = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i]; }
const unit = o.unit || 'archer', P = H.preset(unit), S = H._internal.skelFor(P), { Q, V } = H._internal, D = Math.PI / 180, DOWN = [0, -1, 0];
const ang = (q) => { const a = 2 * Math.atan2(Math.hypot(q[0], q[1], q[2]), Math.abs(q[3])); return a / D; };
const twistDeg = (q) => { let t = Q.twist(q, DOWN); if (t[3] < 0) t = t.map((x) => -x); return 2 * Math.atan2(-t[1], t[3]) / D; };   // about the bone's own line (down), signed
const wrap = (a) => ((a + 540) % 360) - 180;
const LIM = { elbow: [0, 150], side: [-4, 4], twist: [-90, 90], wristTw: [-45, 45], flex: [-70, 75], dev: [-35, 20], humer: [-80, 80], handVel: [0, 25], elev: [0, 170] };
const clips = (o.clips || 'idle:0,idle:1,idle:2,drawIn,attack,ready,jog,walk').split(','), fps = +(o.fps || 60);
let total = 0; const sum = [];
for (const clip of clips) {
  const info = H.clipInfo ? H.clipInfo(clip, P) : null, dur = (info && info.dur) || { attack: P.cd, ready: 4, drawIn: H.BOW_IN.dur }[clip.split(':')[0]] || 1, n = Math.round(dur * fps);
  const over = {}; let prev = null;
  for (let k = 0; k <= n; k++) {
    const ph = Math.min(k / n, 0.99999), W = H._internal.fk(S, H.pose(clip, ph, P, { seed: 0 })), m = {};
    for (const [sd, s] of [['L', 1], ['R', -1]]) {
      const qc = W.chest.q, qu = W['uarm_' + sd].q, qf = W['farm_' + sd].q, qh = W['hand_' + sd].q;
      const fu = Q.rot(Q.conj(qu), Q.rot(qf, DOWN));   // the forearm's line in the upper arm's frame
      m['elbow_' + sd] = Math.acos(Math.max(-1, Math.min(1, -fu[1]))) / D * (fu[2] < -0.02 ? -1 : 1);
      m['side_' + sd] = Math.asin(Math.max(-1, Math.min(1, fu[0]))) / D;
      const tf = twistDeg(Q.mul(Q.conj(qu), qf)), th = twistDeg(Q.mul(Q.conj(qf), qh));
      m['twist_' + sd] = (tf + th) * s; m['wristTw_' + sd] = th * s;
      const g = Q.rot(Q.mul(Q.conj(qf), qh), DOWN);   // the hand's line in the forearm's frame: x to the palm's side, z to the thumb
      m['flex_' + sd] = Math.atan2(-g[0] * s, -g[1]) / D; m['dev_' + sd] = Math.asin(Math.max(-1, Math.min(1, g[2]))) / D;
      const rel = Q.mul(Q.conj(qc), qu); m['humer_' + sd] = twistDeg(rel) * s;
      m['elev_' + sd] = Math.acos(Math.max(-1, Math.min(1, -Q.rot(rel, DOWN)[1]))) / D;
      if (prev) m['handVel_' + sd] = ang(Q.mul(Q.conj(prev['hand_' + sd].q), qh)) * fps / 30;   // degrees a 30th of a second
    }
    prev = W;
    for (const key in m) { const L = LIM[key.split('_')[0]], v = m[key], ex = v < L[0] ? L[0] - v : v > L[1] ? v - L[1] : 0;
      const r = over[key] || (over[key] = { n: 0, worst: 0, at: 0, val: 0, from: null, to: null, lo: Infinity, hi: -Infinity });
      r.lo = Math.min(r.lo, v); r.hi = Math.max(r.hi, v);
      if (ex > 0) { r.n++; if (r.from === null) r.from = ph; r.to = ph; if (ex > r.worst) { r.worst = ex; r.at = ph; r.val = v; } } }
  }
  const badK = Object.keys(over).filter((k) => over[k].n), fr = badK.reduce((a, k) => a + over[k].n, 0); total += fr;
  sum.push(`${clip.padEnd(8)} ${String(n + 1).padStart(4)} fr: ` + (badK.length ? badK.map((k) => `${k} ${over[k].val.toFixed(0)} (limit ${LIM[k.split('_')[0]].join('..')}) in ${over[k].n} fr, phase ${over[k].from.toFixed(2)}-${over[k].to.toFixed(2)}, worst @${over[k].at.toFixed(2)}`).join('; ') : 'all within limits'));
  if (o.all) sum.push('      ranges: ' + Object.keys(over).map((k) => `${k} ${over[k].lo.toFixed(0)}..${over[k].hi.toFixed(0)}`).join('  '));
}
console.log(unit + ': joint angles over the limits, ' + total + ' joint-frames at ' + fps + ' fps'); console.log(sum.join('\n'));
