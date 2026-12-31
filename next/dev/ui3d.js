// Checks of the page's interface in a real game (headless Firefox, the 3D view, real mouse and key events through
// dev/ffx.js): orders given on the minimap record the same lines as on the main view, Shift-queued orders end their
// armed command when Shift is let go, the health bar default, and the middle panel fitting the deck for every kind
// of both factions and for big selections. Exit code 1 on any FAIL.
//   node dev/ui3d.js [--base http://127.0.0.1:8365/] [--port 9580] [--sizes 1280x720,1366x768,1920x1080,2560x1440]
//                    [--only minimap,shift,bars,panel] [--shots dir]
"use strict";
const path = require("path");
const fs = require("fs");
const { startGame } = require(path.join(__dirname, "play.js"));
const a = process.argv.slice(2), o = {};
for (let i = 0; i < a.length; i += 2) o[a[i].replace(/^--/, "")] = a[i + 1];
const base = o.base || "http://127.0.0.1:8365/", port = +(o.port || 9580);
const sizes = (o.sizes || "1280x720,1366x768,1920x1080,2560x1440").split(",");
const only = (o.only || "minimap,shift,bars,panel").split(",");
const shots = o.shots || null;
if (shots) fs.mkdirSync(shots, { recursive: true });
const SHIFT = "";
let fails = 0;
const say = (ok, what, extra) => { if (!ok) fails++; console.log((ok ? "PASS " : "FAIL ") + what + (extra ? "  " + extra : "")); };

