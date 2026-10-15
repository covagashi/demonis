#!/usr/bin/env python3
"""S03 T1: clasifica cada `!!` del servidor por lo que tiene delante.

- llamada: resultado de una llamada (`World.world.getMap(id)!!`, `getSort(x)!!`...). Las
  búsquedas en plantillas se dejan por paridad de NPE con el Java.
- prop-otro: propiedad de otro objeto (`fighter.cell!!`): estado mutable, no se puede
  copiar a una local sin riesgo de leer un valor viejo.
- prop-clase: propiedad de la propia clase (`this.player!!`): candidata a las guardas de
  `tools/audit/s03/guard3.py`.
- local-param: variable local o parámetro.
- indexado y otro.

Uso: python3 tools/audit/bang-kinds.py [--top N]
"""

import argparse
import glob
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_common as ac  # noqa: E402

SERVER = Path(__file__).resolve().parents[2]


def classify(src):
    code = ac.lex(src, kotlin=True).code
    props = set(re.findall(r'^\s{4}(?:(?:private|protected|public|override|open|internal|@Volatile|@JvmField|lateinit)\s+)*va[rl]\s+(\w+)\s*:', src, re.M))
    kinds = Counter()
    calls = Counter()
    for m in re.finditer(r'!!', code):
        i = m.start()
        pre = code[max(0, i - 200):i]
        if pre.endswith(')'):
            d = 0
            k = i - 1
            while k >= 0:
                if code[k] == ')':
                    d += 1
                elif code[k] == '(':
                    d -= 1
                    if d == 0:
                        break
                k -= 1
            mm = re.search(r'(\w+)\s*$', code[max(0, k - 80):k])
            kinds['llamada'] += 1
            calls[mm.group(1) if mm else '?'] += 1
        elif pre.endswith(']'):
            kinds['indexado'] += 1
        else:
            mm = re.search(r'(\.)?(\w+)$', pre)
            if not mm:
                kinds['otro'] += 1
            elif mm.group(1) and not pre.endswith('this.' + mm.group(2)):
                kinds['prop-otro'] += 1
            elif mm.group(2) in props:
                kinds['prop-clase'] += 1
            else:
                kinds['local-param'] += 1
    return kinds, calls


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--top', type=int, default=15)
    args = ap.parse_args()
    total = Counter()
    calls = Counter()
    per_file = Counter()
    for mod in ('game', 'login'):
        for f in sorted(glob.glob(str(SERVER / mod / 'src' / '**' / '*.kt'), recursive=True)):
            k, c = classify(open(f, encoding='utf-8').read())
            total.update(k)
            calls.update(c)
            per_file[ac.rel(Path(f))] = sum(k.values())
    print('total', sum(total.values()))
    for k, n in total.most_common():
        print(f'  {k:12} {n}')
    print('llamadas más frecuentes:')
    for k, n in calls.most_common(args.top):
        print(f'  {k:24} {n}')
    print('ficheros con más !!:')
    for k, n in per_file.most_common(args.top):
        print(f'  {n:6} {k}')


if __name__ == '__main__':
    main()
