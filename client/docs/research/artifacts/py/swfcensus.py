import sys, zlib, struct, collections, os, glob, random
TAGS={0:'End',1:'ShowFrame',2:'DefineShape',4:'PlaceObject',5:'RemoveObject',6:'DefineBits',8:'JPEGTables',9:'SetBackgroundColor',10:'DefineFont',11:'DefineText',12:'DoAction',13:'DefineFontInfo',14:'DefineSound',15:'StartSound',18:'SoundStreamHead',19:'SoundStreamBlock',20:'DefineBitsLossless',21:'DefineBitsJPEG2',22:'DefineShape2',24:'Protect',26:'PlaceObject2',28:'RemoveObject2',32:'DefineShape3',33:'DefineText2',34:'DefineButton2',35:'DefineBitsJPEG3',36:'DefineBitsLossless2',37:'DefineEditText',39:'DefineSprite',43:'FrameLabel',45:'SoundStreamHead2',46:'DefineMorphShape',48:'DefineFont2',56:'ExportAssets',57:'ImportAssets',59:'DoInitAction',62:'DefineFontInfo2',69:'FileAttributes',70:'PlaceObject3',71:'ImportAssets2',73:'DefineFontAlignZones',74:'CSMTextSettings',75:'DefineFont3',77:'Metadata',78:'DefineScalingGrid',83:'DefineShape4',84:'DefineMorphShape2',86:'DefineSceneAndFrameLabelData',88:'DefineFontName'}
def load(p):
    d=open(p,'rb').read()
    sig=d[:3]; ver=d[3]
    if sig==b'CWS': d=d[:8]+zlib.decompress(d[8:])
    elif sig!=b'FWS': return None
    nbits=d[8]>>3; rb=(5+4*nbits+7)//8
    pos=8+rb
    fr=struct.unpack('<H',d[pos:pos+2])[0]/256; cnt=struct.unpack('<H',d[pos+2:pos+4])[0]
    return ver,fr,cnt,d,pos+4
def walk(d,pos,end,c,po):
    while pos<end:
        h=struct.unpack('<H',d[pos:pos+2])[0]; pos+=2
        t=h>>6; l=h&0x3f
        if l==0x3f: l=struct.unpack('<I',d[pos:pos+4])[0]; pos+=4
        c[TAGS.get(t,str(t))]+=1
        if t==39: walk(d,pos+4,pos+l,c,po)
        if t==26 and l>0:
            f=d[pos]
            if f&0x08: po['cxform']+=1
        if t==70 and l>1:
            f2=d[pos+1]
            if f2&0x01: po['filters']+=1
            if f2&0x02: po['blend']+=1
        pos+=l
        if t==0: break
def census(paths,label):
    c=collections.Counter(); po=collections.Counter(); vers=collections.Counter(); fps=collections.Counter(); n=0
    for p in paths:
        r=load(p)
        if not r: continue
        ver,fr,cnt,d,pos=r; vers[ver]+=1; fps[fr]+=1; n+=1
        walk(d,pos,len(d),c,po)
    print(f"== {label}: {n} files  swfver={dict(vers)} fps={dict(fps)}")
    print("   ", ", ".join(f"{k}={v}" for k,v in c.most_common(18)))
    print("    placeobject:", dict(po))
root=sys.argv[1]
random.seed(1)
for sub,k in [('clips/gfx',40),('clips/sprites',60),('clips/spells',80),('clips/items',150),('clips/artworks',40),('data/maps',60),('data/lang',400),('demonis',100)]:
    ps=glob.glob(os.path.join(root,sub,'**','*.swf'),recursive=True)
    total=len(ps); ps=random.sample(ps,min(k,total))
    census(ps,f"{sub} (muestra {len(ps)}/{total})")
for f in ['loader.swf']:
    census([os.path.join(root,f)],f)
