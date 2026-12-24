"""front -> state sampling maps. RAFT flow is trusted only where it is forward/backward consistent and inside skin that
exists in both frames; everything else (openings, garments, background) is filled with a thin-plate-style extrapolation."""
import numpy as np, cv2, scipy.sparse as sp, scipy.sparse.linalg as spl
from openings import raster
H,W=1672,944; yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
polys=np.load('mask/inner_polys.npz')
ST={'outfit':[], 'feet':[], 'limbs':['faL','faR','shL','shR'], 'joints':['soL','soR','hiL','hiR'], 'port':['port']}
def pad(a): return np.pad(a,((0,H-a.shape[0]),(0,W-a.shape[1]))+((0,0),)*(a.ndim-2),mode='edge') if a.shape[0]<=H and a.shape[1]<=W else pad(a[:H,:W])
def load(n): return pad(cv2.imread(f'src/{n}.png')[:,:,::-1].astype(np.float32)[:H,:W])
def matte(n): return pad(np.load(f'matte/{n}.npy')[:H,:W])
def biharm(h,w):
    """second-difference operators"""
    N=h*w; I=np.arange(N).reshape(h,w); R=[];C=[];V=[];r=0
    def add(a,b,c,k):
        nonlocal r
        n=a.size; R.extend([np.arange(r,r+n)]*3); C.extend([a.ravel(),b.ravel(),c.ravel()]); V.extend([np.full(n,k),np.full(n,-2*k),np.full(n,k)]); r+=n
    add(I[:,:-2],I[:,1:-1],I[:,2:],1.0); add(I[:-2],I[1:-1],I[2:],1.0)
    n=(h-1)*(w-1); a,b,c,d=I[:-1,:-1],I[:-1,1:],I[1:,:-1],I[1:,1:]
    R.extend([np.arange(r,r+n)]*4); C.extend([a.ravel(),b.ravel(),c.ravel(),d.ravel()]); s=np.sqrt(2); V.extend([np.full(n,s),np.full(n,-s),np.full(n,-s),np.full(n,s)]); r+=n
    return sp.csr_matrix((np.concatenate(V),(np.concatenate(R),np.concatenate(C))),shape=(r,N))
Q=8; h,w=H//Q,W//Q; B=biharm(h,w); BtB=(B.T@B).tocsr()
def fill(f,c,lam=0.02):
    """confidence-weighted smooth fit at 1/Q res"""
    ch=cv2.resize(c.astype(np.float32),(w,h),interpolation=cv2.INTER_AREA); out=np.zeros((h,w,2),np.float32)
    A=sp.diags(ch.ravel()+1e-7)+lam*BtB; lu=spl.splu(A.tocsc())
    for i in(0,1):
        num=cv2.resize((f[...,i]*c).astype(np.float32),(w,h),interpolation=cv2.INTER_AREA); out[...,i]=lu.solve(num.ravel().astype(np.float64)).reshape(h,w)
    return cv2.resize(out,(W,H),interpolation=cv2.INTER_CUBIC)
def G(a,s): return cv2.GaussianBlur(a.astype(np.float32),(0,0),s)
if __name__=='__main__':
    F=load('front'); mF=matte('front')
    for n,ops in ST.items():
        z=np.load(f'reg/{n}_flow.npz'); f=z['f'][:H,:W]; b=z['b'][:H,:W]; S=np.clip(load(n)*z['gain'],0,255); mS=matte(n)
        fb=np.linalg.norm(f+cv2.remap(b,xx+f[...,0],yy+f[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE),axis=2)
        w1=cv2.remap(S,xx+f[...,0],yy+f[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); res=G(np.abs(F-w1).mean(2),1.5)
        fig=(cv2.erode((mF>0.9).astype(np.uint8),np.ones((3,3)))>0)&(cv2.remap(mS,xx+f[...,0],yy+f[...,1],cv2.INTER_LINEAR)>0.8)
        c=(fb<0.8)&fig&(res<22)
        sp_mask=np.zeros((S.shape[0],S.shape[1]),np.float32)
        for k in ops: sp_mask=np.maximum(sp_mask,cv2.resize(raster(polys[k],(H,W)),(W,H),interpolation=cv2.INTER_AREA))
        if n=='feet': c&=yy<1385
        if n=='outfit': c&=~((yy>268)&(yy<492)&(xx>352)&(xx<622)&(res>9))&~((yy>610)&(yy<815)&(xx>275)&(xx<675)&(res>9))
        m=fill(f,c)
        for it in range(3):
            if not ops: break
            o=cv2.remap(sp_mask,xx+m[...,0],yy+m[...,1],cv2.INTER_LINEAR); hole=cv2.dilate((o>0.05).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))>0; m=fill(f,c&~hole)
        if ops: c&=~hole
        # keep the pixel-accurate flow where it is trusted, the smooth fit elsewhere, blended over ~6px
        cw=G(cv2.erode(c.astype(np.uint8),np.ones((3,3))).astype(np.float32),3.0); fs=np.stack([G(f[...,i]*c,1.6)/(G(c,1.6)+1e-4) for i in(0,1)],2)
        a=np.clip((cw-0.35)/0.5,0,1)[...,None]; a[np.linalg.norm(fs-m,axis=2)>4]*=0.0; a=G(a[...,0],1.5)[...,None]; M=m*(1-a)+fs*a
        np.save(f'reg/{n}_map.npy',M.astype(np.float32))
        wF=cv2.remap(S,xx+M[...,0],yy+M[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); wm=cv2.remap(mS,xx+M[...,0],yy+M[...,1],cv2.INTER_LINEAR)
        print(n,'trusted frac of figure',round(float(c[mF>0.9].mean()),3),'raw offset p50/p95/max',np.percentile(np.linalg.norm(M,axis=2)[mF>0.9],[50,95,100]).round(2),'edge disagreement of mattes px',round(float((np.abs(wm-mF)[(mF>0.02)]>0.5).sum()),0),'resid trusted',round(float(np.abs(F-wF).mean(2)[c].mean()),2),flush=True)
        cv2.imwrite(f'view/w_{n}.png',wF[:,:,::-1].clip(0,255).astype(np.uint8))
