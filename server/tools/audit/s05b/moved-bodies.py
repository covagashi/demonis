#!/usr/bin/env python3
"""Comprueba que partir `Player` (sprint S05b) no cambia ningún método.

Toma `Player.kt` del commit de partida (`e517ef3`) y lo compara con el `Player.kt` actual más las
extensiones de `game/src/client/Player?*.kt`:

- cada función del original está exactamente una vez (por nombre y parámetros) entre los dos;
- su texto es el mismo tras normalizar las transformaciones de `to-extension.py`: `fun Player.m`
  por `fun m`, `this@m` por `this@Player`, `@Synchronized` frente a `return synchronized(this) {`,
  la visibilidad y `@JvmField` en la declaración, y los espacios;
- no aparece ninguna función nueva salvo las de `moved-allow.tsv`.

Sale con 1 si queda alguna diferencia sin entrada en `moved-allow.tsv`. Con --diff la imprime.
"""

from __future__ import annotations

import difflib
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "s05"))
import kt_members as km  # noqa: E402

ac = km.ac
SERVER = ac.SERVER
# Clase comprobada: Player (S05b, por defecto, desde e517ef3) o Fight (S05c, --class Fight, desde 1a341ac).
CLASSES = {"Player": ("client", "e517ef3"), "Fight": ("fight", "1a341ac")}
CLS = "Player"
if len(sys.argv) > 2 and sys.argv[1] == "--class":
    CLS = sys.argv[2]
    del sys.argv[1:3]
PKG, BASE = CLASSES[CLS]
CDIR = SERVER / "game/src" / PKG
PLAYER = CDIR / f"{CLS}.kt"
ALLOW = Path(__file__).resolve().parent / "moved-allow.tsv"  # compartido por las dos clases
SYNC_OPEN = "return synchronized(this) {"


def normalize(text: str, name: str, synced: bool) -> str:
    t = text
    t = re.sub(r"\bfun\s+(<[^>]*>\s+)?" + CLS + r"\.", lambda g: "fun " + (g.group(1) or ""), t, count=1)
    t = re.sub(r"\bthis@" + re.escape(name) + r"\b", "this@" + CLS, t)
    t = re.sub(r"\b(private|public)\s+", "", t)
    t = re.sub(r"@JvmField\s+", "", t)
    lines = [ln.strip() for ln in t.split("\n") if ln.strip()]
    if synced and SYNC_OPEN in lines:
        i = lines.index(SYNC_OPEN)
        del lines[i]
        # la llave que cierra el synchronized es la penúltima línea
        if len(lines) >= 2 and lines[-2] == "}":
            del lines[-2]
    return "\n".join(lines)


def funs(src: str, cls: str | None) -> dict[tuple[str, str], list[tuple[str, bool]]]:
    if cls is None:
        src = "class TopLevel__ {\n" + src + "\n}\n"
        cls = "TopLevel__"
    out: dict[tuple[str, str], list[tuple[str, bool]]] = {}
    for m in km.members(src, cls):
        if m.kind == "fun":
            synced = "@Synchronized" in src[m.start:m.decl]
            out.setdefault((m.name, m.params), []).append((src[m.decl:m.end], synced))
    return out


def main() -> int:
    show = "--diff" in sys.argv
    orig = subprocess.run(["git", "-C", str(SERVER), "show", f"{BASE}:server/game/src/{PKG}/{CLS}.kt"],
                          check=True, capture_output=True, text=True).stdout
    before = funs(orig, CLS)
    after: dict[tuple[str, str], list[tuple[str, str]]] = {}
    for k, v in funs(PLAYER.read_text(encoding="utf-8"), CLS).items():
        after.setdefault(k, []).extend((CLS, t) for t, _ in v)
    for p in sorted(CDIR.glob(f"{CLS}[A-Z]*.kt")):
        for k, v in funs(p.read_text(encoding="utf-8"), None).items():
            after.setdefault(k, []).extend((p.stem, t) for t, _ in v if CLS + "." in t.split("(")[0])

    allow = {}
    if ALLOW.exists():
        for ln in ALLOW.read_text(encoding="utf-8").splitlines():
            if ln and not ln.startswith("#"):
                name, params, why = (ln.split("\t") + ["", ""])[:3]
                allow[(name, params)] = why
    bad = moved = 0
    for k, olds in before.items():
        news = after.get(k, [])
        if len(news) != len(olds):
            print(f"{k[0]}({k[1]}): {len(olds)} en el original, {len(news)} ahora")
            bad += 1
            continue
        for (old, synced), (where, new) in zip(olds, news):
            if where != CLS:
                moved += 1
            a = normalize(old, k[0], False).replace("@Synchronized\n", "")
            b = normalize(new, k[0], synced and where != CLS)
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
          f"{CLS}.kt: {PLAYER.read_text(encoding='utf-8').count(chr(10))} líneas, diferencias sin permiso: {bad}")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
