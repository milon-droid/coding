import type { CompiledModel } from '@litertjs/core';
import { bytes, Eyes, native, onPhone, rgb } from './eyes';
import { DISHES } from '../data/dishes';
import { PANTRY } from '../data/pantry';
import { loadGoods } from './goods';
import { findPack, loadPacks, type Hit } from './packs';
import { OLD_MSG, oldWebView } from './old';
import { merge, NOT_FOOD, pack, probs, remembered, type Guess, type Meta } from './rank';
import { state } from './store';

export type { Guess };
const SIZE = 224;
const url = (p: string) => new URL(p, document.baseURI).href;
let table: Promise<{ meta: Meta; mat: Float32Array }> | undefined, ready: Promise<{ model: CompiledModel; Tensor: typeof import('@litertjs/core').Tensor }> | undefined;
/** Список блюд нужен всегда, а движок страницы — только если родного нет. */
const names = () => (table ??= (async () => ({ meta: (await (await fetch(url('model/dishes.json'))).json()) as Meta, mat: new Float32Array(await (await fetch(url('model/dishes.bin'))).arrayBuffer()) }))().catch((e) => { table = undefined; throw e; }));
/** Старый WebView не умеет считать на странице, но с родным движком и он справляется. */
const stuck = () => oldWebView && !native();

function load() {
  return (ready ??= (async () => {
    const { loadLiteRt, loadAndCompile, Tensor } = await import('@litertjs/core');
    await loadLiteRt(url('litert/'));
    const file = new Uint8Array(await (await fetch(url('model/eye.tflite'))).arrayBuffer());
    return { model: await loadAndCompile(file, { accelerator: 'wasm' }), Tensor };
  })().catch((e) => { ready = undefined; throw e; }));
}

/** Готовим всё заранее и по очереди: к первому снимку модели уже в памяти. */
export async function warm() {
  if (stuck()) return;
  try { await names(); if (!(await onPhone(() => Eyes.warm().then(() => true)))) await load(); await loadPacks(); await loadGoods(); if (!native()) await (await import('./ocr')).load(); } catch { /* загрузится при снимке, там и покажем ошибку */ }
}

/** Отпечаток квадратного куска снимка. */
async function see(img: HTMLImageElement, x0: number, y0: number, m: number): Promise<Float32Array> {
  // Уменьшаем в два шага: так мелкие детали не рябят, как и при обучении.
  const mid = Math.max(SIZE, Math.min(Math.round(m), SIZE * 2));
  const step = (src: CanvasImageSource, x: number, y: number, s: number, to: number) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = to;
    const g = cv.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, s, s, 0, 0, to, to); return cv;
  };
  const small = step(step(img, x0, y0, m, mid), 0, 0, mid, SIZE);
  const own = await onPhone(async () => new Float32Array(bytes((await Eyes.look({ px: rgb(small) })).vec).buffer)); if (own) return own;
  if (oldWebView) throw new Error(`Распознать фото без интернета не получилось. ${OLD_MSG}`);
  const { model, Tensor } = await load(), px = small.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data, x = new Float32Array(SIZE * SIZE * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) { x[j++] = px[i]; x[j++] = px[i + 1]; x[j++] = px[i + 2]; }
  const input = new Tensor(x, [1, SIZE, SIZE, 3]);
  const out = await model.run(input), v = (await out[0].data()) as Float32Array;
  const vec = Float32Array.from(v); input.delete(); out.forEach((t) => t.delete());
  return vec;
}

export interface Look { guesses: Guess[]; vec: string; pack: boolean; hits: Hit[]; text: string; empty: boolean }
/** Блюдо или товар на фото. Фото не покидает телефон. */
export async function classify(dataUrl: string): Promise<Look> {
  if (stuck()) throw new Error(`Распознать фото без интернета не получилось. ${OLD_MSG}`);
  const { meta, mat } = await names();
  const img = new Image(); img.src = dataUrl; await img.decode();
  const m = Math.min(img.width, img.height), vec = await see(img, (img.width - m) / 2, (img.height - m) / 2, m);
  const p = probs(vec, meta, mat, DISHES), mine = remembered(vec, state.entries), found = await findPack(vec, img, state.entries).catch(() => ({ pack: 0, hits: [], text: '' }));
  return { guesses: merge(p, DISHES, mine), vec: pack(vec), pack: found.pack > 0.5, hits: found.hits, text: found.text, empty: found.pack <= 0.5 && !mine.length && p[meta.names.indexOf(NOT_FOOD)] > 0.6 };
}

let shelf: Promise<Float32Array> | undefined;
export interface Seen { name: string; score: number }
/** Какие продукты лежат на столе: смотрим снимок целиком и по частям, ведь каждый продукт занимает лишь угол кадра. */
export async function products(dataUrl: string, onStep: (part: number) => void = () => {}): Promise<Seen[]> {
  if (stuck()) throw new Error(`Узнать продукты по фото не получилось. ${OLD_MSG} Пока отметьте их вручную.`);
  const mat = await (shelf ??= fetch(new URL('model/pantry.bin', document.baseURI)).then(async (r) => new Float32Array(await r.arrayBuffer())));
  const img = new Image(); img.src = dataUrl; await img.decode();
  const w = img.width, h = img.height, lo = Math.min(w, h), long = Math.max(w, h) > lo * 1.2, box: [number, number, number][] = [];
  for (const [g, k] of [[1, 1], [2, 0.62], [3, 0.42]]) {
    const s = lo * k, nx = g + Number(long && w > h), ny = g + Number(long && h > w);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) box.push([nx > 1 ? ((w - s) * i) / (nx - 1) : (w - s) / 2, ny > 1 ? ((h - s) * j) / (ny - 1) : (h - s) / 2, s]);
  }
  const best = new Array<number>(PANTRY.length).fill(0), rows = mat.length / 768;
  for (let n = 0; n < box.length; n++) {
    const v = await see(img, ...box[n]); let len = 0; for (const x of v) len += x * x; len = Math.sqrt(len) || 1;
    const z = Array.from({ length: rows }, (_, r) => { let s = 0; for (let i = 0, o = r * 768; i < 768; i++) s += v[i] * mat[o + i]; return Math.exp((90 * s) / len); }), sum = z.reduce((a, b) => a + b, 0);
    for (let i = 0; i < best.length; i++) best[i] = Math.max(best[i], z[i] / sum);
    onStep((n + 1) / box.length); await new Promise((r) => setTimeout(r)); // экран не замирает
  }
  return best.map((score, i) => ({ name: PANTRY[i].name, score })).filter((x) => x.score > 0.25).sort((a, b) => b.score - a.score).slice(0, 14);
}
/** Выше — отмечаем сами, ниже — только предлагаем. На 160 проверочных снимках уверенные ответы верны примерно в семи случаях из десяти. */
export const SURE_SEEN = 0.6;
