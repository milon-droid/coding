import { earned } from '../data/moves';
import { useRef, useState } from 'preact/hooks';
import { PANTRY, STAPLES } from '../data/pantry';
import { cook } from '../data/recipes';
import { hasLlm, invent, type Idea, type Photo } from '../lib/ai';
import { readPhoto } from '../lib/files';
import { products, SURE_SEEN } from '../lib/offline';
import { add, dayKey, entryMacro, ZERO } from '../lib/nutrition';
import { saveSettings, state } from '../lib/store';
import { Bar, errText, fmt, Head, Icon, toast, useBack, useStore, Page } from './kit';
import { newEntry, type Draft } from './Review';

const TINT: Record<string, string> = { Помидоры: '#e0412f', Морковь: '#f08a24', Свёкла: '#8e1f4f', Зелень: '#4c9a2a', Огурцы: '#63a83c', Яйца: '#f7c331', Сыр: '#f5b82e', Курица: '#f0c9a0', Говядина: '#8d3b2a', Баранина: '#9a4a35', Конина: '#7c2f24', Рис: '#fbf6e6', Картофель: '#e8cf8a', Лук: '#e9dcc4', Капуста: '#b9d98a', 'Перец сладкий': '#e8651a', Грибы: '#c9ab8b', Рыба: '#b9cbd6', 'Красная рыба': '#f28b6b', Тыква: '#f29a2e', Макароны: '#f3d27a', Гречка: '#9c6b43', Творог: '#fffaf0', Мука: '#f6ead2', Молоко: '#fdfdfb', Бананы: '#f8d948', Яблоки: '#d9473c', Фарш: '#a85a45', Баклажаны: '#5a2f6b', Кабачки: '#8fbf5a', Брокколи: '#3f8f3a' };
/** Блюдо из кружочков своих продуктов. */
export function Bowl({ parts }: { parts: string[] }) {
  const p = parts.slice(0, 6);
  return <svg class="bowl" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="38" fill="#fff" /><circle cx="40" cy="40" r="30" fill="#e6f1f0" />{Array.from({ length: 13 }, (_, i) => { const a = i * 2.4, r = 6.2 * Math.sqrt(i); return <circle key={i} cx={40 + r * Math.cos(a)} cy={40 + r * Math.sin(a)} r="7.500" fill={TINT[p[i % p.length]] ?? '#d8b26a'} stroke="#fff" stroke-width="1.200" />; })}</svg>;
}
export interface Dish extends Idea { parts: string[] }

export function Recipe({ d, onBack, onEat }: { d: Dish; onBack: () => void; onEat: (x: Draft) => void }) {
  const f = d.food, k = f.portion / 100, [done, setDone] = useState<number[]>([]);
  return <main class="review recipe"><Head title="Рецепт" onBack={onBack} />
    <div class="dish"><Bowl parts={d.parts} /><h1>{d.title}</h1><p>{d.min} мин · {d.serves} порц.</p></div>
    <p class="big">{fmt(f.per100.kcal * k)}<small> ккал в порции {f.portion} г</small></p>
    <p class="pfc"><span>Белки <b>{fmt(f.per100.p * k)}</b></span><span>Жиры <b>{fmt(f.per100.f * k)}</b></span><span>Углеводы <b>{fmt(f.per100.c * k)}</b></span></p>
    {d.miss.length > 0 && <p class="note">Докупить: {d.miss.join(', ').toLowerCase()}</p>}
    {d.parts.length > 0 && <section><h2>Продукты</h2><p>{d.parts.join(', ')}</p></section>}
    <section><h2>Как готовить</h2><ol class="cooking">{d.steps.map((s, i) => <li key={i}><button type="button" aria-pressed={done.includes(i)} onClick={() => setDone(done.includes(i) ? done.filter((x) => x !== i) : [...done, i])}><i>{done.includes(i) ? <Icon n="check" /> : i + 1}</i><span>{s}</span></button></li>)}</ol></section>
    <Bar><button type="button" class="btn wide" onClick={() => onEat({ entry: newEntry(dayKey(), d.title, [{ name: d.title, grams: f.portion, per100: f.per100 }], 'Рецепт') })}>Съел порцию</button></Bar></main>;
}

