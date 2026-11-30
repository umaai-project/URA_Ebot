
// 构建 skill_champion_meeting.br：站点预计算的「每赛道×跑法×技能」评分/马身/浮动
// 输入：temp/web/db-<courseId>.js（JSONP，window.__dbc(cid,{...})）
//        temp/out/skill_course_factor.br（取最近大赛赛道清单与版本）
// 输出：temp/out/skill_champion_meeting.br
// 用法：node temp/build_champion_meeting.cjs [--fetch] [--json]
const fs = require('fs');
const zlib = require('zlib');
const crypto = require('crypto');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TEMP = path.join(ROOT, 'temp');
const p = (f) => path.join(TEMP, f);
const STYLES = ['逃', '先', '差', '追'];
const n36 = (x, k) => (x === undefined || x === '' ? NaN : parseInt(x, 36) / k);

const ARGS = new Set(process.argv.slice(2));
const doFetch = ARGS.has('--fetch');
const emitJson = ARGS.has('--json');

function die(code, msg) { console.error(msg); process.exit(code); }

// 1) 课程清单以 skill_course_factor.br 为准（两包必须同源同版本）
if (!fs.existsSync(p('out/skill_course_factor.br'))) die(2, '缺少 out/skill_course_factor.br，先跑 build_course_factor.cjs');
const coursePkg = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(p('out/skill_course_factor.br'))).toString('utf8'));
if (!coursePkg.meta || coursePkg.meta.kind !== 'skill_course_factor') die(3, 'skill_course_factor.br 的 meta.kind 不符');
const cids = coursePkg.meta.upcoming.map((u) => u.courseId);
const version = coursePkg.meta.sourceVersion;
if (!cids.length) die(4, 'upcoming 为空，无法确定大赛赛道');

// 2) 抓取（可选）
async function fetchOne(cid) {
  const url = 'https://www.shadysidedev.cn/db/' + cid + '.js';
  const { Agent, setGlobalDispatcher } = require('undici');
  setGlobalDispatcher(new Agent({ connect: { rejectUnauthorized: false } }));
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
  const txt = await res.text();
  fs.writeFileSync(p('web/db-' + cid + '.js'), txt);
  return txt;
}

// 3) 解析 JSONP
function parseDb(txt, expectCid) {
  const i = txt.lastIndexOf('window.__dbc(');
  if (i < 0) throw new Error('没有 window.__dbc( 标记');
  const rest = txt.slice(i + 'window.__dbc('.length);
  const comma = rest.indexOf(',');
  if (comma < 0) throw new Error('JSONP 参数分隔符缺失');
  const cid = JSON.parse(rest.slice(0, comma).trim());
  if (cid !== expectCid) throw new Error('courseId 不匹配: 文件内 ' + cid + ' 期望 ' + expectCid);
  let body = rest.slice(comma + 1).trim().replace(/\)\s*;?\s*$/, '');
  let data;
  try { data = JSON.parse(body); } catch (e) { throw new Error('JSON 解析失败: ' + e.message); }
  if (!data || typeof data !== 'object') throw new Error('数据不是对象');
  return data;
}

