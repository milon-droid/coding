import { useRef, useState } from 'preact/hooks';
import { FOODS } from '../data/foods';
import { analyze, eatenShare, hasLlm } from '../lib/ai';
import { readPhoto, thumb, toPhoto } from '../lib/files';
import type { Good } from '../lib/goods';
import { addsOf, blend, drinkTitle, isSandwich, mixed, mixOf, sandwich, shareOf, TOPS, topsOf, type Add } from '../lib/mix';
import type { Guess, Spot } from '../lib/offline';
import { dayKey, itemMacro, itemsMacro, kcalRange, density, isAlco, isDrink, plural, mealByHour, scale, unit, suspicious, usualGrams, type Entry, type Food, type Item, type Meal } from '../lib/nutrition';
import { chips, count, HOW, next, partOf, partsOf, piecesOf, say, tiny, word } from '../lib/portion';
import { eatenNow, forecast, goalOn, plansOn } from '../lib/plan';
import { deleteEntry, saveEntry, state } from '../lib/store';
import { Fit } from './Fit';
import { Pic } from './Dish';
import { Find } from './Find';
import { FoodSearch } from './FoodSearch';
import { chime, Phone, phone } from '../lib/native';
import { Bar, Step, errText, fmt, Head, Icon, IconBtn, Night, Num, toast, useBack } from './kit';
import { dayTitle } from './Today';
import { When } from './When';

const CHEESE = FOODS.filter((f) => /^Сыр /.test(f.name)), PCT = /\s*(\d+(?:[.,]\d)?%|обезжиренный)$/, kin = (n: string) => n.replace(PCT, '');
const fats = (name: string): Food[] => { const k = kin(name), l = /^(Сметана|Творог|Йогурт греческий|Молоко|Кефир|Сливки)$/.test(k) ? FOODS.filter((f) => kin(f.name) === k) : []; return l.some((f) => f.name === name) ? l.sort((a, b) => parseFloat(fat(a.name).replace(',', '.')) - parseFloat(fat(b.name).replace(',', '.'))) : []; };
const fat = (name: string) => name.match(PCT)?.[1].replace('обезжиренный', '0%') ?? '2%';

export interface Draft { entry: Entry; saved?: boolean; guesses?: Guess[]; goods?: Food[]; text?: string; vec?: string; learn?: boolean; comment?: string; full?: string;
  /** Где на снимке лежат куски, в долях ширины и высоты. */
  dots?: [number, number][];
  /** Сколько места на тарелке занимает мясо. */
  meat?: number;
  /** На снимке несколько разных блюд: человек сам выбирает, что ел. */
  spots?: (Pick<Spot, 'box' | 'dots' | 'meat'> & { guesses: Guess[]; goods?: Food[]; item?: Item; unsure?: boolean })[] }

