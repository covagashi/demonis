"""Demonis HDV (auction house) smoke — read-only.

mode.hdvGlobal=true so ER11 works from any map (World.getHdv(-1)).
Flow: ER11 (open buying) -> EHT<cat> (category templates) -> EHl<tpl>
(lines) -> EHP<tpl> (price stats) -> EHS<cat>|<tpl> (search) -> EV ->
ER10!! (open selling) -> EV.

No EHB (buy) / no selling of real items: read-only, idempotent.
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
    if any(p.startswith("As") for p in gi):
        as_pkt = [p for p in gi if p.startswith("As")][0]
        if len(as_pkt.split("|")) > 3 and as_pkt.split("|")[3].startswith("-"):
            print("SKIP: character is dead (negative energy)")
            return 0

    ok = []

    # --- Open HDV in buying mode ---
    g.send("ER11")
    resp = g.drain(3)
    eck = [p for p in resp if p.startswith("ECK11")]
    print("ER11 ->", [p[:70] for p in resp[:3]])
    if not eck:
        print("FAIL: no ECK11 (hdv open)")
        return 1
    ok.append("open-buy")
    cats = eck[0].split("|")[1].split(";")[1].split(",") if "|" in eck[0] else ["1"]

    # --- Browse a category: EHT<cat> -> EHL<cat>|<tpl;tpl;...> ---
    cat = cats[0]
    g.send("EHT" + cat)
    resp = g.drain(3)
    ehl = [p for p in resp if p.startswith("EHL")]
    print("EHT%s ->" % cat, [p[:70] for p in resp[:2]])
    if not ehl:
        print("FAIL: no EHL for category", cat)
        return 1
    ok.append("browse")
    templates = [t for t in ehl[0].split("|")[1].split(";") if t] if "|" in ehl[0] else []
    if not templates:
        print("FAIL: empty template list for category", cat)
        return 1
    tpl = templates[0]

    # --- Template lines: EHl<tpl> -> EHl<tpl>|<lines> or EHM-<tpl> ---
    g.send("EHl" + tpl)
    resp = g.drain(3)
    lines = [p for p in resp if p.startswith("EHl") or p.startswith("EHM")]
    print("EHl%s ->" % tpl, [p[:80] for p in resp[:2]])
    if not lines:
        print("FAIL: no EHl/EHM for template", tpl)
        return 1
    ok.append("lines")

    # --- Price stats: EHP<tpl> -> EHP<tpl>|... ---
    g.send("EHP" + tpl)
    resp = g.drain(3)
    ehp = [p for p in resp if p.startswith("EHP")]
    print("EHP%s ->" % tpl, [p[:70] for p in resp[:2]])
    if not ehp:
        print("FAIL: no EHP for template", tpl)
        return 1
    ok.append("prices")

    # --- Search: EHS<cat>|<tpl> -> EHSK (+ EHL/EHP/EHl burst) ---
    g.send("EHS%s|%s" % (cat, tpl))
    resp = g.drain(3)
    ehs = [p for p in resp if p.startswith("EHS")]
    print("EHS ->", [p[:60] for p in resp[:4]])
    if not any(p == "EHSK" for p in ehs):
        print("FAIL: no EHSK for search", cat, tpl)
        return 1
    ok.append("search")

    # --- Close, reopen in selling mode, close ---
    g.send("EV")
    g.drain(2)
    g.send("ER10!!")
    resp = g.drain(3)
    eck10 = [p for p in resp if p.startswith("ECK10")]
    print("ER10!! ->", [p[:60] for p in resp[:3]])
    if not eck10:
        print("FAIL: no ECK10 (hdv selling open)")
        return 1
    ok.append("open-sell")
    g.send("EV")
    g.drain(1)

    g.s.close()
    print("PASS: hdv (%s)" % ", ".join(ok))
    return 0


if __name__ == "__main__":
    sys.exit(main())
