"""Minimal SWF parser + AVM1 disassembler (research tool, no deps)."""
import struct, zlib, lzma

TAGS = {0:'End',1:'ShowFrame',2:'DefineShape',4:'PlaceObject',5:'RemoveObject',6:'DefineBits',8:'JPEGTables',
9:'SetBackgroundColor',10:'DefineFont',11:'DefineText',12:'DoAction',13:'DefineFontInfo',14:'DefineSound',15:'StartSound',
18:'SoundStreamHead',19:'SoundStreamBlock',20:'DefineBitsLossless',21:'DefineBitsJPEG2',22:'DefineShape2',24:'Protect',
26:'PlaceObject2',28:'RemoveObject2',32:'DefineShape3',33:'DefineText2',34:'DefineButton2',35:'DefineBitsJPEG3',
36:'DefineBitsLossless2',37:'DefineEditText',39:'DefineSprite',43:'FrameLabel',45:'SoundStreamHead2',46:'DefineMorphShape',
48:'DefineFont2',56:'ExportAssets',57:'ImportAssets',59:'DoInitAction',62:'DefineFontInfo2',69:'FileAttributes',
70:'PlaceObject3',71:'ImportAssets2',73:'DefineFontAlignZones',74:'CSMTextSettings',75:'DefineFont3',77:'Metadata',
78:'DefineScalingGrid',83:'DefineShape4',84:'DefineMorphShape2',86:'DefineSceneAndFrameLabelData',88:'DefineFontName',
7:'DefineButton',17:'DefineButtonSound',90:'DefineBitsJPEG4',91:'DefineFont4'}
DEFINE_TAGS = {2,6,10,11,14,20,21,22,32,33,34,35,36,37,39,46,48,75,83,84,90,91,7}

class Bits:
    def __init__(s, d, pos): s.d=d; s.p=pos*8
    def ub(s, n):
        v=0
        for _ in range(n):
            v=(v<<1)|((s.d[s.p>>3]>>(7-(s.p&7)))&1); s.p+=1
        return v
    def sb(s, n):
        if n==0: return 0
        v=s.ub(n)
        if v & (1<<(n-1)): v-= (1<<n)
        return v
    def fb(s,n): return s.sb(n)/65536.0
    def align(s): s.p=(s.p+7)&~7
    @property
    def byte(s): return (s.p+7)>>3

def rect(d,pos):
    b=Bits(d,pos); n=b.ub(5); r=[b.sb(n) for _ in range(4)]; b.align(); return r,b.byte  # xmin,xmax,ymin,ymax twips

def matrix(d,pos):
    b=Bits(d,pos); sx=sy=1.0; r0=r1=0.0
    if b.ub(1): n=b.ub(5); sx=b.fb(n); sy=b.fb(n)
    if b.ub(1): n=b.ub(5); r0=b.fb(n); r1=b.fb(n)
    n=b.ub(5); tx=b.sb(n); ty=b.sb(n); b.align()
    return (sx,r0,r1,sy,tx,ty), b.byte

def cxform(d,pos,alpha=True):
    b=Bits(d,pos); hasAdd=b.ub(1); hasMul=b.ub(1); n=b.ub(4); m=[256]*(4 if alpha else 3); a=[0]*(4 if alpha else 3)
    k=4 if alpha else 3
    if hasMul: m=[b.sb(n) for _ in range(k)]
    if hasAdd: a=[b.sb(n) for _ in range(k)]
    b.align(); return {'mul':m,'add':a}, b.byte

def load(path):
    d=open(path,'rb').read()
    sig=d[:3]
    if sig==b'CWS': d=d[:8]+zlib.decompress(d[8:])
    elif sig==b'ZWS':
        # LZMA: 4 bytes compressed len, 5 props
        props=d[12:17]; raw=d[17:]
        dec=lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=[lzma._decode_filter_properties(lzma.FILTER_LZMA1, props)])
        d=b'FWS'+d[3:8]+dec.decompress(raw)
    elif sig!=b'FWS': raise ValueError('not swf')
    ver=d[3]
    r,p=rect(d,8)
    fps=struct.unpack('<H',d[p:p+2])[0]/256; nfr=struct.unpack('<H',d[p+2:p+4])[0]
    return {'ver':ver,'rect':r,'fps':fps,'frames':nfr,'data':d,'start':p+4}

