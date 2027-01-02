import { useEffect, useRef, useState } from 'preact/hooks';
import { gist, loadGoods, type Good } from '../lib/goods';
import { understand } from '../lib/say';
import { aiName, analyze, hasAi, hasLlm, PROVIDERS, type Photo } from '../lib/ai';
import { lookup } from '../lib/barcode';
import { readPhoto, thumb } from '../lib/files';
import { classify, type Look, trust, warm } from '../lib/offline';
import { SURE } from '../lib/packs';
import { dayKey, MEALS, shiftDay, type Entry, type Food, type Meal } from '../lib/nutrition';
import { planned } from '../lib/plan';
import { addWater, deleteEntry, saveEntry, saveSettings } from '../lib/store';
import { DISHES } from '../data/dishes';
import { FOODS } from '../data/foods';
import { shared } from '../lib/shared';
import { Pic } from './Dish';
import { Find } from './Find';
import { FoodSearch } from './FoodSearch';
import { errText, fmt, Head, Icon, IconBtn, once, toast, useBack, useStore } from './kit';
import { dishItem, foodItem, newEntry, type Draft } from './Review';
import { Say } from './Say';
import { Scanner } from './Scanner';
import { dayTitle } from './Today';
import { chime, drank } from '../lib/native';

type View = 'menu' | 'scan' | 'search' | 'say' | 'find';
/** С чего обычно начинают план: лёгкое и привычное. */
const EASY: Record<Meal, string[]> = { breakfast: ['Яйцо варёное', 'Овсянка на молоке', 'Творог 5%', 'Омлет', 'Хлеб белый', 'Банан', 'Чай с молоком', 'Кофе с молоком', 'Сыр'], lunch: ['Борщ', 'Гречка отварная', 'Куриная грудка отварная', 'Рис отварной', 'Плов с курицей', 'Салат овощной с маслом', 'Лагман', 'Бешбармак', 'Компот'], dinner: ['Куриная грудка отварная', 'Гречка отварная', 'Салат овощной с маслом', 'Творог 5%', 'Омлет', 'Рыба запечённая', 'Картофельное пюре', 'Кефир 2,5%', 'Яйцо варёное'], snack: ['Яблоко', 'Банан', 'Кефир 2,5%', 'Творог 5%', 'Грецкий орех', 'Йогурт греческий', 'Мандарин', 'Груша', 'Чай без сахара'], noon: ['Яблоко', 'Банан', 'Кефир 2,5%', 'Творог 5%', 'Чай без сахара', 'Груша'], party: ['Бешбармак', 'Плов с бараниной', 'Баурсаки', 'Салат овощной с маслом', 'Компот', 'Чай с молоком'] };
export type Start = 'cam' | 'say' | 'again' | 'find';