export function newEntry(date: string, title: string, items: Item[], source: string, photo?: string): Entry {
  const now = new Date();
  return { id: crypto.randomUUID(), date, time: now.getTime(), meal: mealByHour(now.getHours()), title, items, eaten: 1, source, photo };
}
/** Блюдо с вашей обычной порцией, а если её ещё нет — со средней и честным разбросом. Куски с фото считаем поштучно. */
export function dishItem(f: Food, seen = 0, meat?: number): Item {
  if (isSandwich(f.name)) return { ...foodItem(f), ...sandwich(topsOf(f.name), Math.max(1, seen)), name: f.name, ...(seen > 1 ? { seen } : {}) };
  const pc = piecesOf(f.name); if (pc && seen > 1) return { name: f.name, grams: Math.round(pc.g * seen), per100: f.per100, seen };
  const mine = usualGrams(state.entries, f.name), m = mixOf(f.name), to = m && (meat === undefined ? m.has : shareOf(m, meat)), part = m ? { mix: to!, per100: blend(f.per100, m, m.has, to!) } : {};
  const g = pc?.kind === 'шт' ? pc.g * Math.max(1, Math.round(f.portion / pc.g)) : f.portion; // целыми штуками
  return mine ? { ...foodItem(f), grams: mine, ...part } : { ...foodItem(f), grams: Math.round(g), min: Math.round(g * 0.65), max: Math.round(g * 1.45), ...part };
}
const spotItem = (s: NonNullable<Draft['spots']>[number], at: number): Item => ({ ...(s.item ?? (s.goods ? foodItem(s.goods[0]) : dishItem(s.guesses[0].food, s.dots.length, s.meat))), at });
const spotName = (s: NonNullable<Draft['spots']>[number]) => s.item?.name ?? s.goods?.[0].name ?? s.guesses[0].food.name;
const titleOf = (l: Item[]) => { const n = [...new Set(l.map((x) => x.name))]; return n.length > 3 ? `${n.slice(0, 2).join(', ')} и ещё ${n.length - 2}` : n.join(', '); };
/** Чем считали эту еду в прошлый раз: пять ложек салата так и предложим. */
const lastWay = (name: string) => { let t = 0, x: Item | undefined; for (const e of state.entries) for (const i of e.items) if (i.name === name && i.by && e.time > t) { t = e.time; x = i; } return x; };
export const foodItem = (f: Food): Item => { const last = lastWay(f.name); if (last) return { name: f.name, grams: last.grams, per100: f.per100, by: last.by, ...(last.one ? { one: last.one } : {}) }; const whole = (f as Partial<Good>).whole, one = whole || (f as { one?: number }).one; return { name: f.name, grams: whole ? partOf(f.name, whole)?.g ?? f.portion : f.portion, per100: f.per100, ...(one ? { one } : {}) }; };

