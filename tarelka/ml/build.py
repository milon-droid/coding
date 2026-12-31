"""Собирает public/model: python build.py <siglip2_b16_224.npz> <gemma_tokenizer.model> <папка с cafd_tr.npz, cafsd_tr.npz, f101_train.npz>.
Без третьего аргумента обученная часть берётся из прошлой сборки: так можно добавлять в список блюда без фото."""
import hashlib, json, sys
from common import *
import head as H
from maps import CAFD, CAFSD, FOOD101
from siglip import Text

npz, spm = sys.argv[1:3]; out = HERE + "/../public/model/"
D = dishes(); N = [d[0] for d in D]; g = H.families(N)
W0 = prototypes(Text(npz, spm), D).astype(np.float32); names = [N[list(g).index(i)] for i in range(g.max() + 1)]
if len(sys.argv) > 3:
    d = sys.argv[3] + "/"
    V, M, K = H.load(N, [(d + "cafd_tr.npz", CAFD, "a"), (d + "cafsd_tr.npz", CAFSD, "s"), (d + "f101_train.npz", FOOD101, "f")])
    MF = H.fold(M, g); W, b = H.fit(H.means(W0, g), V, MF, K, l2=3.0); seen = MF.any(0)
else:
    m = json.load(open(out + "dishes.json")); old = np.fromfile(out + "dishes.bin", np.float32).reshape(-1, W0.shape[1])[len(m["family"]):]
    W, b, seen = H.means(W0, g), np.zeros(len(names), np.float32), np.zeros(len(names), bool)
    for i, n in enumerate(names):
        if n in m["trained"]: j = m["trained"].index(n); W[i], b[i], seen[i] = old[j], m["bias"][j], True
np.concatenate([W0, W[seen]]).astype("<f4").tofile(out + "dishes.bin")
json.dump(dict(names=N, family=g.tolist(), trained=[n for n, s in zip(names, seen) if s], trainedFamily=np.where(seen)[0].tolist(),
               bias=[round(float(x), 5) for x in b[seen]], dim=W0.shape[1], textScale=80, scale=H.SCALE, rare=H.RARE, lift=0.5),
          open(out + "dishes.json", "w"), ensure_ascii=False)
print(len(N), "блюд, с фото обучено семейств:", int(seen.sum()))
