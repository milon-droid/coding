// Из плоской позы упражнения (11 точек) делаем объёмную: где у Барсика голова, лапы и хвост.
import { MOVES } from '../data/moves';
// Оси мира: x вправо, y вверх от пола, z на зрителя. Единицы те же, что у позы.
export const BONES = ['torso', 'head', 'armL', 'handL', 'armR', 'handR', 'thighL', 'shinL', 'thighR', 'shinR', 'tail', 'hat', 'chair', 'wall', 'gearL', 'gearR', 'lids'] as const;
export const N = BONES.length;
type V = [number, number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V, b: V): V => add(a, b, -1);
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const flat = (v: V, n: V): V => add(v, n, -dot(v, n)); // часть вектора поперёк n
/** Эти упражнения нарисованы лицом к зрителю, остальные сбоку. */
const FRONT = new Set('march jacks step side calf punch snow curl hammer curlhold press french lateral circles angel twist neck reach open elbow sumo sidelunge skater sideplank sideleg palm towel hook hi sit dance rest'.split(' '));
export const isFront = (id: string) => FRONT.has(id);
/** Куда смотрит живот, если по рукам и коленям не угадать: 1 — влево от позвоночника, −1 — вправо. */
const SIGN: Record<string, 1 | -1> = { super: 1, swim: 1, updown: 1, cobra: 1, child: 1, cat: 1, bridge: -1, onebridge: -1 };
const lean = (q: number[]) => { const P = (i: number): V => [q[i * 2] - 50, 96 - q[i * 2 + 1], 0], n = P(1), h = P(2), u = norm(sub(n, h)), p: V = [-u[1], u[0], 0]; return dot(sub(mix(P(4), P(6), 0.5), n), p) + 1.5 * dot(sub(mix(P(7), P(9), 0.5), h), p); };
const face: Record<string, 1 | -1> = {};
/** Одна сторона на всё упражнение: иначе на полпути Барсик перевернётся. */
const faceOf = (id: string, q: number[]) => (face[id] ??= SIGN[id] ?? ((() => { const s = MOVES.find((m) => m.id === id) ?? SCENES[id]; return s ? lean(s.a) + lean(s.b) : lean(q); })() >= 0 ? 1 : -1));

const put = (m: Float32Array, i: number, x: V, y: V, z: V, o: V) => { m.set([...x, 0, ...y, 0, ...z, 0, ...o, 1], i * 16); };
/** Кость от a к b: ось y вдоль неё, z как можно ближе к front. */
function bone(m: Float32Array, i: number, a: V, b: V, rest: number, front: V, spare: V) {
  const d = sub(b, a), y = norm(d); let z = flat(front, y); if (len(z) < 0.2) z = flat(spare, y); z = norm(z);
  put(m, i, cross(y, z), y.map((v) => v * Math.min(1.8, Math.max(0.6, len(d) / rest))) as V, z, a);
}
/** Локоть или колено: длины постоянны, сгиб в сторону подсказки. */
function joint(a: V, t: V, l1: number, l2: number, hint: V, bias: V): V {
  const d = sub(t, a), D = len(d); if (D >= l1 + l2 - 0.01) return mix(a, t, l1 / (l1 + l2));
  const u = norm(d), k = Math.max(-l1, Math.min(l1, (l1 * l1 - l2 * l2 + D * D) / (2 * D || 1))), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  let p = flat(sub(hint, a), u); p = add(p, flat(bias, u), Math.max(0, h - len(p)) + 0.01);
  return add(add(a, u, k), norm(p), h);
}
/** Как держат гантель: вдоль взгляда (махи, молоток, упражнения боком) или поперёк тела. */
const grip = (id: string, arm: V, side: V): V => { if (isFront(id) && id !== 'lateral' && id !== 'hammer') return side; if (id === 'lateral') return [0, 0, 1]; const c = norm(arm), z = isFront(id) ? flat([0, 0, 1], c) : flat([1, 0, 0], c); return len(z) < 0.3 ? norm(flat([0, 1, 0], c)) : norm(z); };
export interface Extra { hat?: boolean; blink?: boolean; gear?: string; wag?: number; breath?: number; turn?: number }
export interface Solved { m: Float32Array; feet: V[] }

