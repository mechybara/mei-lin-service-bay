import cv2,numpy as np,sys
b=np.load('out/base.npy').astype(np.float32); a=b[...,3]
n,l,st,ce=cv2.connectedComponentsWithStats((a>0.3).astype(np.uint8))
o=np.argsort(-st[:,4])[:10]
print([(int(i),st[i].tolist()) for i in o])
bg=np.array([0.06,0.055,0.075],np.float32)
def view(x0,y0,x1,y1,s,out):
    c=b[y0*2:y1*2,x0*2:x1*2]; q=c[...,:3]*c[...,3:]+bg*(1-c[...,3:]); q=cv2.resize(q,None,fx=s/2,fy=s/2,interpolation=cv2.INTER_CUBIC); cv2.imwrite(out,(q.clip(0,1)*255).astype(np.uint8)[:,:,::-1])
view(290,0,650,340,3,'view/v_headdark.png'); view(560,240,700,420,6,'view/v_shR.png')
