import sys, glob, collections; sys.path.insert(0,'tools')
from swflib import parse, all_actions, iter_ops
RC=sys.argv[1]; c=collections.Counter(); files=collections.Counter(); blocks=0; withif=0; ex={}
for f in glob.glob(RC+'/clips/sprites/*.swf'):
    try: sw=parse(f)
    except Exception: continue
    for where,body in all_actions(sw):
        if '/ev' in where or where.startswith('init'): continue
        blocks+=1; ops=list(iter_ops(body))
        if not any(o[1]=='If' for o in ops): continue
        withif+=1
        sig=[]
        for d,n,a in ops:
            if n=='If': break
            if n=='Push': sig.append('Push '+','.join(x if isinstance(x,str) and x in('_parent','lastAnimation','this','_currentframe','_totalframes','random','Math','GAC','_root','_name') else ('S' if isinstance(x,str) else type(x).__name__) for x in a))
            elif n not in('ConstantPool',): sig.append(n)
        s=' ; '.join(sig); c[s]+=1; ex.setdefault(s,(f.split('/')[-1],where))
print('frame blocks',blocks,'with If',withif)
for s,n in c.most_common(12): print(n,ex[s],'|',s[:300])
