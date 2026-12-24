from compose import *
Of,aO=warp('outfit'); Fr,aF=fg('front'),alpha2('front')
bg=np.array([0.06,0.055,0.075],np.float32)
def crop(f,a,x0,y0,x1,y1,k): c=f*a[...,None]+bg*(1-a[...,None]); c=c[y0*2:y1*2,x0*2:x1*2]; return (cv2.resize(c,None,fx=k/2,fy=k/2,interpolation=cv2.INTER_CUBIC).clip(0,1)*255).astype(np.uint8)[:,:,::-1]
A=crop(Fr,aF,250,230,410,480,4); B=crop(Of,aO,250,230,410,480,4); C=crop(Fr,aF,560,230,700,480,4); D=crop(Of,aO,560,230,700,480,4)
cv2.imwrite('view/v4.png',np.concatenate([A,B,C,D],1)); print(A.shape)
