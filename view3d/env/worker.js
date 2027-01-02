// The props' worker: builds props, paints textures and bakes impostors off the page's thread (prepare.js sends the
// jobs). Workers cannot use the page's import map, so the modules are loaded through a small loader that rewrites
// 'three' and 'three/addons/' to the files themselves (and every relative import to a rewritten copy). The modules
// it loads must not import each other in a circle (the loader would wait on itself).
const LIB = new URL('../lib/', import.meta.url).href;
const loaded = new Map();
async function load(url) {
  if (loaded.has(url)) return loaded.get(url);
  const p = (async () => {
    let src = await (await fetch(url)).text();
    // real import and export statements only (at the start of a line: an example in a doc comment is not one)
    const RE = /(^[ \t]*(?:import|export)\b[^'";=(]*?(?:from\s*)?['"])([^'"]+)(['"])/gm;
    const specs = new Set(); src.replace(RE, (m, a, s) => specs.add(s));
    const map = {};
    for (const s of specs) {
      if (s === 'three') map[s] = LIB + 'three.module.js';                     // three itself has no bare imports
      else if (s.startsWith('three/addons/')) map[s] = await load(LIB + 'jsm/' + s.slice(13));
      else if (s.startsWith('.') || s.startsWith('/')) { const abs = new URL(s, url).href; map[s] = abs.startsWith(LIB) && abs.includes('/three.') ? abs : await load(abs); }
    }
    src = src.replace(RE, (m, a, s, b) => map[s] ? a + map[s] + b : m);
    return URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  })();
  loaded.set(url, p);
  return p;
}
let M = null;
const ready = (async () => {
  const [idx, tex, ser] = await Promise.all(['./index.js', './tex.js', './serial.js'].map(async (f) => import(await load(new URL(f, import.meta.url).href))));
  M = { idx, tex, ser };
})();

onmessage = async (e) => {
  const { id, op } = e.data;
  try {
    await ready;
    const { idx, tex, ser } = M;
    if (op === 'build') {
      // geometry with textures only named (lazy): the page has them or gets them painted
      if (!tex.PAINT.lazy) { tex.PAINT.lazy = true; idx.resetAll(); }
      const res = [], bufs = new Set();
      for (const j of e.data.jobs) { const s = ser.serialParts(idx.FAMILIES[j.family].build(null, j.o)); for (const b of s.bufs) bufs.add(b); delete s.bufs; res.push(s); }
      postMessage({ id, res }, [...bufs]);
    } else if (op === 'paint') {
      if (tex.PAINT.lazy) { tex.PAINT.lazy = false; idx.resetAll(); }
      const res = [], bufs = new Set(), t0 = performance.now();
      for (const key of e.data.keys) for (const t of tex.paintKey(key)) { const r = tex.serialTex(t); res.push(r); bufs.add(r.data.buffer); for (const m of r.mips || []) bufs.add(m.buffer); }
      postMessage({ id, res, ms: performance.now() - t0 }, [...bufs].filter((b) => b.byteLength));
    } else if (op === 'bake') {
      // a tree's impostor: its real textures are sent along, its LOD 0 built for real, its views rendered here
      if (tex.PAINT.lazy) { tex.PAINT.lazy = false; idx.resetAll(); }
      tex.install(e.data.textures);
      const res = [], bufs = new Set(), t0 = performance.now();
      for (const j of e.data.jobs) {
        const parts = idx.FAMILIES.trees.build(null, Object.assign({}, j.o, { lod: 2 }));
        for (const t of [parts[0].material.map, parts[0].material.userData.U.tNrm.value]) { const r = tex.serialTex(t); res.push(r); bufs.add(r.data.buffer); }
      }
      postMessage({ id, res, ms: performance.now() - t0 }, [...bufs]);
    } else if (op === 'decode') {
      // baked files: PNGs (colour, and alpha as grey where there is one) back to records, mip levels made here
      const res = [], bufs = new Set();
      for (const r of e.data.items) { const rec = await tex.decodeBaked(r, e.data.base); res.push(rec); bufs.add(rec.data.buffer); for (const m of rec.mips || []) bufs.add(m.buffer); }
      postMessage({ id, res }, [...bufs]);
    }
  } catch (err) { postMessage({ id, err: String(err && err.stack || err) }); }
};
