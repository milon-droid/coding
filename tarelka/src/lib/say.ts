import { DISHES } from '../data/dishes';
import { FOODS } from '../data/foods';
import { isAlco, isDrink, type Food, type Item, type Meal } from './nutrition';

// Разбор фразы без интернета: «на обед лагман, два баурсака и бокал чая с молоком».
const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/(\d)\s*[,.]\s*(\d)/g, '$1.$2').replace(/[^а-яa-zәғқңөұүһі0-9.%\s,-]/g, ' ');
const NUM: Record<string, number> = { пол: 0.5, половин: 0.5, половинк: 0.5, один: 1, одн: 1, одну: 1, одна: 1, полтор: 1.5, полторы: 1.5, дв: 2, два: 2, две: 2, пар: 2, пару: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, двадцать: 20, тридцать: 30, пятьдесят: 50, двумя: 2, двух: 2, тремя: 3, трех: 3, четырьмя: 4, пятью: 5, десяток: 10, десятк: 10, дюжин: 12, дюжина: 12, ноль: 0, миллион: 1e6, тысяч: 1000, сто: 100, полтораста: 150, двести: 200, триста: 300, четыреста: 400, пятьсот: 500 };
const UNITS: [RegExp, string][] = [[/^(г|гр|грам.*)$/, 'g'], [/^(кг|кило.*)$/, 'kg'], [/^(мл|миллилитр.*)$/, 'g'], [/^(л|литр.*)$/, 'kg'], [/^(бокал.*|кружк.*|кесе.*)$/, 'cup'], [/^(стакан.*|чаш.*|пиал.*)$/, 'glass'],
  [/^(чайн.*)$/, 'tea'], [/^(ложк.*|ложек|столов.*)$/, 'spoon'], [/^(порци.*|тарел.*|миск.*|банк.*|бутыл.*|пачк.*)$/, 'por'], [/^(шт|штук.*|кус.*|ломт.*|долек.*|дольк.*)$/, 'pc']];
const MEAL: [RegExp, Meal][] = [[/^завтрак/, 'breakfast'], [/^обед/, 'lunch'], [/^полдник/, 'noon'], [/^ужин/, 'dinner'], [/^перекус/, 'snack'], [/^(праздник|той|тои)$/, 'party']];
const DROP = /^(я|мы|съел.*|поел.*|ел|ела|ели|выпил.*|попил.*|пил.*|на|в|во|и|был.*|еще|потом|затем|плюс|сегодня|вчера|утром|днем|вечером|запиши|добавь|мне|пожалуйста|примерно|около|где-то|небольш.*|больш.*|маленьк.*|средн.*|свеж.*|вкусн.*)$/;
/** Вес одной штуки, г: говорят «два банана», а не «240 граммов». */
const PIECE: [RegExp, number][] = [[/баурсак/, 25], [/яйц|яиц/, 55], [/^мант|позы|хинкал/, 80], [/пельмен/, 12], [/вареник/, 25], [/самс/, 120], [/чебурек/, 130], [/беляш|пирож/, 90], [/банан/, 120], [/яблок/, 170], [/груш/, 160], [/апельсин/, 160], [/мандарин/, 70], [/персик/, 130], [/слив|абрикос/, 40], [/киви/, 75], [/котлет/, 80], [/тефтел/, 45], [/блин/, 55], [/олад|сырник|драник/, 55], [/сосис/, 50], [/конфет/, 12], [/печень[ея]/, 12], [/пряник/, 25], [/вафл/, 15], [/зефир/, 35], [/хлеб|батон/, 30], [/лепешк/, 200], [/пицц/, 110], [/курт/, 10], [/финик/, 8], [/огур|помидор/, 110], [/бутерброд/, 80], [/шашлык/, 200], [/ролл|суши/, 28], [/крылыш/, 45], [/голуб/, 130], [/круассан|булоч/, 70], [/картофел|картош/, 100], [/шоколад/, 5],
  // Мелочь: орехи и ягоды. Только когда это само название, а не добавка в блюде.
  [/^арахис(\s|$)/, 0.7], [/^миндаль(\s|$)/, 1.2], [/^кешью/, 1.5], [/^фисташки/, 0.7], [/^фундук(\s|$)/, 1.2], [/^грецкий/, 5], [/^пекан/, 2], [/^курага/, 7], [/^чернослив(\s|$)/, 8], [/^виноград(\s|$)/, 5], [/^клубника/, 15], [/^(черешня|вишня)/, 7], [/^малина/, 4], [/^(оливки|маслины)/, 4], [/^чипсы/, 2], [/^(сухарики|гренки)/, 2], [/^крекер/, 4], [/^сушки/, 6], [/^на?ггетсы/, 20], [/^креветки/, 9]];

