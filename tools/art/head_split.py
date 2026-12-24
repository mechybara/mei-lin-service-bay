"""split the clean base plate into a head+hair layer and a completed body behind it"""
import sys
from compose import *
def despeck(q):
    q=np.clip(q,0,1).astype(np.float32); m=cv2.medianBlur(q,5); q=np.where(np.abs(q-m)>0.10,m,q); return np.clip((q-0.07)/0.93,0,1)
def harmonic(C,ok,box=(250,100,660,520)):
    """membrane fill at 1x: continuous with every trusted pixel around the hole"""
    import scipy.sparse as sp, scipy.sparse.linalg as sl
    x0,y0,x1,y1=box; o=cv2.resize(ok,(W,H),interpolation=cv2.INTER_AREA)[y0:y1,x0:x1]; c=cv2.resize(C*ok[...,None],(W,H),interpolation=cv2.INTER_AREA)[y0:y1,x0:x1]/np.maximum(o,1e-3)[...,None]; k=o>0.97; h,w=k.shape; idx=-np.ones((h,w),int); u=~k; idx[u]=np.arange(u.sum()); ys,xs=np.where(u); n=len(ys); r=[];cc=[];v=[];b=np.zeros((n,3)); deg=np.zeros(n)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)):
        yy_,xx_=ys+dy,xs+dx; ins=(yy_>=0)&(yy_<h)&(xx_>=0)&(xx_<w); i=np.arange(n)[ins]; Yq,Xq=yy_[ins],xx_[ins]; deg[i]+=1; un=idx[Yq,Xq]>=0; r.append(i[un]); cc.append(idx[Yq,Xq][un]); v.append(-np.ones(un.sum())); np.add.at(b,i[~un],c[Yq[~un],Xq[~un]])
    M=sp.csc_matrix((np.r_[np.concatenate(v),deg+1e-5],(np.r_[np.concatenate(r),np.arange(n)],np.r_[np.concatenate(cc),np.arange(n)])),shape=(n,n)); f=sl.splu(M); X=np.stack([f.solve(b[:,j]) for j in range(3)],1); q=c.copy(); q[u]=X; out=C.copy(); up=cv2.resize(q.astype(np.float32),None,fx=K,fy=K,interpolation=cv2.INTER_CUBIC); full=pushpull(C,ok); full[y0*K:y1*K,x0*K:x1*K]=up; return full
if __name__=='__main__' and sys.argv[1:]==['seg']:
    import sam_lib as S
    g=cv2.imread('view/base_grey.png'); g1=cv2.resize(g,(W,H),interpolation=cv2.INTER_AREA); cv2.imwrite('view/base_grey1.png',g1); P='view/base_grey1.png'
    crop=(250,0,670,500)
    m1,s1=S.seg('x',crop,[(470,40),(470,160),(350,250),(360,330),(330,420),(580,200),(590,250),(470,185),(400,120)],[(480,235),(500,300),(440,380),(620,330),(290,330),(280,400),(300,460),(400,460),(560,380),(530,290)],None,path=P); print('head+hair',s1,(m1>.5).sum())
    m2,s2=S.seg('x',(400,60,570,240),[(470,130),(470,185),(500,170),(440,170)],[(480,235),(420,215),(555,160),(415,110),(480,75)],None,path=P); print('face',s2,(m2>.5).sum())
    np.save('mask/head_sam.npy',m1.astype(np.float32)); np.save('mask/face_sam.npy',m2.astype(np.float32))
    v=g.astype(np.float32); h,w=v.shape[:2]
    for m,c in((m1[:h,:w],(0,255,0)),(m2[:h,:w],(0,200,255))):
        cs,_=cv2.findContours((m>0.5).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); v=v.astype(np.uint8).copy(); cv2.drawContours(v,cs,-1,c,2)
    cv2.imwrite('view/hs.png',cv2.resize(v[0:1000,500:1340],None,fx=1.0,fy=1.0,interpolation=cv2.INTER_AREA))
