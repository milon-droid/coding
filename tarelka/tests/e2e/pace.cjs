// Темп и своё занятие. node pace.cjs <url> <куда снимки>
const { chromium } = require('playwright'), assert = require('assert'); const [url, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 1.5 }), B = (n, o) => p.getByRole('button', { name: n, ...o }), kcal = async () => Number((await B(/^Записать ·/).innerText()).replace(/\D/g, ''));
  await p.goto(url); await p.locator('#hello').waitFor({ state: 'detached' }); await B('Движение', { exact: true }).click(); await p.getByText('Записать своё').click();
  await B('Снег лопатой').click(); const mid = await kcal(); await B('Тяжело').click(); const top = await kcal(); await B('Спокойно').click(); const low = await kcal(); assert(low < mid && mid < top, [low, mid, top].join()); assert.equal(mid, 140);
  await B('Тяжело').click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/pace.png` });
  await B('Своё', { exact: true }).click(); assert(await B(/^Записать ·/).isDisabled()); await p.getByLabel('Чем занимались').fill('Мыл машину'); await B('Обычно', { exact: true }).click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/pace-own.png` });
  await B(/^Записать ·/).click(); await p.getByText(/Записано, \+98 ккал/).waitFor(); await B('Убрать: Мыл машину').waitFor(); await B('Дневник', { exact: true }).click(); await p.waitForTimeout(500); assert.match(await p.locator('.plate-n').textContent(), /2\s?098/);
  await p.reload(); await p.locator('#hello').waitFor({ state: 'detached' }); await p.waitForTimeout(400); assert.match(await p.locator('.plate-n').textContent(), /2\s?098/);
  console.log('OK pace'); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
