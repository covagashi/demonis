# Misiones con datos completos: dump quest_data (etapas -> Q.o, objetivo -> Q.s) + lang quests es (todos los DoAction_N).
import json, re, sys, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
SQL = str(pathlib.Path(__file__).resolve().parents[5] / "Demonis/00-kit/db-1.43.7/demonis_game.sql")
L = (R / 'win/quests-all.as').read_text(encoding='utf8', errors='replace')
QQ = {int(a): b for a, b in re.findall(r'^Q\.q\[(\d+)\] = "((?:[^"\\]|\\.)*)"', L, re.M)}
QT = {int(a): b for a, b in re.findall(r'^Q\.t\[(\d+)\] = "((?:[^"\\]|\\.)*)"', L, re.M)}
QS, QO = {}, {}
for a, b in re.findall(r'^Q\.s\[(\d+)\] = \{(.*)\};$', L, re.M):
    n = re.search(r'n:"((?:[^"\\]|\\.)*)"', b); d = re.search(r'd:"((?:[^"\\]|\\.)*)"', b); r = re.search(r'r:\[(\d+|null),(\d+|null)', b)
    QS[int(a)] = dict(n=n.group(1), d=d.group(1), xp=int(r.group(1)) if r and r.group(1) != 'null' else 0, k=int(r.group(2)) if r and r.group(2) != 'null' else 0)
for a, b in re.findall(r'^Q\.o\[(\d+)\] = \{(.*)\};$', L, re.M):
    t = int(re.search(r't:(\d+)', b).group(1)); p = re.findall(r'"((?:[^"\\]|\\.)*)"', re.search(r'p:\[(.*?)\]', b).group(1) if re.search(r'p:\[(.*?)\]', b) else '')
    xy = re.search(r'x:(-?\d+),y:(-?\d+)', b)
    txt = QT.get(t, '#1')
    for i, v in enumerate(p): txt = txt.replace(f'#{i + 1}', v)
    QO[int(a)] = dict(t=txt.strip(), xy=[int(xy.group(1)), int(xy.group(2))] if xy else None)

# Huecos de los objetivos: quest_etapes (id, type, objectif, item 'id,cant', npc, monster 'id,cant') + nombres de lang
NPCN = {int(a): b for a, b in re.findall(r'^N\.d\[(\d+)\] = \{(?:a:\[[\d,]*\],)?n:"((?:[^"\\]|\\.)*)"', (R / 'win/lang-npc/scripts/frame_1/DoAction.as').read_text(encoding='utf8', errors='replace'), re.M)}
MON = {}
for f in (R / 'win/lang-monsters/scripts/frame_1').glob('*.as'):
    MON.update({int(a): b for a, b in re.findall(r'^M\[(\d+)\] = \{n:"((?:[^"\\]|\\.)*)"', f.read_text(encoding='utf8', errors='replace'), re.M)})
ITN = {int(k): v.get('n', '?') for k, v in json.load(open(R / 'win/items.json'))['items'].items()}
ET = {}
with open(SQL, 'rb') as f:
    on = False
    for b in f:
        s = b.decode('utf8', 'replace')
        if s.startswith('INSERT INTO `quest_etapes`'): on = True; continue
        if on:
            m = re.match(r"\((\d+),(\d+),'([^']*)','([^']*)',(-?\d+),'([^']*)'", s)
            if not m:
                if not s.startswith('('): break
                continue
            ET[int(m.group(1))] = dict(t=int(m.group(2)), item=m.group(4), npc=int(m.group(5)), mon=m.group(6))
def fill(e, txt):
    d = ET.get(e)
    if not d: return txt
    it = [x for x in d['item'].split(',') if x]; mo = [x for x in re.split(r'[,;]', d['mon']) if x]
    one = NPCN.get(d['npc']) if d['npc'] > 0 else (MON.get(int(mo[0])) if mo else None)
    if one: txt = txt.replace('#1', one)
    if it: txt = txt.replace('#2', ITN.get(int(it[0]), '?')).replace('#3', it[1] if len(it) > 1 else '1')
    elif mo: txt = txt.replace('#2', mo[1] if len(mo) > 1 else '1')
    return txt
out = []
with open(SQL, 'rb') as f:
    on = False
    for b in f:
        s = b.decode('utf8', 'replace')
        if s.startswith('INSERT INTO `quest_data`'): on = True; continue
        if on:
            m = re.match(r"\('(\d+)','(?:[^'\\]|\\.)*','([\d;]*)','([\d;]*)',(\d+)", s)
            if not m:
                if not s.startswith('('): break
                continue
            q, et, ob, npc = int(m.group(1)), [int(x) for x in m.group(2).split(';') if x], [int(x) for x in m.group(3).split(';') if x], int(m.group(4))
            steps = [dict(id=o, **QS[o]) for o in ob if o in QS and QS[o]['n']]
            objs = [dict(id=e, t=fill(e, QO[e]['t']), xy=QO[e]['xy']) for e in et if e in QO and QO[e]['t']]
            if q in QQ and QQ[q] and steps and objs: out.append(dict(id=q, n=QQ[q], npc=npc, steps=steps, objs=objs))
json.dump(out, open(R / 'win/quests.json', 'w'), ensure_ascii=False, indent=1)
print(len(out), 'misiones completas')
for o in out[:int(sys.argv[1]) if len(sys.argv) > 1 else 40]: print(o['id'], o['n'], '|', [s['n'] for s in o['steps']], '|', len(o['objs']), [x['t'][:40] for x in o['objs'][:3]], o['objs'][0]['xy'])
# Datos para la maqueta: misiones elegidas (sin las repetidas de fugitivos y dopeuls) y rangos de gremio (lang ranks)
un = lambda t: t.replace("\\'", "'").replace('\\"', '"').replace('\\n', '\n')
PICK = [194, 231, 470, 184, 193, 182, 245, 172, 185, 188, 190, 198, 34]
qs = {o['id']: o for o in out}
sel = [dict(id=q, n=un(qs[q]['n']), steps=[dict(n=un(s['n']), d=un(s['d']), xp=s['xp'], k=s['k']) for s in qs[q]['steps']],
            objs=[dict(t=un(x['t']), xy=x['xy']) for x in qs[q]['objs']]) for q in PICK if q in qs]
RK = {}
for f in (R / 'win/lang-ranks/scripts/frame_1').glob('*.as'):
    RK.update({int(a): (b, int(o)) for a, b, o in re.findall(r'^R\[(\d+)\] = \{n:"([^"]*)",o:(\d+)', f.read_text(encoding='utf8', errors='replace'), re.M)})
(R / 'menu/menudata.js').write_text('const QUESTS = ' + json.dumps(sel, ensure_ascii=False) + ';\nconst RANKS = ' + json.dumps({k: v[0] for k, v in sorted(RK.items(), key=lambda kv: kv[1][1])}, ensure_ascii=False) + ';\n')
print('maqueta:', len(sel), 'misiones,', len(RK), 'rangos')
