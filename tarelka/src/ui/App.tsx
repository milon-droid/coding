import { look } from '../lib/update';
import { pull } from '../lib/health';
import { App as Native } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Entry, Meal } from '../lib/nutrition';
import { dayKey } from '../lib/nutrition';
import { go, Icon, Toast, toast, type Topic, useStore } from './kit';
import { Today } from './Today';
import { Add, type Start } from './Add';
import { Review, type Draft } from './Review';
import { Progress } from './Progress';
import { Settings, type Part } from './Settings';
import { Drinks } from './Drinks';
import { Cook, Recipe, type Dish } from './Cook';
import { Player, Sport, Workout } from './Sport';
import { Irbis } from './Irbis';
import { Postcard } from './Postcard';
import { Vitamins } from './Vitamins';
import { Help } from './Help';
import { isFest, Snow } from './fest';
import type { Plan } from '../data/moves';
import { connect } from '../lib/native';
import { state } from '../lib/store';
import { planned, plansOn, slots } from '../lib/plan';
import { loadGoods } from '../lib/goods';
import { LogPop } from './Log';
import { paint, useDark } from '../lib/theme';

type Tab = 'today' | 'cook' | 'sport' | 'progress';
export type Screen = { s: 'add'; start?: Start; plan?: Meal } | { s: 'review'; draft: Draft } | { s: 'drinks'; plan?: Meal } | { s: 'vitamins' | 'irbis' | 'postcard' } | { s: 'help'; t: Topic } | { s: 'settings'; part?: Part } | { s: 'workout'; id: string } | { s: 'play'; plan: Plan } | { s: 'recipe'; dish: Dish };

