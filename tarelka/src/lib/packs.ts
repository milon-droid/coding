import { lookup, makeReader } from './barcode';
import { loadGoods, words, type Good, type Goods } from './goods';
import type { Entry, Food } from './nutrition';
import { agree, front } from './label';
import type { Line } from './ocr';
import { remembered } from './rank';

interface Meta { rows: number[]; dim: number; mean: string; proj: string; pack: string; bias: number }
interface Index { rows: number[]; dim: number; mean: Float32Array; proj: Float32Array; pack: Float32Array; bias: number; mat: Int8Array }
const floats = (s: string) => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return new Float32Array(b.buffer); };
export const parseIndex = (m: Meta, mat: Int8Array): Index => ({ ...m, mean: floats(m.mean), proj: floats(m.proj), pack: floats(m.pack), mat });

let ready: Promise<Index> | undefined;
export const loadPacks = () => (ready ??= (async () => {
  const get = (p: string) => fetch(new URL(p, document.baseURI).href);
  return parseIndex(await (await get('goods/packs.json')).json(), new Int8Array(await (await get('goods/packs.bin')).arrayBuffer()));
})().catch((e) => { ready = undefined; throw e; }));

/** Вероятность, что снята упаковка, а не тарелка. */
export function isPack(v: Float32Array, x: Index): number { let s = x.bias; for (let i = 0; i < v.length; i++) s += v[i] * x.pack[i]; return 1 / (1 + Math.exp(-s)); }

/** Похожие упаковки: номер товара → сходство. */
export function similar(v: Float32Array, x: Index, top = 80): [number, number][] {
  const z = new Float32Array(x.dim); let len = 0;
  for (let d = 0; d < x.dim; d++) { let s = 0; for (let i = 0; i < v.length; i++) s += (v[i] - x.mean[i]) * x.proj[d * v.length + i]; z[d] = s; len += s * s; }
  len = Math.sqrt(len) || 1;
  return x.rows.map((n, r): [number, number] => { let s = 0, q = 0; for (let d = 0, o = r * x.dim; d < x.dim; d++) { const m = x.mat[o + d]; s += z[d] * m; q += m * m; } return [n, s / (len * Math.sqrt(q || 1))]; })
    .sort((a, b) => b[1] - a[1]).slice(0, top);
}

/** Крупные и уверенно прочитанные слова весят больше. */
export function query(lines: Line[]): Map<string, number> {
  const m = new Map<string, number>(), big = Math.max(0.01, ...lines.map((l) => l.size));
  for (const l of lines) { const w = Math.min(1, l.score) ** 2 * (0.35 + 0.65 * Math.sqrt(l.size / big)); for (const x of words(l.text)) m.set(x, Math.max(m.get(x) ?? 0, w)); }
  return m;
}

/** Ниже этого балла товар считаем незнакомым. Подобрано на проверочных фото, см. ml/report.json. */
export const SURE = 1;
export interface Hit { good: Food; score: number }
/** Складываем два свидетельства: на что похожа упаковка и что на ней написано. */
export function rank(goods: Goods, lines: Line[], near: [number, number][], limit = 5): Hit[] {
  const sc = new Map<number, number>();
  // Казахстанские товары добавлены без фото: сходство картинок им не поможет, поэтому хорошо прочитанной марке верим больше.
  // Надписи совпали почти целиком — тоже верим.
  for (const [n, s] of goods.match(query(lines))) sc.set(n, 1.5 * s + (s > 0.4 && !goods.list[n].code ? 0.4 : s > 0.55 ? 0.2 : 0));
  for (const [n, s] of near) sc.set(n, (sc.get(n) ?? 0) + Math.max(0, (s - 0.5) / 0.3));
  return goods.unique([...sc].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map((x) => x[0]), limit).map((good) => ({ good, score: sc.get(good.n)! }));
}
/** Надписи для поиска в интернете: крупные сверху, без мелкого состава и цифр. */
export const headline = (lines: Line[]) => { const big = Math.max(0, ...lines.map((l) => l.size)); return lines.filter((l) => l.score > 0.7 && l.size > big * 0.3 && /\p{L}{3}/u.test(l.text)).slice(0, 5).map((l) => l.text).join(' ').slice(0, 80); };

/** Товар, который человек уже находил сам. У вкусов одной марки упаковки почти одинаковы, поэтому сверяем и надписи. */
export function known(v: Float32Array, lines: Line[], entries: Entry[]): Hit[] {
  const read = new Set(query(lines).keys());
  return remembered(v, entries).filter((g) => { const w = words(g.food.name), n = w.filter((x) => read.has(x)).length; return g.score > 0.93 || (g.score > 0.86 && n >= Math.max(1, w.length * 0.4)); }).map((g) => ({ good: g.food, score: 9 }));
}

export async function findPack(v: Float32Array, img: HTMLImageElement, entries: Entry[], ready?: Line[]): Promise<{ pack: number; hits: Hit[]; text: string }> {
  const x = await loadPacks(), pack = isPack(v, x), named = ready ? front(ready) : null; if (pack < 0.5 && !named) return { pack, hits: [], text: '' };
  // Виден штрихкод — гадать не нужно.
  const cv = document.createElement('canvas'), g = cv.getContext('2d')!; cv.width = img.naturalWidth; cv.height = img.naturalHeight; g.drawImage(img, 0, 0);
  const code = await makeReader().then((read) => read(g.getImageData(0, 0, cv.width, cv.height))).catch(() => null), exact = code ? await lookup(code).catch(() => null) : null;
  if (exact) return { pack, hits: [{ good: exact, score: 9 }], text: '' };
  const [goods, lines] = await Promise.all([loadGoods(), ready ?? import('./ocr').then((o) => o.readText(img)).catch(() => [])]);
  const mine = known(v, lines, entries), names = new Set(mine.map((m) => m.good.name));
  return { pack, hits: agree([...mine, ...rank(goods, lines, similar(v, x), 12).filter((h) => !names.has(h.good.name))], front(lines)).slice(0, 6), text: headline(lines) };
}