if __name__=='__main__' and sys.argv[1:]==['split']:
    from pymatting import estimate_alpha_cf
    B0=np.load('out/base_clean.npy').astype(np.float32); C,A=np.clip(B0[...,:3],0,1),np.clip(B0[...,3],0,1); h,w=A.shape
    hs=np.load('mask/head_sam.npy')[:h,:w]; fs=np.load('mask/face_sam.npy')[:h,:w]; Lm=lum(C); sat=(C.max(2)-C.min(2))/(C.max(2)+1e-3); hsv=cv2.cvtColor(C,cv2.COLOR_RGB2HSV)
    # solid core: face and hair, holes closed
    face=cv2.morphologyEx((fs>0.5).astype(np.uint8),cv2.MORPH_CLOSE,E(9)); core=np.maximum((hs>0.5).astype(np.uint8),face); core=cv2.morphologyEx(core,cv2.MORPH_CLOSE,E(7)); n,l,st,_=cv2.connectedComponentsWithStats(1-core)
    for i in range(1,n):
        if st[i,4]<9000 and st[i,1]<470: core[l==i]=1
    n,l,st,_=cv2.connectedComponentsWithStats(core); core=(l==1+int(np.argmax(st[1:,4]))).astype(np.uint8)
    red=((hsv[...,0]<12)|(hsv[...,0]>340))&(hsv[...,1]>0.62)&(C[...,0]>0.28); red=cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_OPEN,E(3)); red=cv2.morphologyEx(red,cv2.MORPH_CLOSE,E(11)); red=(red>0)&(Y1>268)
    # where strands may be: her right side over shoulder, arm and chest; her left side beside the neck
    zone=poly([(360,120),(330,170),(300,210),(262,250),(258,330),(262,430),(300,505),(352,512),(376,480),(372,430),(376,380),(392,342),(424,318),(446,292),(452,262),(446,225),(438,200),(420,190)])>0.5
    zoneR=poly([(552,150),(545,190),(549,215),(560,240),(585,262),(600,272),(625,280),(640,240),(620,170),(590,120)])>0.5
    hairish=(Lm<0.30)&~red
    fg_=(cv2.erode(core,E(7))>0)&~red&((Lm<0.42)|(face>0)|~(zone|zoneR)|(cv2.erode(core,E(24))>0)); fg_|=(face>0)&(cv2.erode(face,E(3))>0); fg_|=hairish&zone&(cv2.erode(core,E(3))>0)
    far=cv2.dilate(np.maximum(core,(zone|zoneR).astype(np.uint8)),E(5))==0; bgm=far|(red&(cv2.dilate(core,E(3))==0))
    # smooth bright skin well away from the core is never hair
    tex=G(np.abs(Lm-G(Lm,3)),4); skin=(Lm>0.56)&(tex<0.010)&(cv2.dilate(core,E(8))==0); bgm|=skin&(zone|zoneR)
    bgm|=((X1>302)&(X1<319.5)&(Y1>428.5)&(Y1<465)); fg_&=~bgm
    tri=np.full((h,w),0.5,np.float64); tri[fg_]=1; tri[bgm]=0
    sl=(slice(0,530*2),slice(240*2,690*2)); g=np.array([0.55,0.56,0.58],np.float32); I=C*A[...,None]+g*(1-A[...,None])
    import time; t=time.time(); al=estimate_alpha_cf(I[sl].astype(np.float64),tri[sl],laplacian_kwargs=dict(epsilon=1e-6)); print('closed form',round(time.time()-t),'s',flush=True)
    a=np.zeros((h,w),np.float32); a[sl]=al.clip(0,1); a=ss(0.06,0.94,a)
    # jaw: a clean cut along the face contour, skin against skin has no colour cue
    jaw=(Y1>172)&(Y1<236)&(X1>430)&(X1<556)&(cv2.dilate(face,E(14))>0); fsm=G(face.astype(np.float32),2.0); ja=ss(0.34,0.66,fsm); hairnear=(Lm<0.33)&(cv2.dilate(face,E(2))==0); jaw&=~cv2.dilate(hairnear.astype(np.uint8),E(4)).astype(bool)
    jm=G(jaw.astype(np.float32),1.5); a=a*(1-jm)+ja*jm; a=np.maximum(a,ero(core.astype(np.float32),26)*(Y1<330)); a=np.minimum(a,1)*(A>0.004)
    np.save('mask/head_alpha.npy',a.astype(np.float32)); np.save('mask/head_tri.npy',tri.astype(np.float32))
    c=(slice(0,1060),slice(480,1380)); v=np.concatenate([tri[c].astype(np.float32),a[c]],1); cv2.imwrite('view/ha.png',cv2.resize((v*255).astype(np.uint8),None,fx=0.62,fy=0.62,interpolation=cv2.INTER_AREA))

