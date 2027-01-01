import { useEffect, useRef, useState } from 'preact/hooks';
import { listen, phone } from '../lib/native';
import { errText, Head, Icon, toast } from './kit';

/** Еда голосом или текстом. */
export function Say({ auto, onBack, onText }: { auto: boolean; onBack: () => void; onText: (t: string) => void }) {
  const [text, setText] = useState(''), [on, setOn] = useState(false), alive = useRef(true);
  const hear = async () => { setOn(true); try { const t = await listen(); if (t && alive.current) onText(t); } catch (e) { toast(errText(e)); } if (alive.current) setOn(false); };
  useEffect(() => { alive.current = true; if (auto && phone) hear(); return () => { alive.current = false; }; }, []);
  return (
    <main class="say"><Head title="Скажите, что съели" onBack={onBack} />
      <button type="button" class={on ? 'micro on' : 'micro'} aria-label="Говорить" onClick={hear}><Icon n="mic" /></button>
      <p class="lead">«На обед лагман, два баурсака и бокал чая с молоком»</p>
      <label class="field" for="desc"><span>Или напишите</span><textarea id="desc" rows={3} maxLength={1000} value={text} onInput={(e) => setText(e.currentTarget.value)} /></label>
      <button type="button" class="btn wide" disabled={!text.trim()} onClick={() => onText(text)}>Посчитать</button>
    </main>
  );
}
