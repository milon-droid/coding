import { useEffect, useRef, useState } from 'preact/hooks';
import type { Move } from '../data/moves';
import { joints, sideOf, type Extra } from '../lib/rig';
import { cub, Toy } from '../lib/toy';
import { saveSettings } from '../lib/store';
import { isFest } from './fest';
import { Icon, useStore } from './kit';

const between = (m: Move, t: number) => m.a.map((v, i) => v + (m.b[i] - v) * t);
const wave = (sec: number, pace: number) => (1 - Math.cos((sec / pace) * 2 * Math.PI)) / 2;
type Look = { yaw: number; pitch: number; zoom: number; y: number };
/** Откуда смотреть сначала, чтобы движение было понятнее всего. */
const TURN: Record<string, number> = { lateral: 0.55, hammer: 0.55, wallpush: -0.25, bridge: 0.12, onebridge: 0.12, pike: 0.2 };
const start = (m: Move): Look => ({ yaw: (TURN[m.id] ?? 0.35) * sideOf(m.id), pitch: 0.16, zoom: 0.88, y: 36 });

const RING = Array.from({ length: 41 }, (_, i) => [Math.cos(i * Math.PI / 20) * 46, 0, Math.sin(i * Math.PI / 20) * 24]);
/** Человечек линиями: рисуем суставы в объёме с той же стороны, с какой смотрит зритель. */
function man(el: SVGSVGElement, m: Move, pose: number[], v: Look) {
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw), p = ([x, y, z]: number[]) => `${(50 + x * c - z * s).toFixed(1)} ${(96 - (y * Math.cos(v.pitch) - (x * s + z * c) * Math.sin(v.pitch))).toFixed(1)}`, L = (a: number[][]) => `M${a.map(p).join('L')}`;
  const j = joints(m.id, pose, m.gear), q = el.querySelectorAll('path'), near = (b: boolean) => j.lines.filter((_, i) => (c >= 0 ? j.near[i] : !j.near[i]) === b).map(L).join('');
  q[0].setAttribute('d', L(RING)); q[1].setAttribute('d', j.prop.map(L).join('')); q[2].setAttribute('d', near(false)); q[3].setAttribute('d', L(j.body)); q[4].setAttribute('d', near(true)); q[5].setAttribute('d', j.load.map(L).join(''));
  const [x, y] = p(j.head).split(' '), h = el.querySelector('circle')!; h.setAttribute('cx', x); h.setAttribute('cy', y);
}
const Man = ({ r }: { r: (e: SVGSVGElement | null) => void }) => <svg ref={r} class="figure" viewBox="-4 -4 108 108" aria-hidden="true"><path class="ground" /><path class="prop" /><path class="far" /><path class="body" /><path class="near" /><path class="load" /><circle r="7.500" /></svg>;

