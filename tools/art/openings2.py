"""rims, holes and extended interiors for the nine openings, in the front frame at K=2"""
from compose import *
from scipy.ndimage import gaussian_filter1d
fr=dict(np.load('mask/front_polys.npz'))
OUT={ # outer cut line of each removable shell (front px); sides run past the silhouette and are clipped by the body matte
 'faL':[(252,520),(275,518.5),(290,517),(305,517.5),(318,521.5),(330,528),(352,537),(345,600),(300,700),(282,752),(266,746),(250,743.5),(236,742),(216,741),(222,690),(236,600)],
 'faR':[(590,540),(606,533),(620,525),(634,519),(648,518),(662,519),(690,521),(702,600),(716,690),(722,742),(702,742),(688,743.5),(672,746),(656,752),(636,700),(596,600)],
 'shL':[(330,1119),(352,1119),(365,1118.5),(385,1121),(405,1122.5),(425,1124),(440,1124.5),(465,1124),(466,1240),(456,1351),(340,1351),(322,1240)],
 'shR':[(476,1125),(500,1124.5),(515,1123.5),(540,1122.5),(560,1121),(578,1118.5),(592,1119),(620,1119),(622,1240),(600,1351),(486,1351),(476,1240)],
}
def inner(k):
    p=fr[k].copy()
    if k=='soR': # the art's inner edge is a cut sleeve; pull it in to leave a skin rim beside the strap
        c=p.copy(); y=p[:,1]; edge=np.interp(y,[284,300,320,340,357,372,386,394],[596.5,597.5,599.5,602.5,608,614,620,623]); left=(p[:,0]<edge); p[left,0]=edge[left]; p=np.stack([gaussian_filter1d(p[:,i],2.2,mode='wrap') for i in(0,1)],1)
    if k in('hiL','hiR'): # keep a visible lip at the silhouette
        base=np.load('out/base_clean.npy',mmap_mode='r')[...,3].astype(np.float32); d=distance_transform_edt(base>0.5)/K; g=np.stack(np.gradient(G(d,3)),2)*K
        for _ in range(12):
            x,y=(p[:,0]+.5)*K-.5,(p[:,1]+.5)*K-.5; v=d[y.round().astype(int),x.round().astype(int)]; gg=g[y.round().astype(int),x.round().astype(int)]; n=np.linalg.norm(gg,axis=1)+1e-6; m=np.clip(2.6-v,0,1)*0.6; p[:,0]+=gg[:,1]/n*m; p[:,1]+=gg[:,0]/n*m
        p=np.stack([gaussian_filter1d(p[:,i],1.5,mode='wrap') for i in(0,1)],1)
    return p