def tags(d,pos,end):
    while pos<end:
        h=struct.unpack('<H',d[pos:pos+2])[0]; pos+=2
        t=h>>6; l=h&0x3f
        if l==0x3f: l=struct.unpack('<I',d[pos:pos+4])[0]; pos+=4
        yield t,pos,l
        pos+=l
        if t==0: break

def cstr(d,p):
    e=d.index(b'\0',p); return d[p:e].decode('latin1'), e+1

def parse_place2(d,pos,l,v3=False):
    end=pos+l; f=d[pos]; f2=0; p=pos+1
    if v3: f2=d[p]; p+=1
    depth=struct.unpack('<H',d[p:p+2])[0]; p+=2
    o={'depth':depth,'move':bool(f&1)}
    if v3 and (f2&8 or (f2&16 and f&2)):  # className
        if f2&8: o['className'],p=cstr(d,p)
    if f&2: o['char']=struct.unpack('<H',d[p:p+2])[0]; p+=2
    if f&4: o['matrix'],p=matrix(d,p)
    if f&8: o['cx'],p=cxform(d,p,True)
    if f&16: o['ratio']=struct.unpack('<H',d[p:p+2])[0]; p+=2
    if f&32: o['name'],p=cstr(d,p)
    if f&64: o['clipDepth']=struct.unpack('<H',d[p:p+2])[0]; p+=2
    if v3:
        if f2&1:
            o['filters']=d[p]; p=end if not (f&128) else p  # not parsing filters fully
        if f2&2: o['blend']=d[p]; p+=1
        if f2&4: o['cacheAsBitmap']=1
    if f&128 and p<end:
        # clip actions
        p+=2  # reserved
        ver_all = 4
        p+=4  # all event flags (swf6+ 4 bytes)
        evs=[]
        while p+4<=end:
            ef=struct.unpack('<I',d[p:p+4])[0]; p+=4
            if ef==0: break
            al=struct.unpack('<I',d[p:p+4])[0]; p+=4
            body=d[p:p+al]; p+=al
            evs.append((ef,body))
        o['clipActions']=evs
    return o

class Sprite:
    def __init__(s,cid): s.id=cid; s.frames=[]; s.labels={}; s.actions={}; s.nframes=0

