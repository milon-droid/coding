// node assets/make-icons.cjs — иконки и заставка Android из icon.svg
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const res = path.join(__dirname, '../android/app/src/main/res'), svg = fs.readFileSync(path.join(__dirname, 'icon.svg'), 'utf8');
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const draw = async (file, w, h, bg, size, radius = 0) => { await p.setViewportSize({ width: w, height: h });
    await p.setContent(`<style>*{margin:0}html{background:transparent}body{width:${w}px;height:${h}px;display:grid;place-items:center;overflow:hidden;background:${bg};border-radius:${radius}}svg{width:${size}px;height:${size}px}</style>${svg}`);
    await p.screenshot({ path: path.join(res, file), omitBackground: true }); };
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    await draw(`mipmap-${d}/ic_launcher_foreground.png`, 108 * k, 108 * k, 'transparent', 108 * k);
    await draw(`mipmap-${d}/ic_launcher.png`, 48 * k, 48 * k, '#7d1138', 72 * k, '22%');
    await draw(`mipmap-${d}/ic_launcher_round.png`, 48 * k, 48 * k, '#7d1138', 72 * k, '50%');
  }
  await b.close();
})();
