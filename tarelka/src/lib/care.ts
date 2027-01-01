import { add, entryMacro, shiftDay, ZERO } from './nutrition';
import { asleep, clock } from './remind';
import type { State } from './store';

/** Каким был день: от этого зависит, как выглядит Барсик. */
export interface Care { date: string; seed: boolean; food: 'none' | 'ok' | 'over' | 'low'; kcal: number; water: number; dry: boolean; min: number; joy: boolean }

export function care(s: State, date: string, today: string, now = new Date()): Care {
  const list = s.entries.filter((e) => e.date === date), day = s.days[date], goal = s.settings.goal.kcal, r = s.settings.remind;
  const kcal = list.reduce((a, e) => add(a, entryMacro(e)), ZERO).kcal, water = day?.water ?? 0, min = (day?.moves ?? []).reduce((a, m) => a + m.min, 0);
  // Сегодня судим только по тем часам, что уже прошли: утром Барсик ещё не хочет пить.
  const late = clock(now), past = r.waterAt.filter((t) => t <= late && !asleep(t, r)).length, due = date === today ? past / Math.max(1, r.waterAt.length) : 1;
  const dry = water + s.settings.cup < s.settings.water * due * 0.9;
  // Голодать ради Барсика не нужно: слишком мало еды за прошедший день тоже его не радует.
  const food = !list.length ? 'none' : kcal > goal * 1.1 ? 'over' : date !== today && kcal < goal * 0.6 ? 'low' : 'ok';
  return { date, seed: !list.length && !water && !min, food, kcal, water, dry, min, joy: food === 'ok' && !dry && min > 0 };
}
export const week = (s: State, today: string, now = new Date()) => Array.from({ length: 7 }, (_, i) => care(s, shiftDay(today, i - 6), today, now));
export const joys = (s: State, today: string) => Array.from({ length: 30 }, (_, i) => care(s, shiftDay(today, -i), today)).filter((c) => c.joy).length;

/** Что сказал бы Барсик: одно самое важное. */
export function need(c: Care, cup: number, goal: number, night = false): string {
  if (night) return 'Спит. И вам спокойной ночи';
  if (c.seed) return 'Только проснулся и ждёт завтрак';
  if (c.food === 'over') return 'Объелся. Давайте прогуляемся';
  if (c.dry) return `Хочет пить. До нормы ${Math.max(1, Math.ceil((goal - c.water) / cup))} бок.`;
  if (!c.min) return 'Засиделся. Разомнитесь с ним';
  return c.joy ? 'Счастлив! Всё сделано' : 'Ждёт, что вы съедите';
}
/** Имя картинки: o — объелся, d — хочет пить, l — засиделся. */
export const look = (c: Care, night = false): string => (night ? 'sleep' : c.seed ? 'l' : c.joy ? 'joy' : (c.food === 'over' ? 'o' : '') + (c.dry ? 'd' : '') + (c.min ? '' : 'l') || 'calm');
