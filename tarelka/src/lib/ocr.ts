import { bytes, Eyes, onPhone, rgb } from './eyes';
import type { InferenceSession } from 'onnxruntime-web';

// PP-OCRv5 mobile (PaddleOCR, Apache 2.0): поиск строк и чтение кириллицы и латиницы прямо на телефоне.
export interface Line { text: string; score: number; size: number;
  /** Середина, ширина и высота строки в долях снимка. */
  at?: [number, number, number, number] }
interface Box { cx: number; cy: number; w: number; h: number; a: number }
type P = [number, number];

let ready: Promise<{ ort: typeof import('onnxruntime-web'); det: InferenceSession; rec: InferenceSession }> | undefined;
export function load() {
  return (ready ??= (async () => {
    const ort = (await import('onnxruntime-web/wasm')) as unknown as typeof import('onnxruntime-web'), url = (p: string) => new URL(p, document.baseURI).href;
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = url('ort/'); ort.env.logLevel = 'error';
    const open = async (p: string) => ort.InferenceSession.create(new Uint8Array(await (await fetch(url(p))).arrayBuffer()), { executionProviders: ['wasm'], logSeverityLevel: 3 });
    return { ort, det: await open('ocr/det.onnx'), rec: await open('ocr/rec.onnx') };
  })().catch((e) => { ready = undefined; throw e; }));
}

let abc: Promise<string[]> | undefined;
const letters = () => (abc ??= fetch(new URL('ocr/chars.txt', document.baseURI).href).then((r) => r.text()).then((t) => ['', ...t.split('\n'), ' ']).catch((e) => { abc = undefined; throw e; }));

/** Карта строк и чтение одной строки: сначала родной движок, иначе на странице. */
async function find(cv: HTMLCanvasElement): Promise<Float32Array> {
  const own = await onPhone(async () => Float32Array.from(bytes((await Eyes.find({ px: rgb(cv), w: cv.width, h: cv.height })).map), (x) => x / 255)); if (own) return own;
  const { ort, det } = await load();
  return (await det.run({ [det.inputNames[0]]: new ort.Tensor('float32', planes(cv, [0.485, 0.456, 0.406], [0.229, 0.224, 0.225]), [1, 3, cv.height, cv.width]) }))[det.outputNames[0]].data as Float32Array;
}
async function spell(c: HTMLCanvasElement): Promise<{ id: number[]; p: number[] }> {
  const own = await onPhone(() => Eyes.read({ px: rgb(c), w: c.width })); if (own) return own;
  const { ort, rec } = await load(), r = (await rec.run({ [rec.inputNames[0]]: new ort.Tensor('float32', planes(c, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]), [1, 3, 48, c.width]) }))[rec.outputNames[0]], d = r.data as Float32Array, n = r.dims[2], id: number[] = [], p: number[] = [];
  for (let t = 0; t < r.dims[1]; t++) { let m = 0; for (let i = 1; i < n; i++) if (d[t * n + i] > d[t * n + m]) m = i; id.push(m); p.push(d[t * n + m]); }
  return { id, p };
}

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** Пиксели в порядке BGR, каналами, как при обучении. */
function planes(cv: HTMLCanvasElement, mean: number[], std: number[]) {
  const { width: w, height: h } = cv, d = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data, n = w * h, x = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (d[i * 4 + 2 - c] / 255 - mean[c]) / std[c];
  return x;
}

/** Самый узкий повёрнутый прямоугольник вокруг точек. */
export function minRect(pts: P[]): Box {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (ps: P[]) => { const o: P[] = []; for (const p of ps) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  const hull = [...half(pts), ...half([...pts].reverse())];
  let best: Box | undefined, area = Infinity;
  for (let i = 0; i < hull.length; i++) {
    const [p, q] = [hull[i], hull[(i + 1) % hull.length]], a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(a), s = Math.sin(a);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, y] of hull) { const u = x * c + y * s, v = y * c - x * s; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const w = u1 - u0 + 1, h = v1 - v0 + 1;
    if (w * h < area) { area = w * h; const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { cx: u * c - v * s, cy: u * s + v * c, w, h, a }; }
  }
  const b = best ?? { cx: pts[0][0], cy: pts[0][1], w: 1, h: 1, a: 0 };
  // Угол приводим к −45…45°, чтобы ширина шла вдоль горизонтали.
  while (b.a > Math.PI / 4) { b.a -= Math.PI / 2; [b.w, b.h] = [b.h, b.w]; }
  while (b.a <= -Math.PI / 4) { b.a += Math.PI / 2; [b.w, b.h] = [b.h, b.w]; }
  return b;
}