export function Review({ draft, onBack, onDone }: { draft: Draft; onBack: (lost?: Draft) => void; onDone: (date?: string) => void }) {
  const [e, setE] = useState(draft.entry), [open, setOpen] = useState<number | null>(draft.entry.items.length === 1 ? 0 : null);
  const [adding, setAdding] = useState(false), [net, setNet] = useState(false), [picked, setPicked] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [comment, setComment] = useState(draft.comment ?? '');
  const [meals, setMeals] = useState<Meal[]>([draft.entry.meal]), saving = useRef(false), cup = state.settings.cup;
  const after = useRef<HTMLInputElement>(null), ai = hasLlm(state.settings);
  const [again, setAgain] = useState(false), spots = again ? undefined : draft.spots, [at, setAt] = useState<number | null>(null), named = useRef(!!draft.saved), swapAt = useRef<number | null>(null), spot = at === null ? undefined : spots?.[at];
  const patch = (p: Partial<Entry>) => setE((x) => ({ ...x, ...p }));
  const setItem = (n: number, p: Partial<Item>) => patch({ items: e.items.map((it, i) => (i === n ? { ...it, ...p } : it)) });
  // Вес задан человеком — неопределённости больше нет.
  const setGrams = (n: number, g: number) => setItem(n, { grams: g < 20 ? Math.max(0.5, Math.round(g * 10) / 10) : Math.min(5000, Math.round(g)), min: undefined, max: undefined });
  // Обычная порция блюда — та, с которой оно попало на экран.
  const first = useRef<Record<string, number>>({}), base = (it: Item) => (first.current[it.name] ??= it.grams);
  const all = itemsMacro(e.items), m = scale(all, e.eaten), [lo, hi] = kcalRange(e.items).map((x) => x * e.eaten);
  const wide = hi - lo > Math.max(20, m.kcal * 0.08);

  /** План или уже съеденное. Итог дня с этой едой: лишнее видно до записи. */
  const plan = !!e.plan, day = [...state.entries.filter((x) => x.date === e.date), ...(plan ? plansOn(state, e.date) : [])].filter((x) => x.id !== e.id), goal = goalOn(state, e.date);
  const fit = forecast([...day, ...meals.map((meal) => ({ ...e, meal, title: e.title || e.items[0]?.name || 'Еда' }))], goal), more = !!fit.over && !!e.items.length && itemsMacro(e.items)[fit.over.k] * e.eaten > 1;

  const save = async (eat = false) => {
    if (saving.current) return; saving.current = true;
    const title = e.title.trim() || e.items[0]?.name || 'Еда', fixed = draft.vec && (draft.learn || picked && picked === title && !draft.goods?.some((g) => g.name === title) || title !== (draft.goods?.[0] ?? draft.guesses?.[0].food)?.name);
    try { for (const [n, meal] of meals.entries()) await saveEntry({ ...(eat ? eatenNow(e) : e), items: e.items.map(({ at: _, ...x }) => x), id: n ? crypto.randomUUID() : e.id, meal, title, ...(fixed && !n ? { vec: draft.vec } : {}) }); chime('saved'); toast(eat ? 'Записано в дневник' : plan ? (draft.saved ? 'План сохранён' : 'Добавлено в план') : draft.saved ? 'Изменения сохранены' : 'Записано в дневник'); onDone(e.date); } catch (x) { saving.current = false; toast(errText(x)); }
  };
  const remove = async () => {
    try { await deleteEntry(e.id); onDone(draft.entry.date); toast('Запись удалена', () => { saveEntry(draft.entry).catch((x) => toast(errText(x))); }); } catch (x) { toast(errText(x)); }
  };
  const refine = async () => {
    setBusy('Пересчитываю');
    try {
      const src = draft.full ?? e.photo;
      const r = await analyze(state.settings, { mode: src ? 'meal' : 'text', photos: src ? [toPhoto(src)] : [], note: `${src ? '' : e.items.map((i) => `${i.name} ${i.grams} г`).join(', ') + '. '}${note}` });
      patch({ title: r.title, items: r.items }); setAgain(true); setAt(null); setComment(r.comment); setNote(''); setOpen(null);
    } catch (x) { toast(errText(x)); }
    setBusy('');
  };
  const leftovers = async (f?: File) => {
    if (!f || !e.photo) return;
    setBusy('Сравниваю тарелки');
    try { const share = await eatenShare(state.settings, toPhoto(draft.full ?? e.photo), await readPhoto(f)); patch({ eaten: Math.round(share * 20) / 20 }); toast(`Съедено примерно ${Math.round(share * 100)}%`); } catch (x) { toast(errText(x)); }
    setBusy('');
  };

  // Несколько блюд на снимке: касание добавляет блюдо и приближает его, ещё одно касание отдаляет.
  const setItems = (items: Item[]) => patch({ items, ...(named.current ? {} : { title: titleOf(items) }) });
  const focus = (i: number) => {
    if (at === i) { setAt(null); return; }
    if (spots![i].unsure && !taken(i)) { setAt(i); setOpen(null); return; } // не узнали: пусть выберет сам
    const n = e.items.findIndex((x) => x.at === i); setAt(i); setOpen(n < 0 ? e.items.length : n); if (n < 0) setItems([...e.items, spotItem(spots![i], i)]);
  };
  const reSpot = (i: number, it: Item) => setItems(!taken(i) ? [...e.items, { ...it, at: i }] : e.items.map((x) => (x.at === i ? { ...it, at: i } : x)));
  const taken = (i: number) => e.items.find((x) => x.at === i);
  /** Штуки, ломтики, батончик: чем удобно считать. Напитки считаем бокалами. */
  const part = (it: Item) => (isDrink(it) ? undefined : it.pc ? { g: it.pc, kind: 'шт' as const } : ((l) => { const x = l.find((w) => w.kind === it.by) ?? l[0]; return x?.kind === 'порция' ? undefined : x; })(partsOf(it.name, it.one)));
  /** Сколько штук: одну еду считаем сразу под калориями, чтобы число было на виду. */
  const solo = e.items.length === 1 && !!e.items[0] && !!piecesOf(e.items[0].name) && !!part(e.items[0]);
  const counter = (n: number) => { const it = e.items[n], p = part(it)!, have = count(it.grams, p.g), set = (k: number) => setGrams(n, k * p.g), small = tiny(p); return <Step label="Сколько" unit={word(have, p.kind)} value={say(have)} low={have <= (small ? 1 : 0.25)} onMinus={() => set(next(have, false, small))} onPlus={() => set(next(have, true, small))} />; };
  /** Другая жирность или другой сыр: меняем продукт, а количество остаётся. */
  const turn = (n: number, f: Food) => patch({ items: e.items.map((it, i) => (i === n ? { ...it, name: f.name, per100: f.per100 } : it)), ...(e.title === e.items[n].name ? { title: f.name } : {}) });
  /** Мёд, сахар или молоко к чаю: k ложек, ноль убирает. */
  const pour = (n: number, a: Add, k: number) => {
    const tea = e.items[n], all = addsOf(tea.name), used = (l: Item[]) => all.filter((x) => l.some((i) => i.name === x[0])), i = e.items.findIndex((x, j) => j !== n && x.name === a[0]), grams = k * a[2];
    const items = i < 0 ? [...e.items, { ...foodItem(FOODS.find((f) => f.name === a[0])!), by: undefined, grams }] : k ? e.items.map((x, j) => (j === i ? { ...x, grams } : x)) : e.items.filter((_, j) => j !== i);
    patch({ items, ...(e.title === drinkTitle(tea.name, used(e.items)) ? { title: drinkTitle(tea.name, used(items)) } : {}) }); if (!k && i >= 0 && i < n) setOpen(n - 1);
  };
  const whole = (name: string) => (draft.goods?.find((g) => g.name === name) as Partial<Good> | undefined)?.whole ?? 0;
  // Поправили и случайно вышли: правки можно вернуть.
  const leave = () => onBack(e !== draft.entry ? { ...draft, entry: e } : undefined);
  useBack(e !== draft.entry, leave);
  useBack(net || adding, () => { setNet(false); setAdding(false); });
  /** Объём камерой: ARCore ставит на стол рамку, а вес получаем через плотность еды. */
  const measure = async (n: number) => { try { const { ml } = await Phone.measure({ title: e.items[n].name }); if (ml) { setGrams(n, ml * (isDrink(e.items[n]) ? 1 : density(e.items[n].name))); toast(`Объём около ${fmt(ml)} мл`); } } catch (x) { toast(errText(x)); } };
  const swap = (f: Food, source?: string, note?: string) => { patch({ title: f.name, items: [foodItem(f)], ...(source ? { source } : {}) }); setPicked(f.name); if (note !== undefined) setComment(note); setOpen(0); };
  if (net) return <Find photo={draft.full ?? e.photo} text={draft.text || (draft.goods ? '' : e.title)} onBack={() => setNet(false)} onPick={(f, s, n) => { swap(f, s, n); setNet(false); }} />;
  if (adding) return <FoodSearch title="Добавить продукт" onBack={() => { swapAt.current = null; setAdding(false); }} onPick={(f) => { if (swapAt.current !== null) reSpot(swapAt.current, dishItem(f)); else if (spots) setItems([...e.items, foodItem(f)]); else patch({ items: [...e.items, foodItem(f)] }); swapAt.current = null; setAdding(false); }} />;
  return (
    <main class={(spots || draft.guesses) && !e.items.length ? 'review blank' : 'review'}>
      <Head title={plan ? 'План' : draft.saved ? 'Запись' : 'Проверьте'} onBack={leave}>
        <IconBtn n="star" fill={e.fav} label={e.fav ? 'Убрать из избранного' : 'В избранное'} onClick={() => patch({ fav: !e.fav })} />
        {draft.saved && <IconBtn n="trash" label="Удалить запись" onClick={remove} />}
      </Head>
      {!e.photo && e.items.length > 0 && <div class="pics">{[...new Set(e.items.map((x) => x.name))].slice(0, 4).map((x, i) => <Pic key={x + i} name={x} big />)}</div>}
      {e.photo && (spots || (draft.dots && e.items.some((i) => i.seen)) ? <Shot src={draft.full ?? e.photo} spots={spots} at={at} taken={(i) => !!taken(i)} dots={spots ? (spot && taken(at!)?.seen ? spot.dots : []) : draft.dots!} onSpot={focus} /> : <img class="shot" src={draft.full ?? e.photo} alt="Фото блюда" />)}
      {spots && <section class="spots"><h2>{e.items.length ? 'На фото' : spots.some((s) => !s.unsure) ? 'Нажмите на то, что ели' : 'Что это за еда?'}</h2><div class="chips">{spots.map((s, i) => s.unsure && !taken(i) ? null : <button type="button" key={i} class={taken(i) ? 'got' : ''} aria-pressed={at === i} onClick={() => focus(i)}>{taken(i) && <Icon n="check" />}{taken(i)?.name ?? spotName(s)}</button>)}
        {spots.filter((s, i) => !s.unsure && !taken(i)).length > 1 && <button type="button" class="all" onClick={() => { setAt(null); setOpen(null); setItems([...e.items, ...spots.map(spotItem).filter((_, i) => !spots[i].unsure && !taken(i))]); }}>Всё сразу</button>}</div>
        {at === null && spots.some((s, i) => s.unsure && !taken(i)) && <p class="sub">Где «?», нажмите на фото и выберите, что это.</p>}</section>}
      {!plan && !draft.saved && e.date === dayKey() && meals[0] === draft.entry.meal && !e.items.every(isDrink) && <Night />}
      <section class="total"><input id="title" class="title" aria-label="Название" maxLength={80} value={e.title} onInput={(x) => { named.current = true; patch({ title: x.currentTarget.value }); }} />
        <p class="big">{fmt(m.kcal)}<small> ккал</small></p>
        {wide && <p class="sub">может быть от {fmt(lo)} до {fmt(hi)}</p>}
        <p class="pfc"><span>Белки <b>{fmt(m.p)}</b></span><span>Жиры <b>{fmt(m.f)}</b></span><span>Углеводы <b>{fmt(m.c)}</b></span></p>
        {solo && <div class="count"><span>{e.items[0].seen ? 'На фото' : plan ? 'Сколько' : 'Сколько съели'}</span>{counter(0)}</div>}
        {comment && <p class="note">{comment}</p>}</section>

      {draft.guesses && <section><h2>{e.items.length ? 'Что на фото?' : 'Не уверен. Что это?'}</h2><div class="chips">{draft.guesses.map((g) => <button type="button" key={g.food.name} aria-pressed={e.title === g.food.name} onClick={() => { patch({ title: g.food.name, items: [dishItem(g.food, draft.dots?.length, draft.meat), ...(isDrink(g.food) ? e.items.slice(1).filter((x) => addsOf(g.food.name).some((a) => a[0] === x.name)) : [])] }); setOpen(0); }}>{g.food.name}</button>)}<button type="button" onClick={() => { patch({ items: [], title: '' }); setAdding(true); }}>Другое</button></div></section>}
      {draft.goods && <section><h2>Какой это товар?</h2><div class="list pick">{draft.goods.map((g) => <button type="button" class="entry" key={g.name} aria-pressed={(picked || draft.goods![0].name) === g.name} onClick={() => swap(g, 'База товаров', '')}><Pic name={g.name} pack /><span class="grow"><b>{g.name}</b><small>белки {fmt(g.per100.p)}, жиры {fmt(g.per100.f)}, углеводы {fmt(g.per100.c)}</small></span><strong>{fmt(g.per100.kcal)}<small> на 100 г</small></strong></button>)}</div>
        <div class="row"><button type="button" class="btn ghost" onClick={() => { patch({ items: [], title: '' }); setAdding(true); }}>Найти по названию</button><button type="button" class="btn ghost" onClick={() => setNet(true)}><Icon n="search" />Искать в интернете</button></div></section>}
      {draft.guesses && !draft.goods && <button type="button" class="btn ghost wide" onClick={() => setNet(true)}><Icon n="search" />Это товар в упаковке</button>}

      {spot && (taken(at!) || spot.unsure) && !spot.item && <section><h2>Что это?</h2><div class="chips">{(spot.goods ? spot.goods.slice(0, 5) : spot.guesses.slice(0, 5).map((g) => g.food)).map((f) => <button type="button" key={f.name} aria-pressed={taken(at!)?.name === f.name} onClick={() => reSpot(at!, spot.goods ? foodItem(f) : dishItem(f, spot.dots.length, spot.meat))}>{f.name}</button>)}<button type="button" onClick={() => { swapAt.current = at; setAdding(true); }}>Другое</button></div></section>}
      <section class="items"><h2>Состав</h2>
        {e.items.map((it, n) => (
          <div class="item" key={n}>
            <button type="button" class="item-h" aria-expanded={open === n} onClick={() => { setOpen(open === n ? null : n); if (spots) setAt(open === n || it.at === undefined ? null : it.at); }}>{e.items.length > 1 && <Pic name={it.name} />}<span class="grow"><b>{it.name}</b><small>{part(it) ? `${say(count(it.grams, part(it)!.g))} ${word(count(it.grams, part(it)!.g), part(it)!.kind)}, ` : ''}{it.grams < 20 ? it.grams.toLocaleString('ru-RU') : fmt(it.grams)} {unit(it)}{suspicious(it.per100) && !isAlco(it.name) ? ', проверьте цифры' : ''}</small></span><strong>{fmt(itemMacro(it).kcal)}</strong></button>
            {open === n && <div class="edit">
              {!part(it) && <div class="grams"><IconBtn n="minus" label="Меньше" onClick={() => setGrams(n, it.grams - (it.grams > 100 ? 10 : 5))} />
                <input type="range" aria-label="Вес" min="5" max={Math.max(500, Math.ceil(it.grams / 100) * 150)} step="5" value={it.grams} onInput={(x) => setGrams(n, +x.currentTarget.value)} />
                <IconBtn n="plus" label="Больше" onClick={() => setGrams(n, it.grams + (it.grams >= 100 ? 10 : 5))} /></div>}
              {fats(it.name).length > 1 && <div class="chips small ways" role="group" aria-label="Жирность">{fats(it.name).map((f) => <button type="button" key={f.name} aria-pressed={f.name === it.name} onClick={() => turn(n, f)}>{fat(f.name)}</button>)}</div>}
              {mixOf(it.name) && <Mixer it={it} seen={(it.at === undefined ? draft.meat : spots?.[it.at]?.meat) !== undefined} onSet={(k) => setItem(n, mixed(it, k))} />}
              {isSandwich(it.name) && <div class="tops"><p class="sub">Что на хлебе</p><div class="chips small" role="group" aria-label="Что на хлебе">{TOPS.map(([l], i) => { const have = topsOf(it.name), on = have.includes(i); return <button type="button" key={l} aria-pressed={on} onClick={() => { const q = sandwich(on ? have.filter((x) => x !== i) : [...have, i].sort((a, b) => a - b), it.grams / (it.pc ?? part(it)!.g)); patch({ items: e.items.map((x, k) => (k === n ? { ...x, ...q } : x)), ...(e.title === it.name ? { title: q.name } : {}) }); }}>{l}</button>; })}</div></div>}
              {/^Сыр /.test(it.name) && CHEESE.some((f) => f.name === it.name) && <label class="field" for={`c${n}`}><span>Какой сыр</span><select id={`c${n}`} value={it.name} onChange={(x) => turn(n, CHEESE.find((f) => f.name === x.currentTarget.value)!)}>{CHEESE.map((f) => <option key={f.name} value={f.name}>{f.name.slice(4)}</option>)}</select></label>}
              {((ways) => ways.length > 1 && !it.pc && !isDrink(it) && <div class="chips ways" role="group" aria-label="Чем считать">{ways.map((w) => { const on = w.kind === (part(it)?.kind ?? 'порция'); return <button type="button" key={w.kind} aria-pressed={on} onClick={() => { if (!on) setItem(n, { by: w.kind, grams: w.g ? Math.round(w.g * (tiny(w) ? 5 : ways[0].kind === 'порция' ? 3 : 1) * 10) / 10 : base(it), min: undefined, max: undefined }); }}>{HOW[w.kind]}</button>; })}</div>)(partsOf(it.name, it.one))}
              {isDrink(it) ? <div class="chips">{[0.5, 1, 2, 3].map((k) => <button type="button" key={k} aria-pressed={it.grams === cup * k} onClick={() => setGrams(n, cup * k)}>{k === 0.5 ? '½' : k} {k > 1 ? 'бокала' : k < 1 ? 'бокала' : 'бокал'}</button>)}</div> : !part(it) && (draft.goods || picked) && <div class="chips">{[...new Set([30, 50, 100, ...(e.items.length === 1 ? [whole(it.name) || it.grams] : [])])].sort((a, b) => a - b).map((g) => <button type="button" key={g} aria-pressed={it.grams === g} onClick={() => setGrams(n, g)}>{g} г{g === whole(it.name) ? ', упаковка' : ''}</button>)}</div>}
              {isDrink(it) && !draft.goods && ((adds) => adds.length > 0 && <div class="tops"><p class="sub">Добавки</p><div class="chips small" role="group" aria-label="Добавки">{adds.map(([a, g]) => <button type="button" key={a[0]} aria-pressed={g > 0} onClick={() => pour(n, a, g ? 0 : 1)}>{a[1]}</button>)}</div>
                {adds.filter((x) => x[1]).map(([a, g]) => { const k = Math.max(1, Math.round(g / a[2])); return <div class="put" key={a[0]}><b>{a[1]}</b><Step value={k} label={a[1]} unit={plural(k, ...a[3])} onMinus={() => pour(n, a, k - 1)} onPlus={() => pour(n, a, Math.min(20, k + 1))} /></div>; })}</div>)(addsOf(it.name).map((a) => [a, e.items.find((x, j) => j !== n && x.name === a[0])?.grams ?? 0] as const))}
              {!!it.seen && !solo && part(it) && <p class="seen-n">На фото <b>{it.seen} {word(it.seen, part(it)!.kind)}</b>. Сколько съели?</p>}
              {part(it) ? (() => { const p = part(it)!, have = count(it.grams, p.g), set = (k: number) => setGrams(n, k * p.g); return <>{!solo && counter(n)}<div class="chips pieces">{chips(p).map((k) => <button type="button" key={k} aria-pressed={Math.abs(have - k) < 0.01} aria-label={`${say(k)} ${word(k, p.kind)}`} onClick={() => set(k)}>{say(k)}</button>)}</div></>; })()
                : !isDrink(it) && !draft.goods && !picked && (<div class="chips pieces">{([['Маленькая', 0.7], ['Обычная', 1], ['Большая', 1.4]] as const).map(([l, k]) => <button type="button" key={l} aria-pressed={it.grams === Math.round(base(it) * k)} onClick={() => setGrams(n, Math.round(base(it) * k))}>{l}</button>)}</div>)}
              {phone && !isDrink(it) && <button type="button" class="btn ghost wide" onClick={() => measure(n)}><Icon n="cube" />Измерить камерой, бета</button>}
              <div class="grid"><Num id={`g${n}`} label={isDrink(it) ? 'Объём' : 'Вес'} unit={unit(it)} min={0.5} max={5000} step={0.1} value={it.grams} onSet={(v) => setGrams(n, v)} />
                <Num id={`k${n}`} label="Ккал на 100 г" min={0} max={900} value={Math.round(it.per100.kcal)} onSet={(v) => setItem(n, { per100: { ...it.per100, kcal: v } })} />
                {([['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы']] as const).map(([k, l]) => <Num key={k} id={k + n} label={l} unit="г" step={0.1} min={0} max={100} value={+it.per100[k].toFixed(1)} onSet={(v) => setItem(n, { per100: { ...it.per100, [k]: v } })} />)}
                <button type="button" class="btn ghost danger" onClick={() => { (spots ? setItems : (items: Item[]) => patch({ items }))(e.items.filter((_, i) => i !== n)); setOpen(null); setAt(null); }}>Убрать</button></div>
            </div>}
          </div>))}
        <button type="button" class="btn ghost wide" onClick={() => setAdding(true)}><Icon n="plus" />Добавить продукт</button></section>

      {ai && e.source !== 'Штрихкод' && <section><details><summary>Уточнить словами для ИИ</summary><label class="field" for="note"><span>Например: жарили на масле, соус отдельно</span><textarea id="note" rows={2} maxLength={500} value={note} onInput={(x) => setNote(x.currentTarget.value)} /></label>
        <button type="button" class="btn ghost" disabled={!note.trim() || !!busy} onClick={refine}>Пересчитать</button></details></section>}

      {!plan && (e.items.length !== 1 || !part(e.items[0]) || e.eaten !== 1 || !!e.photo) && <section class="ate"><h2>Съели</h2><div class="chips">{[0.25, 1 / 3, 0.5, 0.75, 1].map((v) => <button type="button" key={v} aria-pressed={e.eaten === v} onClick={() => patch({ eaten: v })}>{v === 1 ? 'Всё' : say(v)}</button>)}
        {![0.25, 1 / 3, 0.5, 0.75, 1].includes(e.eaten) && <button type="button" aria-pressed="true">{Math.round(e.eaten * 100)}%</button>}
        {ai && e.photo && <button type="button" onClick={() => after.current!.click()}><Icon n="camera" />Снять остатки</button>}</div>
        <input ref={after} id="after" type="file" accept="image/*" capture="environment" hidden onChange={(x) => { leftovers(x.currentTarget.files?.[0]); x.currentTarget.value = ''; }} /></section>}

      {(plan || more) && e.items.length > 0 && <Fit title={`${dayTitle(e.date)}, всего за день`} sum={fit.sum} goal={goal} over={more ? fit.over : undefined} />}
      <When plan={plan} date={e.date} meals={meals} can={!draft.saved} onDate={(date) => patch({ date })} onMeals={setMeals} />
      <p class="src">Источник: {e.source}</p>
      <Bar><button type="button" class="btn wide" disabled={!e.items.length || !!busy} onClick={() => save()}>{busy ? <><i class="spin" />{busy}</> : draft.saved ? 'Сохранить' : plan ? 'Добавить в план' : 'Записать в дневник'}</button>
        {plan && draft.saved && e.date <= dayKey() && <button type="button" class="btn ghost wide" disabled={!e.items.length} onClick={() => save(true)}><Icon n="check" />Съел</button>}</Bar>
    </main>
  );
}

