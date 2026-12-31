import { useEffect, useRef, useState } from 'preact/hooks';
import { analyze, hasAi, hasLlm, PROVIDERS, type Photo } from '../lib/ai';
import { lookup } from '../lib/barcode';
import { readPhoto, thumb } from '../lib/files';
import type { Good } from '../lib/goods';
import { classify, type Look } from '../lib/offline';
import { SURE } from '../lib/packs';
import type { Entry, Food } from '../lib/nutrition';
import { saveEntry } from '../lib/store';
import { Find } from './Find';
import { FoodSearch } from './FoodSearch';
import { errText, fmt, Head, Icon, toast, useStore } from './kit';
import { foodItem, newEntry, type Draft } from './Review';
import { Scanner } from './Scanner';

type View = 'menu' | 'scan' | 'search' | 'text' | 'find';

export function Add({ date, onBack, onDraft, onDone }: { date: string; onBack: () => void; onDraft: (d: Draft) => void; onDone: () => void }) {
  const { settings, entries } = useStore();
  const [view, setView] = useState<View>('menu'), [busy, setBusy] = useState<{ t: string; src?: string } | null>(null), [text, setText] = useState('');
  const [failed, setFailed] = useState<{ msg: string; photo?: Photo } | null>(null);
  const [ask, setAsk] = useState<{ text: string; photo?: Photo; vec?: string; maybe?: Food[] }>({ text: '' });
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), lab = useRef<HTMLInputElement>(null);
  const run = useRef(0), ai = hasAi(settings), llm = hasLlm(settings);
  const src = ai ? PROVIDERS[settings.provider as keyof typeof PROVIDERS].name : 'Офлайн-модель';

  // Кнопка «Назад» телефона: из сканера и справочника сначала в это меню, а не сразу в дневник.
  useEffect(() => {
    if (view === 'menu') return;
    const h = (e: Event) => { e.preventDefault(); setView('menu'); };
    document.addEventListener('inner-back', h); return () => document.removeEventListener('inner-back', h);
  }, [view]);

  /** Товар в упаковке: либо узнали точно, либо честно говорим, что его нет, и ищем в интернете. */
  const shop = async (look: Look, photo: Photo, id: number) => {
    const [h] = look.hits;
    if (!h || h.score < SURE) { setAsk({ text: look.text, photo, vec: look.vec, maybe: look.hits.filter((x) => x.score > 0.5).slice(0, 3).map((x) => x.good) }); setView('find'); return; }
    const small = await thumb(photo.dataUrl); if (run.current !== id) return;
    onDraft({ entry: newEntry(date, h.good.name, [foodItem(h.good)], 'База товаров', small), full: photo.dataUrl, goods: look.hits.map((x) => x.good), text: look.text, vec: look.vec, comment: `Сверьте название и вкус с упаковкой. ${(h.good as Partial<Good>).whole === h.good.portion ? 'Вес указан за целую упаковку.' : 'Укажите, сколько граммов съели.'}` });
  };
  const offline = async (photo: Photo, id: number) => {
    setBusy({ t: 'Узнаю еду прямо на телефоне', src: photo.dataUrl });
    const look = await classify(photo.dataUrl); if (run.current !== id) return;
    if (look.pack) return shop(look, photo, id);
    if (look.empty) throw new Error('На фото не видно еды. Снимите блюдо ближе или найдите его в справочнике.');
    const { guesses, vec, text } = look, g = guesses[0], small = await thumb(photo.dataUrl);
    if (run.current !== id) return;
    const it = { ...foodItem(g.food), min: Math.round(g.food.portion * 0.65), max: Math.round(g.food.portion * 1.45) };
    onDraft({ entry: newEntry(date, g.food.name, [it], 'Офлайн-модель', small), full: photo.dataUrl, guesses, vec, text,
      comment: g.mine ? 'Похоже на блюдо, которое вы уже поправляли. Проверьте граммы.' : g.score < 0.35 ? 'Не уверен, что угадал. Выберите блюдо ниже или найдите своё: в следующий раз узнаю.' : 'Вес взят средний. Поправьте граммы.' });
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
      if (run.current === id) onDraft({ entry: newEntry(date, r.title, r.items, src, small), full: photo.dataUrl, comment: r.comment });
    } catch (e) { if (run.current === id) setFailed({ msg: errText(e), photo: mode === 'meal' && ai ? photo : undefined }); }
    finally { if (run.current === id) setBusy(null); }
  };
  const tryOffline = async (p: Photo) => {
    const id = ++run.current; setFailed(null);
    try { await offline(p, id); } catch (e) { setFailed({ msg: errText(e) }); } finally { if (run.current === id) setBusy(null); }
  };
  const describe = async () => {
    const id = ++run.current; setBusy({ t: 'Считаю калории' });
    try { const r = await analyze(settings, { mode: 'text', photos: [], note: text }); if (run.current === id) onDraft({ entry: newEntry(date, r.title, r.items, src), comment: r.comment }); }
    catch (e) { if (run.current === id) toast(errText(e)); } finally { if (run.current === id) setBusy(null); }
  };
  const onCode = async (code: string) => {
    const id = ++run.current; setView('menu'); setBusy({ t: 'Ищу продукт' });
    try {
      const f = await lookup(code); if (run.current !== id) return;
      if (f) onDraft({ entry: newEntry(date, f.name, [foodItem(f)], 'Штрихкод') });
      else setFailed({ msg: `Товара ${code} нет в базе. Снимите лицевую сторону упаковки или найдите его по названию.` });
    } catch (e) { if (run.current === id) setFailed({ msg: errText(e) }); } finally { if (run.current === id) setBusy(null); }
  };
  const again = async (e: Entry) => {
    const n = newEntry(date, e.title, e.items, e.source, e.photo);
    try { await saveEntry(n); toast('Записано в дневник'); onDone(); } catch (x) { toast(errText(x)); }
  };
  const input = (ref: typeof cam, id: string, mode: 'meal' | 'label', capture: boolean) => (
    <input ref={ref} id={id} type="file" accept="image/*" {...(capture ? { capture: 'environment' as const } : {})} hidden onChange={(x) => { onPhoto(x.currentTarget.files?.[0], mode); x.currentTarget.value = ''; }} />);

  if (view === 'scan') return <Scanner onBack={() => setView('menu')} onCode={onCode} />;
  if (view === 'find') return <Find photo={ask.photo?.dataUrl} text={ask.text} maybe={ask.maybe} onBack={() => setView('menu')} onPick={async (f, source, comment) => {
    const small = ask.photo ? await thumb(ask.photo.dataUrl).catch(() => undefined) : undefined;
    onDraft({ entry: newEntry(date, f.name, [foodItem(f)], source, small), full: ask.photo?.dataUrl, comment, text: ask.text, vec: ask.vec, learn: true, goods: [f] });
  }} />;
  if (view === 'search') return <FoodSearch title="Поиск еды" onBack={() => setView('menu')} onPick={(f) => onDraft({ entry: newEntry(date, f.name, [foodItem(f)], 'Справочник') })} />;
  if (busy) return <main class="busy">{busy.src && <img src={busy.src} alt="" />}<p role="status"><i class="spin" />{busy.t}</p><button type="button" class="btn ghost" onClick={() => { run.current++; setBusy(null); }}>Отменить</button></main>;

  // Избранное, затем недавнее без повторов.
  const seen = new Set<string>(), quick = [...entries].sort((a, b) => Number(!!b.fav) - Number(!!a.fav) || b.time - a.time).filter((e) => !seen.has(e.title) && seen.add(e.title)).slice(0, 12);
  return (
    <main><Head title="Добавить еду" onBack={onBack} />
      {failed && <section class="fail" role="alert"><p>{failed.msg}</p>{failed.photo && <button type="button" class="btn ghost" onClick={() => tryOffline(failed.photo!)}>Узнать блюдо без интернета</button>}</section>}
      <section class="ways">
        <button type="button" class="way main" onClick={() => cam.current!.click()}><Icon n="camera" /><b>Сфотографировать</b><small>{src === 'Офлайн-модель' ? 'Блюда и товары в упаковке, без интернета' : `Разберёт ${src}`}</small></button>
        <button type="button" class="way" onClick={() => gal.current!.click()}><Icon n="image" /><b>Из галереи</b></button>
        <button type="button" class="way" onClick={() => setView('scan')}><Icon n="barcode" /><b>Штрихкод</b></button>
        <button type="button" class="way" onClick={() => setView('search')}><Icon n="search" /><b>Поиск по названию</b></button>
        {llm && <button type="button" class="way" onClick={() => lab.current!.click()}><Icon n="label" /><b>Этикетка</b></button>}
        {llm && <button type="button" class={'way wide' } aria-expanded={view === 'text'} onClick={() => setView(view === 'text' ? 'menu' : 'text')}><Icon n="text" /><b>Описать словами</b></button>}
      </section>
      {view === 'text' && <section><label class="field" for="desc"><span>Что вы съели? Можно надиктовать с клавиатуры</span><textarea id="desc" rows={3} maxLength={1000} autoFocus value={text} onInput={(e) => setText(e.currentTarget.value)} /></label><button type="button" class="btn" disabled={!text.trim()} onClick={describe}>Посчитать</button></section>}
      <p class="sub pad">Чтобы вес вышел точнее, снимайте под углом 45° и положите рядом вилку.</p>
      {quick.length > 0 && <section><h2>Ещё раз</h2><div class="list">{quick.map((e) => <button type="button" class="entry" key={e.id} onClick={() => again(e)}>{e.photo ? <img src={e.photo} alt="" /> : <span class="ph">{e.title.slice(0, 1).toUpperCase()}</span>}<span class="grow"><b>{e.title}</b><small>{e.fav ? 'Избранное' : 'Недавнее'}</small></span><strong>{fmt(e.items.reduce((s, i) => s + (i.per100.kcal * i.grams) / 100, 0))}</strong></button>)}</div></section>}
      {input(cam, 'cam', 'meal', true)}{input(gal, 'gal', 'meal', false)}{input(lab, 'lab', 'label', true)}
    </main>
  );
}
