import sys
from compose import *
B=np.load('out/layer_body.npy').astype(np.float32); Hh=np.load('out/layer_head.npy').astype(np.float32); R=np.load('out/base_clean.npy').astype(np.float32); dk=np.array([0.16,0.17,0.20],np.float32)
ov=lambda q,l:q*(1-l[...,3:])+l[...,:3]*l[...,3:]
b=[int(v) for v in sys.argv[1:5]]; s=float(sys.argv[5]); sl=(slice(b[1]*2,b[3]*2),slice(b[0]*2,b[2]*2)); z=np.zeros_like(R[...,:3])+dk
q=[ov(z,R)[sl],ov(ov(z,B),Hh)[sl],ov(z,B)[sl],ov(z,Hh)[sl]]; v=np.concatenate(q,1); cv2.imwrite('view/hz.png',(cv2.resize(v,None,fx=s/2,fy=s/2,interpolation=cv2.INTER_CUBIC).clip(0,1)*255).astype(np.uint8)[:,:,::-1])
