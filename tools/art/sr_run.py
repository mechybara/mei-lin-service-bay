import sys,time,numpy as np,cv2,sr_lib
m=sr_lib.load('x4plus')
for n in sys.argv[1:]:
    t=time.time(); a=cv2.imread(f'src/{n}.png')[:,:,::-1].astype(np.float32)/255
    H,W=1672,944; a=a[:H,:W]; a=np.pad(a,((0,H-a.shape[0]),(0,W-a.shape[1]),(0,0)),mode='edge')
    o=sr_lib.run(m,a,tile=256,pad=12); o=cv2.resize(o,(W*2,H*2),interpolation=cv2.INTER_AREA)
    l=np.clip(cv2.resize(a,(W*2,H*2),interpolation=cv2.INTER_LANCZOS4),0,1)
    b=np.clip(0.72*o+0.28*l,0,1); cv2.imwrite(f'sr/{n}_2x.png',(b*255+0.5).astype(np.uint8)[:,:,::-1]); print(n,round(time.time()-t,1),flush=True)
