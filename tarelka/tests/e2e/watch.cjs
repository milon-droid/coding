// Подключение часов одной кнопкой на поддельном телефоне: приложения, доступ, тренировка в остатке. node watch.cjs <url> <куда снимки>
const { chromium } = require('playwright'), assert = require('assert'); const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1.5 })).newPage(), B = (n, o) => p.getByRole('button', { name: n, ...o }), shot = (n) => p.screenshot({ path: `${out}/watch-${n}.png` });
  await p.addInitScript(() => {
    const now = new Date(), from = +new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 30), T = window.T = { on: false, opened: [], granted: false }, app = (pkg, name, gives, on) => ({ pkg, name, gives, on });
    const api = {
      healthState: () => ({ state: 'ok', granted: T.granted, all: T.granted }), healthAsk: () => (T.granted = true, { granted: true, fits: true }), healthRead: () => ({ steps: 1383, kcal: 124 }), healthOpen: (o) => { T.opened.push(o); T.on = true; },
      healthApps: () => ({ apps: [app('com.sec.android.app.shealth', 'Samsung Health', true, T.on), app('com.xiaomi.wearable', 'Mi Fitness', true, false), app('com.vivo.health', 'vivo Health', false, false)] }),
      healthFits: (o) => ({ may: true, fits: T.on && o.from <= from && from < o.to ? [{ id: 'x', name: 'Другая активность', app: 'Samsung Health', from, to: from + 60_000, total: 31, active: 0 }] : [] }), heart: () => ({ avg: 0, max: 0 }),
    };
    window.androidBridge = { postMessage() {} };
    window.Capacitor = { PluginHeaders: [{ name: 'Tarelochnik', methods: Object.keys(api).map((name) => ({ name, rtype: 'promise' })) }], nativePromise: async (_p, m, o) => api[m]?.(o) ?? {} };
  });
  await p.goto(url); await p.locator('#hello').waitFor({ state: 'detached' });
  await B('Движение', { exact: true }).click(); await B(/Подключить часы/).waitFor(); await p.waitForTimeout(400); await shot('before'); await B(/Подключить часы/).click();
  await B('Включить Samsung Health').waitFor(); await p.getByText('Не отдаёт данные другим приложениям').waitFor(); assert.equal(await B('Включить vivo Health').count(), 0); await p.waitForTimeout(400); await shot('list');
  await B('Включить Samsung Health').click(); const o = await p.evaluate(() => window.T.opened); assert.match(o[0].hint, /Samsung Health: Настройки → Health Connect/);
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.getByText('Подключено', { exact: true }).waitFor(); await p.getByText('1 мин, Samsung Health').waitFor(); await p.waitForTimeout(300); await p.getByText('Шаги и активные ккал: Samsung Health').waitFor().catch(async () => { await p.getByText('Шаги и активные ккал:').waitFor(); }); await shot('on');
  await p.getByText('1 мин, Samsung Health').scrollIntoViewIfNeeded(); await shot('fit'); await B('Дневник', { exact: true }).click(); await p.waitForTimeout(500); assert.match(await p.locator('.plate-n').textContent(), /2\s?030/);
  await B('Движение', { exact: true }).click(); await p.waitForTimeout(300); assert.equal(await B(/Включить/).count(), 0, 'список надоедает'); await B('Убрать: Другая активность').click(); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(500); assert.equal(await B('Убрать: Другая активность').count(), 0, 'убранная вернулась');
  await B('Настройки').first().click(); await B(/Виджеты и часы/).click(); await p.getByText('Mi Fitness').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await shot('set');
  console.log('OK watch'); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
