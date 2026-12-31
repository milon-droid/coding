// Сквозная проверка в Chromium с размером телефона. Платные API подменены ответами по их документации.
// node tests/e2e/flow.cjs <url> <фото.jpg> <папка снимков>
const { chromium } = require('playwright');
const assert = require('node:assert');
const [url, photo, out] = process.argv.slice(2);
const MEAL = { is_food: true, title: 'Плов с салатом', comment: 'Труднее всего оценить масло в плове.', items: [
  { name: 'Плов с бараниной', grams: 320, grams_min: 260, grams_max: 390, kcal_100g: 190, protein_100g: 7.5, fat_100g: 8.5, carbs_100g: 21 },
  { name: 'Салат из помидоров', grams: 120, grams_min: 90, grams_max: 150, kcal_100g: 45, protein_100g: 1, fat_100g: 3, carbs_100g: 4 }] };
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' });
  const p = await ctx.newPage(); const errs = [], sent = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e)); p.on('console', (m) => m.type() === 'error' && !/^(INFO|WARNING):/.test(m.text()) && errs.push(m.text()));
  let mode = 'ok';
  await p.route('https://api.anthropic.com/**', async (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    const h = { 'access-control-allow-origin': '*' };
    sent.push({ body: r.request().postDataJSON(), headers: r.request().headers() });
    if (mode === '401') return r.fulfill({ status: 401, headers: h, json: { type: 'error', error: { type: 'authentication_error', message: 'bad' } } });
    const left = JSON.stringify(r.request().postDataJSON().output_config).includes('eaten_fraction');
    return r.fulfill({ headers: h, json: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify(left ? { same_meal: true, eaten_fraction: 0.72 } : MEAL) }], usage: { input_tokens: 1, output_tokens: 1 } } });
  });
  await p.route('https://world.openfoodfacts.org/**', (r) => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { status: 1, product: { product_name: 'Йогурт', brands: 'Тест', serving_quantity: '125', nutriments: { 'energy-kcal_100g': 60, proteins_100g: 4, fat_100g: 2, carbohydrates_100g: 6.5 } } } }));
  const shot = async (n) => { await p.waitForTimeout(150); await p.screenshot({ path: `${out}/${n}.png` });
    const w = await p.evaluate(() => document.documentElement.scrollWidth); assert(w <= 390, `${n}: ширина ${w}`); };
  const btn = (n, o) => p.getByRole('button', { name: n, ...o });

  await p.goto(url); await p.getByText('Тарелка пустая').waitFor(); await shot('01-empty');
  // Норма и ключ
  await btn('Профиль').click(); await shot('02-profile');
  await btn('Применить').click(); await p.getByText('Норма обновлена').waitFor();
  await p.getByRole('radio', { name: /Claude/ }).click(); await p.getByText('Ключ Claude').waitFor(); await p.fill('#key', 'sk-test'); await p.locator('#key').blur(); await p.getByText('Ключ сохранён').waitFor();
  await p.locator('.radios').scrollIntoViewIfNeeded(); await shot('03-ai');
  // Фото через ИИ
  await btn('Добавить', { exact: true }).click(); await shot('04-add');
  await p.setInputFiles('#cam', photo); await p.getByText('Проверьте').waitFor(); await shot('05-review');
  await p.locator('.big', { hasText: '662 ккал' }).waitFor();
  const q = sent[0].body; assert.equal(q.model, 'claude-opus-5-6'); assert.equal(q.messages[0].content[0].source.media_type, 'image/jpeg'); assert(Object.values(sent[0].headers).some((v) => v.includes('sk-test')));
  await btn(/Плов с бараниной/).click(); await p.fill('#g0', '200'); await p.locator('#g0').blur(); await p.locator('.big', { hasText: '434 ккал' }).waitFor(); await shot('06-edit');
  await p.setInputFiles('#after', photo); await p.getByText('Съедено примерно 72%').waitFor(); assert.equal(sent.at(-1).body.messages[0].content.filter((x) => x.type === 'image').length, 2);
  await btn('Всё', { exact: true }).click(); await btn('Обед', { exact: true }).click(); await btn('Записать в дневник').click(); await p.getByText('Плов с салатом').waitFor();
  // Справочник
  await btn('Добавить', { exact: true }).click(); await btn('Поиск по названию').click(); await p.fill('#q', 'сырн'); await shot('07-search'); await btn(/Сырники/).first().click();
  await btn('Завтрак', { exact: true }).click(); await btn('В избранное').click(); await btn('Записать в дневник').click();
  // Штрихкод вручную
  await btn('Добавить', { exact: true }).click(); await btn('Штрихкод').click(); await p.locator('video').waitFor(); await p.fill('#code', '4006381333932'); await p.getByText('Проверьте цифры').waitFor();
  await p.fill('#code', '4006381333931'); await shot('08-scan'); await btn('Найти').click(); await p.waitForSelector('#title'); assert.equal(await p.inputValue('#title'), 'Йогурт, Тест'); await btn('Записать в дневник').click();
  await btn('750 мл', { exact: true }).click(); await p.waitForTimeout(3800); await shot('09-day');
  await p.evaluate(() => scrollTo(0, 1e5)); await shot('10-day-end');
  // Перезапуск: всё на месте
  await p.reload(); await p.getByText('Плов с салатом').waitFor(); assert.equal(await p.locator('.glasses .on').count(), 3);
  // Удаление и отмена
  await btn(/Плов с салатом/).click(); await btn('Удалить запись').click(); await p.getByText('Запись удалена').waitFor(); await btn('Вернуть').click(); await btn(/Плов с салатом/).waitFor();
  await btn('Прогресс').click(); await p.fill('#w', '64,8'); await p.locator('#w').blur(); await p.getByText('Вес записан').waitFor();
  // Наполняем прошлые дни для графиков
  await p.evaluate(async () => { const db = await new Promise((r) => { const o = indexedDB.open('tarelka'); o.onsuccess = () => r(o.result); }); const tx = db.transaction(['entries', 'days'], 'readwrite');
    for (let i = 1; i < 28; i++) { if (i % 9 === 0) continue; const d = new Date(Date.now() - i * 864e5), k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}`;
      tx.objectStore('entries').put({ id: 'd' + i, date: k, time: +d, meal: 'lunch', title: 'Обед', eaten: 1, source: 'x', items: [{ name: 'x', grams: 1000, per100: { kcal: 170 + ((i * 37) % 50), p: 9, f: 6, c: 20 } }] });
      if (i % 3 === 0) tx.objectStore('days').put({ date: k, water: 0, weight: 64.8 + i * 0.05 + (i % 2) * 0.3 }); } await new Promise((r) => (tx.oncomplete = r)); });
  await p.reload(); await btn('Прогресс').click(); await shot('11-week'); await btn('Месяц').click(); await shot('12-month');
  // Ошибка ключа, затем офлайн-модель
  assert.deepEqual(errs, []); mode = '401'; await btn('Добавить', { exact: true }).click(); await p.setInputFiles('#cam', photo); await p.getByText('Ключ не подошёл').waitFor(); await shot('13-error'); errs.length = 0;
  if (!process.env.NO_MODEL) { await btn('Узнать блюдо без интернета').click(); await p.getByText('Что на фото?').waitFor({ timeout: 60000 }); console.log('офлайн:', await p.locator('.chips').first().innerText()); await shot('14-offline'); }
  await p.emulateMedia({ colorScheme: 'dark' }); await p.reload(); await p.getByText('Плов с салатом').waitFor(); await shot('15-dark'); await btn('Профиль').click(); await shot('16-dark-profile');
  await p.emulateMedia({ colorScheme: 'light' }); await p.setViewportSize({ width: 340, height: 700 }); await btn('Дневник').click(); assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 340); await p.screenshot({ path: `${out}/17-small.png` });
  assert.deepEqual(errs, []); console.log('OK'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
