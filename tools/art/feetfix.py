"""legs of the barefoot plate: match shin width to the closed plate at the sock line, easing back to the plate's own ankle"""
from register import *
mF=matte('front'); mS=matte('feet'); M=np.load('reg/feet_map.npy').copy()
def edges(m,y,xc):
    r=m[y]; i=xc
    while r[i]>=0.5: i-=1
    j=xc
    while r[j]>=0.5: j+=1
    return i+(0.5-r[i])/(r[i+1]-r[i]+1e-9), j-(0.5-r[j])/(r[j-1]-r[j]+1e-9)
w=cv2.remap(mS,xx+M[...,0],yy+M[...,1],cv2.INTER_LINEAR); Y0,Y1,Y2=1180,1354,1462
for xc,(bx0,bx1) in ((402,(330,470)),(540,(472,615))):
    ys=np.arange(Y0,Y2); eF=np.array([edges(mF,min(y,Y1),xc) for y in ys]); eW=np.array([edges(w,y,xc if y<1440 else (412 if xc<470 else 528)) for y in ys]); d=eF-eW
    print('leg',xc,'width mismatch at sock line L/R px',d[Y1-Y0-1].round(2)); at=d[Y1-Y0-8:Y1-Y0-1].mean(0)
    for i,y in enumerate(ys): 
        if y>=Y1-1: d[i]=at*(1-(lambda t:t*t*(3-2*t))(np.clip((y-Y1)/(Y2-Y1),0,1)))
    d=np.stack([cv2.GaussianBlur(d[:,i:i+1].astype(np.float32),(1,0) if False else (0,0),3)[:,0] for i in(0,1)],1)
    for i,y in enumerate(ys):
        a=np.clip((y-Y0)/40,0,1); wl,wr=eW[i]; tl,tr=wl+d[i,0]*a,wr+d[i,1]*a; x=np.arange(bx0,bx1,dtype=np.float32); u=wl+(x-tl)*(wr-wl)/(tr-tl); f=np.clip(np.minimum(x-bx0,bx1-1-x)/10,0,1); u=x*(1-f)+u*f
        M[y,bx0:bx1,0]=np.interp(u,np.arange(W),M[y,:,0])+u-x; M[y,bx0:bx1,1]=np.interp(u,np.arange(W),M[y,:,1])
np.save('reg/feet_map3.npy',M.astype(np.float32))
