// 构建 skill_course_factor.br：只含站点"最近大赛"赛道的技能档位表
// 输入：temp/web/d11srt031zq9.js (EBD.spData)、temp/web/shot_data.json (fac/inhIds)、temp/web/db_sim.json (ref)
// 输出：temp/out/skill_course_factor.br
const fs = require('fs');
const zlib = require('zlib');
const vm = require('vm');
const crypto = require('crypto');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TEMP = path.join(ROOT, 'temp');
const p = (f) => path.join(TEMP, f);
const need = (f) => { if (!fs.existsSync(p(f))) { console.error('缺少输入文件: ' + p(f)); process.exit(2); } };

need('web/manifest.json'); need('web/db_sim.json');

const man = JSON.parse(fs.readFileSync(p('web/manifest.json'), 'utf8'));
if (!man.files || !man.files.spData) { console.error('manifest.json 缺少 files.spData，先跑 node src/fetch_site.cjs'); process.exit(2); }
const spSrc = fs.readFileSync(p('web/' + man.files.spData), 'utf8');
const sb = { console }; sb.self = sb;
vm.createContext(sb);
vm.runInContext(spSrc, sb, { timeout: 120000 });
const sp = sb.EBD.spData;
const fac = man.fac || {};
const ref = JSON.parse(fs.readFileSync(p('web/db_sim.json'), 'utf8')).ref || {};

const keep = sp.up.map((u) => u[0]);
const courses = sp.courses.filter((c) => keep.includes(c[0]));
const missing = keep.filter((k) => !courses.some((c) => c[0] === k) || !sp.per[k]);
if (missing.length) { console.error('up 中的赛道缺少 per/courses: ' + missing.join(', ')); process.exit(3); }

const per = {};
for (const c of keep) per[c] = sp.per[c];
const factors = fac;

const pkg = {
  meta: {
    schema: 1,
    kind: 'skill_course_factor',
    sourceVersion: sp.v,
    builtAt: new Date().toISOString(),
    sourceHash: crypto.createHash('sha256').update(spSrc).digest('hex').slice(0, 16),
    upcoming: sp.up.map((u) => ({ courseId: u[0], meeting: u[1], raceDate: u[2], entryDate: u[3], kind: u[4], ref: ref[u[0]] ?? null })),
    note: '只包含最近大赛赛道；per.t/k/r 为 457 技能×4 跑法'
  },
  courses, skills: sp.skills, per, gates: sp.gates, inhIds: man.inhIds || [], factors,
  seasons: man.seasons || {}
};

const json = JSON.stringify(pkg);
const br = zlib.brotliCompressSync(Buffer.from(json, 'utf8'), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
fs.mkdirSync(p('out'), { recursive: true });
fs.writeFileSync(p('out/skill_course_factor.br'), br);

// 自检
const back = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(p('out/skill_course_factor.br'))).toString('utf8'));
const ok = back.courses.length === keep.length && Object.keys(back.per).length === keep.length
  && keep.every((k) => back.per[k].t.length === 1828);
console.log('courses=' + back.courses.length + ' json=' + json.length + 'B br=' + br.length + 'B version=' + back.meta.sourceVersion + ' selfcheck=' + (ok ? 'OK' : 'FAIL'));
if (!ok) process.exit(4);