let fails = false; // нет WebGL 2 — дальше показываем человечка
/** Упражнение вживую: Барсик или человечек. Пальцем можно повернуть и посмотреть с любой стороны. */
export function Show({ m, live }: { m: Move; live: boolean }) {
  const { settings } = useStore(), [bad, setBad] = useState(fails), isCub = settings.look !== 'man' && !bad, box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), svg = useRef<SVGSVGElement | null>(null);
  const view = useRef(start(m)), from = useRef<number[] | null>(null), last = useRef<number[]>(between(m, 0.8)), on = useRef(live), hat = isFest(settings), now = useRef({ m, hat }), since = useRef(0), dirty = useRef(true); on.current = live;
  const kept = useRef(m.id); if (kept.current !== m.id) { kept.current = m.id; from.current = last.current; since.current = performance.now(); view.current = start(m); }
  if (now.current.m !== m || now.current.hat !== hat) { now.current = { m, hat }; dirty.current = true; }
  useEffect(() => {
    let id = 0, toy: Toy | null = null, t0 = performance.now(), sec = 0, prev = t0, slow = 0, painted = 0, gone = false;
    const size = () => { if (!box.current) return; const c = cv.current, r = box.current.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); if (c) { c.width = Math.max(2, Math.round(r.width * k)); c.height = Math.max(2, Math.round(r.height * k)); } dirty.current = true; };
    const ro = new ResizeObserver(size); ro.observe(box.current!); size();
    const draw = (at: number) => {
      id = requestAnimationFrame(draw); const { m, hat } = now.current, dt = at - prev; prev = at; slow = slow * 0.92 + Math.min(400, dt) * 0.08; if (on.current) sec += Math.min(0.1, dt / 1000);
      const k = from.current ? Math.max(0, Math.min(1, (at - since.current) / 450)) : 1, aim = between(m, wave(sec, m.pace)), pose = k < 1 ? aim.map((x, i) => from.current![i] + (x - from.current![i]) * k * k * (3 - 2 * k)) : aim; last.current = pose;
      if (!on.current && k === 1 && !dirty.current && !turning.current) return; dirty.current = false;
      if (!isCub) { if (svg.current) man(svg.current, m, pose, view.current); return; }
      // Совсем медленная графика: рисуем реже, чтобы кнопки отвечали.
      if (!toy || (slow > 45 && at - painted < 85)) { if (toy) dirty.current = true; return; } painted = at; const x: Extra = { hat, gear: m.gear, wag: at / 420, breath: Math.sin(at / 700), blink: at % 4200 < 130 };
      toy.draw(m.id, pose, view.current, x);
      // Слабый телефон: меньше слоёв шерсти, зато движение ровное.
      if (slow > 30 && at - t0 > 900 && toy.shells > 5) { toy.shells -= 3; slow = 16; t0 = at; }
    };
    if (isCub) cub().then((c) => { if (gone || !cv.current) return; try { toy = new Toy(cv.current, c); dirty.current = true; cv.current.dataset.ready = '1'; } catch { fails = true; setBad(true); } }, () => { fails = true; setBad(true); });
    id = requestAnimationFrame(draw); return () => { gone = true; cancelAnimationFrame(id); ro.disconnect(); toy?.free(); };
  }, [isCub]);
  const turning = useRef<{ x: number; y: number } | null>(null);
  const down = (e: PointerEvent) => { turning.current = { x: e.clientX, y: e.clientY }; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); };
  const go = (e: PointerEvent) => { const t = turning.current; if (!t) return; const v = view.current; v.yaw -= (e.clientX - t.x) * 0.011; v.pitch = Math.max(-0.1, Math.min(1.35, v.pitch + (e.clientY - t.y) * 0.008)); t.x = e.clientX; t.y = e.clientY; };
  const key = (e: KeyboardEvent) => { const d = { ArrowLeft: 0.3, ArrowRight: -0.3 }[e.key]; if (d) { view.current.yaw += d; turning.current = { x: 0, y: 0 }; setTimeout(() => { turning.current = null; }, 60); } };
  return <div class="show" ref={box} role="img" tabIndex={0} aria-label={`${m.name}. Поверните пальцем`} onPointerDown={down} onPointerMove={go} onPointerUp={() => { turning.current = null; }} onPointerCancel={() => { turning.current = null; }} onDblClick={() => { view.current = start(m); }} onKeyDown={key}>
    {isCub ? <canvas key="cub" ref={cv} /> : <Man key="man" r={(e) => { svg.current = e; }} />}</div>;
}
/** Кнопка: Барсик или человечек. */
/** Горит — упражнения показывает Барсик, выключен — человечек. */
export const LookBtn = ({ row }: { row?: boolean }) => { const { settings: s } = useStore(), man = s.look === 'man'; return <button type="button" role="switch" aria-checked={!man} class={row ? 'look row-l' : 'look'} aria-label="Упражнения показывает Барсик" onClick={() => saveSettings({ look: man ? 'cub' : 'man' })}>{row && <b>{man ? 'Показывает человечек' : 'Показывает Барсик'}</b>}<i><span>{man ? <Icon n="man" /> : <img src="irbis/joy.webp" alt="" />}</span></i></button>; };

/** Картинка для списков: Барсик нарисован заранее, человечек — тут же линиями. */
export function Pic({ m }: { m: Move }) {
  const { settings } = useStore();
  return settings.look === 'man' ? <Man key={m.id} r={(e) => { if (e) man(e, m, between(m, 0.8), start(m)); }} /> : <img class="figure cubpic" src={`irbis/m/${m.id}${isFest(settings) ? '-h' : ''}.webp`} alt="" loading="lazy" />;
}
