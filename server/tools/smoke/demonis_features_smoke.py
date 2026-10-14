"""Demonis custom-protocol smoke: read-only Y* branches.

Read-only requests; safe on any map/state:
- YDQ          -> dual-class state (YDC|<class>|<secondary>|<allowed>)
- YEQ          -> edge exits state   (YEM|<map>|<dir:cell,...>)
- YIS|1|<tpl>  -> item-set preview   (YIS|1|<id>|<tpl>|...)
- YHV|1|0      -> HDV sales history  (YHV|1|<id>|0|ok|... or unavailable)
- YPR|STATE    -> prestige state     (ZPR|...)
- YGA|view     -> gladiatrool state  (YGS|{...})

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

# template 2444 (Mully's boots) — exercises the pano lookup either way
CHECKS = [
    ("YDQ", "YDC"),
    ("YEQ", "YEM"),
    ("YIS|1|2444", "YIS"),
    ("YHV|1|0", "YHV"),
    ("YPR|STATE", "ZPR"),
    ("YGA|view", "YGS"),
]


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: inside an active fight")
        return 0

    ok = []
    for pkt, prefix in CHECKS:
        g.send(pkt)
        r = g.drain(2.5)
        got = [p for p in r if p.startswith(prefix)]
        if got:
            print(pkt, "->", got[0][:100])
            ok.append(prefix)
        else:
            print(pkt, "-> SILENCE", r[:3])

    # liveness probe: session must still answer after all Y* reads
    g.send("BD")
    assert any(p.startswith("BD") for p in g.drain(2)), "session dead after Y* reads"

    assert {"YDC", "YEM", "YIS", "YHV", "ZPR", "YGS"} <= set(ok), "missing: %s" % ok
    print("PASS: Demonis Y* protocols (%s)" % ", ".join(ok))
    return 0


if __name__ == "__main__":
    sys.exit(main())
