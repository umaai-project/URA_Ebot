
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const UDD = path.join(__dirname, '..', 'temp', 'chrome-profile-shot');
const PORT = 9335;
const target = process.argv[2];
const out = process.argv[3];
fs.rmSync(UDD, { recursive: true, force: true });
const proc = spawn(CHROME, ['--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+UDD,'--remote-debugging-port='+PORT,'--window-size=1720,1400','about:blank'], { stdio:['ignore','pipe','pipe'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitDevtools(){ for(let i=0;i<100;i++){ try{ const r=await fetch('http://127.0.0.1:'+PORT+'/json/version'); if(r.ok) return await r.json(); }catch{} await sleep(100);} throw new Error('devtools timeout'); }
function connect(wsUrl){ return new Promise((resolve,reject)=>{ const ws=new WebSocket(wsUrl); ws.onopen=()=>{ let id=0; const pending=new Map(); const listeners=[]; ws.onmessage=ev=>{ const m=JSON.parse(ev.data); if(m.id&&pending.has(m.id)){ const p=pending.get(m.id); pending.delete(m.id); m.error?p.rej(new Error(JSON.stringify(m.error))):p.res(m.result);} else if(m.method){ for(const l of listeners) l(m);} }; const send=(method,params={},sessionId)=>new Promise((res,rej)=>{ const i=++id; pending.set(i,{res,rej}); ws.send(JSON.stringify({id:i,method,params,sessionId})); }); resolve({ws,send,on:fn=>listeners.push(fn),close:()=>ws.close()}); }; ws.onerror=()=>reject(new Error('ws fail')); }); }
(async()=>{
  try{
    const ver=await waitDevtools();
    const b=await connect(ver.webSocketDebuggerUrl);
    const created=await b.send('Target.createTarget',{url:'about:blank'});
    const att=await b.send('Target.attachToTarget',{targetId:created.targetId,flatten:true});
    const sid=att.sessionId; const s=(m,p)=>b.send(m,p,sid);
    await s('Page.enable'); await s('Runtime.enable');
    await s('Emulation.setDeviceMetricsOverride',{width:1720,height:1400,deviceScaleFactor:1,mobile:false});
    const lp=new Promise(res=>{ b.on(m=>{ if(m.method==='Page.loadEventFired'&&m.sessionId===sid) res(true); }); setTimeout(()=>res(false),20000); });
    await s('Page.navigate',{url:'file:///' + target.replace(/\\/g,'/')});
    await lp; await sleep(800);
    const first = process.env.SHOT_FIRST === '1';
    let h = 1200;
    if (!first) {
      const height = await s('Runtime.evaluate',{expression:'document.body.scrollHeight',returnByValue:true});
      h = Math.min(4000, Math.max(800, height.result.value || 1400));
    }
    await s('Emulation.setDeviceMetricsOverride',{width:1720,height:h,deviceScaleFactor:1,mobile:false});
    await sleep(400);
    let clipParam = undefined;
    if (process.env.SHOT_CLIP) {
      const [x, y, w, h, sc] = process.env.SHOT_CLIP.split(',').map(Number);
      clipParam = { x, y, width: w, height: h, scale: sc || 2 };
    }
    const shot = await s('Page.captureScreenshot', clipParam ? { format: 'png', clip: clipParam } : { format: 'png', captureBeyondViewport: !first });
    fs.writeFileSync(out, Buffer.from(shot.data,'base64'));
    console.log('saved', out, 'height', h);
    b.close();
  }catch(e){ console.error('ERR', e.message); process.exit(1);} finally { try{proc.kill();}catch{} }
})();
