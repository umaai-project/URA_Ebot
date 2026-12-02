// temp/test_stud_page.cjs —— 用 CDP 驱动自包含页面：选文件 → 截图 → 切赛道验证重算
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const UDD = path.join(__dirname, '..', 'temp', 'chrome-profile-page');
const PORT = 9336;
const PAGE = path.join(__dirname, '..', 'dist', 'stud_ranker.html').replace(/\\/g, '/');
const CHARA = 'F:/UmaAI_Active/Matsuri_AI/.portable/PluginData/WinSaddleAnalyzer/trained_chara.json';
fs.rmSync(UDD, { recursive: true, force: true });
const proc = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+UDD,'--remote-debugging-port='+PORT,'about:blank'], { stdio:['ignore','ignore','ignore'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitDevtools(){ for(let i=0;i<100;i++){ try{ const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); if(r.ok) return await r.json(); }catch{} await sleep(100);} throw new Error('devtools timeout'); }
function connect(wsUrl){ return new Promise((resolve,reject)=>{ const ws=new WebSocket(wsUrl); ws.onopen=()=>{ let id=0; const pending=new Map(); const listeners=[]; ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){ const p=pending.get(m.id); pending.delete(m.id); m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);} else if(m.method){ for(const l of listeners) l(m);} }; const send=(method,params={},sessionId)=>new Promise((res,rej)=>{ const i=++id; pending.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params,sessionId})); }); resolve({ws,send,on:fn=>listeners.push(fn),close:()=>ws.close()}); }; ws.onerror=()=>reject(new Error('ws fail')); }); }
(async()=>{
  const out = {};
  try{
    const ver = await waitDevtools();
    const b = await connect(ver.webSocketDebuggerUrl);
    const created = await b.send('Target.createTarget',{url:'about:blank'});
    const att = await b.send('Target.attachToTarget',{targetId:created.targetId,flatten:true});
    const sid = att.sessionId; const s = (m,p)=>b.send(m,p,sid);
    await s('Page.enable'); await s('Runtime.enable'); await s('DOM.enable');
    const W = Number(process.env.SHOT_W || 1720);
    await s('Emulation.setDeviceMetricsOverride',{width:W,height:1200,deviceScaleFactor:1,mobile:false});
    const lp = new Promise(res=>{ b.on(m=>{ if(m.method==='Page.loadEventFired'&&m.sessionId===sid) res(true); }); setTimeout(()=>res(false),20000); });
    await s('Page.navigate',{url:'file:///' + PAGE});
    await lp; await sleep(500);
    const ev = async expr => { const r = await s('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true}); return r.exceptionDetails ? { error: r.exceptionDetails.text } : r.result.value; };
    out.title = await ev('document.title');
    out.courseOptions = await ev('Array.from(document.querySelectorAll("#course option")).map(function(o){return o.value;})');
    const root = await s('DOM.getDocument',{depth:1});
    const q = await s('DOM.querySelector',{nodeId: root.root.nodeId, selector: 'input#file'});
    await s('DOM.setFileInputFiles',{nodeId: q.nodeId, files:[CHARA]});
    await sleep(2500);
    out.status1 = await ev('document.getElementById("status").textContent');
    out.rows1 = await ev('document.querySelectorAll("#tbody tr").length');
    out.firstRow = await ev('(function(){var tr=document.querySelector("#tbody tr");return tr?Array.prototype.map.call(tr.children,function(td){return td.className+":"+td.textContent.slice(0,28);}):null;})()');
    out.foldCount = await ev('document.querySelectorAll("details.fold").length');
    const shot1 = await s('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(__dirname,'..','temp','out', process.env.SHOT_NAME || 'page1.png'), Buffer.from(shot1.data,'base64'));
    // 切换赛道与跑法
    await ev('(function(){var e=document.getElementById("course");e.value="tokyo-turf-2400";e.dispatchEvent(new Event("change",{bubbles:true}));var s=document.getElementById("style");s.value="3";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await sleep(800);
    out.status2 = await ev('document.getElementById("status").textContent');
    out.firstName2 = await ev('(function(){var tr=document.querySelector("#tbody tr");return tr?tr.children[2].textContent:null;})()');
    out.saddleDefault = await ev('document.getElementById("minSaddle").value');
    out.statusSaddle20 = await ev('document.getElementById("status").textContent');
    out.rowsSaddle20 = await ev('document.querySelectorAll("#tbody tr").length');
    await ev('(function(){var e=document.getElementById("minSaddle");e.value="";e.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await sleep(600);
    out.statusNoFilter = await ev('document.getElementById("status").textContent');
    await ev('(function(){var e=document.getElementById("minSaddle");e.value="30";e.dispatchEvent(new Event("change",{bubbles:true}));})()');
    await sleep(600);
    out.statusSaddle30 = await ev('document.getElementById("status").textContent');
    const shot2 = await s('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(__dirname,'..','temp','out','page2.png'), Buffer.from(shot2.data,'base64'));
    b.close();
  }catch(e){ out.fatal = e.message; } finally { try{proc.kill();}catch{} }
  console.log(JSON.stringify(out,null,1));
})();