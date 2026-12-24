"""where the skirt used to hang, her outline comes from the open art; below the hem it comes from the closed plate. On her outer
right thigh the two miss each other by 3 px: lean the upper one over until they meet. Also takes the backdrop out of the inner edges.
Runs after strap_fix.py, on the same file"""
from compose import *
from scipy.ndimage import distance_transform_edt
OUT = 'out/layer_body2.npy'; B = np.load(OUT).astype(np.float32)
def left(y): # from inside the thigh outwards: her hand hangs close by
    r = B[int(round(y * K)), :336 * K, 3][::-1]; i = int(np.argmax(r < .5)); return (336 * K - 1 - i + (.5 - r[i]) / max(r[i - 1] - r[i], .05)) / K
ys = np.arange(735, 870, .5); xs = np.array([left(y) for y in ys]); w = (ys > 790) & (ys < 820); y0 = ys[w][int(np.argmax(np.diff(xs[w])))]
t = lambda y: (y - 800) / 60; on = (ys < 774) | (ys > y0 + 5); fit = np.poly1d(np.polyfit(t(ys[on]), xs[on], 4)); want = fit(t(Y1[:, 0])); have = np.interp(Y1[:, 0], ys, xs)
d = (want - have) * ss(748, 772, Y1[:, 0]) * ss(858, 836, Y1[:, 0]); print('step at y %.1f, largest lean %.2f px, fit residual %.2f' % (y0, np.abs(d).max(), np.abs(fit(t(ys[on])) - xs[on]).max()))
u = X1 - want[:, None]; f = ss(44, 0, u) * ss(-30, -14, u); M = cv2.remap(B, ((X1 - d[:, None] * f + .5) * K - .5).astype(np.float32), ((Y1 + .5) * K - .5).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); z = ((Y1 > 745) & (Y1 < 860) & (X1 < 345) & (X1 > 262))[..., None]; N = np.where(z, M, B)
zone = ss(766, 776, Y1) * ss(850, 838, Y1) * (X1 < 330) * (X1 > want[:, None] - 6) * (X1 > 262); core = ((X1 > want[:, None] + 2.4) & (N[..., 3] > .97)).astype(np.float32); r = (slice(740 * K, 870 * K), slice(262 * K, 345 * K)); F = pushpull(N[r][..., :3], core[r]); q = N[r]; w = (zone[r] * ss(2.6, 1.4, X1[r] - want[r[0]][:, None]))[..., None]; q[..., :3] = q[..., :3] * (1 - w) + F * w
q[..., 3] = q[..., 3] * (1 - zone[r]) + zone[r] * np.clip(X1[r] - want[r[0]][:, None] + .5, 0, 1)
# inner thighs: the last px of the edge still carries some of the pale studio wall
r = (slice(778 * K, 872 * K), slice(446 * K, 502 * K)); s = N[r]; a = np.clip(s[..., 3], 0, 1); own = distance_transform_edt(a > .5) / K; core = ((own > 2.2) & (a > .97)).astype(np.float32); F = pushpull(s[..., :3], core)
L = s[..., :3] @ np.array([.2126, .7152, .0722], np.float32); LF = F @ np.array([.2126, .7152, .0722], np.float32); red = (s[..., 0] > 1.9 * s[..., 1]) & (L < .3); w = ss(2.4, 1.2, own) * ss(.0, .05, L - LF) * (1 - red); w = np.clip(G(w.astype(np.float32), .5) * 1.4, 0, 1)[..., None]; q = s.copy(); q[..., :3] = s[..., :3] * (1 - w) + F * w * .9 + s[..., :3] * w * .1; N[r] = q
np.save(OUT, np.clip(N, 0, 1).astype(np.float16))
