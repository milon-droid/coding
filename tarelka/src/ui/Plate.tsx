import type { Meal } from '../lib/nutrition';
import { burst } from './fest';
import { fmt } from './kit';

export const MEAL_COLOR: Record<Meal, string> = { breakfast: '#f5b82e', lunch: '#e8651a', noon: '#1f9a8a', dinner: '#a3184a', snack: '#4c8c2b', party: '#7b4bc4' };

/** Тарелочник: каждый приём пищи — свой сектор, пустое место — остаток нормы. */
export function Plate({ parts, goal, fest, night }: { parts: [Meal, number][]; goal: number; fest: boolean; night?: boolean }) {
  const total = parts.reduce((s, x) => s + x[1], 0), full = Math.max(goal, total, 1), left = goal - total;
  // Ночью спит, сыт — улыбается, перебор — удивляется.
  const mood = night ? 'sleep' : left < -50 ? 'over' : total > 0 && left <= goal * 0.1 ? 'full' : 'calm', line = { fill: 'none', stroke: '#2a0b17', 'stroke-width': 3.5, 'stroke-linecap': 'round' as const };
  let a = -Math.PI / 2;
  const R = 106, pt = (x: number) => `${150 + R * Math.cos(x)},${150 + R * Math.sin(x)}`;
  return (
    <svg class="plate" viewBox="0 -34 300 334" role="img" aria-label={`Съедено ${fmt(total)} из ${fmt(goal)} ккал`} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height / 2); }}>
      <ellipse cx="150" cy="160" rx="142" ry="136" fill="rgb(0 0 0 / .2)" />
      <circle cx="150" cy="150" r="142" fill="#fff" /><circle cx="150" cy="150" r="133" fill="none" stroke={fest ? '#cfe3f1' : '#ecd5dd'} stroke-width="2" />
      {fest && Array.from({ length: 16 }, (_, i) => { const x = (i / 16) * Math.PI * 2; return <circle key={i} cx={150 + 124 * Math.cos(x)} cy={150 + 124 * Math.sin(x)} r="4" fill={['#d8343f', '#2e8b57', '#f2b632'][i % 3]} />; })}
      <circle cx="150" cy="150" r="111" fill={fest ? '#e4eef6' : '#f6e9ee'} />
      {parts.filter((x) => x[1] > 0).map(([m, k]) => {
        const from = a, d = Math.min((k / full) * 2 * Math.PI, 2 * Math.PI - 1e-4); a += d;
        return <path key={m} d={`M150,150L${pt(from)}A${R},${R} 0 ${d > Math.PI ? 1 : 0} 1 ${pt(from + d)}Z`} fill={MEAL_COLOR[m]} stroke="#fff" stroke-width="5" stroke-linejoin="round" />;
      })}
      <circle cx="150" cy="150" r="72" fill="#fff" />
      {mood === 'sleep' ? <path d="M126 106q7 7 14 0M160 106q7 7 14 0" {...line} /> : mood === 'full' ? <path d="M126 110q7 -9 14 0M160 110q7 -9 14 0" {...line} />
        : <g class="eyes" fill="#2a0b17"><ellipse cx="133" cy="107" rx="4.500" ry="6.500" /><ellipse cx="167" cy="107" rx="4.500" ry="6.500" /></g>}
      <circle cx="117" cy="117" r="6" fill="#ffc2cf" /><circle cx="183" cy="117" r="6" fill="#ffc2cf" />
      {mood === 'over' ? <ellipse cx="150" cy="120" rx="5" ry="5.500" fill="#2a0b17" /> : <path d={mood === 'sleep' ? 'M145 119q5 4 10 0' : mood === 'full' ? 'M138 115q12 14 24 0' : 'M142 116q8 8 16 0'} {...line} />}
      {mood === 'sleep' && <g class="zzz" fill={fest ? '#fff' : '#fbe3ea'}><text x="246" y="6" font-size="30">z</text><text x="266" y="-14" font-size="22">z</text></g>}
      <text x="150" y="162" text-anchor="middle" class="plate-n">{fmt(Math.abs(left))}</text>
      <text x="150" y="184" text-anchor="middle" class="plate-t">{left >= 0 ? 'ккал осталось' : 'ккал сверх'}</text>
      {fest && <g class="hat"><path d="M98 34C110 -8 168 -36 214 -10C222 -4 226 8 222 20C212 6 200 4 194 12L204 36Z" fill="#d8343f" /><path d="M150 -22C172 -30 196 -26 214 -10C222 -4 226 8 222 20C214 8 204 2 196 6C186 -8 170 -18 150 -22Z" fill="#b3212d" /><rect x="88" y="24" width="126" height="24" rx="12" fill="#fff" stroke="#cfe3f1" stroke-width="2" /><circle cx="223" cy="24" r="12" fill="#fff" stroke="#cfe3f1" stroke-width="2" /></g>}
    </svg>
  );
}
