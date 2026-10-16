#!/usr/bin/env python3
"""S04 T5: quita los `internal` (el playbook los veta: manglean los nombres JVM).

Cada declaración `internal` pasa a `private` si su nombre no aparece en ningún otro fichero del
módulo, y a pública si aparece. Con `--public FICHERO:LÍNEA...` fuerza público donde el
compilador ha rechazado el `private` (acceso desde otra clase del mismo fichero).

Uso: python3 tools/audit/s04/internal_vis.py [--public game/src/x.kt:12 ...]
"""

import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import audit_common as ac  # noqa: E402

SERVER = Path(__file__).resolve().parents[3]
DECL = re.compile(r"\binternal(\s+)(?=(?:lateinit\s+|open\s+|data\s+|enum\s+)*(var|val|fun|class|object|constructor|set)\b)")
NAME = re.compile(r"(?:var|val|fun|class|object)\s+(?:<[^>]*>\s*)?(?:[\w.]+\.)?(\w+)")


def main():
    force = set(a for a in sys.argv[1:] if a != "--public")
    for mod in ("game/src", "login/src"):
        files = sorted((SERVER / mod).rglob("*.kt"))
        codes = {f: ac.lex(f.read_text(encoding="utf-8"), kotlin=True).code for f in files}
        words = defaultdict(set)  # palabra -> ficheros donde aparece
        for f, code in codes.items():
            for w in set(re.findall(r"\w+", code)):
                words[w].add(f)
        for f, code in codes.items():
            if "internal" not in code:
                continue
            src = f.read_text(encoding="utf-8")
            edits = []
            for m in DECL.finditer(code):
                line = code.count("\n", 0, m.start()) + 1
                key = f"{f.relative_to(SERVER)}:{line}"
                kind = m.group(2)
                vis = "public"
                if kind == "set":
                    vis = "private"
                elif kind in ("var", "val", "fun", "class", "object"):
                    n = NAME.match(code, m.end() + code[m.end():].find(kind))
                    if n and words[n.group(1)] <= {f}:
                        vis = "private"
                if key in force:
                    vis = "public"
                new = "private" + m.group(1) if vis == "private" else ""
                edits.append((m.start(), m.end(), new))
                print(f"{key} {kind} -> {vis}")
            for a, b, t in sorted(edits, reverse=True):
                src = src[:a] + t + src[b:]
            # `private set` sobre una propiedad privada sobra; `public` vacío deja "  set" que es válido
            f.write_text(src, encoding="utf-8")


if __name__ == "__main__":
    main()
