"""Demonis guild smoke: login -> gI* info packets -> validate guild responses.

Mully belongs to guild "Full-Lunette" (visible as gS in the login burst).
Exercises the read-only guild handlers: members (gIM), general (gIG),
infos (gII), houses (gIH), collectors (gIB/gIT), mountparks (gIF).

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
    burst = getattr(g, "as_burst", []) + g.drain(1)
    gs = next((p for p in burst if p.startswith("gS")), None)
    if gs is None:
        print("SKIP: character has no guild")
        return 0
    print("guild:", gs[:60])

    seen = {}
    for sub in ("M", "G", "I", "H", "B", "F", "T"):
        g.send("gI" + sub)
        pkts = g.drain(2.5)
        mine = [p for p in pkts if p.startswith("gI" + sub)]
        seen[sub] = mine[0][:70] if mine else None
        print("gI%s ->" % sub, mine[0][:70] if mine else pkts[:3])

    # gIM (members) and gIG (general) must always answer for a real guild.
    assert seen["M"], "no guild members response"
    assert seen["G"], "no guild general response"
    print("PASS: guild info packets")
    return 0


if __name__ == "__main__":
    sys.exit(main())
