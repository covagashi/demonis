# PNJ de un mapa: npcs + npc_template + lang npc/dialog (es); imprime nombre, acciones, pregunta inicial y respuestas.
import re, sys, json, pathlib
SQL = str(pathlib.Path(__file__).resolve().parents[5] / "Demonis/00-kit/db-1.43.7/demonis_game.sql")
maps = set(int(x) for x in sys.argv[1:])
def rows(table):
    on = False
    with open(SQL, 'rb') as f:
        for b in f:
            s = b.decode('utf8', 'replace')
            if s.startswith(f'INSERT INTO `{table}`'): on = True; continue
            if on:
                if s.startswith('('): yield s
                else: on = False
npcs = [tuple(int(x) for x in re.match(r'\((\d+),(\d+),(\d+),(\d+),(\d+)\)', r).groups()) for r in rows('npcs') if re.match(r'\(\d+,', r)]
here = [n for n in npcs if not maps or n[0] in maps]
ids = {n[1] for n in here}
tpl = {}
for r in rows('npc_template'):
    m = re.match(r"\((\d+),(-?\d+),(\d+),(\d+),(\d+),(\d+),(-?\d+),(-?\d+),(-?\d+),'([^']*)',(-?\d+),(\d+),'([^']*)','((?:[^'\\]|\\.)*)'", r)
    if m and int(m.group(1)) in ids: tpl[int(m.group(1))] = dict(gfx=int(m.group(3)), sex=int(m.group(6)), c=[int(m.group(7)), int(m.group(8)), int(m.group(9))], acc=m.group(10), art=int(m.group(12)), q=m.group(13), sells=m.group(14)[:200])
Q = {}
for r in rows('npc_questions'):
    m = re.match(r"\((\d+),'([^']*)','([^']*)','((?:[^'\\]|\\.)*)','([^']*)'", r)
    if m: Q[int(m.group(1))] = dict(resp=m.group(2), params=m.group(3), cond=m.group(4), iff=m.group(5))
A = {}
for r in rows('npc_reponses_actions'):
    m = re.match(r"\((\d+),(\d+),'((?:[^'\\]|\\.)*)'", r)
    if m: A.setdefault(int(m.group(1)), []).append((int(m.group(2)), m.group(3)[:80]))
N = open('win/lang-npc/scripts/frame_1/DoAction.as', encoding='utf8', errors='replace').read()
D = open('win/lang-dialog/scripts/frame_1/DoAction.as', encoding='utf8', errors='replace').read()
names = {int(m[0]): (m[1], m[2]) for m in re.findall(r'^N\.d\[(\d+)\] = \{(?:a:\[([\d,]*)\],)?n:"((?:[^"\\]|\\.)*)"', N, re.M)}
dq = {int(m[0]): m[1] for m in re.findall(r'^D\.q\[(\d+)\] = "((?:[^"\\]|\\.)*)"', D, re.M)}
da = {int(m[0]): m[1] for m in re.findall(r'^D\.a\[(\d+)\] = "((?:[^"\\]|\\.)*)"', D, re.M)}
out = []
for mapid, nid, cell, ori, mov in here:
    t = tpl.get(nid, {}); nm = names.get(nid, ('', '?'))
    qs = [int(x) for x in t.get('q', '-1').split(',') if x.strip().lstrip('-').isdigit() and int(x) > 0]
    o = dict(map=mapid, npc=nid, cell=cell, ori=ori, name=nm[1], actions=nm[0], **{k: v for k, v in t.items() if k != 'q'}, questions=[])
    for q in qs:
        qq = Q.get(q, {}); resp = [int(x) for x in re.split(r'[;,]', qq.get('resp', '')) if x.strip().isdigit()]
        o['questions'].append(dict(id=q, text=dq.get(q, ''), params=qq.get('params', ''), cond=qq.get('cond', ''), answers=[dict(id=a, text=da.get(a, ''), actions=A.get(a, [])) for a in resp]))
    out.append(o)
json.dump(out, open('win/npcs.json', 'w'), ensure_ascii=False, indent=1)
for o in out: print(o['map'], o['npc'], o['cell'], o['name'], o['actions'], o.get('gfx'), o.get('art'), [(q['id'], q['text'][:60], [(a['id'], a['text'][:40], a['actions']) for a in q['answers']]) for q in o['questions']])
