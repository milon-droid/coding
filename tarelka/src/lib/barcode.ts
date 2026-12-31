import type { Food } from './nutrition';
import { loadGoods } from './goods';
import { HttpError, request } from './http';
import { saveProduct, state } from './store';

/** Контрольная цифра EAN-8/UPC-A/EAN-13. */
export function validCode(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const d = [...code].map(Number), check = d.pop()!;
  const sum = d.reverse().reduce((s, x, i) => s + x * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function readProduct(p: any): Food | null {
  const n = p?.nutriments ?? {};
  const v = (k: string) => (n[k] === undefined || n[k] === '' ? NaN : Number(n[k]));
  let kcal = v('energy-kcal_100g');
  if (!Number.isFinite(kcal)) kcal = v('energy_100g') / 4.184;
  if (!Number.isFinite(kcal) || kcal < 0 || kcal > 900) return null;
  const g = (k: string) => Math.min(100, Math.max(0, v(k) || 0));
  const name = String(p.product_name_ru || p.product_name || 'Продукт').slice(0, 80);
  const brand = String(p.brands || '').split(',')[0].trim();
  const portion = Number(p.serving_quantity);
  return {
    name: brand && !name.toLowerCase().includes(brand.toLowerCase()) ? `${name}, ${brand}` : name,
    per100: { kcal, p: g('proteins_100g'), f: g('fat_100g'), c: g('carbohydrates_100g') },
    portion: portion > 0 && portion < 2000 ? Math.round(portion) : 100,
  };
}

/** Open Food Facts; найденное запоминается и дальше работает без сети. */
export async function lookup(code: string): Promise<Food | null> {
  if (state.products[code]) return state.products[code];
  const own = await loadGoods().then((g) => g.byCode(code)).catch(() => undefined);
  if (own) return own;
  try {
    const r = await request('GET', `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_ru,brands,nutriments,serving_quantity`, { headers: { 'User-Agent': 'Tarelka/1.2 (Android)' } });
    const food = r?.status === 1 ? readProduct(r.product) : null;
    if (food) await saveProduct(code, food);
    return food;
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw new Error('Нет связи с базой штрихкодов. Проверьте интернет');
  }
}

export async function makeReader() {
  const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
  prepareZXingModule({ overrides: { locateFile: (f: string) => new URL('zxing/' + f, document.baseURI).href } });
  return async (image: ImageData): Promise<string | null> => {
    const r = await readBarcodes(image, { formats: ['EAN13', 'EAN8', 'UPCA'], maxNumberOfSymbols: 1 });
    const code = r.find((x) => x.isValid && validCode(x.text))?.text;
    return code ?? null;
  };
}
