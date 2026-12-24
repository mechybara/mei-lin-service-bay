import numpy as np, cv2
from lib import *
for n in('front','outfit','feet'):
    d=pad(np.load(f'depth/{n}_1344.npy')); m=matte(n)
    print(n, 'pct in matte', np.percentile(d[m>0.97],[0.5,5,25,50,75,95,99.5]).round(4))
    for y in (60,160,200,260,300,400,440,520,600,700,800,900,1000,1100,1200,1300,1400,1500,1560,1600):
        xs=[471] if y<830 else [405,540]
        print(y,[round(float(d[y,x]),4) for x in xs],'edge L..R', [ (int(np.where(m[y]>0.97)[0].min())), int(np.where(m[y]>0.97)[0].max())], 'min/max on row', round(float(d[y][m[y]>0.97].min()),4), round(float(d[y][m[y]>0.97].max()),4))
