# Datos de las ventanas (ficha, inventario, hechizos) para la maqueta: win/windata.js
import json, re
D = json.load(open('win/items.json')); IT = D['items']
LANG = open('hud/lang-items/scripts/frame_1/DoAction.as', encoding='utf8', errors='replace').read()
TYPES = {int(m[0]): (m[1], int(m[2])) for m in re.findall(r'^I\.t\[(\d+)\] = \{n:"([^"]*)",t:(\d+)', LANG, re.M)}
DESC = {int(m[0]): m[1] for m in re.findall(r'^I\.u\[(\d+)\] = \{n:"(?:[^"\\]|\\.)*",t:\d+,d:"((?:[^"\\]|\\.)*)"', LANG, re.M)}
EF = open('win/lang-effects/scripts/frame_1/DoAction.as', encoding='utf8', errors='replace').read()
EFF = {int(m[0]): m[1] for m in re.findall(r'^E\[(\d+)\] = \{d:"((?:[^"\\]|\\.)*)"', EF, re.M)}
SETS = {6: ('Set Gelax', '126:20;126:30;126:40,176:10;126:40,176:20;126:50,176:20'),
        36: ('Set Tierradala', '125:10;125:20,112:2;125:40,118:10,112:4;125:60,118:20,112:6;125:100,118:40,112:8,254:5;125:150,118:60,112:10,254:10;125:250,118:80,111:1,112:12,254:20')}
WEAPON = {96, 97, 98, 99, 100, 91, 92, 93, 94, 95, 101}
def item(i):
    v = IT[str(i)]; fx = []; wd = []
    for e in v['st'].split(','):
        p = e.split('#')
        if len(p) < 3 or not p[0]: continue
        c = int(p[0], 16); a = int(p[1] or '0', 16); b = int(p[2] or '0', 16)
        if c == 800 or c not in EFF: continue
        if c in WEAPON: wd.append([c, a, b]); continue
        val = a if b <= a else (a + b + 1) // 2      # objeto ya generado: valor medio del rango
        fx.append([c, val])
    t = v['t']; tn, st = TYPES.get(t, ('?', 0))
    o = dict(n=v['n'], l=v['l'], t=tn, st=st, pod=v['pod'], fx=fx)
    if wd: o['wd'] = wd
    if v['pan'] in SETS: o['set'] = v['pan']
    if i in DESC: o['d'] = DESC[i].replace('\\"', '"')
    return o
EQUIP = {'amu': 7251, 'ring1': 7247, 'ring2': 2469, 'belt': 7239, 'boots': 7243, 'hat': 7227, 'cape': 7231, 'weapon': 7255, 'shield': 9028, 'pet': 7712, 'd1': 7113}
BAG = [[2447,1],[2470,1],[2472,1],[2471,1],[2446,1],[283,37],[282,12],[468,214],[528,58],[548,12],[8922,1],[289,340],[2018,3],[312,120],[441,64],[1336,88],[757,5],[886,7],[2247,2],[1568,1],[930,1]]
ids = set(EQUIP.values()) | {b[0] for b in BAG}
used = set()
items = {}
for i in ids:
    items[i] = item(i); used |= {c for c, _ in items[i]['fx']} | {w[0] for w in items[i].get('wd', [])}
sets = {}
for k, (n, b) in SETS.items():
    tiers = []
    for tier in b.split(';'):
        tiers.append([[int(x.split(':')[0]), int(x.split(':')[1])] for x in tier.split(',') if x])
    sets[k] = dict(n=n, items=[int(i) for i, v in IT.items() if v['pan'] == k], b=tiers)
    used |= {c for t in tiers for c, _ in t}
eff = {c: EFF[c] for c in sorted(used) if c in EFF}
spells = json.load(open('win/spells.json'))
LV = {141:5,142:5,143:4,144:3,145:3,146:6,147:5,148:2,154:1,150:3,151:1,155:2,152:5,153:4,149:1,156:2,157:1,158:1}
out = dict(lv=LV, items=items, sets=sets, eff=eff, equip=EQUIP, bag=BAG, spells=spells)
open('win/windata.js', 'w').write('const WIN = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(items), len(eff), sorted(set(used) - set(eff)))
for i in EQUIP.values(): print(i, items[i]['n'], items[i]['fx'], items[i].get('wd'))
