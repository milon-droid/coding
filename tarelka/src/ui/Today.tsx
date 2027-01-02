import { earned } from '../data/moves';
import { ADDS } from '../lib/mix';
import { useState } from 'preact/hooks';
import { FOODS } from '../data/foods';
import { tipOf } from '../data/tips';
import { MEAL_COLOR, add, dayKey, entryMacro, isDrink, MEAL_KEYS, MEALS, plural, scale, shiftDay, suggest, ZERO, type Entry, type Food, type Meal } from '../lib/nutrition';
import { isNight } from '../lib/remind';
import { deleteEntry, addWater, people, saveEntry, saveSettings, state } from '../lib/store';
import { Garland, isFest, Snow } from './fest';
import { errText, fmt, Icon, IconBtn, once, toast, useStore } from './kit';
import { Plate } from './Plate';
import { newEntry, type Draft } from './Review';
import type { Start } from './Add';
import { useAutoAnimate } from '@formkit/auto-animate/preact';
import { Pic } from './Dish';
import { Pal } from './Pal';
import { Update } from './Update';
import { chime, drank } from '../lib/native';
import { AHEAD, eatenNow, forecast, goalOn, planned, plansOn, slots, sumOf } from '../lib/plan';

export function dayTitle(date: string) {
  const t = dayKey();
  if (date === t) return 'Сегодня';
  if (date === shiftDay(t, -1)) return 'Вчера';
  if (date === shiftDay(t, 1)) return 'Завтра';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}
export const amount = (e: Entry) => { const wet = !!e.items[0] && isDrink(e.items[0]) && e.items.every((i) => isDrink(i) || ADDS.some((a) => a[0] === i.name)); return `${fmt(Math.round(e.items.reduce((s, i) => s + (wet && !isDrink(i) ? 0 : i.grams), 0) * e.eaten))} ${wet ? 'мл' : 'г'}`; };

