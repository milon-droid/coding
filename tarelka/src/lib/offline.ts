import type { CompiledModel } from '@litertjs/core';
import { bytes, Eyes, native, onPhone, rgb } from './eyes';
import { front } from './label';
import { DOUGH, inside, isWrap, onBread, pieces, places, settle, spot, type Box } from './spot';
import { DISHES } from '../data/dishes';
import { PANTRY } from '../data/pantry';
import { loadGoods } from './goods';
import { findPack, isPack, loadPacks, SURE, type Hit } from './packs';
import { isSandwich, mixOf } from './mix';
import { OLD_MSG, oldWebView } from './old';
import { edible, merge, NOT_FOOD, pack, probs, remembered, type Guess, type Meta } from './rank';
import { state } from './store';

export type { Guess };
const SIZE = 224;
const url = (p: string) => new URL(p, document.baseURI).href;
let table: Promise<{ meta: Meta; mat: Float32Array }> | undefined, foodNet: Promise<Float32Array> | undefined, ready: Promise<{ model: CompiledModel; Tensor: typeof import('@litertjs/core').Tensor }> | undefined;
/** Список блюд нужен всегда, а движок страницы — только если родного нет. */
const names = () => (table ??= (async () => ({ meta: (await (await fetch(url('model/dishes.json'))).json()) as Meta, mat: new Float32Array(await (await fetch(url('model/dishes.bin'))).arrayBuffer()) }))().catch((e) => { table = undefined; throw e; }));
/** Отличает еду от всего остального: руки, ткани, розетки, утюга. */
const taste = () => (foodNet ??= (async () => new Float32Array(await (await fetch(url('model/food.bin'))).arrayBuffer()))().catch((e) => { foodNet = undefined; throw e; }));
/** Старый WebView не умеет считать на странице, но с родным движком и он справляется. */
const stuck = () => oldWebView && !native();

function load() {
  return (ready ??= (async () => {
    const { loadLiteRt, loadAndCompile, Tensor } = await import('@litertjs/core');
    await loadLiteRt(url('litert/'));
    const file = new Uint8Array(await (await fetch(url('model/eye.bin'))).arrayBuffer());
    return { model: await loadAndCompile(file, { accelerator: 'wasm' }), Tensor };
  })().catch((e) => { ready = undefined; throw e; }));
}

/** Готовим всё заранее и по очереди: к первому снимку модели уже в памяти. */
export async function warm() {
  if (stuck()) return;
  try { await names(); await taste(); if (!(await onPhone(() => Eyes.warm().then(() => true)))) await load(); await loadPacks(); await loadGoods(); if (!native()) await (await import('./ocr')).load(); } catch { /* загрузится при снимке, там и покажем ошибку */ }
}

/** Отпечаток квадратного куска снимка. */
async function see(img: CanvasImageSource, x0: number, y0: number, m: number, cells?: (c: Float32Array) => void): Promise<Float32Array> {
  // Уменьшаем в два шага: так мелкие детали не рябят, как и при обучении.
  const mid = Math.max(SIZE, Math.min(Math.round(m), SIZE * 2));
  const step = (src: CanvasImageSource, x: number, y: number, s: number, to: number) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = to;
    const g = cv.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, s, s, 0, 0, to, to); return cv;
  };
  const small = step(step(img, x0, y0, m, mid), 0, 0, mid, SIZE);
  const own = await onPhone(async () => { const r = await Eyes.look({ px: rgb(small), cells: !!cells }); if (r.cells) cells?.(new Float32Array(bytes(r.cells).buffer)); return new Float32Array(bytes(r.vec).buffer); }); if (own) return own;
  if (oldWebView) throw new Error(`Распознать фото без интернета не получилось. ${OLD_MSG}`);
  const { model, Tensor } = await load(), px = small.getContext('2d')!.getImageData(0, 0, SIZE, SIZE).data, x = new Float32Array(SIZE * SIZE * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) { x[j++] = px[i]; x[j++] = px[i + 1]; x[j++] = px[i + 2]; }
  const input = new Tensor(x, [1, SIZE, SIZE, 3]);
  const out = await model.run(input), v = (await out[0].data()) as Float32Array;
  const vec = Float32Array.from(v); if (cells) cells(Float32Array.from((await out[1].data()) as Float32Array)); input.delete(); out.forEach((t) => t.delete());
  return vec;
}

