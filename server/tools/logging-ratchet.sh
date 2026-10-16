#!/usr/bin/env bash
# Ratchet de logging (sprint S04): falla si vuelve a aparecer en game/src o login/src, fuera de
# comentarios y cadenas, alguna de estas formas:
#   println / print / System.out / System.err   -> usar un logger slf4j
#   x.printStackTrace()                          -> log.error("...", x)
#   java.util.logging                            -> slf4j
#   el modificador internal                      -> público o privado (MIGRATION.md)
# `printStackTrace(writer)` hacia un StringWriter está permitido: no escribe en la salida.
set -u
cd "$(dirname "$0")/.."
exec python3 - <<'PY'
import re, sys
from pathlib import Path
sys.path.insert(0, "tools/audit")
import audit_common as ac

RULES = [
    ("println/print", re.compile(r"(?<![\w.])(println|print)\s*\(")),
    ("System.out/err", re.compile(r"\bSystem\.(out|err)\b")),
    ("printStackTrace()", re.compile(r"\.printStackTrace\s*\(\s*\)")),
    ("java.util.logging", re.compile(r"\bjava\.util\.logging\b")),
    ("internal", re.compile(r"\binternal\s+(?=[a-z@])")),
]
bad = 0
for mod in ("game", "login"):
    n = 0
    for p in sorted(Path(mod, "src").rglob("*.kt")):
        src = p.read_text(encoding="utf-8")
        lines = src.split("\n")
        for i, line in enumerate(ac.lex(src, kotlin=True).code.split("\n")):
            for name, rx in RULES:
                if rx.search(line):
                    print(f"{p}:{i + 1}: {name}: {lines[i].strip()[:100]}")
                    n += 1
    print(f"{mod}: {n} incidencias de logging")
    bad += n
sys.exit(1 if bad else 0)
PY
