"""Classify clips/spells/*.swf: timeline / parametric / procedural; group procedural by normalized bytecode hash;
census of variables/members read and methods called."""
import sys, os, glob, collections, hashlib, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, iter_ops, disasm

PROC_STR={'onEnterFrame','attachMovie','duplicateMovieClip','createEmptyMovieClip','setInterval','random','sin','cos','atan2','sqrt','pow','abs','Math','getTimer'}
PARAM_STR={'cellFrom','cellTo','angle','level','params','_ACTION','displayType','targetSprite','sprite'}
root=sys.argv[1]
files=sorted(glob.glob(os.path.join(root,'*.swf')))
cls=collections.Counter(); ex=collections.defaultdict(list); reads=collections.Counter(); readsf=collections.Counter()
calls=collections.Counter(); groups=collections.defaultdict(list); bad=[]; exports=collections.Counter(); fps=collections.Counter()
frames=collections.Counter(); sizes={}
per={}
for f in files:
    b=os.path.basename(f)
    try: sw=parse(f)
    except Exception as e: bad.append((b,str(e)[:50])); continue
    fps[sw['fps']]+=1
    for n in sw['exports']: exports[n]+=1
    strs=collections.Counter(); norm=[]
    for where,body in all_actions(sw):
        try:
            for d,op,args in iter_ops(body):
                if op=='Push':
                    for a in args:
                        if isinstance(a,str): strs[a]+=1
            norm.append('\n'.join(disasm(body,normalize=True)))
        except Exception as e: strs['__ERR__']+=1
    seen=set()
    for s in strs:
        if s in PARAM_STR or s in PROC_STR or s in ('removeMovieClip','end','gotoAndPlay','gotoAndStop','play','stop','_rotation','_x','_y','_xscale','_yscale','_alpha','_visible','shoot','move','duplicate','rotate','_parent','this','_totalframes','_currentframe'):
            reads[s]+=strs[s]; seen.add(s)
    for s in seen: readsf[s]+=1
    has_proc=any(s in strs for s in PROC_STR)
    has_param=any(s in strs for s in PARAM_STR)
    if not norm: c='sin_AS'
    elif has_proc: c='procedural'
    elif has_param: c='parametrico'
    else: c='timeline'
    cls[c]+=1
    if len(ex[c])<8: ex[c].append(b)
    if c=='procedural':
        h=hashlib.sha1('\n=\n'.join(sorted(norm)).encode()).hexdigest()[:10]
        groups[h].append(b)
    per[b]={'class':c,'params':sorted(s for s in strs if s in PARAM_STR),'proc':sorted(s for s in strs if s in PROC_STR),'frames':sw['frames'],'exports':list(sw['exports'])[:6]}
print('files',len(files),'bad',bad[:5])
print('fps',fps.most_common())
print('clases',cls.most_common());
for c,l in ex.items(): print('  ',c,l)
print('exports mas comunes',exports.most_common(15))
print('lecturas (total, ficheros):')
for s,c in reads.most_common(45): print('   %-20s %6d %5d'%(s,c,readsf[s]))
print('patrones procedurales distintos:',len(groups),' (ficheros procedurales:',sum(len(v) for v in groups.values()),')')
sz=collections.Counter(len(v) for v in groups.values())
print('tamano de grupos:',sorted(sz.items()))
for h,v in sorted(groups.items(),key=lambda x:-len(x[1]))[:15]: print('   ',h,len(v),v[:8])
json.dump(per,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','out','spellclassify.json'),'w'),indent=0)
