"""Dense RAFT flow front->state and state->front, saved for the masked/smoothed registration step."""
import sys, time, torch, numpy as np
from PIL import Image
from torchvision.models.optical_flow import raft_large, Raft_Large_Weights
torch.set_num_threads(4)
m=raft_large(weights=Raft_Large_Weights.C_T_SKHT_V2).eval()
W,H=944,1672
def load(n):
    a=np.asarray(Image.open(f'src/{n}.png').convert('RGB')).astype(np.float32)
    a=a[:H,:941]; h,w=a.shape[:2]
    a=np.pad(a,((0,H-h),(0,W-w),(0,0)),mode='edge'); return a
def T(a): return (torch.from_numpy(a.transpose(2,0,1))[None]/127.5-1).float()
F=load('front'); bgF=np.median(F[200:1200,5:60].reshape(-1,3),0)
for n in sys.argv[1:]:
    t=time.time(); S=load(n); g=bgF/np.median(S[600:1100,2:40].reshape(-1,3),0) if n!='x' else 1
    S2=np.clip(S*g,0,255)
    with torch.inference_mode():
        f=m(T(F),T(S2),num_flow_updates=16)[-1][0].permute(1,2,0).numpy()
        b=m(T(S2),T(F),num_flow_updates=16)[-1][0].permute(1,2,0).numpy()
    np.savez_compressed(f'reg/{n}_flow.npz',f=f.astype(np.float32),b=b.astype(np.float32),gain=np.asarray(g))
    print(n,'gain',np.round(g,4),'max|f|',np.abs(f).max(),round(time.time()-t,1),'s',flush=True)
