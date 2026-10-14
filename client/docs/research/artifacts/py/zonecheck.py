# Replica en Python de getCellListFromAreaString (C, X, L) y getDistanceBetween para ejemplos del informe
w=15
def xy(c):
    r=c//(2*w-1); col=c-r*(2*w-1); y=r-col%w; x=(c-(w-1)*y)//w; return x,y
def dist(a,b):
    ax,ay=xy(a); bx,by=xy(b); return abs(ax-bx)+abs(ay-by)
D={'b':w,'d':w-1,'f':-w,'h':-(w-1)}
def cross(c,n):
    out=[c]
    for d in 'bdfh':
        cc=c
        for _ in range(n): cc+=D[d]; out.append(cc)
    return out
def circle(c,n):
    return sorted(i for i in range(479) if dist(c,i)<=n)
def esc(am,at): return 300*(am+25)//(am+at+50)-100
print('cross(250,2)',cross(250,2))
print('circle(250,1)',circle(250,1))
print('circle(250,2) n=',len(circle(250,2)))
print('dist 250-232',dist(250,232))
for am,at in [(0,0),(100,0),(0,100),(100,100),(300,50)]: print('esc',am,at,esc(am,at))
