// Строка «вышла новая версия» на поддельном телефоне. node news.cjs <url> <куда снимки>
const { chromium } = require('playwright'), assert = require('assert'); const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1.5 }), p = await ctx.newPage(), B = (n, o) => p.getByRole('button', { name: n, ...o });
  await p.addInitScript(() => {
    const T = window.T = { asks: 0, go: 0, mode: localStorage.getItem('mode') ?? 'new' };
    const api = { updateCheck: () => { T.asks++; if (T.mode === 'bad') throw new Error('Не получилось проверить обновление. Попробуйте позже'); return T.mode === 'none' ? {} : { version: '2.9.0', text: 'Темп и свои занятия', size: 3396531, ready: T.mode === 'new' }; }, updateGo: () => { T.go++; return { ok: false }; } };
    window.androidBridge = { postMessage() {} };
    window.Capacitor = { PluginHeaders: [{ name: 'Tarelochnik', methods: Object.keys(api).map((name) => ({ name, rtype: 'promise' })) }], nativePromise: async (_p, m, o) => api[m]?.(o) ?? {} };
  });
  const go = async (mode) => { await p.evaluate((m) => localStorage.setItem('mode', m), mode); await p.reload(); await p.locator('#hello').waitFor({ state: 'detached' }); await p.waitForTimeout(500); };
  await p.goto(url); await p.locator('#hello').waitFor({ state: 'detached' }); await p.getByRole('dialog', { name: 'Вышло обновление' }).waitFor(); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/news-pop.png` }); await B('Позже').click(); await p.getByText('Обновление 2.9', { exact: true }).waitFor(); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/news-day.png` });
  await B('Обновить', { exact: true }).click(); await p.getByText('Разрешите установку и нажмите ещё раз').waitFor(); assert.equal(await p.evaluate(() => window.T.go), 1);
  await p.evaluate(() => { for (let i = 0; i < 5; i++) document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await p.evaluate(() => window.T.asks), 1, 'спрашивает слишком часто');
  await go('big'); assert.equal(await p.getByRole('dialog').count(), 0, 'окно второй раз'); await B('3,4 МБ', { exact: true }).waitFor();
  await go('none'); assert.equal(await p.getByText(/Обновление 2/).count(), 0); await B('Настройки').first().click(); await B('Проверить обновление').click(); await p.getByText('У вас последняя версия').waitFor(); await B('Проверить обновление').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/news-set.png` });
  await go('bad'); assert.equal(await p.getByText(/Не получилось/).count(), 0, 'сам жалуется'); await B('Настройки').first().click(); await B('Проверить обновление').click(); await p.getByText(/Не получилось проверить/).waitFor();
  console.log('OK news'); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
