"""Census of AS2 calls in a folder of SWF (sprites/spells/...): which methods, with which literal args."""
import sys, os, glob, collections, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, calls, Reg, Undef

def fmt(x):
    if isinstance(x,tuple):
        if x[0]=='var': return str(x[1])
        if x[0]=='mem': return fmt(x[1])+'.'+str(x[2])
        if x[0]=='ret': return '<ret '+fmt(x[1])+'>'
        return '('+' '.join(fmt(y) for y in x)+')'
    if isinstance(x,str): return repr(x)
    return repr(x)

root=sys.argv[1]; pat=sys.argv[2] if len(sys.argv)>2 else '*.swf'
files=sorted(glob.glob(os.path.join(root,pat)))
meth=collections.Counter(); filesw=collections.Counter(); argsig=collections.defaultdict(collections.Counter); ex={}
bad=0
for f in files:
    try: sw=parse(f)
    except Exception as e: bad+=1; continue
    seen=set()
    for where,body in all_actions(sw):
        try: cs=calls(body)
        except Exception: continue
        for op,n,args in cs:
            if op in ('CallMethod','NewMethod'):
                o,m=n; key=fmt(o)+'.'+str(m)
            elif op=='CallFunction': key=fmt(n)+'()'
            elif op in('GoToLabel','GotoFrame','GotoFrame2'): key=op
            else: continue
            meth[key]+=1; seen.add(key)
            sig=tuple(('mc' if isinstance(a,tuple) else fmt(a)) for a in args)
            argsig[key][sig]+=1
            ex.setdefault((key,sig),os.path.basename(f)+':'+where)
    for k in seen: filesw[k]+=1
print('files',len(files),'bad',bad)
for k,c in meth.most_common(int(os.environ.get('TOP','60'))):
    print('%-50s calls=%6d files=%5d'%(k,c,filesw[k]))
    for sig,n in argsig[k].most_common(int(os.environ.get('NSIG','6'))):
        print('      %6d  args=%s  ej=%s'%(n,list(sig),ex[(k,sig)]))
