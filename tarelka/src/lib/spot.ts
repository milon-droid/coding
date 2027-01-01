import { bytes, Eyes, onPhone, rgb } from './eyes';
import type { InferenceSession } from 'onnxruntime-web';

// D-FINE-S (Apache 2.0), обучена на Objects365: где на снимке лежит еда и посуда. Весь счёт на телефоне.
/** Середина, ширина и высота в долях снимка, уверенность, вид предмета. */
export type Box = [x: number, y: number, w: number, h: number, p: number, kind: number];
const SIZE = 640;

let ready: Promise<{ ort: typeof import('onnxruntime-web'); net: InferenceSession }> | undefined;
const load = () => (ready ??= (async () => {
  const ort = (await import('onnxruntime-web/wasm')) as unknown as typeof import('onnxruntime-web'), url = (p: string) => new URL(p, document.baseURI).href;
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = url('ort/'); ort.env.logLevel = 'error';
  return { ort, net: await ort.InferenceSession.create(new Uint8Array(await (await fetch(url('model/spot.bin'))).arrayBuffer()), { executionProviders: ['wasm'], logSeverityLevel: 3 }) };
})().catch((e) => { ready = undefined; throw e; }));

/** Все предметы на снимке, самые уверенные сверху. */
export async function spot(img: HTMLImageElement): Promise<Box[]> {
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const g = cv.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, SIZE, SIZE);
  const own = await onPhone(async () => new Float32Array(bytes((await Eyes.spot({ px: rgb(cv) })).box).buffer));
  if (own) return Array.from({ length: own.length / 6 }, (_, i) => [...own.subarray(i * 6, i * 6 + 6)] as unknown as Box);
  const { ort, net } = await load(), d = g.getImageData(0, 0, SIZE, SIZE).data, n = SIZE * SIZE, x = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = d[i * 4 + c] / 255;
  const r = await net.run({ pixel_values: new ort.Tensor('float32', x, [1, 3, SIZE, SIZE]) }), a = r.logits.data as Float32Array, b = r.pred_boxes.data as Float32Array, k = r.logits.dims[2], out: Box[] = [];
  for (let i = 0; i < r.logits.dims[1]; i++) { let m = 0; for (let j = 1; j < k; j++) if (a[i * k + j] > a[i * k + m]) m = j; out.push([b[i * 4], b[i * 4 + 1], b[i * 4 + 2], b[i * 4 + 3], 1 / (1 + Math.exp(-a[i * k + m])), m]); }
  return out.sort((p, q) => q[4] - p[4]).slice(0, 100);
}

const set = (s: string) => new Set(s.split(' ').map(Number));
const GREEN = set('108 112 136 142 153 156 159 196 217 218 234 261 262 265 272 283 292 337 346 348 361 105');
const FOOD = new Set([...GREEN, ...set('63 83 98 104 113 118 129 144 151 172 175 180 182 183 186 188 199 201 222 224 228 231 235 237 238 247 251 260 266 267 275 279 280 281 286 289 290 297 299 304 305 310 312 314 318 330 334 338 340 341 350 351 353 354 359 360')]);
/** Посуда и упаковки: в них еда бывает, но это решает уже модель блюд. */
const HOLD = set('9 11 16 21 27 36 53 65 96 141'), WRAP = set('9 19 21 65 188 304 106 282');

const inter = (a: Box, b: Box) => Math.max(0, Math.min(a[0] + a[2] / 2, b[0] + b[2] / 2) - Math.max(a[0] - a[2] / 2, b[0] - b[2] / 2)) * Math.max(0, Math.min(a[1] + a[3] / 2, b[1] + b[3] / 2) - Math.max(a[1] - a[3] / 2, b[1] - b[3] / 2));
const area = (b: Box) => b[2] * b[3];
export const iou = (a: Box, b: Box) => inter(a, b) / (area(a) + area(b) - inter(a, b) + 1e-9);
/** Какая часть a лежит внутри b. */
export const inside = (a: Box, b: Box) => inter(a, b) / (area(a) + 1e-9);
const thin = (l: Box[], t: number) => l.reduce<Box[]>((k, q) => (k.every((z) => iou(q, z) < t) ? [...k, q] : k), []);

