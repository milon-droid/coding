import { Phone, phone } from './native';

/** Голос тренера. false — на телефоне нет русского голоса. */
export async function tell(text: string): Promise<boolean> {
  if (phone) return (await Phone.speak({ text }).catch(() => ({ ok: false }))).ok;
  if (!('speechSynthesis' in window)) return false;
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; speechSynthesis.cancel(); speechSynthesis.speak(u); return true;
}
export const hush = () => { if (phone) Phone.hush().catch(() => {}); else (window as any).speechSynthesis?.cancel(); };
const CHEER = ['Отлично!', 'Так держать!', 'Хорошо идёте!', 'Молодец!', 'Ещё немного!'];
export const cheer = (i: number) => CHEER[i % CHEER.length];
