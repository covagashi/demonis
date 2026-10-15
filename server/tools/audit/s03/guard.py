"""S03: en funciones Unit, sustituye las lecturas `this.F!!` de un campo nulable F por una
local `val F = this.F ?: return` insertada justo antes de la primera sentencia que lo
desreferencia, cuando todo lo anterior no tiene efectos (declaraciones locales con
operaciones de cadena y número). Corta en el mismo punto que la NPE del Java, que el
`catch` por paquete absorbía sin efectos visibles. Las lambdas no se tocan (pueden
ejecutarse más tarde, cuando el campo ya sea null).

Uso: python3 guard.py FICHERO CAMPO [--dry]
"""
import re
import sys

sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[1]))
import audit_common as ac  # noqa: E402

PURE_CALLS = {'substring', 'toInt', 'toLong', 'toShort', 'toByte', 'toFloat', 'toDouble', 'split', 'javaSplit',
              'compile', 'indexOf', 'lastIndexOf', 'trim', 'isEmpty', 'isNotEmpty', 'length', 'parseInt',
              'parseLong', 'parseShort', 'parseByte', 'valueOf', 'toTypedArray', 'toCharArray', 'contains',
              'startsWith', 'endsWith', 'replace', 'toRegex', 'uppercase', 'lowercase', 'code', 'toChar',
              'equals', 'size', 'get', 'toString', 'ArrayList', 'HashMap', 'arrayOf', 'mutableListOf',
              'listOf', 'abs', 'min', 'max', 'currentTimeMillis'}
CONTROL_KW = re.compile(r'(\b(if|for|while|when|catch|else|try|finally|do|init)\s*(\([^{}]*\))?\s*|->\s*|=\s*|\)\s*:\s*[\w<>?, .]+\s*|^\s*)$')


def match_brace(code, i):
    d = 0
    for k in range(i, len(code)):
        if code[k] == '{':
            d += 1
        elif code[k] == '}':
            d -= 1
            if d == 0:
                return k
    return -1


def match_paren(code, i):
    d = 0
    for k in range(i, len(code)):
        if code[k] in '([':
            d += 1
        elif code[k] in ')]':
            d -= 1
            if d == 0:
                return k
    return -1


def statements(code, a, b):
    """Sentencias de nivel superior en code[a:b] como (inicio, fin)."""
    out = []
    i = a
    while i < b:
        while i < b and code[i] in ' \t\n;':
            i += 1
        if i >= b:
            break
        s = i
        d = 0
        while i < b:
            c = code[i]
            if c in '([{':
                d += 1
            elif c in ')]}':
                d -= 1
            elif (c == '\n' or c == ';') and d == 0:
                # continúa si la línea siguiente empieza por operador o la actual acaba en uno
                prev = code[s:i].rstrip()
                nxt = code[i + 1:b].lstrip()
                header = False
                if prev.endswith(')'):
                    for hm in re.finditer(r'\b(if|while|for)\s*\(', prev):
                        tail = prev[hm.end() - 1:]
                        if tail.count('(') == tail.count(')'):
                            # el paréntesis de la cabecera cierra justo al final
                            dd = 0
                            for ci, ch in enumerate(tail):
                                dd += ch == '('
                                dd -= ch == ')'
                                if dd == 0:
                                    break
                            if ci == len(tail) - 1:
                                header = True
                                break
                if header or prev.endswith(('&&', '||', '+', '-', '*', '/', '=', ',', '(', '.', '?:', 'else', '->')) or \
                        nxt.startswith(('&&', '||', '.', '?.', '?:', 'else', '+', ')', ':')):
                    i += 1
                    continue
                break
            i += 1
        out.append((s, i))
    return out


def lambda_ranges(code, a, b):
    """Rangos [inicio, fin] de bloques { } que son lambdas dentro de code[a:b]."""
    out = []
    i = a
    while i < b:
        if code[i] == '{':
            before = code[max(a, i - 120):i]
            e = match_brace(code, i)
            is_control = bool(CONTROL_KW.search(before.split('\n')[-1])) or before.rstrip().endswith(('else', 'try', 'finally', 'do'))
            # "fun x() {" y "object : X {" y "class" no aparecen dentro de funciones salvo locales
            if re.search(r'\bfun\s+[\w.`<>]+\s*\([^{}]*\)\s*(:\s*[\w<>?, .]+)?\s*$', before):
                out.append((i, e))  # función local: se trata como lambda (no se toca)
            elif re.search(r'\bobject\s*(:\s*[\w.<>()]+)?\s*$', before):
                out.append((i, e))
            elif not is_control:
                out.append((i, e))
            i += 1
            continue
        i += 1
    return out


