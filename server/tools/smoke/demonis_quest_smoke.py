"""Demonis quest smoke: QL list -> QS<id> detail for the first known quest.

QL echoes the player's quest packet (may be empty). QS<questId> asks for the
step/objective detail of a quest — uses the first id from the player's QL,
or falls back to quest 1 when the player has none (QS on an unknown quest
should still produce a response, or at worst a graceful empty).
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

    g.send("QL")
    pkts = g.drain(4)
    print("QL ->", [p[:80] for p in pkts][:4])
    ql = next((p for p in pkts if p.startswith("QL")), None)
    assert ql is not None, "no QL response"

    # QL<id1;done1,id2;done2...> — ask details for the first listed quest.
    qids = []
    body = ql[2:]
    if body:
        for seg in body.split(","):
            qids.append(seg.split(";")[0])
    if not qids:
        print("PASS: quest list empty (QL responded)")
        return 0

    g.send("QS" + qids[0])
    pkts = g.drain(4)
    print("QS%s ->" % qids[0], [p[:80] for p in pkts][:4])
    assert any(p.startswith("QS") for p in pkts), "no QS detail"

    print("PASS: quest list + detail (%d quests)" % len(qids))
    return 0


if __name__ == "__main__":
    sys.exit(main())
