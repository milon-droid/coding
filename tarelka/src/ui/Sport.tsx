import { useEffect, useRef, useState } from 'preact/hooks';
import { burn, GROUPS, move, planKcal, planOf, seconds, setOf, type Move, type Plan } from '../data/moves';
import { Phone, phone, type Health } from '../lib/native';
import { dayKey } from '../lib/nutrition';
import { cheer, hush, tell } from '../lib/coach';
import { saveDay, saveSettings, state } from '../lib/store';
import { burst, isFest, Snow } from './fest';
import { errText, fmt, Head, Icon, IconBtn, Num, toast, useBack, useStore, Page } from './kit';

/** Фигурка: плавно ходит между двумя позами упражнения. */
export function Figure({ m, live }: { m: Move; live: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  const pose = (t: number) => m.a.map((v, i) => v + (m.b[i] - v) * t);
  const path = (p: number[]) => { const q = (i: number) => `${p[i * 2].toFixed(1)} ${p[i * 2 + 1].toFixed(1)}`; return [`M${q(1)}L${q(2)}`, `M${q(1)}L${q(3)}L${q(4)}M${q(2)}L${q(7)}L${q(8)}`, `M${q(1)}L${q(5)}L${q(6)}M${q(2)}L${q(9)}L${q(10)}`, m.gear?.split(' ').includes('w') ? `M${q(4)}h.01M${q(6)}h.01` : '']; };
  useEffect(() => {
    if (!live) return; let id = 0; const t0 = performance.now(), el = ref.current!, l = el.querySelectorAll('path'), h = el.querySelector('circle')!;
    const tick = (n: number) => { const p = pose((1 - Math.cos(((n - t0) / 1000 / m.pace) * 2 * Math.PI)) / 2), d = path(p); l[2].setAttribute('d', d[1]); l[3].setAttribute('d', d[0]); l[4].setAttribute('d', d[2]); l[5].setAttribute('d', d[3]); h.setAttribute('cx', String(p[0])); h.setAttribute('cy', String(p[1])); id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick); return () => cancelAnimationFrame(id);
  }, [m, live]);
  const p = pose(0.8), d = path(p);
  return <svg ref={ref} class="figure" viewBox="-4 -4 108 104" aria-hidden="true"><path d="M4 96H96" class="ground" /><path d={m.gear?.includes('chair') ? 'M16 72H34M18 72V95M32 72V95M17 72V44' : m.gear === 'wall' ? 'M79 6V95' : m.gear === 'back' ? 'M28 6V95' : ''} class="prop" /><path d={d[1]} class="far" /><path d={d[0]} class="body" /><path d={d[2]} class="near" /><path d={d[3]} class="load" /><circle cx={p[0]} cy={p[1]} r="7.500" /></svg>;
}

let audio: AudioContext | undefined;
const beep = (hz: number, sec = 0.12) => { try { audio ??= new AudioContext(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.15, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + sec); o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + sec); } catch { /* без звука */ } };

export async function record(title: string, min: number, kcal: number, set?: string) {
  const date = dayKey(); await saveDay(date, { moves: [...(state.days[date]?.moves ?? []), { title, min: Math.max(1, Math.round(min)), kcal: Math.round(kcal), time: Date.now(), ...(set ? { set } : {}) }] });
}

