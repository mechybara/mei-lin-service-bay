"""the worn crop top as a layer: outline from a matting solve against the closed plate, opacity solved per pixel over the
body plate, so that body + top is the source art again. Fabric seen edge-on closes up, which also makes the rim exact"""
from compose import *
from pymatting import estimate_alpha_cf
from scipy.ndimage import distance_transform_edt
Fr, aF = fg('front'), alpha2('front'); plate = np.clip(Fr * aF[..., None] + BG * (1 - aF[..., None]), 0, 1)
B = np.load('out/layer_body2.npy').astype(np.float32); T0 = np.load('out/worn_top.npy').astype(np.float32); Hd = np.load('out/layer_head.npy').astype(np.float32)[..., 3]
under = B[..., :3] * B[..., 3:] + BG * (1 - B[..., 3:]); hem = 499 - (X1 - 376) * .26
# ---- outline
tm = cv2.morphologyEx((wear('top') > .5).astype(np.uint8), cv2.MORPH_CLOSE, E(7)); n, l, st, _ = cv2.connectedComponentsWithStats(1 - tm)
for i in range(1, n):
    if st[i, 4] < 2500: tm[l == i] = 1
tm = cv2.morphologyEx(tm, cv2.MORPH_OPEN, E(6)); tm = (G(tm.astype(np.float32), 4) > .5).astype(np.uint8); hair = cv2.dilate((Hd > .25).astype(np.uint8), E(2)) > 0
x0, y0, x1, y1 = [v * K for v in (330, 226, 700, 520)]; s = (slice(y0, y1), slice(x0, x1)); r = 7
tri = np.full(tm.shape, .5, np.float64); tri[cv2.erode(tm, E(r)) > 0] = 1; tri[cv2.dilate(tm, E(r)) == 0] = 0; tri[hair] = 0
A = np.zeros(tm.shape, np.float32); A[s] = estimate_alpha_cf(plate[s].astype(np.float64), tri[s], laplacian_kwargs=dict(epsilon=1e-6)); A = ss(.10, .80, G(A, .5))
# the hem corners are a few px of clear mesh against the backdrop: close them by hand
for p in ([(586, 456), (592, 456), (590.5, 468), (585, 484), (580.6, 501.4), (577, 499.4), (573, 497.4), (574, 470)], [(370.6, 466), (396, 466), (396, 492.4), (384, 495.6), (375, 497.9), (373, 486)]): A = np.maximum(A, G(poly(p), .8) * (1 - hair))
A = A * ss(.25, .75, aF)
# ---- opacity
C = np.array([.955, .925, .955], np.float32); d = C - under; at = (((plate - under) * d).sum(2) + .012 * .6) / ((d ** 2).sum(2) + .012); g = cv2.cvtColor(plate, cv2.COLOR_RGB2GRAY)
def guided(I, p, r, e):
    b = lambda q: cv2.blur(q, (r, r)); mI, mp = b(I), b(p); a = (b(I * p) - mI * mp) / (b(I * I) - mI * mI + e); return b(a) * I + b(mp - a * mI)
at = np.clip(guided(g, np.clip(at, 0, 1.1).astype(np.float32), 13, 4e-4), .30, 1); din = distance_transform_edt(A > .5) / K
# next to the hair the layer does not end, it goes on underneath: no rim there
flank = G(((X1 < 432) & (Y1 > 262) & (Y1 < hem - 5)).astype(np.float32), 1.5) * np.clip(G(dil(hair | ((A < .5) & (X1 < 400)), 14), 2), 0, 1)
rim = np.exp(-(np.maximum(din - 1.2, 0) / 2.4) ** 2) * (A > .02) * (1 - flank); at = np.maximum(at, rim * .97)
Ct = (plate - (1 - at[..., None]) * under) / at[..., None]; at = np.clip(at + G(np.abs(np.clip(Ct, 0, 1) - Ct).max(2), 2) * 1.2, 0, 1); Ct = np.clip((plate - (1 - at[..., None]) * under) / at[..., None], 0, 1)
# past the half-way line the plate already mixes in what lies behind: colour comes from just inside
core = ((A > .96) & ~hair).astype(np.float32); Cf = pushpull(Ct, core); Ct = Ct * core[..., None] + Cf * (1 - core[..., None])
# ---- contact shadow on the skin next to the cloth, sleeves and everything under the hair stay as solved before
lum_ = lambda q: q @ np.array([.2126, .7152, .0722], np.float32); near = G(dil(A, 16), 4.5); sh = np.clip(1 - G(lum_(Fr) / (lum_(B[..., :3]) + 1e-3), 2), 0, .6) * near * (1 - A) * (B[..., 3] > .9) * (aF > .9); sh = ss(.02, .10, sh) * sh
aT = A * at; a = aT + sh * (1 - aT); f = (aT / (a + 1e-5))[..., None]; N = np.dstack([Ct * f + np.array([.10, .05, .05], np.float32) * (1 - f), a])
keep = np.clip(G((hair | (X1 < 352) | (Y1 < 236)).astype(np.float32), 1.5), 0, 1); keep = np.where(hair, 1, keep)[..., None]
T = T0 * keep + N * (1 - keep); np.save('out/worn_top1.npy', T.astype(np.float16)); np.save('out/top_edge.npy', np.dstack([A, hair.astype(np.float32)]).astype(np.float16))
q = under * (1 - T[..., 3:]) + T[..., :3] * T[..., 3:]; z = (slice(280 * K, 505 * K), slice(400 * K, 640 * K)); e = np.abs(q - plate).mean(2)[z][~hair[z]]; print('crop top recomposition: mean %.4f p99 %.3f' % (e.mean(), np.percentile(e, 99)))
