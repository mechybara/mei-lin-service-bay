"""body relief (px units, +z to camera) and normals in the front frame"""
from compose import *
import json
NM = json.load(open('nrm/meta.json'))
os.makedirs('geo', exist_ok=True)

def merge_normals(keys):
    """feathered merge of crop normals into a full 2x plane of their own plate"""
    acc = np.zeros((H * K, W * K, 3), np.float32); wt = np.zeros((H * K, W * K), np.float32)
    for k in keys:
        N = np.load(f'nrm/{k}.npy').astype(np.float32); x0, y0, x1, y1 = NM[k][1]
        h, w = N.shape[:2]
        yy_, xx_ = np.mgrid[0:h, 0:w]
        d = np.minimum(np.minimum(xx_ + (999 if x0 <= 190 else 1), w - xx_ + (999 if x1 >= 750 else 0)), np.minimum(yy_ + (999 if y0 == 0 else 1), h - yy_ + (999 if y1 >= 1650 else 0)))
        f = ss(0, 70, d.astype(np.float32)) + 1e-4
        if 'head' in k: f = f * 6
        ye, xe = min(H * K, y0 * 2 + h), min(W * K, x0 * 2 + w)
        acc[y0 * 2:ye, x0 * 2:xe] += (N * f[..., None])[:ye - y0 * 2, :xe - x0 * 2]
        wt[y0 * 2:ye, x0 * 2:xe] += f[:ye - y0 * 2, :xe - x0 * 2]
    N = acc / (wt[..., None] + 1e-6)
    N[wt < 1e-5] = (0, 0, 1)
    return N / (np.linalg.norm(N, axis=2, keepdims=True) + 1e-6)

def solidify(N, a, er=5):
    """extend inner normals across the soft edge"""
    m = ero((a > 0.9).astype(np.float32), er)
    F = pushpull(N, m)
    t = np.clip(m + 0.0, 0, 1)[..., None]
    t = np.stack([G(t[..., 0], 1.5)] * 3, 2) * m[..., None]
    o = N * t + F * (1 - t)
    return o / (np.linalg.norm(o, axis=2, keepdims=True) + 1e-6)

