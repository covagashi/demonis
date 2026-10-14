import sys, os, glob, collections, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, disasm, all_actions, calls

def vars_of(path):
    sw=parse(path); res={}; other=collections.Counter()
    for where,body in all_actions(sw):
        for op,n,args in calls(body):
            if op=='SetVariable': res[n]=repr(args[0]) if not isinstance(args[0],bool) else ('true' if args[0] else 'false')
            else: other[op]+=1
    return sw,res,other

root=sys.argv[1]
files=glob.glob(os.path.join(root,'*.swf'))
varc=collections.Counter(); types=collections.defaultdict(collections.Counter); ex={}; oth=collections.Counter()
xstat=collections.Counter(); keylen=collections.Counter(); mdlen=collections.Counter(); bad=[]
for f in files:
    try: sw,v,o=vars_of(f)
    except Exception as e: bad.append((f,str(e))); continue
    oth.update(o)
    base=os.path.basename(f)
    X=base.endswith('X.swf')
    for k,val in v.items():
        varc[k]+=1
        t='str' if val.startswith("'") else ('bool' if val in('true','false') else 'num')
        types[k][t]+=1
        ex.setdefault(k,(base,val[:60]))
    xstat[(X,'mapData' in v,'key' in v if False else None)]+=1
    if 'mapData' in v:
        md=v['mapData'].strip("'"); mdlen[(X, all(c in '0123456789abcdefABCDEF' for c in md[:200]))]+=1
print('files',len(files),'bad',len(bad),bad[:3])
for k,c in varc.most_common(): print('%-20s %6d %s ex=%s'%(k,c,dict(types[k]),ex[k]))
print('X/mapData', xstat)
print('X/hex', mdlen)
print('other ops', oth.most_common(20))
