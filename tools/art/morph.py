"""floating piece (state px) -> seated position (front px). Labelled corners, sides resampled by arc length along the real
silhouettes, interior marks where both views share them, thin-plate spline through all of it."""
from lm_sheet import *
from scipy.interpolate import RBFInterpolator
def contour_of(m):
    cs,_=cv2.findContours((m>0.5).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); c=max(cs,key=cv2.contourArea)[:,0].astype(np.float64); return (c+0.5)/K-0.5
def along(c,a,b,n,via=None):
    """n+1 points along contour c from a to b, taking the way that passes closest to via"""
    i,j=[int(np.argmin(np.linalg.norm(c-np.array(p),axis=1))) for p in(a,b)]; N=len(c)
    f=c[np.arange(i,j+1 if j>=i else j+N+1)%N]; g=c[np.arange(i,j-1 if j<=i else j-N-1,-1)%N]
    if via is None: s=f if len(f)<len(g) else g
    else: s=f if np.linalg.norm(f-np.array(via),axis=1).min()<np.linalg.norm(g-np.array(via),axis=1).min() else g
    return res(s,n)
def res(p,n):
    p=np.asarray(p,np.float64); d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; t=np.linspace(0,d[-1],n+1); return np.stack([np.interp(t,d,p[:,i]) for i in(0,1)],1)
def matteB(k):
    """matte of one floating piece alone: neighbours that touch it are cut away, then only the largest island is kept"""
    n,b=PC[k]; m=alpha2(n).copy(); z=np.zeros_like(m); z[b[1]*2:b[3]*2,b[0]*2:b[2]*2]=m[b[1]*2:b[3]*2,b[0]*2:b[2]*2]
    if k=='port': # her right arm grazes the lower left corner of the panel in the art
        cut=np.interp(Y1[:,0],[560,600,621,627,640,680],[694.5,694.0,693.4,693.6,697.5,704.0]); z*=ss(-0.35,0.35,X1-cut[:,None])
    if k in('sockL','sockR'): z=np.where((X1<180.5) if k[4]=='L' else (X1>=180.5),z,0)
    c,l,st,_=cv2.connectedComponentsWithStats((z>0.25).astype(np.uint8)); keep=dil((l==1+int(np.argmax(st[1:,4]))).astype(np.float32),3); return z*G(keep,0.8)*(keep>0)
