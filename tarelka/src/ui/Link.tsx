import { useEffect, useState } from 'preact/hooks';
import { pull } from '../lib/health';
import { Phone, phone, type Source } from '../lib/native';
import { saveSettings } from '../lib/store';
import { errText, Icon, once, toast, useStore } from './kit';

/** Где в чужом приложении включается передача. Сами мы её включить не можем: Android разрешает это только человеку. */
const WAY: Record<string, string> = {
  'com.sec.android.app.shealth': 'Настройки → Health Connect → разрешить всё', 'com.xiaomi.wearable': 'Профиль → Сторонние данные → Health Connect', 'com.mi.health': 'Профиль → Сторонние данные → Health Connect',
  'com.huami.watch.hmwatchmanager': 'Профиль → Сторонние аккаунты → Health Connect', 'com.garmin.android.apps.connectmobile': 'Меню → Настройки → Health Connect', 'com.google.android.apps.fitness': 'Профиль → Настройки → Health Connect', 'com.fitbit.FitbitMobile': 'Подключения → Партнёрские приложения',
};
const way = (pkg: string) => WAY[pkg] ?? 'Настройки → Health Connect';

/** Одна кнопка: доступ, поиск приложений с тренировками на телефоне и переход туда, где осталось нажать «разрешить». */
export function Link({ always }: { always?: boolean }) {
  const { settings: s } = useStore(), [list, setList] = useState<Source[] | null>(null);
  const look = async () => { const { apps } = await Phone.healthApps(); setList(apps); return apps; };
  const live = s.health && (always || !!list);
  useEffect(() => { if (!phone || !live) return; const f = () => { if (!document.hidden) { look().catch(() => {}); pull(true).catch(() => {}); } }; f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [live]);
  const open = (a: Source) => Phone.healthOpen({ pkg: a.pkg, hint: `${a.name}: ${way(a.pkg)}` }).catch((e) => toast(errText(e)));
  const connect = once(async () => { try {
    if ((await Phone.healthState()).state !== 'ok') { toast('Установите Health Connect и вернитесь сюда'); await Phone.healthStore(); return; }
    if (!(await Phone.healthAsk()).granted) return toast('Доступ не дан'); await saveSettings({ health: true });
    const ready = (await look()).filter((a) => a.gives), off = ready.filter((a) => !a.on); await pull(true);
    if (off.length === 1 && ready.length === 1) await open(off[0]);
  } catch (e) { toast(errText(e)); } });
  if (!phone || (s.health && !live)) return null;
  if (!s.health) return <button type="button" class="btn ghost wide" onClick={connect}><Icon n="heart" />Подключить часы</button>;
  return <div class="links">{list?.map((a) => <div class="entry" key={a.pkg}><span class="grow"><b>{a.name}</b><small>{!a.gives ? 'Не отдаёт данные другим приложениям' : a.on ? 'Подключено' : way(a.pkg)}</small></span>{a.gives && (a.on ? <Icon n="check" /> : <button type="button" class="btn small" aria-label={`Включить ${a.name}`} onClick={() => open(a)}>Включить</button>)}</div>)}
    {list && !list.some((a) => a.gives) && <p class="sub">Установите приложение ваших часов: Samsung Health, Mi Fitness, Zepp или Garmin Connect.</p>}</div>;
}
