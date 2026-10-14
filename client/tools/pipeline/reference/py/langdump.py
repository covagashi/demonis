"""Vuelca a JSON, una familia por fichero, el idioma indicado según versions_<idioma>.txt.

uso: uv run python -I langdump.py <data/lang> <idioma> <carpeta-salida>
Envoltura de langall.py: mismos globales (sin marcadores externos ni FILE_BEGIN/FILE_END),
escritos con json.dumps(ensure_ascii=False, sort_keys=True, separators=(",", ":")).
Referencia de paridad del test `lang es json equals python reference` (sprint 06).
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import datapatch  # noqa: F401  (cadenas literales en UTF-8)
from avm1eval import evaluate

root, lang, outdir = sys.argv[1], sys.argv[2], sys.argv[3]
txt = open(os.path.join(root, 'versions_%s.txt' % lang), encoding='utf-8').read().strip()
assert txt.startswith('&f='), txt[:20]
entries = [e.split(',') for e in txt[3:].split('|') if e]
os.makedirs(outdir, exist_ok=True)
for fam, lg, ver in entries:
    p = os.path.join(root, 'swf', '%s_%s_%s.swf' % (fam, lg, ver))
    g, stats = evaluate(p)
    g = {k: v for k, v in g.items()
         if not (isinstance(v, dict) and '__ext__' in v) and k not in ('FILE_BEGIN', 'FILE_END')}
    js = json.dumps(g, ensure_ascii=False, sort_keys=True, separators=(',', ':'))
    with open(os.path.join(outdir, '%s.json' % fam), 'w', encoding='utf-8', newline='') as fh:
        fh.write(js)
print('langdump', lang, len(entries), 'familias')
