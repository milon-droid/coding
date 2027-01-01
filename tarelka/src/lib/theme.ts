import { useEffect, useState } from 'preact/hooks';
import { Phone, phone } from './native';

export type Theme = 'auto' | 'light' | 'dark';
const sys = matchMedia('(prefers-color-scheme: dark)');
export const isDark = (t: Theme) => t === 'dark' || (t === 'auto' && sys.matches);

/** Вид запоминаем и рядом со страницей, и в телефоне: заставка рисуется раньше, чем открывается дневник. */
export function paint(theme: Theme, fest: boolean) {
  const r = document.documentElement, set = () => { r.dataset.theme = theme; r.toggleAttribute('data-fest', fest); };
  const change = r.dataset.theme !== undefined && (r.dataset.theme !== theme || r.hasAttribute('data-fest') !== fest) && !document.getElementById('hello');
  if (change && 'startViewTransition' in document) (document as any).startViewTransition(set); else set();
  localStorage.setItem('theme', theme); localStorage.setItem('fest', fest ? '1' : ''); if (phone) Phone.theme({ mode: theme }).catch(() => {});
}
export function useDark(t: Theme): boolean {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); sys.addEventListener('change', f); return () => sys.removeEventListener('change', f); }, []);
  return isDark(t);
}
