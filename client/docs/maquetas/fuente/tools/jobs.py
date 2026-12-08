# Oficios de la maqueta -> win/jobdata.js: oficios de Aldebrand, habilidades (lang skills + niveles de JobConstant.kt),
# recetas (lang crafts) con nombre, nivel y gfx de cada objeto (win/items.json), y experiencia de oficio (dump: experience.metier).
# Imprime los ids de objeto que necesitan icono (para tools/icons.py).
import json, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
SQL = str(pathlib.Path(__file__).resolve().parents[5] / "Demonis/00-kit/db-1.43.7/demonis_game.sql")
rd = lambda n: (R / f'win/lang-{n}/scripts/frame_1/DoAction.as').read_text(encoding='utf8', errors='replace')
J = {int(i): dict(n=n, s=int(s), g=int(g)) for i, n, s, g in re.findall(r'^J\[(\d+)\] = \{n:"([^"]*)",s:(\d+),g:(\d+)\}', rd('jobs'), re.M)}
SK = {}
for i, body in re.findall(r'^SK\[(\d+)\] = \{(.*)\};$', rd('skills'), re.M):
    d = dict(id=int(i))
    if m := re.search(r'cl:\[([\d,]*)\]', body): d['cl'] = [int(x) for x in m.group(1).split(',') if x]
    for k in ('i', 'io', 'j', 'f'):
        if m := re.search(rf'\b{k}:(\d+)', body): d[k] = int(m.group(1))
    d['d'] = re.search(r'd:"([^"]*)"', body).group(1); SK[int(i)] = d
IO = {int(i): n for i, n in re.findall(r'^IO\.d\[(\d+)\] = \{n:"([^"]*)"', rd('interactiveobjects'), re.M)}
CR = {int(i): [[int(a), int(b)] for a, b in re.findall(r'\[(\d+),(\d+)\]', v)] for i, v in re.findall(r'^CR\[(\d+)\] = (\[.*\]);$', rd('crafts'), re.M)}
IT = json.load(open(R / 'win/items.json'))['items']
xp = []
with open(SQL, 'rb') as f:
    on = False
    for b in f:
        s = b.decode('utf8', 'replace')
        if s.startswith('INSERT INTO `experience`'): on = True; continue
        if on:
            m = re.match(r'\((\d+),(\d+),(\d+),', s)
            if not m: break
            if int(m.group(1)) <= 100: xp.append(int(m.group(3)))
# Recolección del Minero (JobConstant.getPosActionsToJob): skill -> [nivel mínimo, base de cantidad máxima, xp]
HARVEST = {24: {24: [1, 2, 10], 25: [10, 0, 15], 26: [20, -2, 20], 28: [30, -4, 25], 56: [40, -6, 30], 55: [50, -8, 35], 162: [50, -8, 35],
                29: [60, -10, 40], 31: [70, -12, 50], 30: [80, -14, 55], 161: [100, -18, 60]}}
MINE = {24: 64, 11: 58, 44: 12}        # oficios de Aldebrand y su nivel (Panadero, 25, lo enseña Kelog en #dialogos)
need = set()
def item(i):
    v = IT.get(str(i), {}); need.add(i)
    return dict(id=i, n=v.get('n', v.get('fr', f'#{i}')), l=v.get('l', 1), t=v.get('t', 0))
jobs = {}
for jid in [24, 11, 25, 44]:
    j = J[jid]; skills = []
    for s in sorted((s for s in SK.values() if s.get('j') == jid), key=lambda s: s['id']):
        o = dict(id=s['id'], d=s['d'], io=IO.get(s.get('io'), ''))
        if 'i' in s and s['id'] in HARVEST.get(jid, {}):
            lv, base, x = HARVEST[jid][s['id']]; o.update(res=item(s['i']), lvl=lv, base=base, xp=x)
        if 'cl' in s:
            o['recipes'] = [dict(item(c), ing=[dict(item(a), q=q) for a, q in CR[c]]) for c in s['cl'] if c in CR]
        skills.append(o)
    jobs[jid] = dict(id=jid, n=j['n'], g=j['g'], spec=j['s'], lvl=MINE.get(jid, 1), skills=skills)
(R / 'win/jobdata.js').write_text('const JOBS = ' + json.dumps(dict(jobs=jobs, xp=xp), ensure_ascii=False, separators=(',', ':')) + ';\n')
for j in jobs.values(): print(j['n'], j['lvl'], [(s['d'], s['io'], len(s.get('recipes', []))) for s in j['skills']])
print('xp', len(xp), xp[:5], xp[-1]); (R / 'win/job-icons.txt').write_text(' '.join(map(str, sorted(need))))
print('iconos', len(need), 'faltan', sum(not (R / f'win/it{i}.webp').exists() for i in need))
