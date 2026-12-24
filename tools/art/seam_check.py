"""full-size check of a seated piece against the body art: seam distance in px, folds, stray matte islands"""
import sys
from morph import *
from scipy.interpolate import LinearNDInterpolator
from scipy.spatial import cKDTree
def grid_of(k,st=2,mg=10):
    n,b=PC[k]; gx,gy=np.meshgrid(np.arange(b[0]-mg,b[2]+mg+1,st),np.arange(b[1]-mg,b[3]+mg+1,st)); f,P,Q=field(k)
    F=f(np.stack([gx.ravel(),gy.ravel()],1).astype(float)).reshape(*gx.shape,2); U,n0,n1=untangle(F,st); return gx,gy,U,n0,n1,P,Q
def warp(k,g,box,s=2):
    gx,gy,U=g[:3]; x0,y0,x1,y1=box; X,Y=np.meshgrid(np.arange((x1-x0)*s)/s+x0,np.arange((y1-y0)*s)/s+y0)
    I=LinearNDInterpolator(U.reshape(-1,2),np.stack([gx.ravel(),gy.ravel()],1).astype(float),fill_value=-99); q=I(np.stack([X.ravel(),Y.ravel()],1)).reshape(*X.shape,2)
    mx=((q[...,0]+.5)*2-.5).astype(np.float32); my=((q[...,1]+.5)*2-.5).astype(np.float32); n=PC[k][0]
    return cv2.remap(fg(n),mx,my,cv2.INTER_CUBIC),cv2.remap(matteB(k),mx,my,cv2.INTER_LINEAR)
def lines(im,m,thr=0.055):
    """thin dark seam pixels"""
    L=lum(im); d=cv2.morphologyEx(L,cv2.MORPH_CLOSE,E(5))-L; return (d>thr)&(m>0.95)
if __name__=='__main__':
    k=sys.argv[1] if len(sys.argv)>1 else 'port'; box=(332,484,625,686) if k=='port' else None
    g=grid_of(k); print(k,'folded cells before/after',g[3],g[4]); c,al=warp(k,g,box); sl=(slice(box[1]*2,box[3]*2),slice(box[0]*2,box[2]*2)); a=base[...,3][sl]; u=base[...,:3][sl]*a[...,None]+bg*(1-a[...,None]); v=u*(1-al[...,None])+c*al[...,None]
    n,l,st,_=cv2.connectedComponentsWithStats((al>0.1).astype(np.uint8)); print('matte islands',n-1,'areas',sorted(st[1:,4].tolist())[::-1][:4])
    # the seams both arts share: panel top line and the two side darts
    Ys,Xs=np.mgrid[0:v.shape[0],0:v.shape[1]]; X=Xs/2+box[0]; Y=Ys/2+box[1]; la,lb=lines(u,a),lines(c,al)
    for name,r in dict(top_seam=(425,540,516,528),dart_left=(388,425,532,640),dart_right=(538,572,534,640),barcode=(490,552,614,652)).items():
        z=(X>r[0])&(X<r[1])&(Y>r[2])&(Y<r[3]); pa=np.stack([X[la&z],Y[la&z]],1); pb=np.stack([X[lb&z],Y[lb&z]],1)
        if len(pa)<10 or len(pb)<10: print(name,'too few',len(pa),len(pb)); continue
        d=cKDTree(pb).query(pa)[0]; e=cKDTree(pa).query(pb)[0]; print(f'{name:10s} n {len(pa)}/{len(pb)}  body->panel px median {np.median(d):.2f} p90 {np.percentile(d,90):.2f}   panel->body median {np.median(e):.2f} p90 {np.percentile(e,90):.2f}')
    w=lambda p,q:cv2.imwrite(p,(cv2.resize(q,None,fx=1.75,fy=1.75,interpolation=cv2.INTER_CUBIC).clip(0,1)*255).astype(np.uint8)[:,:,::-1]); w('view/ps_flip_a.png',u); w('view/ps_flip_b.png',v); w('view/ps_mix.png',0.5*u+0.5*v)
