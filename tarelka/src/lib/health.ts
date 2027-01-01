import { burn, WORN } from '../data/moves';
import { Phone, phone, type Fit } from './native';
import { dayKey, shiftDay, type Day, type Move } from './nutrition';
import { saveDay, state } from './store';

/** Тренировки с часов рядом с записанными руками. Упражнения приложения, которые часы тоже заметили, второй раз не берём. */
export function merge(day: Pick<Day, 'moves' | 'gone'>, fits: Fit[], kg: number): Move[] {
  const mine = (day.moves ?? []).filter((m) => !m.hc), old = new Map((day.moves ?? []).filter((m) => m.hc).map((m) => [m.hc!, m]));
  const own = mine.filter((m) => m.set).map((m) => [m.time - m.min * 60_000, m.time]);
  const same = (a: number, b: number, f: Fit) => Math.min(b, f.to) - Math.max(a, f.from) > 0.5 * Math.min(b - a, f.to - f.from);
  // Одну пробежку могут прислать и часы, и Strava: оставляем ту запись, где есть калории, а из равных ту, что длиннее.
  const best = fits.filter((f) => f.to - f.from >= 60_000 && !own.some(([a, b]) => same(a, b, f))).sort((a, b) => +(b.active + b.total > 0) - +(a.active + a.total > 0) || b.to - b.from - (a.to - a.from) || a.id.localeCompare(b.id));
  const worn = best.filter((f, i) => !best.slice(0, i).some((x) => same(x.from, x.to, f))).filter((f) => !day.gone?.includes(f.id)).map((f): Move => {
    const sec = (f.to - f.from) / 1000, met = WORN.find((w) => w[0] === f.name)?.[1] ?? 4;
    // Покой уже есть в норме дня, поэтому из полного расхода его вычитаем.
    const kcal = f.active > 0 ? f.active : f.total > 0 ? Math.max(0, f.total - kg * (sec / 3600)) : burn(met, kg, sec);
    return { ...old.get(f.id), title: f.name, min: Math.max(1, Math.round(sec / 60)), kcal: Math.round(kcal), time: f.to, hc: f.id, ...(f.app ? { app: f.app } : {}) };
  });
  return [...mine, ...worn].sort((a, b) => a.time - b.time);
}

let last = 0;
/** Забирает тренировки за сегодня и вчера: часы часто отдают их с опозданием. */
export async function pull(now = false): Promise<void> {
  if (!phone || !state.settings.health || (!now && Date.now() - last < 60_000)) return; last = Date.now();
  for (const date of [shiftDay(dayKey(), -1), dayKey()]) {
    const [y, m, d] = date.split('-').map(Number), from = +new Date(y, m - 1, d), to = Math.min(Date.now(), +new Date(y, m - 1, d + 1) - 1), r = await Phone.healthFits({ from, to });
    if (!r.may) return; const kg = state.settings.profile?.weight ?? 65, next = merge(state.days[date] ?? {}, r.fits.filter((f) => f.to <= to && f.to >= from), kg);
    if (JSON.stringify(next) !== JSON.stringify(state.days[date]?.moves ?? [])) await saveDay(date, (x) => ({ moves: merge(x, r.fits.filter((f) => f.to <= to && f.to >= from), kg) }));
  }
}
