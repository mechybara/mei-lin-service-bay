"""second pass: add silhouette correspondences beside the forearm, shin, shoulder, hip and waist openings, then refit."""
import numpy as np, cv2
from scipy.ndimage import map_coordinates
from register import *
mF=matte('front'); mO=cv2.remap(matte('outfit'),xx+np.load('reg/outfit_map.npy')[...,0],yy+np.load('reg/outfit_map.npy')[...,1],cv2.INTER_LINEAR)
def contour(m,box):
    x0,y0,x1,y1=box; cs,_=cv2.findContours((m>0.5).astype(np.uint8),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); p=np.concatenate([c[:,0] for c in cs]); k=(p[:,0]>=x0)&(p[:,0]<x1)&(p[:,1]>=y0)&(p[:,1]<y1); return p[k].astype(np.float32)
def normals(m,p):
    g=G(m,2.0); gx=cv2.Sobel(g,cv2.CV_32F,1,0); gy=cv2.Sobel(g,cv2.CV_32F,0,1); n=-np.stack([gx[p[:,1].astype(int),p[:,0].astype(int)],gy[p[:,1].astype(int),p[:,0].astype(int)]],1); return n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-9)
def constrain(state,items,lam=0.02):
    z=np.load(f'reg/{state}_flow.npz'); f=z['f'][:H,:W]; b=z['b'][:H,:W]; S=np.clip(load(state)*z['gain'],0,255); mS=matte(state); M=np.load(f'reg/{state}_map.npy'); F=load('front')
    fb=np.linalg.norm(f+cv2.remap(b,xx+f[...,0],yy+f[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),axis=2)
    w1=cv2.remap(S,xx+f[...,0],yy+f[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); res=G(np.abs(F-w1).mean(2),1.5)
    fig=(cv2.erode((mF>0.9).astype(np.uint8),np.ones((3,3)))>0)&(cv2.remap(mS,xx+f[...,0],yy+f[...,1],cv2.INTER_LINEAR)>0.8); c=(fb<0.8)&fig&(res<22)
    ops=ST[state]; s=np.zeros(S.shape[:2],np.float32)
    for k in ops: s=np.maximum(s,cv2.resize(raster(polys[k],(H,W)),(W,H),interpolation=cv2.INTER_AREA))
    for it in range(4):
        o=cv2.remap(s,xx+M[...,0],yy+M[...,1],cv2.INTER_LINEAR); hole=cv2.dilate((o>0.05).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)))>0
        f2=f.copy(); c2=(c&~hole).astype(np.float32); err=[]
        for box,ref,reach,w,free in items:
            for fx0,fy0,fx1,fy1 in free: c2[fy0:fy1,fx0:fx1]=0
            m=mF if ref=='front' else mO; p=contour(m,box); n=normals(m,p); o2=np.arange(-reach,reach+.01,0.5)
            q=np.stack([map_coordinates(mS,[p[:,1]+n[:,1]*d+M[p[:,1].astype(int),p[:,0].astype(int),1],p[:,0]+n[:,0]*d+M[p[:,1].astype(int),p[:,0].astype(int),0]],order=1) for d in o2],1)
            # outermost crossing from inside to outside along the normal
            cr=(q[:,:-1]>=0.5)&(q[:,1:]<0.5); has=cr.any(1); j=np.argmin(np.where(cr,np.abs(o2[:-1])[None],99),1); d=o2[j]+0.25; ok=has&(np.abs(d)<reach-0.5)
            for (px,py),(nx,ny),dd,g in zip(p,n,d,ok):
                if g: x,y=int(px),int(py); f2[y,x]=M[y,x]+np.array([nx,ny])*dd; c2[y,x]=w
            err.append(np.abs(d[ok]).mean() if ok.any() else -1)
        m2=fill(f2,c2,lam); print(state,'iter',it,'silhouette error px',np.round(err,2),flush=True); keep=np.zeros((H,W),np.float32)
        for box,ref,reach,w,free in items: x0,y0,x1,y1=box; keep[y0:y1,x0:x1]=1
        k=G(keep,9)[...,None]; M=M*(1-k)+m2*k
    np.save(f'reg/{state}_map2.npy',M.astype(np.float32)); wF=cv2.remap(S,xx+M[...,0],yy+M[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); cv2.imwrite(f'view/w_{state}.png',wF[:,:,::-1].clip(0,255).astype(np.uint8))
constrain('limbs',[((205,520,350,735),'front',14,6,[]),((600,520,745,735),'front',14,6,[]),((335,1110,470,1355),'front',10,6,[]),((480,1110,610,1355),'front',10,6,[])])
constrain('joints',[((225,282,300,400),'outfit',16,6,[(225,262,345,372)]),((610,282,690,400),'outfit',16,6,[(590,262,700,372)]),((270,790,320,925),'front',10,6,[]),((610,790,670,925),'front',10,6,[])])
constrain('port',[((330,500,390,635),'front',8,6,[]),((560,500,620,635),'front',8,6,[])])
import shutil
for n in('outfit','feet'): shutil.copy(f'reg/{n}_map.npy',f'reg/{n}_map2.npy')
