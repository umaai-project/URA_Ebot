// 种马推荐 CLI：读本地 trained_chara.json，按「赛道档位 + 马身收益」给殿堂马打分排序
// 模型复刻站点 STUD_SCORE（shot.html 3285-3405），数据来自 skill_course_factor.br / skill_champion_meeting.br
// 用法：
//   node temp/run_stud_rank.cjs --course nakayama-turf-2500 --style 1 --top 20 --mode track
//   node temp/run_stud_rank.cjs --mode general --top 30
//   node temp/run_stud_rank.cjs --course tokyo-turf-2400 --style 0 --top 40 --html temp/out/stud.html
//   可选：--data <trained_chara.json> --out <csv> --html <html> --json --lowExp 3
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const P = (f) => path.join(ROOT, 'temp', f);
const DATA_DIR = 'F:/UmaAI_Active/Matsuri_AI/.portable';
const CHARA_DEFAULT = DATA_DIR + '/PluginData/WinSaddleAnalyzer/trained_chara.json';

const STYLES = ['逃', '先', '差', '追'];
const STYLE_JP = ['逃げ', '先行', '差し', '追込'];
const FCOLOR = { blue: '#4a93e0', red: '#e2566f', green: '#3aa65f', white: '#8b939c', scenario: '#7b6fd0', awake: '#f08a3c', race: '#c9a227', gene: '#2f9d9d', unknown: '#b0b6bd' };
const FNAME = { blue: '蓝因子', red: '红因子', green: '绿因子', white: '白因子', scenario: '剧本因子', awake: '觉醒因子', race: '比赛因子', gene: '遗传子', unknown: '未识别' };
const FROWS = [['blue', 'red', 'green'], ['scenario', 'race', 'awake'], ['white']];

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

const ARGV = process.argv.slice(2);
const opt = { course: null, style: 1, top: 20, mode: 'track', data: CHARA_DEFAULT, out: null, html: null, json: false, lowExp: PARAM.lowExp };
for (let i = 0; i < ARGV.length; i++) {
  const a = ARGV[i]; const next = () => ARGV[++i];
  if (a === '--course') opt.course = next();
  else if (a === '--style') opt.style = Number(next());
  else if (a === '--top') opt.top = Number(next());
  else if (a === '--mode') opt.mode = next();
  else if (a === '--data') opt.data = next();
  else if (a === '--out') opt.out = next();
  else if (a === '--html') opt.html = next();
  else if (a === '--json') opt.json = true;
  else if (a === '--lowExp') opt.lowExp = Number(next());
  else if (a === '--help' || a === '-h') { console.log('用法见文件头注释'); process.exit(0); }
  else { console.error('未知参数: ' + a); process.exit(2); }
}
if (!Number.isInteger(opt.style) || opt.style < 0 || opt.style > 3) { console.error('--style 需为 0-3'); process.exit(2); }
if (opt.mode !== 'track' && opt.mode !== 'general') { console.error('--mode 需为 track|general'); process.exit(2); }

const rdBr = (f) => JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(f)).toString('utf8').replace(/^\uFEFF/, ''));
const need = (f) => { if (!fs.existsSync(f)) { console.error('缺少输入文件: ' + f); process.exit(2); } };

need(P('out/skill_course_factor.br'));
const coursePkg = rdBr(P('out/skill_course_factor.br'));
need(P('out/skill_champion_meeting.br'));
const champPkg = rdBr(P('out/skill_champion_meeting.br'));
need(DATA_DIR + '/factor_ids.br');
const factorNames = rdBr(DATA_DIR + '/factor_ids.br');
let nameTable = {};
if (fs.existsSync(DATA_DIR + '/names.br')) {
  const raw = rdBr(DATA_DIR + '/names.br');
  for (const x of raw.$values || []) if (x && x.Id != null) nameTable[x.Id] = x;
}
need(opt.data);
const charaList = Object.values(JSON.parse(fs.readFileSync(opt.data, 'utf8')));

