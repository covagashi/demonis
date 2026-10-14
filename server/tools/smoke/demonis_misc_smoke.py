"""Demonis misc smoke: emote broadcast (eU) + stat boost (AB).

eU<emoteId> broadcasts eUK<playerId>;<emote> to the map (sender included).
AB<statId>|<points> spends capital — 11=vitalite. Both are single-session
and leave no lasting state beyond one stat point.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, player_energy

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: inside an active fight")
        return 0
    energy = player_energy(g)
    if energy is not None and energy <= 0:
        print("SKIP: character is dead (energy %d) -- revive needed" % energy)
        return 0

    g.send("eU2")
    pkts = g.drain(4)
    print("eU ->", [p[:40] for p in pkts][:4])
    assert any(p.startswith("eUK") for p in pkts), "no eUK emote broadcast"

    # Un-emote (same packet toggles off active emote id 2? no — emoteActive
    # resets when sending another eU). Just assert the broadcast happened.

    # AB11|1 = +1 vitalite — only when the char still has capital points
    # (As<xp>|<kamas>|<capital>|<spellPts>|...). No capital -> silent return.
    capital = 0
    for p in gi:
        if p.startswith("As"):
            f = p[2:].split("|")
            if len(f) > 2 and f[2].isdigit():
                capital = int(f[2])
    if capital > 0:
        g.send("AB11|1")
        pkts = g.drain(4)
        print("AB ->", [p[:60] for p in pkts][:4])
        assert any(p.startswith(("As", "AB", "Im")) for p in pkts), \
            "stat boost produced no echo"
    else:
        print("AB skipped: no capital left")

    # Spell boost round-trip: SB<id> upgrades (SUK<id>~<lvl>), SD restores.
    # Mully owns spell 390 (SL390~1~_ in login burst) and has spellboost pts.
    g.send("SB390")
    pkts = g.drain(4)
    print("SB ->", [p[:40] for p in pkts][:4])
    assert any(p.startswith("SUK390~") for p in pkts), "spell boost failed"
    g.send("SD390")
    pkts = g.drain(4)
    print("SD ->", [p[:40] for p in pkts][:4])
    assert any(p.startswith("SUK390~") for p in pkts), "spell downgrade failed"

    # Channel leave/rejoin -> cC echoes (# = global channel).
    g.send("cC-#")
    pkts = g.drain(3)
    assert any(p.startswith("cC") for p in pkts), "cC- no echo"
    g.send("cC+#")
    pkts = g.drain(3)
    assert any(p.startswith("cC") for p in pkts), "cC+ no echo"

    # Mount ride toggle -> Rr+/Rr- echo or a refusal (dead/energy/morph).
    g.send("Rr")
    pkts = g.drain(4)
    print("Rr ->", [p[:50] for p in pkts][:5])
    assert any(p.startswith(("Rr", "Rx", "Re", "GM", "Im")) for p in pkts), \
        "mount toggle produced no echo"
    # Restore: if we mounted, dismount; if we just dismounted, remount and
    # dismount again so the fixture ends unmounted either way.
    if any(p.startswith("Rr-") for p in pkts):
        g.send("Rr")
        pk = g.drain(4)
        assert any(p.startswith("Rr+") for p in pk), "remount produced no Rr+"
        pkts = pk
    if any(p.startswith("Rr+") for p in pkts):
        g.send("Rr")
        pk = g.drain(4)
        print("Rr#2 ->", [p[:40] for p in pk][:4])
        assert any(p.startswith("Rr-") for p in pk), "unmount produced no Rr-"

    print("PASS: emote + stat boost + channel + mount toggle")
    return 0


if __name__ == "__main__":
    sys.exit(main())
