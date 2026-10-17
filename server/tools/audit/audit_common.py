"""Utilidades compartidas por literal-diff.py y traps.py (sprint S02).

Lexer mínimo de Java y Kotlin: separa comentarios, literales de cadena y de
carácter del resto del código. No es un parser; basta para extraer literales y
para buscar patrones en código sin que un comentario o una cadena den falsos
positivos.
"""

from __future__ import annotations

import csv
import os
import re
from dataclasses import dataclass
from pathlib import Path

SERVER = Path(__file__).resolve().parents[2]
REPO = SERVER.parent
# El port Kotlin sale de Demonis 1.8.60, pero desde el 15-oct-2026 `Demonis/` es la
# 1.8.102. La auditoría compara con el Java del que salió el port, que vive en el
# commit 39c3fe6. Por defecto se extrae solo a `build/java-ref-1.8.60/`; con
# DEMONIS_JAVA_REF=/ruta/Demonis se usa otra copia.
JAVA_REF_COMMIT = "39c3fe6"


def _java_ref() -> Path:
    env = os.environ.get("DEMONIS_JAVA_REF")
    if env:
        return Path(env)
    dest = SERVER / "build" / "java-ref-1.8.60"
    ref = dest / "Demonis"
    if not (ref / "02-game" / "src").is_dir():
        import subprocess
        dest.mkdir(parents=True, exist_ok=True)
        archive = subprocess.run(
            ["git", "-C", str(REPO), "archive", JAVA_REF_COMMIT,
             "Demonis/01-login/src", "Demonis/02-game/src"],
            check=True, capture_output=True).stdout
        subprocess.run(["tar", "-x", "-C", str(dest)], input=archive, check=True)
    return ref


JAVA_REF = _java_ref()
JAVA_ROOTS = {
    "game": JAVA_REF / "02-game" / "src",
    "login": JAVA_REF / "01-login" / "src",
}
KOTLIN_ROOTS = {
    "game": SERVER / "game" / "src",
    "login": SERVER / "login" / "src",
}


@dataclass
class Literal:
    value: str  # valor ya decodificado (escapes resueltos)
    line: int
    kind: str  # "str" o "char"


def pairs():
    """Pares (módulo, ruta relativa sin extensión, java Path, kotlin Path)."""
    out = []
    for mod, jroot in JAVA_ROOTS.items():
        kroot = KOTLIN_ROOTS[mod]
        for j in sorted(jroot.rglob("*.java")):
            rel = j.relative_to(jroot).with_suffix("")
            k = kroot / rel.with_suffix(".kt")
            out.append((mod, str(rel), j, k if k.exists() else None))
    return out


# Clases Java que S05, S05b y S05c partieron en varios ficheros Kotlin (directorio o patrón): el lado Kotlin es la suma.
SPLITS = {
    ("game", "game/GameClient"): ["game/handler"],
    ("game", "client/Player"): ["client/Player[A-Z]*.kt"],
    ("game", "fight/Fight"): ["fight/Fight[A-Z]*.kt"],
}


def kotlin_source(mod: str, rel: str, k: Path) -> str:
    """Fuente Kotlin de un par; si la clase se partió (S05, S05b, S05c), concatena sus trozos."""
    src = k.read_text(encoding="utf-8", errors="replace")
    for d in SPLITS.get((mod, rel), []):
        pattern = (KOTLIN_ROOTS[mod] / d) if d.endswith(".kt") else (KOTLIN_ROOTS[mod] / d / "*.kt")
        for p in sorted(pattern.parent.glob(pattern.name)):
            src += "\n" + p.read_text(encoding="utf-8", errors="replace")
    return src


_ESC = {"n": "\n", "t": "\t", "r": "\r", "b": "\b", "f": "\f", "0": "\0",
        "'": "'", '"': '"', "\\": "\\", "$": "$", "s": " "}


def _decode_escape(src: str, i: int) -> tuple[str, int]:
    """src[i] == '\\'. Devuelve (carácter, nuevo índice)."""
    c = src[i + 1] if i + 1 < len(src) else ""
    if c == "u":
        j = i + 2
        while j < len(src) and src[j] == "u":
            j += 1
        return chr(int(src[j:j + 4], 16)), j + 4
    if c.isdigit() and c in "01234567":  # octal Java
        j = i + 1
        while j < len(src) and j < i + 4 and src[j] in "01234567":
            j += 1
        return chr(int(src[i + 1:j], 8)), j
    return _ESC.get(c, "\\" + c), i + 2


class Lexed:
    """Resultado del lexer: literales y código con cadenas/comentarios en blanco."""

    def __init__(self):
        self.literals: list[Literal] = []
        self.masked: list[str] = []  # mismo tamaño que el fuente

    @property
    def code(self) -> str:
        return "".join(self.masked)


