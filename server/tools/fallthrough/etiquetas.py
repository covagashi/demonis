#!/usr/bin/env python3
"""Compara las ramas `when` de varias etiquetas del Kotlin con los `case` del Java.

Uso: python3 -I etiquetas.py <carpeta-kotlin>... -- <carpeta-java>...
     (p. ej. game/src login/src -- ../Demonis/02-game/src ../Demonis/01-login)
Para cada rama Kotlin `a, b ->` busca, en los métodos Java del mismo nombre, un grupo de
`case` apilados sin cuerpo que contenga todas esas etiquetas (ADELANTE). Para cada grupo
Java con varias etiquetas busca la rama Kotlin del mismo método que tenga las que existan
en ella y comprueba que están juntas (INVERSO). Imprime solo diferencias, y al final un
resumen en stderr. Revisar a mano: el método Kotlin puede haberse renombrado o partido.
"""
import os
import re
import sys
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
METHOD_J = re.compile(r'^\s*(?:(?:public|private|protected|static|final|synchronized)\s+)*[\w<>\[\],.? ]+\s+(\w+)\s*\([^;{]*\)\s*(?:throws [\w, .]+)?\s*\{?\s*$')
NOT_M = {'if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'new', 'try', 'synchronized'}


def norm(t):
    t = t.strip()
    if len(t) >= 2 and t[0] == "'" and t[-1] == "'":
        return 'c:' + t[1:-1]
    if len(t) >= 2 and t[0] == '"' and t[-1] == '"':
        return 's:' + t[1:-1]
    t = re.sub(r'^[\w.]+\.(?=\w+$)', '', t) if '.' in t and not re.match(r'^[\d.]+$', t) else t
    return 'n:' + t.rstrip('L')


def split_labels(txt):
    out, cur, q, i = [], '', None, 0
    while i < len(txt):
        c = txt[i]
        if q:
            cur += c
            if c == '\\':
                i += 1
                cur += txt[i]
            elif c == q:
                q = None
        elif c in '"\'':
            q = c
            cur += c
        elif c == ',':
            out.append(cur)
            cur = ''
        else:
            cur += c
        i += 1
    if cur.strip():
        out.append(cur)
    return [norm(x) for x in out if x.strip()]


def clean_java(src):
    """Quita comentarios conservando saltos de línea; guarda si el comentario tenía texto."""
    out, i, n = [], 0, len(src)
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
            out.append(c)
            i += 1
            while i < n and src[i] != q:
                if src[i] == '\\':
                    out.append(src[i])
                    i += 1
                out.append(src[i])
                i += 1
            out.append(q)
            i += 1
        else:
            out.append(c)
            i += 1
    return ''.join(out)


CASE = re.compile(r'(?:^|(?<=[;{}:\s]))case\s+((?:\'(?:\\.|[^\'\\])*\'|"(?:\\.|[^"\\])*"|[^:\'"])+?)\s*:(?!:)|(?:^|(?<=[;{}:\s]))default\s*:')


def java_groups(path):
    """[(método, línea_inicio, [etiquetas], línea_fin_grupo)] de grupos de case apilados."""
    raw = open(path, encoding='utf-8', errors='replace').read()
    s = clean_java(raw)
    methods = []
    for ln, line in enumerate(s.split('\n'), 1):
        m = METHOD_J.match(line)
        if m and m.group(1) not in NOT_M and not line.strip().startswith(('else', 'return')):
            methods.append((ln, m.group(1)))
    res = []
    ms = list(CASE.finditer(s))
    prev_end = None
    cur = None
    for m in ms:
        line = s.count('\n', 0, m.start()) + 1
        if prev_end is not None and s[prev_end:m.start()].strip() == '' and cur is not None:
            cur[2].append(norm(m.group(1)) if m.group(1) else 'n:default')
        else:
            cur = [None, line, [norm(m.group(1)) if m.group(1) else 'n:default']]
            meth = None
            for l, nme in methods:
                if l <= line:
                    meth = nme
            cur[0] = meth
            res.append(cur)
        prev_end = m.end()
    return res


WHEN_BR = re.compile(r'^\s*((?:"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[\w.\-]+)(?:\s*,\s*(?:"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[\w.\-]+))*)\s*,?\s*(->|$)')
METHOD_K = re.compile(r'\bfun\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(\w+)\s*\(')


def kotlin_branches(path):
    """[(método, línea, [etiquetas])] de ramas con 2 o más etiquetas (también en varias líneas)."""
    lines = open(path, encoding='utf-8', errors='replace').read().split('\n')
    meth = None
    res = []
    i = 0
    while i < len(lines):
        line = lines[i]
        m = METHOD_K.search(line)
        if m:
            meth = m.group(1)
        st = line.strip()
        if st and not st.startswith(('//', '*', '/*')):
            acc, j = '', i
            while j < len(lines) and j < i + 40:
                t = re.sub(r'\s//[^"\']*$', '', lines[j].strip())
                acc += ' ' + t
                if '->' in t:
                    break
                if not t.endswith(','):
                    acc = ''
                    break
                j += 1
            if acc and '->' in acc:
                head = acc.split('->', 1)[0].strip().rstrip(',')
                if re.match(r'^(?:"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[\w.\-]+)(?:\s*,\s*(?:"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|[\w.\-]+))*$', head):
                    labs = split_labels(head)
                    if len(labs) >= 1 and not any(x.startswith('n:is ') or x.startswith('n:in ') for x in labs):
                        res.append((meth, i + 1, labs))
                i = max(i, j)
        i += 1
    return res


def walk(roots, ext):
    for root in roots:
        for dp, _, fs in os.walk(root):
            for f in sorted(fs):
                if f.endswith(ext):
                    yield os.path.join(dp, f)


def main():
    a = sys.argv[1:]
    k = a.index('--')
    kroots, jroots = a[:k], a[k + 1:]
    jg = defaultdict(list)
    for p in walk(jroots, '.java'):
        for meth, line, labs in java_groups(p):
            jg[meth].append((p, line, labs))
    kb = defaultdict(list)
    total = 0
    diffs = 0
    for p in walk(kroots, '.kt'):
        for meth, line, labs in kotlin_branches(p):
            kb[meth].append((p, line, labs))
            if len(labs) < 2:
                continue
            total += 1
            cands = jg.get(meth, [])
            ok = any(set(labs) <= set(g[2]) for g in cands)
            if not ok:
                # método renombrado o no detectado: cualquier grupo del Java con el mismo nombre de fichero
                stem = os.path.splitext(os.path.basename(p))[0]
                ok = any(set(labs) <= set(g[2]) for gs in jg.values() for g in gs
                         if os.path.splitext(os.path.basename(g[0]))[0] == stem)
            if not ok:
                diffs += 1
                # etiquetas que el Java sí tiene, en qué grupo
                info = []
                for lab in labs:
                    gs = [g for g in cands if lab in g[2]]
                    info.append(lab + '=' + ('/'.join(f'{os.path.basename(g[0])}:{g[1]}[{",".join(x[2:] for x in g[2])}]' for g in gs[:2]) or 'no encontrado'))
                print(f'ADELANTE {p}:{line} [{meth}] {",".join(x[2:] for x in labs)} :: ' + ' | '.join(info))
    inv = 0
    jtotal = 0
    for meth, groups in jg.items():
        for p, line, labs in groups:
            if len(labs) < 2:
                continue
            jtotal += 1
            brs = kb.get(meth, [])
            # ramas Kotlin con alguna etiqueta del grupo, de un fichero Kotlin que contenga una rama con varias
            found = [b for b in brs if len(set(b[2]) & set(labs)) >= 1]
            joined = any(set(labs) <= set(b[2]) for b in found)
            if not joined and found:
                inv += 1
                print(f'INVERSO  {p}:{line} [{meth}] {",".join(x[2:] for x in labs)} :: Kotlin ' + ' | '.join(f'{b[0]}:{b[1]}[{",".join(x[2:] for x in b[2])}]' for b in found[:3]))
    print(f'ramas Kotlin con varias etiquetas: {total}, diferencias adelante: {diffs}; grupos Java apilados: {jtotal}, inverso sospechoso: {inv}', file=sys.stderr)


main()
