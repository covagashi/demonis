import sys, os, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swfstrings import load, walk
d,pos=load(sys.argv[1]); c=collections.Counter(); ex=[]
walk(d,pos,len(d),c,ex)
with open(sys.argv[2],'w',encoding='utf-8') as f:
    for s in c: f.write(s.replace('\n','\n')+'\n')
print(len(c),'strings',len(ex),'exports')