export function boxes(map: Float32Array, w: number, h: number): Box[] {
  const seen = new Uint8Array(w * h), out: Box[] = [], stack: number[] = [];
  for (let s = 0; s < map.length; s++) {
    if (seen[s] || map[s] <= 0.3) continue;
    let sum = 0, n = 0; const edge: P[] = [];
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i / w) | 0; sum += map[i]; n++;
      let inner = 0;
      for (const [j, ok] of [[i - 1, x > 0], [i + 1, x < w - 1], [i - w, y > 0], [i + w, y < h - 1]] as [number, boolean][]) if (ok && map[j] > 0.3) { inner++; if (!seen[j]) { seen[j] = 1; stack.push(j); } }
      if (inner < 4) edge.push([x, y]);
    }
    if (n < 12 || sum / n < 0.55) continue;
    const b = minRect(edge), d = (b.w * b.h * 1.6) / (2 * (b.w + b.h)); // сеть обводит строку с запасом внутрь, возвращаем поля
    if (Math.min(b.w, b.h) < 3) continue;
    out.push({ ...b, w: b.w + 2 * d, h: b.h + 2 * d });
  }
  return out.sort((a, b) => b.w * b.h - a.w * a.h);
}

export async function readText(src: HTMLImageElement | HTMLCanvasElement, limit = 18, least = 0): Promise<Line[]> {
  const chars = await letters();
  const W = src instanceof HTMLImageElement ? src.naturalWidth : src.width, H = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  const k = 736 / Math.max(W, H), w = Math.max(32, Math.round((W * k) / 32) * 32), h = Math.max(32, Math.round((H * k) / 32) * 32), cv = canvas(w, h);
  const g = cv.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
  const found = boxes(await find(cv), w, h).filter((b) => Math.min(b.w, b.h) / Math.max(w, h) >= least).slice(0, limit), lines: Line[] = [], sx = W / w, sy = H / h;
  const read = async (b: Box, turn: number) => {
    const [bw, bh] = turn % 180 ? [b.h, b.w] : [b.w, b.h], tw = Math.min(960, Math.max(48, Math.round((bw / bh) * 48))), c = canvas(tw, 48), q = c.getContext('2d', { willReadFrequently: true })!;
    q.imageSmoothingQuality = 'high'; q.translate(tw / 2, 24); q.scale(tw / bw, 48 / bh); q.rotate(-b.a - (turn * Math.PI) / 180); q.translate(-b.cx, -b.cy); q.scale(1 / sx, 1 / sy); q.drawImage(src, 0, 0);
    const { id, p } = await spell(c);
    let text = '', score = 0, cnt = 0, prev = 0;
    id.forEach((m, t) => { if (m && m !== prev) { text += chars[m]; score += p[t]; cnt++; } prev = m; });
    return { text: text.trim(), score: cnt ? score / cnt : 0, size: Math.min(bw, bh) / Math.max(w, h) };
  };
  for (const b of found) {
    const turns = b.h > b.w * 1.4 ? [90, 270] : [0]; let best: Line | undefined;
    for (const t of turns) { const l = await read(b, t); if (!best || l.score > best.score) best = l; }
    if (best!.score < 0.7 && turns.length === 1) { const l = await read(b, 180); if (l.score > best!.score + 0.1) best = l; }
    if (best!.score > 0.5 && best!.text.length > 1) { const c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a)); lines.push({ ...best!, at: [b.cx / w, b.cy / h, (b.w * c + b.h * s) / w, (b.w * s + b.h * c) / h] }); }
  }
  return lines;
}
