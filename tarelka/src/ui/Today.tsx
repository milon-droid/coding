import { FOODS } from '../data/foods';
import { add, dayKey, entryMacro, mealByHour, MEALS, scale, shiftDay, suggest, ZERO, type Entry, type Food, type Meal } from '../lib/nutrition';
import { saveDay, saveEntry } from '../lib/store';
import { fmt, Icon, IconBtn, toast, useStore, errText } from './kit';
import { newEntry, type Draft } from './Review';

export const MEAL_COLOR: Record<Meal, string> = { breakfast: 'var(--egg)', lunch: 'var(--carrot)', dinner: 'var(--beet)', snack: 'var(--leaf)' };
const ORDER: Meal[] = ['breakfast', 'lunch', 'dinner', 'snack'];

function dayTitle(date: string) {
  const t = dayKey();
  if (date === t) return 'Сегодня';
  if (date === shiftDay(t, -1)) return 'Вчера';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' });
}

/** Тарелка дня: каждый приём пищи — свой сектор, пустое место — остаток нормы. */
function Plate({ parts, goal }: { parts: [Meal, number][]; goal: number }) {
  const total = parts.reduce((s, x) => s + x[1], 0), full = Math.max(goal, total, 1), left = goal - total;
  let a = -Math.PI / 2;
  const R = 104, pt = (x: number) => `${150 + R * Math.cos(x)},${150 + R * Math.sin(x)}`;
  return (
    <svg class="plate" viewBox="0 0 300 300" role="img" aria-label={`Съедено ${fmt(total)} из ${fmt(goal)} ккал`}>
      <ellipse cx="150" cy="158" rx="142" ry="138" fill="rgb(0 0 0 / .22)" />
      <circle cx="150" cy="150" r="142" fill="#fff" /><circle cx="150" cy="150" r="134" fill="none" stroke="#d9c4cc" stroke-width="1.5" />
      <circle cx="150" cy="150" r="110" fill="#f3e9ec" />
      {parts.filter((x) => x[1] > 0).map(([m, k]) => {
        const from = a, d = Math.min((k / full) * 2 * Math.PI, 2 * Math.PI - 1e-4); a += d;
        return <path key={m} d={`M150,150L${pt(from)}A${R},${R} 0 ${d > Math.PI ? 1 : 0} 1 ${pt(from + d)}Z`} fill={MEAL_COLOR[m]} stroke="#f3e9ec" stroke-width="4" stroke-linejoin="round" />;
      })}
      <circle cx="150" cy="150" r="62" fill="#fff" />
      <text x="150" y="156" text-anchor="middle" class="plate-n">{fmt(Math.abs(left))}</text>
      <text x="150" y="178" text-anchor="middle" class="plate-t">{left >= 0 ? 'ккал осталось' : 'ккал сверх'}</text>
    </svg>
  );
}

