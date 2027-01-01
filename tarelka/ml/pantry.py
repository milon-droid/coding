"""Описания продуктов для «Что приготовить» -> public/model/pantry.bin: python pantry.py <siglip2_b16_224.npz> <gemma_tokenizer.model>."""
import re, sys
from common import *
from siglip import Text

src = open(HERE + "/../src/data/pantry.ts", encoding="utf8").read()
rows = [l.split("|") for l in src.split("PANTRY_RAW = `")[1].split("`")[0].strip().split("\n")]
none = re.findall(r"'([^']+)'", src.split("PANTRY_NONE = [")[1].split("]")[0])
text = Text(sys.argv[1], sys.argv[2]); W = []
for ru, en, _ in rows:
    q = [f"фото: {ru.lower()}"] + [t for e in en.split("; ") for t in (f"a photo of {e}", f"{e} on a kitchen table")]
    e = np.asarray(text(q)); e = e / np.linalg.norm(e, axis=1, keepdims=True); W.append(e.mean(0))
e = np.asarray(text([f"a photo of {n}" for n in none])); W += list(e)
W = np.stack(W); W /= np.linalg.norm(W, axis=1, keepdims=True)
W.astype("<f4").tofile(HERE + "/../public/model/pantry.bin"); print(W.shape)
