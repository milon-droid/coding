import { useRef, useState } from 'preact/hooks';
import { MEAL_COLOR, dayKey, MEALS, MEAL_KEYS, shiftDay, type Meal } from '../lib/nutrition';

import { dayTitle } from './Today';

/** День и приём пищи. Обычно приём один. «Сразу в несколько» (или multi у напитков) — чай пили и утром, и вечером. */
export function When({ date, meals, plan, can = true, multi = false, onDate, onMeals }: { date: string; meals: Meal[]; /** Для плана вместо «Вчера» — «Завтра». */ plan?: boolean; can?: boolean; multi?: boolean; onDate: (d: string) => void; onMeals: (m: Meal[]) => void }) {
  const [many, setMany] = useState(multi), touched = useRef(false);
  const t = dayKey(), days = plan ? [...new Set([t, shiftDay(t, 1), date])].sort() : [...new Set([t, shiftDay(t, -1), date])];
  // Первое нажатие заменяет догадку по часам, а не добавляется к ней.
  const flip = (m: Meal) => { const first = multi && !touched.current; touched.current = true; onMeals(!many || (first && !meals.includes(m)) ? [m] : meals.includes(m) ? (meals.length > 1 ? meals.filter((x) => x !== m) : meals) : MEAL_KEYS.filter((x) => x === m || meals.includes(x))); };
  return <section class="when"><h2>Когда{many ? <span>можно несколько</span> : can && <span><button type="button" class="link" onClick={() => setMany(true)}>Сразу в несколько</button></span>}</h2>
    <div class="chips day">{days.map((d) => <button type="button" key={d} aria-pressed={d === date} onClick={() => onDate(d)}>{dayTitle(d)}</button>)}</div>
    <div class="chips meals">{MEAL_KEYS.map((m) => <button type="button" key={m} aria-pressed={meals.includes(m)} style={{ '--c': MEAL_COLOR[m] }} onClick={() => flip(m)}><i />{MEALS[m]}</button>)}</div></section>;
}
