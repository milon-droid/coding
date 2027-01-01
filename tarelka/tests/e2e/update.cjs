// Обновление по частям в настоящем Android. node update.cjs <старый.apk> <папка с обновлением> <номер новой сборки>
const { _android } = require('playwright'), { execFileSync } = require('child_process'), assert = require('assert');
const [apk, dir, code] = process.argv.slice(2), PKG = 'app.tarelka.diary', adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 27, timeout: 180000 }).toString(), sh = (c) => adb('shell', c), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const note = (t, k = 'notice') => console.log(`::${k}::${String(t).replace(/\n/g, ' | ')}`), ver = () => (sh(`dumpsys package ${PKG}`).match(/versionCode=(\d+)/) || [])[1];
(async () => {
  adb('install', '-r', '-d', apk); sh(`pm clear ${PKG}`); sh('rm -rf /data/local/tmp/up; mkdir -p /data/local/tmp/up'); adb('push', dir + '/.', '/data/local/tmp/up/'); sh('chmod 755 /data/local/tmp/up; chmod 644 /data/local/tmp/up/*.json /data/local/tmp/up/*.bin');
  const [dev] = await _android.devices(); dev.setDefaultTimeout(60000); const open = async () => { sh(`am start -W -n ${PKG}/.MainActivity`); const p = await (await dev.webView({ pkg: PKG })).page(); await p.getByText('Тарелка пустая').waitFor(); await sleep(2000); return p; };
  let p = await open(); const call = (m, o) => p.evaluate(([m, o]) => window.Capacitor.Plugins.Tarelochnik[m](o).then((x) => x, (e) => ({ bad: e.message, why: e.code })), [m, o]);
  note('обновление из сети: ' + JSON.stringify(await call('updateCheck', {})));
  await p.getByRole('button', { name: 'Выпить бокал воды' }).click(); await sleep(1500); const water = await p.locator('.water b').innerText(), was = ver();
  const t = Date.now(), x = await call('updateCheck', { from: '/data/local/tmp/up' }); assert(x.version && x.ready, 'обновление не найдено: ' + JSON.stringify(x)); const size = x.size, ms = Date.now() - t;
  sh(`appops set ${PKG} REQUEST_INSTALL_PACKAGES allow`); await sleep(1000); if (!sh(`pidof ${PKG} || true`).trim()) { p = await open(); await call('updateCheck', { from: '/data/local/tmp/up' }); }
  call('updateGo', {}).then((r) => { if (r.bad) note('ответ: ' + r.bad, 'warning'); }, () => {});
  let asked = false; for (let i = 0; i < 60 && ver() !== code; i++) { await sleep(2000);
    if (!asked && /packageinstaller|PackageInstaller/.test(sh('dumpsys activity activities').match(/(topResumedActivity|mResumedActivity)[^\n]*/)?.[0] ?? '')) { sh('uiautomator dump /sdcard/u.xml'); const n = (sh('cat /sdcard/u.xml').match(/<node [^>]*>/g) || []).find((l) => /text="(Update|Install|UPDATE|INSTALL)"/.test(l)); if (n) { const [a, b, c, d] = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number); sh(`input tap ${(a + c) / 2} ${(b + d) / 2}`); asked = true; } } }
  assert.equal(ver(), code, 'новая версия не встала'); await sleep(4000);
  p = await open(); assert.equal(await p.locator('.water b').innerText(), water, 'дневник не сохранился');
  note(`OK обновление: ${was} → ${code}, скачано ${size} байт, проверка ${ms} мс, Android ${asked ? 'спросил' : 'не спрашивал'}, дневник цел`); await dev.close();
})().catch((e) => { note('обновление: ' + e.message, 'error'); try { note(adb('logcat', '-d').split('\n').filter((x) => /PackageInstaller|AndroidRuntime|tarelka.*(denied|Exception)/i.test(x)).slice(-10).map((x) => x.slice(6, 220)).join('\n'), 'error'); } catch {} process.exit(1); });
