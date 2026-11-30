
// temp/verify_meeting_against_site.cjs —— 用 headless Chrome 打开站点技能页，核对 br 里的马身/评分
const { spawn } = require('child_process');
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const UDD = path.join(__dirname, 'chrome-profile-verify');
const PORT = 9334;
const BASE = 'https://www.shadysidedev.cn/database.html';
const CIDS = ['kyoto-turf-2200-outer', 'nakayama-turf-2500'];
const IDS = ['200011', '200012', '204841', '200021', '200031', '200041', '200051', '204851', '204861', '205001'];

fs.rmSync(UDD, { recursive: true, force: true });
const proc = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--ignore-certificate-errors','--user-data-dir='+UDD,'--remote-debugging-port='+PORT,'about:blank'], { stdio:['ignore','pipe','pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitDevtools(){ for(let i=0;i<100;i++){ try{ const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); if(r.ok) return await r.json(); }catch{} await sleep(100);} throw new Error('devtools timeout'); }
function connect(wsUrl){ return new Promise((resolve,reject)=>{ const ws=new WebSocket(wsUrl); ws.onopen=()=>{ let id=0; const pending=new Map(); const listeners=[]; ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){ const p=pending.get(m.id); pending.delete(m.id); m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);} else if(m.method){ for(const l of listeners) l(m);} }; const send=(method,params={},sessionId)=>new Promise((res,rej)=>{ const i=++id; pending.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params,sessionId})); }); resolve({ws,send,on:fn=>listeners.push(fn),close:()=>ws.close()}); }; ws.onerror=()=>reject(new Error('ws fail')); }); }

(async()=>{
  const br = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(path.join(__dirname,'..','temp','out','skill_champion_meeting.br'))).toString('utf8'));
  const rows = []; const out = {};
  try{
    const ver = await waitDevtools();
    const b = await connect(ver.webSocketDebuggerUrl);
    const created = await b.send('Target.createTarget',{url:'about:blank'});
    const att = await b.send('Target.attachToTarget',{targetId:created.targetId,flatten:true});
    const sid = att.sessionId; const s = (m,p)=>b.send(m,p,sid);
    await s('Page.enable'); await s('Runtime.enable');
    const ev = async expr => { const r = await s('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); if(r.exceptionDetails) return {error:(r.exceptionDetails.text||'')}; return r.result.value; };
    const nav = async url => { const lp = new Promise(res=>{ b.on(m=>{ if(m.method==='Page.loadEventFired'&&m.sessionId===sid) res(true); }); setTimeout(()=>res(false),30000); }); await s('Page.navigate',{url}); return lp; };

    await nav(BASE + '#s/200011'); await sleep(2500);
    for (const id of IDS) {
      await nav(BASE + '#s/' + id); await sleep(2200);
      for (const cid of CIDS) {
        const set = await ev('(function(){var e=document.querySelector("#dbCrs");if(!e)return "no-select";e.value=' + JSON.stringify(cid) + ';e.dispatchEvent(new Event("change",{bubbles:true}));return e.value;})()');
        await sleep(1200);
        const txt = await ev('(function(){var e=document.querySelector("#dbPerf");return e?e.innerText:"";})()');
        const m = /期望马身\t([^\n]*)/.exec(txt || '');
        const nums = m ? m[1].split('\t').map(x => parseFloat(x)) : [];
        rows.push({ id, cid, set, nums, txt: (txt||'').slice(0, 160) });
      }
    }
    b.close();
  } catch(e){ out.fatal = e.message; } finally { try{proc.kill();}catch{} }

  let bad = 0, total = 0;
  for (const row of rows) {
    if (!row.nums || row.nums.length !== 4) { console.log('SKIP', row.id, row.cid, JSON.stringify(row.txt)); continue; }
    for (let st = 0; st < 4; st++) {
      const brv = br.body[row.cid][st][row.id];
      const site = row.nums[st];
      total++;
      if (!Number.isFinite(brv) !== !Number.isFinite(site) || (Number.isFinite(brv) && Math.abs(brv - site) > 0.005)) {
        bad++;
        console.log('MISMATCH', row.id, row.cid, 'style' + st, 'br=' + brv, 'site=' + site);
      }
    }
  }
  console.log('checked=' + total + ' mismatch=' + bad + (bad === 0 ? ' ALL-OK' : ' FAIL'));
  if (out.fatal) console.log('FATAL', out.fatal);
})();
