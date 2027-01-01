import { useEffect, useRef, useState } from 'preact/hooks';
import { shareImage } from '../lib/files';
import { SCENES } from '../lib/rig';
import { cub, Toy } from '../lib/toy';
import { isFest } from './fest';
import { errText, Icon, IconBtn, toast, useBack, useStore } from './kit';

const ACTS = ['hi', 'sit', 'dance'];
/** Барсик поверх камеры: для телефонов, которые не умеют искать пол. Палец ведёт, два пальца меняют размер. */
export function Room({ onBack }: { onBack: () => void }) {
  const { settings } = useStore(), hat = isFest(settings), video = useRef<HTMLVideoElement>(null), cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false);
  const at = useRef({ x: 0.5, y: 0.66, k: 1, yaw: 0.3, act: 0, t0: performance.now() }), toy = useRef<Toy | null>(null), paint = useRef(() => {});
  useBack(true, onBack);
  useEffect(() => {
    let off = false, id = 0, stream: MediaStream | undefined;
    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).catch((e) => { throw new Error(e?.name === 'NotAllowedError' ? 'Нет доступа к камере. Разрешите его в настройках телефона' : 'Камера занята или недоступна'); });
      if (off) return stream.getTracks().forEach((t) => t.stop()); video.current!.srcObject = stream; await video.current!.play(); const c = await cub(); if (off) return; const el = cv.current!, px = Math.round(Math.min(900, Math.max(300, el.clientWidth * Math.min(2, devicePixelRatio || 1)))); el.width = el.height = px; const t3 = (toy.current = new Toy(el, c)); t3.shells = 11; setReady(true);
      paint.current = () => { const a = at.current, s = SCENES[ACTS[a.act]], sec = (performance.now() - a.t0) / 1000, t = (1 - Math.cos((sec / s.pace) * 2 * Math.PI)) / 2; toy.current?.draw(ACTS[a.act], s.a.map((v, i) => v + (s.b[i] - v) * t), { yaw: a.yaw, pitch: 0.3, zoom: 0.88, y: 36 }, { hat, wag: sec * 2.4, breath: Math.sin(sec * 1.4), blink: sec % 4.2 < 0.13 }); };
      // Камера и шерсть вместе тяжелы: хватает 30 кадров, а слабому телефону шерсть рисуем реже слоями.
      let last = 0, prev = performance.now(), slow = 16, calm = prev;
      const loop = (now: number) => { id = requestAnimationFrame(loop); slow = slow * 0.92 + Math.min(400, now - prev) * 0.08; prev = now; if (slow > 30 && now - calm > 700 && t3.shells > 5) { t3.shells -= 3; calm = now; }
        if (now - last < (slow > 45 ? 90 : 30)) return; last = now; const a = at.current, c = cv.current; if (!c || !box.current) return; c.style.transform = `translate(-50%,-50%) translate(${a.x * box.current!.clientWidth}px,${a.y * box.current!.clientHeight}px) scale(${a.k})`; paint.current(); }; id = requestAnimationFrame(loop);
    })().catch((e) => { if (!off) { toast(errText(e)); onBack(); } });
    return () => { off = true; cancelAnimationFrame(id); toy.current?.free(); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const fingers = useRef(new Map<number, [number, number]>()), moved = useRef(false), pair = () => { const [a, b] = [...fingers.current.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  const down = (e: PointerEvent) => { if (!fingers.current.size) moved.current = false; fingers.current.set(e.pointerId, [e.clientX, e.clientY]); box.current!.setPointerCapture?.(e.pointerId); };
  const go = (e: PointerEvent) => {
    const f = fingers.current, p = f.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1], a = at.current;
    if (f.size > 1) { const was = pair(); f.set(e.pointerId, [e.clientX, e.clientY]); const now = pair(); a.k = Math.max(0.25, Math.min(3, a.k * now.d / was.d)); a.yaw += now.a - was.a; moved.current = true; return; }
    if (!moved.current && Math.hypot(dx, dy) < 8) return; moved.current = true; f.set(e.pointerId, [e.clientX, e.clientY]); a.x += dx / box.current!.clientWidth; a.y += dy / box.current!.clientHeight;
  };
  const up = (e: PointerEvent) => { const f = fingers.current; f.delete(e.pointerId); if (!f.size && !moved.current) { const a = at.current; a.act = (a.act + 1) % ACTS.length; a.t0 = performance.now(); } };
  const snap = async () => {
    const v = video.current!, b = box.current!, W = v.videoWidth, k = Math.max(b.clientWidth / W, b.clientHeight / v.videoHeight), o = document.createElement('canvas'), g = o.getContext('2d')!, a = at.current; o.width = b.clientWidth / k; o.height = b.clientHeight / k;
    g.drawImage(v, (o.width - W) / 2, (o.height - v.videoHeight) / 2); paint.current(); const s = (cv.current!.clientWidth * a.k) / k; g.drawImage(cv.current!, a.x * o.width - s / 2, a.y * o.height - s / 2, s, s);
    await shareImage(`barsik-${Date.now()}.png`, o.toDataURL('image/png'));
  };
  return <main class="room" ref={box} onPointerDown={down} onPointerMove={go} onPointerUp={up} onPointerCancel={up}><video ref={video} muted playsInline /><canvas ref={cv} width={900} height={900} aria-label="Барсик" />{!ready && <i class="spin" />}
    <div class="row" onPointerDown={(e) => e.stopPropagation()}><IconBtn n="close" label="Закрыть" onClick={onBack} />{ready && <button type="button" class="btn" onClick={() => snap().catch((e) => toast(errText(e)))}><Icon n="camera" />Снять</button>}</div></main>;
}
