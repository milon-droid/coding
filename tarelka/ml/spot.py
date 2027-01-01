"""python spot.py <onnx/model.onnx из onnx-community/dfine_s_obj365-ONNX> ../public/model/spot.bin
Веса свёрток и слоёв — целыми числами по каналам, счёт остаётся обычным: модель вчетверо меньше, а скорость и точность прежние."""
import sys,onnx,numpy as np
from onnx import numpy_helper as H, helper as h
m=onnx.load(sys.argv[1]); g=m.graph; use={}
for n in g.node:
    for i,x in enumerate(n.input): use.setdefault(x,[]).append((n,i))
new=[];inits=[]
for t in list(g.initializer):
    a=H.to_array(t) if t.data_type==1 else None; u=use.get(t.name,[])
    if a is None or a.size<2048 or a.ndim<2 or not u: inits.append(t); continue
    n,i=u[0]; ax=0 if n.op_type=='Conv' else a.ndim-1 if n.op_type in('MatMul','Gemm') else 0
    r=tuple(k for k in range(a.ndim) if k!=ax); s=np.maximum(np.abs(a).max(r),1e-9).astype(np.float32)/127; sh=[1]*a.ndim; sh[ax]=-1
    q=np.clip(np.round(a/s.reshape(sh)),-127,127).astype(np.int8); b=t.name
    inits+=[H.from_array(q,b+'_q'),H.from_array(s,b+'_s'),H.from_array(np.zeros(len(s),np.int8),b+'_z')]; new.append(h.make_node('DequantizeLinear',[b+'_q',b+'_s',b+'_z'],[b],axis=ax))
del g.initializer[:]; g.initializer.extend(inits); old=list(g.node); del g.node[:]; g.node.extend(new+old); print(len(new),m.opset_import[0].version); onnx.save(m,sys.argv[2])
