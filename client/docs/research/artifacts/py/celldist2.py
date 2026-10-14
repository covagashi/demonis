import sys, re, collections, urllib.parse
HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
HI = {c:i for i,c in enumerate(HASH)}
def prepare_key(k):
    return urllib.parse.unquote(''.join(chr(int(k[i:i+2],16)) for i in range(0,len(k),2)))
def decrypt(data,key):
    key = prepare_key(key); c2 = (sum(ord(c)%16 for c in key)%16)*2
    return urllib.parse.unquote(''.join(chr(int(data[i:i+2],16) ^ ord(key[(i//2 + c2) % len(key)])) for i in range(0,len(data)-1,2)))
rowre = re.compile(r"\((\d+),'([^']*)',(-?\d+),(-?\d+),'([^']*)','([^']*)','([^']*)'")
walk=collections.Counter(); lvl=collections.Counter(); slope=collections.Counter(); inter=collections.Counter(); act=collections.Counter()
walk_inter=collections.Counter()
nm=0; plain=0; inmaps=False
with open(sys.argv[1], encoding='latin-1') as f:
    for line in f:
        if line.startswith('INSERT INTO `maps`'): inmaps=True
        elif inmaps and line.startswith('INSERT INTO'): inmaps=False
        if not inmaps: continue
        for m in rowre.finditer(line):
            mid,date,w,h,places,key,data=m.groups()
            try:
                d=decrypt(data,key) if key else data
            except Exception:
                d=data; plain+=1
            nm+=1
            for i in range(0,len(d)-9,10):
                b=[HI.get(c,0) for c in d[i:i+10]]
                wv=(b[2]&56)>>3; walk[wv]+=1; lvl[b[1]&15]+=1; slope[(b[4]&60)>>2]+=1; act[(b[0]&32)>>5]+=1
                it=(b[7]&2)>>1; inter[it]+=1
                if it: walk_inter[wv]+=1
print('maps',nm,'keyed-but-plain',plain); print('movement',sorted(walk.items())); print('groundLevel',sorted(lvl.items())); print('groundSlope',sorted(slope.items())); print('active',sorted(act.items())); print('o2interactive',sorted(inter.items())); print('movement of interactive cells',sorted(walk_inter.items()))
