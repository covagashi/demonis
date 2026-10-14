import sys, os, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, disasm, all_actions, TAGS

def main():
    path=sys.argv[1]; mode=sys.argv[2] if len(sys.argv)>2 else 'all'
    sw=parse(path)
    print('FILE',path,'ver',sw['ver'],'fps',sw['fps'],'frames',sw['frames'],'rect(twips)',sw['rect'])
    kinds=collections.Counter(v[0] for v in sw['chars'].values())
    print('chars:',dict(kinds))
    print('exports (%d):'%len(sw['exports']), list(sw['exports'].items())[:int(os.environ.get('NEXP','60'))])
    if sw['imports']: print('imports:',sw['imports'][:40])
    if sw['sounds']: print('sounds:',list(sw['sounds'].items())[:10])
    if sw['fonts']: print('fonts:',sw['fonts'])
    if mode in ('all','tree'):
        inv={v:k for k,v in sw['exports'].items()}
        lim=int(os.environ.get('NSPR','40'))
        for cid,(kind,*rest) in list(sw['chars'].items())[:100000]:
            if kind!='sprite': continue
            if lim<=0: break
            s=rest[0]
            if os.environ.get('ONLYEXP') and cid not in inv: continue
            lim-=1
            kids=collections.OrderedDict()
            for fi,fr in enumerate(s.frames):
                for dep,o in sorted(fr.items()):
                    c=o.get('char'); key=(dep,c,o.get('name'))
                    kids.setdefault(key,[]).append(fi)
            print('SPRITE %d %s frames=%d labels=%s'%(cid,('['+inv[cid]+']') if cid in inv else '',s.nframes,s.labels))
            for (dep,c,nm),fis in list(kids.items())[:25]:
                ck=sw['chars'].get(c,('?',))[0]
                o=s.frames[fis[0]][dep]
                extra=''
                if 'matrix' in o: extra+=' m=%s'%(tuple(round(x,3) if isinstance(x,float) else x for x in o['matrix']),)
                if 'cx' in o: extra+=' cx=%s'%o['cx']
                if 'clipDepth' in o: extra+=' clipDepth=%d'%o['clipDepth']
                print('   d%d -> %s#%s name=%s frames[%d..%d]x%d%s'%(dep,ck,c,nm,fis[0],fis[-1],len(fis),extra))
            nacts=[k for k in s.actions if k[0] in('frame','clip')]
            if nacts: print('   actions:',[(k[0],k[1]) for k in nacts][:20])
    if mode in ('all','code'):
        for where,body in all_actions(sw):
            print('=== ACTIONS',where,len(body),'bytes')
            for line in disasm(body): print('   ',line)

main()
