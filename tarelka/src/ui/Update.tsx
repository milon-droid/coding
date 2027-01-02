import { useEffect, useRef, useState } from 'preact/hooks';
import { Phone } from '../lib/native';
import { useNews } from '../lib/update';
import { errText, Icon, once, toast, useBack } from './kit';

const mb = (n: number) => `${Math.max(0.1, n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ`;
/** Строка «вышла новая версия». Пока обновлять нечего, её нет. */
export function Update({ ask = false }: { ask?: boolean }) {
  const x = useNews(), [busy, setBusy] = useState(false), [pop, setPop] = useState(false), box = useRef<HTMLDivElement>(null), name = x?.version.replace(/\.0$/, '');
  // О каждой новой версии один раз говорим окном, дальше остаётся строка.
  useEffect(() => { if (x && ask && localStorage.getItem('told') !== x.version) { localStorage.setItem('told', x.version); setPop(true); } }, [x]);
  useBack(pop, () => setPop(false)); useEffect(() => { if (pop) box.current?.focus({ preventScroll: true }); }, [pop]);
  if (!x) return null;
  const go = once(async () => { setBusy(true); try { const r = await Phone.updateGo(); if (!r.ok) toast('Разрешите установку и нажмите ещё раз'); } catch (e) { toast(errText(e)); } finally { setBusy(false); } });
  return <>{pop && <div class="pop" onClick={(e) => { if (e.target === e.currentTarget) setPop(false); }}><div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Вышло обновление"><h2>Вышло обновление {name}</h2><p>{x.text}</p><p class="sub">Дневник останется на месте.</p>
    <button type="button" class="btn wide" disabled={busy} onClick={go}>{busy ? 'Ставлю, приложение закроется' : `Обновить${x.ready ? '' : `, ${mb(x.size)}`}`}</button><button type="button" class="btn ghost wide" onClick={() => setPop(false)}>Позже</button></div></div>}
    <section class="card news"><Icon n="spark" /><span class="grow"><b>Обновление {name}</b><small>{busy ? 'Приложение закроется. Откройте его снова' : x.text || 'Дневник останется на месте'}</small></span>
    <button type="button" class="btn small" disabled={busy} onClick={go}>{busy ? 'Ставлю' : x.ready ? 'Обновить' : mb(x.size)}</button></section></>;
}
