import { earned } from '../data/moves';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { dayKey, entryMacro, MEAL_COLOR, MEAL_KEYS } from './nutrition';
import { plan, wakeOn } from './remind';
import { addWater, state, subscribe } from './store';

export type Act = 'next' | 'pause' | 'go' | 'left' | 'again' | 'end';
export interface Health { steps: number; kcal: number }
export interface Source { pkg: string; name: string; gives: boolean; on: boolean }
/** Тренировка из Health Connect: total — с покоем, active — без него, ноль — калорий нет. */
export interface Fit { id: string; name: string; app?: string; from: number; to: number; total: number; active: number }
interface Plugin {
  addListener(e: 'wake' | 'tick', f: () => void): Promise<{ remove(): Promise<void> }>;
  /** Речь скачивается, готова или отключилась. */
  addListener(e: 'ears', f: (x: { text: string; off?: boolean }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(e: 'act', f: (x: { do: Act }) => void): Promise<{ remove(): Promise<void> }>;
  /** Тренировка идёт: таймер в уведомлении и на заблокированном экране. */
  work(o: { title: string; next: string; color: string; left: number; full: number; n: number; of: number; paused: boolean; rest: boolean }): Promise<void>;
  workEnd(): Promise<void>;
  /** Команды голосом. ok: false — почему-то нельзя слушать. */
  ears(o: { on: boolean }): Promise<{ ok: boolean; why?: string }>;
  roomKit(o: { vert: string; frag: string; sv: string; sf: string; bones: number; frames: string[]; fps: number }): Promise<void>;
  room(): Promise<{ ok: boolean }>;
  roomCan(): Promise<{ ok: boolean }>;
  desk(o: { on: boolean; wake: string; bed: string; moved: number }): Promise<{ ok: boolean; why?: string }>;
  heart(o: { from: number; to: number }): Promise<{ avg: number; max: number }>;
  start(): Promise<{ go?: string; water?: { date: string; ml: number }[] }>;
  widget(o: Record<string, unknown>): Promise<void>;
  pin(o: { which: string }): Promise<{ ok: boolean }>;
  listen(): Promise<{ text: string }>;
  speak(o: { text: string }): Promise<{ ok: boolean }>;
  hush(): Promise<void>;
  sound(o: { name: string }): Promise<void>;
  /** Страница нарисовалась: заставку можно убирать. */
  shown(): Promise<void>;
  theme(o: { mode: string }): Promise<void>;
  awake(o: { on: boolean }): Promise<void>;
  measure(o: { title: string }): Promise<{ ml?: number }>;
  healthState(): Promise<{ state: 'ok' | 'update' | 'none'; granted: boolean; all?: boolean }>;
  healthAsk(): Promise<{ granted: boolean; fits?: boolean }>;
  /** gives — умеет отдавать данные, on — уже отдаёт. */
  healthApps(): Promise<{ apps: Source[] }>;
  healthOpen(o: { pkg: string; hint: string }): Promise<void>;
  healthStore(): Promise<void>;
  /** Без version обновлять нечего. from — папка вместо интернета, для проверок. */
  updateCheck(o: { from?: string }): Promise<{ version?: string; text?: string; size?: number; ready?: boolean; ai?: string }>;
  updateGo(): Promise<{ ok: boolean }>;
  healthFits(o: { from: number; to: number }): Promise<{ may: boolean; fits: Fit[] }>;
  healthRead(o: { from: number; to: number }): Promise<Health>;
}
export const phone = Capacitor.isNativePlatform();
export const Phone = registerPlugin<Plugin>('Tarelochnik');

/** Звучим только в трёх местах: вода, запись еды и успех. */
export function chime(name: 'water' | 'saved' | 'win') {
  if (!state.settings.sound) return;
  if (phone) Phone.sound({ name }).catch(() => {}); else { const a = new Audio(`snd/${name}.ogg`); a.volume = 0.6; a.play().catch(() => {}); }
}
/** Выпили воды: капля, а когда норма набрана — победа. */
export const drank = (date: string, ml: number) => { const w = state.days[date]?.water ?? 0, g = state.settings.water; chime(w >= g && w - ml < g ? 'win' : 'water'); };

/** Голос: системное окно распознавания речи. null — человек закрыл окно или промолчал. */
export async function listen(): Promise<string | null> {
  if (phone) return (await Phone.listen()).text.trim() || null;
  const R = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  if (!R) throw new Error('На этом устройстве нет распознавания речи. Напишите текстом');
  return new Promise((ok, no) => {
    const r = new R(); r.lang = 'ru-RU'; let t: string | null = null;
    r.onresult = (e: any) => { t = e.results[0][0].transcript; }; r.onend = () => ok(t); r.onerror = (e: any) => (e.error === 'no-speech' ? ok(null) : no(new Error('Не получилось включить микрофон'))); r.start();
  });
}

let timer = 0;
/** Виджет и напоминания следуют за дневником. */
function sync(fest: () => boolean) {
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const date = dayKey(), g = state.settings.goal.kcal, list = state.entries.filter((e) => e.date === date), day = state.days[date], r = state.settings.remind;
    const parts = MEAL_KEYS.map((m) => ({ c: MEAL_COLOR[m], k: list.filter((e) => e.meal === m).reduce((s, e) => s + entryMacro(e).kcal, 0) })).filter((x) => x.k > 0), eaten = parts.reduce((s, x) => s + x.k, 0);
    await Phone.widget({ date, eaten: Math.round(eaten), left: Math.round(g + earned(day?.moves, state.settings.profile?.activity) - eaten), goal: g, water: day?.water ?? 0, waterGoal: state.settings.water, cup: state.settings.cup, fest: fest(), parts, has: list.length > 0, min: (day?.moves ?? []).reduce((s, m) => s + m.min, 0), wake: wakeOn(date, r), bed: r.bed, waterAt: r.waterAt }).catch(() => {});
    await schedule().catch(() => {});
    if (state.settings.desk) { const all = state.days[date]?.moves ?? []; await Phone.desk({ on: true, wake: wakeOn(date, r), bed: r.bed, moved: all.length ? all[all.length - 1].time : 0 }).catch(() => {}); }
  }, 400);
}
let busy: Promise<void> = Promise.resolve(), planned = '';
function schedule() {
  busy = busy.catch(() => {}).then(async () => {
    const r = state.settings.remind, on = r.meals || r.water || r.move;
    const { LocalNotifications: N } = await import('@capacitor/local-notifications');
    // Те же напоминания заново не ставим: это десятки обращений к телефону после каждой записи.
    const next = on ? plan(state) : [], sign = JSON.stringify(next), allowed = on && (await N.checkPermissions()).display === 'granted'; if (sign + allowed === planned) return; planned = '';
    const old = (await N.getPending()).notifications; if (old.length) await N.cancel({ notifications: old.map((n) => ({ id: n.id })) });
    const list = allowed ? next : []; if (!list.length) { planned = sign + allowed; return; }
    await N.schedule({ notifications: list.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: { at: n.at, allowWhileIdle: true }, /* точный будильник не нужен: за ним Android 14+ уводит в системные настройки */ isExactNotification: false, extra: { go: n.kind }, channelId: 'remind', smallIcon: 'ic_note' })) });
    planned = sign + allowed;
  });
  return busy;
}
/** Разрешение на уведомления; false — человек отказал. */
export async function allowNotes(): Promise<boolean> {
  if (!phone) return true;
  const { LocalNotifications: N } = await import('@capacitor/local-notifications');
  if ((await N.checkPermissions()).display !== 'granted' && (await N.requestPermissions()).display !== 'granted') return false;
  await N.createChannel({ id: 'remind', name: 'Напоминания', importance: 3 });
  return true;
}

/** Старт и возврат в приложение: забираем воду, отмеченную на виджете, и куда человек нажал. */
export function connect(go: (where: string) => void, fest: () => boolean): () => void {
  if (!phone) return () => {};
  const pull = async () => {
    const s = await Phone.start().catch(() => null); if (!s) return;
    for (const w of s.water ?? []) await addWater(w.date, w.ml).catch(() => {});
    sync(fest); if (s.go) go(s.go);
  };
  // По одному: иначе два нажатия подряд прочтут одно и то же старое число.
  let turn = Promise.resolve(); const wake = () => { turn = turn.then(pull, pull); };
  wake(); const back = Phone.addListener('wake', wake);
  const off = subscribe(() => sync(fest));
  const tap = import('@capacitor/local-notifications').then(({ LocalNotifications: N }) => N.addListener('localNotificationActionPerformed', (a) => go(a.notification.extra?.go ?? 'food')));
  return () => { back.then((x) => x.remove()); off(); tap.then((x) => x.remove()); };
}
