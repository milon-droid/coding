// Вес порции и второй человек: node tests/e2e/people.cjs <url> <фото.jpg> <папка снимков>
const { chromium } = require('playwright'); const assert = require('node:assert');
const [url, photo, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' })).newPage(); p.setDefaultTimeout(30000);
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  const btn = (n, o) => p.getByRole('button', { name: n, ...o }), shot = async (n) => { await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${n}.png` }); };
  const say = async (t) => { await btn('Голос').click(); await p.fill('#desc', t); await btn('Посчитать').click(); await p.waitForSelector('#title'); };
  const snap = async () => { await btn('Добавить', { exact: true }).click(); await p.setInputFiles('#gal', photo); await p.waitForSelector('#title'); return Number(await p.inputValue('#g0')); };
  await p.goto(url); await p.getByText('Тарелка пустая').waitFor();
  // Штуки
  await say('манты'); await btn('4 шт', { exact: true }).click(); assert.equal(await p.inputValue('#g0'), '320'); await shot('w1-pieces'); await btn('Записать в дневник').click();
  // Размер порции с фото, и в следующий раз — мой вес
  const g = await snap(); await btn(/Мясо по-французски/).first().click(); const d = Number(await p.inputValue('#g0')); await shot('w2-size'); await btn('Большая', { exact: true }).click(); assert.equal(Number(await p.inputValue('#g0')), Math.round(d * 1.4)); await btn('Записать в дневник').click(); await p.getByText('Мясо по-французски').first().waitFor();
  await snap(); await btn(/Мясо по-французски/).first().click(); assert.equal(Number(await p.inputValue('#g0')), Math.round(d * 1.4)); await btn('Назад').click(); await btn('Назад').click();
  // Второй человек: пустой дневник, у первого всё на месте
  await btn('Настройки').click(); await btn(/Ещё один человек/).click(); await p.fill('#pname', 'Айша'); await btn('Добавить', { exact: true }).click(); await shot('w3-people');
  await p.getByRole('radio', { name: 'Айша' }).click(); await p.getByText('Тарелка пустая').waitFor(); await p.locator('.who', { hasText: 'Айша' }).waitFor(); await shot('w4-second'); await say('два яйца'); await btn('Записать в дневник').click(); await p.getByText('Записано в дневник').waitFor(); await p.getByText(/Яйцо/).first().waitFor();
  await p.reload(); await p.getByText(/Яйцо/).first().waitFor();
  await btn('Настройки').click(); await btn(/Ещё один человек/).click(); await p.getByRole('radio', { name: 'Я', exact: true }).click(); await p.getByText('Мясо по-французски').first().waitFor(); assert.equal(await p.getByText(/Яйцо/).count(), 0);
  await btn('Настройки').click(); await btn(/Ещё один человек/).click(); await btn('Удалить', { exact: true }).click(); await btn('Удалить вместе с дневником').click(); await p.getByRole('radio', { name: 'Айша' }).waitFor({ state: 'detached' });
  assert.deepEqual(errs, []); console.log('OK people', g, d); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