export function Today({ date, setDate, onEdit, onDraft, onAdd }: { date: string; setDate: (d: string) => void; onEdit: (e: Entry) => void; onDraft: (d: Draft) => void; onAdd: () => void }) {
  const { entries, days, settings } = useStore();
  const goal = settings.goal, list = entries.filter((e) => e.date === date).sort((a, b) => a.time - b.time);
  const sum = list.reduce((s, e) => add(s, entryMacro(e)), ZERO), day = days[date], water = day?.water ?? 0;
  const parts = ORDER.map((m): [Meal, number] => [m, list.filter((e) => e.meal === m).reduce((s, e) => s + entryMacro(e).kcal, 0)]);
  const today = date === dayKey(), left = add(goal, scale(sum, -1));
  const tips = today && list.length ? suggest(left, FOODS) : [];
  const yesterday = list.length ? [] : entries.filter((e) => e.date === shiftDay(date, -1));
  const setWater = (w: number) => saveDay(date, { water: Math.max(0, Math.min(10000, w)) }).catch((e) => toast(errText(e)));
  const repeat = async () => {
    try { for (const e of yesterday) await saveEntry({ ...e, id: crypto.randomUUID(), date, fav: false, eaten: 1 }); toast('Вчерашний день скопирован'); } catch (e) { toast(errText(e)); }
  };
  const take = (f: Food) => onDraft({ entry: newEntry(date, f.name, [{ name: f.name, grams: f.portion, per100: f.per100 }], 'Справочник') });

  return (
    <main class="today">
      <section class="hero">
        <div class="daybar"><IconBtn n="back" label="Предыдущий день" onClick={() => setDate(shiftDay(date, -1))} /><h1>{dayTitle(date)}</h1>
          {today ? <span class="icon-btn" /> : <IconBtn n="next" label="Следующий день" onClick={() => setDate(shiftDay(date, 1))} />}</div>
        <Plate parts={parts} goal={goal.kcal} />
        <p class="eaten"><b>{fmt(sum.kcal)}</b> из {fmt(goal.kcal)} ккал</p>
        <div class="macros">{([['Белки', 'p'], ['Жиры', 'f'], ['Углеводы', 'c']] as const).map(([l, k]) => (
          <div key={k}><span>{l}</span><b>{fmt(sum[k])}<small> / {fmt(goal[k])} г</small></b><i><u style={{ width: `${Math.min(100, (sum[k] / Math.max(1, goal[k])) * 100)}%` }} /></i></div>))}
        </div>
      </section>

      {!list.length && (
        <section class="empty"><h2>Тарелка пустая</h2><p>Сфотографируйте еду, и здесь появится первый сектор.</p>
          <div class="row"><button type="button" class="btn" onClick={onAdd}><Icon n="camera" />Добавить еду</button>
            {yesterday.length > 0 && <button type="button" class="btn ghost" onClick={repeat}>Повторить вчера</button>}</div></section>
      )}
      {ORDER.map((m) => { const es = list.filter((e) => e.meal === m); return es.length > 0 && (
        <section key={m} class="meal"><h2><i style={{ background: MEAL_COLOR[m] }} />{MEALS[m]}<span>{fmt(es.reduce((s, e) => s + entryMacro(e).kcal, 0))} ккал</span></h2>
          {es.map((e) => <button type="button" class="entry" key={e.id} onClick={() => onEdit(e)}>
            {e.photo ? <img src={e.photo} alt="" /> : <span class="ph" style={{ background: MEAL_COLOR[m] }}>{e.title.slice(0, 1).toUpperCase()}</span>}
            <span class="grow"><b>{e.title}</b><small>{fmt(e.items.reduce((s, i) => s + i.grams, 0) * e.eaten)} г{e.eaten < 1 ? `, съедено ${Math.round(e.eaten * 100)}%` : ''}</small></span><strong>{fmt(entryMacro(e).kcal)}</strong></button>)}
        </section>); })}

      <section class="water"><h2>Вода<span>{(water / 1000).toLocaleString('ru-RU')} из {(settings.water / 1000).toLocaleString('ru-RU')} л</span></h2>
        <div class="glasses">{Array.from({ length: Math.min(16, Math.max(1, Math.round(settings.water / 250))) }, (_, i) => (
          <button type="button" key={i} class={water >= (i + 1) * 250 ? 'on' : ''} aria-label={`${(i + 1) * 250} мл`} aria-pressed={water >= (i + 1) * 250} onClick={() => setWater(water === (i + 1) * 250 ? i * 250 : (i + 1) * 250)}><svg viewBox="0 0 24 30"><path d="M3 2h18l-2.500 26h-13z" /></svg></button>))}</div></section>

      {tips.length > 0 && <section><h2>Чем добрать норму</h2><p class="sub">Осталось {fmt(left.kcal)} ккал{left.p > 5 ? ` и ${fmt(left.p)} г белка` : ''}. Подойдёт:</p>
        <div class="tips">{tips.map((f) => { const x = scale(f.per100, f.portion / 100); return <button type="button" key={f.name} onClick={() => take(f)}><b>{f.name}</b><small>{f.portion} г: {fmt(x.kcal)} ккал, {fmt(x.p)} г белка</small></button>; })}</div></section>}
    </main>
  );
}
export { mealByHour };
