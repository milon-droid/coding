"""python parts.py <папка с train-*.parquet и validation-*.parquet из EduardoPacheco/FoodSeg103> — ../public/model/parts.bin.
Что в каждой из 196 клеток снимка: фон, мясо, гарнир, овощи, соус, яйцо или другое. По этому считаем, чего на тарелке больше."""
import glob, io, sys
import numpy as np, pyarrow.parquet as pq, tensorflow as tf
from common import HERE, P
Interpreter = tf.lite.Interpreter
G = [[0], [46, 47, 48, 49, 50, 51, 53, 54, 55, 56], [3, 18, 58, 62, 63, 64, 65, 66, 70], [28, 35, 59, 69, *range(71, 103)], [52, 57], [24]]
kind = np.full(104, 6); [kind.__setitem__(v, i) for i, l in enumerate(G) for v in l]
it = Interpreter(HERE + "/../public/model/eye.bin", num_threads=4); it.allocate_tensors(); I, O = it.get_input_details()[0]["index"], it.get_output_details()[1]["index"]
def read(files, every, limit):
    X, T, c = [], [], 0; rng = np.random.default_rng(0)
    for f in files:
        for b in pq.ParquetFile(f).iter_batches(batch_size=8):
            for r in b.to_pylist():
                c += 1
                if c % every or len(X) >= limit: continue
                im, lb = P.open(io.BytesIO(r["image"]["bytes"])).convert("RGB"), P.fromarray(np.asarray(P.open(io.BytesIO(r["label"]["bytes"]))))
                q = int(rng.uniform(1, 1.25) * max(im.size)); at = (int((q - im.width) * rng.random()), int((q - im.height) * rng.random())); cv, l = P.new("RGB", (q, q), (124,) * 3), P.new("L", (q, q)); cv.paste(im, at); l.paste(lb, at)
                a = np.minimum(np.asarray(l.resize((112, 112), P.NEAREST)), 103).reshape(14, 8, 14, 8).transpose(0, 2, 1, 3).reshape(196, 64)
                it.set_tensor(I, np.asarray(cv.resize((224, 224), P.BICUBIC), np.float32)[None]); it.invoke(); X.append(it.get_tensor(O)[0]); T.append(np.eye(7, dtype=np.float32)[kind[a]].mean(1))
    return np.array(X, np.float32), np.array(T)
d = sys.argv[1]; X, T = read(sorted(glob.glob(d + "/train-*.parquet")), 2, 1600); XV, TV = read(sorted(glob.glob(d + "/validation-*.parquet")), 4, 400)
m = tf.keras.Sequential([tf.keras.layers.Input((768,)), tf.keras.layers.Dropout(0.2), tf.keras.layers.Dense(7, kernel_regularizer=tf.keras.regularizers.l2(1e-4))])
m.compile(tf.keras.optimizers.Adam(1e-3), tf.keras.losses.CategoricalCrossentropy(from_logits=True)); m.fit(X.reshape(-1, 768), T.reshape(-1, 7), batch_size=1024, epochs=12, verbose=0)
p = tf.nn.softmax(m.predict(XV.reshape(-1, 768), verbose=0)).numpy().reshape(TV.shape); part = lambda q: q[..., 1].sum(1) / np.maximum(1, q[..., 1:3].sum((1, 2))); ok = (part(TV) > 0.05) & (part(TV) < 0.95)
print("мясо к гарниру, фото:", ok.sum(), "связь", np.corrcoef(part(p)[ok], part(TV)[ok])[0, 1].round(3))
W, B = m.layers[-1].get_weights(); np.concatenate([W.T.ravel(), B]).astype("<f4").tofile(HERE + "/../public/model/parts.bin")