const mids: Record<string, number> = {};
const centre = (id: string, q: number[]) => (mids[id] ??= (() => { const s = MOVES.find((m) => m.id === id) ?? SCENES[id] ?? { a: q, b: q }; const h = [s.a, s.b].map((p) => { const x = [p[0], p[4], p[16], p[20]]; return (Math.min(x[0] - 8, ...x) + Math.max(x[0] + 8, ...x)) / 2 - 50; }); return (h[0] + h[1]) / 2; })());
/** Малыш: шаги, руки и туловище короче, чем у человечка, а голова большая. */
const WALL = 24, BACK = -19, REAR = -11; // где стоит поверхность стены: перед ним, за спиной сбоку, за спиной прямо
const K = 0.63, LOW = 0.48, BODY = 17;
/** Лёжа голова с колпаком длиннее ног: середину берём по самому малышу в обеих крайних позах. */
const lays: Record<string, number> = {};
const middle = (id: string, q: number[]) => (lays[id] ??= (() => {
  const s = MOVES.find((m) => m.id === id) ?? SCENES[id] ?? { a: q, b: q }, e = [s.a, s.b].flatMap((p) => { lays[id] = 0; const { m, feet } = solve(id, p), h = m[28], tip = h + m[20] * 24; return [h - 15, h + 15, tip - 2, tip + 2, ...feet.flatMap((v) => [v[0] - 6, v[0] + 6])]; });
  const lying = id === 'fold' || Math.abs(s.a[2] - s.a[4]) > 14; delete lays[id]; return lying ? (Math.min(...e) + Math.max(...e)) / 2 : centre(id, q) * K;
})());
export function solve(id: string, pose: number[], x: Extra = {}): Solved {
  const m = new Float32Array(16 * N), g = x.gear?.split(' ') ?? [], P = (i: number): V => [pose[i * 2] - 50, 96 - pose[i * 2 + 1], 0], front = isFront(id);
  const sh0 = P(2), up = P(1), hip: V = [sh0[0] * K, Math.max(10.5, sh0[1] * LOW + 1), 0]; if (g.includes('chair') && id !== 'dips') hip[1] = Math.max(hip[1], 20);
  let u = sub(up, sh0); const l = len(u); if (l < 25 && front) u = [u[0], u[1], Math.sqrt(27 * 27 - l * l) * 0.8];
  // Малыш короче человечка, поэтому здесь позу строим под его рост.
  const wall = g.includes('wall'), bridge = id === 'bridge' || id === 'onebridge', pike = id === 'pike', k01 = (v: number, a: number, b: number) => Math.max(0, Math.min(1, (v - a) / (b - a)));
  const sitWall = g.includes('back'); if (sitWall) hip[1] += 4;
  const deep = wall ? k01(up[0], -4, 8) : bridge ? k01(sh0[1], 9, 29) : pike ? k01(up[1], 35, 24) : 0, stand: V = [WALL - 31, 5, 0];
  if (wall) { const a = 0.14 + 0.24 * deep; u = [Math.sin(a), Math.cos(a), 0]; hip.splice(0, 3, ...add(stand, u, 16)); }
  if (bridge) { hip[1] = 10 + 15 * deep; u = [-1, -0.72 * deep, 0]; }
  if (pike) { hip[0] = 2; hip[1] = 31 - 2 * deep; u = [-0.78, -0.62 - 0.22 * deep, 0]; }
  const low = Math.max(0, 1 - Math.min(sh0[1], up[1]) / 20); u = norm(u); if (low && Math.abs(u[1]) < 0.3) u = norm([u[0], u[1] + 0.12 * low, u[2]]); const neck = add(hip, u, BODY);
  let f: V = [0, 0, 1];
  if (!front) { const p: V = [-u[1], u[0], 0]; f = faceOf(id, pose) > 0 ? p : [-p[0], -p[1], 0]; }
  f = norm(flat(f, u)); const side: V = front ? norm(cross(u, f)) : [0, 0, 1]; // к правой (ближней) стороне
  const br = 1 + (x.breath ?? 0) * 0.03; put(m, 0, cross(u, f).map((v) => v * br) as V, u, f.map((v) => v * br) as V, hip);
  // Голова чуть повёрнута к зрителю, чтобы было видно лицо.
  let hd = norm(mix(u, norm(sub(P(0), up)), 0.7)); const flatBack = f[1] > 0.6, down = !front && f[1] < -0.5;
  if (down) hd = norm(add(hd, [0, 1, 0], 0.75)); let hz = norm(flat(down ? [Math.sign(u[0]) || -1, 0, 0] : f, hd));
  if (pike) { hd = norm([-1, -0.25, 0]); hz = norm(flat([0.3, -1, 0], hd)); }
  if (wall) hd = norm([-0.05, 1, 0]);
  const a = front ? (x.turn ?? 0) : pike || wall ? 0.95 : 0.6; hz = norm(add(hz.map((v) => v * Math.cos(a)) as V, norm(front ? side : flat([0, 0, 1], hd)), Math.sin(a)));
  const head = add(add(neck, hd, 12.5), f, g.includes('back') || g.includes('behind') ? 3.5 : 0); if (head[1] < 15.5) head[1] = 15.5;
  put(m, 1, cross(hd, hz), hd, hz, head); if (x.hat !== false) put(m, 11, cross(hd, hz), hd, hz, head); if (x.blink) put(m, 16, cross(hd, hz), hd, hz, head);
  /** Лапа не проходит сквозь голову, живот и пол. */
  const out = (p: V, s: number, r: number): V => {
    let q = p; const h = sub(q, head), R = 15.5 + r; if (len(h) < R) q = add(head, norm(add(add(h, side, s * 9), f, 2)), R);
    const k = Math.max(0.1, Math.min(0.8, dot(sub(q, hip), u) / BODY)), o = add(hip, u, k * BODY), w = sub(q, o), T = 9.5 + r; if (len(w) < T) q = add(o, norm(add(add(w, side, s * 4), f, 3)), T);
    return q[1] < r ? [q[0], r, q[2]] : q;
  };
  const propped = g.includes('chair') || g.includes('back') || g.includes('behind'), sits = id !== 'dips', seat: V = [-24 * K - (sits ? 3 : 10.5), 0, 0];
  const feet: V[] = [hip], smooth = (t: number) => { const v = Math.max(0, Math.min(1, t)); return v * v * (3 - 2 * v); };
  for (const s of [-1, 1]) {
    const L = s < 0, e = L ? 3 : 5, k = L ? 7 : 9, sh = add(add(neck, u, -4.2), side, s * 8.5), wide = (p: V, n: number): V => add(p, side, s * n);
    // На полу лапа стоит на месте, в воздухе движется вместе с плечом.
    const to = (i: number, n: number): V => { const q = P(i), t = smooth((q[1] - 9) / 18), rel = add(sh, sub(q, up), K); return wide([rel[0] * t + q[0] * K * (1 - t), rel[1] * t + Math.max(5, q[1] * LOW) * (1 - t), rel[2]], n); };
    let aim = to(e + 1, front ? 0 : 1); if (wall) aim = [WALL - 5.4, 31, s * 11]; if (bridge) aim = [sh[0] + 9, 4.5, s * 15]; if (pike) aim = [hip[0] - 21, 5, s * 15]; if (id === 'dips') aim = [seat[0] + 7, 16.6, s * 9.5];
    const fixed = wall || pike || id === 'dips', hand = fixed ? aim : out(aim, s, 5), arm = wall ? 11.5 : pike ? 9.5 : 8, bent = joint(sh, hand, arm, arm, wall ? add(sh, [0, -12, s * 8]) : pike ? add(sh, [9, 0, s * 12]) : to(e, 2), add(f.map((v) => -v) as V, side, s * 0.8)), elbow = wall || pike ? bent : out(bent, s, 4.5);
    bone(m, L ? 2 : 4, sh, elbow, 8, f, u); bone(m, L ? 3 : 5, elbow, hand, 7.6, f, u);
    const hp = add(add(hip, side, s * 6.4), u, 0.5), leg = (i: number): V => { const q = P(i); return [hp[0] + (q[0] - sh0[0]) * K * 0.85 + (front ? s * 2.2 : 0), Math.max(5, hip[1] + (q[1] - sh0[1]) * (sh0[1] < 20 ? K : LOW)), hp[2]]; };
    let foot = leg(k + 1), knee: V; if (wall) foot = [stand[0], 5, hp[2]]; if (pike) foot = [hip[0] + 15, 5, hp[2] + s * 1.5]; if (sitWall) foot = [hp[0] + 12, 5, hp[2]];
    const up1 = id === 'onebridge' && !L; if (bridge && !up1) { foot = [hip[0] + 17 + deep, 5, hp[2]]; knee = [foot[0] - 2 + deep, 18 + 4 * deep, hp[2]]; } else if (sitWall) knee = [hp[0] + 11.5, hp[1] + 0.5, hp[2]]; else if (up1) { knee = add(hp, norm([1, 0.45 + 0.1 * deep, 0]), 11); foot = add(knee, norm([1, 0.7, 0]), 11); } else knee = joint(hp, foot, pike ? 14 : 9, pike ? 14 : 8.6, leg(k), add(f, side, s * 0.25));
    bone(m, L ? 6 : 8, hp, knee, 9, f, u); bone(m, L ? 7 : 9, knee, foot, 8.4, f, flatBack ? f : u); feet.push(foot, hand);
    if (g.includes('w')) { const ax = grip(id, sub(hand, elbow), side), y = norm(flat(Math.abs(ax[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0], ax)); put(m, L ? 14 : 15, ax, y, cross(ax, y), front && id !== 'lateral' && id !== 'hammer' ? add(hand, side, s * 2.6) : hand); }
  }
  // Хвост: стоя назад и вверх, лёжа на спине вдоль пола.
  const byWall = g.includes('back') || g.includes('behind'), w = Math.sin(x.wag ?? 0) * (propped ? 0.1 : 0.35) + (byWall ? -1.95 : propped ? -1.4 : 0), ty: V = flatBack ? [0, 0, -1] : u, tz: V = flatBack ? [Math.sign(u[0]) || -1, 0, 0] : f, sx = cross(ty, tz), tz2 = norm(add(tz.map((v) => v * Math.cos(w)) as V, sx, Math.sin(w)));
  put(m, 10, cross(ty, tz2), ty, tz2, flatBack ? [hip[0], 5, hip[2]] : byWall ? add(hip, f, -1.5) : add(hip, f, -6.5));
  const B = (n: number, o: V, k: V) => put(m, n, [k[0], 0, 0], [0, k[1], 0], [0, 0, k[2]], o);
  if (g.includes('chair')) B(12, seat, [1.05, 0.47, 1.05]); if (wall) B(13, [WALL + 1.6, 0, 0], [0.8, 0.8, 0.95]); if (g.includes('back')) B(13, [BACK - 1.6, 0, 0], [0.8, 0.8, 0.95]);
  if (g.includes('behind')) put(m, 13, [0, 0, 0.8], [0, 0.8, 0], [-1.2, 0, 0], [hip[0], 0, REAR - 1.6]);
  // Ставим на середину: лёжа он длинный и иначе уходит за край.
  const mid = middle(id, pose); for (let i = 0; i < N; i++) m[i * 16 + 12] -= mid; for (const q of feet) q[0] -= mid;
  return { m, feet };
}
/** Позы, которых нет среди упражнений: привет, сидит, танцует. */
export const SCENES: Record<string, { pace: number; a: number[]; b: number[] }> = Object.fromEntries(`
hi|1.1|50,16,50,27,50,54,38,38,34,48,64,24,70,8,47,73,46,92,53,73,54,92|52,16,51,27,50,54,38,38,35,49,66,26,80,12,47,73,46,92,53,73,54,92
sit|4|50,48,50,59,50,86,41,70,42,82,59,70,58,82,40,84,36,91,60,84,64,91|50,47,50,58,50,86,41,70,42,82,59,70,58,82,40,84,36,91,60,84,64,91
dance|0.9|44,18,46,29,49,55,34,24,28,10,58,36,66,46,42,73,38,92,58,73,62,90|56,18,54,29,51,55,42,36,34,46,66,24,72,10,42,73,38,90,58,73,62,92`.trim().split('\n').map((l) => { const [id, p, a, b] = l.split('|'); return [id, { pace: +p, a: a.split(',').map(Number), b: b.split(',').map(Number) }]; }));
/** С какой стороны смотреть, чтобы видеть мордочку: 1 справа, −1 слева. */
export const sideOf = (id: string) => { if (isFront(id)) return 1; const q = (MOVES.find((m) => m.id === id) ?? SCENES[id]).a, s = faceOf(id, q), u = norm([q[2] - q[4], q[5] - q[3], 0]), x = -u[1] * s; return Math.abs(x) > 0.5 ? Math.sign(x) : q[0] < 50 ? -1 : 1; };

/** Человечек: те же позы, но суставы в объёме, чтобы его тоже можно было повернуть. */
export function joints(id: string, pose: number[], gear = '') {
  const P = (i: number): V => [pose[i * 2] - 50, 96 - pose[i * 2 + 1], 0], front = isFront(id), neck = P(1), hip = P(2), u = norm(sub(neck, hip)), side: V = front ? norm(cross(u, [0, 0, 1])) : [0, 0, 1];
  const at = (i: number, n: number) => add(P(i), side, n), lines: V[][] = [], near: boolean[] = [];
  for (const s of [-1, 1]) { const e = s < 0 ? 3 : 5, k = s < 0 ? 7 : 9, w = front ? 2 : 8; lines.push([neck, add(add(neck, u, -2), side, s * (front ? 5 : 7)), at(e, s * w), at(e + 1, s * w)], [hip, add(hip, side, s * (front ? 2 : 4)), at(k, s * (front ? 1 : 5)), at(k + 1, s * (front ? 1 : 5))]); near.push(s > 0, s > 0); }
  const g = gear.split(' '), prop: V[][] = [], box = (x0: number, x1: number, y: number, z: number): V[] => [[x0, y, -z], [x1, y, -z], [x1, y, z], [x0, y, z], [x0, y, -z]];
  if (g.includes('chair')) { prop.push(box(-33, -16, 24, 11)); for (const x of [-33, -16]) for (const z of [-11, 11]) prop.push([[x, 0, z], [x, 24, z]]); prop.push([[-33, 24, -11], [-33, 52, -11], [-33, 52, 11], [-33, 24, 11]]); }
  const wall = g.includes('wall') ? 27.5 : g.includes('back') ? -18 : 0; if (wall) prop.push([[wall, 0, -22], [wall, 92, -22], [wall, 92, 22], [wall, 0, 22], [wall, 0, -22]]); if (g.includes('behind')) prop.push([[-30, 0, -7], [-30, 97, -7], [30, 97, -7], [30, 0, -7], [-30, 0, -7]]);
  /** Гантель: ручка и по два блина с каждой стороны. */
  const load: V[][] = []; if (g.includes('w')) for (const i of [0, 2]) { const h = lines[i][3], ax = grip(id, sub(h, lines[i][2]), side), y = norm(flat(Math.abs(ax[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0], ax)), z = cross(ax, y); load.push([add(h, ax, -8.5), add(h, ax, 8.5)]); for (const t of [-7, -6, -5, 5, 6, 7]) load.push(Array.from({ length: 13 }, (_, j) => add(add(add(h, ax, t), y, Math.cos(j * Math.PI / 6) * 4.6), z, Math.sin(j * Math.PI / 6) * 4.6))); }
  return { head: P(0), body: [neck, hip] as V[], lines, near, prop, load };
}

/** Кадры одного повтора для нативного экрана: кости и пятна тени подряд, в base64. */
export function frames(id: string, fps: number, hat: boolean): string {
  const s = SCENES[id], n = Math.round(Math.ceil(3.4 / s.pace) * s.pace * fps), all = new Float32Array(n * (N * 16 + 15));
  for (let i = 0; i < n; i++) { const t = (1 - Math.cos((i / fps / s.pace) * 2 * Math.PI)) / 2, { m, feet } = solve(id, s.a.map((v, k) => v + (s.b[k] - v) * t), { hat, wag: (i / n) * 2 * Math.PI * 2, breath: Math.sin((i / n) * 2 * Math.PI), blink: i > n - 5 }); all.set(m, i * (N * 16 + 15)); all.set(feet.flat(), i * (N * 16 + 15) + N * 16); }
  const b = new Uint8Array(all.buffer); let out = ''; for (let i = 0; i < b.length; i += 32766) out += btoa(String.fromCharCode(...b.subarray(i, i + 32766))); return out;
}
