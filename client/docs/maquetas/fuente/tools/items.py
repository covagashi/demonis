# Indexa item_template del dump y el lang de objetos (es): id -> tipo, nivel, stats, panoplia, nombre es, gfx.
import re, json, sys, pathlib
SQL = str(pathlib.Path(__file__).resolve().parents[5] / "Demonis/00-kit/db-1.43.7/demonis_game.sql")
LANG = "hud/lang-items/scripts/frame_1/DoAction.as"
row = re.compile(r"^\((\d+),(-?\d+),'((?:[^'\\]|\\.)*)',(\d+),'((?:[^'\\]|\\.)*)',(\d+),(-?\d+),")
items = {}
on = False
with open(SQL, 'rb') as f:
    for b in f:
        s = b.decode('utf8', 'replace')
        if s.startswith('INSERT INTO `item_template`'): on = True; continue
        if on:
            m = row.match(s)
            if m:
                i, t, n, l, st, pod, pan = m.groups()
                items[int(i)] = dict(t=int(t), fr=n, l=int(l), st=st, pod=int(pod), pan=int(pan))
            elif not s.startswith('('): on = False
lang = open(LANG, encoding='utf8', errors='replace').read()
for m in re.finditer(r'I\.u\[(\d+)\] = \{n:"((?:[^"\\]|\\.)*)",t:(\d+),.*?g:(\d+)', lang):
    i = int(m.group(1))
    if i in items: items[i].update(n=m.group(2).strip(), g=int(m.group(4)))
sets = {}
for m in re.finditer(r'I\.is\[(\d+)\] = \{n:"((?:[^"\\]|\\.)*)"', lang): sets[int(m.group(1))] = m.group(2)
json.dump(dict(items=items, sets=sets), open('win/items.json', 'w'), ensure_ascii=False)
print(len(items), sum('n' in v for v in items.values()), len(sets))
