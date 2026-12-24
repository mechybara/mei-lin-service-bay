import time, numpy as np, cv2, sr_lib
F=cv2.imread('src/front.png')[:,:,::-1].astype(np.float32)/255; P=cv2.imread('src/port.png')[:,:,::-1].astype(np.float32)/255
crops=[F[60:240,390:570],P[510:690,430:610],F[330:510,480:660]]
M={'x4plus':(sr_lib.load('x4plus'),4),'x2plus':(sr_lib.load('x2plus'),2),'gen1':(sr_lib.load('gen',1.0),4),'gen.5':(sr_lib.load('gen',0.5),4)}
rows=[]
for c in crops:
    r=[cv2.resize(c,None,fx=2,fy=2,interpolation=cv2.INTER_LANCZOS4)]
    for k,(m,s) in M.items():
        t=time.time(); o=sr_lib.run(m,c,scale=s); 
        if s==4: o=cv2.resize(o,None,fx=0.5,fy=0.5,interpolation=cv2.INTER_AREA)
        r.append(o); print(k,round(time.time()-t,2),flush=True)
    rows.append(np.concatenate(r,1))
S=np.clip(np.concatenate(rows,0),0,1); cv2.imwrite('view/sr.png',(S*255).astype(np.uint8)[:,:,::-1])
