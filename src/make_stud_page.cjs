// 生成自包含的种马推荐页面：内嵌 Ebot 参考数据（档位/马身/评分）+ 因子名表 + 马娘名表
// 输出：temp/out/stud_ranker.html（单文件，打开后选 trained_chara.json 即算）
// 用法：node temp/make_stud_page.cjs
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'temp', 'out');
const DIST = path.join(ROOT, 'dist');
const DATA_DIR = 'F:/UmaAI_Active/Matsuri_AI/.portable';

const rdBr = (f) => JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(f)).toString('utf8').replace(/^\uFEFF/, ''));
const need = (f) => { if (!fs.existsSync(f)) { console.error('缺少输入: ' + f); process.exit(2); } };

function renderPage(DATA) {
const css = fs.readFileSync(path.join(__dirname, 'stud_app.css'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, 'stud_app.js'), 'utf8');

const NOTE = [
  '<p><b>数据来源</b>：技能档位、期望马身、站点评分取自 <a href="https://www.shadysidedev.cn/stud.html" target="_blank" rel="noreferrer">Ebot 种马工具</a>（shadysidedev.cn）' + DATA.meta.sourceVersion + '；种马因子与技能来自小黑板（URA 插件）导出的 trained_chara.json。</p>',
  '<p><b>算法</b>：复刻 Ebot 种马工具 STUD_SCORE 的三面评分（自身权重 1、亲祖 0.6），收益取该赛道跑法的期望马身，适性单独计分。</p>',
  '<p><b>口径</b>：网站种马工具不包含绿因子（继承固有）推荐；季节技能（春/夏/秋/冬）按赛道赛事日期自动过滤，非当季不计分。</p>',
  '<p><b>更新</b>：站点版本或小黑板数据变化后必须重新生成本页，禁止新旧口径混用。命令：build_course_factor.cjs → build_champion_meeting.cjs --fetch → make_stud_page.cjs。</p>',
].join('');

const json = JSON.stringify(DATA).replace(/</g, '\\u003c');
const p2 = (n) => String(n).padStart(2, '0');
const now = new Date();
const stamp = now.getFullYear() + '-' + p2(now.getMonth() + 1) + '-' + p2(now.getDate()) + ' ' + p2(now.getHours()) + ':' + p2(now.getMinutes());
const title = '种马推荐 · ' + DATA.meta.sourceVersion + ' · 打包 ' + stamp;
return [
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  '<title>' + title + '</title><style>', css, '</style></head><body><div class="wrap">',
  '<header><div>',
  '<h1>种马推荐<small>' + DATA.meta.sourceVersion + ' · 打包 ' + stamp + '</small></h1>',
  '<div class="bar">',
  '<label>种马信息<input type="file" id="file" accept=".json"></label>',
  '<label>比赛<select id="course"></select></label>',
  '<label>跑法<select id="style"></select></label>',
  '<label>评分口径<select id="scoreScope"><option value="all">本体+祖辈</option><option value="self">只看本体</option><option value="anc">只看祖辈</option></select></label>',
  '<label class="ck"><input type="checkbox" id="noApt"> 适性不计分</label>',
  '<details class="catp" id="catp"><summary id="catSum">技能类别：全部</summary><div class="catbox"><div class="catgrid" id="catbox"></div><div class="catbtns"><button type="button" id="catAll">全选</button><button type="button" id="catNone">全不选</button></div></div></details>',
  '<label>显示<input type="number" id="top" value="20" min="1" max="302"></label>',
  '<label>最低胜鞍<input type="number" id="minSaddle" value="20" min="0" placeholder="不限"></label>',
  '<span id="status">待选择种马信息文件</span>',
  '<a id="forget" href="#" class="lnk">清除记录</a>',
  '</div>',
  '<div class="hint">种马信息在小黑板数据目录下：<code>PluginData/WinSaddleAnalyzer/trained_chara.json</code>（小黑板设置里可查看数据目录）</div>',
  '</div>',
  '<aside class="note">' + NOTE + '</aside></header>',
  '<div class="lgd"><span>命中评级</span><i class="sw hitS">S</i><i class="sw hitA">A</i><i class="sw hitB">B</i><i class="sw hitC">C</i><i class="sw hitapt">适性</i><span>· 未命中只描类别外框</span></div>',
  '<div id="empty">先选小黑板数据目录下的 PluginData/WinSaddleAnalyzer/trained_chara.json，页面会自动计算；之后换比赛、换跑法都会立即重算。</div>',
  '<table><thead><tr><th>#</th><th class="pt">推荐分</th><th>马娘 - 育成日期</th><th class="rs">评分</th><th class="sa">胜鞍</th><th class="fcth"><div class="fcthrow"><span>因子（本体 / 祖辈）</span><span class="thfilter"><label>红因子<select id="fRed"></select><select id="fRedScope" class="sc" title="红因子筛选位置"></select></label><label>蓝因子<select id="fBlue"></select><select id="fBlueScope" class="sc" title="蓝因子筛选位置"></select></label></span></div></th></tr></thead><tbody id="tbody"></tbody></table>',
  '</div><script>window.__STUD_DATA__ = ' + json + ';</script><script>', js, '</script></body></html>'
].join('');

}

