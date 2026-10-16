"""Oficio (sprint S04b): fabricar una Planche en Frêne (459) en la sierra del mapa 898.

Mully tiene leñador (oficio 2; en Demonis los oficios son permanentes). El smoke:
- le da 20 Bois de Frêne (303) con el comando ITEM (en Demonis los oficios no piden herramienta:
  `DemonisJobs.TOOLLESS`);
- lo lleva junto a la sierra (objeto 7003 en la casilla 168) y usa la habilidad 101 (Scier):
  ventana de taller ECK3;
- pone las 20 maderas (EMO+) y valida (EK): fabricación correcta EcK;459, la planche entra en el
  inventario (OAKO u OQ) y el oficio gana experiencia (JX);
- cierra (EV) y destruye la planche para dejar el inventario como estaba.

Variables: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import admin, console_text, login_and_enter, wait_for

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
ME = int(os.environ.get("DCHAR", "30"))
MAP, CELL, SAW, SKILL = 898, 155, 168, 101
WOOD, PLANK = 303, 459


def item_guid(pkts, tpl):
    """Guid (decimal) del objeto de plantilla tpl en OAKO; si se apiló, None (se usa OQ)."""
    for p in pkts:
        if p.startswith("OAKO"):
            f = p[4:].split("~")
            if len(f) > 1 and int(f[1], 16) == tpl:
                return int(f[0], 16)
    return None


def give(g, tpl, qty):
    """ITEM tpl qty: devuelve el guid del objeto nuevo o del montón donde se apiló."""
    out = admin(g, "ITEM %d %d" % (tpl, qty), 2)
    guid = item_guid(out, tpl)
    if guid is None:
        oq = [p for p in out if p.startswith("OQ")]
        assert oq, "ITEM %d no dio objeto: %s" % (tpl, console_text(out))
        guid = int(oq[-1][2:].split("|")[0])
    return guid


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: Mully está en combate")
        return 0
    admin(g, "TP %d %d" % (MAP, CELL), 3)
    g.send("GI")
    g.drain(2)

    wood = give(g, WOOD, 20)

    g.send("GA500%d;%d" % (SAW, SKILL))
    hit, got = wait_for(g, lambda p: p.startswith("ECK"), 8)
    assert hit and hit.startswith("ECK3"), "la sierra no abre el taller (ECK3): %s" % [p[:40] for p in got]

    g.send("EMO+%d|20" % wood)
    pk = g.drain(2)
    assert any(p.startswith("EMKO+%d|20" % wood) for p in pk), "las maderas no entran en el taller: %s" % pk

    g.send("EK")
    hit, got = wait_for(g, lambda p: p.startswith("Ec"), 6)
    got += g.drain(2)
    assert hit == "EcK;%d" % PLANK, "fabricación: %s" % hit
    plank = item_guid(got, PLANK)
    if plank is None:
        plank = next((int(p[2:].split("|")[0]) for p in got if p.startswith("OQ")), None)
    assert plank is not None, "la planche no llega al inventario: %s" % [p[:40] for p in got]
    assert any(p.startswith("JX") for p in got), "el oficio no gana experiencia (JX)"

    g.send("EV")
    g.drain(1)
    g.send("Od%d|1" % plank)
    g.drain(2)
    print("PASS: job craft (saw %d skill %d -> plank %d, JX)" % (SAW, SKILL, PLANK))
    return 0


if __name__ == "__main__":
    sys.exit(main())
