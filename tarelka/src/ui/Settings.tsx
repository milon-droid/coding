import { look } from '../lib/update';
import { Update } from './Update';
import { LogList } from './Log';
import { Link } from './Link';
import { pull } from '../lib/health';
import { useEffect, useRef, useState, type Dispatch } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { aiName, hasLlm, PROVIDERS } from '../lib/ai';
import { shareFile } from '../lib/files';
import { allowNotes, chime, Phone, phone } from '../lib/native';
import { dailyGoal, dayKey, waterGoal, type Aim, type Profile as P, type Sex } from '../lib/nutrition';
import { asleep, isTime, sorted, timetable } from '../lib/remind';
import { addPerson, backup, people, removePerson, restore, saveSettings, state, switchTo, toCsv, wipe, type Provider, type Remind, type Settings as S } from '../lib/store';
import { shared } from '../lib/shared';
import { useDark } from '../lib/theme';
import { isFest } from './fest';
import { Moon, Santa, Sun } from './faces';
import { errText, once, Flip, fmt, Head, Icon, IconBtn, Num, toast, Toggle, useStore } from './kit';

const START: P = { sex: 'f', age: 30, height: 168, weight: 65, activity: 1.375, aim: 'keep' };
export type Part = 'norm' | 'remind' | 'ai' | 'phone' | 'people' | 'data' | 'log';

export function Settings({ start, onBack }: { start?: Part; onBack: () => void }) {
  const { settings: s } = useStore(), [open, setOpen] = useState<Part | null>(start ?? (s.profile ? null : 'norm')), fest = isFest(s), dark = useDark(s.theme);
  const put = (x: Partial<S>, ok?: string) => saveSettings(x).then(() => { if (ok) toast(ok); }).catch((e) => toast(errText(e)));
  const part = (id: Part, icon: string, title: string, now: string, body: () => ComponentChildren) => <section class="fold"><button type="button" class="line" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}><Icon n={icon} /><span class="grow"><b>{title}</b><small>{now}</small></span><Icon n="next" /></button>{open === id && <div class="inside">{body()}</div>}</section>;
  const r = s.remind, on = [r.meals && 'еда', r.water && 'вода', r.move && 'движение'].filter(Boolean).join(', ');
  return (
    <main class="settings"><Head title="Настройки" onBack={onBack} />
      <section class="fold look-s">
        <Flip kind="sky" on={dark} label="Тёмный вид" text={dark ? 'Тёмный вид' : 'Светлый вид'} off={<Sun />} yes={<Moon />} onChange={(v) => put({ theme: v ? 'dark' : 'light' })} />
        <Flip kind="ny" on={fest} label="Новогодний вид" text="Новогодний вид" hint="Снег, гирлянда и колпак" off={<Icon n="snow" />} yes={<Santa />} onChange={(v) => put({ fest: isFest({ fest: 'auto' }) === v ? 'auto' : v ? 'on' : 'off' })} />
        <Toggle on={s.sound} label="Звуки" hint="Вода, запись еды и успех" onChange={(sound) => { put({ sound }); if (sound) setTimeout(() => chime('saved'), 150); }} /></section>
      {part('norm', 'user', 'Моя норма', `${fmt(s.goal.kcal)} ккал в день`, () => <Norm s={s} put={put} />)}
      {part('remind', 'bell', 'Режим и напоминания', `Сон с ${r.bed} до ${r.wake}${on ? `. Напомню: ${on}` : ''}`, () => <Reminders r={r} put={put} />)}
      {part('ai', 'spark', s.provider === 'gemini' || s.provider === 'shared' || !hasLlm(s) ? 'Бесплатный ИИ' : 'ИИ', hasLlm(s) ? `Подключён ${aiName(s)}` : 'Точнее узнаёт еду и придумывает рецепты', () => <Ai s={s} put={put} />)}
      {part('phone', 'widget', 'Виджеты и часы', s.health ? 'Часы подключены' : 'Экран телефона, Samsung Health, Xiaomi', () => <OnPhone s={s} put={put} />)}
      {part('people', 'heart', 'Ещё один человек', people.list.length ? `Сейчас: ${people.list.find((p) => p.id === people.who)?.name ?? 'я'}` : 'Отдельный дневник на этом телефоне', () => <Persons />)}
      {part('data', 'save', 'Мои данные', 'Копия, восстановление, сброс', () => <Data />)}
      {part('log', 'again', `Версия ${__VERSION__}`, 'Что нового', () => <LogList />)}
      <Update />
      <p class="sub pad">Дневник хранится только на этом телефоне.</p>{phone && <p class="sub pad"><button type="button" class="link" onClick={once(() => look(true).then((x) => { if (!x) toast('У вас последняя версия'); }).catch((e) => toast(errText(e))))}>Проверить обновление</button></p>}
    </main>
  );
}
type Put = (x: Partial<S>, ok?: string) => Promise<void>;

