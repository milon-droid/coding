"""Дообучение: описания блюд подтягиваются к настоящим фото. Блюда без фото остаются на текстовых описаниях."""
import numpy as np
import tensorflow as tf
from maps import FAMILIES

SCALE, RARE = 60.0, 2.5  # RARE: насколько (в логарифме шансов) опускать блюда, которые у нас едят редко


def load(names, files, skip=()):
    idx = {n: i for i, n in enumerate(names)}; V, M, K = [], [], []
    for f, m, tag in files:
        z = np.load(f)
        for v, k in zip(z["v"], z["y"]):
            if k not in m or m[k][0] in skip: continue
            a = np.zeros(len(names), bool); a[[idx[n] for n in m[k]]] = True
            V.append(v); M.append(a); K.append(f"{tag}:{k}")
    return np.array(V, np.float32), np.array(M), np.array(K)


def fit(W0, V, M, K, l2=6.0, epochs=40, lr=2e-3, seed=0):
    """Правильным считается любое блюдо из допустимых для класса: так «манты» и «манты с тыквой» различает описание."""
    rng = np.random.default_rng(seed); tf.random.set_seed(seed)
    _, ki = np.unique(K, return_inverse=True); cnt = np.bincount(ki)
    p = 1 / np.sqrt(cnt[ki]); p /= p.sum()
    seen = M.any(0)
    dW = tf.Variable(tf.zeros_like(W0)); b = tf.Variable(np.zeros(len(W0), np.float32)); msk = tf.constant(seen[:, None].astype(np.float32))
    n = len(V); steps = epochs * n // 512
    opt = tf.keras.optimizers.Adam(tf.keras.optimizers.schedules.CosineDecay(lr, steps))
    @tf.function
    def step(v, m):
        with tf.GradientTape() as g:
            z = SCALE * tf.matmul(v, W0 + dW * msk, transpose_b=True) + b * msk[:, 0] - 1e9 * (1 - msk[:, 0])
            lp = tf.nn.log_softmax(z)
            loss = -tf.reduce_mean(tf.reduce_logsumexp(tf.where(m, lp, -1e9), 1)) + l2 * tf.reduce_mean(tf.reduce_sum(dW ** 2, 1)) + 1e-2 * tf.reduce_mean(b ** 2)
        opt.apply_gradients(zip(g.gradient(loss, [dW, b]), [dW, b])); return loss
    for s in range(steps):
        i = rng.choice(n, 512, p=p); v = V[i] + rng.normal(0, .006, (512, V.shape[1])).astype(np.float32)
        step(v / np.linalg.norm(v, axis=1, keepdims=True), M[i])
    return W0 + dW.numpy() * seen[:, None], b.numpy() * seen


def families(names):
    """Номер семейства для каждого блюда; блюда без семейства сами по себе."""
    fam = {n: f[0] for f in FAMILIES for n in f}; order = []
    out = [fam.get(n, n) for n in names]
    for o in out:
        if o not in order: order.append(o)
    return np.array([order.index(o) for o in out])


def lse(z): m = z.max(1, keepdims=True); return m + np.log(np.exp(z - m).sum(1, keepdims=True))


def fold(M, g): return np.stack([M[:, g == i].any(1) for i in range(g.max() + 1)], 1)


def means(W, g):
    w = np.stack([W[g == i].mean(0) for i in range(g.max() + 1)]); return w / np.linalg.norm(w, axis=1, keepdims=True)


def mix(W0, g, W, b, seen, V, rare, t=SCALE, soft=0.0):
    """1) описания: вероятность каждого блюда; 2) среди семейств с фото долю делит обученная часть; 3) вид внутри семейства — снова описания."""
    a = t * V @ W0.T - RARE * rare
    fr = np.array([rare[g == i].min() for i in range(g.max() + 1)])
    c = SCALE * V @ W.T + b - RARE * fr
    A = np.concatenate([lse(a[:, g == i]) for i in range(g.max() + 1)], 1); s = seen.astype(bool); F = A.copy()
    F[:, s] = lse(A[:, s]) + c[:, s] - lse(c[:, s]) + soft
    return a - A[:, g] + F[:, g]


def topk(z, M, ks=(1, 3, 5)):
    r = np.argsort(-z, 1); hit = np.take_along_axis(M, r, 1)
    return [float(hit[:, :k].any(1).mean()) for k in ks]
