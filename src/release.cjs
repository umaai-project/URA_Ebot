// src/release.cjs —— 一键生成发布包：抓站点 → 两个数据包 → 页面 → dist/
// 用法：node src/release.cjs（默认先抓站点最新数据）
//       node src/release.cjs --no-fetch（仅调试：用 temp/web 旧数据，不得用于正式发布）
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = __dirname;
const DIST = path.join(ROOT, 'dist');
const args = new Set(process.argv.slice(2));
const noFetch = args.has('--no-fetch');
if (args.has('--fetch')) console.warn('[提示] --fetch 已是默认行为，可省略');
if (noFetch) console.warn('[警告] --no-fetch：使用 temp/web 旧数据，仅限调试，不得用于正式发布');

const run = (file, argv) => {
  console.log('> node src/' + file + (argv && argv.length ? ' ' + argv.join(' ') : ''));
  execFileSync(process.execPath, [path.join(SRC, file)].concat(argv || []), { stdio: 'inherit', cwd: ROOT });
};

if (!noFetch) run('fetch_site.cjs');
run('build_course_factor.cjs');
run('build_champion_meeting.cjs', noFetch ? [] : ['--fetch']);
run('make_stud_page.cjs');

fs.mkdirSync(DIST, { recursive: true });
fs.copyFileSync(path.join(SRC, '使用说明.txt'), path.join(DIST, '使用说明.txt'));

const html = fs.statSync(path.join(DIST, 'stud_ranker.html'));
const txt = fs.statSync(path.join(DIST, '使用说明.txt'));
console.log('dist ready: stud_ranker.html ' + html.size + ' B, 使用说明.txt ' + txt.size + ' B');