def parse(path, want_actions=True):
    sw=load(path); d=sw['data']
    chars={}; exports={}; imports=[]; root=Sprite(0); initactions={}; bitmaps={}; sounds={}; fonts={}; texts={}
    def walk(pos,end,spr):
        frame=0; disp={}; frames=[]
        for t,p,l in tags(d,pos,end):
            if t in (26,70):
                o=parse_place2(d,p,l,t==70)
                if o['move'] and o['depth'] in disp and 'char' not in o:
                    nd=dict(disp[o['depth']]); nd.update({k:v for k,v in o.items() if k!='move'}); disp[o['depth']]=nd
                else: disp[o['depth']]=o
                spr.actions.setdefault(('place',frame,o['depth']),None)
                if 'clipActions' in o: spr.actions[('clip',frame,o['depth'])]=o['clipActions']
            elif t==28: disp.pop(struct.unpack('<H',d[p:p+2])[0],None)
            elif t==5: disp.pop(struct.unpack('<H',d[p+2:p+4])[0],None)
            elif t==1:
                frames.append({k:dict(v) for k,v in disp.items()}); frame+=1
            elif t==43:
                lab,_=cstr(d,p); spr.labels[frame]=lab
            elif t==12 and want_actions:
                spr.actions[('frame',frame,len(spr.actions))]=d[p:p+l]
            elif t==59 and want_actions:
                initactions[struct.unpack('<H',d[p:p+2])[0]]=d[p+2:p+l]
            elif t==39:
                cid,nf=struct.unpack('<HH',d[p:p+4]); s=Sprite(cid); s.nframes=nf
                chars[cid]=('sprite',s); walk(p+4,p+l,s)
            elif t==56:
                n=struct.unpack('<H',d[p:p+2])[0]; q=p+2
                for _ in range(n):
                    cid=struct.unpack('<H',d[q:q+2])[0]; q+=2; nm,q=cstr(d,q); exports[nm]=cid
            elif t in (57,71):
                url,q=cstr(d,p)
                if t==71: q+=2
                n=struct.unpack('<H',d[q:q+2])[0]; q+=2
                for _ in range(n):
                    cid=struct.unpack('<H',d[q:q+2])[0]; q+=2; nm,q=cstr(d,q); imports.append((url,cid,nm))
            elif t in (2,22,32,83):
                cid=struct.unpack('<H',d[p:p+2])[0]; r,_=rect(d,p+2); chars[cid]=(TAGS[t],r,p,l)
            elif t in (46,84):
                cid=struct.unpack('<H',d[p:p+2])[0]; r,_=rect(d,p+2); chars[cid]=(TAGS[t],r,p,l)
            elif t in (6,21,35,90,20,36):
                cid=struct.unpack('<H',d[p:p+2])[0]; chars[cid]=(TAGS[t],None,p,l)
                if t in (20,36):
                    fmt,w,h=struct.unpack('<BHH',d[p+2:p+7]); bitmaps[cid]=(TAGS[t],w,h,fmt)
                else: bitmaps[cid]=(TAGS[t],)
            elif t==14:
                cid=struct.unpack('<H',d[p:p+2])[0]; fl=d[p+2]; cnt=struct.unpack('<I',d[p+3:p+7])[0]
                sounds[cid]={'format':fl>>4,'rate':[5512,11025,22050,44100][(fl>>2)&3],'16bit':(fl>>1)&1,'stereo':fl&1,'samples':cnt,'bytes':l-7}
                chars[cid]=('DefineSound',None,p,l)
            elif t in (10,48,75):
                cid=struct.unpack('<H',d[p:p+2])[0]; nm=''
                if t in (48,75):
                    nl=d[p+4]; nm=d[p+5:p+5+nl].decode('latin1','replace')
                fonts[cid]=(TAGS[t],nm); chars[cid]=(TAGS[t],None,p,l)
            elif t in (11,33,37,34,7):
                cid=struct.unpack('<H',d[p:p+2])[0]; r=None
                if t!=34 and t!=7: r,_=rect(d,p+2)
                chars[cid]=(TAGS[t],r,p,l)
                if t==37:
                    # parse var name
                    q=_; fl=struct.unpack('<H',d[q:q+2])[0]; q+=2
                    if fl&0x0001<<8: pass
                    texts[cid]=True
        spr.frames=frames
        spr.nframes=spr.nframes or len(frames)
    walk(sw['start'],len(d),root)
    sw.update(chars=chars,exports=exports,imports=imports,root=root,initactions=initactions,bitmaps=bitmaps,sounds=sounds,fonts=fonts)
    return sw

# ---------------- AVM1 ----------------
OPS={0x04:'NextFrame',0x05:'PrevFrame',0x06:'Play',0x07:'Stop',0x08:'ToggleQuality',0x09:'StopSounds',0x0A:'Add',0x0B:'Subtract',
0x0C:'Multiply',0x0D:'Divide',0x0E:'Equals',0x0F:'Less',0x10:'And',0x11:'Or',0x12:'Not',0x13:'StringEquals',0x14:'StringLength',
0x15:'StringExtract',0x17:'Pop',0x18:'ToInteger',0x1C:'GetVariable',0x1D:'SetVariable',0x20:'SetTarget2',0x21:'StringAdd',
0x22:'GetProperty',0x23:'SetProperty',0x24:'CloneSprite',0x25:'RemoveSprite',0x26:'Trace',0x27:'StartDrag',0x28:'EndDrag',
0x29:'StringLess',0x2A:'Throw',0x2B:'CastOp',0x2C:'ImplementsOp',0x30:'RandomNumber',0x31:'MBStringLength',0x32:'CharToAscii',
0x33:'AsciiToChar',0x34:'GetTime',0x35:'MBStringExtract',0x36:'MBCharToAscii',0x37:'MBAsciiToChar',0x3A:'Delete',0x3B:'Delete2',
0x3C:'DefineLocal',0x3D:'CallFunction',0x3E:'Return',0x3F:'Modulo',0x40:'NewObject',0x41:'DefineLocal2',0x42:'InitArray',
0x43:'InitObject',0x44:'TypeOf',0x45:'TargetPath',0x46:'Enumerate',0x47:'Add2',0x48:'Less2',0x49:'Equals2',0x4A:'ToNumber',
0x4B:'ToString',0x4C:'PushDuplicate',0x4D:'StackSwap',0x4E:'GetMember',0x4F:'SetMember',0x50:'Increment',0x51:'Decrement',
0x52:'CallMethod',0x53:'NewMethod',0x54:'InstanceOf',0x55:'Enumerate2',0x60:'BitAnd',0x61:'BitOr',0x62:'BitXor',0x63:'BitLShift',
0x64:'BitRShift',0x65:'BitURShift',0x66:'StrictEquals',0x67:'Greater',0x68:'StringGreater',0x69:'Extends',
0x81:'GotoFrame',0x83:'GetURL',0x87:'StoreRegister',0x88:'ConstantPool',0x8A:'WaitForFrame',0x8B:'SetTarget',0x8C:'GoToLabel',
0x8D:'WaitForFrame2',0x8E:'DefineFunction2',0x8F:'Try',0x94:'With',0x96:'Push',0x99:'Jump',0x9A:'GetURL2',0x9B:'DefineFunction',
0x9D:'If',0x9E:'Call',0x9F:'GotoFrame2'}

