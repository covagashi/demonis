#!/usr/bin/env python3
"""Pasa un campo de GameClient al manejador que es el único que lo usa (sprint S05).

Uso: own-state.py <Clase> <campo> [<campo>...]
Quita la declaración de GameClient.kt y cambia el acceso del manejador (`private var x: T get() =
client.x; set(v) {...}`) por un campo propio con el mismo inicializador. Falla si el campo aparece
en GameClient fuera de su declaración o en otro manejador.
"""
import re
import sys
from pathlib import Path

SERVER = Path(__file__).resolve().parents[3]
GC = SERVER / "game/src/game/GameClient.kt"
HDIR = SERVER / "game/src/game/handler"


def main():
    cls, fields = sys.argv[1], sys.argv[2:]
    gc = GC.read_text(encoding="utf-8")
    hp = HDIR / f"{cls}.kt"
    h = hp.read_text(encoding="utf-8")
    for f in fields:
        decl = re.search(r"^    (?:@JvmField )?(?:private )?(va[lr]) " + f + r"\b([^=\n]*)=(.*)\n", gc, re.M)
        if not decl or len(re.findall(r"\b" + f + r"\b", gc)) != 1:
            raise SystemExit(f"{f}: no está declarado una sola vez en GameClient o se usa allí")
        for o in HDIR.glob("*.kt"):
            if o != hp and re.search(r"\b" + f + r"\b", o.read_text(encoding="utf-8")):
                raise SystemExit(f"{f}: también lo usa {o.name}")
        acc = re.search(r"^    private va[lr] " + f + r": ([^=]+?) get\(\) = client\." + f + r".*\n", h, re.M)
        if not acc:
            raise SystemExit(f"{f}: {cls} no tiene el acceso")
        h = h[:acc.start()] + f"    private {decl.group(1)} {f}: {acc.group(1)} ={decl.group(3)}\n" + h[acc.end():]
        gc = gc[:decl.start()] + gc[decl.end():]
    hp.write_text(h, encoding="utf-8")
    GC.write_text(gc, encoding="utf-8")
    print(f"{cls}: {len(fields)} campos propios")


if __name__ == "__main__":
    main()
