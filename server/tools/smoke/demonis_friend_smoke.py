"""Demonis friend-list smoke: FA<name> add -> FL list -> FO toggle -> FD del.

Friend add resolves by character name and requires the target online, so it
uses the same two accounts as the party smoke (sl1/Mully + sl2/Ougi).
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
BACCOUNT = os.environ.get("DBACCOUNT", "sl2")
BPASSWORD = os.environ.get("DBPASS", "sl2")
A_ID = int(os.environ.get("DCHAR_A", "30"))
# The friend-add path refuses staff members (groupe != player), and every
# fixture char on the test accounts is staff except Forge (groupe=-1).
B_ID = int(os.environ.get("DCHAR_B", "37"))
B_NAME = os.environ.get("DCHAR_B_NAME", "Forge")


def main():
    a, ai = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=A_ID)
    if any(p.startswith("GJK") for p in ai):
        print("SKIP: A inside an active fight")
        return 0
    b, bi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=BACCOUNT, password=BPASSWORD, char_id=B_ID)
    if any(p.startswith("GJK") for p in bi):
        print("SKIP: B inside an active fight")
        return 0

    # Add B as friend of A -> FAK (success) or FAEf (not found/offline).
    a.send("FA" + B_NAME)
    pkts = a.drain(4)
    print("after FA:", [p[:50] for p in pkts][:6])
    assert any(p.startswith("FA") and not p.startswith("FAEf") for p in pkts), \
        "friend add produced no FAK"

    # List -> FL echo containing the friend entry.
    a.send("FL")
    pkts = a.drain(4)
    print("FL ->", [p[:60] for p in pkts][:4])
    assert any(p.startswith("FL") for p in pkts), "no friend list"

    # Toggle online-visibility off then on -> BN acks.
    a.send("FO-")
    pkts = a.drain(3)
    assert any(p.startswith("BN") for p in pkts), "FO- no BN"
    a.send("FO+")
    pkts = a.drain(3)
    assert any(p.startswith("BN") for p in pkts), "FO+ no BN"

    # Remove -> FDK.
    a.send("FD" + B_NAME)
    pkts = a.drain(4)
    print("after FD:", [p[:50] for p in pkts][:6])
    assert any(p.startswith("FD") for p in pkts), "friend remove produced no FD"

    # Enemy list mirrors the friend protocol: iA add -> iL list -> iD remove.
    a.send("iA" + B_NAME)
    pkts = a.drain(4)
    print("after iA:", [p[:50] for p in pkts][:6])
    assert any(p.startswith("iA") and not p.startswith("iAE") for p in pkts), \
        "enemy add produced no iAK"
    a.send("iL")
    pkts = a.drain(4)
    print("iL ->", [p[:60] for p in pkts][:4])
    assert any(p.startswith("iL") for p in pkts), "no enemy list"
    a.send("iD" + B_NAME)
    pkts = a.drain(4)
    print("after iD:", [p[:50] for p in pkts][:6])
    assert any(p.startswith("iD") for p in pkts), "enemy remove produced no iD"

    print("PASS: friend + enemy add/list/toggle/remove")
    return 0


if __name__ == "__main__":
    sys.exit(main())
