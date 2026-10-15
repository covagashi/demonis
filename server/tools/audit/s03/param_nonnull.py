"""S03: parámetros nulables que solo reciben valores no nulos.

Fase `apply`: en cada función con un parámetro `p: T?` (sin valor por defecto) cuyo cuerpo usa
`p!!`, cambia el tipo a `T` y anota el cambio en un JSON. Fase `revert ERRORES`: lee los errores
del compilador; cada llamada que pasa algo nulable (o null) devuelve a `T?` el parámetro de la
función llamada, y cada función que deja de compilar por herencia vuelve entera a su estado.
Se repite hasta que compila. Después detekt quita los `!!` que han quedado redundantes.

Por qué no cambia el comportamiento: tras compilar, todas las llamadas pasan expresiones de tipo
no nulo, así que el parámetro nunca recibe null salvo por un cast sin comprobar; dentro, cada
`p!!` que se quita estaba sobre un valor que ya no puede ser null.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_common as ac  # noqa: E402
from guard import match_brace, match_paren  # noqa: E402

STATE = Path('build/s03-param-nonnull.json')


def split_params(code, p, q):
    """[(inicio, fin)] de cada parámetro en code[p+1:q]."""
    out, d, s = [], 0, p + 1
    for i in range(p + 1, q):
        c = code[i]
        if c in '(<[{':
            d += 1
        elif c in ')>]}':
            d -= 1
        elif c == ',' and d == 0:
            out.append((s, i))
            s = i + 1
    if code[s:q].strip():
        out.append((s, q))
    return out


def apply(files):
    changes = []
    for f in files:
        src = open(f, encoding='utf-8').read()
        code = ac.lex(src, kotlin=True).code
        edits = []
        for m in re.finditer(r'\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(`?\w+`?)\s*\(', code):
            head = code[max(0, m.start() - 120):m.start()].split('\n')[-1]
            if re.search(r'\b(override|open|abstract|external|expect|actual)\b', head):
                continue
            p = m.end() - 1
            q = match_paren(code, p)
            mret = re.match(r'\s*(:\s*[^={\n]+?)?\s*\{', code[q + 1:q + 300])
            if not mret:
                continue
            b0 = q + 1 + mret.end() - 1
            b1 = match_brace(code, b0)
            body = code[b0:b1]
            for idx, (s, e) in enumerate(split_params(code, p, q)):
                txt = code[s:e]
                mm = re.match(r'\s*((?:vararg\s+|@\w+\s+)*)(`?\w+`?)\s*:\s*(.+?)\s*$', txt, re.S)
                if not mm or '=' in txt or not mm.group(3).endswith('?') or mm.group(1).strip():
                    continue
                name = mm.group(2)
                typ = mm.group(3)
                if typ.startswith('(') or '->' in typ:
                    continue
                if not re.search(r'(?<![\w.])' + re.escape(name) + r'!!', body):
                    continue
                qpos = s + txt.rstrip().rfind('?')
                edits.append(qpos)
                changes.append({'file': str(Path(f).resolve()), 'fun': m.group(1).strip('`'), 'idx': idx, 'name': name,
                                'line': code.count('\n', 0, m.start()) + 1})
        for qpos in sorted(edits, reverse=True):
            src = src[:qpos] + src[qpos + 1:]
        if edits:
            open(f, 'w', encoding='utf-8').write(src)
    STATE.write_text(json.dumps(changes))
    print('parámetros cambiados', len(changes))


def callee_at(src, code, pos):
    """Para un argumento en pos: (nombre de la función llamada, índice del argumento, nombre si es con nombre)."""
    d = 0
    commas = 0
    i = pos - 1
    while i >= 0:
        c = code[i]
        if c in ')]}':
            d += 1
        elif c in '([{':
            if d == 0:
                if c != '(':
                    return None
                mm = re.search(r'(`?\w+`?)\s*(<[^<>]*>)?\s*$', code[max(0, i - 80):i])
                if not mm:
                    return None
                named = re.match(r'\s*(\w+)\s*=(?!=)', code[pos:pos + 60])
                return mm.group(1).strip('`'), commas, named.group(1) if named else None
            d -= 1
        elif c == ',' and d == 0:
            commas += 1
        i -= 1
    return None


def revert(errfile):
    changes = json.loads(STATE.read_text())
    to_revert = set()
    other = []
    for line in open(errfile, encoding='utf-8'):
        m = re.match(r'e: file://(\S+?):(\d+):(\d+) (.*)', line.strip())
        if not m:
            continue
        f, ln, col, msg = str(Path(m.group(1)).resolve()), int(m.group(2)), int(m.group(3)), m.group(4)
        src = open(f, encoding='utf-8').read()
        code = ac.lex(src, kotlin=True).code
        lines = src.split('\n')
        pos = sum(len(x) + 1 for x in lines[:ln - 1]) + col - 1
        if 'Argument type mismatch' in msg or 'Null cannot be a value' in msg or 'Type mismatch' in msg or 'Smart cast' in msg:
            r = callee_at(src, code, pos)
            if r:
                fun, idx, named = r
                hit = False
                for k, c in enumerate(changes):
                    if c['fun'] == fun and (c['name'] == named if named else c['idx'] == idx):
                        to_revert.add(k)
                        hit = True
                if hit:
                    continue
        # cualquier otro error: se revierten los cambios de la función que lo contiene
        enclosing = None
        for mm in re.finditer(r'\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(`?\w+`?)\s*\(', code[:pos]):
            enclosing = mm.group(1).strip('`')
        hit = False
        for k, c in enumerate(changes):
            if c['file'] == f and c['fun'] == enclosing:
                to_revert.add(k)
                hit = True
        if not hit:
            other.append(line.strip()[:200])
    # aplicar: volver a poner el '?' en el parámetro
    by_file = {}
    for k in sorted(to_revert):
        by_file.setdefault(changes[k]['file'], []).append(changes[k])
    for f, cs in by_file.items():
        src = open(f, encoding='utf-8').read()
        code = ac.lex(src, kotlin=True).code
        edits = []
        for c in cs:
            for m in re.finditer(r'\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?`?' + re.escape(c['fun']) + r'`?\s*\(', code):
                p = m.end() - 1
                q = match_paren(code, p)
                ps = split_params(code, p, q)
                if c['idx'] < len(ps):
                    s, e = ps[c['idx']]
                    txt = src[s:e]
                    if re.match(r'\s*`?' + re.escape(c['name']) + r'`?\s*:', txt) and not txt.rstrip().endswith('?'):
                        edits.append(s + len(txt.rstrip()))
        for e in sorted(set(edits), reverse=True):
            src = src[:e] + '?' + src[e:]
        open(f, 'w', encoding='utf-8').write(src)
    changes = [c for k, c in enumerate(changes) if k not in to_revert]
    STATE.write_text(json.dumps(changes))
    print('revertidos', len(to_revert), 'quedan', len(changes), 'errores sin asignar', len(other))
    for o in other[:8]:
        print('  ', o)


if __name__ == '__main__':
    if sys.argv[1] == 'apply':
        apply(sys.argv[2:])
    else:
        revert(sys.argv[2])
