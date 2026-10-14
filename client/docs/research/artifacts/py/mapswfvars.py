import sys, collections
sys.path.insert(0, r"C:/Users/usuario/AppData/Local/Temp/claude/sesion/475ab62a-159f-4a55-9a47-9a6e34d74a25/scratchpad/tools")
import swfstrings as S
for p in sys.argv[1:]:
    d,pos=S.load(p)
    out=collections.Counter(); ex={}
    S.walk(d,pos,len(d),out,ex)
    print(p)
    for k in out:
        print('  ', repr(k[:120]), len(k))