const courseIds = coursePkg.meta.upcoming.map((u) => u.courseId);
const cid = opt.course || courseIds[0];
if (!courseIds.includes(cid)) { console.error('未知赛道: ' + cid + '；可选: ' + courseIds.join(', ')); process.exit(2); }
const per = coursePkg.per[cid];
const skillIndex = new Map();
coursePkg.skills.forEach((s, i) => skillIndex.set(s[1], i));
const skillNames = new Map();
coursePkg.skills.forEach((s) => skillNames.set(s[0], s[1]));
const tierOf = (sid, style) => { const i = skillIndex.get(skillNames.get(sid)); if (i == null) return '-'; return per.t[i * 4 + style]; };
const bodyOf = (sid, style) => { const b = champPkg.body[cid] && champPkg.body[cid][style]; return b && Number.isFinite(b[sid]) ? b[sid] : 0; };
const scoreOf = (sid, style) => { const b = champPkg.score[cid] && champPkg.score[cid][style]; return b && Number.isFinite(b[sid]) ? b[sid] : 0; };

const seasonOf = (dateStr) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(dateStr || ''));
  if (!m) return '';
  const mo = Number(m[2]);
  return mo >= 3 && mo <= 5 ? '春' : mo >= 6 && mo <= 8 ? '夏' : mo >= 9 && mo <= 11 ? '秋' : '冬';
};
const upcoming = (coursePkg.meta.upcoming || []).find((u) => u.courseId === cid);
const courseSeason = upcoming ? seasonOf(upcoming.raceDate) : '';
const seasonOk = (sid) => { const s = (coursePkg.seasons || {})[sid]; return !s || !courseSeason || s === courseSeason; };

const bodyDist = [];
for (const sid of Object.keys(champPkg.body[cid][opt.style])) bodyDist.push(champPkg.body[cid][opt.style][sid]);
bodyDist.sort((a, b) => a - b);
const vRef = bodyDist.length ? Math.max(0.5, bodyDist[Math.floor(bodyDist.length * 0.9)]) : 1.2;

const factorMeta = new Map();
for (const [id, name] of Object.entries(factorNames)) {
  const base = String(name).replace(/★+$/, '');
  const star = (String(name).match(/★/g) || []).length || (Number(id) % 10 >= 1 && Number(id) % 10 <= 3 ? Number(id) % 10 : 1);
  let color = coursePkg.factors[base];
  if (!color) color = coursePkg.factors[name];
  const si = skillIndex.has(base) ? coursePkg.skills[skillIndex.get(base)][0] : null;
  factorMeta.set(Number(id), { name, base, star, color: color || 'unknown', skillId: si });
}

const starCoef = (type, st) => PARAM.star[st - 1] * (PARAM.rate[type] || PARAM.rate.white)[st - 1] / PARAM.rate.white[st - 1];
const roleOf = (fi) => (fi === 0 ? 0 : fi % 3 === 0 ? 1 : fi % 3);
const faceW = (fi) => (fi === 0 ? 1 : PARAM.grand);
const q1 = (fi, k, st) => 1 - Math.pow(1 - Math.min(1, ((PARAM.rate[k] || PARAM.rate.white)[st - 1] / 100) * (PARAM.mul[roleOf(fi)] + PARAM.affPlus / 100)), PARAM.events);
const disc = (lv) => { const L = Math.min(5, Math.max(0, lv)); const a = Math.floor(L), b = Math.min(5, a + 1); const hd = [0, 0.10, 0.20, 0.30, 0.35, 0.40]; return hd[a] + (hd[b] - hd[a]) * (L - a); };
const hintFactor = (src) => {
  if (!src.length) return 1;
  const pAny = 1 - src.reduce((m, [fi, k, st]) => m * (1 - q1(fi, k, st)), 1);
  const E = src.reduce((a, [fi, k, st]) => a + q1(fi, k, st) * st, 0);
  const faces = new Set(src.map((x) => x[0])).size;
  const baseLv = q1(0, 'white', 3) * 3, baseAny = q1(0, 'white', 3);
  const f = ((1 - PARAM.anyW) * disc(E) / disc(baseLv) + PARAM.anyW * pAny / Math.max(1e-6, baseAny)) * (1 + PARAM.stackBonus * (faces - 1));
  return Math.max(0.2, f);
};

