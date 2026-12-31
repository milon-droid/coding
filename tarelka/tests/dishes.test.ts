import { expect, test } from 'vitest';
import { DISHES } from '../src/data/dishes';

test('у каждого блюда правдоподобная калорийность и нет повторов', () => {
  expect(new Set(DISHES.map((d) => d.name)).size).toBe(DISHES.length);
  const bad = DISHES.filter((d) => { const { kcal, p, f, c } = d.per100; return Math.abs(kcal - (p * 4 + f * 9 + c * 4)) > Math.max(18, kcal * 0.16); });
  expect(bad.map((d) => `${d.name} ${d.per100.kcal} ${Math.round(d.per100.p * 4 + d.per100.f * 9 + d.per100.c * 4)}`)).toEqual([]);
  expect(DISHES.length).toBeGreaterThan(250);
});

import { readFileSync } from 'node:fs';
import { merge, pack, probs, remembered, type Meta } from '../src/lib/rank';
import type { Entry } from '../src/lib/nutrition';

const meta: Meta = JSON.parse(readFileSync('public/model/dishes.json', 'utf8'));
const buf = readFileSync('public/model/dishes.bin'), mat = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
const row = (name: string) => mat.slice(meta.names.indexOf(name) * meta.dim, (meta.names.indexOf(name) + 1) * meta.dim);

test('матрица модели собрана из того же списка блюд', () => {
  expect(meta.names).toEqual(DISHES.map((d) => d.name));
  expect(mat.length).toBe((meta.names.length + meta.trained.length) * meta.dim);
  const p = probs(row('Котлеты рыбные'), meta, mat, DISHES);
  expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5);
  expect(merge(p, DISHES, [])[0].food.name).toBe('Котлеты рыбные');
});
test('исправленное блюдо узнаётся на похожем фото и не лезет на чужое', () => {
  const v = row('Манты'), e: Entry = { id: '1', date: '2026-12-31', time: 0, meal: 'lunch', title: 'Мамин ханум', eaten: 1, source: '', vec: pack(v),
    items: [{ name: 'Тесто', grams: 100, per100: { kcal: 200, p: 5, f: 5, c: 33 } }, { name: 'Мясо', grams: 300, per100: { kcal: 100, p: 20, f: 2, c: 0 } }] };
  const near = Float32Array.from(v, (x, i) => x + (i % 2 ? 0.005 : -0.005)), mine = remembered(near, [e]);
  expect(mine[0].food).toMatchObject({ name: 'Мамин ханум', portion: 400, per100: { kcal: 125 } });
  expect(merge(probs(near, meta, mat, DISHES), DISHES, mine)[0].mine).toBe(true);
  expect(remembered(row('Борщ'), [e])).toEqual([]);
});
