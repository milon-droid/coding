import type { Entry, Food } from './nutrition';

export interface Meta {
  names: string[]; family: number[]; trained: string[]; trainedFamily: number[]; bias: number[];
  dim: number; textScale: number; scale: number; rare: number; lift: number;
}
export interface Known extends Food { rare: boolean }
export interface Guess { food: Food; score: number; mine?: boolean }
export const NOT_FOOD = 'Не еда';

const lse = (x: number[]) => { const m = Math.max(...x); return m + Math.log(x.reduce((s, v) => s + Math.exp(v - m), 0)); };
const dot = (v: ArrayLike<number>, m: Float32Array, row: number) => { let s = 0; for (let i = 0, o = row * v.length; i < v.length; i++) s += v[i] * m[o + i]; return s; };

/** Вероятности блюд. Описания решают, что за семейство; там, где модель училась на фото, выбор уточняет обученная часть. См. ml/head.py */
export function probs(v: ArrayLike<number>, meta: Meta, mat: Float32Array, dishes: Known[]): number[] {
  const n = meta.names.length, fams = Math.max(...meta.family) + 1;
  const a = dishes.map((d, i) => meta.textScale * dot(v, mat, i) - (d.rare ? meta.rare : 0));
  const members: number[][] = Array.from({ length: fams }, () => []);
  meta.family.forEach((f, i) => members[f].push(i));
  const A = members.map((m) => lse(m.map((i) => a[i]))), F = [...A], t = meta.trainedFamily;
  const c = t.map((f, j) => meta.scale * dot(v, mat, n + j) + meta.bias[j] - (members[f].every((i) => dishes[i].rare) ? meta.rare : 0));
  const total = lse(t.map((f) => A[f])) - lse(c) + meta.lift;
  t.forEach((f, j) => { F[f] = total + c[j]; });
  const z = a.map((x, i) => x - A[meta.family[i]] + F[meta.family[i]]), s = lse(z);
  return z.map((x) => Math.exp(x - s));
}

/** Вектор фото хранится вместе с исправленной записью: около килобайта текста. */
export const pack = (v: ArrayLike<number>) => { let s = ''; const m = Math.max(...Array.from(v, Math.abs)); for (let i = 0; i < v.length; i++) s += String.fromCharCode(Math.round((v[i] / m) * 127) + 128); return btoa(s); };
function similar(v: ArrayLike<number>, packed: string): number {
  let s: string; try { s = atob(packed); } catch { return 0; }
  if (s.length !== v.length) return 0;
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < v.length; i++) { const y = s.charCodeAt(i) - 128; xy += v[i] * y; xx += v[i] * v[i]; yy += y * y; }
  return xy / Math.sqrt(xx * yy || 1);
}

// Порог по проверочным фото: у разных блюд сходство выше 0,877 встречается раз на тысячу пар.
const SAME = 0.88, MAYBE = 0.82;
/** Блюда, которые человек уже исправлял на похожих фото. */
export function remembered(v: ArrayLike<number>, entries: Entry[]): Guess[] {
  const best = new Map<string, Guess>();
  for (const e of entries) {
    if (!e.vec || !e.items.length) continue;
    const score = similar(v, e.vec); if (score < MAYBE || score <= (best.get(e.title)?.score ?? 0)) continue;
    const g = e.items.reduce((s, i) => s + i.grams, 0) || 1, sum = (k: 'kcal' | 'p' | 'f' | 'c') => e.items.reduce((s, i) => s + i.per100[k] * i.grams, 0) / g;
    best.set(e.title, { mine: true, score, food: { name: e.title, portion: Math.round(g), per100: { kcal: sum('kcal'), p: sum('p'), f: sum('f'), c: sum('c') } } });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 2);
}

export function merge(p: number[], dishes: Known[], mine: Guess[], limit = 7): Guess[] {
  const g: Guess[] = p.map((score, i) => ({ score, food: dishes[i] })).filter((x) => x.food.name !== NOT_FOOD).sort((a, b) => b.score - a.score);
  const sure = mine.filter((m) => m.score >= SAME), maybe = mine.filter((m) => m.score < SAME);
  const out: Guess[] = [];
  for (const x of [...sure, g[0], ...maybe, ...g.slice(1)]) if (out.length < limit && !out.some((o) => o.food.name === x.food.name)) out.push(x);
  return out;
}

/** Похоже ли на еду. net: 768 весов и сдвиг из ml/food.py; на проверке проходит 99% еды и меньше 1% остального. */
export function edible(vec: Float32Array, net: Float32Array, cut = -0.5): boolean {
  const D = vec.length; let len = 0, s = 0; for (let i = 0; i < D; i++) { len += vec[i] * vec[i]; s += vec[i] * net[i]; }
  return s / (Math.sqrt(len) || 1) + net[D] > cut;
}
