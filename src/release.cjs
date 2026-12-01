// src/release.cjs —— 一键生成发布包：两个数据包 → 页面 → dist/
// 用法：node src/release.cjs [--fetch]（--fetch 会先重抓站点马身 JSONP）
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = __dirname;
const DIST = path.join(ROOT, 'dist');
const fetch = new Set(process.argv.slice(2)).has('--fetch');

const run = (file, args) => {
  console.log('> node src/' + file + (args && args.length ? ' ' + args.join(' ') : ''));
  execFileSync(process.execPath, [path.join(SRC, file)].concat(args || []), { stdio: 'inherit', cwd: ROOT });
};

if (fetch) run('fetch_site.cjs');
run('build_course_factor.cjs');
run('build_champion_meeting.cjs', fetch ? ['--fetch'] : []);
run('make_stud_page.cjs');

fs.mkdirSync(DIST, { recursive: true });
fs.copyFileSync(path.join(SRC, '使用说明.txt'), path.join(DIST, '使用说明.txt'));

const html = fs.statSync(path.join(DIST, 'stud_ranker.html'));
const txt = fs.statSync(path.join(DIST, '使用说明.txt'));
console.log('dist ready: stud_ranker.html ' + html.size + ' B, 使用说明.txt ' + txt.size + ' B');