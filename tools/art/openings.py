"""Inner boundary of each opening: hand-placed control polygon (state px, 1x) snapped to the dark->skin edge."""
import numpy as np, cv2
from scipy.ndimage import map_coordinates, gaussian_filter1d
P={
'faL':('limbs',[(276,531),(285,528),(296,530),(308,534),(318,540),(318,552),(316,565),(313,580),(308,592),(303,603),(297,617),(291,630),(285,643),(279,657),(273,670),(268,685),(264,700),(260,714),(258,725),(250,721),(240,717),(229,714),(230,703),(234,690),(238,675),(240,660),(242,645),(244,630),(247,615),(250,603),(254,590),(258,578),(262,565),(267,550),(271,540)]),
'faR':('limbs',[(672,530),(674,538),(678,553),(683,570),(688,585),(692,600),(695,615),(698,630),(700,645),(702,660),(705,675),(708,690),(712,705),(713,715),(705,717),(695,721),(686,726),(683,718),(680,706),(676,692),(672,678),(667,664),(661,650),(654,637),(648,623),(641,610),(635,597),(629,583),(625,568),(622,555),(621,544),(628,538),(640,533),(655,529),(664,528)]),
'shL':('limbs',[(368,1124),(380,1127),(395,1129),(410,1130),(425,1130),(434,1129),(433,1145),(433,1160),(434,1175),(436,1190),(438,1205),(437,1220),(435,1235),(433,1250),(430,1265),(428,1280),(426,1295),(425,1310),(424,1325),(423,1342),(410,1343),(395,1344),(379,1344),(377,1330),(374,1315),(371,1300),(366,1285),(362,1270),(359,1255),(357,1240),(356,1225),(355,1210),(356,1195),(358,1180),(360,1165),(363,1150),(366,1135)]),
'shR':('limbs',[(504,1129),(515,1130),(530,1130),(545,1129),(560,1127),(572,1124),(574,1135),(577,1150),(580,1165),(582,1180),(584,1195),(585,1210),(584,1225),(583,1240),(581,1255),(578,1270),(574,1285),(569,1300),(566,1315),(563,1330),(561,1344),(545,1344),(530,1344),(514,1343),(514,1325),(513,1310),(512,1295),(510,1280),(508,1265),(505,1250),(503,1235),(501,1220),(501,1205),(503,1190),(504,1175),(505,1160),(505,1145)]),
'soL':('joints',[(326,285),(327,295),(327,310),(327,325),(326,340),(324,350),(320,357),(312,365),(306,375),(304,385),(303,391),(295,389),(285,385),(275,380),(266,376),(266,368),(266,355),(267,342),(269,330),(271,319),(275,310),(281,302),(289,296),(298,291),(308,288),(318,286)]),
'soR':('joints',[(605,286),(615,285),(625,287),(635,291),(645,297),(653,304),(660,313),(664,323),(667,335),(668,350),(668,365),(668,376),(660,380),(650,384),(640,388),(631,392),(627,380),(622,368),(615,355),(612,345),(609,330),(607,315),(606,300)]),
'hiL':('joints',[(297,801),(305,802),(315,803),(325,805),(337,809),(347,815),(356,822),(364,831),(371,842),(377,853),(382,865),(387,878),(391,893),(380,895),(365,898),(350,902),(335,907),(322,912),(312,917),(309,905),(305,892),(301,880),(297,870),(293,860),(291,845),(291,830),(292,815),(295,805)]),
'hiR':('joints',[(641,801),(644,804),(646,812),(649,825),(650,840),(649,853),(645,866),(640,878),(635,890),(631,903),(627,916),(617,911),(605,907),(590,902),(575,898),(560,895),(549,893),(553,880),(558,866),(564,853),(570,842),(577,832),(586,822),(595,815),(605,810),(618,805),(630,802)]),
'port':('port',[(395,526),(410,523),(430,520.5),(450,519),(475,518),(500,519),(520,520.5),(545,523),(560,526),(566,530),(568,540),(571,555),(576,570),(583,587),(590,602),(596,617),(590,625),(580,634),(565,644),(550,650),(535,655.5),(515,660),(495,662.5),(475,663),(455,661.5),(435,658.5),(415,654),(395,646),(380,638),(365,628),(357,619),(362,607),(370,592),(378,575),(384,560),(387,545),(389,535)]),
}
# segments that border hair / fabric rather than a skin rim: keep the traced line there
FREE={'soL':[(326,285),(303,391)],'soR':[(631,392),(605,286)]}
def resample(p,step=1.0):
    p=np.asarray(p,np.float64); q=np.vstack([p,p[:1]]); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]
    n=int(d[-1]/step); t=np.linspace(0,d[-1],n,endpoint=False); return np.stack([np.interp(t,d,q[:,0]),np.interp(t,d,q[:,1])],1)
def skinness(im):
    """1 on lit skin, 0 on interior. im RGB 0..1"""
    lab=cv2.cvtColor(im.astype(np.float32),cv2.COLOR_RGB2LAB); L,a,b=lab[...,0],lab[...,1],lab[...,2]
    s=1/(1+np.exp(-(L-46)/4.0)); w=1/(1+np.exp(-((a+b)-17)/2.5)); hu=np.exp(-((np.degrees(np.arctan2(b,a))-50)/26)**2)
    return s*w*hu