// Что искать, когда еда известна. Бананы без рамки «банан» не считаем вовсе: лучше промолчать, чем насчитать тени.
const ONLY: [RegExp, Set<number>][] = [[/^банан/, set('113')], [/^яйц/, set('186')], [/^яблок/, set('83')], [/^(апельсин|мандарин)/, set('105')], [/^груш/, set('199')], [/^лимон/, set('136')], [/^(помидор|томат)/, set('108')], [/^огур/, set('196')], [/^киви/, set('275')], [/^персик/, set('237')], [/^морков/, set('153')], [/^(сосиск|хот-дог)/, set('183 235')], [/^пицц/, set('144')]];
/** Лепка из теста: сеть называет её то хлебом, то яйцом, то цветком, поэтому название рамки не важно, важна форма. Миски с соусом не считаем. */
export const DOUGH = /^(манты|хинкал|гёдза|позы|вареник|ханум)/i;
const CUP = new Set([...HOLD, ...set('108 153 159 196')]); // и кусочки овощей вокруг
function lumps(all: Box[]): Box[] {
  const cups = all.filter((q) => HOLD.has(q[5]) && q[4] > 0.3);
  let b = all.filter((q) => !CUP.has(q[5]) && q[5] !== 1 && q[4] > 0.13 && area(q) < 0.45 && !cups.some((c) => iou(c, q) > 0.6)).sort((p, q) => q[4] - p[4]);
  b = b.filter((q) => b.filter((k) => k !== q && k[4] > 0.6 * q[4] && area(k) < 0.6 * area(q) && inside(k, q) > 0.75).length < 2);
  b = b.reduce<Box[]>((k, q) => (k.every((z) => iou(q, z) < 0.35 && inter(q, z) / Math.min(area(q), area(z)) < 0.6) ? [...k, q] : k), []);
  if (!b.length) return b;
  b = b.filter((q) => q[4] > 0.5 * b[0][4]); const top = b.slice(0, Math.max(3, b.length >> 1)).map(area).sort((p, q) => p - q), mid = top[top.length >> 1];
  return b.filter((q) => area(q) > 0.35 * mid && area(q) < 2.8 * mid);
}
/** Отдельные куски одной еды: манты, котлеты, ломтики. Зелень и помидорки рядом с ними не считаем. */
export function pieces(all: Box[], name = '', within?: Box): Box[] {
  if (DOUGH.test(name)) return lumps(within ? all.filter((q) => inside(q, within) > 0.6) : all);
  const s = name.toLowerCase(), only = ONLY.find(([re]) => re.test(s))?.[1], auto = !s || /баклажан|кабач|рулет|овощ/.test(s);
  let b = all.filter((q) => (only ?? FOOD).has(q[5]) && q[4] > 0.15 && (!within || inside(q, within) > 0.6)).sort((p, q) => q[4] - p[4]);
  if (!only) { const green = auto && b.reduce((k, q) => k + (GREEN.has(q[5]) ? q[4] : -q[4]), 0) > 0; b = b.filter((q) => GREEN.has(q[5]) === green); }
  b = b.filter((q) => b.filter((k) => k !== q && k[4] > 0.7 * q[4] && area(k) < 0.5 * area(q) && inside(k, q) > 0.75).length < 2); // рамка вокруг целой горки
  b = b.reduce<Box[]>((k, q) => (k.every((z) => iou(q, z) < 0.35 && inter(q, z) / Math.min(area(q), area(z)) < 0.6) ? [...k, q] : k), []);
  if (!b.length) return b;
  b = b.filter((q) => q[4] > 0.4 * b[0][4]); const mid = b.map(area).sort((p, q) => p - q)[b.length >> 1];
  return b.filter((q) => area(q) > 0.35 * mid && area(q) < 2.8 * mid);
}

/** Предмет лежит на ломте хлеба. */
export const onBread = (all: Box[], box: Box) => all.some((q) => (q[5] === 63 || q[5] === 266) && q[4] > 0.15 && iou(q, box) > 0.5);
/** Места, где может быть отдельная еда: тарелки, чашки, упаковки и сама еда, крупные сверху. */
export function places(all: Box[], limit = 16): (Box & { sure?: boolean })[] {
  const l = all.filter((q) => area(q) > 0.004 && ((FOOD.has(q[5]) && q[4] > 0.2) || (HOLD.has(q[5]) && q[4] > 0.2) || (WRAP.has(q[5]) && q[4] > 0.25)));
  return thin(l, 0.6).sort((p, q) => area(q) - area(p)).slice(0, limit);
}
export const isWrap = (b: Box) => WRAP.has(b[5]);

export interface Named { box: Box; name: string; score: number;
  /** Семья блюда: «макароны с мясом» и «макароны отварные» на одной тарелке — одно блюдо. */
  kin?: string }
/** Тарелка или то, что на ней: оставляем то, что узнали увереннее, и не повторяем одно и то же. */
export function settle<T extends Named>(l: T[]): T[] {
  const drop = new Set<T>();
  for (const a of [...l].sort((p, q) => area(q.box) - area(p.box))) {
    if (drop.has(a)) continue;
    const kids = l.filter((k) => k !== a && !drop.has(k) && inside(k.box, a.box) > 0.7 && area(k.box) < area(a.box)); if (!kids.length) continue;
    const best = Math.max(...kids.map((k) => k.score)), other = new Set(kids.filter((k) => k.score >= 0.35 && k.name !== a.name).map((k) => k.name));
    if (a.score < 0.5 && (other.size > 1 || best > a.score * 1.3)) drop.add(a); else kids.forEach((k) => drop.add(k));
  }
  // Ломтики одной еды рядом — одно место.
  const kin = (x: T) => x.kin ?? x.name;
  const out: T[] = [];
  for (const a of l.filter((x) => !drop.has(x)).sort((p, q) => q.score - p.score)) {
    const near = out.find((o) => kin(o) === kin(a) && Math.abs(o.box[0] - a.box[0]) < (o.box[2] + a.box[2]) * 0.6 && Math.abs(o.box[1] - a.box[1]) < (o.box[3] + a.box[3]) * 0.6);
    if (!near) { out.push(a); continue; }
    const [x0, x1] = [0, 1].map((s) => (s ? Math.max : Math.min)(near.box[0] + (s - 0.5) * near.box[2], a.box[0] + (s - 0.5) * a.box[2])), [y0, y1] = [0, 1].map((s) => (s ? Math.max : Math.min)(near.box[1] + (s - 0.5) * near.box[3], a.box[1] + (s - 0.5) * a.box[3]));
    near.box = [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, near.box[4], near.box[5]];
  }
  return out;
}
