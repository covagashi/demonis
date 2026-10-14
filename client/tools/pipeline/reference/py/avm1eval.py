"""Minimal AVM1 data evaluator: runs the root DoAction(s) of a *data* SWF (lang, maps) and returns the
globals it defines as plain Python (dict/list/str/num/bool/None). No functions, no control flow except
straight-line code (If/Jump are reported). Prints op stats for unknown ops.
usage: avm1eval.py file.swf [--json out.json] [--summary]"""
import sys, os, json, struct, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, push_vals, Reg, Undef

class AVM1Error(Exception): pass
UNDEF=None
EXTRA={}

def run(buf, glob, stats, regs=None):
    pool=[]; st=[]; regs=regs if regs is not None else {}
    pos=0; n=len(buf)
    def pop():
        return st.pop() if st else UNDEF
    while pos<n:
        c=buf[pos]; pos+=1
        if c==0: break
        if c>=0x80:
            l=struct.unpack('<H',buf[pos:pos+2])[0]; p=buf[pos+2:pos+2+l]; pos+=2+l
        else: p=b''
        if c==0x88:
            k=struct.unpack('<H',p[:2])[0]; pool=[x.decode('utf-8','replace') for x in p[2:].split(b'\0')[:k]]
        elif c==0x96:
            for v in push_vals(p,pool):
                if isinstance(v,Reg): v=regs.get(v.n)
                elif isinstance(v,Undef): v=UNDEF
                st.append(v)
        elif c==0x1C:  # GetVariable
            nm=pop(); st.append(glob.get(nm) if nm not in ('_parent','_root','this','System','_global') else {'__ext__':nm})
        elif c==0x1D:  # SetVariable
            v=pop(); nm=pop(); glob[nm]=v
        elif c==0x4E:  # GetMember
            m=pop(); o=pop()
            if isinstance(o,dict): st.append(o.get(str(m) if not isinstance(m,(int,float)) else _k(m)))
            elif isinstance(o,list):
                try: st.append(o[int(m)])
                except Exception: st.append(UNDEF)
            else: st.append(UNDEF)
        elif c==0x4F:  # SetMember
            v=pop(); m=pop(); o=pop()
            if isinstance(o,dict): o[_k(m)]=v
            elif isinstance(o,list):
                try: i=int(m)
                except Exception:
                    stats['list_strkey']+=1; EXTRA.setdefault(id(o),{})[str(m)]=v; continue
                while len(o)<=i: o.append(None)
                o[i]=v
        elif c==0x40:  # NewObject
            nm=pop(); na=pop(); args=[pop() for _ in range(int(na or 0))]
            if nm=='Array':
                # new Array() sin args -> dict disperso (AS permite claves de texto y huecos); con args -> lista
                if not args or (len(args)==1 and isinstance(args[0],(int,float))): st.append({})
                else: st.append(list(args))
            else: st.append({})
        elif c==0x43:  # InitObject
            k=int(pop()); o={}
            for _ in range(k):
                v=pop(); nm=pop(); o[_k(nm)]=v
            st.append(o)
        elif c==0x42:  # InitArray
            k=int(pop()); st.append([pop() for _ in range(k)])
        elif c==0x17: pop()
        elif c==0x4C: st.append(st[-1] if st else UNDEF)
        elif c==0x4D: a=pop(); b=pop(); st.append(a); st.append(b)
        elif c==0x87: regs[p[0]]=st[-1] if st else UNDEF
        elif c==0x52 or c==0x3D:  # CallMethod / CallFunction -> ignore, push undefined
            if c==0x52: pop(); pop()
            else: pop()
            na=pop(); [pop() for _ in range(int(na or 0)) if True]
            st.append(UNDEF); stats['call']+=1
        elif c in (0x47,0x0A):  # Add2
            b=pop(); a=pop()
            try: st.append(a+b)
            except Exception: st.append(str(a)+str(b))
        elif c==0x21: b=pop(); a=pop(); st.append(str(a)+str(b))
        elif c==0x0B: b=pop(); a=pop(); st.append((a or 0)-(b or 0))
        elif c==0x0C: b=pop(); a=pop(); st.append((a or 0)*(b or 0))
        elif c==0x51: a=pop(); st.append((a or 0)-1)   # Decrement
        elif c==0x50: a=pop(); st.append((a or 0)+1)
        elif c==0x12: a=pop(); st.append(not a)
        elif c==0x3C:  # DefineLocal
            v=pop(); nm=pop(); glob[nm]=v
        elif c==0x41: nm=pop(); glob.setdefault(nm,None)
        else:
            stats['op_%02x'%c]+=1
            if c in (0x9D,0x99,0x9B,0x8E): stats['controlflow']+=1
    return glob

def _k(m):
    if isinstance(m,float) and m==int(m): m=int(m)
    return str(m) if not isinstance(m,str) else m

def evaluate(path):
    sw=parse(path); g={}; stats=collections.Counter()
    for where,body in all_actions(sw):
        if where.startswith('root/') or where.startswith('init'):
            run(body,g,stats)
        else: stats['nonroot_action']+=1
    return g,stats

def shape(v,depth=0):
    if isinstance(v,dict):
        if not v: return '{}'
        ks=list(v.keys())
        numeric=all(k.lstrip('-').isdigit() for k in ks)
        if numeric and len(ks)>3:
            return '{<%d ids %s..%s>: %s}'%(len(ks),ks[0],ks[-1],shape(v[ks[0]],depth+1))
        if depth>3: return '{...}'
        return '{'+', '.join('%s:%s'%(k,shape(v[k],depth+1)) for k in ks[:14])+(', ...' if len(ks)>14 else '')+'}'
    if isinstance(v,list): return '[%d x %s]'%(len(v),shape(v[0],depth+1) if v else '-')
    if isinstance(v,str): return 'str'
    if isinstance(v,bool): return 'bool'
    if isinstance(v,(int,float)): return 'num'
    return 'null'

if __name__=='__main__':
    g,stats=evaluate(sys.argv[1])
    g={k:v for k,v in g.items() if not (isinstance(v,dict) and '__ext__' in v)}
    if '--json' in sys.argv:
        out=sys.argv[sys.argv.index('--json')+1]
        json.dump(g,open(out,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    print(os.path.basename(sys.argv[1]),'vars:',list(g.keys())[:30],'stats:',dict(stats))
    if '--summary' in sys.argv:
        for k,v in g.items(): print('  %s = %s'%(k,shape(v))[:600])
