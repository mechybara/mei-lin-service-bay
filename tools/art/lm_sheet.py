"""landmark sheets: seated patch (front px) beside the floating piece (state px), with labelled grids"""
from compose import *
import sys
base=np.load('out/base_clean.npy').astype(np.float32)
bg=np.array([0.06,0.055,0.075],np.float32)
PC={'faL':('limbs',(140,512,240,740)),'faR':('limbs',(706,512,802,742)),'shL':('limbs',(208,1116,308,1362)),'shR':('limbs',(634,1116,736,1362)),
 'soL':('joints',(148,256,252,414)),'soR':('joints',(686,256,788,414)),'hiL':('joints',(112,830,240,998)),'hiR':('joints',(700,830,826,998)),
 'port':('port',(694,464,932,676)),'top':('outfit',(8,340,286,564)),'skirt':('outfit',(668,376,941,545)),'sockL':('feet',(104,1155,182,1380)),'sockR':('feet',(176,1155,260,1380)),
 'shoeL':('feet',(640,1166,760,1348)),'shoeR':('feet',(752,1170,872,1350))}
def grid(im,x0,y0,s,step=10):
    im=im.copy(); h,w=im.shape[:2]
    for v in range((x0//step+1)*step,x0+int(w/s)+1,step):
        X=int((v-x0)*s); big=v%50==0; cv2.line(im,(X,0),(X,h),(90,200,255) if big else (120,110,90),1 if big else 1)
        if v%20==0: cv2.putText(im,str(v),(X+1,9),0,0.32,(255,255,0),1,cv2.LINE_AA)
    for v in range((y0//step+1)*step,y0+int(h/s)+1,step):
        Y=int((v-y0)*s); big=v%50==0; cv2.line(im,(0,Y),(w,Y),(90,200,255) if big else (120,110,90),1)
        if v%20==0: cv2.putText(im,str(v),(1,Y-1),0,0.32,(255,255,0),1,cv2.LINE_AA)
    return im
def crop(rgb,a,box,s,line=None):
    x0,y0,x1,y1=box; sl=(slice(max(0,y0*2),y1*2),slice(max(0,x0*2),x1*2)); c=rgb[sl]*a[sl][...,None]+bg*(1-a[sl][...,None]); c=(c.clip(0,1)*255).astype(np.uint8)[:,:,::-1]; c=cv2.resize(c,None,fx=s/2,fy=s/2,interpolation=cv2.INTER_CUBIC)
    m=(cv2.resize((line if line is not None else a)[sl].astype(np.float32),(c.shape[1],c.shape[0]),interpolation=cv2.INTER_LINEAR)>0.5).astype(np.uint8); g=grid(c,x0,y0,s); g=cv2.addWeighted(c,0.55,g,0.45,0)
    cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); cv2.drawContours(g,cs,-1,(60,255,60),1); return g
def seated(k):
    if k in('top','skirt'): w=np.load(f'out/worn_{k}.npy').astype(np.float32); return w[...,:3],w[...,3],None
    if k[:4] in('sock','shoe'): w=np.load(f'out/worn_{"fullsock" if k[:4]=="sock" else "shoe"}{k[4]}.npy').astype(np.float32); return w[...,:3],w[...,3],None
    return base[...,:3],base[...,3],np.load(f'out/shellmask_{k}.npy').astype(np.float32)
if __name__=='__main__':
    for grp,ks,s in (('A',('faL','faR'),4.0),('B',('shL','shR'),3.6),('C',('soL','soR'),5.6),('D',('hiL','hiR'),5.2),('E',('port',),4.0),('F',('top',),3.6),('G',('skirt',),3.6),('H',('sockL','sockR'),3.4),('I',('shoeL','shoeR'),4.6)):
        row=[]
        for k in ks:
            rgb,a,l=seated(k); m=(a if l is None else l)>0.3; ys,xs=np.where(m); b=(xs.min()//2-8,ys.min()//2-8,xs.max()//2+10,ys.max()//2+10); row.append(crop(rgb,a,b,s,l)); n,bb=PC[k]; row.append(crop(fg(n),alpha2(n),bb,s))
        h=max(r.shape[0] for r in row); v=np.concatenate([np.pad(r,((0,h-r.shape[0]),(0,8),(0,0))) for r in row],1); cv2.imwrite(f'view/lm_{grp}.png',v); print(grp,v.shape)
