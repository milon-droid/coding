import { useEffect, useState } from 'preact/hooks';
import { dayKey, entryMacro, MEAL_KEYS, plural, shiftDay } from '../lib/nutrition';
import { shareImage } from '../lib/files';
import { look, week } from '../lib/care';
import type { State } from '../lib/store';
import { isFest } from './fest';
import { errText, Head, Icon, toast, useStore } from './kit';
import { MEAL_COLOR } from './Plate';

const W = 1080, H = 1350;
/** Открытка 1080×1350: семь тарелок недели. Калорий и веса на ней нет, её можно показать кому угодно. */
export async function paint(s: State, today: string): Promise<string> {
  await Promise.all([700, 500].map((w) => document.fonts?.load(`${w} 40px "Golos Text Variable"`))).catch(() => {});
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!, fest = isFest(s.settings), days = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6)), c = week(s, today);
  const font = (px: number, w = 500) => { g.font = `${w} ${px}px "Golos Text Variable", system-ui, sans-serif`; }, disc = (x: number, y: number, r: number, f: string) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const bg = g.createLinearGradient(0, 0, 0, H); (fest ? ['#0a2238', '#1d6a8a'] : ['#c2264f', '#7d1138']).forEach((x, i) => bg.addColorStop(i, x)); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // Скатерть с орнаментом внизу
  g.fillStyle = fest ? '#c42836' : '#f5b82e'; g.beginPath(); g.moveTo(0, 1085); g.quadraticCurveTo(W / 2, 1015, W, 1085); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.strokeStyle = fest ? '#f2b632' : '#a3184a'; g.lineWidth = 7; g.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const x = 45 + i * 90, y = 1085 - 62 * (1 - ((x - W / 2) / (W / 2)) ** 2) * 0.56 + 36; g.beginPath(); g.moveTo(x - 26, y + 12); g.bezierCurveTo(x - 30, y - 16, x - 4, y - 14, x - 8, y + 2); g.moveTo(x + 26, y + 12); g.bezierCurveTo(x + 30, y - 16, x + 4, y - 14, x + 8, y + 2); g.moveTo(x - 26, y + 12); g.quadraticCurveTo(x, y + 30, x + 26, y + 12); g.stroke(); }
  if (fest) for (let i = 0; i < 70; i++) { g.globalAlpha = 0.25 + ((i * 37) % 60) / 100; disc((i * 211) % W, (i * 157) % 1000, 2 + ((i * 13) % 6), '#fff'); } g.globalAlpha = 1;
  g.textAlign = 'center'; g.fillStyle = '#fff'; font(84, 700); g.fillText('Моя неделя', W / 2, 138);
  const name = (d: string, o: Intl.DateTimeFormatOptions) => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n).toLocaleDateString('ru-RU', o); };
  font(38); g.globalAlpha = 0.85; g.fillText(`${name(days[0], { day: 'numeric', month: 'long' })} – ${name(today, { day: 'numeric', month: 'long' })}`, W / 2, 200); g.globalAlpha = 1;
  days.forEach((d, i) => {
    const top = i < 4, x = top ? 150 + i * 260 : 280 + (i - 4) * 260, y = top ? 390 : 740, r = 112, list = s.entries.filter((e) => e.date === d), parts = MEAL_KEYS.map((m): [string, number] => [MEAL_COLOR[m], list.filter((e) => e.meal === m).reduce((a, e) => a + entryMacro(e).kcal, 0)]), sum = Math.max(s.settings.goal.kcal, parts.reduce((a, p) => a + p[1], 0), 1);
    g.fillStyle = 'rgb(0 0 0 / .22)'; g.beginPath(); g.ellipse(x, y + 12, r, r * 0.98, 0, 0, 7); g.fill(); disc(x, y, r, '#fff'); disc(x, y, 90, fest ? '#dfeaf3' : '#f6e6ec');
    let a = -Math.PI / 2; for (const [f, k] of parts) if (k > 0) { const b = a + (k / sum) * Math.PI * 2; g.fillStyle = f; g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 86, a, b); g.closePath(); g.fill(); g.stroke(); a = b; }
    disc(x, y, 52, '#fff'); g.strokeStyle = '#2a0b17'; g.lineWidth = 5; g.beginPath();
    if (c[i].seed) { g.moveTo(x - 24, y - 6); g.lineTo(x - 10, y - 6); g.moveTo(x + 10, y - 6); g.lineTo(x + 24, y - 6); g.moveTo(x - 8, y + 16); g.lineTo(x + 8, y + 16); } else { g.arc(x - 17, y - 2, 8, Math.PI, 0); g.moveTo(x + 25, y - 2); g.arc(x + 17, y - 2, 8, 0, Math.PI, true); g.moveTo(x + 14, y + 10); g.arc(x, y + 10, 14, 0, Math.PI); } g.stroke();
    if (c[i].joy) { disc(x + 78, y - 78, 30, '#4c8c2b'); g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.moveTo(x + 65, y - 78); g.lineTo(x + 75, y - 67); g.lineTo(x + 92, y - 89); g.stroke(); }
    g.fillStyle = '#fff'; font(34, 500); g.fillText(name(d, { weekday: 'short' }), x, y + r + 52);
  });
  const cups = Math.round(c.reduce((a, x) => a + x.water, 0) / s.settings.cup), min = Math.round(c.reduce((a, x) => a + x.min, 0)), times = new Map<string, number>(); for (const e of s.entries) if (days.includes(e.date)) times.set(e.title, (times.get(e.title) ?? 0) + 1);
  const fav = [...times].sort((a, b) => b[1] - a[1])[0]?.[0], ink = fest ? '#fff' : '#3a0a1c'; g.fillStyle = ink;
  [[cups, plural(cups, 'бокал', 'бокала', 'бокалов') + ' воды'], [min, plural(min, 'минута', 'минуты', 'минут') + ' движения'], [c.filter((x) => x.joy).length, plural(c.filter((x) => x.joy).length, 'отличный день', 'отличных дня', 'отличных дней')]].forEach(([n, l], i) => { const x = 200 + i * 340; font(76, 700); g.fillText(String(n), x, 1196); font(30); g.fillText(String(l), x, 1238); });
  font(30); const line = fav ? `Чаще всего: ${fav}` : 'Тарелочник'; g.fillText(line.length > 52 ? line.slice(0, 51) + '…' : line, W / 2, 1308);
  const good = c.filter((x) => !x.seed), best = good.some((x) => x.joy) ? 'joy' : good.length ? 'calm' : look(c[6]), cub = new Image(); cub.src = `irbis/${best}${fest ? '-h' : ''}.webp`; await cub.decode().catch(() => {}); if (cub.naturalWidth) g.drawImage(cub, 826, 14, 250, 250);
  return cv.toDataURL('image/png');
}

export function Postcard({ onBack }: { onBack: () => void }) {
  const s = useStore(), t = dayKey(), [src, setSrc] = useState('');
  useEffect(() => { paint(s, t).then(setSrc, (e) => toast(errText(e))); }, [s, t]);
  return <main class="review card-page"><Head title="Открытка недели" onBack={onBack} />{src ? <img src={src} alt="Семь тарелок за неделю, вода и движение" /> : <p class="sub"><i class="spin" />Рисую</p>}
    <p class="sub pad">Калорий и веса на открытке нет.</p>
    <div class="bar"><button type="button" class="btn wide" disabled={!src} onClick={() => shareImage(`nedelya-${t}.png`, src).catch((e) => toast(errText(e)))}><Icon n="heart" />Отправить</button></div></main>;
}