/** Вес штуки, если еду считают штуками: манты, баурсаки, яйца. «Банановый смузи» и «Сливочное масло» — не штуки. */
export function pieceOf(name: string): number | undefined {
  const w = norm(name).split(/[\s,]+/)[0];
  if (w === 'грецкий') return 5;
  return /(ый|ий|ой|ое|ая|ые|ие)$|^(сливк|картоф|картош|шоколад)/.test(w) ? undefined : PIECE.find(([re]) => re.test(w))?.[1];
}

const END = /(иями|ями|ами|иях|ого|его|ому|ему|ыми|ими|ая|яя|ое|ее|ые|ие|ый|ий|ой|ей|ую|юю|ом|ем|ам|ям|ах|ях|ов|ев|ок|ек|а|я|о|е|ы|и|у|ю|ь|й)$/;
const ODD: Record<string, string> = { чая: 'чай', чаю: 'чай', чаем: 'чай', чаев: 'чай', чаи: 'чай', щей: 'щи', яиц: 'яйц', ухи: 'уха', ухой: 'уха', уху: 'уха', соку: 'сок' };
/** Казахские слова: бауырсақ, нан, шай, екі дана. */
const KAZ: Record<string, string> = { бауырсақ: 'баурсак', нан: 'хлеб', шай: 'чай', сүт: 'молоко', су: 'вода', жұмыртқа: 'яйцо', алма: 'яблоко', палау: 'плов', қымыз: 'кумыс', құрт: 'курт', ет: 'мясо', бір: 'один', екі: 'два', үш: 'три', төрт: 'четыре', бес: 'пять', алты: 'шесть', дана: 'шт', кесе: 'кесе', және: 'и', таңғы: '', түскі: '' };
export const stem = (w: string) => { if (ODD[w]) return ODD[w]; if (w.length < 4) return w; const s = w.replace(END, ''); return s.length < 3 ? w.slice(0, 3) : s; };
const like = (a: string, b: string) => { const n = Math.min(a.length, b.length); return a === b || (n >= 3 && Math.abs(a.length - b.length) <= (n > 4 ? 4 : 2) && a.slice(0, n) === b.slice(0, n)); };
const words = (s: string) => norm(s).split(/[\s,.-]+/).filter((w) => w && !/^(с|со|из|на|в|и|по|для|без|от|к|под|2|3|5|9|20|%)$/.test(w)).map(stem);

interface Row { f: Food; name: string[]; alt: string[]; i: number }
let base: Row[] | undefined;
const rows = (l: Food[]): Row[] => l.map((f, i) => ({ f, i, name: words(f.name), alt: words(f.alt ?? '') }));
function best(q: string[], list: Row[]): [Row, number] | null {
  let out: [Row, number] | null = null;
  for (const r of list) {
    const hit = q.filter((w) => r.name.some((x) => like(w, x))).length, alt = q.filter((w) => !r.name.some((x) => like(w, x)) && r.alt.some((x) => like(w, x))).length;
    if (!hit && !alt) continue;
    // Все сказанные слова должны найтись; лишние слова в названии — небольшой штраф, первое слово важнее.
    const s = (hit + alt * 0.8) / q.length - 0.09 * Math.max(0, r.name.length - hit) + (like(q[0], r.name[0]) ? 0.15 : 0) + (q[0] === r.name[0] ? 0.02 : 0);
    if (!out || s > out[1] + 1e-6) out = [r, s];
  }
  return out;
}

