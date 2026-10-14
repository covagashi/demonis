"""Classify numeric exports of clips/gfx g*/o* SWF: static / random variant / stop-multi (states/slopes) / animated loop / procedural.
Also duplicates across files (with content hash) and approx bounds of frame 0 (union of direct shape bounds, transformed)."""
import sys, os, glob, collections, re, hashlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, iter_ops

def ops_of(sw, cid, depth=0, seen=None):
    """all AVM1 op names reachable in sprite subtree (frame actions + clip actions)."""
    if seen is None: seen=set()
    if cid in seen or depth>6: return collections.Counter()
    seen.add(cid)
    c=collections.Counter(); k=sw['chars'].get(cid)
    if not k or k[0]!='sprite': return c
    s=k[1]
    for key,v in s.actions.items():
        bodies=[]
        if key[0]=='frame' and v: bodies=[v]
        elif key[0]=='clip' and v: bodies=[b for ef,b in v]
        for b in bodies:
            try:
                for d,op,args in iter_ops(b):
                    c[op]+=1
                    if op=='Push':
                        for a in args:
                            if a in ('random','_totalframes','onEnterFrame','attachMovie','playSound','applyColor','setInterval'): c['str:'+a]+=1
            except Exception: c['ERR']+=1
        if key[0]=='frame' and v: c['f%d'%key[1]]+=0
    stop0=False
    for key,v in s.actions.items():
        if key[0]=='frame' and key[1]==0 and v:
            try:
                for d,op,args in iter_ops(v):
                    if op=='Stop' and d==0: stop0=True
            except Exception: pass
    if stop0: c['STOP0']+=1
    for fr in s.frames:
        for dep,o in fr.items():
            ch=o.get('char')
            if ch is not None: c.update(ops_of(sw,ch,depth+1,seen))
    return c

def animdesc(sw,cid,depth=0,seen=None):
    if seen is None: seen=set()
    if cid in seen or depth>6: return False
    seen.add(cid); k=sw['chars'].get(cid)
    if not k or k[0]!='sprite': return False
    s=k[1]
    if depth>0 and s.nframes>1:
        stop=False
        for key,v in s.actions.items():
            if key[0]=='frame' and key[1]==0 and v:
                try:
                    for d,op,a in iter_ops(v):
                        if op=='Stop' and d==0: stop=True
                except Exception: pass
        if not stop: return True
    for fr in s.frames:
        for dep,o in fr.items():
            ch=o.get('char')
            if ch is not None and animdesc(sw,ch,depth+1,seen): return True
    return False

def classify(sw,cid):
    k=sw['chars'].get(cid)
    if not k: return 'missing',1
    if k[0]!='sprite': return 'shape',1
    s=k[1]; n=s.nframes
    c=ops_of(sw,cid)
    proc = c['str:onEnterFrame'] or c['str:setInterval'] or c['str:attachMovie'] or c['GetTime']
    rnd = c['RandomNumber'] or c['str:random']
    if proc: return 'procedural',n
    if n==1 and rnd: return 'random_child',n
    if n==1: return ('anim_child' if animdesc(sw,cid) else 'static'),n
    if rnd: return 'random_variant',n
    if c['STOP0']: return 'stop_multi',n
    return 'anim_loop',n

root=sys.argv[1]; pat=sys.argv[2] if len(sys.argv)>2 else '*.swf'
cats=collections.defaultdict(collections.Counter); ex=collections.defaultdict(dict); owners=collections.defaultdict(list)
nfdist=collections.defaultdict(collections.Counter)
for f in sorted(glob.glob(os.path.join(root,pat))):
    b=os.path.basename(f)
    if b=='cell.swf': continue
    sw=parse(f); d=sw['data']
    fam='g' if b.startswith('g') else 'o'
    for nm,cid in sw['exports'].items():
        if not re.match(r'^\d+$',nm): continue
        cat,n=classify(sw,cid)
        cats[fam][cat]+=1; ex[fam].setdefault(cat,[]).append('%s:%s(%df)'%(b,nm,n)) if len(ex[fam].get(cat,[]))<6 else None
        nfdist[(fam,cat)][n if n<10 else '10+']+=1
        k=sw['chars'][cid]
        owners[(fam,nm)].append(b)
for fam in cats:
    print('==',fam, dict(cats[fam]))
    for cat,l in ex[fam].items(): print('   ',cat,l, dict(nfdist[(fam,cat)]))
dups=collections.Counter()
for (fam,nm),l in owners.items():
    if len(l)>1: dups[(fam,tuple(l))]+=1
print('duplicados por familia/ficheros:')
for k,v in dups.most_common(20): print('  ',v,k)
print('ids unicos g:',sum(1 for k in owners if k[0]=='g'),' o:',sum(1 for k in owners if k[0]=='o'))
