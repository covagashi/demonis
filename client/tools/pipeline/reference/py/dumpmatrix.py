"""Vuelca las colocaciones con matriz del sprite 214 de clips/sprites/10.swf (frames 0 y 6).

uso: uv run python -I dumpmatrix.py <RC> <salida.json>
Salida: lista de {frame, depth, char, matrix:[sx,r0,r1,sy,tx,ty]} con tx/ty en twips,
tal como los devuelve swflib.matrix(). El test convierte a la convención Pixi.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from swflib import parse

rc = sys.argv[1]
out = sys.argv[2]
sw = parse(os.path.join(rc, 'clips', 'sprites', '10.swf'))
s = sw['chars'][214][1]
rows = []
for f in (0, 6):
    for dep, o in sorted(s.frames[f].items()):
        rows.append({
            'frame': f,
            'depth': dep,
            'char': o.get('char'),
            'matrix': list(o['matrix']) if 'matrix' in o else None,
        })
json.dump(rows, open(out, 'w'), indent=1)
print('wrote', len(rows), 'placements')
