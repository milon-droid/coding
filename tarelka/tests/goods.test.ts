import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readFound } from '../src/lib/ai';
import { gist, twin, Goods, sound } from '../src/lib/goods';
import { boxes } from '../src/lib/ocr';
import { headline, isPack, parseIndex, query, rank, similar, SURE } from '../src/lib/packs';

const goods = new Goods(readFileSync('public/goods/goods.tsv', 'utf8')), meta = JSON.parse(readFileSync('public/goods/packs.json', 'utf8'));
const mat = new Int8Array(readFileSync('public/goods/packs.bin').buffer as ArrayBuffer), index = parseIndex(meta, mat);
const line = (text: string, size = 1, score = 0.95) => ({ text, size, score });

describe('товары', () => {
  it('база большая, цифры правдоподобны', () => {
    expect(goods.list.length).toBeGreaterThan(40000);
    for (const g of goods.list) { const { kcal, p, f, c } = g.per100; if (!(kcal >= 0 && kcal <= 910 && p + f + c <= 106 && g.portion > 0 && g.name)) throw new Error(JSON.stringify(g)); }
  });
  it('русское и латинское написание звучат одинаково', () => {
    for (const [a, b] of [['Твикс', 'Twix'], ['Сникерс', 'Snickers'], ['Пикник', 'Picnic'], ['Марс', 'Mars']]) expect(sound(a)).toBe(sound(b));
  });
  it.each([['твикс', /twix/i], ['сникерс', /snickers|сникерс/i], ['пикник', /picnic/i], ['марс', /^mars/i], ['баунти', /bounty|баунти/i], ['лейс краб', /lay|лейс/i], ['арахис караван', /Караван/], ['чокопай', /чоко|choco/i], ['кириешки', /кириешки|kirieshki/i]])('поиск «%s»', (q, want) => {
    expect(goods.search(q)[0].name).toMatch(want);
  });
  it('арахис «Караван» узнаётся по надписям, даже без фото в базе', () => {
    const [h] = rank(goods, [line('КАРАВАН', 2), line('ОРЕХОВ', 1.6), line('Арахис жареный'), line('солёный'), line('масса нетто 90 г', 0.3)], []);
    expect(h.score).toBeGreaterThan(SURE); expect(h.good.name).toMatch(/Караван/); expect(h.good.per100.kcal).toBe(610); expect(h.good.portion).toBe(90);
  });
  it('незнакомый товар не выдаёт за известный', () => expect(rank(goods, [line('Алёнка', 2), line('МОРОЖЕНОЕ', 1.3), line('пломбир в стаканчике')], [])[0].score).toBeLessThan(SURE));
  it('штрихкод находится без интернета', () => expect(goods.byCode('5900951313592')?.name).toMatch(/Twix/));
  it('отпечатки совпадают с базой', () => {
    expect(mat.length).toBe(index.rows.length * index.dim);
    expect(index.rows.every((n) => goods.list[n]?.code)).toBe(true);
    // Обратная проекция отпечатка находит сам товар.
    const r = 5, v = index.mean.map((m, i) => { let s = m; for (let d = 0; d < index.dim; d++) s += (mat[r * index.dim + d] / 256) * index.proj[d * index.mean.length + i]; return s; });
    expect(similar(v, index)[0][0]).toBe(index.rows[r]); expect(isPack(v, index)).toBeLessThanOrEqual(1);
  });
  it('для поиска в сети берёт крупные надписи', () => expect(headline([line('Алёнка', 2), line('мороженое', 1.5), line('состав: молоко', 0.2), line('4607', 1)])).toBe('Алёнка мороженое'));
  it('мелкий текст весит меньше', () => { const q = query([line('Twix', 2), line('сахар', 0.1)]); expect(q.get(sound('Twix'))!).toBeGreaterThan(q.get(sound('сахар'))!); });
});

it('строка на карте текста становится прямоугольником', () => {
  const w = 60, h = 30, m = new Float32Array(w * h); for (let y = 10; y < 16; y++) for (let x = 10; x < 45; x++) m[y * w + x] = 0.9;
  const b = boxes(m, w, h); expect(b).toHaveLength(1); expect(b[0].w).toBeGreaterThan(b[0].h * 2); expect(b[0].cx).toBeCloseTo(27, 0);
});

describe('ответ ИИ о товаре', () => {
  const ok = { found: true, name: 'Мороженое Алёнка', brand: 'Алёнка', pack_g: 80, kcal_100g: 220, protein_100g: 4, fat_100g: 12, carbs_100g: 24, basis: 'web', source_url: 'https://example.com/a' };
  it('берёт цифры и источник', () => expect(readFound(ok)).toMatchObject({ portion: 80, basis: 'web', url: 'https://example.com/a', per100: { kcal: 220 } }));
  it('без адреса не выдаёт оценку за найденное', () => expect(readFound({ ...ok, source_url: 'сайт' })).toMatchObject({ basis: 'estimate', url: '' }));
  it('опасная ссылка не проходит', () => expect(readFound({ ...ok, source_url: 'javascript:alert(1)' }).url).toBe(''));
  it('не еда — ошибка', () => expect(() => readFound({ ...ok, found: false })).toThrow());
});

describe('без дублей', () => {
  it('«Баунти минис» — один раз, и находится по-русски', () => {
    for (const q of ['баунти минис', 'Bounty minis', 'баунти мини']) { const l = goods.search(q, 40).map((g) => g.name); expect(l.filter((n) => /^bounty (minis?|мини)(,|$)/i.test(n)).length, `${q}: ${l}`).toBe(1); expect(l.every((n) => /bounty|баунти/i.test(n))).toBe(true); }
  });
  it.each(['баунти', 'молоко', 'твикс', 'йогурт', 'кола', 'чипсы лейс', 'марс', 'сметана'])('«%s»: в списке нет двух одинаковых названий', (q) => {
    const l = goods.search(q, 40).map((g) => gist(g.name, g.brand).join(' ')); expect(new Set(l).size).toBe(l.length);
  });
  it('разные вкусы и жирность не склеиваются', () => {
    expect(twin(gist('Чипсы Lays краб'), gist('Чипсы Lays сыр'), 523, 523)).toBe(false); expect(gist('Молоко 2,5%')).not.toEqual(gist('Молоко 3,5%')); expect(gist('Bounty 5x2', 'MARS')).toEqual(gist('Шоколад Bounty')); expect(gist('mars', 'Mars').length).toBe(1);
  });
  it('чтение кусочками даёт ту же базу', async () => { const g = await Goods.load(readFileSync('public/goods/goods.tsv', 'utf8')); expect(g.list.length).toBe(goods.list.length); expect(g.search('баунти минис')[0].name).toBe(goods.search('баунти минис')[0].name); });
});
