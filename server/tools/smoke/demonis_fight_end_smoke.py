"""Combate completo hasta las recompensas (sprint S04b).

Mully (Cra, nivel 133) va al mapa 4, genera dos Tofus de grado 1 (8 PV) en su casilla con el
comando de administración SPAWN, los ataca (YAM) y juega con smoke_fight.play_fight (pasa el
primer turno para que la IA de los Tofus juegue). Comprueba:

- la IA: cada Tofu vivo juega su turno (GTS de su id) y lo termina (GTF/GTR);
- la muerte de cada Tofu (GA;103;...);
- el fin GE: Mully ganador con experiencia mayor que 0 y los dos Tofus perdedores;
- que la experiencia actual del GE es la de antes del combate más la ganada.

Variables: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import MapGrid, admin, console_text, login_and_enter, wait_for
from smoke_fight import energy_in, ensure_alive, fighter_rows, leave_fight, play_fight, spawn_and_attack

HERE = os.path.dirname(os.path.abspath(__file__))
MAP4 = MapGrid.load(os.path.join(HERE, "map4.json"))
LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
ME = int(os.environ.get("DCHAR", "30"))
NAME = os.environ.get("DNAME", "Mully")
START_CELL = 172  # mapa 4, a 13 casillas del grupo fijo de la 267


def xp_of(pkts):
    for p in reversed(pkts):
        if p.startswith("As"):
            try:
                return int(p[2:].split("|")[0].split(",")[0])
            except ValueError:
                return None
    return None


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    if leave_fight(g, gi):
        print("salió de un combate anterior")
        g.send("GI")
        gi = g.drain(3)
    ensure_alive(g, NAME, energy_in(g.as_burst + gi))
    xp_before = xp_of(g.as_burst + gi)
    assert xp_before is not None, "sin As al entrar"

    out = admin(g, "TP 4 %d" % START_CELL, 3)
    g.send("GI")
    out += g.drain(3)
    seen = []
    print("consola:", console_text(out) + spawn_and_attack(g, START_CELL, "98,1,2;98,1,2", seen))
    seen += g.drain(2)
    obs = play_fight(g, ME, MAP4, seen, pass_turns=1)
    assert len(obs["mobs"]) == 2, "esperaba dos Tofus en la colocación: %s" % obs["state"]
    if not obs["ge"]:
        print("turn tail:", [q[:70] for q in seen][-15:])
        print("FAIL: el combate no termina")
        return 1
    print("GE:", obs["ge"][:200])
    rows = fighter_rows(obs["ge"])
    assert ME in rows and rows[ME][0] == "2", "Mully no figura como ganador: %s" % rows.get(ME)
    losers = [fid for fid, f in rows.items() if fid < 0 and f[0] == "0"]
    assert len(losers) == 2, "esperaba dos Tofus perdedores en el GE: %s" % rows
    # Ganador: <2>;id;nombre;nivel;?;muerto;xpMin;xpActual;xpMax;xpGanada;gremio;montura;botín;kamas
    me = rows[ME]
    xp_won = int(me[9]) if len(me) > 9 and me[9].isdigit() else None
    assert xp_won is not None and xp_won > 0, "sin experiencia ganada en el GE: %s" % me
    assert int(me[7]) == xp_before + xp_won, \
        "experiencia en el GE %s, esperaba %d + %d" % (me[7], xp_before, xp_won)
    assert all(rows[f][5] == "1" for f in losers), "algún Tofu no figura muerto en el GE: %s" % rows
    assert obs["kills"] >= obs["mobs"], "faltan GA;103: %s de %s" % (obs["kills"], obs["mobs"])
    assert obs["mob_turns"], "ningún Tofu jugó su turno (IA)"
    assert obs["mob_ends"] >= obs["mob_turns"], \
        "algún turno de IA no terminó: %s de %s" % (obs["mob_ends"], obs["mob_turns"])
    print("PASS: fight to the end (tofus=%d casts=%d ia_turns=%d xp=+%d)"
          % (len(obs["mobs"]), obs["casts"], len(obs["mob_turns"]), xp_won))
    return 0


if __name__ == "__main__":
    sys.exit(main())
