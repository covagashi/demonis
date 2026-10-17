"""Bucle de combate común a los smokes del S04b (combate completo y mazmorra).

play_fight juega con un Cra (Flecha Mágica, 161) contra monstruos débiles: en cada turno dispara
al monstruo vivo más cercano mientras el disparo haga algo (hasta tres veces) y, si no alcanza, da
un paso hacia él. Devuelve un resumen con el GE y lo observado de la IA.
"""
from dofus_proto import admin, cellcode, wait_for

SPELL = 161


def track(pkts, state, obs):
    """state {id: [casilla, vivo]} desde GIC/GTM/GA;103; obs: turnos y muertes vistos."""
    for p in pkts:
        if p.startswith("GIC"):
            for f in p[4:].split("|"):
                part = f.split(";")
                if len(part) > 1 and part[0].lstrip("-").isdigit():
                    state.setdefault(int(part[0]), [int(part[1]), True])[0] = int(part[1])
        elif p.startswith("GTM"):
            for f in p[4:].split("|"):
                part = f.split(";")
                if not part[0].lstrip("-").isdigit():
                    continue
                fid = int(part[0])
                if len(part) > 1 and part[1] == "1":
                    state.setdefault(fid, [-1, False])[1] = False
                elif len(part) > 5:
                    state[fid] = [int(part[5]), True]
        elif p.startswith("GA;103;"):
            dead = p.split(";")
            if len(dead) > 3 and dead[3].lstrip("-").isdigit():
                fid = int(dead[3])
                state.setdefault(fid, [-1, False])[1] = False
                obs["kills"].add(fid)
        elif p.startswith("GTS-"):
            obs["mob_turns"].add(int(p[3:].split("|")[0]))
        elif p.startswith(("GTF-", "GTR-")):
            obs["mob_ends"].add(int(p[3:].split("|")[0]))
        elif p.startswith("GE"):
            obs["ge"] = p


def play_fight(g, me, grid, seen, max_turns=40, pass_turns=0):
    """Desde el GJK ya recibido: listo (GR1), turnos hasta GE. Los primeros `pass_turns` turnos
    propios solo pasan, para que la IA juegue antes de que mueran sus monstruos. Devuelve obs."""
    g.send("GR1")
    start = g.drain(4)
    seen += start
    state = {}
    obs = {"kills": set(), "mob_turns": set(), "mob_ends": set(), "ge": None, "casts": 0,
           "mobs": set(), "state": state}
    track(seen, state, obs)
    obs["mobs"] = {f for f in state if f < 0}
    # El primer turno puede venir ya en la ráfaga de inicio.
    my_turn = any(q.startswith("GTS%d|" % me) for q in start)
    for _ in range(max_turns):
        if obs["ge"]:
            break
        if not my_turn:
            p, got = wait_for(g, lambda q: q.startswith("GE") or q.startswith("GTS%d|" % me), 90, seen)
            track(got, state, obs)
            if p is None or obs["ge"]:
                break
        my_turn = False
        if pass_turns > 0:
            pass_turns -= 1
            g.send("Gt")
            continue
        for _shot in range(3):
            mine = state[me][0]
            alive = [(grid.dist(mine, c), fid, c) for fid, (c, ok) in state.items()
                     if fid < 0 and ok and c >= 0]
            if not alive:
                break
            _, fid, target = min(alive)
            g.send("GA300%d;%d" % (SPELL, target))
            obs["casts"] += 1
            after = g.drain(2)
            seen += after
            track(after, state, obs)
            if obs["ge"]:
                break
            if any(q.startswith(("GA;300;%d;" % me, "GA;103;")) for q in after):
                continue
            # Sin efecto: fuera de alcance o sin línea de visión. Un paso hacia el objetivo.
            occupied = {c for c, ok in state.values() if ok}
            step = next((grid.step(mine, d) for d in "abcdefgh"
                         if grid.step(mine, d) >= 0 and grid.step(mine, d) not in occupied
                         and grid.dist(grid.step(mine, d), target) < grid.dist(mine, target)), None)
            if step is None:
                break
            g.send("GA001" + cellcode(mine) + cellcode(step))
            moved = g.drain(2)
            seen += moved
            track(moved, state, obs)
            state[me][0] = step
            # Desde la 1.8.102 la IA puede atacar y retirarse tras un aliado (sin línea de visión):
            # tras el paso se vuelve a intentar en el mismo turno en vez de pasarlo.
        if obs["ge"]:
            break
        g.send("Gt")
    return obs


def fighter_rows(ge):
    """{id: campos} de los luchadores del GE."""
    rows = {}
    for f in ge[2:].split("|")[3:]:
        part = f.split(";")
        if len(part) > 3 and part[1].lstrip("-").isdigit():
            rows[int(part[1])] = part
    return rows


def leave_fight(g, gi):
    """Si el personaje entra dentro de un combate (GJK en la entrada, p. ej. de una ejecución
    anterior cortada), se rinde: GQ en su turno hasta GE. Devuelve True si había combate."""
    if not any(p.startswith("GJK") for p in gi):
        return False
    for _ in range(12):
        g.send("GQ")
        pk = g.drain(6)
        if any(p.startswith("GE") for p in pk):
            g.drain(3)
            return True
        g.send("Gt")
        g.drain(4)
    raise AssertionError("no se pudo salir del combate en curso")


def spawn_and_attack(g, cell, group_data, seen, tries=4):
    """SPAWN group_data en la casilla del personaje (cell) y YAM inmediato al grupo. Los grupos
    generados no son fijos y pueden echar a andar antes del ataque: se reintenta. Devuelve los
    textos de consola; falla si no hay GJK."""
    texts = []
    for _ in range(tries):
        g.send("BASPAWN " + group_data)
        group = None
        hit, got = wait_for(g, lambda p: p.startswith("GM|+%d;" % cell) and ";-3;" in p, 3)
        if hit:
            group = int(hit[4:].split(";")[3])
            g.send("YAM|%d" % group)
            gjk, more = wait_for(g, lambda p: p.startswith("GJK"), 5, seen)
            got += more
            if gjk:
                texts += [p.split("||", 1)[1] for p in got if p.startswith("BAT")]
                return texts
        texts += [p.split("||", 1)[1] for p in got if p.startswith("BAT")]
    raise AssertionError("no empieza el combate contra %s: %s" % (group_data, texts))


def energy_in(pkts):
    """Energía del último As de la lista (campo 6: actual,máxima)."""
    for p in reversed(pkts):
        if p.startswith("As"):
            try:
                return int(p.split("|")[6].split(",")[0])
            except (IndexError, ValueError):
                return None
    return None


def ensure_alive(g, name, energy=None):
    """Fixture: deja al personaje vivo, con la energía al máximo y la vida al 100 %.

    Cada derrota cuesta energía (5 x nivel); con energía negativa el personaje queda en funeral
    (y el indicador de muerte se guarda aunque luego recupere energía), y con 0 es un fantasma: en
    los dos casos no puede combatir. Por eso se hace siempre el ciclo completo: GF (pasa a
    fantasma), RES (vuelve a la vida), ENERGIE (suma, tope 10000) y LIFE 100. `energy` se ignora;
    se mantiene por compatibilidad de llamada. Devuelve los paquetes de las dos últimas órdenes."""
    g.send("GF")
    g.drain(2)
    admin(g, "RES %s" % name, 2)
    out = admin(g, "ENERGIE 10000 %s" % name, 1)
    return out + admin(g, "LIFE 100", 1)
