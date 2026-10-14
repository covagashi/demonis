import os,sys,glob,collections
sys.path.insert(0,sys.argv[2])
from swflib import parse
rc=sys.argv[1]
fb=[];chev=collections.Counter();ex=None
for p in sorted(glob.glob(os.path.join(rc,'clips/sprites/*.swf'))):
    sw=parse(p,want_actions=False)
    n=[e for e in sw['exports'] if e.endswith('_Front') or e.endswith('_Back')]
    if n: fb.append((os.path.basename(p),len(n),sorted(n)[:4]))
print('sprites con _Front/_Back:',len(fb)); print(fb[:8])
cs=sorted(glob.glob(os.path.join(rc,'clips/sprites/chevauchor/*.swf')))
for p in cs[:3]:
    sw=parse(p,want_actions=False); print(os.path.basename(p),len(sw['exports']),sorted(sw['exports'])[:12])
allx=collections.Counter()
for p in cs:
    sw=parse(p,want_actions=False)
    for e in sw['exports']: allx[e.rstrip('LRSFB')]+=1
print(allx.most_common(15))
