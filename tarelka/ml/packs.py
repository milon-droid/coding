"""Отпечатки упаковок: python packs.py <папка с e*.npz (v, c)> <вектора блюд: cafd_tr.npz cafsd_tr.npz f101_train.npz> <siglip npz> <gemma_tokenizer.model> <goods.tsv> <куда>.
Пишет packs.bin (int8, построчно), packs.json: номера товаров, проекция и признак «это упаковка»."""
import base64, glob, json, sys

import numpy as np

DIM = 256


def front(v, t):
    """Лицевая сторона упаковки, а не таблица состава."""
    return (v @ t[:4].T).max(1) - (v @ t[4:].T).max(1)


def logit(X, y, l2=1e-3, steps=400):
    w, b = np.zeros(X.shape[1]), 0.0; m = X.mean(0); Z = (X - m) * 20
    for _ in range(steps):
        p = 1 / (1 + np.exp(-(Z @ w + b))); s = np.where(y, 1 / y.sum(), 1 / (~y).sum()) / 2; g = (p - y) * s
        w -= 4 * (Z.T @ g + l2 * w); b -= 4 * g.sum()
    return w * 20, b - 20 * m @ w


if __name__ == "__main__":
    from siglip import Text
    packs, *food, npz, spm, goods, out = sys.argv[1:]
    P = ["front of a food product package with brand name", "a snack package held in hand", "a bottle or can of drink on a shelf", "unwrapped food",
         "nutrition facts table on a label", "list of ingredients, small text on the back of a package", "barcode close-up", "table of nutritional values per 100 g, small print"]
    t = np.asarray(Text(npz, spm)(P)); t /= np.linalg.norm(t, axis=1, keepdims=True)
    E = [np.load(f) for f in sorted(glob.glob(packs + "/e*.npz"))]; X = np.concatenate([e["v"] for e in E]); C = np.concatenate([e["c"] for e in E])
    row = {l.split("\t")[0]: i for i, l in enumerate(open(goods, encoding="utf8"))}
    ok = (front(X, t) > 0) & np.isin(C, list(row)); X, C = X[ok], C[ok]
    F = np.concatenate([np.load(f)["v"] for f in food]); y = np.r_[np.ones(len(X), bool), np.zeros(len(F), bool)]
    r = np.random.default_rng(0).permutation(len(y)); A, y = np.concatenate([X, F])[r], y[r]; k = len(y) * 9 // 10
    w, b = logit(A[:k].astype(np.float64), y[:k]); q = A[k:] @ w + b
    print("упаковка/блюдо на проверке: упаковки", ((q > 0) & y[k:]).sum() / y[k:].sum(), "блюда", ((q <= 0) & ~y[k:]).sum() / (~y[k:]).sum())
    m = X.mean(0); _, V = np.linalg.eigh(np.cov((X - m).T)); V = V[:, ::-1][:, :DIM].astype(np.float32)
    Z = (X - m) @ V; Z /= np.linalg.norm(Z, axis=1, keepdims=True); q8 = np.clip(np.round(Z * 256), -127, 127).astype(np.int8); q8.tofile(out + "/packs.bin")
    f32 = lambda a: base64.b64encode(np.asarray(a, "<f4").tobytes()).decode()
    json.dump(dict(rows=[row[c] for c in C], dim=DIM, mean=f32(m), proj=f32(V.T), pack=f32(w), bias=float(b)), open(out + "/packs.json", "w"))
    print("отпечатков", len(C), "из", len(ok))
