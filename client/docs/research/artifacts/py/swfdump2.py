import sys, os, struct
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import swflib
from swflib import parse, all_actions, OPS, decode_push

def disasm(buf, pool, indent, out):
    pos=0; pad='  '*indent
    while pos<len(buf):
        off=pos; c=buf[pos]; pos+=1
        if c==0: out.append(pad+'%04x End'%off); break
        name=OPS.get(c,'op%02x'%c)
        if c>=0x80:
            if pos+2>len(buf): out.append(pad+'TRUNC'); break
            l=struct.unpack('<H',buf[pos:pos+2])[0]; p=buf[pos+2:pos+2+l]; pos+=2+l
            arg=''
            try:
                if c==0x88:
                    n=struct.unpack('<H',p[:2])[0]; pool[:]=[x.decode('utf-8','replace') for x in p[2:].split(b'\0')[:n]]
                    arg='%d strings'%n
                elif c==0x96:
                    arg=', '.join(decode_push(p,pool))
                elif c in (0x99,0x9D):
                    rel=struct.unpack('<h',p[:2])[0]; arg='loc%04x'%(pos+rel)
                elif c==0x87: arg='r:%d'%p[0]
                elif c in (0x8C,0x8B): arg=repr(p.split(b'\0')[0].decode('utf-8','replace'))
                elif c==0x83: a,b=p.split(b'\0')[:2]; arg=repr(a.decode('latin1'))+','+repr(b.decode('latin1'))
                elif c in (0x9B,0x8E):
                    q=0; e=p.index(b'\0',q); fn=p[q:e].decode('utf-8','replace'); q=e+1
                    n=struct.unpack('<H',p[q:q+2])[0]; q+=2; params=[]
                    if c==0x8E:
                        q+=3
                        for _ in range(n):
                            r=p[q]; q+=1; e=p.index(b'\0',q); params.append(('r%d:'%r if r else '')+p[q:e].decode('utf-8','replace')); q=e+1
                    else:
                        for _ in range(n):
                            e=p.index(b'\0',q); params.append(p[q:e].decode('utf-8','replace')); q=e+1
                    size=struct.unpack('<H',p[q:q+2])[0]
                    body=buf[pos:pos+size]; pos+=size
                    out.append(pad+'%04x %s %s(%s) {'%(off,name,fn,', '.join(params)))
                    disasm(body,list(pool),indent+1,out)
                    out.append(pad+'}'); continue
                elif c==0x94:
                    size=struct.unpack('<H',p[:2])[0]; body=buf[pos:pos+size]; pos+=size
                    out.append(pad+'%04x With {'%off); disasm(body,list(pool),indent+1,out); out.append(pad+'}'); continue
                else: arg=p.hex()
            except Exception as ex:
                arg='BAD(%s) %s'%(ex,p[:40].hex())
            out.append(pad+'%04x '%off+name+' '+arg)
        else:
            out.append(pad+'%04x '%off+name)
    return out

sw=parse(sys.argv[1])
o=open(sys.argv[2],'w',encoding='utf-8')
for where,body in all_actions(sw):
    o.write('=== ACTIONS %s %d bytes\n'%(where,len(body)))
    for line in disasm(body,[],1,[]): o.write(line+'\n')
o.close()
