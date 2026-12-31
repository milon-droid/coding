"""SigLIP 2 (Google, Apache-2.0) на TensorFlow: веса читаются из официальных .npz big_vision."""
import numpy as np
import tensorflow as tf

gelu = lambda x: tf.nn.gelu(x, approximate=True)


class Tower:
    def __init__(self, npz, part):
        z = np.load(npz)
        pre = f"params/{part}/"
        self.w = {k[len(pre):]: z[k] for k in z.files if k.startswith(pre)}
        self.logit = (float(z["params/t"][0]), float(z["params/b"][0]))

    def ln(self, x, p, i=None):
        s, b = self.w[p + "/scale"], self.w[p + "/bias"]
        if i is not None: s, b = s[i], b[i]
        m = tf.reduce_mean(x, -1, keepdims=True)
        v = tf.reduce_mean(tf.math.squared_difference(x, m), -1, keepdims=True)
        return (x - m) * tf.math.rsqrt(v + 1e-6) * s + b

    def dense(self, x, k, b): return tf.matmul(x, tf.constant(k)) + b

    def mlp(self, x, p, i=None):
        g = lambda n: self.w[f"{p}/{n}"] if i is None else self.w[f"{p}/{n}"][i]
        return self.dense(gelu(self.dense(x, g("Dense_0/kernel"), g("Dense_0/bias"))), g("Dense_1/kernel"), g("Dense_1/bias"))

    def att(self, q, kv, p, i=None):
        g = lambda n: self.w[f"{p}/{n}"] if i is None else self.w[f"{p}/{n}"][i]
        d, nq, nk = q.shape[-1], q.shape[1], kv.shape[1]
        def split(x, n, l):
            y = self.dense(x, g(n + "/kernel").reshape(d, d), g(n + "/bias").reshape(d))
            return tf.transpose(tf.reshape(y, [-1, l, 12, d // 12]), [0, 2, 1, 3])
        a = tf.matmul(split(q, "query", nq), split(kv, "key", nk), transpose_b=True) * (d // 12) ** -0.5
        y = tf.reshape(tf.transpose(tf.matmul(tf.nn.softmax(a), split(kv, "value", nk)), [0, 2, 1, 3]), [-1, nq, d])
        return self.dense(y, g("out/kernel").reshape(d, d), g("out/bias"))

    def blocks(self, x, p):
        for i in range(12):
            y = self.ln(x, p + "encoderblock/LayerNorm_0", i)
            x = x + self.att(y, y, p + "encoderblock/MultiHeadDotProductAttention_0", i)
            x = x + self.mlp(self.ln(x, p + "encoderblock/LayerNorm_1", i), p + "encoderblock/MlpBlock_0", i)
        return self.ln(x, p + "encoder_norm")


class Image(Tower):
    def __init__(self, npz): super().__init__(npz, "img")

    def __call__(self, x):
        """x: [B,S,S,3], 0..255 -> нормированный вектор [B,768]"""
        w, ps = self.w, self.w["embedding/kernel"].shape[0]
        n = w["pos_embedding"].shape[1]
        x = tf.nn.conv2d(x / 127.5 - 1.0, w["embedding/kernel"], ps, "VALID") + w["embedding/bias"]
        x = self.blocks(tf.reshape(x, [-1, n, 768]) + w["pos_embedding"], "Transformer/")
        q = tf.tile(tf.constant(w["MAPHead_0/probe"]), [tf.shape(x)[0], 1, 1]) if x.shape[0] is None else tf.constant(np.tile(w["MAPHead_0/probe"], (x.shape[0], 1, 1)))
        y = self.att(q, x, "MAPHead_0/MultiHeadDotProductAttention_0")
        y = (y + self.mlp(self.ln(y, "MAPHead_0/LayerNorm_0"), "MAPHead_0/MlpBlock_0"))[:, 0]
        return tf.math.l2_normalize(y, -1)


class Text(Tower):
    def __init__(self, npz, spm):
        import sentencepiece
        super().__init__(npz, "txt")
        self.sp = sentencepiece.SentencePieceProcessor(model_file=spm)

    def __call__(self, texts):
        ids = np.zeros((len(texts), 64), np.int32)
        for r, t in enumerate(texts):
            v = (self.sp.encode(t.lower()) + [1])[:64]; ids[r, :len(v)] = v
        x = tf.constant(self.w["Embed_0/embedding"][ids]) + self.w["pos_embedding"]
        x = self.blocks(x, "Encoder_0/")[:, -1]
        return tf.math.l2_normalize(self.dense(x, self.w["head/kernel"], self.w["head/bias"]), -1).numpy()
