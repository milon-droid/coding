// Чай с добавками на экране проверки и снег лопатой: сожжённое прибавляется к остатку. node tea.cjs <url> <куда снимки>
const { chromium } = require('playwright'), assert = require('assert'); const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1.5 })).newPage(), B = (n, o) => p.getByRole('button', { name: n, ...o }), shot = (n) => p.screenshot({ path: `${out}/tea-${n}.png` });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); const left = async () => +(await p.locator('.plate-n').textContent()).replace(/\D/g, '');
  await p.goto(url); await p.locator('#hello').waitFor({ state: 'detached' }); const was = await left();
  await B('Движение', { exact: true }).click(); await p.waitForTimeout(500); await shot('sport'); await p.getByText('Записать своё').click(); await B('Снег лопатой').click(); await p.waitForTimeout(400); await shot('snow');
  await B(/^Записать ·/).click(); await p.getByText(/140 ккал к остатку/).waitFor(); await p.waitForTimeout(300); await shot('snow-done'); await B('Дневник', { exact: true }).click(); await p.waitForTimeout(600); assert.equal(await left(), was + 140); await shot('day');
  await B('Добавить', { exact: true }).click(); await B(/Найти/).first().click(); await p.locator('input').first().fill('чай с молоком'); await p.waitForTimeout(700); await p.getByRole('button', { name: /^Чай с молоком/ }).first().click(); await p.locator('main.review').waitFor();
  await B('Мёд', { exact: true }).click(); await B('Мёд: больше').click(); await B('Тары', { exact: true }).click(); await p.waitForTimeout(300); await B('Мёд', { exact: true }).scrollIntoViewIfNeeded(); await shot('adds');
  assert.equal(await p.locator('#title').inputValue(), 'Чай с молоком, мёдом и тары'); await B('Тары: меньше').click(); assert.equal(await p.locator('#title').inputValue(), 'Чай с молоком и мёдом'); assert.equal(await p.locator('.item').count(), 2);
  await B(/^Записать/).last().click(); await p.getByText('Чай с молоком и мёдом').first().waitFor(); await p.waitForTimeout(500); await p.getByText('Чай с молоком и мёдом').first().scrollIntoViewIfNeeded(); await shot('saved'); assert.match(await p.locator('.entry', { hasText: 'Чай с молоком и мёдом' }).innerText(), /250 мл/);
  assert.deepEqual(errs, []); console.log('OK tea'); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
