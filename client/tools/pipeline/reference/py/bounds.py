"""Bounds (px) of frame 0 (or all frames with --all) of exported symbols, composing matrices recursively.
usage: bounds.py file.swf [names...|--stats] """
import sys, os, collections, re, statistics
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse

def mul(m,n):  # m after n : apply n then m ; tuples (a,b,c,d,tx,ty) where x'=a*x+c*y+tx, y'=b*x+d*y+ty
    a,b,c,d,tx,ty=m; A,B,C,D,TX,TY=n
    return (a*A+c*B, b*A+d*B, a*C+c*D, b*C+d*D, a*TX+c*TY+tx, b*TX+d*TY+ty)
def conv(mt):
    sx,r0,r1,sy,tx,ty=mt  # swflib: (sx, r0, r1, sy, tx, ty) ; x'=sx*x+r1*y+tx ; y'=r0*x+sy*y+ty
    return (sx,r0,r1,sy,tx,ty)
I=(1,0,0,1,0,0)
def bbox(sw,cid,m,frame=0,depth=0,allframes=False):
    k=sw['chars'].get(cid); pts=[]
    if not k or depth>12: return pts
    if k[0]=='sprite':
        s=k[1]; frs=s.frames if allframes else s.frames[:1]
        for fr in frs:
            for dep,o in fr.items():
                if o.get('clipDepth'): continue
                ch=o.get('char');
                if ch is None: continue
                mm=mul(m,conv(o['matrix'])) if 'matrix' in o else m
                pts+=bbox(sw,ch,mm,0,depth+1,False)
    elif k[1]:
        x0,x1,y0,y1=k[1]
        for x,y in ((x0,y0),(x1,y0),(x0,y1),(x1,y1)):
            a,b,c,d,tx,ty=m; pts.append((a*x+c*y+tx, b*x+d*y+ty))
    return pts
def box(sw,cid,allf=False):
    p=bbox(sw,cid,I,allframes=allf)
    if not p: return None
    xs=[q[0]/20 for q in p]; ys=[q[1]/20 for q in p]
    return (round(min(xs),1),round(max(xs),1),round(min(ys),1),round(max(ys),1))
if __name__=='__main__':
    sw=parse(sys.argv[1],want_actions=False)
    if sys.argv[2]=='--stats':
        W=[];H=[];X0=[];Y1=[];big=[]
        for nm,cid in sw['exports'].items():
            if not re.match(r'^\d+$',nm): continue
            b=box(sw,cid)
            if not b: continue
            W.append(b[1]-b[0]); H.append(b[3]-b[2]); X0.append(b[0]); Y1.append(b[3])
            big.append((round((b[1]-b[0])*(b[3]-b[2])),nm,b))
        q=lambda L:[round(statistics.quantiles(L,n=10)[i],1) for i in (0,4,8)] if len(L)>2 else L
        print(os.path.basename(sys.argv[1]),'n',len(W),'W p10/50/90',q(W),'H',q(H),'xmin',q(X0),'ymax',q(Y1),'max W',max(W),'max H',max(H))
        print('  mas grandes',sorted(big)[-3:])
    else:
        for nm in sys.argv[2:]:
            cid=sw['exports'].get(nm); print(nm,cid,box(sw,cid),'all frames',box(sw,cid,True))
