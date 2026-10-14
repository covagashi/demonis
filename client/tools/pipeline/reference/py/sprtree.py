"""Print the nesting tree of an exported symbol: sprite -> children per depth, instance names, frames, labels, AS calls.
usage: sprtree.py file.swf exportName [maxdepth]"""
import sys, os, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, calls

def fmt(x):
    if isinstance(x,tuple):
        if x[0]=='var': return str(x[1])
        if x[0]=='mem': return fmt(x[1])+'.'+str(x[2])
        if x[0]=='ret': return '<'+fmt(x[1])+'>'
        return '('+' '.join(fmt(y) for y in x[1:])+')'
    return repr(x)

sw=parse(sys.argv[1]); chars=sw['chars']
name=sys.argv[2]; maxd=int(sys.argv[3]) if len(sys.argv)>3 else 6
seen=set()
def show(cid,ind,inst=''):
    k=chars.get(cid)
    pad='  '*ind
    if k is None: print(pad+'#%d (import/unknown) %s'%(cid,inst)); return
    if k[0]!='sprite':
        r=k[1]
        print(pad+'#%d %s %s bounds_px=%s'%(cid,k[0],inst,[v/20 for v in r] if r else None)); return
    s=k[1]
    acts=[]
    for key,v in s.actions.items():
        if key[0]=='frame' and v:
            try:
                for op,n,a in calls(v):
                    if op in('CallMethod','CallFunction'):
                        nm=fmt(n[0])+'.'+str(n[1]) if isinstance(n,tuple) and len(n)==2 and op=='CallMethod' else fmt(n)
                        acts.append('f%d:%s(%s)'%(key[1],nm,','.join(fmt(x) for x in a)))
                    elif op in('GoToLabel','GotoFrame','GotoFrame2'): acts.append('f%d:%s%s'%(key[1],op,a))
            except Exception as e: acts.append('ERR')
        if key[0]=='clip': acts.append('clipEvent@f%d d%d'%(key[1],key[2]))
    print(pad+'#%d sprite %s frames=%d labels=%s'%(cid,inst,s.nframes,dict(list(s.labels.items())[:12])))
    if acts: print(pad+'   AS: '+'; '.join(acts[:10])+(' ...(+%d)'%(len(acts)-10) if len(acts)>10 else ''))
    if cid in seen or ind>=maxd:
        if s.frames: print(pad+'   (ya mostrado / profundidad)');
        return
    seen.add(cid)
    # children union per depth
    per=collections.OrderedDict()
    for fi,fr in enumerate(s.frames):
        for dep,o in sorted(fr.items()):
            key=(dep,o.get('char'),o.get('name'))
            per.setdefault(key,[fi,fi,0]); per[key][1]=fi; per[key][2]+=1
    for (dep,ch,nm),(a,b,n) in per.items():
        extra='d%d name=%s frames[%d..%d]x%d'%(dep,nm,a,b,n)
        if ch is None: print(pad+'   '+extra+' (no char)'); continue
        show(ch,ind+2,extra)
cid=sw['exports'].get(name)
print('FILE',os.path.basename(sys.argv[1]),'stage px',[v/20 for v in sw['rect']],'fps',sw['fps'])
print('EXPORT',name,'->',cid)
show(cid,0)
