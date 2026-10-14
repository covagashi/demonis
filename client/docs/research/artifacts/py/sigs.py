import os,sys,collections
c=collections.Counter(); v=collections.Counter()
for dp,dn,fn in os.walk(sys.argv[1]):
    for f in fn:
        if f.lower().endswith('.swf'):
            b=open(os.path.join(dp,f),'rb').read(4); c[b[:3]]+=1; v[b[3]]+=1
print(c, sorted(v.items()))