/** Снимок, на котором видно, что где лежит. Выбранная еда приближается. */
function Shot({ src, spots, at, dots, taken, onSpot }: { src: string; spots?: Draft['spots']; at: number | null; dots: [number, number][]; taken: (i: number) => boolean; onSpot: (i: number) => void }) {
  const b = at === null ? undefined : spots?.[at].box, k = b ? Math.min(4, Math.max(1, 0.82 / Math.max(b[2], b[3]))) : 1, move = (c: number) => Math.min(0, Math.max(1 - k, 0.5 - c * k)) * 100;
  return <div class="shot dots"><span><div class="zoom" style={{ transform: b ? `translate(${move(b[0])}%, ${move(b[1])}%) scale(${k})` : 'none', '--k': k }}><img src={src} alt="Фото еды" />
    {spots?.map((s, i) => <button type="button" key={i} class={`mark${taken(i) ? ' got' : s.unsure ? ' ask' : ''}`} hidden={at !== null && at !== i} aria-label={s.unsure && !taken(i) ? 'Не узнал, выберите' : `Показать: ${spotName(s)}`} style={{ left: `${(s.box[0] - s.box[2] / 2) * 100}%`, top: `${(s.box[1] - s.box[3] / 2) * 100}%`, width: `${s.box[2] * 100}%`, height: `${s.box[3] * 100}%`, zIndex: Math.round(20 - 19 * s.box[2] * s.box[3]) }} onClick={() => onSpot(i)}>{s.unsure && !taken(i) && at === null ? '?' : ''}</button>)}
    {dots.map(([x, y], i) => <i key={i} style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>{i + 1}</i>)}</div></span></div>;
}

/** Чего на тарелке больше: мяса или гарнира. */
function Mixer({ it, seen, onSet }: { it: Item; seen: boolean; onSet: (k: number) => void }) {
  const m = mixOf(it.name)!, v = it.mix ?? m.has, d = v - m.has, more = Math.abs(d) < 0.075 ? 'как обычно' : d > 0 ? 'больше обычного' : 'меньше обычного';
  return <div class="mix"><p class="seen-n">{seen ? 'На фото: ' : ''}<b>{m.names[0].toLowerCase()} {more}</b></p>
    <input type="range" aria-label={`${m.names[0]}, доля`} min="5" max="90" step="5" value={Math.round(v * 100)} style={{ '--v': `${((v * 100 - 5) / 85) * 100}%` }} onInput={(x) => onSet(+x.currentTarget.value / 100)} />
    <div class="ends"><span><b>{m.names[0]}</b> {fmt(it.grams * v)} г</span><span>{fmt(it.grams * (1 - v))} г <b>{m.names[1]}</b></span></div></div>;
}
export { thumb };