export function Player({ plan, kg, onEnd }: { plan: Plan; kg: number; onEnd: () => void }) {
  const steps = useRef(Array.from({ length: plan.rounds }).flatMap(() => plan.list).flatMap((id, i, l) => [{ m: move(id), rest: false, sec: plan.work }, ...(i < l.length - 1 ? [{ m: move(l[i + 1]), rest: true, sec: plan.rest }] : [])])).current;
  const [n, setN] = useState(-1), [left, setLeft] = useState(5), [paused, setPaused] = useState(false), [end, setEnd] = useState<{ min: number; kcal: number } | null>(null);
  const fest = isFest(state.settings), done = useRef({ sec: 0, kcal: 0 }), at = useRef({ n: -1, left: 5, last: performance.now(), beep: 6 }), total = steps.length;
  const cur = steps[Math.max(0, n)], rest = n < 0 || cur.rest;
  const { coach } = useStore().settings, mute = useRef(false), on = useRef(coach); on.current = coach;
  const say = (t: string) => { if (on.current && !mute.current) tell(t).then((ok) => { if (!ok) { mute.current = true; toast('На телефоне нет русского голоса. Включите его в настройках синтеза речи'); } }); };
  useEffect(() => { say(`${plan.title}. Начинаем с упражнения: ${steps[0].m.name}. ${steps[0].m.hint}`); return hush; }, []);
  const finish = async (save = true) => {
    const { sec, kcal } = done.current; if (sec < 45 || !save) return onEnd();
    say(`Готово! ${cheer(new Date().getDate())}`); setEnd({ min: sec / 60, kcal }); beep(880, 0.5); navigator.vibrate?.([80, 60, 160]); setTimeout(() => burst(innerWidth / 2, innerHeight / 3), 150);
    await record(plan.title, sec / 60, kcal, plan.set).catch((e) => toast(errText(e)));
  };
  const go = (to: number) => { const a = at.current; if (to >= total) { a.n = total; finish(); return; } a.n = to; a.left = steps[to].sec; a.beep = 4; setN(to); setLeft(a.left); const x = steps[to]; if (!x.rest) { beep(990, 0.25); navigator.vibrate?.(60); say(`Начали! ${x.m.name}`); } else say(`${cheer(to)} Отдых. Дальше ${x.m.name.toLowerCase()}. ${x.m.hint}`); };
  useEffect(() => { if (phone) Phone.awake({ on: true }).catch(() => {}); else (navigator as any).wakeLock?.request('screen').catch(() => {}); return () => { if (phone) Phone.awake({ on: false }).catch(() => {}); }; }, []);
  useEffect(() => {
    if (paused || end) return; at.current.last = performance.now();
    const id = setInterval(() => {
      const a = at.current, now = performance.now(), dt = Math.min(1.5, (now - a.last) / 1000); a.last = now; if (a.n >= total) return; // свернули приложение — тренировка подождёт
      a.left -= dt; if (a.n >= 0) { const s = steps[a.n]; done.current.sec += dt; done.current.kcal += burn(s.rest ? 1.5 : s.m.met, kg, dt); }
      const s0 = steps[a.n]; if (a.n >= 0 && !s0.rest) { const half = s0.sec / 2; if (/^.*(смените|меняйте)/i.test(s0.m.hint) && a.left <= half && a.left + dt > half) say('Половина. Меняем сторону'); else if (a.left <= 10 && a.left + dt > 10) say('Ещё десять секунд'); }
      const c = Math.ceil(a.left); if (c < a.beep && c > 0) { a.beep = c; if (c <= 3) beep(660); }
      if (a.left <= 0) go(a.n + 1); else setLeft(a.left);
    }, 100);
    return () => clearInterval(id);
  }, [paused, end]);
  useBack(true, () => (end ? onEnd() : (hush(), setPaused(true))));
  if (end) return <main class="player done" style={{ '--c': plan.color }}>{fest && <Snow box />}<Figure m={move('jacks')} live /><h1>Готово!</h1><p class="big">{fmt(end.kcal)}<small> ккал за {fmt(Math.max(1, end.min))} мин</small></p><button type="button" class="btn" onClick={onEnd}>Отлично</button></main>;
  const full = n < 0 ? 5 : cur.sec, C = 2 * Math.PI * 47;
  return <main class={rest ? 'player rest' : 'player'} style={{ '--c': plan.color }}>{fest && <Snow box />}
    <header class="head"><IconBtn n="close" label="Закончить тренировку" onClick={() => { hush(); setPaused(true); }} /><h1>{plan.title}</h1><IconBtn n={coach ? 'sound' : 'mute'} label={coach ? 'Выключить голос тренера' : 'Включить голос тренера'} onClick={() => { if (coach) hush(); mute.current = false; saveSettings({ coach: !coach }).catch((e) => toast(errText(e))); }} /><span class="count">{Math.min(plan.list.length * plan.rounds, Math.floor(Math.max(0, n) / 2) + 1)}/{plan.list.length * plan.rounds}</span></header>
    <div class="stage"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" class="track" /><circle cx="50" cy="50" r="47" class="ring" stroke-dasharray={C} stroke-dashoffset={C * (1 - left / full)} /></svg><Figure m={cur.m} live={!paused} /></div>
    <p class="clock" role="timer">{Math.ceil(left)}</p><h2>{rest ? `Дальше: ${cur.m.name.toLowerCase()}` : cur.m.name}</h2><p class="sub">{cur.m.hint}</p>
    {paused ? <div class="row"><button type="button" class="btn ghost" onClick={() => finish()}>Закончить</button><button type="button" class="btn" onClick={() => setPaused(false)}><Icon n="play" />Продолжить</button></div>
      : <div class="row"><button type="button" class="btn ghost" onClick={() => { hush(); setPaused(true); }}><Icon n="pause" />Пауза</button><button type="button" class="btn ghost" onClick={() => go(n + 1)}>Пропустить<Icon n="next" /></button></div>}</main>;
}

