"""Vuelca a un único JSON {nombre.swf: globales} los mapas de una carpeta.

uso: uv run python -I mapdump.py <data/maps> <salida.json> [N]
Con N, solo los N primeros nombres en orden alfabético (la muestra fija del test
`maps json equals python reference on a fixed sample of 200`, sprint 06).
Cada mapa se evalúa con avm1eval.evaluate; se quitan los marcadores externos.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import datapatch  # noqa: F401  (cadenas literales en UTF-8)
from avm1eval import evaluate

root, out = sys.argv[1], sys.argv[2]
names = sorted(f for f in os.listdir(root) if f.endswith('.swf'))
if len(sys.argv) > 3:
    names = names[:int(sys.argv[3])]
res = {}
for f in names:
    g, stats = evaluate(os.path.join(root, f))
    res[f] = {k: v for k, v in g.items() if not (isinstance(v, dict) and '__ext__' in v)}
with open(out, 'w', encoding='utf-8', newline='') as fh:
    json.dump(res, fh, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
print('mapdump', len(res), 'mapas')
