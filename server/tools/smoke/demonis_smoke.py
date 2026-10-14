"""Demonis 1.43.7 smoke: login -> char select -> map entry -> GM actors.

Defaults: login sl1/sl1 on :1135, game via AYK redirect, char Mully (id 30).
Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, parse_gm_actors

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    my_cell, groups, npcs = parse_gm_actors(gi, char_id=CHAR_ID)
    print(f"my cell: {my_cell} | mob groups: {len(groups)} | npcs: {npcs}")
    assert my_cell >= 0, "no own actor position in GM"

    g.send("BM|smoke|hello from demonis smoke")
    g.drain(2)
    print("PASS: demonis login+enter+chat")
    return 0


if __name__ == "__main__":
    sys.exit(main())
