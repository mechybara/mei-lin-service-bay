"""relief and normals for the head layer and the completed body, front frame"""
from compose import *
Z=np.load('geo/Z_base.npy').astype(np.float32); N=np.load('geo/N_base.npy').astype(np.float32); Zf=np.load('geo/Z_front.npy').astype(np.float32)
B=np.load('out/layer_body.npy').astype(np.float32); Hd=np.load('out/layer_head.npy').astype(np.float32)
half=lambda q:cv2.resize(q,(W,H),interpolation=cv2.INTER_AREA); hb,hh=half(B[...,3]),half(Hd[...,3])
print('z hair right',Z[258,590].round(1),Z[266,585].round(1),'shoulder',Z[284,590].round(1),Z[290,600].round(1),'chin',Z[222,480].round(1),'neck',Z[250,480].round(1),'lock',Z[330,350].round(1),'arm',Z[380,292].round(1),'chest',Z[330,440].round(1),'nose',Z[165,470].round(1))
if __name__=='__main__':
    # smooth body outline where it was drawn by hand
    q=G(((X1>284)&(X1<336)&(Y1>270)&(Y1<334)).astype(np.float32),6); B[...,3]=B[...,3]*(1-q)+G(B[...,3],1.3)*q
    # her left-side hair continues down behind the shoulder
    xs=np.arange(W*K); line=np.interp((xs+.5)/K-.5,[545,556,560,564,568,572,580,588,596,604,614,624],[256,264.5,267,269.5,271.3,272.8,274.6,277,278.6,279.6,281.2,283]); src=2*line[None]-Y1; dep=(Y1-line[None]); z=(X1>564)&(X1<612)&(dep>-1.0)&(dep<16); my=((src+.5)*K-.5).astype(np.float32); R=cv2.remap(Hd,X2,my,cv2.INTER_LINEAR); fz=G(z.astype(np.float32),1.0)*(dep>-1.5); R[...,3]*=np.clip(1-(dep-10)/6,0,1); t=fz[...,None]; Hx=Hd*(1-t)+np.dstack([R[...,:3],np.maximum(R[...,3],Hd[...,3])])*t
    np.save('out/layer_head2.npy',Hx.astype(np.float16)); np.save('out/layer_body2.npy',B.astype(np.float16)); hx=half(Hx[...,3])
    er=lambda m,r:cv2.erode((m>0.94).astype(np.uint8),E(r)).astype(np.float32)
    mh=er(hh,3); zh=pushpull(Z,mh); s=G(mh,1.2)*mh; zh=G(Z*s+zh*(1-s),0.9)
    mb=er(hb,3)*(cv2.dilate((hh>0.04).astype(np.uint8),E(6))==0)
    # hidden shoulder and arm: her other side, mirrored about the body axis, corrected so it meets every visible edge
    AX=471.0; mx=(2*AX-xx).astype(np.float32); vis=cv2.remap(mb,mx,yy.astype(np.float32),cv2.INTER_LINEAR); Zp=pushpull(Z,mb); Zm=cv2.remap(Zp,mx,yy.astype(np.float32),cv2.INTER_LINEAR); gd=np.where((xx<AX),Zm,Zp); gm=G(((vis>0.9)&(xx<430)&(yy>262)).astype(np.float32),6); gd=Zp*(1-gm)+gd*gm
    nk=33-((xx-492)/62.0)**2*20; nw=G(((yy<258)&(xx>395)&(xx<592)).astype(np.float32),9); gd=gd*(1-nw)+nk*nw
    from head_split import harmonic
    r=harmonic(np.repeat(cv2.resize((Z-gd)[...,None]*mb[...,None],(W*K,H*K),interpolation=cv2.INTER_NEAREST)[...,None],3,2).astype(np.float32),cv2.resize(mb,(W*K,H*K),interpolation=cv2.INTER_NEAREST))[...,0]; r=half(r); zb=gd+r
    s=G(mb,1.2)*mb; zb=G(Z*s+zb*(1-s),1.4)
    # keep a real gap between the layers so nothing fights for depth
    ov=(hh>0.05)&(hb>0.05); line1=np.interp(xx[0],[545,556,560,564,568,572,580,588,596,604,614,624],[256,264.5,267,269.5,271.3,272.8,274.6,277,278.6,279.6,281.2,283])[None]; tuck=(xx>562)&(yy>line1+0.5)&(hx>0.02)
    hid=G(((hh>0.6)&~tuck).astype(np.float32),2.5); zb=zb-np.maximum(zb-(zh-6),0)*ss(0.25,0.95,hid); zb=G(zb,0.8)*(hid>0.02)+zb*(hid<=0.02)
    need=np.maximum(0,2.5-(zh-zb))*(ov&~tuck); zh=zh+np.maximum(G(cv2.dilate(need.astype(np.float32),E(3)),2.5),need)
    down=np.maximum(0,(zh-zb)+7)*tuck; zh=zh-np.maximum(G(cv2.dilate(down.astype(np.float32),E(2)),1.2)*(yy>line1-3),down); right=tuck; ov=ov|tuck
    print('gap head-body p5/p50/p95 left',np.percentile((zh-zb)[ov&~right&(hh>.3)],[5,50,95]).round(1),'right',np.percentile((zh-zb)[tuck&(hb>.3)],[5,50,95]).round(1))
    np.save('geo/Z_head.npy',zh.astype(np.float32)); np.save('geo/Z_body.npy',zb.astype(np.float32))
    nrm=lambda q:q/(np.linalg.norm(q,axis=2,keepdims=True)+1e-6)
    kh=((Hd[...,3]>0.9)).astype(np.float32); t=ss(0.5,0.95,Hd[...,3])[...,None]; Nh=nrm(N*t+pushpull(N,kh)*(1-t))
    kb=((B[...,3]>0.95)&(dil(Hd[...,3]>0.04,5)<0.5)).astype(np.float32); t=G(kb,1.5)[...,None]*kb[...,None]; Nb=nrm(N*t+pushpull(N,kb)*(1-t))
    np.save('geo/N_head.npy',Nh.astype(np.float16)); np.save('geo/N_body.npy',Nb.astype(np.float16))
    v=lambda z,a:np.clip((z+20)/140,0,1)*(a>0.3); cv2.imwrite('view/zl.png',(np.concatenate([v(zb,hb)[0:520,230:720],v(zh,hx)[0:520,230:720]],1)*255).astype(np.uint8)); n8=lambda n,a:((n*0.5+0.5)*(a>0.2)[...,None]*255).astype(np.uint8)[0:1040:2,460:1440:2,::-1]; cv2.imwrite('view/nl.png',np.concatenate([n8(Nb,B[...,3]),n8(Nh,Hx[...,3])],1))
