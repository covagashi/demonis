"""Monturas (sprint S04b): ficha, reparto de experiencia, nombre y montar/desmontar.

Mully tiene una dragopavo (Re+ al entrar). Comprueba:
- Rd<id>: la ficha de la montura (Rd...) con su id y su nombre;
- Rx<n>: el reparto de experiencia se fija (Rx<n>) y se limita a 90 (Rx200 -> Rx90);
- Rn<nombre>: renombrar responde Rn<nombre> y la ficha nueva lo trae;
- Rr dos veces: montar y desmontar (Rr+ y Rr-, en el orden que toque).
Deja nombre, reparto y estado de monta como estaban. Variables: DLOGIN_HOST, DLOGIN_PORT,
DACCOUNT, DPASS, DCHAR.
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


def card(g, mount_id):
    g.send("Rd%d|0" % abs(mount_id))
    hit, _ = wait_for(g, lambda p: p.startswith("Rd"), 4)
    assert hit, "sin ficha Rd de la montura %d" % mount_id
    f = hit[2:].split(":")
    return int(f[0]), f[4]


def main():
    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST,
                            account=ACCOUNT, password=PASSWORD, char_id=ME)
    burst = g.as_burst + gi
    re_plus = next((p for p in burst if p.startswith("Re+")), None)
    if re_plus is None:
        print("SKIP: Mully no tiene montura")
        return 0
    mount_id = int(re_plus[3:].split(":")[0])
    rx0 = next((int(p[2:]) for p in burst if p.startswith("Rx") and p[2:].isdigit()), 0)

    mid, name = card(g, mount_id)
    assert mid == mount_id, "la ficha es de otra montura: %d" % mid

    g.send("Rx50")
    hit, _ = wait_for(g, lambda p: p.startswith("Rx"), 3)
    assert hit == "Rx50", "reparto 50: %s" % hit
    g.send("Rx200")
    hit, _ = wait_for(g, lambda p: p.startswith("Rx"), 3)
    assert hit == "Rx90", "el reparto no se limita a 90: %s" % hit
    g.send("Rx%d" % rx0)
    wait_for(g, lambda p: p.startswith("Rx"), 3)

    g.send("RnSmokeDD")
    hit, _ = wait_for(g, lambda p: p.startswith("Rn"), 3)
    assert hit == "RnSmokeDD", "renombrar: %s" % hit
    assert card(g, mount_id)[1] == "SmokeDD", "la ficha no trae el nombre nuevo"
    g.send("Rn" + name)
    wait_for(g, lambda p: p.startswith("Rn"), 3)

    states = []
    for _ in range(2):
        g.send("Rr")
        hit, got = wait_for(g, lambda p: p.startswith(("Rr+", "Rr-")), 4)
        assert hit, "Rr sin respuesta: %s" % [p[:30] for p in got]
        states.append(hit[:3])
    assert sorted(states) == ["Rr+", "Rr-"], "montar y desmontar: %s" % states
    print("PASS: mount card + xp share 50/90 + rename + ride %s" % "/".join(states))
    return 0


if __name__ == "__main__":
    sys.exit(main())
