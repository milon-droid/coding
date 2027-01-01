import { TABLE, type Treat } from '../data/table';
import { iconOf } from '../data/icons';

/** Тарелка с угощением, вид сверху. */
export function Dish({ t }: { t: Treat }) {
  const [a, b] = t.c, at = (l: number[][], f: (x: number, y: number, i: number) => preact.JSX.Element) => l.map(([x, y], i) => f(x, y, i));
  const body = {
    balls: () => at([[38, 42], [60, 38], [48, 58], [66, 60], [34, 62], [52, 46]], (x, y) => <g key={x + y}><circle cx={x} cy={y} r="11" fill={a} /><circle cx={x - 3} cy={y - 3} r="5" fill={b} /></g>),
    slices: () => at([[36, 40], [52, 36], [66, 46], [64, 62], [46, 66], [32, 56]], (x, y) => <g key={x + y}><circle cx={x} cy={y} r="12" fill={b} /><circle cx={x} cy={y} r="9.500" fill={a} /><circle cx={x - 3} cy={y - 2} r="1.800" fill={b} /><circle cx={x + 3} cy={y + 3} r="1.800" fill={b} /></g>),
    mound: () => <><path d="M24 52C22 34 38 24 52 26S78 38 76 54 62 77 48 76 26 68 24 52Z" fill={a} /><path d="M52 26C66 26 78 38 76 54S62 77 48 76C64 68 68 44 52 26Z" fill="#000" opacity=".08" />{at([[38, 42], [54, 38], [64, 52], [48, 54], [36, 58], [54, 67], [46, 46]], (x, y, i) => <rect key={i} x={x - 4} y={y - 3} width="9" height="6" rx="2.500" fill={b} transform={`rotate(${i * 47} ${x} ${y})`} />)}</>,
    dumpling: () => at([[36, 40], [63, 42], [48, 64]], (x, y) => <g key={x + y}><circle cx={x} cy={y} r="15" fill={b} /><circle cx={x - 1} cy={y - 1} r="13" fill={a} /><path d={`M${x} ${y}l-7 -7M${x} ${y}l8 -5M${x} ${y}l6 8M${x} ${y}l-8 6`} stroke={b} stroke-width="2" /></g>),
    triangle: () => at([[38, 44], [62, 58]], (x, y, i) => <g key={i} transform={`rotate(${i * 160} ${x} ${y})`}><path d={`M${x} ${y - 20}L${x + 21} ${y + 14}H${x - 21}Z`} fill={a} stroke={a} stroke-width="6" stroke-linejoin="round" /><path d={`M${x - 8} ${y + 4}h.01M${x + 4} ${y - 4}h.01M${x + 9} ${y + 8}h.01M${x - 1} ${y - 12}h.01`} stroke={b} stroke-width="4" stroke-linecap="round" /></g>),
    cubes: () => at([[36, 38], [54, 36], [66, 50], [44, 54], [34, 60], [56, 66]], (x, y, i) => <g key={i} transform={`rotate(${i * 19} ${x} ${y})`}><rect x={x - 9} y={y - 7} width="19" height="16" rx="3" fill={a} /><rect x={x - 9} y={y - 7} width="19" height="6" rx="3" fill={b} /></g>),
    bread: () => <><circle cx="50" cy="51" r="27" fill={a} /><circle cx="50" cy="50" r="18" fill={b} />{at([[50, 42], [42, 50], [58, 50], [50, 58], [50, 50]], (x, y) => <circle key={x * 9 + y} cx={x} cy={y} r="2" fill={a} />)}</>,
    skewer: () => at([[0, 38], [0, 62]], (_, y) => <g key={y}><path d={`M16 ${y}H84`} stroke="#b9bec4" stroke-width="3" stroke-linecap="round" />{[30, 47, 64].map((x) => <g key={x}><rect x={x - 7} y={y - 9} width="15" height="18" rx="5" fill={a} /><rect x={x - 5} y={y - 7} width="9" height="5" rx="2.500" fill={b} /></g>)}</g>),
    cake: () => <><path d="M26 62L74 40V56L26 76Z" fill={a} /><path d="M26 62L62 30L74 40Z" fill={b} /><path d="M26 67L74 45M26 72L74 51" stroke={b} stroke-width="2.500" /></>,
    fruit: () => at([[38, 42], [63, 46], [48, 65]], (x, y) => <g key={x + y}><circle cx={x} cy={y} r="14" fill={a} /><circle cx={x - 4} cy={y - 4} r="5" fill={b} /><circle cx={x} cy={y - 11} r="1.800" fill="#4c7a24" /></g>),
    cup: () => <><circle cx="50" cy="51" r="25" fill="#dfe7ec" /><circle cx="50" cy="50" r="21" fill={a} /><path d="M36 44a17 17 0 0 1 14 -10" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity=".7" /></>,
  }[t.art];
  return <svg viewBox="0 0 100 100" aria-hidden="true"><ellipse cx="50" cy="55" rx="45" ry="43" fill="#000" opacity=".16" /><circle cx="50" cy="50" r="45" fill="#fff" /><circle cx="50" cy="50" r="41" fill="none" stroke="#2f7fb3" stroke-width="2.500" stroke-dasharray="5 4" /><circle cx="50" cy="50" r="35" fill="#f3f6f8" />{body()}</svg>;
}

const OWN = new Map(TABLE.flatMap((x) => x[1]).map((t) => [t.food, t]));
/** Картинка еды рядом с названием: фото, нарисованное угощение или иконка. */
export function Pic({ name, src, big, pack }: { name: string; src?: string; big?: boolean; pack?: boolean }) {
  if (src) return <img src={src} alt="" />;
  const own = OWN.get(name.split(',')[0]), cls = big ? 'pic big' : 'pic';
  return <span class={cls} aria-hidden="true">{own ? <Dish t={own} /> : <img src={`food/${iconOf(name) ?? (pack ? 'pack' : 'fork-and-knife-with-plate')}.svg`} alt="" loading="lazy" decoding="async" />}</span>;
}
