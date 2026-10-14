import os,sys,urllib.parse
sys.path.insert(0,sys.argv[3])
from avm1eval import evaluate
def prep(k): return urllib.parse.unquote(''.join(chr(int(k[i:i+2],16)) for i in range(0,len(k),2)),encoding='latin1')
def cs(s): return "0123456789ABCDEF"[sum(ord(c)%16 for c in s)%16]
def dec(h,k):
    c=int(cs(k),16)*2
    return urllib.parse.unquote(''.join(chr(int(h[i:i+2],16)^ord(k[(i//2+c)%len(k)])) for i in range(0,len(h),2)),encoding='latin1')
for line in open(sys.argv[2],encoding='utf-8'):
    i,d,k,md=line.rstrip('\n').split('\t')
    g,_=evaluate(os.path.join(sys.argv[1],'data/maps',f"{i}_{d}X.swf")); h=g['mapData']
    out=dec(h,prep(k))
    print(i, len(md), md==h, out==md, out[:20], md[:20])
