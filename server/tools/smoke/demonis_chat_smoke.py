"""Demonis chat smoke (sprint S05): GameClient.tchat, la rama B con más líneas sin cubrir.

Mully (sl1) y Ougi (sl2) conectados a la vez:
- BM*|texto|          -> canal general: cMK|<id>|Mully|texto a Mully
- BM*|texto|  (<0,5 s) -> antiflood: M10
- BM*|.autopilot|     -> comando de jugador: BN y mensaje de consola, sin cMK
- BMOugi|texto|       -> privado: cMKF a Ougi y cMKT a Mully
- BM<ausente>|texto|  -> cMEf<nombre>
- BM@|texto|          -> canal de administradores (Mully es grupo 1): cMK@
- BMO|x|              -> mensaje de menos de 6 caracteres: se ignora (la sesión sigue)

Env: DLOGIN_HOST, DLOGIN_PORT.
"""
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, wait_for

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
MULLY, OUGI = 30, 36
GHOST = "ZZZNoExisteZZZ"


def name_of(gi, char_id):
    for p in gi:
        if p.startswith("GM|+"):
            for actor in p[3:].split("|"):
                f = actor[1:].split(";")
                if len(f) > 4 and f[3] == str(char_id):
                    return f[4]
    return None


def main():
    m, gim = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST, account="sl1", password="sl1",
                             char_id=MULLY, name="mully")
    o, gio = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST, account="sl2", password="sl2",
                             char_id=OUGI, name="ougi")
    ougi = name_of(gio, OUGI) or "Ougi"
    mully = name_of(gim, MULLY) or "Mully"
    m.drain(1)
    o.drain(1)
    ok = []

    # canal general
    time.sleep(0.6)
    tag = "s05 hola %d" % (int(time.time()) % 100000)
    m.send("BM*|%s|" % tag)
    p, got = wait_for(m, lambda x: x.startswith("cMK|") and tag in x, 4)
    assert p, "sin cMK del canal general: %s" % got
    f = p.split("|")
    assert f[1] == str(MULLY) and f[2] == mully and f[3] == tag, "cMK inesperado: %s" % p
    ok.append("general")

    # antiflood: dos mensajes seguidos en menos de 500 ms
    m.send("BM*|%s bis|" % tag)
    p, got = wait_for(m, lambda x: x == "M10", 3)
    assert p, "sin M10 al repetir antes de 0,5 s: %s" % got
    ok.append("antiflood")

    # comando de jugador
    time.sleep(0.6)
    m.send("BM*|.autopilot|")
    p, got = wait_for(m, lambda x: x == "BN", 4)
    assert p, "sin BN tras .autopilot: %s" % got
    assert not any(x.startswith("cMK|") and ".autopilot" in x for x in got), "el comando salió al canal: %s" % got
    ok.append("comando")

    # privado
    time.sleep(0.6)
    priv = "s05 privado %d" % (int(time.time()) % 100000)
    m.send("BM%s|%s|" % (ougi, priv))
    p, got = wait_for(m, lambda x: x.startswith("cMKT|") and priv in x, 4)
    assert p, "sin cMKT a Mully: %s" % got
    assert p.split("|")[1] == str(OUGI), "cMKT con otro destinatario: %s" % p
    q, got = wait_for(o, lambda x: x.startswith("cMKF|") and priv in x, 4)
    assert q, "sin cMKF a Ougi: %s" % got
    assert q.split("|")[1] == str(MULLY) and q.split("|")[2] == mully, "cMKF inesperado: %s" % q
    ok.append("privado")

    # privado a un ausente
    m.send("BM%s|hola s05|" % GHOST)
    p, got = wait_for(m, lambda x: x.startswith("cME"), 4)
    assert p and GHOST in p, "sin cME para el ausente: %s" % got
    ok.append("ausente")

    # canal de administradores
    adm = "s05 admin %d" % (int(time.time()) % 100000)
    m.send("BM@|%s|" % adm)
    p, got = wait_for(m, lambda x: x.startswith("cMK@|") and adm in x, 4)
    assert p, "sin cMK@ para un administrador: %s" % got
    ok.append("admin")

    # paquete corto: se ignora y la sesión sigue
    m.send("BM*|x")
    m.send("BD")
    p, got = wait_for(m, lambda x: x.startswith("BD"), 4)
    assert p, "la sesión no responde tras un BM corto: %s" % got
    ok.append("corto")

    print("PASS: chat (%s)" % ", ".join(ok))
    return 0


if __name__ == "__main__":
    sys.exit(main())
