import { FOODS } from '../data/foods';
import { near, sound, words } from './goods';
import type { Food } from './nutrition';
import type { Line } from './ocr';
import { SURE, type Hit } from './packs';

// Марки может не быть в базе, но «Молоко» или «Сметана» на пачке написано крупно. Читаем это слово.
// Сверху то, что важнее: «вафли с молоком» — это вафли.
const KINDS: [string, string][] = ([
  ['вафли', 'Вафли'], ['печенье cookies biscuit', 'Печенье'], ['чипсы chips', 'Чипсы'], ['карамель леденцы', 'Карамель, леденцы'], ['конфеты', 'Конфеты шоколадные'], ['сгущенное сгущенка', 'Сгущёнка'],
  ['майонез mayonnaise', 'Майонез'], ['кетчуп ketchup', 'Кетчуп'], ['сметана қаймақ', 'Сметана'], ['творог', 'Творог'], ['йогурт yogurt yoghurt', 'Йогурт'], ['ряженка', 'Ряженка'], ['кефир айран kefir', 'Кефир'], ['сливки', 'Сливки'], ['шоколад chocolate', 'Шоколад'],
  ['дюшес дюшесс', 'Лимонад Дюшес'], ['тархун', 'Лимонад Тархун'], ['лимонад буратино ситро lemonade', 'Лимонад'], ['квас', 'Квас'], ['морс', 'Морс'], ['компот', 'Компот'], ['сок нектар juice', 'Сок'], ['молоко milk сүт', 'Молоко'], ['мёд honey', 'Мёд'],
] as [string, string][]).flatMap(([l, food]) => l.split(' ').map((w): [string, string] => [sound(w), food]));

export interface Front { foods: Food[]; word: string; line: Line }
/** Что за продукт по крупному слову на пачке. Мелкий состав не читаем. */
export function front(lines: Line[]): Front | null {
  const big = Math.max(0, ...lines.map((l) => l.size)), list = lines.filter((l) => l.score > 0.6 && l.size >= big * 0.3);
  for (const [w, food] of KINDS) {
    const line = list.find((l) => words(l.text).some((x) => x === w || (w.length > 4 && near(x, w, 1)))); if (!line) continue;
    // Жирность: «3%», «3,2 %». Берём ближайшую из справочника, похожие оставляем на выбор.
    const all = FOODS.filter((f) => f.name === food || f.name.startsWith(`${food} `)), fat = (s: string) => { const m = /(\d{1,2}(?:[.,]\d)?)\s*%/.exec(s); return m ? +m[1].replace(',', '.') : undefined; };
    const seen = lines.map((l) => fat(l.text)).find((x) => x !== undefined && x <= 40), dist = (f: Food) => Math.abs((fat(f.name) ?? 99) - (seen ?? 0));
    return { foods: seen === undefined ? all : [...all].sort((a, b) => dist(a) - dist(b)), word: w, line };
  }
  return null;
}

/** Товары, которые не спорят с надписью: «Молоко» на пачке — значит, не йогурт той же марки. */
export function agree(hits: Hit[], f: Front | null): Hit[] {
  if (!f || (hits[0]?.score ?? 0) >= 9) return hits;
  const own = hits.filter((h) => words(h.good.name).some((w) => w === f.word || near(w, f.word, 1))), plain = f.foods.slice(0, 3).map((good) => ({ good, score: SURE }));
  return [...own.filter((h) => h.score >= SURE), ...plain, ...own.filter((h) => h.score < SURE && h.score > 0.5)].slice(0, 6);
}
