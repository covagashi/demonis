"""Forjamagia moderna de Demonis (sprint S04b): una Rune Fo sobre unas botas de nivel 1.

Mully tiene Cordomago (oficio 62) con nivel alto. El taller de cordomago (objeto 7037) está en el
mapa 8731, casilla 356; la habilidad 163 forjamagia botas. El smoke:
- da unas Bottes du Petit Bouftou (297) y una Rune Fo (1519) (sin herramienta: `TOOLLESS`);
- abre el taller (GA500356;163 -> ECK3) y pide el estado (YFM|S): sesión, botas y runa listadas;
- intenta (YFM|C|<sesión>|1|<botas>|1519|0): estado "confirmed" con un resultado, la runa
  consumida y el objeto devuelto;
- cierra y destruye las botas.

Variables: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import json
import os
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import admin, console_text, login_and_enter, wait_for

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
ME = int(os.environ.get("DCHAR", "30"))
MAP, CELL, WORKSHOP, SKILL = 8731, 341, 356, 163
BOOTS, RUNE = 297, 1519


def new_guid(pkts, tpl):
    for p in pkts:
        if p.startswith("OAKO"):
            f = p[4:].split("~")
            if len(f) > 1 and int(f[1], 16) == tpl:
                return int(f[0], 16)
    oq = [p for p in pkts if p.startswith("OQ")]
    return int(oq[-1][2:].split("|")[0]) if oq else None


def yfm(pkt):
    return json.loads(urllib.parse.unquote(pkt[4:]))


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: Mully está en combate")
        return 0
    admin(g, "TP %d %d" % (MAP, CELL), 3)
    g.send("GI")
    g.drain(2)
    out = admin(g, "ITEM %d 1" % BOOTS, 2)
    boots = new_guid(out, BOOTS)
    out = admin(g, "ITEM %d 1" % RUNE, 2)
    assert boots and new_guid(out, RUNE), "ITEM no dio los objetos: %s" % console_text(out)

    g.send("GA500%d;%d" % (WORKSHOP, SKILL))
    hit, got = wait_for(g, lambda p: p.startswith("ECK"), 8)
    assert hit and hit.startswith("ECK3"), "el taller no abre (ECK3): %s" % [p[:40] for p in got]

    g.send("YFM|S")
    hit, _ = wait_for(g, lambda p: p.startswith("YFM|"), 5)
    assert hit, "sin estado YFM"
    st = yfm(hit)
    assert st.get("status") == "ready", "estado de la forjamagia: %s" % st
    assert any(e["guid"] == str(boots) for e in st["equipment"]), "las botas no salen en el taller"
    runes = {r["template"]: r for r in st["runes"]}
    assert RUNE in runes and runes[RUNE]["inventory"] >= 1, "la runa no sale en el taller: %s" % st["runes"]

    g.send("YFM|C|%s|%d|%d|%d|0" % (st["session"], st["seq"] + 1, boots, RUNE))
    hit, got = wait_for(g, lambda p: p.startswith("YFM|"), 8)
    assert hit, "sin respuesta al intento: %s" % [p[:40] for p in got]
    res = yfm(hit)
    assert res.get("status") == "confirmed", "intento de forjamagia: %s" % res
    assert res.get("outcome"), "sin resultado: %s" % res
    assert res["object"]["template"] == BOOTS, "el objeto devuelto no son las botas: %s" % res["object"]
    left = {r["template"]: r for r in res["runes"]}.get(RUNE, {"inventory": 0})["inventory"]
    assert left == runes[RUNE]["inventory"] - 1, "la runa no se consume: %s -> %s" % (runes[RUNE], left)

    g.send("EV")
    g.drain(1)
    g.send("Od%d|1" % int(res["object"]["guid"]))
    g.drain(2)
    print("PASS: modern FM (rune %d on boots %d -> %s, stats '%s')"
          % (RUNE, BOOTS, res["outcome"], res["object"]["stats"][:40]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
