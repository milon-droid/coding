import { existsSync } from 'node:fs';
import { expect, test } from 'vitest';
import { DISHES } from '../src/data/dishes';
import { FOODS } from '../src/data/foods';
import { ICONS, iconOf } from '../src/data/icons';
import { TABLE } from '../src/data/table';
import { care, look, need } from '../src/lib/care';
import { DEFAULTS, type State } from '../src/lib/store';

const D = '2027-01-04', eve = new Date(2027, 0, 4, 20, 30);
const day = (kcal: number, water: number, min: number, date = D) => ({
  settings: DEFAULTS, products: [], favorites: [], weights: [],
  entries: kcal ? [{ id: 1, date, time: 0, meal: 'lunch', title: 'Плов', source: 'Справочник', eaten: 1, items: [{ name: 'Плов', grams: 100, per100: { kcal, p: 0, f: 0, c: 0 } }] }] : [],
  days: { [date]: { water, moves: min ? [{ id: 1, name: 'Зарядка', min, kcal: 20 }] : [] } },
}) as unknown as State;
const at = (kcal: number, water: number, min: number, today = D) => care(day(kcal, water, min), D, today, eve);

test('переедание, вода и движение меняют Барсика', () => {
  const g = DEFAULTS.goal.kcal, w = DEFAULTS.water;
  expect(look(at(g, w, 10))).toBe('joy');
  expect(look(at(g * 1.3, w, 10))).toBe('o');
  expect(look(at(g, 0, 10))).toBe('d');
  expect(look(at(g, w, 0))).toBe('l');
  expect(look(at(g * 1.3, 0, 0))).toBe('odl');
  expect(need(at(g, 0, 10), DEFAULTS.cup, w)).toContain('пить');
});
test('вода засчитана только целиком', () => {
  const g = DEFAULTS.goal.kcal, noon = new Date(2027, 0, 4, 12, 0), c = (n: number) => care(day(g, n * DEFAULTS.cup, 10), D, D, noon);
  expect(c(3).full).toBe(false); expect(c(3).joy).toBe(false); expect(need(c(5), DEFAULTS.cup, DEFAULTS.water)).toContain('Осталось воды: 3');
  expect(c(7).full).toBe(false); expect(c(8).full).toBe(true); expect(c(8).joy).toBe(true); expect(c(10).full).toBe(true);
});
test('голодный день Барсика не радует', () => expect(at(DEFAULTS.goal.kcal * 0.3, DEFAULTS.water, 10, '2027-01-05').joy).toBe(false));
test('для каждого вида есть картинка', () => { for (const n of ['calm', 'o', 'd', 'l', 'od', 'ol', 'dl', 'odl', 'joy', 'sleep']) for (const h of ['', '-h']) expect(existsSync(`public/irbis/${n}${h}.webp`), n + h).toBe(true); });
test('иконки: файл есть, слова не путаются', () => {
  for (const i of ICONS) if (i !== 'pack') expect(existsSync(`public/food/${i}.svg`), i).toBe(true);
  for (const [a, b] of [['Банан', 'banana'], ['Яблоко', 'apple'], ['Шоколад Mars', 'chocolate-bar'], ['Конфеты Марсианка', 'candy'], ['Виноград', 'grapes']]) expect(iconOf(a), a).toContain(b);
});
test('вся нарисованная еда есть в справочнике', () => { for (const [, l] of TABLE) for (const t of l) expect([...FOODS, ...DISHES].some((f) => f.name === t.food), t.food).toBe(true); });
