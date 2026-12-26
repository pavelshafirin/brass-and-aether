// The sources dev/basemesh.js knows: where each came from, how to orient it, which of our skeletons it goes on and
// where that skeleton's joints lie in the source's own pose (placed by hand with `node dev/basemesh.js probe <name>`
// and checked in pictures). Licences: view3d/base/SOURCES.md.
"use strict";
module.exports = (B) => {
  const { SOURCES, HUMAN_BONES, humanJoints, transferJoints, sourceJoints } = B;
  const SCR = process.env.BASEMESH_SRC || "/tmp/claude-1000/s/470347171009/scratchpad/n/anat/obj";
  const HBM = {
    what: "Blender Human Base Meshes bundle v1.4.1", licence: "CC0 1.0",
    url: "https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip",
  };
  // Blender: z up, the figure faces -y, its left at +x
  const BLENDER = [[0, 1], [2, 1], [1, -1]];
  SOURCES.human_m = {
    file: SCR + "/human_male.obj",
    record: { ...HBM, object: "Body Male - Realistic (GEO-body_male_realistic, multires level 0, with its eyes)", author: "Dan Ulrich (Blender Studio)" },
    part: (g) => (/eye/.test(g) ? "eye" : "skin"),
    axes: BLENDER, size: { height: 0.61 },
    rig: { lib: "humanoid", preset: "rifleman", bones: HUMAN_BONES },
    // the source's A-pose (arms about 18 degrees out), measured with probe and a section walk down the arm
    joints: humanJoints({
      pelvis: [0, 0.300, 0], spine: [0, 0.345, -0.005], chest: [0, 0.410, -0.008], neck: [0, 0.505, -0.008], head: [0, 0.538, -0.003], "head#tail": [0, 0.610, 0.005],
      clav_L: [0.012, 0.495, 0.008], uarm_L: [0.080, 0.468, -0.010], farm_L: [0.111, 0.385, -0.012], hand_L: [0.135, 0.314, 0.012], "hand_L#tail": [0.156, 0.252, 0.028],
      thigh_L: [0.042, 0.298, 0.002], shin_L: [0.047, 0.172, -0.010], foot_L: [0.062, 0.040, -0.030], toe_L: [0.075, 0.010, 0.020], "toe_L#tail": [0.080, 0.006, 0.040],
    }),
    fixed: (part) => (part === "eye" ? "head" : null),
    // at rest: the eyes' centres and radii (the source's eyeballs are then dropped: the model sets the kit's own, with
    // a painted iris, in the same place), and a profile down the middle of the face for the zones below
    landmarks: (M) => {
      const L = {}, P = (i) => [M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]];
      for (const [S, sg] of [["L", 1], ["R", -1]]) {
        const vs = new Set(); M.F.forEach((v, j) => { if (M.parts[M.part[Math.floor(j / 3)]] === "eye" && Math.sign(M.P[v * 3]) === sg) vs.add(v); });
        const c = [0, 1, 2].map((k) => [...vs].reduce((a, v) => a + M.P[v * 3 + k], 0) / vs.size);
        L["eye" + S] = { c: c.map((x) => +x.toFixed(5)), r: +([...vs].reduce((a, v) => a + Math.hypot(...[0, 1, 2].map((k) => M.P[v * 3 + k] - c[k])), 0) / vs.size).toFixed(5) };
      }
      // the front of the face at each height (|x| < 0.003): nose tip, the mouth's slit (the dip below the upper lip), chin
      const prof = [];
      for (let y = 0.52; y < 0.6; y += 0.001) { let z = -1; for (let i = 0; i < M.nv; i++) { const p = P(i); if (Math.abs(p[0]) < 0.003 && Math.abs(p[1] - y) < 0.0008 && M.parts[0] && p[2] > z) z = p[2]; } prof.push([+y.toFixed(3), +z.toFixed(4)]); }
      const ok = prof.filter((q) => q[1] > 0);
      const nose = ok.reduce((a, q) => (q[1] > a[1] ? q : a));
      const below = ok.filter((q) => q[0] < nose[0] - 0.006 && q[0] > nose[0] - 0.03), dips = [];
      for (let i = 1; i + 1 < below.length; i++) if (below[i][1] < below[i - 1][1] && below[i][1] <= below[i + 1][1]) dips.push(below[i]);
      const chin = ok.filter((q) => q[0] < nose[0] - 0.02).reduce((a, q) => (q[1] > a[1] ? q : a), [0, -1]);
      L.face = { noseTip: nose, mouth: dips.length ? dips[dips.length - 1] : null, dips, chin, profile: ok.filter((_, i) => i % 3 === 0) };
      return L;
    },
    drop: ["eye"],
    // garment zones (rest pose; by the dominant bone, the head by the face's landmarks): tunic = torso + upperarm +
    // forearm, trousers = hips + thigh + calf (+ ankle), boots = foot + ankle, cap = crown, a moustache = lip
    regions: (c, part, bone, L) => {
      if (part === "eye") return undefined;
      const ey = (L.eyeL.c[1] + L.eyeR.c[1]) / 2, ax = Math.abs(c[0]);
      if (bone === "head" || (bone === "neck" && c[1] > ey - 0.02)) {
        const capLine = ey + 0.021 - 0.012 * Math.min(1, Math.max(0, (0.03 - c[2]) / 0.06));
        if (c[1] > capLine) return "crown";
        if (c[1] > capLine - 0.017 && c[2] < 0.012 && !(ax > 0.036 && c[2] > -0.012 && c[1] < ey + 0.008)) return "hair";
        const m = L.face.mouth ? L.face.mouth[0] : ey - 0.04, nt = L.face.noseTip[0];
        if (c[2] > 0.02 && ax < 0.02 && c[1] > m + 0.001 - 0.006 * Math.min(1, Math.max(0, (ax - 0.009) / 0.01)) && c[1] < nt - 0.006 + 0.003 * Math.min(1, ax / 0.02)) return "lip";
        if (c[2] > 0.0 && c[1] > L.face.chin[0] - 0.012 && ax < 0.04) return "face";
        return "head";
      }
      // the neck's foot (where a stand collar sits) and the torso's top, by height (a level line, not the weights'
      // border, which zigzags)
      const neckY = 0.506;
      if (bone === "neck" || ((/^(chest|clav)/.test(bone)) && c[1] > neckY - 0.004 && ax < 0.045)) return c[1] < neckY + 0.016 - 0.008 * Math.min(1, Math.max(0, c[2] / 0.03)) ? "collar" : "neck";
      if (bone === "hand_L" || bone === "hand_R") return "hand";
      if (/^farm/.test(bone)) return "forearm";
      if (/^uarm/.test(bone)) return "upperarm";
      if (/^(chest|spine|clav)/.test(bone)) return "torso";
      if (bone === "pelvis") return "hips";
      if (/^thigh/.test(bone)) return "thigh";
      if (/^shin/.test(bone)) return c[1] > 0.075 ? "calf" : "ankle";
      return "foot";
    },
    importance: (i, p, part) => {
      const head = p[1] > 0.5 ? 1 : 0, face = p[1] > 0.505 && p[2] > -0.005 ? 1 : 0;
      // the eyes' sockets and lids (eyes at about y 0.572, x 0.012, front of the face)
      const socket = Math.hypot(Math.abs(p[0]) - 0.012, p[1] - 0.572) < 0.012 && p[2] > 0.02 ? 1 : 0;
      const hand = Math.abs(p[0]) > 0.125 && p[1] < 0.33 ? 1 : 0, foot = p[1] < 0.03 ? 1 : 0;
      return hand ? 0.25 : foot ? 0.3 : 1 + 2 * head + 10 * face + 14 * socket;
    },
    uvLods: 1, zoneLods: 2,
    lods: [2600, 640, 90],
  };
  // the whole figure as one skin, for the painted-uniform figures (view3d/models/rifleman.js and the other Concord infantry, view3d/parts/skin_figure.js): head and body together,
  // the triangles spent on the outline (the face is painted, so it gets no more than the skull's share), the model's
  // own UVs (projections per limb), so neither the source's UVs nor the zone borders constrain the simplifier
  SOURCES.human_body = Object.assign({}, SOURCES.human_m, {
    importance: (i, p, part) => {
      const head = p[1] > 0.5 ? 1 : 0, face = p[1] > 0.52 && p[2] > 0.0 ? 1 : 0;
      const hand = Math.abs(p[0]) > 0.125 && p[1] < 0.33 ? 1 : 0, foot = p[1] < 0.03 ? 1 : 0;
      return hand ? 0.5 : foot ? 0.5 : 1 + 1 * head + 1.5 * face;
    },
    uvLods: 0, zoneLods: 0,
    lods: [2200, 560, 170],
  });
  // the close-up ("hero") level, for portraits and the viewer: the head at the sculpt's full density (its own
  // triangles are made far dearer to remove than the body's), the body brought down round it
  SOURCES.human_m_hero = Object.assign({}, SOURCES.human_m, {
    importance: (i, p, part) => (p[1] > 0.5 ? 400 : SOURCES.human_m.importance(i, p, part)),
    uvLods: 1, zoneLods: 1, lods: [9000],
  });
  // the head and neck alone, for the infantry in play (view3d/parts/base_head.js): the body's zones dropped before the
  // simplifier, so all its triangles go to the face, the skull and the neck that meets the stand collar; UVs are the
  // model's own (a projection round the head), so the source's are not kept
  // (a third level, 48 triangles, is the crew figure's head: view3d/parts/concord_figures.js figCrew)
  SOURCES.human_head = Object.assign({}, SOURCES.human_m, {
    drop: ["eye", "hand", "forearm", "upperarm", "torso", "hips", "thigh", "calf", "ankle", "foot", "collar"],
    importance: (i, p, part) => {
      const face = p[1] > 0.52 && p[2] > -0.005 ? 1 : 0, socket = Math.hypot(Math.abs(p[0]) - 0.012, p[1] - 0.572) < 0.012 && p[2] > 0.02 ? 1 : 0;
      return 1 + 6 * face + 10 * socket + (part === "crown" ? -0.6 : 0);
    },
    uvLods: 0, zoneLods: 2, lods: [640, 100, 48], normalBlur: 1.0,
  });
  // the realistic female body: the same topology as the male, so the male's joints are carried over (transferJoints);
  // baked on the same rest as the male (the zones and landmarks are measured at that size); a model refits it to its
  // own preset at load (BASE.fitTo: the Archer's longer limbs, say)
  SOURCES.human_f = Object.assign({}, SOURCES.human_m, {
    file: SCR + "/human_female.obj",
    record: { ...HBM, object: "Body Female - Realistic (GEO-body_female_realistic, multires level 0, with its eyes)", author: "Dan Ulrich (Blender Studio)" },
    joints: transferJoints("human_m"),
  });
  // the female head and neck alone, as human_head is the male's: the Court's women (view3d/parts/base_head.js, with
  // its fey reshape: finer features, pointed ears)
  SOURCES.human_head_f = Object.assign({}, SOURCES.human_head, { zoneLods: 1, file: SOURCES.human_f.file, record: SOURCES.human_f.record, joints: SOURCES.human_f.joints });
  // the female figure as one skin, as human_body is the male's: the Court's women (view3d/parts/skin_figure.js,
  // figure({ build: 'f' }): the Archer, the Oracle, the Veilblade)
  SOURCES.human_body_f = Object.assign({}, SOURCES.human_body, { file: SOURCES.human_f.file, record: SOURCES.human_f.record, joints: SOURCES.human_f.joints });
  SOURCES.human_f_hero = Object.assign({}, SOURCES.human_f, { importance: SOURCES.human_m_hero.importance, uvLods: 1, zoneLods: 1, lods: [9000] });

  // ---------------------------------------------------------------- the wolf
  // Quaternius "Wolf" (Ultimate Animated Animals), from Poly Pizza, "Public Domain (CC0)" on its page. A low-poly
  // sculpt (1,962 triangles) with its own armature: our quadruped rig's joints are read off it (the glTF's joint
  // nodes at rest, listed by node name below), the shoulder blade's top and the toes' tips placed by eye.
  const QW = {
    torso: [0, 1.868, -0.128], withers: [0, 1.814, 0.846], neck1: [0, 1.859, 1.137], neck2: [0, 1.938, 1.391], head: [0, 2.111, 1.88],
    back: [0, 1.966, -0.639], tail1: [0, 1.849, -0.809], tail3: [0, 1.734, -1.239], tail5: [0, 1.316, -1.665], tail7: [0, 1.151, -2.145], tail8: [0, 1.142, -2.407],
  };
  const side = (x, q) => [q[0] * x, q[1], q[2]];
  const nose = (M) => { let b = null; for (let i = 0; i < M.nv; i++) if (!b || M.P[i * 3 + 2] > b[2]) b = [M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]]; return [0, b[1], b[2]]; };
  const toM = (q) => (M) => M.toOurs(q);
  const lerp3 = (a, b, k) => (M) => { const A = typeof a === "function" ? a(M) : M.toOurs(a), Bq = typeof b === "function" ? b(M) : M.toOurs(b); return A.map((x, i) => x + (Bq[i] - x) * k); };
  const WOLFJ = {
    body: [QW.torso, [0, 1.4, -0.128]], spineF: [QW.torso, QW.withers], chest: [QW.withers, QW.neck1], spineH: [QW.torso, QW.back], pelvis: [QW.back, QW.tail1],
    neck0: [QW.neck1, QW.neck2], neck1: [QW.neck2, QW.head], head: [QW.head, nose], jaw: [[0, 1.95, 1.95], lerp3([0, 1.95, 1.95], nose, 0.95)],
    tail0: [QW.tail1, QW.tail3], tail1: [QW.tail3, QW.tail5], tail2: [QW.tail5, QW.tail7], tail3: [QW.tail7, QW.tail8],
  };
  for (const [S, x] of [["L", 1], ["R", -1]]) Object.assign(WOLFJ, {
    ["ear" + S]: [side(x, [0.212, 2.294, 1.912]), side(x, [0.305, 2.572, 2.02])],
    ["scap" + S]: [side(x, [0.2, 1.8, 0.78]), side(x, [0.327, 1.449, 0.945])],
    ["hum" + S]: [side(x, [0.327, 1.449, 0.945]), side(x, [0.334, 1.111, 0.822])],
    ["rad" + S]: [side(x, [0.334, 1.111, 0.822]), side(x, [0.327, 0.216, 1.048])],
    ["metaF" + S]: [side(x, [0.327, 0.216, 1.048]), side(x, [0.327, 0.072, 1.168])],
    ["toeF" + S]: [side(x, [0.327, 0.072, 1.168]), side(x, [0.327, 0.04, 1.33])],
    ["fem" + S]: [side(x, [0.341, 1.743, -0.606]), side(x, [0.337, 1.318, -0.361])],
    ["tib" + S]: [side(x, [0.337, 1.318, -0.361]), side(x, [0.348, 0.815, -1.246])],
    ["metaH" + S]: [side(x, [0.348, 0.815, -1.246]), side(x, [0.341, 0.204, -1.024])],
    ["toeH" + S]: [side(x, [0.341, 0.204, -1.024]), side(x, [0.341, 0.05, -0.75])],
  });
  SOURCES.wolf = {
    file: process.env.BASEMESH_WOLF || "/tmp/claude-1000/s/470347171009/scratchpad/n/anat/dl/pp-quat-wolf/f1d12388-e39b-4157-b32a-646a1d089fc4.glb",
    record: { what: "Wolf (Quaternius, Ultimate Animated Animals)", licence: "CC0 1.0 (\"Public Domain (CC0)\" on the model's Poly Pizza page)", url: "https://poly.pizza/m/P1gU3Qkr9r", download: "https://static.poly.pizza/f1d12388-e39b-4157-b32a-646a1d089fc4.glb", author: "Quaternius" },
    part: (g, m) => (/Eye/i.test(m) ? "eye" : /Nose/i.test(m) ? "nose" : /Light/i.test(m) ? "pale" : "skin"),
    size: { length: 1.1 },
    rig: { lib: "quadruped", preset: "wolf", bones: Object.keys(WOLFJ) },
    joints: sourceJoints(WOLFJ),
    fixed: (part) => (part === "eye" || part === "nose" ? "head" : null),
    landmarks: (M) => {
      const L = {};
      for (const [S, sg] of [["L", 1], ["R", -1]]) {
        const vs = new Set(); M.F.forEach((v, j) => { if (M.parts[M.part[Math.floor(j / 3)]] === "eye" && Math.sign(M.P[v * 3]) === sg) vs.add(v); });
        if (!vs.size) continue;
        const c = [0, 1, 2].map((k) => [...vs].reduce((a, v) => a + M.P[v * 3 + k], 0) / vs.size);
        L["eye" + S] = { c: c.map((x) => +x.toFixed(5)), r: +Math.max(...[...vs].map((v) => Math.hypot(...[0, 1, 2].map((k) => M.P[v * 3 + k] - c[k])))).toFixed(5) };
      }
      return L;
    },
    drop: ["eye"],
    importance: (i, p, part) => (part === "nose" ? 4 : p[2] > 0.3 ? 3 : 1),
    uvLods: 3, lods: [1962, 900, 340],
  };

  // ---------------------------------------------------------------- the eagle
  // Quaternius "Eagle" (Animal Pack Vol. 2), from OpenGameArt ("License(s): CC0" on the page). A soaring eagle, wings
  // spread, fingered primaries: 784 quads, exported from its .blend at subdivision level 1 (3,100 quads) by
  // dev/blend_export.py (mtl bones). Blender's frame: z up, the bird faces +y, so our x is -x (its left wing at our +x).
  // Joints from its own armature (the BONE lines of the export); the wing's finger, secondary, tertial and alula bones
  // of our rig, which it has not got, are the rig's own offsets from the mapped wrist, elbow and shoulder.
  const EA = (x, y, z) => [x, y, z], Lx = (q, S) => (S === "L" ? [-q[0], q[1], q[2]] : q);
  const off = (base, bone) => (M, rig) => { const b = rig.find((r) => r.name === bone), h = typeof base === "function" ? base(M, rig) : M.toOurs(base); return h.map((x, i) => x + b.t[i] - b.h[i]); };
  const offH = (base, bone, from) => (M, rig) => { const b = rig.find((r) => r.name === bone), a = rig.find((r) => r.name === from), h = typeof base === "function" ? base(M, rig) : M.toOurs(base); return h.map((x, i) => x + b.h[i] - a.h[i]); };
  const beak = (M) => { let b = null; for (let i = 0; i < M.nv; i++) if (M.parts[0] && (!b || M.P[i * 3 + 2] > b[2])) b = [M.P[i * 3], M.P[i * 3 + 1], M.P[i * 3 + 2]]; return [0, b[1], b[2]]; };
  const EJ = {
    body: [EA(0, -0.80, -0.05), EA(0, -0.115, -0.045)], chest: [EA(0, -0.40, -0.05), EA(0, 0.26, 0.04)],
    neck1: [EA(0, 0.26, 0.042), EA(0, 0.55, 0.03)], neck2: [EA(0, 0.55, 0.03), EA(0, 0.80, 0.02)], head: [EA(0, 0.80, 0.02), beak],
    jaw: [EA(0, 0.95, -0.12), (M) => { const b = beak(M); return [0, b[1] - 0.02, b[2] - 0.01]; }],
    tailBase: [EA(0, -1.48, -0.02), EA(0, -1.75, 0.03)], tail: [EA(0, -1.75, 0.03), EA(0, -3.66, -0.07)],
  };
  for (const S of ["L", "R"]) {
    const sh = Lx(EA(0.54, -0.80, 0.20), S), el = Lx(EA(1.64, -0.80, 0.31), S), wr = Lx(EA(2.97, -0.71, 0.34), S), hd = Lx(EA(4.04, -0.71, 0.345), S);
    Object.assign(EJ, {
      ["tailF" + S]: [EA(0, -1.75, 0.03), off(EA(0, -1.75, 0.03), "tailF" + S)],
      ["hum" + S]: [sh, el], ["fore" + S]: [el, wr], ["hand" + S]: [wr, hd],
      ["alula" + S]: [wr, off(wr, "alula" + S)],
      ["sec0" + S]: [offH(el, "sec0" + S, "fore" + S), off(offH(el, "sec0" + S, "fore" + S), "sec0" + S)],
      ["sec1" + S]: [offH(el, "sec1" + S, "fore" + S), off(offH(el, "sec1" + S, "fore" + S), "sec1" + S)],
      ["tert" + S]: [offH(sh, "tert" + S, "hum" + S), off(offH(sh, "tert" + S, "hum" + S), "tert" + S)],
      ["thigh" + S]: [Lx(EA(0.40, -1.235, -0.153), S), Lx(EA(0.46, -1.341, -0.482), S)],
      ["shin" + S]: [Lx(EA(0.46, -1.341, -0.482), S), Lx(EA(0.47, -1.607, -0.617), S)],
      ["tars" + S]: [Lx(EA(0.47, -1.607, -0.617), S), Lx(EA(0.48, -1.841, -0.758), S)],
      ["toe" + S]: [Lx(EA(0.48, -1.841, -0.758), S), Lx(EA(0.48, -1.671, -1.003), S)],
      ["hallux" + S]: [Lx(EA(0.48, -1.841, -0.758), S), off(Lx(EA(0.48, -1.841, -0.758), S), "hallux" + S)],
    });
    for (let k = 0; k < 7; k++) EJ["prim" + k + S] = [offH(hd, "prim" + k + S, "hand" + S), off(offH(hd, "prim" + k + S, "hand" + S), "prim" + k + S)];
  }
  SOURCES.eagle = {
    file: SCR + "/eagle.obj",
    record: { what: "Eagle (Quaternius, Animal Pack Vol. 2)", licence: "CC0 1.0 (\"License(s): CC0\" on the OpenGameArt page)", url: "https://opengameart.org/content/animated-animales-low-poly", download: "https://opengameart.org/sites/default/files/Animal%20Pack%20Vol.2%20by%20%40Quaternius.zip", object: "Eagle.blend, object 'Eagle' at subdivision level 1", author: "Quaternius" },
    part: (g, m) => (/Beak/i.test(m) ? "yellow" : /Claw/i.test(m) ? "talon" : /Head/i.test(m) ? "white" : "skin"),
    axes: [[0, -1], [2, 1], [1, 1]], size: { length: 1.2 },
    // (its legs are short and drawn up in flight: the preset's legs, hung to the ground from a hip at 0.46, would stretch
    //  the shin and tarsus 2.2 and 2.7 times into stilts; a lower hip and shorter legs keep the stretch near 1.5)
    rig: { lib: "winged", preset: "roc", bones: Object.keys(EJ), over: { hip: 0.32, leg: [0.1, 0.1, 0.1, 0.1] } },
    joints: sourceJoints(EJ),
    // (its materials are colours, not organs: "Beak" is the yellow of beak and feet, "Head" the white of head and
    // tail, so nothing is pinned to a bone by material; the bone heat sorts them)
    importance: (i, p, part) => (part === "yellow" || part === "talon" ? 4 : part === "white" ? 2 : 1),
    uvLods: 3, lods: [3000, 1200, 450],
  };
  // ---------------------------------------------------------------- the barn owl's head
  // "Barn owl", a photogrammetry scan of a mounted specimen (Natural Science Museum in Ciężkowice, inventory MP 148) by
  // Wirtualne Muzea Małopolski, CC0 on its Sketchfab page; the owner downloaded the USDZ. Only the head is used: the
  // Dusk Owl's body, wings, tail and legs are built by the Roc's method (view3d/models/duskowl.js). Exported by dev/usd_export.py:
  //   remesh=0.002 rotz=154 zmin=0.43 plane=0,-0.05,0.46,0,0.55,0.835 largest=1 tris=8000
  // (the scan's overlapping patches made one closed skin; turned so the face looks along Blender's +y; cut below the
  // chin and behind the nape, the hole filled; the perch's twig dropped). Blender: z up, faces +y, so our x is -x.
  // One bone: the rig's head. Its source joint is placed so that the head's centre lands where the rig's head
  // would be and the bone keeps the rig's length (no stretch): the repose is a move and a small turn.
  const OWL_C = [0, 0.535, 0.24], OWL_H = [0, 0.509, 0.236], OWL_T = [0, 0.519, 0.496];
  const owlC = (M) => { let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = 0; i < M.nv; i++) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], M.P[i * 3 + k]); mx[k] = Math.max(mx[k], M.P[i * 3 + k]); } return [0, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2]; };
  SOURCES.owlhead = {
    file: SCR + "/owl_head.obj",
    record: { what: "Barn owl (Tyto alba), photogrammetry scan of a mounted specimen: the head only", author: "Wirtualne Muzea Małopolski (Virtual Museums of Małopolska); specimen: Muzeum Przyrodnicze im. Krystyny i Włodzimierza Tomków w Ciężkowicach, inventory MP 148",
      licence: "CC0 (\"CC0 Public Domain\" on the model's Sketchfab page; the museum's record gives the specimen as public domain, Public Domain Mark 1.0)",
      url: "https://sketchfab.com/3d-models/0e65de5934db4f0eae02835ba7227dcc", download: "USDZ from Sketchfab, downloaded by the owner (Barn_owl.usdz, 29 MB)" },
    axes: [[0, -1], [2, 1], [1, 1]], size: { height: 0.24 },
    rig: { lib: "winged", preset: "duskowl", bones: ["head"] },
    joints: (rig, M) => { const c = owlC(M), h = c.map((v, k) => v + OWL_H[k] - OWL_C[k]), t = h.map((v, k) => v + OWL_T[k] - OWL_H[k]); return [{ name: "head", h, t }]; },
    fixed: () => "head",
    lods: [420, 220, 110],
  };
};
