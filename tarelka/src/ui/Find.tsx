import { useEffect, useRef, useState } from 'preact/hooks';
import { findProduct, hasLlm, PROVIDERS } from '../lib/ai';
import { toPhoto } from '../lib/files';
import { loadGoods } from '../lib/goods';
import type { Food } from '../lib/nutrition';
import { saveProduct, saveSettings } from '../lib/store';
import { searchWorld } from '../lib/world';
import { errText, fmt, Head, Icon, toast, useStore } from './kit';

const BASIS = { label: 'Цифры прочитаны с упаковки.', web: 'Цифры найдены в интернете.', estimate: 'Точных цифр не нашлось, это оценка по похожим товарам. Сверьте с упаковкой.' };

/** Товара нет в приложении: ищем в интернете. */
export function Find({ photo, text, maybe = [], onBack, onPick }: { photo?: string; text: string; maybe?: Food[]; onBack: () => void; onPick: (f: Food, source: string, comment: string) => void }) {
  const { settings: s } = useStore(), ai = hasLlm(s), who = ai ? PROVIDERS[s.provider as keyof typeof PROVIDERS].name : '';
  const [q, setQ] = useState(text), [busy, setBusy] = useState(''), [list, setList] = useState<Food[] | null>(null), [msg, setMsg] = useState(''), [url, setUrl] = useState(''), [near, setNear] = useState(false);
  const run = useRef(0), key = useRef<HTMLInputElement>(null);

  const go = async (withAi: boolean) => {
    const id = ++run.current, live = () => run.current === id; setMsg(''); setUrl(''); setList(null); setNear(false);
    if (withAi) {
      setBusy(`${who} ищет калории в интернете`);
      try {
        const r = await findProduct(s, { photo: photo ? toPhoto(photo) : undefined, text: q }); if (!live()) return;
        const f: Food = { name: r.name, portion: r.portion, per100: r.per100 };
        // Точных цифр ИИ не нашёл, зато понял, что это: сверяемся с мировой базой.
        const more = r.basis === 'estimate' ? await searchWorld(`${r.name} ${r.brand}`).catch(() => []) : []; if (!live()) return;
        setList([f, ...more]); setMsg(BASIS[r.basis]); setUrl(r.url); setBusy(''); return;
      } catch (e) { if (!live()) return; setMsg(errText(e)); }
    }
    if (!q.trim()) { setBusy(''); return; }
    setBusy('Ищу в мировой базе товаров');
    let l: Food[] = [], why = 'В мировой базе такого тоже нет.';
    try { l = await searchWorld(q); } catch (e) { why = errText(e) + '.'; }
    if (!l.length) {
      const g = await loadGoods().catch(() => null), like = g?.search(q, 5) ?? []; if (!live()) return;
      setNear(true); setList(like); setMsg((m) => m || `${why} ${like.length ? 'Ниже похожие товары: калории будут приблизительными.' : 'Проверьте название.'}`);
    } else if (live()) setList(l);
    if (live()) setBusy('');
  };
  useEffect(() => { if (ai || text.trim()) go(ai); return () => { run.current++; }; }, [ai]);

  const pick = async (f: Food, n: number) => {
    if (!near) // найденное остаётся в приложении: в следующий раз интернет не нужен.
    await saveProduct('net:' + f.name.toLowerCase(), f).catch(() => {});
    if (near) return onPick(f, 'Похожий товар', 'Это похожий товар, поэтому калории приблизительные. Сверьте с упаковкой.');
    onPick(f, n === 0 && url ? new URL(url).hostname : ai && n === 0 ? who : 'Open Food Facts', n === 0 ? msg : 'Цифры из мировой базы товаров. Сверьте с упаковкой.');
  };
  const connect = async () => {
    const v = key.current!.value.trim(); if (v.length < 20) return toast('Вставьте ключ целиком');
    try { await saveSettings({ provider: 'gemini', keys: { ...s.keys, gemini: v } }); toast('Готово, ИИ подключён'); } catch (e) { toast(errText(e)); }
  };
  const row = (x: Food, i: number, on: () => void) => <button type="button" class="entry" key={x.name + i} onClick={on}><span class="grow"><b>{x.name}</b><small>белки {fmt(x.per100.p)}, жиры {fmt(x.per100.f)}, углеводы {fmt(x.per100.c)}</small></span><strong>{fmt(x.per100.kcal)}<small> на 100 г</small></strong></button>;
  return (
    <main><Head title="Поиск в интернете" onBack={onBack} />
      {photo && <img class="shot small" src={photo} alt="Фото товара" />}
      <section><p class="lead">В приложении этого товара нет. {ai ? 'ИИ поищет его калории в интернете.' : 'Поищем в мировой базе товаров.'}</p>
        <label class="field" for="fq"><span>Марка и название</span><input id="fq" type="search" autocomplete="off" value={q} placeholder="Например: мороженое Алёнка" onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <button type="button" class="btn wide" disabled={!!busy || (!q.trim() && !(ai && photo))} onClick={() => go(ai)}>{busy ? <><i class="spin" />{busy}</> : <><Icon n="search" />Искать</>}</button>
        {msg && <p class="note" role="status">{msg}{url && <> <a href={url} target="_blank" rel="noreferrer">{new URL(url).hostname}</a></>}</p>}
        {list && <div class="list">{list.map((x, i) => row(x, i, () => pick(x, i)))}</div>}</section>
      {maybe.length > 0 && <section><h2>Может быть, это</h2><div class="list">{maybe.map((x, i) => row(x, i, () => onPick(x, 'База товаров', 'Сверьте название и вкус с упаковкой.')))}</div></section>}
      {!ai && <section><h2>Подключить ИИ</h2><p class="sub">ИИ узнаёт товар по фото и подбирает его калории. Ключ Gemini Google выдаёт бесплатно, с дневным лимитом. Искать по всему интернету он сможет, если подключить в Google оплату, а на бесплатном ключе сверяется с мировой базой товаров. Фото с бесплатным ключом Google может использовать, чтобы улучшать свои сервисы.</p>
        <ol class="steps"><li>Откройте <a href={PROVIDERS.gemini.url} target="_blank" rel="noreferrer">aistudio.google.com</a> и войдите в Google.</li><li>Нажмите Create API key и скопируйте ключ.</li><li>Вставьте его сюда.</li></ol>
        <label class="field" for="gk"><span>Ключ Gemini</span><input id="gk" ref={key} type="password" autocomplete="off" autocapitalize="off" spellcheck={false} /></label>
        <button type="button" class="btn ghost wide" onClick={connect}>Подключить</button></section>}
      {q.trim() && <p class="sub pad"><a href={`https://www.google.com/search?q=${encodeURIComponent(`${q} калорийность на 100 г`)}`} target="_blank" rel="noreferrer">Открыть поиск Google</a>, если хотите посмотреть сами.</p>}
    </main>
  );
}
