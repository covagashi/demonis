"""Evaluate every lang SWF listed in versions_<lang>.txt and print top-level structure + sizes; optional JSON dump dir."""
import sys, os, json, time, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from avm1eval import evaluate, shape
root=sys.argv[1]; lang=sys.argv[2]; outdir=sys.argv[3] if len(sys.argv)>3 else None
txt=open(os.path.join(root,'versions_%s.txt'%lang),encoding='utf-8').read().strip()
assert txt.startswith('&f='), txt[:20]
entries=[e.split(',') for e in txt[3:].split('|') if e]
tot=0
for fam,lg,ver in entries:
    p=os.path.join(root,'swf','%s_%s_%s.swf'%(fam,lg,ver))
    if not os.path.exists(p): print('FALTA',p); continue
    t=time.time(); g,stats=evaluate(p); dt=time.time()-t
    g={k:v for k,v in g.items() if not (isinstance(v,dict) and '__ext__' in v) and k not in ('FILE_BEGIN','FILE_END')}
    js=json.dumps(g,ensure_ascii=False,separators=(',',':'))
    tot+=len(js)
    print('== %s v%s  swf=%dKB json=%dKB  %.1fs stats=%s'%(fam,ver,os.path.getsize(p)//1024,len(js)//1024,dt,dict(stats)))
    for k,v in g.items():
        if k=='VERSION': continue
        print('   %s = %s'%(k,shape(v))[:700])
    if outdir:
        os.makedirs(outdir,exist_ok=True)
        open(os.path.join(outdir,'%s.json'%fam),'w',encoding='utf-8').write(js)
print('TOTAL json KB',tot//1024)
