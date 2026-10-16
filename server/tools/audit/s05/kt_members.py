"""Miembros de una clase Kotlin (sprint S05): funciones y propiedades con su texto exacto.

Usa el lexer de `audit_common` (cadenas y comentarios enmascarados, misma longitud que el
fuente) para encontrar llaves y paréntesis sin que los de las cadenas cuenten.
"""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import audit_common as ac  # noqa: E402

DECL = re.compile(r"\b(fun|val|var)\s+(?:`[^`]+`\.|[A-Za-z_][\w.<>, ?]*\.)?([A-Za-z_]\w*)")
MODIFIERS = re.compile(r"^\s*((?:@\w+(?:\([^)]*\))?\s+|(?:private|public|protected|override|open|inline|const|lateinit)\s+)*)")


@dataclass
class Member:
    kind: str  # fun, val, var
    name: str
    start: int  # inicio de la primera línea (incluye KDoc y anotaciones previas)
    decl: int  # inicio de la línea de la declaración
    end: int  # posición tras el último carácter (incluye el salto de línea)
    params: str  # texto entre paréntesis (solo fun), sin espacios
    head: str  # línea de la declaración

    def text(self, src: str) -> str:
        return src[self.start:self.end]


def match_close(code: str, i: int, open_c: str, close_c: str) -> int:
    depth = 0
    n = len(code)
    while i < n:
        c = code[i]
        if c == open_c:
            depth += 1
        elif c == close_c:
            depth -= 1
            if depth == 0:
                return i
        i += 1
    raise ValueError(f"sin cierre para {open_c}")


def class_body(code: str, name: str) -> tuple[int, int]:
    m = re.search(r"^class\s+" + name + r"\b[^{]*\{", code, re.M)
    if not m:
        raise ValueError(f"no encuentro class {name}")
    o = m.end() - 1
    return o, match_close(code, o, "{", "}")


def members(src: str, cls: str) -> list[Member]:
    code = ac.lex(src, True).code
    o, c = class_body(code, cls)
    out: list[Member] = []
    i = o + 1
    while i < c:
        ch = code[i]
        if ch == "{":
            i = match_close(code, i, "{", "}") + 1
            continue
        m = DECL.match(code, i)
        if m and (i == 0 or not (code[i - 1].isalnum() or code[i - 1] in "_.")):
            kind, name = m.group(1), m.group(2)
            line_start = code.rfind("\n", 0, i) + 1
            j = m.end()
            params = ""
            if kind == "fun":
                p = code.index("(", j)
                pe = match_close(code, p, "(", ")")
                params = re.sub(r"\s+", "", src[p + 1:pe])
                j = pe + 1
            # cuerpo: '{' o '=' o getters en las líneas siguientes
            k = j
            end = None
            while k < c:
                if code[k] == "{":
                    end = match_close(code, k, "{", "}") + 1
                    break
                if code[k] == "=" and code[k + 1] != "=":
                    # expresión hasta fin de línea, con paréntesis/llaves equilibrados
                    q = k + 1
                    depth = 0
                    while q < c:
                        if code[q] in "({[":
                            depth += 1
                        elif code[q] in ")}]":
                            depth -= 1
                        elif code[q] == "\n" and depth == 0:
                            nxt = code[q + 1:q + 200].lstrip()
                            if not nxt.startswith(("+", ".", "?:", "&&", "||")) and not code[q - 1:q].strip().endswith(("+", "=", "(", ",")):
                                break
                        q += 1
                    end = q
                    break
                if code[k] == "\n":
                    nxt = code[k + 1:k + 200].lstrip()
                    if nxt.startswith(("get(", "set(", "get()", "@JvmName", "@get:")):
                        k += 1
                        continue
                    if kind != "fun" or not nxt.startswith(("{", "=")):
                        end = k
                        break
                k += 1
            if end is None:
                end = c
            # propiedad con getter en líneas siguientes
            if kind in ("val", "var"):
                while True:
                    nl = code.find("\n", end)
                    nxt_line = code[end + 1 if code[end:end + 1] == "\n" else end:code.find("\n", nl + 1) if nl >= 0 else c]
                    s = nxt_line.strip()
                    if s.startswith(("@JvmName", "get(", "get()", "set(", "@get:", "private set")):
                        e2 = code.find("\n", end + 1)
                        # getter con llaves
                        b = code.find("{", end + 1, e2) if e2 > 0 else -1
                        end = (match_close(code, b, "{", "}") + 1) if b >= 0 else e2
                        continue
                    break
            # incluir saltos de línea hasta el final de la línea
            nl = code.find("\n", end)
            end_line = nl + 1 if nl >= 0 else len(code)
            if code[end:nl].strip():
                end_line = end  # algo más en la misma línea (raro)
            # KDoc, comentarios y anotaciones previas
            start = line_start
            while start > o + 1:
                prev_start = src.rfind("\n", 0, start - 1) + 1
                prev = src[prev_start:start - 1].strip()
                if prev.endswith("*/") and not prev.startswith(("/*", "*")):
                    # cierre de un comentario de bloque: el trozo entero va con el miembro
                    open_at = src.rfind("/*", 0, start - 1)
                    start = src.rfind("\n", 0, open_at) + 1
                    continue
                if prev.startswith(("/**", "*", "//", "/*")) or prev.endswith("*/") \
                        or re.fullmatch(r"(@[\w:.]+(\([^)]*\))?\s*)+", prev):
                    start = prev_start
                else:
                    break
            out.append(Member(kind, name, start, line_start, end_line, params,
                              src[line_start:src.find("\n", line_start)]))
            i = end_line
            continue
        i += 1
    return out


def visibility(head: str) -> str:
    for v in ("private", "protected", "public"):
        if re.search(r"\b" + v + r"\b", head.split("fun")[0] if "fun" in head else head):
            return v
    return "public"
