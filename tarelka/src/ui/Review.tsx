import { useRef, useState } from 'preact/hooks';
import { analyze, eatenShare, hasLlm } from '../lib/ai';
import { readPhoto, thumb, toPhoto } from '../lib/files';
import type { Good } from '../lib/goods';
import type { Guess } from '../lib/offline';
import { dayKey, itemMacro, itemsMacro, kcalRange, density, isAlco, isDrink, mealByHour, scale, unit, suspicious, usualGrams, type Entry, type Food, type Item, type Meal } from '../lib/nutrition';
import { chips, count, HOW, next, partOf, partsOf, say, word, type Kind } from '../lib/portion';
import { deleteEntry, saveEntry, state } from '../lib/store';
import { Pic } from './Dish';
import { Find } from './Find';
import { FoodSearch } from './FoodSearch';
import { Phone, phone } from '../lib/native';
import { Bar, Step, errText, fmt, Head, Icon, IconBtn, Night, Num, toast, useBack } from './kit';
import { When } from './When';

export interface Draft { entry: Entry; saved?: boolean; guesses?: Guess[]; goods?: Food[]; text?: string; vec?: string; learn?: boolean; comment?: string; full?: string }

export function newEntry(date: string, title: string, items: Item[], source: string, photo?: string): Entry {
  const now = new Date();
  return { id: crypto.randomUUID(), date, time: now.getTime(), meal: mealByHour(now.getHours()), title, items, eaten: 1, source, photo };
}
/** Блюдо с вашей обычной порцией, а если её ещё нет — со средней и честным разбросом. */
export function dishItem(f: Food): Item {
  const mine = usualGrams(state.entries, f.name);
  return mine ? { ...foodItem(f), grams: mine } : { ...foodItem(f), min: Math.round(f.portion * 0.65), max: Math.round(f.portion * 1.45) };
}
export const foodItem = (f: Food): Item => { const whole = (f as Partial<Good>).whole, one = whole || (f as { one?: number }).one; return { name: f.name, grams: whole ? partOf(f.name, whole)?.g ?? f.portion : f.portion, per100: f.per100, ...(one ? { one } : {}) }; };

