// Unpacking a kept bake off the page (rigs.js): gunzip, the JSON, and the positions and normals widened back to floats
// are most of what a cached kind costs, and the page has forty of them to read while it boots. The format is
// view3d/bakery.js's (pack / unpack); this is its unpack, kept here without the rest of the bakery so the worker does
// not load three.js. The arrays go back to the page as transfers, not copies.
const TYPES = { Float32Array, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array };
async function unpack(gz) {
  const buf = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if (buf[0] !== 66 || buf[1] !== 65 || buf[2] !== 75 || buf[3] !== 66) return null;
  const dv = new DataView(buf.buffer), jl = dv.getUint32(8, true), head = 12 + jl, base = head + (4 - (head % 4)) % 4;
  return JSON.parse(new TextDecoder().decode(buf.subarray(12, head)), (key, v) => {
    if (!v || typeof v !== 'object' || !v.$) return v;
    if (v.$ === 'Q16') { const q = new Uint16Array(buf.buffer, base + v.o, v.n), f = new Float32Array(v.n); for (let i = 0; i < v.n; i++) { const k = i % 3; f[i] = v.mn[k] + q[i] / 65535 * (v.mx[k] - v.mn[k]); } return f; }
    if (v.$ === 'N8') { const q = new Int8Array(buf.buffer, base + v.o, v.n), f = new Float32Array(v.n); for (let i = 0; i < v.n; i += 3) { const x = q[i] / 127, y = q[i + 1] / 127, z = q[i + 2] / 127, l = Math.hypot(x, y, z) || 1; f[i] = x / l; f[i + 1] = y / l; f[i + 2] = z / l; } return f; }
    const T = TYPES[v.$]; return T.from(new T(buf.buffer, base + v.o, v.n));
  });
}
// every typed array's buffer in the data, once, for the transfer list
function buffers(o, out = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (ArrayBuffer.isView(o)) { out.add(o.buffer); return out; }
  for (const k in o) buffers(o[k], out);
  return out;
}
// A kept bake found and read here from start to end (op 'load'): the hash of the model's file and everything it imports
// (the same as rigs.js srcHash), the IndexedDB record, the unpacking. On the page each step waited for the page's thread
// between fetches, which at start-up is busy for seconds building the land and the town: the bakes were read three
// seconds late. Here nothing waits for the page.
const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
const texts = new Map(), hashes = new Map();
// (the hash names each file by its path below the repository's root, never by its URL: the web server's origin and the
// folder the site is served from are not part of what a model is made of, so a bake shipped from one place is current
// in every other, GitHub Pages under /<repo>/next/ included)
const ROOT = new URL('../../', import.meta.url).href, rel = (u) => (u.startsWith(ROOT) ? u.slice(ROOT.length) : u);

const text = (u) => texts.get(u) || (texts.set(u, fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => '')), texts.get(u));
async function crawl(u, seen) { if (seen.has(u)) return; seen.set(u, ''); const t = await text(u); seen.set(u, t); const sub = []; let m; const re = new RegExp(IMPORT.source, 'g'); while ((m = re.exec(t))) sub.push(new URL(m[1] || m[2], u).href); await Promise.all(sub.map((x) => crawl(x, seen))); }
function srcHash(url, ver) { const k = ver + ' ' + url; return hashes.get(k) || (hashes.set(k, (async () => { const seen = new Map(); await crawl(url, seen); let a = 2166136261, b = 5381; const s = 'v' + ver + [...seen.keys()].sort().map((k) => rel(k) + seen.get(k)).join('');
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); })()), hashes.get(k)); }
let dbP = null;
const db = () => dbP || (dbP = typeof indexedDB === 'undefined' ? Promise.resolve(null) : new Promise((res) => {
  const r = indexedDB.open('ba-menu-bake', 1); r.onupgradeneeded = () => r.result.createObjectStore('kinds');
  r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); }));
const get = (key) => db().then((d) => d && new Promise((res) => { try { const rq = d.transaction('kinds', 'readonly').objectStore('kinds').get(key); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null); } catch (e) { res(null); } }));
const put = (key, v) => db().then((d) => d && new Promise((res) => { try { const tx = d.transaction('kinds', 'readwrite'); tx.objectStore('kinds').put(v, key); tx.oncomplete = () => res(1); tx.onerror = () => res(null); } catch (e) { res(null); } }));
// The bakes shipped with the menu (baked/, written by tools/shipbakes.js): a first visit reads them instead of baking
// forty models in the browser. One is used only if its hash is the one this page's model files give (baked/manifest.json
// keeps the hash each was made from), so an edited model is baked afresh as before; one read is kept in IndexedDB.
let shipP = null;
const shipped = async (key, h) => {
  const man = await (shipP || (shipP = fetch(new URL('baked/manifest.json', self.location.href), { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}))));
  if (man[key] !== h) return null;
  const r = await fetch(new URL('baked/' + key + '.bin', self.location.href)).catch(() => null);
  return r && r.ok ? r.arrayBuffer() : null;
};
self.onmessage = async (e) => {
  const { id, gz, op } = e.data;
  try {
    if (op === 'load') {
      const [h0, v] = await Promise.all([srcHash(e.data.src, e.data.ver), e.data.nocache ? null : get(e.data.key)]), h = h0 + '|' + e.data.key;
      let D = v && v.h === h ? await unpack(v.bytes) : null;
      if (!D && !e.data.nocache) { const b = await shipped(e.data.key, h); if (b) { D = await unpack(b); if (D) put(e.data.key, { h, bytes: b }); } }
      self.postMessage({ id, h, D }, D ? [...buffers(D)] : []);
      return;
    }
    const D = await unpack(gz); self.postMessage({ id, D }, D ? [...buffers(D)] : []);
  }
  catch (err) { self.postMessage({ id, err: String(err && err.message || err) }); }
};
