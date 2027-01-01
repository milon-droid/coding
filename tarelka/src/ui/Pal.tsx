import { useEffect, useRef, useState } from 'preact/hooks';
import { care, look, need } from '../lib/care';
import { dayKey } from '../lib/nutrition';
import { Plush } from '../lib/plush';
import { asleep, clock } from '../lib/remind';
import { isFest } from './fest';
import { Icon, useStore } from './kit';

const ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); }, during = (t: number, a: number, b: number, edge = 0.25) => ease((t - a) / edge) * ease((b - t) / edge);

/** Живой Барсик у тарелки, такой же, как в своём окне: дышит, моргает, виляет хвостом, радуется еде, воде и движению, ночью спит. Нажали — открылось его окно. */
export function Pal({ onOpen }: { onOpen: () => void }) {
  const s = useStore(), t = dayKey(), c = care(s, t, t), night = asleep(clock(new Date()), s.settings.remind), hat = isFest(s.settings) ? '-h' : '', face = look(c, night), cv = useRef<HTMLCanvasElement>(null), [bad, setBad] = useState(false);
  const now = useRef({ hat, face, glad: -99 }), was = useRef(c), wake = useRef(() => {}); now.current.hat = hat; now.current.face = face;
  if (c.water > was.current.water || c.min > was.current.min || c.kcal > was.current.kcal) now.current.glad = performance.now() / 1000;
  was.current = c;
  useEffect(() => wake.current(), [face, hat]);
  useEffect(() => {
    const el = cv.current; if (!el) return; let id = 0, toy: Plush, seen = true, last = 0, drawn = 0, prev = 0, lag = 0; const t0 = performance.now(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { toy = new Plush(el); } catch { setBad(true); return; }
    const src = (n: string) => `irbis/${n}${now.current.hat}.webp`, size = () => { el.width = el.height = Math.max(2, Math.round(el.clientWidth * Math.min(2, devicePixelRatio || 1))); last = 0; };
    const ro = new ResizeObserver(size), io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; }); ro.observe(el); io.observe(el); size();
    wake.current = () => { last = 0; for (const n of [now.current.face, 'sleep', 'joy']) toy.want(src(n)).then(() => { last = 0; }, () => setBad(true)); }; wake.current();
    let shown = '';
    const draw = (at: number) => {
      id = requestAnimationFrame(draw); const gap = at - prev; prev = at;
      // Слабому телефону такая картинка тяжела: тогда показываем обычную, она дышит без нагрузки.
      if (!seen) { if (drawn > 8) { drawn = 9; lag = 0; } } else if (drawn > 8 && gap < 1500) { lag += gap; if (++drawn > 32) { if (lag / 24 > 90) { cancelAnimationFrame(id); setBad(true); return; } drawn = 9; lag = 0; } }
      if (!seen || document.getElementById('hello') || (last && (still || at - last < 24))) return; const { face, glad } = now.current; if (toy.has(src(face))) shown = src(face); if (!shown || !toy.has(shown)) return; last = at;
      const sec = (at - t0) / 1000, zz = face === 'sleep', blue = /[dlo]/.test(face) && face !== 'joy', joy = zz || still ? 0 : during(at / 1000, glad, glad + 1.3, 0.14), leap = (at / 1000 - glad - 0.08) / 0.6, jump = joy && leap > 0 && leap < 1 ? Math.sin(leap * Math.PI) : 0, wink = sec % 4.6;
      const m = still ? { mixing: 0, lid: 0, head: 0, tail: 0, puff: 0, hop: 0, eye: 0.38 } : {
        mixing: toy.has(src('joy')) ? joy : 0, lid: face === 'joy' || zz || joy > 0.1 || !toy.has(src('sleep')) ? 0 : during(wink, 0, 0.26, 0.09), eye: /l/.test(face) ? 0.4 : 0.38, hop: jump,
        head: (Math.sin(sec / 1.7) + Math.sin(sec / 0.77) * 0.25) * (zz ? 0.015 : blue ? 0.045 : 0.06) + Math.sin(sec * 10.4) * 0.05 * joy, tail: Math.sin(sec * (zz ? 0.7 : blue ? 1.5 : 2.6) + joy * sec * 4) * (zz ? 0.05 : /l/.test(face) ? 0.07 : 0.17), puff: Math.sin(sec * (zz ? 1.3 : 2)) * (zz ? 0.022 : 0.012) };
      toy.draw(shown, src('joy'), src('sleep'), m); el.dataset.ready = '1'; if (drawn < 9) drawn++;
    };
    id = requestAnimationFrame(draw); return () => { cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); wake.current = () => {}; toy.free(); };
  }, []);
  const ask = night || c.seed ? '' : c.food === 'over' || (!c.dry && !c.min) ? 'run' : c.dry || (!c.full && c.food !== 'none') ? 'cup' : c.food === 'none' ? 'pan' : 'heart';
  return <button type="button" class="pal" aria-label={`Барсик. ${need(c, s.settings.cup, s.settings.water, night)}`} onClick={onOpen}>{bad ? <img src={`irbis/${face}${hat}.webp`} alt="" /> : <canvas ref={cv} />}{ask && <i key={ask}><Icon n={ask} /></i>}</button>;
}
