"""Вектора фото для обучения: python features.py <eye.tflite> <папка CAFD> <папка CAFSD с data.yaml> <папка food-101> <куда>"""
import glob, json, random, sys, time
import yaml
from common import *
from maps import CAFD, CAFSD


def save(name, items):
    t = time.time(); v = embed_lite(model, [p for p, _ in items], 224)
    np.savez(f"{out}/{name}.npz", v=v, y=[k for _, k in items]); print(name, len(items), round(time.time() - t), "с", flush=True)


def scenes(root, splits, cap):
    """На фото-сценах берём самую крупную рамку нужного класса с небольшим запасом."""
    names, by = yaml.safe_load(open(root + "/data.yaml"))["names"], {}
    for d in splits:
        for f in glob.glob(f"{root}/CAFSD/{d}/labels/*.txt"):
            ip = f.replace("/labels/", "/images/")[:-4] + ".jpg"
            for l in open(f):
                c, *b = l.split(); x, y, w, h = map(float, b); c = names[int(c)]
                if c in CAFSD and w * h > .05: by.setdefault(c, {}).setdefault(ip, []).append((x, y, w, h))
    for c, m in by.items():
        for ip in random.sample(sorted(m), min(cap, len(m))):
            W, H = P.open(ip).size; x, y, w, h = max(m[ip], key=lambda b: b[2] * b[3])
            s = min(max(w * W, h * H) * random.choice((.95, 1.05, 1.25)), W, H)
            l = min(max(x * W - s / 2, 0), W - s); t = min(max(y * H - s / 2, 0), H - s)
            yield (ip, (int(l), int(t), int(l + s), int(t + s))), c


if __name__ == "__main__":
    model, cafd, cafsd, f101, out = sys.argv[1:]; random.seed(0)
    save("cafd_tr", [(p, k) for k in CAFD for d in ("train", "val") for p in glob.glob(f"{cafd}/{d}/{k}/*")])
    save("cafd_te", [(p, k) for k in CAFD for p in glob.glob(f"{cafd}/test/{k}/*")])
    for q, n in (("train", 50), ("test", 15)):
        t = json.load(open(f"{f101}/{q}.json")); save("f101_" + q, [(f"{f101}/images/{p}.jpg", k) for k in t for p in random.sample(t[k], n)])
    save("cafsd_tr", list(scenes(cafsd, ("train", "valid"), 130))); save("cafsd_te", list(scenes(cafsd, ("test",), 25)))
