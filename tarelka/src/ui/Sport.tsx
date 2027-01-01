import { useEffect, useRef, useState } from 'preact/hooks';
import { burn, earned, GROUPS, heavy, move, HAND, nextLevel, PACE, planKcal, planOf, seconds, setOf, tooHard, type Feel, type Move, type Plan } from '../data/moves';
import { chime, Phone, phone, type Act, type Health } from '../lib/native';
import { dayKey, plural } from '../lib/nutrition';
import { pull } from '../lib/health';
import { counts } from '../lib/reps';
import { SCENES } from '../lib/rig';
import { cheer, hush, tell } from '../lib/coach';
import { saveDay, saveSettings, state } from '../lib/store';
import { burst, isFest, Snow } from './fest';
import { Bar, errText, fmt, Head, Icon, IconBtn, Step, once, toast, useBack, useStore, Page } from './kit';
import { Link } from './Link';
import { LookBtn, Pic, Show } from './Show';
import { Watch } from './Watch';

const DANCE: Move = { id: 'dance', name: 'Ура', hint: '', met: 3, ...SCENES.dance };

let audio: AudioContext | undefined;
const beep = (hz: number, sec = 0.12) => { try { audio ??= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.15, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + sec); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + sec); } catch { /* без звука */ } };

export async function record(title: string, min: number, kcal: number, set?: string, own?: boolean) {
  await saveDay(dayKey(), (d) => ({ moves: [...(d.moves ?? []), { title, min: Math.max(1, Math.round(min)), kcal: Math.round(kcal), time: Date.now(), ...(set ? { set } : {}), ...(own ? { own } : {}) }] }));
}

