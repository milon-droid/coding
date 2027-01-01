import fs from 'node:fs';
import { expect, test } from 'vitest';
import { DISHES } from '../src/data/dishes';
import { FOODS } from '../src/data/foods';
import { FREE, GROUPS, MOVES, planKcal, planOf, seconds, setOf } from '../src/data/moves';
import { PANTRY, PANTRY_NONE } from '../src/data/pantry';
import { cook, RECIPES } from '../src/data/recipes';
import { COMPONENTS, NUTRIENTS, nutrientsOf } from '../src/data/vitamins';
import table from '../src/data/nutrients.json';
import { isDrink, plural, usualGrams } from '../src/lib/nutrition';
import { isNight, plan, timetable } from '../src/lib/remind';
import { Goods } from '../src/lib/goods';
import { count, next, partOf, partsOf, pieceOf, say } from '../src/lib/portion';
import { understand } from '../src/lib/say';
import { backup, DEFAULTS, parseBackup, type State } from '../src/lib/store';

const kg = (f: { name: string }) => f.name;
test('рецепты: продукты из списка, калории сходятся с БЖУ', () => {
  const names = new Set(PANTRY.map((p) => p.name));
  expect(RECIPES.flatMap((r) => [...r.need, ...r.extra]).filter((x) => !names.has(x))).toEqual([]);
  expect(RECIPES.filter(({ food: { per100: m } }) => Math.abs(4 * m.p + 9 * m.f + 4 * m.c - m.kcal) > 0.1 * m.kcal + 3).map((r) => `${r.title}: ${Math.round(4 * r.food.per100.p + 9 * r.food.per100.f + 4 * r.food.per100.c)} ≠ ${Math.round(r.food.per100.kcal)}`)).toEqual([]);
  expect(RECIPES.every((r) => r.steps.length >= 3 && r.min >= 5 && r.need.length)).toBe(true);
  expect(new Set(RECIPES.map((r) => r.title)).size).toBe(RECIPES.length);
});
test('подбор рецептов', () => {
  const m = cook(['Яйца', 'Помидоры', 'Лук']); expect(m[0].miss).toEqual([]); expect(m.map((x) => x.r.title)).toContain('Шакшука');
  expect(cook([])).toEqual([]);
  // Для каждого продукта из списка есть хотя бы один рецепт, где он пригодится.
  expect(PANTRY.filter((p) => !RECIPES.some((r) => r.need.includes(p.name) || r.extra.includes(p.name))).map(kg)).toEqual([]);
  expect(fs.statSync('public/model/pantry.bin').size).toBe((PANTRY.length + PANTRY_NONE.length) * 768 * 4);
});
test('витамины', () => {
  expect([...COMPONENTS].filter((c) => !(c in table))).toEqual([]);
  expect([...FOODS, ...DISHES].filter((f) => f.name !== 'Не еда' && !nutrientsOf(f.name)).map(kg)).toEqual([]);
  const v = (n: string, k: string) => nutrientsOf(n)![NUTRIENTS.findIndex((x) => x.k === k)];
  expect(v('Печень говяжья', 'a')).toBeGreaterThan(5000); expect(v('Печенье', 'a')).toBeLessThan(50); expect(v('Кукуруза варёная', 'b12')).toBe(0); expect(v('Курт', 'ca')).toBeGreaterThan(400);
  expect(v('Курица с картофелем', 'b12')).toBeGreaterThan(0.2); expect(v('Перец болгарский', 'c')).toBeGreaterThan(100); expect(v('Лосось запечённый', 'd')).toBeGreaterThan(10); expect(v('Чай с молоком', 'ca')).toBeGreaterThan(40);
  expect(v('Рис отварной', 'na')).toBeGreaterThan(100); expect(v('Конфеты барбарис', 'k') ?? 0).toBeLessThan(500);
});
test('напитки', () => {
  const yes = FOODS.filter(isDrink).map(kg); for (const n of ['Чай с молоком', 'Кумыс', 'Кола', 'Капучино', 'Компот', 'Молоко 2,5%', 'Сок апельсиновый']) expect(yes).toContain(n);
  for (const n of ['Овсянка на молоке', 'Шоколад молочный', 'Печенье', 'Сырники', 'Рисовая каша на молоке', 'Сок', 'Окрошка на кефире'].filter((x) => x !== 'Сок')) expect(yes).not.toContain(n);
  expect([1, 2, 5, 11, 21, 1.5].map((n) => plural(n, 'бокал', 'бокала', 'бокалов'))).toEqual(['бокал', 'бокала', 'бокалов', 'бокалов', 'бокал', 'бокала']);
});
test('разбор речи', () => {
  const u = (t: string) => { const r = understand(t); return r.items.map((i) => `${i.name} ${i.grams}`).join('; ') + (r.miss.length ? ' ?' + r.miss : '') + (r.meal ? ' @' + r.meal : '') + (r.back ? ' -' + r.back : ''); };
  expect(u('на обед лагман, два баурсака и бокал чая с молоком')).toBe('Лагман 400; Баурсаки 50; Чай с молоком 250 @lunch');
  expect(u('Я съел 200 грамм гречки и куриную грудку')).toMatch(/^Гречка отварная 200; Куриная грудка/);
  expect(u('вчера на ужин плов и салат из огурцов и помидоров')).toMatch(/^Плов.*; Салат из огурцов и помидоров \d+ @dinner -1$/);
  expect(u('полтора бокала кофе')).toBe('Кофе чёрный 375'); expect(u('три яйца варёных')).toBe('Яйцо варёное 165'); expect(u('2 банана и яблоко')).toMatch(/^Банан.? 240; Яблок. \d+$/);
  expect(u('борщ со сметаной')).toMatch(/^Борщ/); expect(u('стакан айрана')).toMatch(/200$/); expect(u('пол литра колы')).toBe('Кола 500'); expect(u('двести пятьдесят миллилитров молока')).toMatch(/^Молоко.* 250$/);
  expect(u('бешбармак 300')).toBe('Бешбармак 300'); expect(u('мёд ложка')).toBe('Мёд 25'); expect(u('абракадабра')).toBe(' ?абракадабра'); expect(u('')).toBe('');
});
test('тренировки', () => {
  expect(MOVES.every((m) => m.a.length === 22 && m.b.length === 22 && [...m.a, ...m.b].every((x) => x >= 0 && x <= 100))).toBe(true);
  for (const g of GROUPS) expect(new Set(g.sets.map((x) => [...x].sort().join())).size).toBe(g.sets.length);
  expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length); expect(MOVES.every((m) => GROUPS.some((g) => g.sets.flat().includes(m.id)) || Object.values(FREE).flat().includes(m.id))).toBe(true);
  for (const p of GROUPS.flatMap((g) => g.sets.map((_, i) => planOf(g, i)))) { expect(p.list.every((x) => MOVES.some((m) => m.id === x))).toBe(true); expect(seconds(p)).toBeGreaterThan(170); const k = planKcal(p, 70) / (seconds(p) / 60); expect(k).toBeGreaterThan(0.8); expect(k).toBeLessThan(8); }
});
test('набор меняется каждый день и не повторяет прошлый', () => {
  const abs = GROUPS.find((g) => g.id === 'abs')!; let prev = -1; const days: Record<string, any> = {};
  for (let d = 1; d <= 20; d++) { const date = `2027-01-${String(d).padStart(2, '0')}`, n = setOf(abs, date, days); expect(n).not.toBe(prev); prev = n; }
  const n = setOf(abs, '2027-01-10', {}); days['2027-01-07'] = { date: '2027-01-07', moves: [{ set: `abs:${n}` }] }; expect(setOf(abs, '2027-01-10', days)).not.toBe(n);
});
test('режим дня', () => {
  const t = timetable('10:00', '01:00'); expect(t.waterAt[0]).toBe('10:30'); expect(t.waterAt.at(-1)).toBe('23:30'); expect(t.breakfast).toBe('11:00');
  const r = { ...DEFAULTS.remind, wake: '10:00', bed: '01:00', ...t, water: true, meals: true, move: true }, s: State = { plans: [], entries: [], days: {}, products: {}, settings: { ...DEFAULTS, remind: r } };
  const hours = plan(s, new Date(2027, 0, 4, 12)).map((x) => x.at.getHours() + x.at.getMinutes() / 60); expect(hours.length).toBeGreaterThan(40); expect(hours.every((h) => h >= 10 || h < 1)).toBe(true);
  // Суббота: встаёт в 12, раньше не будим, завтрак сдвигается.
  r.wakeOff = '12:00'; const sat = plan(s, new Date(2027, 0, 9, 1, 30)).filter((x) => x.at.getDate() === 9); expect(Math.min(...sat.map((x) => x.at.getHours()))).toBe(12); expect(sat.some((x) => x.title.startsWith('Завтрак'))).toBe(true);
  expect(isNight(r, new Date(2027, 0, 4, 2))).toBe(true); expect(isNight(r, new Date(2027, 0, 4, 0, 30))).toBe(false); expect(isNight(DEFAULTS.remind, new Date(2027, 0, 4, 23, 30))).toBe(true); expect(isNight({ ...r, night: false }, new Date(2027, 0, 4, 2))).toBe(false);
  // Вода в 00:30 относится к прошедшему дню и не теряется после полуночи.
  const late = { ...s, settings: { ...s.settings, remind: { ...r, waterAt: ['00:30'] } } }; expect(plan(late, new Date(2027, 0, 5, 0, 10)).filter((x) => x.kind === 'water')[0].at.getDate()).toBe(5);
});
test('напоминания', () => {
  const s = (over: object): State => ({ plans: [], entries: [], days: {}, products: {}, settings: { ...DEFAULTS, remind: { ...DEFAULTS.remind, ...over } } }), now = new Date(2026, 11, 31, 12, 0);
  expect(plan(s({}), now)).toEqual([]);
  const m = plan(s({ meals: true }), now); expect(m.length).toBe(20); expect(m[0].at.getHours()).toBe(13); expect(m.at(-1)!.at.getMonth()).toBe(0);
  const w = s({ water: true }); const all = plan(w, now).filter((n) => n.at.getDate() === 31).length;
  w.days = { '2026-12-31': { date: '2026-12-31', water: 2000 } }; expect(all).toBeGreaterThan(2); expect(plan(w, now).filter((n) => n.at.getDate() === 31)).toEqual([]);
  const v = s({ move: true }); v.days = { '2026-12-31': { date: '2026-12-31', water: 0, moves: [{ title: 'x', min: 5, kcal: 20, time: 1 }] } }; expect(plan(v, now).length).toBe(6);
  const ids = plan(s({ move: true, water: true, meals: true }), now).map((x) => x.id); expect(new Set(ids).size).toBe(ids.length);
  expect(plan(s({ water: true, waterAt: ['03:00', '04:00'] }), now)).toEqual([]);
});
test('копия: полдник, тренировки и свои товары', () => {
  const s: State = { plans: [], entries: [{ id: '1', date: '2026-12-31', time: 1, meal: 'party', title: 'a', eaten: 1, source: '', items: [] }], days: { '2026-12-31': { date: '2026-12-31', water: 1, moves: [{ title: 'x', min: 5, kcal: 20, time: 1 }] } }, products: { x: { name: 'x', portion: 1, per100: { kcal: 1, p: 1, f: 1, c: 1 } } }, settings: DEFAULTS };
  const b = parseBackup(backup(s)); expect(b.entries).toEqual(s.entries); expect(b.days).toEqual(Object.values(s.days)); expect(b.products).toEqual(s.products);
  expect(parseBackup(JSON.stringify({ app: 'tarelka', entries: [], days: [] })).products).toEqual({});
});

