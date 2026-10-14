"""Demonis party smoke: PI<name> invite -> PA accept -> PW locate -> PV leave.

Group invites resolve by name (no same-map requirement), so the two test
accounts can sit on different maps. sl1/Mully invites sl2/Ougi.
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
B_ID = int(os.environ.get("DCHAR_B", "36"))
B_NAME = os.environ.get("DCHAR_B_NAME", "Ougi")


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

    a.send("PI" + B_NAME)
    rb = b.drain(4)
    print("B after PI:", [p[:40] for p in rb])
    assert any(p.startswith("PI") for p in rb), "target got no invitation"

    b.send("PA")
    pa, pb = a.drain(5), b.drain(5)
    both = pa + pb
    print("after PA:", [p[:30] for p in both][:8])
    assert any(p.startswith(("PCK", "PL", "PM")) for p in both), \
        "party not created"

    a.send("PW")           # where is the party
    pkts = a.drain(4)
    ih = [p for p in pkts if p.startswith("IH")]
    print("PW ->", ih[:1])
    assert ih and B_NAME in ih[0], "IH missing party member"

    # PF+<id> follow member -> PF+ echo (+ Im052 on target); PF- -> PF-
    a.send("PF+%d" % B_ID)
    pa, pb = a.drain(3), b.drain(3)
    assert any(p.startswith("PF+") for p in pa), "no PF+ echo: %s" % pa
    print("PF+ ->", [p[:25] for p in pa if p.startswith("PF")][:1])
    a.send("PF-%d" % B_ID)
    pa = a.drain(3)
    assert any(p.startswith("PF-") for p in pa), "no PF- echo: %s" % pa

    a.send("PV")           # leave party
    pa, pb = a.drain(4), b.drain(4)
    print("after PV:", [p[:30] for p in pa][:4], "|", [p[:30] for p in pb][:4])
    assert any(p.startswith(("PV", "PM", "PR")) for p in pa + pb), \
        "leave produced nothing"
    print("PASS: party invite/accept/locate/leave")
    return 0


if __name__ == "__main__":
    sys.exit(main())
