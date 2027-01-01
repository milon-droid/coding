import { earned } from '../data/moves';
import { add, entryMacro, MEAL_KEYS, ZERO, type Entry, type Macro, type Meal } from './nutrition';
import type { State } from './store';

/** На сколько дней вперёд можно составить план. */
export const AHEAD = 7;
/** Приёмы, которые предлагаем запланировать, и до какого часа это имеет смысл сегодня. */
const SLOTS: [Meal, number][] = [['breakfast', 11], ['lunch', 16], ['dinner', 23], ['snack', 23]];
export const slots = (today: boolean, hour: number): Meal[] => SLOTS.filter((x) => !today || hour < x[1]).map((x) => x[0]);

export const sumOf = (list: Pick<Entry, 'items' | 'eaten'>[]) => list.reduce((s, e) => add(s, entryMacro(e)), ZERO);
/** Норма дня вместе с тем, что прибавило движение. */
export const goalOn = (s: State, date: string): Macro => ({ ...s.settings.goal, kcal: s.settings.goal.kcal + earned(s.days[date]?.moves, s.settings.profile?.activity) });
export const plansOn = (s: State, date: string) => s.plans.filter((e) => e.date === date).sort((a, b) => MEAL_KEYS.indexOf(a.meal) - MEAL_KEYS.indexOf(b.meal) || a.time - b.time);

type Key = 'kcal' | 'f' | 'c';
const NAME: Record<Key, [string, string]> = { kcal: ['Калорий', 'ккал'], f: ['Жиров', 'г'], c: ['Углеводов', 'г'] };
/** Что выйдет за день и чего окажется больше нормы. Белка много не бывает: про него молчим. */
export function forecast(list: Entry[], goal: Macro): { sum: Macro; over?: { k: Key; by: number; text: string } } {
  const sum = sumOf(list), all = (['kcal', 'f', 'c'] as const).map((k) => ({ k, by: sum[k] - goal[k], part: sum[k] / Math.max(1, goal[k]) })).filter((x) => x.part > 1.05 && x.by >= (x.k === 'kcal' ? 50 : 3)).sort((a, b) => b.part - a.part);
  const x = all[0]; if (!x) return { sum };
  const top = list.map((e) => ({ t: e.title, v: entryMacro(e)[x.k] })).sort((a, b) => b.v - a.v)[0], n = (v: number) => Math.round(v).toLocaleString('ru-RU'), [name, unit] = NAME[x.k];
  return { sum, over: { k: x.k, by: x.by, text: `${name} на ${n(x.by)}\u00a0${unit} больше нормы.${list.length > 1 ? ` Больше всего в «${top.t}»: ${n(top.v)}\u00a0${unit}.` : ''}` } };
}
/** Запись, ставшая планом, и наоборот. */
export const planned = (e: Entry, meal: Meal): Entry => ({ ...e, plan: true, meal, vec: undefined });
export const eatenNow = (e: Entry): Entry => { const { plan: _, ...x } = e; return { ...x, time: Date.now() }; };
