import type { Macro } from '../lib/nutrition';
import { fmt } from './kit';

/** Итог дня против нормы: четыре полоски и одна фраза, если чего-то выходит много. */
export function Fit({ title, sum, goal, over }: { title: string; sum: Macro; goal: Macro; over?: { k: string; text: string } }) {
  return <section class={over ? 'card fit much' : 'card fit'} role={over ? 'status' : undefined}><h2>{title}</h2>
    <div>{([['Ккал', 'kcal'], ['Белки', 'p'], ['Жиры', 'f'], ['Углеводы', 'c']] as const).map(([l, k]) => { const hot = k !== 'p' && sum[k] > goal[k] * 1.05; return (
      <span key={k} class={hot ? 'hot' : ''}><small>{l}</small><b>{fmt(sum[k])}</b><small>из {fmt(goal[k])}</small><i><u style={{ width: `${Math.min(100, (sum[k] / Math.max(1, goal[k])) * 100)}%` }} /></i></span>); })}</div>
    {over && <p>{over.text}</p>}</section>;
}
