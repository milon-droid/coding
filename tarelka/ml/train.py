"""Обучение офлайн-классификатора блюд (101 класс) для приложения «Тарелка».

EfficientNetV2-B0 (веса ImageNet, Apache-2.0) как извлекатель признаков
+ линейная голова, обученная на Food-101. Запуск:
    python ml/train.py <папка food-101> <папка для результата>
Точность считается на официальной test-выборке, которую модель не видит.
"""
import json, os, sys, time
import numpy as np
import tensorflow as tf

root, out = sys.argv[1], sys.argv[2]
N_TRAIN, N_TEST, SIZE = int(os.getenv("N_TRAIN", 300)), int(os.getenv("N_TEST", 60)), 224
os.makedirs(out, exist_ok=True)
tf.keras.utils.set_random_seed(7)

split = {s: json.load(open(f"{root}/{s}.json")) for s in ("train", "test")}
classes = sorted(split["train"])


def listing(name, n):
    xs, ys = [], []
    for i, c in enumerate(classes):
        for p in split[name][c][:n]:
            xs.append(f"{root}/images/{p}.jpg"); ys.append(i)
    return xs, np.array(ys)


def load(path):
    img = tf.io.decode_jpeg(tf.io.read_file(path), channels=3, ratio=2)
    s = tf.shape(img); m = tf.minimum(s[0], s[1])
    img = tf.image.crop_to_bounding_box(img, (s[0] - m) // 2, (s[1] - m) // 2, m, m)
    return tf.cast(tf.image.resize(img, (SIZE, SIZE)), tf.float32)


# Вход: RGB float32 0..255 — нормализация внутри модели.
base = tf.keras.applications.EfficientNetV2B0(
    include_top=False, weights="imagenet", input_shape=(SIZE, SIZE, 3), pooling="avg")
base.trainable = False


def features(name, n, flip=False):
    cache = f"{out}/{name}-{n}-{int(flip)}.npy"
    xs, ys = listing(name, n)
    if not os.path.exists(cache):
        ds = tf.data.Dataset.from_tensor_slices(xs).map(load, tf.data.AUTOTUNE)
        if flip: ds = ds.map(tf.image.flip_left_right)
        t = time.time()
        np.save(cache, base.predict(ds.batch(64).prefetch(2), verbose=2))
        print(cache, round(time.time() - t), "s", flush=True)
    return np.load(cache), ys


xte, yte = features("test", N_TEST)
xtr, ytr = features("train", N_TRAIN)
head = tf.keras.Sequential([
    tf.keras.layers.Input((xtr.shape[1],)), tf.keras.layers.Dropout(0.4),
    tf.keras.layers.Dense(len(classes), kernel_regularizer=tf.keras.regularizers.l2(1e-5)),
    tf.keras.layers.Softmax()])
steps = len(xtr) // 256 * 40
head.compile(tf.keras.optimizers.Adam(tf.keras.optimizers.schedules.CosineDecay(2e-3, steps)),
             "sparse_categorical_crossentropy", metrics=["accuracy"])
order = np.random.permutation(len(xtr))
head.fit(xtr[order], ytr[order], batch_size=256, epochs=40, verbose=0)

inp = tf.keras.Input((SIZE, SIZE, 3), batch_size=1)
model = tf.keras.Model(inp, head(base(inp, training=False)))
conv = tf.lite.TFLiteConverter.from_keras_model(model)
conv.optimizations = [tf.lite.Optimize.DEFAULT]
conv.target_spec.supported_types = [tf.float16]
blob = conv.convert()
open(f"{out}/food101.tflite", "wb").write(blob)
json.dump(classes, open(f"{out}/labels.json", "w"))

p = head.predict(xte, verbose=0)
rank = np.argsort(-p, 1)
top = lambda k: float((rank[:, :k] == yte[:, None]).any(1).mean())
rep = dict(train_images=len(xtr), test_images=len(xte), top1=top(1), top3=top(3), top5=top(5), bytes=len(blob))

# Проверка самого .tflite на части тестовых фото.
it = tf.lite.Interpreter(model_content=blob, num_threads=4); it.allocate_tensors()
xs, ys = listing("test", 4); ok = 0
for x, y in zip(xs, ys):
    it.set_tensor(it.get_input_details()[0]["index"], load(x)[None].numpy()); it.invoke()
    ok += int(it.get_tensor(it.get_output_details()[0]["index"])[0].argmax() == y)
rep["tflite_top1_on_404"] = ok / len(xs)
json.dump(rep, open(f"{out}/report.json", "w"), indent=1); print(rep)
