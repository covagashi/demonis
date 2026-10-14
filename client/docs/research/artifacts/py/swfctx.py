import sys,zlib,re
b=open(sys.argv[1],'rb').read()
d=zlib.decompress(b[8:]) if b[:3]==b'CWS' else b
for m in re.finditer(sys.argv[2].encode(), d):
    s=d[max(0,m.start()-int(sys.argv[3])):m.end()+int(sys.argv[3])]
    print(re.sub(rb'[^\x20-\x7e\xc0-\xff]+', b' | ', s).decode('latin1'))
    print('-----')
