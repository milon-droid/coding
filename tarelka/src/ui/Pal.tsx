import { useEffect, useRef, useState } from 'preact/hooks';
import { care, look, need } from '../lib/care';
import { dayKey } from '../lib/nutrition';
import { asleep, clock } from '../lib/remind';
import { SCENES } from '../lib/rig';
import { cub, Toy } from '../lib/toy';
import { isFest } from './fest';
import { Icon, useStore } from './kit';

const { a: UP, b: WAVE } = SCENES.hi, REST = UP.map((v, i) => ({ 10: 62, 11: 38, 12: 66, 13: 48 })[i] ?? v), DANCE = SCENES.dance;
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k), ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const between = (t: number, a: number, b: number) => ease((t - a) / 0.45) * ease((b - t) / 0.45), beat = (t: number, pace: number) => (1 - Math.cos((t / pace) * 2 * Math.PI)) / 2;

/** Живой Барсик у тарелки: дышит, машет лапой, радуется еде, воде и движению, ночью спит. Нажали — открылось его окно. */
export function Pal({ onOpen }: { onOpen: () => void }) {
  const s = useStore(), t = dayKey(), c = care(s, t, t), night = asleep(clock(new Date()), s.settings.remind), hat = isFest(s.settings), cv = useRef<HTMLCanvasElement>(null), [bad, setBad] = useState(false);
  const now = useRef({ hat, glad: -99 }), was = useRef(c); now.current.hat = hat;
  if (c.water > was.current.water || c.min > was.current.min || c.kcal > was.current.kcal) now.current.glad = performance.now() / 1000;
  was.current = c;
  useEffect(() => {
    if (!cv.current) return; let id = 0, toy: Toy | null = null, gone = false, seen = true, last = 0, slow = 20, t0 = performance.now(); const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, el = cv.current;
    const k = Math.min(2, devicePixelRatio || 1), size = () => { el.width = el.height = Math.max(2, Math.round(el.clientWidth * k)); last = 0; }, ro = new ResizeObserver(size), io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; }); ro.observe(el); io.observe(el); size();
    const draw = (at: number) => {
      id = requestAnimationFrame(draw); if (!toy || !seen || document.getElementById('hello') || (last && (calm || at - last < 30))) return; const dt = last ? at - last : 33; last = at;
      const { hat, glad } = now.current, sec = (at - t0) / 1000, loop = sec % 9, hop = between(at / 1000, glad, glad + 2.9), hi = calm ? 0 : between(loop, 1, 3.6);
      const pose = mix(mix(REST, mix(UP, WAVE, beat(loop, 0.55)), hi), mix(DANCE.a, DANCE.b, beat(sec, DANCE.pace)), hop);
      toy.draw('hi', pose, { yaw: -0.22 + Math.sin(sec / 2.6) * 0.2, pitch: 0.1, zoom: 0.96, y: 40 }, { hat, wag: sec * 2.2, breath: Math.sin(sec * 1.5), blink: sec % 4.2 < 0.13 });
      el.dataset.ready = '1'; slow = slow * 0.9 + dt * 0.1; if (slow > 45 && toy.shells > 5) { toy.shells -= 2; slow = 33; }
    };
    cub().then((m) => { if (gone) return; try { toy = new Toy(el, m); toy.shells = 11; } catch { setBad(true); } }, () => { if (!gone) setBad(true); });
    id = requestAnimationFrame(draw); return () => { gone = true; cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); toy?.free(); };
  }, [night]);
  const ask = night || c.seed ? '' : c.food === 'over' || (!c.dry && !c.min) ? 'run' : c.dry || (!c.full && c.food !== 'none') ? 'cup' : c.food === 'none' ? 'pan' : 'heart';
  return <button type="button" class="pal" aria-label={`Барсик. ${need(c, s.settings.cup, s.settings.water, night)}`} onClick={onOpen}>{bad || night ? <img class={night ? 'zz' : ''} src={`irbis/${look(c, night)}${hat ? '-h' : ''}.webp`} alt="" /> : <canvas ref={cv} />}{ask && <i key={ask}><Icon n={ask} /></i>}</button>;
}
