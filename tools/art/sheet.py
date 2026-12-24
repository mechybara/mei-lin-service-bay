import sys
from PIL import Image, ImageDraw
def sheet(names, box, out, scale=1.0, cols=None, src='src'):
    ims=[]
    for n in names:
        im=Image.open(f'{src}/{n}.png').convert('RGB').crop(box)
        im=im.resize((int(im.width*scale),int(im.height*scale)),Image.LANCZOS)
        d=ImageDraw.Draw(im); d.text((6,6),n,fill=(255,0,0))
        ims.append(im)
    cols=cols or len(ims)
    rows=(len(ims)+cols-1)//cols
    w,h=ims[0].size
    S=Image.new('RGB',(w*cols+4*(cols-1),h*rows+4*(rows-1)),(255,0,255))
    for i,im in enumerate(ims): S.paste(im,((i%cols)*(w+4),(i//cols)*(h+4)))
    S.save(out)
if __name__=='__main__':
    names=sys.argv[1].split(','); box=tuple(map(int,sys.argv[2].split(','))); out=sys.argv[3]; sc=float(sys.argv[4]) if len(sys.argv)>4 else 1; cols=int(sys.argv[5]) if len(sys.argv)>5 else None
    sheet(names,box,out,sc,cols)
