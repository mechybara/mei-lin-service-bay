"""everything the site loads, in one folder: straight-alpha colour plates, packed normals, relief meshes with seat and float
targets, cavity walls and seat outlines. One unit is one source pixel, +z towards the camera."""
import json, os, sys
from compose import *
from lm_sheet import PC
from morph import matteB, field, untangle, jac
from PIL import Image
DST = sys.argv[1] if len(sys.argv) > 1 else 'pack'
os.makedirs(DST, exist_ok=True)
Q = 16.0
CROP = {'top': 'tee', 'skirt': 'skirt', 'sockL': 'socks', 'sockR': 'socks', 'shoeL': 'shoeA', 'shoeR': 'shoeB'}
SHELL = ('faL', 'faR', 'shL', 'shR', 'soL', 'soR', 'hiL', 'hiR', 'port')
ORDER = ('shoeL', 'shoeR', 'sockL', 'sockR', 'top', 'skirt') + SHELL
dmeta = json.load(open('depthc/meta.json'))
u8 = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
half = lambda q: cv2.resize(q, (W, H), interpolation=cv2.INTER_AREA)
nrm = lambda q: q / (np.linalg.norm(q, axis=2, keepdims=True) + 1e-6)
blob = bytearray()

def put(a):
    while len(blob) % 4: blob.append(0)
    o = len(blob); blob.extend(a.tobytes()); return [o, int(a.size)]
def q16(a): return np.clip(np.round(np.asarray(a) * Q), -32767, 32767).astype('<i2')
def bbox(a, t=0.012, pad=4):
    ys, xs = np.where(a > t); return max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad), min(a.shape[1], int(xs.max()) + 1 + pad), min(a.shape[0], int(ys.max()) + 1 + pad)