def warpN(N, n):
    mx, my = map2(n)
    return cv2.remap(N, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

def calib(d, N, m, st=2):
    """scale s so that z = -s*d has the slopes the normals ask for (all on the same px grid)"""
    d = G(d, 2.0); gx = -(np.roll(d, -st, 1) - np.roll(d, st, 1)) / (2 * st); gy = -(np.roll(d, -st, 0) - np.roll(d, st, 0)) / (2 * st)
    nz = np.clip(N[..., 2], 0.25, 1); px, py = -N[..., 0] / nz, N[..., 1] / nz
    ok = (m > 0) & (np.abs(px) < 1.6) & (np.abs(py) < 1.6)
    s = 1.0
    for _ in range(12):
        r = np.hypot(s * gx - px, s * gy - py); w = ok / (0.15 + r)
        s = float((w * (gx * px + gy * py)).sum() / ((w * (gx * gx + gy * gy)).sum() + 1e-9))
    return s

if __name__ == '__main__':
    aF = alpha2('front')
    # ---------------- normals
    nF = merge_normals(['front_head', 'front_torso', 'front_hips', 'front_legs', 'front_feet'])
    nO = warpN(merge_normals(['outfit_torso', 'outfit_hips']), 'outfit')
    nB = warpN(merge_normals(['feet_feet']), 'feet')
    T = np.load('out/worn_top.npy')[..., 3].astype(np.float32); S = np.load('out/worn_skirt.npy')[..., 3].astype(np.float32)
    ML = G(poly([(256, 272), (300, 246), (330, 236), (356, 256), (374, 300), (386, 340), (384, 400), (370, 440), (352, 474), (330, 484), (300, 474), (256, 456)]), 5 * K)
    Rt = np.maximum(G(dil(T > 0.05, 14), 4.5), ML); Rs = G(dil(S > 0.05, 10), 4.5)
    Rf = ss(1344, 1357, Y1)
    base = np.load('out/base_clean.npy').astype(np.float32); aB = base[..., 3]
    N = nF.copy()
    for R, M in ((Rt, nO), (Rs, nO), (Rf, nB)):
        N = N * (1 - R[..., None]) + M * R[..., None]
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-6
    N = solidify(N, aB, 3)
    np.save('geo/N_base.npy', N.astype(np.float16)); np.save('geo/N_front.npy', solidify(nF, aF, 3).astype(np.float16))
    cv2.imwrite('view/n_base.png', cv2.resize(((N * 0.5 + 0.5) * np.clip(aB, 0, 1)[..., None] * 255).clip(0, 255).astype(np.uint8)[:, :, ::-1], None, fx=0.3, fy=0.3, interpolation=cv2.INTER_AREA))
    # ---------------- relief at 1x
    half = lambda q: cv2.resize(q, (W, H), interpolation=cv2.INTER_AREA)
    mF1, aB1 = matte('front'), half(aB)
    n1 = half(nF); n1 /= np.linalg.norm(n1, axis=2, keepdims=True)
    dF = pad(np.load('depth/front_1344.npy')).astype(np.float32)
    inner = lambda m, r=5: cv2.erode((m > 0.97).astype(np.uint8), E(r)).astype(np.float32)
    for name, (y0, y1) in dict(head=(20, 230), torso=(260, 560), hips=(560, 860), thigh=(860, 1100), shin=(1120, 1420), foot=(1440, 1610)).items():
        m = inner(mF1, 6) * (yy > y0) * (yy < y1); print('scale from normals', name, round(calib(dF, n1, m), 0))
    SC = 760.0
    zF = (0.568 - dF) * SC
    def state(n):
        M = MAPS[n]; d = pad(np.load(f'depth/{n}_1344.npy')).astype(np.float32); m = matte(n)
        return cv2.remap(d, xx + M[..., 0], yy + M[..., 1], cv2.INTER_LINEAR), cv2.remap(m, xx + M[..., 0], yy + M[..., 1], cv2.INTER_LINEAR)
    def match(z, zref, trust, sig=26):
        a = trust > 0; A = np.stack([z[a], np.ones(a.sum())], 1); w = np.ones(a.sum())
        for _ in range(10):
            c = np.linalg.lstsq(A * w[:, None], zref[a] * w, rcond=None)[0]; r = zref[a] - A @ c; w = 1 / (3 + np.abs(r))
        z = z * c[0] + c[1]; r = (zref - z) * trust; g = G(trust, sig); lf = G(r, sig) / (g + 1e-3)
        lf = pushpull(lf, np.clip(g * 3, 0, 1) * (g > 0.05))
        print('fit', c.round(3), 'residual p95', np.percentile(np.abs(zref - z)[a], 95).round(2)); return z + lf
    t1, s1 = half(T), half(S)
    dO, mO = state('outfit'); trO = inner(np.minimum(mF1, mO), 6) * (cv2.dilate(np.maximum(t1, s1), E(12)) < 0.05) * (yy < 1340)
    zO = match(-dO, zF, trO)
    dB, mB = state('feet'); trB = inner(np.minimum(mF1, mB), 6) * (yy < 1345) * (yy > 900)
    zB = match(-dB, zF, trB)
    R1 = half(np.maximum(Rt, Rs)); Rf1 = half(Rf)
    z = zF * (1 - R1) + zO * R1; z = z * (1 - Rf1) + zB * Rf1
    print('foot relief: base toes', z[1590, 400].round(1), 'heel/ankle', z[1440, 410].round(1), 'front shoe', zF[1590, 410].round(1))
    def finish(z, a, er=4, s=1.2):
        m = cv2.erode((a > 0.9).astype(np.uint8), E(er)).astype(np.float32); f = pushpull(z, m); t = G(m, 1.5) * m; return G(z * t + f * (1 - t), s)
    zb = finish(z, aB1); zf = finish(zF, mF1)
    np.save('geo/Z_base.npy', zb.astype(np.float32)); np.save('geo/Z_front.npy', zf.astype(np.float32))
    v = np.clip((zb + 60) / 180, 0, 1) * (aB1 > 0.3); cv2.imwrite('view/z_base.png', cv2.resize((v * 255).astype(np.uint8), None, fx=0.6, fy=0.6, interpolation=cv2.INTER_AREA))
    print('z range base', np.percentile(zb[aB1 > 0.9], [0.5, 50, 99.5]).round(1))