export function Review({ draft, onBack, onDone }: { draft: Draft; onBack: (lost?: Draft) => void; onDone: (date?: string) => void }) {
  const [e, setE] = useState(draft.entry), [open, setOpen] = useState<number | null>(draft.entry.items.length === 1 ? 0 : null);
  const [adding, setAdding] = useState(false), [net, setNet] = useState(false), [picked, setPicked] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [comment, setComment] = useState(draft.comment ?? '');
  const [meals, setMeals] = useState<Meal[]>([draft.entry.meal]), saving = useRef(false), cup = state.settings.cup;
  const after = useRef<HTMLInputElement>(null), ai = hasLlm(state.settings);
  const patch = (p: Partial<Entry>) => setE((x) => ({ ...x, ...p }));
  const setItem = (n: number, p: Partial<Item>) => patch({ items: e.items.map((it, i) => (i === n ? { ...it, ...p } : it)) });
  // Вес задан человеком — неопределённости больше нет.
  const setGrams = (n: number, g: number) => setItem(n, { grams: g < 20 ? Math.max(0.5, Math.round(g * 10) / 10) : Math.min(5000, Math.round(g)), min: undefined, max: undefined });
  // Обычная порция блюда — та, с которой оно попало на экран.
  const first = useRef<Record<string, number>>({}), base = (it: Item) => (first.current[it.name] ??= it.grams);
  const all = itemsMacro(e.items), m = scale(all, e.eaten), [lo, hi] = kcalRange(e.items).map((x) => x * e.eaten);
  const wide = hi - lo > Math.max(20, m.kcal * 0.08);

  const save = async () => {
    if (saving.current) return; saving.current = true;
    const title = e.title.trim() || e.items[0]?.name || 'Еда', fixed = draft.vec && (draft.learn || picked && picked === title && !draft.goods?.some((g) => g.name === title) || title !== (draft.goods?.[0] ?? draft.guesses?.[0].food)?.name);
    try { for (const [n, meal] of meals.entries()) await saveEntry({ ...e, id: n ? crypto.randomUUID() : e.id, meal, title, ...(fixed && !n ? { vec: draft.vec } : {}) }); toast(draft.saved ? 'Изменения сохранены' : 'Записано в дневник'); onDone(e.date); } catch (x) { saving.current = false; toast(errText(x)); }
  };
  const remove = async () => {
    try { await deleteEntry(e.id); onDone(draft.entry.date); toast('Запись удалена', () => { saveEntry(draft.entry).catch((x) => toast(errText(x))); }); } catch (x) { toast(errText(x)); }
  };
  const refine = async () => {
    setBusy('Пересчитываю');
    try {
      const src = draft.full ?? e.photo;
      const r = await analyze(state.settings, { mode: src ? 'meal' : 'text', photos: src ? [toPhoto(src)] : [], note: `${src ? '' : e.items.map((i) => `${i.name} ${i.grams} г`).join(', ') + '. '}${note}` });
      patch({ title: r.title, items: r.items }); setComment(r.comment); setNote(''); setOpen(null);
    } catch (x) { toast(errText(x)); }
    setBusy('');
  };
  const leftovers = async (f?: File) => {
    if (!f || !e.photo) return;
    setBusy('Сравниваю тарелки');
    try { const share = await eatenShare(state.settings, toPhoto(draft.full ?? e.photo), await readPhoto(f)); patch({ eaten: Math.round(share * 20) / 20 }); toast(`Съедено примерно ${Math.round(share * 100)}%`); } catch (x) { toast(errText(x)); }
    setBusy('');
  };

  const [how, setHow] = useState<Record<string, Kind>>({});
  /** Штуки, ломтики, батончик: чем удобно считать. Напитки считаем бокалами. */
  const part = (it: Item) => (isDrink(it) ? undefined : ((l) => l.find((x) => x.kind === how[it.name]) ?? l[0])(partsOf(it.name, it.one)));
  const whole = (name: string) => (draft.goods?.find((g) => g.name === name) as Partial<Good> | undefined)?.whole ?? 0;
  // Поправили и случайно вышли: правки можно вернуть.
  const leave = () => onBack(e !== draft.entry ? { ...draft, entry: e } : undefined);
  useBack(e !== draft.entry, leave);
  useBack(net || adding, () => { setNet(false); setAdding(false); });
  /** Объём камерой: ARCore ставит на стол рамку, а вес получаем через плотность еды. */
  const measure = async (n: number) => { try { const { ml } = await Phone.measure({ title: e.items[n].name }); if (ml) { setGrams(n, ml * (isDrink(e.items[n]) ? 1 : density(e.items[n].name))); toast(`Объём около ${fmt(ml)} мл`); } } catch (x) { toast(errText(x)); } };
  const swap = (f: Food, source?: string, note?: string) => { patch({ title: f.name, items: [foodItem(f)], ...(source ? { source } : {}) }); setPicked(f.name); if (note !== undefined) setComment(note); setOpen(0); };
  if (net) return <Find photo={draft.full ?? e.photo} text={draft.text || (draft.goods ? '' : e.title)} onBack={() => setNet(false)} onPick={(f, s, n) => { swap(f, s, n); setNet(false); }} />;
  if (adding) return <FoodSearch title="Добавить продукт" onBack={() => setAdding(false)} onPick={(f) => { patch({ items: [...e.items, foodItem(f)] }); setAdding(false); }} />;
  return (
    <main class="review">
      <Head title={draft.saved ? 'Запись' : 'Проверьте'} onBack={leave}>
        <IconBtn n="star" fill={e.fav} label={e.fav ? 'Убрать из избранного' : 'В избранное'} onClick={() => patch({ fav: !e.fav })} />
        {draft.saved && <IconBtn n="trash" label="Удалить запись" onClick={remove} />}
      </Head>
      {!e.photo && e.items.length > 0 && <div class="pics">{[...new Set(e.items.map((x) => x.name))].slice(0, 4).map((x, i) => <Pic key={x + i} name={x} big />)}</div>}
      {e.photo && <img class="shot" src={draft.full ?? e.photo} alt="Фото блюда" />}
      {!draft.saved && e.date === dayKey() && meals[0] === draft.entry.meal && !e.items.every(isDrink) && <Night />}
      <section class="total"><input id="title" class="title" aria-label="Название" maxLength={80} value={e.title} onInput={(x) => patch({ title: x.currentTarget.value })} />
        <p class="big">{fmt(m.kcal)}<small> ккал</small></p>
        {wide && <p class="sub">может быть от {fmt(lo)} до {fmt(hi)}</p>}
        <p class="pfc"><span>Белки <b>{fmt(m.p)}</b></span><span>Жиры <b>{fmt(m.f)}</b></span><span>Углеводы <b>{fmt(m.c)}</b></span></p>
        {comment && <p class="note">{comment}</p>}</section>

      {draft.guesses && <section><h2>Что на фото?</h2><div class="chips">{draft.guesses.map((g) => <button type="button" key={g.food.name} aria-pressed={e.title === g.food.name} onClick={() => { patch({ title: g.food.name, items: [dishItem(g.food)] }); setOpen(0); }}>{g.food.name}</button>)}<button type="button" onClick={() => { patch({ items: [], title: '' }); setAdding(true); }}>Другое</button></div></section>}
      {draft.goods && <section><h2>Какой это товар?</h2><div class="list pick">{draft.goods.map((g) => <button type="button" class="entry" key={g.name} aria-pressed={(picked || draft.goods![0].name) === g.name} onClick={() => swap(g, 'База товаров', '')}><Pic name={g.name} pack /><span class="grow"><b>{g.name}</b><small>белки {fmt(g.per100.p)}, жиры {fmt(g.per100.f)}, углеводы {fmt(g.per100.c)}</small></span><strong>{fmt(g.per100.kcal)}<small> на 100 г</small></strong></button>)}</div>
        <div class="row"><button type="button" class="btn ghost" onClick={() => { patch({ items: [], title: '' }); setAdding(true); }}>Найти по названию</button><button type="button" class="btn ghost" onClick={() => setNet(true)}><Icon n="search" />Искать в интернете</button></div></section>}
      {draft.guesses && !draft.goods && <button type="button" class="btn ghost wide" onClick={() => setNet(true)}><Icon n="search" />Это товар в упаковке</button>}

      <section class="items"><h2>Состав</h2>
        {e.items.map((it, n) => (
          <div class="item" key={n}>
            <button type="button" class="item-h" aria-expanded={open === n} onClick={() => setOpen(open === n ? null : n)}>{e.items.length > 1 && <Pic name={it.name} />}<span class="grow"><b>{it.name}</b><small>{part(it) ? `${say(count(it.grams, part(it)!.g))} ${word(count(it.grams, part(it)!.g), part(it)!.kind)}, ` : ''}{it.grams < 20 ? it.grams.toLocaleString('ru-RU') : fmt(it.grams)} {unit(it)}{suspicious(it.per100) && !isAlco(it.name) ? ', проверьте цифры' : ''}</small></span><strong>{fmt(itemMacro(it).kcal)}</strong></button>
            {open === n && <div class="edit">
              {!part(it) && <div class="grams"><IconBtn n="minus" label="Меньше" onClick={() => setGrams(n, it.grams - (it.grams > 100 ? 10 : 5))} />
                <input type="range" aria-label="Вес" min="5" max={Math.max(500, Math.ceil(it.grams / 100) * 150)} step="5" value={it.grams} onInput={(x) => setGrams(n, +x.currentTarget.value)} />
                <IconBtn n="plus" label="Больше" onClick={() => setGrams(n, it.grams + (it.grams >= 100 ? 10 : 5))} /></div>}
              {isDrink(it) ? <div class="chips">{[0.5, 1, 2, 3].map((k) => <button type="button" key={k} aria-pressed={it.grams === cup * k} onClick={() => setGrams(n, cup * k)}>{k === 0.5 ? '½' : k} {k > 1 ? 'бокала' : k < 1 ? 'бокала' : 'бокал'}</button>)}</div> : !part(it) && (draft.goods || picked) && <div class="chips">{[...new Set([30, 50, 100, ...(e.items.length === 1 ? [whole(it.name) || it.grams] : [])])].sort((a, b) => a - b).map((g) => <button type="button" key={g} aria-pressed={it.grams === g} onClick={() => setGrams(n, g)}>{g} г{g === whole(it.name) ? ', упаковка' : ''}</button>)}</div>}
              {part(it) ? (() => { const p = part(it)!, have = count(it.grams, p.g), set = (k: number) => setGrams(n, k * p.g), small = p.g < 9 && p.kind !== 'чайная'; const ways = partsOf(it.name, it.one); return <>{ways.length > 1 && <div class="chips ways">{ways.map((w) => <button type="button" key={w.kind} aria-pressed={w.kind === p.kind} onClick={() => { setHow({ ...how, [it.name]: w.kind }); setGrams(n, w.g * (w.g < 9 ? 5 : 1)); }}>{HOW[w.kind]}</button>)}</div>}<Step label="Сколько" unit={word(have, p.kind)} value={say(have)} low={have <= (small ? 1 : 0.25)} onMinus={() => set(next(have, false, small))} onPlus={() => set(next(have, true, small))} /><div class="chips pieces">{chips(p).map((k) => <button type="button" key={k} aria-pressed={Math.abs(have - k) < 0.01} aria-label={`${say(k)} ${word(k, p.kind)}`} onClick={() => set(k)}>{say(k)}</button>)}</div></>; })()
                : !isDrink(it) && !draft.goods && !picked && (<div class="chips pieces">{([['Маленькая', 0.7], ['Обычная', 1], ['Большая', 1.4]] as const).map(([l, k]) => <button type="button" key={l} aria-pressed={it.grams === Math.round(base(it) * k)} onClick={() => setGrams(n, Math.round(base(it) * k))}>{l}</button>)}</div>)}
              {phone && !isDrink(it) && <button type="button" class="btn ghost wide" onClick={() => measure(n)}><Icon n="cube" />Измерить камерой, бета</button>}
              <div class="grid"><Num id={`g${n}`} label={isDrink(it) ? 'Объём' : 'Вес'} unit={unit(it)} min={0.5} max={5000} step={0.1} value={it.grams} onSet={(v) => setGrams(n, v)} />
                <Num id={`k${n}`} label="Ккал на 100 г" min={0} max={900} value={Math.round(it.per100.kcal)} onSet={(v) => setItem(n, { per100: { ...it.per100, kcal: v } })} />
                {([['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы']] as const).map(([k, l]) => <Num key={k} id={k + n} label={l} unit="г" step={0.1} min={0} max={100} value={+it.per100[k].toFixed(1)} onSet={(v) => setItem(n, { per100: { ...it.per100, [k]: v } })} />)}
                <button type="button" class="btn ghost danger" onClick={() => { patch({ items: e.items.filter((_, i) => i !== n) }); setOpen(null); }}>Убрать</button></div>
            </div>}
          </div>))}
        <button type="button" class="btn ghost wide" onClick={() => setAdding(true)}><Icon n="plus" />Добавить продукт</button></section>

      {ai && e.source !== 'Штрихкод' && <section><details><summary>Уточнить словами для ИИ</summary><label class="field" for="note"><span>Например: жарили на масле, соус отдельно</span><textarea id="note" rows={2} maxLength={500} value={note} onInput={(x) => setNote(x.currentTarget.value)} /></label>
        <button type="button" class="btn ghost" disabled={!note.trim() || !!busy} onClick={refine}>Пересчитать</button></details></section>}

      {(e.items.length !== 1 || !part(e.items[0]) || e.eaten !== 1 || !!e.photo) && <section><h2>Съели</h2><div class="chips">{[0.25, 1 / 3, 0.5, 0.75, 1].map((v) => <button type="button" key={v} aria-pressed={e.eaten === v} onClick={() => patch({ eaten: v })}>{v === 1 ? 'Всё' : say(v)}</button>)}
        {![0.25, 1 / 3, 0.5, 0.75, 1].includes(e.eaten) && <button type="button" aria-pressed="true">{Math.round(e.eaten * 100)}%</button>}
        {ai && e.photo && <button type="button" onClick={() => after.current!.click()}><Icon n="camera" />Снять остатки</button>}</div>
        <input ref={after} id="after" type="file" accept="image/*" capture="environment" hidden onChange={(x) => { leftovers(x.currentTarget.files?.[0]); x.currentTarget.value = ''; }} /></section>}

      <When date={e.date} meals={meals} can={!draft.saved} onDate={(date) => patch({ date })} onMeals={setMeals} />
      <p class="src">Источник: {e.source}</p>
      <Bar><button type="button" class="btn wide" disabled={!e.items.length || !!busy} onClick={save}>{busy ? <><i class="spin" />{busy}</> : draft.saved ? 'Сохранить' : 'Записать в дневник'}</button></Bar>
    </main>
  );
}
export { thumb };
