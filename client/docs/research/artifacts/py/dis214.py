import sys; sys.path.insert(0,'tools')
from swflib import parse, disasm
sw=parse(sys.argv[1]); s=sw['chars'][int(sys.argv[2])][1]
for k,v in s.actions.items():
    if k[0]=='frame' and v: print('==',k); print('\n'.join(disasm(v)) if isinstance(disasm(v),list) else disasm(v))
print('labels',s.labels,'nframes',s.nframes,'frames with displaylist', [len(f) for f in s.frames])