def decode_push(p,pool):
    out=[]; i=0
    while i<len(p):
        t=p[i]; i+=1
        if t==0: e=p.index(b'\0',i); out.append(repr(p[i:e].decode('latin1'))); i=e+1
        elif t==1: out.append(repr(round(struct.unpack('<f',p[i:i+4])[0],6))); i+=4
        elif t==2: out.append('null')
        elif t==3: out.append('undefined')
        elif t==4: out.append('r:%d'%p[i]); i+=1
        elif t==5: out.append('true' if p[i] else 'false'); i+=1
        elif t==6:
            raw=p[i:i+8]; v=struct.unpack('<d',raw[4:]+raw[:4])[0]; i+=8
            out.append(repr(int(v)) if v==int(v) else repr(v))
        elif t==7: out.append(str(struct.unpack('<i',p[i:i+4])[0])); i+=4
        elif t==8: k=p[i]; i+=1; out.append(repr(pool[k]) if k<len(pool) else 'c%d'%k)
        elif t==9: k=struct.unpack('<H',p[i:i+2])[0]; i+=2; out.append(repr(pool[k]) if k<len(pool) else 'c%d'%k)
        else: out.append('?%d'%t); break
    return out

def disasm(buf, pool=None, indent=0, out=None, normalize=False):
    """Returns list of lines. normalize=True: drop offsets (for hashing)."""
    if pool is None: pool=[]
    if out is None: out=[]
    pos=0; pad='  '*indent
    while pos<len(buf):
        off=pos; c=buf[pos]; pos+=1
        if c==0: out.append(pad+('' if normalize else '%04x '%off)+'End'); break
        name=OPS.get(c,'op%02x'%c)
        if c>=0x80:
            l=struct.unpack('<H',buf[pos:pos+2])[0]; p=buf[pos+2:pos+2+l]; pos+=2+l
            arg=''
            if c==0x88:
                n=struct.unpack('<H',p[:2])[0]; pool[:]=[x.decode('latin1') for x in p[2:].split(b'\0')[:n]]
                arg='%d strings'%n
            elif c==0x96: arg=', '.join(decode_push(p,pool))
            elif c in (0x99,0x9D):
                rel=struct.unpack('<h',p[:2])[0]; arg=('%+d'%rel) if normalize else 'loc%04x'%(pos+rel)
            elif c==0x87: arg='r:%d'%p[0]
            elif c in (0x81,): arg=str(struct.unpack('<H',p[:2])[0])
            elif c in (0x8C,0x8B): arg=repr(p.split(b'\0')[0].decode('latin1'))
            elif c==0x83: a,b=p.split(b'\0')[:2]; arg=repr(a.decode('latin1'))+','+repr(b.decode('latin1'))
            elif c==0x9F: arg='play=%d'%(p[0]&1)
            elif c==0x9A: arg='flags=%d'%p[0]
            elif c in (0x9B,0x8E):
                q=0; fn=p[q:p.index(b'\0',q)].decode('latin1'); q=p.index(b'\0',q)+1
                n=struct.unpack('<H',p[q:q+2])[0]; q+=2; params=[]
                if c==0x8E:
                    regc=p[q]; q+=1; q+=2
                    for _ in range(n):
                        r=p[q]; q+=1; e=p.index(b'\0',q); params.append(('r%d:'%r if r else '')+p[q:e].decode('latin1')); q=e+1
                else:
                    for _ in range(n):
                        e=p.index(b'\0',q); params.append(p[q:e].decode('latin1')); q=e+1
                size=struct.unpack('<H',p[q:q+2])[0]
                body=buf[pos:pos+size]; pos+=size
                out.append(pad+('' if normalize else '%04x '%off)+'%s %s(%s) {'%(name,fn,', '.join(params)))
                disasm(body,list(pool),indent+1,out,normalize)
                out.append(pad+'}'); continue
            elif c==0x94:
                size=struct.unpack('<H',p[:2])[0]; body=buf[pos:pos+size]; pos+=size
                out.append(pad+('' if normalize else '%04x '%off)+'With {'); disasm(body,list(pool),indent+1,out,normalize); out.append(pad+'}'); continue
            else: arg=p.hex()
            out.append(pad+('' if normalize else '%04x '%off)+name+' '+arg)
        else:
            out.append(pad+('' if normalize else '%04x '%off)+name)
    return out