C=lambda a,b,via=None:('c',a,b,via)
# each side: (A side, B side); a side is either a contour walk or an explicit polyline
S={
'faL':dict(n=12,sides=[(C((276,519),(231,742),(250,620)),C((188,519),(146,718),(162,610))),(C((339,533),(263,746),(300,650)),C((229,547),(185,719),(200,630))),([(276,519),(290,517.5),(305,518),(318,521.5),(330,528),(339,533)],[(188,519),(229,547)]),([(231,742),(247,744),(263,746)],[(146,718.5),(155,719.5),(166,721),(176,723),(185,720)])]),
'faR':dict(n=12,sides=[(C((594,538),(668,747),(630,650)),C((713,549),(756,721),(740,630))),(C((660,519.5),(702,742),(686,620)),C((757,520),(794,719),(780,620))),([(594,538),(606,533),(620,525),(634,519.5),(648,518.5),(660,519.5)],[(713,549),(757,520)]),([(668,747),(685,743.5),(702,742)],[(756,721),(766,722),(776,721),(786,720),(794,719)])]),
'shL':dict(n=12,sides=[(C((358,1119),(368,1351),(342,1215)),C((219,1126),(245,1354),(214,1200))),(C((449,1125.5),(433,1351),(449,1240)),C((300,1143),(295,1350),(291,1230))),([(358,1119),(380,1120.5),(405,1122.5),(425,1124),(449,1125.5)],[(219,1127),(240,1138),(262,1145),(282,1146),(300,1143)]),([(368,1351),(433,1351)],[(245,1354),(295,1350)])]),
'shR':dict(n=12,sides=[(C((496,1125.5),(508,1351),(494,1240)),C((641,1143),(645,1350),(650,1230))),(C((586,1119),(573,1351),(601,1215)),C((720,1126),(695,1354),(727,1200))),([(496,1125.5),(515,1124),(540,1122.5),(560,1121),(586,1119)],[(641,1143),(658,1146),(678,1145),(700,1138),(720,1127)]),([(508,1351),(573,1351)],[(645,1350),(695,1354)])]),
'soL':dict(n=10,sides=[(C((283,367),(345,279),(290,310)),C((156,371),(244,268),(165,295))),([(345,279),(355,287),(355,312),(350,340),(333,365)],[(244,268),(222,270),(207,282),(200,305),(200,325),(206,350),(217,372)]),([(333,365),(327,383),(320,386)],[(217,372),(207,404)]),([(320,386),(300,377),(283,367)],[(207,404),(182,382),(156,371)])]),
'soR':dict(n=10,sides=[(C((660,379),(596,279),(652,310)),C((778,373),(693,270),(770,295))),([(596,279),(590,287),(590,302),(593,325),(598,348),(609,378)],[(693,270),(716,271),(727,282),(736,305),(735,330),(728,352),(715,373)]),([(609,378),(616,396),(622,399)],[(715,373),(727,405)]),([(622,399),(640,391),(660,379)],[(727,405),(752,382),(778,373)])]),
'hiL':dict(n=10,sides=[(C((295,796),(325,922),(306,850)),C((121,846),(163,989),(122,890))),([(342,800),(362,814),(382,840),(396,868),(400,897)],[(160,847),(170,880),(185,905),(205,937),(232,972)]),([(295,796),(318,795),(342,800)],[(121,846),(135,851),(150,851),(160,847)]),([(325,922),(350,911),(378,905),(400,897)],[(163,989),(175,986),(190,982),(210,982),(230,985)])]),
'hiR':dict(n=10,sides=[(C((646,796),(615,921),(637,850)),C((817,846),(773,990),(818,890))),([(600,800),(578,814),(558,840),(543,868),(539,897)],[(778,847),(768,880),(753,905),(733,937),(708,972)]),([(646,796),(622,795),(600,800)],[(817,846),(803,851),(790,851),(778,847)]),([(615,921),(590,911),(562,905),(539,897)],[(773,990),(760,986),(745,982),(728,982),(710,985)])]),
'port':dict(n=12,sides=[([(387,523),(395,514),(430,509),(478,507),(530,509.5),(560,515),(572,524)],[(707,502),(730,490),(760,483),(800,480),(840,483),(870,490),(890,500)]),(C((572,524),(601,622),(576,565)),C((890,500),(909,623),(883,545))),([(601,622),(580,642),(545,660),(510,670),(478,673),(440,670),(405,660),(372,644),(352,628)],[(909,623),(880,642),(840,655),(800,660),(750,652),(715,637),(694,623)]),(C((352,628),(387,523),(380,565)),C((694,623),(707,502),(716,545)))],
   lines=[([(410.2,528.3),(415.5,538),(419.8,552.6),(417.4,569.8)],[(728.6,522.0),(741.9,545.2),(746.6,561.0),(745.6,572.0)],4),
          ([(417.4,569.8),(410.7,594.3),(398.8,626.4),(393.6,645.5),(391.5,653.5)],[(745.6,572.0),(737.6,596.4),(729.3,620.2),(723.1,644.5)],5),
          ([(551.7,530.7),(544.6,542.5),(541.2,556.2),(544.5,571.2)],[(874.5,521.0),(861.9,547.6),(857.6,561.9),(858.4,570.5)],4),
          ([(544.5,571.2),(553.6,599.0),(563.1,628.8),(567.3,649.5)],[(858.4,570.5),(871.0,607.1),(879.3,629.8),(883.6,644.5)],5),
          ([(416.7,525.7),(446,519.6),(481,517.8),(515,520.0),(546,527.4)],[(731.5,519.3),(766,512.6),(801,510.8),(838,512.4),(871.5,518.0)],6)],
   pts=[((406.4,579.3),(738.3,576.9)),((554.0,580.5),(866.7,576.7)),((493.3,620.2),(781.4,608.8)),((548.1,616.4),(838.1,608.1)),((548.6,635.2),(838.3,628.6)),((493.6,639.5),(781.7,629.3)),((493.8,648.6),(781.2,639.5)),((549.0,645.0),(839.0,639.3)),((520.7,618.3),(809.8,608.5)),((521.1,637.4),(810,629))]),
'top':dict(pts=[((277,367),(12,412)),((304,384),(55,446)),((325,392),(62,441)),((390,276),(96,351)),((571,273),(205,354)),((480,375),(150,397)),((432,362),(120,384)),((530,362),(182,385)),((300,287),(40,366)),((640,285),(258,366)),((663,366),(280,419)),((613,391),(235,450)),((606,386),(231,443)),((374,494),(67,549)),((581,497),(216,553)),((478,483),(142,541)),((360,430),(68,492)),((607,420),(224,492)),((375,470),(69,527)),((585,474),(217,532)),((480,430),(146,470)),((286,320),(22,385)),((655,320),(272,388)),((420,480),(105,539)),((535,480),(180,541))]),
'skirt':dict(pts=[((338,611),(712,385)),((602,612),(880,384)),((480,674),(798,407)),((480,700),(798,428)),((400,653),(748,401)),((562,653),(850,401)),((392,682),(742,421)),((570,680),(856,420)),((332,640),(706,408)),((614,640),(886,408)),((279,770),(671,505)),((668,765),(927,503)),((480,812),(806,536)),((380,803),(738,529)),((580,803),(870,530)),((320,787),(695,517)),((640,783),(908,515)),((304,705),(690,450)),((645,702),(908,448)),((480,755),(800,482))]),
'shoeL':dict(pts=[((425,1460),(707,1174)),((425,1474),(707,1187)),((380,1512),(657,1228)),((466,1508),(750,1222)),((421,1484),(702,1196)),((366,1605),(648,1322)),((469,1604),(752,1322)),((425,1618),(703,1339)),((424,1586),(703,1307)),((380,1617),(668,1337)),((460,1616),(738,1337)),((400,1552),(680,1267)),((452,1548),(731,1261)),((391,1495),(668,1208))]),
'shoeR':dict(pts=[((515,1464),(807,1176)),((516,1477),(808,1190)),((564,1519),(853,1231)),((483,1496),(769,1212)),((518,1489),(806,1200)),((474,1610),(760,1325)),((575,1603),(864,1322)),((524,1619),(808,1342)),((515,1588),(802,1310)),((490,1618),(776,1339)),((560,1617),(845,1338)),((490,1549),(776,1267)),((545,1551),(834,1272)),((552,1490),(843,1204))]),
}
def corr(k):
    if k[:4]=='sock':
        w=np.load(f'out/worn_fullsock{k[4]}.npy',mmap_mode='r')[...,3].astype(np.float32); m=matteB(k); s=k[4]
        ed=lambda r:(lambda i:(i.min()/2,i.max()/2))(np.where(r>0.5)[0]); fb=np.where((w>0.5).sum(1)>20)[0].max()/2; sb=np.where((m>0.5).sum(1)>20)[0].max()/2; P=[];Q=[]
        for y in(1366,1384,1405,1425,1440,1460,1478,1500,1525,1550,1575,1600,fb-5):
            yb=float(np.interp(y,[1354,1440,1478,fb],[1176,1226,1262,sb])); a,b=ed(w[int(y*2)]); c,d=ed(m[int(yb*2)])
            for t in(0,0.33,0.67,1): P.append((a+(b-a)*t,y)); Q.append((c+(d-c)*t,yb))
        return np.array(P),np.array(Q)
    d=S[k]; P=[];Q=[]
    if 'sides' in d:
        cA=contour_of(np.load(f'out/shellmask_{k}.npy').astype(np.float32)); cB=contour_of(matteB(k))
        for a,b in d['sides']:
            n=d['n']; P.append(along(cA,a[1],a[2],n,a[3]) if a[0]=='c' else res(a,n)); Q.append(along(cB,b[1],b[2],n,b[3]) if b[0]=='c' else res(b,n))
    for a,b,n in d.get('lines',[]): P.append(res(a,n)); Q.append(res(b,n))
    if 'pts' in d: P.append(np.array([p for p,_ in d['pts']],float)); Q.append(np.array([q for _,q in d['pts']],float))
    P=np.concatenate(P); Q=np.concatenate(Q); _,i=np.unique(Q.round(1),axis=0,return_index=True); return P[i],Q[i]
