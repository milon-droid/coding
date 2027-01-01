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
  await b.close();
})();
