HASH="abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_"
def xy(c,w):
    r=c//(2*w-1); col=c-r*(2*w-1); y=r-col%w; x=(c-(w-1)*y)//w; return x,y
def caseNum(x,y,w): return x*w+y*(w-1)
def screen(c,w,level=7):
    # replica MapHandler.build loop
    lc=-1; line=0; off=0; maxc=w-1
    for i in range(c+1):
        if lc==maxc:
            lc=0; line+=1
            if off==0: off=26.5; maxc-=1
            else: off=0; maxc+=1
        else: lc+=1
    return lc*53+off, line*13.5-20*(level-7)
def code(c): return HASH[c//64]+HASH[c%64]
w,h=15,17
print('ncells',(2*w-1)*h-(w-1), w*h+(w-1)*(h-1))
for c in [0,1,14,15,16,28,29,30,100,232,250,478]:
    print(c,'xy',xy(c,w),'back',caseNum(*xy(c,w),w),'scr',screen(c,w),'code',code(c))
d={'a':1,'b':w,'c':2*w-1,'d':w-1,'e':-1,'f':-w,'g':-(2*w-1),'h':-(w-1)}
for k,v in d.items():
    a=xy(250,w); b=xy(250+v,w); print(k,v,'dxdy',(b[0]-a[0],b[1]-a[1]),'scr',tuple(round(s2-s1,1) for s1,s2 in zip(screen(250,w),screen(250+v,w))))
