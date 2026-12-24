import cv2,numpy as np
def crop(n,x0,y0,x1,y1,s,out):
    im=cv2.imread(f'sr/{n}_2x.png'); c=im[y0*2:y1*2,x0*2:x1*2]; c=cv2.resize(c,None,fx=s/2,fy=s/2,interpolation=cv2.INTER_CUBIC)
    for i in range(0,x1-x0,10):
        cv2.line(c,(int(i*s),0),(int(i*s),6 if i%50 else 14),(0,255,0),1)
        if i%50==0: cv2.putText(c,str(x0+i),(int(i*s)+2,24),0,0.4,(0,140,0),1)
    for i in range(0,y1-y0,10):
        cv2.line(c,(0,int(i*s)),(6 if i%50 else 14,int(i*s)),(0,255,0),1)
        if i%50==0: cv2.putText(c,str(y0+i),(16,int(i*s)+4),0,0.4,(0,140,0),1)
    cv2.imwrite(out,c); print(out,c.shape)
crop('feet',100,1150,265,1380,5,'view/v_socks.png')
crop('front',400,110,545,215,10,'view/v_face.png')
