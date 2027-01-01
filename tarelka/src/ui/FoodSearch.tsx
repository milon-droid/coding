import { useEffect, useState } from 'preact/hooks';
import { DISHES } from '../data/dishes';
import { FOODS, findFoods } from '../data/foods';
import { loadGoods, sound, type Goods } from '../lib/goods';
import type { Food } from '../lib/nutrition';
import { saveProduct } from '../lib/store';
import { Pic } from './Dish';
import { Find } from './Find';
import { fmt, Head, Icon, Num, toast, useStore } from './kit';

const COMMON = ['Яйцо варёное', 'Хлеб белый', 'Банан', 'Яблоко', 'Чай с молоком', 'Овсянка на молоке', 'Гречка отварная', 'Куриная грудка отварная', 'Бешбармак', 'Плов с бараниной', 'Борщ', 'Творог 5%'];
/** «Банан» и «Бананы» — одно и то же: сравниваем без окончаний и по калориям. */
const stem = (n: string) => n.toLowerCase().replace(/ё/g, 'е').split(/[^а-яa-z0-9%]+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/(ые|ие|ый|ий|ая|ое|ов|ей|ы|и|а|я|ь|о|е)$/, '') : w)).join(' ');
const known = new Set(FOODS.map((f) => f.name)), MORE = DISHES.filter((d) => !known.has(d.name) && d.per100.kcal > 0);

export function FoodSearch({ title, onBack, onPick }: { title: string; onBack: () => void; onPick: (f: Food) => void }) {
  const { products, entries } = useStore();
  // Пока ничего не набрано, показываем картинками то, что едят чаще всего: сначала своё.
  const [often] = useState(() => { const n = new Map<string, { f: Food; k: number }>(); for (const e of entries.slice(-400)) for (const i of e.items) { const x = n.get(i.name); if (x) x.k++; else n.set(i.name, { f: { name: i.name, portion: i.grams, per100: i.per100, one: i.one } as Food, k: 1 }); } const mine = [...n.values()].filter((x) => x.k > 1).sort((a, b) => b.k - a.k).slice(0, 9).map((x) => x.f), has = new Set(mine.map((f) => f.name)); return [...mine, ...COMMON.map((c) => FOODS.find((f) => f.name === c)!).filter((f) => f && !has.has(f.name))].slice(0, 12); });
  const [q, setQ] = useState(''), [own, setOwn] = useState(false), [f, setF] = useState({ kcal: undefined as number | undefined, p: 0, f: 0, c: 0 });
  const [goods, setGoods] = useState<Goods | null>(null), [net, setNet] = useState(false);
  useEffect(() => { loadGoods().then(setGoods, () => {}); }, []);
  const base = findFoods(q, [...Object.values(products), ...FOODS, ...MORE], 30, !goods?.has(q)), names = new Set(base.map((x) => sound(x.name)));
  // Сначала простые продукты и блюда, затем товары из магазина. Названа марка — товары важнее.
  const shop = q.trim().length > 1 && goods ? goods.search(q, 40).filter((x) => !names.has(sound(x.name))) : [];
  const seen = new Map<string, number[]>(), once = (x: Food) => { const k = stem(x.name), l = seen.get(k) ?? []; if (l.some((v) => Math.abs(v - x.per100.kcal) <= Math.max(5, v * 0.12))) return false; seen.set(k, [...l, x.per100.kcal]); return true; };
  const top = base.slice(0, shop.length ? 8 : 60).filter(once), found: Food[] = [...top, ...shop.filter(once)];
  // Свой продукт запоминаем: в следующий раз он найдётся поиском и голосом.
  const mine = (x: Food) => { saveProduct('own:' + x.name.toLowerCase(), x).catch(() => {}); onPick(x); };
  if (net) return <Find text={q} onBack={() => setNet(false)} onPick={(x) => onPick(x)} />;
  return (
    <main><Head title={title} onBack={onBack} />
      <section><label class="field" for="q"><span>Блюдо, продукт или марка</span><input id="q" type="search" maxLength={80} autoFocus autocomplete="off" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
        {!q.trim() && <div class="often">{often.map((f) => <button type="button" key={f.name} onClick={() => onPick(f)}><Pic name={f.name} /><span>{f.name}</span></button>)}</div>}
        <div class="list">{q.trim() && found.map((x, i) => <button type="button" class="entry" key={x.name + i} onClick={() => onPick(x)}><Pic name={x.name} pack={i >= top.length || !!(x as { brand?: string }).brand} /><span class="grow"><b>{x.name}</b><small>белки {fmt(x.per100.p)}, жиры {fmt(x.per100.f)}, углеводы {fmt(x.per100.c)}</small></span><strong>{fmt(x.per100.kcal)}<small> на 100 г</small></strong></button>)}</div>
        {q.trim() && !found.length && <p class="sub">В приложении такого нет. Поищите в интернете или впишите калории с упаковки.</p>}
        {q.trim() && <button type="button" class="btn wide" onClick={() => setNet(true)}><Icon n="search" />Искать «{q.trim()}» в интернете</button>}
        {q.trim() && (own ? <div class="grid"><Num id="ok" label="Ккал на 100 г" min={0} max={900} value={f.kcal} onSet={(v) => setF({ ...f, kcal: v })} />
          {([['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы']] as const).map(([k, l]) => <Num key={k} id={'o' + k} label={l} unit="г" step={0.1} min={0} max={100} value={f[k]} onSet={(v) => setF({ ...f, [k]: v })} />)}
          <button type="button" class="btn" onClick={() => (f.kcal === undefined ? toast('Укажите калории на 100 г') : mine({ name: q.trim(), portion: 100, per100: { kcal: f.kcal, p: f.p, f: f.f, c: f.c } }))}>Добавить</button></div>
          : <button type="button" class="btn ghost wide" onClick={() => setOwn(true)}>Свой продукт «{q.trim()}»</button>)}
      </section></main>
  );
}
