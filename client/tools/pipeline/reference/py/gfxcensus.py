import sys,os,glob,collections,re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, calls
root=sys.argv[1]
allids={}
for f in sorted(glob.glob(os.path.join(root,'*.swf'))):
    sw=parse(f); b=os.path.basename(f)
    nfr=collections.Counter(); numeric=0; other=[]; anim=0; withact=0
    ids=[]
    acts=collections.Counter()
    for nm,cid in sw['exports'].items():
        if re.match(r'^\d+$',nm): numeric+=1; ids.append(int(nm))
        else: other.append(nm); continue
        k=sw['chars'].get(cid)
        if k and k[0]=='sprite':
            s=k[1]; nfr[s.nframes]+=1
        else: nfr['shape:'+str(k[0] if k else None)]+=1
    for where,body in all_actions(sw):
        for op,n,args in calls(body):
            key=(n[1] if isinstance(n,tuple) and len(n)==2 else str(n)); acts[(op,str(key))]+=1
        acts[('blocks',)]+=1
    dup=sum(1 for i in ids if i in allids)
    for i in ids: allids.setdefault(i,b)
    bm=collections.Counter(v[0] for v in sw['bitmaps'].values())
    print('== %s  exports num=%d otros=%s rango=%s..%s dup_prev=%d'%(b,numeric,other[:5],min(ids) if ids else '-',max(ids) if ids else '-',dup))
    print('   nframes exportados:',sorted(nfr.items(),key=lambda x:-x[1])[:10])
    print('   bitmaps:',dict(bm),' acciones:',acts.most_common(8))
print('total ids unicos',len(allids))
