import type { Item } from './nutrition';
import type { Provider, Settings } from './store';
import type { Box } from './spot';
import { ASKS, GEMINI, geminiBody, geminiText, geminiUrl, type Kind } from './ask';
import { request, HttpError } from './http';
import { shared } from './shared';

export interface Photo { base64: string; dataUrl: string } // JPEG
export interface Result { title: string; items: Item[]; comment: string;
  /** Где лежит каждая еда; many — это стол с разными блюдами, а не одна тарелка. */
  spots?: { box: Box; dots: [number, number][]; guesses: []; item: Item }[]; many?: boolean }
export interface Ask { photos: Photo[]; mode: 'meal' | 'label' | 'text'; note?: string }

export const PROVIDERS: Record<Exclude<Provider, 'offline' | 'shared'>, { name: string; model: string; hint: string; url: string }> = {
  claude: { name: 'Claude', model: 'claude-opus-5-6', hint: 'Платный. Самый внимательный к составу блюда', url: 'https://platform.claude.com' },
  gemini: { name: 'Gemini', model: GEMINI, hint: 'Нужен только аккаунт Google', url: 'https://aistudio.google.com/apikey' },
  openai: { name: 'OpenAI', model: 'gpt-6.1-terra', hint: 'Платный. Подойдёт и любой совместимый сервер', url: 'https://platform.openai.com/api-keys' },
  logmeal: { name: 'LogMeal', model: '', hint: 'Платный сервис только для фото еды', url: 'https://logmeal.com/pricing' },
};

export class AiError extends Error {}

function prompt(a: Ask): string {
  const base = a.mode === 'label'
    ? 'На фото упаковка или таблица пищевой ценности. Перепиши значения на 100 г с этикетки как одну позицию. Если указаны только на порцию — пересчитай. grams — вес всей упаковки, а если его не видно, то одной порции. Не выдумывай нечитаемые цифры: если энергетической ценности не видно, верни is_food=false.'
    : a.mode === 'text' ? 'Оцени приём пищи по описанию.' : 'Оцени приём пищи на фото.';
  return a.note?.trim() ? `${base}\nПользователь пишет о еде: «${a.note.trim().slice(0, 1000)}»` : base;
}

const clamp = (x: unknown, lo: number, hi: number) => {
  const n = typeof x === 'number' ? x : NaN;
  if (!Number.isFinite(n)) throw new AiError('Сервис вернул непонятные цифры. Попробуйте ещё раз');
  return Math.min(hi, Math.max(lo, n));
};

/** Ответ модели — чужие данные: проверяем и загоняем в физически возможные границы. */
export function readMeal(raw: unknown): Result {
  const d = raw as any;
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) throw new AiError('Сервис вернул непонятный ответ. Попробуйте ещё раз');
  if (d.is_food === false || !d.items.length) throw new AiError('Не вижу здесь еды. Попробуйте снять ближе и при хорошем свете');
  const items = d.items.slice(0, 30).map((i: any): Item => {
    const grams = Math.round(clamp(i.grams, 1, 5000));
    return {
      name: String(i.name ?? '').trim().slice(0, 80) || 'Продукт', grams, ...(((k) => (k > 1 && k <= 40 && grams / k >= 5 ? { seen: k, pc: Math.round((grams / k) * 10) / 10 } : {}))(Math.round(clamp(i.pieces ?? 0, 0, 100)))),
      min: Math.round(Math.min(grams, clamp(i.grams_min, 1, 5000))), max: Math.round(Math.max(grams, clamp(i.grams_max, 1, 5000))),
      per100: { kcal: clamp(i.kcal_100g, 0, 900), p: clamp(i.protein_100g, 0, 100), f: clamp(i.fat_100g, 0, 100), c: clamp(i.carbs_100g, 0, 100) },
    };
  });
  const boxes = d.items.slice(0, 30).map((i: any): Box | null => { const b = Array.isArray(i.box) ? i.box.map(Number) : []; if (b.length !== 4 || !b.every((x: number) => x >= 0 && x <= 1000) || b[2] - b[0] < 10 || b[3] - b[1] < 10) return null; const [y0, x0, y1, x1] = b.map((x: number) => x / 1000); return [(x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, 1, 0]; });
  const spots = items.length > 1 && items.length <= 12 && boxes.every(Boolean) ? items.map((item: Item, n: number) => ({ box: boxes[n]!, dots: [], guesses: [] as [], item: { ...item, at: n } })) : undefined;
  if (spots) items.forEach((x: Item, n: number) => { x.at = n; });
  return { many: d.many === true, spots, title: String(d.title ?? '').trim().slice(0, 80) || items[0].name, items, comment: String(d.comment ?? '').slice(0, 300) };
}

