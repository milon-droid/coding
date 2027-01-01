import { useState } from 'preact/hooks';
import { NUTRIENTS, nutrientsOf } from '../data/vitamins';
import { dayKey, entryMacro, shiftDay } from '../lib/nutrition';
import { fmt, Head, useStore } from './kit';
import { dayTitle } from './Today';

export function Vitamins({ date, onBack }: { date: string; onBack: () => void }) {
  const { entries, settings } = useStore(), [week, setWeek] = useState(false), sex = settings.profile?.sex ?? 'f';
  const keys = week ? Array.from({ length: 7 }, (_, i) => shiftDay(dayKey(), -i)) : [date], list = entries.filter((e) => keys.includes(e.date)), n = Math.max(1, new Set(list.map((e) => e.date)).size);
  const sum: number[] = NUTRIENTS.map(() => 0); let known = 0, all = 0;
  for (const e of list) for (const i of e.items) {
    const k = (i.grams / 100) * e.eaten, kcal = i.per100.kcal * k, v = nutrientsOf(i.name) ?? nutrientsOf(e.title); all += kcal; if (!v) continue; known += kcal; v.forEach((x, j) => { sum[j] += (x * k) / n; });
  }
  const rows = NUTRIENTS.map((t, i) => ({ t, v: sum[i], part: sum[i] / t[sex] })), low = rows.filter((r) => !('limit' in r.t) && r.part < 0.7).sort((a, b) => a.part - b.part).slice(0, 3), share = all ? Math.round((known / all) * 100) : 100;
  const m = list.reduce((s, e) => { const x = entryMacro(e); return [s[0] + x.p / n, s[1] + x.f / n, s[2] + x.c / n]; }, [0, 0, 0]);
  return (
    <main class="vits"><Head title="Витамины и минералы" onBack={onBack} t="vitamins" />
      <div class="seg"><button type="button" aria-pressed={!week} onClick={() => setWeek(false)}>{dayTitle(date)}</button><button type="button" aria-pressed={week} onClick={() => setWeek(true)}>В среднем за неделю</button></div>
      {!list.length ? <section class="empty"><p class="sub">Запишите еду, и здесь появятся витамины.</p></section> : <>
        <p class="pfc"><span>Белки <b>{fmt(m[0])}</b></span><span>Жиры <b>{fmt(m[1])}</b></span><span>Углеводы <b>{fmt(m[2])}</b></span></p>
        <section class="bars-h">{rows.map(({ t, v, part }) => { const lim = 'limit' in t, over = lim && part > 1; return <div key={t.k} class={over ? 'over' : part >= 1 && !lim ? 'full' : ''}><span>{t.name}{lim && <small> не больше</small>}</span><b>{v < 10 ? (Math.round(v * 10) / 10).toLocaleString('ru-RU') : fmt(v)}<small> / {fmt(t[sex])} {t.unit}</small></b><i><u style={{ width: `${Math.min(100, part * 100)}%` }} /></i></div>; })}</section>
        {low.length > 0 && <section><h2>Чего добавить</h2>{low.map(({ t }) => <p class="want" key={t.k}><b>{t.name}</b>{t.from}</p>)}</section>}
        <p class="sub pad">{share < 95 ? `Состав известен для ${share}% съеденного. ` : ''}Числа приблизительные: блюда посчитаны по типичному составу. Нормы для взрослых. По ним нельзя судить о болезнях и назначать себе добавки.</p></>}
    </main>
  );
}