export interface Said { items: Item[]; meal?: Meal; back: number; miss: string[] }
/** extra — свои продукты и поиск по базе товаров для того, чего нет в справочнике. */
export function understand(text: string, cup = 250, own: Food[] = [], shop?: (q: string) => Food | undefined): Said {
  base ??= rows([...FOODS, ...DISHES.filter((d) => d.per100.kcal > 0 && !FOODS.some((f) => f.name === d.name))]);
  const list = own.length ? [...rows(own), ...base] : base, out: Said = { items: [], back: 0, miss: [] };
  const t = norm(text).replace(/(^|\s)пол(кило|литра)/g, '$10.5 $2').replace(/(^|\s)пол(?=(банан|яблок|груш|апельсин|лепешк|пицц|тарелк|порци|стакан|бокал|батон))/g, '$1пол ').replace(/[а-яәғқңөұүһі]+/g, (w) => KAZ[w] ?? w); if (/позавчера/.test(t)) out.back = 2; else if (/(^|\s)вчера/.test(t)) out.back = 1;
  const parts = t.split(/,|(?:^|\s)(?:и|плюс|потом|затем|еще|также|а)(?=\s)/).map((s) => s.trim()).filter(Boolean);
  const read = (part: string) => {
    let n: number | undefined, u = ''; const q: string[] = [], raw: string[] = [];
    for (const w of part.split(/\s+/)) {
      const m = MEAL.find(([re]) => re.test(w)); if (m) { out.meal ??= m[1]; continue; }
      const glued = w.match(/^(\d+(?:\.\d+)?)(г|гр|кг|мл|л)?$/); if (glued) { n = +glued[1]; if (glued[2]) u = UNITS.find(([re]) => re.test(glued[2]))![1]; continue; }
      const k = NUM[w] ?? (w.length > 3 ? NUM[stem(w)] : undefined); if (k !== undefined && !/^тр[ие]ск/.test(w)) { n = k === 1e6 ? 1e6 : (n ?? 0) >= 100 && k < 100 ? n! + k : n !== undefined && k === 0.5 ? n + 0.5 : k; continue; }
      const x = UNITS.find(([re]) => re.test(w)); if (x) { u = x[1] === 'spoon' && u === 'tea' ? 'tea' : x[1]; continue; }
      if (DROP.test(w)) continue;
      raw.push(w); if (!/^(с|со|из|по|без|от|для|под)$/.test(w)) q.push(stem(w));
    }
    return { n, u, q, raw, all: part };
  };
  for (let i = 0; i < parts.length; i++) {
    let a = read(parts[i]); if (!a.q.length) continue;
    if (/(^|\s)(не|без ничего|ничего)(\s|$)/.test(parts[i]) || a.n !== undefined && (a.n <= 0 || a.n > 5000)) { out.miss.push(parts[i]); continue; }
    let b = best(a.q, list);
    // «Хлеб с маслом», «кофе с двумя ложками сахара»: целиком такого нет, значит это два продукта.
    const two = (!b || b[1] < 0.9) && parts[i].match(/^(.+?)\s(?:с|со)\s(.+)$/);
    if (two) { const x = best(read(two[1]).q, list), y = best(read(two[2]).q, list); if (x && y && x[1] >= 0.75 && y[1] >= 0.75 && x[0] !== y[0]) { parts.splice(i, 1, two[1], two[2]); a = read(parts[i]); b = x; } }
    // «Салат из огурцов и помидоров» — одно блюдо, а не два продукта.
    if (i + 1 < parts.length) { const c = read(parts[i + 1]); if (c.q.length === 1 && c.n === undefined && !c.u) { const both = best([...a.q, ...c.q], list); if (both && both[1] >= 0.98 && both[0].name.length <= a.q.length + 2) { b = both; i++; } } }
    let f = b && b[1] >= 0.62 ? b[0].f : undefined;
    const near = f; if (!f || b![1] < 0.9) f = shop?.(a.raw.join(' ')) ?? f;
    // «Фалафель с тахини»: фалафель записали, а про тахини честно говорим, что не нашли.
    if (f && f === near) { const r = b![0], rest = a.raw.filter((w) => w.length > 3 && !r.name.concat(r.alt).some((x) => like(stem(w), x))); if (rest.length) out.miss.push(rest.join(' ')); }
    if (!f) { out.miss.push(a.raw.join(' ')); continue; }
    const drink = isDrink(f), alco = isAlco(f.name), pc = PIECE.find(([re]) => re.test(norm(f.name)))?.[1], { u } = a, k = a.n ?? 1;
    const g = u === 'g' ? k : u === 'kg' ? k * 1000 : u === 'por' && drink && !alco && /бутыл/.test(a.all) ? (a.n === undefined ? 500 : a.n < 3 && a.n % 1 ? k * 1000 : k * 500) : u === 'cup' ? k * cup : u === 'glass' ? k * 200 : u === 'spoon' ? k * 15 : u === 'tea' ? k * 5
      : u === 'por' || a.n === undefined && u !== 'pc' ? k * (alco ? f.portion : drink ? cup : f.portion) : alco ? k * f.portion : drink ? k * cup : k > 20 && u !== 'pc' ? k : k * (pc ?? f.portion);
    out.items.push({ name: f.name, per100: f.per100, grams: g < 20 ? Math.max(0.5, Math.round(g * 10) / 10) : Math.min(5000, Math.round(g)) });
  }
  return out;
}
