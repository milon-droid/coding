// Тренировка в браузере: node train.cjs <url> <папка снимков> [видео.mjpeg для камеры]
const { chromium } = require('playwright'), assert = require('node:assert'); const [url, out, cam] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(cam ? [`--use-file-for-fake-video-capture=${cam}`] : [])] });
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'ru-RU', permissions: ['camera'] }), p = await c.newPage(); p.setDefaultTimeout(15000); const errs = []; p.on('pageerror', (e) => errs.push(e.stack.slice(0, 400)));
  const B = (n, o) => p.getByRole('button', { name: n, ...o });
  await p.goto(url); await B('Движение').click(); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/t1-sport.png` });
  await B('По частям').click(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/t2-parts.png` });
  // Груза нет: вместо гантелей упражнения со своим весом; переключатель возвращает груз.
  await B(/Руки/).click(); const names = () => p.locator('.moves b').allInnerTexts(); const free = await names(); assert(await B('Без груза').getAttribute('aria-pressed') === 'true'); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/t3-free.png` });
  await B('С грузом').click(); await p.waitForTimeout(200); const heavy = await names(); assert.notDeepEqual(free, heavy); await B('Без груза').click(); await B('Назад').click(); await B('Всё тело').click();
  await B(/Сжигатель/).click(); while ((await names())[0] !== 'Прыжки ноги врозь' && !/Присед/.test((await names())[1])) await B(/Другой набор/).click();
  await B('Начать', { exact: true }).click(); await p.locator('.show canvas').waitFor(); await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/t4-cub.png` });
  // Поворот пальцем
  const box = await p.locator('.show').boundingBox(); await p.mouse.move(box.x + 60, box.y + 150); await p.mouse.down(); await p.mouse.move(box.x + 250, box.y + 150, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/t5-turn.png` });
  await p.getByRole('switch', { name: 'Упражнения показывает Барсик' }).click(); await p.locator('.show svg').waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/t6-man.png` }); await p.mouse.down(); await p.mouse.move(box.x + 60, box.y + 190, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/t7-man-turn.png` }); await p.getByRole('switch', { name: 'Упражнения показывает Барсик' }).click();
  // Ведём к приседаниям и считаем с камеры
  while (!/^Присед/.test(await p.locator('.player h2').innerText())) { await B(/Пропустить/).click(); await p.waitForTimeout(80); }
  await B('Считать повторы камерой').click(); await p.locator('.watch video').waitFor(); await p.locator('.watch .spin').waitFor({ state: 'detached', timeout: 40000 });
  if (cam) { await p.waitForTimeout(14000); const n = Number(await p.locator('.reps').innerText()); await p.screenshot({ path: `${out}/t8-cam.png` }); console.log('повторов', n); assert(n >= 1, 'камера не считает'); }
  await B('Выключить камеру').click(); await B('Пауза').click(); await B('Закончить', { exact: true }).click();
  await p.waitForTimeout(700); if (await p.getByText('Как было?').count()) { await p.screenshot({ path: `${out}/t9-end.png` }); await B('Тяжело').click(); await B(/Сжигатель/).click(); await p.getByText(/легче обычного/).waitFor(); await p.screenshot({ path: `${out}/t10-easier.png` }); }
  else console.log('меньше 45 секунд, итог не показан');
  // Барсик в комнате поверх камеры: ведём, увеличиваем, меняем движение
  while (await B('Назад').count()) await B('Назад').click(); await B('Дневник').click(); await B(/^Барсик/).click(); await B('Барсик в комнате').click(); await B('Снять').waitFor(); await p.mouse.move(190, 560); await p.mouse.down(); await p.mouse.move(250, 480, { steps: 4 }); await p.mouse.up(); await p.mouse.click(250, 480); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/t11-room.png` });
  const [d] = await Promise.all([p.waitForEvent('download'), B('Снять').click()]); await d.saveAs(`${out}/t12-photo.png`); await B('Закрыть').click(); await B('Барсик в комнате').waitFor();
  assert.deepEqual(errs, []); console.log('OK'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
