import { expect, test } from 'vitest';
import { FOODS, searchFoods } from '../src/data/foods';
import * as N from '../src/lib/nutrition';
import { parseJson, readLogmeal, readMeal } from '../src/lib/ai';
import { readProduct, validCode } from '../src/lib/barcode';
import { backup, DEFAULTS, parseBackup, toCsv } from '../src/lib/store';

test('справочник: калории сходятся с БЖУ', () => {
  const bad = FOODS.filter((f) => !N.isAlco(f.name)).filter(({ per100: m }) => {
    const x = 4 * m.p + 9 * m.f + 4 * m.c;
    return !(m.kcal >= 0) || !(m.p + m.f + m.c <= 101) || Math.abs(x - m.kcal) > Math.max(22, 0.17 * m.kcal);
  }).map((f) => `${f.name}: ${f.per100.kcal} / ${Math.round(4 * f.per100.p + 9 * f.per100.f + 4 * f.per100.c)}`);
  expect(bad).toEqual([]);
  expect(FOODS.every((f) => f.portion > 0)).toBe(true);
  expect(new Set(FOODS.map((f) => f.name)).size).toBe(FOODS.length);
});
test('поиск', () => {
  expect(searchFoods('греч')[0].name).toBe('Гречка отварная');
  expect(searchFoods('шаурма')[0].name).toBe('Донер');
  expect(searchFoods('свекла').length).toBeGreaterThan(0);
  expect(searchFoods('  ')).toEqual([]);
});
test('норма', () => {
  const p: N.Profile = { sex: 'f', age: 30, height: 168, weight: 65, activity: 1.375, aim: 'keep' };
  const g = N.dailyGoal(p); // BMR 1389, TDEE 1910
  expect(g.kcal).toBe(1910);
  expect(Math.abs(g.p * 4 + g.f * 9 + g.c * 4 - g.kcal)).toBeLessThan(8);
  expect(N.dailyGoal({ ...p, age: 16, aim: 'lose' }).kcal).toBe(N.dailyGoal({ ...p, age: 16 }).kcal);
  expect(N.dailyGoal({ sex: 'f', age: 80, height: 140, weight: 35, activity: 1.2, aim: 'lose' }).kcal).toBe(1200);
});
test('дни, серия, диапазон', () => {
  expect(N.shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  expect(N.shiftDay('2026-12-31', 1)).toBe('2027-01-01');
  expect(N.streak(new Set(['2026-01-01', '2025-12-31']), '2026-01-02')).toBe(2);
  expect(N.streak(new Set(['2025-12-30']), '2026-01-02')).toBe(0);
  const it = { name: 'x', grams: 200, min: 150, max: 260, per100: { kcal: 100, p: 5, f: 4, c: 11 } };
  expect(N.kcalRange([it])).toEqual([150, 260]);
  expect(N.entryMacro({ items: [it], eaten: 0.5 }).kcal).toBe(100);
});
test('подбор блюд влезает в остаток', () => {
  const s = N.suggest({ kcal: 400, p: 40, f: 12, c: 30 }, FOODS);
  expect(s.length).toBe(4);
  for (const f of s) expect((f.per100.kcal * f.portion) / 100).toBeLessThanOrEqual(400);
  expect(N.suggest({ kcal: -50, p: 0, f: 0, c: 0 }, FOODS)).toEqual([]);
});
test('ответ ИИ проверяется', () => {
  const it = { name: 'Рис', grams: 180, grams_min: 200, grams_max: 9e9, kcal_100g: 130, protein_100g: 2.7, fat_100g: -3, carbs_100g: 28 };
  const r = readMeal({ is_food: true, title: 'Рис', comment: '', items: [it] });
  expect(r.items[0]).toMatchObject({ grams: 180, min: 180, max: 5000, per100: { f: 0 } });
  expect(() => readMeal({ is_food: false, items: [] })).toThrow(/еды/);
  expect(() => readMeal({ items: [{ ...it, grams: 'много' }] })).toThrow(/цифры/);
  expect(() => readMeal(null)).toThrow();
  expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  expect(() => parseJson('{"a":')).toThrow(/оборвался/);
});
test('LogMeal: пересчёт на 100 г, пустые позиции пропускаются', () => {
  const r = readLogmeal({ segmentation_results: [{ food_item_position: 3, recognition_results: [{ name: 'fries' }] }] }, {
    nutritional_info_per_item: [
      { food_item_position: 3, hasNutritionalInfo: true, serving_size: 50, nutritional_info: { calories: 150, totalNutrients: { PROCNT: { quantity: 2 }, FAT: { quantity: 7 }, CHOCDF: { quantity: 20 } } } },
      { food_item_position: 'ext2', hasNutritionalInfo: true, serving_size: 0, nutritional_info: { calories: 200 } },
      { food_item_position: 'ext1', hasNutritionalInfo: false, serving_size: null, nutritional_info: {} }] });
  expect(r.items).toHaveLength(1);
  expect(r.items[0]).toMatchObject({ name: 'fries', grams: 50, per100: { kcal: 300, p: 4, f: 14, c: 40 } });
});
test('штрихкоды', () => {
  expect(validCode('4006381333931')).toBe(true);
  expect(validCode('4006381333932')).toBe(false);
  expect(validCode('96385074')).toBe(true);
  expect(validCode('036000291452')).toBe(true);
  expect(readProduct({ product_name: 'Milk', brands: 'Foo, Bar', nutriments: { energy_100g: 251 } })).toMatchObject({ name: 'Milk, Foo', portion: 100 });
  expect(readProduct({ product_name: 'x', nutriments: {} })).toBeNull();
});
test('копия без ключей, чужой файл отклоняется', () => {
  const e: N.Entry = { id: 'a', date: '2026-01-01', time: 1, meal: 'lunch', title: '=1+1', eaten: 1, source: 's', items: [{ name: 'Рис; "x"', grams: 100, per100: { kcal: 130, p: 2.7, f: 0.3, c: 28 } }] };
  const t = backup({ plans: [], entries: [e], days: {}, products: {}, settings: { ...DEFAULTS, keys: { claude: 'SECRET' } } });
  expect(t).not.toContain('SECRET');
  expect(parseBackup(t).entries).toEqual([e]);
  expect(() => parseBackup('{}')).toThrow();
  expect(parseBackup(JSON.stringify({ app: 'tarelka', entries: [{ id: 1 }], days: [null] })).entries).toEqual([]);
  expect(toCsv([e])).toContain(`"'=1+1";"Рис; ""x"""`);
});

// План и журнал
test('журнал написан для этой версии', async () => { const { LOG } = await import('../src/data/log'); const pkg = (await import('../package.json')).default; expect(`${LOG.version}.0`).toBe(pkg.version); });
test('предупреждает о лишних жирах и называет причину', async () => {
    const { forecast } = await import('../src/lib/plan'), e = (title: string, f: number, kcal: number) => ({ id: title, date: '2027-01-02', at: 0, meal: 'lunch', title, source: '', fav: false, eaten: 1, items: [{ id: title, name: title, grams: 100, per100: { kcal, p: 5, f, c: 5 } }] }) as never, goal = { kcal: 2000, p: 100, f: 68, c: 250 };
    expect(forecast([e('Яйцо', 10, 150)], goal).over).toBeUndefined();
    const r = forecast([e('Яйцо', 10, 150), e('Плов', 70, 700)], goal); expect(r.over?.k).toBe('f'); expect(r.over?.text).toMatch(/Жиров на 12.г больше нормы.*Плов/);
  });
