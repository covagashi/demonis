"""Escapa '|' dentro de spans de codigo en filas de tablas Markdown (GFM)."""
import re, sys

BS = chr(92)
p = sys.argv[1]
src = open(p, encoding='utf-8').read().split('\n')
out = []
count = 0


def fix(m):
    global count
    s = m.group(0)
    res = []
    prev = ''
    for ch in s:
        if ch == '|' and prev != BS:
            res.append(BS + '|')
            count += 1
        else:
            res.append(ch)
        prev = ch
    return ''.join(res)


for line in src:
    if line.startswith('|'):
        line = re.sub('`[^`]*`', fix, line)
    out.append(line)
open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(out))
print('pipes escaped', count)
