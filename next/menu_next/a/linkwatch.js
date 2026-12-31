// ?links: every shader program's compile and link timed on the main thread (a test aid, loaded by boot.js before
// anything draws). Firefox translates each shader at compileShader and makes the page wait for the link at the first
// question about the program (its status, a uniform's place), so the time is summed over those calls for each program.
// window.LINKS: one entry a program, in order: { t (performance.now()), ms (all of it), c (compiling), l (the
// link call), w (the waits after it), at (where in the menu's code it came from) }; window.LINKREPORT() joins them
// with the renderer's programs: the material's name, its type and which objects use it.
const P = WebGL2RenderingContext.prototype, per = new Map(), L = window.LINKS = [];
let comp = 0;
const wrap = (name, f) => { const o = P[name]; P[name] = function (...a) { const t = performance.now(); try { return o.apply(this, a); } finally { f(a, performance.now() - t, t); } }; };
const where = () => { const s = (new Error().stack || '').split('\n').filter((l) => /menu_next|codex|muster|rigs|smooth|stage|main/.test(l) && !/linkwatch/.test(l));
  return s.slice(0, 3).map((l) => l.replace(/^.*\/([^/]+\.js):(\d+):\d+.*$/, '$1:$2').replace(/^([^@]*)@.*$/, '$1')).join(' < '); };
const src = new WeakMap(), att = new Map();
wrap('shaderSource', (a) => { src.set(a[0], a[1]); });
wrap('attachShader', (a) => { if (!att.has(a[0])) att.set(a[0], []); att.get(a[0]).push(a[1]); });
wrap('compileShader', (a, ms) => { comp += ms; });
wrap('linkProgram', (a, ms, t) => { const e = { t: Math.round(t), ms: comp + ms, c: comp, l: ms, w: 0, at: where() }; comp = 0; per.set(a[0], e); L.push(e); });
for (const n of ['getProgramParameter', 'getProgramInfoLog', 'getUniformLocation', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'useProgram'])
  wrap(n, (a, ms) => { const e = per.get(a[0]); if (e && !e.used) { e.w += ms; e.ms += ms; if (n === 'useProgram') e.used = 1; } });
// (the sources of the programs that took at least minMs: what a test page needs to compile the same programs)
window.LINKSRC = (minMs, renderer, keyRe) => { const out = [], want = renderer ? new Map(renderer.info.programs.filter((p) => keyRe.test(p.cacheKey)).map((p) => [p.program, p])) : null;
  for (const [p, e] of per) if (want ? want.has(p) : e.ms >= minMs) { const sh = (att.get(p) || []).map((x) => src.get(x)); out.push({ ms: Math.round(e.ms), name: want ? want.get(p).cacheKey.replace(/^.*,(ba-rig[^|]*)\|.*$/s, '$1') : '', vs: sh[0], fs: sh[1] }); }
  return out; };
window.LINKREPORT = (renderer, scene) => {
  const by = new Map();
  if (scene) scene.traverse((o) => { for (const m of [].concat(o.material || [])) { const pr = renderer.properties.get(m); if (!pr || !pr.programs) continue;
    for (const p of pr.programs.values()) { const k = p.program; if (!by.has(k)) by.set(k, { mats: new Set(), objs: new Set() }); by.get(k).mats.add(m.type + (m.name ? ':' + m.name : '')); let r = o; while (r.parent && r.parent !== scene && !r.name) r = r.parent; by.get(k).objs.add(o.name || r.name || o.type); } } });
  return renderer.info.programs.map((p) => { const e = per.get(p.program) || {}; const b = by.get(p.program);
    return { name: p.name, t: e.t, ms: Math.round(e.ms || 0), c: Math.round(e.c || 0), w: Math.round(e.w || 0), at: e.at, mats: b ? [...b.mats].slice(0, 3).join(',') : '', objs: b ? [...b.objs].slice(0, 4).join(',') : '', key: p.cacheKey.length > 300 ? p.cacheKey.slice(0, 120) + '..' + p.cacheKey.slice(-160) : p.cacheKey }; });
};
// ?links=slow: every call to the context that held the page over 100 ms, with where it came from (window.SLOWGL):
// what waited behind a link
if (new URLSearchParams(location.search).get('links') === 'slow') {
  const S = window.SLOWGL = [];
  for (const n of Object.getOwnPropertyNames(P)) { let d; try { d = Object.getOwnPropertyDescriptor(P, n); } catch (e) { continue; } if (!d || typeof d.value !== 'function' || n === 'constructor') continue;
    const o = d.value, slow = (t) => { const ms = performance.now() - t; if (ms > 100) S.push([n, Math.round(t), Math.round(ms), where()]); };
    P[n] = function (...a) { const t = performance.now(); try { return o.apply(this, a); } finally { slow(t); } }; }
}