export function parseJson(text: unknown): unknown {
  const t = String(text ?? '').replace(/^\s*```(?:json)?/, '').replace(/```\s*$/, '');
  try { return JSON.parse(t); } catch { throw new AiError('Ответ сервиса оборвался. Попробуйте ещё раз'); }
}

function explain(status: number): AiError {
  if (status === 401 || status === 403) return new AiError('Ключ не подошёл. Проверьте его в настройках');
  if (status === 402) return new AiError('На счёте сервиса закончились деньги');
  if (status === 404) return new AiError('Такой модели нет. Проверьте её название в настройках');
  if (status === 429) return new AiError('Превышен лимит запросов сервиса. Попробуйте позже или проверьте баланс');
  if (status >= 500) return new AiError('Сервис сейчас перегружен. Попробуйте через минуту');
  return new AiError(`Сервис отклонил запрос (код ${status})`);
}

async function viaClaude(key: string, model: string, system: string, text: string, photos: Photo[], schema: object, web: boolean): Promise<unknown> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // Ключ принадлежит самому пользователю и лежит только на его телефоне.
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true, timeout: 120_000, maxRetries: 1 });
  try {
    const messages: import('@anthropic-ai/sdk').Anthropic.Beta.Messages.BetaMessageParam[] = [{
      role: 'user',
      content: [
        ...photos.map((p) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: p.base64 } })),
        { type: 'text' as const, text },
      ],
    }];
    const ask = () => client.beta.messages.create({
      model, max_tokens: 16000, system,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: schema as Record<string, unknown> } },
      ...(web ? { tools: [{ type: 'web_search_20260318' as const, name: 'web_search' as const, max_uses: 4 }] } : {}),
      messages,
    });
    let r = await ask();
    // Долгий поиск сервер прерывает паузой: возвращаем ответ как есть, и он продолжает.
    for (let i = 0; i < 4 && r.stop_reason === 'pause_turn'; i++) { messages.push({ role: 'assistant', content: r.content }); r = await ask(); }
    if (r.stop_reason === 'refusal') throw new AiError('Сервис отказался разбирать это фото');
    if (r.stop_reason !== 'end_turn') throw new AiError('Ответ сервиса оборвался. Попробуйте ещё раз');
    let out = '';
    for (const b of r.content) if (b.type === 'text') out = b.text;
    return parseJson(out);
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionError) throw new AiError('Нет связи с сервисом. Проверьте интернет');
    if (e instanceof Anthropic.APIError && e.status) throw explain(e.status);
    throw e;
  }
}

async function viaGemini(key: string, model: string, kind: Kind, text: string, photos: Photo[], web: boolean): Promise<unknown> {
  const t = geminiText(await request('POST', geminiUrl(model), { headers: { 'x-goog-api-key': key }, json: geminiBody(kind, text, photos.map((p) => p.base64), web) }));
  if (t === null) throw new AiError('Сервис не смог разобрать это фото');
  return parseJson(t);
}
/** Общий сервер: ключ лежит на нём, приложение его не знает. */
async function viaShared(kind: Kind, text: string, photos: Photo[]): Promise<unknown> {
  const url = shared(); if (!url) throw new AiError('Общий ИИ сейчас выключен');
  return parseJson((await request('POST', url, { json: { kind, text, photos: photos.map((p) => p.base64) } }))?.text);
}

/** Поиск в сети у OpenAI есть только в Responses API. */
async function viaOpenaiWeb(key: string, model: string, system: string, text: string, photos: Photo[], schema: object): Promise<unknown> {
  const r = await request('POST', 'https://api.openai.com/v1/responses', {
    headers: { Authorization: `Bearer ${key}` },
    json: {
      model, instructions: system, tools: [{ type: 'web_search' }],
      input: [{ role: 'user', content: [{ type: 'input_text', text }, ...photos.map((p) => ({ type: 'input_image', image_url: p.dataUrl }))] }],
      text: { format: { type: 'json_schema', name: 'result', strict: true, schema } },
    },
  });
  const t = (r?.output ?? []).filter((o: any) => o.type === 'message').flatMap((o: any) => o.content ?? []).filter((c: any) => c.type === 'output_text').map((c: any) => c.text).join('');
  if (!t) throw new AiError('Сервис не смог найти этот товар');
  return parseJson(t);
}

