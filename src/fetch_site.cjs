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
  console.log('stud.html 引用 ' + srcs.length + ' 个 img/x 脚本：' + srcs.map((s) => s.split('/').pop()).join(', '));

  const picked = {};
  const thisRound = new Set();
  for (const s of srcs) {
    const txt = await get(BASE + s);
    const file = s.split('/').pop();
    const m = /\["([A-Za-z0-9_]+)"\]\s*=/.exec(txt);
    if (!m) { console.log('  跳过 ' + file + '（没有 EBD["key"]= 结构）'); continue; }
    const key = m[1];
    thisRound.add(file);
    fs.writeFileSync(path.join(WEB, file), txt);
    if (!picked[key]) picked[key] = file;
  }
  for (const need of ['spData', 'spData2', 'spFac']) if (!picked[need]) die('未找到 ' + need + '（站点结构可能变了）');

  // 清掉上一轮留下、这轮已不在页面里的 hash 脚本，避免旧数据混用
  for (const f of fs.readdirSync(WEB)) {
    if (/^d[a-z0-9]{8,}\.js$/.test(f) && !thisRound.has(f)) { fs.rmSync(path.join(WEB, f), { force: true }); console.log('  清理旧脚本 ' + f); }
  }

  const sp = evalEbd(path.join(WEB, picked.spData)).spData;
  if (!sp || !sp.per || !sp.skills || !sp.courses || !sp.up) die('spData 结构不符：缺 per/skills/courses/up');
  const facRaw = evalEbd(path.join(WEB, picked.spFac)).spFac;
  if (!facRaw || !facRaw.f) die('spFac 结构不符：缺 f');
  const sp2 = evalEbd(path.join(WEB, picked.spData2));
  if (!sp2.spData2) die('spData2 结构不符');
  const fac = {};
  for (const [name, v] of Object.entries(facRaw.f)) fac[name] = Array.isArray(v) ? v[0] : v;
  for (const name of Object.keys(facRaw.g || {})) fac[name] = 'green';
  Object.assign(fac, FIXED_FAC);

  const dbSim = extractJson(db, 'dbSim');
  if (!dbSim) die('database.html 没有 dbSim');
  fs.writeFileSync(path.join(WEB, 'db_sim.json'), JSON.stringify(dbSim));

  // 技能赛季：dbCore.skills[i][9] 形如「春天 / 夏天 / 秋天 / 冬天」，其余为空
  const dbCore = extractJson(db, 'dbCore');
  const seasons = {};
  for (const s of (dbCore && dbCore.skills) || []) {
    const raw = String(s[9] || '');
    const m = /[春夏秋冬]/.exec(raw);
    if (m) seasons[s[0]] = m[0];
  }

  const manifest = {
    fetchedAt: new Date().toISOString(),
    version: sp.v,
    files: picked,
    fac,
    seasons,
    counts: { courses: sp.courses.length, skills: sp.skills.length, per: Object.keys(sp.per).length, fac: Object.keys(fac).length, dbSimCrs: Object.keys(dbSim.crs || {}).length },
  };
  fs.writeFileSync(path.join(WEB, 'manifest.json'), JSON.stringify(manifest));
  console.log('fetched version=' + sp.v + ' scripts=' + JSON.stringify(picked) + ' fac=' + Object.keys(fac).length + ' courses=' + sp.courses.length + ' per=' + Object.keys(sp.per).length + ' seasons=' + Object.keys(seasons).length);
})();