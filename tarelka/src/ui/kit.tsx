import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { isNight } from '../lib/remind';
import { state, subscribe } from '../lib/store';

export function useStore() {
  const [, tick] = useState(0);
  useEffect(() => subscribe(() => tick((n) => n + 1)), []);
  return state;
}
export const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');

const P: Record<string, string> = {
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9.5h.01',
  barcode: 'M4 6v12M8 6v12M11 6v12M15 6v12M17.5 6v12M20 6v12',
  label: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h3', text: 'M4 6h16M4 11h16M4 16h9', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.7-5 2.7 1.1-5.5L4 9.700l5.600-.7z', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  plan: 'M5 6h14v14H5zM5 10.500h14M9 3.500V7M15 3.500V7M9 15l2 2 4-4',
  day: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', chart: 'M5 20V11M12 20V4M19 20v-6', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.800h.01', mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11.500a6 6 0 0 0 12 0M12 18v3', cup: 'M5 6h12v8a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 8h1.500a2.500 2.500 0 0 1 0 5H17M9 3v1M13 3v1', drop: 'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', pan: 'M3 10h12v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM15 11.500h6M7 6c0-1 1-1 1-2M11 6c0-1 1-1 1-2', run: 'M14 5.500h.01M7 21l3-5 3 2v4M6 12l4-3.500 4 1.500 1.500 3H19M10 16l1.500-6', leaf: 'M5 19c0-9 5-14 14-14 0 9-4 14-11 14-1 0-2-.3-3-1M5 19c2-4 5-7 9-9',
  snow: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500L12 7l2.500-2.500M9.500 19.500L12 17l2.500 2.500', lamp: 'M9 18h6M10 21h4M8.500 15a6 6 0 1 1 7 0c-.6.5-.9 1.200-.9 2H9.400c0-.8-.3-1.500-.9-2z', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4', heart: 'M12 20s-7.500-4.500-7.500-10A4.200 4.200 0 0 1 12 7.500 4.200 4.200 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10z', widget: 'M4 4h7v9H4zM14 4h6v5h-6zM14 12h6v8h-6zM4 16h7v4H4z',
  sound: 'M4 9.500v5h4l5 4v-13l-5 4zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11', mute: 'M4 9.500v5h4l5 4v-13l-5 4zM17 9.500l4.500 5M21.500 9.500l-4.500 5', table: 'M4 10c0-2 3.600-3.500 8-3.500s8 1.500 8 3.500-3.600 3.500-8 3.500S4 12 4 10zM6 13l-1 7M18 13l1 7M12 13.500V20',
  man: 'M12 6.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM12 8.500v6M6 10l6-1 6 1M12 14.500l-3.500 7M12 14.500l3.500 7', video: 'M3 7h11v10H3zM14 10.500l7-3.500v10l-7-3.500', room: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5M12 8l4 2.200v4L12 16.400l-4-2.200v-4z', paw: 'M12 20c-3 0-5-1.300-5-3.300C7 14.500 9.500 12 12 12s5 2.500 5 4.700c0 2-2 3.300-5 3.300zM5.500 12.500h.01M9 8h.01M15 8h.01M18.500 12.500h.01',
  cube: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', check: 'M5 12.500l4.500 4.500L19 7', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', stop: 'M7 7h10v10H7z', skip: 'M6 5l10 7-10 7zM19 5v14', again: 'M20 11a8 8 0 1 0-2.500 6M20 5v6h-6', spark: 'M12 3l1.800 6.200L20 11l-6.200 1.800L12 19l-1.800-6.200L4 11l6.200-1.800zM19 17v4M17 19h4', save: 'M12 4v11M7.500 11L12 15.500 16.500 11M5 20h14',
};
export const Icon = ({ n, fill }: { n: string; fill?: boolean }) => (
  <svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={P[n]} /></svg>
);
export const IconBtn = ({ n, label, onClick, fill, on }: { n: string; label: string; onClick: () => void; fill?: boolean; on?: boolean }) => (
  <button type="button" class="icon-btn" aria-label={label} aria-pressed={on} onClick={onClick}><Icon n={n} fill={fill} /></button>
);
/** Куда ведут «i» и шестерёнка: App подставляет переходы, чтобы не тащить их через каждый экран. */
export type Topic = 'today' | 'cook' | 'sport' | 'progress' | 'add' | 'irbis' | 'vitamins';
export const go: { help: (t: Topic) => void; settings: () => void } = { help: () => {}, settings: () => {} };
export const Tools = ({ t }: { t: Topic }) => <><IconBtn n="info" label="Как пользоваться" onClick={() => go.help(t)} /><IconBtn n="gear" label="Настройки" onClick={() => go.settings()} /></>;
/** Заголовок вкладки: подсказка и настройки под рукой на каждой. */
export const Page = ({ title, t }: { title: string; t: Topic }) => <header class="page-head"><h1 class="page">{title}</h1><Tools t={t} /></header>;
export const Head = ({ title, onBack, t, children }: { title: string; onBack: () => void; t?: Topic; children?: ComponentChildren }) => (
  <header class="head"><IconBtn n="back" label="Назад" onClick={onBack} /><h1>{title}</h1>{children}{t && <Tools t={t} />}</header>
);

