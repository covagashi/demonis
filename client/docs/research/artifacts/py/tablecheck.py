import re, sys
BS = chr(92)
lines = open(sys.argv[1], encoding='utf-8').read().split('\n')

def cells(line):
    # count unescaped pipes outside code spans
    n = 0; incode = False; prev = ''
    for ch in line:
        if ch == '`':
            incode = not incode
        elif ch == '|' and prev != BS and not incode:
            n += 1
        prev = ch
    return n

header = None
for i, l in enumerate(lines, 1):
    if l.startswith('|'):
        c = cells(l)
        if header is None:
            header = c
        elif c != header:
            print(i, 'cols', c, 'expected', header, l[:120])
    else:
        header = None
print('done')
