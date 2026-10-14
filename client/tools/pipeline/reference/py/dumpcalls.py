"""Vuelca por fichero {clave: n} de llamadas literales (swflib.calls) de los .swf de una carpeta.

uso: uv run python -I dumpcalls.py <carpeta> <salida.json>
Las claves usan el mismo formato que spritecalls.py: GAC.applyColor, GoToLabel, ...
"""
import sys, os, glob, json, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse, all_actions, calls


def fmt(x):
    if isinstance(x, tuple):
        if x[0] == 'var':
            return str(x[1])
        if x[0] == 'mem':
            return fmt(x[1]) + '.' + str(x[2])
        if x[0] == 'ret':
            return '<ret ' + fmt(x[1]) + '>'
        return '(' + ' '.join(fmt(y) for y in x) + ')'
    return repr(x)


root = sys.argv[1]
out = sys.argv[2]
res = {}
for f in sorted(glob.glob(os.path.join(root, '*.swf'))):
    b = os.path.basename(f)
    m = collections.Counter()
    try:
        sw = parse(f)
    except Exception as e:
        res[b] = {'__error__': str(e)[:60]}
        continue
    for where, body in all_actions(sw):
        try:
            cs = calls(body)
        except Exception:
            continue
        for op, n, args in cs:
            if op in ('CallMethod', 'NewMethod'):
                o, mm = n
                key = fmt(o) + '.' + str(mm)
            elif op == 'CallFunction':
                key = fmt(n) + '()'
            elif op in ('GoToLabel', 'GotoFrame', 'GotoFrame2'):
                key = op
            else:
                continue
            m[key] += 1
    res[b] = dict(sorted(m.items()))
json.dump(res, open(out, 'w'), sort_keys=True)
print('files', len(res))
