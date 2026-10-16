"""Primer guardado del mundo antes de la suite (lo llama run_all_demonis.sh tras el reinicio).

Al cargar, cada objeto queda marcado como modificado (GameObject.parseStringToStats(..., true), igual
que en el Java de upstream), así que el primer guardado tras arrancar reescribe todos los objetos
del dump (unos 450.000 UPDATE, cerca de un minuto). Mientras guarda, el game se anuncia al login
con estado 2 y el login responde AXEd a cualquier selección de servidor. Sin este paso el guardado
periódico (30 min tras el arranque) cae en mitad de la suite y tumba todos los smokes de esa ventana.
Los guardados siguientes solo escriben lo que cambió y duran décimas de segundo.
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
        if p and "Sauvegarde" in p:
            print("PASS: primer guardado en %.1f s" % (time.time() - t))
            return 0
    print("FAIL: el guardado no responde en 300 s")
    return 1


if __name__ == "__main__":
    sys.exit(main())
