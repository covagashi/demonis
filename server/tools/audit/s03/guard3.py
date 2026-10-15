"""S03, versión estricta: dentro de cada bloque (cuerpo de función o bloque de control, nunca
lambda) busca la primera sentencia cuya evaluación empieza desreferenciando el campo F
(`this.F!!` o `F!!`). Justo antes inserta `val F = this.F!!` y en el resto del bloque las
lecturas `this.F!!` pasan a `F`. La NPE salta en el mismo punto y se propaga igual que antes;
el resto de lecturas ya no la necesitan. Si el bloque no tiene esa sentencia, se baja a los
bloques anidados.

Uso: python3 guard2.py FICHERO CAMPO [--dry]
"""
import re
import sys

sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import audit_common as ac  # noqa: E402
from guard import match_brace, match_paren, statements, first_deref_ok  # noqa: E402

LAMBDA_PREFIX = re.compile(r'(\bfun\s+[\w.`<>]+\s*\([^{}]*\)\s*(:\s*[\w<>?, .]+)?\s*|\bobject\s*(:\s*[\w.<>()]+)?\s*|[\w)\]>]\s*|\(\s*|,\s*|=\s*)$')
CONTROL_PREFIX = re.compile(r'(\b(if|for|while|catch)\s*\([^{}]*\)\s*|\b(else|try|finally|do)\s*|->\s*|\bwhen\s*(\([^{}]*\))?\s*|\binit\s*)$')


def is_control_block(code, i):
    before = code[max(0, i - 200):i]
    last = before.split('\n')[-1] if '\n' in before else before
    tail = before.rstrip()
    if CONTROL_PREFIX.search(tail):
        return True
    # bloque suelto al principio de línea
    if last.strip() == '' and (tail.endswith(('\n', ';', '{', '}')) or tail == ''):
        return True
    return False


def nested_blocks(code, a, b):
    """Bloques { } directamente dentro de code[a:b] (no anidados entre sí)."""
    out = []
    i = a
    while i < b:
        if code[i] == '{':
            e = match_brace(code, i)
            out.append((i, e))
            i = e + 1
            continue
        i += 1
    return out


def lambda_blocks(code, a, b):
    """Todos los bloques lambda dentro de code[a:b], a cualquier profundidad."""
    out = []
    stack = [(a, b)]
    while stack:
        x, y = stack.pop()
        for s, e in nested_blocks(code, x, y):
            if is_control_block(code, s):
                stack.append((s + 1, e))
            else:
                out.append((s, e))
    return out


def decl_blocks(code, a, b, F):
    """Bloques (cualquier tipo) dentro de code[a:b] que declaran F en su propio nivel o como
    parámetro de lambda: su subárbol entero se excluye de las sustituciones."""
    out = []
    stack = [(a, b)]
    while stack:
        x, y = stack.pop()
        for s, e in nested_blocks(code, x, y):
            inner = code[s + 1:e]
            # texto propio del bloque, sin sus hijos
            own = []
            k = 0
            kids = nested_blocks(code, s + 1, e)
            last = s + 1
            for cs, ce in kids:
                own.append(code[last:cs])
                last = ce + 1
            own.append(code[last:e])
            own = ' '.join(own)
            if re.search(r'\b(val|var)\s+' + F + r'\b', own) or re.match(r'\s*([\w\s,:<>?()]*,\s*)?' + F + r'\s*(,[\w\s,:<>?()]*)?->', inner) \
                    or re.search(r'\bfor\s*\(\s*' + F + r'\s+in\b', code[max(0, s - 120):s]) \
                    or re.search(r'\bcatch\s*\(\s*' + F + r'\s*:', code[max(0, s - 120):s]):
                out.append((s, e))
            else:
                stack.append((s + 1, e))
    return out


