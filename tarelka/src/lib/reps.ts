// Счёт повторов по скелету с камеры: следим за одним углом и считаем, когда он ушёл и вернулся.
export type Point = { x: number; y: number; z: number; visibility?: number };
type Joint = 'elbow' | 'knee' | 'hip' | 'arm';
const J: Record<Joint, [number[], number[]]> = { elbow: [[11, 13, 15], [12, 14, 16]], knee: [[23, 25, 27], [24, 26, 28]], hip: [[11, 23, 25], [12, 24, 26]], arm: [[13, 11, 23], [14, 12, 24]] };
/** how: both — обе стороны вместе, deep — та, что согнулась сильнее, each — каждая нога отдельно. up: повтор начинается с разгибания. low — глубже этого угла уже хорошо. */
interface Rule { j: Joint; how: 'both' | 'deep' | 'each'; min: number; up?: boolean; low?: number; back?: boolean }
const R = (ids: string, r: Rule) => ids.split(' ').map((id) => [id, r] as const);
export const RULES: Record<string, Rule> = Object.fromEntries([
  ...R('squat sumo chairup', { j: 'knee', how: 'both', min: 28, low: 110 }), ...R('lunge split', { j: 'knee', how: 'deep', min: 32, low: 115 }), ...R('sidelunge', { j: 'knee', how: 'deep', min: 30 }),
  ...R('push narrow wide wallpush', { j: 'elbow', how: 'both', min: 20, back: true }), ...R('dips curl hammer curlsit row kick french press floor', { j: 'elbow', how: 'both', min: 28 }),
  ...R('bridge onebridge', { j: 'hip', how: 'both', min: 18, up: true }), ...R('crunch reverse', { j: 'hip', how: 'both', min: 12 }), ...R('raise rdl bow', { j: 'hip', how: 'both', min: 20 }), ...R('kickback back', { j: 'hip', how: 'deep', min: 18, up: true }),
  ...R('jacks lateral', { j: 'arm', how: 'both', min: 40, up: true }), ...R('climb knees march elbow', { j: 'hip', how: 'each', min: 24 }), ...R('bike', { j: 'knee', how: 'each', min: 30 }),
]);
export const counts = (id: string) => id in RULES;

const angle = (p: Point[], [a, b, c]: number[]) => { const u = [p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z], v = [p[c].x - p[b].x, p[c].y - p[b].y, p[c].z - p[b].z]; return (Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v) + 1e-9)))) * 180) / Math.PI; };
/** Один сигнал: сглаживаем и ждём размаха туда и обратно. Порог подстраивается под человека. */
class Wave {
  n = 0; private v = NaN; private t = 0; private top = -Infinity; private low = Infinity; private bent = false; private size = 0; private last = -9; depth = 180;
  constructor(private min: number, private up: boolean) {}
  push(raw: number, t: number): boolean {
    const x = this.up ? 180 - raw : raw, dt = t - this.t; this.t = t; if (Number.isNaN(this.v) || dt > 1.5) { this.v = x; this.top = this.low = x; this.bent = false; return false; }
    this.v += (x - this.v) * (1 - Math.exp(-dt / 0.09)); const v = this.v, need = Math.max(this.min, this.size * 0.5);
    if (!this.bent) { this.top = Math.max(this.top, v); if (v < this.top - need) { this.bent = true; this.low = v; } return false; }
    this.low = Math.min(this.low, v); if (v < this.low + need) return false;
    const s = this.top - this.low; this.size = this.size ? this.size * 0.7 + s * 0.3 : s; this.bent = false; this.top = v; this.depth = this.low; if (t - this.last < 0.28) return false; this.last = t; this.n++; return true;
  }
}
export type Seen = { n: number; fresh: boolean; say?: 'low' | 'back' | 'away' };
export class Counter {
  private w: Wave[]; private r: Rule; private shallow = 0; private bad = 0; private gone = 0; private t = 0;
  constructor(id: string) { this.r = RULES[id]; this.w = (this.r.how === 'each' ? [0, 1] : [0]).map(() => new Wave(this.r.min, !!this.r.up)); }
  get n() { return this.w.reduce((s, x) => s + x.n, 0); }
  /** world — точки в метрах (угол не зависит от ракурса), t — секунды. */
  push(world: Point[] | undefined, seen: Point[] | undefined, t: number): Seen {
    const dt = Math.min(0.5, t - this.t); this.t = t; if (!world || !seen) { this.gone += dt; return { n: this.n, fresh: false, say: this.gone > 2 ? 'away' : undefined }; }
    const tr = J[this.r.j], a = tr.map((i) => angle(world, i)), q = tr.map((i) => Math.min(...i.map((k) => seen[k].visibility ?? 1)));
    if (Math.max(...q) < 0.5) { this.gone += dt; return { n: this.n, fresh: false, say: this.gone > 2 ? 'away' : undefined }; } this.gone = 0;
    let fresh = false;
    if (this.r.how === 'each') a.forEach((x, i) => { if (q[i] > 0.35) fresh = this.w[i].push(x, t) || fresh; });
    else { const w = q.map((x) => Math.max(0, x - 0.3) ** 2 + 1e-6), v = this.r.how === 'both' ? (a[0] * w[0] + a[1] * w[1]) / (w[0] + w[1]) : Math.min(q[0], q[1]) < 0.4 ? a[q[0] > q[1] ? 0 : 1] : this.r.up ? Math.max(...a) : Math.min(...a); fresh = this.w[0].push(v, t); }
    let say: Seen['say'];
    if (fresh && this.r.low) { this.shallow = this.w[0].depth > this.r.low ? this.shallow + 1 : 0; if (this.shallow === 2) { say = 'low'; this.shallow = -99; } }
    if (this.r.back) { const s = q[0] > q[1] ? 0 : 1, b = angle(world, [11 + s, 23 + s, 25 + s]); this.bad = b < 125 ? this.bad + dt : Math.max(0, this.bad - dt); if (this.bad > 2) { say = 'back'; this.bad = -999; } }
    return { n: this.n, fresh, say };
  }
}
