"""Primer guardado del mundo antes de la suite (lo llama run_all_demonis.sh tras el reinicio).

Hasta el 17-oct-2026 cada objeto cargado quedaba marcado como modificado (setters de `stats` y
`mimibiote` en los constructores de GameObject, más un UPDATE por objeto en la carga), y el primer
guardado tras arrancar reescribía los ~450.000 objetos del dump: cerca de un minuto con el game en
estado 2 y el login respondiendo AXEd. Arreglado en GameObject; ahora este guardado dura un segundo.
Se mantiene como guarda: si vuelve a tardar, la línea PASS lo muestra antes de que tumbe la suite.
"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter

HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
PORT = int(os.environ.get("DLOGIN_PORT", "1135"))


def main():
    g, _ = login_and_enter(HOST, PORT, HOST, account="sl1", password="sl1", char_id=30, name="presave")
    t = time.time()
    g.send("BASAVE")
    while time.time() - t < 300:
        p = g.recv_pkt(5)
        # «¡Guardado lanzado!» desde el sprint 46 (antes «Sauvegarde ...»); Im1165 es el fin del guardado.
        if p and ("Sauvegarde" in p or "Guardado" in p or p.startswith("Im1165")):
            print("PASS: primer guardado en %.1f s" % (time.time() - t))
            return 0
    print("FAIL: el guardado no responde en 300 s")
    return 1


if __name__ == "__main__":
    sys.exit(main())
