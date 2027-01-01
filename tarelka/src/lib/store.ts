import { MEALS, type Day, type Entry, type Food, type Macro, type Profile } from './nutrition';

export type Provider = 'offline' | 'claude' | 'gemini' | 'openai' | 'logmeal';
export interface Settings {
  profile?: Profile; goal: Macro; water: number;
  provider: Provider; keys: Partial<Record<Provider, string>>; models: Partial<Record<Provider, string>>; openaiUrl: string;
  cup: number; fest: 'auto' | 'on' | 'off'; remind: Remind; pantry: string[]; health: boolean; coach: boolean;
  /** Кто показывает упражнения, есть ли груз, слушать ли команды, насколько легче или труднее каждая тренировка, разминка при долгом сидении. */
  look: 'cub' | 'man'; gear: boolean; ears: boolean; level: Record<string, number>; desk: boolean;
  /** Убрали из подсказок: название и когда. */
  hidden: Record<string, number>;
}
export interface Remind { meals: boolean; water: boolean; move: boolean; breakfast: string; lunch: string; dinner: string; moveAt: string;
  /** Режим: подъём, отбой, подъём в выходные (пусто — как в будни); вода по списку; предупреждать о еде ночью. */
  wake: string; bed: string; wakeOff: string; waterAt: string[]; night: boolean }
export interface State { entries: Entry[]; days: Record<string, Day>; settings: Settings; products: Record<string, Food> }

export const DEFAULTS: Settings = {
  goal: { kcal: 2000, p: 100, f: 67, c: 249 }, water: 2000,
  provider: 'offline', keys: {}, models: {}, openaiUrl: 'https://api.openai.com/v1',
  cup: 250, fest: 'auto', pantry: [], health: false, coach: true, look: 'cub', gear: false, ears: false, level: {}, desk: false, hidden: {},
  remind: { meals: false, water: false, move: false, breakfast: '08:30', lunch: '13:00', dinner: '19:00', moveAt: '18:00', wake: '07:30', bed: '23:00', wakeOff: '', waterAt: ['08:00', '10:15', '12:35', '14:50', '17:05', '19:15', '21:30'], night: true },
};
export let state: State = { entries: [], days: {}, settings: DEFAULTS, products: {} };

const listeners = new Set<() => void>();
export const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const emit = () => listeners.forEach((l) => l());

const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let db: IDBDatabase;
/** В 2.0 вода напоминала «с» и «до». Если человек их менял, делаем из них список. */
function fromOld(r: any): Partial<Remind> {
  if (!r || r.waterAt || !r.from || !r.to || (r.from === '09:00' && r.to === '21:00')) return {};
  const [a, b] = [r.from, r.to].map((t: string) => +t.slice(0, 2) * 60 + +t.slice(3)), list: string[] = [];
  for (let m = a; m <= b && list.length < 9; m += 120) list.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  return list.length ? { waterAt: list } : {};
}

/** Несколько человек на одном телефоне: у каждого своя база. Первый, с пустым id, живёт в исходной. */
export interface People { who: string; list: { id: string; name: string }[] }
export let people: People = { who: '', list: [] };
let main: IDBDatabase;
const baseName = (id: string) => (id ? `tarelka-${id}` : 'tarelka');

function openBase(id: string) {
  const o = indexedDB.open(baseName(id), 1);
  o.onupgradeneeded = () => {
    o.result.createObjectStore('entries', { keyPath: 'id' });
    o.result.createObjectStore('days', { keyPath: 'date' });
    o.result.createObjectStore('kv');
  };
  return req(o);
}
async function put(base: IDBDatabase, key: string, value: unknown) {
  const tx = base.transaction('kv', 'readwrite'); tx.objectStore('kv').put(value, key);
  await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
}
export async function switchTo(id: string) { await put(main, 'people', { ...people, who: id }); location.reload(); }
/** Новому человеку достаются подключённый ИИ, размер бокала и вид, но не норма и не записи. */
export async function addPerson(name: string) {
  const id = crypto.randomUUID().slice(0, 8), { provider, keys, models, openaiUrl, cup, fest } = state.settings, b = await openBase(id);
  await put(b, 'settings', { ...DEFAULTS, provider, keys, models, openaiUrl, cup, fest }); b.close();
  people = { ...people, list: [...people.list, { id, name }] }; await put(main, 'people', people); emit();
}
export async function removePerson(id: string) {
  if (!id || id === people.who) return;
  people = { ...people, list: people.list.filter((p) => p.id !== id) }; await put(main, 'people', people);
  await req(indexedDB.deleteDatabase(baseName(id))); emit();
}

