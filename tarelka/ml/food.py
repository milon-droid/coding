"""python food.py <папка с val-*.parquet из detection-datasets/coco> <папка с фото еды> [ещё папки…] — ../public/model/food.bin.
Еда на снимке или нет: рука, ткань, розетка и утюг не должны получать калории. 768 весов и сдвиг поверх отпечатка снимка.
Вторая половина COCO и каждая пятая фотография еды идут только на проверку; выпускаемые веса учатся на всём."""
import glob, io, os, random, sys
from multiprocessing import Pool
import numpy as np, pyarrow.parquet as pq
from PIL import ImageEnhance, ImageFilter, ImageOps
from scipy.optimize import minimize
from common import HERE, P, square
FOOD = set(range(46, 56)); NEAR = FOOD | {39, 40, 41, 42, 43, 44, 45, 60}  # рядом с посудой и столом еда бывает неразмеченной
CUT, EACH, JOBS = -0.5, 900, 4
it = None


def start():
    global it
    try: from ai_edge_litert.interpreter import Interpreter
    except ImportError: import tensorflow as tf; Interpreter = tf.lite.Interpreter
    it = Interpreter(HERE + "/../public/model/eye.bin", num_threads=1); it.allocate_tensors()


def look(im):
    it.set_tensor(it.get_input_details()[0]["index"], np.asarray(square(im.convert("RGB"), 224), np.float32)[None]); it.invoke()
    v = it.get_tensor(it.get_output_details()[0]["index"])[0]; return v / np.linalg.norm(v)


def skin(im, box, R):
    """Рука, лицо или плечо крупным планом: из случайных кусков берём тот, где больше всего кожи."""
    x0, y0, x1, y1 = box; best, at = 0, None
    for _ in range(24):
        s = R.uniform(0.15, 0.6) * min(x1 - x0, y1 - y0)
        if s < 40: continue
        x, y = R.uniform(x0, x1 - s), R.uniform(y0, y1 - s); t = im.crop((int(x), int(y), int(x + s), int(y + s))); a = np.asarray(t.resize((24, 24)).convert("YCbCr"), np.float32)
        k = ((a[..., 0] > 50) & (a[..., 1] > 77) & (a[..., 1] < 127) & (a[..., 2] > 135) & (a[..., 2] < 175)).mean()
        if k > best: best, at = k, t
    return at if best > 0.6 else None


def coco(a):
    f, job = a; out = []; n = 0
    for b in pq.ParquetFile(f).iter_batches(batch_size=16):
        for r in b.to_pylist():
            n += 1
            if n % JOBS != job: continue
            R = random.Random(n); c, B = r["objects"]["category"], r["objects"]["bbox"]; im = P.open(io.BytesIO(r["image"]["bytes"])).convert("RGB"); W, H = im.size
            big = [z for z, (x0, y0, x1, y1) in enumerate(B) if (x1 - x0) * (y1 - y0) > 0.05 * W * H]
            if set(c) & NEAR:
                j = [z for z in big if c[z] in FOOD]
                if j: x0, y0, x1, y1 = B[R.choice(j)]; s = max(x1 - x0, y1 - y0) * R.uniform(1, 1.5) / 2; x, y = (x0 + x1) / 2, (y0 + y1) / 2; out.append(("еда в кадре", 1, look(im.crop((max(0, int(x - s)), max(0, int(y - s)), min(W, int(x + s)), min(H, int(y + s)))))))
                continue
            if R.random() < 0.5: out.append(("кадр", 0, look(im)))
            if big: z = R.choice(big); x0, y0, x1, y1 = B[z]; s = R.uniform(0.3, 0.9) * min(x1 - x0, y1 - y0); x, y = R.uniform(x0, x1 - s), R.uniform(y0, y1 - s); out.append(("предмет" if c[z] else "человек", 0, look(im.crop((int(x), int(y), int(x + s), int(y + s))))))
            for z in [z for z in big if c[z] == 0][:3]:
                t = skin(im, B[z], R)
                if t: out.append(("кожа", 0, look(t)))
            s = R.uniform(0.08, 0.3) * min(W, H); x, y = R.uniform(0, W - s), R.uniform(0, H - s); t = im.crop((int(x), int(y), int(x + s), int(y + s))); u = R.random()  # ткань, стена, пол
            if u < 0.25: t = t.resize((224, 224)).filter(ImageFilter.GaussianBlur(R.uniform(3, 14)))
            elif u < 0.5: t = ImageEnhance.Brightness(t).enhance(R.choice([0.25, 0.5, 1.5, 2]))
            out.append(("поверхность", 0, look(t)))
    return out


def food(p):
    try: return look(ImageOps.exif_transpose(P.open(p)))
    except Exception: return None


def fit(x, y, l=1e-5):
    s = np.where(y, 1.0, -1.0); w = np.where(y, 0.5 / y.sum(), 0.5 / (1 - y).sum())
    def f(p):
        m = s * (x @ p[:-1] + p[-1]); g = -w * s / (1 + np.exp(m)); return (w * np.logaddexp(0, -m)).sum() + l * p[:-1] @ p[:-1], np.r_[x.T @ g + 2 * l * p[:-1], g.sum()]
    return minimize(f, np.zeros(x.shape[1] + 1), jac=True, method="L-BFGS-B", options={"maxiter": 500}).x


if __name__ == "__main__":
    files = sorted(glob.glob(sys.argv[1] + "/val-*.parquet")); X, Y, T, V = [], [], [], []
    with Pool(JOBS, start) as pool:
        work = [(f, j) for f in files for j in range(JOBS)]
        for (f, _), res in zip(work, pool.map(coco, work, 1)):
            for t, y, v in res: X.append(v); Y.append(y); T.append(t); V.append(f != files[0])
        for d in sys.argv[2:]:
            l = sorted(p for p in glob.glob(d + "/**/*", recursive=True) if p.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))); random.Random(3).shuffle(l)
            for i, v in enumerate(pool.map(food, l[:EACH], 8)):
                if v is not None: X.append(v); Y.append(1); T.append(os.path.basename(d.rstrip("/"))); V.append(i % 5 == 0)
    X, Y, T, V = np.array(X), np.array(Y), np.array(T), np.array(V); p = fit(X[~V], Y[~V]); q = X @ p[:-1] + p[-1] > CUT
    for t in dict.fromkeys(T): print(f"{t}: снимков {(V & (T == t)).sum()}, названо едой {q[V & (T == t)].mean():.1%}")
    fit(X, Y).astype("<f4").tofile(HERE + "/../public/model/food.bin")
