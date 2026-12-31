import { useState } from 'preact/hooks';
import { DISHES } from '../data/dishes';
import { FOODS, searchFoods } from '../data/foods';
import type { Food } from '../lib/nutrition';
import { fmt, Head, Num, toast, useStore } from './kit';

const known = new Set(FOODS.map((f) => f.name)), MORE = DISHES.filter((d) => !known.has(d.name) && d.per100.kcal > 0);

export function FoodSearch({ title, onBack, onPick }: { title: string; onBack: () => void; onPick: (f: Food) => void }) {
  const { products } = useStore();
  const [q, setQ] = useState(''), [own, setOwn] = useState(false), [f, setF] = useState({ kcal: undefined as number | undefined, p: 0, f: 0, c: 0 });
  const found = searchFoods(q, [...Object.values(products), ...FOODS, ...MORE]);
  return (
    <main><Head title={title} onBack={onBack} />
      <section><label class="field" for="q"><span>Название продукта или блюда</span><input id="q" type="search" autoFocus autocomplete="off" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        <div class="list">{found.map((x, i) => <button type="button" class="entry" key={x.name + i} onClick={() => onPick(x)}><span class="grow"><b>{x.name}</b><small>белки {fmt(x.per100.p)}, жиры {fmt(x.per100.f)}, углеводы {fmt(x.per100.c)}</small></span><strong>{fmt(x.per100.kcal)}<small> на 100 г</small></strong></button>)}</div>
        {q.trim() && !found.length && <p class="sub">В справочнике такого нет. Впишите калории с упаковки.</p>}
        {q.trim() && (own ? <div class="grid"><Num id="ok" label="Ккал на 100 г" min={0} max={900} value={f.kcal} onSet={(v) => setF({ ...f, kcal: v })} />
          {([['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы']] as const).map(([k, l]) => <Num key={k} id={'o' + k} label={l} unit="г" step={0.1} min={0} max={100} value={f[k]} onSet={(v) => setF({ ...f, [k]: v })} />)}
          <button type="button" class="btn" onClick={() => (f.kcal === undefined ? toast('Укажите калории на 100 г') : onPick({ name: q.trim(), portion: 100, per100: { kcal: f.kcal, p: f.p, f: f.f, c: f.c } }))}>Добавить</button></div>
          : <button type="button" class="btn ghost wide" onClick={() => setOwn(true)}>Свой продукт «{q.trim()}»</button>)}
      </section></main>
  );
}