let partsNet: Promise<Float32Array> | undefined;
/** Какую долю блюда занимает мясо по сравнению с гарниром. Считаем по 196 клеткам снимка. */
async function meat(cells: Float32Array): Promise<number | undefined> {
  const w = await (partsNet ??= fetch(url('model/parts.bin')).then(async (r) => new Float32Array(await r.arrayBuffer())).catch((e) => { partsNet = undefined; throw e; })), K = 7, D = 768, sum = new Array<number>(K).fill(0);
  for (let c = 0; c < cells.length / D; c++) {
    const z = Array.from({ length: K }, (_, k) => { let s = w[K * D + k]; for (let i = 0; i < D; i++) s += cells[c * D + i] * w[k * D + i]; return s; }), m = Math.max(...z), e = z.map((x) => Math.exp(x - m)), t = e.reduce((a, b) => a + b, 0);
    for (let k = 0; k < K; k++) sum[k] += e[k] / t;
  }
  const both = sum[1] + sum[2]; return both > 12 ? sum[1] / both : undefined; // иначе мяса с гарниром почти не видно
}

/** Одна еда на снимке. */
export interface Spot { box: Box; guesses: Guess[]; goods?: Hit[]; vec: string; text: string; dots: [number, number][]; meat?: number;
  /** Еда видна, но не узнана: имя не показываем, пусть выберет человек. */
  unsure?: boolean }
export interface Look { guesses: Guess[]; vec: string; pack: boolean; hits: Hit[]; text: string; empty: boolean; dots?: [number, number][]; meat?: number; spots?: Spot[] }
/** Ниже этой уверенности названия на столах почти всегда мимо (проверено на размеченных столах из CAFSD), поэтому вместо имени ставим «?». */
const NAME = 0.42;
/** Уверенность в самом блюде: «бутерброд с сыром» и «бутерброд с маслом» — это всё равно бутерброд. Салаты и супы слишком разные, их не складываем. */
const LOOSE = /^(салат|суп|сок|свежие|рис|каша|мясо|рыба|сыр|соус)$/;
const kinOf = (n: string) => (isSandwich(n) || /^(сэндвич|брускетта|тост|гренк)/i.test(n) ? 'хлеб' : n.split(' ')[0].toLowerCase());
/** Одна ли это еда. Бутерброды с разным считаем разными. */
const same = (n: string) => { const k = kinOf(n); return k === 'хлеб' || LOOSE.test(k) ? n : k; };
export function trust(l: Guess[]): number {
  if (l[0].mine) return 1; const a = kinOf(l[0].food.name);
  return LOOSE.test(a) ? l[0].score : Math.min(1, l.reduce((s, g) => s + (kinOf(g.food.name) === a ? g.score : 0), 0));
}
const centers = (l: Box[]) => l.map((b): [number, number] => [b[0], b[1]]).sort((a, b) => Math.round(a[1] * 5) - Math.round(b[1] * 5) || a[0] - b[0]);

/** Тыкву внутри мантов не видно, так что голоса за них складываем. Ханум лежит одним рулетом: если кусков несколько, верим в него меньше. */
export function dough(p: number[], names: string[], count: number): number[] {
  const at = (n: string) => names.indexOf(n), m = at('Манты'), t = at('Манты с тыквой'), h = at('Ханум'), q = [...p]; if (m < 0 || t < 0 || h < 0) return q;
  q[m] = p[m] + p[t]; q[t] = Math.min(p[t], q[m] * 0.4); if (count > 1) q[h] *= 0.45;
  const sum = q.reduce((a, b) => a + b, 0) || 1; return q.map((x) => x / sum);
}
const cutOff = (b: Box) => b[0] - b[2] / 2 < 0.01 || b[0] + b[2] / 2 > 0.99 || b[1] - b[3] / 2 < 0.01 || b[1] + b[3] / 2 > 0.99;
/** Кусок снимка вокруг еды, с небольшим запасом. */
function cut(img: HTMLImageElement, b: Box): [number, number, number] {
  const w = img.width, h = img.height, big = Math.max(b[2] * w, b[3] * h), s = Math.min(Math.max(big, Math.min(big * 1.12, Math.min(w, h))), Math.max(w, h)), at = (c: number, full: number) => (s >= full ? (full - s) / 2 : Math.min(full - s, Math.max(0, c * full - s / 2)));
  return [at(b[0], w), at(b[1], h), s];
}
const crop = async (img: HTMLImageElement, [x, y, s]: [number, number, number]) => {
  const cv = document.createElement('canvas'), n = Math.max(1, Math.round(s)); cv.width = cv.height = n; cv.getContext('2d')!.drawImage(img, x, y, s, s, 0, 0, n, n);
  const o = new Image(); o.src = cv.toDataURL('image/jpeg', 0.9); await o.decode(); return o;
};

