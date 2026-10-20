# Hechizos del Yopuka desde el lang (es): nombre, descripción, colores del icono y por nivel PA, alcance, efectos.
import re, json
S = open('hud/lang-spells/scripts/frame_1/' + 'DoAction.as', encoding='utf8').read()
import glob
S = ''.join(open(f, encoding='utf8', errors='replace').read() for f in glob.glob('hud/lang-spells/scripts/frame_1/*.as'))
E = open('win/lang-effects/scripts/frame_1/DoAction.as', encoding='utf8', errors='replace').read()
eff = {int(m.group(1)): m.group(2) for m in re.finditer(r'^E\[(\d+)\] = \{d:"((?:[^"\\]|\\.)*)"', E, re.M)}
ORDER = [141,142,143,144,145,146,147,148,154,150,151,155,152,153,149,156,157,158,160,159,1908]
LEARN = [1,1,1,3,6,9,13,17,21,26,31,36,42,48,54,60,70,80,90,100,200]
def js2py(s):
    s = re.sub(r'([{,])(\w+):', r'\1"\2":', s)
    return json.loads(s.replace('null', 'null'))
def text(e):
    i, a, b, c = e[0], e[1], e[2], e[3]
    d = eff.get(i, f'Efecto {i}')
    def rep(m):
        body = m.group(1)
        return body.replace('~1', '').replace('~2', '') if (a is not None and b not in (None, 0, -1)) else ''
    d = re.sub(r'\{~1~2([^}]*)\}', rep, d)
    d = d.replace('#1', str(a if a is not None else '')).replace('#2', str(b if b not in (None, -1) else '')).replace('#3', str(c if c is not None else ''))
    d = re.sub(r'\{~[^}]*\}', '', d)
    if len(e) > 4 and e[4] and e[4] > 0: d += f" ({e[4]} turno{'s' if e[4] > 1 else ''})"
    return d.strip()
out = []
for sid, lv in zip(ORDER, LEARN):
    m = re.search(rf'^S\[{sid}\] = (.*);$', S, re.M)
    o = js2py(m.group(1))
    levels = []
    for k in range(1, 7):
        L = o.get(f'l{k}')
        if not L: break
        levels.append(dict(pa=L[2], r=[L[3], L[4]], cc=L[5], ec=L[6], line=L[7], los=L[8], boost=L[10], turn=L[12], target=L[13], delay=L[14],
                           need=L[18], zone=L[15], raw=[[e[0], e[1], e[2], e[4]] for e in (L[0] or [])], craw=[[e[0], e[1], e[2], e[4]] for e in (L[1] or [])], ends=L[19], fx=[text(e) for e in (L[0] or [])], cfx=[text(e) for e in (L[1] or [])]))
    out.append(dict(id=sid, n=o['n'], d=o['d'], learn=lv, c=o['i']['bc'][:2], levels=levels))
json.dump(out, open('win/spells.json', 'w'), ensure_ascii=False, indent=0)
for s in out: print(s['id'], s['learn'], s['n'], len(s['levels']), s['levels'][4]['pa'] if len(s['levels'])>4 else '', s['levels'][4]['fx'] if len(s['levels'])>4 else s['levels'][0]['fx'])
