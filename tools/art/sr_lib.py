import torch, torch.nn as nn, torch.nn.functional as F, numpy as np
torch.set_num_threads(4)
class RDB(nn.Module):
    def __init__(s,nf=64,gc=32):
        super().__init__(); s.conv1=nn.Conv2d(nf,gc,3,1,1); s.conv2=nn.Conv2d(nf+gc,gc,3,1,1); s.conv3=nn.Conv2d(nf+2*gc,gc,3,1,1); s.conv4=nn.Conv2d(nf+3*gc,gc,3,1,1); s.conv5=nn.Conv2d(nf+4*gc,nf,3,1,1); s.l=nn.LeakyReLU(0.2,True)
    def forward(s,x):
        a=s.l(s.conv1(x)); b=s.l(s.conv2(torch.cat((x,a),1))); c=s.l(s.conv3(torch.cat((x,a,b),1))); d=s.l(s.conv4(torch.cat((x,a,b,c),1))); return s.conv5(torch.cat((x,a,b,c,d),1))*0.2+x
class RRDB(nn.Module):
    def __init__(s,nf,gc=32): super().__init__(); s.rdb1=RDB(nf,gc); s.rdb2=RDB(nf,gc); s.rdb3=RDB(nf,gc)
    def forward(s,x): return s.rdb3(s.rdb2(s.rdb1(x)))*0.2+x
class RRDBNet(nn.Module):
    def __init__(s,scale=4,nf=64,nb=23):
        super().__init__(); s.scale=scale; ci=3*(4 if scale==2 else 1)
        s.conv_first=nn.Conv2d(ci,nf,3,1,1); s.body=nn.Sequential(*[RRDB(nf) for _ in range(nb)]); s.conv_body=nn.Conv2d(nf,nf,3,1,1)
        s.conv_up1=nn.Conv2d(nf,nf,3,1,1); s.conv_up2=nn.Conv2d(nf,nf,3,1,1); s.conv_hr=nn.Conv2d(nf,nf,3,1,1); s.conv_last=nn.Conv2d(nf,3,3,1,1); s.l=nn.LeakyReLU(0.2,True)
    def forward(s,x):
        if s.scale==2: x=F.pixel_unshuffle(x,2)
        f=s.conv_first(x); f=f+s.conv_body(s.body(f)); f=s.l(s.conv_up1(F.interpolate(f,scale_factor=2,mode='nearest'))); f=s.l(s.conv_up2(F.interpolate(f,scale_factor=2,mode='nearest'))); return s.conv_last(s.l(s.conv_hr(f)))
class VGGC(nn.Module):
    def __init__(s,nf=64,nc=32,up=4):
        super().__init__(); L=[nn.Conv2d(3,nf,3,1,1),nn.PReLU(nf)]
        for _ in range(nc): L+=[nn.Conv2d(nf,nf,3,1,1),nn.PReLU(nf)]
        L.append(nn.Conv2d(nf,3*up*up,3,1,1)); s.body=nn.ModuleList(L); s.up=up
    def forward(s,x):
        o=x
        for l in s.body: o=l(o)
        return F.pixel_shuffle(o,s.up)+F.interpolate(x,scale_factor=s.up,mode='nearest')
def load(kind,dn=1.0):
    d='/home/ubuntu/artlab/sr/'
    if kind=='x4plus': m=RRDBNet(4); sd=torch.load(d+'RealESRGAN_x4plus.pth',map_location='cpu')['params_ema']
    elif kind=='x2plus': m=RRDBNet(2); sd=torch.load(d+'RealESRGAN_x2plus.pth',map_location='cpu')['params_ema']
    else:
        m=VGGC(); a=torch.load(d+'realesr-general-x4v3.pth',map_location='cpu')['params']; b=torch.load(d+'realesr-general-wdn-x4v3.pth',map_location='cpu')['params']; sd={k:dn*a[k]+(1-dn)*b[k] for k in a}
    m.load_state_dict(sd,strict=True); return m.eval()
def run(m,im,tile=384,pad=16,scale=4):
    """im: HxWx3 float 0..1 -> upscaled"""
    H,W=im.shape[:2]; out=np.zeros((H*scale,W*scale,3),np.float32)
    x=torch.from_numpy(im.transpose(2,0,1))[None].float()
    with torch.inference_mode():
        for y0 in range(0,H,tile):
            for x0 in range(0,W,tile):
                y1,x1=min(H,y0+tile),min(W,x0+tile); a,b,c,d=max(0,y0-pad),min(H,y1+pad),max(0,x0-pad),min(W,x1+pad)
                p=x[:,:,a:b,c:d]; ph=(2-p.shape[2]%2)%2; pw=(2-p.shape[3]%2)%2
                if ph or pw: p=F.pad(p,(0,pw,0,ph),mode='replicate')
                o=m(p)[0].permute(1,2,0).numpy()
                out[y0*scale:y1*scale,x0*scale:x1*scale]=o[(y0-a)*scale:(y0-a)*scale+(y1-y0)*scale,(x0-c)*scale:(x0-c)*scale+(x1-x0)*scale]
    return np.clip(out,0,1)
