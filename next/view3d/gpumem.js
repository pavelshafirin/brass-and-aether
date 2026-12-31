// What a 3D page holds in graphics memory, estimated from the objects that own it (WebGL has no query for it):
// render targets (the stage's frame, post-processing, the shadow map; multisampled buffers counted per sample),
// textures (detail-layer arrays, bone textures, canvases, the environment map; mipmaps as a third more) and geometry
// buffers. gpuMemory(stage) -> { total, groups: { name: MB }, items: [[label, MB]] } in megabytes.
// Used by viewer.html (API.gpuMem()), stress.html (window.gpuMem()) and dev/gpumem.js.
const MB = 1 / 1048576;
const BPC = { 1009: 1, 1010: 1, 1011: 2, 1012: 2, 1013: 4, 1014: 4, 1015: 4, 1016: 2, 1020: 4, 1022: 4 };   // three's type constants: bytes a channel
const CH = { 1021: 1, 1022: 3, 1023: 4, 1024: 1, 1025: 1, 1026: 1, 1027: 2, 1028: 1, 1030: 2, 1033: 4 };     // formats: channels
function texBytes(t) {
  const im = t.image || {}, w = im.width || (t.source && t.source.data && t.source.data.width) || 0, h = im.height || 0, d = im.depth || 1;
  if (!w || !h) return 0;
  const isDepth = t.isDepthTexture, bpp = isDepth ? 4 : (BPC[t.type] || 1) * (CH[t.format] || 4);
  const mips = t.generateMipmaps && t.minFilter !== 1003 && t.minFilter !== 1006 ? 4 / 3 : 1;   // (Nearest / Linear: none)
  return w * h * d * bpp * mips * (t.isCubeTexture ? 6 : 1);
}
function rtBytes(rt) {
  const w = rt.width, h = rt.height, s = rt.samples || 0, texs = rt.textures || [rt.texture];
  let b = 0;
  for (const t of texs) { const bpp = (BPC[t.type] || 1) * (CH[t.format] || 4); b += w * h * bpp * (t.generateMipmaps ? 4 / 3 : 1); if (s) b += w * h * bpp * s; }
  if (rt.depthBuffer !== false) { b += rt.depthTexture ? w * h * 4 : 0; b += (s ? s : rt.depthTexture ? 0 : 1) * w * h * 4; }
  return b;
}
export function gpuMemory(stage, o = {}) {
  const items = [], groups = {}, seen = new Set();
  const add = (group, label, bytes) => { if (!bytes) return; items.push([group + ': ' + label, +(bytes * MB).toFixed(2)]); groups[group] = (groups[group] || 0) + bytes * MB; };
  const tex = (group, label, t) => { if (!t || seen.has(t) || t.isRenderTargetTexture) return; seen.add(t); add(group, label || t.name || t.constructor.name, texBytes(t)); };
  const rt = (group, label, r) => { if (!r || seen.has(r)) return; seen.add(r); for (const t of r.textures || [r.texture]) seen.add(t); if (r.depthTexture) seen.add(r.depthTexture); add(group, label + ' ' + r.width + 'x' + r.height + (r.samples ? ' x' + r.samples : ''), rtBytes(r)); };
  // render targets: the shadow map, the frame and the passes (one level into each pass's fields and arrays)
  if (stage.sun && stage.sun.shadow && stage.sun.shadow.map) rt('shadow', 'sun', stage.sun.shadow.map);
  const C = stage.composer;
  if (C) {
    rt('frame', 'composer A', C.renderTarget1); rt('frame', 'composer B', C.renderTarget2);
    for (const p of C.passes) for (const k of Object.keys(p)) {
      const v = p[k], name = (p.constructor && p.constructor.name) + '.' + k;
      if (v && v.isWebGLRenderTarget) rt('post', name, v);
      else if (Array.isArray(v)) v.forEach((x, i) => { if (x && x.isWebGLRenderTarget) rt('post', name + i, x); });
      else if (v && v.isTexture) tex('post', name, v);
    }
    // the scene's own multisampled target is the fog pass's input
    const fp = C.passes.find((p) => p.uniforms && p.uniforms.tColor);
    if (fp && fp.uniforms.tColor.value) {
      const t = fp.uniforms.tColor.value, w = t.image.width, h = t.image.height, s = (stage.T && stage.T.msaa) || 0, bpp = (BPC[t.type] || 1) * 4;
      seen.add(t); add('frame', 'scene ' + w + 'x' + h + (s ? ' x' + s : ''), w * h * bpp * (1 + s) + w * h * 4 * (1 + s));
    }
  }
  if (stage.scene.environment) tex('environment', 'sky', stage.scene.environment);
  // textures and geometry of everything in the scene. A buffer is counted once however many geometries use it: three
  // keeps one GL buffer per attribute object, and the rig's batches share one kind's vertex attributes (and their
  // instance attributes) among the geometries of a LOD's materials
  const geos = new Set(), bufs = new Set();
  const buf = (a) => { if (!a || bufs.has(a)) return 0; bufs.add(a); const d = a.isInterleavedBufferAttribute ? a.data : a; if (d !== a) { if (bufs.has(d)) return 0; bufs.add(d); } return d.array ? d.array.byteLength : d.isGLBufferAttribute ? d.count * d.itemSize * d.elementSize : 0; };   // (GL buffers: scenery.js's pools)
  stage.scene.traverse((ob) => {
    if (ob.geometry && !geos.has(ob.geometry)) {
      geos.add(ob.geometry); let b = 0;
      for (const a of Object.values(ob.geometry.attributes)) b += buf(a);
      b += buf(ob.geometry.index);
      add(ob.isInstancedMesh || ob.geometry.attributes.aPose ? 'geometry (instanced)' : 'geometry', '', b);
    }
    if (ob.instanceMatrix) add('geometry (instanced)', '', buf(ob.instanceMatrix));
    for (const m of [].concat(ob.material || [])) {
      for (const k of Object.keys(m)) if (m[k] && m[k].isTexture) tex('textures', k, m[k]);
      // (a material patched in onBeforeCompile keeps its uniforms in userData.U: rig.js's detail arrays and bone
      // textures. Before, the detail arrays, the largest item, went uncounted in a game)
      for (const U of [m.uniforms, m.userData && m.userData.U]) if (U) for (const [k, u] of Object.entries(U)) if (u && u.value && u.value.isTexture) tex(k === 'uDetA' || k === 'uDetB' ? 'detail layers' : k === 'uBones' ? 'bone textures' : 'textures', k, u.value);
    }
  });
  for (const [k, t] of Object.entries(o.extra || {})) if (t && t.isTexture) tex(/^uDet/.test(k) ? 'detail layers' : /^uBones/.test(k) ? 'bone textures' : 'textures', k, t);
  let total = 0; for (const g in groups) { total += groups[g]; groups[g] = +groups[g].toFixed(1); }
  // (one line per item would be long: the biggest twenty)
  items.sort((a, b) => b[1] - a[1]);
  return { total: +total.toFixed(1), groups, items: items.slice(0, 20) };
}
