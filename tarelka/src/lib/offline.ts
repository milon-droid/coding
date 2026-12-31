import type { CompiledModel } from '@litertjs/core';
import { FOOD101 } from '../data/food101';
import { OLD_MSG, oldWebView } from './old';
import type { Food } from './nutrition';

export interface Guess { food: Food; score: number }
const SIZE = 224;
let ready: Promise<{ model: CompiledModel; labels: string[]; Tensor: typeof import('@litertjs/core').Tensor }> | undefined;

function load() {
  return (ready ??= (async () => {
    const { loadLiteRt, loadAndCompile, Tensor } = await import('@litertjs/core');
    const url = (p: string) => new URL(p, document.baseURI).href;
    await loadLiteRt(url('litert/'));
    const labels: string[] = await (await fetch(url('model/labels.json'))).json();
    const bytes = new Uint8Array(await (await fetch(url('model/food101.tflite'))).arrayBuffer());
    return { model: await loadAndCompile(bytes, { accelerator: 'wasm' }), labels, Tensor };
  })().catch((e) => { ready = undefined; throw e; }));
}

/** Пять самых вероятных блюд. Фото не покидает телефон. */
export async function classify(dataUrl: string): Promise<Guess[]> {
  if (oldWebView) throw new Error(`Распознать фото без интернета не получилось. ${OLD_MSG}`);
  const { model, labels, Tensor } = await load();
  const img = new Image(); img.src = dataUrl; await img.decode();
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  const m = Math.min(img.width, img.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, SIZE, SIZE);
  const px = g.getImageData(0, 0, SIZE, SIZE).data, x = new Float32Array(SIZE * SIZE * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) { x[j++] = px[i]; x[j++] = px[i + 1]; x[j++] = px[i + 2]; }
  const input = new Tensor(x, [1, SIZE, SIZE, 3]);
  const out = await model.run(input);
  const p = Array.from((await out[0].data()) as Float32Array);
  input.delete(); out.forEach((t) => t.delete());
  return p.map((score, i) => ({ score, food: FOOD101[labels[i]] })).sort((a, b) => b.score - a.score).slice(0, 5);
}
