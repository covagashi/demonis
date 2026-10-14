"""Demonis NPC dialog smoke: login -> map -> DC<npcActorId> -> DCK/quest packets.

NPCs are detected from the GM burst (-4 actor type). Default char is
sl1/Mully; the fixture savepos 7411 has NPCs, so this test naturally runs
when it lands there (e.g. after a fight surrender).

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, parse_gm_actors, player_energy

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
    energy = player_energy(g)
    if energy is not None and energy <= 0:
        print("SKIP: character is dead (energy %d) -- revive needed" % energy)
        return 0
    _, _, npcs = parse_gm_actors(gi, char_id=CHAR_ID)
    if not npcs:
        # Precondition: character must stand on a map with an NPC (e.g. 7423/524).
        print("SKIP: no npc on current map")
        return 0
    npc_actor = next(iter(npcs))
    print("npc actor:", npc_actor, "template:", npcs[npc_actor])

    g.send("DC%d" % npc_actor)
    pkts = g.drain(4)
    print("resp:", pkts[:4])
    ok = [p for p in pkts if p.startswith("DC") or p.startswith("DQ")]
    assert ok, "no dialog response"

    # Answer the dialog: DQ<questionId>|<ans1[,ans2..]> -> DR<qId>|<ans1>.
    dq = next((p for p in pkts if p.startswith("DQ")), None)
    answered = False
    if dq:
        qid, answers = dq[2:].split("|", 1)
        first = answers.split(";")[0].split(",")[0]
        if first and first != "-1":
            g.send("DR%s|%s" % (qid, first))
            rpkts = g.drain(4)
            print("DR resp:", [p[:60] for p in rpkts][:5])
            # A valid answer produces a follow-up DQ, a DV close, an Im notice,
            # a teleport (GDM/GM-), a quest packet, or silence if it ends silently.
            answered = any(p.startswith(("DQ", "DV", "Im", "GDM", "GM|", "Q")) or p == "DV"
                           for p in rpkts) or not rpkts
    g.send("DV")  # close dialog if still open
    g.drain(1)
    print("PASS: npc dialog opened%s" % (" + answered" if answered else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
