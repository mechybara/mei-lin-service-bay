"""the sheer top continues under the hair: her left sleeve and side come from the visible right side, mirrored through a fitted
mapping and colour-matched to the fabric that can be seen; every trace of hair is removed from the layer"""
from compose import *
T=np.load('out/worn_top1.npy').astype(np.float32); Hd=np.load('out/layer_head.npy').astype(np.float32)[...,3]; B=np.load('out/layer_body2.npy').astype(np.float32)
side=poly([(394,338),(406,338),(404,372),(396,420),(396,520),(372,501),(364,482),(356,452),(350,424),(346,396),(352,392),(372,362)])*(Y1<498.5-(X1-376)*0.26)
# where strands covered the side of the top and the hair layer has none, the fabric is filled in as well
Ed=np.load('out/top_edge.npy').astype(np.float32)[...,0]; strip=G(((side>.5)&(Ed<.6)&(X1<430)&(Y1>345)&(Y1<472)).astype(np.float32),1.0)
hid=np.maximum(G(dil(Hd>0.05,3),1.2),strip); vis=1-hid; np.save('out/top_edge2.npy',np.dstack([Ed,hid]).astype(np.float16))
# clean fabric on her right: refill the few px the hair hides at the strap
kr=((vis>0.97)&(X1>545)&(T[...,3]>0.02)).astype(np.float32); R=pushpull(T,G(kr,0.8)*kr)
# x: neckline 569<->401, sleeve 663<->276; y: shoulders level within 2 px
xl=[262,276,298,330,383,396,401,430]; xr=[673.5,663,646.5,622,588,575.5,569,540]
mx=np.interp(X1[0],xl,xr)[None].repeat(H*K,0); my=Y1+np.interp(X1[0],[276,320,348,401],[3,2,0.5,0])[None]
M=cv2.remap(R,((mx+.5)*K-.5).astype(np.float32),((my+.5)*K-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); M[...,3]=np.clip(M[...,3],0,1)
sleeve=poly([(258,250),(408,236),(406,300),(400,328),(392,342),(372,362),(352,392),(346,396),(334,392.5),(318,388),(296,378),(268,368),(262,330)])
# chest side: extend the visible fabric sideways
kv=((vis>0.97)&(X1<470)&(X1>352)&(Y1>330)&(T[...,3]>0.25)).astype(np.float32); C=pushpull(T,G(kv,1.0)*kv)
fab=np.maximum(sleeve,side); q=(sleeve/(sleeve+side+1e-4))[...,None]; q=np.stack([G(q[...,0],2.5)]*4,2); F=M*q+C*(1-q); bz=(B[...,3])
left=(X1<470).astype(np.float32); F[...,3]*=G(fab,0.7)
# match low frequencies to the visible fabric around the hidden area
tv=((vis>0.97)&(fab>0.9)&(T[...,3]>0.2)).astype(np.float32); d=(T-F)*tv[...,None]; g=G(tv,7); d=np.stack([G(d[...,i],7) for i in range(4)],2)/(g[...,None]+1e-3); d=pushpull(d,np.clip(g*3,0,1)*(g>0.05)); F[...,:3]=np.clip(F[...,:3]+np.clip(d[...,:3],-.12,.12),0,1); F[...,3]=np.clip(F[...,3]+np.clip(d[...,3],-.10,.10)*G(fab,.7),0,1)
w=(hid*left)[...,None]; N=T*(1-w)+F*w
# right side under the hair
fr=poly([(560,262),(572,258),(606,276),(640,286),(640,300),(590,300),(570,300)]); wr=(hid*(X1>=470))[...,None]; Rr=R.copy(); Rr[...,3]=R[...,3]*G(fr,0.8); N=N*(1-wr)+Rr*wr
N[...,3]*=np.clip(ss(0.0,0.55,G(dil(bz>0.5,3),0.9)),0,1); 
# loose specks away from the garment
n,l,st,_=cv2.connectedComponentsWithStats((N[...,3]>0.06).astype(np.uint8)); kp=np.zeros(n,bool); kp[1:]=st[1:,4]>6000; N[...,3]*=G(dil(kp[l].astype(np.float32),3),0.7)
np.save('out/worn_top2.npy',N.clip(0,1).astype(np.float16)); print('islands kept',int(kp.sum()))
