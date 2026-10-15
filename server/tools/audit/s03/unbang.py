import sys,re
from collections import defaultdict
rep=sys.argv[1]
items=defaultdict(list); bad=[]
for line in open(rep,encoding='utf-8'):
    m=re.match(r'UnnecessaryNotNullOperator - \[[^\]]*\] at (.+?):(\d+):(\d+) - Signature=(.*)$',line.rstrip('\n'))
    if not m: bad.append(line); continue
    items[m.group(1)].append((int(m.group(2)),int(m.group(3)),m.group(4)))
done=0
for f,its in items.items():
    L=open(f,encoding='utf-8').read().split('\n')
    for l,c,expr in sorted(its,reverse=True):
        s=L[l-1]; i=c-1
        parts=expr.split('$'); cand=None
        for k in range(len(parts)-1,0,-1):
            e='$'.join(parts[k:])
            if s[i:i+len(e)]==e and e.endswith('!!'): cand=e; break
        if cand:
            expr=cand
            p=i+len(expr)-2
            L[l-1]=s[:p]+s[p+2:]; done+=1
        else:
            # buscar el !! más cercano tras i si la expresión es multilínea o normalizada
            bad.append(f'{f}:{l}:{c} {expr[:60]!r} | {s[i:i+60]!r}')
    open(f,'w',encoding='utf-8').write('\n'.join(L))
print('quitados',done,'saltados',len(bad))
for b in bad[:15]: print(' ',b)
