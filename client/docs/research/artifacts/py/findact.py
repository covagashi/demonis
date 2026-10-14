import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, disasm, all_actions
sw=parse(sys.argv[1]); key=sys.argv[2].encode('latin1'); out=open(sys.argv[3],'w',encoding='utf-8')
n=0
for where,body in all_actions(sw):
    if key in body:
        n+=1; out.write('=== %s %d bytes\n'%(where,len(body)))
        for l in disasm(body): out.write(str(l)+'\n')
print(n,'blocks')