def pure_statement(text, field):
    t = text.strip()
    if re.search(r'(?<![\w.])(this\.)?' + re.escape(field) + r'\b', t):
        return False
    m = re.match(r'(val|var)\s+\w+\s*(:\s*[\w<>?, .]+)?\s*=\s*(.*)$', t, re.S)
    if not m:
        return False
    expr = m.group(3)
    for c in re.findall(r'(\w+)\s*\(', expr):
        if c not in PURE_CALLS and c not in ('Integer', 'Long', 'Short', 'Byte', 'String', 'Pattern', 'java', 'Math'):
            return False
    if re.search(r'\bWorld\b|\bSocketManager\b|\bDatabase\b|\bsend\b', expr):
        return False
    return True


def first_deref_ok(text, field):
    t = text.strip()
    f = r'\(*\s*(this\.)?' + re.escape(field) + r'\s*\)*!!'
    guard = r'if\s*\(\s*(this\.)?' + re.escape(field) + r'\s*==\s*null\b'
    if re.match(guard, t):
        return True
    if re.match(r'(if\s*\(\s*!?\s*|(val|var)\s+\w+\s*(:\s*[\w<>?, .]+)?\s*=\s*|return\s+|while\s*\(\s*!?\s*)?' + f, t):
        return True
    # llamada estática cuyo primer argumento es el campo: Foo.bar((this.F)!!, ...)
    if re.match(r'[\w.]+\s*\(\s*' + f, t):
        return True
    return False


def transform(path, field, dry=False):
    src = open(path, encoding='utf-8').read()
    code = ac.lex(src, kotlin=True).code
    assert len(code) == len(src), 'lexer desalineado'
    edits = []  # (pos, len, new)
    stats = {'fun': 0, 'bangs': 0}
    for m in re.finditer(r'\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(`?\w+`?)\s*\(', code):
        p = m.end() - 1
        q = match_paren(code, p)
        params = code[p:q + 1]
        mret = re.match(r'\s*(:\s*([^={\n]+?))?\s*(\{|=)', code[q + 1:q + 300])
        if not mret or mret.group(3) != '{':
            continue
        ret = (mret.group(2) or '').strip()
        if ret not in ('', 'Unit'):
            continue
        b0 = q + 1 + mret.end() - 1
        b1 = match_brace(code, b0)
        body = code[b0 + 1:b1]
        if re.search(r'\b' + re.escape(field) + r'\s*:', params):
            continue
        if re.search(r'(?<![\w.])(this\.)?' + re.escape(field) + r'\s*([-+*/%]|\?:)?=(?!=)|(\+\+|--)\s*(this\.)?' + re.escape(field) + r'\b|(?<![\w.])(this\.)?' + re.escape(field) + r'\s*(\+\+|--)', body):
            continue
        if re.search(r'\b(val|var)\s+' + re.escape(field) + r'\b|[{,(]\s*' + re.escape(field) + r'\s*(->|,|:)', body):
            continue
        a, b = b0 + 1, b1
        # cuerpo envuelto en try con catch trivial: se entra en el try
        sts = statements(code, a, b)
        if sts and code[sts[0][0]:sts[0][0] + 3] == 'try':
            tb = code.find('{', sts[0][0])
            te = match_brace(code, tb)
            rest = code[te + 1:b]
            catches = re.findall(r'catch\s*\([^)]*\)\s*\{([^{}]*)\}', rest)
            if catches and all(re.fullmatch(r'\s*(\w+\.printStackTrace\(\)|[\w.]*logger[\w.!]*\.\w+\([^;]*\)|//.*|)\s*', c, re.S) for c in catches):
                a, b = tb + 1, te
                sts = statements(code, a, b)
            else:
                continue
        ins = None
        for s, e in sts:
            st = code[s:e]
            if pure_statement(st, field):
                continue
            if first_deref_ok(st, field):
                ins = s
            break
        if ins is None:
            continue
        lams = lambda_ranges(code, ins, b)
        pat = re.compile(r'\(\s*this\.' + re.escape(field) + r'\s*\)!!|(?<![\w.])this\.' + re.escape(field) + r'!!|(?<![\w.])' + re.escape(field) + r'!!')
        reps = []
        for mm in pat.finditer(code, ins, b):
            if any(l0 <= mm.start() <= l1 for l0, l1 in lams):
                continue
            reps.append(mm)
        if not reps:
            continue
        line_start = code.rfind('\n', 0, ins) + 1
        indent = src[line_start:ins]
        edits.append((ins, 0, f'val {field} = this.{field} ?: return\n{indent}', 0))
        for mm in reps:
            edits.append((mm.start(), mm.end() - mm.start(), field, 1))
        stats['fun'] += 1
        stats['bangs'] += len(reps)
    out = src
    for pos, ln, new, _k in sorted(edits, key=lambda x: (x[0], x[3]), reverse=True):
        out = out[:pos] + new + out[pos + ln:]
    if not dry:
        open(path, 'w', encoding='utf-8').write(out)
    return stats


if __name__ == '__main__':
    print(transform(sys.argv[1], sys.argv[2], dry='--dry' in sys.argv))
