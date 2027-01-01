// Барсик, общий стол, голос тренера и открытка: node tests/e2e/irbis.cjs <url> <папка>
const { chromium } = require('playwright'), fs = require('fs');
const [url, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const ok = (x, m) => { if (!x) throw new Error(m); console.log('ок:', m); };
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', timezoneId: 'Asia/Almaty', reducedMotion: 'reduce' }), p = await c.newPage(), bad = [];
  p.on('pageerror', (e) => bad.push(e.message)); p.setDefaultTimeout(8000);
  await c.addInitScript(() => { window.__said = []; const s = { speak: (u) => window.__said.push(u.text), cancel() {} }; Object.defineProperty(window, 'speechSynthesis', { value: s }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; });
  await p.goto(url); await p.getByRole('button', { name: /^Барсик/ }).waitFor();
  const shot = (n, o = {}) => p.screenshot({ path: `${out}/${n}.png`, ...o });
  // Неделя с разными днями
  await p.evaluate(async () => {
    const d = (i) => { const x = new Date(); x.setDate(x.getDate() - i); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
    const db = await new Promise((r, j) => { const q = indexedDB.open('tarelka'); q.onsuccess = () => r(q.result); q.onerror = j; }), t = db.transaction(['entries', 'days'], 'readwrite');
    const day = (i, k, w, m) => { const date = d(i); if (k) ['breakfast', 'lunch', 'dinner'].forEach((meal, n) => t.objectStore('entries').put({ id: `t${i}${n}`, date, time: Date.now() - i * 864e5 + n, eaten: 1, source: 'Справочник', meal, title: ['Каша', 'Бешбармак', 'Рыба с рисом'][n], items: [{ name: 'Еда', grams: 300, per100: { kcal: k / 9, p: 8, f: 6, c: 20 } }] })); if (w || m) t.objectStore('days').put({ date, water: w, ...(m ? { moves: [{ name: 'Разминка', min: m, kcal: 40, at: 1 }] } : {}) }); };
    day(1, 2000, 2200, 12); day(2, 3200, 2200, 0); day(3, 1900, 300, 10); day(4, 3100, 200, 0); day(6, 2000, 2200, 15);
    await new Promise((r) => { t.oncomplete = r; });
  });
  await p.reload(); const card = p.getByRole('button', { name: /^Барсик/ }); await card.waitFor(); await shot('g1', { fullPage: true });
  const loaded = () => p.waitForFunction(() => { const i = document.querySelector('.cub img'); return i && i.complete && i.naturalWidth > 0; });
  await card.click(); await loaded(); await p.waitForTimeout(400); await shot('g2', { fullPage: true });
  const pic = () => p.locator('.cub img').getAttribute('src'), txt = () => p.locator('.cares').innerText(), days = p.locator('.paws button'); ok(await days.count() === 7, 'семь дней');
  const before = await txt(); await p.getByRole('button', { name: '+ бокал' }).click(); await p.waitForFunction((t) => document.querySelector('.cares').innerText !== t, before); ok(true, 'вода записывается');
  const day = async (i, want, re) => { await days.nth(i).click(); await loaded(); if (process.env.V) console.log(await pic(), (await txt()).replace(/\n/g, " ")); ok(new RegExp(`irbis/${want}(-h)?\\.`).test(await pic()) && re.test(await txt()), `день ${i}: ${want}`); await shot('g3-' + want); };
  await day(5, 'joy', /12 мин/); await day(4, 'ol', /объелся[^]*засиделся/); await day(3, 'd', /Миска пустая/); await day(2, 'odl', /объелся[^]*Миска пустая[^]*засиделся/); await day(1, 'sleep', /Записей нет/);
  await p.getByRole('button', { name: 'Погладить Барсика' }).click();
  await p.getByRole('button', { name: 'Назад' }).click();
  // Общий стол
  await p.getByRole('button', { name: 'Добавить', exact: true }).click(); await p.getByRole('button', { name: /Общий стол/ }).click();
  await p.getByRole('button', { name: 'Бешбармак, полтарелки' }).click(); await shot('t1', { fullPage: true });
  await p.getByRole('button', { name: 'Закуски', exact: true }).click(); for (let i = 0; i < 3; i++) await p.getByRole('button', { name: 'Баурсак, штука' }).click(); await shot('t2', { fullPage: true });
  await p.getByRole('button', { name: 'Меньше: Баурсак' }).click(); for (const n of ['Сладкое', 'Напитки']) { await p.getByRole('button', { name: n, exact: true }).click(); await shot('t_' + n, { fullPage: true }); } await p.getByRole('button', { name: 'Чай с молоком, бокал' }).click();
  await p.getByRole('button', { name: /^Записать/ }).click(); await p.getByText('Записано в дневник').waitFor(); ok(await p.getByRole('button', { name: /^(?!Убрать).*Общий стол/ }).count() > 0, 'общий стол записан одной записью');
  // Открытка
  await p.getByRole('button', { name: 'Прогресс', exact: true }).click(); await p.getByRole('button', { name: /Открытка недели/ }).click(); await p.locator('.card-page img').waitFor();
  const src = await p.locator('.card-page img').getAttribute('src'); fs.writeFileSync(`${out}/card.png`, Buffer.from(src.split(',')[1], 'base64')); ok(src.length > 50000, 'открытка нарисована');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Отправить' }).click()]); ok(/nedelya/.test(dl.suggestedFilename()), 'открытка сохраняется');
  await p.getByRole('button', { name: 'Назад' }).click();
  // Голос тренера
  await p.getByRole('button', { name: 'Движение', exact: true }).click(); await p.locator('main button.card, main .grid button, main li button').first().waitFor().catch(() => {}); await shot('v0');
  await p.getByRole('button', { name: /Разминка|Зарядка/ }).first().click(); await p.getByRole('button', { name: /^Начать/ }).click(); await p.waitForFunction(() => window.__said.length > 0); await shot('v1');
  await p.waitForFunction(() => window.__said.length > 1, null, { timeout: 15000 }); console.log((await p.evaluate(() => window.__said)).join(' | '));
  await p.getByRole('button', { name: 'Выключить голос тренера' }).click(); ok(await p.getByRole('button', { name: 'Включить голос тренера' }).count() === 1, 'голос выключается');
  if (bad.length) throw new Error('ошибки страницы: ' + bad.join('; ')); await b.close(); console.log('Готово');
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
