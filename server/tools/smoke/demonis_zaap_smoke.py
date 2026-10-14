"""Demonis zaap smoke: open panel via interactive object -> teleport.

Locates the zaap machine (interactive object ids 7000/7026/7029/4287) in the
current map's mapData, opens the panel with GA500<cell>;114 (WC), then teleports
with WU<dest> and expects GDM on the destination map.

Positional: needs a zaap on the current map and no active fight (a fight is
surrendered first, which respawns at savepos anyway). Destination defaults to
951; the player's zaap list decides availability.
"""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, decrypt_map_data, cell_bytes, player_energy

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))
ZAAP_DEST = int(os.environ.get("DZAAP_DEST", "951"))
ZAAP_OBJECTS = {7000, 7026, 7029, 4287}
DB = os.environ.get("DDB_CONTAINER", "demonis-mariadb")


def sql(query):
    return subprocess.run(
        ["docker", "exec", DB, "mariadb", "-udemonis", "-pdemonis",
         "demonis_game", "-N", "-e", query],
        capture_output=True, text=True).stdout.strip()


def zaap_cell_of(map_id):
    """First cell holding a zaap interactive object, or None."""
    row = sql("SELECT mapData, `key` FROM maps WHERE id=%d" % map_id)
    if not row:
        return None
    dec = decrypt_map_data(*row.split("\t"))
    for i in range(len(dec) // 10):
        b = list(cell_bytes(dec, i))
        if (b[7] & 2):
            oid = ((b[0] & 2) << 12) + ((b[7] & 1) << 12) + (b[8] << 6) + b[9]
            if oid in ZAAP_OBJECTS:
                return i
    return None


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    if any(p.startswith("GJK") for p in gi):
        # Re-entered an active fight: surrender only lands on our next turn,
        # so keep passing until the server ends the fight (GE/GDM).
        print("in fight, surrendering first")
        left = False
        for _ in range(8):
            g.send("GQ")
            pkts = g.drain(15)
            gi = gi + pkts
            if any(p.startswith(("GE", "GDM")) for p in pkts):
                left = True
                if not any(p.startswith("GDM") for p in gi):
                    pkts = g.drain(10)  # respawn GDM trails the GE
                    gi = gi + pkts
                if any(p.startswith("GDM") for p in gi):
                    g.send("GI")
                    gi = gi + g.drain(3)
                break
            g.send("Gt")
            gi = gi + g.drain(8)
        if not left:
            print("SKIP: still inside an active fight after surrender")
            return 0

    energy = player_energy(g)
    if energy is not None and energy <= 0:
        print("SKIP: character is dead (energy %d) -- revive needed" % energy)
        return 0

    gdms = [p for p in gi if p.startswith("GDM|")]
    if not gdms:
        print("SKIP: no GDM seen")
        return 0
    cur_map = int(gdms[-1][4:].split("|")[0])
    cell = zaap_cell_of(cur_map)
    if cell is None:
        print("SKIP: map %d has no zaap object" % cur_map)
        return 0

    g.send("GA500%d;114" % cell)
    pkts = g.drain(5)
    print("after GA500:", [p[:40] for p in pkts][:4])
    if not any(p.startswith("WC") for p in pkts):
        pkts = g.drain(3)  # walk to the cell may have queued the action
    wc = next((p for p in pkts if p.startswith("WC")), None)
    assert wc, "zaap panel did not open (no WC)"

    # WC<curMap>|<destMap>;<cost>|... — pick a destination the player has.
    avail = {int(seg.split(";")[0]) for seg in wc.split("|")[1:] if seg}
    avail -= {cur_map}
    dest = ZAAP_DEST if ZAAP_DEST in avail else sorted(avail)[0]
    print("zaap on map %d cell %d -> dest %d" % (cur_map, cell, dest))

    g.send("WU%d" % dest)
    pkts = g.drain(5)
    print("after WU:", [p[:30] for p in pkts])
    assert any(p.startswith("GDM|%d" % dest) for p in pkts), \
        "no GDM for destination map %d" % dest
    print("PASS: zaap %d -> %d teleported" % (cur_map, dest))
    return 0


if __name__ == "__main__":
    sys.exit(main())