const WARN = { low: 'Чуть глубже', back: 'Держите спину прямо', away: 'Отойдите, чтобы вас было видно целиком' };
export function Player({ plan, kg, onEnd }: { plan: Plan; kg: number; onEnd: () => void }) {
  const steps = useRef(Array.from({ length: plan.rounds }).flatMap(() => plan.list).flatMap((id, i, l) => [{ m: move(id), rest: false, sec: plan.work }, ...(i < l.length - 1 ? [{ m: move(l[i + 1]), rest: true, sec: plan.rest }] : [])])).current;
  const [n, setN] = useState(-1), [left, setLeft] = useState(5), [paused, setPaused] = useState(false), [end, setEnd] = useState<{ min: number; kcal: number; reps: number } | null>(null), [cam, setCam] = useState(false), [reps, setReps] = useState(0);
  const fest = isFest(state.settings), done = useRef({ sec: 0, kcal: 0, reps: 0 }), at = useRef({ n: -1, left: 5, last: performance.now(), beep: 6 }), total = steps.length, warned = useRef(new Set<string>()), over = useRef(false);
  const cur = steps[Math.max(0, n)], rest = n < 0 || cur.rest, of = plan.list.length * plan.rounds, no = Math.min(of, Math.floor(Math.max(0, n) / 2) + 1);
  const { coach, ears } = useStore().settings, mute = useRef(false), on = useRef(coach); on.current = coach;
  const say = (t: string) => { if (on.current && !mute.current) tell(t).then((ok) => { if (!ok) { mute.current = true; toast('На телефоне нет русского голоса. Включите его в настройках синтеза речи'); } }); };
  useEffect(() => { say(`${plan.title}. Начинаем с упражнения: ${steps[0].m.name}. ${steps[0].m.hint}`); return hush; }, []);
  const finish = async (save = true) => {
    if (over.current) return; over.current = true;
    const { sec, kcal, reps } = done.current; if (sec < 45 || !save) return onEnd(); setCam(false);
    say(`Готово! ${cheer(new Date().getDate())}`); setEnd({ min: sec / 60, kcal, reps }); chime('win'); navigator.vibrate?.([80, 60, 160]); setTimeout(() => burst(innerWidth / 2, innerHeight / 3), 150);
    await record(plan.title, sec / 60, kcal, plan.set).catch((e) => toast(errText(e)));
  };
  const go = (to: number) => { const a = at.current; if (to >= total) { a.n = total; finish(); return; } a.n = to; a.left = steps[to].sec; a.beep = 4; setN(to); setLeft(a.left); const x = steps[to]; if (!x.rest) { setReps(0); beep(990, 0.25); navigator.vibrate?.(60); say(`Начали! ${x.m.name}`); } else say(`${cheer(to)} Отдых. Дальше ${x.m.name.toLowerCase()}. ${x.m.hint}`); };
  useEffect(() => { if (phone) Phone.awake({ on: true }).catch(() => {}); else (navigator as any).wakeLock?.request('screen').catch(() => {}); return () => { if (phone) Phone.awake({ on: false }).catch(() => {}); }; }, []);
  const step = useRef(() => {});
  step.current = () => {
    const a = at.current, now = performance.now(), dt = Math.min(1.5, (now - a.last) / 1000); a.last = now; if (paused || end || a.n >= total) return; // экран погас без службы — тренировка подождёт
    a.left -= dt; if (a.n >= 0) { const s = steps[a.n]; done.current.sec += dt; done.current.kcal += burn(s.rest ? 1.5 : s.m.met, kg, dt); }
    const s0 = steps[a.n]; if (a.n >= 0 && !s0.rest) { const half = s0.sec / 2; if (/^.*(смените|меняйте)/i.test(s0.m.hint) && a.left <= half && a.left + dt > half) say('Половина. Меняем сторону'); else if (a.left <= 10 && a.left + dt > 10) say('Ещё десять секунд'); }
    const c = Math.ceil(a.left); if (c < a.beep && c > 0) { a.beep = c; if (c <= 3) beep(660); }
    if (a.left <= 0) go(a.n + 1); else setLeft(a.left);
  };
  // Когда экран погашен, страница почти не просыпается сама: её будит служба с таймером.
  const act = useRef((_: Act) => {});
  act.current = (x) => { if (end) return; if (x === 'next') { setPaused(false); go(at.current.n + 1); } else if (x === 'pause') { hush(); setPaused(true); } else if (x === 'go') setPaused(false); else if (x === 'left') say(`Осталось ${Math.ceil(at.current.left)}`); else if (x === 'again') say(`${cur.m.name}. ${cur.m.hint}`); else if (x === 'end') finish(); };
  useEffect(() => { at.current.last = performance.now(); if (paused || end) return; const id = setInterval(() => step.current(), 100); return () => clearInterval(id); }, [paused, end]);
  useEffect(() => { if (!phone) return; const off = [Phone.addListener('tick', () => step.current()), Phone.addListener('act', (x) => act.current(x.do)), Phone.addListener('ears', (x) => { toast(x.text); if (x.off) saveSettings({ ears: false }); })]; return () => { off.forEach((p) => p.then((x) => x.remove())); Phone.workEnd().catch(() => {}); }; }, []);
  useEffect(() => { if (!phone) return; if (end) { Phone.workEnd().catch(() => {}); return; } const next = steps[n + 1]; Phone.work({ title: rest ? `Отдых, дальше ${cur.m.name.toLowerCase()}` : cur.m.name, next: !rest && next ? `Дальше: ${next.m.name.toLowerCase()}` : plan.title, color: '#1f6f75', left: Math.round(at.current.left * 1000), full: (n < 0 ? 5 : cur.sec) * 1000, n: no, of, paused, rest }).catch(() => {}); }, [n, paused, end]);
  useEffect(() => { if (!phone || !ears) return; Phone.ears({ on: true }).then((x) => { if (!x.ok) { toast(x.why ?? 'Голос не включился'); saveSettings({ ears: false }); } }, (e) => toast(errText(e))); return () => { Phone.ears({ on: false }).catch(() => {}); }; }, [ears]);
  useBack(true, () => (end ? onEnd() : paused ? finish() : (hush(), setPaused(true))));
  const felt = once((f: Feel) => saveSettings({ level: { ...state.settings.level, [plan.id]: nextLevel(state.settings.level[plan.id] ?? 0, f) } }).then(onEnd, onEnd));
  if (end) return <main class="player done">{fest && <Snow box />}<div class="stage"><Show m={DANCE} live /></div><h1>Готово!</h1><p class="big">{fmt(end.kcal)}<small> ккал за {fmt(Math.max(1, end.min))} мин</small></p>{end.reps > 0 && <p class="sub">{fmt(end.reps)} {plural(end.reps, 'повтор', 'повтора', 'повторов')} на камере</p>}
    <h2>Как было?</h2><div class="row feel">{([['easy', 'Легко'], ['ok', 'В самый раз'], ['hard', 'Тяжело']] as const).map(([k, l]) => <button type="button" class="btn" key={k} onClick={() => felt(k)}>{l}</button>)}</div></main>;
  const full = n < 0 ? 5 : cur.sec, C = 2 * Math.PI * 47, counted = cam && !rest && counts(cur.m.id);
  return <main class={`player ${rest ? 'rest' : ''} ${cam ? 'seen' : ''}`}>{fest && !cam && <Snow box />}
    <header class="head"><IconBtn n="close" label="Закончить тренировку" onClick={() => { hush(); setPaused(true); }} /><h1 class="count">{no}/{of}</h1><LookBtn />
      <IconBtn n="video" on={cam} label={cam ? 'Выключить камеру' : 'Считать повторы камерой'} onClick={() => setCam(!cam)} />
      {phone && <IconBtn n="mic" on={ears} label={ears ? 'Не слушать команды' : 'Слушать команды голосом'} onClick={() => saveSettings({ ears: !ears }).catch((e) => toast(errText(e)))} />}
      <IconBtn n={coach ? 'sound' : 'mute'} label={coach ? 'Выключить голос тренера' : 'Включить голос тренера'} onClick={() => { if (coach) hush(); mute.current = false; saveSettings({ coach: !coach }).catch((e) => toast(errText(e))); }} /></header>
    <div class="stage">{cam && <Watch m={cur.m} rest={rest} paused={paused} onFail={(e) => { setCam(false); toast(e); }} onRep={(k) => { setReps(k); done.current.reps++; beep(1320, 0.05); if (k % 10 === 0) say(String(k)); }} onSay={(k) => { if (!warned.current.has(k)) { warned.current.add(k); say(WARN[k]); } }} />}
      {!cam && <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" class="track" /><circle cx="50" cy="50" r="47" class="ring" stroke-dasharray={C} stroke-dashoffset={C * (1 - left / full)} /></svg>}<Show m={cur.m} live={!paused} />{counted && <b class="reps" aria-label="Повторов">{reps}</b>}</div>
    <p class="clock" role="timer">{Math.ceil(left)}</p><h2>{rest ? `Дальше: ${cur.m.name.toLowerCase()}` : cur.m.name}</h2><p class="sub">{cur.m.hint}</p>
    {paused ? <div class="row"><button type="button" class="round" aria-label="Закончить" onClick={() => finish()}><Icon n="stop" /></button><button type="button" class="round on" aria-label="Продолжить" onClick={() => setPaused(false)}><Icon n="play" /></button></div>
      : <div class="row"><button type="button" class="round" aria-label="Пауза" onClick={() => { hush(); setPaused(true); }}><Icon n="pause" /></button><button type="button" class="round" aria-label="Пропустить" onClick={() => go(n + 1)}><Icon n="skip" /></button></div>}</main>;
}

const GEAR: [string, string][] = [['w', 'две бутылки воды или гантели'], ['chair', 'стул'], ['wall', 'стена'], ['back', 'стена'], ['behind', 'стена']];
/** Набор на сегодня: что внутри, и кнопка «Другой набор». */
export function Workout({ id, onBack, onPlay }: { id: string; onBack: () => void; onPlay: (p: Plan) => void }) {
  const { settings: s, days } = useStore(), g = GROUPS.find((x) => x.id === id)!, [n, setN] = useState(() => setOf(g, dayKey(), days)), level = s.level[id] ?? 0, p = planOf(g, n, s.gear, level), list = p.list.map(move);
  const need = [...new Set(GEAR.filter(([k]) => list.some((m) => m.gear?.split(' ').includes(k))).map((x) => x[1]))];
  return <main class="workout"><Head title={g.title} onBack={onBack} t="sport" />
    <p class="sub">{Math.round(seconds(p) / 60)} мин, {fmt(planKcal(p, s.profile?.weight ?? 65))} ккал{p.rounds > 1 ? `, ${p.rounds} круга` : ''}{level ? `, ${level > 0 ? 'труднее' : 'легче'} обычного` : ''}{need.length ? `. Понадобится: ${need.join(', ')}` : ''}</p>
    {g.sets[n].some(heavy) && <div class="chips seg">{([[false, 'Без груза'], [true, 'С грузом']] as const).map(([v, l]) => <button type="button" key={l} aria-pressed={s.gear === v} onClick={() => saveSettings({ gear: v }).catch((e) => toast(errText(e)))}>{l}</button>)}</div>}
    <LookBtn row />
    <ol class="moves">{list.map((m, i) => <li key={i + m.id}><Pic m={m} /><span><b>{m.name}</b><small>{m.hint}</small></span></li>)}</ol>
    <button type="button" class="btn ghost wide" onClick={() => setN((n + 1) % g.sets.length)}><Icon n="again" />Другой набор<small> {n + 1} из {g.sets.length}</small></button>
    <Bar><button type="button" class="btn wide" onClick={() => onPlay(p)}><Icon n="play" />Начать</button></Bar></main>;
}

/** Часы присылают пульс с опозданием, поэтому прошлую тренировку смотрим при следующем входе. */
async function pulse() {
  const s = state.settings; if (!phone || !s.health) return; const date = Object.keys(state.days).filter((d) => state.days[d].moves?.some((m) => m.set)).sort().pop(); if (!date) return;
  const moves = state.days[date].moves!, i = moves.map((m) => !!m.set).lastIndexOf(true), m = moves[i]; if (m.hr !== undefined || Date.now() - m.time > 3 * 864e5) return;
  const { avg } = await Phone.heart({ from: m.time - m.min * 60_000, to: m.time }); if (!avg) return;
  await saveDay(date, { moves: moves.map((x, j) => (j === i ? { ...x, hr: avg } : x)) }); const id = m.set!.split(':')[0], l = s.level[id] ?? 0;
  if (tooHard(avg, s.profile?.age ?? 35) && l > -3) await saveSettings({ level: { ...s.level, [id]: l - 1 } });
}

let parts = false; // помним выбранную вкладку, пока приложение открыто
export function Sport({ onOpen }: { onOpen: (id: string) => void }) {
  const { settings: s, days } = useStore(), kg = s.profile?.weight ?? 65, day = days[dayKey()], moves = day?.moves ?? [], fest = isFest(s);
  const [h, setH] = useState<Health | null>(null), [src, setSrc] = useState<string[]>([]), [what, setWhat] = useState(0), [min, setMin] = useState(30), [pace, setPace] = useState(1), [name, setName] = useState('');
  const [label, met] = HAND[what] ?? ['', 4], own = !HAND[what], title = own ? name.trim() : label, spent = burn(met * PACE[pace][1], kg, min * 60);
  useEffect(() => { if (!phone || !s.health) return; const d = new Date(); d.setHours(0, 0, 0, 0); Phone.healthRead({ from: +d, to: Date.now() }).then(setH, () => setH(null)); Phone.healthApps().then((r) => setSrc(r.apps.filter((a) => a.on).map((a) => a.name)), () => {}); }, [s.health]);
  useEffect(() => { pulse().catch(() => {}); pull(true).catch(() => {}); }, []);
  const [open, setOpen] = useState(false), [part, setPart] = useState(parts), all = GROUPS.filter((g) => !!g.part === part && (!g.fest || fest)), did = new Set(moves.map((m) => m.set?.split(':')[0])), plus = earned([{ title, kcal: Math.round(spent), own }], s.profile?.activity);
  return (
    <main class="sport"><Page title="Движение" t="sport" />
      {(moves.length > 0 || h) && <section class={h && h.kcal > 0 && moves.length ? 'facts four' : 'facts'}>{h && <div><b>{fmt(h.steps)}</b><span>шагов</span></div>}{h && h.kcal > 0 && <div><b>{fmt(h.kcal)}</b><span>активных ккал за день</span></div>}{moves.length > 0 && <><div><b>{fmt(moves.reduce((a, m) => a + m.kcal, 0))}</b><span>ккал на тренировках</span></div><div><b>{fmt(moves.reduce((a, m) => a + m.min, 0))}</b><span>мин тренировок</span></div></>}</section>}
      {h && <p class="sub from">Шаги{h.kcal > 0 ? ' и активные ккал' : ''}: {src.length ? src.join(', ') : 'Health Connect'}</p>}
      <section class="fold own"><button type="button" class="line" aria-expanded={open} onClick={() => setOpen(!open)}><i class="dot"><Icon n="plus" /></i><span class="grow"><b>Записать своё занятие</b><small>Снег, прогулка, уборка</small></span><Icon n="next" /></button>
        {open && <div class="inside"><h3>Чем занимались<span>ккал за {min} мин</span></h3><div class="acts" role="group" aria-label="Занятие">{[...HAND.map((o) => [o[0], o[1]] as const), ['Своё', 4] as const].map(([l, met], i) => <button type="button" key={l} aria-pressed={what === i} onClick={() => setWhat(i)}><b>{l}</b><small>{fmt(burn(met * PACE[pace][1], kg, min * 60))} ккал</small></button>)}</div>
        {own && <label class="field own-name" for="own"><span>Чем занимались</span><input id="own" maxLength={40} placeholder="Например, мыл машину" value={name} onInput={(e) => setName(e.currentTarget.value)} /></label>}
        <h3>Темп</h3><div class="seg pace" role="group" aria-label="Темп">{PACE.map(([l], i) => <button type="button" key={l} aria-pressed={pace === i} onClick={() => setPace(i)}>{l}</button>)}</div>
        <h3>Сколько минут</h3><div class="mins"><Step value={min} label="Минуты" unit="мин" min={5} onMinus={() => setMin(Math.max(5, min - 5))} onPlus={() => setMin(Math.min(600, min + 5))} /><div class="chips small">{[15, 30, 45, 60, 90].map((m) => <button type="button" key={m} aria-pressed={min === m} onClick={() => setMin(m)}>{m}</button>)}</div></div>
        <button type="button" class="btn wide" disabled={!title} onClick={once(() => record(title, min, spent, undefined, own).then(() => { setOpen(false); toast(plus ? `Записано, +${fmt(plus)} ккал к остатку` : 'Записано. Это уже учтено в вашей норме'); }).catch((e) => toast(errText(e))))}>Записать · {fmt(spent)} ккал</button></div>}</section>
      {moves.length > 0 && <section><h2>Сегодня</h2>{moves.map((m, i) => <div class="entry" key={m.hc ?? m.time}><span class="ph" style={{ background: 'var(--leaf)' }}><Icon n="run" /></span><span class="grow"><b>{m.title}</b><small>{fmt(m.min)} мин{m.hc ? `, ${m.app ?? 'Health Connect'}` : ''}</small></span><strong>{fmt(m.kcal)}</strong><IconBtn n="close" label={`Убрать: ${m.title}`} onClick={() => saveDay(dayKey(), (d) => ({ moves: d.moves?.filter((x) => x.time !== m.time || x.hc !== m.hc), ...(m.hc ? { gone: [...(d.gone ?? []), m.hc] } : {}) })).catch((e) => toast(errText(e)))} /></div>)}</section>}
      <Link />
      <div class="chips seg">{([[false, 'Всё тело'], [true, 'По частям']] as const).map(([v, l]) => <button type="button" key={l} aria-pressed={part === v} onClick={() => { parts = v; setPart(v); }}>{l}</button>)}</div>
      <section class={part ? 'plans parts' : 'plans'}>{all.map((g) => { const p = planOf(g, setOf(g, dayKey(), days), s.gear, s.level[g.id]); return <button type="button" key={g.id} style={{ '--c': g.color }} onClick={() => onOpen(g.id)}><span class="grow"><b>{g.title}</b><small>{g.sub}</small><em>{did.has(g.id) ? 'Сделано' : `${Math.round(seconds(p) / 60)} мин`}</em></span><Pic m={move(g.fest ? 'snow' : p.list[1])} /></button>; })}</section>
    </main>
  );
}
