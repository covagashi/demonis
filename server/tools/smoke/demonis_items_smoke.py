"""Demonis inventory smoke: equip -> unequip -> shortcut bar.

OM<guid>|<pos>|<qty>: equip boots (guid 379909, template 1624, type BOTTES)
at ITEM_POS_BOTTES=5, then unequip with pos -1. Then OrA adds the item to
the inventory shortcut bar (pos 12). All reversible — the fixture ends with
the item back in the bag.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))
BOOTS_GUID = os.environ.get("DITEM_GUID", "379909")
BOOTS_POS = int(os.environ.get("DITEM_POS", "5"))  # ITEM_POS_BOTTES


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: inside an active fight")
        return 0

    # Equip boots -> OM echo (movement confirm) + stat packets.
    g.send("OM%s|%d|1" % (BOOTS_GUID, BOOTS_POS))
    pkts = g.drain(4)
    print("equip:", [p[:40] for p in pkts][:6])
    assert any(p.startswith(("OM", "As", "ON")) for p in pkts), \
        "equip produced no echo"

    # Unequip back to the bag.
    g.send("OM%s|-1|1" % BOOTS_GUID)
    pkts = g.drain(4)
    print("unequip:", [p[:40] for p in pkts][:6])
    assert any(p.startswith(("OM", "As", "ON")) for p in pkts), \
        "unequip produced no echo"

    # Shortcut bar add -> OrA echo with template id.
    g.send("OrA12;" + BOOTS_GUID)
    pkts = g.drain(4)
    print("shortcut:", [p[:40] for p in pkts][:4])
    assert any(p.startswith("OrA12;") for p in pkts), "no OrA echo"

    # OU<guid> with no target — exercises useObject -> applyAction on an
    # item without use actions (must stay silent, not crash the session;
    # regression guard for the nullable-target fix).
    g.send("OU" + BOOTS_GUID)
    g.drain(2)
    g.send("BD")
    assert any(p.startswith("BD") for p in g.drain(3)), \
        "session dead after OU<no-target>"

    # Ol<guid> link -> "lié" then Ol again -> "délié" (self-reverting).
    g.send("Ol" + BOOTS_GUID)
    pkts = g.drain(3)
    assert any("objeto ha sido" in p for p in pkts), "no link message: %s" % pkts
    g.send("Ol" + BOOTS_GUID)
    pkts = g.drain(3)
    assert any("objeto ha sido" in p for p in pkts), "no unlink message: %s" % pkts

    print("PASS: item equip/unequip/shortcut/use/link")
    return 0


if __name__ == "__main__":
    sys.exit(main())
