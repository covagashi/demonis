"""Verifica el descifrado de mapData: clave de la BD (tabla maps) + mapData del SWF data/maps."""
import sys, re, collections
sys.path.insert(0, r"C:/Users/usuario/AppData/Local/Temp/claude/sesion/475ab62a-159f-4a55-9a47-9a6e34d74a25/scratchpad/tools")
import swfstrings as S, protoexamples as P
dump, mapid, swf = sys.argv[1], sys.argv[2], sys.argv[3]
pat = re.compile(r"\(" + mapid + r",'([^']*)',(-?\d+),(-?\d+),'([^']*)','([^']*)','([^']*)'")
found = None
with open(dump, encoding='latin1') as f:
    for line in f:
        if not line.startswith('(' + mapid + ','): continue
        m = pat.search(line)
        if m: found = m; break
date,w,h,places,key,dbdata = found.groups()
print('db: date',date,'w',w,'h',h,'keylen',len(key),'dbDataLen',len(dbdata), 'dbData starts', dbdata[:20])
d,pos = S.load(swf); out = collections.Counter(); S.walk(d,pos,len(d),out,{})
enc = max(out, key=len)
print('swf mapData hex len', len(enc))
k = P.prepare_key(key); c = int(P.checksum(k),16)*2
plain = P.decypher(enc, k, c)
print('prepared key len', len(k), 'checksum', P.checksum(k), 'offset', c)
print('plain len', len(plain), 'cells', len(plain)/10, 'expected (w-1)*(h-1)*2? w*h*2-w-h+1 =', int(w)*int(h)*2 - int(w) - int(h) + 1 if False else (2*int(w)-1)*(int(h)-1)+int(w))
print('first cells', [plain[i:i+10] for i in range(0,50,10)])
print('all chars in HASH:', all(ch in P.HASH for ch in plain))
print('db mapData equals swf plain:', dbdata == plain, '| equals swf enc:', dbdata == enc)
print('cell 0 decoded', P.uncompress_cell(plain[:10]))
