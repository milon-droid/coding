import type { CompiledModel } from '@litertjs/core';
import { DISHES } from '../data/dishes';
import { findPack, type Hit } from './packs';
import { OLD_MSG, oldWebView } from './old';
import { merge, NOT_FOOD, pack, probs, remembered, type Guess, type Meta } from './rank';
import { state } from './store';

export type { Guess };
const SIZE = 224;
let ready: Promise<{ model: CompiledModel; meta: Meta; mat: Float32Array; Tensor: typeof import('@litertjs/core').Tensor }> | undefined;

function load() {
  return (ready ??= (async () => {
    const { loadLiteRt, loadAndCompile, Tensor } = await import('@litertjs/core');
    const url = (p: string) => new URL(p, document.baseURI).href;
    await loadLiteRt(url('litert/'));
    const meta: Meta = await (await fetch(url('model/dishes.json'))).json();
    const mat = new Float32Array(await (await fetch(url('model/dishes.bin'))).arrayBuffer());
    const bytes = new Uint8Array(await (await fetch(url('model/eye.tflite'))).arrayBuffer());
    return { model: await loadAndCompile(bytes, { accelerator: 'wasm' }), meta, mat, Tensor };
  })().catch((e) => { ready = undefined; throw e; }));
}

export interface Look { guesses: Guess[]; vec: string; pack: boolean; hits: Hit[]; text: string; empty: boolean }
/** Блюдо или товар на фото. Фото не покидает телефон. */
export async function classify(dataUrl: string): Promise<Look> {
  if (oldWebView) throw new Error(`Распознать фото без интернета не получилось. ${OLD_MSG}`);
  const { model, meta, mat, Tensor } = await load();
  const img = new Image(); img.src = dataUrl; await img.decode();
  // Уменьшаем в два шага: так мелкие детали не рябят, как и при обучении.
  const m = Math.min(img.width, img.height), mid = Math.min(m, SIZE * 2);
  const step = (src: CanvasImageSource, x: number, y: number, s: number, to: number) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = to;
    const g = cv.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, s, s, 0, 0, to, to); return cv;
  };
  const small = step(step(img, (img.width - m) / 2, (img.height - m) / 2, m, mid), 0, 0, mid, SIZE);
  const px = small.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data, x = new Float32Array(SIZE * SIZE * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) { x[j++] = px[i]; x[j++] = px[i + 1]; x[j++] = px[i + 2]; }
  const input = new Tensor(x, [1, SIZE, SIZE, 3]);
  const out = await model.run(input), v = (await out[0].data()) as Float32Array;
  const vec = Float32Array.from(v); input.delete(); out.forEach((t) => t.delete());
  const p = probs(vec, meta, mat, DISHES), mine = remembered(vec, state.entries), found = await findPack(vec, img, state.entries).catch(() => ({ pack: 0, hits: [], text: '' }));
  return { guesses: merge(p, DISHES, mine), vec: pack(vec), pack: found.pack > 0.5, hits: found.hits, text: found.text, empty: found.pack <= 0.5 && !mine.length && p[meta.names.indexOf(NOT_FOOD)] > 0.6 };
}
