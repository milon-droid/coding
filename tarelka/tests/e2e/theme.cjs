// Виды: светлый и тёмный, с праздником и без. Праздник добавляет украшения и не трогает цвета. node theme.cjs <url> <куда снимки>
const { chromium } = require('playwright'), assert = require('assert'); const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), colors = {};
  await Promise.all(['light', 'dark'].map(async (mode) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, colorScheme: mode === 'light' ? 'dark' : 'light' }), p = await c.newPage(), B = (n, o) => p.getByRole('button', { name: n, ...o }), shot = (n) => p.screenshot({ path: `${out}/th-${mode}-${n}.png` });
    await p.goto(url); await p.locator('.tabs, nav').first().waitFor(); await p.locator('#hello').waitFor({ state: 'detached' });
    await B('Настройки').first().click(); { const v = p.getByRole('switch', { name: 'Тёмный вид' }); if ((await v.getAttribute('aria-checked') === 'true') !== (mode === 'dark')) await v.click(); } await p.waitForTimeout(600);
    const sw = p.getByRole('switch', { name: /Новогод/ }); if (await sw.getAttribute('aria-checked') === 'true') await sw.click(); await p.waitForTimeout(500); await p.getByText('Новогодний вид', { exact: true }).scrollIntoViewIfNeeded(); await shot('set');
    const css = () => p.evaluate(() => { const s = getComputedStyle(document.body), h = document.querySelector('.hero'); return [s.backgroundColor, s.color, h && getComputedStyle(h).backgroundImage].join(' '); });
    for (const fest of [false, true]) {
      if (fest) { await B('Настройки').first().click(); await sw.click(); await p.waitForTimeout(500); }
      await B('Назад').click(); await p.locator('.hero').first().waitFor(); await p.waitForTimeout(700); (colors[mode] ??= []).push(await css()); assert.equal(await p.locator('.garland').count(), fest ? 1 : 0); await shot(fest ? 'fest' : 'day');
    }
    assert.equal(colors[mode][0], colors[mode][1], 'праздник поменял цвета');
    await p.addInitScript(() => { addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('--x', '1'); }); });
    const bg = await p.evaluate(() => new Promise((r) => { const f = document.createElement('iframe'); f.src = location.href; document.body.append(f); const t = setInterval(() => { const h = f.contentDocument?.querySelector('#hello u'); if (h) { clearInterval(t); r(f.contentWindow.getComputedStyle(h).backgroundColor); } }, 4); }));
    assert.equal(bg, mode === 'light' ? 'rgb(246, 250, 251)' : 'rgb(14, 24, 27)', 'заставка не того вида'); await p.evaluate(() => document.querySelector('iframe').remove());
    await B('Движение').click(); await p.waitForTimeout(500); await shot('sport'); await B(/Зарядка/).click(); await p.waitForTimeout(400); await p.getByRole('switch', { name: /Барсик/ }).scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await shot("plan"); await B('Начать', { exact: true }).click(); await p.getByRole('timer').waitFor(); await p.waitForTimeout(1500); await shot('play');
    await p.getByRole('switch', { name: /Барсик/ }).click(); await p.waitForTimeout(700); await shot('man');
    const t = await p.locator('.player button .ic, .player .look i').evaluateAll((l) => l.map((x) => { const r = x.getBoundingClientRect(); return [r.top + r.height / 2, r.top]; }).filter((x) => x[1] < 120).map((x) => x[0])); assert(Math.max(...t) - Math.min(...t) < 1.5, `значки не на одной высоте: ${t}`);
  }));
  assert.notEqual(colors.light[0], colors.dark[0]); console.log('OK theme'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
