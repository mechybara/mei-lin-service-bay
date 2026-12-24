import torch, numpy as np, cv2
from transformers import Sam2Model, Sam2Processor
torch.set_num_threads(4)
R='facebook/sam2.1-hiera-large'
_m=Sam2Model.from_pretrained(R).eval(); _p=Sam2Processor.from_pretrained(R)
_cache={}
def seg(name,crop,pos,neg=(),box=None,pick=None,up=1024,path=None):
    """crop=(x0,y0,x1,y1) in 1x source px; returns full-frame soft mask (sigmoid) at 2x source res"""
    im=cv2.imread(path or f'src/{name}.png')[:,:,::-1]; x0,y0,x1,y1=crop; c=im[y0:y1,x0:x1]
    s=up/max(c.shape[:2]); C=cv2.resize(c,None,fx=s,fy=s,interpolation=cv2.INTER_LANCZOS4)
    P=[[(float(x)-x0)*s,(float(y)-y0)*s] for x,y in list(pos)+list(neg)]; L=[1]*len(pos)+[0]*len(neg)
    kw={}
    if P: kw.update(input_points=[[P]],input_labels=[[L]])
    if box is not None: kw['input_boxes']=[[[(box[0]-x0)*s,(box[1]-y0)*s,(box[2]-x0)*s,(box[3]-y0)*s]]]
    inp=_p(images=C,return_tensors='pt',**kw)
    key=(name,crop,up)
    with torch.inference_mode():
        if key not in _cache: _cache[key]=_m.get_image_embeddings(inp['pixel_values'])
        inp.pop('pixel_values')
        o=_m(image_embeddings=_cache[key],multimask_output=pick is not None,**{k:v for k,v in inp.items() if k in('input_points','input_labels','input_boxes')})
    ms=_p.post_process_masks(o.pred_masks,inp['original_sizes'],binarize=False)[0][0].float().numpy(); sc=o.iou_scores[0,0].float().numpy()
    k=(pick if isinstance(pick,int) and pick>=0 else int(np.argmax(sc))) if pick is not None else 0
    H,W=im.shape[:2]; out=np.full((H*2,W*2),-12,np.float32)
    lg=cv2.resize(ms[k],((x1-x0)*2,(y1-y0)*2),interpolation=cv2.INTER_AREA if s>2 else cv2.INTER_LINEAR)
    out[y0*2:y1*2,x0*2:x1*2]=lg
    return 1/(1+np.exp(-np.clip(out,-12,12))), sc
def show(name,m,crop,scale,out):
    im=cv2.imread(f'src/{name}.png'); im=cv2.resize(im,None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC); x0,y0,x1,y1=[v*2 for v in crop]
    c=im[y0:y1,x0:x1].astype(np.float32); a=m[y0:y1,x0:x1,None]; v=c*(1-0.45*a)+np.array([255,200,0])*0.45*a
    cs,_=cv2.findContours((m[y0:y1,x0:x1]>0.5).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); v=v.astype(np.uint8).copy(); cv2.drawContours(v,cs,-1,(0,255,0),1)
    v=cv2.resize(v,None,fx=scale/2,fy=scale/2,interpolation=cv2.INTER_CUBIC); 
    if out: cv2.imwrite(out,v)
    return v