if __name__=='__main__':
    B=np.load('out/base_clean.npy').astype(np.float32); base,aB=B[...,:3],B[...,3]; P={n:warp(n) for n in('limbs','joints','port')}
    L=P['limbs'][0]
    for c in((297,516),(637,515.5)): L=stamp(L,c,8.5,(0,-22))
    for c in((402,1354.5),(540,1354.5)): L=stamp(L,c,7.5,(17,0))
    P['limbs']=(L,P['limbs'][1]); S=np.load('out/worn_skirt.npy')[...,3].astype(np.float32); Sk=G(dil(S>0.7,5),1.5); In={}
    flat=base.copy(); near=np.zeros((H*K,W*K),np.float32); hole=np.zeros((H*K,W*K),np.float32); meta={}
    for k,n in STATE.items():
        Wc,Wa=P[n]; p=inner(k); In[k]=p; h=poly(p); 
        if k in OUT: o=poly(np.array(OUT[k],float))
        else:
            r={'port':9.5,'hiL':8.5,'hiR':8.5,'soL':7.5,'soR':7.5}[k]; o=np.clip(G(dil(h,int(r*K)),1.0),0,1)
        o=np.clip(o,0,1)*(aB>0.02)
        f=2.0*K if k[:2] in('fa','sh') else 1.6*K; dd=distance_transform_edt((o>0.5)|(aB<0.5)); w=ss(0,2.2*f,dd)*(o>0.5)
        w=np.maximum(w,h)
        tr=((Wa>0.96)&(aB>0.96)).astype(np.float32)*(1-(Sk>0.3))
        if k=='soR': tr*=(Y1>385)|((X1>640)); 
        if k=='soL': tr*=(X1<322)
        m=membrane(base,Wc,(o>0.5).astype(np.float32),tr,band=int(9*K),s=4*K,lim=0.12)
        fade=1-h[...,None]*0.75; C=np.clip(Wc+m*fade,0,1)
        if n!='limbs': w=np.where(h>0.5,w,w*(1-Sk))
        if k=='soR': # left of the art's own cut edge there is only sleeve: keep base skin there and paint the lip
            art=poly(fr[k]); lx=(X1<632)&(Y1>280); keep=G(((art>0.5)|~lx).astype(np.float32),1.2); side=np.interp(Y1[:,0],[284,300,320,340,357,372,386,394],[596.5,597.5,599.5,602.5,608,614,620,623]); d=side[:,None]-X1; z=(d>-6)&(d<14)&(Y1>283)&(Y1<393)
            C=np.where(z[...,None],base,C); w=np.where(z,np.maximum(w*0,0),w); w=np.maximum(w,h)
            dh=distance_transform_edt(h<0.5)/K; lip=np.exp(-((dh-1.5)/0.9)**2)*z; core=np.exp(-(dh/0.7)**2)*z; C=np.where(z[...,None],np.clip(base*(1+0.16*lip[...,None])*(1-0.55*core[...,None]),0,1),C); w=np.where(z&(dh<5.5),ss(5.5,3.0,dh),w); w=np.maximum(w,h)
        np.save(f'out/rim_{k}.npy',np.dstack([C,w,h]).astype(np.float16)); np.save(f'out/shellmask_{k}.npy',(o*np.clip(aB,0,1)).astype(np.float16))
        # interior extended past the cut by mirroring about the edge
        ins=(h>0.5); dist,(iy,ix)=distance_transform_edt(~ero(ins.astype(np.float32),3).astype(bool),return_indices=True); mx=np.where(dist>0,2*ix-X2,X2).astype(np.float32); my=np.where(dist>0,2*iy-Y2,Y2).astype(np.float32); Ie=cv2.remap(Wc,mx,my,cv2.INTER_LINEAR); fall=np.exp(-np.maximum(dist-2,0)/(16*K))*(1-0.35*ss(0,10*K,dist)); Ie=Ie*fall[...,None]
        ys,xs=np.where(dist<34*K); bb=[int(xs.min()),int(ys.min()),int(xs.max())+1,int(ys.max())+1]; np.save(f'out/int_{k}.npy',np.dstack([Ie,ss(34*K,30*K,dist)])[bb[1]:bb[3],bb[0]:bb[2]].astype(np.float16)); meta[k]=bb
        flat=flat*(1-w[...,None])+np.where((h>0.5)[...,None],Wc,C)*w[...,None]; hole=np.maximum(hole,h); near=np.maximum(near,dil(o,8)); print(k,bb,flush=True)
    solid=ero((aB>0.95).astype(np.float32),2); hairz=(Y1<480)&(X1>292)&(X1<600); t=(1-solid)*near*(~hairz); fill=pushpull(flat,solid); flat=flat*(1-t[...,None])+fill*t[...,None]
    np.save('out/flat.npy',np.dstack([np.clip(flat,0,1),hole]).astype(np.float16)); np.savez('mask/inner_front.npz',**In); np.savez('out/int_bbox.npz',**{k:np.array(v) for k,v in meta.items()})
    dk=np.array([0.05,0.055,0.07],np.float32); q=flat*aB[...,None]+dk*(1-aB[...,None]); cv2.imwrite('view/c_open.png',(cv2.resize(q,None,fx=0.5,fy=0.5,interpolation=cv2.INTER_AREA)*255).clip(0,255).astype(np.uint8)[:,:,::-1])
    c=lambda x0,y0,x1,y1,s:cv2.resize((np.clip(q[y0*2:y1*2,x0*2:x1*2],0,1)*255).astype(np.uint8)[:,:,::-1],None,fx=s/2,fy=s/2,interpolation=cv2.INTER_CUBIC)
    cv2.imwrite('view/o1.png',np.concatenate([c(265,255,405,405,3.6),c(565,255,705,405,3.6)],1)); cv2.imwrite('view/o2.png',np.concatenate([c(205,500,365,760,2.6),c(580,500,740,760,2.6)],1)); cv2.imwrite('view/o3.png',c(320,1090,620,1390,3)); cv2.imwrite('view/o4.png',c(280,760,660,940,2.6)); cv2.imwrite('view/o5.png',c(335,490,625,700,3.4))