const OTHER: [string, number][] = [['Ходьба', 3.5], ['Бег', 8.3], ['Велосипед', 6.8], ['Танцы', 5], ['Уборка', 3.3], ['Футбол', 7]];
const GEAR: [string, string][] = [['w', 'две бутылки воды или гантели'], ['chair', 'стул'], ['wall', 'стена'], ['back', 'стена']];
/** Набор на сегодня: что внутри, и кнопка «Другой набор». */
export function Workout({ id, onBack, onPlay }: { id: string; onBack: () => void; onPlay: (p: Plan) => void }) {
  const { settings: s, days } = useStore(), g = GROUPS.find((x) => x.id === id)!, [n, setN] = useState(() => setOf(g, dayKey(), days)), p = planOf(g, n), list = p.list.map(move);
  const need = [...new Set(GEAR.filter(([k]) => list.some((m) => m.gear?.split(' ').includes(k))).map((x) => x[1]))];
  return <main class="workout" style={{ '--c': g.color }}><Head title={g.title} onBack={onBack} t="sport" />
    <p class="sub">{Math.round(seconds(p) / 60)} мин, {fmt(planKcal(p, s.profile?.weight ?? 65))} ккал{p.rounds > 1 ? `, ${p.rounds} круга` : ''}{need.length ? `. Понадобится: ${need.join(', ')}` : ''}</p>
    <ol class="moves">{list.map((m, i) => <li key={i + m.id}><Figure m={m} live={false} /><span><b>{m.name}</b><small>{m.hint}</small></span></li>)}</ol>
    <button type="button" class="btn ghost wide" onClick={() => setN((n + 1) % g.sets.length)}><Icon n="again" />Другой набор<small> {n + 1} из {g.sets.length}</small></button>
    <div class="bar"><button type="button" class="btn wide" onClick={() => onPlay(p)}><Icon n="play" />Начать</button></div></main>;
}

let parts = false; // помним выбранную вкладку, пока приложение открыто
export function Sport({ onOpen }: { onOpen: (id: string) => void }) {
  const { settings: s, days } = useStore(), kg = s.profile?.weight ?? 65, day = days[dayKey()], moves = day?.moves ?? [], fest = isFest(s);
  const [h, setH] = useState<Health | null>(null), [what, setWhat] = useState(0), [min, setMin] = useState(30);
  useEffect(() => { if (!phone || !s.health) return; const d = new Date(); d.setHours(0, 0, 0, 0); Phone.healthRead({ from: +d, to: Date.now() }).then(setH, () => setH(null)); }, [s.health]);
  const [part, setPart] = useState(parts), all = GROUPS.filter((g) => !!g.part === part && (!g.fest || fest)), did = new Set(moves.map((m) => m.set?.split(':')[0]));
  return (
    <main class="sport"><Page title="Движение" t="sport" />
      {(moves.length > 0 || h) && <section class="facts">{h && <div><b>{fmt(h.steps)}</b><span>шагов</span></div>}{h && h.kcal > 0 && <div><b>{fmt(h.kcal)}</b><span>ккал по шагомеру</span></div>}<div><b>{fmt(moves.reduce((a, m) => a + m.kcal, 0))}</b><span>ккал на тренировках</span></div><div><b>{fmt(moves.reduce((a, m) => a + m.min, 0))}</b><span>мин</span></div></section>}
      <div class="chips seg">{([[false, 'Всё тело'], [true, 'По частям']] as const).map(([v, l]) => <button type="button" key={l} aria-pressed={part === v} onClick={() => { parts = v; setPart(v); }}>{l}</button>)}</div>
      <section class={part ? 'plans parts' : 'plans'}>{all.map((g) => { const p = planOf(g, setOf(g, dayKey(), days)); return <button type="button" key={g.id} style={{ '--c': g.color }} onClick={() => onOpen(g.id)}><span class="grow"><b>{g.title}</b><small>{g.sub}</small><em>{did.has(g.id) ? 'Сделано' : `${Math.round(seconds(p) / 60)} мин`}</em></span><Figure m={move(g.fest ? 'snow' : p.list[1])} live={false} /></button>; })}</section>
      <p class="sub">Каждый день новый набор упражнений.</p>
      <section><details><summary>Записать своё</summary><div class="chips">{OTHER.map(([l], i) => <button type="button" key={l} aria-pressed={what === i} onClick={() => setWhat(i)}>{l}</button>)}</div>
        <Num id="mv" label="Сколько минут" min={1} max={600} value={min} onSet={setMin} /><button type="button" class="btn wide" onClick={() => record(OTHER[what][0], min, burn(OTHER[what][1], kg, min * 60)).then(() => toast('Записано')).catch((e) => toast(errText(e)))}>Записать · {fmt(burn(OTHER[what][1], kg, min * 60))} ккал</button></details></section>
      {moves.length > 0 && <section><h2>Сегодня</h2>{moves.map((m, i) => <div class="entry" key={m.time}><span class="ph" style={{ background: 'var(--leaf)' }}><Icon n="run" /></span><span class="grow"><b>{m.title}</b><small>{fmt(m.min)} мин</small></span><strong>{fmt(m.kcal)}</strong><IconBtn n="close" label={`Убрать: ${m.title}`} onClick={() => saveDay(dayKey(), { moves: moves.filter((_, j) => j !== i) }).catch((e) => toast(errText(e)))} /></div>)}</section>}
      <p class="sub pad">Больно или кружится голова? Остановитесь. При болезнях сердца и суставов и при беременности сначала спросите врача.</p>
    </main>
  );
}
