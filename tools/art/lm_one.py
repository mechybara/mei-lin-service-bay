from lm_sheet import *
for k in sys.argv[1:]:
    rgb,a,l=seated(k); m=(a if l is None else l)>0.3; ys,xs=np.where(m); b=(xs.min()//2-6,ys.min()//2-6,xs.max()//2+8,ys.max()//2+8); n,bb=PC[k]; w=(b[2]-b[0])+(bb[2]-bb[0]); h=max(b[3]-b[1],bb[3]-bb[1]); s=min(1010/w,1000/h)
    row=[crop(rgb,a,b,s,l),crop(fg(n),alpha2(n),bb,s)]; h=max(r.shape[0] for r in row); v=np.concatenate([np.pad(r,((0,h-r.shape[0]),(0,4),(0,0))) for r in row],1); cv2.imwrite(f'view/l1_{k}.png',v); print(k,v.shape,round(s,2))
