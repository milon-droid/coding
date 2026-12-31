import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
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
  day: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', chart: 'M5 20V11M12 20V4M19 20v-6', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
};
export const Icon = ({ n, fill }: { n: string; fill?: boolean }) => (
  <svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d={P[n]} /></svg>
);
export const IconBtn = ({ n, label, onClick, fill }: { n: string; label: string; onClick: () => void; fill?: boolean }) => (
  <button type="button" class="icon-btn" aria-label={label} onClick={onClick}><Icon n={n} fill={fill} /></button>
);
export const Head = ({ title, onBack, children }: { title: string; onBack: () => void; children?: ComponentChildren }) => (
  <header class="head"><IconBtn n="back" label="Назад" onClick={onBack} /><h1>{title}</h1>{children}</header>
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
export const errText = (e: unknown) => (e instanceof Error && /[а-я]/i.test(e.message) ? e.message : 'Что-то пошло не так. Попробуйте ещё раз');
