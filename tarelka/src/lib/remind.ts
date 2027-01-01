import { dayKey, shiftDay, type Meal } from './nutrition';
import type { Remind, State } from './store';

export interface Note { id: number; at: Date; title: string; body: string; kind: 'food' | 'water' | 'move' }
const DAYS = 7, DAY = 1440;
const FOOD: [Meal, 'breakfast' | 'lunch' | 'dinner', string][] = [['breakfast', 'breakfast', 'Завтрак'], ['lunch', 'lunch', 'Обед'], ['dinner', 'dinner', 'Ужин']];
const at = (date: string, hm: string) => { const [y, m, d] = date.split('-').map(Number), [h, i] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, i); };
export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const mins = (hm: string) => +hm.slice(0, 2) * 60 + +hm.slice(3);
const hm = (m: number) => { const x = ((Math.round(m / 5) * 5) % DAY + DAY) % DAY; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
/** Сколько минут прошло от подъёма: так ночь после полуночи остаётся концом того же дня. */
const since = (t: string, wake: string) => (mins(t) - mins(wake) + DAY) % DAY;

/** Спит ли человек в это время. Подъём равен отбою — режим не задан. */
export const asleep = (t: string, r: Pick<Remind, 'wake' | 'bed'>) => r.wake !== r.bed && since(t, r.wake) >= since(r.bed, r.wake);
export const clock = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
/** Подъём в этот день: в выходные можно спать дольше. */
export const wakeOn = (date: string, r: Remind) => ([0, 6].includes(at(date, '12:00').getDay()) && r.wakeOff ? r.wakeOff : r.wake);
/** Сейчас ночь по режиму человека? */
export const isNight = (r: Remind, now = new Date()) => r.night && asleep(clock(now), { wake: wakeOn(dayKey(now), r), bed: r.bed });
export const sorted = (list: string[], wake: string) => [...new Set(list)].sort((a, b) => since(a, wake) - since(b, wake));

/** Расписание по режиму: вода от подъёма примерно раз в два часа, последняя за полтора часа до сна. */
export function timetable(wake: string, bed: string): Pick<Remind, 'waterAt' | 'breakfast' | 'lunch' | 'dinner'> {
  const w = mins(wake), len = since(bed, wake) || DAY, first = 30, last = Math.max(first, len - 90), n = Math.max(1, Math.min(8, Math.round((last - first) / 120)));
  return { waterAt: Array.from({ length: n + 1 }, (_, i) => hm(w + first + ((last - first) * i) / n)).filter((x, i, l) => l.indexOf(x) === i), breakfast: hm(w + 60), lunch: hm(w + len * 0.38), dinner: hm(w + len - 240) };
}

/** Напоминания на неделю вперёд. То, что сегодня уже сделано, пропускаем, поэтому план пересчитывается после каждой записи. */
export function plan(s: State, now = new Date()): Note[] {
  const r = s.settings.remind, out: Note[] = [], today = dayKey(now), cup = s.settings.cup;
  // Со вчерашнего дня: кто ложится за полночь, у того вчера ещё не кончилось.
  for (let d = -1; d < DAYS; d++) {
    const date = shiftDay(today, d), id = 100 * (d + 2), day = s.days[date], wake = wakeOn(date, r), sleep = { wake, bed: r.bed };
    const when = (t: string) => at(since(t, r.wake) + mins(r.wake) >= DAY ? shiftDay(date, 1) : date, t);
    if (r.meals) FOOD.forEach(([meal, key, name], i) => {
      // В выходной завтрак сдвигается вслед за подъёмом.
      const t = asleep(r[key], sleep) && meal === 'breakfast' ? hm(mins(wake) + 30) : r[key];
      if (!asleep(t, sleep) && !s.entries.some((e) => e.date === date && e.meal === meal)) {
        const list = (s.plans ?? []).filter((e) => e.date === date && e.meal === meal).map((e) => e.title);
        out.push({ id: id + i, at: when(t), kind: 'food', ...(list.length ? { title: `${name}: ${list.join(', ')}`, body: 'Так вы решили в плане' } : { title: `${name}: что на тарелке?`, body: 'Сфотографируйте или скажите вслух' }) });
      }
    });
    if (r.water) {
      const list = sorted(r.waterAt, r.wake).filter((t) => !asleep(t, sleep)).slice(0, 15);
      list.forEach((t, i) => {
        // К этому часу по плану должно быть выпито столько; кто не отстаёт, того не дёргаем.
        const want = (s.settings.water * (i + 1)) / list.length;
        if ((day?.water ?? 0) + cup / 2 < want) out.push({ id: id + 10 + i, at: when(t), kind: 'water', title: 'Бокал воды?', body: d === 0 && day?.water ? `Сегодня уже ${(day.water / 1000).toLocaleString('ru-RU')} л` : 'Самое время' });
      });
    }
    if (r.move && !day?.moves?.length && !asleep(r.moveAt, sleep)) out.push({ id: id + 30, at: when(r.moveAt), kind: 'move', title: 'Разомнёмся?', body: 'Сегодня новый набор упражнений' });
  }
  return out.filter((n) => +n.at > +now + 60_000);
}
