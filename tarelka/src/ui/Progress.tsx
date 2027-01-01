import { earned } from '../data/moves';
import { useState } from 'preact/hooks';
import { add, dayKey, entryMacro, scale, shiftDay, streak, ZERO, type Macro } from '../lib/nutrition';
import { saveDay } from '../lib/store';
import { errText, fmt, Icon, Num, toast, useStore, Page } from './kit';

const short = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };

export function Progress({ onCard }: { onCard: () => void }) {
  const { entries, days, settings } = useStore(), [span, setSpan] = useState(7), [pick, setPick] = useState<string | null>(null);
  const today = dayKey(), goal = settings.goal, by = new Map<string, Macro>();
  for (const e of entries) by.set(e.date, add(by.get(e.date) ?? ZERO, entryMacro(e)));
  const keys = Array.from({ length: span }, (_, i) => shiftDay(today, i - span + 1)), done = keys.filter((k) => by.has(k));
  const avg = done.length ? scale(done.reduce((s, k) => add(s, by.get(k)!), ZERO), 1 / done.length) : ZERO;
  const top = Math.max(goal.kcal * 1.15, ...done.map((k) => by.get(k)!.kcal)) * 1.05;
  const run = streak(new Set(by.keys()), today), sel = pick && keys.includes(pick) ? pick : null;
  const near = done.filter((k) => Math.abs(by.get(k)!.kcal - goal.kcal - earned(days[k]?.moves, settings.profile?.activity)) <= goal.kcal * 0.1).length, prot = done.filter((k) => by.get(k)!.p >= goal.p * 0.9).length;

  const ws = Object.values(days).filter((d) => d.weight && d.date <= today).sort((a, b) => a.date.localeCompare(b.date)).slice(-60);
  const t0 = ws.length ? +short(ws[0].date) : 0, t1 = ws.length ? +short(ws[ws.length - 1].date) : 1;
  const lo = Math.min(...ws.map((d) => d.weight!)) - 0.5, hi = Math.max(...ws.map((d) => d.weight!)) + 0.5;
  const pts = ws.map((d) => [10 + ((+short(d.date) - t0) / (t1 - t0 || 1)) * 300, 10 + ((hi - d.weight!) / (hi - lo)) * 100]);
  const diff = ws.length > 1 ? ws[ws.length - 1].weight! - ws[0].weight! : 0;
  return (
    <main class="progress"><Page title="Прогресс" t="progress" />
      <section><div class="seg">{[7, 30].map((n) => <button type="button" key={n} aria-pressed={span === n} onClick={() => setSpan(n)}>{n === 7 ? 'Неделя' : 'Месяц'}</button>)}</div>
        <p class="big">{done.length ? fmt(avg.kcal) : '—'}<small> ккал в среднем за день</small></p>
        <p class="sub">{sel ? `${short(sel).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}: ${by.has(sel) ? `${fmt(by.get(sel)!.kcal)} ккал` : 'записей нет'}` : done.length ? `Посчитано по дням с записями: ${done.length}` : 'Добавьте первую еду, и здесь появится график.'}</p>
        <div class="bars" style={{ '--goal': `${(goal.kcal / top) * 100}%` }}><i class="goal" />
          {keys.map((k) => <button type="button" key={k} class={k === sel ? 'sel' : ''} aria-label={`${k}: ${fmt(by.get(k)?.kcal ?? 0)} ккал`} onClick={() => setPick(k === sel ? null : k)}><u style={{ height: `${((by.get(k)?.kcal ?? 0) / top) * 100}%` }} /></button>)}</div>
        <div class="axis">{span === 7 ? keys.map((k) => <span key={k}>{short(k).toLocaleDateString('ru-RU', { weekday: 'short' })}</span>) : [keys[0], keys[14], keys[29]].map((k) => <span key={k}>{short(k).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}</span>)}</div>
        <p class="sub norm"><i />Норма {fmt(goal.kcal)} ккал</p></section>
      <section class="facts"><div><b>{run}</b><span>дней подряд с записями</span></div><div><b>{near}<small> из {done.length}</small></b><span>дней рядом с нормой</span></div><div><b>{prot}<small> из {done.length}</small></b><span>дней с нужным белком</span></div></section>
      <button type="button" class="card line" onClick={onCard}><Icon n="image" /><span class="grow"><b>Открытка недели</b><small>Семь тарелок одной картинкой</small></span><Icon n="next" /></button>
      <section><h2>Вес{ws.length > 1 && <span>{diff > 0 ? '+' : ''}{diff.toLocaleString('ru-RU', { maximumFractionDigits: 1 })} кг</span>}</h2>
        {ws.length > 1 && <svg class="line" viewBox="0 0 320 135" role="img" aria-label="График веса"><polyline points={pts.map((p) => p.join()).join(' ')} />{pts.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3.500" />)}
          <text x="10" y="131">{short(ws[0].date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}</text><text x="310" y="131" text-anchor="end">{ws[ws.length - 1].weight!.toLocaleString('ru-RU')} кг</text></svg>}
        <Num id="w" label="Вес сегодня" unit="кг" min={25} max={350} step={0.1} value={days[today]?.weight} onSet={(v) => saveDay(today, { weight: Math.round(v * 10) / 10 }).then(() => toast('Вес записан')).catch((e) => toast(errText(e)))} /></section>
    </main>
  );
}
