import { expect, test } from 'vitest';
import { burn, earned, HAND, OTHER, PACE } from '../src/data/moves';
import { merge } from '../src/lib/health';
import { addsOf, drinkTitle } from '../src/lib/mix';
import { FOODS } from '../src/data/foods';

test('сожжённое прибавляется к норме, но учтённое в ней — нет', () => {
  const snow = { title: 'Снег лопатой', kcal: 140 }, run = { title: 'Бег', kcal: 200 }, walk = { title: 'Ходьба', kcal: 80 }, own = { title: 'Зарядка', kcal: 50 };
  expect(Math.round(burn(OTHER.find((o) => o[0] === snow.title)![1], 65, 1800))).toBe(140);
  expect([undefined, 1.2, 1.375, 1.55, 1.725].map((a) => earned([snow, run, walk, own], a))).toEqual([470, 470, 390, 140, 140]);
  expect(earned()).toBe(0); expect(earned([{ title: 'Мыл машину', kcal: 90, own: true }], 1.725)).toBe(90); expect(HAND).toHaveLength(13);
  // 75 кг: полчаса изо всех сил и двадцать минут обычно.
  expect(PACE.map(([, k]) => Math.round(burn(5.3 * k, 75, 1800)))).toEqual([112, 161, 244]); expect(Math.round(burn(5.3, 75, 1200))).toBe(108);
});
test('тренировки с часов: калории без покоя, без повторов и без убранных', () => {
  const h = 3_600_000, fit = { id: 'a', name: 'Другая активность', from: 10 * h, to: 11 * h, total: 400, active: 0 }, kg = 70;
  expect(merge({}, [fit], kg)[0]).toMatchObject({ title: 'Другая активность', min: 60, kcal: 330, hc: 'a' });
  expect(merge({}, [{ ...fit, active: 300 }], kg)[0].kcal).toBe(300);
  expect(merge({}, [{ ...fit, total: 0 }], kg)[0].kcal).toBe(210);
  const one = merge({}, [fit], kg); expect(merge({ moves: one }, [fit], kg)).toEqual(one); expect(merge({ moves: one }, [], kg)).toEqual([]);
  expect(merge({ gone: ['a'] }, [fit], kg)).toEqual([]);
  const twin = { ...fit, id: 'b', total: 0, from: 10 * h + 60_000 }; expect(merge({}, [twin, fit], kg).map((m) => m.hc)).toEqual(['a']); expect(merge({ gone: ['a'] }, [twin, fit], kg)).toEqual([]);
  const mine = { title: 'Зарядка', min: 40, kcal: 90, time: 11 * h, set: 'morning:1' };
  expect(merge({ moves: [mine] }, [fit], kg)).toEqual([mine]);
  expect(merge({ moves: [{ ...mine, set: undefined }] }, [fit], kg)).toHaveLength(2);
});
test('добавки к чаю', () => {
  const names = (d: string) => addsOf(d).map((a) => a[1]);
  expect(names('Чай с молоком')).toContain('Мёд'); expect(names('Чай с молоком')).not.toContain('Молоко'); expect(names('Чай без сахара')).toContain('Молоко'); expect(names('Латте')).not.toContain('Тары'); expect(names('Кола')).toEqual([]);
  for (const a of addsOf('Чай')) expect(FOODS.some((f) => f.name === a[0]), a[0]).toBe(true);
  const pick = (d: string, ...l: string[]) => drinkTitle(d, addsOf(d).filter((a) => l.includes(a[1])));
  expect([pick('Чай с молоком', 'Мёд'), pick('Чай без сахара', 'Мёд', 'Тары', 'Масло'), pick('Чай без сахара'), pick('Чай без сахара', 'Сахар')]).toEqual(['Чай с молоком и мёдом', 'Чай с мёдом, тары и маслом', 'Чай без сахара', 'Чай']);
});
