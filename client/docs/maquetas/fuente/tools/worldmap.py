# Mapa del mundo: casillas exteriores del continente amakneano (lang maps es: MA.m x/y/sa, MA.sa, MA.a) -> menu/worldmap.js
import re, json, collections, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
M = (R / 'hud/lang-maps/scripts/frame_1/DoAction.as').read_text(encoding='utf8', errors='replace')
SA = {int(a): dict(a=int(re.search(r'a:(\d+)', b).group(1)), n=re.search(r'n:"([^"]*)"', b).group(1)) for a, b in re.findall(r'^MA\.sa\[(\d+)\] = \{(.*)\};', M, re.M)}
AR = {int(a): dict(s=int(s), n=n) for a, s, n in re.findall(r'^MA\.a\[(\d+)\] = \{sua:(\d+),n:"([^"]*)"', M, re.M)}
SKIP = re.compile(r'Mazmorra|Laberinto|laberinto|Cueva|Prisi|Biblioteca|Santuario|Feria|Campo del Descanso')
cells = collections.defaultdict(collections.Counter)
for b in re.findall(r'^MA\.m\[\d+\] = \{(.*)\};', M, re.M):
    m = re.search(r'sa:(\d+),y:(-?\d+),x:(-?\d+)', b)
    if not m: continue
    s, y, x = map(int, m.groups())
    if s not in SA or AR.get(SA[s]['a'], {}).get('s') != 0 or SKIP.search(AR[SA[s]['a']]['n']): continue
    if -40 <= x <= 40 and -70 <= y <= 50: cells[(x, y)][s] += 1
grid = {f'{x},{y}': c.most_common(1)[0][0] for (x, y), c in cells.items()}
used = set(grid.values()); areas = {SA[s]['a'] for s in used}
out = dict(cells=grid, sa={s: [SA[s]['n'], SA[s]['a']] for s in used}, a={a: AR[a]['n'] for a in areas})
(R / 'menu/worldmap.js').write_text('const WORLD = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(grid), 'casillas', len(used), 'subzonas', len(areas), 'zonas:', sorted(out['a'].values()))
from PIL import Image
xs = [int(k.split(',')[0]) for k in grid]; ys = [int(k.split(',')[1]) for k in grid]
S = 6; im = Image.new('RGB', ((max(xs) - min(xs) + 1) * S, (max(ys) - min(ys) + 1) * S), (40, 38, 32))
import hashlib
for k, s in grid.items():
    x, y = map(int, k.split(',')); h = hashlib.md5(str(SA[s]['a']).encode()).digest()
    for i in range(S - 1):
        for j in range(S - 1): im.putpixel(((x - min(xs)) * S + i, (y - min(ys)) * S + j), (h[0], h[1], h[2]))
im.save('/tmp/claude-ally/prev/worldmap.png')