export function Add({ date, start, plan, onBack, onDraft, onDone, onDrinks }: { /** Составляем план на этот приём. */ plan?: Meal; date: string; start?: Start; onDrinks: () => void; onBack: () => void; onDraft: (d: Draft) => void; onDone: () => void }) {
  const { settings, entries, products } = useStore();
  const [view, setView] = useState<View>(start === 'say' ? 'say' : start === 'find' ? 'search' : 'menu'), [busy, setBusy] = useState<{ t: string; src?: string } | null>(null);
  const [failed, setFailed] = useState<{ msg: string; photo?: Photo } | null>(null);
  const [ask, setAsk] = useState<{ text: string; photo?: Photo; vec?: string; maybe?: Food[] }>({ text: '' });
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), lab = useRef<HTMLInputElement>(null);
  const run = useRef(0), ai = hasAi(settings), llm = hasLlm(settings);
  const src = ai ? aiName(settings) : 'Офлайн-модель';

  useBack(view !== 'menu', () => setView('menu')); // сначала в это меню, а не сразу в дневник
  useBack(!!busy, () => { run.current++; setBusy(null); });
  useEffect(() => () => { run.current++; }, []); // ушли с экрана — поздний ответ уже не нужен
  const recent = useRef<HTMLElement>(null);
  useEffect(() => { const id = setTimeout(() => warm(), 300); return () => clearTimeout(id); }, []); // модель просыпается, пока человек снимает
  useEffect(() => { if (start === 'cam') cam.current?.click(); if (start === 'again') recent.current?.scrollIntoView(); }, []);

  /** Товар в упаковке: либо узнали точно, либо честно говорим, что его нет, и ищем в интернете. */
  const shop = async (look: Look, photo: Photo, id: number) => {
    const [h] = look.hits;
    if (!h || h.score < SURE) { setAsk({ text: look.text, photo, vec: look.vec, maybe: look.hits.filter((x) => x.score > 0.5).slice(0, 3).map((x) => x.good) }); setView('find'); return; }
    const small = await thumb(photo.dataUrl); if (run.current !== id) return;
    onDraft({ entry: newEntry(date, h.good.name, [foodItem(h.good)], 'База товаров', small), full: photo.dataUrl, goods: look.hits.map((x) => x.good), text: look.text, vec: look.vec, comment: (h.good as Partial<Good>).whole === h.good.portion ? 'Вес за целую упаковку.' : 'Укажите, сколько съели.' });
  };
  const offline = async (photo: Photo, id: number) => {
    setBusy({ t: 'Узнаю еду прямо на телефоне', src: photo.dataUrl });
    const look = await classify(photo.dataUrl, (p) => { if (run.current === id) setBusy({ t: `Смотрю, что на столе: ${Math.round(p * 100)}%`, src: photo.dataUrl }); }); if (run.current !== id) return;
    if (look.spots) return onDraft({ entry: newEntry(date, '', [], 'Офлайн-модель', await thumb(photo.dataUrl)), full: photo.dataUrl, spots: look.spots.map((s) => ({ ...s, goods: s.goods?.map((h) => h.good) })) });
    if (look.pack) return shop(look, photo, id);
    if (look.empty) throw new Error('На фото не видно еды. Снимите ближе или найдите блюдо по названию.');
    const { guesses, vec, text, dots, meat } = look, g = guesses[0], small = await thumb(photo.dataUrl);
    if (run.current !== id) return;
    const it = dishItem(g.food, dots?.length, meat);
    const sure = trust(guesses) >= 0.35; // не уверен — калории не придумываем, а спрашиваем
    onDraft({ entry: newEntry(date, sure ? g.food.name : '', sure ? [it] : [], 'Офлайн-модель', small), full: photo.dataUrl, guesses, vec, text, dots, meat, ...(sure ? {} : { learn: true }),
      comment: g.mine ? 'Узнал ваше блюдо.' : it.min === undefined && !it.seen && !it.pc && g.score >= 0.35 ? 'Вес как обычно у вас.' : '' });
  };
  const onPhoto = async (f: File | undefined, mode: 'meal' | 'label') => {
    if (!f) return;
    const id = ++run.current; let photo: Photo | undefined;
    setFailed(null); setBusy({ t: 'Открываю фото' });
    try {
      photo = await readPhoto(f, mode === 'label' ? 1600 : 1280);
      if (mode === 'meal' && !ai) return await offline(photo, id);
      if (mode === 'meal') {
        // Упаковку сначала узнаём на телефоне: это быстрее, бесплатно и с точными цифрами. Не вышло — разберёт ИИ.
        setBusy({ t: 'Узнаю еду', src: photo.dataUrl });
        const look = await classify(photo.dataUrl).catch(() => null); if (run.current !== id) return;
        if (look?.pack && llm) return await shop(look, photo, id);
      }
      setBusy({ t: mode === 'label' ? 'Читаю этикетку' : 'Считаю калории', src: photo.dataUrl });
      const r = await analyze(settings, { mode, photos: [photo] }), small = await thumb(photo.dataUrl);
      if (run.current === id) onDraft({ entry: newEntry(date, r.spots && r.many ? '' : r.title, r.spots && r.many ? [] : r.items, src, small), full: photo.dataUrl, comment: r.comment, spots: r.spots });
    } catch (e) {
      // Общий ИИ занят или нет сети: молча узнаём сами.
      if (run.current === id && mode === 'meal' && settings.provider === 'shared' && photo) { try { return await offline(photo, id); } catch (x) { e = x; } }
      if (run.current === id) setFailed({ msg: errText(e), photo: mode === 'meal' && ai && settings.provider !== 'shared' ? photo : undefined });
    }
    finally { if (run.current === id) setBusy(null); }
  };
  const tryOffline = async (p: Photo) => {
    const id = ++run.current; setFailed(null);
    try { await offline(p, id); } catch (e) { setFailed({ msg: errText(e) }); } finally { if (run.current === id) setBusy(null); }
  };
  const sip = (d: string, ml: number) => addWater(d, ml).then(() => { drank(d, ml); toast(`Вода: +${fmt(ml)} мл`, () => { addWater(d, -ml); }); }, (e) => toast(errText(e)));
  /** Сказанное разбираем на телефоне. Чего не поняли, отдаём ИИ, если он подключён. */
  const describe = async (text: string) => {
    const id = ++run.current, goods = await loadGoods().catch(() => null);
    const said = understand(text, settings.cup, Object.values(products), (q) => goods?.exact(q)), day = said.back && !plan ? shiftDay(dayKey(), -said.back) : date;
    if (llm && (said.miss.length || !said.items.length)) {
      setBusy({ t: 'Считаю калории' });
      try { const r = await analyze(settings, { mode: 'text', photos: [], note: text }); if (run.current === id) { const e = newEntry(day, r.title, r.items, src); onDraft({ entry: { ...e, meal: said.meal ?? e.meal }, comment: r.comment }); } return; }
      catch (e) { if (!said.items.length) { if (run.current === id) toast(errText(e)); return; } } finally { if (run.current === id) setBusy(null); }
    }
    // Воду считаем бокалами воды, а не едой.
    const ml = said.items.filter((i) => i.name === 'Вода').reduce((s, i) => s + i.grams, 0); said.items = said.items.filter((i) => i.name !== 'Вода');
    if (ml && !plan) { await sip(day, ml); if (!said.items.length && !said.miss.length) return onDone(); }
    if (!said.items.length) return toast('Не узнал еду. Скажите проще: «два банана»');
    const e = newEntry(day, said.items.map((i) => i.name).slice(0, 2).join(', '), said.items, 'Голос');
    onDraft({ entry: { ...e, meal: said.meal ?? e.meal }, comment: said.miss.length ? `Не нашёл: ${said.miss.join(', ')}. Добавьте вручную.` : '' });
  };
  const onCode = async (code: string) => {
    const id = ++run.current; setView('menu'); setBusy({ t: 'Ищу продукт' });
    try {
      const f = await lookup(code); if (run.current !== id) return;
      if (f) onDraft({ entry: newEntry(date, f.name, [foodItem(f)], 'Штрихкод') });
      else setFailed({ msg: `Товара ${code} нет в базе. Снимите лицевую сторону упаковки или найдите его по названию.` });
    } catch (e) { if (run.current === id) setFailed({ msg: errText(e) }); } finally { if (run.current === id) setBusy(null); }
  };
  const again = once(async (e: Entry) => {
    const fresh = newEntry(date, e.title, e.items, e.source, e.photo), n = plan ? planned(fresh, plan) : fresh;
    try { await saveEntry(n); chime('saved'); toast(plan ? 'Добавлено в план' : 'Записано в дневник', () => { deleteEntry(n.id).catch((x) => toast(errText(x))); }); onDone(); } catch (x) { toast(errText(x)); }
  });
  const input = (ref: typeof cam, id: string, mode: 'meal' | 'label', capture: boolean) => (
    <input ref={ref} id={id} type="file" accept="image/*" {...(capture ? { capture: 'environment' as const } : {})} hidden onChange={(x) => { onPhoto(x.currentTarget.files?.[0], mode); x.currentTarget.value = ''; }} />);

  if (busy) return <main class="busy">{busy.src && <img src={busy.src} alt="" />}<p role="status"><i class="spin" />{busy.t}</p><button type="button" class="btn ghost" onClick={() => { run.current++; setBusy(null); }}>Отменить</button></main>;
  if (view === 'say') return <Say auto={start === 'say'} onBack={() => (start === 'say' ? onBack() : setView('menu'))} onText={describe} />;
  if (view === 'scan') return <Scanner onBack={() => setView('menu')} onCode={onCode} />;
  if (view === 'find') return <Find photo={ask.photo?.dataUrl} text={ask.text} maybe={ask.maybe} onBack={() => setView('menu')} onPick={async (f, source, comment) => {
    const small = ask.photo ? await thumb(ask.photo.dataUrl).catch(() => undefined) : undefined;
    onDraft({ entry: newEntry(date, f.name, [foodItem(f)], source, small), full: ask.photo?.dataUrl, comment, text: ask.text, vec: ask.vec, learn: true, goods: [f] });
  }} />;
  if (view === 'search') return <FoodSearch title="Поиск еды" onBack={() => setView('menu')} onPick={(f) => (f.name === 'Вода' && !plan ? sip(date, settings.cup).then(onDone) : onDraft({ entry: newEntry(date, f.name, [foodItem(f)], 'Справочник') }))} />;

  // Избранное, затем недавнее без повторов.
  const seen = new Set<string>(), fresh = (t: string) => { if (seen.has(t)) return false; seen.add(t); const k = `=${gist(t).join(' ')}`; return !seen.has(k) && !!seen.add(k); }, week = Date.now() - 7 * 864e5, past = entries.filter((e) => e.time > (settings.hidden[e.title] ?? 0)), late = past.filter((e) => e.fav || e.time > week),
    // Список сам себя чистит: неделя и не больше шести, избранное остаётся.
    quick = (late.length ? late : past).sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || b.time - a.time).filter((e) => fresh(e.title)).filter((e, i, l) => e.fav || l.slice(0, i).filter((x) => !x.fav).length < 6);
  // Убранное вернётся, если съесть это снова.
  const hide = (title: string) => { const was = settings.hidden; saveSettings({ hidden: { ...was, [title]: Date.now() } }).then(() => toast('Убрано из списка', () => { saveSettings({ hidden: was }); })).catch((x) => toast(errText(x))); };
  const way = (i: string, l: string, on: () => void) => <button type="button" class="way" onClick={on}><Icon n={i} /><b>{l}</b></button>;
  return (
    <main><Head title={plan ? `${MEALS[plan]}, план` : date === dayKey() ? 'Добавить еду' : `Добавить: ${dayTitle(date).toLowerCase()}`} onBack={onBack} t="add" />
      {failed && <section class="fail" role="alert"><p>{failed.msg}</p>{failed.photo && <button type="button" class="btn ghost" onClick={() => tryOffline(failed.photo!)}>Узнать блюдо без интернета</button>}</section>}
      {!plan && <Offer />}
      <section class="ways">
        {plan ? <><button type="button" class="way main" onClick={() => setView('search')}><Icon n="search" /><b>Найти еду</b></button>{way('mic', 'Голос', () => setView('say'))}{way('cup', 'Напиток', onDrinks)}{way('barcode', 'Штрихкод', () => setView('scan'))}</> : <>
        <button type="button" class="way main" onClick={() => cam.current!.click()}><Icon n="camera" /><b>Сфотографировать</b></button>
        {way('image', 'Галерея', () => gal.current!.click())}{way('barcode', 'Штрихкод', () => setView('scan'))}{way('search', 'Найти', () => setView('search'))}
        {way('mic', 'Голос', () => setView('say'))}{way('cup', 'Напиток', onDrinks)}{llm ? way('label', 'Этикетка', () => lab.current!.click()) : way('plus', 'Свой продукт', () => setView('search'))}</>}
      </section>
      {plan && <section><h2>Быстрый выбор</h2><div class="often">{EASY[plan].map((n) => FOODS.find((f) => f.name === n) ?? DISHES.find((f) => f.name === n)).filter((f): f is Food => !!f).map((f) => <button type="button" key={f.name} onClick={() => onDraft({ entry: newEntry(date, f.name, [foodItem(f)], 'Справочник') })}><Pic name={f.name} /><span>{f.name}</span></button>)}</div></section>}
      {quick.length > 0 && <section ref={recent}><h2>{plan ? 'Что вы ели' : 'Ещё раз'}<span>за неделю</span></h2><div class="list">{quick.map((e) => <div class="row-x" key={e.id}><button type="button" class="entry" onClick={() => again(e)}><Pic name={e.title} src={e.photo} /><span class="grow"><b>{e.title}</b>{e.fav && <small>Избранное</small>}</span><strong>{fmt(e.items.reduce((s, i) => s + (i.per100.kcal * i.grams) / 100, 0))}</strong></button><IconBtn n="close" label={`Убрать из списка: ${e.title}`} onClick={() => hide(e.title)} /></div>)}</div></section>}
      {input(cam, 'cam', 'meal', true)}{input(gal, 'gal', 'meal', false)}{input(lab, 'lab', 'label', true)}
    </main>
  );
}

/** Один раз спрашиваем про общий ИИ: фото уходит с телефона, и человек должен об этом знать. */
function Offer() {
  const { settings: s } = useStore(); if (!shared() || s.asked || s.provider !== 'offline' || (s.profile && s.profile.age < 18)) return null;
  const say = (on: boolean) => saveSettings({ asked: true, ...(on ? { provider: 'shared' as const } : {}) }).then(() => { if (on) toast('ИИ включён'); }).catch((e) => toast(errText(e)));
  return <section class="offer"><p><b>Узнавать еду точнее?</b> Фото будет разбирать ИИ от Google. Google может хранить их и смотреть, чтобы улучшать свои сервисы. Только для тех, кому есть 18.</p><div class="row"><button type="button" class="btn ghost" onClick={() => say(false)}>Не надо</button><button type="button" class="btn" onClick={() => say(true)}>Включить</button></div></section>;
}
