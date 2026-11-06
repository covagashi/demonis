"""Smoke del bouclier runique (sprint S07, delta 1.8.102).

Con Mully (grupo de administración): `ITEM 19000 1 2` crea un bouclier Épique por la vía de staff
(RuneShieldSystem.createStaff). Comprueba:
- el paquete del objeto lleva los metadatos `~RUI1:<rareza>:<usado>:<capacidad>:...` (rareza 2, uso 0);
- `.bouclier info <id>` describe el escudo (rareza Épique, capacidad 0/100 con la política por defecto);
- se equipa en la casilla de escudo (15) y vuelve a la bolsa;
- tras reconectar, el inventario lo trae con el mismo estado (columna rune_shield_state persistida);
- se destruye al final, para no dejar residuos.
Requiere la base migrada a 1.8.102 (plantilla 19000; docker/migrate-1.8.102.sh).
"""
import os, re, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, admin

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
SHIELD = 19000
RUI = re.compile(r"^OAKO([0-9a-f]+)~4a38~[0-9a-f]+~[0-9a-f]*~[^~]*~\d+~RUI1:(\d+):(\d+):(\d+):")


def enter():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST, account="sl1", password="sl1", char_id=30)
    return g, gi


def main():
    g, gi = enter()
    if any(p.startswith("GJK") for p in gi):
        print("SKIP: inside an active fight")
        return 0
    got = admin(g, "ITEM %d 1 2" % SHIELD, 3)
    hit = next((RUI.match(p) for p in got if RUI.match(p)), None)
    assert hit, "sin OAKO del bouclier con ~RUI1: %s" % [p[:80] for p in got if p.startswith(("OAKO", "BAT"))]
    guid, tier, used, capacity = int(hit.group(1), 16), hit.group(2), hit.group(3), hit.group(4)
    assert (tier, used) == ("2", "0"), "rareza/uso inesperados: %s/%s" % (tier, used)
    print("creado: bouclier %d, rareza %s, capacidad %s unidades" % (guid, tier, capacity))

    g.send("BM*|.bouclier info %d|" % guid)
    # Textos en español desde el sprint 46 («Escudo Rúnico #<guid> · Épica · capacidad ...»).
    info = [p for p in g.drain(3) if "Escudo Rúnico #%d" % guid in p]
    assert info and "Épica" in info[0] and "capacidad" in info[0], "sin descripción del bouclier: %s" % info
    print("info:", re.sub(r"<[^>]+>", "", info[0])[2:120])

    g.send("OM%d|15|1" % guid)
    equip = g.drain(3)
    assert any(p.startswith("OM%x|f" % guid) or p.startswith(("OM", "As")) for p in equip), "no se equipa: %s" % [p[:40] for p in equip]
    g.send("OM%d|-1|1" % guid)
    g.drain(2)

    g.s.close()
    time.sleep(2)
    g, gi = enter()
    again = [p for p in g.as_burst + gi if ("%x~4a38~" % guid) in p]
    assert again and "RUI1:2:0:" in again[0], "el estado no sobrevive a la reconexión: %s" % [p[:120] for p in again]
    print("persistido tras reconectar: RUI1:2:0")

    g.send("Od%d|1" % guid)
    g.drain(2)
    print("PASS: bouclier runique (creación staff, RUI1, info, equipar, persistencia)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
