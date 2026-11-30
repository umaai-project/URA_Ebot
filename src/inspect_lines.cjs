
// temp/inspect_lines.cjs —— 打印 database.html 指定行范围（可复用）
const fs = require('fs');
const path = require('path');
const file = process.argv[2] || path.join(__dirname, '..', 'temp', 'web', 'database.html');
const a = parseInt(process.argv[3], 10);
const b = parseInt(process.argv[4], 10);
const maxLen = parseInt(process.argv[5] || '1200', 10);
const lines = fs.readFileSync(file, 'utf8').split('\n');
for (let i = a; i <= b && i <= lines.length; i++) {
  const t = lines[i - 1] || '';
  console.log('--- line ' + i + ' len=' + t.length + ' ---');
  console.log(t.slice(0, maxLen));
}
