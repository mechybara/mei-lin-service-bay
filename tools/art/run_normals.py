"""MoGe-2 normals (and its own depth) on overlapping 2x crops of every plate"""
import sys, time, json, os
sys.path.insert(0, 'MoGe')
import numpy as np, cv2, torch
from huggingface_hub import hf_hub_download
from moge.model.v2 import MoGeModel
torch.set_num_threads(4)
os.makedirs('nrm', exist_ok=True)
J = {
    'front_head': ('front', (290, 0, 650, 360)),
    'front_torso': ('front', (190, 230, 750, 660)),
    'front_hips': ('front', (190, 540, 750, 960)),
    'front_legs': ('front', (300, 880, 640, 1370)),
    'front_feet': ('front', (320, 1290, 620, 1660)),
    'outfit_torso': ('outfit', (190, 230, 750, 660)),
    'outfit_hips': ('outfit', (190, 540, 750, 960)),
    'feet_feet': ('feet', (320, 1290, 620, 1660)),
}
J['side_full'] = ('side', (190, 0, 750, 1670))
J['back_full'] = ('back', (190, 0, 750, 1670))
J['side_head'] = ('side', (290, 0, 650, 360))
J['back_head'] = ('back', (270, 0, 670, 400))
dm = json.load(open('depthc/meta.json'))
for k, (n, b) in dm.items():
    if k != 'head':
        J[k] = (n, tuple(b))
net = MoGeModel.from_pretrained(hf_hub_download('microsoft/moge-2-vitl-normal', 'model.pt')).eval().float()
meta = {}
only = sys.argv[1:]
for k, (n, (x0, y0, x1, y1)) in J.items():
    meta[k] = (n, [x0, y0, x1, y1])
    if only and k not in only:
        continue
    if os.path.exists(f'nrm/{k}.npy') and not only:
        continue
    t = time.time()
    im = cv2.imread(f'sr/{n}_2x.png')[y0 * 2:y1 * 2, x0 * 2:x1 * 2, ::-1].astype(np.float32) / 255
    h, w = im.shape[:2]
    s = min(1.0, (1500 if 'full' in k else 900) / max(h, w))
    a = cv2.resize(im, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA) if s < 1 else im
    with torch.inference_mode():
        o = net.infer(torch.from_numpy(a.copy()).permute(2, 0, 1), resolution_level=9, use_fp16=False, apply_mask=False, force_projection=False)
    N = o['normal'].numpy()
    N = np.stack([N[..., 0], -N[..., 1], -N[..., 2]], -1)
    N = cv2.resize(N, (w, h), interpolation=cv2.INTER_CUBIC)
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-6
    np.save(f'nrm/{k}.npy', N.astype(np.float16))
    D = cv2.resize(o['depth'].numpy(), (w, h), interpolation=cv2.INTER_LINEAR)
    fx = float(o['intrinsics'][0, 0]) * w
    np.savez(f'nrm/{k}_d.npz', d=D.astype(np.float32), fx=fx)
    cv2.imwrite(f'nrm/{k}.png', ((N * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)[:, :, ::-1])
    print(k, N.shape, 'nz median', round(float(np.median(N[..., 2])), 3), 'fx', round(fx), round(time.time() - t, 1), 's', flush=True)
json.dump(meta, open('nrm/meta.json', 'w'))
print('ALL DONE', flush=True)