const dimsOf = () => {
  const m = /-(turf|dirt)-(\d+)/.exec(cid);
  const ground = m[1] === 'turf' ? '芝' : 'ダート';
  const d = Number(m[2]);
  const dist = d <= 1400 ? '短距離' : d <= 1800 ? 'マイル' : d <= 2400 ? '中距離' : '長距離';
  return [['场地', ground], ['距离', dist], ['跑法', STYLE_JP[opt.style]]];
};

function scoreTrack(chara) {
  const faces = [chara, ...(chara.succession_chara_array || [])];
  const W = new Map();
  faces.forEach((f, fi) => {
    for (const it of f.factor_info_array || []) {
      const meta = factorMeta.get(it.factor_id);
      if (!meta || meta.skillId == null) continue;
      if (!seasonOk(meta.skillId)) continue;
      const tier = tierOf(meta.skillId, opt.style);
      const cat = PARAM.cls[tier];
      if (!cat) continue;
      const e = W.get(meta.skillId) || { sid: meta.skillId, tier, cat, vals: [], src: [] };
      e.vals.push(starCoef(meta.color === 'green' ? 'green' : 'white', meta.star) * faceW(fi));
      e.src.push([fi, meta.color === 'green' ? 'green' : 'white', meta.star]);
      W.set(meta.skillId, e);
    }
  });
  let white = 0;
  const detail = [];
  for (const e of W.values()) {
    const v = bodyOf(e.sid, opt.style);
    let rel = Math.max(0, Math.min(PARAM.tierCap, v / vRef));
    if (rel < 1) rel = Math.pow(rel, opt.lowExp);
    const base = PARAM.base[e.cat] * rel;
    const pts = base * hintFactor(e.src);
    white += pts;
    detail.push({ sid: e.sid, name: skillNames.get(e.sid), tier: e.tier, body: +v.toFixed(3), siteScore: scoreOf(e.sid, opt.style), pts: +pts.toFixed(3) });
  }
  const dims = dimsOf();
  let p3 = 1;
  const aptDetail = [];
  for (const [dim, nm] of dims) {
    const src = [];
    faces.forEach((f, fi) => {
      for (const it of f.factor_info_array || []) {
        const meta = factorMeta.get(it.factor_id);
        if (!meta) continue;
        if (meta.color === 'red' && meta.base === nm) src.push([fi, 'red', meta.star]);
        else if (meta.color === 'gene' && meta.base === nm + 'の遺伝子') src.push([fi, 'gene', meta.star]);
      }
    });
    const prob = src.length ? 1 - src.reduce((a, [fi, k, st]) => a * (1 - q1(fi, k, st)), 1) : 0;
    p3 *= prob;
    aptDetail.push({ dim, name: nm, prob: +prob.toFixed(3), pts: 0 });
  }
  for (const x of aptDetail) x.pts = (PARAM.aptW[x.dim] || 0) * x.prob + (PARAM.apt3S * p3) / 3;
  const apt = aptDetail.reduce((a, x) => a + x.pts, 0);
  detail.sort((a, b) => b.siteScore - a.siteScore || b.body - a.body);
  return { total: white + apt, white, apt, aptDetail, detail, hit: detail.length, hitSids: new Set(W.keys()), dimNames: new Set(dims.map((d) => d[1])) };
}

