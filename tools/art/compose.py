"""registered 2x plates -> base body, worn layers, rims, interiors (all in the front frame at K=2)"""
from lib import *
from pymatting import estimate_foreground_ml
from scipy.ndimage import distance_transform_edt
import os, sys
os.makedirs('out',exist_ok=True); os.makedirs('fg',exist_ok=True)
Y2,X2=np.mgrid[0:H*K,0:W*K].astype(np.float32); X1=(X2+0.5)/K-0.5; Y1=(Y2+0.5)/K-0.5
def alpha2(n): return np.clip(up2(matte(n)),0,1)
def fg(n):
    p=f'fg/{n}.npy'
    if os.path.exists(p): return np.load(p).astype(np.float32)
    I=np.clip(img2(n)*gain(n)[None,None],0,1); a=alpha2(n)
    F=estimate_foreground_ml(I.astype(np.float64),a.astype(np.float64),n_small_iterations=10,n_big_iterations=2).astype(np.float32)
    F2=pushpull(F,(a>0.93).astype(np.float32)); t=ss(0.03,0.30,a)[...,None]; F=F*t+F2*(1-t); np.save(p,F.astype(np.float16)); return F
def warp(n):
    mx,my=map2(n); return cv2.remap(fg(n),mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).clip(0,1),np.clip(cv2.remap(alpha2(n),mx,my,cv2.INTER_CUBIC),0,1)
E=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
def dil(m,r): return cv2.dilate((m>0.5).astype(np.uint8),E(r)).astype(np.float32)
def ero(m,r): return cv2.erode((m>0.5).astype(np.uint8),E(r)).astype(np.float32)
def membrane(dst,src,region,trust,band=26,s=9,lim=0.10):
    """low-frequency colour difference on a band just outside region, extended smoothly inside"""
    b=(dil(region,band)>0)&(dil(region,2)==0)&(trust>0.5); b=b.astype(np.float32); d=(dst-src)*b[...,None]; g=G(b,s); d=np.stack([G(d[...,i],s) for i in range(3)],2)/(g[...,None]+1e-4)
    return np.clip(pushpull(d,np.clip(g*2,0,1)*(g>0.03)),-lim,lim)
def poly(p): return raster(np.asarray(p,np.float64),(H,W),K,4)
def lum(a): return a@np.array([0.2126,0.7152,0.0722],np.float32)
def stamp(im,c,r,off):
    """clone skin over a mark: c centre, r half size, off source offset (1x px)"""
    m=G(((np.abs(X1-c[0])<r)&(np.abs(Y1-c[1])<r)).astype(np.float32),1.6*K); x0,x1,y0,y1=[int(v*K) for v in(c[0]-3*r,c[0]+3*r,c[1]-3*r,c[1]+3*r)]
    M=np.roll(im,(-int(off[1]*K),-int(off[0]*K)),(0,1)); s=(slice(y0,y1),slice(x0,x1)); reg=(m[s]>0.02).astype(np.float32); D=(im-M)[s]; b=1-reg; d=pushpull(np.stack([G(D[...,i],2*K) for i in range(3)],2),b); im=im.copy(); im[s]=im[s]*(1-m[s][...,None])+(M[s]+d)*m[s][...,None]; return im
def wear(k):
    m=np.load(f'mask/wear_{k}.npy'); o=np.zeros((H*K,W*K),np.float32); h,w=min(m.shape[0],H*K),min(m.shape[1],W*K); o[:h,:w]=m[:h,:w]; return o
