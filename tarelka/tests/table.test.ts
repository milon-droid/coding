import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { DISHES } from '../src/data/dishes';
import { readMeal } from '../src/lib/ai';
import { isSandwich, mixed, mixOf, sandwich, shareOf, TOPS, topsOf } from '../src/lib/mix';
import { edible } from '../src/lib/rank';
import { pieces, places, settle, type Box } from '../src/lib/spot';

test('мяса больше обычного — блюдо сытнее', () => {
  const d = DISHES.find((x) => x.name === 'Макароны с мясом')!, m = mixOf(d.name)!, it = { name: d.name, grams: 300, per100: d.per100 };
  expect(shareOf(m, m.look)).toBeCloseTo(m.has, 2); expect(shareOf(m, 0.6)).toBeGreaterThan(0.45); expect(shareOf(m, 0.08)).toBeLessThan(0.15);
  const big = mixed(it, 0.6), back = mixed({ ...it, ...big }, m.has); expect(big.per100!.p).toBeGreaterThan(d.per100.p + 5); expect(big.per100!.c).toBeLessThan(d.per100.c - 5); expect(back.per100!.kcal).toBeCloseTo(d.per100.kcal, 0);
  for (const n of ['Бешбармак', 'Плов с бараниной', 'Плов с курицей', 'Куырдак', 'Рис с курицей', 'Пюре с котлетой', 'Гречка с мясом', 'Паста болоньезе']) expect(mixOf(n), n).toBeTruthy();
  for (const n of ['Мясо по-французски', 'Рис отварной', 'Суп рисовый', 'Курица карри', 'Картофельное пюре']) expect(mixOf(n), n).toBeUndefined();
});
test('бутерброд: что на хлебе', () => {
  const name = (s: string) => topsOf(s).map((i) => TOPS[i][0]);
  expect(name('Бутерброд с творожным сыром')).toEqual(['Творожный сыр']); expect(name('Бутерброд с сыром и колбасой')).toEqual(['Сыр', 'Колбаса']); expect(name('Тост с авокадо')).toEqual(['Авокадо']);
  for (const d of DISHES.filter((x) => isSandwich(x.name))) expect(topsOf(d.name).length, d.name).toBeGreaterThan(0);
  const one = sandwich([1], 1), two = sandwich([1, 2], 2); expect(one.name).toBe('Бутерброд с сыром'); expect(two.name).toBe('Бутерброд с сыром и колбасой'); expect(two.grams).toBe(140); expect(one.per100!.kcal).toBeGreaterThan(270); expect(sandwich([], 1).name).toBe('Хлеб белый');
  expect(isSandwich('Хлеб белый')).toBe(false); expect(isSandwich('Хлебцы с сыром')).toBe(false);
});
test('еда на столе', () => {
  const at = (x: number, y: number, s: number, p: number, k: number): Box => [x, y, s, s, p, k];
  expect(pieces([at(0.3, 0.3, 0.2, 0.9, 338), at(0.6, 0.3, 0.2, 0.8, 338), at(0.6, 0.31, 0.2, 0.5, 63), at(0.5, 0.7, 0.05, 0.6, 108)])).toHaveLength(2);
  expect(places([at(0.5, 0.5, 0.9, 0.9, 99), at(0.3, 0.3, 0.3, 0.7, 16), at(0.7, 0.7, 0.2, 0.1, 113)])).toHaveLength(1);
  const plate = { box: at(0.5, 0.5, 0.5, 0.8, 16), name: 'Плов', score: 0.8 }, meat = { box: at(0.5, 0.5, 0.1, 0.8, 305), name: 'Мясо', score: 0.6 }; expect(settle([plate, meat])).toEqual([plate]);
  expect(settle([{ ...plate, score: 0.2 }, meat, { box: at(0.35, 0.35, 0.1, 0.9, 113), name: 'Бананы', score: 0.9 }]).map((x) => x.name)).toEqual(['Бананы', 'Мясо']);
  const i = (name: string, box: number[]) => ({ name, grams: 100, grams_min: 80, grams_max: 120, kcal_100g: 90, protein_100g: 1, fat_100g: 1, carbs_100g: 20, pieces: 0, box });
  const r = readMeal({ title: 'Стол', many: true, comment: '', items: [i('Банан', [100, 200, 300, 600]), i('Сыр', [500, 500, 700, 700])] }); expect(r.many).toBe(true); expect(r.spots![0].box.slice(0, 4).map((x) => +x.toFixed(2))).toEqual([0.4, 0.2, 0.4, 0.2]);
  expect(readMeal({ title: 'x', items: [i('Банан', []), i('Сыр', [1])] }).spots).toBeUndefined();
});

test('не еда не получает калории', () => {
  const net = new Float32Array(769); net[0] = 4; net[768] = -2;
  const v = (x: number) => { const a = new Float32Array(768); a[0] = x; a[1] = 1; return a; };
  expect(edible(v(5), net)).toBe(true); expect(edible(v(0), net)).toBe(false); expect(edible(v(-5), net)).toBe(false);
  expect(readFileSync('public/model/food.bin').length).toBe(769 * 4);
});