function scoreGeneral(chara) {
  const faces = [chara, ...(chara.succession_chara_array || [])];
  let total = 0, whiteN = 0, whiteStars = 0;
  const kinds = { scenario: 0, awake: 0, race: 0, blue: 0, green: 0, other: 0 };
  faces.forEach((f, fi) => {
    const w = faceW(fi);
    for (const it of f.factor_info_array || []) {
      const meta = factorMeta.get(it.factor_id);
      if (!meta) continue;
      if (meta.color === 'blue') { kinds.blue++; total += w * PARAM.blueUnit * (PARAM.blueStat[meta.star - 1] / PARAM.blueStat[2]) * (PARAM.blueW[meta.base] ?? 0.5) * (fi === 0 ? 1 : PARAM.blueScale.parent); continue; }
      if (meta.color === 'scenario') { kinds.scenario++; total += w * 2; continue; }
      if (meta.color === 'awake') { kinds.awake++; total += w * 1.5; continue; }
      if (meta.color === 'race') { kinds.race++; total += w; continue; }
      if (meta.color === 'green') { kinds.green++; total += w; continue; }
      if (meta.color === 'white' || meta.skillId != null) { whiteN++; whiteStars += meta.star; total += w * (1 + 0.5 * meta.star); continue; }
      kinds.other++;
    }
  });
  const faceHasWhite = faces.map((f) => (f.factor_info_array || []).some((it) => { const mm = factorMeta.get(it.factor_id); return mm && (mm.color === 'white' || mm.skillId != null); }));
  if (faceHasWhite[0] && faceHasWhite.some((x, i) => i > 0 && x)) total += 3;
  return { total, whiteN, whiteStars, kinds, hit: 0, hitSids: new Set(), dimNames: new Set() };
}

function collectFactors(chara, hitSids, dimNames) {
  const faces = [chara, ...(chara.succession_chara_array || [])];
  const out = {};
  faces.forEach((f, fi) => {
    for (const it of f.factor_info_array || []) {
      const meta = factorMeta.get(it.factor_id);
      if (!meta) continue;
      const slot = fi === 0 ? 'self' : 'anc';
      const g = out[meta.color] || (out[meta.color] = { self: new Map(), anc: new Map() });
      const key = String(it.factor_id);
      if (!g[slot].has(key)) {
        const isRed = meta.color === 'red' && dimNames.has(meta.base);
        const isGene = meta.color === 'gene' && dimNames.has(String(meta.base).replace(/の遺伝子$/, ''));
        const tier = meta.skillId != null ? tierOf(meta.skillId, opt.style) : (isRed || isGene ? 'apt' : '');
        const hit = (meta.skillId != null && hitSids.has(meta.skillId)) || isRed || isGene;
        g[slot].set(key, { id: Number(it.factor_id), name: meta.base, star: meta.star, hit, tier });
      }
    }
  });
  return out;
}

const charaName = (c) => {
  const u = nameTable[c.card_id];
  if (!u) return 'card' + c.card_id;
  const b = nameTable[u.CharaId];
  return (b ? b.Name : String(u.CharaId)) + u.Name;
};

const rows = [];
const t0 = Date.now();
for (const c of charaList) {
  const r = opt.mode === 'track' ? scoreTrack(c) : scoreGeneral(c);
  rows.push({ chara: c, res: r });
}
rows.sort((a, b) => b.res.total - a.res.total || b.chara.rank_score - a.chara.rank_score);
const elapsed = Date.now() - t0;
const top = rows.slice(0, opt.top);

const head = ['排名', '推荐分', '评分', '胜鞍', '马娘', '育成日期', '命中技能', '前5技能'];
console.log(head.join('\t'));
for (let i = 0; i < top.length; i++) {
  const { chara: c, res } = top[i];
  const skills = opt.mode === 'track' ? res.detail.slice(0, 5).map((x) => x.name).join(' ') : '';
  console.log([i + 1, res.total.toFixed(1), c.rank_score, (c.win_saddle_id_array || []).length, charaName(c), c.create_time, opt.mode === 'track' ? res.hit : ('白' + res.whiteN), skills].join('\t'));
}
console.log('---');
console.log('赛道=' + cid + ' 跑法=' + STYLES[opt.style] + ' 模式=' + opt.mode + ' 匹数=' + rows.length + ' 用时=' + elapsed + 'ms' + (opt.mode === 'track' ? ' vRef=' + vRef.toFixed(3) : ''));

