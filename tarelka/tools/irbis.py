"""Готовые рендеры → public/irbis: python tools/irbis.py <папка с png>. Сами модели — ml/irbis (Blender)."""
import os, sys
import numpy as np
from PIL import Image
src, out = sys.argv[1], 'public/irbis'; os.makedirs(out, exist_ok=True)
for f in sorted(os.listdir(src)):
    a = Image.open(f'{src}/{f}').convert('RGBA'); n = f[:-4]
    if n == 'hat': a = a.crop(a.getbbox()); a = a.resize((486, round(486 * a.height / a.width)), Image.LANCZOS); print('шапка', a.size)
    elif n.startswith(('winter', 'summer')): a = a.convert('RGB')
    else:
        x = np.asarray(a).astype('f4'); h, w = x.shape[:2]; u = np.linspace(0, 1, w); v = np.linspace(0, 1, h); edge = np.minimum(1, np.minimum(u, 1 - u) / .12)[None] * np.minimum(1, (1 - v) / .07)[:, None]
        shade = np.clip((70 - x[..., :3].max(-1)) / 40, 0, 1) * (x[..., 3] < 235) * (np.linspace(0, 1, h)[:, None] > .72)  # тень, а не сам зверь
        x[..., 3] *= 1 - shade * (1 - edge * .75); x[..., 3] = np.clip((x[..., 3] - 18) * 255 / 237, 0, 255)  # едва заметный прямоугольник вокруг
        a = Image.fromarray(x.clip(0, 255).astype('u1')).resize((640, 640), Image.LANCZOS)
    a.save(f'{out}/{n}.webp', quality=84, method=6)