def snap(k,reach=6.0):
    n,p=P[k]; im=cv2.imread(f'src/{n}.png')[:,:,::-1].astype(np.float32)/255; sk=cv2.GaussianBlur(skinness(im),(0,0),0.6)
    c=resample(p,1.0); N=len(c)
    cs=np.stack([gaussian_filter1d(c[:,i],2.5,mode='wrap') for i in(0,1)],1)
    t=np.roll(cs,-2,0)-np.roll(cs,2,0); t/=np.linalg.norm(t,axis=1,keepdims=True)+1e-9; nr=np.stack([t[:,1],-t[:,0]],1)
    if cv2.contourArea(c.astype(np.float32),oriented=True)<0: nr=-nr
    ctr=c.mean(0)
    if np.mean(np.sum((c-ctr)*nr,1))<0: nr=-nr
    o=np.arange(-reach,reach+0.01,0.5); prof=np.stack([map_coordinates(sk,[c[:,1]+nr[:,1]*d,c[:,0]+nr[:,0]*d],order=1,mode='nearest') for d in o],1)
    # step edge score: low inside, high outside, dynamic programming keeps the offset smooth along the contour
    k5=np.ones(5)/5; ins=np.stack([np.convolve(np.pad(r,(5,0),mode='edge'),k5,'valid')[:len(o)] for r in prof]); outs=np.stack([np.convolve(np.pad(r,(0,5),mode='edge'),k5,'valid')[1:len(o)+1] for r in prof])
    sc=outs-ins-0.012*np.abs(o)[None]
    free=np.zeros(N,bool)
    if k in FREE:
        a,b=[int(np.argmin(np.linalg.norm(c-np.array(q),axis=1))) for q in FREE[k]]
        idx=np.arange(a,b+1) if a<=b else np.r_[np.arange(a,N),np.arange(0,b+1)]; free[idx]=True
    sc[free]=-0.05*np.abs(o)[None]
    M=len(o); best=None; lam=0.10
    D=lam*np.abs(np.arange(M)[:,None]-np.arange(M)[None]); D[np.abs(np.arange(M)[:,None]-np.arange(M)[None])>2]=9
    S=np.concatenate([sc,sc],0); acc=S[0].copy(); bp=np.zeros((len(S),M),int)
    for i in range(1,len(S)):
        q=acc[None]-D; bp[i]=q.argmax(1); acc=q.max(1)+S[i]
    j=int(acc.argmax()); path=np.zeros(len(S),int)
    for i in range(len(S)-1,-1,-1): path[i]=j; j=bp[i,j]
    off=o[path[N//2:N//2+N]]; off=np.roll(off,N//2); off=gaussian_filter1d(off,2.0,mode='wrap')
    r=c+nr*off[:,None]; r=np.stack([gaussian_filter1d(r[:,i],1.2,mode='wrap') for i in(0,1)],1)
    return n,r,nr,free,off
def raster(poly,shape,s=2,ss=4):
    H,W=shape; m=np.zeros((H*s,W*s),np.uint8); x0,y0=np.floor(poly.min(0)-3).astype(int); x1,y1=np.ceil(poly.max(0)+3).astype(int); w,h=x1-x0,y1-y0
    b=np.zeros((h*s*ss,w*s*ss),np.uint8); cv2.fillPoly(b,[np.round((poly+0.5-[x0,y0])*s*ss*16-8).astype(np.int32)],255,cv2.LINE_AA,4)
    m[y0*s:y1*s,x0*s:x1*s]=cv2.resize(b,(w*s,h*s),interpolation=cv2.INTER_AREA); return m.astype(np.float32)/255
if __name__=='__main__':
    vs=[]; save={}
    for k in P:
        n,r,nr,free,off=snap(k); save[k]=r; save[k+'_free']=free; im=cv2.imread(f'src/{n}.png'); m=raster(r,im.shape[:2])
        sam=np.load(f'mask/open_{k}.npy')>0.5; iou=((m>0.5)&sam).sum()/((m>0.5)|sam).sum()
        print(k,'snap offset mean/max',off.mean().round(2),np.abs(off).max().round(2),'IoU vs SAM',round(float(iou),3))
        x0,y0=np.maximum(r.min(0)-22,0).astype(int); x1,y1=(r.max(0)+22).astype(int); sc=min(520/(y1-y0),520/(x1-x0)); v=cv2.resize(im[y0:y1,x0:x1],None,fx=sc,fy=sc,interpolation=cv2.INTER_CUBIC)
        cv2.polylines(v,[np.round((r+0.5-[x0,y0])*sc*16).astype(np.int32)],True,(0,255,0),1,cv2.LINE_AA,4); vs.append(cv2.copyMakeBorder(v,0,520-v.shape[0] if v.shape[0]<520 else 0,0,6,cv2.BORDER_CONSTANT))
    np.savez('mask/inner_polys.npz',**save)
    A=np.concatenate([v[:520] for v in vs[:5]],1); B=np.concatenate([v[:520] for v in vs[5:]],1); w=max(A.shape[1],B.shape[1]); p=lambda q:np.pad(q,((0,0),(0,w-q.shape[1]),(0,0))); cv2.imwrite('view/snap.png',np.concatenate([p(A),p(B)],0))
