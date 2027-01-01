// Конец тренировки: node end.cjs <url> <папка снимков>
const { chromium } = require('playwright'), assert = require('node:assert'); const [url, out] = process.argv.slice(2);
(async () => {
  // Итог: часы проматываем, чтобы не ждать минуту. «Тяжело» делает следующую тренировку легче.
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU' }), errs = [], q = await c.newPage(); q.setDefaultTimeout(15000); q.on('pageerror', (e) => errs.push(e.stack.slice(0, 400))); await q.clock.install(); await q.goto(url); const Q = (n, o) => q.getByRole('button', { name: n, ...o });
  await Q('Движение').click(); await Q(/Тихая/).click(); await Q('Начать', { exact: true }).click(); await q.getByRole('timer').waitFor(); await q.getByRole('switch', { name: 'Упражнения показывает Барсик' }).click(); await q.clock.runFor(58000); await Q('Пауза').click(); await Q('Закончить', { exact: true }).click(); await q.getByText('Как было?').waitFor(); await q.clock.runFor(900); await q.screenshot({ path: `${out}/t9-end.png` });
  await Q('Тяжело').click(); await Q(/^Тихая/).click(); await q.getByText(/легче обычного/).waitFor(); await q.screenshot({ path: `${out}/t10-easier.png` });
  assert.deepEqual(errs, []); console.log('OK'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
