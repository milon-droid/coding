import { useRef, useState } from 'preact/hooks';
import { dayKey, plural } from '../lib/nutrition';
import { care, joys, look, need, week, type Care } from '../lib/care';
import { asleep, clock } from '../lib/remind';
import { saveDay } from '../lib/store';
import { burst, isFest, Snow } from './fest';
import { errText, fmt, Head, Icon, toast, useStore } from './kit';
import { dayTitle } from './Today';

const pic = (name: string, hat: boolean) => `irbis/${name}${hat ? '-h' : ''}.webp`;
const short = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { weekday: 'short' }); };

/** Барсик — котёнок снежного барса. Ест, пьёт и двигается вместе с вами, и по нему сразу видно, чего не хватает. */
export function Irbis({ onBack, onMove }: { onBack: () => void; onMove: () => void }) {
  const s = useStore(), [sel, setSel] = useState(6), t = dayKey(), list = week(s, t), c = list[sel], cup = s.settings.cup, goal = s.settings.goal.kcal, now = sel === 6, hat = isFest(s.settings), n = joys(s, t), at = new Date();
  const night = now && asleep(clock(at), s.settings.remind), dark = night || at.getHours() < 6 || at.getHours() >= 20, cold = at.getMonth() > 9 || at.getMonth() < 3, cub = useRef<HTMLButtonElement>(null);
  const face = (x: Care, i: number) => look(x, i < 6 ? x.seed : night);
  const pet = () => { const b = cub.current!.getBoundingClientRect(); burst(b.left + b.width / 2, b.top + b.height * 0.3); navigator.vibrate?.([12, 50, 12]); cub.current!.animate([{ transform: 'none' }, { transform: 'scale(1.06,.93)' }, { transform: 'translateY(-7%) scale(.97,1.05)' }, { transform: 'scale(1.04,.96)' }, { transform: 'none' }], { duration: 520, easing: 'ease-out' }); };
  const row = (icon: string, ok: boolean | null, title: string, text: string, act?: [string, () => void]) => <li class={ok === null ? '' : ok ? 'ok' : 'bad'}><i><Icon n={ok ? 'check' : icon} /></i><span class="grow"><b>{title}</b><small>{text}</small></span>{act && <button type="button" class="btn ghost" onClick={act[1]}>{act[0]}</button>}</li>;
  const drink = () => saveDay(t, { water: Math.min(10000, c.water + cup) }).catch((e) => toast(errText(e)));
  return <main class="irbis"><Head title="Барсик" onBack={onBack} t="irbis" />
    <div class={dark ? 'den dark' : 'den'} style={{ backgroundImage: `url(irbis/${cold ? 'winter' : 'summer'}-${dark ? 'night' : 'day'}.webp)` }}>{cold && <Snow box />}
      <p class="says" role="status">{now ? need(c, cup, s.settings.water, night) : c.seed ? 'Записей нет, Барсик спал' : c.joy ? 'Отличный был день!' : 'Бывает. Сегодня новый день'}</p>
      <button type="button" class="cub" ref={cub} aria-label="Погладить Барсика" onClick={pet}><img key={face(c, sel)} src={pic(face(c, sel), hat)} alt="" /></button></div>
    <div class="paws">{list.map((x, i) => <button type="button" key={x.date} aria-pressed={sel === i} aria-label={dayTitle(x.date)} onClick={() => setSel(i)}><i class={x.joy ? 'joy' : ''}><img src={pic(face(x, i), hat)} alt="" loading="lazy" /></i>{i === 6 ? 'сегодня' : short(x.date)}</button>)}</div>
    <section><h2>{dayTitle(c.date)}</h2>
      <ul class="cares">
        {row('pan', c.food === 'none' ? null : c.food === 'ok', 'Еда', c.food === 'none' ? 'Записей нет' : `${fmt(c.kcal)} из ${fmt(goal)} ккал${c.food === 'over' ? '. Барсик объелся' : c.food === 'low' ? '. Слишком мало, он остался голодным' : ''}`)}
        {row('cup', c.seed ? null : !c.dry, 'Вода', `${(c.water / cup).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} из ${Math.round(s.settings.water / cup)} бокалов${c.dry && !c.seed ? '. Миска пустая' : ''}`, now ? ['+ бокал', drink] : undefined)}
        {row('run', c.seed ? null : c.min > 0, 'Движение', c.min ? `${fmt(c.min)} мин` : 'Упражнений не было, он засиделся', now && !c.min ? ['Размяться', onMove] : undefined)}
      </ul></section>
    {n > 0 && <p class="sub pad">За месяц {n} {plural(n, 'отличный день', 'отличных дня', 'отличных дней')}.</p>}</main>;
}

/** Строка на главном экране: как там Барсик. */
export function IrbisCard({ onOpen }: { onOpen: () => void }) {
  const s = useStore(), t = dayKey(), c = care(s, t, t), night = asleep(clock(new Date()), s.settings.remind);
  return <button type="button" class="card line cubby" onClick={onOpen}><i><img src={pic(look(c, night), isFest(s.settings))} alt="" /></i><span class="grow"><b>Барсик</b><small>{need(c, s.settings.cup, s.settings.water, night)}</small></span><Icon n="next" /></button>;
}
