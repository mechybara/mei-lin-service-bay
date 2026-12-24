"""forearms: lateral remap about the limb axis (edges fitted with cubics). shoulders: rigid extrapolation of the upper-arm motion."""
import numpy as np, cv2
from scipy.ndimage import map_coordinates
from register import *
mF=matte('front')
def edges(m,axis0,axis1,half,ts,M=None):
    """silhouette offsets left/right of an axis line at positions ts (0..1)"""
    a=np.array(axis0,float); b=np.array(axis1,float); d=(b-a)/np.linalg.norm(b-a); n=np.array([-d[1],d[0]]); o=np.arange(-half,half+.01,0.25); R=[]
    for t in ts:
        p=a+(b-a)*t; q=map_coordinates(m,[p[1]+n[1]*o,p[0]+n[0]*o],order=1); c=len(o)//2
        i=c
        while i>0 and q[i]>=0.5: i-=1
        j=c
        while j<len(o)-1 and q[j]>=0.5: j+=1
        R.append((o[i] if i>0 else np.nan,o[j] if j<len(o)-1 else np.nan))
    return np.array(R)
def robust_poly(t,y,deg):
    k=np.isfinite(y)
    for _ in range(6):
        c=np.polyfit(t[k],y[k],deg); r=np.abs(np.polyval(c,t)-y); k=np.isfinite(y)&(r<max(1.2,2.5*np.nanmedian(r[k])))
    return c,k.mean()
def limb(state,Mstate,fa,fb,sa,sb,half=52,deg=4,ext=0.10):
    """fa,fb axis endpoints (elbow, wrist) in front; sa,sb in the state frame"""
    mS=matte(state); ts=np.linspace(-ext,1+ext,120); eF=edges(mF,fa,fb,half,ts); eS=edges(mS,sa,sb,half,ts); C=[robust_poly(ts,e[:,i],deg) for e in(eF,eS) for i in(0,1)]
    print(state,'edge fits kept',[round(c[1],2) for c in C],'mean width front/state',round(float(np.nanmean(eF[:,1]-eF[:,0])),1),round(float(np.nanmean(eS[:,1]-eS[:,0])),1))
    fa,fb,sa,sb=[np.array(v,float) for v in(fa,fb,sa,sb)]; L=np.linalg.norm(fb-fa); d=(fb-fa)/L; n=np.array([-d[1],d[0]]); Ls=np.linalg.norm(sb-sa); ds=(sb-sa)/Ls; ns=np.array([-ds[1],ds[0]])
    px,py=xx-fa[0],yy-fa[1]; t=(px*d[0]+py*d[1])/L; u=px*n[0]+py*n[1]; tc=np.clip(t,-ext,1+ext); fl,fr,sl,sr=[np.polyval(c[0],tc) for c in C]
    v=sl+(u-fl)*(sr-sl)/(fr-fl); X=sa[0]+ds[0]*t*Ls+ns[0]*v; Y=sa[1]+ds[1]*t*Ls+ns[1]*v
    m2=np.stack([X-xx,Y-yy],2).astype(np.float32); wt=np.clip((t+ext*0.6)/(ext*0.9),0,1)*np.clip((1+ext*0.6-t)/(ext*0.9),0,1)*(np.abs(u)<half+6); return m2,G(wt,2.5)[...,None]
M=np.load('reg/limbs_map.npy'); Ms=np.load('reg/limbs_map2.npy')
# start from pass 1 in the arms (no soft silhouette pull) and pass 2 in the shins
k=np.zeros((H,W),np.float32); k[1060:1420]=1; k=G(k,10)[...,None]; M=M*(1-k)+Ms*k
def at(p,M): x,y=int(p[0]),int(p[1]); return (p[0]+float(M[y,x,0]),p[1]+float(M[y,x,1]))
for fa,fb in [((306,533),(250,726)),((629.5,537.5),(681,728))]:
    sa,sb=at(fa,M),at(fb,M); print('axis',fa,fb,'->',np.round(sa,1),np.round(sb,1)); m2,w=limb('limbs',M,fa,fb,sa,sb); M=M*(1-w)+m2*w
np.save('reg/limbs_map3.npy',M.astype(np.float32))
def sil(m,box,side):
    """outer silhouette: for each row the outermost matte crossing on the given side, plus for each column the topmost crossing"""
    x0,y0,x1,y1=box; P=[]
    for y in range(y0,y1):
        r=m[y,x0:x1]; k=np.where(r>=0.5)[0]
        if len(k):
            i=k[0] if side=='L' else k[-1]; j=i-1 if side=='L' else i+1
            if 0<=j<len(r): t=(0.5-r[j])/(r[i]-r[j]+1e-9); P.append((x0+j+(i-j)*t,y))
    return np.array(P)
