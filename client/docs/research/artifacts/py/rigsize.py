import sys, os; sys.path.insert(0,'tools')
from swflib import parse
for f in sys.argv[1:]:
    sw=parse(f); ch=sw['chars']
    tot=0; nspr=0; shapes=0; multi=0
    for cid,(k,*r) in ch.items():
        if k=='sprite':
            s=r[0]; nspr+=1; tot+=sum(len(fr) for fr in s.frames)
            if s.nframes>1: multi+=1
        elif k.startswith('DefineShape') or k.startswith('DefineMorph'): shapes+=1
    print(os.path.basename(f), 'bytes',os.path.getsize(f),'sprites',nspr,'multiframe',multi,'shapes',shapes,'placements(sum display lists)',tot)
