// Недостающее в старых WebView (Chrome 83–96): на телефонах без обновлений из Google Play такие ещё встречаются.
const def = (o: object, k: string, value: unknown) => { if (!(k in o)) Object.defineProperty(o, k, { value, writable: true, configurable: true }); };
function at(this: ArrayLike<unknown>, i: number) { i = Math.trunc(i) || 0; return this[i < 0 ? this.length + i : i]; }
for (const p of [Array.prototype, String.prototype, Uint8Array.prototype]) def(p, 'at', at);
def(Object, 'hasOwn', (o: object, k: PropertyKey) => Object.prototype.hasOwnProperty.call(o, k));
def(crypto, 'randomUUID', () => {
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
});
/** До Chrome 97 WASM внутри приложения заблокирован политикой безопасности. */
export const oldWebView = Number(/Chrome\/(\d+)/.exec(navigator.userAgent)?.[1] ?? 999) < 97;
export const OLD_MSG = 'На телефоне устаревший компонент «Android System WebView». Обновите его в Google Play.';
