"""strands over the crop top: the hair layer is re-solved above the finished fabric, so hair + top + body is the plate again
and no pale seam is left where the two mattes met"""
from compose import *
import importlib.util
spec = importlib.util.spec_from_file_location('pk', 'pack.py')
def fit(T, Hd, B):
    """T, Hd, B straight-alpha layers at 2x; returns the new hair layer"""
    Fr, aF = fg('front'), alpha2('front'); plate = np.clip(Fr * aF[..., None] + BG * (1 - aF[..., None]), 0, 1); U = B[..., :3] * B[..., 3:] + BG * (1 - B[..., 3:]); U = U * (1 - T[..., 3:]) + T[..., :3] * T[..., 3:]
    a0 = Hd[..., 3]; near = np.clip(G(dil(a0 > .35, 9), 2.5), 0, 1); on = np.clip(G(dil((T[..., 3] > .12) & (Y1 > 262) & (Y1 < 505), 2), 1.2), 0, 1); z = near * on * ((X1 < 440) | ((X1 > 556) & (Y1 < 300)))
    lo = 1 - plate / np.maximum(U, 1e-3); hi = (plate - U) / np.maximum(1 - U, 1e-3); need = np.clip(np.maximum(lo, hi).max(2), 0, 1); need = need * ss(.05, .14, G(np.abs(plate - U).max(2), .6)); a = np.maximum(a0, need * 1.04)
    a = np.where(a0 > .97, a0, a); a = a0 * (1 - z) + np.clip(a, 0, 1) * z; C = np.clip((plate - U * (1 - a[..., None])) / np.maximum(a, .02)[..., None], 0, 1); m = (z * ss(.03, .10, a))[..., None]; N = Hd.copy(); N[..., :3] = Hd[..., :3] * (1 - m) + C * m; N[..., 3] = a
    over = lambda u, l: u * (1 - l[..., 3:]) + l[..., :3] * l[..., 3:]; r = z > .5; print('hair over cloth: error before %.4f after %.4f' % (np.abs(over(U, Hd) - plate).mean(2)[r].mean(), np.abs(over(U, N) - plate).mean(2)[r].mean())); return N
if __name__ == '__main__':
    import sys; sys.argv = ['x', '/tmp/packdummy']; pk = importlib.util.module_from_spec(spec); spec.loader.exec_module(pk)
    B = np.load('out/layer_body2.npy').astype(np.float32); Hd = np.load('out/layer_head2.npy').astype(np.float32); T = np.load('out/worn_top2.npy').astype(np.float32); c, a = pk.mend(T[..., :3], np.clip(T[..., 3], 0, 1), np.load('out/top_edge2.npy').astype(np.float32)[..., 1])
    np.save('out/layer_head3.npy', fit(np.dstack([c, a]), Hd, B).clip(0, 1).astype(np.float16))
