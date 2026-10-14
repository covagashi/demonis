import sys, glob, os, collections
sys.path.insert(0, os.path.dirname(__file__))
from swfstrings import load, walk
root=sys.argv[1]
def scan(sub, keys):
    ps=glob.glob(os.path.join(root,sub,'*.swf')); hit=collections.Counter(); n=0
    for p in ps:
        try: d,pos=load(p)
        except Exception: continue
        c=collections.Counter(); ex=[]; walk(d,pos,len(d),c,ex); n+=1
        for k in keys:
            if any(s in c for s in keys[k]): hit[k]+=1
    print(sub, n, dict(hit))
scan('clips/spells', {'procedural(onEnterFrame/Math)':['onEnterFrame','random','cos','sin'],'attachMovie':['attachMovie'],'usa cellFrom/To':['cellFrom','cellTo']})
scan('clips/sprites', {'applyColor':['applyColor'],'applyAccessory':['applyAccessory'],'playSound':['playSound'],'applyEnd':['applyEnd']})
