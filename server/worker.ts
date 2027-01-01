// Общий ИИ для «Тарелочника»: ключ Google лежит здесь, в секрете GEMINI_KEY, а приложение его не знает.
// Фото не сохраняем и в журнал не пишем. Отвечаем только на вопросы о еде и не чаще, чем нужно человеку.
import { ASKS, GEMINI, geminiBody, geminiText, geminiUrl, type Kind } from '../tarelka/src/lib/ask';

interface Env { GEMINI_KEY: string; MODEL?: string }
const BIG = 4_000_000, HOUR = 3600e3, LIMIT = 40; // запросов в час с одного адреса
const seen = new Map<string, { from: number; n: number }>();
const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
const say = (status: number, x: object) => new Response(JSON.stringify(x), { status, headers: { ...head, 'Content-Type': 'application/json; charset=utf-8' } });

function often(ip: string): boolean {
  const now = Date.now(), x = seen.get(ip);
  if (!x || now - x.from > HOUR) { if (seen.size > 5000) seen.clear(); seen.set(ip, { from: now, n: 1 }); return false; }
  return ++x.n > LIMIT;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: head });
    if (req.method !== 'POST') return say(200, { ok: !!env.GEMINI_KEY, text: env.GEMINI_KEY ? 'Сервер работает' : 'Добавьте секрет GEMINI_KEY' });
    if (!env.GEMINI_KEY) return say(503, { error: 'нет ключа' });
    if (Number(req.headers.get('content-length') ?? 0) > BIG) return say(413, { error: 'слишком большое фото' });
    if (often(req.headers.get('cf-connecting-ip') ?? '')) return say(429, { error: 'слишком часто' });
    let b: any; try { const t = await req.text(); if (t.length > BIG) return say(413, { error: 'слишком большое фото' }); b = JSON.parse(t); } catch { return say(400, { error: 'непонятный запрос' }); }
    const photos = b?.photos, ok = Object.hasOwn(ASKS, b?.kind) && typeof b.text === 'string' && b.text.length <= 2500 && Array.isArray(photos) && photos.length <= 4 && photos.every((p: unknown) => typeof p === 'string' && p.startsWith('/9j/'));
    if (!ok) return say(400, { error: 'непонятный запрос' });
    const r = await fetch(geminiUrl(env.MODEL || GEMINI), { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_KEY }, body: JSON.stringify(geminiBody(b.kind as Kind, b.text, photos)) }).catch(() => null);
    if (!r?.ok) return say(r?.status === 429 ? 429 : 502, { error: 'ИИ не ответил', code: r?.status ?? 0 });
    const text = geminiText(await r.json().catch(() => null));
    return text === null ? say(502, { error: 'ИИ не ответил' }) : say(200, { text });
  },
};