function Norm({ s, put }: { s: S; put: Put }) {
  const [p, setP] = useState<P>(s.profile ?? START), g = dailyGoal(p), bmi = p.weight / (p.height / 100) ** 2;
  const seg = <T extends string | number>(cur: T, opts: [T, string][], set: (v: T) => void) => <div class="chips">{opts.map(([v, l]) => <button type="button" key={v} aria-pressed={cur === v} onClick={() => set(v)}>{l}</button>)}</div>;
  return <>{seg<Sex>(p.sex, [['f', 'Женщина'], ['m', 'Мужчина']], (sex) => setP({ ...p, sex }))}
    <div class="grid three"><Num id="age" label="Возраст" min={14} max={100} value={p.age} onSet={(age) => setP((x) => ({ ...x, age }))} /><Num id="height" label="Рост" unit="см" min={120} max={230} value={p.height} onSet={(height) => setP((x) => ({ ...x, height }))} /><Num id="weight" label="Вес" unit="кг" min={30} max={300} step={0.1} value={p.weight} onSet={(weight) => setP((x) => ({ ...x, weight }))} /></div>
    <h3>Движение</h3>{seg<number>(p.activity, [[1.2, 'Сижу'], [1.375, 'Хожу пешком'], [1.55, 'Спорт 3–5 раз'], [1.725, 'Каждый день']], (activity) => setP({ ...p, activity }))}
    <h3>Цель</h3>{seg<Aim>(p.aim, [['lose', 'Снизить вес'], ['keep', 'Держать'], ['gain', 'Набрать']], (aim) => setP({ ...p, aim }))}
    <p class="calc"><b>{fmt(g.kcal)} ккал</b> белки {g.p} г, жиры {g.f} г, углеводы {g.c} г</p>
    {p.aim === 'lose' && p.age < 18 && <p class="note">До 18 лет дефицит калорий не считаем. Снижение веса обсудите с врачом.</p>}
    {p.aim === 'lose' && p.age >= 18 && bmi < 18.5 && <p class="note">При вашем росте вес уже ниже нормы. Перед снижением поговорите с врачом.</p>}
    <button type="button" class="btn wide" onClick={() => put({ profile: p, goal: g, water: waterGoal(p) }, 'Норма обновлена')}>Применить</button>
    <details><summary>Задать вручную</summary><div class="grid">{([['kcal', 'Калории', 'ккал', 1000, 6000], ['p', 'Белки', 'г', 0, 400], ['f', 'Жиры', 'г', 0, 300], ['c', 'Углеводы', 'г', 0, 800]] as const).map(([k, l, u, lo, hi]) => <Num key={k} id={'goal-' + k} label={l} unit={u} min={lo} max={hi} value={s.goal[k]} onSet={(v) => put({ goal: { ...state.settings.goal, [k]: v } }, 'Норма обновлена')} />)}<Num id="goal-w" label="Вода" unit="мл" min={500} max={4000} value={s.water} onSet={(water) => put({ water })} /><Num id="cup" label="Мой бокал" unit="мл" min={50} max={1000} value={s.cup} onSet={(cup) => put({ cup })} /></div></details>
    <p class="sub">Расчёт приблизительный. При беременности, диабете и болезнях почек норму определяет врач.</p></>;
}

