#!/usr/bin/env python3
"""Comprueba que partir `GameClient` (sprint S05) no cambia ningún método.

Toma `GameClient.kt` del commit de partida (`7f74fde`) y lo compara con el `GameClient.kt` actual
más `game/src/game/handler/*.kt`:

- cada función del original está exactamente una vez (por nombre y parámetros) entre los dos;
- su texto es el mismo tras normalizar las sustituciones permitidas por la spec: `client.` y
  `client.<manejador>.` delante de una llamada, `this` -> `client`, `<manejador>.` en GameClient,
  la visibilidad y `@JvmField` en la declaración, y los espacios;
- no aparece ninguna función nueva salvo las de `moved-allow.tsv`.

Las diferencias aceptadas van en `moved-allow.tsv` (función, parámetros, motivo). Sale con 1 si
queda alguna sin permiso. Con --diff imprime las diferencias.
"""

from __future__ import annotations

import difflib
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import kt_members as km  # noqa: E402

ac = km.ac
SERVER = ac.SERVER
BASE = "7f74fde"
GC = SERVER / "game/src/game/GameClient.kt"
HDIR = SERVER / "game/src/game/handler"
ALLOW = Path(__file__).resolve().parent / "moved-allow.tsv"
FIELD = re.compile(r"@JvmField val (\w+) = (?:game\.handler\.)?(\w+)\(this\)")


def normalize(text: str, fields: list[str]) -> str:
    t = text
    for f in fields:
        t = re.sub(r"\bclient\." + f + r"\.", "", t)
        t = re.sub(r"(?<![\w.])" + f + r"\.", "", t)
        t = re.sub(r"\.\s*" + f + r"\.", ".", t)
    t = re.sub(r"\bclient\.", "", t)
    t = re.sub(r"\bthis@GameClient\b", "client", t)
    t = re.sub(r"\bthis\.", "", t)
    t = re.sub(r"\bthis\b", "client", t)
    t = re.sub(r"\b(private|public)\s+", "", t)
    t = re.sub(r"@JvmField\s+", "", t)
    return "\n".join(ln.strip() for ln in t.split("\n") if ln.strip())


def funs(src: str, cls: str) -> dict[tuple[str, str], list[str]]:
    out: dict[tuple[str, str], list[str]] = {}
    for m in km.members(src, cls):
        if m.kind == "fun":
            # el KDoc no cuenta: el traslado puede arrastrar el comentario de la sección anterior
            out.setdefault((m.name, m.params), []).append(src[m.decl:m.end])
    return out


def main() -> int:
    show = "--diff" in sys.argv
    orig = subprocess.run(["git", "-C", str(SERVER), "show", f"{BASE}:server/game/src/game/GameClient.kt"],
                          check=True, capture_output=True, text=True).stdout
    gc = GC.read_text(encoding="utf-8")
    fields = [f for f, _ in FIELD.findall(gc)]
    before = funs(orig, "GameClient")
    after: dict[tuple[str, str], list[tuple[str, str]]] = {}
    for k, v in funs(gc, "GameClient").items():
        after.setdefault(k, []).extend(("GameClient", t) for t in v)
    for p in sorted(HDIR.glob("*.kt")):
        src = p.read_text(encoding="utf-8")
        m = re.search(r"^class (\w+)\(private val client: GameClient\)", src, re.M)
        if not m:
            continue
        for k, v in funs(src, m.group(1)).items():
            after.setdefault(k, []).extend((m.group(1), t) for t in v)

    allow = {}
    if ALLOW.exists():
        for ln in ALLOW.read_text(encoding="utf-8").splitlines():
            if ln and not ln.startswith("#"):
                name, params, why = (ln.split("\t") + ["", ""])[:3]
                allow[(name, params)] = why
    bad = 0
    moved = 0
    for k, olds in before.items():
        news = after.get(k, [])
        if len(news) != len(olds):
            print(f"{k[0]}({k[1]}): {len(olds)} en el original, {len(news)} ahora")
            bad += 1
            continue
        for old, (where, new) in zip(olds, news):
            if where != "GameClient":
                moved += 1
            a, b = normalize(old, fields), normalize(new, fields)
            if a != b and k not in allow:
                bad += 1
                print(f"{k[0]} ({where}): cambia el cuerpo")
                if show:
                    sys.stdout.writelines(difflib.unified_diff(a.splitlines(True), b.splitlines(True), "original", where, n=1))
                    print()
    for k in after:
        if k not in before and k not in allow:
            bad += 1
            print(f"{k[0]}({k[1]}) en {after[k][0][0]}: función nueva sin entrada en {ALLOW.name}")
    print(f"funciones: {sum(len(v) for v in before.values())}, trasladadas: {moved}, "
          f"GameClient.kt: {gc.count(chr(10))} líneas, diferencias sin permiso: {bad}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
