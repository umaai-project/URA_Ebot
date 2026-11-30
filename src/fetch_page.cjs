
// temp/fetch_page.cjs —— 抓站点页面到 temp/web（站点证书链异常，需忽略校验）
const fs = require('fs');
const path = require('path');
const outDir = path.join(__dirname, '..', 'temp', 'web');
fs.mkdirSync(outDir, { recursive: true });

const url = process.argv[2];
const dest = process.argv[3];
if (!url || !dest) { console.error('usage: node fetch_page.cjs <url> <destFileName>'); process.exit(2); }

(async () => {
  const res = await fetch(url, {
    headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36' },
    dispatcher: undefined,
  }).catch(async e => {
    // 用 undici Agent 忽略证书
    const { Agent, setGlobalDispatcher } = require('undici');
    setGlobalDispatcher(new Agent({ connect: { rejectUnauthorized: false } }));
    return fetch(url);
  });
  if (!res.ok) { console.error('HTTP', res.status); process.exit(1); }
  const buf = Buffer.from(await res.arrayBuffer());
  const p = path.join(outDir, dest);
  fs.writeFileSync(p, buf);
  console.log('saved', p, buf.length, 'bytes', 'status', res.status);
})();