test('вес: штуки и ваша обычная порция', () => {
  expect(['Манты', 'Баурсаки', 'Яйцо варёное', 'Банан'].map(pieceOf).every(Boolean)).toBe(true);
  expect(['Арахис', 'Грецкий орех', 'Миндаль', 'Фундук'].map(pieceOf)).toEqual([0.7, 5, 1.2, 1.2]); expect(['Арахисовая паста', 'Салат оливье', 'Паста с креветками'].map(pieceOf)).toEqual(Array(3).fill(undefined));
  expect(understand('три арахиса').items[0]).toMatchObject({ name: 'Арахис', grams: 2.1 }); expect(understand('2 грецких ореха').items[0]).toMatchObject({ name: 'Грецкий орех', grams: 10 });
  expect(['Салат из огурцов', 'Банановый смузи', 'Сливочное масло', 'Плов', 'Картофельное пюре', 'Сливки 20%'].map(pieceOf)).toEqual(Array(6).fill(undefined));
  const e = (time: number, grams: number, min?: number) => ({ id: `${time}`, date: '2027-01-01', time, meal: 'lunch' as const, title: 'Плов', eaten: 1, source: '', items: [{ name: 'Плов', grams, min, per100: { kcal: 1, p: 0, f: 0, c: 0 } }] });
  expect(usualGrams([e(1, 300, 200)], 'Плов')).toBe(undefined); expect(usualGrams([e(1, 300, 200), e(2, 410), e(3, 400), e(4, 900)], 'Плов')).toBe(410);
});
test('едят не граммами: ломтики, дольки, половина и треть', () => {
  expect(partOf('Сыр твёрдый')).toEqual({ g: 20, kind: 'ломтик' }); expect(partOf('Сырники')!.kind).toBe('шт'); expect(partOf('Мёд')!.kind).toBe('чайная'); expect(partOf('Борщ')).toBe(undefined); expect(partOf('Морковь по-корейски')).toBe(undefined);
  expect(partOf('mars', 51)).toEqual({ g: 51, kind: 'батончик' }); expect(partOf('Snickers', 150)!.g).toBe(50); expect(partOf('Чипсы Lays сыр', 100)).toEqual({ g: 100, kind: 'упаковка' });
  expect(partsOf('Арахис жареный солёный, Караван', 90).map((x) => x.kind)).toEqual(['упаковка', 'шт']); expect(partsOf('Шоколад горький, Рахат', 100).map((x) => x.g)).toEqual([100, 5]);
  expect([17, 25.5, 26, 51, 76.5].map((g) => say(count(g, 51)))).toEqual(['⅓', '½', '½', '1', '1½']);
  for (const g of [51, 20, 0.7]) { let n = 1; for (let i = 0; i < 4; i++) { const m = next(n, true, g < 9); expect(m).toBeGreaterThan(n); n = m; } for (let i = 0; i < 9; i++) n = next(n, false, g < 9); expect(n).toBe(g < 9 ? 1 : 0.25); }
  expect(understand('ломтик сыра').items[0].grams).toBe(20); expect(understand('два ломтика колбасы').items[0].grams).toBe(20); expect(understand('треть пиццы').items[0].grams).toBe(150); expect(understand('полбанана').items[0].grams).toBe(60);
  const goods = new Goods(fs.readFileSync('public/goods/goods.tsv', 'utf8')), said = (t: string) => understand(t, 250, [], (q) => goods.exact(q)).items[0];
  expect(said('пол батончика марс').grams).toBeGreaterThanOrEqual(25); expect(said('пол батончика марс').grams).toBeLessThanOrEqual(26); expect(said('треть марса').grams).toBe(17); expect(said('две трети марса').grams).toBe(34); expect(said('половина сникерса').grams).toBe(25);
});
test('ложками: мёд, сметана, салат и добавки к чаю', () => {
  const ways = (n: string, one = 0) => partsOf(n, one).map((x) => x.kind), all = (t: string) => understand(t).items.map((i) => `${i.name} ${i.grams}`);
  expect(ways('Мёд')).toEqual(['чайная', 'столовая']); expect(ways('Сметана 20%')).toEqual(['столовая', 'чайная']); expect(ways('Сельдь под шубой')).toEqual(['порция', 'столовая']); expect(ways('Йогурт греческий')).toEqual(['порция', 'столовая', 'чайная']);
  expect(ways('Борщ')).toEqual([]); expect(ways('Сыр твёрдый')).toEqual(['ломтик']); expect(partOf('Баклажаны с помидором, майонезом и чесноком')).toEqual({ g: 45, kind: 'шт' });
  expect(all('5 ложек сельди под шубой')).toEqual(['Сельдь под шубой 125']); expect(all('две чайные ложки мёда')).toEqual(['Мёд 20']);
  expect(all('чай с мёдом')).toEqual(['Чай без сахара 250', 'Мёд 10']); expect(all('чай с молоком и мёдом')).toEqual(['Чай с молоком 250', 'Мёд 10']); expect(all('чай с молоком и двумя ложками мёда')).toEqual(['Чай с молоком 250', 'Мёд 20']);
  expect(all('чай с тары')).toEqual(['Чай без сахара 250', 'Тары 12']); expect(all('кофе с двумя ложками сахара')).toEqual(['Кофе чёрный 250', 'Сахар 10']);
});
test('магазинный товар по словам — только если совпали все слова', () => {
  const g = new Goods(fs.readFileSync('public/goods/goods.tsv', 'utf8')), said = (t: string) => understand(t, 250, [], (q) => g.exact(q));
  for (const q of ['сникерс', 'твикс', 'кит кат', 'чокопай']) expect(g.exact(q), q).toBeTruthy();
  const x = said('фалафель с тахини'); expect(x.items.map((i) => i.name)).toEqual(['Фалафель']); expect(x.miss).toEqual(['тахини']);
  expect(said('съел сникерс').items[0].name).toMatch(/snickers|сникерс/i);
});
