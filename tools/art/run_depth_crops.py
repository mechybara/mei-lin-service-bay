"""finer monocular depth on 2x crops: interiors, floating pieces, head"""
import sys,time,json,os; sys.argv=['x','1008']
import numpy as np, cv2
from PIL import Image
src=open('run_depth.py').read().split("if __name__=='__main__':")[0]; exec(src)
polys=np.load('mask/inner_polys.npz')
OP={'faL':'limbs','faR':'limbs','shL':'limbs','shR':'limbs','soL':'joints','soR':'joints','hiL':'joints','hiR':'joints','port':'port'}
PC={'shell_faL':('limbs',(145,518,231,732)),'shell_faR':('limbs',(714,519,794,733)),'shell_shL':('limbs',(214,1123,301,1356)),'shell_shR':('limbs',(641,1123,728,1356)),
 'shell_soL':('joints',(154,263,246,407)),'shell_soR':('joints',(692,263,780,406)),'shell_hiL':('joints',(118,837,232,990)),'shell_hiR':('joints',(706,837,819,990)),
 'shell_port':('port',(700,470,925,670)),'tee':('outfit',(15,348,278,557)),'skirt':('outfit',(676,383,934,537)),'socks':('feet',(110,1161,253,1371)),'shoeA':('feet',(648,1173,752,1340)),'shoeB':('feet',(760,1176,865,1342))}
J={}
for k,n in OP.items(): p=polys[k]; x0,y0=np.floor(p.min(0)-26).astype(int); x1,y1=np.ceil(p.max(0)+26).astype(int); J['in_'+k]=(n,(int(x0),int(y0),int(x1),int(y1)))
for k,(n,b) in PC.items(): J[k]=(n,(b[0]-14,b[1]-14,b[2]+14,b[3]+14))
J['head']=('front',(290,0,630,340))
os.makedirs('depthc',exist_ok=True); meta={}
for k,(n,(x0,y0,x1,y1)) in J.items():
    t=time.time(); im=cv2.imread(f'sr/{n}_2x.png')[:,:,::-1]; x0=max(0,x0); y0=max(0,y0); x1=min(941,x1); y1=min(1670,y1); c=im[y0*2:y1*2,x0*2:x1*2]
    d,_=run(Image.fromarray(c),700); np.save(f'depthc/{k}.npy',d.astype(np.float32)); meta[k]=(n,[x0,y0,x1,y1]); print(k,d.shape,np.percentile(d,[1,50,99]).round(3),round(time.time()-t,1),flush=True)
json.dump(meta,open('depthc/meta.json','w'))