if (opt.out) {
  const lines = [head.join(',')];
  for (let i = 0; i < top.length; i++) {
    const { chara: c, res } = top[i];
    const skills = opt.mode === 'track' ? res.detail.slice(0, 5).map((x) => x.name).join('|') : '';
    lines.push([i + 1, res.total.toFixed(1), c.rank_score, (c.win_saddle_id_array || []).length, '"' + charaName(c) + '"', c.create_time, opt.mode === 'track' ? res.hit : ('白' + res.whiteN), '"' + skills + '"'].join(','));
  }
  const outPath = path.resolve(opt.out);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, '\uFEFF' + lines.join('\r\n'), 'utf8');
  console.log('csv=' + outPath);
}

if (opt.html) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const blocks = [];
  for (let i = 0; i < top.length; i++) {
    const { chara: c, res } = top[i];
    const fac = collectFactors(c, res.hitSids, res.dimNames);
    const cell = (k) => {
      const g = fac[k];
      if (!g || (!g.self.size && !g.anc.size)) return '<div class="grp g' + k + ' empty"></div>';
      const starGroups = { blue: 1, red: 1, green: 1, scenario: 1 };
      const cnt = starGroups[k]
        ? [...g.self.values(), ...g.anc.values()].reduce((a, x) => a + (x.star || 0), 0) + '★'
        : (g.self.size + g.anc.size);
      const sorted = (m) => [...m.values()].sort((a, b) => a.id - b.id);
      const chunk = (label, m) => m.size ? '<div class="fln"><span class="fw">' + label + '</span>' + sorted(m).map((x) => '<span class="fb f' + k + (x.hit ? ' hit hit' + (x.tier || 'X') : '') + '">' + esc(x.name) + (x.star > 0 ? '<i>' + '★'.repeat(x.star) + '</i>' : '') + '</span>').join('') + '</div>' : '';
      return '<div class="grp g' + k + '"><div class="gl" style="--c:' + FCOLOR[k] + '">' + FNAME[k] + '<b>' + cnt + '</b></div>' + chunk('本体', g.self) + chunk('祖辈', g.anc) + '</div>';
    };
    const rowsHtml = FROWS.map((ks, ri) => '<div class="frow r' + (ri + 1) + '">' + ks.map(cell).join('') + '</div>').join('');
    blocks.push('<tr><td class="rk">' + (i + 1) + '</td><td class="pt">' + res.total.toFixed(1) + '</td><td class="rs">' + c.rank_score + '</td><td class="nm">' + esc(charaName(c)) + '</td><td class="dt">' + esc(String(c.create_time || '').slice(0, 10)) + '</td><td class="fc">' + rowsHtml + '</td></tr>');
  }
  const title = '种马推荐 · ' + (coursePkg.courses.find((x) => x[0] === cid) || [cid, cid])[1] + ' · ' + STYLES[opt.style];
  const html = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>' + esc(title) + '</title><style>',
    ':root{--bd:#dfe3e8;--tx:#1d2329;--mut:#6b7280;--bg:#f4f5f7}',
    '*{box-sizing:border-box}body{margin:0;padding:24px 20px 60px;background:var(--bg);color:var(--tx);font:13px/1.55 "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif}',
    'h1{font-size:20px;margin:0 0 4px}h1 small{font-size:12px;color:var(--mut);font-weight:400;margin-left:8px}',
    '.wrap{max-width:1680px;margin:0 auto}table{width:100%;border-collapse:separate;border-spacing:0 8px}',
    'thead th{position:sticky;top:0;background:var(--bg);z-index:2;font-size:12px;color:var(--mut);text-align:left;padding:6px 10px;border-bottom:1px solid var(--bd);white-space:nowrap}',
    'tbody tr{background:#fff;box-shadow:0 1px 2px rgba(16,24,40,.06)}',
    'td{padding:10px;vertical-align:top;border-top:1px solid #eef0f3;border-bottom:1px solid #eef0f3}td:first-child{border-left:1px solid #eef0f3;border-radius:12px 0 0 12px}td:last-child{border-right:1px solid #eef0f3;border-radius:0 12px 12px 0}',
    '.rk{width:44px;font-size:18px;font-weight:800;color:#9aa1a8;text-align:center}tbody tr:nth-child(1) .rk{color:#d9480f}tbody tr:nth-child(2) .rk{color:#c07c00}tbody tr:nth-child(3) .rk{color:#8a6d00}',
    '.pt{width:76px;font-size:20px;font-weight:800;color:#1c7ed6;text-align:right;font-variant-numeric:tabular-nums}.rs{width:70px;color:var(--mut);text-align:right;font-variant-numeric:tabular-nums}',
    '.nm{width:230px;font-size:13.5px;font-weight:600;line-height:1.45}',
    '.dt{width:92px;color:var(--mut);font-size:12px;white-space:nowrap}',
    '.fc{display:flex;flex-direction:column;gap:7px}',
    '.frow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px 16px;align-items:start}',
    '.frow.r3{grid-template-columns:1fr}',
    '.grp{min-width:0}',
    '.gl{font-size:11.5px;font-weight:700;color:var(--c);border-left:3px solid var(--c);padding-left:6px;margin-bottom:3px}',
    '.fln{display:flex;flex-wrap:wrap;gap:3px;align-items:flex-start;margin-bottom:3px}.fw{flex:none;width:28px;font-size:10.5px;color:#9aa1a8;padding-top:2px}',
    '.fb{display:inline-block;border:1px solid var(--c);border-radius:4px;padding:0 4px;font-size:10.5px;line-height:1.5;background:#fff;white-space:nowrap}',
    '.fb i{font-style:normal;font-size:8.5px;margin-left:1px;letter-spacing:-.5px;opacity:.85}',
    '.fb.hit{border-width:2px;font-weight:800}',
    '.hitS{background:#ffd43b}.hitA{background:#a5c8ff}.hitB{background:#a8e6b8}.hitC{background:#d8dde3}.hitapt{background:#8fd7f6}.hitX{background:#ffd43b}',
    '.gl b{font-weight:700;color:#9aa1a8;margin-left:5px;font-size:10.5px}',
    '.lgd{font-size:11.5px;color:var(--mut);margin:2px 0 8px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
    '.lgd .sw{display:inline-block;border:1px solid #c9ced4;border-radius:4px;padding:0 7px;font-style:normal;font-size:10.5px;color:#374151}',
    '.fblue{--c:#4a93e0}.fred{--c:#e2566f}.fgreen{--c:#3aa65f}.fwhite{--c:#8b939c}.fscenario{--c:#7b6fd0}.fawake{--c:#f08a3c}.frace{--c:#c9a227}.fgene{--c:#2f9d9d}.funknown{--c:#b0b6bd}',
    '</style></head><body><div class="wrap">',
    '<h1>' + esc(title) + '<small>Ebot v' + esc(champPkg.meta.sourceVersion || '') + ' · 时长口径：马身/默认面板 · 生成 ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + '</small></h1>',
    '<div class="lgd"><span>命中评级</span><i class="sw hitS">S</i><i class="sw hitA">A</i><i class="sw hitB">B</i><i class="sw hitC">C</i><i class="sw hitapt">适性</i><span>· 未命中的只描类别外框</span></div>',
    '<table><thead><tr><th>#</th><th class="pt">推荐分</th><th class="rs">评分</th><th>马娘</th><th>育成日期</th><th>因子（本体 / 祖辈）</th></tr></thead><tbody>',
    blocks.join(''),
    '</tbody></table></div></body></html>'
  ].join('');
  const htmlPath = path.resolve(opt.html);
  fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
  fs.writeFileSync(htmlPath, html, 'utf8');
  console.log('html=' + htmlPath + ' bytes=' + html.length);
}
if (opt.json) console.log(JSON.stringify(top.map((x) => ({ rank: x.chara.rank_score, name: charaName(x.chara), total: +x.res.total.toFixed(2) })), null, 1));