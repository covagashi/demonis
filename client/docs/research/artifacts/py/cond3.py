import sys, glob, collections; sys.path.insert(0,'tools')
from swflib import parse, all_actions, iter_ops
RC=sys.argv[1]; c=collections.Counter()
for f in glob.glob(RC+'/clips/sprites/*.swf'):
    try: sw=parse(f)
    except Exception: continue
    for where,body in all_actions(sw):
        if '/ev' in where or where.startswith('init'): continue
        ops=list(iter_ops(body))
        for i in range(len(ops)-3):
            if ops[i][1]=='Push' and ops[i][2][-1:]==['_parent'] and ops[i+1][1]=='GetVariable' and ops[i+2][1]=='Push' and ops[i+3][1]=='GetMember':
                c[(ops[i+2][2][-1], ops[i+4][1] if i+4<len(ops) else '', str(ops[i+4][2])[:30] if i+4<len(ops) else '')]+=1
for k,n in c.most_common(25): print(n,k)
