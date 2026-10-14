import sys,zlib,re
b=open(sys.argv[1],'rb').read()
d=zlib.decompress(b[8:]) if b[:3]==b'CWS' else b
for pat in sys.argv[2:]:
    ms=re.findall(pat.encode(), d)
    print(pat, len(ms), sorted(set(m.decode('latin1') for m in ms))[:12])
