#!/usr/bin/env python3
"""T2 del sprint S02: trampas del playbook (MIGRATION.md) en la conversión.

Comprobaciones, cada una con salida por fichero y línea:

- split-regex: `javaSplit`/`split` con un argumento literal que parece una
  regex del Java (`\\|`, `[;,]`...). En Kotlin `split(String)` es literal.
- split-vacios: `split` de Kotlin (literal o Regex) sin `dropLastWhile`: conserva
  los vacíos finales que el `split` del Java borraba.
- caida: `switch` del Java con un `case` que cae al siguiente sin
  `break`/`return`/`throw`/`continue`. Hay que comprobar el `when` del Kotlin.
- return-lambda: `return` pelado dentro de una lambda de colección
  (`forEach`, `map`, `filter`...): sale de la función, no del elemento.
- equals: clases Kotlin que redefinen `equals`; en ellas `==` ya no es la
  identidad que comparaba el `==` del Java.
- cast: `as Int`/`as Long`/... sobre valores sin tipo.
- cierre: `close(true)`/`closeNow()` justo después de un envío: con MINA 2.2.8
  el paquete se pierde.

Los veredictos van en `traps-verdicts.tsv` (comprobación, fichero, código de
la línea sin espacios, veredicto, nota). Sale con código 1 si queda alguno de
las comprobaciones que bloquean (todas salvo split-vacios y equals, que son
informativas y se revisan por prioridad) sin veredicto.

Uso: python3 tools/audit/traps.py --report sprints/reports/s02-trampas.md
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_common as ac  # noqa: E402

VERDICTS = Path(__file__).resolve().parent / "traps-verdicts.tsv"
VALID = {"corregido", "equivalente", "intencionado", "falso-positivo"}
BLOCKING = {"split-regex", "caida", "return-lambda", "cast", "cierre"}
PRIORITY = ("common/", "game/GameClient", "game/GameServer", "exchange/", "login/",
            "fight/Fight.", "client/Player.")

COLLECTION_LAMBDAS = ("forEach", "forEachIndexed", "map", "mapNotNull", "filter", "filterNot",
                      "any", "all", "none", "count", "sortedBy", "sortedWith", "sumOf",
                      "removeIf", "removeAll", "retainAll", "first", "firstOrNull",
                      "find", "associate", "associateBy", "groupBy", "flatMap", "computeIfAbsent",
                      "compute", "merge")


def norm(line: str) -> str:
    return re.sub(r"\s+", "", line)


class Finding:
    def __init__(self, check, mod, path: Path, line_no, code, extra=""):
        self.check = check
        self.mod = mod
        self.path = path
        self.line = line_no
        self.code = code.strip()
        self.extra = extra

    @property
    def file(self):
        return ac.rel(self.path)

    @property
    def key(self):
        return (self.check, self.file, norm(self.code))


# --- comprobaciones sobre el Kotlin ------------------------------------------

SPLIT_CALL = re.compile(r"\.(javaSplit|split)\(")
REGEXY = re.compile(r"\\|^\[.*\]$|[.*+?]{1}$")


def _close_paren(text: str) -> int:
    """Índice del ")" que cierra la llamada cuyo "(" ya se ha consumido."""
    d = 0
    for i, c in enumerate(text):
        if c in "([{":
            d += 1
        elif c in ")]}":
            if d == 0:
                return i
            d -= 1
    return len(text)


def kotlin_checks(mod, kpath: Path, out: list):
    src = kpath.read_text(encoding="utf-8", errors="replace")
    lexed = ac.lex(src, kotlin=True)
    code_lines = lexed.code.split("\n")
    raw_lines = src.split("\n")
    lits_by_line = defaultdict(list)
    for lit in lexed.literals:
        lits_by_line[lit.line].append(lit.value)

    for i, code in enumerate(code_lines, start=1):
        raw = raw_lines[i - 1] if i - 1 < len(raw_lines) else ""
        if "private fun String.javaSplit" in raw:
            continue
        for m in SPLIT_CALL.finditer(code):
            # argumento literal: primera cadena que empieza justo tras "("
            after = code[m.end():]
            arg_end = after.find(")")
            arg = after[:arg_end if arg_end >= 0 else len(after)]
            if after.startswith('"') and ".toRegex" not in after[:len(arg) + 12] and "Regex(" not in arg:
                vals = lits_by_line.get(i, [])
                # literal del argumento: el que está en esa posición; aproximación:
                # cualquier literal de la línea con pinta de regex
                for v in vals:
                    if v and (v.startswith("\\") or (v.startswith("[") and v.endswith("]"))):
                        out.append(Finding("split-regex", mod, kpath, i, raw, f"argumento {v!r}"))
                        break
            if m.group(1) == "split":
                tail = code[m.end():]
                is_pattern = "Pattern.compile" in code[max(0, m.start() - 60):m.start()]
                if is_pattern:
                    continue
                if "dropLastWhile" in tail or "dropLastWhile" in (code_lines[i] if i < len(code_lines) else ""):
                    continue
                # con límite positivo el split del Java tampoco borra vacíos; y si solo
                # se lee el primer elemento el resultado no cambia
                call = tail[:_close_paren(tail)]
                if re.search(r",\s*(limit\s*=\s*)?[1-9]\d*\s*$", call):
                    continue
                if re.match(r"\)\s*(\.toTypedArray\(\))?\s*\[\s*0\s*\]", tail[len(call):]):
                    continue
                out.append(Finding("split-vacios", mod, kpath, i, raw))

        # return pelado dentro de lambda de colección
        # (se resuelve en un segundo paso con profundidad de llaves)

        for m in re.finditer(r"\bas\??\s+(Int|Long|Short|Byte|Float|Double|Char)\b(?!\w)", code):
            # "x as Int" sobre un literal numérico o toInt() no cuenta
            out.append(Finding("cast", mod, kpath, i, raw, m.group(0)))

        if re.search(r"\.close\(\s*true\s*\)|\.closeNow\(\)", code):
            window = "\n".join(code_lines[max(0, i - 4):i - 1])
            if re.search(r"\bsend\w*\(|\.write\(|GAME_SEND|REALM_SEND", window):
                out.append(Finding("cierre", mod, kpath, i, raw))

        if re.search(r"\boverride\s+fun\s+equals\s*\(", code):
            cls = None
            for j in range(i - 1, 0, -1):
                mm = re.search(r"\b(class|object)\s+(\w+)", code_lines[j - 1])
                if mm:
                    cls = mm.group(2)
                    break
            out.append(Finding("equals", mod, kpath, i, raw, f"clase {cls}"))

    # return pelado en lambdas: recorrido con pila de llaves sobre el código enmascarado
    code = lexed.code
    stack = []  # (es_lambda_coleccion, nombre)
    line = 1
    k = 0
    n = len(code)
    lam_re = re.compile(r"\.(" + "|".join(COLLECTION_LAMBDAS) + r")\s*(\([^()]*\))?\s*$")
    while k < n:
        c = code[k]
        if c == "\n":
            line += 1
        elif c == "{":
            before = code[max(0, k - 80):k]
            mm = lam_re.search(before)
            stack.append((bool(mm), mm.group(1) if mm else ""))
        elif c == "}":
            if stack:
                stack.pop()
        elif c == "r" and code.startswith("return", k) and (k == 0 or not (code[k - 1].isalnum() or code[k - 1] in "_@.")):
            endw = k + 6
            if endw >= n or not (code[endw].isalnum() or code[endw] in "_@"):
                inner = next((s for s in reversed(stack) if s[0] or True), None)
                # la lambda de colección más interna, si la hay, sin una función entre medias
                lam = None
                for s in reversed(stack):
                    if s[0]:
                        lam = s
                        break
                if lam is not None:
                    raw = src.split("\n")[line - 1]
                    if not re.search(r"\bfun\b", raw):
                        out.append(Finding("return-lambda", mod, kpath, line, raw, lam[1]))
        k += 1


# --- comprobaciones sobre el Java --------------------------------------------

TERMINATORS = re.compile(r"(\bbreak\b[^;]*;|\breturn\b[^;]*;|\bthrow\b[^;]*;|\bcontinue\b[^;]*;|System\.exit\([^)]*\);)\s*$")


def _match_open(seg: str, close: int) -> int:
    """Índice de la "{" que casa con la "}" en seg[close]."""
    d = 0
    for i in range(close, -1, -1):
        if seg[i] == "}":
            d += 1
        elif seg[i] == "{":
            d -= 1
            if d == 0:
                return i
    return -1


def _match_paren_back(seg: str, close: int) -> int:
    d = 0
    for i in range(close, -1, -1):
        if seg[i] == ")":
            d += 1
        elif seg[i] == "(":
            d -= 1
            if d == 0:
                return i
    return -1


def _if_chain_terminates(text: str) -> bool:
    """text acaba en la rama de un if (de una cadena if / else if). Comprueba esa rama
    y, si el if va precedido de else, el resto de la cadena."""
    text = text.rstrip()
    if text.endswith("}"):
        op = _match_open(text, len(text) - 1)
        if op < 0 or not terminates(text[op + 1:-1]):
            return False
        cond_end = text[:op].rstrip()
    else:
        m = re.search(r"\)\s*([^;{}]*;)$", text)
        if not m or not TERMINATORS.search(m.group(1)):
            return False
        cond_end = text[:m.start() + 1].rstrip()
    if not cond_end.endswith(")"):
        return False
    po = _match_paren_back(cond_end, len(cond_end) - 1)
    head = cond_end[:po].rstrip() if po >= 0 else ""
    if not re.search(r"\bif$", head):
        return False
    head = head[:-2].rstrip()
    if re.search(r"\belse$", head):
        return _if_chain_terminates(head[:-4].rstrip())
    return True


def terminates(seg: str) -> bool:
    """¿La última sentencia de seg corta siempre el flujo? Análisis aproximado sobre
    código enmascarado: break/return/throw/continue, y bloques cuyas ramas terminan
    todas (if/else, try/catch/finally, bloque suelto, synchronized)."""
    seg = seg.rstrip()
    if not seg:
        return False
    if TERMINATORS.search(seg):
        return True
    if not seg.endswith("}"):
        return False
    op = _match_open(seg, len(seg) - 1)
    if op < 0:
        return False
    inner = seg[op + 1:-1]
    prefix = seg[:op].rstrip()
    if re.search(r"\belse$", prefix):
        # if (...) A else B: B ya es inner; A es la rama anterior a else
        return terminates(inner) and _if_chain_terminates(prefix[:-4].rstrip())
    if re.search(r"\bfinally$", prefix):
        # try { A } [catch...] finally { B }: termina si B termina o si A (y catch) terminan
        return terminates(inner) or terminates(prefix[:-7].rstrip())
    if re.search(r"\btry$", prefix):
        return terminates(inner)
    if prefix.endswith(")"):
        po = _match_paren_back(prefix, len(prefix) - 1)
        kw = prefix[:po].rstrip() if po >= 0 else ""
        if re.search(r"\bcatch$", kw):
            return terminates(inner)  # aproximación: try y catch suelen terminar igual
        if re.search(r"\bsynchronized$", kw):
            return terminates(inner)
        return False  # if sin else, for, while, switch anidado: puede no terminar
    # bloque suelto: "case X: { ... }"
    return terminates(inner)


def java_fallthrough(mod, jpath: Path, kpath: Path, out: list):
    src = jpath.read_text(encoding="utf-8", errors="replace")
    code = ac.lex(src, kotlin=False).code
    raw_lines = src.split("\n")
    for m in re.finditer(r"\bswitch\s*\(", code):
        # cuerpo del switch: primera "{" tras el paréntesis de cierre
        depth = 0
        k = m.end() - 1
        while k < len(code):
            if code[k] == "(":
                depth += 1
            elif code[k] == ")":
                depth -= 1
                if depth == 0:
                    break
            k += 1
        k = code.find("{", k)
        if k < 0:
            continue
        body_start = k + 1
        depth = 1
        k = body_start
        labels = []  # (pos_inicio_label, pos_fin_label)
        while k < len(code) and depth:
            c = code[k]
            if c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    break
            elif depth == 1 and (code.startswith("case", k) or code.startswith("default", k)) \
                    and not code[k - 1].isalnum() and not code[k - 1] == "_":
                word = "case" if code.startswith("case", k) else "default"
                after = code[k + len(word)]
                if not (after.isalnum() or after == "_"):
                    colon = k
                    # dos puntos del label, sin confundir con ?: ternarios ni "->"
                    j = k + len(word)
                    pd = 0
                    while j < len(code):
                        if code[j] in "([":
                            pd += 1
                        elif code[j] in ")]":
                            pd -= 1
                        elif code[j] == "-" and code[j + 1] == ">" and pd == 0:
                            j = -1
                            break
                        elif code[j] == ":" and pd == 0:
                            break
                        j += 1
                    if j > 0:
                        labels.append((k, j + 1))
                        k = j
            k += 1
        body_end = k
        for idx, (ls, le) in enumerate(labels[:-1]):
            seg = code[le:labels[idx + 1][0]]
            stripped = seg.strip()
            if not stripped:
                continue  # labels apilados: case a: case b:
            if terminates(stripped):
                continue
            line_no = code.count("\n", 0, ls) + 1
            out.append(Finding("caida", mod, jpath, line_no, raw_lines[line_no - 1],
                               f"Kotlin: {ac.rel(kpath)}"))


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--report", type=Path, required=True)
    args = ap.parse_args()

    findings: list[Finding] = []
    for mod, rel, j, k in ac.pairs():
        kotlin_checks(mod, k, findings)
        java_fallthrough(mod, j, k, findings)
    # ficheros Kotlin sin pareja Java (nuevos en la conversión)
    paired = {k for _, _, _, k in ac.pairs()}
    for mod, kroot in ac.KOTLIN_ROOTS.items():
        for k in sorted(kroot.rglob("*.kt")):
            if k not in paired:
                kotlin_checks(mod, k, findings)

    verdicts = ac.load_verdicts(VERDICTS)
    used = set()
    counts = Counter()
    pending = Counter()
    for f in findings:
        counts[f.check] += 1
        v = verdicts.get(f.key)
        f.verdict, f.note = v if v else ("", "")
        if v:
            used.add(f.key)
        elif f.check in BLOCKING:
            pending[f.check] += 1
    bad = [f for f in findings if f.verdict and f.verdict not in VALID]
    stale = sorted(set(verdicts) - used)

    def prio(f):
        return 0 if any(p in f.file for p in PRIORITY) else 1

    out = ["# S02 T2: trampas del playbook\n",
           "Generado por `tools/audit/traps.py`; veredictos en `tools/audit/traps-verdicts.tsv`. "
           f"Java de referencia: 1.8.102 (`{ac.JAVA_REF}`, desde el S07).\n",
           "| Comprobación | Hallazgos | Sin veredicto | Bloquea |", "| --- | --- | --- | --- |"]
    for c in ("split-regex", "caida", "return-lambda", "cast", "cierre", "split-vacios", "equals"):
        out.append(f"| {c} | {counts[c]} | {pending[c] if c in BLOCKING else '-'} | "
                   f"{'sí' if c in BLOCKING else 'no (informativa)'} |")
    out.append(f"\nVeredictos que ya no casan con nada: {len(stale)}.\n")
    for c in ("split-regex", "caida", "return-lambda", "cast", "cierre", "equals"):
        rows = sorted((f for f in findings if f.check == c), key=lambda f: (prio(f), f.file, f.line))
        out.append(f"## {c}\n")
        if not rows:
            out.append("Sin hallazgos.\n")
            continue
        out.append("| Fichero:línea | Código | Detalle | Veredicto | Nota |\n| --- | --- | --- | --- | --- |")
        for f in rows:
            out.append(f"| `{f.file}:{f.line}` | `{ac.md_escape(f.code[:140])}` | {ac.md_escape(f.extra)} | "
                       f"{f.verdict or ('**PENDIENTE**' if c in BLOCKING else '')} | {ac.md_escape(f.note)} |")
        out.append("")
    sv = [f for f in findings if f.check == "split-vacios"]
    by_file = Counter(f.file for f in sv)
    out.append("## split-vacios (informativa)\n")
    out.append("`split` de Kotlin que conserva vacíos finales. Solo cambia el resultado si la "
               "entrada acaba en separador y el código mira el tamaño o el último elemento. "
               "Revisados con veredicto los de los ficheros prioritarios.\n")
    out.append("| Fichero | Hallazgos | Con veredicto |\n| --- | --- | --- |")
    for file, n in sorted(by_file.items(), key=lambda x: (-x[1], x[0])):
        nv = sum(1 for f in sv if f.file == file and f.verdict)
        out.append(f"| `{file}` | {n} | {nv} |")
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text("\n".join(out) + "\n", encoding="utf-8")

    summary = " ".join(f"{c}={counts[c]}" for c in sorted(counts))
    print(f"{summary} | pendientes={sum(pending.values())} {dict(pending)} invalidos={len(bad)} sobrantes={len(stale)}")
    return 1 if pending or bad else 0


if __name__ == "__main__":
    sys.exit(main())