def transform(path, field, dry=False, param=False):
    src = open(path, encoding='utf-8').read()
    code = ac.lex(src, kotlin=True).code
    assert len(code) == len(src)
    F = re.escape(field)
    assign = re.compile(r'(?<!val )(?<!var )(?<![\w.])(this\.)?' + F + r'\s*([-+*/%]|\?:)?=(?!=)|(\+\+|--)\s*(this\.)?' + F + r'\b|(?<![\w.])(this\.)?' + F + r'\s*(\+\+|--)')
    local_decl = re.compile(r'\b(val|var)\s+' + F + r'\b|[{,(]\s*' + F + r'\s*(->|,|:)')
    pat = re.compile(r'\(\s*this\.' + F + r'\s*\)!!|(?<![\w.])this\.' + F + r'!!|(?<![\w.])' + F + r'!!')
    edits = []
    stats = {'ins': 0, 'bangs': 0}

    pat_this = re.compile(r'\(\s*this\.' + F + r'\s*\)!!|(?<![\w.])this\.' + F + r'!!')

    def own_text(a, b):
        parts, last = [], a
        for cs, ce in nested_blocks(code, a, b):
            parts.append(code[last:cs])
            last = ce + 1
        parts.append(code[last:b])
        return ' '.join(parts)

    def process(a, b, only_this=False):
        p_ = pat_this if only_this else pat
        sts = statements(code, a, b)
        if re.search(r'\b(val|var)\s+' + F + r'\b', own_text(a, b)):
            return  # ámbito con su propia F: ni aquí ni en los hijos
        for s, e in sts:
            st = code[s:e]
            ok = first_deref_ok(st, field)
            if ok and only_this and not re.search(r'^\W*(if\s*\(\s*!?\s*|(val|var)\s+\w+\s*(:\s*[\w<>?, .]+)?\s*=\s*|return\s+|[\w.]+\s*\(\s*)?\(*\s*this\.' + F, st.strip()):
                ok = False
            if ok and not re.match(r'if\s*\(\s*(this\.)?' + F + r'\s*==\s*null', st.strip()):
                lams = (decl_blocks(code, s, b, field) if param else lambda_blocks(code, s, b) + decl_blocks(code, s, b, field))
                reps = [m for m in p_.finditer(code, s, b) if not any(l0 <= m.start() <= l1 for l0, l1 in lams)]
                if len(reps) < 2:
                    return  # no compensa: cambiar 1 !! por otro
                line_start = code.rfind('\n', 0, s) + 1
                indent = src[line_start:s]
                if indent.strip():
                    return
                edits.append((s, 0, (f'val {field} = {field}!!\n{indent}' if param else f'val {field} = this.{field}!!\n{indent}'), 0))
                for m in reps:
                    edits.append((m.start(), m.end() - m.start(), field, 1))
                stats['ins'] += 1
                stats['bangs'] += len(reps) - 1
                return
            for bs, be in nested_blocks(code, s, e):
                if is_control_block(code, bs):
                    process(bs + 1, be, only_this)  # process() comprueba su propia F

    for m in re.finditer(r'\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(`?\w+`?)\s*\(', code):
        p = m.end() - 1
        q = match_paren(code, p)
        params = code[p:q + 1]
        mret = re.match(r'\s*(:\s*([^={\n]+?))?\s*(\{|=)', code[q + 1:q + 300])
        if not mret or mret.group(3) != '{':
            continue
        b0 = q + 1 + mret.end() - 1
        b1 = match_brace(code, b0)
        body = code[b0 + 1:b1]
        if re.search(r'\bfun\s+\w+\s*\(', body):
            continue
        if param:
            mp = re.search(r'(?:^|[(,])\s*(?:@\w+\s+)*' + F + r'\s*:\s*[\w.<>, *]+\?\s*(?:[,)=]|$)', params)
            if not mp:
                continue
            tw = re.sub(r'\{[^{}]*\}', '', body)
            while re.search(r'\{[^{}]*\}', tw):
                tw = re.sub(r'\{[^{}]*\}', '', tw)
            if re.search(r'\b(val|var)\s+' + F + r'\b', tw):
                continue
            process(b0 + 1, b1)
            continue
        top_own = re.sub(r'\{[^{}]*\}', '', body)
        while re.search(r'\{[^{}]*\}', top_own):
            top_own = re.sub(r'\{[^{}]*\}', '', top_own)
        if not (re.search(r'\b' + F + r'\s*:', params) or assign.search(body) or re.search(r'\b(val|var)\s+' + F + r'\b', top_own)):
            process(b0 + 1, b1)
        # lambdas: cada una es un bloque propio; solo la forma this.F!!
        if not assign.search(body) and not re.search(r'\b' + F + r'\s*:', params) and not re.search(r'\b(val|var)\s+' + F + r'\b', top_own):
            for l0, l1 in lambda_blocks(code, b0 + 1, b1):
                lt = code[l0:l1]
                if re.search(r'\b(val|var)\s+' + F + r'\b', lt) or any(d0 <= l0 <= d1 for d0, d1 in decl_blocks(code, b0 + 1, b1, field)):
                    continue
                inner = code[l0 + 1:l1]
                arrow = re.match(r'\s*[\w\s,:<>?()]*->', inner)
                if arrow and re.search(r'\b' + F + r'\b', arrow.group(0)):
                    continue
                # lambda dentro de un bloque de control que declara F: fuera
                anc = [d for d in decl_blocks(code, b0 + 1, b1, field) if d[0] < l0 < d[1]]
                if anc:
                    continue
                start = l0 + 1 + (arrow.end() if arrow else 0)
                process(start, l1, only_this=True)
    out = src
    for pos, ln, new, _k in sorted(edits, key=lambda x: (x[0], x[3]), reverse=True):
        out = out[:pos] + new + out[pos + ln:]
    if not dry:
        open(path, 'w', encoding='utf-8').write(out)
    return stats


if __name__ == '__main__':
    print(transform(sys.argv[1], sys.argv[2], dry='--dry' in sys.argv, param='--param' in sys.argv))
