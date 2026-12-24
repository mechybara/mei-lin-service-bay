import numpy as np, cv2, sys
W,H=944,1672
def load(n,gain=None):
    a=cv2.imread(f'src/{n}.png')[:,:,::-1].astype(np.float32)[:H,:941]
    a=np.pad(a,((0,H-a.shape[0]),(0,W-a.shape[1]),(0,0)),mode='edge')
    return a if gain is None else np.clip(a*gain,0,255)
F=load('front'); yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
out=[]
for n in ['outfit','feet','limbs','joints','port']:
    z=np.load(f'reg/{n}_flow.npz'); f=z['f']; b=z['b']; S=load(n,z['gain'])
    mx,my=xx+f[...,0],yy+f[...,1]
    w=cv2.remap(S,mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    bw=cv2.remap(b,mx,my,cv2.INTER_LINEAR); fb=np.linalg.norm(f+bw,axis=2)
    diff0=np.abs(F-S).mean(2); diff1=np.abs(F-w).mean(2)
    a=np.load('matte/front.npy'); a=np.pad(a,((0,0),(0,3)))>0.9
    print(n,'median |flow| in figure',np.round(np.median(np.linalg.norm(f,axis=2)[a]),2),'p95',np.round(np.percentile(np.linalg.norm(f,axis=2)[a],95),1),'resid before/after med',np.round(np.median(diff0[a]),2),np.round(np.median(diff1[a]),2),'fb<1:',np.round((fb[a]<1).mean(),3))
    v=np.concatenate([np.clip(diff0*4,0,255),np.clip(diff1*4,0,255),np.clip(fb*60,0,255)],1).astype(np.uint8)
    out.append(cv2.resize(v,None,fx=0.33,fy=0.33,interpolation=cv2.INTER_AREA))
top=np.concatenate(out[:2],1); mid=np.concatenate(out[2:4],1)
cv2.imwrite('view/reg_a.png',top); cv2.imwrite('view/reg_b.png',mid); cv2.imwrite('view/reg_c.png',out[4])
