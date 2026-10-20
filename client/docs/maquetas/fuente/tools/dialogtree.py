# Árbol de diálogo de un PNJ (pregunta inicial y las que encadenan sus respuestas) -> win/dialog-<npc>.json.
import json, runpy, sys
npc, depth = int(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 3
sys.argv[1:] = []
G = runpy.run_path(__file__.replace('dialogtree.py', 'npcs.py'), run_name='npcs')
o = next(n for n in G['out'] if n['npc'] == npc)
Q, A, dq, da = G['Q'], G['A'], G['dq'], G['da']
tree, todo = {}, [(q['id'], 0) for q in o['questions']]
while todo:
    q, d = todo.pop(0)
    if q in tree or d > depth: continue
    resp = [int(x) for x in G['re'].split(r'[;,]', Q.get(q, {}).get('resp', '')) if x.strip().isdigit()]
    tree[q] = dict(text=dq.get(q, ''), answers=[dict(id=a, text=da.get(a, ''), actions=A.get(a, [])) for a in resp])
    for a in tree[q]['answers']:
        for t, arg in a['actions']:
            if t == 1 and arg.isdigit(): todo.append((int(arg), d + 1))
o['tree'] = tree
json.dump(o, open(f'win/dialog-{npc}.json', 'w'), ensure_ascii=False, indent=1)
for q, v in tree.items():
    print(q, v['text'][:160].replace('\\n', ' / '))
    for a in v['answers']: print('   ->', a['id'], a['text'][:60], a['actions'])