/** Блюда или товары на фото. Если еды несколько, называем каждую и помним, где она лежит. Фото не покидает телефон. */
/** Колбаса или сыр лежат на ломте хлеба — значит, это бутерброд, хотя хлеба почти не видно. */
const PUT: [RegExp, string][] = [[/^(колбас|карта, шужук|казы)/i, 'Бутерброд с колбасой'], [/^ветчин/i, 'Бутерброд с ветчиной'], [/^(сыр|брынза)(?! творож)/i, 'Бутерброд с сыром'], [/^(сыр творож|творожный сыр)/i, 'Бутерброд с творожным сыром'], [/^икра красн/i, 'Бутерброд с икрой']];
function bread(list: Guess[]): Guess[] {
  const g = list[0], name = !g.mine && PUT.find(([re]) => re.test(g.food.name))?.[1], food = name && DISHES.find((d) => d.name === name);
  return food ? [{ ...g, food }, ...list.filter((x) => x.food.name !== name)].slice(0, list.length) : list;
}
export async function classify(dataUrl: string, onStep: (part: number) => void = () => {}): Promise<Look> {
  if (stuck()) throw new Error(`Распознать фото без интернета не получилось. ${OLD_MSG}`);
  const { meta, mat } = await names(), net = await taste(), none = meta.names.indexOf(NOT_FOOD);
  const img = new Image(); img.src = dataUrl; await img.decode();
  const m = Math.min(img.width, img.height); let cells: Float32Array | undefined;
  const vec = await see(img, (img.width - m) / 2, (img.height - m) / 2, m, (c) => { cells = c; });
  const all = await spot(img).catch((e) => { console.warn('предметы:', e); return [] as Box[]; }), lump = pieces(all, 'Манты').length, guess = (v: Float32Array) => dough(probs(v, meta, mat, DISHES), meta.names, lump);
  const p = guess(vec), mine = remembered(vec, state.entries), index = await loadPacks().catch(() => null), whole = merge(p, DISHES, mine), wrap = index ? isPack(vec, index) : 0;
  // Крупная надпись важнее всего остального: на пачке написано, что внутри. Без надписей это один быстрый проход.
  const lines = await import('./ocr').then((o) => o.readText(img, 18, wrap > 0.5 ? 0 : 0.02)).catch((e) => { console.warn('надписи:', e); return []; }), word = front(lines), big = !!word && word.line.size >= 0.028;
  const label = wrap > 0.5 || big ? await findPack(vec, img, state.entries, lines).catch(() => null) : null, main = !!label && (label.hits[0]?.score ?? 0) >= SURE;
  const spots: (Spot & { name: string; score: number; kin?: string })[] = [], dim: typeof spots = [];
  // Одна пачка крупным планом: делить нечего.
  const list = wrap > 0.9 && places(all).filter((b) => !isWrap(b)).length < 2 ? [] : places(all); let packs = 0; const food = edible(vec, net);
  for (const [n, box] of list.entries()) {
    const at = cut(img, box); let c: Float32Array | undefined;
    const v = await see(img, ...at, (x) => { c = x; }), q = guess(v), own = remembered(v, state.entries), seen = merge(q, DISHES, own), guesses = onBread(all, box) ? bread(seen) : seen, g = guesses[0], know = trust(guesses), packed = index ? isPack(v, index) : 0;
    onStep((n + 1) / (list.length + 1)); await new Promise((r) => setTimeout(r));
    const base = { box, guesses, vec: pack(v), text: '', dots: centers(pieces(all, g.food.name, box)) };
    if (!food && !own.length && !edible(v, net, 1.5)) continue; // кадр не про еду: мелочь в углу должна быть едой наверняка
    if (packed > 0.6 && packs < 4) {
      packs++; const found = await findPack(v, await crop(img, at), state.entries).catch(() => null);
      if (found && (found.hits[0]?.score ?? 0) >= SURE) { spots.push({ ...base, goods: found.hits, text: found.text, dots: [], name: found.hits[0].good.name, score: 0.95 }); continue; }
    }
    if ((q[none] > 0.3 || !edible(v, net)) && !own.length) continue;
    // Пустые чашки, упаковки и кусочки у края снимка без названия не показываем.
    if (!g.mine && know < (isWrap(box) ? 0.5 : cutOff(box) && box[2] * box[3] < 0.05 ? 0.6 : NAME)) { if (!isWrap(box) && box[2] * box[3] > 0.02 && !cutOff(box) && edible(v, net, 0.5)) dim.push({ ...base, name: '', score: g.score, unsure: true }); continue; }
    spots.push({ ...base, name: g.food.name, kin: same(g.food.name), score: g.mine ? 0.9 : know, ...(c && mixOf(g.food.name) ? { meat: await meat(c) } : {}) });
  }
  let found = settle(spots).slice(0, 9); const size = (b: Box) => b[2] * b[3];
  for (const d of dim.sort((a, b) => size(b.box) - size(a.box))) if (found.length < 9 && found.filter((f) => f.unsure).length < 4 && found.every((f) => f.guesses[0].food.name !== d.guesses[0].food.name && inside(d.box, f.box) < 0.4 && inside(f.box, d.box) < 0.4)) found.push(d);
  // Пачка с прочитанным названием впереди. Мелочь на фоне и предметы, обрезанные краем снимка, — это не еда человека.
  if (main) {
    const t = word?.line.at, edge = (b: Box) => b[0] - b[2] / 2 < 0.01 || b[0] + b[2] / 2 > 0.99, on = (b: Box) => !!t && inside([...t, 1, 0], b) > 0.6;
    const rest = found.filter((s) => size(s.box) > 0.06 && !edge(s.box) && !on(s.box));
    if (!rest.length) return { guesses: whole, vec: pack(vec), pack: true, hits: label!.hits, text: label!.text, empty: false };
    if (t && !found.some((s) => s.goods && on(s.box))) found = [...rest, { box: [...t, 1, 0], guesses: whole, vec: pack(vec), text: label!.text, dots: [], goods: label!.hits, name: label!.hits[0].good.name, score: 0.95 }];
  }
  // Манты рядом с мантами сеть называет то хинкали, то ханумом. Это одно блюдо.
  if (found.length > 1 && DOUGH.test(whole[0].food.name) && found.every((s) => s.unsure || DOUGH.test(s.name))) found = [];
  const named = found.filter((s) => !s.unsure), main1 = whole[0], sureWhole = trust(whole), own1 = same(main1.food.name);
  // Кусочки ничего не сказали, а снимок целиком похож на одно блюдо. Или все кусочки — оно же.
  if (!main && named.every((s) => !s.goods && s.kin === own1) && (named.length ? !found.some((s) => s.unsure) : sureWhole >= 0.25)) found = [];
  // Тарелка одинаковых бутербродов: что на каждом, не разобрать, значит, это одно блюдо.
  const loaf = (x: Guess) => kinOf(x.food.name) === 'хлеб'; if (!main && named.length > 1 && loaf(main1) && named.every((s) => !s.goods && loaf(s.guesses[0]) && s.guesses[0].score < 0.35)) found = [];
  // Назвали только огурцы с краю, а главное блюдо пропустили: добавляем и его.
  if (named.length && !main && sureWhole >= NAME && !DOUGH.test(main1.food.name) && !isSandwich(main1.food.name) && named.every((s) => s.kin !== own1 && size(s.box) < 0.15) && named.reduce((a, s) => a + size(s.box), 0) < 0.3)
    found = [...found, { box: [0.5, 0.5, 0.94, 0.94, 1, 0], guesses: whole, vec: pack(vec), text: '', dots: centers(pieces(all, main1.food.name)), name: main1.food.name, kin: own1, score: sureWhole }];
  // Одно блюдо на весь снимок узнали лучше, чем его части, — значит, еда одна.
  if (found.length > 1 && !(whole[0].score > 0.55 && found.every((s) => s.unsure || s.score < whole[0].score) && Math.max(...found.map((s) => size(s.box))) > 0.45))
    return { guesses: whole, vec: pack(vec), pack: false, hits: [], text: '', empty: false, spots: found.sort((a, b) => +!!a.unsure - +!!b.unsure || b.score - a.score) };
  const one = found.length === 1 && !found[0].unsure && size(found[0].box) < 0.4 && found[0].score > whole[0].score && !mine.length ? found[0] : undefined;
  if (one) return { guesses: one.guesses, vec: one.vec, pack: !!one.goods, hits: one.goods ?? [], text: one.text, empty: false, dots: one.dots, meat: one.meat };
  // Ни целиком, ни по частям на еду не похоже. Упаковку с узнанной надписью оставляем.
  // Человек крупным планом, а тарелок и продуктов рядом нет: спрашиваем строже, кожа цветом похожа на выпечку.
  const person = all.some((b) => b[5] === 1 && b[4] > 0.4 && b[2] * b[3] > 0.3) && !places(all).length;
  const odd = !found.length && !mine.length && (!food || (person && !edible(vec, net, 1.5)));
  const known = wrap > 0.5 && !!label && (!odd || main);
  return { guesses: whole, vec: pack(vec), pack: known, hits: label?.hits ?? [], text: label?.text ?? '', empty: !known && !mine.length && (odd || p[none] > 0.6 || (whole[0].score < 0.12 && !found.length)), dots: centers(pieces(all, whole[0].food.name)), ...(cells && mixOf(whole[0].food.name) ? { meat: await meat(cells) } : {}) };
}

