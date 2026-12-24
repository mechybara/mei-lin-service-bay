"""recomposes the closed figure from the files the site actually loads and measures it against the registered front plate"""
import json, sys
from pathlib import Path
from compose import *
from PIL import Image
SRC = sys.argv[1] if len(sys.argv) > 1 else str(Path(__file__).resolve().parents[2] / 'public/assets'); OUT = sys.argv[2] if len(sys.argv) > 2 else 'view'
man = json.load(open(f'{SRC}/mei.json')); im = lambda n: np.asarray(Image.open(f'{SRC}/{n}.webp').convert('RGBA')).astype(np.float32) / 255
parts, body, head = im('parts'), im('body'), im('head'); ph, pw = parts.shape[:2]
def place(cv, src, box):
    x, y = round((box[0] + .5) * K), round((box[1] + .5) * K); h, w = src.shape[:2]; s = cv[y:y + h, x:x + w]; a = src[..., 3:]; s[:] = s * (1 - a) + src[..., :3] * a
def seat(k):
    p = man['parts'][k]; u = p['seatUV']; return parts[round(u[1] * ph):round(u[3] * ph), round(u[0] * pw):round(u[2] * pw)], p['seatBox']
Fr, aF = fg('front'), alpha2('front'); plate = Fr * aF[..., None] + BG * (1 - aF[..., None]); q = np.zeros_like(plate) + BG
place(q, body, man['body']['box'])
for k in ('port', 'hiL', 'hiR', 'soL', 'soR', 'shL', 'shR', 'faL', 'faR', 'sockL', 'sockR', 'shoeL', 'shoeR', 'skirt', 'top'): place(q, *seat(k))
# on her left the hair falls behind the shoulder: the head shader stops it at this contour
TUCK = np.array([(545, 256), (556, 264.5), (560, 267), (564, 269.5), (568, 271.3), (572, 272.8), (580, 274.6), (588, 277), (596, 278.6), (604, 279.6), (614, 281.2), (626, 283.4)], np.float32)
hb = man['head']['box']; hy, hx = np.mgrid[0:head.shape[0], 0:head.shape[1]].astype(np.float32); hx = hx / K + hb[0]; hy = hy / K + hb[1]
head = head.copy(); head[..., 3] *= 1 - ss(-.3, 1.1, hy - np.interp(hx, TUCK[:, 0], TUCK[:, 1])) * ss(553, 558, hx) * (hy > 262)
place(q, head, man['head']['box'])
e = np.abs(q - plate).mean(2); f = aF > .5; core = cv2.erode(f.astype(np.uint8), E(6)) > 0
print('whole figure  mean %.4f  p95 %.3f  p99.5 %.3f' % (e[f].mean(), *np.percentile(e[f], [95, 99.5]))); print('inside edges  mean %.4f  p95 %.3f  p99.5 %.3f' % (e[core].mean(), *np.percentile(e[core], [95, 99.5])))
for n, r in dict(face=(400, 90, 530, 235), hair=(290, 20, 640, 480), crop=(330, 270, 640, 510), waist=(370, 500, 590, 660), skirt=(310, 600, 650, 850), thighs=(320, 850, 640, 1090), shins=(340, 1090, 610, 1360), feet=(330, 1360, 620, 1640), armL=(230, 380, 340, 900), armR=(600, 380, 720, 900)).items():
    s = (slice(r[1] * K, r[3] * K), slice(r[0] * K, r[2] * K)); m = f[s]; print('%-7s mean %.4f  p95 %.3f' % (n, e[s][m].mean(), np.percentile(e[s][m], 95)))
w8 = lambda p, a: cv2.imwrite(p, (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1]); w8(f'{OUT}/cc_err.png', np.repeat(cv2.resize(e, (W, H), interpolation=cv2.INTER_AREA)[..., None] * 5, 3, 2)); w8(f'{OUT}/cc_re.png', q); w8(f'{OUT}/cc_plate.png', plate)
