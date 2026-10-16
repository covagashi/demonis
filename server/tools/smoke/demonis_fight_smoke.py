"""Demonis fight smoke: login -> map 4 -> YAM|<groupId> -> fight packets.

Mully must stand adjacent to a mob group (map 4 has a fixed group on cell
267; position via UPDATE players SET map=4, cell=281 WHERE id=30 — zigzag
neighbours of 267 are 281/282/252/253, not 268). Requires a server restart
after the UPDATE since players stay cached in World after disconnect.
The Demonis client attacks groups with YAM|<id>; if already adjacent the
fight starts immediately (GJK/GTS/GTM + GA).

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, parse_gm_actors, cellcode, MapGrid, player_energy

MAP4 = MapGrid.load(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "map4.json"))

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))


def parse_fighter_cells(pkts):
    """GTM/GIC -> {fighterId: cellId}."""
    cells = {}
    for p in pkts:
        if p.startswith("GTM"):
            for f in p[4:].split("|"):
                part = f.split(";")
                if len(part) > 5:
                    try:
                        cells[int(part[0])] = int(part[5])
                    except ValueError:
                        pass
        elif p.startswith("GIC"):
            for f in p[4:].split("|"):
                part = f.split(";")
                if len(part) > 1:
                    try:
                        cells[int(part[0])] = int(part[1])
                    except ValueError:
                        pass
    return cells


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    seen = list(gi)
    energy = player_energy(g)
    if energy is not None and energy <= 0:
        print("SKIP: character is dead (energy %d) -- revive needed" % energy)
        return 0
    if any(p.startswith("GJK") for p in gi):
        # A previous run left us inside a live fight: rejoin it and play the
        # turn loop instead of surrendering (surrender respawns the char to
        # map 7411 and forces a repositioning restart for the next run).
        print("rejoining active fight")
        seen += g.drain(10)
    else:
        my_cell, groups, npcs = parse_gm_actors(gi, char_id=CHAR_ID)
        assert my_cell >= 0, "no own actor position in GM"
        print(f"my cell: {my_cell} | groups: {list(groups)} | npcs: {npcs}")
        if not groups:
            # Positional precondition: needs a live mob group on the current
            # map (map 4 fixed group at cell 267, neighbours 281/282/252/253).
            print("SKIP: no mob group on current map")
            return 0

        # GM mob-group entry: +cell;dir;starBonus;groupId;mobs;-3;...
        # El mapa 4 tiene además grupos aleatorios y su orden en el GM cambia en cada arranque: se
        # ataca el grupo adyacente (YAM solo arranca el combate a distancia <= 1).
        group_actor = None
        for p in gi:
            if not p.startswith("GM"):
                continue
            for part in p[3:].split("|"):
                if not part.startswith("+"):
                    continue
                f = part[1:].split(";")
                if len(f) > 5 and f[5] in ("-3",) and MAP4.dist(my_cell, int(f[0])) <= 1:
                    group_actor = int(f[3])
        print("group actor:", group_actor)
        if group_actor is None:
            print("SKIP: no attackable mob group on current map")
            return 0

        g.send("YAM|%d" % group_actor)
        pkts = g.drain(6)
        seen += pkts
        print("fight resp:", [p[:40] for p in pkts][:8])
        assert any(p.startswith("GJK") for p in pkts), "no GJK fight-join packet"

        # Placement-phase toggles (each sent twice -> net-zero change):
        # fS spectator lock, fN team lock, fH help flag; fP is party-only
        # and safely no-ops for a solo player.
        for pkt in ("fS", "fN", "fH", "fP", "fS", "fN", "fH"):
            g.send(pkt)
        tog = g.drain(3)
        print("fight toggles:", [p[:40] for p in tog][:6])
        seen += tog

        # placement -> ready (GR1 flag) -> fight start burst (FC/GS/GTL/GTS)
        g.send("GR1")
        start = g.drain(25)
        seen += start
        print("after GR1:", [p[:60] for p in start][:15])
        assert any(p.startswith(("GR1", "FC", "GS", "GTL", "GTS")) for p in start), \
            "no fight-start burst after ready"

    # Unified turn loop: wait for GTS<charId>, cast a self-buff, walk one
    # cell, pass with Gt. Works for fresh fights and rejoins alike.
    cells = parse_fighter_cells(seen)
    cast_done = move_done = turn_passed = False
    for _ in range(8):
        if not cast_done and CHAR_ID in cells and \
                any(p.startswith("GTS%d|" % CHAR_ID) or p == "GTS%d" % CHAR_ID
                    for p in seen):
            cast_done = True
            g.send("GA300390;%d" % cells[CHAR_ID])
            pk = g.drain(6)
            seen += pk
            print("after cast:", [p[:60] for p in pk][:8])
            cells.update(parse_fighter_cells(pk))
            cur_map = next((int(p[4:].split("|")[0]) for p in reversed(seen)
                            if p.startswith("GDM")), None)
            dest = next((MAP4.step(cells[CHAR_ID], d) for d in "abcdefgh"
                         if MAP4.step(cells[CHAR_ID], d) >= 0
                         and MAP4.step(cells[CHAR_ID], d) not in
                         set(cells.values())), None) if cur_map == 4 else None
            if dest:
                move_done = True
                g.send("GA001" + cellcode(cells[CHAR_ID]) + cellcode(dest))
                pk = g.drain(6)
                seen += pk
                print("after fight-move:", [p[:60] for p in pk][:8])
        g.send("Gt")
        pk = g.drain(10)
        seen += pk
        cells.update(parse_fighter_cells(pk))
        if any(p.startswith(("GTR%d" % CHAR_ID, "GTF%d" % CHAR_ID)) for p in pk):
            turn_passed = True
            break
    print("turn tail:", [p[:60] for p in seen][-12:])
    assert any(p.startswith(("GTS", "GA", "GIE", "GTL")) for p in seen), \
        "no fight activity observed"
    assert turn_passed or any(p.startswith("GA;300;") for p in seen), \
        "turn was never reached"

    # Best-effort cleanup: surrender so the next smoke doesn't rejoin a live
    # fight. The surrender lands on our next turn, so keep passing until GE.
    for _ in range(6):
        g.send("GQ")
        pk = g.drain(15)
        seen += pk
        if any(p.startswith(("GE", "GDM")) for p in pk):
            break
        g.send("Gt")
        seen += g.drain(8)
    print("PASS: fight active (cast=%s move=%s pass=%s)" %
          (cast_done, move_done, turn_passed))
    return 0


if __name__ == "__main__":
    sys.exit(main())
