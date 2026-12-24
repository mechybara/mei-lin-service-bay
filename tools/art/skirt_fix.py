"""the skirt's outline against the backdrop is the outline of the closed plate itself: take it from there, and give the pixels
between the old edge and the new one back their own colour. Arms hang close by and are kept out"""
from compose import *
from scipy.ndimage import binary_fill_holes, distance_transform_edt
S = np.load('out/worn_skirt.npy').astype(np.float32); B = np.load('out/layer_body2.npy').astype(np.float32); Fr, aF = fg('front'), alpha2('front')
a = np.clip(S[..., 3], 0, 1); y0, y1 = 590 * K, 900 * K
n, l, st, cen = cv2.connectedComponentsWithStats((B[y0:y1, :, 3] > .5).astype(np.uint8)); arm = np.zeros(a.shape, bool)
for i in range(1, n):
    if st[i, 4] > 4000 and abs(cen[i][0] / K - 471) > 110: arm[y0:y1][l == i] = True
hand = distance_transform_edt(~arm); own = distance_transform_edt(a < .5); reach = distance_transform_edt(a > .5) / K
near = G(((reach < 5.5) & (reach * K < hand - 1) & ~arm).astype(np.float32), .8) * ss(2, 5, hand)
skin = (Fr[..., 0] > .55) & (Fr[..., 0] - Fr[..., 2] > .10) & (Fr[..., 1] > .36) & ((Y1 > 765) | (Y1 < 640))
# only where the closed plate shows backdrop just outside: elsewhere the edge lies on her skin and was solved before
back = G(dil(aF < .3, 7), 2) * ((Y1 > 612) & (Y1 < 806)); solid = cv2.morphologyEx((np.maximum(a, near * (aF > .5) * (back > .3)) > .5).astype(np.uint8), cv2.MORPH_CLOSE, E(3)).astype(np.float32)
N = np.maximum(a, np.clip(aF, 0, 1) * near * np.clip(back * 1.6, 0, 1) * np.clip(G(solid, .6) * 1.4, 0, 1) * (1 - np.clip(1.6 * G((dil(skin & (aF > .9), 2) * (a < .5)).astype(np.float32), .7), 0, 1)))
N = np.maximum(N, G((binary_fill_holes(cv2.morphologyEx((N > .5).astype(np.uint8), cv2.MORPH_CLOSE, E(4)) > 0) & (Y1 > 640) & (Y1 < 770) & (aF > .9)).astype(np.float32) * (reach < 2.5), .5)); N = np.maximum(a, N * np.clip(G(dil(cv2.morphologyEx((N > .4).astype(np.uint8), cv2.MORPH_OPEN, E(3)), 3), .8) * 1.3, 0, 1))
# her hip in the open art stands a px or two outside the cloth on the upper left: the cloth covers it
N = np.maximum(N, np.clip(G(((B[..., 3] > .08) & (aF < .97) & (reach < 6) & (hand > 3) & (Y1 > 618) & (Y1 < 712)).astype(np.float32), .7) * 1.5, 0, 1))
# folds of the pleats that hang below the hem: darker than her legs, and neutral where a deep shadow on skin is brown
L = G((Fr * aF[..., None]) @ np.array([.2126, .7152, .0722], np.float32), .4); brown = G(Fr[..., 0] - Fr[..., 2], .5); zone = (reach < 9) & (hand > 4) & (Y1 > 764) & (Y1 < 846) & (aF > .9)
seed = (L < .16) & (brown < .09) & zone; fold = seed.astype(np.uint8); room = ((L < .25) & (brown < .19) & zone).astype(np.uint8)
for _ in range(5): fold = cv2.dilate(fold, E(1)) & room
body = cv2.morphologyEx(cv2.morphologyEx(((a > .9) | (fold > 0)).astype(np.uint8), cv2.MORPH_CLOSE, E(2)), cv2.MORPH_OPEN, E(3)); extra = ((body > 0) & (dil(a > .9, 1) < .5)).astype(np.uint8); n, l, st, _ = cv2.connectedComponentsWithStats(extra); keep = np.zeros_like(extra)
for i in range(1, n):
    if st[i, 4] > 30: keep[l == i] = 1
N = np.maximum(N, np.clip(G(((dil(keep > 0, 4) > .5) & (body > 0)).astype(np.float32), .8), 0, 1))
k = ((a > .97) & (own > 2.5)).astype(np.float32); F = np.where((aF > .92)[..., None], Fr, pushpull(np.where((aF > .92)[..., None], Fr, 0), ((aF > .92) & (N > .5)).astype(np.float32))); C = S[..., :3] * k[..., None] + (1 - k[..., None]) * F
m = (ss(.01, .06, np.abs(N - a)) + (reach > 0) * (N > .02) * (back > .5) * (N > a + .004)).clip(0, 1)[..., None]; out = np.dstack([S[..., :3] * (1 - m) + C * m, N]); np.save('out/worn_skirt2.npy', out.clip(0, 1).astype(np.float16)); print('skirt outline: %+.0f px' % float((N - a).sum() / K ** 2))
