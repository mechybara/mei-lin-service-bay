import os, sys, time, glob; sys.path.insert(0,'da3/src')
import torch, numpy as np
if not hasattr(torch.jit,"script"): torch.jit.script=lambda f=None,**k: f
from PIL import Image
from safetensors.torch import load_file
from depth_anything_3.cfg import create_object, load_config
from depth_anything_3.registry import MODEL_REGISTRY
torch.set_num_threads(4)
net=create_object(load_config(MODEL_REGISTRY['da3mono-large'])).eval()
sd=load_file(glob.glob(os.path.expanduser('~')+'/.cache/huggingface/hub/models--depth-anything--DA3MONO-LARGE/snapshots/*/model.safetensors')[0])
sd={k[6:] if k.startswith('model.') else k:v.float() for k,v in sd.items()}
miss,unexp=net.load_state_dict(sd,strict=False); print('missing',len(miss),'unexpected',len(unexp),flush=True)
net=net.float()
mean=np.array([0.485,0.456,0.406]);std=np.array([0.229,0.224,0.225])
def run(im,longside):
    W,H=im.size; s=longside/max(W,H); w=round(W*s/14)*14; h=round(H*s/14)*14
    a=(np.asarray(im.resize((w,h),Image.LANCZOS)).astype(np.float32)/255-mean)/std
    x=torch.from_numpy(a.transpose(2,0,1)).float()[None,None]
    with torch.inference_mode(): out=net(x,None,None,[],False,False,"first")
    d=out['depth'].squeeze().float().numpy()
    return np.asarray(Image.fromarray(d,mode='F').resize((W,H),Image.BICUBIC)), out
if __name__=='__main__':
    ls=int(sys.argv[1])
    for n in sys.argv[2:]:
        t=time.time(); im=Image.open(f'src/{n}.png').convert('RGB'); d,out=run(im,ls)
        np.save(f'depth/{n}_{ls}.npy',d)
        a=np.load(f'matte/{n}.npy')>0.6 if glob.glob(f'matte/{n}.npy') else d<np.percentile(d,60)
        lo,hi=np.percentile(d[a],[0.5,99.5]); v=np.clip((hi-d)/(hi-lo),0,1); Image.fromarray((v*255*(a|False)).astype(np.uint8)).save(f'depth/{n}_{ls}.png')
        print(n,d.shape,'fg depth range',lo,hi,round(time.time()-t,1),'s',list(out.keys()),flush=True)
