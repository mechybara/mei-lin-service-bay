"""a whole sock on her foot: the closed plate only shows the shaft above the shoe, so the foot part is the floating
sock from the art, re-mapped row by row onto the silhouette of the bare foot, then blended under the real shaft"""
from compose import *
Fr, aF = fg('front'), alpha2('front')
base = np.load('out/base_clean.npy').astype(np.float32); aB = base[..., 3]
S = fg('feet') ; aS = alpha2('feet')
out = {}
def edges(row, thr=0.5):
    i = np.where(row > thr)[0]
    return (i.min(), i.max()) if len(i) else (np.nan, np.nan)
def smooth(v, s=5):
    n = np.arange(len(v)); ok = ~np.isnan(v); v = np.interp(n, n[ok], v[ok]); return cv2.GaussianBlur(v[:, None].astype(np.float32), (1, 0) if False else (0, 0), s, borderType=cv2.BORDER_REPLICATE)[:, 0]
for side, (fx0, fx1, bx0, bx1) in dict(L=(340, 471, 100, 180.0), R=(471, 600, 180.0, 262)).items():
    ws = np.load(f'out/worn_sock{side}.npy').astype(np.float32); wa = ws[..., 3]
    y0, y1 = 1350 * 2, 1624 * 2
    ys = np.arange(y0, y1)
    # target silhouette
    foot = aB.copy(); foot[:, :int(fx0 * 2)] = 0; foot[:, int(fx1 * 2):] = 0
    Lt, Rt = np.full(len(ys), np.nan), np.full(len(ys), np.nan)
    ytop = np.where((wa[:, :] > 0.5).sum(1) > 40)[0].min()
    for i, y in enumerate(ys):
        a, b = edges(foot[y]); w = float(ss(1428 * 2, 1452 * 2, np.float32(y)))
        c, d = edges(wa[y]) if y > ytop + 2 else (np.nan, np.nan)
        a, b = a - 4.5, b + 4.5
        if w < 1 and not np.isnan(c): a, b = c * (1 - w) + a * w, d * (1 - w) + b * w
        Lt[i], Rt[i] = a, b
    Lt, Rt = smooth(Lt, 4), smooth(Rt, 4)
    # source sock silhouette
    src = aS.copy(); src[:, :int(bx0 * 2)] = 0; src[:, int(bx1 * 2):] = 0; src[:1150 * 2] = 0; src[1385 * 2:] = 0
    sy = np.arange(1150 * 2, 1385 * 2); Ls, Rs = np.full(len(sy), np.nan), np.full(len(sy), np.nan)
    for i, y in enumerate(sy): Ls[i], Rs[i] = edges(src[y])
    rows = np.where(~np.isnan(Ls))[0]; stop, sbot = sy[rows.min()], sy[rows.max()]
    Ls, Rs = smooth(Ls, 3), smooth(Rs, 3)
    fb = np.where((foot[y0:y1] > 0.5).sum(1) > 20)[0].max() + y0 + 5
    ymap = np.interp(ys, [1354 * 2, 1440 * 2, 1478 * 2, fb], [1176 * 2, 1226 * 2, 1262 * 2, sbot])
    xs = np.arange(int(fx0 * 2) - 8, int(fx1 * 2) + 8)
    XX, YY = np.meshgrid(xs, ys)
    u = (XX - Lt[:, None]) / (Rt - Lt)[:, None]
    ls = np.interp(ymap, sy, Ls); rs = np.interp(ymap, sy, Rs)
    mx = (ls[:, None] + u * (rs - ls)[:, None]).astype(np.float32); my = np.repeat(ymap[:, None], len(xs), 1).astype(np.float32)
    # the last rows close with the toe curve of the source, so keep its alpha there
    col = cv2.remap(S, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); al = cv2.remap(src, mx, my, cv2.INTER_LINEAR)
    al = np.clip(al, 0, 1) * ss(-0.004, 0.012, u) * (1 - ss(0.988, 1.004, u))
    lim = G(dil((foot > 0.5).astype(np.float32), 5), 1.2)[y0:y1, xs[0]:xs[-1] + 1]
    al = al * np.where(YY < 1452 * 2, 1.0, np.clip(lim * 1.3, 0, 1))
    # knit takes the form of the foot below it
    crop = (slice(y0, y1), slice(xs[0], xs[-1] + 1))
    lb = lum(base[..., :3])[crop]; sh = G(lb, 7) / (G(lb, 60) + 1e-3); f = ss(1470 * 2, 1510 * 2, YY.astype(np.float32))
    col = col * (1 + (np.clip(sh, 0.6, 1.25) - 1) * 0.75 * f)[..., None]
    # tone: match the shaft in the closed plate
    ref = wa[crop] > 0.95; band = ref & (YY < 1432 * 2) & (YY > 1400 * 2)
    g = Fr[crop][band].mean(0) / col[band].mean(0); col = np.clip(col * g, 0, 1); print(side, 'gain', g.round(3), 'top', ytop / 2, 'bottom', fb / 2)
    # a soft contact shade towards the sole
    col = col * (1 - 0.22 * ss(1575 * 2, 1622 * 2, YY.astype(np.float32)))[..., None]
    keep = (wa[crop] > 0.5) * (1 - ss(1424 * 2, 1444 * 2, YY.astype(np.float32))); keep = np.where(YY < 1424 * 2, 1.0, keep)
    A = al * (1 - keep) + wa[crop] * keep; C = col * (1 - keep[..., None]) + Fr[crop] * keep[..., None]
    full = np.zeros((H * K, W * K, 4), np.float32); full[crop] = np.dstack([C, np.clip(A, 0, 1)])
    np.save(f'out/worn_fullsock{side}.npy', full.astype(np.float16)); out[side] = full
bg = np.array([0.06, 0.055, 0.075], np.float32); q = base[..., :3] * aB[..., None] + bg * (1 - aB[..., None])
q2 = q.copy()
for s in 'LR': q2 = q2 * (1 - out[s][..., 3:]) + out[s][..., :3] * out[s][..., 3:]
q3 = q2.copy()
for s in 'LR':
    l = np.load(f'out/worn_shoe{s}.npy').astype(np.float32); q3 = q3 * (1 - l[..., 3:]) + l[..., :3] * l[..., 3:]
c = (slice(1320 * 2, 1640 * 2), slice(340 * 2, 600 * 2))
v = np.concatenate([q[c], q2[c], q3[c], Fr[c] * aF[c][..., None] + bg * (1 - aF[c][..., None])], 1)
cv2.imwrite('view/v_sock.png', (v.clip(0, 1) * 255).astype(np.uint8)[:, :, ::-1])