export function Cook({ active, onOpen, onAi }: { active: boolean; onOpen: (d: Dish) => void; onAi: () => void }) {
  const { settings: s, entries } = useStore(), have = s.pantry, llm = hasLlm(s), cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), run = useRef(0), shots = useRef<Photo[]>([]);
  const [busy, setBusy] = useState(''), [part, setPart] = useState(0), [maybe, setMaybe] = useState<string[]>([]), [all, setAll] = useState(false), [q, setQ] = useState(''), [ideas, setIdeas] = useState<Dish[]>([]);
  const put = (pantry: string[]) => { setIdeas([]); return saveSettings({ pantry }).catch((e) => toast(errText(e))); };
  const flip = (n: string) => { setMaybe(maybe.filter((x) => x !== n)); put(have.includes(n) ? have.filter((x) => x !== n) : [...have, n]); };
  useBack(active && (all || !!busy), () => { if (busy) { run.current++; setBusy(''); } else setAll(false); });
  const onPhotos = async (l: FileList | null) => {
    if (!l?.length) return; const id = ++run.current, files = [...l].slice(0, 5); let got = [...have]; const hint: string[] = [];
    try {
      for (const [n, f] of files.entries()) {
        setBusy(files.length > 1 ? `Смотрю фото ${n + 1} из ${files.length}` : 'Смотрю, что у вас есть'); setPart(0);
        const p = await readPhoto(f), seen = await products(p.dataUrl, (x) => run.current === id && setPart(x)); if (run.current !== id) return;
        shots.current = [...shots.current, p].slice(-3);
        for (const x of seen) if (x.score >= SURE_SEEN) { if (!got.includes(x.name)) got.push(x.name); } else if (!hint.includes(x.name)) hint.push(x.name);
      }
      const fresh = got.length - have.length; setMaybe(hint.filter((x) => !got.includes(x)).slice(0, 8)); await put(got);
      toast(fresh ? `Узнал новых продуктов: ${fresh}` : hint.length ? 'Не уверен. Выберите из подсказок' : 'Не разглядел. Снимите ближе или отметьте сами');
    } catch (e) { if (run.current === id) toast(errText(e)); } finally { if (run.current === id) setBusy(''); }
  };
  const ask = async () => {
    const id = ++run.current; setBusy('ИИ придумывает блюда'); setPart(0);
    const eaten = entries.filter((e) => e.date === dayKey()).reduce((m, e) => add(m, entryMacro(e)), ZERO).kcal;
    try { const r = await invent(s, shots.current, have, s.goal.kcal + earned(state.days[dayKey()]?.moves, s.profile?.activity) - eaten); if (run.current === id) setIdeas(r.ideas.map((i) => ({ ...i, parts: have.slice(0, 6) }))); }
    catch (e) { if (run.current === id) toast(errText(e)); } finally { if (run.current === id) setBusy(''); }
  };
  const list: Dish[] = [...ideas, ...cook(have).map(({ r, miss }): Dish => ({ title: r.title, min: r.min, serves: r.serves, miss, steps: r.steps, food: r.food, parts: [...r.need, ...r.extra.filter((x) => have.includes(x))] }))];
  const low = q.trim().toLowerCase(), shown = PANTRY.filter((p) => !low || `${p.name} ${p.alt}`.toLowerCase().includes(low));
  return (
    <main class="cook"><Page title="Кухня" t="cook" />
      <section class="ways"><button type="button" class="way main short" disabled={!!busy} onClick={() => cam.current!.click()}><Icon n="camera" /><b>Снять продукты</b></button>
        <button type="button" class="way" disabled={!!busy} onClick={() => gal.current!.click()}><Icon n="image" /><b>Галерея</b></button><button type="button" class="way" aria-expanded={all} onClick={() => setAll(!all)}><Icon n="check" /><b>Отметить</b></button>
        <button type="button" class="way ai" disabled={!!busy || (llm && !have.length && !shots.current.length)} onClick={llm ? ask : onAi}><Icon n="spark" /><b>{llm ? 'Придумать' : 'Спросить ИИ'}</b></button></section>
      {busy && <div class="looking" role="status"><i class="spin" /><span class="grow">{busy}{part > 0 && <progress value={part} max={1} />}</span><button type="button" class="link" onClick={() => { run.current++; setBusy(''); }}>Отменить</button></div>}
      {all && <section><label class="field" for="pq"><input id="pq" type="search" autocomplete="off" aria-label="Найти продукт" placeholder="Найти продукт" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <div class="chips">{shown.map((p) => <button type="button" key={p.name} aria-pressed={have.includes(p.name)} onClick={() => flip(p.name)}>{p.name}</button>)}</div><button type="button" class="btn wide pad" onClick={() => setAll(false)}>Готово</button></section>}
      {!all && maybe.length > 0 && <section><h2>А это есть?</h2><div class="chips">{maybe.map((n) => <button type="button" key={n} class="maybe" onClick={() => flip(n)}><Icon n="plus" />{n}</button>)}</div></section>}
      {!all && have.length > 0 && <section><h2>У вас есть<span><button type="button" class="link" onClick={() => { shots.current = []; setMaybe([]); const old = have; put([]); toast('Список очищен', () => put(old)); }}>Очистить</button></span></h2><div class="chips">{have.map((n) => <button type="button" key={n} aria-label={`Убрать ${n}`} onClick={() => flip(n)}>{n}<Icon n="close" /></button>)}</div></section>}
      {!all && have.length > 0 && <section><h2>Можно приготовить</h2>{list.map((d, i) => <button type="button" class="entry" key={d.title + i} onClick={() => onOpen(d)}><Bowl parts={d.parts} /><span class="grow"><b>{d.title}</b><small>{d.min} мин{d.miss.length ? `, нет: ${d.miss.join(', ').toLowerCase()}` : ', всё есть'}</small></span><strong>{fmt((d.food.per100.kcal * d.food.portion) / 100)}</strong></button>)}
        {!list.length && <p class="sub">Из этого рецепта пока нет. Отметьте ещё пару продуктов.</p>}</section>}
      {!all && !have.length && !busy && <section class="empty"><p class="sub">Разложите продукты на столе и снимите сверху. {STAPLES[0].toUpperCase() + STAPLES.slice(1)} считаются всегда.</p></section>}
      <input ref={cam} id="pcam" type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onPhotos(e.currentTarget.files); e.currentTarget.value = ''; }} /><input ref={gal} id="pgal" type="file" accept="image/*" multiple hidden onChange={(e) => { onPhotos(e.currentTarget.files); e.currentTarget.value = ''; }} />
    </main>
  );
}
