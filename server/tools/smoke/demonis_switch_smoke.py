"""Demonis character-switch smoke: HS -> switch ticket -> #S login fast-path.

The 1.43.7 client can swap character without retyping credentials:
the game session answers "HS<ticket>" and drops; the login server then
accepts "#S" + <ticket> straight into SERVER state (skipping account and
password). This exercises handleCharacterSwitch, the exchange "WS" hop and
PacketHandler.handleSwitchTicket end-to-end.

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import Conn, login_and_enter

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

    # HS -> "HS<ticket>" reply, then the session must close
    g.send("HS")
    ticket = None
    end = time.time() + 6
    while time.time() < end:
        p = g.recv_pkt(2)
        if p is None:
            break
        if p.startswith("HS"):
            ticket = p[2:]
    assert ticket, "no HS<ticket> reply"

    # back to the login server: version, then "#S" arms the ticket fast-path
    lg = Conn(LOGIN_HOST, LOGIN_PORT, "switch:login")
    lg.quiet = True
    for _ in range(8):
        if (lg.recv_pkt() or "").startswith("HC"):
            break
    lg.send("1.43.7")
    lg.drain(1)
    lg.send("#S")
    lg.send(ticket)
    lg.drain(1)

    # SERVER state already: Ax -> server list, AX<id> -> AYK game ticket
    lg.send("Ax")
    servers = lg.drain(2)
    assert any(p.startswith("Ax") for p in servers), "no Ax list: %s" % servers
    lg.send("AX2")
    ayk = lg.recv_pkt(4)
    assert ayk and ayk.startswith("AYK"), "no AYK via switch ticket: %s" % ayk
    lg.s.close()

    print("PASS: character switch (HS + #S ticket -> AYK)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
