import { useState } from 'preact/hooks';
import { Phone } from '../lib/native';
import { useNews } from '../lib/update';
import { errText, Icon, once, toast } from './kit';

const mb = (n: number) => `${Math.max(0.1, n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ`;
/** Строка «вышла новая версия». Пока обновлять нечего, её нет. */
export function Update() {
  const x = useNews(), [busy, setBusy] = useState(false);
  if (!x) return null;
  const go = once(async () => { setBusy(true); try { const r = await Phone.updateGo(); if (!r.ok) toast('Разрешите установку и нажмите ещё раз'); } catch (e) { toast(errText(e)); } finally { setBusy(false); } });
  return <section class="card news"><Icon n="spark" /><span class="grow"><b>Обновление {x.version.replace(/\.0$/, '')}</b><small>{busy ? 'Приложение закроется. Откройте его снова' : x.text || 'Дневник останется на месте'}</small></span>
    <button type="button" class="btn small" disabled={busy} onClick={go}>{busy ? 'Ставлю' : x.ready ? 'Обновить' : mb(x.size)}</button></section>;
}
