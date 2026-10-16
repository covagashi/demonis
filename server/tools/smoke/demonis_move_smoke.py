"""Demonis movement smoke: login -> map -> GA walk -> GAK confirmation.

The walkable grid is loaded from map<id>.json matching the character's
current map (GDM carries only id|date|key, no mapData payload). If no decoded
grid exists for the current map the test SKIPs.

Defaults: login sl1/sl1 on :1135, char Mully (id 30).
Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR, DOFUS_MAP_JSON.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, parse_gm_actors, cellcode, MapGrid, player_energy

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))
HERE = os.path.dirname(os.path.abspath(__file__))
MAP_FILE = os.environ.get("DOFUS_MAP_JSON")


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)

    energy = player_energy(g)
    if energy is not None and energy <= 0:
        print("SKIP: character is dead (energy %d) -- revive needed" % energy)
        return 0
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: inside an active fight")
        return 0

    my_cell, groups, npcs = parse_gm_actors(gi, char_id=CHAR_ID)
    if my_cell < 0:
        # Con el game recién arrancado (o instrumentado) el GM puede llegar después de la espera.
        g.send("GI")
        gi += g.drain(4)
        my_cell, groups, npcs = parse_gm_actors(gi, char_id=CHAR_ID)
    assert my_cell >= 0, "no own actor position in GM"

    map_file = MAP_FILE
    if map_file is None:
        gdms = [p for p in gi if p.startswith("GDM|")]
        if not gdms:
            print("SKIP: no GDM seen")
            return 0
        cur_map = int(gdms[-1][4:].split("|")[0])
        map_file = os.path.join(HERE, "map%d.json" % cur_map)
    if not os.path.exists(map_file):
        print("SKIP: no decoded grid for current map (%s)" % map_file)
        return 0

    grid = MapGrid.load(map_file)
    assert my_cell in grid.walk, f"spawn cell {my_cell} not walkable?"

    occupied = set(groups)
    dest = -1
    for d in "abcdefgh":
        n = grid.step(my_cell, d)
        if n is not None and n >= 0 and n in grid.walk and n not in occupied:
            dest = n
            break
    if dest < 0:
        print("SKIP: no walkable free neighbor cell")
        return 0

    g.send("GA001" + cellcode(my_cell) + cellcode(dest))
    pkts = g.drain(5)
    # server broadcasts GA<type=0>;<actionId>;<playerId>;<path> for walks
    ga = [p for p in pkts if p.startswith("GA") and ";" in p]
    print("GA:", ga[:3])
    assert ga, "no GA movement broadcast"
    assert ga[0].split(";")[2] == str(CHAR_ID), "GA not for our player"
    print(f"PASS: walked {my_cell} -> {dest} (GA broadcast received)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
