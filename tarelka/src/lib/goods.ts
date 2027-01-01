import type { Food } from './nutrition';

/** Магазинный товар. n — номер строки в public/goods/goods.tsv: по нему находится отпечаток упаковки. */
export interface Good extends Food { n: number; code: string; brand: string; whole: number }

const CYR: Record<string, string> = { а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', ґ: 'g', д: 'd', е: 'e', ё: 'e', є: 'e', ж: 'j', з: 'z', и: 'i', і: 'i', ї: 'i', й: 'i', к: 'k', қ: 'k', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ў: 'u', ф: 'f', х: 'h', һ: 'h', ц: 'c', ч: 'č', ш: 'š', щ: 'š', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia' };
const LIKE = 'abcehkmoprtxy', AS = 'авсенкморгтху'; // латинские двойники русских букв
/** Звучание слова: «Твикс» и Twix, «Сникерс» и Snickers дают одно и то же. */
export function sound(word: string): string {
  let s = word.toLowerCase().normalize('NFC');
  if (/[а-яё]/.test(s)) s = s.replace(/[abcehkmoprtxy]/g, (c) => AS[LIKE.indexOf(c)]).replace(/0/g, 'о').replace(/3/g, 'з').replace(/6/g, 'б').replace(/4/g, 'ч'); // текст с камеры путает алфавиты
  s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, (m, i: number, t: string) => (/[а-я]/.test(t[i - 1]) ? m : '')).normalize('NFC');
  s = s.replace(/sch|sh/g, 'š').replace(/tch|ch/g, 'č').replace(/ph/g, 'f').replace(/kh/g, 'h').replace(/ck|q|c(?![eiy])/g, 'k').replace(/x/g, 'ks').replace(/w/g, 'v');
  s = s.replace(/[а-яёәғқңөұүһіїєґў]/g, (c) => CYR[c] ?? c);
  return s.replace(/ay|ai/g, 'ei').replace(/ee|y/g, 'i').replace(/oo/g, 'u').replace(/(.)\1+/g, '$1');
}
const SKIP = new Set(['со', 'вкусом', 'вкус', 'для', 'из', 'без', 'the', 'and', 'with', 'на', 'по', 'the', 'of', 'de', 'г', 'гр', 'мл', 'кг', 'ml', 'kg', 'масса', 'нетто', 'net'].map(sound));
/** Марки, которые по-русски звучат не так, как пишутся: «Баунти» — это Bounty. */
const BRAND = new Map('баунти bounty|принглс pringles|спрайт sprite|натс nuts|скитлс skittles|несквик nesquik|тоблерон toblerone|хайнц heinz|хохланд hochland|данон danone|мальтизерс maltesers|роше rocher|швепс schweppes|якобс jacobs|президент president|хеппи happy|адреналин adrenaline|монстр monster|мерси merci|чизбургер cheeseburger'.split('|').map((x) => x.split(' ').map(sound) as [string, string]));
/** Одни и те же слова встречаются тысячи раз: звучание считаем один раз. */
const heard = new Map<string, string>(), soundOf = (w: string) => { let x = heard.get(w); if (x === undefined) { x = sound(w); x = BRAND.get(x) ?? x; if (heard.size > 90000) heard.clear(); heard.set(w, x); } return x; };
export const words = (s: string) => s.replace(/[’'`´]s\b/gi, 's').replace(/[’'`´]/g, '').split(/[^\p{L}\p{N}%&]+/u).map(soundOf).filter((w) => w.length > 1 && !SKIP.has(w) && !/^\d+(g|gr|ml|kg|l)?$/.test(w));

/** «Choco Pie» и «Чокопай»: соседние короткие слова ищутся и слитно. */
export const pairs = (w: string[]) => w.slice(1).map((x, i) => w[i] + x).filter((x) => x.length < 12);

export function near(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, cur[j]); }
    if (low > max) return false; prev = cur;
  }
  return prev[b.length] <= max;
}

/** Слова, по которым товары не различаются: «Bounty 5x2», «Шоколад Bounty» и «Bounty Chocolate Bars» — одно и то же. */
const PLAIN = new Set(['шоколад', 'шоколадный', 'шоколадная', 'батончик', 'батончики', 'конфеты', 'конфета', 'шоколадные', 'шоколадка', 'chocolate', 'chocolat', 'bar', 'bars', 'candy', 'шт', 'штук', 'pack', 'упаковка', 'пачка', 'уп', 'xl', 'продукт', 'the', 'barre', 'ооо'].map(sound));
/** Хозяин марки пишется то так, то этак: «Bounty, Mars» и «Bounty, Bounty». Если кроме него ничего нет, он и есть название. */
const OWNER = new Set(['mars', 'nestle', 'mondelez', 'ferrero', 'wrigley', 'pepsico', 'unilever', 'danone', 'coca', 'cola', 'company', 'марс', 'нестле', 'данон'].map(sound));
const SAME = new Map(([['мини', 'минис minis mini мінi'], ['мороженое', 'ice-cream icecream glace glacé морозиво'], ['белый', 'white белая белое'], ['темный', 'dark noir тёмный тёмная'], ['трио', 'trio'], ['печенье', 'cookie cookies biscuit biscuits']] as const).flatMap(([a, l]) => l.split(' ').map((x): [string, string] => [sound(x), sound(a)])));
const END = /(ie|ii|ij|ih|ogo|oi|aia|oe|ei|ov|i|a|o|e)$/;
/** Суть названия: слова без веса, штук, окончаний и хозяина марки. */
export function gist(name: string, brand = ''): string[] {
  const cut = (t: string) => [...new Set(words(t.replace(/ice[ -]cream/gi, 'icecream').replace(/coca[ -]?cola|кока[ -]?кола/gi, 'cocacola').replace(/\([^)]*\d[^)]*\)/g, ' ').replace(/(\d)[.,](\d)/g, '$1q$2').replace(/(?<![\p{L}\p{N}])\d[\dq]*\s*(г|гр|g|gr|мл|ml|кг|kg|л|l|шт|pcs)(?![\p{L}])/giu, ' ')))].filter((w) => !/^\d+(ks|h)?\d*$|^(ks|h)\d+$/.test(w)).map((w) => SAME.get(w) ?? w);
  const own = cut(name), mark = cut(brand).filter((w) => !own.includes(w)), all = [...own, ...mark];
  for (const drop of [(w: string) => PLAIN.has(w) || OWNER.has(w), (w: string) => PLAIN.has(w)]) { const l = all.filter((w) => !drop(w)); if (l.length) return l.map((w) => (w.length > 4 ? w.replace(END, '') : w)).sort(); }
  return all.sort();
}
/** Один и тот же товар: те же слова (с опечаткой или другим письмом) и почти те же калории. */
export const twin = (a: string[], b: string[], ka: number, kb: number) => a.length === b.length && Math.abs(ka - kb) <= Math.max(6, 0.1 * Math.max(ka, kb)) && a.every((w, i) => w === b[i] || (w.length > 4 && w[0] === b[i][0] && !/\d/.test(w) && near(w, b[i], 1)));

export class Goods {
  list: Good[] = [];
  private post = new Map<string, number[]>(); private norm: Float32Array; private vocab: string[][] = []; private codes = new Map<string, number>(); private main: Set<string>[] = [];
  constructor(tsv?: string) { this.norm = new Float32Array(0); if (tsv !== undefined) for (const _ of this.build(tsv)); }
  /** Базу читаем кусочками: между ними телефон успевает ответить на касания. */
  static async load(tsv: string): Promise<Goods> {
    const g = new Goods(); let t = performance.now();
    for (const _ of g.build(tsv)) if (performance.now() - t > 8) { await new Promise((ok) => setTimeout(ok, 4)); t = performance.now(); }
    return g;
  }
  private *build(tsv: string) {
    const rows = tsv.split('\n').filter(Boolean); let step = 0;
    for (const row of rows) {
      if (++step % 40 === 0) yield;
      const [code, name, brand, g, kcal, p, f, c, alt] = row.split('\t'), n = this.list.length;
      const wn = words(name), wb = brand ? words(brand) : [], full = brand && !(wb.length ? wn.join('').includes(wb.join('')) : sound(name).includes(sound(brand))) ? `${name}, ${brand}` : name;
      // Большую пачку редко съедают за раз: предлагаем 100 г, а целая упаковка остаётся кнопкой.
      this.list.push({ n, code, brand, name: /\d\.\d/.test(full) ? full.replace(/(\d)\.(\d+)(?= ?%)/g, '$1,$2') : full, whole: +g || 0, portion: +g && !(+g > 200 && +kcal > 200) ? +g : 100, per100: { kcal: +kcal, p: +p, f: +f, c: +c } });
      if (code) this.codes.set(code.replace(/^0+/, ''), n);
      const own = new Set([...wn, ...wb]); this.main.push(own);
      for (const w of new Set([...own, ...(alt ? words(alt) : []), ...pairs(wn), ...pairs(wb)])) { const l = this.post.get(w); if (l) l.push(n); else this.post.set(w, [n]); }
    }
    this.norm = new Float32Array(rows.length);
    for (let n = 0; n < this.main.length; n++) { let x = 0; for (const w of this.main[n]) x += this.idf(w) ** 2; this.norm[n] = Math.sqrt(x) || 1; if (n % 300 === 0) yield; }
    for (const w of this.post.keys()) { (this.vocab[w.length] ??= []).push(w); if (++step % 3000 === 0) yield; }
  }
  private idf(w: string) { return Math.log(1 + this.list.length / (this.post.get(w)?.length ?? this.list.length)); }
  byCode(code: string): Good | undefined { const n = this.codes.get(code.replace(/^0+/, '')); return n === undefined ? undefined : this.list[n]; }

  /** Слова с весами → похожесть товаров 0…1. typing: последнее слово может быть недописано. */
  match(query: Map<string, number>, typing = false, found = new Map<number, number>()): Map<number, number> {
    const hit = new Map<number, number>(); let total = 0, k = 0;
    for (const [q, weight] of query) {
      const last = ++k === query.size, forms = new Map<string, number>(), max = q.length >= 8 ? 2 : q.length >= 5 ? 1 : 0;
      if (this.post.has(q)) forms.set(q, 1);
      if (typing && last && q.length > 1) for (const l of this.vocab) for (const w of l ?? []) if (w !== q && w.startsWith(q)) forms.set(w, 0.8);
      if (q.length > 3) for (let d = q.length + 1; d <= q.length + 4; d++) for (const w of this.vocab[d] ?? []) if (w.startsWith(q)) forms.set(w, Math.max(forms.get(w) ?? 0, 0.6)); // «сырок» и «сырокопчёный» отсечёт вес
      if (max && !forms.has(q)) for (let d = q.length - max; d <= q.length + max; d++) for (const w of this.vocab[d] ?? []) if (!forms.has(w) && (w[0] === q[0] || max > 1) && near(q, w, max)) forms.set(w, 0.7);
      let top = 0; const got = new Map<number, number>();
      for (const [w, s] of forms) { const v = this.idf(w); top = Math.max(top, v); for (const n of this.post.get(w)!) got.set(n, Math.max(got.get(n) ?? 0, s * v * (this.main[n].has(w) ? 1 : 0.6))); }
      total += (weight * (top || 3)) ** 2;
      for (const [n, v] of got) { hit.set(n, (hit.get(n) ?? 0) + weight * v * v); if (typing) found.set(n, (found.get(n) ?? 0) + 1); }
    }
    for (const [n, v] of hit) hit.set(n, v / (this.norm[n] * (Math.sqrt(total) || 1)));
    return hit;
  }
  search(q: string, limit = 40): Good[] {
    const ws = words(q); if (!ws.length) return [];
    // Ищут «баунти минис» — минисы других марок ни к чему: оставляем те, где нашлось больше слов.
    const found = new Map<number, number>(), hit = this.match(new Map(ws.map((w) => [w, 1])), true, found); let most = 0; for (const k of found.values()) most = Math.max(most, k);
    // Целое слово важнее начала другого слова; украинские и прочие иностранные названия ниже понятных.
    const rate = (n: number) => (ws.every((w) => this.main[n].has(w)) ? 1.8 : 1) * (/[іїєґʼ]|[^\u0000-\u024f\u0400-\u04ff\u2000-\u22ff]/i.test(this.list[n].name) ? 0.5 : 1);
    const heap: { k: string[]; l: number[] }[] = [];
    for (const [n] of [...hit].filter(([n]) => found.get(n) === most).map(([n, v]): [number, number] => [n, v * rate(n)]).sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
      const g = this.list[n], k = gist(g.name, g.brand), same = heap.find((h) => h.k.join(' ') === k.join(' ') || twin(k, h.k, g.per100.kcal, this.list[h.l[0]].per100.kcal));
      if (same) { if (same.l.length < 15) same.l.push(n); } else if (heap.length < limit) heap.push({ k, l: [n] }); else if (heap.length >= limit && hit.get(n)! < 0.2) break;
    }
    // Назвали одинаково, а калории чуть разные: берём среднее по списку, а не случайное. Русское название понятнее.
    return heap.map(({ l }) => {
      if (l.length === 1) return this.list[l[0]];
      const all = l.map((n) => this.list[n]), mid = all.map((g) => g.per100.kcal).sort((a, b) => a - b)[all.length >> 1], off = (g: Good) => Math.abs(g.per100.kcal - mid), near = all.filter((g) => off(g) <= Math.max(8, mid * 0.05));
      const ru = near.filter((g) => /[а-яё]/i.test(g.name) && !/[іїєґʼ]/i.test(g.name)); return (ru.length && !/[a-z]/i.test(q) ? ru : near)[0];
    });
  }
  /** Слова написаны точно как на упаковке: «марс» — это батончик, а не опечатка в «морс». */
  has(q: string): boolean { const ws = words(q); return this.search(q, 20).some((g) => { const own = [...this.main[g.n], ...pairs(words(g.name))]; return ws.every((w) => own.includes(w)); }); }
  /** Товар, в котором нашлись все сказанные слова. Иначе лучше промолчать, чем записать чужие калории. */
  exact(q: string): Good | undefined {
    const ws = words(q);
    return this.search(q, 20).find((g) => { const own = [...this.main[g.n], ...pairs(words(g.name))];
      return ws.every((w) => this.post.get(w)?.includes(g.n) || own.some((x) => { const n = Math.min(x.length, w.length); return near(x, w, n >= 7 ? 2 : n >= 4 ? 1 : 0) || (n >= 4 && (x.startsWith(w) || w.startsWith(x))); })); });
  }
  /** Одинаковые товары с разными штрихкодами показываем один раз. */
  unique(order: number[], limit: number): Good[] {
    const out: Good[] = [], kept: string[][] = [];
    for (const n of order) {
      const g = this.list[n], k = gist(g.name, g.brand);
      if (out.some((x, i) => twin(k, kept[i], g.per100.kcal, x.per100.kcal))) continue;
      kept.push(k); out.push(g); if (out.length >= limit) break;
    }
    return out;
  }
}

let ready: Promise<Goods> | undefined;
export const loadGoods = () => (ready ??= fetch(new URL('goods/goods.tsv', document.baseURI).href).then((r) => r.text()).then(Goods.load).catch((e) => { ready = undefined; throw e; }));
