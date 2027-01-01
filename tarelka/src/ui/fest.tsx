import { useEffect, useRef } from 'preact/hooks';
import type { Settings } from '../lib/store';

/** Новогодний вид сам включается с 15 декабря по 14 января, а в настройках его можно включить или убрать в любой день. */
export function isFest(s: Pick<Settings, 'fest'>, now = new Date()): boolean {
  if (s.fest !== 'auto') return s.fest === 'on';
  return (now.getMonth() === 11 && now.getDate() >= 15) || (now.getMonth() === 0 && now.getDate() <= 14);
}

interface Flake { x: number; y: number; r: number; v: number; sway: number; t: number; spin: number; star: boolean; vx: number; life?: number }
let burstAt: ((x: number, y: number) => void) | undefined;
/** Горсть снега из точки: на нажатие по тарелке и на конец тренировки. */
export const burst = (x: number, y: number) => burstAt?.(x, y);

/** Снег всегда позади текста: внутри шапки и тренировки (box) или под всей страницей. */
export function Snow({ box }: { box?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0, h = 0, id = 0, last = 0, tone = 0, ink = '#fff', list: Flake[] = [];
    const make = (y = -10): Flake => ({ x: Math.random() * w, y, r: 1.8 + Math.random() * 3.2, v: 14 + Math.random() * 30, sway: 6 + Math.random() * 16, t: Math.random() * 6, spin: Math.random() - 0.5, star: Math.random() < 0.45, vx: 0 });
    const size = () => { const k = Math.min(box ? 2 : 1.5, devicePixelRatio || 1); w = cv.clientWidth; h = cv.clientHeight; cv.width = w * k; cv.height = h * k; g.setTransform(k, 0, 0, k, 0, 0); const n = Math.min(46, Math.round((w * h) / (box ? 5500 : 8000))); list = Array.from({ length: n }, () => make(Math.random() * h)); if (calm) draw(); };
    const draw = () => {
      g.clearRect(0, 0, w, h); g.lineCap = 'round'; if (tone-- <= 0) { tone = 30; ink = getComputedStyle(cv).color; }
      for (const f of list) {
        const x = f.x + Math.sin(f.t) * f.sway * 0.4; g.globalAlpha = Math.min(1, f.life ?? 0.9);
        // На тёмном снег белый, на светлом — голубой: иначе его не видно.
        if (f.star) { g.save(); g.translate(x, f.y); g.rotate(f.t * f.spin); const R = f.r * 2; g.strokeStyle = ink; g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a); g.moveTo(0, 0); g.lineTo(c * R, s * R); for (const t of [0.6, -0.6]) { g.moveTo(c * R * 0.58, s * R * 0.58); g.lineTo(c * R * 0.58 + Math.cos(a + t) * R * 0.36, s * R * 0.58 + Math.sin(a + t) * R * 0.36); } } g.stroke(); g.restore(); }
        else { g.fillStyle = ink; g.globalAlpha *= 0.8; g.beginPath(); g.arc(x, f.y, f.r * 0.85, 0, 7); g.fill(); }
      }
      g.globalAlpha = 1;
    };
    const tick = (now: number) => {
      id = requestAnimationFrame(tick); const dt = Math.min(0.1, (now - last) / 1000); if (dt < 0.03) return; last = now; if (box ? !cv.offsetParent : document.querySelector('.room,.player')) return; // 30 кадров в секунду хватает, батарея целее
      list = list.filter((f) => { f.t += dt; f.y += f.v * dt; f.x += f.vx * dt; if (f.life !== undefined) { f.v += 260 * dt; f.life -= dt; return f.life > 0; } if (f.y > h + 8) Object.assign(f, make()); return true; });
      draw();
    };
    const run = () => { cancelAnimationFrame(id); if (!calm && !document.hidden) { last = performance.now(); id = requestAnimationFrame(tick); } };
    if (box) burstAt = (x, y) => { const b = cv.getBoundingClientRect(); x -= b.left; y -= b.top; if (!calm) for (let i = 0; i < 44; i++) { const a = Math.random() * Math.PI * 2, s = 60 + Math.random() * 190; list.push({ ...make(y), x, vx: Math.cos(a) * s, v: Math.sin(a) * s - 90, r: 1.5 + Math.random() * 3.5, sway: 0, star: Math.random() < 0.6, life: 1.4 }); } };
    size(); run(); addEventListener('resize', size); document.addEventListener('visibilitychange', run);
    return () => { cancelAnimationFrame(id); removeEventListener('resize', size); document.removeEventListener('visibilitychange', run); if (box) burstAt = undefined; };
  }, []);
  return <canvas ref={ref} class={box ? 'snow in' : 'snow'} aria-hidden="true" />;
}

const BULB = ['#ffd23f', '#ff5a5f', '#4cd07d', '#4fb8ff', '#ff9f1c'];
/** Гирлянда провисает между гвоздиками и мигает. */
export function Garland() {
  const at = (i: number) => { const u = i / 12, seg = (u * 3) % 1; return [u * 390, 5 + Math.sin(seg * Math.PI) * 17]; };
  return <svg class="garland" viewBox="0 0 390 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5Q65 39 130 5Q195 39 260 5Q325 39 390 5" fill="none" stroke="#4d8f74" stroke-width="2.200" />
    {Array.from({ length: 12 }, (_, i) => { const [x, y] = at(i + 0.5); return <g key={i} class="bulb" style={{ animationDelay: `${(i % 3) * -0.7}s` }}><rect x={x - 2} y={y - 1} width="4" height="4" rx="1" fill="#0b3b2e" /><ellipse cx={x} cy={y + 8} rx="4.500" ry="6" fill={BULB[i % 5]} /></g>; })}</svg>;
}
