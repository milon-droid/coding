"""python squeeze.py <int8.tflite> <float32.tflite> <папка с фото> <куда> [шаг=0.16]
Модель остаётся int8 и считает с прежней скоростью, но шаг весов крупнее: в установочном файле она сжимается в полтора раза лучше.
Ошибку каждого веса гасят соседние (GPTQ), для этого нужны обычные фото еды. Вторым выходом отдаём приметы 196 клеток."""
import glob, sys, zlib
import flatbuffers, numpy as np
from ai_edge_litert.interpreter import Interpreter, OpResolverType
from ai_edge_litert import schema_py_generated as s
from common import P, ImageOps, square

src, full, photos, out = sys.argv[1:5]; k = float(sys.argv[5]) if len(sys.argv) > 5 else 0.16
a, f = bytearray(open(src, "rb").read()), bytearray(open(full, "rb").read())
code = lambda m, o: max(m.OperatorCodes(o.OpcodeIndex()).BuiltinCode(), m.OperatorCodes(o.OpcodeIndex()).DeprecatedBuiltinCode())
def layers(b):
    m = s.Model.GetRootAs(b, 0); g = m.Subgraphs(0)
    return [(m, g.Tensors(o.Inputs(1))) for o in map(g.Operators, range(g.OperatorsLength())) if code(m, o) == 9]

# Что приходит на вход каждого слоя
it = Interpreter(full, num_threads=4, experimental_preserve_all_tensors=True, experimental_op_resolver_type=OpResolverType.BUILTIN_WITHOUT_DEFAULT_DELEGATES); it.allocate_tensors()
order = [d["inputs"][0] for d in it._get_ops_details() if d["op_name"] == "FULLY_CONNECTED"]; H, n = {}, {}
for p in sorted(glob.glob(photos + "/*"))[:160]:
    it.set_tensor(it.get_input_details()[0]["index"], np.asarray(square(ImageOps.exif_transpose(P.open(p)).convert("RGB"), 224), np.float32)[None]); it.invoke()
    for i in set(order): v = it.get_tensor(i).reshape(-1, it.get_tensor(i).shape[-1]); H[i] = H.get(i, 0) + v.T @ v; n[i] = n.get(i, 0) + len(v)

for i, (m, t), (fm, u) in zip(order, layers(a), layers(f)):
    B, Q = m.Buffers(t.Buffer()), t.Quantization(); w = fm.Buffers(u.Buffer()).DataAsNumpy().view(np.float32).reshape(u.ShapeAsNumpy())
    q = np.frombuffer(a, np.int8, B.DataLength(), B._tab.Vector(B._tab.Offset(4))); scale = np.frombuffer(a, np.float32, Q.ScaleLength(), Q._tab.Vector(Q._tab.Offset(8)))
    h = (H[i] / n[i]).astype(np.float64); d = len(h); h[np.diag_indices(d)] += 0.01 * np.diag(h).mean(); U = np.linalg.cholesky(np.linalg.inv(h)).T.astype(np.float32)
    st = np.maximum(k * w.std(), np.abs(w).max(1) / 127).astype(np.float32); W = w.astype(np.float32).copy(); V = np.zeros(w.shape, np.int8)
    for b in range(0, d, 64):
        j = min(d, b + 64); E = np.zeros((len(W), j - b), np.float32)
        for c in range(b, j): V[:, c] = v = np.clip(np.round(W[:, c] / st), -127, 127); E[:, c - b] = e = (W[:, c] - v * st) / U[c, c]; W[:, c:j] -= np.outer(e, U[c, c:j])
        W[:, j:] -= E @ U[b:j, j:]
    q[:] = V.ravel(); scale[:] = st

m = s.ModelT.InitFromPackedBuf(bytes(a), 0); g = m.subgraphs[0]
cells = [o.inputs[0] for o in g.operators if max(m.operatorCodes[o.opcodeIndex].builtinCode, m.operatorCodes[o.opcodeIndex].deprecatedBuiltinCode) == 9 and list(g.tensors[o.outputs[0]].shape) == [1, 196, 768]][-1]
g.outputs = list(g.outputs) + [cells]
for d in m.signatureDefs or []: x = s.TensorMapT(); x.name, x.tensorIndex = b"cells", cells; d.outputs.append(x)
fb = flatbuffers.Builder(1024); fb.Finish(m.Pack(fb), b"TFL3"); blob = bytes(fb.Output()); open(out, "wb").write(blob); print(round(len(blob) / 1e6, 1), "МБ, в установочном файле", round(len(zlib.compress(blob, 9)) / 1e6, 1))
