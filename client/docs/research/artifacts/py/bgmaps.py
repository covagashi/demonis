import sys, os, glob, collections
sys.path.insert(0,'tools')
from avm1eval import evaluate
RC=sys.argv[1]
def src(mid,bg):
    if bg==0: return None
    if 21000<=mid<=21895 or 21900<=mid<=21920 or 20694<=mid<=20697: return 'fb'
    if 31368<=mid<=31432: return 'g3f'
    if 14000<=mid<=14008 or 20600<=mid<=20670 or 20673<=mid<=20677 or 20694<=mid<=20698: return 'g2f'
    return 'ground'
c=collections.Counter(); per=collections.defaultdict(set); n=0
for f in glob.glob(RC+'/data/maps/*.swf'):
    g,_=evaluate(f); mid=int(g['id']); bg=int(g['backgroundNum']); s=src(mid,bg); n+=1
    if s: per[s].add(bg); c[s]+=1
print('maps',n,dict(c))
for s,v in per.items(): print(s,len(v),min(v),max(v))
print('fb ids in 20694..20697 used by', sorted(b for b in per['fb'] if 20694<=b<=20697), 'g2f', sorted(b for b in per['g2f'] if 20694<=b<=20697))
print('ground bgs', sorted(per['ground'])[:200])