let shelf: Promise<Float32Array> | undefined;
export interface Seen { name: string; score: number }
/** Какие продукты лежат на столе: смотрим снимок целиком и по частям, ведь каждый продукт занимает лишь угол кадра. */
export async function products(dataUrl: string, onStep: (part: number) => void = () => {}): Promise<Seen[]> {
  if (stuck()) throw new Error(`Узнать продукты по фото не получилось. ${OLD_MSG} Пока отметьте их вручную.`);
  const mat = await (shelf ??= fetch(new URL('model/pantry.bin', document.baseURI)).then(async (r) => new Float32Array(await r.arrayBuffer())));
  const net = await taste(); let any = false;
  const img = new Image(); img.src = dataUrl; await img.decode();
  const w = img.width, h = img.height, lo = Math.min(w, h), long = Math.max(w, h) > lo * 1.2, box: [number, number, number][] = [];
  for (const [g, k] of [[1, 1], [2, 0.62], [3, 0.42]]) {
    const s = lo * k, nx = g + Number(long && w > h), ny = g + Number(long && h > w);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) box.push([nx > 1 ? ((w - s) * i) / (nx - 1) : (w - s) / 2, ny > 1 ? ((h - s) * j) / (ny - 1) : (h - s) / 2, s]);
  }
  const best = new Array<number>(PANTRY.length).fill(0), rows = mat.length / 768;
  for (let n = 0; n < box.length; n++) {
    const v = await see(img, ...box[n]); any ||= edible(v, net); let len = 0; for (const x of v) len += x * x; len = Math.sqrt(len) || 1;
    const z = Array.from({ length: rows }, (_, r) => { let s = 0; for (let i = 0, o = r * 768; i < 768; i++) s += v[i] * mat[o + i]; return Math.exp((90 * s) / len); }), sum = z.reduce((a, b) => a + b, 0);
    for (let i = 0; i < best.length; i++) best[i] = Math.max(best[i], z[i] / sum);
    onStep((n + 1) / box.length); await new Promise((r) => setTimeout(r)); // экран не замирает
  }
  if (!any) return [];
  return best.map((score, i) => ({ name: PANTRY[i].name, score })).filter((x) => x.score > 0.25).sort((a, b) => b.score - a.score).slice(0, 14);
}
/** Выше — отмечаем сами, ниже — только предлагаем. На 160 проверочных снимках уверенные ответы верны примерно в семи случаях из десяти. */
export const SURE_SEEN = 0.6;
