// Обезьяна: случайно жмёт, пишет и возвращается по всему приложению. Ищет ошибки, пустые экраны, тупики, наезжающие и бледные надписи.
// node monkey.cjs <url> <зерно> <секунд> <ш> <в> <light|dark> <fest|plain> [масштаб] ; AXE=путь к axe.min.js — проверка контраста
const { chromium } = require('playwright'), fs = require('fs'); const [url, seed, secs, W, H, mode, fest, zoom = '1'] = process.argv.slice(2);
let x = +seed * 7919 + 1; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, pick = (l) => l[Math.floor(rnd() * l.length)];
const TEXT = ['', '0', '-5', '99999999999', '12,5', 'плов', '<b>x</b>', '😀😀', 'а'.repeat(400), '1e9', "'; drop", '   ', 'стакан молока и два яйца'];
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }), c = await b.newContext({ viewport: { width: +W, height: +H }, colorScheme: mode, hasTouch: true, isMobile: true, serviceWorkers: 'block' }), p = await c.newPage(), bad = new Map(), log = []; let n = 0; const seen = new Set();
  const say = (t) => { const k = t.replace(/\d+/g, '#').slice(0, 160); if (!bad.has(k)) { bad.set(k, log.slice(-6).join(' → ')); console.log(`[${seed}] ${t}\n      путь: ${bad.get(k)}`); } };
  p.on('pageerror', (e) => say('ОШИБКА ' + (e.stack || e).slice(0, 300))); p.on('dialog', (d) => d.accept().catch(() => {})); p.on('crash', () => say('ВЫЛЕТ')); c.on('page', (q) => q !== p && q.close().catch(() => {}));
  await c.route((u) => !u.href.startsWith(url) && !/^(data|blob):/.test(u.href), (r) => r.abort());
  await p.addInitScript(([z, t]) => { localStorage.setItem('theme', t); if (z !== '1') addEventListener('DOMContentLoaded', () => { document.body.style.zoom = z; }); }, [zoom, mode]);
  await p.goto(url); await p.locator('#hello').waitFor({ state: 'detached' });
  await p.evaluate(([t, f]) => new Promise((r) => { const o = indexedDB.open('tarelka'); o.onsuccess = () => { const d = o.result, s = d.transaction('kv', 'readwrite').objectStore('kv'), g = s.get('settings'); g.onsuccess = () => { s.put({ ...(g.result ?? {}), theme: t, fest: f }, 'settings').onsuccess = () => { d.close(); r(); }; }; }; }), [mode, fest === 'fest' ? 'on' : 'off']); await p.reload(); await p.locator('#hello').waitFor({ state: 'detached' });
  const end = Date.now() + secs * 1000;
  while (Date.now() < end) {
    const view = await p.evaluate(() => { const r = document.querySelector('#app'), t = r.innerText.trim(), L = [], top = document.querySelector('.player,.room,dialog[open]') || r;
      if (document.documentElement.scrollWidth > innerWidth + 1) L.push(`прокрутка вбок ${document.documentElement.scrollWidth}>${innerWidth}`);
      if (/\b(NaN|undefined|Infinity|null)\b|\[object/.test(t)) L.push('мусор в тексте: ' + t.match(/.{0,30}(NaN|undefined|Infinity|null|\[object).{0,20}/)[0]);
      const leaf = [...top.querySelectorAll('*')].filter((e) => !e.closest('svg,canvas,[aria-hidden=true],.toast,.tabs,nav,.bar') && [...e.childNodes].some((k) => k.nodeType === 3 && k.data.trim()) && e.checkVisibility?.({ opacityProperty: true }) !== false).map((e) => { const g = document.createRange(); g.selectNodeContents(e); return [e, g.getBoundingClientRect()]; }).filter(([, q]) => q.width > 2 && q.bottom > 0 && q.top < innerHeight);
      const fix = (e) => { for (; e; e = e.parentElement) { const s = getComputedStyle(e).position; if (s === 'fixed' || s === 'sticky') return e; } return null; };
      for (let i = 0; i < leaf.length; i++) for (let j = i + 1; j < leaf.length; j++) { const [a, q] = leaf[i], [d, w] = leaf[j]; if (a.contains(d) || d.contains(a) || fix(a) !== fix(d)) continue; const ox = Math.min(q.right, w.right) - Math.max(q.left, w.left), oy = Math.min(q.bottom, w.bottom) - Math.max(q.top, w.top); if (ox > 3 && oy > 5) L.push(`надписи друг на друге: «${a.textContent.trim().slice(0, 30)}» и «${d.textContent.trim().slice(0, 30)}»`); }
      for (const [e, q] of leaf) if (q.right > innerWidth + 2 && !e.closest('.strip,[style*=overflow]') && getComputedStyle(e).overflow === 'visible') { let s = e, ok = false; for (; s && s !== r; s = s.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(s).overflowX)) ok = true; if (!ok) L.push(`вылезло за край: «${e.textContent.trim().slice(0, 30)}»`); }
      return { L: L.slice(0, 4), len: t.length, key: [...top.querySelectorAll('h1,h2,h3')].map((e) => e.textContent).join('|').replace(/\d+/g, '').slice(0, 120) + '' + (document.querySelector('.player') ? 'p' : '') }; }).catch((e) => ({ L: ['страница не отвечает ' + e.message.slice(0, 80)], len: 99, key: '' }));
    view.L.forEach(say); if (view.len < 2) { await p.waitForTimeout(700); if (await p.evaluate(() => !document.querySelector('#app button'))) say('ПУСТОЙ ЭКРАН'); }
    if (!seen.has(view.key)) { seen.add(view.key); if (process.env.AXE && seen.size < 60) { await p.waitForTimeout(500); const a = await p.evaluate(async (src) => { if (!window.axe) (0, eval)(src); return (await axe.run(document, { runOnly: ['color-contrast', 'button-name', 'label'] })).violations.flatMap((v) => v.nodes.slice(0, 2).map((q) => `${v.id}: ${q.html.replace(/\s+/g, ' ').slice(0, 90)} ${(q.any[0]?.message || '').slice(0, 130)}`)); }, fs.readFileSync(process.env.AXE, 'utf8')).catch(() => []); a.forEach(say); } }
    const act = rnd(); n++;
    try {
      if (act < .06) { log.push('назад'); await p.keyboard.press('Escape'); await p.evaluate(() => window.dispatchEvent(new Event('popstate'))); }
      else if (act < .1) { log.push('перезапуск'); await p.reload(); await p.locator('#hello').waitFor({ state: 'detached', timeout: 8000 }); }
      else if (act < .22) { const l = await p.locator('input:visible:not([type=file]),textarea:visible').all(); if (l.length) { const t = pick(TEXT), e = pick(l); log.push(`ввод «${t.slice(0, 14)}»`); await e.fill(t, { timeout: 500 }); if (rnd() < .5) await e.press('Enter', { timeout: 500 }); else await e.blur({ timeout: 500 }); } }
      else if (act < .28) { await p.evaluate((k) => scrollTo(0, k * document.body.scrollHeight), rnd()); log.push('прокрутка'); }
      else { const l = await p.locator('button:visible:enabled,[role=switch]:visible,summary:visible,a[role=button]:visible').all(); if (!l.length) { say('ТУПИК: нет ни одной кнопки'); await p.reload(); continue; } const e = pick(l), t = (await e.evaluate((k) => k.getAttribute('aria-label') || k.textContent, null, { timeout: 400 })).slice(0, 26); log.push(t); const dbl = rnd() < .15; await e.click({ timeout: 500, clickCount: dbl ? 2 : 1 }); }
    } catch { /* кнопка уехала или закрыта — человек нажал бы другую */ }
    await p.waitForTimeout(rnd() < .2 ? 400 : 40);
  }
  console.log(`[${seed}] действий ${n}, разных экранов ${seen.size}, находок ${bad.size}`); await b.close(); process.exit(bad.size ? 1 : 0);
})().catch((e) => { console.log(`[${seed}] СТОП`, String(e).slice(0, 300)); process.exit(1); });