async function viaOpenai(key: string, model: string, system: string, text: string, photos: Photo[], schema: object, base: string): Promise<unknown> {
  const r = await request('POST', `${base.replace(/\/+$/, '')}/chat/completions`, {
    headers: { Authorization: `Bearer ${key}` },
    json: {
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: [{ type: 'text', text }, ...photos.map((p) => ({ type: 'image_url', image_url: { url: p.dataUrl } }))] },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } },
    },
  });
  const m = r?.choices?.[0]?.message;
  if (m?.refusal || !m?.content) throw new AiError('Сервис не смог разобрать это фото');
  return parseJson(m.content);
}

/** LogMeal: сегментация снимка, затем пищевая ценность по найденным позициям. */
async function viaLogmeal(key: string, photo: Photo): Promise<Result> {
  const headers = { Authorization: `Bearer ${key}` };
  const seg = await request('POST', 'https://api.logmeal.com/v2/image/segmentation/complete', { headers, jpeg: { field: 'image', base64: photo.base64 } });
  const info = await request('POST', 'https://api.logmeal.com/v2/nutrition/recipe/nutritionalInfo', { headers, json: { imageId: seg?.imageId } });
  return readLogmeal(seg, info);
}
export function readLogmeal(seg: any, info: any): Result {
  const names = new Map<string, string>();
  for (const s of seg?.segmentation_results ?? []) names.set(String(s.food_item_position), s.recognition_results?.[0]?.name);
  const items: Item[] = [];
  for (const x of info?.nutritional_info_per_item ?? []) {
    const g = x.serving_size, n = x.nutritional_info, t = n?.totalNutrients;
    if (!x.hasNutritionalInfo || !(g > 0) || !(n?.calories >= 0)) continue;
    const per = (v: unknown, hi: number) => Math.min(hi, Math.max(0, ((Number(v) || 0) * 100) / g));
    items.push({
      name: names.get(String(x.food_item_position)) || 'Блюдо', grams: Math.round(g), min: Math.round(g * 0.75), max: Math.round(g * 1.35),
      per100: { kcal: per(n.calories, 900), p: per(t?.PROCNT?.quantity, 100), f: per(t?.FAT?.quantity, 100), c: per(t?.CHOCDF?.quantity, 100) },
    });
  }
  if (!items.length) throw new AiError('LogMeal не нашёл еду или ваш тариф не отдаёт калории');
  return { title: items.map((i) => i.name).slice(0, 2).join(', '), items, comment: '' };
}

async function call(s: Settings, text: string, photos: Photo[], kind: Kind, web = false): Promise<unknown> {
  const { system, schema } = ASKS[kind];
  try {
    if (s.provider === 'shared') return await viaShared(kind, text, photos);
    const p = s.provider as keyof typeof PROVIDERS, key = s.keys[p]?.trim();
    if (!key) throw new AiError('Сначала добавьте ключ сервиса в настройках');
    const model = s.models[p]?.trim() || PROVIDERS[p].model;
    if (p === 'claude') return await viaClaude(key, model, system, text, photos, schema, web);
    if (p === 'gemini') return await viaGemini(key, model, kind, text, photos, web);
    if (p === 'openai') return web && s.openaiUrl.startsWith('https://api.openai.com/') ? await viaOpenaiWeb(key, model, system, text, photos, schema) : await viaOpenai(key, model, system, text, photos, schema, s.openaiUrl);
    return await viaLogmeal(key, photos[0]);
  } catch (e) {
    if (e instanceof HttpError) throw e.status ? explain(e.status) : new AiError('Нет связи с сервисом. Проверьте интернет');
    throw e;
  }
}

export const hasAi = (s: Settings) => (s.provider === 'shared' ? !!shared() : s.provider !== 'offline' && !!s.keys[s.provider]?.trim());
/** Как зовут подключённый ИИ. */
export const aiName = (s: Settings) => (s.provider === 'shared' ? 'общий ИИ' : s.provider === 'offline' ? '' : PROVIDERS[s.provider].name);
export const hasLlm = (s: Settings) => hasAi(s) && s.provider !== 'logmeal';

export async function analyze(s: Settings, a: Ask): Promise<Result> {
  const raw = await call(s, prompt(a), a.photos, 'meal');
  return s.provider === 'logmeal' ? (raw as Result) : readMeal(raw);
}

/** Доля съеденного по снимкам «до» и «после». */
export async function eatenShare(s: Settings, before: Photo, after: Photo): Promise<number> {
  const raw = (await call(s, 'Первое фото — еда до начала, второе — что осталось. Какая доля калорий съедена?', [before, after], 'left')) as any;
  if (raw?.same_meal === false) throw new AiError('На фото разная еда. Снимите ту же тарелку');
  return clamp(raw?.eaten_fraction, 0, 1);
}