export function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [date, setDate] = useState(dayKey());
  const [stack, setStack] = useState<Screen[]>([]);
  const live = useRef({ tab, stack }); live.current = { tab, stack };
  const back = () => setStack((s) => s.slice(0, -1));
  const push = (x: Screen) => setStack((s) => [...s, x]);
  go.help = (t) => push({ s: 'help', t }); go.settings = () => push({ s: 'settings' });
  const fresh = useRef(false);
  const home = (d?: string) => { fresh.current = true; setStack([]); setTab('today'); if (d) setDate(d); };
  const { settings } = useStore(), fest = isFest(settings);

  useEffect(() => {
    // Приложение могло пролежать открытым до следующего дня.
    let last = dayKey();
    const wake = () => { const now = dayKey(); if (now !== last) { setDate((d) => (d === last ? now : d)); last = now; } if (!document.hidden) { pull().catch(() => {}); look().catch(() => {}); } };
    pull().catch(() => {}); look().catch(() => {});
    const early = setTimeout(() => loadGoods().catch(() => {}), 2500); // база готова к первому поиску
    document.addEventListener('visibilitychange', wake); const minute = setInterval(wake, 30_000);
    // Нажали на виджет, ярлык или напоминание.
    const off = connect((where) => { setDate(dayKey()); if (where === 'move') { setStack([]); setTab('sport'); } else if (where === 'water') { setStack([]); setTab('today'); } else if (where === 'desk') { setTab('sport'); setStack([{ s: 'workout', id: 'desk' }]); } else if (where === 'irbis') { setTab('today'); setStack([{ s: 'irbis' }]); } else { setTab('today'); setStack([{ s: 'add', start: where === 'say' || where === 'cam' || where === 'find' ? where : undefined }]); } }, () => isFest(state.settings));
    const h = Capacitor.isNativePlatform() ? Native.addListener('backButton', () => {
      if (!document.dispatchEvent(new CustomEvent('inner-back', { cancelable: true }))) return;
      if (live.current.stack.length) back(); else if (live.current.tab !== 'today') setTab('today'); else Native.minimizeApp();
    }) : undefined;
    return () => { clearTimeout(early); clearInterval(minute); off(); document.removeEventListener('visibilitychange', wake); h?.then((x) => x.remove()); };
  }, []);
  // Вернулись в список — он там же, где был. Новый экран открывается сверху.
  const spot = useRef<Record<string, number>>({}), place = `${tab}${stack.length}`, here = useRef(place), stay = useRef(false);
  useEffect(() => { const f = () => { spot.current[here.current] = scrollY; }; addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useLayoutEffect(() => { const was = here.current, up = was.slice(0, -1) === tab && Number(was.slice(-1)) > stack.length; here.current = place; window.scrollTo(0, up && (stay.current || !fresh.current) ? spot.current[place] ?? 0 : 0); stay.current = false; fresh.current = false; }, [place]);

  const top = stack[stack.length - 1], hero = !top && tab === 'today' || top?.s === 'play';
  const dark = useDark(settings.theme); useEffect(() => paint(settings.theme, fest), [settings.theme, fest]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    // Старый WebView не рисует под системными панелями — там полоса цвета фона.
    const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;visibility:hidden;height:env(safe-area-inset-top)';
    document.body.append(probe); const cover = probe.offsetHeight > 0; probe.remove();
    const { Dark, Light } = SystemBarsStyle, plain = dark ? Dark : Light;
    SystemBars.setStyle({ bar: SystemBarType.StatusBar, style: hero && cover ? Dark : plain }).catch(() => {});
    SystemBars.setStyle({ bar: SystemBarType.NavigationBar, style: plain }).catch(() => {});
  }, [hero, dark]);
  const edit = (e: Entry) => push({ s: 'review', draft: { entry: e, saved: true } });
  // В будущем дне еду можно только задумать.
  const add = (start?: Start, plan?: Meal) => push({ s: 'add', start, plan: plan ?? (date > dayKey() ? slots(false, 0).find((m) => !plansOn(state, date).some((e) => e.meal === m)) ?? 'snack' : undefined) });
  /** Еда из плана уходит на проверку с пометкой «план». */
  const aim = (d: Draft, plan?: Meal): Draft => (plan ? { ...d, entry: planned(d.entry, plan) } : d);
  return (
    <>
      {top?.s === 'add' && <Add date={date} start={top.start} plan={top.plan} onBack={back} onDraft={(draft) => push({ s: 'review', draft: aim(draft, top.plan) })} onDone={() => home()} onDrinks={() => push({ s: 'drinks', plan: top.plan })} />}
      {top?.s === 'irbis' && <Irbis onBack={back} onMove={() => { setStack([]); setTab('sport'); }} />}
      {top?.s === 'postcard' && <Postcard onBack={back} />}
      {top?.s === 'review' && <Review key={top.draft.entry.id} draft={top.draft} onBack={(lost) => { back(); if (lost) toast('Правки не сохранены', () => push({ s: 'review', draft: lost })); }} onDone={(d) => { if (top.draft.saved) stay.current = true; home(d); }} />}
      {top?.s === 'drinks' && <Drinks date={date} plan={top.plan} onBack={back} onDone={home} />}
      {top?.s === 'vitamins' && <Vitamins date={date} onBack={back} />}
      {top?.s === 'help' && <Help t={top.t} onBack={back} onSettings={() => push({ s: 'settings' })} />}
      {top?.s === 'settings' && <Settings start={top.part} onBack={back} />}
      {top?.s === 'recipe' && <Recipe d={top.dish} onBack={back} onEat={(draft) => push({ s: 'review', draft })} />}
      {top?.s === 'play' && <Player plan={top.plan} kg={settings.profile?.weight ?? 65} onEnd={() => setStack([])} />}
      {top?.s === 'workout' && <Workout id={top.id} onBack={back} onPlay={(plan) => push({ s: 'play', plan })} />}
      {/* Дневник не разбираем, когда поверх открыт другой экран: вернуться можно мгновенно. */}
      <div hidden={!!top || tab !== 'today'}><Today date={date} setDate={setDate} onEdit={edit} onDraft={(draft, plan) => push({ s: 'review', draft: aim(draft, plan) })} onAdd={add} open={(s) => (s === 'sport' ? setTab('sport') : s === 'help' ? go.help('today') : push({ s }))} /></div>
      <div hidden={!!top || tab !== 'cook'}>{tab === 'cook' && <Cook active={!top} onOpen={(dish) => push({ s: 'recipe', dish })} onAi={() => push({ s: 'settings', part: 'ai' })} />}</div>
      {!top && tab === 'sport' && <Sport onOpen={(id) => push({ s: 'workout', id })} />}
      {!top && tab === 'progress' && <Progress onCard={() => push({ s: 'postcard' })} />}
      {!top && (
        <nav>
          {([['today', 'day', 'Дневник'], ['cook', 'pan', 'Кухня'], null, ['sport', 'run', 'Движение'], ['progress', 'chart', 'Прогресс']] as const).map((x) => x
            ? <button type="button" key={x[0]} aria-current={tab === x[0] ? 'page' : undefined} onClick={() => setTab(x[0])}><Icon n={x[1]} />{x[2]}</button>
            : <button type="button" key="add" class="shoot" aria-label="Добавить" onClick={() => { if (tab !== 'today') { setTab('today'); setDate(dayKey()); } add(); }}><Icon n="plus" /></button>)}
        </nav>
      )}
      {fest && <Snow />}
      <LogPop />
      <Toast />
    </>
  );
}
