import { useEffect, useRef, useState } from 'preact/hooks';
import { LOG } from '../data/log';
import { state } from '../lib/store';
import { Icon, useBack } from './kit';

export const LogList = () => <ul class="how log">{LOG.list.map(([i, t, d]) => <li key={t}><i><Icon n={i} /></i><span><b>{t}</b>{d}</span></li>)}</ul>;

/** Приложение обновилось: один раз показываем, что нового. При первой установке молчим. */
export function LogPop() {
  const [on, setOn] = useState(() => { const was = localStorage.getItem('log'); localStorage.setItem('log', LOG.version); return was !== LOG.version && (!!was || state.entries.length > 0 || !!localStorage.getItem('looked')); });
  const box = useRef<HTMLDivElement>(null), close = () => setOn(false);
  useBack(on, close); useEffect(() => { if (on) box.current?.focus({ preventScroll: true }); }, [on]);
  if (!on) return null;
  return <div class="pop" onClick={(e) => { if (e.target === e.currentTarget) close(); }}><div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Что нового в ${LOG.version}`}>
    <h2>Что нового в {LOG.version}</h2><LogList /><button type="button" class="btn wide" onClick={close}>Понятно</button></div></div>;
}
