"""S03: aplica el informe de detekt VarCouldBeVal: `var` -> `val` en la posición indicada.
No cambia el comportamiento (el compilador rechaza cualquier reasignación) y permite que el
compilador trate como no nulos valores capturados en lambdas tras su primer `!!`.
Uso: python3 tools/audit/s03/varval.py INFORME..."""
import re
import sys
from collections import defaultdict

items = defaultdict(list)
for rep in sys.argv[1:]:
    for line in open(rep, encoding='utf-8'):
        m = re.match(r'VarCouldBeVal - \[[^\]]*\] at (.+?):(\d+):(\d+) - ', line)
        if m:
            items[m.group(1)].append((int(m.group(2)), int(m.group(3))))
done = skipped = 0
for f, its in items.items():
    lines = open(f, encoding='utf-8').read().split('\n')
    for ln, col in sorted(set(its), reverse=True):
        s = lines[ln - 1]
        m = re.compile(r'\bvar\b').search(s, col - 1)
        if m and re.fullmatch(r'[\s\w@()]*', s[col - 1:m.start()]):
            lines[ln - 1] = s[:m.start()] + 'val' + s[m.end():]
            done += 1
        else:
            skipped += 1
    open(f, 'w', encoding='utf-8').write('\n'.join(lines))
print('var->val', done, 'saltados', skipped)
