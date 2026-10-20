# Datos de los PNJ de la maqueta de diálogos -> npc/npcdata.js (de win/dialog-<npc>.json, que saca dialogtree.py).
# Nombres de las acciones del menú contextual: lang npc (N.a). Textos: lang dialog es, con \n y \" ya resueltos.
import json, re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
N = (R / 'win/lang-npc/scripts/frame_1/DoAction.as').read_text(encoding='utf8', errors='replace')
ACT = {int(a): b for a, b in re.findall(r'^N\.a\[(\d+)\] = "([^"]*)"', N, re.M)}
# Dónde se pintan en el render del mapa 7411 (pies, en píxeles del lienzo) y hacia dónde miran.
PLACE = {51: dict(x=468, y=318, dir=7), 163: dict(x=1150, y=318, dir=1)}   # dir: índice de DIRS de pjDraw (7 = R, 1 = R en espejo)
txt = lambda s: s.replace('\\n', '\n').replace('\\"', '"').replace("\\'", "'").strip()
out = {}
for npc, p in PLACE.items():
    o = json.loads((R / f'win/dialog-{npc}.json').read_text())
    out[npc] = dict(name=o['name'], gfx=o['gfx'], map=o['map'], cell=o['cell'], art=f"npc/a{o['gfx']}.webp",
                    menu=[ACT[int(a)] for a in o['actions'].split(',') if a], first=o['questions'][0]['id'], **p,
                    tree={q: dict(text=txt(v['text']), answers=[dict(id=a['id'], text=txt(a['text']), act=a['actions']) for a in v['answers']])
                          for q, v in o['tree'].items()})
(R / 'npc/npcdata.js').write_text('const NPCS = ' + json.dumps(out, ensure_ascii=False, indent=1) + ';\n')
for k, v in out.items(): print(k, v['name'], v['menu'], len(v['tree']), 'preguntas')
