from compose import *
L=lambda n:np.load(f'out/{n}.npy').astype(np.float32); dk=np.array([0.05,0.055,0.07],np.float32)
B,Hd,T,S=L('layer_body2'),L('layer_head2'),L('worn_top2'),L('worn_skirt'); so=[L('worn_fullsock'+s) for s in 'LR']; sh=[L('worn_shoe'+s) for s in 'LR']
ov=lambda q,l,a=1.0:q*(1-l[...,3:]*a)+l[...,:3]*l[...,3:]*a
# extension of the hair below the shoulder line sits behind the body
line=np.interp((np.arange(W*K)+.5)/K-.5,[545,556,560,564,568,572,580,588,596,604,614,624],[256,264.5,267,269.5,271.3,272.8,274.6,277,278.6,279.6,281.2,283])[None]; beh=((X1>562)&(X1<622)&(Y1>line)); H_=Hd.copy(); H_[...,3]*=~(beh&(B[...,3]>0.5))
z=np.zeros((H*K,W*K,3),np.float32)+dk; legs=B; q0=ov(z,B)
for l in so+sh+[S]: q0=ov(q0,l)
a_=ov(ov(q0,T),H_); b_=ov(ov(q0,H_),T); Fr,aF=fg('front'),alpha2('front'); ref=Fr*aF[...,None]+dk*(1-aF[...,None])
for n,q in(('top then hair',a_),('hair then top',b_)):
    e=np.abs(q-ref).mean(2); m=aF>0.5; r=(Y1>240)&(Y1<510); print(n,'mean',e[m].mean().round(4),'p99',np.percentile(e[m],99).round(3),'chest region p99',np.percentile(e[m&r],99).round(3))
c=(slice(460,1060),slice(500,1360)); cv2.imwrite('view/st.png',(np.concatenate([ref[c],a_[c],b_[c]],1).clip(0,1)*255).astype(np.uint8)[:,:,::-1][::1,::1]); f=lambda q:cv2.resize(q,None,fx=0.32,fy=0.32,interpolation=cv2.INTER_AREA); cv2.imwrite('view/st_all.png',(np.concatenate([f(ref),f(a_),f(np.repeat(np.abs(a_-ref).mean(2,keepdims=True)*5,3,2))],1).clip(0,1)*255).astype(np.uint8)[:,:,::-1])
