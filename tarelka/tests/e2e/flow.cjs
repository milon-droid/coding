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
  /** Настройки → ИИ → выбранный сервис. */
  const ai = async (name) => { await btn('Настройки').click(); await btn(/ИИ/).click(); if (!(await p.getByRole('radio', { name }).isVisible())) await p.getByText('Кто распознаёт еду').click(); await p.getByRole('radio', { name }).click(); };

  await p.goto(url); await p.getByText('Тарелка пустая').waitFor(); await shot('01-empty');
  // Норма и ключ
  await btn('Настройки').click(); await shot('02-settings');
  await btn('Применить').click(); await p.getByText('Норма обновлена').waitFor(); await btn('Назад').click();
  await ai(/Claude/); await p.getByText('Ключ Claude').waitFor(); await p.fill('#key', 'sk-test'); await p.locator('#key').blur(); await p.getByText('Ключ сохранён').waitFor();
  await p.locator('.radios').scrollIntoViewIfNeeded(); await shot('03-ai'); await btn('Назад').click();
  // Фото через ИИ
  await btn('Добавить', { exact: true }).click(); await shot('04-add');
  await p.setInputFiles('#cam', photo); await p.getByText('Проверьте').waitFor(); await shot('05-review');
  await p.locator('.big', { hasText: '662 ккал' }).waitFor();
  const q = sent[0].body; assert.equal(q.model, 'claude-opus-5-6'); assert.equal(q.messages[0].content[0].source.media_type, 'image/jpeg'); assert(Object.values(sent[0].headers).some((v) => v.includes('sk-test')));
  await btn(/^(?!Убрать|Не пред).*Плов с бараниной/).click(); await p.fill('#g0', '200'); await p.locator('#g0').blur(); await p.locator('.big', { hasText: '434 ккал' }).waitFor(); await shot('06-edit');
  await p.setInputFiles('#after', photo); await p.getByText('Съедено примерно 72%').waitFor(); assert.equal(sent.at(-1).body.messages[0].content.filter((x) => x.type === 'image').length, 2);
  await btn('Всё', { exact: true }).click(); await btn('Обед', { exact: true }).click(); await btn('Записать в дневник').click(); await p.getByText('Плов с салатом').waitFor();
  // Справочник
  await btn('Добавить', { exact: true }).click(); await btn('Найти', { exact: true }).click(); await p.fill('#q', 'сырн'); await shot('07-search'); await btn(/^(?!Убрать|Не пред).*Сырники/).first().click();
  await btn('Завтрак', { exact: true }).click(); await btn('В избранное').click(); await btn('Записать в дневник').click();
  // Штрихкод вручную
  await btn('Добавить', { exact: true }).click(); await btn('Штрихкод').click(); await p.locator('video').waitFor(); await p.fill('#code', '4006381333932'); await p.getByText('Проверьте цифры').waitFor();
  await p.fill('#code', '4006381333931'); await shot('08-scan'); await btn('Найти').click(); await p.waitForSelector('#title'); assert.equal(await p.inputValue('#title'), 'Йогурт, Тест'); await btn('Записать в дневник').click();
  for (let i = 0; i < 3; i++) { await btn('Выпить бокал воды').click(); await p.waitForTimeout(120); }
  // Чай бокалами сразу на обед и ужин, потом отмена одной кнопкой
  await btn('Добавить', { exact: true }).click(); await btn('Напиток').click(); await btn('Чай с молоком').click(); for (const m of ['Обед', 'Ужин', 'Праздник']) await btn(m, { exact: true }).click(); if (await p.locator('.meals [aria-pressed=true]').count() !== 3) { await btn('Обед', { exact: true }).click(); } assert.equal(await p.locator('.meals [aria-pressed=true]').count(), 3); await shot('08b-drinks'); await btn(/^Записать/).click(); await p.getByText(/Записано в 3 приём/).waitFor();
  const tea = await p.locator('.entry', { hasText: 'Чай с молоком' }).count(); assert.equal(tea, 3); assert(await p.getByText('250 мл').count() >= 3); await btn('Вернуть').click(); await p.waitForFunction(() => !document.body.innerText.includes('Чай с молоком'));
  // Фраза без сети: несколько продуктов, приём пищи и день из слов
  await btn('Голос').click(); await p.fill('#desc', 'вчера на ужин лагман и два бокала чая с молоком'); await btn('Посчитать').click(); await p.waitForSelector('#title'); assert.equal(await btn('Вчера', { exact: true }).getAttribute('aria-pressed'), 'true'); assert.equal(await btn('Ужин', { exact: true }).getAttribute('aria-pressed'), 'true'); await p.getByText('500 мл').waitFor(); await btn('Записать в дневник').click(); await p.getByRole('heading', { name: 'Вчера' }).waitFor(); await btn('Следующий день').click();
  await p.waitForTimeout(3800); await shot('09-day');
  await p.evaluate(() => scrollTo(0, 1e5)); await shot('10-day-end');
  // Перезапуск: всё на месте
  await p.reload(); await p.getByText('Плов с салатом').waitFor(); assert.match(await p.locator('.water b').innerText(), /^3 из/);
  // Удаление и отмена
  await btn(/^(?!Убрать|Не пред).*Плов с салатом/).click(); await btn('Удалить запись').click(); await p.getByText('Запись удалена').waitFor(); await btn('Вернуть').click(); await p.waitForTimeout(600); await btn(/^(?!Убрать|Не пред).*Плов с салатом/).waitFor();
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
  await p.emulateMedia({ colorScheme: 'dark' }); await p.reload(); await p.getByText('Плов с салатом').waitFor(); await shot('15-dark'); await btn('Настройки').click(); await shot('16-dark-settings');
  // Новогодний вид выключается и включается
  const snow = () => p.locator('.snow').count(), was = await snow(); await p.getByRole('switch', { name: /Новогодний вид/ }).click(); await p.waitForTimeout(200); assert.notEqual(await snow() > 0, was > 0); await shot('16b-plain'); await btn('Назад').click(); await shot('16c-plain-day'); await btn('Настройки').click(); await p.getByRole('switch', { name: /Новогодний вид/ }).click(); await p.waitForTimeout(200); assert.equal(await snow() > 0, was > 0); await btn('Назад').click();
  // Кухня, тренировка, витамины, справка
  await btn('Кухня').click(); await btn('Отметить').click(); for (const n of ['Картофель', 'Лук', 'Морковь', 'Говядина']) await btn(n, { exact: true }).click(); await btn('Готово').click(); await btn(/Картошка с мясом/).click(); await p.getByText('Как готовить').waitFor(); await shot('18-recipe'); await btn('Съел порцию').click(); await btn('Записать в дневник').click(); await p.getByText('Картошка с мясом').first().waitFor();
  await btn('Движение').click(); await btn(/Зарядка/).click(); await btn('Начать', { exact: true }).click(); await p.waitForTimeout(6000); await p.getByRole('timer').waitFor(); await btn('Закончить тренировку').click(); await btn('Продолжить').click(); await btn(/Пропустить/).click(); await btn('Закончить тренировку').click(); await btn('Закончить', { exact: true }).click(); await p.getByText('Записать своё').click(); await btn(/^Записать ·/).click(); await p.getByText('30 мин', { exact: true }).first().waitFor(); await shot('19-sport'); await btn('Дневник').click(); await p.getByText('30 мин движения').waitFor();
  await btn(/витамины/).click(); await p.getByText('Железо').first().waitFor(); await btn('Назад').click(); await btn('Как пользоваться').click(); await p.getByText('Полезные советы').waitFor(); await btn('Назад').click();
  await p.emulateMedia({ colorScheme: 'light' }); await p.setViewportSize({ width: 340, height: 700 }); await p.waitForTimeout(200); assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 340); await p.screenshot({ path: `${out}/17-small.png` });
  assert.deepEqual(errs, []); console.log('OK'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
