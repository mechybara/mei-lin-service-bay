"""last clean-up of the base body before packing: stray floats, studio-grey hair halos, sleeve remnants"""
from compose import *
B = np.load('out/base.npy').astype(np.float32)
rgb, a = B[..., :3].copy(), np.clip(B[..., 3], 0, 1).copy()
# keep the figure only
n, l, st, _ = cv2.connectedComponentsWithStats((a > 0.3).astype(np.uint8))
main = 1 + int(np.argmax(st[1:, 4]))
keep = np.maximum(G(dil((l == main).astype(np.float32), 26), 3) * (Y1 < 340), G(dil((l == main).astype(np.float32), 5), 2))
a = a * np.clip(keep * 1.2, 0, 1)
mx, mn = rgb.max(2), rgb.min(2)
sat = (mx - mn) / (mx + 1e-3)
L = lum(rgb)
hair = (Y1 < 480) & ~((X1 > 600) & (Y1 > 285)) & ~((X1 < 300) & (Y1 > 330))
edge = G(dil((a < 0.6).astype(np.float32), 9), 2)
grey = ss(0.30, 0.52, L) * (1 - ss(0.10, 0.22, sat)) * hair * edge
a = a * (1 - grey)
# contaminated colours next to transparent hair: borrow from solid hair
solid = ((a > 0.93) & (grey < 0.05)).astype(np.float32)
fill = pushpull(rgb, solid)
t = (np.clip(1 - ss(0.45, 0.93, a), 0, 1) * hair)[..., None] * 0.85
rgb = rgb * (1 - t) + np.minimum(fill, rgb * 0.4 + fill * 0.6) * t
# bright dress remnants inside the hair / strap corner
spot = ((sat < 0.17) & (L > 0.42) & (((Y1 > 262) & (Y1 < 284) & (X1 > 574) & (X1 < 596)) | ((Y1 > 374) & (Y1 < 388) & (X1 > 308) & (X1 < 326)))).astype(np.uint8)
spot = cv2.dilate(spot, E(3))
u8 = (np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8)
for s in ((slice(500, 600), slice(1120, 1220)), (slice(720, 800), slice(590, 680))):
    fixed = cv2.inpaint(u8[s].copy(), spot[s], 4, cv2.INPAINT_TELEA).astype(np.float32) / 255
    m = G(spot.astype(np.float32), 1.2)[s][..., None]
    rgb[s] = rgb[s] * (1 - m) + fixed * m
# sleeve hem stubs that stick out of the arm silhouettes
_, aO = warp('outfit')
for x0, x1, y0, y1 in ((640, 676, 352, 400), (262, 296, 352, 400)):
    z = G(((X1 > x0) & (X1 < x1) & (Y1 > y0) & (Y1 < y1)).astype(np.float32), 4)
    a = a * (1 - z) + np.minimum(a, G(cv2.morphologyEx(a, cv2.MORPH_OPEN, E(9)), 0.8)) * z
# pull the matte in a hair to lose the studio fringe
a = np.where(hair, ss(0.10, 0.94, a), ss(0.16, 0.92, a))
np.save('out/base_clean.npy', np.dstack([np.clip(rgb, 0, 1), a]).astype(np.float16))
ys, xs = np.where(a > 0.05)
print('bbox 1x', xs.min() / 2, ys.min() / 2, xs.max() / 2, ys.max() / 2)
bg = np.array([0.06, 0.055, 0.075], np.float32)
q = rgb * a[..., None] + bg * (1 - a[..., None])
def view(x0, y0, x1, y1, k, out):
    c = q[y0 * 2:y1 * 2, x0 * 2:x1 * 2]
    cv2.imwrite(out, (cv2.resize(c, None, fx=k / 2, fy=k / 2, interpolation=cv2.INTER_CUBIC).clip(0, 1) * 255).astype(np.uint8)[:, :, ::-1])
view(290, 0, 650, 340, 3, 'view/v_headdark.png')
view(560, 240, 700, 420, 6, 'view/v_shR.png')
view(250, 240, 390, 420, 6, 'view/v_shL.png')
view(190, 0, 750, 1672, 0.6, 'view/v_all.png')
