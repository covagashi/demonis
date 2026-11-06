"""Derrota en combate (sprint S04b).

Mully baja su vida al 1 % (LIFE 1), genera tres Bouftous en su casilla del mapa 4 y los ataca sin
defenderse: solo pasa turno. Comprueba:
- el GE con Mully perdedor (0) y los Bouftous ganadores (2);
- la pérdida de energía: Im034;<pérdida> y el As con esa energía de menos;
- la reaparición en el punto de guardado (GDM tras el GI que el cliente manda al cerrar el GE).
Al final devuelve la energía perdida (ENERGIE) y la vida (LIFE 100).

Variables: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import admin, console_text, login_and_enter, wait_for
from smoke_fight import energy_in, ensure_alive, fighter_rows, leave_fight, spawn_and_attack

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
ME = int(os.environ.get("DCHAR", "30"))
NAME = os.environ.get("DNAME", "Mully")
START_CELL = 172


def energy_of(pkts):
    for p in reversed(pkts):
        if p.startswith("As"):
            try:
                return int(p.split("|")[6].split(",")[0])
            except (IndexError, ValueError):
                return None
    return None


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    if leave_fight(g, gi):
        print("salió de un combate anterior")
        g.send("GI")
        gi = g.drain(3)
    energy0 = energy_of(ensure_alive(g, NAME, energy_in(g.as_burst + gi)))
    assert energy0 is not None and energy0 > 0, "energía de partida: %s" % energy0

    admin(g, "TP 4 %d" % START_CELL, 3)
    g.send("GI")
    g.drain(2)
    out = admin(g, "LIFE 1", 2)
    seen = []
    print("consola:", console_text(out) + spawn_and_attack(g, START_CELL, "101,9,15;101,9,15;101,9,15", seen))
    g.send("GR1")
    ge = None
    for _ in range(30):
        p, got = wait_for(g, lambda q: q.startswith("GE") or q.startswith("GTS%d|" % ME), 25, seen)
        if p is None:
            break
        if p.startswith("GE"):
            ge = p
            break
        g.send("Gt")
    assert ge, "Mully no pierde en 30 turnos: %s" % [q[:60] for q in seen][-10:]
    rows = fighter_rows(ge)
    assert rows.get(ME, ["?"])[0] == "0", "Mully no figura como perdedor: %s" % rows.get(ME)
    assert any(fid < 0 and f[0] == "2" for fid, f in rows.items()), "sin monstruos ganadores: %s" % rows

    after = g.drain(3)
    lost = next((int(p[6:]) for p in seen + after if p.startswith("Im034;")), None)
    assert lost is not None and lost > 0, "la derrota no avisa de pérdida de energía (Im034)"
    # La reaparición es la acción de fin de combate: se aplica con el GI del cliente tras el GE.
    g.send("GI")
    hit, got = wait_for(g, lambda p: p.startswith("GDM|"), 8)
    assert hit, "no reaparece (sin GDM tras el GI): %s" % [p[:30] for p in got]
    gdm = [hit]
    g.send("GI")  # información del mapa de reaparición
    got += g.drain(3)
    # Sonda: ENERGIE suma 0 y su mensaje dice la energía actual ("Has fijado la energía de Mully a
    # <energía>." desde el sprint 46): se toma el último número.
    probe = console_text(admin(g, "ENERGIE 0 %s" % NAME, 2))
    energy1 = next((int(re.findall(r"\d+", t)[-1]) for t in probe if "energía" in t and re.search(r"\d", t)), None)
    assert energy1 == energy0 - lost, "energía antes %s, perdida %s, después %s" % (energy0, lost, energy1)
    admin(g, "ENERGIE %d %s" % (energy0 - energy1, NAME), 2)
    admin(g, "LIFE 100", 2)
    print("PASS: fight lost (energy %d -> %d, respawn %s)" % (energy0, energy1, gdm[-1][:20]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