BG=np.array([0.835,0.822,0.848],np.float32)
if __name__=='__main__':
    Fr,aF=fg('front'),alpha2('front'); Of,aO=warp('outfit'); Fe,aFe=warp('feet'); aFe=aFe*((X1>345)&(X1<600)); print('plates',flush=True)
    # garment masks on the closed plate
    tm=cv2.morphologyEx((wear('top')>0.5).astype(np.uint8),cv2.MORPH_CLOSE,E(7)); n,l,st,_=cv2.connectedComponentsWithStats(1-tm)
    for i in range(1,n):
        if st[i,4]<2500: tm[l==i]=1
    top=np.maximum(ss(0.35,0.65,wear('top')),ss(0.35,0.65,G(ero(tm.astype(np.float32),1),1.0))); hsv=cv2.cvtColor(Fr,cv2.COLOR_RGB2HSV); red=((hsv[...,0]<14)|(hsv[...,0]>345))&(hsv[...,1]>0.60)&(hsv[...,2]<0.86)
    band=red&(Y1>595)&(Y1<705)&(X1>325)&(X1<632)&(aF>0.5); sk=((wear('skirt')>0.5)|band).astype(np.uint8); sk=cv2.morphologyEx(sk,cv2.MORPH_CLOSE,E(9)); sk=cv2.morphologyEx(sk,cv2.MORPH_OPEN,E(3))
    n,l,st,_=cv2.connectedComponentsWithStats(sk); sk=(l==1+st[1:,4].argmax()).astype(np.uint8); inv_=1-sk; n,l,st,_=cv2.connectedComponentsWithStats(inv_); 
    for i in range(1,n):
        if st[i,4]<4000: sk[l==i]=1
    skirt=np.clip(G(sk,1.3),0,1); skirt=ss(0.2,0.8,skirt)*np.maximum(aF,0)
    top=top*np.clip(aF*1.02,0,1)
    # ---- base body
    Rt=G(dil(top,16),4.5); down=np.zeros((61,33),np.uint8); down[:31]=0; ke=E(16).copy(); D1=dil(skirt,16); D2=cv2.dilate((skirt>0.5).astype(np.uint8),np.pad(np.ones((60,1),np.uint8),((0,0),(8,8)),constant_values=1),anchor=(8,59)).astype(np.float32); Rs=G(np.maximum(D1,D2),5); arm=(X1<374)|(X1>576); Rt=np.where(arm&(Y1>380)&(Y1<452),np.maximum(Rt,(1-ss(386,446,Y1))*((X1<374)*(X1<352-(Y1-380)*0.12)|(X1>582))),Rt)
    ML=G(poly([(256,272),(300,246),(330,236),(356,256),(374,300),(386,340),(384,400),(370,440),(352,474),(330,484),(300,474),(256,456)]),5*K); MR=G(poly([(566,240),(596,232),(640,240),(676,268),(660,300),(600,300),(572,284)]),3*K); MH=np.maximum(ML,MR); Rt=np.maximum(Rt,MH)
    tr=((aF>0.97)&(aO>0.97)).astype(np.float32); base=Fr.copy(); aB=aF.copy()
    for R in(Rt,Rs):
        O=np.clip(Of+membrane(Fr,Of,R,tr),0,1); base=base*(1-R[...,None])+O*R[...,None]; aB=aB*(1-R)+aO*R
    Fe=stamp(Fe,(402.6,1375),9.5,(0,27)); Fe=stamp(Fe,(540,1373.5),9.5,(0,27))
    Rf=ss(1344,1357,Y1); trf=((aF>0.97)&(aFe>0.97)&(Y1<1352)).astype(np.float32); Fe=np.clip(Fe+membrane(base,Fe,(Y1>1348).astype(np.float32),trf,band=40),0,1); base=base*(1-Rf[...,None])+Fe*Rf[...,None]; aB=aB*(1-Rf)+aFe*Rf
    np.save('out/base.npy',np.dstack([base,aB]).astype(np.float16)); print('base',flush=True)
    # ---- worn layers: composite(base, layer) == closed plate
    under=base*aB[...,None]+BG*(1-aB[...,None]); plate=Fr*aF[...,None]+BG*(1-aF[...,None])
    C=np.array([0.955,0.925,0.955],np.float32); d=C-under; num=((plate-under)*d).sum(2); den=(d**2).sum(2); lam=0.012; a0=0.60; at=(num+lam*a0)/(den+lam)
    gd=cv2.cvtColor(np.clip(plate,0,1),cv2.COLOR_RGB2GRAY); 
    def guided(I,p,r,e):
        b=lambda q:cv2.blur(q,(r,r)); mI,mp=b(I),b(p); a=(b(I*p)-mI*mp)/(b(I*I)-mI*mI+e); c=mp-a*mI; return b(a)*I+b(c)
    at=np.clip(guided(gd,np.clip(at,0,1.1).astype(np.float32),13,4e-4),0.30,1.0)
    Ct=(plate-(1-at[...,None])*under)/at[...,None]; err=np.abs(np.clip(Ct,0,1)-Ct).max(2); at=np.clip(at+G(err,2)*1.2,0,1); Ct=np.clip((plate-(1-at[...,None])*under)/at[...,None],0,1)
    def shadow(R,mask):
        """darkening the garment casts on skin just outside itself"""
        r=lum(Fr)/(lum(base)+1e-3); s=np.clip(1-G(r,2.0),0,0.6)*R*(1-mask)*(aB>0.9)*(aF>0.9); return ss(0.02,0.10,s)*s
    sF=(Fr.max(2)-Fr.min(2))/(Fr.max(2)+1e-3); white=ss(0.42,0.58,lum(Fr))*(1-ss(0.18,0.32,sF)); extra=ss(0.35,0.8,MH)*ss(0.05,0.13,G(np.abs(plate-under).max(2),0.8))*G(white,0.7)*(aF>0.05); top=np.maximum(top,extra)
    st_=shadow(Rt,top); aT=top*at; T=np.dstack([Ct*(aT/(aT+st_*(1-aT)+1e-6))[...,None],aT+st_*(1-aT)]); T[...,:3]=np.where((aT>0.02)[...,None],Ct,T[...,:3]); T[...,:3]=T[...,:3]*(aT/(aT+st_*(1-aT)+1e-5))[...,None]+np.array([0.10,0.05,0.05],np.float32)*(1-(aT/(aT+st_*(1-aT)+1e-5))[...,None])
    np.save('out/worn_top.npy',T.astype(np.float16))
    ss_=shadow(Rs,skirt); aS=skirt+ss_*(1-skirt); f=(skirt/(aS+1e-5))[...,None]; S=np.dstack([Fr*f+np.array([0.10,0.05,0.05],np.float32)*(1-f),aS]); np.save('out/worn_skirt.npy',S.astype(np.float16))
    for s in 'LR':
        so,fo=ss(0.3,0.7,wear('sock'+s)),ss(0.3,0.7,wear('foot'+s)); so=so*(Y1>1354)*aF; sh=np.clip(fo-so,0,1)*aF*(Y1>1440); 
        if s=='L': sh*=X1<478
        else: sh*=X1>470
        np.save(f'out/worn_sock{s}.npy',np.dstack([Fr,so]).astype(np.float16)); np.save(f'out/worn_shoe{s}.npy',np.dstack([Fr,sh]).astype(np.float16))
    print('worn',flush=True)
    over=lambda bg,l:bg*(1-l[...,3:])+l[...,:3]*l[...,3:]
    dk=np.array([0.05,0.055,0.07],np.float32); q=base*aB[...,None]+BG*(1-aB[...,None]); q2=base*aB[...,None]+dk*(1-aB[...,None])
    for n_ in('sockL','sockR','shoeL','shoeR','skirt','top'): l=np.load(f'out/worn_{n_}.npy').astype(np.float32); q=over(q,l); q2=over(q2,l)
    e=np.abs(q-plate).mean(2)*(aF>0.5); print('closed recomposition error mean/99.5%',e[aF>0.5].mean().round(4),np.percentile(e[aF>0.5],99.5).round(3))
    w8=lambda p,a:cv2.imwrite(p,(np.clip(a,0,1)*255+0.5).astype(np.uint8)[:,:,::-1]); h=lambda a:cv2.resize(a,None,fx=0.5,fy=0.5,interpolation=cv2.INTER_AREA)
    w8('view/c_closed.png',h(q2)); w8('view/c_bare.png',h(base*aB[...,None]+dk*(1-aB[...,None]))); w8('view/c_err.png',np.repeat(h(e)[...,None]*6,3,2))
    x=np.zeros_like(base)+np.array([0.05,0.055,0.07],np.float32); w8('view/c_worn.png',h(np.concatenate([over(x,np.load('out/worn_top.npy').astype(np.float32))[480:1060,480:1420],over(x,np.load('out/worn_skirt.npy').astype(np.float32))[1160:1740,480:1420]],1)))
