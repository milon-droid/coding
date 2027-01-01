import { useEffect, useRef, useState } from 'preact/hooks';
import { makeReader, validCode } from '../lib/barcode';
import { OLD_MSG, oldWebView } from '../lib/old';
import { Head } from './kit';

export function Scanner({ onBack, onCode }: { onBack: () => void; onCode: (c: string) => void }) {
  const video = useRef<HTMLVideoElement>(null), [err, setErr] = useState(''), [code, setCode] = useState(''), cb = useRef(onCode); cb.current = onCode;
  useEffect(() => {
    let stop = false, stream: MediaStream | undefined;
    (async () => {
      if (oldWebView) return setErr(`${OLD_MSG} Пока введите цифры ниже.`);
      const [read, s] = await Promise.all([makeReader(), navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 } } }).then((x) => (stream = x))]);
      if (stop) return s.getTracks().forEach((t) => t.stop());
      const v = video.current!; v.srcObject = s; await v.play();
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true })!;
      while (!stop) {
        if (v.videoWidth) {
          cv.width = v.videoWidth; cv.height = v.videoHeight; g.drawImage(v, 0, 0);
          const c = await read(g.getImageData(0, 0, cv.width, cv.height)).catch(() => null);
          if (c && !stop) { stop = true; navigator.vibrate?.(60); cb.current(c); return; }
        }
        await new Promise((r) => setTimeout(r, 120));
      }
    })().catch(() => { if (!stop) setErr('Камера недоступна. Разрешите доступ в настройках телефона или введите цифры ниже.'); });
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  const bad = code.length >= 8 && !validCode(code);
  return (
    <main><Head title="Штрихкод" onBack={onBack} />
      {err ? <section key="no" class="fail"><p>{err}</p></section> : <div key="cam" class="cam"><video ref={video} muted playsInline /><i /></div>}
      <section key="code"><label class="field" for="code"><span>Или введите цифры под штрихкодом</span><input id="code" inputMode="numeric" maxLength={13} value={code} onInput={(e) => setCode(e.currentTarget.value.replace(/\D/g, ''))} />{bad && <small class="err">Проверьте цифры: такого кода не бывает</small>}</label>
        <button type="button" class="btn" disabled={!validCode(code)} onClick={() => onCode(code)}>Найти</button></section>
    </main>
  );
}
