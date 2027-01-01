import { Capacitor, CapacitorHttp } from '@capacitor/core';

export class HttpError extends Error { constructor(public status: number) { super(`HTTP ${status}`); } }
interface Opts { headers?: Record<string, string>; json?: unknown; jpeg?: { field: string; base64: string } }

/** В приложении запросы идут нативно: без CORS и со своим User-Agent. */
export async function request(method: 'GET' | 'POST', url: string, o: Opts = {}): Promise<any> {
  if (!url.startsWith('https://') && !/^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new HttpError(400);
  // Поиск в базе ждём недолго: человек стоит с телефоном в руке. Ответ ИИ по снимку бывает и долгим.
  const ms = method === 'GET' ? 20_000 : 120_000; let status: number, data: any, id: ReturnType<typeof setTimeout> | undefined;
  try {
    if (Capacitor.isNativePlatform()) {
      const headers: Record<string, string> = { ...o.headers };
      let body: any, dataType: 'file' | 'formData' | undefined;
      if (o.jpeg) {
        headers['Content-Type'] = 'multipart/form-data'; dataType = 'formData';
        body = [{ key: o.jpeg.field, value: o.jpeg.base64, type: 'base64File', contentType: 'image/jpeg', fileName: 'photo.jpg' }];
      } else if (o.json !== undefined) { headers['Content-Type'] = 'application/json'; body = o.json; }
      const late = new Promise<never>((_, no) => { id = setTimeout(() => no(new Error('долго')), ms + 1000); });
      const r = await Promise.race([CapacitorHttp.request({ method, url, headers, data: body, dataType, connectTimeout: 20_000, readTimeout: ms }), late]);
      status = r.status; data = r.data;
    } else {
      const headers: Record<string, string> = { ...o.headers };
      let body: BodyInit | undefined;
      if (o.jpeg) { body = new FormData(); body.append(o.jpeg.field, await (await fetch('data:image/jpeg;base64,' + o.jpeg.base64)).blob(), 'photo.jpg'); }
      else if (o.json !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(o.json); }
      const r = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(ms) });
      status = r.status; data = await r.text();
    }
  } catch { throw new HttpError(0); } finally { clearTimeout(id); }
  if (status < 200 || status >= 300) throw new HttpError(status);
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { throw new HttpError(502); } }
  return data;
}
