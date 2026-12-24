import morph, sys, numpy as np, cv2
from morph import *
def warpB(k,f,box,s=2,st=4):
    n,b=PC[k]; gx,gy=np.meshgrid(np.arange(b[0]-12,b[2]+13,st),np.arange(b[1]-12,b[3]+13,st)); P=f(np.stack([gx.ravel(),gy.ravel()],1).astype(float))
    # inverse map by scattered interpolation on the output grid
    from scipy.interpolate import LinearNDInterpolator
    x0,y0,x1,y1=box; xx_,yy_=np.meshgrid(np.arange((x1-x0)*s)/s+x0,np.arange((y1-y0)*s)/s+y0); I=LinearNDInterpolator(P,np.stack([gx.ravel(),gy.ravel()],1).astype(float),fill_value=-99); Q=I(np.stack([xx_.ravel(),yy_.ravel()],1)).reshape(*xx_.shape,2)
    mx=((Q[...,0]+0.5)*2-0.5).astype(np.float32); my=((Q[...,1]+0.5)*2-0.5).astype(np.float32); return cv2.remap(fg(n),mx,my,cv2.INTER_CUBIC),cv2.remap(matteB(k),mx,my,cv2.INTER_LINEAR)
if __name__=='__main__':
    for k in sys.argv[1:]:
        f,P,Q=field(k); rgb,a,l=seated(k); m=(a if l is None else l)>0.3; ys,xs=np.where(m); box=(int(xs.min()//2-8),int(ys.min()//2-8),int(xs.max()//2+10),int(ys.max()//2+10)); c,al=warpB(k,f,box)
        sl=(slice(box[1]*2,box[3]*2),slice(box[0]*2,box[2]*2)); u=rgb[sl]*a[sl][...,None]+bg*(1-a[sl][...,None]); v=u*(1-al[...,None])+c*al[...,None]; o=np.concatenate([u,v,0.5*u+0.5*v],1); s=1000/o.shape[1] if o.shape[1]>1000 or o.shape[1]<700 else 1; o=cv2.resize(o,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC); cv2.imwrite(f'view/mv_{k}.png',(o.clip(0,1)*255).astype(np.uint8)[:,:,::-1]); print(k,o.shape)
