import { useEffect, useState } from 'preact/hooks';
import { Phone, phone } from './native';
import { setShared } from './shared';

/** Новая версия: size — сколько докачать, ready — уже скачано. */
export interface News { version: string; text: string; size: number; ready: boolean }
let news: News | null = null, first = true;
const ears = new Set<() => void>(), EVERY = 30 * 60e3;
const set = (x: News | null) => { news = x; ears.forEach((f) => f()); };

/** Есть ли новая версия. Спрашивает, когда открыли приложение, но не чаще раза в полчаса, при неудаче молчит. */
export async function look(now = false) {
  // Если новая версия уже найдена раньше, после запуска спрашиваем сразу, чтобы строка не пропала.
  const wait = first && localStorage.getItem('fresh') ? 0 : EVERY; first = false;
  if (!phone || (!now && Date.now() - Number(localStorage.getItem('looked') ?? 0) < wait)) return news;
  localStorage.setItem('looked', String(Date.now()));
  const x = await Phone.updateCheck({}); setShared(x.ai); localStorage.setItem('fresh', x.version ? '1' : '');
  set(x.version ? (x as News) : null); return news;
}
export const useNews = () => { const [, go] = useState(0); useEffect(() => { const f = () => go((n) => n + 1); ears.add(f); return () => { ears.delete(f); }; }, []); return news; };
