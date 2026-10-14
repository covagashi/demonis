"""Demonis heroes smoke: YHQE1 opt-in -> YHT|<uuid>|read JSON snapshot.

The heroes API is a Demonis extension (single-session multi-character
control). `read` exercises the full player-state serializer (items, stats,
party, map) — a good regression surface for the Kotlin port.

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import json, os, sys, uuid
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
    g.send("YHQE1")
    corr = str(uuid.uuid4())
    g.send("YHT|%s|read" % corr)
    pkts = g.drain(6)
    print("resp:", [p[:80] for p in pkts][:6])
    reply = next((p for p in pkts if p.startswith("YHT|%s|" % corr)), None)
    assert reply, "no YHT read reply"
    payload = reply.split("|", 2)[2]
    snap = json.loads(payload)
    assert "error" not in snap, "server reported error: %s" % snap["error"]
    assert snap.get("name") and snap.get("hp") is not None, "thin snapshot"
    print("snapshot: name=%s hp=%s map=%s" %
          (snap.get("name"), snap.get("hp"), snap.get("map")))

    # read-only command surface: sets + consumables serializers
    for cmd in ("sets", "consumables"):
        corr = str(uuid.uuid4())
        g.send("YHT|%s|%s" % (corr, cmd))
        pkts = g.drain(5)
        reply = next((p for p in pkts if p.startswith("YHT|%s|" % corr)), None)
        assert reply, "no YHT %s reply" % cmd
        data = json.loads(reply.split("|", 2)[2])
        assert "error" not in data, "%s error: %s" % (cmd, data["error"])
        print("%s:" % cmd, str(data)[:80])

    # execute path: world-follow is socket-local and side-effect free
    corr = str(uuid.uuid4())
    g.send("YHT|%s|world-follow|1|1" % corr)
    pkts = g.drain(5)
    reply = next((p for p in pkts if p.startswith("YHT|%s|" % corr)), None)
    assert reply, "no YHT execute reply"
    data = json.loads(reply.split("|", 2)[2])
    assert data.get("status") in ("confirmed", "already"), "execute: %s" % data

    # quests journal read: YHT|<uuid>|quests|<token>|<page>; page 0 needs an
    # empty token, later pages reuse the returned token.
    corr = str(uuid.uuid4())
    g.send("YHT|%s|quests||0" % corr)
    pkts = g.drain(5)
    reply = next((p for p in pkts if p.startswith("YHT|%s|" % corr)), None)
    assert reply, "no YHT quests reply"
    data = json.loads(reply.split("|", 2)[2])
    assert "error" not in data, "quests error: %s" % data["error"]
    print("quests:", str(data)[:80])
    assert data.get("page") == 0 and "quests" in data, "bad journal: %s" % data
    if data.get("pages", 1) > 1:
        corr2 = str(uuid.uuid4())
        g.send("YHT|%s|quests|%s|1" % (corr2, data["token"]))
        pkts = g.drain(5)
        reply = next((p for p in pkts if p.startswith("YHT|%s|" % corr2)), None)
        assert reply, "no YHT quests page-2 reply"
        d2 = json.loads(reply.split("|", 2)[2])
        assert d2.get("page") == 1, "bad page 2: %s" % d2
    print("PASS: heroes api (read/sets/consumables/world-follow/quests)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
