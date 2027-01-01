const { chromium } = require('playwright'), { execFileSync } = require('node:child_process'), http = require('node:http'), fs = require('node:fs'), path = require('node:path'), root = path.join(__dirname, '../..');
(async () => {
  const js = execFileSync('npx', ['-y', 'esbuild', path.join(__dirname, 'poses.ts'), '--bundle', '--format=iife'], { maxBuffer: 1e8 }).toString();
  const srv = http.createServer((q, r) => (q.url.endsWith('cub.bin') ? r.end(fs.readFileSync(root + '/public/irbis/cub.bin')) : q.url === '/e.js' ? r.end(js) : (r.setHeader('content-type', 'text/html'), r.end('<script src="/e.js"></script>')))).listen(0);
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const all = await p.evaluate(() => window.poses()); fs.mkdirSync(root + '/public/irbis/m', { recursive: true }); for (const [k, v] of Object.entries(all)) fs.writeFileSync(`${root}/public/irbis/m/${k}.webp`, Buffer.from(v, 'base64'));
  console.log(Object.keys(all).length); await b.close(); srv.close();
})();
