import sys, os, glob, collections
sys.path.insert(0,'tools')
from swflib import parse
RC=sys.argv[1]
fb=sorted(int(os.path.basename(f)[:-4]) for f in glob.glob(RC+'/clips/gfx/frigost_backgrounds/*.swf') if os.path.basename(f)[:-4].isdigit())
print('fb swf',len(fb),fb[:3],fb[-3:])
nonnum=[f for f in glob.glob(RC+'/clips/gfx/frigost_backgrounds/*.swf') if not os.path.basename(f)[:-4].isdigit()]
print('nonnum',nonnum[:5])
lib={}
for n in ['g1','g2','g2_frigost1y2','g3_frigost3']:
    sw=parse(RC+'/clips/gfx/%s.swf'%n, want_actions=False)
    ids=set(int(k) for k in sw['exports'] if k.isdigit()); lib[n]=ids
    print(n,len(ids))
for a in lib:
    print(a,'& fb',len(lib[a]&set(fb)), sorted(lib[a]&set(fb))[:10])
print('g2f & g3f',len(lib['g2_frigost1y2']&lib['g3_frigost3']))
print('g1|g2 & g2f|g3f', len((lib['g1']|lib['g2'])&(lib['g2_frigost1y2']|lib['g3_frigost3'])))
# sample frigost bg root
for i in fb[:2]+[fb[-1]]:
    sw=parse(RC+'/clips/gfx/frigost_backgrounds/%d.swf'%i, want_actions=False)
    print(i, sw.get('rect') if 'rect' in sw else '', 'frames',len(sw['root'].frames), [ (d,o.get('char'),o.get('matrix')) for d,o in sw['root'].frames[0].items()] if sw['root'].frames else None, {k:(v[0],v[1]) for k,v in sw['chars'].items()}, sw['bitmaps'])