export interface Found { name: string; brand: string; portion: number; per100: Item['per100']; basis: 'label' | 'web' | 'estimate'; url: string }
export function readFound(raw: unknown): Found {
  const d = raw as any;
  if (!d || typeof d !== 'object' || d.found === false) throw new AiError('Не получилось понять, что это за товар. Впишите название или снимите этикетку');
  const url = String(d.source_url ?? ''), pack = Math.round(clamp(d.pack_g, 0, 5000));
  return {
    name: String(d.name ?? '').trim().slice(0, 80) || 'Продукт', brand: String(d.brand ?? '').trim().slice(0, 40), portion: pack || 100,
    per100: { kcal: clamp(d.kcal_100g, 0, 900), p: clamp(d.protein_100g, 0, 100), f: clamp(d.fat_100g, 0, 100), c: clamp(d.carbs_100g, 0, 100) },
    basis: d.basis === 'label' || (d.basis === 'web' && /^https?:\/\//.test(url)) ? d.basis : 'estimate', url: /^https?:\/\//.test(url) ? url : '',
  };
}

/** ИИ узнаёт товар по фото или названию и ищет его калорийность в интернете. */
export async function findProduct(s: Settings, q: { photo?: Photo; text: string }): Promise<Found> {
  const text = `${q.photo ? 'Что за товар на фото? Найди его калорийность.' : 'Найди калорийность товара.'}${q.text.trim() ? `\n${q.photo ? 'Надписи, которые удалось прочитать (возможны ошибки)' : 'Запрос пользователя'}: «${q.text.trim().slice(0, 500)}»` : ''}`;
  const go = async (web: boolean) => {
    const f = readFound(await call(s, text, q.photo ? [q.photo] : [], 'find', web));
    // Без поиска модель могла сочинить источник: такие цифры — только оценка.
    return web || f.basis !== 'web' ? f : { ...f, basis: 'estimate' as const, url: '' };
  };
  if (!searches(s)) return go(false);
  try { return await go(true); } catch (e) {
    // На бесплатном ключе Gemini поиска нет: тогда ИИ узнаёт товар, а цифры сверяем с мировой базой.
    if (s.provider !== 'gemini' || /Нет связи/.test(String((e as Error).message))) throw e;
    return go(false);
  }
}
/** Умеет ли выбранный сервис искать в сети. У сторонних серверов OpenAI-формата поиска нет. */
const searches = (s: Settings) => s.provider !== 'shared' && (s.provider !== 'openai' || s.openaiUrl.startsWith('https://api.openai.com/'));

export interface Idea { title: string; min: number; serves: number; miss: string[]; steps: string[]; food: { name: string; portion: number; per100: Item['per100'] } }
export function readIdeas(raw: unknown): { products: string[]; ideas: Idea[] } {
  const d = raw as any; if (!d || !Array.isArray(d.recipes)) throw new AiError('Сервис вернул непонятный ответ. Попробуйте ещё раз');
  const list = (x: unknown, n: number, len: number) => (Array.isArray(x) ? x : []).map((s) => String(s).trim().slice(0, len)).filter(Boolean).slice(0, n);
  const ideas = d.recipes.slice(0, 5).map((r: any): Idea => { const title = String(r.title ?? '').trim().slice(0, 80) || 'Блюдо'; return {
    title, min: Math.round(clamp(r.minutes, 1, 600)), serves: Math.round(clamp(r.serves, 1, 20)), miss: list(r.missing, 8, 40), steps: list(r.steps, 10, 400),
    food: { name: title, portion: Math.round(clamp(r.grams, 1, 2000)), per100: { kcal: clamp(r.kcal_100g, 0, 900), p: clamp(r.protein_100g, 0, 100), f: clamp(r.fat_100g, 0, 100), c: clamp(r.carbs_100g, 0, 100) } } }; }).filter((i: Idea) => i.steps.length);
  if (!ideas.length) throw new AiError('Из этого рецепт не вышел. Добавьте ещё продуктов');
  return { products: list(d.products, 40, 40), ideas };
}
/** ИИ смотрит на продукты и придумывает, что из них приготовить. */
export async function invent(s: Settings, photos: Photo[], have: string[], kcal: number): Promise<{ products: string[]; ideas: Idea[] }> {
  const text = `${photos.length ? 'На фото продукты, которые есть дома. Назови их. ' : ''}${have.length ? `Есть: ${have.join(', ').slice(0, 800)}. ` : ''}Предложи 3 разных блюда из этого: простые, домашние, из обычного магазина. Чем меньше докупать, тем лучше. ${kcal > 150 ? `Порция желательно не больше ${Math.min(700, Math.round(kcal))} ккал.` : 'Порция лёгкая.'} Мясо, птицу, рыбу и яйца доводи до полной готовности.`;
  return readIdeas(await call(s, text, photos, 'cook'));
}
