import os,sys,hashlib,collections
sys.path.insert(0,sys.argv[3])
from avm1eval import evaluate
rc=sys.argv[1]; d=os.path.join(rc,'data/maps')
st=collections.Counter(); bad=[]
for line in open(sys.argv[2],encoding='utf-8'):
    i,dt,k,md5,l=line.rstrip('\n').split('\t')
    name=f"{i}_{dt}{'X' if k=='1' else ''}.swf"; p=os.path.join(d,name)
    if not os.path.exists(p): st['nofile']+=1; continue
    g,_=evaluate(p); md=g.get('mapData') or ''
    if hashlib.md5(md.encode('latin1','replace')).hexdigest()==md5: st['eq']+=1
    else: st['diff']+=1; bad.append((name,len(md),l))
    for kk,vv in (('width',None),):
        pass
print(dict(st)); print(bad[:15])
