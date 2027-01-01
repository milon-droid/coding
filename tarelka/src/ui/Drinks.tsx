import { useState } from 'preact/hooks';
import { DISHES } from '../data/dishes';
import { FOODS } from '../data/foods';
import { dayKey, mealByHour, plural, type Item, type Meal } from '../lib/nutrition';
import { deleteEntry, saveEntry, saveSettings } from '../lib/store';
import { errText, fmt, Head, Step, toast, useStore } from './kit';
import { newEntry } from './Review';
import { When } from './When';

const LIST: [string, string, string][] = [['Чай с молоком', 'Чай с молоком', '#d9a066'], ['Чай без сахара', 'Чай', '#b5541c'], ['Кофе чёрный', 'Кофе', '#4a2a1a'], ['Капучино', 'Капучино', '#b98a5e'], ['Кефир, айран', 'Айран', '#f4f1e6'], ['Кумыс', 'Кумыс', '#ece8dc'], ['Шубат', 'Шубат', '#f3ecd6'], ['Компот', 'Компот', '#c23a5a'], ['Сок яблочный', 'Сок', '#e9a820'], ['Кола', 'Кола', '#3a1712'], ['Какао на молоке', 'Какао', '#8a5a3c'], ['Молоко 2,5%', 'Молоко', '#ffffff']];
const food = (n: string) => (FOODS.find((f) => f.name === n) ?? DISHES.find((f) => f.name === n))!;
const SUGAR = FOODS.find((f) => f.name === 'Сахар')!, SIZES: [number, string][] = [[150, 'Пиала'], [200, 'Чашка'], [250, 'Бокал'], [350, 'Кружка']];

/** Напиток бокалами, сразу в несколько приёмов пищи: можно вечером вспомнить весь выпитый за день чай. */
export function Drinks({ date: start, onBack, onDone }: { date: string; onBack: () => void; onDone: (date: string) => void }) {
  const { settings: s } = useStore(), [name, setName] = useState(LIST[0][0]), [n, setN] = useState(1), [sugar, setSugar] = useState(0), [date, setDate] = useState(start), [meals, setMeals] = useState<Meal[]>([mealByHour(new Date().getHours())]), [busy, setBusy] = useState(false);
  const f = food(name), ml = Math.round(s.cup * n), items: Item[] = [{ name, grams: ml, per100: f.per100 }, ...(sugar ? [{ name: 'Сахар', grams: Math.max(1, Math.round(sugar * 5 * n)), per100: SUGAR.per100 }] : [])];
  const kcal = items.reduce((t, i) => t + (i.per100.kcal * i.grams) / 100, 0), k = meals.length, word = plural(n, 'бокал', 'бокала', 'бокалов');
  const save = async () => {
    if (busy) return; setBusy(true);
    const made = meals.map((meal) => ({ ...newEntry(date, LIST.find((x) => x[0] === name)![1], items, 'Напитки'), meal }));
    try { for (const e of made) await saveEntry(e); toast(k > 1 ? `Записано в ${k} приёма пищи`.replace('приёма', plural(k, 'приём', 'приёма', 'приёмов')) : 'Записано в дневник', async () => { for (const e of made) await deleteEntry(e.id); }); onDone(date === dayKey() ? dayKey() : date); } catch (e) { toast(errText(e)); setBusy(false); }
  };
  return (
    <main class="review drinks"><Head title="Напиток" onBack={onBack} />
      <div class="tiles">{LIST.map(([id, l, c]) => <button type="button" key={id} aria-pressed={id === name} onClick={() => setName(id)}><svg viewBox="0 0 40 44" aria-hidden="true"><path d="M8 6h22v22a10 10 0 0 1-10 10h-2A10 10 0 0 1 8 28z" fill="#fff" stroke="#c9b3bb" stroke-width="1.500" /><path d="M10 14h18v14a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8z" fill={c} /><path d="M30 12h3a5 5 0 0 1 0 11h-3" fill="none" stroke="#c9b3bb" stroke-width="2.500" /></svg>{l}</button>)}</div>
      <section><h2>Сколько<span>{ml} мл</span></h2><Step value={n} label="Бокалов" unit={word} min={0.5} onMinus={() => setN(n <= 1 ? 0.5 : n - 1)} onPlus={() => setN(n < 1 ? 1 : Math.min(10, n + 1))} />
        <div class="chips small">{SIZES.map(([v, l]) => <button type="button" key={v} aria-pressed={s.cup === v} onClick={() => saveSettings({ cup: v }).catch((e) => toast(errText(e)))}>{l} {v}</button>)}</div></section>
      {/чай|кофе|капуч|какао/i.test(name) && <section><h2>Сахар на бокал</h2><Step value={sugar} label="Сахар" unit={plural(sugar, 'ложка', 'ложки', 'ложек')} onMinus={() => setSugar(sugar - 1)} onPlus={() => setSugar(Math.min(8, sugar + 1))} /></section>}
      <When date={date} meals={meals} multi onDate={setDate} onMeals={setMeals} />
      <div class="bar"><button type="button" class="btn wide" disabled={busy} onClick={save}>Записать{k > 1 ? ` ${k} раза`.replace('раза', plural(k, 'раз', 'раза', 'раз')) : ''} · {fmt(kcal * k)} ккал</button></div>
    </main>
  );
}