def strings_in(buf):
    """All constant-pool strings & pushed strings in a DoAction body (flat, nested functions included)."""
    res=[]
    for line in disasm(buf):
        pass
    return res

def all_actions(sw):
    """yield (where, bytes) for every action block in the swf (frame actions of every sprite, init actions, clip actions)."""
    for cid,(kind,*rest) in sw['chars'].items():
        if kind=='sprite':
            s=rest[0]
            for k,v in s.actions.items():
                if k[0]=='frame': yield ('sprite%d/f%d'%(cid,k[1]),v)
                elif k[0]=='clip':
                    for ef,body in v: yield ('sprite%d/f%d/d%d/ev%x'%(cid,k[1],k[2],ef),body)
    for k,v in sw['root'].actions.items():
        if k[0]=='frame': yield ('root/f%d'%k[1],v)
        elif k[0]=='clip':
            for ef,body in v: yield ('root/f%d/d%d/ev%x'%(k[1],k[2],ef),body)
    for cid,v in sw['initactions'].items(): yield ('init%d'%cid,v)

class Reg:
    def __init__(s,n): s.n=n
    def __repr__(s): return 'r:%d'%s.n
class Undef:
    def __repr__(s): return 'undefined'
def push_vals(p,pool):
    out=[]; i=0
    while i<len(p):
        t=p[i]; i+=1
        if t==0: e=p.index(b'\0',i); out.append(p[i:e].decode('latin1')); i=e+1
        elif t==1: out.append(struct.unpack('<f',p[i:i+4])[0]); i+=4
        elif t==2: out.append(None)
        elif t==3: out.append(Undef())
        elif t==4: out.append(Reg(p[i])); i+=1
        elif t==5: out.append(bool(p[i])); i+=1
        elif t==6:
            raw=p[i:i+8]; v=struct.unpack('<d',raw[4:]+raw[:4])[0]; i+=8; out.append(int(v) if v==int(v) else v)
        elif t==7: out.append(struct.unpack('<i',p[i:i+4])[0]); i+=4
        elif t==8: k=p[i]; i+=1; out.append(pool[k] if k<len(pool) else None)
        elif t==9: k=struct.unpack('<H',p[i:i+2])[0]; i+=2; out.append(pool[k] if k<len(pool) else None)
        else: break
    return out

