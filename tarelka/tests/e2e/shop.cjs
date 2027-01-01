// Товары в упаковке: узнавание на телефоне, затем поиск в интернете. Сетевые ответы подменены.
// node tests/e2e/shop.cjs <url> <папка снимков>. Упаковки karavan.jpg и alenka.jpg нарисованы для проверки.
const { chromium } = require('playwright'); const assert = require('node:assert'); const path = require('node:path');
const [url, out] = process.argv.slice(2), img = (n) => path.join(__dirname, n);
const FOUND = { found: true, name: 'Мороженое пломбир Алёнка в стаканчике', brand: 'Алёнка', pack_g: 80, kcal_100g: 232, protein_100g: 3.7, fat_100g: 15, carbs_100g: 20.4, basis: 'web', source_url: 'https://example.com/alenka' };
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' })).newPage(); p.setDefaultTimeout(60000);
  const errs = [], gem = [], cla = [], off = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && !/^(INFO|WARNING):|429/.test(m.text()) && errs.push(m.text()));
  const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; let hits = [];
  await p.route('https://search.openfoodfacts.org/**', (r) => { off.push(r.request().url()); return r.fulfill({ headers: h, json: { hits } }); });
  await p.route('https://generativelanguage.googleapis.com/**', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    const q = r.request().postDataJSON(); gem.push(q);
    return q.tools ? r.fulfill({ status: 429, headers: h, json: {} }) : r.fulfill({ headers: h, json: { candidates: [{ content: { parts: [{ text: JSON.stringify(FOUND) }] } }] } });
  });
  await p.route('https://api.anthropic.com/**', (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
    cla.push(r.request().postDataJSON()); const first = cla.length === 1;
    return r.fulfill({ headers: h, json: { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: first ? 'pause_turn' : 'end_turn', usage: { input_tokens: 1, output_tokens: 1 },
      content: first ? [{ type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'мороженое Алёнка калорийность' } }] : [{ type: 'text', text: JSON.stringify(FOUND) }] } });
  });
  const btn = (n, o) => p.getByRole('button', { name: n, ...o }), add = async (f) => { await btn('Добавить', { exact: true }).click(); await p.setInputFiles('#gal', img(f)); };
  const shot = async (n) => { await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${n}.png` }); assert(await p.evaluate(() => document.documentElement.scrollWidth) <= 390, n); };

  // 1. Товар есть в приложении: точная марка, вес упаковки, сеть не нужна
  await p.goto(url); await p.getByText('Тарелка пустая').waitFor(); await add('karavan.jpg'); await p.getByText('Какой это товар?').waitFor(); await shot('s1-exact');
  assert.match(await p.inputValue('#title'), /Караван/); assert.equal(await p.locator('.big').innerText(), '549 ккал'); assert.equal(off.length, 0);
  await btn('⅓ упаковки').click(); assert.equal(await p.locator('.big').innerText(), '183 ккал'); await btn('Штуками').click(); await btn('3 шт', { exact: true }).click(); assert.equal(await p.locator('.big').innerText(), '13 ккал'); await shot('s1-nuts');
  await btn('Записать в дневник').click(); await p.getByText('Арахис жареный солёный, Караван').first().waitFor();

  // 2. Товара нет, ключа нет: говорим прямо, ищем в мировой базе, потом предлагаем похожее
  await add('alenka.jpg'); await p.getByText(/В приложении этого товара нет/).waitFor(); await p.getByText(/похожие товары/).waitFor(); await shot('s2-none');
  assert(off.length === 1 && /%D0%90%D0%BB/i.test(off[0]), off[0]); assert(await p.locator('.list .entry').count() > 0);
  hits = [{ product_name: 'Мороженое Алёнка пломбир', brands: ['xx:алёнка'], nutriments: { 'energy-kcal_100g': 230, proteins_100g: 4, fat_100g: 15, carbohydrates_100g: 20 }, product_quantity: 80 }];
  await btn('Искать', { exact: true }).click(); await btn(/Мороженое Алёнка пломбир/).waitFor();

  // 3. Бесплатный ключ Gemini: поиск не дали, ИИ узнал товар, сочинённому источнику не верим
  await p.fill('#gk', 'AIza-test-key-0123456789'); await btn('Подключить').click(); await p.getByText(/это оценка/).waitFor(); await shot('s3-gemini');
  assert(gem.length === 2 && gem[0].tools && !gem[1].tools && gem[1].contents[0].parts[0].inlineData); assert.equal(await p.locator('.note a').count(), 0);

  // 4. Claude ищет в интернете, показываем источник
  for (let i = 0; i < 3 && await btn('Назад').count(); i++) await btn('Назад').click();
  await btn('Настройки').click(); await btn(/ИИ/).click(); if (!(await p.getByRole('radio', { name: /Claude/ }).isVisible())) await p.getByText('Кто распознаёт еду').click(); await p.getByRole('radio', { name: /Claude/ }).click(); await p.getByText('Ключ Claude').waitFor(); await p.fill('#key', 'sk-test'); await p.locator('#key').blur(); await p.getByText('Ключ сохранён').waitFor();
  await btn('Назад').click(); await add('alenka.jpg'); await p.getByText('Цифры найдены в интернете.').waitFor(); await shot('s4-claude');
  assert.equal(cla[0].tools[0].type, 'web_search_20260318'); assert.equal(cla[1].messages.at(-1).content[0].type, 'server_tool_use'); assert.equal(await p.locator('.note a').innerText(), 'example.com');
  await btn(/Мороженое пломбир Алёнка/).click(); assert.equal(await p.locator('.big').innerText(), '186 ккал'); await btn('Записать в дневник').click(); await p.getByText('Мороженое пломбир Алёнка').first().waitFor();

  // 5. Второй раз этот товар приложение узнаёт само
  const n = cla.length; await add('alenka.jpg'); await p.locator('#title').waitFor(); assert.match(await p.inputValue('#title'), /Алёнка/); assert.equal(cla.length, n); await shot('s5-again');
  await btn('Искать в интернете').click(); await p.getByText('Цифры найдены в интернете.').waitFor(); await btn('Назад').click(); await btn('Назад').click();
  // 6. По названию: товар из базы и поиск в сети
  await btn('Добавить', { exact: true }).click().catch(() => {}); await btn('Найти', { exact: true }).click(); await p.fill('#q', 'твикс'); await btn(/Twix/).first().waitFor(); await btn(/Искать «твикс» в интернете/).waitFor(); await shot('s6-search');
  assert.deepEqual(errs, []); console.log('OK shop'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