def field(k,sm=None):
    P,Q=corr(k); f=RBFInterpolator(Q,P,kernel='thin_plate_spline',smoothing={'top':60,'skirt':40,'shoeL':25,'shoeR':25,'port':3}.get(k,6.0) if sm is None else sm); return f,P,Q
def jac(F,st):
    """cell Jacobian determinants of a grid mapped by F (rows, cols, 2), 1 = area kept"""
    dx=(F[:-1,1:]-F[:-1,:-1])/st; dy=(F[1:,:-1]-F[:-1,:-1])/st; dx2=(F[1:,1:]-F[1:,:-1])/st; dy2=(F[1:,1:]-F[:-1,1:])/st
    return np.minimum(dx[...,0]*dy[...,1]-dx[...,1]*dy[...,0],dx2[...,0]*dy2[...,1]-dx2[...,1]*dy2[...,0])
def untangle(F,st,lo=0.10,it=400):
    """relax only the neighbourhood of folded or collapsed cells until every cell keeps a positive area"""
    F=F.copy(); n0=int((jac(F,st)<lo).sum())
    for i in range(it):
        bad=jac(F,st)<lo
        if not bad.any(): break
        v=np.zeros(F.shape[:2],np.float32); v[:-1,:-1]+=bad; v[1:,:-1]+=bad; v[:-1,1:]+=bad; v[1:,1:]+=bad; v=cv2.GaussianBlur(np.clip(v,0,1),(0,0),1.6); v=np.clip(v*2.2,0,1)[...,None]
        A=np.pad(F,((1,1),(1,1),(0,0)),mode='edge'); 
        # linear extrapolation at the border keeps the outline from shrinking inwards
        A[0,1:-1]=2*F[0]-F[1]; A[-1,1:-1]=2*F[-1]-F[-2]; A[1:-1,0]=2*F[:,0]-F[:,1]; A[1:-1,-1]=2*F[:,-1]-F[:,-2]
        L=(A[:-2,1:-1]+A[2:,1:-1]+A[1:-1,:-2]+A[1:-1,2:])/4; F=F+(L-F)*v*0.6
    return F,n0,int((jac(F,st)<lo).sum())
