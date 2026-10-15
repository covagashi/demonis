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


def transform(path, field, dry=False):
    src = open(path, encoding='utf-8').read()
    code = ac.lex(src, kotlin=True).code
    assert len(code) == len(src)
    F = re.escape(field)
    assign = re.compile(r'(?<![\w.])(this\.)?' + F + r'\s*([-+*/%]|\?:)?=(?!=)|(\+\+|--)\s*(this\.)?' + F + r'\b|(?<![\w.])(this\.)?' + F + r'\s*(\+\+|--)')
    local_decl = re.compile(r'\b(val|var)\s+' + F + r'\b|[{,(]\s*' + F + r'\s*(->|,|:)')
    pat = re.compile(r'\(\s*this\.' + F + r'\s*\)!!|(?<![\w.])this\.' + F + r'!!|(?<![\w.])' + F + r'!!')
    edits = []
    stats = {'ins': 0, 'bangs': 0}

    def process(a, b):
        sts = statements(code, a, b)
        for s, e in sts:
            st = code[s:e]
            if first_deref_ok(st, field) and not re.match(r'if\s*\(\s*(this\.)?' + F + r'\s*==\s*null', st.strip()):
                lams = lambda_blocks(code, s, b)
                reps = [m for m in pat.finditer(code, s, b) if not any(l0 <= m.start() <= l1 for l0, l1 in lams)]
                if len(reps) < 2:
                    return  # no compensa: cambiar 1 !! por otro
                line_start = code.rfind('\n', 0, s) + 1
                indent = src[line_start:s]
                if indent.strip():
                    return
                edits.append((s, 0, f'val {field} = this.{field}!!\n{indent}', 0))
                for m in reps:
                    edits.append((m.start(), m.end() - m.start(), field, 1))
                stats['ins'] += 1
                stats['bangs'] += len(reps) - 1
                return
            for bs, be in nested_blocks(code, s, e):
                if is_control_block(code, bs):
                    process(bs + 1, be)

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
        if re.search(r'\b' + F + r'\s*:', params) or assign.search(body) or local_decl.search(body):
            continue
        # funciones locales dentro del cuerpo: se saltan si las hay (alcance confuso)
        if re.search(r'\bfun\s+\w+\s*\(', body):
            continue
        process(b0 + 1, b1)
    out = src
    for pos, ln, new, _k in sorted(edits, key=lambda x: (x[0], x[3]), reverse=True):
        out = out[:pos] + new + out[pos + ln:]
    if not dry:
        open(path, 'w', encoding='utf-8').write(out)
    return stats


if __name__ == '__main__':
    print(transform(sys.argv[1], sys.argv[2], dry='--dry' in sys.argv))
