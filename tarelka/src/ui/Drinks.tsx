import { useState } from 'preact/hooks';
import { DISHES } from '../data/dishes';
import { FOODS } from '../data/foods';
import { dayKey, mealByHour, plural, type Item, type Meal } from '../lib/nutrition';
import { deleteEntry, saveEntry } from '../lib/store';
import { Bar, errText, fmt, Head, Step, toast, useStore } from './kit';
import { newEntry } from './Review';
import { When } from './When';
import { chime } from '../lib/native';

const LIST: [string, string, string][] = [['Чай с молоком', 'Чай с молоком', '#d9a066'], ['Чай без сахара', 'Чай', '#b5541c'], ['Кофе чёрный', 'Кофе', '#4a2a1a'], ['Капучино', 'Капучино', '#b98a5e'], ['Кефир, айран', 'Айран', '#f4f1e6'], ['Кумыс', 'Кумыс', '#ece8dc'], ['Шубат', 'Шубат', '#f3ecd6'], ['Компот', 'Компот', '#c23a5a'], ['Сок яблочный', 'Сок', '#e9a820'], ['Кола', 'Кола', '#3a1712'], ['Какао на молоке', 'Какао', '#8a5a3c'], ['Молоко 2,5%', 'Молоко', '#ffffff']];
const food = (n: string) => (FOODS.find((f) => f.name === n) ?? DISHES.find((f) => f.name === n))!;
/** Что кладут в чай и кофе: продукт, подпись, граммы за раз, чем считают, «чай с …», только для чая. */
const ADDS: [string, string, number, [string, string, string], string, boolean?][] = [['Сахар', 'Сахар', 5, ['ч. ложка', 'ч. ложки', 'ч. ложек'], ''], ['Мёд', 'Мёд', 10, ['ч. ложка', 'ч. ложки', 'ч. ложек'], 'мёдом'], ['Молоко 2,5%', 'Молоко', 15, ['ст. ложка', 'ст. ложки', 'ст. ложек'], 'молоком'], ['Тары', 'Тары', 12, ['ст. ложка', 'ст. ложки', 'ст. ложек'], 'тары', true], ['Варенье', 'Варенье', 10, ['ч. ложка', 'ч. ложки', 'ч. ложек'], 'вареньем', true], ['Сливочное масло', 'Масло', 7, ['ч. ложка', 'ч. ложки', 'ч. ложек'], 'маслом', true], ['Сливки 10%', 'Сливки', 15, ['ст. ложка', 'ст. ложки', 'ст. ложек'], 'сливками']];
const SIZES: [number, string][] = [[150, 'Пиала'], [200, 'Чашка'], [250, 'Бокал'], [350, 'Кружка']];

/** Напиток бокалами, сразу в несколько приёмов пищи: можно вечером вспомнить весь выпитый за день чай. */
export function Drinks({ date: start, onBack, onDone }: { date: string; onBack: () => void; onDone: (date: string) => void }) {
  const { settings: s } = useStore(), [name, setName] = useState(LIST[0][0]), [n, setN] = useState(1), [put, setPut] = useState<Record<string, number>>({}), [date, setDate] = useState(start), [meals, setMeals] = useState<Meal[]>([mealByHour(new Date().getHours())]), [busy, setBusy] = useState(false), [cup, setCup] = useState(s.cup), sweet = /чай|кофе|капуч|какао/i.test(name);
  const adds = sweet ? ADDS.filter((a) => (!a[5] || /чай/i.test(name)) && !(a[0].startsWith('Молоко') && /молок|капуч|латте/i.test(name))) : [], used = adds.filter((a) => put[a[0]]), f = food(name), ml = Math.round(cup * n), items: Item[] = [{ name, grams: ml, per100: f.per100 }, ...used.map((a) => ({ name: a[0], grams: Math.max(1, Math.round(put[a[0]] * a[2] * n)), per100: food(a[0]).per100 }))];
  const kcal = items.reduce((t, i) => t + (i.per100.kcal * i.grams) / 100, 0), k = meals.length, word = plural(n, 'бокал', 'бокала', 'бокалов');
  const save = async () => {
    if (busy) return; setBusy(true);
    const label = LIST.find((x) => x[0] === name)![1], w = used.map((a) => a[4]).filter(Boolean), title = w.length ? `${label}${/ с /.test(label) ? (w.length > 1 ? ', ' : ' и ') : ' с '}${w.length > 1 ? `${w.slice(0, -1).join(', ')} и ${w[w.length - 1]}` : w[0]}` : label;
    const made = meals.map((meal) => ({ ...newEntry(date, title, items, 'Напитки'), meal }));
    try { for (const e of made) await saveEntry(e); chime('saved'); toast(k > 1 ? `Записано в ${k} приёма пищи`.replace('приёма', plural(k, 'приём', 'приёма', 'приёмов')) : 'Записано в дневник', async () => { for (const e of made) await deleteEntry(e.id); }); onDone(date === dayKey() ? dayKey() : date); } catch (e) { toast(errText(e)); setBusy(false); }
  };
  return (
    <main class="review drinks"><Head title="Напиток" onBack={onBack} />
      <div class="tiles">{LIST.map(([id, l, c]) => <button type="button" key={id} aria-pressed={id === name} onClick={() => setName(id)}><svg viewBox="0 0 40 44" aria-hidden="true"><path d="M8 6h22v22a10 10 0 0 1-10 10h-2A10 10 0 0 1 8 28z" fill="#fff" stroke="#a9bdbf" stroke-width="1.500" /><path d="M10 14h18v14a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8z" fill={c} /><path d="M30 12h3a5 5 0 0 1 0 11h-3" fill="none" stroke="#a9bdbf" stroke-width="2.500" /></svg>{l}</button>)}</div>
      <section><h2>Сколько<span>{ml} мл</span></h2><Step value={n} label="Бокалов" unit={word} min={0.5} onMinus={() => setN(n <= 1 ? 0.5 : n - 1)} onPlus={() => setN(n < 1 ? 1 : Math.min(10, n + 1))} />
        <div class="chips small">{SIZES.map(([v, l]) => <button type="button" key={v} aria-pressed={cup === v} onClick={() => setCup(v)}>{l} {v}</button>)}</div></section>
      {adds.length > 0 && <section><h2>Добавки на бокал</h2><div class="chips small">{adds.map((a) => <button type="button" key={a[0]} aria-pressed={!!put[a[0]]} onClick={() => setPut({ ...put, [a[0]]: put[a[0]] ? 0 : 1 })}>{a[1]}</button>)}</div>
        {used.map((a) => <div class="put" key={a[0]}><b>{a[1]}</b><Step value={put[a[0]]} label={a[1]} unit={plural(put[a[0]], ...a[3])} onMinus={() => setPut({ ...put, [a[0]]: put[a[0]] - 1 })} onPlus={() => setPut({ ...put, [a[0]]: Math.min(8, put[a[0]] + 1) })} /></div>)}</section>}
      <When date={date} meals={meals} multi onDate={setDate} onMeals={setMeals} />
      <Bar><button type="button" class="btn wide" disabled={busy} onClick={save}>Записать{k > 1 ? ` ${k} раза`.replace('раза', plural(k, 'раз', 'раза', 'раз')) : ''} · {fmt(kcal * k)} ккал</button></Bar>
    </main>
  );
}
