import { describe, expect, it } from 'vitest';
import { agree, front } from '../src/lib/label';
import { dough, trust } from '../src/lib/offline';
import { pieces, type Box } from '../src/lib/spot';
import { geminiBody, geminiText, ASKS } from '../src/lib/ask';
import { setShared, shared } from '../src/lib/shared';

const line = (text: string, size = 0.05, score = 0.9) => ({ text, size, score }) as Parameters<typeof front>[0][number];
const good = (name: string, score: number) => ({ good: { name } as never, score });

describe('крупное слово на пачке', () => {
  it('молоко — это молоко, с ближайшей жирностью', () => {
    const f = front([line('Kalleh', 0.08), line('МОЛОКО', 0.06), line('3%', 0.03)])!;
    expect(f.foods[0].name).toBe('Молоко 3,2%');
  });
  it('дюшес — это лимонад, а вафли с молоком — вафли', () => {
    expect(front([line('Дюшес')])!.foods[0].name).toBe('Лимонад Дюшес');
    expect(front([line('вафли'), line('с молоком')])!.foods[0].name).toMatch(/^Вафли/);
  });
  it('мелкий состав не читаем', () => { expect(front([line('Kalleh', 0.1), line('молоко сухое', 0.01)])).toBeNull(); });
  it('кефир не предлагаем, если написано «молоко»', () => {
    const l = agree([good('Кефир Kalleh', 3)], front([line('молоко')]));
    expect(l.length).toBeGreaterThan(0); expect(l.every((h) => /молоко/i.test(h.good.name))).toBe(true);
  });
});

describe('манты', () => {
  it('голоса за тыкву складываем, ханум из нескольких кусков не бывает', () => {
    const q = dough([0.2, 0.25, 0.4, 0.15], ['Манты', 'Манты с тыквой', 'Ханум', 'Плов'], 3);
    expect(Math.max(...q)).toBe(q[0]); expect(q.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('один ханум остаётся ханумом', () => { const q = dough([0.1, 0.1, 0.7, 0.1], ['Манты', 'Манты с тыквой', 'Ханум', 'Плов'], 1); expect(Math.max(...q)).toBe(q[2]); });
  it('считаем три штуки, даже если сеть зовёт их по-разному, а морковь рядом не считаем', () => {
    const all: Box[] = [[0.2, 0.3, 0.25, 0.3, 0.5, 63], [0.55, 0.3, 0.25, 0.3, 0.45, 186], [0.6, 0.7, 0.25, 0.3, 0.4, 98], [0.55, 0.3, 0.06, 0.06, 0.6, 153]];
    expect(pieces(all, 'Манты')).toHaveLength(3);
  });
});

it('уверенность в семье блюд: бутерброды складываем, салаты нет', () => {
  const g = (name: string, score: number, mine?: boolean) => ({ food: { name } as never, score, mine });
  expect(trust([g('Бутерброд с сыром', 0.28), g('Бутерброд с маслом', 0.2), g('Омлет', 0.1)])).toBeCloseTo(0.48);
  expect(trust([g('Салат цезарь', 0.28), g('Салат греческий', 0.2)])).toBeCloseTo(0.28); expect(trust([g('Плов', 0.1, true)])).toBe(1);
});
describe('общий ИИ', () => {
  it('адрес берём только по https и умеем выключать', () => {
    const m = new Map<string, string>(); Object.assign(globalThis, { localStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) } });
    setShared('https://ai.example.workers.dev/'); expect(shared()).toBe('https://ai.example.workers.dev/');
    setShared('http://bad.example/'); expect(shared()).toBe(''); setShared('https://ai.example.workers.dev/'); setShared(undefined); expect(shared()).toBe('');
  });
  it('запрос и ответ', () => {
    const b = geminiBody('meal', 'что это?', ['abc']); expect(b.contents[0].parts).toHaveLength(2); expect(b.systemInstruction.parts[0].text).toBe(ASKS.meal.system);
    expect(geminiText({ candidates: [{ content: { parts: [{ thought: true, text: 'думаю' }, { text: '{}' }] } }] })).toBe('{}'); expect(geminiText({})).toBeNull();
  });
});
