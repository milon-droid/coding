import { useEffect, useRef, useState } from 'preact/hooks';
import type { Move } from '../data/moves';
import { Counter, counts, type Seen } from '../lib/reps';
import { errText } from './kit';

type Eye = { detectForVideo(v: HTMLVideoElement, t: number): { landmarks: any[][]; worldLandmarks: any[][] }; close(): void };
let eye: Promise<Eye> | null = null;
/** Скелет человека ищет модель на самом телефоне: видео никуда не уходит и не сохраняется. */
const open = () => (eye ??= (async () => {
  const { PoseLandmarker } = await import('@mediapipe/tasks-vision'), files = { wasmLoaderPath: new URL('mp/vision_wasm_internal.js', document.baseURI).href, wasmBinaryPath: new URL('mp/vision_wasm_internal.wasm', document.baseURI).href };
  const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: new URL('model/pose.task', document.baseURI).href, delegate }, runningMode: 'VIDEO', numPoses: 1 });
  return (await make('GPU').catch(() => make('CPU'))) as unknown as Eye;
})().catch((e) => { eye = null; throw e; }));
const LINES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

/** Камера вместо зеркала: рисует скелет и считает повторы. */
export function Watch({ m, rest, paused, onRep, onSay, onFail }: { m: Move; rest: boolean; paused: boolean; onRep: (n: number) => void; onSay: (s: NonNullable<Seen['say']>) => void; onFail: (e: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), cv = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState(false), live = useRef({ m, rest, paused }), c = useRef<Counter | null>(null), cb = useRef({ onRep, onSay, onFail });
  live.current = { m, rest, paused }; cb.current = { onRep, onSay, onFail };
  useEffect(() => { c.current = !rest && counts(m.id) ? new Counter(m.id) : null; }, [m, rest]);
  useEffect(() => {
    let off = false, id = 0, stream: MediaStream | undefined, last = -1, next = 0;
    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }).catch((e) => { throw new Error(e?.name === 'NotAllowedError' ? 'Нет доступа к камере. Разрешите его в настройках телефона' : 'Камера занята или недоступна'); });
      if (off) return stream.getTracks().forEach((t) => t.stop());
      const v = video.current!; v.srcObject = stream; await v.play(); const e = await open().catch((x) => { console.warn(x); throw new Error('Счёт по камере на этом телефоне не запускается'); }); if (off) return; setReady(true);
      const tick = (now: number) => {
        id = requestAnimationFrame(tick); if (now < next || v.currentTime === last || v.readyState < 2) return; last = v.currentTime; const t0 = performance.now();
        const r = e.detectForVideo(v, now), p = r.landmarks[0], took = performance.now() - t0; next = now + Math.max(45, took * 1.6); // телефону нужно остывать и рисовать
        const k = cv.current; if (k) { if (k.width !== v.videoWidth) { k.width = v.videoWidth; k.height = v.videoHeight; } const g = k.getContext('2d')!; g.clearRect(0, 0, k.width, k.height); if (p) { g.lineWidth = k.width / 70; g.lineCap = 'round'; g.strokeStyle = '#ffd24a'; g.beginPath(); for (const [a, b] of LINES) if ((p[a].visibility ?? 1) > 0.5 && (p[b].visibility ?? 1) > 0.5) { g.moveTo(p[a].x * k.width, p[a].y * k.height); g.lineTo(p[b].x * k.width, p[b].y * k.height); } g.stroke(); } }
        if (!c.current || live.current.paused) return; const s = c.current.push(r.worldLandmarks[0], p, now / 1000); if (s.fresh) cb.current.onRep(s.n); if (s.say) cb.current.onSay(s.say);
      }; id = requestAnimationFrame(tick);
    })().catch((e) => { if (!off) cb.current.onFail(errText(e)); });
    return () => { off = true; cancelAnimationFrame(id); stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return <div class="watch"><video ref={video} muted playsInline /><canvas ref={cv} />{!ready && <i class="spin" />}</div>;
}
