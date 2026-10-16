#!/usr/bin/env python3
"""S04 T2: `println`, `System.out/err` y `printStackTrace()` a slf4j.

Por fichero tocado añade un logger privado de nivel superior (no cambia firmas públicas):

    private val log = LoggerFactory.getLogger("<paquete>.<Fichero>")

Sustituciones (solo en código; cadenas y comentarios se ignoran con el lexer de audit_common):

    X.printStackTrace()            -> log.error("Error en <función>", X)
    println(a) / print(a)          -> log.info(a)        (a empieza por literal de cadena)
                                   -> log.info("{}", a)  (cualquier otra expresión)
    System.out.println(a)          -> igual que println
    System.err.println(a)          -> log.error(...)
    println()                      -> se borra

Si el fichero ya usa el identificador `log`, el logger se llama `LOG`, y si también, `slf4jLog`.
El compilador valida el resultado.

Uso: python3 tools/audit/s04/to_slf4j.py [ficheros...]   (sin argumentos: game/src y login/src)
"""

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import audit_common as ac  # noqa: E402

SERVER = Path(__file__).resolve().parents[3]

CALL = re.compile(
    r"(?P<sys>System\.(?P<stream>out|err)\.)(?P<sfn>println|print)\s*\("
    r"|(?<![\w.])(?P<fn>println|print)\s*\("
    r"|(?P<recv>\b\w+)\.printStackTrace\s*\(\s*\)"
)
FUN = re.compile(r"\bfun\s+(?:<[^>]*>\s*)?(?:[\w.?<>]+\.)?(\w+)\s*\(")


def match_paren(code: str, i: int) -> int:
    """`code[i]` es '('; devuelve el índice del ')' que lo cierra."""
    depth = 0
    for k in range(i, len(code)):
        c = code[k]
        if c in "([{":
            depth += 1
        elif c in ")]}":
            depth -= 1
            if depth == 0:
                return k
    raise ValueError("paréntesis sin cerrar")


def enclosing_fun(code: str, pos: int) -> str | None:
    last = None
    for m in FUN.finditer(code, 0, pos):
        last = m.group(1)
    return last


def logger_name(path: Path, src: str) -> str:
    m = re.search(r"^\s*package\s+([\w.]+)", src, re.M)
    pkg = m.group(1) if m else ""
    return (pkg + "." if pkg else "") + path.stem


def pick_ident(code: str) -> str:
    for name in ("log", "LOG", "slf4jLog"):
        if not re.search(r"(?<![\w.])" + name + r"\b", code):
            return name
    raise RuntimeError("sin nombre libre")


def transform(path: Path) -> int:
    src = path.read_text(encoding="utf-8")
    code = ac.lex(src, kotlin=True).code
    edits = []  # (inicio, fin, texto)
    ident = pick_ident(code)
    for m in CALL.finditer(code):
        if m.group("recv"):
            fn = enclosing_fun(code, m.start())
            msg = f"Error en {fn}" if fn else "Error"
            edits.append((m.start(), m.end(), f'{ident}.error("{msg}", {m.group("recv")})'))
            continue
        # println / print, con o sin System.out|err
        start = m.start("sys") if m.group("sys") else m.start("fn")
        open_i = m.end() - 1
        close_i = match_paren(code, open_i)
        arg = src[open_i + 1:close_i].strip()
        level = "error" if m.group("stream") == "err" else "info"
        if not arg:
            # println() vacío: se borra la sentencia (y el ';' que la siga)
            end = close_i + 1
            if end < len(src) and src[end] == ";":
                end += 1
            edits.append((start, end, ""))
            continue
        masked_arg = code[open_i + 1:close_i].strip()
        # El lexer deja en blanco las cadenas: si el argumento empieza por blanco donde el
        # fuente tiene comillas, es un literal de cadena.
        is_str = arg.startswith('"') and not masked_arg.startswith('"')
        new_arg = arg if is_str else '"{}", ' + arg
        edits.append((start, close_i + 1, f"{ident}.{level}({new_arg})"))
    if not edits:
        return 0
    out = src
    for a, b, t in sorted(edits, reverse=True):
        out = out[:a] + t + out[b:]
    decl = f'private val {ident} = LoggerFactory.getLogger("{logger_name(path, src)}")\n'
    imp = "import org.slf4j.LoggerFactory\n"
    lines = out.split("\n")
    last_import = max((i for i, ln in enumerate(lines) if re.match(r"\s*import\s", ln)), default=None)
    if last_import is None:
        pkg = next((i for i, ln in enumerate(lines) if re.match(r"\s*package\s", ln)), -1)
        insert_at = pkg + 1
        block = ["", imp.rstrip()] if not re.search(r"^import org\.slf4j\.LoggerFactory\b", out, re.M) else []
    else:
        insert_at = last_import + 1
        block = [] if re.search(r"^import org\.slf4j\.LoggerFactory\b", out, re.M) else [imp.rstrip()]
    block += ["", decl.rstrip()]
    lines[insert_at:insert_at] = block
    path.write_text("\n".join(lines), encoding="utf-8")
    return len(edits)


def main():
    files = [Path(a) for a in sys.argv[1:]] or sorted(
        p for d in ("game/src", "login/src") for p in (SERVER / d).rglob("*.kt"))
    total = 0
    for f in files:
        n = transform(f)
        if n:
            print(f"{n:4d} {f.relative_to(SERVER) if f.is_absolute() else f}")
            total += n
    print(f"total {total}")


if __name__ == "__main__":
    main()
