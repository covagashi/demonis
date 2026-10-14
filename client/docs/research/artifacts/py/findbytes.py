import sys,re
data=open(sys.argv[1],'rb').read()
for pat in sys.argv[2:]:
    for enc in ('latin1','utf-16-le','utf-8'):
        b=pat.encode(enc)
        idx=[m.start() for m in re.finditer(re.escape(b),data)]
        if idx: print(pat,enc,len(idx),idx[:5])
