import { readProduct } from './barcode';
import { sound, words } from './goods';
import { HttpError, request } from './http';
import type { Food } from './nutrition';

/** Мировая база Open Food Facts, больше 4 млн товаров. Работает без ключа, нужна только сеть. */
export async function searchWorld(text: string): Promise<Food[]> {
  const want = [...new Set(words(text))].slice(0, 8); if (!want.length) return [];
  let r: any;
  try {
    r = await request('GET', `https://search.openfoodfacts.org/search?q=${encodeURIComponent(text.replace(/[^\p{L}\p{N}%'’ -]+/gu, ' ').trim().slice(0, 80))}&page_size=40&langs=ru,en&fields=code,product_name,product_name_ru,brands,nutriments,serving_quantity,product_quantity`, { headers: { 'User-Agent': 'Tarelka/1.2 (Android)' } });
  } catch (e) { throw new Error(e instanceof HttpError && e.status === 429 ? 'Слишком много запросов. Подождите минуту' : 'Нет связи с интернетом. Проверьте сеть'); }
  const seen = new Set<string>(), out: { f: Food; s: number }[] = [];
  for (const h of Array.isArray(r?.hits) ? r.hits : []) {
    const brands = (Array.isArray(h.brands) ? h.brands.join(', ') : String(h.brands ?? '')).replace(/\bxx:/g, ''), q = Number(h.product_quantity);
    const f = readProduct({ ...h, brands, serving_quantity: q > 0 && q < 2000 ? q : h.serving_quantity }); if (!f || f.per100.p + f.per100.f + f.per100.c > 101) continue;
    const x = 4 * f.per100.p + 9 * f.per100.f + 4 * f.per100.c; if (Math.abs(x - f.per100.kcal) > Math.max(30, 0.25 * f.per100.kcal)) continue;
    const have = new Set(words(f.name)), s = want.filter((w) => have.has(w)).length / want.length, key = sound(f.name) + Math.round(f.per100.kcal / 10);
    if (s > 0.3 && !seen.has(key)) { seen.add(key); out.push({ f, s }); }
  }
  return out.sort((a, b) => b.s - a.s).slice(0, 8).map((x) => x.f);
}