function Reminders({ r, put }: { r: Remind; put: Put }) {
  const set = (x: Partial<Remind>, ok?: string) => put({ remind: { ...state.settings.remind, ...x } }, ok);
  const flip = async (k: 'meals' | 'water' | 'move', v: boolean) => { if (v && !(await allowNotes().catch(() => false))) return toast('Разрешите уведомления для Тарелочника в настройках телефона'); await set({ [k]: v }); };
  const sit = async (on: boolean) => { if (on && !(await allowNotes().catch(() => false))) return toast('Разрешите уведомления для Тарелочника в настройках телефона'); const x = await Phone.desk({ on, wake: r.wake, bed: r.bed, moved: 0 }).catch((e) => ({ ok: false, why: errText(e) })); if (!x.ok) return toast(x.why ?? 'Не получилось'); await put({ desk: on }); };
  const field = (id: string, l: string, v: string, on: (v: string) => void) => <label class="field" for={id}><span>{l}</span><input id={id} type="time" value={v} onChange={(e) => { const t = e.currentTarget.value; if (isTime(t)) on(t); else e.currentTarget.value = v; }} /></label>;
  const time = (k: 'breakfast' | 'lunch' | 'dinner' | 'moveAt', l: string) => field('t-' + k, l, r[k], (v) => set({ [k]: v }));
  // Сменили режим — вода и еда переезжают вслед за ним.
  const day = (x: { wake?: string; bed?: string }) => { const wake = x.wake ?? r.wake, bed = x.bed ?? r.bed; if (wake === bed) return toast('Подъём и отбой совпадают'); return set({ ...x, ...timetable(wake, bed) }, 'Расписание подстроено'); };
  const water = (list: string[]) => set({ waterAt: sorted(list, r.wake) });
  const more = () => { const l = r.waterAt, m = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3), last = l.length ? m(l[l.length - 1]) : m(r.wake); for (let i = 60; i < 1440; i += 60) { const x = (last + i) % 1440, t = `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; if (!l.includes(t) && !asleep(t, r)) return water([...l, t]); } };
  return <><h3>Мой день</h3><div class="grid three">{field('t-wake', 'Встаю', r.wake, (wake) => day({ wake }))}{field('t-bed', 'Ложусь', r.bed, (bed) => day({ bed }))}{field('t-off', 'В выходные', r.wakeOff || r.wake, (wakeOff) => set({ wakeOff }))}</div>
    <p class="sub">Пока вы спите, напоминаний не будет.</p>
    <Toggle on={r.night} label="Предупреждать о еде ночью" onChange={(night) => set({ night })} />
    <Toggle on={r.meals} label="Записать еду" onChange={(v) => flip('meals', v)} />{r.meals && <div class="grid three">{time('breakfast', 'Завтрак')}{time('lunch', 'Обед')}{time('dinner', 'Ужин')}</div>}
    <Toggle on={r.water} label="Выпить воды" hint={r.waterAt.length ? r.waterAt.join(', ') : 'Добавьте время'} onChange={(v) => flip('water', v)} />
    {r.water && <div class="times">{r.waterAt.map((t, i) => <span key={t}><input type="time" aria-label={`Вода ${i + 1}`} value={t} onChange={(e) => { const v = e.currentTarget.value; if (isTime(v)) water(r.waterAt.map((x) => (x === t ? v : x))); else e.currentTarget.value = t; }} /><IconBtn n="close" label={`Убрать ${t}`} onClick={() => water(r.waterAt.filter((x) => x !== t))} /></span>)}
      {r.waterAt.length < 15 && <button type="button" class="btn ghost" onClick={more}><Icon n="plus" />Время</button>}</div>}
    <Toggle on={r.move} label="Размяться" onChange={(v) => flip('move', v)} />{r.move && <div class="grid">{time('moveAt', 'Когда')}</div>}
    {phone && <Toggle on={state.settings.desk} label="Засиделся" hint="После двух часов без движения" onChange={sit} />}
    <p class="sub">Что уже сделано, о том не напомним. Если неделю не открывать приложение, напоминания замолчат.</p></>;
}

/** Подключение бесплатного ключа Gemini: одно место на всё приложение. */
export function FreeAi({ onDone }: { onDone?: () => void }) {
  const { settings: s } = useStore(), key = useRef<HTMLInputElement>(null);
  const paste = async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (t) key.current!.value = t; } catch { toast('Зажмите поле пальцем и выберите «Вставить»'); } };
  const connect = async () => { const v = key.current!.value.trim(); if (v.length < 20 || /\s/.test(v)) return toast('Вставьте ключ целиком'); try { await saveSettings({ provider: 'gemini', keys: { ...s.keys, gemini: v } }); toast('Готово, ИИ подключён'); onDone?.(); } catch (e) { toast(errText(e)); } };
  return <div class="free"><p><b>Gemini от Google.</b> Карта не нужна, хватит аккаунта Google. Есть дневной лимит.</p>
    <ol class="steps"><li><a href={PROVIDERS.gemini.url} target="_blank" rel="noreferrer">Откройте страницу ключа</a></li><li>Нажмите Create API key и скопируйте</li><li>Вставьте сюда</li></ol>
    <label class="field" for="gk"><span>Ключ Gemini</span><input id="gk" ref={key} type="password" autocomplete="off" autocapitalize="off" spellcheck={false} /></label>
    <div class="row"><button type="button" class="btn ghost" onClick={paste}>Вставить</button><button type="button" class="btn" onClick={connect}>Подключить</button></div>
    <p class="sub pad">Google может использовать присланные фото, чтобы улучшать свои сервисы.</p></div>;
}
function Ai({ s, put }: { s: S; put: Put }) {
  const [showKey, setShow]: [boolean, Dispatch<boolean>] = useState(false), pr = s.provider === 'offline' || s.provider === 'shared' ? null : PROVIDERS[s.provider], name = (k: Provider) => (k === 'offline' ? 'Без интернета' : k === 'shared' ? 'Общий ИИ, бесплатно' : k === 'gemini' ? 'Gemini, бесплатно' : PROVIDERS[k].name);
  const adult = !s.profile || s.profile.age >= 18, opts: [Provider, string][] = [['offline', 'Узнаёт еду прямо на телефоне'], ...(shared() && adult ? [['shared', 'Ключ не нужен. Фото уходят в Google'] as [Provider, string]] : []), ...(['gemini', 'claude', 'openai', 'logmeal'] as const).map((k): [Provider, string] => [k, PROVIDERS[k].hint])];
  return <>{!s.keys.gemini && !(shared() && adult) && <FreeAi />}
    <details open={!!s.keys.gemini || !!shared() || s.provider !== 'offline'}><summary>Кто распознаёт еду</summary>
      <div class="radios" role="radiogroup" aria-label="Кто распознаёт еду">{opts.map(([k, h]) => <button type="button" role="radio" key={k} aria-checked={s.provider === k} onClick={() => { setShow(false); put({ provider: k }); }}><i /><span><b>{name(k)}</b><small>{h}</small></span></button>)}</div>
      {pr && <div key={s.provider}>
        <label class="field" for="key"><span>Ключ {pr.name}</span><input id="key" type={(showKey ? 'text' : 'password') as 'password'} autocomplete="off" autocapitalize="off" spellcheck={false} defaultValue={s.keys[s.provider] ?? ''} onChange={(e) => put({ keys: { ...state.settings.keys, [s.provider]: e.currentTarget.value.trim() } }, 'Ключ сохранён')} /></label>
        <p class="sub"><button type="button" class="link" onClick={() => setShow(!showKey)}>{showKey ? 'Скрыть ключ' : 'Показать ключ'}</button> <a href={pr.url} target="_blank" rel="noreferrer">Где взять</a>. {s.provider === 'gemini' ? '' : 'Счёт за этот сервис приходит вам. '}Ключ хранится только на телефоне, фото уходят выбранному сервису.</p>
        {s.provider !== 'logmeal' && <label class="field" for="model"><span>Модель</span><input id="model" autocapitalize="off" spellcheck={false} placeholder={pr.model} defaultValue={s.models[s.provider] ?? ''} onChange={(e) => put({ models: { ...state.settings.models, [s.provider]: e.currentTarget.value.trim() } })} /></label>}
        {s.provider === 'openai' && <label class="field" for="url"><span>Адрес сервера</span><input id="url" type="url" defaultValue={s.openaiUrl} onChange={(e) => { const v = e.currentTarget.value.trim(); if (/^https:\/\/\S+$/.test(v)) put({ openaiUrl: v }); else { e.currentTarget.value = s.openaiUrl; toast('Адрес должен начинаться с https://'); } }} /></label>}</div>}</details></>;
}

const WIDS: [string, string, number, number][] = [['day', 'Мой день', 720, 376], ['cub', 'Барсик', 480, 510], ['plate', 'Тарелка', 720, 346], ['water', 'Вода', 495, 252], ['quick', 'Быстрые кнопки', 720, 184]];
function OnPhone({ s, put }: { s: S; put: Put }) {
  const [all, setAll] = useState(true), look = () => { if (phone) Phone.healthState().then((x) => { setAll(x.all !== false); }, () => {}); };
  useEffect(look, [s.health]);
  if (!phone) return <p class="sub">Виджеты и часы работают в приложении для Android.</p>;
  const pin = (which: string) => Phone.pin({ which }).then((x) => { if (!x.ok) toast('Зажмите пустое место на экране, выберите «Виджеты» и Тарелочник'); }, (e) => toast(errText(e)));
  return <><p class="sub">Нажмите на виджет, и он встанет на экран телефона. Размер можно менять.</p>
    <div class="wids">{WIDS.map(([id, name, w, h]) => <button type="button" key={id} class={`w-${id}`} aria-label={`Добавить виджет: ${name}`} onClick={() => pin(id)}><img src={`widgets/${id}.webp`} width={w} height={h} alt="" loading="lazy" /><b>{name}</b></button>)}</div>
    <h3>Часы и приложения</h3><Link always />{s.health && <>{!all && <button type="button" class="link" onClick={() => Phone.healthAsk().then(() => { look(); return pull(true); }).catch((e) => toast(errText(e)))}>Разрешить тренировки и пульс</button>}<button type="button" class="link" onClick={() => put({ health: false }, 'Отключено')}>Отключить</button></>}
    <p class="sub pad">Объём порции камерой (бета) спрятан в записи: нажмите на продукт и выберите «Измерить камерой».</p></>;
}

function Persons() {
  useStore(); const [name, setName] = useState(''), [sure, setSure] = useState('');
  const go = (f: () => Promise<unknown>) => f().catch((e) => toast(errText(e)));
  return <><div class="radios" role="radiogroup" aria-label="Чей дневник открыт">{[{ id: '', name: 'Я' }, ...people.list].map((p) => <div class="person" key={p.id}>
      <button type="button" role="radio" aria-checked={people.who === p.id} onClick={() => people.who !== p.id && go(() => switchTo(p.id))}><i /><span><b>{p.name}</b></span></button>
      {p.id && p.id !== people.who && <button type="button" class="link" onClick={() => (sure === p.id ? go(() => removePerson(p.id)) : setSure(p.id))}>{sure === p.id ? 'Удалить вместе с дневником' : 'Удалить'}</button>}</div>)}</div>
    <label class="field" for="pname"><span>Имя</span><input id="pname" maxLength={20} value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>
    <button type="button" class="btn ghost wide pad" disabled={!name.trim()} onClick={() => go(async () => { await addPerson(name.trim()); setName(''); toast('Добавлено. Нажмите на имя, чтобы открыть дневник'); })}>Добавить</button>
    <p class="sub pad">У каждого своя норма и записи. Виджеты и напоминания идут за открытым дневником. Друзьям с их телефонами это не нужно: у них будет своё приложение.</p></>;
}

function Data() {
  const file = useRef<HTMLInputElement>(null), [sure, setSure] = useState<'day' | 'all' | ''>('');
  const clear = async (k: 'day' | 'all') => { if (sure !== k) return setSure(k); setSure(''); try { const undo = await wipe(k === 'day' ? dayKey() : undefined); toast(k === 'day' ? 'Сегодня чисто' : 'Дневник пуст', () => { undo().catch((e) => toast(errText(e))); }); } catch (e) { toast(errText(e)); } };
  const share = (kind: 'json' | 'csv') => shareFile(`tarelochnik-${dayKey()}.${kind}`, kind === 'json' ? backup(state) : toCsv(state.entries), kind === 'json' ? 'application/json' : 'text/csv').catch((e) => toast(errText(e)));
  return <><p class="sub">Удалите приложение, и дневник пропадёт. Иногда сохраняйте копию. Ключи в неё не входят.</p>
    <div class="row"><button type="button" class="btn ghost" onClick={() => share('json')}>Сохранить копию</button><button type="button" class="btn ghost" onClick={() => file.current!.click()}>Восстановить</button><button type="button" class="btn ghost" onClick={() => share('csv')}>Таблица для Excel</button></div>
    <input ref={file} id="restore" type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (!f) return; try { const n = await restore(await f.text()), r = state.settings.remind; if ((r.meals || r.water || r.move) && !(await allowNotes().catch(() => false))) await saveSettings({ remind: { ...r, meals: false, water: false, move: false } }); toast(`Восстановлено записей: ${n}`); } catch { toast('Это не похоже на копию Тарелочника'); } }} />
    <h3>Начать заново</h3><p class="sub">Сотрёт еду, воду, вес и тренировки. Норма, режим и ИИ останутся.</p>
    <div class="row"><button type="button" class="btn ghost danger" onClick={() => clear('day')}>{sure === 'day' ? 'Точно стереть сегодня?' : 'Стереть сегодня'}</button><button type="button" class="btn ghost danger" onClick={() => clear('all')}>{sure === 'all' ? 'Точно стереть всё?' : 'Стереть весь дневник'}</button></div>
    <details><summary>О данных и лицензиях</summary><p class="sub">Товары и штрихкоды: <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, лицензия ODbL. Витамины: USDA SR28, общественное достояние; нормы: МР 2.3.1.0253-21, натрий по ВОЗ. Офлайн-модель: SigLIP 2 от Google (Apache 2.0), дообучена на фото <a href="https://issai.nu.edu.kz" target="_blank" rel="noreferrer">Central Asian Food</a> института ISSAI, Назарбаев Университет (CC BY 4.0, CC BY-NC 4.0), и Food-101. Только для личного, некоммерческого использования. Поиск еды на снимке: D-FINE (Apache 2.0), обучена на Objects365 (CC BY 4.0), мясо и гарнир: FoodSeg103 (Apache 2.0). Чтение упаковок: PP-OCRv5 (Apache 2.0) и ONNX Runtime (MIT). Команды голосом: Vosk (Apache 2.0), 45 МБ скачиваются при первом включении. Звуки свои. Иконки еды: Fluent Emoji от Microsoft (MIT). LiteRT, Claude SDK, ZXing, Health Connect — Apache 2.0, ARCore — условия Google ARCore, Capacitor, Preact и zxing-wasm — MIT, шрифт Golos Text — OFL. Рецепты и упражнения написаны для этого приложения.</p></details></>;
}
