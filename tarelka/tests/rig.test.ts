import { expect, test } from 'vitest';
import { MOVES, noGear, GROUPS, move, heavy } from '../src/data/moves';
import { solve, BONES, SCENES } from '../src/lib/rig';
const org = (m: Float32Array, n: string) => { const i = BONES.indexOf(n as any) * 16; return [m[i + 12], m[i + 13], m[i + 14]]; };
const end = (m: Float32Array, n: string, l: number) => { const i = BONES.indexOf(n as any) * 16, o = org(m, n); return [0, 1, 2].map((k) => o[k] + m[i + 4 + k] * l); };
const each = (f: (id: string, m: Float32Array, t: number, gear: string) => void) => { for (const v of [...MOVES, ...Object.entries(SCENES).map(([id, x]) => ({ id, ...x, gear: undefined }))]) for (let i = 0; i <= 10; i++) f(v.id, solve(v.id, v.a.map((x, k) => x + (v.b[k] - x) * i / 10), { gear: v.gear }).m, i / 10, v.gear ?? ''); };
test('Барсик не проваливается в пол, стену и стул, а лапы касаются опоры', () => {
  const bad: string[] = [];
  each((id, m, t, gear) => {
    const head = org(m, 'head'), hip = org(m, 'torso'), g = gear.split(' '), say = (w: string, v: number) => bad.push(`${id} ${t}: ${w} ${v.toFixed(1)}`);
    if (m.some(Number.isNaN)) say('число', NaN); if (head[1] < 14) say('голова в полу', head[1]); if (hip[1] < 9) say('таз в полу', hip[1]);
    for (const h of ['handL', 'handR']) { const p = end(m, h, 7.6); if (p[1] < 3.5) say('лапа в полу ' + h, p[1]); }
    const wall = org(m, 'wall')[0];
    if (g.includes('wall')) { if (head[0] + 16 > wall - 1.6) say('голова в стене', head[0] + 16 - wall + 1.6); for (const h of ['handL', 'handR']) { const p = end(m, h, 7.6)[0] + 5.6; if (Math.abs(p - wall + 1.6) > 1.5) say('лапа не на стене', p - wall + 1.6); } }
    if (g.includes('back') && head[0] - 15 < wall + 1.6) say('затылок в стене', head[0] - 15 - wall - 1.6);
    if (g.includes('chair')) { const c = org(m, 'chair')[0], top = 11.6; if (hip[1] - 9.5 < top - 1.5 && Math.abs(hip[0] - c) < 10.5 + 6) say('туловище в стуле', hip[1] - 9.5 - top); if (Math.abs(hip[0] - c) < 12 && hip[0] - 11 < c - 9) say('спина в спинке', hip[0] - 11 - c + 9); }
    if (id === 'dips') for (const h of ['handL', 'handR']) { const p = end(m, h, 7.6), c = org(m, 'chair')[0]; if (Math.abs(p[1] - 5 - 11.6) > 1.5 || p[0] > c + 11) say('лапа не на стуле', p[1]); }
  });
  expect(bad).toEqual([]);
});
test('без груза: в каждом наборе нет упражнений с грузом и повторов', () => {
  for (const g of GROUPS) for (const s of g.sets) { const x = noGear(s); expect(x.some(heavy)).toBe(false); expect(new Set(x).size, `${g.id} ${x}`).toBe(new Set(s).size); x.forEach((id) => expect(move(id), id).toBeTruthy()); expect(x.every((id) => !move(id).gear?.split(' ').includes('w'))).toBe(true); }
});