def icp(src,dst,scale=True,it=60):
    """similarity mapping src->dst (point to nearest on polyline), trimmed"""
    from scipy.spatial import cKDTree
    d=np.concatenate([np.linspace(a,b,6,endpoint=False) for a,b in zip(dst[:-1],dst[1:])]); T=cKDTree(d); A=np.eye(2); t=np.median(dst,0)-np.median(src,0)
    for _ in range(it):
        q=src@A.T+t; e,i=T.query(q); k=e<=np.percentile(e,85); a,b=src[k],d[i[k]]; ma,mb=a.mean(0),b.mean(0); U,s,Vt=np.linalg.svd((a-ma).T@(b-mb)); D=np.diag([1,np.sign(np.linalg.det(Vt.T@U.T))]); R=Vt.T@D@U.T
        c=(s*np.diag(D)).sum()/((a-ma)**2).sum() if scale else 1.0; c=float(np.clip(c,0.86,1.0)); A=c*R; t=mb-A@ma
    q=src@A.T+t; e,_=T.query(q); return A,t,e
mO=cv2.remap(matte('outfit'),xx+np.load('reg/outfit_map.npy')[...,0],yy+np.load('reg/outfit_map.npy')[...,1],cv2.INTER_LINEAR)
mJ=matte('joints'); J=np.load('reg/joints_map.npy').copy(); Js=np.load('reg/joints_map2.npy'); k=np.zeros((H,W),np.float32); k[740:980]=1; k=G(k,10)[...,None]; J=J*(1-k)+Js*k
SH={}
for side,bs,bb,win in (('L',(250,300,320,400),(262,300,340,400),(150,215,392,440)),('R',(630,284,700,400),(610,284,690,400),(556,215,800,440))):
    ps=sil(mJ,bs,side); pb=sil(mO,bb,side); A,t,e=icp(ps,pb); c=np.sqrt(np.linalg.det(A)); print('shoulder',side,'pts',len(ps),len(pb),'scale',round(float(c),3),'rot',round(float(np.degrees(np.arctan2(A[1,0],A[0,0]))),2),'t@joint',np.round(A@np.array([295. if side=='L' else 640.,340.])+t,1),'icp resid p50/p90/max',np.percentile(e,[50,90,100]).round(2))
    Ai=np.linalg.inv(A); X=Ai[0,0]*(xx-t[0])+Ai[0,1]*(yy-t[1]); Y=Ai[1,0]*(xx-t[0])+Ai[1,1]*(yy-t[1]); m2=np.stack([X-xx,Y-yy],2)
    # residual: slide pixels near the silhouette so the rim meets the base outline exactly, decaying over ~26px inward
    wm=cv2.remap(mJ,(xx+m2[...,0]).astype(np.float32),(yy+m2[...,1]).astype(np.float32),cv2.INTER_LINEAR); 
    pw=sil(wm,bb,side); yb=pb[:,1]; dx=np.interp(yb,pw[:,1],pw[:,0])-pb[:,0]; dx=np.clip(cv2.GaussianBlur(dx[None].astype(np.float32),(0,0),3)[0],-14,14)
    print('   row residual px mean/max',np.abs(dx).mean().round(2),np.abs(dx).max().round(2))
    col=np.interp(np.arange(H),yb,dx); edge=np.interp(np.arange(H),yb,pb[:,0]); fall=np.exp(-((xx-edge[:,None])/30.0)**2); rows=np.clip((np.arange(H)-(yb[0]-20))/20,0,1)*np.clip(((yb[-1]+25)-np.arange(H))/25,0,1)
    m2[...,0]+=col[:,None]*fall*rows[:,None]
    w=np.zeros((H,W),np.float32); w[win[1]:win[3],win[0]:win[2]]=1; w=G(w,8)[...,None]; J=J*(1-w)+m2*w; SH[side]=(A,t)
np.save('reg/joints_map3.npy',J.astype(np.float32)); np.savez('reg/shoulder_sim.npz',AL=SH['L'][0],tL=SH['L'][1],AR=SH['R'][0],tR=SH['R'][1])
import shutil; shutil.copy('reg/port_map2.npy','reg/port_map3.npy'); shutil.copy('reg/outfit_map.npy','reg/outfit_map3.npy'); shutil.copy('reg/feet_map.npy','reg/feet_map3.npy')
for n,m in(('limbs',M),('joints',J)):
    S=np.clip(load(n)*np.load(f'reg/{n}_flow.npz')['gain'],0,255); wF=cv2.remap(S,xx+m[...,0].astype(np.float32),yy+m[...,1].astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); cv2.imwrite(f'view/w_{n}.png',wF[:,:,::-1].clip(0,255).astype(np.uint8))
