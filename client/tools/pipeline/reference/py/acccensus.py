import sys,os,glob,collections,re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse
root=sys.argv[1]
pref=collections.Counter(); labs=collections.Counter(); nfr=collections.Counter(); seen={}
dup=0; ex={}
for f in sorted(glob.glob(os.path.join(root,'*.swf'))):
    sw=parse(f); b=os.path.basename(f)
    for nm,cid in sw['exports'].items():
        m=re.match(r'^(\d+)_(\d+)$',nm)
        if not m: pref['(otro) '+b]+=1; continue
        pref[m.group(1)]+=1
        if nm in seen: dup+=1
        seen[nm]=b
        k=sw['chars'].get(cid)
        if k and k[0]=='sprite':
            s=k[1]; key=tuple(sorted(s.labels.values())); labs[key]+=1; nfr[s.nframes]+=1; ex.setdefault(key,(b,nm,s.labels))
print('prefijos tipo:',sorted(pref.items(),key=lambda x:-x[1]))
print('duplicados entre ficheros:',dup,' total simbolos',len(seen))
print('nframes:',nfr.most_common(15))
for k,c in labs.most_common(15): print(c,k,ex[k][:2], ex[k][2])
