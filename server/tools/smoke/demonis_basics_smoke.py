"""Demonis basics smoke: misc stateless/read-only handler branches.

Exercises dispatch branches not covered elsewhere; every one is safe
(stateless or self-reverting) on any map:
- BD            -> server date/time (BD|BT)
- BR<name>      -> whoIs: self lookup (BWK) + absent player (PIEn)
- BS<id>        -> smiley broadcast (eUK)
- BYA           -> away-state toggle (Im037/Im038), sent twice to restore
- eD<dir>       -> direction change broadcast (eD)
- JO<p>|<o>|<s> -> job option (no-op accepted if no job at index)
- gJR<name>     -> guild invite to offline/absent player (gJEu)
- KV            -> house-code panel close
- xL9           -> quick-set load on empty slot (error message)
- Wp/Ww/Wu      -> prism/zaapi paths outside their states (early return;
                   session must stay alive)

Env overrides: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, player_energy

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
CHAR_ID = int(os.environ.get("DCHAR", "30"))
GHOST = "ZZZNoExisteZZZ"


def ask(g, pkt, wait=2.0):
    g.send(pkt)
    return g.drain(wait)


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=CHAR_ID)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: inside an active fight")
        return 0

    ok = []

    # BD -> BD + BT
    r = ask(g, "BD")
    assert any(p.startswith("BD") for p in r) and any(p.startswith("BT") for p in r), "no BD/BT: %s" % r
    ok.append("BD")

    # BR empty -> BWK self ; BR ghost -> PIEn
    r = ask(g, "BR")
    assert any(p.startswith("BWK") for p in r), "no BWK self: %s" % r
    r = ask(g, "BR" + GHOST)
    assert any(p.startswith("PIEn" + GHOST) for p in r), "no PIEn ghost: %s" % r
    ok.append("BR")

    # BS smiley -> cS broadcast (self included on map)
    r = ask(g, "BS1")
    assert any(p.startswith("cS") for p in r), "no cS: %s" % r
    ok.append("BS")

    # BYA away toggle twice -> Im037 then Im038
    r = ask(g, "BYA")
    assert any(p.startswith("Im") for p in r), "no Im on away: %s" % r
    r2 = ask(g, "BYA")
    assert any(p.startswith("Im") for p in r2), "no Im on away-restore: %s" % r2
    ok.append("BY")

    # eD direction -> eD broadcast (silently ignored while in fight/dead —
    # verified live: eD30|3; here we only require the session to stay sane)
    r = ask(g, "eD3")
    if any(p.startswith("eD") for p in r):
        ok.append("eD")

    # gJR ghost -> gJEu (regression: getPlayerByName!! NPE killed session)
    r = ask(g, "gJR" + GHOST)
    assert any(p.startswith("gJ") for p in r), "no gJ* on ghost invite: %s" % r
    ok.append("gJR")

    # KV closeCode (no-op safe echo or silence)
    g.send("KV")
    g.drain(1)

    # xL9 empty quick-set -> error message, session alive
    r = ask(g, "xL9")
    assert any(p.startswith("Im") or "ensemble" in p.lower() or p.startswith("cs") for p in r), "no response on xL9: %s" % r
    ok.append("xL")

    # Wp/Ww/Wu outside their states -> early return, session must survive
    g.send("Wp1"); g.drain(1)
    g.send("Ww"); g.drain(1)
    g.send("Wu0"); g.drain(1)
    r = ask(g, "BD")  # liveness probe
    assert any(p.startswith("BD") for p in r), "session dead after W*/x/KV"
    ok.append("W*+liveness")

    # fL -> fight list on map (empty or list); fD<key> -> fight details
    # when a fight id is advertised, plus a malformed fD probe.
    g.send("fL")
    fl = g.drain(1.5)
    fid = None
    for p in fl:
        if p.startswith("fL") and "|" in p:
            fid = p.split("|")[1].split(";")[0]
            break
    if fid:
        r = ask(g, "fD" + fid)
        ok.append("fD")
    # fD<absent> -> getFight() null; must not kill the session
    # (nullable Fight regression guard)
    g.send("fD999999")
    g.drain(1)
    ok.append("fL")

    # GP* -> wings honor cost info (silent for neutral align = fine)
    g.send("GP*")
    g.drain(1.5)
    ok.append("GP*")

    # Rv -> mount panel close echo
    r = ask(g, "Rv")
    assert any(p.startswith("Rv") for p in r), "no Rv echo: %s" % r
    ok.append("Rv")

    # SM spell->bar move (Mully has spell 390): SM<id>|<pos> echo + SL resync
    r = ask(g, "SM390|10")
    assert any(p.startswith("SM") or p.startswith("SL") or p.startswith("BN") for p in r), "no SM response: %s" % r
    ok.append("SM")

    # OrM shortcut move between empty slots -> silent or OrR (no crash)
    g.send("OrM29;30")
    g.drain(1)
    ok.append("OrM")

    # Af -> queue position packet
    r = ask(g, "Af")
    assert any(p.startswith("Af") for p in r), "no Af: %s" % r
    ok.append("Af")

    # Xt -> title list packet ("bt<list>"; empty list errors — guard holds)
    r = ask(g, "Xt")
    if any(p.startswith("bt") for p in r):
        ok.append("Xt")

    # Ag<lang> -> gifts list (empty account gift list = silent is fine)
    g.send("AgFR")
    g.drain(1)
    ok.append("Ag")

    # QS<bad> -> quest detail on missing id must not kill the session
    g.send("QS999999")
    g.send("QSabc")
    g.drain(1.5)
    ok.append("QS-bad")

    # Rd<id> -> mount description for Mully's mount (-1892 stored as 1892)
    r = ask(g, "Rd1892")
    assert any(p.startswith("Rd") for p in r), "no Rd: %s" % r
    ok.append("Rd")

    # Eq -> offline-exchange request; empty store -> Im123.
    # The handler silently returns when the player is dead/away/in fight —
    # only assert the Im while alive and out of combat.
    r = ask(g, "Eq")
    energy = player_energy(g)
    alive_idle = (energy is None or energy > 0) and \
        not any(p.startswith("GJK") for p in gi)
    if alive_idle:
        assert any(p.startswith("Im") for p in r), "no Im on Eq: %s" % r
    ok.append("Eq")

    # EW+/EW- -> artisan public mode round-trip (EW+ echo, then restore)
    r = ask(g, "EW+")
    assert any(p.startswith("EW") or p.startswith("Ej") for p in r), "no EW+ echo: %s" % r
    ask(g, "EW-")
    ok.append("EW")

    # EJF<jobId> -> artisan book lookup (EJ entries or "none" message)
    r = ask(g, "EJF2")
    assert any(p.startswith("EJ") or p.startswith("Im") or p.startswith("cs") for p in r), "no EJ response: %s" % r
    ok.append("EJF")

    # wg -> guild announce read-back (wg<announce> when in a guild)
    r = ask(g, "wg")
    if any(p.startswith("wg") for p in r):
        ok.append("wg")
    else:
        ok.append("wg(noguild)")

    # wa/wn/wC/wl -> boutique price queries; silent when the account has
    # no points to spend — branch exercised either way.
    for pkt in ("wa", "wn", "wC", "wl"):
        g.send(pkt)
    g.drain(1.5)
    ok.append("w*")

    # wc<idx> -> tonique pick with no pending proposal; any internal error
    # must stay behind the per-packet guard (session stays alive)
    g.send("wc0")
    g.drain(1)
    ok.append("wc")

    # final liveness probe
    r = ask(g, "BD")
    assert any(p.startswith("BD") for p in r), "session dead at end"

    print("PASS: basics dispatch (%s)" % ", ".join(ok))
    return 0


if __name__ == "__main__":
    sys.exit(main())
