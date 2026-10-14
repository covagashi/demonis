import sys,os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, iter_ops, Reg
sw=parse(sys.argv[1]); cid=int(sys.argv[2])
body=sw['initactions'][cid]
st=[]; C={}
for dep,op,args in iter_ops(body):
    if dep>0: continue
    if op=='Push': st.extend(args)
    elif op=='GetVariable': n=st.pop(); st.append(('var',n))
    elif op=='GetMember':
        m=st.pop(); o=st.pop()
        if o==('var','dofus') : st.append(('dofus',m))
        elif isinstance(o,tuple) and o[0]=='dofus' and o[1]=='Constants': st.append(C.get(m,'?'+m))
        else: st.append(('mem',o,m))
    elif op=='Add2': b=st.pop(); a=st.pop(); st.append(str(a)+str(b) if isinstance(a,str) and isinstance(b,(str,int,float)) else ('add',a,b))
    elif op=='SetMember':
        v=st.pop(); m=st.pop(); o=st.pop()
        if isinstance(o,Reg) and o.n==0: C[m]=v
        st=[]
    elif op=='InitArray':
        n=st.pop(); st.append([st.pop() for _ in range(n)])
    elif op=='InitObject':
        n=st.pop(); o={}
        for _ in range(n): v=st.pop(); k=st.pop(); o[k]=v
        st.append(o)
    elif op in('DefineFunction2','DefineFunction'): st.append('<function>')
    elif op=='EndFunction': pass
    elif op=='Pop': st and st.pop()
    elif op=='Subtract': b=st.pop(); a=st.pop(); st.append(('sub',a,b))
    elif op=='Multiply': b=st.pop(); a=st.pop(); st.append(a*b if all(isinstance(x,(int,float)) for x in (a,b)) else ('mul',a,b))
    elif op=='Divide': b=st.pop(); a=st.pop(); st.append(a/b if all(isinstance(x,(int,float)) for x in (a,b)) else ('div',a,b))
    elif op=='NewObject':
        f=st.pop(); n=st.pop(); a=[st.pop() for _ in range(n)]; st.append(('new',f,a))
    elif op=='CallMethod':
        m=st.pop(); o=st.pop(); n=st.pop(); a=[st.pop() for _ in range(n)]; st.append(('call',m,a))
    elif op=='CallFunction':
        f=st.pop(); n=st.pop(); a=[st.pop() for _ in range(n)]; st.append(('callf',f,a))
for k,v in C.items():
    s=repr(v)
    if len(s)>300: s=s[:300]+'...'
    print(k,'=',s)
