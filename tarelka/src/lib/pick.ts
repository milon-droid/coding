import { DISHES } from '../data/dishes';
import { FOODS, findFoods } from '../data/foods';
import { gist, twin, type Goods } from './goods';
import type { Food } from './nutrition';

const known = new Set(FOODS.map((f) => f.name)), MORE = DISHES.filter((d) => !known.has(d.name) && d.per100.kcal > 0);

/** Сначала простые продукты и блюда, затем товары из магазина. Названа марка — товары важнее. Одинаковое показываем один раз. */
export function pick(q: string, mine: Food[], goods: Goods | null): { found: Food[]; top: number } {
  const base = findFoods(q, [...mine, ...FOODS, ...MORE], 30, !goods?.has(q)), shop = q.trim().length > 1 && goods ? goods.search(q, 40) : [];
  const kept: [string[], number][] = [], once = (x: Food) => { const k = gist(x.name, (x as { brand?: string }).brand), kcal = x.per100.kcal; if (kept.some(([y, v]) => twin(k, y, kcal, v) || k.join(' ') === y.join(' '))) return false; kept.push([k, kcal]); return true; };
  const top = base.slice(0, shop.length ? 8 : 60).filter(once); return { found: [...top, ...shop.filter(once)], top: top.length };
}
