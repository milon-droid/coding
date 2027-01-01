import { dayKey, shiftDay, type Meal } from './nutrition';
import type { State } from './store';

export interface Note { id: number; at: Date; title: string; body: string; kind: 'food' | 'water' | 'move' }
const DAYS = 7;
const FOOD: [Meal, 'breakfast' | 'lunch' | 'dinner', string][] = [['breakfast', 'breakfast', 'Завтрак'], ['lunch', 'lunch', 'Обед'], ['dinner', 'dinner', 'Ужин']];
const at = (date: string, hm: string) => { const [y, m, d] = date.split('-').map(Number), [h, i] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, i); };
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Напоминания на неделю вперёд. То, что сегодня уже сделано, пропускаем, поэтому план пересчитывается после каждой записи. */
export function plan(s: State, now = new Date()): Note[] {
  const r = s.settings.remind, out: Note[] = [], today = dayKey(now), cup = s.settings.cup;
  for (let d = 0; d < DAYS; d++) {
    const date = shiftDay(today, d), id = 100 * (d + 1), day = s.days[date];
    if (r.meals) FOOD.forEach(([meal, key, name], i) => {
      if (!s.entries.some((e) => e.date === date && e.meal === meal)) out.push({ id: id + i, at: at(date, r[key]), kind: 'food', title: `${name}: что на тарелке?`, body: 'Сфотографируйте или скажите вслух' });
    });
    if (r.water) {
      const a = +at(date, r.from), b = +at(date, r.to), n = Math.min(8, Math.max(0, Math.floor((b - a) / 72e5)));
      for (let i = 0; i <= n; i++) {
        // К этому часу по плану должно быть выпито столько; кто не отстаёт, того не дёргаем.
        const want = (s.settings.water * (i + 1)) / (n + 1);
        if ((day?.water ?? 0) + cup / 2 < want) out.push({ id: id + 10 + i, at: new Date(a + i * 72e5), kind: 'water', title: 'Бокал воды?', body: day?.water ? `Сегодня уже ${(day.water / 1000).toLocaleString('ru-RU')} л` : 'Самое время' });
      }
    }
    if (r.move && !day?.moves?.length) out.push({ id: id + 30, at: at(date, r.moveAt), kind: 'move', title: 'Разомнёмся?', body: 'Хватит и пяти минут' });
  }
  return out.filter((n) => +n.at > +now + 60_000);
}
