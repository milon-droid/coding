import { App as Native } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Entry } from '../lib/nutrition';
import { dayKey } from '../lib/nutrition';
import { Icon, Toast } from './kit';
import { Today } from './Today';
import { Add } from './Add';
import { Review, type Draft } from './Review';
import { Progress } from './Progress';
import { Profile } from './Profile';

type Tab = 'today' | 'progress' | 'profile';
export type Screen = { s: 'add' } | { s: 'review'; draft: Draft } ;

export function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [date, setDate] = useState(dayKey());
  const [stack, setStack] = useState<Screen[]>([]);
  const live = useRef({ tab, stack }); live.current = { tab, stack };
  const back = () => setStack((s) => s.slice(0, -1));
  const push = (x: Screen) => setStack((s) => [...s, x]);
  const home = () => { setStack([]); setTab('today'); };

  useEffect(() => {
    // Приложение могло пролежать открытым до следующего дня.
    let last = dayKey();
    const wake = () => { const now = dayKey(); if (now !== last) { setDate((d) => (d === last ? now : d)); last = now; } };
    document.addEventListener('visibilitychange', wake);
    const h = Capacitor.isNativePlatform() ? Native.addListener('backButton', () => {
      if (!document.dispatchEvent(new CustomEvent('inner-back', { cancelable: true }))) return;
      if (live.current.stack.length) back(); else if (live.current.tab !== 'today') setTab('today'); else Native.minimizeApp();
    }) : undefined;
    return () => { document.removeEventListener('visibilitychange', wake); h?.then((x) => x.remove()); };
  }, []);
  useEffect(() => window.scrollTo(0, 0), [tab, stack.length]);

  const top = stack[stack.length - 1], hero = !top && tab === 'today';
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    // Старый WebView не рисует под системными панелями — там полоса всегда свекольная.
    const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)';
    document.body.append(probe); const cover = probe.offsetHeight > 0; probe.remove();
    const { Dark, Default } = SystemBarsStyle;
    SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: hero || !cover ? Dark : Default }).catch(() => {});
    SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: cover ? Default : Dark }).catch(() => {});
  }, [hero]);
  const edit = (e: Entry) => push({ s: 'review', draft: { entry: e, saved: true } });
  return (
    <>
      {top?.s === 'add' && <Add date={date} onBack={back} onDraft={(draft) => push({ s: 'review', draft })} onDone={home} />}
      {top?.s === 'review' && <Review key={top.draft.entry.id} draft={top.draft} onBack={back} onDone={home} />}
      {!top && tab === 'today' && <Today date={date} setDate={setDate} onEdit={edit} onDraft={(draft) => push({ s: 'review', draft })} onAdd={() => push({ s: 'add' })} />}
      {!top && tab === 'progress' && <Progress />}
      {!top && tab === 'profile' && <Profile />}
      {!top && (
        <nav>
          {([['today', 'day', 'Дневник'], ['progress', 'chart', 'Прогресс']] as const).map(([t, i, l]) => <button type="button" key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}><Icon n={i} />{l}</button>)}
          <button type="button" class="shoot" onClick={() => { if (tab !== 'today') setTab('today'); push({ s: 'add' }); }}><Icon n="camera" />Добавить</button>
          <button type="button" aria-current={tab === 'profile' ? 'page' : undefined} onClick={() => setTab('profile')}><Icon n="user" />Профиль</button>
        </nav>
      )}
      <Toast />
    </>
  );
}
