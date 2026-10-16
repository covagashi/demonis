"""Combate en equipo (sprint S04b): Ougi se une al combate de Mully contra dos Tofus.

Mully genera dos Tofus en la casilla 172 del mapa 4 y los ataca; Ougi, en el mismo mapa, se une
durante la colocación con GA903<id>;<idDeMully> (Fight.joinFight). Mully juega con
smoke_fight.play_fight y Ougi pasa sus turnos en otro hilo. Comprueba:
- Ougi entra en el combate (GJK para Ougi y su alta en el equipo de Mully);
- el GE trae a los dos jugadores como ganadores y a los dos Tofus como perdedores;
- la experiencia actual del GE de cada uno es la de antes más la ganada (con Ougi, nivel 200,
  en el grupo los Tofus no dan experiencia y el campo viene vacío).

Variables: DLOGIN_HOST, DLOGIN_PORT.
"""
import os
import sys
import threading

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import MapGrid, admin, login_and_enter, wait_for
from smoke_fight import ensure_alive, fighter_rows, leave_fight, play_fight, spawn_and_attack

HERE = os.path.dirname(os.path.abspath(__file__))
MAP4 = MapGrid.load(os.path.join(HERE, "map4.json"))
LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
MULLY, OUGI = 30, 36
START_CELL, OUGI_CELL = 172, 186


def xp_of(pkts):
    for p in reversed(pkts):
        if p.startswith("As"):
            return int(p[2:].split("|")[0].split(",")[0])
    return None


def enter(account, char_id, name, cell):
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST, account=account, password=account,
                            char_id=char_id, name=name)
    if leave_fight(g, gi):
        g.send("GI")
        gi = g.drain(3)
    ensure_alive(g, {MULLY: "Mully", OUGI: "Ougi"}[char_id])
    xp = xp_of(g.as_burst + gi)
    admin(g, "TP 4 %d" % cell, 3)
    g.send("GI")
    g.drain(2)
    return g, xp


def ougi_turns(g, out):
    """Pasa cada turno de Ougi hasta el GE."""
    while True:
        p, got = wait_for(g, lambda q: q.startswith("GE") or q.startswith("GTS%d|" % OUGI), 120)
        out += got
        if p is None or p.startswith("GE"):
            return
        g.send("Gt")


def main():
    gm, xp_m = enter("sl1", MULLY, "mully", START_CELL)
    go, xp_o = enter("sl2", OUGI, "ougi", OUGI_CELL)
    go.quiet = True

    seen = []
    spawn_and_attack(gm, START_CELL, "98,1,2;98,1,2", seen)
    go.send("GA903%d;%d" % (MULLY, MULLY))
    hit, got = wait_for(go, lambda p: p.startswith("GJK"), 8)
    assert hit, "Ougi no entra en el combate de Mully: %s" % [p[:30] for p in got]
    go_seen = list(got)
    seen += gm.drain(2)
    assert any(p.startswith("GM|+") and ";%d;" % OUGI in p for p in seen), \
        "Mully no ve a Ougi en su equipo"
    go.send("GR1")
    t = threading.Thread(target=ougi_turns, args=(go, go_seen), daemon=True)
    t.start()
    obs = play_fight(gm, MULLY, MAP4, seen, pass_turns=1)
    t.join(60)
    assert obs["ge"], "el combate no termina"
    rows = fighter_rows(obs["ge"])
    for pid, xp0 in ((MULLY, xp_m), (OUGI, xp_o)):
        row = rows.get(pid)
        assert row and row[0] == "2", "%d no figura como ganador: %s" % (pid, row)
        # Con Ougi (nivel 200) en el grupo los Tofus no dan experiencia: el campo viene vacío. Si
        # viene, la experiencia actual del GE tiene que cuadrar.
        won = int(row[9]) if len(row) > 9 and row[9].isdigit() else 0
        assert xp0 is None or int(row[7]) == xp0 + won, \
            "%d: experiencia GE %s, esperaba %s + %d" % (pid, row[7], xp0, won)
    assert sum(1 for fid, f in rows.items() if fid < 0 and f[0] == "0") == 2, "Tofus: %s" % rows
    print("PASS: team fight (Mully+Ougi vs 2 tofus, xp '%s'/'%s')" % (rows[MULLY][9], rows[OUGI][9]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
