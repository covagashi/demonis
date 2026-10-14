"""Structural grouping of procedural spells: hash of opcode sequence with numeric literals replaced by # (strings kept),
and a coarser hash with ALL literals removed. Also: displayType-related exports per class."""
import sys, os, glob, collections, hashlib, json, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, iter_ops
root=sys.argv[1]
per=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','out','spellclassify.json')))
g1=collections.defaultdict(list); g2=collections.defaultdict(list); kinds=collections.Counter(); expcls=collections.defaultdict(collections.Counter)
for b,info in per.items():
    sw=parse(os.path.join(root,b))
    ex=tuple(sorted(n for n in sw['exports'] if n in ('shoot','move','duplicate','effect')))
    expcls[info['class']][ex]+=1
    if info['class']!='procedural': continue
    s1=[];s2=[]
    for where,body in sorted(all_actions(sw)):
        try:
            for d,op,args in iter_ops(body):
                if op=='Push':
                    a1=['#' if isinstance(a,(int,float)) and not isinstance(a,bool) else str(a) for a in args]
                    s1.append('Push '+','.join(a1)); s2.append('Push')
                elif op in ('If','Jump'): s1.append(op); s2.append(op)
                else: s1.append(op+' '+' '.join(str(a) for a in args if not isinstance(a,bytes))); s2.append(op)
        except Exception: s1.append('ERR'); s2.append('ERR')
    g1[hashlib.sha1('\n'.join(s1).encode()).hexdigest()[:8]].append(b)
    g2[hashlib.sha1('\n'.join(s2).encode()).hexdigest()[:8]].append(b)
print('procedurales',sum(len(v) for v in g1.values()))
print('patrones (numeros normalizados):',len(g1),' tamanos',sorted(collections.Counter(len(v) for v in g1.values()).items()))
print('patrones (solo opcodes):',len(g2),' tamanos',sorted(collections.Counter(len(v) for v in g2.values()).items()))
for h,v in sorted(g1.items(),key=lambda x:-len(x[1]))[:12]: print('   ',h,len(v),v[:10])
print('exports shoot/move/duplicate/effect por clase:')
for c,cn in expcls.items(): print('  ',c,cn.most_common(6))
