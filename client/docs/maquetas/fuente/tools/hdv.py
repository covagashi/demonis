# Datos de comercio -> shop/shopdata.js: mercadillo (categorías del lang I.t, modelos con efectos naturales, condiciones,
# panoplia, precio medio avgPrice del dump), tienda de Sotsiah Peh (npc_template.sells + item_template.prix) y banco.
# Las ofertas x1/x10/x100 son de ejemplo, alrededor del precio medio. Imprime los ids que necesitan icono.
import json, re, random, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
SQL = str(pathlib.Path(__file__).resolve().parents[5] / "Demonis/00-kit/db-1.43.7/demonis_game.sql")
LANG = (R / 'hud/lang-items/scripts/frame_1/DoAction.as').read_text(encoding='utf8', errors='replace')
NAME = {int(i): n for i, n in re.findall(r'^I\.u\[(\d+)\] = \{n:"((?:[^"\\]|\\.)*)"', LANG, re.M)}
TYPES = {int(a): b for a, b in re.findall(r'^I\.t\[(\d+)\] = \{n:"([^"]*)"', LANG, re.M)}
SETN = {int(a): b for a, b in re.findall(r'^I\.is\[(\d+)\] = \{n:"((?:[^"\\]|\\.)*)"', LANG, re.M)}
EF = (R / 'win/lang-effects/scripts/frame_1/DoAction.as').read_text(encoding='utf8', errors='replace')
EFF = {int(a): b for a, b in re.findall(r'^E\[(\d+)\] = \{d:"((?:[^"\\]|\\.)*)"', EF, re.M)}
row = re.compile(r"^\((\d+),(-?\d+),'((?:[^'\\]|\\.)*)',(\d+),'((?:[^'\\]|\\.)*)',(\d+),(-?\d+),(\d+),'((?:[^'\\]|\\.)*)','(?:[^'\\]|\\.)*',\d+,(\d+),")
IT = {}
with open(SQL, 'rb') as f:
    on = False
    for b in f:
        s = b.decode('utf8', 'replace')
        if s.startswith('INSERT INTO `item_template`'): on = True; continue
        if on:
            m = row.match(s)
            if m:
                i, t, _, l, st, pod, pan, prix, cond, avg = m.groups()
                IT[int(i)] = dict(t=int(t), l=int(l), st=st, pod=int(pod), pan=int(pan), prix=int(prix), cond=cond, avg=int(avg))
            elif not s.startswith('('): break
WEAPON = {91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101}
def fxt(c, a, b):
    d = EFF.get(c, f'Efecto {c}'); rng = b > a
    d = re.sub(r'\{~1~2([^}]*)\}', r'\1' if rng else '', d).replace('#1', str(a)).replace('#2', str(b) if rng else '').replace('#3', str(a))
    return re.sub(r'\{[^}]*\}', '', d).strip()
def effects(st):
    out = []
    for e in st.split(','):
        p = e.split('#')
        if len(p) < 3 or not p[0]: continue
        try: c, a, b = int(p[0], 16), int(p[1] or '0', 16), int(p[2] or '0', 16)
        except ValueError: continue
        if c not in EFF or c == 800: continue
        out.append(dict(c=c, t=fxt(c, a, max(a, b)), w=c in WEAPON, mx=b if b > 0 else a))
    return out
CONDN = {'PL': 'Nivel', 'CS': 'Fuerza', 'CV': 'Vitalidad', 'CW': 'Sabiduría', 'CC': 'Suerte', 'CA': 'Agilidad', 'CI': 'Inteligencia', 'PG': 'Clase', 'Ps': 'Alineación'}
def conds(c):
    out = []
    for p in re.split(r'[&|]', c or ''):
        m = re.match(r'(\w\w)([<>=!~])(-?\d+)', p.strip())
        if m and m.group(1) in CONDN: out.append(f"{CONDN[m.group(1)]} {'más de' if m.group(2) == '>' else 'menos de' if m.group(2) == '<' else 'igual a'} {m.group(3)}")
    return out
CATS = [9, 1, 16, 17, 10, 11, 6, 33, 39]
rnd = random.Random(1855)
cats, need = {}, set()
for t in CATS:
    def ok(i):
        v = IT[i]; fx = effects(v['st'])
        if any(281 <= f['c'] <= 295 or f['c'] >= 600 for f in fx): return False
        return t in (33, 39) or len(fx) >= 2
    pool = sorted([i for i, v in IT.items() if v['t'] == t and i in NAME and NAME[i].strip() and v['l'] <= 200 and ok(i)], key=lambda i: IT[i]['l'])
    if not pool: continue
    step = max(1, len(pool) // 16); pick = pool[::step][:16]
    models = []
    for i in pick:
        v = IT[i]; base = v['avg'] or max(10, int(v['l'] ** 1.9 * (3 if t not in (33, 39) else .4)))
        offers = []
        for k in range(rnd.randint(1, 5)):
            p = int(base * rnd.uniform(.82, 1.35)); lot = rnd.choice([1, 1, 1, 10, 100] if t in (33, 39) else [1])
            offers.append(dict(lot=lot, p=p * lot if lot > 1 else p))
        offers.sort(key=lambda o: o['p'] / o['lot'])
        m = dict(id=i, n=NAME[i].replace('\\"', '"'), l=v['l'], pod=v['pod'], fx=effects(v['st']), cond=conds(v['cond']), avg=base, offers=offers)
        if v['pan'] > 0 and v['pan'] in SETN: m['set'] = dict(n=SETN[v['pan']], items=[dict(id=k, n=NAME.get(k, '?')) for k, w in IT.items() if w['pan'] == v['pan'] and k in NAME][:8])
        models.append(m); need.add(i)
        for s in m.get('set', {}).get('items', []): need.add(s['id'])
    cats[t] = dict(n=TYPES[t], models=models)
# Tienda: Sotsiah Peh (npc 280)
sells = [1463, 1459, 1460, 1468, 1473, 1539, 1560, 1561, 1562, 1520]
shop = [dict(id=i, n=NAME.get(i, '?'), l=IT[i]['l'], p=IT[i]['prix'] or 10, t=TYPES.get(IT[i]['t'], '')) for i in sells if i in IT]
need |= set(sells)
# Banco: objetos de ejemplo (recursos y equipo ya exportados)
bank = [[468, 214], [289, 340], [312, 120], [441, 64], [1336, 88], [2018, 3], [283, 37], [2446, 1], [2447, 1], [757, 5], [886, 7], [528, 58], [548, 12]]
out = dict(cats=cats, shop=dict(npc='Sotsiah Peh', gfx=9067, items=shop), bank=bank)
(R / 'shop').mkdir(exist_ok=True)
(R / 'shop/shopdata.js').write_text('const SHOP = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
print({c['n']: len(c['models']) for c in cats.values()}, 'tienda', [(s['n'], s['p']) for s in shop])
miss = sorted(i for i in need if not (R / f'win/it{i}.webp').exists()); (R / 'shop/icons-todo.txt').write_text(' '.join(map(str, miss))); print('iconos que faltan', len(miss))
