// src/test_cache.cjs —— 验证页面记忆上次文件：选一次 → 重开页面自动恢复
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const UDD = path.join(__dirname, '..', 'temp', 'chrome-profile-cache');
const PORT = 9338;
const PAGE = path.join(__dirname, '..', 'dist', 'stud_ranker.html').replace(/\\/g, '/');
const CHARA = 'F:/UmaAI_Active/Matsuri_AI/.portable/PluginData/WinSaddleAnalyzer/trained_chara.json';
fs.rmSync(UDD, { recursive: true, force: true });
const proc = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+UDD,'--remote-debugging-port='+PORT,'about:blank'], { stdio:['ignore','ignore','ignore'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitDevtools(){ for(let i=0;i<100;i++){ try{ const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); if(r.ok) return await r.json(); }catch{} await sleep(100);} throw new Error('timeout'); }
function connect(wsUrl){ return new Promise((resolve,reject)=>{ const ws=new WebSocket(wsUrl); ws.onopen=()=>{ let id=0; const pending=new Map(); const listeners=[]; ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){ const p=pending.get(m.id); pending.delete(m.id); m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);} else if(m.method){ for(const l of listeners) l(m);} }; const send=(method,params={},sessionId)=>new Promise((res,rej)=>{ const i=++id; pending.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params,sessionId})); }); resolve({ws,send,on:fn=>listeners.push(fn),close:()=>ws.close()}); }; ws.onerror=()=>reject(new Error('ws fail')); }); }
async function openPage(b){
  const created = await b.send('Target.createTarget',{url:'about:blank'});
  const att = await b.send('Target.attachToTarget',{targetId:created.targetId,flatten:true});
  const sid = att.sessionId; const s = (m,p)=>b.send(m,p,sid);
  await s('Page.enable'); await s('Runtime.enable'); await s('DOM.enable');
  const lp = new Promise(res=>{ b.on(m=>{ if(m.method==='Page.loadEventFired'&&m.sessionId===sid) res(true); }); setTimeout(()=>res(false),20000); });
  await s('Page.navigate',{url:'file:///' + PAGE}); await lp; await sleep(600);
  return { s, sid, targetId: created.targetId };
}
(async()=>{
  const out={};
  try{
    const ver=await waitDevtools();
    const b=await connect(ver.webSocketDebuggerUrl);
    let p1 = await openPage(b);
    const ev1 = async expr => { const r = await p1.s('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); return r.exceptionDetails ? {error:r.exceptionDetails.text} : r.result.value; };
    out.firstStatus = await ev1('document.getElementById("status").textContent');
    out.firstRows = await ev1('document.querySelectorAll("#tbody tr").length');
    const root = await p1.s('DOM.getDocument',{depth:1});
    const q = await p1.s('DOM.querySelector',{nodeId: root.root.nodeId, selector: 'input#file'});
    await p1.s('DOM.setFileInputFiles',{nodeId: q.nodeId, files:[CHARA]});
    await sleep(2500);
    out.afterPickStatus = await ev1('document.getElementById("status").textContent');
    out.afterPickRows = await ev1('document.querySelectorAll("#tbody tr").length');
    await b.send('Target.closeTarget',{targetId: p1.targetId});
    await sleep(600);
    let p2 = await openPage(b);
    await sleep(2000);
    const ev2 = async expr => { const r = await p2.s('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); return r.exceptionDetails ? {error:r.exceptionDetails.text} : r.result.value; };
    out.reopenStatus = await ev2('document.getElementById("status").textContent');
    out.reopenRows = await ev2('document.querySelectorAll("#tbody tr").length');
    out.forgetVisible = await ev2('(function(){var e=document.getElementById("forget");return e?getComputedStyle(e).display:"none";})()');
    out.cacheBytes = await ev2('new Promise(function(res){ var r=indexedDB.open("stud-ranker-v1",1); r.onsuccess=function(){ var db=r.result; var tx=db.transaction("chara","readonly"); var q=tx.objectStore("chara").get("last"); q.onsuccess=function(){ res(q.result&&q.result.text?q.result.text.length:0); }; q.onerror=function(){ res(-1); }; }; r.onerror=function(){ res(-2); }; })');
    b.close();
  }catch(e){ out.fatal=e.message; } finally { try{proc.kill();}catch{} }
  console.log(JSON.stringify(out,null,1));
})();