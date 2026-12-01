// src/fetch_site.cjs —— 抓站点页面与数据脚本，生成 temp/web 与 manifest.json
// 站点脚本名带 hash 会随版本变化，这里按内容特征（EBD["key"]=）认领，不写死文件名
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const WEB = path.join(ROOT, 'temp', 'web');
const FIXED_FAC = {
  スピード: 'blue', スタミナ: 'blue', パワー: 'blue', 根性: 'blue', 賢さ: 'blue',
  芝: 'red', ダート: 'red', 短距離: 'red', マイル: 'red', 中距離: 'red', 長距離: 'red',
  逃げ: 'red', 先行: 'red', 差し: 'red', 追込: 'red',
  芝の遺伝子: 'gene', ダートの遺伝子: 'gene', 短距離の遺伝子: 'gene', マイルの遺伝子: 'gene',
  中距離の遺伝子: 'gene', 長距離の遺伝子: 'gene', 逃げの遺伝子: 'gene', 先行の遺伝子: 'gene',
  差しの遺伝子: 'gene', 追込の遺伝子: 'gene',
};

const BASE = 'https://www.shadysidedev.cn/';

function die(msg) { console.error(msg); process.exit(2); }
async function get(url) {
  const res = await fetch(url);
  if (!res.ok) die('HTTP ' + res.status + ' ' + url);
  return await res.text();
}
function extractJson(html, id) {
  const re = new RegExp('<script type="application/json" id="' + id + '">([\\s\\S]*?)</script>');
  const m = re.exec(html);
  if (!m) return null;
  return JSON.parse(m[1]);
}
function evalEbd(file) {
  const sb = { console }; sb.self = sb; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(file, 'utf8'), sb, { timeout: 120000 });
  return sb.EBD || {};
}

(async () => {
  fs.mkdirSync(WEB, { recursive: true });
  const stud = await get(BASE + 'stud.html');
  const shot = await get(BASE + 'shot.html');
  const db = await get(BASE + 'database.html');
  fs.writeFileSync(path.join(WEB, 'stud.html'), stud);
  fs.writeFileSync(path.join(WEB, 'shot.html'), shot);
  fs.writeFileSync(path.join(WEB, 'database.html'), db);

  const srcs = [...new Set([...stud.matchAll(/src="([^"]+\.js[^"]*)"/g)].map((m) => m[1]))].filter((s) => /^img\/x\//.test(s));
  if (!srcs.length) die('stud.html 里没有 img/x/*.js，站点结构可能变了');
  const picked = {};
  const fetched = [];
  for (const s of srcs) {
    const txt = await get(BASE + s);
    const m = /\["([A-Za-z0-9_]+)"\]\s*=/.exec(txt);
    if (!m) continue;
    const key = m[1];
    const file = s.split('/').pop();
    fs.writeFileSync(path.join(WEB, file), txt);
    if (!picked[key]) { picked[key] = file; fetched.push(key); }
  }
  for (const need of ['spData', 'spData2', 'spFac']) if (!picked[need]) die('未找到 ' + need + '（站点结构可能变了）');

  const sp = evalEbd(path.join(WEB, picked.spData)).spData;
  if (!sp || !sp.per || !sp.skills) die('spData 结构不符：缺 per/skills');
  const facRaw = evalEbd(path.join(WEB, picked.spFac)).spFac;
  if (!facRaw || !facRaw.f) die('spFac 结构不符：缺 f');
  const fac = {};
  for (const [name, v] of Object.entries(facRaw.f)) fac[name] = Array.isArray(v) ? v[0] : v;
  for (const name of Object.keys(facRaw.g || {})) fac[name] = 'green';
  Object.assign(fac, FIXED_FAC);

  const dbSim = extractJson(db, 'dbSim');
  if (!dbSim) die('database.html 没有 dbSim');
  fs.writeFileSync(path.join(WEB, 'db_sim.json'), JSON.stringify(dbSim));

  const manifest = {
    fetchedAt: new Date().toISOString(),
    version: sp.v,
    files: picked,
    fac,
    counts: { courses: sp.courses.length, skills: sp.skills.length, per: Object.keys(sp.per).length, fac: Object.keys(fac).length, dbSimCrs: Object.keys(dbSim.crs || {}).length },
  };
  fs.writeFileSync(path.join(WEB, 'manifest.json'), JSON.stringify(manifest));
  console.log('fetched version=' + sp.v + ' scripts=' + JSON.stringify(picked) + ' fac=' + Object.keys(fac).length + ' courses=' + sp.courses.length + ' per=' + Object.keys(sp.per).length);
})();