import { registerPlugin } from '@capacitor/core';
import { phone } from './native';

interface Plugin {
  warm(): Promise<void>;
  look(o: { px: string; cells?: boolean }): Promise<{ vec: string; cells?: string }>;
  spot(o: { px: string }): Promise<{ box: string }>;
  find(o: { px: string; w: number; h: number }): Promise<{ map: string }>;
  read(o: { px: string; w: number }): Promise<{ id: number[]; p: number[] }>;
}
/** Родной движок телефона. На странице считаем только в браузере: в приложение эти движки не кладём. */
export const Eyes = registerPlugin<Plugin>('Eyes');
export const native = () => phone;
export async function onPhone<T>(job: () => Promise<T>): Promise<T | null> {
  if (!phone) return null;
  try { return await job(); } catch (e) { console.warn('родной движок:', e); throw new Error('Распознавание на телефоне не запустилось. Проверьте, есть ли 200 МБ свободного места, и откройте приложение заново'); }
}
/** RGB без прозрачности в base64. */
export function rgb(cv: HTMLCanvasElement): string {
  const d = cv.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, cv.width, cv.height).data, o = new Uint8Array((d.length / 4) * 3);
  for (let i = 0, j = 0; i < d.length; i += 4) { o[j++] = d[i]; o[j++] = d[i + 1]; o[j++] = d[i + 2]; }
  let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768));
  return btoa(s);
}
export const bytes = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
