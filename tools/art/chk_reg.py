import numpy as np, cv2
F=cv2.imread('src/front.png')[:1672,:941]; mF=np.load('matte/front.npy')
def ov(n,box,s):
    x0,y0,x1,y1=box; w=cv2.imread(f'view/w_{n}.png')[y0:y1,x0:x1]; f=F[y0:y1,x0:x1]; m=mF[y0:y1,x0:x1]
    up=lambda a:cv2.resize(a,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
    W=up(w); cs,_=cv2.findContours((up(m)>0.5).astype(np.uint8),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE); cv2.drawContours(W,cs,-1,(0,255,0),1)
    mix=up(((w.astype(np.float32)+f)/2).astype(np.uint8)); return np.concatenate([up(f),W,mix],1)
r=[ov('limbs',(200,490,360,780),1.9),ov('limbs',(590,490,750,780),1.9)]; cv2.imwrite('view/cr1.png',np.concatenate(r,1))
r=[ov('limbs',(330,1090,470,1380),1.9),ov('limbs',(480,1090,620,1380),1.9)]; cv2.imwrite('view/cr2.png',np.concatenate(r,1))
r=[ov('joints',(230,250,370,430),2.4),ov('joints',(570,250,710,430),2.4)]; cv2.imwrite('view/cr3.png',np.concatenate(r,1))
r=[ov('joints',(260,770,430,930),2.0),ov('joints',(510,770,680,930),2.0)]; cv2.imwrite('view/cr4.png',np.concatenate(r,1))
cv2.imwrite('view/cr5.png',ov('port',(330,480,620,690),1.9)); cv2.imwrite('view/cr6.png',ov('feet',(350,1330,590,1640),1.4)); cv2.imwrite('view/cr7.png',ov('outfit',(260,240,690,830),0.9))
