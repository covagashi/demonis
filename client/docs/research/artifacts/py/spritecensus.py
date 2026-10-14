"""Census of clips/sprites/*.swf export naming: anim base names, direction suffixes, fps, frames, registerClass style."""
import sys, os, glob, collections, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse

root=sys.argv[1]
files=sorted(glob.glob(os.path.join(root,'*.swf')))
fps=collections.Counter(); ver=collections.Counter(); dirsets=collections.Counter(); bases=collections.Counter(); basefiles=collections.Counter()
styles=collections.Counter(); ex={}; nfr=collections.Counter(); imports=collections.Counter(); bad=[]; sizes=collections.Counter()
dirpat=re.compile(r'^(.*?)(_C)?([SRLFB])(_Front|_Back)?$')
perfile={}
for f in files:
    try: sw=parse(f, want_actions=False)
    except Exception as e: bad.append((os.path.basename(f),str(e)[:60])); continue
    b=os.path.basename(f); fps[sw['fps']]+=1; ver[sw['ver']]+=1
    exps=sw['exports']
    for u,c,n in sw['imports']: imports[(u,n.split('_')[0])]+=1
    dirs=collections.defaultdict(set); other=[]
    for nm,cid in exps.items():
        m=dirpat.match(nm)
        if m and m.group(1):
            base=m.group(1); dirs[base].add(m.group(3)+(m.group(4) or '')+(' C' if m.group(2) else ''))
            k=sw['chars'].get(cid)
            if k and k[0]=='sprite':
                # frames of the inner animation (first child sprite) if wrapper has 1 frame
                s=k[1]; n=s.nframes
                if n==1 and s.frames and s.frames[0]:
                    o=list(s.frames[0].values())[0]; kk=sw['chars'].get(o.get('char'))
                    if kk and kk[0]=='sprite': n=kk[1].nframes
                nfr[(re.sub(r'\d+','N',base),n if n<5 else ('5-20' if n<=20 else ('21-60' if n<=60 else '>60')))]+=1
        else: other.append(nm)
    if not exps: style='sin_exports'
    elif any(n.startswith('Anim') for n in other) or 'AnimStatique_1' in other: style='registerClass(Anim*_N)'
    elif dirs: style='anim+Dir'
    else: style='otro'
    styles[style]+=1; ex.setdefault(style,b)
    for base,ds in dirs.items():
        bn=re.sub(r'\d+','N',base); bases[bn]+=1; dirsets[(bn,tuple(sorted(ds)))]+=1
    perfile[b]={'style':style,'n_exports':len(exps),'other':other[:6]}
print('files',len(files),'bad',bad[:5])
print('fps',fps.most_common(),' swfver',ver.most_common())
print('styles',styles.most_common(),ex)
print('imports',imports.most_common(10))
print('bases',bases.most_common(40))
print('dirsets top:')
for k,c in dirsets.most_common(30): print('  ',c,k)
print('frames por anim (base,frames):')
for k,c in sorted(nfr.items(),key=lambda x:-x[1])[:40]: print('  ',c,k)
oth=collections.Counter()
for b,v in perfile.items():
    for o in v['other']: oth[re.sub(r'\d+','N',o)]+=1
print('otros exports',oth.most_common(30))