def nearest_similarity(P,Q):
    """rigid + scale part of the seat transform: Q -> P"""
    a,b=Q-Q.mean(0),P-P.mean(0); U,s,Vt=np.linalg.svd(a.T@b); D=np.diag([1,np.sign(np.linalg.det(Vt.T@U.T))]); R=Vt.T@D@U.T; c=(s*np.diag(D)).sum()/(a**2).sum(); return c,R,P.mean(0)-c*(R@Q.mean(0))
if __name__=='__main__':
    tiles=[]
    for k in list(S)+['sockL','sockR']:
        f,P,Q=field(k); r=np.linalg.norm(f(Q)-P,axis=1); c,R,t=nearest_similarity(P,Q); print(k,'pts',len(P),'resid mean/max',r.mean().round(2),r.max().round(2),'scale',round(float(c),3),'rot',round(float(np.degrees(np.arctan2(R[1,0],R[0,0]))),1))
        # inverse check: draw floating art warped into the seat, over the seated art
        n,b=PC[k]; st=4; gx,gy=np.meshgrid(np.arange(b[0]-12,b[2]+13,st),np.arange(b[1]-12,b[3]+13,st)); G2=f(np.stack([gx.ravel(),gy.ravel()],1).astype(float)).reshape(*gx.shape,2)
        F=fg(n); A=matteB(k); rgb,a,l=seated(k); m=(a if l is None else l)>0.3; ys,xs=np.where(m); x0,y0,x1,y1=xs.min()//2-8,ys.min()//2-8,xs.max()//2+10,ys.max()//2+10; s=2; can=np.zeros(((y1-y0)*s,(x1-x0)*s,4),np.float32)
        for i in range(gx.shape[0]-1):
            for j in range(gx.shape[1]-1):
                q=np.float32([[gx[i,j],gy[i,j]],[gx[i,j+1],gy[i,j]],[gx[i+1,j],gy[i+1,j]]])*2; p=np.float32([G2[i,j],G2[i,j+1],G2[i+1,j]])*s-np.float32([x0*s,y0*s]); q4=np.float32([[gx[i,j],gy[i,j]],[gx[i,j+1],gy[i,j+1]],[gx[i+1,j+1],gy[i+1,j+1]],[gx[i+1,j],gy[i+1,j]]])*2; p4=np.float32([G2[i,j],G2[i,j+1],G2[i+1,j+1],G2[i+1,j]])*s-np.float32([x0*s,y0*s])
                bx0,by0=np.floor(p4.min(0)).astype(int)-1; bx1,by1=np.ceil(p4.max(0)).astype(int)+2; bx0,by0=max(bx0,0),max(by0,0); bx1,by1=min(bx1,can.shape[1]),min(by1,can.shape[0])
                if bx1<=bx0 or by1<=by0: continue
                sx0,sy0,sx1,sy1=int(q4[:,0].min())-3,int(q4[:,1].min())-3,int(q4[:,0].max())+4,int(q4[:,1].max())+4; sx0,sy0=max(sx0,0),max(sy0,0); src=np.dstack([F[sy0:sy1,sx0:sx1],A[sy0:sy1,sx0:sx1]])
                if src[...,3].max()<0.02 or min(src.shape[:2])<3: continue
                H3=cv2.getPerspectiveTransform(q4-np.float32([sx0,sy0]),p4-np.float32([bx0,by0])); w=cv2.warpPerspective(src,H3,(bx1-bx0,by1-by0)); mk=np.zeros((by1-by0,bx1-bx0),np.uint8); cv2.fillConvexPoly(mk,np.round((p4-np.float32([bx0,by0]))).astype(np.int32),1); can[by0:by1,bx0:bx1]=np.where(mk[...,None]>0,w,can[by0:by1,bx0:bx1])
        sl=(slice(y0*2,y1*2),slice(x0*2,x1*2)); u=rgb[sl]*a[sl][...,None]+bg*(1-a[sl][...,None]); v=u*(1-can[...,3:])+can[...,:3]*can[...,3:]; h=v*0.5+u*0.5; tt=np.concatenate([u,v],1); sc=420/tt.shape[0]; tt=cv2.resize(tt,None,fx=sc,fy=sc,interpolation=cv2.INTER_AREA); tiles.append(np.pad(tt,((0,0),(0,8),(0,0))))
    rows=[];cur=[];w=0
    for t in tiles:
        if w+t.shape[1]>1750: rows.append(np.concatenate(cur,1)); cur=[];w=0
        cur.append(t); w+=t.shape[1]
    rows.append(np.concatenate(cur,1)); W_=max(r.shape[1] for r in rows); cv2.imwrite('view/morph.png',(np.concatenate([np.pad(r,((0,6),(0,W_-r.shape[1]),(0,0))) for r in rows],0).clip(0,1)*255).astype(np.uint8)[:,:,::-1])