def _line_at(src: str, i: int, cache={}) -> int:  # noqa: B006 (caché por fuente)
    # Se guarda la cadena misma: un id() puede reutilizarse tras liberar la anterior.
    if cache.get("src") is not src:
        cache["src"] = src
        cache["nl"] = [m.start() for m in re.finditer("\n", src)]
    import bisect
    return bisect.bisect_right(cache["nl"], i - 1) + 1


def lex(src: str, kotlin: bool) -> Lexed:
    out = Lexed()
    n = len(src)
    i = 0

    def mask(a: int, b: int, keep_quotes=False):
        for k in range(a, b):
            ch = src[k]
            out.masked.append(ch if ch == "\n" else " ")

    # Pila de contextos para plantillas Kotlin: cada '${' abre un nivel de código
    # cuyo '}' de cierre devuelve a la cadena.
    def lex_string(i: int, raw: bool) -> int:
        """i apunta tras las comillas de apertura. Devuelve índice tras el cierre."""
        frag: list[str] = []
        frag_line = _line_at(src, i)
        quote = '"""' if raw else '"'

        def flush():
            if frag:
                out.literals.append(Literal("".join(frag), frag_line, "str"))
                frag.clear()

        while i < n:
            if src.startswith(quote, i) and not (raw and src.startswith('""""', i)):
                flush()
                if not frag and not out.literals or True:
                    pass
                return i + len(quote)
            c = src[i]
            if c == "\\" and not raw:
                ch, j = _decode_escape(src, i)
                frag.append(ch)
                mask(i, j)
                i = j
                continue
            if kotlin and c == "$" and i + 1 < n:
                nxt = src[i + 1]
                if nxt == "{":
                    flush()
                    out.masked.append(" ")
                    out.masked.append("{")
                    i = lex_code(i + 2, until_brace=True)
                    out.masked.append("}")
                    i += 1
                    frag_line = _line_at(src, i)
                    continue
                if nxt.isalpha() or nxt == "_" or nxt == "`":
                    flush()
                    j = i + 1
                    while j < n and (src[j].isalnum() or src[j] == "_"):
                        j += 1
                    # se deja el identificador visible en el código enmascarado
                    out.masked.append(" ")
                    out.masked.extend(src[i + 1:j])
                    i = j
                    frag_line = _line_at(src, i)
                    continue
            frag.append(c)
            out.masked.append("\n" if c == "\n" else " ")
            i += 1
        flush()
        return i

    def lex_code(i: int, until_brace: bool) -> int:
        depth = 0
        while i < n:
            c = src[i]
            if until_brace:
                if c == "{":
                    depth += 1
                elif c == "}":
                    if depth == 0:
                        return i
                    depth -= 1
            if src.startswith("//", i):
                j = src.find("\n", i)
                j = n if j < 0 else j
                mask(i, j)
                i = j
                continue
            if src.startswith("/*", i):
                # Kotlin anida comentarios de bloque; Java no.
                j = i + 2
                level = 1
                while j < n and level:
                    if kotlin and src.startswith("/*", j):
                        level += 1
                        j += 2
                    elif src.startswith("*/", j):
                        level -= 1
                        j += 2
                    else:
                        j += 1
                mask(i, j)
                i = j
                continue
            if src.startswith('"""', i):
                out.masked.append('"""')
                start = len(out.masked)
                i = lex_string(i + 3, raw=True)
                out.masked.append('"""')
                continue
            if c == '"':
                out.masked.append('"')
                i = lex_string(i + 1, raw=False)
                out.masked.append('"')
                continue
            if c == "'":
                # literal de carácter
                j = i + 1
                if j < n and src[j] == "\\":
                    ch, j = _decode_escape(src, j)
                else:
                    ch = src[j] if j < n else ""
                    j += 1
                if j < n and src[j] == "'":
                    out.literals.append(Literal(ch, _line_at(src, i), "char"))
                    out.masked.append("'")
                    mask(i + 1, j)
                    out.masked.append("'")
                    i = j + 1
                    continue
            out.masked.append(c)
            i += 1
        return i

    lex_code(0, until_brace=False)
    return out


def masked_lines(src: str, kotlin: bool) -> list[str]:
    return lex(src, kotlin).code.split("\n")


# --- veredictos -------------------------------------------------------------


def load_verdicts(path: Path) -> dict[tuple[str, ...], tuple[str, str]]:
    """TSV: clave... | veredicto | nota. Las claves dependen del script."""
    out = {}
    if not path.exists():
        return out
    with path.open(newline="", encoding="utf-8") as fh:
        for row in csv.reader(fh, delimiter="\t"):
            if not row or row[0].startswith("#"):
                continue
            *key, verdict, note = row
            out[tuple(key)] = (verdict, note)
    return out


def md_escape(s: str) -> str:
    s = s.replace("\\", "\\\\").replace("|", "\\|").replace("\n", "\\n").replace("\t", "\\t")
    s = s.replace("`", "'")
    return s


def rel(p: Path) -> str:
    return os.path.relpath(p, SERVER)
