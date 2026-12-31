export interface Macro { kcal: number; p: number; f: number; c: number }
export interface Food { name: string; per100: Macro; portion: number; alt?: string }
export interface Item { name: string; grams: number; min?: number; max?: number; per100: Macro }
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export interface Entry {
  id: string; date: string; time: number; meal: Meal; title: string;
  items: Item[]; eaten: number; photo?: string; source: string; fav?: boolean;
  /** Отпечаток фото, если человек поправил блюдо: по нему приложение узнаёт похожее в следующий раз. */
  vec?: string;
}
export interface Day { date: string; water: number; weight?: number }
export type Sex = 'f' | 'm';
export type Aim = 'lose' | 'keep' | 'gain';
export interface Profile { sex: Sex; age: number; height: number; weight: number; activity: number; aim: Aim }

export const MEALS: Record<Meal, string> = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' };
export const ZERO: Macro = { kcal: 0, p: 0, f: 0, c: 0 };

const map = (fn: (k: keyof Macro) => number): Macro => ({ kcal: fn('kcal'), p: fn('p'), f: fn('f'), c: fn('c') });
export const add = (a: Macro, b: Macro) => map((k) => a[k] + b[k]);
export const scale = (a: Macro, n: number) => map((k) => a[k] * n);

export const itemMacro = (i: Item, grams = i.grams) => scale(i.per100, grams / 100);
export const itemsMacro = (items: Item[]) => items.reduce((s, i) => add(s, itemMacro(i)), ZERO);
export const entryMacro = (e: Pick<Entry, 'items' | 'eaten'>) => scale(itemsMacro(e.items), e.eaten);

/** Диапазон калорий по неуверенности в весе. */
export const kcalRange = (items: Item[]): [number, number] => [
  items.reduce((s, i) => s + (i.per100.kcal * (i.min ?? i.grams)) / 100, 0),
  items.reduce((s, i) => s + (i.per100.kcal * (i.max ?? i.grams)) / 100, 0),
];

/** Калории сильно расходятся с БЖУ (4/9/4) — значит, где-то ошибка. Исключение — алкоголь. */
export function suspicious(m: Macro): boolean {
  const byMacro = 4 * m.p + 9 * m.f + 4 * m.c;
  return Math.abs(m.kcal - byMacro) > Math.max(40, 0.35 * Math.max(m.kcal, byMacro));
}

/** Миффлин — Сан-Жеор, с нижней границей и без дефицита до 18 лет. */
export function dailyGoal(p: Profile): Macro {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'm' ? 5 : -161);
  const tdee = bmr * p.activity;
  const aim: Aim = p.age < 18 && p.aim === 'lose' ? 'keep' : p.aim;
  const factor = aim === 'lose' ? 0.85 : aim === 'gain' ? 1.1 : 1;
  const kcal = Math.round(Math.max(tdee * factor, bmr, p.sex === 'm' ? 1500 : 1200) / 10) * 10;
  // Белок считаем от веса, но не выше веса при ИМТ 25.
  const lean = Math.min(p.weight, 25 * (p.height / 100) ** 2);
  const prot = Math.round(lean * (aim === 'keep' ? 1.4 : 1.7));
  const fat = Math.round((kcal * 0.3) / 9);
  return { kcal, p: prot, f: fat, c: Math.max(0, Math.round((kcal - prot * 4 - fat * 9) / 4)) };
}

export const waterGoal = (p: Profile) => Math.round((p.weight * 30) / 250) * 250;

/** Локальная дата YYYY-MM-DD. */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function shiftDay(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12));
}
export function mealByHour(h: number): Meal {
  return h >= 5 && h < 11 ? 'breakfast' : h >= 11 && h < 16 ? 'lunch' : h >= 18 && h < 23 ? 'dinner' : 'snack';
}

/** Дней подряд с записями; сегодняшний пустой день серию не рвёт. */
export function streak(dates: Set<string>, today: string): number {
  let day = dates.has(today) ? today : shiftDay(today, -1), n = 0;
  while (dates.has(day)) { n++; day = shiftDay(day, -1); }
  return n;
}

/** Что съесть, чтобы добрать норму: подходит по калориям и закрывает нехватку белка. */
export function suggest(left: Macro, foods: Food[], n = 4): Food[] {
  if (left.kcal < 60) return [];
  const needP = Math.max(0, left.p), out: Food[] = [], groups = new Set<string>();
  const ranked = foods
    .map((food) => ({ food, m: scale(food.per100, food.portion / 100) }))
    .filter(({ m }) => m.kcal >= 60 && m.kcal <= left.kcal && m.kcal <= 650)
    .map(({ food, m }) => ({ food, s: Math.min(m.p, needP) * 6 - Math.max(0, m.f - Math.max(0, left.f)) * 5 - Math.abs(m.kcal - Math.min(left.kcal, 400)) / 25 }))
    .sort((a, b) => b.s - a.s);
  for (const { food } of ranked) {
    const g = food.name.split(' ')[0].slice(0, 4);
    if (groups.has(g)) continue;
    groups.add(g); out.push(food);
    if (out.length === n) break;
  }
  return out;
}
