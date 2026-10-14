import sys,os
def split(src):
    out=[];q=None;esc=False;depth=0;buf=[]
    for ch in src:
        buf.append(ch)
        if q:
            if esc: esc=False
            elif ch==chr(92): esc=True
            elif ch==q: q=None
            continue
        if ch in '"\'`': q=ch; continue
        if ch=='(' : depth+=1
        elif ch==')': depth=max(0,depth-1)
        if depth==0 and ch in ';{}':
            out.append(''.join(buf)); buf=[]
    out.append(''.join(buf))
    return '\n'.join(l.strip() for l in out if l.strip())
src=sys.argv[1]; dst=sys.argv[2]
for f in os.listdir(src):
    p=os.path.join(src,f)
    if os.path.isfile(p) and f.endswith(('.js','.cjs','.as')):
        t=open(p,encoding='utf-8',errors='replace').read()
        open(os.path.join(dst,f+'.txt'),'w',encoding='utf-8').write(split(t))
