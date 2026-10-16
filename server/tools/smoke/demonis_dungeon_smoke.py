"""Mazmorra (sprint S04b): primera sala del Donjon des Tofus y paso a la segunda.

Mapa 9521: grupo fijo de 8 Tofus (monstruo 43, nivel 2) en la casilla 214 (`mobgroups_fix`,
Donjon "Tofu", Salle 1). Al ganar, `endfight_action` (fighttype 4, acción 0) lleva a 9523,436.
Comprueba:
- el grupo fijo está en el GM de la sala y se puede atacar (GJK);
- el combate termina con Mully ganador y los ocho Tofus muertos (GA;103);
- la acción de fin de combate teletransporta a la sala 2 (GDM|9523 tras el GI que sigue al GE).

Si el grupo no está (reaparece a los 30 s de un combate anterior) espera hasta 45 s.
Variables: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import MapGrid, admin, login_and_enter, wait_for
from smoke_fight import energy_in, ensure_alive, fighter_rows, leave_fight, play_fight

HERE = os.path.dirname(os.path.abspath(__file__))
GRID = MapGrid.load(os.path.join(HERE, "map9521.json"))
LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
ME = int(os.environ.get("DCHAR", "30"))
NAME = os.environ.get("DNAME", "Mully")
ROOM1, GROUP_CELL, NEXT_ROOM = 9521, 214, 9523
START = 199  # vecina de la 214


def fixed_group(pkts):
    for p in pkts:
        if not p.startswith("GM|"):
            continue
        for part in p[3:].split("|"):
            f = part[1:].split(";")
            if part.startswith("+") and len(f) > 5 and f[0] == str(GROUP_CELL) and f[5] == "-3":
                return int(f[3])
    return None


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    if leave_fight(g, gi):
        print("salió de un combate anterior")
        g.send("GI")
        gi = g.drain(3)
    ensure_alive(g, NAME, energy_in(g.as_burst + gi))
    group = None
    deadline = time.time() + 45
    while group is None and time.time() < deadline:
        admin(g, "TP %d %d" % (ROOM1, START), 2)
        g.send("GI")
        group = fixed_group(g.drain(3))
        if group is None:
            time.sleep(5)
    assert group is not None, "sin grupo fijo en %d,%d" % (ROOM1, GROUP_CELL)

    seen = []
    g.send("YAM|%d" % group)
    hit, _ = wait_for(g, lambda p: p.startswith("GJK"), 8, seen)
    assert hit, "no empieza el combate de la sala 1"
    seen += g.drain(2)
    obs = play_fight(g, ME, GRID, seen, max_turns=60)
    assert len(obs["mobs"]) == 8, "esperaba 8 Tofus: %s" % obs["state"]
    assert obs["ge"], "el combate de la sala 1 no termina: %s" % [q[:60] for q in seen][-10:]
    rows = fighter_rows(obs["ge"])
    assert rows.get(ME, ["?"])[0] == "2", "Mully no gana la sala 1: %s" % rows.get(ME)
    assert obs["kills"] >= obs["mobs"], "faltan muertes: %s de %s" % (obs["kills"], obs["mobs"])

    g.drain(2)
    g.send("GI")  # el cliente lo manda al cerrar el GE; aplica la acción de fin de combate
    hit, got = wait_for(g, lambda p: p.startswith("GDM|"), 10)
    assert hit and hit.startswith("GDM|%d|" % NEXT_ROOM), \
        "no pasa a la sala 2 (GDM|%d): %s" % (NEXT_ROOM, [p[:30] for p in got])
    print("PASS: dungeon room 1 cleared (%d tofus, %d casts) -> room 2 (%d)"
          % (len(obs["mobs"]), obs["casts"], NEXT_ROOM))
    return 0


if __name__ == "__main__":
    sys.exit(main())
