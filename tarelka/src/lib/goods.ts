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
export const words = (s: string) => s.replace(/[’'`´]s\b/gi, 's').replace(/[’'`´]/g, '').split(/[^\p{L}\p{N}%&]+/u).map(sound).filter((w) => w.length > 1 && !SKIP.has(w) && !/^\d+(g|gr|ml|kg|l)?$/.test(w));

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

export class Goods {
  list: Good[] = [];
  private post = new Map<string, number[]>(); private norm: Float32Array; private vocab: string[][] = []; private codes = new Map<string, number>(); private main: Set<string>[] = [];
  constructor(tsv: string) {
    const rows = tsv.split('\n').filter(Boolean);
    for (const row of rows) {
      const [code, name, brand, g, kcal, p, f, c, alt] = row.split('\t'), n = this.list.length;
      const full = brand && !sound(name).includes(sound(brand)) ? `${name}, ${brand}` : name;
      // Большую пачку редко съедают за раз: предлагаем 100 г, а целая упаковка остаётся кнопкой.
      this.list.push({ n, code, brand, name: full, whole: +g || 0, portion: +g && !(+g > 200 && +kcal > 200) ? +g : 100, per100: { kcal: +kcal, p: +p, f: +f, c: +c } });
      if (code) this.codes.set(code.replace(/^0+/, ''), n);
      const own = new Set(words(`${name} ${brand}`)); this.main.push(own);
      for (const w of new Set([...own, ...words(alt ?? ''), ...pairs(words(name)), ...pairs(words(brand))])) { const l = this.post.get(w); if (l) l.push(n); else this.post.set(w, [n]); }
    }
    this.norm = new Float32Array(rows.length);
    this.main.forEach((s, n) => { let x = 0; for (const w of s) x += this.idf(w) ** 2; this.norm[n] = Math.sqrt(x) || 1; });
    for (const w of this.post.keys()) (this.vocab[w.length] ??= []).push(w);
  }
  private idf(w: string) { return Math.log(1 + this.list.length / (this.post.get(w)?.length ?? this.list.length)); }
  byCode(code: string): Good | undefined { const n = this.codes.get(code.replace(/^0+/, '')); return n === undefined ? undefined : this.list[n]; }

  /** Слова с весами → похожесть товаров 0…1. typing: последнее слово может быть недописано. */
  match(query: Map<string, number>, typing = false): Map<number, number> {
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
      for (const [n, v] of got) hit.set(n, (hit.get(n) ?? 0) + weight * v * v);
    }
    for (const [n, v] of hit) hit.set(n, v / (this.norm[n] * (Math.sqrt(total) || 1)));
    return hit;
  }
  search(q: string, limit = 40): Good[] {
    const ws = words(q); if (!ws.length) return [];
    return this.unique([...this.match(new Map(ws.map((w) => [w, 1])), true)].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([n]) => n), limit);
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
    const seen = new Set<string>(), out: Good[] = [];
    for (const n of order) {
      const g = this.list[n], key = [...this.main[n]].sort().join(' ') + Math.round(g.per100.kcal / 25);
      if (!seen.has(key)) { seen.add(key); out.push(g); if (out.length >= limit) break; }
    }
    return out;
  }
}

let ready: Promise<Goods> | undefined;
export const loadGoods = () => (ready ??= fetch(new URL('goods/goods.tsv', document.baseURI).href).then((r) => r.text()).then((t) => new Goods(t)).catch((e) => { ready = undefined; throw e; }));
