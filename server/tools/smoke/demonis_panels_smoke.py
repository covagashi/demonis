"""Demonis panels smoke: conquest info, document close, house panel close.

Read-only / close-only packets, safe on any map:
- Cb (conquest balance), CB (aligned bonus), CWJ/CWV (world prisms),
  CIJ (prism join info)
- dV (document close)
- hV (house buy panel close), hG (house info — may answer hG-/hG+)

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter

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

    seen = set()
    # Conquest info panel
    for pkt in ("Cb", "CB", "CWJ", "CWV", "CIJ"):
        g.send(pkt)
        for p in g.drain(2.5):
            if p.startswith(pkt[:2]):
                seen.add(pkt[:2])
                print(pkt, "->", p[:60])
    # Document close + house panel close
    g.send("dV")
    if any(p.startswith("dV") for p in g.drain(2)):
        seen.add("dV")
        print("dV -> dV")
    g.send("hV")
    g.drain(1)

    assert {"Cb", "CB", "CW", "CI"} <= seen, "missing conquest responses: %s" % seen
    assert "dV" in seen, "no dV echo"
    print("PASS: conquest + document panels")
    return 0


if __name__ == "__main__":
    sys.exit(main())
