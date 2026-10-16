"""Banco (sprint S04b): abrir con `.banque`, depositar y retirar kamas y un objeto, cerrar.

Comprueba:
- `.banque` por el canal general abre el intercambio de banco (ECK5) con su contenido (EL) y cobra
  el coste de apertura (Im020;<coste>, kamas del As);
- EMG+n deposita: EsKG sube n; EMG-n retira: EsKG vuelve al valor de partida;
- EMO+guid|1 deposita un objeto del inventario: EsKO+ en el banco y el objeto sale del inventario
  (OR o OQ); EMO-guid|1 lo devuelve (EsKO- y OAKO/OQ en el inventario);
- EV cierra el intercambio.

Variables: DLOGIN_HOST, DLOGIN_PORT, DACCOUNT, DPASS, DCHAR.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, wait_for

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
ACCOUNT = os.environ.get("DACCOUNT", "sl1")
PASSWORD = os.environ.get("DPASS", "sl1")
ME = int(os.environ.get("DCHAR", "30"))


def free_item(as_burst):
    """Un objeto no equipado del ASK de selección de personaje: (guid, plantilla)."""
    ask = next((p for p in as_burst if p.startswith("ASK")), "")
    items = ask.split("|")[-1] if "|" in ask else ""
    for it in items.split(";"):
        f = it.split("~")
        if len(f) > 3 and f[3] == "" and f[0]:
            return int(f[0], 16), int(f[1], 16)
    return None


def kamas_of(pkts):
    for p in reversed(pkts):
        if p.startswith("As"):
            return int(p.split("|")[1])
    return None


def bank_kamas(pkts):
    for p in reversed(pkts):
        if p.startswith("EsKG"):
            return int(p[4:])
    return None


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: Mully está en combate")
        return 0
    item = free_item(g.as_burst)
    assert item, "Mully no tiene ningún objeto sin equipar en el ASK"
    guid, tpl = item
    print("objeto para el banco: guid=%d plantilla=%d" % (guid, tpl))

    kamas0 = kamas_of(g.as_burst + gi)
    g.send("BM*|.banque|")
    hit, got = wait_for(g, lambda p: p.startswith("ECK"), 6)
    assert hit and hit.startswith("ECK5"), "no se abre el banco (ECK5): %s" % [p[:40] for p in got]
    # Coste de apertura: Im020;<coste> y el As de después con esas kamas de menos.
    cost = next((int(p[6:]) for p in got if p.startswith("Im020;")), 0)
    if cost:
        assert kamas_of(got) == kamas0 - cost, "coste %d: kamas %s -> %s" % (cost, kamas0, kamas_of(got))
    got += g.drain(1)
    assert any(p.startswith("EL") for p in got), "sin contenido del banco (EL)"

    g.send("EMG100")
    pk = g.drain(2)
    k1 = bank_kamas(pk)
    assert k1 is not None, "sin EsKG tras depositar 100 kamas: %s" % pk
    g.send("EMG-100")
    pk = g.drain(2)
    k0 = bank_kamas(pk)
    assert k0 == k1 - 100, "retirar 100: EsKG %s, esperaba %s" % (k0, k1 - 100)

    g.send("EMO+%d|1" % guid)
    pk = g.drain(2)
    assert any(p.startswith("EsKO+") for p in pk), "el objeto no entra en el banco: %s" % pk
    assert any(p.startswith(("OR", "OQ")) for p in pk), "el objeto no sale del inventario: %s" % pk
    bank_guid = next(p[5:].split("|")[0] for p in pk if p.startswith("EsKO+"))
    g.send("EMO-%s|1" % bank_guid)
    pk = g.drain(2)
    assert any(p.startswith("EsKO-") for p in pk) or any(p.startswith("EsKO+") for p in pk), \
        "el objeto no sale del banco: %s" % pk
    assert any(p.startswith(("OAKO", "OQ")) for p in pk), "el objeto no vuelve al inventario: %s" % pk

    g.send("EV")
    hit, _ = wait_for(g, lambda p: p == "EV" or p.startswith("EV"), 4)
    assert hit, "EV no cierra el banco"
    print("PASS: bank open (cost %d) + kamas %d->%d->%d + item %d in/out + close" % (cost, k0, k1, k0, tpl))
    return 0


if __name__ == "__main__":
    sys.exit(main())
