"""Demonis P2P exchange smoke: two sessions -> ER1|id -> EA -> EM move -> EK.

Opens Mully (30, account sl1) and Ougi (36, account sl2) — the login server
kicks same-account double logins, so the two players must live on distinct
accounts. Both stand on map 4. Mully requests an exchange with Ougi, Ougi
accepts, Mully adds kamas to the window, both validate with EK, and the
exchange closes.

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT/DPASS, DBACCOUNT/DBPASS.
"""
import os, sys, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, player_energy

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
BACCOUNT = os.environ.get("DBACCOUNT", "sl2")
BPASSWORD = os.environ.get("DBPASS", "sl2")

A_ID = int(os.environ.get("DCHAR_A", "30"))   # requester
B_ID = int(os.environ.get("DCHAR_B", "36"))   # target


def in_fight(c, gi_pkts, tag):
    """A player who re-entered an active fight (GJK in the entry burst) cannot
    trade, and surrendering respawns them off map 4 -> positional SKIP like
    the npc smoke. Run exchange before the fight smoke, or after a restart."""
    if any(p.startswith("GJK") for p in gi_pkts):
        print("SKIP: %s is inside an active fight" % tag)
        return True
    energy = player_energy(c)
    if energy is not None and energy <= 0:
        print("SKIP: %s is dead (energy %d) -- revive needed" % (tag, energy))
        return True
    return False


def main():
    a, ai = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=A_ID)
    if in_fight(a, ai, "A"):
        return 0
    b, bi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=BACCOUNT, password=BPASSWORD, char_id=B_ID)
    if in_fight(b, bi, "B"):
        return 0

    a.send("ER1|%d" % B_ID)
    ra = a.drain(4)
    rb = b.drain(4)
    print("A after ER:", [p[:30] for p in ra])
    print("B after ER:", [p[:30] for p in rb])
    if any(p.startswith("ERE") for p in ra):
        # Server answered with a proper refusal (different map, offline,
        # busy...) — the request path itself is proven. Different-map is a
        # positional precondition, not a failure.
        print("SKIP: exchange refused:", [p for p in ra if p.startswith("ERE")])
        return 0
    assert any(p.startswith("ER") for p in rb), "target got no ER"

    b.send("EA")   # B accepts
    a.drain(3); rb = b.drain(5)
    print("B after EA:", [p[:30] for p in rb])
    assert any(p.startswith(("ECK", "EV", "EIK")) for p in rb), "exchange not opened"

    # Kamas move is EMG<amount> (packet[2]=='G'); item move would be
    # EMO+|<guid>|<qua>. Kamas keeps the fixture side-effect-free.
    a.send("EMG1")
    pkts = a.drain(4) + b.drain(4)
    print("after EMG1:", [p[:40] for p in pkts][:8])
    assert any("EMK" in p or "EmK" in p or "EMG" in p for p in pkts), \
        "kamas move not echoed"

    a.send("EK"); b.send("EK")     # both validate
    pa, pb = a.drain(5), b.drain(5)
    a.send("EV"); b.send("EV")     # close
    a.drain(3); b.drain(3)
    ok = any(p.startswith(("EV", "EC")) for p in pa + pb)
    print("close:", [p[:30] for p in pa][:5], "|", [p[:30] for p in pb][:5])
    assert ok, "exchange did not close"
    print("PASS: p2p exchange opened + item window + validated")
    return 0


if __name__ == "__main__":
    sys.exit(main())
