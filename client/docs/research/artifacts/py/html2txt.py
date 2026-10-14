import sys,os,re,html
from html.parser import HTMLParser
class P(HTMLParser):
    def __init__(s): super().__init__(); s.out=[]; s.skip=0
    def handle_starttag(s,t,a):
        if t in('script','style'): s.skip+=1
        if t in('p','div','li','tr','h1','h2','h3','h4','br','section','td','th','summary'): s.out.append('\n')
        if t in('h1','h2','h3','h4'): s.out.append('#'*int(t[1])+' ')
        if t=='li': s.out.append('- ')
        if t in('td','th'): s.out.append(' | ')
    def handle_endtag(s,t):
        if t in('script','style'): s.skip-=1
    def handle_data(s,d):
        if not s.skip: s.out.append(d)
src,dst=sys.argv[1],sys.argv[2]
for f in os.listdir(src):
    if f.endswith('.html'):
        p=P(); p.feed(open(os.path.join(src,f),encoding='utf-8',errors='replace').read())
        t=re.sub(r'[ \t]+',' ',''.join(p.out)); t=re.sub(r'\n\s*\n+','\n',t)
        open(os.path.join(dst,f[:-5]+'.txt'),'w',encoding='utf-8').write(t)
