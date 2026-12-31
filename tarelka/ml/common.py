import os, sys, re, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image as P, ImageOps
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)


def dishes():
    raw = open(HERE + "/../src/data/dishes.ts", encoding="utf8").read().split("DISHES_RAW = `")[1].split("`")[0].strip().split("\n")
    return [(r[0], r[1].split("; "), len(r) > 3 and r[3] == "x") for r in (l.split("|") for l in raw)]


def square(im, s):
    """Как в приложении: средний квадрат фото."""
    m = min(im.size); l, t = (im.width - m) // 2, (im.height - m) // 2
    return im.crop((l, t, l + m, t + m)).resize((s, s), P.BICUBIC)


def embed(tower, items, s, bs=32, tta=False):
    """items: пути или (путь, рамка). Возвращает матрицу векторов."""
    import tensorflow as tf
    f = tf.function(lambda x: tower(x), input_signature=[tf.TensorSpec([bs, s, s, 3])])
    def load(it):
        p, box = it if isinstance(it, tuple) else (it, None)
        try:
            im = ImageOps.exif_transpose(P.open(p)).convert("RGB")
            return np.asarray(square(im.crop(box) if box else im, s), np.float32)
        except Exception as e: print("плохое фото", p, e); return np.zeros((s, s, 3), np.float32)
    out = []
    with ThreadPoolExecutor(8) as ex:
        for i in range(0, len(items), bs):
            x = np.stack(list(ex.map(load, items[i:i + bs]))); n = len(x)
            out.append(f(np.concatenate([x, np.zeros((bs - n, s, s, 3), np.float32)])).numpy()[:n])
    return np.concatenate(out)


def prototypes(text, D):
    """Описание каждого блюда на русском и английском -> вектор."""
    qs, own = [], []
    for i, (ru, en, _) in enumerate(D):
        v = [f"фото блюда: {ru}", f"{ru} на тарелке"] + [t for e in en for t in (f"a photo of {e}", f"{e}, food photo on a phone")]
        qs += v; own += [i] * len(v)
    e = np.concatenate([text(qs[i:i + 64]) for i in range(0, len(qs), 64)]); own = np.array(own)
    w = np.stack([e[own == i].mean(0) for i in range(len(D))])
    return w / np.linalg.norm(w, axis=1, keepdims=True)


_it = None
def _init(path):
    global _it
    import tensorflow as tf
    _it = tf.lite.Interpreter(path, num_threads=1); _it.allocate_tensors()


def _one(a):
    (p, box), s = a
    try:
        im = ImageOps.exif_transpose(P.open(p)).convert("RGB")
        if box: im = im.crop(box)
        _it.set_tensor(_it.get_input_details()[0]["index"], np.asarray(square(im, s), np.float32)[None]); _it.invoke()
        return _it.get_tensor(_it.get_output_details()[0]["index"])[0]
    except Exception as e:
        print("плохое фото", p, e); return np.zeros(768, np.float32)


def embed_lite(model, items, s, procs=4):
    """То же через готовый .tflite: ровно те вектора, что получит приложение."""
    import multiprocessing as mp
    with mp.get_context("spawn").Pool(procs, _init, (model,)) as pool:
        return np.stack(pool.map(_one, [((i if isinstance(i, tuple) else (i, None)), s) for i in items], chunksize=32))
