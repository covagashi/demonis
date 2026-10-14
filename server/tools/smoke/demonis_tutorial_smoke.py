"""Demonis 1.43.7 smoke: tutorial T* packet guards.

A live tutorial needs the foire-aux-trolls NPC trigger (paid NPC action),
so this smoke covers the guard surface: T* packets sent WITHOUT an
IN_TUTORIAL exchange action must be ignored, and malformed T* packets
must not kill the session.

Defaults: login sl1/sl1 on :1135, char Mully (id 30).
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


def alive(g, tag):
    g.send("ping")
    pkts = g.drain(2)
    assert any(p.startswith("pong") for p in pkts), \
        "%s: session dead, got %s" % (tag, pkts)


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    g.quiet = True

    # T* packets without an IN_TUTORIAL exchange action -> ignored.
    for pkt in ("TV0|1|1", "TV2|10|3", "TC21|7001010000", "TA", "TF|x"):
        g.send(pkt)
    g.drain(2)
    alive(g, "post-guard")

    # Malformed T* packets: no parts, bad fields -> parse error logged,
    # session stays alive (GameHandler catches per-packet).
    for pkt in ("T", "TV", "TV|", "TV|x|y", "TVz|1|1"):
        g.send(pkt)
    g.drain(3)
    alive(g, "post-malformed")

    # A second ping after everything: exchange action still unset on the
    # server side means a fresh ER request behaves normally.
    g.send("ER1|999999")
    pkts = g.drain(2)
    assert any(p.startswith("ERE") for p in pkts), \
        "ER1 unknown id: expected ERE, got %s" % pkts

    print("PASS: tutorial T guards (ignored + malformed, session alive)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
