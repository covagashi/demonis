"""Tienda de PNJ (sprint S05): GameClient.buy y sell, ramas E con muchas líneas sin cubrir.

En el mapa 898 (casilla 182) está el PNJ de plantilla 59, que vende el objeto 454. El smoke:
- ER0|<actor>       -> ECK0|<actor> y EL con 454 en la lista
- EB454|3           -> EBK, el objeto entra (OAKO u OQ) y las kamas del As bajan 3 × precio
- EB999999|1        -> EBE (objeto que el PNJ no vende)
- ES<guid>|1        -> ESK y las kamas suben precio / 10
- ES<guid>|999      -> vende los dos que quedan (OR del objeto) y ESK; con el montón vacío sería ESE
- EV                -> EV; después, EB ya no compra nada

Termina sin ningún 454 en el inventario. Env: DLOGIN_HOST, DLOGIN_PORT.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import admin, login_and_enter, wait_for

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
MAP, CELL, NPC_TPL, ITEM = 898, 155, 59, 454


def kamas(pkts):
    ks = [int(p.split("|")[1]) for p in pkts if p.startswith("As") and p.count("|") > 2]
    return ks[-1] if ks else None


def npc_actor(pkts, tpl):
    for p in pkts:
        if p.startswith("GM|"):
            for actor in p[3:].split("|"):
                f = actor[1:].split(";")
                if len(f) > 5 and f[4] == str(tpl) and f[5] == "-4":
                    return int(f[3])
    return None


def ask(g, pkt, pred, seconds=4):
    g.send(pkt)
    hit, got = wait_for(g, pred, seconds)
    got += g.drain(0.8)
    return hit, got


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST, account="sl1", password="sl1", char_id=30)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: Mully está en combate")
        return 0
    admin(g, "TP %d %d" % (MAP, CELL), 3)
    g.send("GI")
    actor = npc_actor(g.drain(3), NPC_TPL)
    assert actor is not None, "no está el PNJ %d en el mapa %d" % (NPC_TPL, MAP)
    before = kamas(getattr(g, "as_burst", []) + gi)
    assert before is not None, "sin As al entrar"
    ok = []

    hit, got = ask(g, "ER0|%d" % actor, lambda p: p.startswith("EL"))
    assert "ECK0|%d" % actor in got, "sin ECK0: %s" % got
    assert hit and hit[2:].split(";")[0] == str(ITEM), "EL sin el objeto %d: %s" % (ITEM, got)
    ok.append("abrir")

    hit, got = ask(g, "EB%d|3" % ITEM, lambda p: p in ("EBK", "EBE"))
    assert hit == "EBK", "compra rechazada: %s" % got
    guid = None
    for p in got:
        if p.startswith("OQ"):
            guid = int(p[2:].split("|")[0])
        elif p.startswith("OAKO"):
            f = p[4:].split("~")
            if int(f[1], 16) == ITEM:
                guid = int(f[0], 16)
    assert guid is not None, "el objeto comprado no entra en el inventario: %s" % got
    after_buy = kamas(got)
    price = (before - after_buy) // 3
    assert price > 0 and before - after_buy == 3 * price, "kamas: %s -> %s" % (before, after_buy)
    ok.append("comprar(%d)" % price)

    hit, got = ask(g, "EB999999|1", lambda p: p in ("EBK", "EBE"))
    assert hit == "EBE", "comprar algo que no vende debía dar EBE: %s" % got
    ok.append("no-vende")

    hit, got = ask(g, "ES%d|1" % guid, lambda p: p == "ESK")
    assert hit, "venta rechazada: %s" % got
    after_sell = kamas(got)
    assert after_sell - after_buy == price // 10, "venta: %s -> %s (precio %d)" % (after_buy, after_sell, price)
    ok.append("vender")

    hit, got = ask(g, "ES%d|999" % guid, lambda p: p == "ESK")
    assert hit and "OR%d" % guid in got, "vender de más debía vender el montón entero: %s" % got
    ok.append("vender-todo")

    hit, got = ask(g, "EV", lambda p: p == "EV")
    assert hit, "sin EV: %s" % got
    hit, got = ask(g, "EB%d|1" % ITEM, lambda p: p in ("EBK", "EBE"), 2)
    assert hit is None and not any(p.startswith(("OQ", "OAKO")) for p in got), "compra fuera de la tienda: %s" % got
    ok.append("cerrar")

    print("PASS: tienda de PNJ (%s)" % ", ".join(ok))
    return 0


if __name__ == "__main__":
    sys.exit(main())