export function Today({ date, setDate, onEdit, onDraft, onAdd, open }: { date: string; setDate: (d: string) => void; onEdit: (e: Entry) => void; onDraft: (d: Draft, plan?: Meal) => void; onAdd: (s?: Start, plan?: Meal) => void; open: (s: 'help' | 'settings' | 'drinks' | 'vitamins' | 'sport' | 'irbis') => void }) {
  const { entries, days, settings } = useStore(), [tip, setTip] = useState(() => localStorage.getItem('tip') !== dayKey());
  const goal = settings.goal, list = entries.filter((e) => e.date === date).sort((a, b) => a.time - b.time), fest = isFest(settings);
  const sum = list.reduce((s, e) => add(s, entryMacro(e)), ZERO), day = days[date], water = day?.water ?? 0, cup = settings.cup;
  const parts = MEAL_KEYS.map((m): [Meal, number] => [m, list.filter((e) => e.meal === m).reduce((s, e) => s + entryMacro(e).kcal, 0)]);
  const now = dayKey(), ahead = date > now, wants = plansOn(state, date), fore = forecast([...list, ...wants], goalOn(state, date)), seen = ahead ? fore.sum : sum;
  const soon = MEAL_KEYS.map((m): [Meal, number] => [m, sumOf(wants.filter((e) => e.meal === m)).kcal]), next = shiftDay(now, 1), toNext = plansOn(state, next), free = slots(!ahead, new Date().getHours()).filter((m) => ahead || !list.some((e) => e.meal === m));
  const hole = free.find((m) => !wants.some((e) => e.meal === m)) ?? 'snack';
  const today = date === now, plus = earned(day?.moves, settings.profile?.activity), left = add(goal, scale(today || ahead ? fore.sum : sum, -1)), moved = (day?.moves ?? []).reduce((s, m) => s + m.kcal, 0), mins = (day?.moves ?? []).reduce((s, m) => s + m.min, 0);
  const tips = (today && list.length) || (ahead && wants.length) ? suggest({ ...left, kcal: left.kcal + plus }, FOODS.filter((f) => !settings.hidden[f.name])) : [];
  const yesterday = list.length || ahead ? [] : entries.filter((e) => e.date === shiftDay(date, -1)), same = ahead && !wants.length ? entries.filter((e) => e.date === now) : [];
  const drink = (ml: number) => addWater(date, ml).then(() => { if (ml > 0) drank(date, ml); }).catch((e) => toast(errText(e)));
  const cups = Math.round((water / cup) * 10) / 10, need = Math.max(1, Math.round(settings.water / cup));
  const repeat = once(async () => {
    const made = yesterday.map((e) => ({ ...e, id: crypto.randomUUID(), date, fav: false, vec: undefined }));
    try { for (const e of made) await saveEntry(e); toast('Вчерашний день скопирован', async () => { for (const e of made) await deleteEntry(e.id); }); } catch (e) { toast(errText(e)); }
  });
  const copy = once(async () => {
    const made = same.map((e) => ({ ...planned({ ...e, id: crypto.randomUUID(), date, fav: false }, e.meal) }));
    try { for (const e of made) await saveEntry(e); toast('Добавлено в план', async () => { for (const e of made) await deleteEntry(e.id); }); } catch (e) { toast(errText(e)); }
  });
  const eat = once(async (e: Entry) => { try { await saveEntry(eatenNow(e)); chime('saved'); toast(`Съедено: ${e.title}`, () => { saveEntry(e).catch((x) => toast(errText(x))); }); } catch (x) { toast(errText(x)); } });
  /** Задуманная еда: нажали на строку — поправили, на галочку — съели. */
  const want = (e: Entry, meal = false) => <div class="row-x want" key={e.id}><button type="button" class="entry" onClick={() => onEdit(e)}><Pic name={e.title} src={e.photo} /><span class="grow"><b>{e.title}</b><small>{meal ? `${MEALS[e.meal]}, ` : ''}{amount(e)}</small></span><strong>{fmt(entryMacro(e).kcal)}</strong></button>
    {ahead ? <IconBtn n="close" label={`Убрать: ${e.title}`} onClick={() => drop(e)} /> : <button type="button" class="eat" aria-label={`Съел: ${e.title}`} onClick={() => eat(e)}><Icon n="check" /></button>}</div>;
  const drop = async (e: Entry) => { try { await deleteEntry(e.id); toast(`Убрано: ${e.title}`, () => { saveEntry(e).catch((x) => toast(errText(x))); }); } catch (x) { toast(errText(x)); } };
  const hide = (name: string) => { const was = settings.hidden; saveSettings({ hidden: { ...was, [name]: Date.now() } }).then(() => toast('Больше не предложу', () => { saveSettings({ hidden: was }); })).catch((x) => toast(errText(x))); };
  const [rows] = useAutoAnimate<HTMLDivElement>();
  const take = (f: Food) => onDraft({ entry: newEntry(date, f.name, [{ name: f.name, grams: f.portion, per100: f.per100 }], 'Справочник') }, ahead ? hole : undefined);

  return (
    <main class="today">
      <section class="hero">{fest && <><Snow box /><Garland /></>}
        <div class="daybar"><IconBtn n="info" label="Как пользоваться" onClick={() => open('help')} />
          <div class="days"><IconBtn n="back" label="Предыдущий день" onClick={() => setDate(shiftDay(date, -1))} /><h1>{dayTitle(date)}</h1>
            {date >= shiftDay(now, AHEAD) ? <span class="icon-btn" /> : <IconBtn n="next" label="Следующий день" onClick={() => setDate(shiftDay(date, 1))} />}</div>
          <IconBtn n="gear" label="Настройки" onClick={() => open('settings')} /></div>
        {people.list.length > 0 && <p class="who">{people.list.find((p) => p.id === people.who)?.name ?? 'Я'}</p>}
        <div class={today ? 'table with' : 'table'}><Plate parts={parts} plan={soon} ahead={ahead} goal={goal.kcal + plus} fest={fest} night={today && isNight(settings.remind)} />{today && <Pal onOpen={() => open('irbis')} />}</div>
        <button type="button" class="macros" aria-label="Белки, жиры, углеводы и витамины" onClick={() => open('vitamins')}>{([['Белки', 'p'], ['Жиры', 'f'], ['Углеводы', 'c']] as const).map(([l, k]) => (
          <span key={k}><small>{l}</small><b class={k !== 'p' && seen[k] > goal[k] * 1.05 ? 'hot' : ''}>{fmt(seen[k])}<small>/{fmt(goal[k])}</small></b><i>{fore.sum[k] > seen[k] && <u class="soon" style={{ width: `${Math.min(100, (fore.sum[k] / Math.max(1, goal[k])) * 100)}%` }} />}<u style={{ width: `${Math.min(100, (seen[k] / Math.max(1, goal[k])) * 100)}%` }} /></i></span>))}
          <span class="vit"><Icon n="leaf" /><small>Витамины</small></span></button>
      </section>
      {today && <Update ask />}

      {ahead ? <>
        {wants.length > 0 && <p class={fore.over ? 'verdict much' : 'verdict'} role="status"><Icon n={fore.over ? 'info' : 'check'} /><span>{fore.over ? fore.over.text : `Укладываетесь в норму, свободно ещё ${fmt(goal.kcal - fore.sum.kcal)} ккал.`}</span></p>}
        {!wants.length && <section class="empty"><h2>Что съедите?</h2><p class="sub">Выберите еду заранее и сразу увидите, сколько выйдет жиров и калорий.</p>{same.length > 0 && <button type="button" class="btn ghost" onClick={copy}><Icon n="again" />Взять как сегодня</button>}</section>}
        {MEAL_KEYS.filter((m) => slots(false, 0).includes(m) || wants.some((e) => e.meal === m)).map((m) => { const es = wants.filter((e) => e.meal === m); return <section key={m} class="meal slot"><h2><i style={{ background: MEAL_COLOR[m] }} />{MEALS[m]}{es.length > 0 && <span>{fmt(sumOf(es).kcal)}</span>}</h2>{es.map((e) => want(e))}
          <button type="button" class="more" aria-label={`Запланировать: ${MEALS[m].toLowerCase()}`} onClick={() => onAdd(undefined, m)}><Icon n="plus" />{es.length ? 'Ещё' : 'Запланировать'}</button></section>; })}
      </> : <>
      <div class="quick">{([['camera', 'Фото', () => onAdd('cam')], ['mic', 'Голос', () => onAdd('say')], ['search', 'Найти', () => onAdd('find')], ['again', 'Ещё раз', () => onAdd('again')]] as const).map(([i, l, on]) => <button type="button" key={l} onClick={on}><i><Icon n={i} /></i>{l}</button>)}</div>

      {(today || wants.length > 0) && <section class="meal wants"><h2>{today ? 'План на сегодня' : 'Было в плане'}{wants.length > 0 && <span>{fmt(sumOf(wants).kcal)}</span>}</h2>{wants.map((e) => want(e, true))}
        {today && wants.length > 0 && <p class={fore.over ? 'verdict much' : 'verdict'}><Icon n={fore.over ? 'info' : 'check'} /><span>{fore.over ? fore.over.text : `Вместе с планом выйдет ${fmt(fore.sum.kcal)} из ${fmt(goal.kcal + plus)} ккал.`}</span></p>}
        {today && <div class="addplan">{slots(false, 0).map((m) => <button type="button" class="more" key={m} aria-label={`Запланировать: ${MEALS[m].toLowerCase()}`} onClick={() => onAdd(undefined, m)}><Icon n="plus" />{MEALS[m]}</button>)}</div>}</section>}
      <section class="pair">
        <div class="card water" style={{ '--fill': `${Math.min(100, (water / settings.water) * 100)}%` }}><i class="wave" />
          <b>{cups.toLocaleString('ru-RU')}<small> из {need}</small></b><span>{plural(need, 'бокал', 'бокала', 'бокалов')} воды</span>
          <div><button type="button" aria-label="Убрать бокал воды" disabled={!water} onClick={() => drink(-cup)}><Icon n="minus" /></button><button type="button" class="main" aria-label="Выпить бокал воды" onClick={() => drink(cup)}><Icon n="plus" /></button></div></div>
        <button type="button" class="card moved" onClick={() => open('sport')}><Icon n="run" /><b>{plus ? '+' : ''}{fmt(moved)}<small> ккал</small></b><span>{mins ? `${fmt(mins)} мин движения` : 'Размяться 5 минут'}</span></button></section>

      {!settings.profile && <button type="button" class="card line" onClick={() => open('settings')}><Icon n="user" /><span class="grow"><b>Посчитать вашу норму</b><small>Сейчас стоит 2 000 ккал</small></span><Icon n="next" /></button>}

      {!list.length && !wants.length && <section class="empty"><h2>Тарелка пустая</h2>
        {!yesterday.length && <p class="sub">Добавьте первую еду, и на ней появится цвет.</p>}
        {yesterday.length > 0 && <button type="button" class="btn ghost" onClick={repeat}><Icon n="again" />Повторить вчера</button>}</section>}
      <div ref={rows}>{MEAL_KEYS.map((m) => { const es = list.filter((e) => e.meal === m); return es.length > 0 && (
        <section key={m} class="meal"><h2><i style={{ background: MEAL_COLOR[m] }} />{MEALS[m]}<span>{fmt(es.reduce((s, e) => s + entryMacro(e).kcal, 0))}</span></h2>
          {es.map((e) => <div class="row-x" key={e.id}><button type="button" class="entry" onClick={() => onEdit(e)}>
            <Pic name={e.title} src={e.photo} />
            <span class="grow"><b>{e.title}</b><small>{amount(e)}{e.eaten < 1 ? `, съедено ${Math.round(e.eaten * 100)}%` : ''}</small></span><strong>{fmt(entryMacro(e).kcal)}</strong></button><IconBtn n="close" label={`Убрать: ${e.title}`} onClick={() => drop(e)} /></div>)}
        </section>); })}</div>
      {today && <button type="button" class="card line toplan" onClick={() => setDate(next)}><Icon n="plan" /><span class="grow"><b>План на завтра</b><small>{toNext.length ? `${fmt(sumOf(toNext).kcal)} из ${fmt(goal.kcal)} ккал` : 'Решите заранее, что съесть'}</small></span><Icon n="next" /></button>}
      </>}

      {tips.length > 0 && <section><h2>{ahead ? 'Подойдёт к плану' : 'Что съесть ещё'}</h2><div class="slide">{tips.map((f) => { const x = scale(f.per100, f.portion / 100); return <div key={f.name}><button type="button" onClick={() => take(f)}><Pic name={f.name} /><b>{f.name}</b><small>{fmt(x.kcal)} ккал</small></button><IconBtn n="close" label={`Не предлагать: ${f.name}`} onClick={() => hide(f.name)} /></div>; })}</div></section>}
      {today && tip && <section class="card tip"><Icon n="lamp" /><p>{tipOf(date)}</p><IconBtn n="close" label="Скрыть совет" onClick={() => { localStorage.setItem('tip', dayKey()); setTip(false); }} /></section>}
    </main>
  );
}
