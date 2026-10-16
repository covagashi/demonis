#!/usr/bin/env python3
"""Bloques `{ { ... } }` de la conversión (sprint S04b).

El conversor tradujo `case X: { ... }` de Java como `X -> { { ... } }`. En Kotlin la llave interior
es una lambda que nadie invoca: el cuerpo no se ejecuta y el compilador no avisa cuando es el valor
de una rama de `when`. Así se quedaron sin habilidades cinco oficios en `job/JobConstant.kt`.

Falla si en game/src o login/src hay una llave cuyo primer elemento es otra llave con contenido. Las
lambdas vacías `{ { } ...` que dejó el conversor no hacen nada y se toleran.

Uso: python3 tools/audit/lambda-blocks.py
"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_common as ac  # noqa: E402

SERVER = Path(__file__).resolve().parents[2]


def main():
    bad = 0
    for mod in ("game/src", "login/src"):
        for p in sorted((SERVER / mod).rglob("*.kt")):
            src = p.read_text(encoding="utf-8")
            code = ac.lex(src, kotlin=True).code
            for m in re.finditer(r"\{\s*\{", code):
                inner = m.end() - 1
                depth = 0
                for k in range(inner, len(code)):
                    if code[k] == "{":
                        depth += 1
                    elif code[k] == "}":
                        depth -= 1
                        if depth == 0:
                            break
                if code[inner + 1:k].strip():
                    line = src.count("\n", 0, m.start()) + 1
                    print(f"{p.relative_to(SERVER)}:{line}: bloque dentro de una lambda que no se ejecuta")
                    bad += 1
    print(f"lambda-blocks: {bad} pendientes")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
