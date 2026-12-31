"""python export.py <siglip2.npz> <сторона> <куда.tflite> — зрительная часть SigLIP 2 с весами в int8."""
import sys
import tensorflow as tf
from siglip import Image

npz, size, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
tower = Image(npz)
fn = tf.function(lambda x: tower(x), input_signature=[tf.TensorSpec([1, size, size, 3], tf.float32)])
c = tf.lite.TFLiteConverter.from_concrete_functions([fn.get_concrete_function()])
c.optimizations = [tf.lite.Optimize.DEFAULT]
blob = c.convert(); open(out, "wb").write(blob); print(out, round(len(blob) / 1e6, 1), "МБ")
