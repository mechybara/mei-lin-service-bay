"""strands over the crop top. The hair layer is re-solved above the finished fabric so that hair + top + body is the plate again,
then everything pale in it is handed down to the top: what is left moves with her hair and shows no cloth once the top is off"""
from compose import *
import importlib.util
spec = importlib.util.spec_from_file_location('pk', 'pack.py')
over = lambda u, l: u * (1 - l[..., 3:]) + l[..., :3] * l[..., 3:]
lum = lambda q: q @ np.array([.2126, .7152, .0722], np.float32)
# on her left the hair falls behind the shoulder: the head shader stops it at this contour
TUCK = np.array([(545, 256), (556, 264.5), (560, 267), (564, 269.5), (568, 271.3), (572, 272.8), (580, 274.6), (588, 277), (596, 278.6), (604, 279.6), (614, 281.2), (626, 283.4)], np.float32)
below = ss(-.6, .4, Y1 - np.interp(X1[0], TUCK[:, 0], TUCK[:, 1])[None]) * (X1 > 545)

def fit(T, Hd, B, plate):
    """T, Hd, B straight-alpha layers at 2x; returns the new hair layer"""
    U = over(B[..., :3] * B[..., 3:] + BG * (1 - B[..., 3:]), T)
    a0 = Hd[..., 3]; near = np.clip(G(dil(a0 > .35, 9), 2.5), 0, 1); on = np.clip(G(dil((T[..., 3] > .12) & (Y1 > 262) & (Y1 < 505), 2), 1.2), 0, 1); z = near * on * ((X1 < 440) | ((X1 > 556) & (Y1 < 300)))
    lo = 1 - plate / np.maximum(U, 1e-3); hi = (plate - U) / np.maximum(1 - U, 1e-3); need = np.clip(np.maximum(lo, hi).max(2), 0, 1); need = need * ss(.05, .14, G(np.abs(plate - U).max(2), .6)); a = np.maximum(a0, need * 1.04)
    a = np.where(a0 > .97, a0, a); a = a0 * (1 - z) + np.clip(a, 0, 1) * z; C = np.clip((plate - U * (1 - a[..., None])) / np.maximum(a, .02)[..., None], 0, 1); m = (z * ss(.03, .10, a))[..., None]; N = Hd.copy(); N[..., :3] = Hd[..., :3] * (1 - m) + C * m; N[..., 3] = a
    r = z > .5; print('hair over cloth: error before %.4f after %.4f' % (np.abs(over(U, Hd) - plate).mean(2)[r].mean(), np.abs(over(U, N) - plate).mean(2)[r].mean())); return N

def split(N, T):
    """cloth that ended up in the hair goes to the layer below. The composite of the two does not change"""
    C, a = N[..., :3], N[..., 3]; mx, mn = C.max(2), C.min(2); sat = (mx - mn) / (mx + 1e-3); L = lum(C)
    pink = ss(.10, .22, C[..., 2] - C[..., 1] + .06) * ss(.30, .42, L)            # bra seen through the sheer: hair is never bluer than it is green
    pale = np.maximum(ss(.36, .50, L) * (1 - ss(.20, .34, sat)), pink)
    # hair is brown everywhere in the art: the local colour of sure strands is what any mixed pixel may keep
    sure = ((a > .95) & (pale < .02) & (mx < .85)).astype(np.float32); H0 = pushpull(C, sure)
    pale = np.maximum(pale, ss(.10, .22, L - lum(H0)) * (1 - ss(.24, .40, sat))); pale = np.maximum(pale, ss(.03, .09, C[..., 0] - 1.7 * C[..., 1]) * ss(.24, .34, L) * (X1 > 545) * (Y1 < 290)); pale = np.maximum(pale, ss(.08, .14, C[..., 0] - 1.7 * C[..., 1]) * (X1 > 561) * (X1 < 592) * (Y1 > 257) * (Y1 < 280))
    cloth = np.clip(G(dil(T[..., 3] > .10, 4), 1.2), 0, 1) * (Y1 > 255) * (Y1 < 506); p = np.maximum(pale * ((X1 < 446) | (X1 > 545)), below) * cloth; p = np.clip(np.maximum(p, G(p, .8)), 0, 1)
    ah = a * (1 - p); aw = 1 - (1 - a) / np.maximum(1 - ah, 1e-4); aw = np.where(p > .004, np.clip(aw, 0, 1), 0); k = ss(.02, .30, p)[..., None]; Ch = C * (1 - k) + np.minimum(C, H0) * k
    Cw = np.clip((a[..., None] * C - ah[..., None] * Ch) / np.maximum((1 - ah) * aw, 1e-3)[..., None], 0, 1); M = N.copy(); M[..., :3] = Ch; M[..., 3] = ah
    at = aw + T[..., 3] * (1 - aw); D = T.copy(); D[..., :3] = np.where(at[..., None] > 1e-3, (Cw * aw[..., None] + T[..., :3] * (T[..., 3] * (1 - aw))[..., None]) / np.maximum(at, 1e-3)[..., None], T[..., :3]); D[..., 3] = at
    # between the tips and along the outline it is the studio backdrop that shows, not cloth: take its share out of colour and opacity
    face = np.clip(G(((X1 > 392) & (X1 < 545) & (Y1 > 45) & (Y1 < 330)).astype(np.float32), 3), 0, 1); d = BG - H0; t = np.clip(((Ch - H0) * d).sum(2) / ((d ** 2).sum(2) + 1e-4), 0, 1); r = np.abs(Ch - H0 - t[..., None] * d).max(2)
    t = t * (1 - ss(.07, .15, r)) * ss(.16, .34, t) * (1 - face) * (1 - ss(.02, .1, p)); M[..., 3] = ah * (1 - t); M[..., :3] = np.clip((Ch - t[..., None] * BG) / np.maximum(1 - t, .08)[..., None], 0, 1) * (t < .92)[..., None] + H0 * (t >= .92)[..., None]
    print('handed to the top: %.0f px of hair opacity, opened: %.0f px' % (float((a - ah).sum() / K ** 2), float((ah - M[..., 3]).sum() / K ** 2))); return M, D

if __name__ == '__main__':
    import sys; sys.argv = ['x', '/tmp/packdummy']; pk = importlib.util.module_from_spec(spec); spec.loader.exec_module(pk)
    Fr, aF = fg('front'), alpha2('front'); plate = np.clip(Fr * aF[..., None] + BG * (1 - aF[..., None]), 0, 1)
    B = np.load('out/layer_body2.npy').astype(np.float32); Hd = np.load('out/layer_head2.npy').astype(np.float32); T = np.load('out/worn_top2.npy').astype(np.float32); c, a = pk.mend(T[..., :3], np.clip(T[..., 3], 0, 1), np.load('out/top_edge2.npy').astype(np.float32)[..., 1]); T = np.dstack([c, a])
    N = fit(T, Hd, B, plate); M, D = split(N, T); U = B[..., :3] * B[..., 3:] + BG * (1 - B[..., 3:]); z = (slice(256 * K, 506 * K), slice(330 * K, 640 * K)); e = lambda h, t: np.abs(over(over(U, t), h) - plate).mean(2)[z].mean(); print('worn view: %.4f -> %.4f' % (e(N, T), e(M, D)))
    np.save('out/layer_head3.npy', M.clip(0, 1).astype(np.float16)); np.save('out/worn_top3.npy', D.clip(0, 1).astype(np.float16))
