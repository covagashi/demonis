#!/usr/bin/env python3
"""Resume el CSV de JaCoCo para las clases que reescribe S05 y lo compara con la línea base.

Uso: coverage_summary.py coverage.csv coverage-baseline.tsv [--update]
Sale con 1 si alguna fila baja más de 0,5 puntos respecto a la línea base. Si junto al CSV está el
XML de JaCoCo, lista además los métodos de GameClient, Fight y Player con más líneas sin cubrir:
es la lista de huecos que S05 tiene que cubrir antes de partir cada manejador.
"""
import csv
import re
import sys
from collections import defaultdict
from pathlib import Path

# (fila del informe, predicado sobre paquete y clase JaCoCo)
ROWS = [
    # S05 parte GameClient en game.handler.*: la fila suma las dos cosas para seguir comparable.
    ("game.GameClient", lambda p, c: (p == "game" and c.split(".")[0] == "GameClient") or p == "game.handler"),
    # S05c parte Fight en extensiones (fight/Fight<Tema>.kt, clases FightTurnsKt...): la fila las suma.
    ("fight.Fight", lambda p, c: p == "fight" and re.fullmatch(r"Fight([A-Z]\w*Kt)?", c.split(".")[0]) is not None),
    ("fight.Fighter", lambda p, c: p == "fight" and c.split(".")[0] == "Fighter"),
    # S05b parte Player en extensiones (client/Player<Tema>.kt, clases PlayerBankKt...): la fila las suma.
    ("client.Player", lambda p, c: p == "client" and c.split(".")[0].startswith("Player")),
    ("fight.ia.*", lambda p, c: p == "fight.ia" or p.startswith("fight.ia.")),
    ("fight.spells.*", lambda p, c: p.startswith("fight.spells")),
    ("job.*", lambda p, c: p == "job" or p.startswith("job.")),
    ("entity.mount.*", lambda p, c: p.startswith("entity.mount")),
    ("common.SocketManager", lambda p, c: p == "common" and c.split(".")[0] == "SocketManager"),
    ("common.Formulas", lambda p, c: p == "common" and c.split(".")[0] == "Formulas"),
    ("total game", lambda p, c: True),
]


def load(csv_path):
    acc = defaultdict(lambda: [0, 0])
    with open(csv_path, newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            for name, pred in ROWS:
                if pred(r["PACKAGE"], r["CLASS"]):
                    acc[name][0] += int(r["LINE_COVERED"])
                    acc[name][1] += int(r["LINE_MISSED"])
    return {n: (c, c + m) for n, (c, m) in acc.items()}


def worst_methods(xml_path, classes=("game/GameClient", "fight/Fight", "client/Player"), top=12):
    import xml.etree.ElementTree as ET
    tree = ET.parse(xml_path)
    for cls in tree.iter("class"):
        if cls.get("name") not in classes and not cls.get("name").startswith(("game/handler/", "client/Player")) and not re.fullmatch(r"fight/Fight[A-Z]\w*Kt", cls.get("name")):
            continue
        rows = []
        for m in cls.iter("method"):
            for c in m.findall("counter"):
                if c.get("type") == "LINE":
                    rows.append((int(c.get("missed")), int(c.get("covered")), m.get("name")))
        rows.sort(reverse=True)
        print("\n%s: métodos con más líneas sin cubrir (sin cubrir/cubiertas)" % cls.get("name"))
        print("  " + ", ".join("%s %d/%d" % (n, mi, co) for mi, co, n in rows[:top]))


def main():
    cur = load(sys.argv[1])
    base_path = Path(sys.argv[2])
    base = {}
    if base_path.exists():
        for line in base_path.read_text(encoding="utf-8").splitlines():
            if line and not line.startswith("#"):
                n, pct = line.split("\t")[:2]
                base[n] = float(pct)
    worse = []
    print(f"{'clase':24} {'líneas':>13} {'%':>6} {'base':>6}")
    for name, _ in ROWS:
        c, t = cur.get(name, (0, 0))
        pct = 100.0 * c / t if t else 0.0
        b = base.get(name)
        print(f"{name:24} {c:6d}/{t:6d} {pct:6.1f} {('' if b is None else f'{b:6.1f}')}")
        if b is not None and pct < b - 0.5:
            worse.append(name)
    if "--update" in sys.argv:
        out = ["# clase\t% líneas\tcubiertas\ttotal  (tools/smoke/coverage.sh --update)"]
        for name, _ in ROWS:
            c, t = cur.get(name, (0, 0))
            out.append(f"{name}\t{100.0 * c / t if t else 0.0:.1f}\t{c}\t{t}")
        base_path.write_text("\n".join(out) + "\n", encoding="utf-8")
        print(f"línea base actualizada: {base_path}")
    xml_path = Path(sys.argv[1]).with_name("coverage.xml")
    if xml_path.exists():
        worst_methods(xml_path)
    if worse:
        print("baja la cobertura en: " + ", ".join(worse))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