def edges(b): return [b[0] / K - .5, b[1] / K - .5, b[2] / K - .5, b[3] / K - .5]
def samp(z, x, y): return cv2.remap(z.astype(np.float32), np.asarray(x, np.float32), np.asarray(y, np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
def save(name, rgb, a=None, q=90, lossless=False):
    im = Image.fromarray(np.dstack([u8(rgb), u8(a)]) if a is not None else u8(rgb)); p = f'{DST}/{name}.webp'
    im.save(p, 'WEBP', quality=q, method=6, exact=True, lossless=lossless); print(name, im.size, os.path.getsize(p) // 1024, 'KB', flush=True)
def save_n(name, N, a, b=None, sigma=0.7):
    """normals at half size, xy in rg, b free"""
    m = (a > 0.6).astype(np.float32); N = pushpull(N, m) * (1 - m[..., None]) + N * m[..., None]; N = np.stack([G(N[..., i], sigma) for i in range(3)], 2)
    s = (N.shape[1] // 2, N.shape[0] // 2); N = nrm(cv2.resize(N, s, interpolation=cv2.INTER_AREA)); b = np.zeros(s[::-1], np.float32) if b is None else cv2.resize(b, s, interpolation=cv2.INTER_AREA)
    e = np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, b]); e[..., :2] = np.round(e[..., :2] * 127) / 127
    save(name, e, None, 100, True)
def grid_mesh(x0, y0, x1, y1, st, keep):
    xs = np.arange(x0, x1 + st * .99, st); ys = np.arange(y0, y1 + st * .99, st); gx, gy = np.meshgrid(xs, ys); k = keep(gx, gy)
    c = k[:-1, :-1] | k[1:, :-1] | k[:-1, 1:] | k[1:, 1:]; idx = np.arange(gx.size).reshape(gx.shape); a, b, d, e = idx[:-1, :-1][c], idx[:-1, 1:][c], idx[1:, :-1][c], idx[1:, 1:][c]
    t = np.stack([a, d, b, b, d, e], 1).ravel(); u, inv_ = np.unique(t, return_inverse=True); return gx.ravel()[u], gy.ravel()[u], inv_, u, gx, gy, c
def cone(z, L, blur=1.0):
    """raises whatever lies at the foot of a cliff until nothing is steeper than L. The front view cannot change (vertices
    slide along the lens rays), but turned sideways a rim now shows a short clean flank instead of a long smeared wall."""
    z = z.astype(np.float32).copy()
    for _ in range(60):
        m = z.copy(); p = np.pad(z, 1, mode='edge')
        for dx, dy, d in ((0, 1, 1), (2, 1, 1), (1, 0, 1), (1, 2, 1), (0, 0, 1.414), (2, 0, 1.414), (0, 2, 1.414), (2, 2, 1.414)): np.maximum(m, p[dy:dy + z.shape[0], dx:dx + z.shape[1]] - L * d, out=m)
        if float(np.abs(m - z).max()) < .02: break
        z = m
    return G(z, blur)
def mend(rgb, a, hid, t=.25):
    """under the hair the sheer layer is a reconstruction with pinholes and a saw-toothed outline: refill it from inside and
    redraw its edge as one smooth curve. Everything that can be seen stays exactly as it was solved"""
    from scipy.ndimage import binary_fill_holes
    solid = binary_fill_holes(cv2.morphologyEx((a > t).astype(np.uint8), cv2.MORPH_CLOSE, E(4)) > 0); S = ss(.32, .68, G(solid.astype(np.float32), 1.9)); core = ((cv2.erode(solid.astype(np.uint8), E(3)) > 0) & (a > t + .08)).astype(np.float32)
    q = np.dstack([rgb, a[..., None]]); f = pushpull(q, core); k = core[..., None]; r = q * k + f * (1 - k); r[..., 3] *= S; h = np.clip(hid, 0, 1)[..., None]; r = q * (1 - h) + r * h; return np.clip(r[..., :3], 0, 1), np.clip(r[..., 3], 0, 1)
def index(i, n): return dict(idx=put(i.astype('<u4' if n > 65535 else '<u2')), wide=bool(n > 65535))
def rings(m):
    cs, _ = cv2.findContours((m > .5).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); c = max(cs, key=cv2.contourArea)[:, 0].astype(np.float64); return (c + .5) / K - .5
def resample(p, n):
    p = np.vstack([p, p[:1]]); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; t = np.linspace(0, d[-1], n + 1)[:-1]; return np.stack([np.interp(t, d, p[:, i]) for i in (0, 1)], 1), d[-1]
class Atlas:
    def __init__(s, w): s.w, s.items = w, []
    def add(s, key, rgb, a, N, e=None): s.items.append([key, rgb, a, N, e])
    def build(s, name, q=90, pad=4):
        s.items.sort(key=lambda t: -t[1].shape[0]); x = y = pad; row = 0; pos = {}
        for key, rgb, *_ in s.items:
            h, w = rgb.shape[:2]
            if x + w + pad > s.w: x = pad; y += row + pad; row = 0
            pos[key] = (x, y); x += (w + pad + 1) // 2 * 2; row = max(row, (h + 1) // 2 * 2)
        Hh = (y + row + pad + 7) // 8 * 8; C = np.zeros((Hh, s.w, 3), np.float32); A = np.zeros((Hh, s.w), np.float32); Nn = np.zeros((Hh, s.w, 3), np.float32); Nn[..., 2] = 1; Em = np.zeros((Hh, s.w), np.float32); R = {}
        for key, rgb, a, N, e in s.items:
            h, w = rgb.shape[:2]; x, y = pos[key]; sl = (slice(y, y + h), slice(x, x + w)); C[sl] = rgb; A[sl] = a; Nn[sl] = N
            if e is not None: Em[sl] = e
            R[key] = [x / s.w, y / Hh, (x + w) / s.w, (y + h) / Hh]
        save(name, C, A, q); save_n(name + '-n', Nn, np.maximum(A, 0), Em); return R, [s.w, Hh]

if __name__ == '__main__':
    B = np.load('out/layer_body2.npy').astype(np.float32); Hd = np.load('out/layer_head3.npy').astype(np.float32)
    sp = (X1 > 303) & (X1 < 313) & (Y1 > 283) & (Y1 < 293) & (Hd[..., :3].max(2) < .24); Hd[..., 3] *= 1 - np.clip(dil(sp.astype(np.float32), 2), 0, 1) # a stray speck of matte on her right sleeve
    Zb, Zh, Zf = [np.load(f'geo/Z_{n}.npy').astype(np.float32) for n in ('body', 'head', 'front')]
    Nb, Nh, Nf = [np.load(f'geo/N_{n}.npy').astype(np.float32) for n in ('body', 'head', 'front')]
    Zb = cone(Zb, 1.7); Zh = cone(np.maximum(Zh, Zb + 3), 1.9)
    polys_ = dict(np.load('mask/inner_front.npz')); bbs = np.load('out/int_bbox.npz'); man = dict(unit=1, frame=[W, H], q=Q, parts={}, inner={})
    hh = half(Hd[..., 3])
    # ------------------------------------------------ body with every opening cut
    C = B[..., :3].copy(); hole = np.zeros((H * K, W * K), np.float32)
    for k in SHELL:
        r = np.load(f'out/rim_{k}.npy').astype(np.float32); c, w, h = r[..., :3], r[..., 3], r[..., 4]
        if k in ('soL', 'soR'): # where the art shows sleeve or hair instead of an edge, paint the same silicone lip on clean skin
            dh = distance_transform_edt(h < .5) / K; side = np.interp(Y1[:, 0], [270, 300, 330, 350, 372, 400], [606, 607, 610, 616, 623, 630])[:, None] - X1 if k == 'soR' else X1 - np.interp(Y1[:, 0], [270, 300, 330, 350, 380, 400], [330, 334, 334, 330, 316, 306])[:, None]
            z = ss(-3, 3, side) * (dh < 12); lip = np.exp(-((dh - 2.0) / 1.1) ** 2); core = np.exp(-(dh / .8) ** 2); p = np.clip(B[..., :3] * (1 + .13 * lip[..., None]) * (1 - .5 * core[..., None]), 0, 1)
            c = c * (1 - z[..., None]) + p * z[..., None]; w = np.maximum(w * (1 - z) + ss(5.5, 3.0, dh) * z, h)
        C = C * (1 - w[..., None]) + c * w[..., None]; hole = np.maximum(hole, h)
    aB = np.clip(B[..., 3], 0, 1); a_open = aB * (1 - hole); C = C * (hole < .5)[..., None] + pushpull(C, ((hole < .02) & (aB > .5)).astype(np.float32)) * (hole >= .5)[..., None]
    b = bbox(aB); sl = (slice(b[1], b[3]), slice(b[0], b[2])); save('body', C[sl], a_open[sl], 94); save_n('body-n', Nb[sl], aB[sl]); al = half(a_open)
    def mesh_layer(z, a, b, st):
        e = edges(b); A = cv2.dilate((half(a) > .004).astype(np.uint8), E(2)); x, y, i, *_ = grid_mesh(e[0], e[1], e[2], e[3], st, lambda gx, gy: samp(A.astype(np.float32), gx, gy) > .01)
        p = np.stack([x, y, samp(z, x[None], y[None])[0]], 1); return dict(box=e, n=len(x), pos=put(q16(p)), **index(i, len(x)))
    man['body'] = mesh_layer(Zb, a_open, b, 5); print('body', man['body']['n'])
    b = bbox(Hd[..., 3]); sl = (slice(b[1], b[3]), slice(b[0], b[2])); hf = pushpull(Hd[..., :3], (Hd[..., 3] > .5).astype(np.float32)); t = ss(0, .2, Hd[..., 3])[..., None]; save('head', (Hd[..., :3] * t + hf * (1 - t))[sl], np.clip(Hd[..., 3], 0, 1)[sl], 96); save_n('head-n', Nh[sl], Hd[..., 3][sl])
    man['head'] = mesh_layer(Zh, Hd[..., 3], b, 4); print('head', man['head']['n'])
    # ------------------------------------------------ interiors, walls
    at = Atlas(1024)
    for k in SHELL:
        n = STATE[k]; bb = bbs[k].tolist(); I = np.load(f'out/int_{k}.npy').astype(np.float32); c = np.clip(I[..., :3], 0, 1); p = polys_[k]; h = poly(p); sl = (slice(bb[1], bb[3]), slice(bb[0], bb[2]))
        if k == 'soR': # a strip of sleeve stays inside the cut in the art: mirror the machinery over it
            x1, y1 = X1[sl], Y1[sl]; e = np.interp(y1[:, 0], [270, 300, 330, 350, 372, 400], [606.5, 607.5, 610, 616, 624, 632])[:, None]; d = e - x1; mx = ((np.where(d > 0, e + d, x1) + .5) * K - .5 - bb[0]).astype(np.float32); my = np.arange(c.shape[0], dtype=np.float32)[:, None].repeat(c.shape[1], 1); m = cv2.remap(c, mx, my, cv2.INTER_LINEAR); t = np.exp(-(np.maximum(d, 0) / 5.5) ** 1.5)[..., None]; c = np.where((d > 0)[..., None], m * t + np.array([.055, .045, .05], np.float32) * (1 - t), c)
        # past the cut the machinery is folded outward about the nearest edge pixel. That pixel jumps, so the fold is jagged: soften the folded side only
        fd = distance_transform_edt(ero((h > .5).astype(np.float32), 3)[sl] < .5); t = ss(0, 1.5, fd)[..., None]; c = c * (1 - t) + np.stack([G(c[..., i], 1.7) for i in range(3)], 2) * t
        mc, N0 = dmeta['in_' + k][1], np.load(f'nrm/in_{k}.npy').astype(np.float32); q = np.load(f'nrm/in_{k}_d.npz'); D = q['d']; md = np.median(D); zm = (md - D) * float(q['fx']) / md / K
        M = MAPS[n]; u, v = (xx + M[..., 0] - mc[0] + .5) * K - .5, (yy + M[..., 1] - mc[1] + .5) * K - .5; zz = cv2.remap(zm, u.astype(np.float32), v.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); okc = (u > 2) & (v > 2) & (u < zm.shape[1] - 3) & (v < zm.shape[0] - 3)
        h1 = half(h); dist = distance_transform_edt(h1 < .5); ring = (dist > 3) & (dist < 13) & okc & (half(aB) > .97) & (hh < .05)
        if k[:2] == 'hi': ring &= yy > 818
        if k == 'soR': ring &= xx > 628
        A = np.stack([np.ones(ring.sum()), xx[ring] - p[:, 0].mean(), yy[ring] - p[:, 1].mean()], 1); r = Zb[ring] - zz[ring]; w = np.ones(len(r))
        for _ in range(12): s = np.linalg.lstsq(np.vstack([A * w[:, None], np.diag([0, 60, 60])]), np.r_[r * w, 0, 0, 0], rcond=None)[0]; w = 1 / (2 + np.abs(r - A @ s))
        zi = zz + s[0] + s[1] * (xx - p[:, 0].mean()) + s[2] * (yy - p[:, 1].mean()); ins = cv2.erode((h1 > .6).astype(np.uint8), E(3)).astype(np.float32); zr = pushpull(Zb, ((dist > 1) & (dist < 8)).astype(np.float32)); md_ = -np.median((zi - zr)[ins > 0]) if (ins > 0).any() else 16; rel = np.minimum((zi - zr) * float(np.clip(21 / max(md_, 1), 1.12, 2.3)) - 3, -6); rel = pushpull(rel, ins) * (1 - ins) + rel * ins; rel = G(rel, .7); zi = zr + rel
        print('interior', k, 'below rim p5/50/95', np.percentile(rel[ins > 0], [5, 50, 95]).round(1), 'tilt', s.round(2))
        Mx, My = map2(n); Nw = nrm(cv2.remap(N0, ((Mx + .5) / K - .5 - mc[0] + .5) * K - .5, ((My + .5) / K - .5 - mc[1] + .5) * K - .5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE))[sl]
        l = c.min(2); mxl = c.max(2); nl, lb, st_, cen = cv2.connectedComponentsWithStats(((l > .80) & (h[sl] > .5)).astype(np.uint8)); em = np.zeros_like(l); led = []; yy2, xx2 = np.mgrid[0:l.shape[0], 0:l.shape[1]].astype(np.float32)
        for j in range(1, nl):
            if not 8 <= st_[j, 4] <= 500 or max(st_[j, 2], st_[j, 3]) > 2.0 * min(st_[j, 2], st_[j, 3]): continue
            cx, cy = cen[j]; rr = np.hypot(xx2 - cx, yy2 - cy); ro = np.sqrt(st_[j, 4] / np.pi); an = (rr > ro + 1.5) & (rr < ro + 5.5); bl = c[an]
            if (bl[:, 2] - bl[:, 0]).mean() < .17 or bl[:, 2].mean() < .55: continue
            em = np.maximum(em, ss(.40, .95, c[..., 2]) * np.exp(-(rr / (ro + 5.0)) ** 2.4)); led.append([round(float((cx + bb[0] + .5) / K - .5), 1), round(float((cy + bb[1] + .5) / K - .5), 1)])
        l = mxl
        print('  lamps', k, led)
        at.add(k, c, np.ones_like(l), Nw, em)
        e = edges(bb); st = 3 if k == 'port' else 4; kd = (distance_transform_edt(h1 < .5) < 24).astype(np.float32); x, y, i, *_ = grid_mesh(e[0], e[1], e[2], e[3], st, lambda gx, gy: samp(kd, gx, gy) > .5); g = np.stack([x, y, samp(zi, x[None], y[None])[0]], 1)
        o, per = resample(p, int(round(np.linalg.norm(np.diff(np.vstack([p, p[:1]]), axis=0), axis=1).sum() / 3.5))); zt = samp(G(zr, 1.0), o[None, :, 0], o[None, :, 1])[0]; man['inner'][k] = dict(box=e, n=len(x), pos=put(q16(g)), **index(i, len(x)), rim=put(q16(np.column_stack([o, zt]))), leds=led)
    R, size = at.build('inner', 94); man['innerTex'] = size
    for k in SHELL: man['inner'][k]['uv'] = R[k]
    # ------------------------------------------------ the fifteen pieces
    at = Atlas(2048); geo = {}
    worn = {'top': 'worn_top3', 'skirt': 'worn_skirt2', 'sockL': 'worn_fullsockL', 'sockR': 'worn_fullsockR', 'shoeL': 'worn_shoeL', 'shoeR': 'worn_shoeR'}
    Nstate = {n: None for n in PC}
    for k in ORDER:
        n, pb = PC[k]; ck = CROP.get(k, 'shell_' + k); mc = dmeta[ck][1]
        if k in worn: w = np.load(f'out/{worn[k]}.npy').astype(np.float32); sc, sa, sn = w[..., :3], np.clip(w[..., 3], 0, 1), Nf
        else: sc, sa, sn = B[..., :3], np.clip(np.load(f'out/shellmask_{k}.npy').astype(np.float32), 0, 1), Nb
        if k[:4] == 'shoe': # hairline slivers the matte left along the sock
            sa = sa * G(dil(cv2.morphologyEx((sa > .5).astype(np.uint8), cv2.MORPH_OPEN, E(3)).astype(np.float32), 4), .8)
        if k in SHELL: # one island only: no slivers of whatever the outline also crossed
            nn, lb, st_, _ = cv2.connectedComponentsWithStats((sa > .3).astype(np.uint8)); sa = sa * G(dil((lb == 1 + int(np.argmax(st_[1:, 4]))).astype(np.float32), 3), .8)
        sb = bbox(sa); s1 = (slice(sb[1], sb[3]), slice(sb[0], sb[2])); at.add(k + '/s', sc[s1], sa[s1], (sn if k not in ('sockL', 'sockR') else Nf * .5 + Nb * .5)[s1])
        fa = matteB(k); fb = bbox(fa); f1 = (slice(fb[1], fb[3]), slice(fb[0], fb[2])); fn = np.zeros((H * K, W * K, 3), np.float32); fn[..., 2] = 1; Nc = np.load(f'nrm/{ck}.npy').astype(np.float32); fn[mc[1] * K:mc[1] * K + Nc.shape[0], mc[0] * K:mc[0] * K + Nc.shape[1]] = Nc[:H * K - mc[1] * K, :W * K - mc[0] * K]; at.add(k + '/f', fg(n)[f1], fa[f1], fn[f1])
        # seat relief
        if k in SHELL: zs = Zb + .4
        else:
            m = cv2.erode(((half(sa) > .6) & (hh < .03)).astype(np.uint8), E(2)).astype(np.float32); lo = {'top': 1.6, 'skirt': 2.0}.get(k, 1.0); hi = {'top': 16, 'skirt': 34}.get(k, 60); d = np.clip(Zf - Zb, lo, hi); d = pushpull(d, m) * (1 - m) + d * m
            if k == 'top': d = np.where(hh > .03, np.minimum(d, 3.0), d)
            zs = Zb + G(d, 1.5)
            if k[:4] in ('sock', 'shoe'): zs = pushpull(np.maximum(Zb + lo, Zf - (0 if k[:4] == 'shoe' else 4)), m) * (1 - m) + np.maximum(Zb + lo, Zf - (0 if k[:4] == 'shoe' else 4)) * m; zs = G(zs, 1.0)
            zs = cone(zs, 1.7)
        # float relief from the metric crop
        q = np.load(f'nrm/{ck}_d.npz'); D = q['d']; ca = np.zeros_like(D); yy1, xx1 = mc[1] * K, mc[0] * K; sub = fa[yy1:yy1 + D.shape[0], xx1:xx1 + D.shape[1]]; ca[:sub.shape[0], :sub.shape[1]] = sub; ok = cv2.erode((ca > .95).astype(np.uint8), E(3)).astype(np.float32); md = np.median(D[ok > 0]); zm = np.clip((md - D) * float(q['fx']) / md / K, -70, 70); zm = pushpull(zm, ok) * (1 - ok) + zm * ok; zm = G(cv2.resize(cone(cv2.resize(zm, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA), 2.0, .8), zm.shape[::-1], interpolation=cv2.INTER_LINEAR), 1.2)
        f, P, Qp = field(k); st = 4
        mg = 30 if k == 'skirt' else 16; x0, y0, x1, y1 = pb[0] - mg, pb[1] - mg, pb[2] + mg + 1, pb[3] + mg + 1; gx, gy = np.meshgrid(np.arange(x0, x1, st), np.arange(y0, y1, st)); S2 = f(np.stack([gx.ravel(), gy.ravel()], 1).astype(float)).reshape(*gx.shape, 2).astype(np.float32); S2, n0, n1 = untangle(S2, st)
        fA = cv2.dilate((half(fa) > .004).astype(np.uint8), E(2)).astype(np.float32); sA = cv2.dilate((half(sa) > .004).astype(np.uint8), E(2)).astype(np.float32)
        kp = (samp(fA, gx, gy) > .01) | (samp(sA, S2[..., 0], S2[..., 1]) > .01); c = kp[:-1, :-1] | kp[1:, :-1] | kp[:-1, 1:] | kp[1:, 1:]; idx = np.arange(gx.size).reshape(gx.shape); a_, b_, d_, e_ = idx[:-1, :-1][c], idx[:-1, 1:][c], idx[1:, :-1][c], idx[1:, 1:][c]; t = np.stack([a_, d_, b_, b_, d_, e_], 1).ravel(); u_, i = np.unique(t, return_inverse=True)
        sx, sy = S2[..., 0].ravel()[u_], S2[..., 1].ravel()[u_]; fx, fy = gx.ravel()[u_].astype(np.float32), gy.ravel()[u_].astype(np.float32); zsv = samp(zs, sx[None], sy[None])[0]; zfv = samp(zm, ((fx + .5 - mc[0]) * K - .5)[None], ((fy + .5 - mc[1]) * K - .5)[None])[0]
        fc = [(edges(fb)[0] + edges(fb)[2]) / 2, (edges(fb)[1] + edges(fb)[3]) / 2]; zfv = zfv - np.median(zfv)
        # is every visible px of the seat covered by the warped mesh
        cov = np.zeros((H * K, W * K), np.uint8); tri = ((np.stack([sx, sy], 1)[i.reshape(-1, 3)] + .5) * K - .5)
        for tt in tri: cv2.fillConvexPoly(cov, np.round(tt * 16).astype(np.int32), 1, lineType=8, shift=4)
        miss = int(((sa > .1) & (cov == 0)).sum()); pk = ((samp(half(sa), sx[None], sy[None])[0] > .5) * 1 + (samp(half(fa), fx[None], fy[None])[0] > .5) * 2).astype(np.uint8)
        o, per = resample(rings(sa), 120); co = np.array([-1.0, 0]); seatc = [(edges(sb)[0] + edges(sb)[2]) / 2, (edges(sb)[1] + edges(sb)[3]) / 2]
        A2, B2 = P - P.mean(0), Qp - Qp.mean(0); scale = float(np.sqrt((A2 ** 2).sum() / (B2 ** 2).sum())); U_, s_, Vt = np.linalg.svd(B2.T @ A2); Rr = Vt.T @ np.diag([1, np.sign(np.linalg.det(Vt.T @ U_.T))]) @ U_.T; rot = float(np.degrees(np.arctan2(Rr[1, 0], Rr[0, 0])))
        man['parts'][k] = dict(n=len(u_), seatBox=edges(sb), floatBox=edges(fb), seatC=[round(v, 2) for v in seatc], floatC=[round(v, 2) for v in fc], scale=round(scale, 4), rot=round(rot, 2), seat=put(q16(np.stack([sx, sy, zsv], 1))), float=put(q16(np.stack([fx - fc[0], fy - fc[1], zfv], 1))), pick=put(pk), **index(i, len(u_)), outline=put(q16(np.column_stack([o, samp(zs, o[None, :, 0], o[None, :, 1])[0]]))))
        print(k, 'verts', len(u_), 'folds', n0, '->', n1, 'uncovered seat px', miss, 'scale', round(scale, 3), 'rot', round(rot, 1), 'z float', np.percentile(zfv, [2, 98]).round(0), flush=True)
    R, size = at.build('parts', 93); man['partsTex'] = size
    for k in ORDER: man['parts'][k]['seatUV'] = R[k + '/s']; man['parts'][k]['floatUV'] = R[k + '/f']
    open(f'{DST}/mei.bin', 'wb').write(blob); json.dump(man, open(f'{DST}/mei.json', 'w'), separators=(',', ':')); print('geometry', len(blob) // 1024, 'KB', 'manifest', os.path.getsize(f'{DST}/mei.json') // 1024, 'KB'); print('total', sum(os.path.getsize(f'{DST}/{f}') for f in os.listdir(DST)) // 1024, 'KB')