export async function openStore() {
  main = await openBase('');
  people = (await req<People | undefined>(main.transaction('kv').objectStore('kv').get('people'))) ?? people;
  if (!people.list.some((p) => p.id === people.who)) people.who = '';
  db = people.who ? await openBase(people.who) : main;
  const tx = db.transaction(['entries', 'days', 'kv']);
  const [entries, days, settings, products] = await Promise.all([
    req<Entry[]>(tx.objectStore('entries').getAll()), req<Day[]>(tx.objectStore('days').getAll()),
    req<Settings | undefined>(tx.objectStore('kv').get('settings')), req<Record<string, Food> | undefined>(tx.objectStore('kv').get('products')),
  ]);
  state = { entries, days: Object.fromEntries(days.map((d) => [d.date, d])), settings: { ...DEFAULTS, ...settings, remind: { ...DEFAULTS.remind, ...settings?.remind, ...fromOld(settings?.remind) } }, products: products ?? {} };
  navigator.storage?.persist?.().catch(() => {});
  emit();
}

/** Сброс: стирает один день или весь дневник. Норма, ИИ и режим остаются. Возвращает отмену. */
export async function wipe(date?: string): Promise<() => Promise<void>> {
  const hit = (x: { date: string }) => !date || x.date === date, entries = state.entries.filter(hit), days = Object.values(state.days).filter(hit);
  const run = async (fn: (e: IDBObjectStore, d: IDBObjectStore) => void) => {
    const tx = db.transaction(['entries', 'days'], 'readwrite'); fn(tx.objectStore('entries'), tx.objectStore('days'));
    await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
  };
  await run((e, d) => { entries.forEach((x) => e.delete(x.id)); days.forEach((x) => d.delete(x.date)); });
  state = { ...state, entries: state.entries.filter((x) => !hit(x)), days: Object.fromEntries(Object.entries(state.days).filter(([, x]) => !hit(x))) }; emit();
  return async () => {
    await run((e, d) => { entries.forEach((x) => e.put(x)); days.forEach((x) => d.put(x)); });
    state = { ...state, entries: [...state.entries, ...entries], days: { ...state.days, ...Object.fromEntries(days.map((x) => [x.date, x])) } }; emit();
  };
}

/** Сначала диск, потом экран: на экране не бывает того, что не сохранилось. */
async function write(store: string, fn: (s: IDBObjectStore) => void) {
  const tx = db.transaction(store, 'readwrite');
  fn(tx.objectStore(store));
  await new Promise<void>((ok, no) => { tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error); });
}

export async function saveEntry(e: Entry) {
  await write('entries', (s) => s.put(e));
  state = { ...state, entries: [...state.entries.filter((x) => x.id !== e.id), e] }; emit();
}
export async function deleteEntry(id: string) {
  await write('entries', (s) => s.delete(id));
  state = { ...state, entries: state.entries.filter((x) => x.id !== id) }; emit();
}
export async function saveDay(date: string, patch: Partial<Day>) {
  const next = { ...(state.days[date] ?? { date, water: 0 }), ...patch };
  await write('days', (s) => s.put(next));
  state = { ...state, days: { ...state.days, [date]: next } }; emit();
}
export async function saveSettings(patch: Partial<Settings>) {
  const next = { ...state.settings, ...patch };
  await write('kv', (s) => s.put(next, 'settings'));
  state = { ...state, settings: next }; emit();
}
export async function saveProduct(code: string, food: Food) {
  const next = { ...state.products, [code]: food };
  await write('kv', (s) => s.put(next, 'products'));
  state = { ...state, products: next }; emit();
}