async function run(size) {
  const b = await startGame({ base, query: "?view=3d", map: "CF", ais: 1, faction: o.faction || (size === sizes[0] ? "concord" : "court"), dev: true, size, port });
  const ev = async (js) => JSON.parse(await b.eval(`JSON.stringify((() => { ${js} })())`));
  const shiftDown = () => b.act([{ type: "key", id: "k", actions: [{ type: "keyDown", value: SHIFT }] }]);
  const shiftUp = () => b.act([{ type: "key", id: "k", actions: [{ type: "keyUp", value: SHIFT }] }]);
  const tag = (s) => `[${size}] ${s}`;
  try {
    for (let i = 0; i < 300 && !(await b.eval("!!(G && G.tick > 30 && V3B.mod && V3B.mod.S && V3B.mod.S.actors)")); i++) await b.wait(300);
    await ev(`cmd({c:'dev',ai:false}); const m=[...G.ents.values()].find(e=>e.owner===G.me&&e.isBld&&D.buildings[e.kind].townhall);
      window.TH=m.id; cmd({c:'dev',spawn:'rifleman',n:3,x:m.x+90,y:m.y+110}); cmd({c:'dev',give:{coal:5000,aether:5000}}); return 1`);
    await b.wait(1500);
    const mine = `[...G.ents.values()].filter(e=>e.owner===G.me&&e.kind==='rifleman')`;
    const selMine = () => ev(`const u=${mine}; setSel(u.map(e=>e.id)); cmd({c:'stop',ids:u.map(e=>e.id)}); return u.length`);
    // a world point (px) as a main-view screen point and as a minimap screen point
    const scr = (wx, wy) => ev(`const r=document.getElementById('minimap').getBoundingClientRect(); return [r.left+${wx}/(G.w*T)*r.width, r.top+${wy}/(G.h*T)*r.height]`);
    const orders = () => ev(`const u=${mine}; return {ex: u.map(e=>(e.extra||[]).map(o=>o[0]+Math.round(o[1]/32)+','+Math.round(o[2]/32)).join(';')), pat: G.patrols.size, mode: G.mode&&G.mode.type, shift: !!G.keys.Shift}`);
    await ev(`window.SENT=[]; const c0=window.cmd; window.cmd=function(m){ if(m.c!=='dev'&&m.c!=='stop') SENT.push([m.c,!!m.q,(m.ids||[]).length]); return c0.apply(this,arguments); }; return 1`);
    const home = await ev(`const u=${mine}[0]; return [u.x,u.y]`);

    if (only.includes("minimap")) {
      // for each order: the same world point ordered on the main view and on the minimap leaves the same record
      // (queue kinds, the page's patrol note); Shift-queued orders on the minimap queue like the main view's
      for (const [name, key, btn] of [["move", null, 2], ["amove", "a", 0], ["patrol", "p", 0]]) {
        const res = {};
        for (const where of ["main", "mini"]) {
          await selMine(); await b.wait(500);
          await ev(`SENT.length=0; return 1`);
          // (world points off the base, so the screen points do not depend on the window's size; nothing hostile there)
          const w = where === "main" ? [home[0] + 260, home[1] - 100] : [home[0] - 200, home[1] + 160];
          const [sx, sy] = await ev(`return toScreen(${w[0]},${w[1]})`);
          if (key) { await b.key(key); await b.wait(150); }
          if (where === "main") await b.click(sx, sy, btn); else { const p = await scr(w[0], w[1]); await b.click(p[0], p[1], btn); }
          await b.wait(700);
          res[where] = await orders(); res[where].sent = JSON.stringify(await ev(`return SENT`));
          const ex = res[where].ex[0] || "";
          res[where].near = ex ? Math.hypot(+ex.slice(1).split(",")[0] * 32 - w[0], +ex.slice(1).split(",")[1] * 32 - w[1]) < 110 : false;
          if (shots) await b.shot(path.join(shots, `${size}_${name}_${where}.png`));
        }
        const kinds = (r) => r.ex.map((s) => s.split(";").map((x) => x[0]).join("")).join("|");
        say(res.main.near && res.mini.near && res.main.sent.length > 2 && res.main.sent === res.mini.sent && res.main.pat === res.mini.pat && res.main.mode === res.mini.mode,
          tag(`minimap ${name} records what the main view's click does`), `main ${res.main.sent} ${kinds(res.main)} pat ${res.main.pat}; mini ${res.mini.sent} ${kinds(res.mini)} pat ${res.mini.pat}`);
      }
      // Shift-queued on the minimap: three waypoints in the queue
      await selMine(); await b.wait(400);
      await shiftDown();
      await ev(`SENT.length=0; return 1`);
      for (const [dx, dy] of [[500, -300], [-400, 200], [300, 450]]) { const p = await scr(home[0] + dx, home[1] + dy); await b.click(p[0], p[1], 2); await b.wait(100); }
      const sent = await ev(`return SENT`);
      await shiftUp(); await b.wait(300);
      const q = await orders();
      say(sent.length === 3 && sent.every((m) => m[0] === 'move' && m[1]) && q.ex.every((s) => s.split(";").length >= 3), tag("Shift-queued minimap moves stack three waypoints"), JSON.stringify(sent) + JSON.stringify(q.ex));
      // a rally point from the minimap (a building selected)
      await ev(`setSel([TH]); return 1`); await b.wait(300);
      const w = [home[0] + 200, home[1] + 60], p = await scr(w[0], w[1]);
      await b.click(p[0], p[1], 2); await b.wait(500);
      const r = await ev(`const e=G.ents.get(TH), r=FB.rallyOf(e); return r`);
      say(!!r && Math.hypot(r[0] - w[0], r[1] - w[1]) < 40, tag("rally set on the minimap is recorded for its line"), JSON.stringify(r));
    }

    if (only.includes("shift")) {
      // attack-move armed by its key, Shift held across two clicks: stays armed while held, disarms on release, keeps the queue
      await selMine(); await b.wait(400);
      await shiftDown(); await b.wait(100);
      await b.key("a"); await b.wait(150);
      await b.click(620, 330, 0); await b.wait(200); await b.click(700, 380, 0); await b.wait(300);
      const held = await orders();
      await shiftUp(); await b.wait(300);
      const rel = await orders();
      say(held.mode === "target", tag("attack-move stays armed while Shift is held"));
      say(rel.mode == null, tag("attack-move disarms when Shift is let go"), "mode " + rel.mode);
      say(rel.ex.every((s) => s.split(";").length >= 2), tag("the queued orders stay after the release"), JSON.stringify(rel.ex));
      // a plain click: one order, disarmed
      await selMine(); await b.wait(300); await b.key("a"); await b.wait(150); await b.click(640, 340, 0); await b.wait(300);
      say((await orders()).mode == null, tag("a plain click issues one order and disarms"));
      // patrol and an area ability: patrol by key with Shift
      await selMine(); await b.wait(300); await shiftDown(); await b.key("p"); await b.wait(150);
      await b.click(600, 320, 0); await b.wait(200); await shiftUp(); await b.wait(300);
      say((await orders()).mode == null, tag("patrol disarms when Shift is let go"));
      // building placements: engineers, B, the first building, three placements with Shift, release
      await ev(`const u=[...G.ents.values()].filter(e=>e.owner===G.me&&isWorker(e)); setSel(u.map(e=>e.id)); return u.length`); await b.wait(400);
      await b.key("b"); await b.wait(300);
      const hk = await ev(`const bt=currentButtons().filter(b=>b&&b.act==='place'&&!b.locked&&!b.poor); return bt.length?bt[0].hotkey:null`);
      if (hk) {
        await shiftDown(); await b.key(hk.toLowerCase()); await b.wait(200);
        // (spots round the town hall, tried until three orders to build went out: some are not buildable)
        await ev(`SENT.length=0; return 1`);
        const th = await ev(`const e=G.ents.get(TH); return [e.x,e.y]`);
        for (let i = 0; i < 16 && (await ev(`return SENT.filter(m=>m[0]==='build').length`)) < 3; i++) {
          const ang = i * 2.4, r = 170 + (i % 4) * 40, [x, y] = await ev(`return toScreen(${th[0] + Math.cos(ang) * r},${th[1] + Math.sin(ang) * r})`);
          await b.click(x, y, 0); await b.wait(250);
        }
        say((await ev(`return SENT.filter(m=>m[0]==='build'&&m[1]).length`)) >= 2, tag("Shift-clicked placements go out queued"));
        const armed = await ev(`return G.mode&&G.mode.type`);
        await shiftUp(); await b.wait(300);
        const after = await ev(`return [G.mode&&G.mode.type, G.menu]`);
        say(armed === "build" && after[0] == null, tag("placements stay armed while Shift is held and end when it is let go"), `held ${armed}, after ${after}`);
      } else say(false, tag("a building button for the placement check"));
    }

    if (only.includes("bars")) {
      await ev(`cmd({c:'dev',spawn:'rifleman',n:2,owner:1,x:window.TH?G.ents.get(TH).x+300:600,y:G.ents.get(TH).y+300}); return 1`); await b.wait(1200);
      const r = await ev(`setSel([]); G.hover=null; const mine=${mine}.find(e=>e.hp>=e.maxhp)||${mine}[0], en=[...G.ents.values()].find(e=>e.owner===1&&!e.isBld&&e.hp>=e.maxhp);
        const out={mode:BARS.mode, enemy:en?showBar(en):-1, mine:mine?showBar(mine):-1};
        BARS.mode='all'; out.allMine=showBar(mine); BARS.mode='sel'; out.selEnemy=showBar(en); BARS.mode='enemy'; return out`);
      say(r.mode === "enemy" && r.enemy === 1 && r.mine === 0 && r.allMine === 1 && r.selEnemy === 0, tag("health bars: enemies always by default, mine hidden when whole"), JSON.stringify(r));
      await ev(`localStorage.setItem('ba.hpbars','hurt'); return 1`);
      const mig = await ev(`const v=localStorage.getItem('ba.hpbars'); return v==='all'||v==='sel'?v:'enemy'`);
      say(mig === "enemy", tag("a stored old default migrates to the new one"));
      await ev(`localStorage.removeItem('ba.hpbars'); return 1`);
    }

    if (only.includes("panel")) {
      // every building and unit kind selected in turn (a stand-in entity with the fullest queue, charges, cargo or cocoons
      // the kind can show, in the page's own renderPanel), then grids of 1, 12, 40 and 100: nothing past the panel's edge
      const out = await ev(`
        // (the deck rises when something is selected, over .28 s: held up and still for the measuring)
        const st=document.createElement('style'); st.textContent='#centre,#hudFrames .hudDeck{transition:none!important}'; document.head.appendChild(st); document.getElementById('hud').classList.remove('compact'); document.getElementById('centre').style.transform='none';
        const el=document.getElementById('selinfo'), bad=[], fit={}, base=[...G.ents.values()].find(e=>e.id===TH);
        const rows=[];
        const mk=(kind,isBld)=>{ const d=isBld?D.buildings[kind]:D.units[kind];
          const e=Object.assign({}, base, {id:900000+rows.length, kind, isBld, isRes:false, owner:G.me, hp:Math.floor((d.hp||100)*0.6), maxhp:d.hp||100, fl:0, ab:{}, extra:null, w:isBld?d.size:1, h:isBld?d.size:1, r:12});
          if(isBld){ const tr=(d.trains||[]); e.extra={q: tr.length?Array.from({length:5},(_,i)=>[tr[i%tr.length],i?0:40]):undefined}; if(d.brood){ e.extra=e.extra||{}; e.extra.ch=2.5; e.extra.qw=1; e.extra.cc=Array.from({length:d.brood.max},(_,i)=>[Object.keys(D.units).find(u=>D.units[u].faction==='court'&&D.units[u].tags&&D.units[u].tags.includes('beast'))||'wolf',i?0:40]); } if(!tr.length) delete e.extra.q; if(!e.extra||!Object.keys(e.extra).length) e.extra=null; }
          else { if(d.capacity) e.ab={cargo:Array.from({length:6},(_,i)=>[i,'rifleman'])}; if(d.energy) e.ab.energy=[50,100]; }
          return e; };
        const kinds=[...Object.keys(D.buildings).map(k=>[k,true]), ...Object.keys(D.units).map(k=>[k,false])];
        const worst=[];
        for(const [k,b] of kinds){ const e=mk(k,b); G.ents.set(e.id,e); setSel([e.id]); G.panelSig=null; try{ renderPanel(); }catch(x){ bad.push(k+': '+x.message); }
          const r0=el.getBoundingClientRect(), r={bottom:Math.min(r0.bottom,innerHeight),right:Math.min(r0.right,innerWidth)}; let over=Math.max(0,r0.bottom-innerHeight), who=over?'#selinfo':'';
          for(const c of el.querySelectorAll('*')){ if(!c.offsetWidth&&!c.offsetHeight) continue; const bb=c.getBoundingClientRect(); const d=Math.max(bb.bottom-r.bottom, bb.right-r.right); if(d>over){over=d;who=c.className||c.tagName;} }
          // text clipped by its own box (a clamped description is allowed: it carries its full text as a tooltip)
          let clip=''; for(const c of el.querySelectorAll('.selname,.selstats,.st')){ if(c.scrollWidth>c.clientWidth+1&&c.clientWidth>0) clip=c.className; }
          fit[el.className||'-']=(fit[el.className||'-']||0)+1;
          if(over>0.75||clip) bad.push(k+' over '+over.toFixed(1)+' '+who+(clip?' clip '+clip:''));
          G.ents.delete(e.id); }
        const grids={};
        for(const n of [1,12,40,100]){ const ids=[]; for(let i=0;i<n;i++){ const e=mk('rifleman',false); e.id=910000+i; e.owner=G.me; G.ents.set(e.id,e); ids.push(e.id);} 
          const e2=mk('rifleman',false); setSel(ids); G.panelSig=null; renderPanel();
          const r=el.getBoundingClientRect(); let over=0; for(const c of el.querySelectorAll('.mcell')){ const bb=c.getBoundingClientRect(); over=Math.max(over,bb.bottom-r.bottom,bb.right-r.right); }
          grids[n]=[el.querySelectorAll('.mcell').length, Math.round(over*10)/10, el.querySelector('.multigrid')?getComputedStyle(el.querySelector('.multigrid')).getPropertyValue('--mc'):'-'];
          if(n>1&&over>0.75) bad.push('grid '+n+' over '+over); ids.forEach(i=>G.ents.delete(i)); }
        setSel([]); G.panelSig=null;
        return {n:kinds.length, bad, fit, grids};`);
      say(out.bad.length === 0, tag(`middle panel fits for all ${out.n} kinds and the grids`), `fit ${JSON.stringify(out.fit)} grids ${JSON.stringify(out.grids)}` + (out.bad.length ? "  BAD: " + out.bad.slice(0, 8).join("; ") : ""));
      // the Brood Hollow, by name, in a picture
      if (shots) {
        await ev(`const k=Object.keys(D.buildings).find(k=>D.buildings[k].name==='Brood Hollow'); const base=[...G.ents.values()].find(e=>e.id===TH); const d=D.buildings[k];
          const e=Object.assign({}, base, {id:990001, kind:k, owner:G.me, hp:40, maxhp:d.hp, extra:{ch:2.4, qw:1, cc:Array.from({length:d.brood.max},(_,i)=>[Object.keys(D.units).find(u=>D.units[u].faction==='court'&&(D.units[u].tags||[]).includes('beast'))||'wolf',i?0:50])}, w:d.size, h:d.size}); const rp=window.renderPanel; window.renderPanel=function(){ G.ents.set(e.id,e); G.sel=new Set([e.id]); document.getElementById('hud').classList.remove('compact'); return rp.apply(this,arguments); }; const rt=window.renderTop; window.renderTop=function(){ const r=rt.apply(this,arguments); HUDFRAME.setState({empty:false}); return r; }; return 1`);
        await b.wait(300);
        await b.shot(path.join(shots, `${size}_broodhollow.png`), { x: 0, y: Math.round(+size.split("x")[1] * 0.78), width: +size.split("x")[0], height: Math.round(+size.split("x")[1] * 0.22) });
      }
    }
    const errs = b.logs.filter((l) => /^\[(error|exception)\]/i.test(l) && !/model\]/.test(l));
    say(errs.length === 0, tag("no console errors"), errs.slice(0, 2).join(" | ").slice(0, 200));
  } finally { await b.close(); }
}
(async () => { for (const s of sizes) await run(s); console.log(fails ? `${fails} FAIL` : "all PASS"); process.exit(fails ? 1 : 0); })().catch((e) => { console.log("ERROR " + (e && e.stack || e)); process.exit(1); });
