import numpy as np, cv2
from register import H,W,xx,yy,pad,load,matte,G
from openings import raster
K=2
polys=np.load('mask/inner_polys.npz')
STATE={'faL':'limbs','faR':'limbs','shL':'limbs','shR':'limbs','soL':'joints','soR':'joints','hiL':'joints','hiR':'joints','port':'port'}
MAPS={n:np.load(f'reg/{n}_map3.npy') for n in('outfit','feet','limbs','joints','port')}
def bil(M,p):
    from scipy.ndimage import map_coordinates
    return np.stack([map_coordinates(M[...,i],[p[:,1],p[:,0]],order=1,mode='nearest') for i in(0,1)],1)
def inv(M,q,it=40):
    """state coords q -> front coords p with p+M(p)=q"""
    p=q.astype(np.float64).copy()
    for _ in range(it): p=0.5*p+0.5*(q-bil(M,p))
    return p
def to_front(k): return inv(MAPS[STATE[k]],polys[k])
def img2(n):
    im=cv2.imread(f'sr/{n}_2x.png')[:,:,::-1].astype(np.float32)/255; return im[:H*K,:W*K]
def gain(n): return np.load(f'reg/{n}_flow.npz')['gain'].astype(np.float32) if n!='front' else np.ones(3,np.float32)
def up2(a,interp=cv2.INTER_CUBIC): return cv2.resize(a,(W*K,H*K),interpolation=interp)
def map2(n):
    M=MAPS[n]; x2,y2=np.meshgrid(np.arange(W*K,dtype=np.float32),np.arange(H*K,dtype=np.float32)); x1=(x2+0.5)/K-0.5; y1=(y2+0.5)/K-0.5
    m=cv2.remap(M,x1,y1,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); return ((x1+m[...,0]+0.5)*K-0.5).astype(np.float32),((y1+m[...,1]+0.5)*K-0.5).astype(np.float32)
def pushpull(v,w,levels=9):
    """fill v (weights w) smoothly everywhere"""
    v=v.astype(np.float32); w=w.astype(np.float32); two=v.ndim==2
    if two: v=v[...,None]
    P=[(v*w[...,None],w)]
    for _ in range(levels):
        a,b=P[-1]
        if min(b.shape)<3: break
        P.append((cv2.pyrDown(a).reshape(*((s+1)//2 for s in b.shape),-1),cv2.pyrDown(b)))
    a,b=P[-1]; f=a/(b[...,None]+1e-6)
    for a,b in P[-2::-1]:
        u=cv2.pyrUp(f,dstsize=(b.shape[1],b.shape[0])).reshape(*b.shape,-1); c=np.clip(b,0,1)[...,None]; f=(a/(b[...,None]+1e-6))*c+u*(1-c)
    return f[...,0] if two else f
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