def iter_ops(buf,pool=None,depth=0):
    """Flat iteration (functions inlined, depth tracked): yields (depth, opname, args)."""
    if pool is None: pool=[]
    pos=0
    while pos<len(buf):
        c=buf[pos]; pos+=1
        if c==0: return
        name=OPS.get(c,'op%02x'%c)
        if c>=0x80:
            l=struct.unpack('<H',buf[pos:pos+2])[0]; p=buf[pos+2:pos+2+l]; pos+=2+l
            if c==0x88:
                n=struct.unpack('<H',p[:2])[0]; pool[:]=[x.decode('latin1') for x in p[2:].split(b'\0')[:n]]; yield depth,name,[]
            elif c==0x96: yield depth,name,push_vals(p,pool)
            elif c in (0x9B,0x8E):
                q=0; fn=p[q:p.index(b'\0',q)].decode('latin1'); q=p.index(b'\0',q)+1
                n=struct.unpack('<H',p[q:q+2])[0]; q+=2; params=[]
                if c==0x8E:
                    q+=3
                    for _ in range(n):
                        q+=1; e=p.index(b'\0',q); params.append(p[q:e].decode('latin1')); q=e+1
                else:
                    for _ in range(n):
                        e=p.index(b'\0',q); params.append(p[q:e].decode('latin1')); q=e+1
                size=struct.unpack('<H',p[q:q+2])[0]
                yield depth,name,[fn]+params
                yield from iter_ops(buf[pos:pos+size],list(pool),depth+1); pos+=size
                yield depth,'EndFunction',[]
            elif c==0x94:
                size=struct.unpack('<H',p[:2])[0]; yield depth,name,[]
                yield from iter_ops(buf[pos:pos+size],list(pool),depth+1); pos+=size
            elif c in (0x8C,0x8B): yield depth,name,[p.split(b'\0')[0].decode('latin1')]
            elif c in (0x99,0x9D): yield depth,name,[struct.unpack('<h',p[:2])[0]]
            elif c==0x81: yield depth,name,[struct.unpack('<H',p[:2])[0]]
            elif c==0x87: yield depth,name,[p[0]]
            else: yield depth,name,[p]
        else: yield depth,name,[]

def calls(buf):
    """Very small symbolic evaluator: returns list of (kind, name, args) for CallFunction/CallMethod/SetVariable/SetMember with literal args where possible."""
    st=[]; res=[]
    for dep,op,args in iter_ops(buf):
        if op=='Push': st.extend(args)
        elif op=='GetVariable':
            n=st.pop() if st else '?'; st.append(('var',n))
        elif op=='GetMember':
            m=st.pop() if st else '?'; o=st.pop() if st else '?'; st.append(('mem',o,m))
        elif op in ('CallFunction','CallMethod','NewObject','NewMethod'):
            try:
                if op in ('CallMethod','NewMethod'):
                    m=st.pop(); o=st.pop(); n=st.pop(); a=[st.pop() for _ in range(int(n))] if isinstance(n,int) else []
                    res.append((op,(o,m),a)); st.append(('ret',m))
                else:
                    f=st.pop(); n=st.pop(); a=[st.pop() for _ in range(int(n))] if isinstance(n,int) else []
                    res.append((op,f,a)); st.append(('ret',f))
            except Exception: st=[]
        elif op=='SetVariable':
            try: v=st.pop(); n=st.pop(); res.append((op,n,[v]))
            except Exception: st=[]
        elif op=='SetMember':
            try: v=st.pop(); m=st.pop(); o=st.pop(); res.append((op,(o,m),[v]))
            except Exception: st=[]
        elif op=='Pop':
            if st: st.pop()
        elif op=='PushDuplicate':
            if st: st.append(st[-1])
        elif op in ('StoreRegister','ConstantPool','Stop','Play','End'): pass
        elif op in ('Add2','Subtract','Multiply','Divide','Equals2','Less2','Greater','StrictEquals','Modulo','BitAnd','BitOr','StringAdd','Add','InstanceOf'):
            b=st.pop() if st else '?'; a=st.pop() if st else '?'; st.append((op,a,b))
        elif op in ('Not','Increment','Decrement','ToNumber','ToString','TypeOf','ToInteger'):
            a=st.pop() if st else '?'; st.append((op,a))
        elif op=='GotoFrame2':
            if st: res.append((op,None,[st.pop()]))
        elif op=='GoToLabel': res.append((op,None,args))
        elif op=='GotoFrame': res.append((op,None,args))
        else:
            st=[] if op not in ('If','Jump') else st[:-1] if op=='If' else st
    return res
