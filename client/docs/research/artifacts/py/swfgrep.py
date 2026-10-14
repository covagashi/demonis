import sys,zlib
for f in sys.argv[2:]:
    b=open(f,'rb').read()
    d=zlib.decompress(b[8:]) if b[:3]==b'CWS' else b
    print(f, sys.argv[1].encode() in d, d.count(sys.argv[1].encode()))