if __name__=='__main__' and sys.argv[1:]==['fill']:
    B0=np.load('out/base_clean.npy').astype(np.float32); C,A=np.clip(B0[...,:3],0,1),np.clip(B0[...,3],0,1); h,w=A.shape; a=np.load('mask/head_alpha.npy'); fs=np.load('mask/face_sam.npy')[:h,:w]; Lm=lum(C)
    hsv=cv2.cvtColor(C,cv2.COLOR_RGB2HSV); red=((hsv[...,0]<12)|(hsv[...,0]>340))&(hsv[...,1]>0.62)&(C[...,0]>0.28); red=cv2.morphologyEx(red.astype(np.uint8),cv2.MORPH_OPEN,E(3)); red=cv2.morphologyEx(red,cv2.MORPH_CLOSE,E(11))
    # ---- outline of the body where hair and jaw hide it
    P=poly([(436,168),(547,168),(551,205),(556,228),(564,246),(576,262),(590,271.5),(606,278.6),(620,281.8),(633.6,289),(640,295),(640,330),(560,420),(420,470),(368,470),(357,447),(349,468),(285.4,468),(284.8,391),(285.6,343),(287.6,322.5),(290,312),(295.8,300),(303.4,291.2),(312,282.6),(324.4,277.6),(334,275),(352,270),(376,262),(400,252),(418,240),(428,218),(432,190)])
    gap=poly([(357,449),(348,478),(344,512),(371,512),(367,478)])
    near=G(dil(a>0.02,5),2.0); Ab=A*(1-near)+P*near; Ab=np.where((Y1>452)&(near>0.01),np.where(P>0.5,P,(A*(1-gap)*(1-np.clip(a*1.4,0,1)*(G(gap,3)>0.02)))),Ab); 
    arm=(Y1>440)&(X1<349)&(X1>262); tor=(Y1>440)&(X1>366); Ab=np.where((Y1>452)&(arm|tor)&(A>0.5),np.maximum(Ab,1.0*(A>0.5)),Ab); Ab=G(Ab,0.7)*np.where(near>0.01,1,0)+A*np.where(near>0.01,0,1); Ab=np.clip(Ab,0,1); Ab=np.where((X1<300)&(Y1>296)&(Y1<452),np.maximum(A*(1-np.clip(a*1.5,0,1)*(1-ss(286,283,X1)*(Y1>340))),P*(A>0.05)),Ab)
    n,l,st,_=cv2.connectedComponentsWithStats((Ab>0.3).astype(np.uint8)); Ab=Ab*G(dil((l==1+int(np.argmax(st[1:,4]))).astype(np.float32),4),1.5)
    # ---- colour behind: skin and cup filled separately so red never bleeds into skin
    bad=dil(a>0.012,6)+dil((Lm<0.36)&(red==0)&(near>0.1),3); ok=((bad<0.5)&(A>0.97)).astype(np.float32)
    cup=poly([(362,474),(352,452),(346,425),(348,395),(356,368),(368,346),(380,330),(388,300),(392,276),(399,276),(394,310),(392,338),(400,352),(470,452),(470,474)]); cup=G(cup,1.6)
    okr=ok*(ero(red,4)>0.5); oks=ok*(1-dil(red,7))*(Lm>0.40); fr_,fs_=harmonic(C,okr),harmonic(C,oks); F=fs_*(1-cup[...,None])+fr_*cup[...,None]
    d=distance_transform_edt(a>0.35)/K; sh=1-0.42*ss(0,34,d); sh=np.where(Y1<262,sh*(1-0.18*ss(262,190,Y1)),sh); F=F*sh[...,None]*(1-0.10*ss(0,10,d))[...,None]
    m=np.clip(G(dil(a>0.012,6),2.2),0,1); m=np.maximum(m,(a>0.004)*1.0); Bc=C*(1-m[...,None])+F*m[...,None]
    # ---- head colour: solve so that head over body gives back the plate exactly
    I=C*A[...,None]; Fh0=pushpull(np.clip(C,0,1),((a>0.97)&(A>0.97)).astype(np.float32)*(ero((a>0.97).astype(np.float32),2)))
    D=Fh0-Bc; dd=(D**2).sum(2); as_=despeck(((I-Bc*Ab[...,None])*(Fh0*1.0-Bc*Ab[...,None])).sum(2)/(((Fh0-Bc*Ab[...,None])**2).sum(2)+1e-4)); tw=ss(0.05,0.16,dd)*G(np.clip(m*3,0,1),1.0)*(Ab>0.6)*(1-G(dil(fs>0.5,3),1.0)); tw*=np.where(X1>540,1-G(dil(red.astype(np.float32),2),0.8)*(a<0.3),1.0)
    ah=np.minimum(np.maximum(a,as_*tw),1)
    for _ in range(4):
        u=Bc*Ab[...,None]*(1-ah[...,None]); aa=ah[...,None]; num=I-u; Hc=num/np.maximum(aa,1e-3); over=np.maximum(Hc-1,0).max(2); under=np.maximum(-Hc,0).max(2); ah=np.clip(ah+np.where(ah>0.003,np.clip(over*0.5+under*0.35,0,0.25),0),0,1)
    solid=(ah>0.90).astype(np.float32); Fh=pushpull(np.clip(C,0,1),solid*(a>0.5)); t=ss(0.06,0.34,ah)*(1-ss(0.02,0.10,Hc[...,1]-Hc[...,0])); t=t[...,None]; Hc=np.clip(Hc,0,1)*t+Fh*(1-t)
    # total coverage at the outline must equal the plate matte
    At=ah+Ab*(1-ah); fix=np.where((At>A+0.01)&(Ab<0.5),np.clip((A-Ab)/np.maximum(1-Ab,1e-3),0,1),ah); ah=np.where(Ab<0.5,np.minimum(ah,np.maximum(fix,0)),ah)
    dk=np.array([0.05,0.055,0.07],np.float32); ref=C*A[...,None]+dk*(1-A[...,None])
    def comp(dx=0,dy=0):
        M=np.float32([[1,0,dx*K],[0,1,dy*K]]); hc=cv2.warpAffine(Hc,M,(w,h),borderMode=cv2.BORDER_REPLICATE); hh=cv2.warpAffine(ah,M,(w,h)); q=Bc*Ab[...,None]+dk*(1-Ab[...,None]); return q*(1-hh[...,None])+hc*hh[...,None]
    q=comp(); e=np.abs(q-ref).mean(2); print('recomposition error mean/p99.9/max',e[A>0.5].mean().round(5),np.percentile(e[A>0.05],99.9).round(4),e.max().round(3))
    np.save('out/layer_body.npy',np.dstack([Bc,Ab]).astype(np.float16)); np.save('out/layer_head.npy',np.dstack([Hc,ah]).astype(np.float16))
    c=(slice(0,1040),slice(480,1380)); ws=lambda p,q,s=0.62:cv2.imwrite(p,(cv2.resize(q,None,fx=s,fy=s,interpolation=cv2.INTER_AREA).clip(0,1)*255).astype(np.uint8)[:,:,::-1])
    bo=Bc*Ab[...,None]+dk*(1-Ab[...,None]); ho=Hc*ah[...,None]+dk*(1-ah[...,None]); ws('view/hf1.png',np.concatenate([bo[c],ho[c]],1)); ws('view/hf2.png',np.concatenate([comp(-16,0)[c],comp(16,0)[c]],1)); ws('view/hf_err.png',np.repeat(e[c][...,None]*8,3,2))
    z=lambda q,b,s_,p_:ws(p_,q[b[1]*2:b[3]*2,b[0]*2:b[2]*2],s_)
    z(np.concatenate([comp(0,0)[:,560:920],comp(-14,3)[:,560:920],comp(14,3)[:,560:920]],1),(0,170,540,500),1.0,'view/hf3.png'); z(np.concatenate([comp(0,0)[:,820:1320],comp(-14,3)[:,820:1320],comp(14,3)[:,820:1320]],1),(0,110,750,320),0.75,'view/hf4.png')
