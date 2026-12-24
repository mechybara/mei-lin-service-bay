import cv2,numpy as np
from scipy import ndimage as ndi
out={}
for n in ('limbs','joints','port','outfit','feet'):
    m=np.load(f'matte/{n}.npy'); l,k=ndi.label(m>0.5); s=ndi.sum(m>0.5,l,range(1,k+1)); 
    for i in np.argsort(-s)[:8]:
        if s[i]<800: continue
        ys,xs=np.where(l==i+1); print(n,i+1,'area',int(s[i]),'bbox',xs.min(),ys.min(),xs.max()+1,ys.max()+1); out[(n,i+1)]=(xs.min(),ys.min(),xs.max()+1,ys.max()+1)
tiles=[]
for (n,i),(x0,y0,x1,y1) in out.items():
    if (y1-y0)>900: continue
    im=cv2.imread(f'src/{n}.png'); m=np.load(f'matte/{n}.npy'); p=8; c=im[max(0,y0-p):y1+p,max(0,x0-p):x1+p].astype(np.float32); a=m[max(0,y0-p):y1+p,max(0,x0-p):x1+p,None]; bg=np.array([18,16,14],np.float32); v=c*a+bg*(1-a); s=min(430/v.shape[0],400/v.shape[1]); v=cv2.resize(v,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC).clip(0,255).astype(np.uint8)
    v=cv2.copyMakeBorder(v,0,440-v.shape[0],0,6,cv2.BORDER_CONSTANT); cv2.putText(v,f'{n}{i} x{s:.2f}',(3,434),0,0.42,(0,255,255),1); tiles.append(v)
rows=[];cur=[];w=0
for t in tiles:
    if w+t.shape[1]>1700: rows.append(np.concatenate(cur,1)); cur=[];w=0
    cur.append(t); w+=t.shape[1]
rows.append(np.concatenate(cur,1)); W=max(r.shape[1] for r in rows); cv2.imwrite('view/pieces.png',np.concatenate([np.pad(r,((0,0),(0,W-r.shape[1]),(0,0))) for r in rows],0)); print(len(tiles),W)