function main() {
need(path.join(OUT, 'skill_course_factor.br'));
need(path.join(OUT, 'skill_champion_meeting.br'));
need(DATA_DIR + '/factor_ids.br');
need(DATA_DIR + '/names.br');
need(path.join(__dirname, 'stud_app.css'));
need(path.join(__dirname, 'stud_app.js'));

const course = rdBr(path.join(OUT, 'skill_course_factor.br'));
const champ = rdBr(path.join(OUT, 'skill_champion_meeting.br'));
const factorIds = rdBr(DATA_DIR + '/factor_ids.br');
const namesRaw = rdBr(DATA_DIR + '/names.br');

const names = {};
for (const x of namesRaw.$values || []) {
  if (!x || x.Id == null) continue;
  names[x.Id] = { Id: x.Id, CharaId: x.CharaId, Name: x.Name, Nickname: x.Nickname };
}

const PARAM = {
  cls: { S: 'key', A: 'mid', B: 'mid', C: 'low' },
  base: { key: 3, mid: 2, low: 1 },
  star: [0.5, 1, 1.5],
  rate: { white: [3, 6, 9], green: [5, 10, 15], red: [2, 3, 5], gene: [2, 3, 5], scenario: [3, 6, 9], awake: [3, 6, 9], race: [1, 2, 3], blue: [3, 6, 9] },
  mul: [2.98, 1.66, 1.66], events: 2, affPlus: 10, anyW: 0.35, stackBonus: 0.15,
  grand: 0.6, tierCap: 1.4, lowExp: 3, refPt: 180,
  aptW: { 场地: 20, 距离: 45, 跑法: 30 }, apt3S: 20,
  blueUnit: 2, blueStat: [5, 12, 21], blueScale: { parent: 0.3, grand: 1 },
  blueW: { スピード: 1, スタミナ: 0.8, パワー: 0.7, 根性: 0.3, 賢さ: 0.5 },
};

const DATA = {
  meta: { sourceVersion: champ.meta.sourceVersion, engineHash: champ.meta.engineHash, builtAt: champ.meta.builtAt },
  param: PARAM,
  courses: course.courses,
  upcoming: course.meta.upcoming,
  skills: course.skills,
  per: course.per,
  gates: course.gates,
  factors: course.factors,
  seasons: course.seasons || {},
  body: champ.body,
  score: champ.score,
  factorIds: factorIds,
  names: names,
};

  const html = renderPage(DATA);
const outPath = path.join(DIST, 'stud_ranker.html');
fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');

// 按日期留一份归档副本，方便按当期大赛归档发布（同日多次打包覆盖当天）
const d = new Date();
const p2 = (n) => String(n).padStart(2, '0');
const dateTag = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate());
const archivePath = path.join(DIST, 'stud_ranker_' + dateTag + '.html');
fs.writeFileSync(archivePath, html, 'utf8');

const size = fs.statSync(outPath).size;
const rows = Object.keys(champ.body).length;
console.log('out=' + outPath + ' archive=' + path.basename(archivePath) + ' bytes=' + size + ' courses=' + course.courses.length + ' skills=' + course.skills.length + ' factors=' + Object.keys(factorIds).length + ' names=' + Object.keys(names).length + ' version=' + champ.meta.sourceVersion);}

if (require.main === module) main();
module.exports = { renderPage };
