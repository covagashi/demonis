import sys, os, glob, collections, xml.etree.ElementTree as ET
D=sys.argv[1]
tags=collections.defaultdict(collections.Counter); par=collections.defaultdict(set); bad=[]
def walk(e,p):
    tags[e.tag].update(e.attrib.keys()); par[e.tag].add(p)
    if (e.text or '').strip(): tags[e.tag]['#text']+=1
    for c in e: walk(c,e.tag)
files=glob.glob(D+'/bestiary/monsters/*.xml')
for f in files:
    try: walk(ET.parse(f).getroot(),'-')
    except Exception as ex: bad.append((os.path.basename(f),str(ex)))
print('monsters',len(files),'bad',len(bad),bad[:5])
for t,c in tags.items(): print(t,sorted(par[t]),dict(c))
r=ET.parse(D+'/bestiary/index.xml').getroot(); print('index',r.tag,r.attrib, len(r))
print(collections.Counter(c.tag for c in r)); print(collections.Counter(k for c in r for k in c.attrib))
r=ET.parse(D+'/encyclopedia/drops.xml').getroot(); print('drops',r.tag,r.attrib,len(r),collections.Counter(c.tag for c in r),collections.Counter(k for c in r for k in c.attrib))
