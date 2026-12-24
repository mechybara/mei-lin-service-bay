import torch, numpy as np, time, sys
from PIL import Image
from transformers import AutoModelForImageSegmentation
from torchvision import transforms
torch.set_num_threads(4)
m=AutoModelForImageSegmentation.from_pretrained("ZhengPeng7/BiRefNet_HR-matting",trust_remote_code=True).eval().float()
tf=transforms.Compose([transforms.ToTensor(),transforms.Normalize([0.485,0.456,0.406],[0.229,0.224,0.225])])
for n in sys.argv[1:]:
    t=time.time()
    im=Image.open(f'src/{n}.png').convert('RGB'); W,H=im.size
    # pad to square so the 9:16 figure keeps its aspect ratio
    s=max(W,H); bg=tuple(int(v) for v in np.asarray(im)[:30].reshape(-1,3).mean(0))
    sq=Image.new('RGB',(s,s),bg); ox=(s-W)//2; oy=(s-H)//2; sq.paste(im,(ox,oy))
    x=tf(sq.resize((2048,2048),Image.LANCZOS))[None]
    with torch.no_grad(): p=m(x)[-1].sigmoid()[0,0].numpy()
    a=Image.fromarray((p*65535).astype(np.uint16).astype(np.int32),mode='I').convert('F') if False else Image.fromarray(p.astype(np.float32),mode='F')
    a=a.resize((s,s),Image.LANCZOS); a=np.clip(np.asarray(a),0,1)[oy:oy+H,ox:ox+W]
    np.save(f'matte/{n}.npy',a.astype(np.float32)); Image.fromarray((a*255).astype(np.uint8)).save(f'matte/{n}.png')
    print(n,W,H,round(time.time()-t,1),'s',flush=True)
