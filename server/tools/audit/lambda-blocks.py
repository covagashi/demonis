#!/usr/bin/env python3
"""Bloques `{ { ... } }` de la conversión (sprint S04b).

El conversor tradujo `case X: { ... }` de Java como `X -> { { ... } }`. En Kotlin la llave interior
es una lambda que nadie invoca: el cuerpo no se ejecuta y el compilador no avisa cuando es el valor
de una rama de `when`. Así se quedaron sin habilidades cinco oficios en `job/JobConstant.kt`.

Falla si en game/src o login/src hay una llave cuyo primer elemento es otra llave con contenido. Las
lambdas vacías `{ { } ...` que dejó el conversor no hacen nada y se toleran.

También falla con un bloque anónimo del Java convertido en llave suelta: una línea que empieza por `{`
justo detrás de `}` o `;`. En Kotlin es una lambda que nadie invoca (así se quedó sin `OM` el equipar de
`movementObject`, sprint 21 del cliente); hay que escribir `run { ... }`.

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
            for m in re.finditer(r"\{", code):
                start = src.rfind("\n", 0, m.start()) + 1
                if src[start:m.start()].strip():
                    continue
                j = m.start() - 1
                while j >= 0 and code[j].isspace():
                    j -= 1
                if j < 0 or code[j] not in "};":
                    continue
                depth = 0
                for k in range(m.start(), len(code)):
                    if code[k] == "{":
                        depth += 1
                    elif code[k] == "}":
                        depth -= 1
                        if depth == 0:
                            break
                if code[m.start() + 1:k].strip():
                    line = src.count("\n", 0, m.start()) + 1
                    print(f"{p.relative_to(SERVER)}:{line}: bloque suelto que no se ejecuta (usar run {{ }})")
                    bad += 1
    print(f"lambda-blocks: {bad} pendientes")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
