// Проверка собранного APK в эмуляторе Android: node android.cjs <apk> <фото.jpg> <папка снимков>
// Ключи не нужны: платный сервис проверяется заведомо неверным ключом, то есть настоящим отказом сервера.
const { _android } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), assert = require('node:assert');
const [apk, photo, out] = process.argv.slice(2), PKG = 'app.tarelka.diary';
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1e8, timeout: /monkey/.test(a.join(' ')) ? 400000 : 90000 }), sh = (c) => adb('shell', c).toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const note = (m, k = 'notice') => console.log(`::${k}::${String(m).replace(/\n/g, ' | ').slice(0, 900)}`);
const shot = (n) => fs.writeFileSync(`${out}/${n}.png`, adb('exec-out', 'screencap', '-p'));
const top = () => (sh('dumpsys activity activities').match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)\S*[^\n]*/) || [''])[0];
let step = 'установка', page = null;
// Сторож: шаг дольше четырёх минут значит зависание. Показываем, жива ли страница и чем занят телефон, и выходим.
let was = '', since = Date.now();
setInterval(async () => {
  if (step !== was) { was = step; since = Date.now(); return; } if (Date.now() - since < 240000 || step === 'обезьяна') return; since = Infinity;
  const ask = (f) => Promise.race([f().then(String, (e) => 'ошибка ' + e.message), sleep(15000).then(() => 'НЕ ОТВЕЧАЕТ')]), safe = (f) => { try { return f(); } catch (e) { return 'ошибка ' + String(e.message).slice(0, 200); } };
  note(`завис шаг «${step}»: страница: ${await ask(() => page.evaluate(() => JSON.stringify({ h: document.querySelector('h1')?.textContent, back: document.querySelectorAll('[aria-label="Назад"]').length, t: document.body.innerText.slice(0, 220), vis: document.visibilityState, hist: history.length })))}`, 'error');
  note('экран: ' + safe(top) + ' // ' + safe(() => (sh('dumpsys window').match(/mCurrentFocus[^\n]*/) || [''])[0]), 'error');
  note('процессор: ' + safe(() => sh('top -b -n 1 -m 8').split('\n').slice(3, 16).join(' ~ ')), 'error');
  note('журнал: ' + safe(() => adb('logcat', '-d', '-t', '400').toString().split('\n').filter((x) => /tarelka|chromium|Capacitor|ANR|camera|webview|gralloc|EGL/i.test(x)).slice(-7).map((x) => x.slice(6, 200)).join('\n')), 'error');
  try { shot('99-hang'); } catch {} process.exit(1);
}, 5000).unref();
(async () => {
  fs.mkdirSync(out, { recursive: true });
  adb('install', '-r', apk); sh('settings put global hide_error_dialogs 1');
  const [dev] = await _android.devices(); dev.setDefaultTimeout(60000);
  const errs = [];
  const start = async () => {
    sh(`am start -W -n ${PKG}/.MainActivity`);
    // Сразу после открытия связь со страницей может оборваться. Подключаемся снова, только если приложение то же самое: падение сменило бы процесс.
    let id = sh(`pidof ${PKG} || true`).trim(), p, again = 0;
    for (let n = 1; ; n++) {
      try { p = await (await dev.webView({ pkg: PKG })).page(); p.setDefaultTimeout(60000); await p.locator('#app > *').first().waitFor({ state: 'attached' }); await sleep(1500); await p.evaluate(() => document.title); break; }
      catch (e) { const now = sh(`pidof ${PKG} || true`).trim();
        // WebView сам берёт шрифт у сервисов Google. Если они перезапустились в эту секунду, Android закрывает и нас. Это не наше падение: записываем и открываем снова, но только один раз и только по точной причине.
        const gms = id && !now && adb('logcat', '-d', '-b', 'events').toString().split('\n').find((l) => l.includes(`am_kill`) && l.includes(`,${id},${PKG},`) && /FontsProvider in dying proc com\.google\.android\.gms/.test(l));
        if (gms && !again++) { note(`${step}: сервисы Google перезапустились, Android закрыл приложение вместе с ними; открываю снова`, 'warning'); sh(`am start -W -n ${PKG}/.MainActivity`); id = sh(`pidof ${PKG} || true`).trim(); continue; }
        assert(id && now === id, `приложение упало при запуске: ${id} → ${now || 'мёртво'}; ${e.message}`); if (n === 3) throw e; note(`${step}: связь оборвалась сразу после запуска, процесс ${id} жив, подключаюсь снова`, 'warning'); await sleep(2000); }
    }
    p.on('pageerror', (e) => errs.push(String(e))); page = p; return p;
  };
  const ai = async (name) => { await btn('Настройки').click(); await btn(/ИИ/).click(); if (!(await p.getByRole('radio', { name }).isVisible())) await p.getByText('Кто распознаёт еду').click(); await p.getByRole('radio', { name }).click(); };
  const tap = (re) => { sh('uiautomator dump /sdcard/u.xml'); const n = (sh('cat /sdcard/u.xml').match(/<node [^>]*>/g) || []).find((x) => re.test(x)); if (!n) return false;
    const [a, b, c, d] = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number); sh(`input tap ${(a + c) / 2} ${(b + d) / 2}`); return true; };
  /** В самом конце: случайные касания всего подряд. */
  const wild = () => {
    step = 'обезьяна'; adb('logcat', '-c'); const out = sh(`monkey -p ${PKG} --pct-syskeys 0 --pct-appswitch 3 --throttle 70 -s 23 900 2>&1 || true`); if (/NOT RESPONDING|ANR in/.test(out)) { try { adb('root'); } catch {} execFileSync('sleep', ['6']); try { adb('wait-for-device'); const f = sh('ls -t /data/anr | head -1').trim(), t = sh(`cat /data/anr/${f}`), i = t.indexOf('"main" prio'); note('где завис: ' + t.slice(i, i + 3000).split('\n').filter((x) => /^\s+(at|native:)|main/.test(x)).slice(0, 26).map((x) => x.trim().slice(0, 130)).join(' | '), 'error'); } catch (e) { note('след зависания: ' + e.message.slice(0, 200), 'error'); } } assert(!/CRASH|NOT RESPONDING|ANR in/.test(out), 'обезьяна уронила: ' + out.split('\n').filter((l) => /Reason|CRASH|RESPONDING|ANR|TOTAL|Load:|tarelka|webview/i.test(l)).slice(0, 14).join(' | ').slice(0, 1200)); assert(!/FATAL EXCEPTION[\s\S]{0,300}app\.tarelka/.test(adb('logcat', '-d').toString()), 'падение от случайных нажатий'); note('900 случайных действий: без падений');
  };
  /** Виджет, напоминания, шаги, голос и измерение: то, что работает только в приложении. */
  const native = async () => {
    step = 'напоминания'; if (Number(sh('getprop ro.build.version.sdk')) >= 33) sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
    await btn('Настройки').click(); await btn(/Режим и напоминания/).click(); for (const n of [/Записать еду/, /Выпить воды/, /Размяться/]) await p.getByRole('switch', { name: n }).click(); await sleep(2500); shot('10-remind');
    assert(top().includes(PKG), 'напоминания увели из приложения: ' + top()); const alarms = (sh('dumpsys alarm').match(/app\.tarelka\.diary[^\n]*TimedNotificationPublisher|TimedNotificationPublisher/g) || []).length; assert(alarms > 0, 'напоминания не поставлены');
    step = 'шаги'; await btn(/Режим и напоминания/).click(); await btn(/Виджеты и часы/).click(); await sleep(1500); const hc = await btn(/Подключить часы/).innerText(); shot('11-phone');
    if (Number(sh('getprop ro.build.version.sdk')) >= 34) { for (const x of ['READ_STEPS', 'READ_EXERCISE', 'READ_TOTAL_CALORIES_BURNED']) sh(`pm grant ${PKG} android.permission.health.${x} 2>&1 || true`);
      const r = await p.evaluate(() => window.Capacitor.Plugins.Tarelochnik.healthFits({ from: Date.now() - 864e5, to: Date.now() }).then(async (x) => JSON.stringify([x, await window.Capacitor.Plugins.Tarelochnik.healthApps()]), (e) => 'отказ: ' + e.message)); assert(!/отказ/.test(r), 'Health Connect: ' + r); note(`тренировки из Health Connect: ${r}`); }
    step = 'виджет'; await btn('Добавить виджет: Мой день').click(); await sleep(4000); shot('12-pin'); let pinned = false;
    for (let i = 0; i < 3 && !pinned; i++) { pinned = tap(/text="(Add to home screen|Add automatically|Add|Добавить)"/i); await sleep(3000); }
    sh('input keyevent 3'); await sleep(3500); shot('13-widget'); let drunk = 'виджет не закреплён лаунчером', hit = false;
    // Лаунчер мог положить виджет на соседний экран.
    for (let i = 0; pinned && i < 3 && !(hit = tap(/content-desc="Выпить бокал воды"/)); i++) { sh('input swipe 900 1000 150 1000 250'); await sleep(2000); }
    if (pinned && !hit) { const ui = (sh('cat /sdcard/u.xml').match(/(?:text|content-desc)="[^"]+"/g) || []).join(' ').slice(0, 350), w = (sh('dumpsys appwidget').match(/app\.tarelka[^\n]*/g) || []).slice(0, 4).join(' ; ').slice(0, 300); note(`виджет не найден на экране: ${top()} // ${ui} // ${w}`); }
    if (hit) { await sleep(2500); shot('14-widget-water'); tap(/content-desc="Еда \d/); await sleep(1500); }
    sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(2500); while (await btn('Назад').count()) await btn('Назад').click();
    const water = await p.locator('.water b').innerText(); if (hit) { const w = (sh('cat /sdcard/u.xml').match(/text="Вода[^"]*"/) || ['нет'])[0], b = (sh('dumpsys activity broadcasts history').match(/diary\.DRINK/g) || []).length; if (!/^1/.test(water)) note(`виджет: ${w}; нажатий дошло ${b}`); assert.match(water, /^1/, 'вода с виджета: ' + water); drunk = 'вода с виджета дошла'; }
    step = 'ярлык'; sh('input keyevent 3'); await sleep(1500); sh(`am start -n ${PKG}/.MainActivity --es go move`); await p.getByRole('heading', { name: 'Движение' }).waitFor(); shot('15-sport');
    step = 'тренировка'; await btn(/Тихая/).click(); await btn('Начать', { exact: true }).click(); await sleep(7000); await p.getByRole('timer').waitFor(); shot('16-player');
    step = 'таймер на заблокированном экране'; { const left = async () => Number(await p.getByRole('timer').innerText()); const box = (sh('dumpsys notification --noredact').match(/channel=workout[^\n]*/) || [''])[0]; assert(box, 'уведомления с таймером нет'); const a = await left(); sh('input keyevent 223'); await sleep(9000); const b = await left(); sh('input keyevent 224'); await sleep(1500); shot('16b-lock'); sh('wm dismiss-keyguard; input keyevent 82'); await sleep(1500); note(`погашенный экран 9 с: было ${a}, стало ${b}`); assert(a - b >= 7 || b > a, `таймер стоял: ${a} и ${b}`); }
    step = 'шрифт во время тренировки'; { const size = () => p.evaluate(() => { const e = document.createElement('p'); e.style.cssText = 'position:fixed;font:16px/normal sans-serif'; e.textContent = 'Тест'; document.body.append(e); const h = e.offsetHeight; e.remove(); return h; }); await p.evaluate(() => { window.same = 1; }); const a = await size(); sh('settings put system font_scale 1.3'); let b = a; for (let i = 0; i < 20 && b <= a; i++) { await sleep(1000); b = await size(); } if (b <= a) note('шрифт системы: ' + sh('settings get system font_scale') + ' ' + (sh('dumpsys activity activities').match(/mGlobalConfig[^\n]{0,40}|fontScale[^ ]*/g) || []).slice(0, 4).join(' ')); assert.equal(await p.evaluate(() => window.same), 1, 'экран пересоздан'); await p.getByRole('timer').waitFor(); assert(b > a, `шрифт не вырос: ${a} и ${b}`); shot('16c-font'); sh('settings put system font_scale 1.0'); await sleep(2500); assert.equal(await p.evaluate(() => window.same), 1, 'экран пересоздан'); await p.getByRole('timer').waitFor(); note(`шрифт на тренировке: ${a} → ${b}, тренировка продолжается`); }
    step = 'голосовые команды'; sh(`pm grant ${PKG} android.permission.RECORD_AUDIO`); sh('svc wifi enable; svc data enable'); await sleep(12000); // речь скачивается один раз
    await p.evaluate(() => { window.__said = []; window.Capacitor.Plugins.Tarelochnik.addListener('ears', (x) => window.__said.push(x.text)); }); await btn('Слушать команды голосом').click();
    const said = () => p.evaluate(() => window.__said.join(' | ')); for (let i = 0; i < 180 && !/готов|не /.test(await said()) && await btn('Не слушать команды').count(); i++) await sleep(1000);
    await sleep(6000); assert(/Голос готов/.test(await said()) && await btn('Не слушать команды').count(), 'голос выключился: ' + await said() + ' / ' + await p.evaluate(() => document.querySelector('.toast')?.textContent)); sh('svc wifi disable; svc data disable'); note('голос: ' + sh(`dumpsys activity services ${PKG}`).match(/isForeground=\w+[^\n]*/)?.[0]); await btn('Не слушать команды').click();
    await btn('Закончить тренировку').click(); await btn('Закончить', { exact: true }).click(); await p.waitForTimeout(1200); if (await btn('В самый раз').count()) { shot('17-how'); await btn('В самый раз').click(); } while (await btn('Назад').count()) await btn('Назад').click(); await btn('Дневник').click();
    step = 'голос'; await btn('Голос').click(); await sleep(4000); shot('17-voice'); if (!top().includes(`${PKG}/.Main`) && !top().includes(`${PKG}/app.tarelka.diary.Main`)) { sh('input keyevent 4'); await sleep(2000); } await p.fill('#desc', 'на обед бешбармак и бокал чая с молоком'); await btn('Посчитать').click(); await p.waitForSelector('#title');
    // Экран комнаты с вопросом о камере закрывает наш: система сохраняет его состояние, и тяжёлый вызов здесь ронял приложение.
    step = 'Барсик в комнате: запуск'; { const id = () => sh(`pidof ${PKG} || true`).trim(), was = id();
      await p.evaluate(() => { const T = window.Capacitor.Plugins.Tarelochnik, one = btoa('\0'.repeat(1500000)); return T.roomKit({ vert: '', frag: '', sv: '', sf: '', bones: 20, fps: 30, frames: [one, one, one] }).then(() => { T.room().catch(() => {}); }); });
      await sleep(3000); const at = top(); sh('input keyevent 3'); await sleep(3000); assert(was && id() === was, 'приложение упало при входе в комнату'); note('вход в комнату: ' + at.slice(-60));
      sh(`am start -n ${PKG}/.MainActivity`); await sleep(2000); for (let i = 0; i < 3 && !top().includes('.MainActivity'); i++) { sh('input keyevent 4'); await sleep(1500); } }
    step = 'измерение камерой'; sh(`pm grant ${PKG} android.permission.CAMERA`); await btn(/^(?!Убрать|Не пред).*Бешбармак/).first().click(); await btn(/Измерить камерой/).click(); await sleep(5000); const ar = top(); shot('18-ar'); for (let i = 0; i < 3 && !/MainActivity/.test(top()); i++) { sh('input keyevent 4'); await sleep(2000); } assert(/MainActivity/.test(top()), 'после измерения: ' + top());
    await btn('Записать в дневник').click(); await p.getByText(/Бешбармак/).first().waitFor();
    if (!old) { step = 'Барсик в комнате'; while (await btn('Назад').count()) await btn('Назад').click(); await btn('Дневник').click(); await btn(/^Барсик/).click(); await btn('Барсик в комнате').click(); await sleep(12000); shot('18-room'); const ar = top(); note('комната: ' + ar.slice(-70)); if (/RoomActivity|vending|arcore|ar\.core/i.test(ar)) { sh('input keyevent 4'); await sleep(2500); } else { await btn('Снять').waitFor(); await btn('Закрыть').click(); } await btn('Назад').click(); }
    step = 'засиделся'; sh(`pm grant ${PKG} android.permission.ACTIVITY_RECOGNITION || true`); await btn('Настройки').click(); await btn(/Режим и напоминания/).click(); await p.getByRole('switch', { name: /Засиделся/ }).click(); await sleep(2500); note('засиделся: ' + (await p.getByRole('switch', { name: /Засиделся/ }).getAttribute('aria-checked'))); await btn('Назад').click();
    // Заставка и вид: выбранный тёмный вид виден с первого кадра, даже если телефон светлый; и наоборот.
    for (const [night, mode, rgb] of [[true, 'dark', /14, 24, 27/], [false, 'light', /246, 250, 251/]]) {
      step = 'заставка ' + mode; while (await btn('Назад').count()) await btn('Назад').click(); await btn('Дневник').click(); await btn('Настройки').click(); { const sw = p.getByRole('switch', { name: 'Тёмный вид' }); if ((await sw.getAttribute('aria-checked') === 'true') !== night) await sw.click(); assert.equal(await sw.getAttribute('aria-checked'), String(night)); } await sleep(1200); shot(`19-${mode}-settings`);
      sh(`am force-stop ${PKG}`); await sleep(1200); sh(`am start -n ${PKG}/.MainActivity`); for (let i = 0; i < 5; i++) shot(`20-${mode}-${i}`);
      p = await start(); await p.locator('.hero').waitFor(); await p.locator('#hello').waitFor({ state: 'detached' }); assert.match(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), rgb, 'вид не сохранился');
    }
    step = 'поворот и крупный шрифт'; sh('settings put system accelerometer_rotation 0; settings put system user_rotation 1'); await sleep(3000); shot('21-land'); assert(await btn('Добавить', { exact: true }).isVisible(), 'после поворота нет кнопок'); sh('settings put system user_rotation 0; settings put system font_scale 1.3'); await sleep(3000); shot('22-font'); assert(top().includes(PKG), 'крупный шрифт закрыл приложение: ' + top());
    // Открываем заново и смотрим, что запись на месте.
    sh('settings put system font_scale 1.0'); await sleep(1500); sh(`am force-stop ${PKG}`); await sleep(1500); p = await start(); await p.locator('#hello').waitFor({ state: 'detached' }); await p.getByText(/Бешбармак/).first().waitFor();
    assert(!/FATAL EXCEPTION[\s\S]{0,300}app\.tarelka/.test(adb('logcat', '-d').toString()), 'падение');
    note(`телефонные функции: напоминаний ${alarms}; ${drunk}; шаги: ${hc}; измерение: ${ar.slice(-90)}`);
  };
  const old = Number((sh('dumpsys webviewupdate').match(/Current WebView package[^\n]*?, (\d+)\./) || [])[1]) < 97;
  const wv = sh('dumpsys webviewupdate').match(/Current WebView package[^\n]*/)?.[0];
  step = 'запуск без сети'; sh('svc wifi disable; svc data disable');
  // Несколько холодных запусков подряд: сбой, который случается через раз, не должен проскочить.
  // Самый первый запуск после установки: данных ещё нет. Если связь со страницей пропала, выясняем, упало ли приложение.
  const pid = () => sh(`pidof ${PKG} || true`).trim(); let lost = 0;
  for (let i = 1; i <= 6; i++) {
    step = `первый запуск ${i}`; if (i > 1) { sh(`pm clear ${PKG}`); await sleep(1000); } const x = await start(), was = pid(), t0 = Date.now();
    try { await x.getByText('Тарелка пустая').waitFor(); await sleep(2500); await x.evaluate(() => document.title); }
    catch (e) {
      const ms = Date.now() - t0; await sleep(2000); const now = pid(), info = sh(`dumpsys activity exit-info ${PKG} || true`).replace(/\s+/g, ' ').slice(0, 500), starts = (adb('logcat', '-d').toString().match(/Starting BridgeActivity/g) || []).length;
      note(`связь пропала через ${ms} мс: процесс был ${was}, стал ${now || 'мёртв'}; запусков экрана ${starts}; ${top()}; ${info}`, 'warning');
      note(adb('logcat', '-d').toString().split('\n').filter((l) => l.includes(` ${was} `) || /ActivityManager|ActivityTaskManager|adbd|webview/i.test(l) && /tarelka|webview|adbd/.test(l)).slice(-14).map((l) => l.slice(6, 170)).join('\n').slice(0, 2000), 'warning');
      assert.equal(now, was, 'приложение упало: ' + e.message); shot(`00-lost-${i}`); lost++;
      const y = await (await dev.webView({ pkg: PKG })).page(); await y.getByText('Тарелка пустая').waitFor();
    }
    sh(`am force-stop ${PKG}`); await sleep(1500);
  }
  note(`первых запусков 6, обрывов связи без падения приложения: ${lost}`);
  for (let i = 1; i <= 3; i++) { step = `холодный запуск ${i}`; const x = await start(); await x.getByText('Тарелка пустая').waitFor(); await sleep(2500); await x.evaluate(() => document.title); sh(`am force-stop ${PKG}`); await sleep(1500); }
  step = 'запуск без сети';
  let p = await start(); const btn = (n, o) => p.getByRole('button', { name: n, ...o });
  await p.getByText('Тарелка пустая').waitFor(); await sleep(1500); shot('01-start');
  const box = await p.evaluate(() => ({ w: innerWidth, sw: document.documentElement.scrollWidth, nav: document.querySelector('nav').getBoundingClientRect().bottom, h: innerHeight }));
  assert(box.sw <= box.w && box.nav <= box.h + 1, JSON.stringify(box));

  step = 'офлайн-модель'; await btn('Добавить', { exact: true }).click();
  const t = Date.now(); await p.setInputFiles('#gal', { name: 'p.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(photo) });
  // Модели считает родной движок: если он не завёлся, приложение молча перейдёт на страницу, поэтому спрашиваем его прямо.
  const eyes = await p.evaluate(async () => { const t = Date.now(); try { await window.Capacitor.Plugins.Eyes.warm(); return 'готов, ждали ' + (Date.now() - t) + ' мс'; } catch (e) { return 'ОШИБКА ' + (e.message || e); } }); note('родной движок: ' + eyes); assert(!/ОШИБКА/.test(eyes), eyes);
  if (old) { // Старый WebView сам считать не умеет, но с родным движком фото узнаётся и на нём.
    await p.waitForSelector('#title', { timeout: 120000 }); const seen = await p.inputValue('#title'); note(`старый WebView, фото: ${seen}, ${Date.now() - t} мс`); assert(/Пицца/.test(seen), seen); shot('02-old');
    await btn('Записать в дневник').click(); await p.getByText('Пицца').first().waitFor(); await btn('Добавить', { exact: true }).click();
    await btn('Найти', { exact: true }).click(); await p.fill('#q', 'сырн'); await btn(/^(?!Убрать|Не пред).*Сырники/).first().click(); await btn('Записать в дневник').click(); await p.getByText('Сырники').first().waitFor(); shot('03-day');
    await sleep(1500); sh(`am force-stop ${PKG}`); await sleep(1500); p = await start(); await p.getByText('Сырники').first().waitFor(); await native();
    assert.deepEqual(errs, []); wild(); note(`OK (старый WebView) ${wv}`); await dev.close(); return;
  }
  await p.waitForSelector('#title', { timeout: 120000 }); const title = await p.inputValue('#title'), ms = Date.now() - t; shot('02-offline');
  const kcal = await p.locator('.big').innerText(); await btn('Записать в дневник').click(); await p.getByText(title).first().waitFor(); shot('03-day');

  step = 'перезапуск'; await sleep(1500); sh(`am force-stop ${PKG}`); await sleep(1500);
  p = await start(); await p.getByText(title).first().waitFor();

  await native();
  // Упаковка: узнаётся без сети по надписям; незнакомая — приложение прямо говорит, что её нет.
  step = 'товар без сети'; const t2 = Date.now(); await btn('Добавить', { exact: true }).click(); await p.setInputFiles('#gal', { name: 'k.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(`${__dirname}/karavan.jpg`) });
  await p.getByText('Какой это товар?').waitFor({ timeout: 120000 }); const good = await p.inputValue('#title'), ms2 = Date.now() - t2; shot('03b-pack'); assert(/Караван/.test(good), good);
  await btn('Записать в дневник').click(); await p.getByText(good).first().waitFor();
  step = 'незнакомый товар без сети'; const t3 = Date.now(); await btn('Добавить', { exact: true }).click(); await p.setInputFiles('#gal', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(`${__dirname}/alenka.jpg`) });
  await p.getByText(/В приложении этого товара нет/).waitFor({ timeout: 120000 }); const ms3 = Date.now() - t3; await p.getByText(/похожие товары/).waitFor(); shot('03c-none'); await btn('Назад').click(); await btn('Назад').click();

  step = 'камера'; sh(`pm grant ${PKG} android.permission.CAMERA`);
  await btn('Добавить', { exact: true }).click(); await btn(/Сфотографировать/).click(); await sleep(9000);
  const cam = top(); shot('04-camera'); assert(/camera/i.test(cam), 'камера не открылась: ' + cam);
  // Настоящий снимок виртуальной камерой: затвор, «Готово», разбор в приложении.
  for (let i = 0; i < 4 && tap(/text="(Next|NEXT|Got it|While using the app|OK|Turn on|No thanks)"/i); i++) await sleep(2500);
  let snap = 'снимок не сделан';
  if (tap(/(content-desc="(Shutter|Take photo|Capture)[^"]*"|resource-id="[^"]*shutter_button")/i)) { await sleep(6000); shot('04b-shot');
    if (tap(/(content-desc="Done"|resource-id="[^"]*done_button")/i)) { await p.locator('#title, #fq, .fail').first().waitFor({ timeout: 90000 }); snap = 'снято камерой: ' + ((await p.locator('#title').count()) ? await p.inputValue('#title') : (await p.locator('main:visible').innerText()).slice(0, 80)); shot('04c-result'); sh('input keyevent 4'); await sleep(1500); await btn('Добавить', { exact: true }).click().catch(() => {}); } }
  for (let i = 0; i < 3 && !top().includes(PKG); i++) { sh('input keyevent 4'); await sleep(2500); }
  assert(top().includes(PKG), 'не вернулись: ' + top());

  step = 'сканер'; await btn('Штрихкод').click();
  await p.waitForFunction(() => { const v = document.querySelector('video'); return v && v.videoWidth > 0 && v.currentTime > 0; }); shot('05-scan');
  step = 'кнопка «Назад»'; sh('input keyevent 4'); await btn(/Сфотографировать/).waitFor();

  step = 'сеть: неверный ключ'; sh('svc wifi enable; svc data enable');
  for (let i = 0; i < 40 && !/1 received/.test((() => { try { return sh('ping -c1 -W2 8.8.8.8 || true; echo; curl -sI -m 5 https://api.anthropic.com >/dev/null 2>&1 && echo 1 received || true'); } catch { return ''; } })()); i++) await sleep(1500);
  await sleep(8000); sh('input keyevent 4'); await sleep(1000); await ai(/Claude/); await p.getByText('Ключ Claude').waitFor();
  await p.fill('#key', 'sk-ant-not-a-real-key'); await p.locator('#key').blur(); await p.getByText('Ключ сохранён').waitFor(); await btn('Назад').click();
  // Поиск еды на снимке: приложение молчит, если он сломан, поэтому спрашиваем его напрямую.
  step = 'поиск еды'; const found = await p.evaluate(async (src) => {
    const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 640; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 640, 640);
    const d = g.getImageData(0, 0, 640, 640).data; let s = ''; for (let i = 0; i < d.length; i += 4) s += String.fromCharCode(d[i], d[i + 1], d[i + 2]);
    const t = Date.now(), r = await window.Capacitor.Plugins.Eyes.spot({ px: btoa(s) }), v = new Float32Array(Uint8Array.from(atob(r.box), (x) => x.charCodeAt(0)).buffer); return { ms: Date.now() - t, n: v.length / 6, best: [...v.subarray(0, 48)].filter((_, i) => i % 6 > 3).map((x) => +x.toFixed(2)) };
  }, 'data:image/jpeg;base64,' + fs.readFileSync(photo).toString('base64'));
  note(`поиск еды: ${JSON.stringify(found)}`); assert(found.n === 100 && found.best.some((k, i) => i % 2 && k === 144 && found.best[i - 1] > 0.3), 'пицца на снимке не найдена');
  await btn('Добавить', { exact: true }).click(); await p.setInputFiles('#gal', { name: 'p.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(photo) });
  await p.locator('.fail').waitFor({ timeout: 90000 }); const bad = await p.locator('.fail p').innerText(); shot('06-key'); assert(/Ключ не подош/.test(bad), bad);

  step = 'сеть: штрихкод'; await btn('Штрихкод').click(); await p.fill('#code', '3017620422003'); await btn('Найти').click();
  await p.locator('#title, .fail').first().waitFor({ timeout: 60000 }); const off = (await p.locator('#title').count()) ? await p.inputValue('#title') : 'ОШИБКА: ' + (await p.locator('.fail p').innerText()); shot('07-barcode');

  step = 'сеть: поиск товара'; for (let i = 0; i < 3 && await btn('Назад').count(); i++) await btn('Назад').click();
  await ai(/Без интернета/); await btn('Назад').click(); await btn('Добавить', { exact: true }).click(); await btn('Найти', { exact: true }).click(); await p.fill('#q', 'milka oreo'); await btn(/Искать .* в интернете/).click();
  await p.locator('.list .entry').first().waitFor({ timeout: 60000 }); const net = (await p.locator('.list .entry b').first().innerText()) + ((await p.locator('.note').count()) ? ' | ' + (await p.locator('.note').innerText()) : ''); shot('08-net');

  assert.deepEqual(errs, []); assert(!/FATAL EXCEPTION[\s\S]{0,300}app\.tarelka/.test(adb('logcat', '-d').toString()));
  wild(); note(`OK ${wv}; фото: ${title}, ${kcal}, ${ms} мс; товар: ${good}, ${ms2} мс; второй ${ms3} мс; ${snap}; штрихкод 3017620422003: ${off}; поиск в сети: ${net}; неверный ключ: ${bad}`);
  await dev.close();
})().catch(async (e) => {
  // Нет самого телефона — это сбой эмулятора, а не приложения: остальное спрашивать не у кого.
  const there = () => /\tdevice\b/.test(execFileSync('adb', ['devices'], { timeout: 20000 }).toString());
  try { if (!there()) { await sleep(30000); if (!there()) { note(`${step}: эмулятор пропал; ${e.message}`, 'error'); process.exit(1); } } } catch {}
  try { shot('99-fail'); } catch {} let l = ''; try { l = adb('logcat', '-d').toString().split('\n').filter((x) => /Capacitor|FATAL|Console|chromium.*(ERROR|FATAL)/.test(x)).slice(-6).join('\n'); } catch {} let why = ''; try { why = adb('logcat', '-d').toString().split('\n').filter((x) => /app\.tarelka|com\.google\.android\.webview|lowmemorykiller|libc |DEBUG|cr_|enderProcess|FATAL EXCEPTION|Fatal signal/.test(x) && /Kill|kill|died|FATAL|Fatal|Force stop|force-stop|crash|ANR|replaced|low|gone|signal|abort/i.test(x)).slice(-8).map((x) => x.slice(6, 230)).join('\n'); } catch {}
  // Связь теста со страницей рвётся и сама по себе. Если процесс жив и Android экран не пересоздавал, начинаем один раз заново.
  let live = '', redo = 'не узнать'; try { live = sh(`pidof ${PKG} || true`).trim(); redo = adb('logcat', '-d', '-b', 'events').toString().split('\n').filter((x) => /(wm|am)_(relaunch|destroy|finish)\w*activity|(wm|am)_(crash|anr|proc_died|kill)/i.test(x) && x.includes('tarelka')).slice(-5).map((x) => x.slice(6, 190)).join('\n'); } catch {}
  const cut = /has been closed/.test(e.message), now = (() => { try { return Date.parse(sh("date '+%Y-%m-%dT%H:%M:%S'").trim()); } catch { return 0; } })(), fresh = live && redo.split('\n').some((x) => { const t = Date.parse(`${new Date(now).getFullYear()}-${(adb('logcat', '-d', '-b', 'events').toString().split('\n').find((l) => l.includes(x)) || '').slice(0, 14).trim().replace(' ', 'T')}`); return now - t < 90000; });
  if (cut) note(`связь прервалась на шаге «${step}»: процесс ${live || 'мёртв'}; экран пересоздан недавно: ${fresh}; ${redo}`, 'warning');
  if (cut && live && !fresh && !process.env.AGAIN) { sh(`pm clear ${PKG}`); try { execFileSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, AGAIN: '1' } }); process.exit(0); } catch { process.exit(1); } }
  const seen = page && !cut ? await Promise.race([page.evaluate(() => document.body.innerText.slice(0, 400)).catch((x) => String(x)), sleep(15000).then(() => 'не отвечает')]) : ''; if (seen) note('на экране: ' + seen, 'error');
  note(`${step}: ${e.message}`, 'error'); note(why || 'процесс не убивали', 'error'); note(l, 'error'); process.exit(1); });
