#!/usr/bin/env python3
"""Lista las caídas (fallthrough) reales de los switch clásicos del Java original.

Uso: python3 -I fallthrough.py <carpeta-java>...
     (p. ej. Demonis/02-game/src Demonis/01-login)
Salida: archivo:línea del case con cuerpo que no termina en return/throw/break/continue
y cae al siguiente case. Revisar a mano: marca como caída cualquier cuerpo cuyo último
enunciado no se pueda probar que sale (bucles, switch anidados, try complejos).
"""
import os
import re
import sys


def clean(src):
    out = []
    i = 0
    n = len(src)
    while i < n:
        c = src[i]
        if src.startswith('//', i):
            while i < n and src[i] != '\n':
                out.append(' ')
                i += 1
        elif src.startswith('/*', i):
            while i < n and not src.startswith('*/', i):
                out.append('\n' if src[i] == '\n' else ' ')
                i += 1
            out.append('  ')
            i += 2
        elif c in '"\'':
            q = c
            out.append(q)
            i += 1
            while i < n and src[i] != q:
                if src[i] == '\\':
                    out.append(' ')
                    i += 1
                out.append('\n' if src[i] == '\n' else 'x')
                i += 1
            out.append(q)
            i += 1
        else:
            out.append(c)
            i += 1
    return ''.join(out)


def match(s, i):
    o = s[i]
    cl = {'(': ')', '{': '}', '[': ']'}[o]
    d = 0
    while i < len(s):
        if s[i] == o:
            d += 1
        elif s[i] == cl:
            d -= 1
            if d == 0:
                return i
        i += 1
    return len(s) - 1


def ws(s, i):
    while i < len(s) and s[i].isspace():
        i += 1
    return i


def kw(s, i, k):
    if not s.startswith(k, i):
        return False
    j = i + len(k)
    return not (j < len(s) and (s[j].isalnum() or s[j] in '_$'))


def stmt(s, i):
    """Devuelve (fin, tipo, partes) del enunciado que empieza en i."""
    i = ws(s, i)
    if s[i] == '{':
        e = match(s, i)
        return e + 1, 'block', (i, e)
    if kw(s, i, 'if'):
        j = ws(s, i + 2)
        p = match(s, j)
        a_end, _, _ = stmt(s, p + 1)
        k = ws(s, a_end)
        if kw(s, k, 'else'):
            b_end, _, _ = stmt(s, k + 4)
            return b_end, 'ifelse', (p + 1, a_end, k + 4, b_end)
        return a_end, 'if', None
    if kw(s, i, 'for') or kw(s, i, 'while') or kw(s, i, 'synchronized'):
        ln = 3 if kw(s, i, 'for') else 5 if kw(s, i, 'while') else 12
        j = ws(s, i + ln)
        p = match(s, j)
        e, _, _ = stmt(s, p + 1)
        return e, 'loop', None
    if kw(s, i, 'do'):
        e, _, _ = stmt(s, i + 2)
        j = ws(s, e)
        p = match(s, ws(s, j + 5))
        return ws(s, p + 1) + 1, 'loop', None
    if kw(s, i, 'switch'):
        j = ws(s, i + 6)
        p = match(s, j)
        b = match(s, ws(s, p + 1))
        return b + 1, 'switch', None
    if kw(s, i, 'try'):
        j = ws(s, i + 3)
        if s[j] == '(':
            j = ws(s, match(s, j) + 1)
        e = match(s, j)
        blocks = [(j, e)]
        k = ws(s, e + 1)
        while kw(s, k, 'catch') or kw(s, k, 'finally'):
            fin = kw(s, k, 'finally')
            k = ws(s, k + (7 if fin else 5))
            if not fin:
                k = ws(s, match(s, k) + 1)
            e = match(s, k)
            blocks.append((k, e))
            k = ws(s, e + 1)
        return blocks[-1][1] + 1, 'try', blocks
    d = 0
    while i < len(s):
        if s[i] in '({[':
            d += 1
        elif s[i] in ')}]':
            d -= 1
        elif s[i] == ';' and d == 0:
            return i + 1, 'simple', None
        i += 1
    return len(s), 'simple', None


def stmts(s, a, b):
    out = []
    i = ws(s, a)
    while i < b:
        e, t, p = stmt(s[:b], i)
        out.append((i, e, t, p))
        i = ws(s, e)
    return out


def term(s, i, e, t, p):
    if t == 'simple':
        txt = s[i:e]
        return bool(re.match(r'(return|throw|break|continue)\b', txt)
                    or txt.startswith('System.exit'))
    if t == 'block':
        return blockterm(s, p)
    if t == 'ifelse':
        a0 = ws(s, p[0])
        b0 = ws(s, p[2])
        a = stmt(s, a0)
        b = stmt(s, b0)
        return term(s, a0, a[0], a[1], a[2]) and term(s, b0, b[0], b[1], b[2])
    if t == 'try':
        return all(blockterm(s, x) for x in p) or blockterm(s, p[-1])
    return False


def blockterm(s, pr):
    lst = stmts(s, pr[0] + 1, pr[1])
    return bool(lst) and term(s, *lst[-1])


def labels(s, a, b):
    """Etiquetas case/default al nivel 0 del cuerpo del switch: [(inicio, fin)]."""
    res = []
    i = a
    d = 0
    while i < b:
        c = s[i]
        if c in '({[':
            d += 1
        elif c in ')}]':
            d -= 1
        elif d == 0 and (kw(s, i, 'case')
                         or (kw(s, i, 'default') and s[ws(s, i + 7)] == ':')):
            j = i + (4 if s[i] == 'c' else 7)
            dd = 0
            while True:
                if s[j] in '([':
                    dd += 1
                elif s[j] in ')]':
                    dd -= 1
                elif s[j] == '?' and dd < 1000:
                    dd += 1000
                elif s[j] == ':' and dd >= 1000:
                    dd -= 1000
                elif s[j] == ':' and dd == 0:
                    break
                j += 1
            res.append((i, j + 1))
            i = j
        i += 1
    return res


def analyze(path, found):
    raw = open(path, encoding='utf-8', errors='replace').read()
    s = clean(raw)
    for m in re.finditer(r'\bswitch\s*\(', s):
        found['switch'] += 1
        p = match(s, m.end() - 1)
        b0 = ws(s, p + 1)
        if s[b0] != '{':
            continue
        b1 = match(s, b0)
        labs = labels(s, b0 + 1, b1)
        for k, (st, en) in enumerate(labs):
            nxt = labs[k + 1][0] if k + 1 < len(labs) else b1
            lst = stmts(s, en, nxt)
            if not lst or k + 1 >= len(labs):
                continue
            if not term(s, *lst[-1]):
                line = s.count('\n', 0, st) + 1
                found['falls'].append((path, line, ' '.join(s[st:en].split())))


def main():
    found = {'switch': 0, 'falls': []}
    for root in sys.argv[1:]:
        for dp, _, fs in os.walk(root):
            for f in sorted(fs):
                if f.endswith('.java'):
                    analyze(os.path.join(dp, f), found)
    for p, line, lab in found['falls']:
        print(f'{p}:{line}: {lab}')
    print(f'switch: {found["switch"]}, caídas: {len(found["falls"])}', file=sys.stderr)


main()
