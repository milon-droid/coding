import { useState } from 'preact/hooks';
import { DISHES } from '../data/dishes';
import { FOODS } from '../data/foods';
import { TABLE } from '../data/table';
import { isDrink, type Item, type Meal } from '../lib/nutrition';
import { deleteEntry, saveEntry } from '../lib/store';
import { errText, fmt, Head, Icon, toast, useStore } from './kit';
import { newEntry } from './Review';
import { Dish } from './Dish';
import { When } from './When';

const ALL = TABLE.flatMap((x) => x[1]), food = (n: string) => (FOODS.find((f) => f.name === n) ?? DISHES.find((f) => f.name === n))!;

export function Table({ date: start, onBack, onDone }: { date: string; onBack: () => void; onDone: (d: string) => void }) {
  const { settings: { cup } } = useStore(), [tab, setTab] = useState(0), [took, setTook] = useState<Record<string, number>>({}), [date, setDate] = useState(start), [meals, setMeals] = useState<Meal[]>(['party']), [busy, setBusy] = useState(false);
  const put = (n: string, d: number) => setTook((x) => ({ ...x, [n]: Math.max(0, Math.min(30, (x[n] ?? 0) + d)) })), mine = ALL.filter((t) => took[t.food]);
  const items: Item[] = mine.map((t) => ({ name: t.food, grams: (t.g || cup) * took[t.food], per100: food(t.food).per100 })), kcal = items.reduce((s, i) => s + (i.per100.kcal * i.grams) / 100, 0);
  const save = async () => {
    if (busy) return; setBusy(true);
    const e = { ...newEntry(date, 'Общий стол', items, 'Общий стол'), meal: meals[0] };
    try { await saveEntry(e); toast('Записано в дневник', () => { deleteEntry(e.id).catch((x) => toast(errText(x))); }); onDone(date); } catch (x) { toast(errText(x)); setBusy(false); }
  };
  return <main class="review dast"><Head title="Общий стол" onBack={onBack} />
    <p class="sub">Касайтесь того, что взяли.</p>
    <div class="chips">{TABLE.map(([n], i) => <button type="button" key={n} aria-pressed={tab === i} onClick={() => setTab(i)}>{n}</button>)}</div>
    <div class="cloth"><div>{TABLE[tab][1].map((t) => <button type="button" key={t.food} aria-label={`${t.label}, ${t.unit}`} onClick={() => { put(t.food, 1); navigator.vibrate?.(15); }}><Dish t={t} />{took[t.food] > 0 && <em key={took[t.food]}>{took[t.food]}</em>}<b>{t.label}</b><small>{t.unit}</small></button>)}</div></div>
    {mine.length > 0 && <section><h2>Вы взяли<span>{fmt(items.reduce((s, i) => s + (isDrink(i) ? 0 : i.grams), 0))} г</span></h2><div class="chips took">{mine.map((t) => <button type="button" key={t.food} aria-label={`Меньше: ${t.label}`} onClick={() => put(t.food, -1)}>{t.label} × {took[t.food]}<Icon n="minus" /></button>)}</div></section>}
    <When date={date} meals={meals} can={false} onDate={setDate} onMeals={setMeals} />
    <div class="bar"><button type="button" class="btn wide" disabled={!mine.length || busy} onClick={save}>{mine.length ? `Записать · ${fmt(kcal)} ккал` : 'Выберите, что взяли'}</button></div></main>;
}
