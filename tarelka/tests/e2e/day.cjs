// Режим дня, еда ночью, наборы упражнений, сброс: node tests/e2e/day.cjs <url> <папка снимков>
const { chromium } = require('playwright'); const assert = require('node:assert');
const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', timezoneId: 'Asia/Almaty' }), p = await c.newPage(); p.setDefaultTimeout(20000);
  const errs = []; p.on('pageerror', (e) => errs.push(String(e))); await p.clock.install({ time: new Date('2027-01-04T07:00:00Z') });
  const btn = (n, o) => p.getByRole('button', { name: n, ...o }), shot = async (n, full) => { await p.screenshot({ path: `${out}/${n}.png`, fullPage: !!full }); };
  const say = async (t) => { await btn('Голос').click(); await p.fill('#desc', t); await btn('Посчитать').click(); await p.waitForSelector('#title'); };
  await p.goto(url); await p.getByText('Тарелка пустая').waitFor();
  // Движение: список, набор, другой набор; назавтра набор новый
  await btn('Движение').click(); await shot('d1-body'); await btn('По частям').click(); await shot('d2-parts');
  const names = async () => (await p.locator('.moves b').allInnerTexts()).join();
  await btn(/Пресс/).click(); const one = await names(); await shot('d3-abs'); await btn(/Другой набор/).click(); assert.notEqual(await names(), one); await btn('Назад').click();
  await btn(/Руки/).click(); await btn('С грузом').click(); await p.getByText(/бутылки/).first().waitFor(); await shot('d4-arms'); await btn('Начать', { exact: true }).click(); await p.getByRole('switch', { name: 'Упражнения показывает Барсик' }).click(); await p.clock.runFor(8000); await p.getByRole('timer').waitFor(); await shot('d5-play');
  await p.clock.runFor(60000); await btn('Закончить тренировку').click(); await btn('Закончить', { exact: true }).click(); await btn('В самый раз').click(); await p.getByText('Сделано').first().waitFor(); await shot('d6-done');
  // Режим: встаю в 10, ложусь в час ночи
  await btn('Дневник').click(); await btn('Настройки').click(); await btn(/Режим и напоминания/).click(); await p.fill('#t-wake', '10:00'); await p.locator('#t-wake').dispatchEvent('change'); await p.fill('#t-bed', '01:00'); await p.locator('#t-bed').dispatchEvent('change');
  await p.getByText(/10:30.*23:30/).first().waitFor(); await p.getByRole('switch', { name: /Выпить воды/ }).click(); await p.locator('.times span').first().waitFor(); const n = await p.locator('.times span').count(); await btn('Убрать 10:30').click(); await p.locator('.times span').nth(n - 1).waitFor({ state: 'detached' }); await btn('Время', { exact: true }).click(); await p.locator('.times span').nth(n - 1).waitFor(); await p.clock.runFor(4000); await p.locator('.times').scrollIntoViewIfNeeded(); await shot('d7-day', true); await btn('Назад').click();
  // Днём предупреждения нет, ночью есть
  await say('два банана'); assert.equal(await p.locator('.night').count(), 0); await btn('Записать в дневник').click(); await p.getByText('Банан').first().waitFor();
  await p.clock.setSystemTime(new Date('2027-01-04T22:00:00Z')); await p.reload(); await p.getByText('Тарелка пустая').waitFor(); await say('два банана'); await p.locator('.night').waitFor(); await shot('d8-night'); await btn('Записать в дневник').click(); await p.getByText('Банан').first().waitFor();
  await p.locator('.zzz').waitFor(); await shot('e3-sleep');
  await btn('Движение').click(); await btn('По частям').click(); await btn(/Пресс/).click(); assert.notEqual(await names(), one); await btn('Назад').click(); await btn('Дневник').click();
  // Убрать одну еду: из дневника (с возвратом), из «Ещё раз» и из подсказок
  await btn('Убрать: Банан').click(); await p.getByText('Тарелка пустая').waitFor(); await btn('Убрать: Банан').waitFor({ state: 'detached' }); await btn('Вернуть').click(); await btn('Убрать: Банан').waitFor(); await shot('e1-list', true);
  const sug = await p.locator('.slide b').first().innerText(); await btn('Не предлагать: ' + sug).click(); await p.locator('.slide b', { hasText: sug }).waitFor({ state: 'detached' });
  await btn('Добавить', { exact: true }).click(); await shot('e2-again'); await btn('Убрать из списка: Банан').click(); await btn('Убрать из списка: Банан').waitFor({ state: 'detached' }); await btn('Назад').click(); await btn('Убрать: Банан').waitFor();
  // Сброс: сегодня, отмена, всё
  const data = async () => { await btn('Настройки').click(); await btn(/Мои данные/).click(); };
  await data(); await btn('Стереть сегодня').click(); await shot('d9-reset'); await btn('Точно стереть сегодня?').click(); await btn('Вернуть').click(); await btn('Назад').click(); await p.getByText('Банан').first().waitFor();
  await data(); await btn('Стереть весь дневник').click(); await btn('Точно стереть всё?').click(); await btn('Назад').click(); await p.reload(); await p.getByText('Тарелка пустая').waitFor(); await btn('Предыдущий день').click(); await p.getByText('Тарелка пустая').waitFor();
  await btn('Настройки').click(); await p.getByText(/Сон с 01:00 до 10:00/).waitFor();
  assert.deepEqual(errs, []); console.log('OK day'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
