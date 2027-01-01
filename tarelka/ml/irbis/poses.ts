// Картинки упражнений для списков: node ml/irbis/poses.cjs — рисует Барсика тем же кодом, что и приложение.
import { MOVES } from '../../src/data/moves';
import { sideOf } from '../../src/lib/rig';
import { cub, Toy } from '../../src/lib/toy';
(window as any).poses = async () => {
  const c = document.createElement('canvas'), s = document.createElement('canvas'); c.width = c.height = 480; s.width = s.height = 200; const t = new Toy(c, await cub()), g = s.getContext('2d')!, out: Record<string, string> = {}; t.shells = 20; g.imageSmoothingQuality = 'high';
  for (const m of MOVES) for (const hat of [false, true]) { t.draw(m.id, m.a.map((x, i) => x + (m.b[i] - x) * 0.85), { yaw: 0.35 * sideOf(m.id), pitch: 0.16, zoom: 0.92, y: 36 }, { hat, gear: m.gear }); g.clearRect(0, 0, 200, 200); g.drawImage(c, 0, 0, 200, 200); out[m.id + (hat ? '-h' : '')] = s.toDataURL('image/webp', 0.82).split(',')[1]; }
  return out;
};
