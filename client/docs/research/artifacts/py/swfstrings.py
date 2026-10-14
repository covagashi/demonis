import sys, zlib, struct, collections, glob, os, random
def load(p):
    d=open(p,'rb').read()
    if d[:3]==b'CWS': d=d[:8]+zlib.decompress(d[8:])
    nbits=d[8]>>3; rb=(5+4*nbits+7)//8
    return d,8+rb+4
def acts(buf):
    pos=0
    while pos<len(buf):
        c=buf[pos]; pos+=1
        if c==0: break
        if c>=0x80:
            l=struct.unpack('<H',buf[pos:pos+2])[0]; yield c,buf[pos+2:pos+2+l]; pos+=2+l
        else: yield c,b''
def walk(d,pos,end,out,exports):
    while pos<end:
        h=struct.unpack('<H',d[pos:pos+2])[0]; pos+=2
        t=h>>6; l=h&0x3f
        if l==0x3f: l=struct.unpack('<I',d[pos:pos+4])[0]; pos+=4
        if t==39: walk(d,pos+4,pos+l,out,exports)
        if t in (12,59):
            body=d[pos+(2 if t==59 else 0):pos+l]
            for c,p in acts(body):
                if c==0x88:
                    n=struct.unpack('<H',p[:2])[0]; ss=p[2:].split(b'\0')[:n]
                    for s in ss: out[s.decode('latin1')]+=1
                if c==0x96 and p and p[0]==0:
                    out[p[1:].split(b'\0')[0].decode('latin1')]+=1
        if t==56:
            n=struct.unpack('<H',d[pos:pos+2])[0]; q=pos+2
            for _ in range(n):
                q+=2; e=d[q:d.index(b'\0',q)]; exports.append(e.decode('latin1')); q+=len(e)+1
        pos+=l
        if t==0: break
