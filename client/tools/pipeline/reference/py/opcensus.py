import sys, os, glob, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, iter_ops
root=sys.argv[1]; ops=collections.Counter(); opf=collections.Counter(); ev=collections.Counter(); strs=collections.Counter()
files=sorted(glob.glob(os.path.join(root,'*.swf')))
for f in files:
    sw=parse(f); seen=set()
    for where,body in all_actions(sw):
        if '/ev' in where: ev[where.split('/ev')[1]]+=1
        try:
            for d,op,args in iter_ops(body):
                ops[op]+=1; seen.add(op)
                if op=='Push':
                    for a in args:
                        if isinstance(a,str) and len(a)<20: strs[a]+=1
        except Exception: ops['ERR']+=1
    for o in seen: opf[o]+=1
print('files',len(files)); print('opcodes (total/ficheros):')
for o,c in ops.most_common(): print('  %-16s %7d %5d'%(o,c,opf[o]))
print('clip events (flags hex):',ev.most_common(10))
print('strings:',[s for s,c in strs.most_common(140)])
