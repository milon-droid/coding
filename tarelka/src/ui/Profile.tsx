import { useRef, useState } from 'preact/hooks';
import { PROVIDERS } from '../lib/ai';
import { shareFile } from '../lib/files';
import { dailyGoal, dayKey, waterGoal, type Aim, type Profile as P, type Sex } from '../lib/nutrition';
import { backup, restore, saveSettings, state, toCsv, type Provider, type Settings } from '../lib/store';
import { errText, fmt, Num, toast, useStore } from './kit';

const START: P = { sex: 'f', age: 30, height: 168, weight: 65, activity: 1.375, aim: 'keep' };

export function Profile() {
  const { settings: s } = useStore(), [p, setP] = useState<P>(s.profile ?? START), file = useRef<HTMLInputElement>(null), [showKey, setShow] = useState(false);
  const put = (x: Partial<Settings>, ok?: string) => saveSettings(x).then(() => { if (ok) toast(ok); }).catch((e) => toast(errText(e)));
  const g = dailyGoal(p), bmi = p.weight / (p.height / 100) ** 2, pr = s.provider === 'offline' ? null : PROVIDERS[s.provider];
  const seg = <T extends string | number>(cur: T, opts: [T, string][], on: (v: T) => void) => <div class="chips">{opts.map(([v, l]) => <button type="button" key={v} aria-pressed={cur === v} onClick={() => on(v)}>{l}</button>)}</div>;
  const share = (kind: 'json' | 'csv') => shareFile(`tarelka-${dayKey()}.${kind}`, kind === 'json' ? backup(state) : toCsv(state.entries), kind === 'json' ? 'application/json' : 'text/csv').catch((e) => toast(errText(e)));
  return (
    <main class="profile"><h1 class="page">Профиль</h1>
      <section><h2>Дневная норма<span>{fmt(s.goal.kcal)} ккал</span></h2>
        {seg<Sex>(p.sex, [['f', 'Женщина'], ['m', 'Мужчина']], (sex) => setP({ ...p, sex }))}
        <div class="grid three"><Num id="age" label="Возраст" min={14} max={100} value={p.age} onSet={(age) => setP({ ...p, age })} /><Num id="height" label="Рост" unit="см" min={120} max={230} value={p.height} onSet={(height) => setP({ ...p, height })} /><Num id="weight" label="Вес" unit="кг" min={30} max={300} step={0.1} value={p.weight} onSet={(weight) => setP({ ...p, weight })} /></div>
        <h3>Сколько двигаетесь</h3>{seg<number>(p.activity, [[1.2, 'Сижу'], [1.375, 'Хожу пешком'], [1.55, 'Спорт 3–5 раз'], [1.725, 'Каждый день']], (activity) => setP({ ...p, activity }))}
        <h3>Цель</h3>{seg<Aim>(p.aim, [['lose', 'Снизить вес'], ['keep', 'Держать'], ['gain', 'Набрать']], (aim) => setP({ ...p, aim }))}
        <p class="calc"><b>{fmt(g.kcal)} ккал</b> белки {g.p} г, жиры {g.f} г, углеводы {g.c} г</p>
        {p.aim === 'lose' && p.age < 18 && <p class="note">До 18 лет дефицит калорий не считаем. Снижение веса обсудите с врачом.</p>}
        {p.aim === 'lose' && p.age >= 18 && bmi < 18.5 && <p class="note">При вашем росте вес уже ниже нормы. Перед снижением поговорите с врачом.</p>}
        <button type="button" class="btn wide" onClick={() => put({ profile: p, goal: g, water: waterGoal(p) }, 'Норма обновлена')}>Применить</button>
        <details><summary>Задать норму вручную</summary><div class="grid">{([['kcal', 'Калории', 'ккал', 1000, 6000], ['p', 'Белки', 'г', 0, 400], ['f', 'Жиры', 'г', 0, 300], ['c', 'Углеводы', 'г', 0, 800]] as const).map(([k, l, u, lo, hi]) => <Num key={k} id={'goal-' + k} label={l} unit={u} min={lo} max={hi} value={s.goal[k]} onSet={(v) => put({ goal: { ...s.goal, [k]: v } }, 'Норма обновлена')} />)}<Num id="goal-w" label="Вода" unit="мл" min={500} max={4000} value={s.water} onSet={(water) => put({ water })} /></div></details>
        <p class="sub">Расчёт приблизительный и не заменяет врача. При беременности, диабете и болезнях почек норму определяет врач.</p></section>

      <section><h2>Кто распознаёт еду</h2>
        <div class="radios">{([['offline', 'Офлайн-модель', 'Бесплатно и без интернета, 330 блюд и 45 тысяч товаров'], ...Object.entries(PROVIDERS).map(([k, v]) => [k, v.name, v.hint])] as [Provider, string, string][]).map(([k, n, h]) => <button type="button" role="radio" key={k} aria-checked={s.provider === k} onClick={() => { setShow(false); put({ provider: k }); }}><i /><span><b>{n}</b><small>{h}</small></span></button>)}</div>
        {pr && <div key={s.provider}>
          <label class="field" for="key"><span>Ключ {pr.name}</span><input id="key" type={(showKey ? 'text' : 'password') as 'password'} autocomplete="off" autocapitalize="off" spellcheck={false} defaultValue={s.keys[s.provider] ?? ''} onChange={(e) => put({ keys: { ...s.keys, [s.provider]: e.currentTarget.value.trim() } }, 'Ключ сохранён')} /></label>
          <p class="sub"><button type="button" class="link" onClick={() => setShow(!showKey)}>{showKey ? 'Скрыть ключ' : 'Показать ключ'}</button> Где взять: <a href={pr.url} target="_blank" rel="noreferrer">{pr.url.replace('https://', '')}</a>. {s.provider === 'gemini' ? 'Бесплатный ключ работает с дневным лимитом, и Google может использовать ваши фото, чтобы улучшать свои сервисы. На платном счёт приходит вам. ' : 'Сервис платный, счёт приходит вам. '}Ключ хранится только на этом телефоне, фото отправляются выбранному сервису.</p>
          {s.provider !== 'logmeal' && <label class="field" for="model"><span>Модель</span><input id="model" autocapitalize="off" spellcheck={false} placeholder={pr.model} defaultValue={s.models[s.provider] ?? ''} onChange={(e) => put({ models: { ...s.models, [s.provider]: e.currentTarget.value.trim() } })} /></label>}
          {s.provider === 'openai' && <label class="field" for="url"><span>Адрес сервера</span><input id="url" type="url" defaultValue={s.openaiUrl} onChange={(e) => { const v = e.currentTarget.value.trim(); if (/^https:\/\/\S+$/.test(v)) put({ openaiUrl: v }); else { e.currentTarget.value = s.openaiUrl; toast('Адрес должен начинаться с https://'); } }} /></label>}</div>}</section>

      <section><h2>Мои данные</h2><p class="sub">Дневник хранится только на телефоне. При удалении приложения он пропадёт, поэтому иногда сохраняйте копию. Ключи в неё не входят.</p>
        <div class="row"><button type="button" class="btn ghost" onClick={() => share('json')}>Сохранить копию</button><button type="button" class="btn ghost" onClick={() => file.current!.click()}>Восстановить</button><button type="button" class="btn ghost" onClick={() => share('csv')}>Таблица для Excel</button></div>
        <input ref={file} id="restore" type="file" accept=".json,application/json" hidden onChange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (!f) return; try { toast(`Восстановлено записей: ${await restore(await f.text())}`); } catch { toast('Это не похоже на копию «Тарелки»'); } }} /></section>

      <section><details><summary>О данных и лицензиях</summary><p class="sub">Товары и штрихкоды: <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, лицензия ODbL. Офлайн-модель: SigLIP 2 от Google (Apache 2.0), дообучена на фото <a href="https://issai.nu.edu.kz" target="_blank" rel="noreferrer">Central Asian Food</a> института ISSAI, Назарбаев Университет (CC BY 4.0, CC BY-NC 4.0), и Food-101. Только для личного, некоммерческого использования. Чтение упаковок: PP-OCRv5 (Apache 2.0) и ONNX Runtime (MIT). LiteRT, Claude SDK и ZXing — Apache 2.0, Capacitor, Preact и zxing-wasm — MIT, шрифт Golos Text — OFL. Значения справочника усреднённые.</p></details></section>
    </main>
  );
}