/** Резервная копия. Ключи API в неё не попадают. */
export function backup(s: State): string {
  const { keys: _keys, ...settings } = s.settings;
  return JSON.stringify({ app: 'tarelka', version: 1, entries: s.entries, days: Object.values(s.days), settings, products: s.products });
}

const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
const isMacro = (m: any) => !!m && num(m.kcal) && num(m.p) && num(m.f) && num(m.c);
const isDate = (d: unknown) => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
const isEntry = (e: any): e is Entry =>
  !!e && typeof e.id === 'string' && isDate(e.date) && num(e.time) && num(e.eaten) && typeof e.title === 'string' &&
  Object.hasOwn(MEALS, e.meal) && Array.isArray(e.items) &&
  e.items.every((i: any) => typeof i?.name === 'string' && num(i.grams) && isMacro(i.per100)) &&
  (e.vec === undefined || (typeof e.vec === 'string' && e.vec.length < 4000)) &&
  (e.photo === undefined || (typeof e.photo === 'string' && e.photo.startsWith('data:image/')));

export function parseBackup(text: string): { entries: Entry[]; days: Day[]; settings?: Partial<Settings>; products: Record<string, Food> } {
  const d = JSON.parse(text);
  if (d?.app !== 'tarelka' || !Array.isArray(d.entries) || !Array.isArray(d.days)) throw new Error('Это не копия «Тарелочника»');
  const g = d.settings;
  return {
    entries: d.entries.filter(isEntry),
    days: d.days.filter((x: any) => isDate(x?.date) && num(x.water)).map((x: any): Day => ({ date: x.date, water: x.water, ...(num(x.weight) ? { weight: x.weight } : {}), ...(Array.isArray(x.moves) ? { moves: x.moves.filter((m: any) => typeof m?.title === 'string' && num(m.min) && num(m.kcal) && num(m.time)) } : {}) })),
    products: Object.fromEntries(Object.entries(d.products ?? {}).filter(([, f]: [string, any]) => typeof f?.name === 'string' && num(f.portion) && isMacro(f.per100))) as Record<string, Food>,
    settings: g && isMacro(g.goal) && num(g.water) ? { goal: g.goal, water: g.water, profile: g.profile, ...(num(g.cup) && g.cup >= 50 && g.cup <= 1000 ? { cup: g.cup } : {}) } : undefined,
  };
}
export async function restore(text: string): Promise<number> {
  const d = parseBackup(text);
  for (const e of d.entries) await saveEntry(e);
  for (const x of d.days) await saveDay(x.date, x);
  for (const [k, f] of Object.entries(d.products)) await saveProduct(k, f);
  if (d.settings) await saveSettings(d.settings);
  return d.entries.length;
}

export function toCsv(entries: Entry[]): string {
  const q = (s: string | number) => {
    let t = String(s);
    if (typeof s === 'string' && /^[=+\-@\t]/.test(t)) t = "'" + t; // не дать Excel выполнить формулу
    return `"${t.replace(/"/g, '""')}"`;
  };
  const rows = [...entries].sort((a, b) => a.time - b.time).flatMap((e) => e.items.map((i) => {
    const k = (i.grams / 100) * e.eaten;
    return [e.date, MEALS[e.meal], e.title, i.name, Math.round(i.grams * e.eaten), Math.round(i.per100.kcal * k), +(i.per100.p * k).toFixed(1), +(i.per100.f * k).toFixed(1), +(i.per100.c * k).toFixed(1)].map(q).join(';');
  }));
  return '\ufeff' + ['Дата;Приём;Блюдо;Продукт;Граммы;Ккал;Белки;Жиры;Углеводы', ...rows].join('\r\n');
}
