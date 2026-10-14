# Inspect maps table from demonis_game.sql: dims vs cell counts, decode a sample map.
import sys, re, collections, urllib.parse
path = sys.argv[1]
want = set(int(x) for x in sys.argv[2:]) if len(sys.argv) > 2 else set()
HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
HI = {c:i for i,c in enumerate(HASH)}
def prepare_key(k):
    s = ''.join(chr(int(k[i:i+2],16)) for i in range(0,len(k),2))
    return urllib.parse.unquote(s)
def decrypt(data,key):
    key = prepare_key(key)
    cs = sum(ord(c)%16 for c in key)%16
    c2 = cs*2
    out=[]
    for i in range(0,len(data)-1,2):
        n=int(data[i:i+2],16)
        out.append(chr(n ^ ord(key[(i//2 + c2) % len(key)])))
    return urllib.parse.unquote(''.join(out))
rowre = re.compile(r"\((\d+),'([^']*)',(-?\d+),(-?\d+),'([^']*)','([^']*)','([^']*)'")
stats = collections.Counter(); ex = {}
inmaps=False
with open(path, encoding='latin-1') as f:
    for line in f:
        if line.startswith('INSERT INTO `maps`'):
            inmaps=True
        elif inmaps and line.startswith('INSERT INTO') : inmaps=False
        if not inmaps: continue
        for m in rowre.finditer(line):
            mid,date,w,h,places,key,data = m.groups()
            mid=int(mid);w=int(w);h=int(h)
            d = data
            if key:
                try: d = decrypt(data,key)
                except Exception as e: d=None
            if d is None: continue
            n=len(d)//10
            formula = w*h + (w-1)*(h-1)
            stats[(w,h,n,n==formula, bool(key))]+=1
            if mid in want: ex[mid]=(date,w,h,places,key[:20],d)
for k,v in sorted(stats.items(), key=lambda x:-x[1])[:15]: print(k,v)
for mid,(date,w,h,places,key,d) in ex.items():
    print('MAP',mid,date,w,h,'places',places,'keyprefix',key,'cells',len(d)//10)
    for cid in (0,1,14,15,16,29,100,250):
        cell=d[cid*10:cid*10+10]
        b=[HI[c] for c in cell]
        walk=(b[2]&56)>>3; los=b[0]&1; level=b[1]&15; slope=(b[4]&60)>>2; active=(b[0]&32)>>5
        ground=((b[0]&24)<<6)+((b[2]&7)<<6)+b[3]
        o1=((b[0]&4)<<11)+((b[4]&1)<<12)+(b[5]<<6)+b[6]
        o2=((b[0]&2)<<12)+((b[7]&1)<<12)+(b[8]<<6)+b[9]
        inter=(b[7]&2)>>1
        print(' cell',cid,cell,'active',active,'los',los,'walk',walk,'level',level,'slope',slope,'ground',ground,'o1',o1,'o2',o2,'o2inter',inter)
