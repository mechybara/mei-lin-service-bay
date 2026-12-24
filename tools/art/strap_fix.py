"""the open art stops the bra strap a few px short of her hair on the left shoulder. Carries it on underneath, along the line it
has in the closed plate, so that no skin shows between strap and hair once the crop top is off"""
import os, shutil
from compose import *
RAW, OUT = 'out/layer_body2_raw.npy', 'out/layer_body2.npy'
if not os.path.exists(RAW): shutil.copy(OUT, RAW)
B = np.load(RAW).astype(np.float32)
# middle of the strap, from the closed plate; above y 271 it goes on over the shoulder under the hair
ys, xc = [252, 259, 262, 265, 268, 271, 274, 277, 280, 283, 287], [564.6, 569.3, 571.3, 573.2, 574.9, 576.4, 577.7, 578.8, 579.7, 580.4, 580.9]
sy = 287 + (283 - Y1) * .4; sx = X1 - np.interp(Y1[:, 0], ys, xc)[:, None] + 580.9 + (sy - 287) * .13
S = cv2.remap(B, ((sx + .5) * K - .5).astype(np.float32), ((sy + .5) * K - .5).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
m = ss(6.1, 5.0, np.abs(sx - 580.9 - (sy - 287) * .13)) * ss(284.5, 281.5, Y1) * (Y1 > 252)
N = B.copy(); shade = 1 - .22 * ss(280, 266, Y1); N[..., :3] = B[..., :3] * (1 - m[..., None]) + np.clip(S[..., :3], 0, 1) * shade[..., None] * m[..., None]
np.save(OUT, N.clip(0, 1).astype(np.float16)); print('strap carried up over %d px' % int((m > .5).sum() / K ** 2))
