// node assets/make-icons.cjs — иконки Android из icon.svg, back.svg и mono.svg
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const res = path.join(__dirname, '../android/app/src/main/res'), read = (n) => fs.readFileSync(path.join(__dirname, n), 'utf8');
const fg = read('icon.svg'), bg = read('back.svg'), mono = read('mono.svg');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const draw = async (file, px, layers, size = px, radius = 0) => { await p.setViewportSize({ width: px, height: px });
    await p.setContent(`<style>*{margin:0}html{background:transparent}div{width:${px}px;height:${px}px;position:relative;overflow:hidden;border-radius:${radius}}svg{position:absolute;left:${(px - size) / 2}px;top:${(px - size) / 2}px;width:${size}px;height:${size}px}</style><div>${layers.join('')}</div>`);
    await p.screenshot({ path: path.join(res, file), omitBackground: true }); };
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    await draw(`mipmap-${d}/ic_launcher_foreground.png`, 108 * k, [fg]);
    await draw(`mipmap-${d}/ic_launcher_back.png`, 108 * k, [bg]);
    await draw(`mipmap-${d}/ic_launcher_mono.png`, 108 * k, [mono]);
    await draw(`mipmap-${d}/ic_launcher.png`, 48 * k, [bg, fg], 68 * k, '22%');
    await draw(`mipmap-${d}/ic_launcher_round.png`, 48 * k, [bg, fg], 68 * k, '50%');
  }
  // Заставка: логотип и название одной картинкой. Ту же картинку показывает и страница, поэтому переход незаметен.
  const font = fs.readFileSync(path.join(__dirname, '../node_modules/@fontsource-variable/golos-text/files/golos-text-cyrillic-wght-normal.woff2')).toString('base64'), sharp = (await b.newContext({ deviceScaleFactor: 4, viewport: { width: 288, height: 288 } })), q = await sharp.newPage();
  for (const [name, ink, dir] of [['light', '#12282b', 'drawable-xxxhdpi'], ['dark', '#e4eeee', 'drawable-night-xxxhdpi']]) {
    await q.setContent(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${font});font-weight:400 900}*{margin:0}html{background:transparent}div{width:288px;height:288px;display:flex;flex-direction:column;align-items:center;justify-content:center}svg{width:112px;height:112px}b{font:800 23px/27px G;color:${ink};letter-spacing:-.2px;margin-top:5px}</style><div>${fg.replace('viewBox="0 0 108 108"', 'viewBox="20 20 68 70"')}<b>Тарелочник</b></div>`);
    await q.evaluate(() => document.fonts.ready); if (name === 'light') console.log('буквы', await q.evaluate(() => { const t = document.querySelector('b').firstChild, out = []; for (let i = 0; i < t.length; i++) { const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 1); out.push(+(r.getBoundingClientRect().left / 2.88).toFixed(2)); if (i === t.length - 1) out.push(+(r.getBoundingClientRect().right / 2.88).toFixed(2)); } return JSON.stringify(out); })); const png = await q.screenshot({ omitBackground: true });
    const webp = await q.evaluate(async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.94).split(',')[1]; }, png.toString('base64'));
    fs.mkdirSync(path.join(res, dir), { recursive: true }); for (const f of [path.join(res, dir, 'hello.webp'), path.join(__dirname, `../public/hello-${name}.webp`)]) fs.writeFileSync(f, Buffer.from(webp, 'base64'));
  }
  await b.close();
})();