/** Числовое поле: пустое и неверное значение не затирает сохранённое. */
export function Num({ id, label, value, unit, min, max, step = 1, onSet }: { id: string; label: string; value: number | undefined; unit?: string; min: number; max: number; step?: number; onSet: (n: number) => void }) {
  const str = value === undefined ? '' : String(value), [text, setText] = useState(str), last = useRef(str);
  // Значение сменили снаружи — показываем его. Сразу при отрисовке, иначе отложенный эффект затёр бы только что введённое.
  if (last.current !== str) { last.current = str; setText(str); }
  const read = (t: string) => { const n = Number(t.replace(',', '.')); return { n, bad: t !== '' && !(n >= min && n <= max) }; }, { bad } = read(text);
  const commit = (t: string) => { const { n, bad } = read(t); if (t !== '' && !bad) { if (n !== value) onSet(n); } else setText(str); };
  return (
    <label class="field" for={id}><span>{label}{unit ? `, ${unit}` : ''}</span>
      <input id={id} inputMode={step < 1 ? 'decimal' : 'numeric'} value={text} aria-invalid={bad} onInput={(e) => setText(e.currentTarget.value)} onBlur={(e) => commit(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      {bad && <small class="err">От {min} до {max}</small>}
    </label>
  );
}

let show: ((t: string, undo?: () => void) => void) | undefined;
export const toast = (t: string, undo?: () => void) => show?.(t, undo);
export function Toast() {
  const [t, set] = useState<{ t: string; undo?: () => void } | null>(null);
  useEffect(() => {
    let id = 0;
    show = (text, undo) => { clearTimeout(id); set({ t: text, undo }); id = window.setTimeout(() => set(null), undo ? 6000 : 3500); };
    return () => { show = undefined; clearTimeout(id); };
  }, []);
  return <div class="toast-wrap" role="status">{t && <div class="toast">{t.t}{t.undo && <button type="button" onClick={() => { t.undo!(); set(null); }}>Вернуть</button>}</div>}</div>;
}
/** Ночью мягко отговариваем от еды. Записать всё равно можно. */
export const Night = () => { const r = useStore().settings.remind; return isNight(r) ? <p class="note night" role="note"><b>Уже ночь.</b> Сейчас лучше не есть: выпейте воды, а еду оставьте до утра.</p> : null; };
/** Кнопка «Назад» телефона внутри экрана: сначала закрывает вложенное. */
export function useBack(on: boolean, back: () => void) {
  const cb = useRef(back); cb.current = back;
  useEffect(() => { if (!on) return; const h = (e: Event) => { e.preventDefault(); cb.current(); }; document.addEventListener('inner-back', h); return () => document.removeEventListener('inner-back', h); }, [on]);
}
export const Step = ({ value, label, unit, onMinus, onPlus, min = 0, low }: { value: number | string; low?: boolean; label: string; unit: string; min?: number; onMinus: () => void; onPlus: () => void }) => (
  <div class="step" role="group" aria-label={label}><button type="button" aria-label={`${label}: меньше`} disabled={(low ?? +value <= min)} onClick={onMinus}><Icon n="minus" /></button><b>{value.toLocaleString('ru-RU')} <small>{unit}</small></b><button type="button" aria-label={`${label}: больше`} onClick={onPlus}><Icon n="plus" /></button></div>);
/** Кнопка внизу экрана. Страница оставляет под неё ровно столько места, сколько она занимает при любом шрифте. */
export function Bar({ children }: { children: ComponentChildren }) {
  const r = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = r.current!, m = b.closest('main'); if (!m) return; const f = () => { m.style.paddingBottom = `${b.offsetHeight + 20}px`; }, o = new ResizeObserver(f); o.observe(b); f(); return () => o.disconnect(); }, []);
  return <div class="bar" ref={r}>{children}</div>;
}
/** Переключатель-сценка: в кружке одна картинка, сдвинули — другая. */
export const Flip = ({ on, kind, label, text, hint, off, yes, onChange }: { on: boolean; kind: string; label: string; text: string; hint?: string; off: ComponentChildren; yes: ComponentChildren; onChange: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} class={`flip ${kind}`} onClick={() => onChange(!on)}><span class="grow"><b>{text}</b>{hint && <small>{hint}</small>}</span><i><u /><span key={String(on)}>{on ? yes : off}</span></i></button>);
export const Toggle = ({ on, label, hint, onChange }: { on: boolean; label: string; hint?: string; onChange: (v: boolean) => void }) => (
  <button type="button" role="switch" aria-checked={on} class="toggle" onClick={() => onChange(!on)}><span><b>{label}</b>{hint && <small>{hint}</small>}</span><i /></button>);
/** Два быстрых нажатия на одну кнопку — одно действие. */
let hold = 0;
// Ждём конца дела, но не дольше полутора секунд: иначе долгая загрузка держала бы все остальные кнопки.
export const once = <A extends unknown[]>(f: (...a: A) => Promise<unknown>) => async (...a: A) => { const t = performance.now(); if (t < hold) return; const mine = (hold = t + 1500); try { await f(...a); } finally { if (hold === mine) hold = Math.min(mine, performance.now() + 350); } };
export const errText = (e: unknown) => ((e as Error)?.name === 'QuotaExceededError' ? 'На телефоне кончилось место. Освободите немного и повторите' : e instanceof Error && /[а-я]/i.test(e.message) ? e.message : 'Что-то пошло не так. Попробуйте ещё раз');