(async () => {
  const raw = {};        // cid -> 原始对象
  const fetchedAt = {};
  for (const cid of cids) {
    const file = p('web/db-' + cid + '.js');
    let txt;
    if (doFetch) {
      txt = await fetchOne(cid);
      fetchedAt[cid] = new Date().toISOString();
    } else {
      if (!fs.existsSync(file)) die(5, '缺少输入文件: ' + file + '（先跑 node temp/build_champion_meeting.cjs --fetch）');
      txt = fs.readFileSync(file, 'utf8');
      fetchedAt[cid] = new Date(fs.statSync(file).mtime).toISOString();
    }
    try { raw[cid] = parseDb(txt, cid); } catch (e) { die(6, cid + ': ' + e.message); }
  }

  // 4) 结构校验：每列 4 值、36 进制可解、技能数一致
  const skillSets = [];
  const body = {}, score = {}, range = {};
  for (const cid of cids) {
    const D = raw[cid];
    const ids = Object.keys(D);
    if (ids.length < 500) die(7, cid + ': 技能数异常少 (' + ids.length + ')，疑似抓到错误页面');
    skillSets.push(ids.length);
    body[cid] = {}; score[cid] = {}; range[cid] = {};
    for (let s = 0; s < 4; s++) { body[cid][s] = {}; score[cid][s] = {}; range[cid][s] = {}; }
    for (const id of ids) {
      const r = D[id];
      if (!Array.isArray(r) || r.length < 5) die(8, cid + '/' + id + ': 记录结构异常');
      const sc = String(r[0] || '').split(',');
      const ln = String(r[1] || '').split(',');
      const rg = String(r[2] || '');
      if (sc.length !== 4 || ln.length !== 4) die(9, cid + '/' + id + ': 列数不是 4（评分 ' + sc.length + '、马身 ' + ln.length + '）');
      for (let s = 0; s < 4; s++) {
        const sv = n36(sc[s], 10), lv = n36(ln[s], 100);
        if (ln[s] !== '' && !Number.isFinite(lv)) die(10, cid + '/' + id + '/style' + s + ': 马身无法解码 (' + ln[s] + ')');
        if (sc[s] !== '' && !Number.isFinite(sv)) die(11, cid + '/' + id + '/style' + s + ': 评分无法解码 (' + sc[s] + ')');
        if (Number.isFinite(lv)) body[cid][s][id] = lv;
        if (Number.isFinite(sv)) score[cid][s][id] = sv;
      }
      if (rg) {
        const parts = rg.split(',');
        if (parts.length !== 4) die(12, cid + '/' + id + ': 浮动列数不是 4');
        for (let s = 0; s < 4; s++) {
          if (!parts[s]) continue;
          const [lo, hi] = parts[s].split(':').map((x) => n36(x, 100));
          if (!Number.isFinite(lo) || !Number.isFinite(hi)) die(13, cid + '/' + id + '/style' + s + ': 浮动无法解码 (' + parts[s] + ')');
          range[cid][s][id] = [lo, hi];
        }
      }
    }
  }
  const n0 = skillSets[0];
  if (skillSets.some((n) => n !== n0)) die(14, '各赛道技能数不一致: ' + JSON.stringify(skillSets));

  // 5) 打包
  const engineHash = 'sha256:' + crypto.createHash('sha256')
    .update(cids.map((c) => fs.readFileSync(p('web/db-' + c + '.js'))).join('\n')).digest('hex').slice(0, 32);

  const pkg = {
    meta: {
      schema: 1,
      kind: 'skill_champion_meeting',
      sourceVersion: version,
      engineHash,
      builtAt: new Date().toISOString(),
      fetchedAt,
      sourceUrls: cids.map((c) => 'https://www.shadysidedev.cn/db/' + c + '.js'),
      courses: cids,
      styles: STYLES,
      panel: { sp: 2200, po: 1700, gu: 1200, wi: 1600, st: 'perCourse' },
      fixes: { going: '良', mood: 0, moodLabel: '绝好调', dist: 'S', grd: 'A', corr: 'max', pdm: true, pdmRel: true, env: false, green: 0, gsk: false },
      unit: { body: '马身', score: '站点评分', range: '马身浮动 [下限,上限]' },
      encoding: '36进制：评分/10，马身/100，空串=NaN',
      zeroMeans: '该跑法下技能无收益或开不出来（站点口径）',
      note: '只含站点「最近大赛」赛道；key 缺失=站点该赛道无此技能数据'
    },
    courses: coursePkg.courses,
    body, score, range
  };

  const json = JSON.stringify(pkg);
  const br = zlib.brotliCompressSync(Buffer.from(json, 'utf8'), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
  fs.mkdirSync(p('out'), { recursive: true });
  fs.writeFileSync(p('out/skill_champion_meeting.br'), br);
  if (emitJson) fs.writeFileSync(p('out/skill_champion_meeting.json'), json);

  // 6) 自检：回读 + 抽样重算
  const back = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(p('out/skill_champion_meeting.br'))).toString('utf8'));
  let cells = 0, ok = true;
  for (const cid of cids) {
    for (let s = 0; s < 4; s++) {
      const b = back.body[cid][s];
      cells += Object.keys(b).length;
      if (Object.keys(b).length !== n0) ok = false;
    }
  }
  let checked = 0;
  for (const cid of cids) {
    const ids = Object.keys(raw[cid]).slice(0, 5);
    for (const id of ids) {
      for (let s = 0; s < 4; s++) {
        const expect = n36(String(raw[cid][id][1]).split(',')[s], 100);
        const got = back.body[cid][s][id];
        if (Number.isFinite(expect) !== Number.isFinite(got) || (Number.isFinite(expect) && Math.abs(expect - got) > 1e-9)) ok = false;
        checked++;
      }
    }
  }
  if (!ok) die(15, '自检失败');
  console.log('courses=' + cids.length + ' styles=4 skills=' + n0 + ' cells=' + cells + ' json=' + json.length + 'B br=' + br.length + 'B version=' + version + ' sampled=' + checked + ' selfcheck=OK');
})();
