"""Donaciones por Ko-fi (sprint 42, docs/donaciones.md) contra el Docker de server/.

Necesita `donations.kofi.token` en game/config.properties (o DKOFI_TOKEN igual que el del game).
Mully (sl1, cuenta 3, código PIP-33):
- POST /kofi con PIP-33 estando fuera       -> 200; al entrar, EYC y EYD<500 o más>|<saldo>
- el mismo aviso otra vez                   -> 200 y no suma
- POST sin código ni correo conocido        -> queda pendiente; `.apoyo <id>` la reclama (EYD200)
- token malo                                -> 401
- `.boutique`                               -> ECK20|1, EY sin mascotas y EYP<saldo>
- EB de una mascota                         -> EBE; EB de una coiffe Polykrome -> EBK y EYP baja 400
- `.donacion devolver`                      -> EYP baja 500; con saldo insuficiente EB da EBE
- EV y una donación de 2 euros que deja el saldo como estaba.

Env: DLOGIN_HOST, DLOGIN_PORT, DKOFI_URL (http://127.0.0.1:9104/kofi), DKOFI_TOKEN (prueba-local).
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dofus_proto import login_and_enter, wait_for

LOGIN_HOST = os.environ.get("DLOGIN_HOST", "127.0.0.1")
LOGIN_PORT = int(os.environ.get("DLOGIN_PORT", "1135"))
KOFI = os.environ.get("DKOFI_URL", "http://127.0.0.1:9104/kofi")
TOKEN = os.environ.get("DKOFI_TOKEN", "prueba-local")
MULLY, CODE = 30, "PIP-33"
HAT, PET, HAT_PRICE = 11476, 7708, 400


def kofi(tx, amount, message=None, token=TOKEN):
    data = {
        "verification_token": token, "message_id": "m-" + tx, "timestamp": "2026-11-05T12:00:00Z",
        "type": "Donation", "is_public": False, "from_name": "Smoke", "message": message, "amount": amount,
        "url": "https://ko-fi.com", "email": "nadie@example.invalid", "currency": "EUR",
        "is_subscription_payment": False, "is_first_subscription_payment": False, "kofi_transaction_id": tx,
    }
    body = urllib.parse.urlencode({"data": json.dumps(data)}).encode()
    req = urllib.request.Request(KOFI, body, {"Content-Type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status
    except urllib.error.HTTPError as e:
        return e.code


def balance_after(g, pkt, seconds=4):
    g.send(pkt)
    p, got = wait_for(g, lambda x: x.startswith("EYP"), seconds)
    assert p, "sin EYP tras %s: %s" % (pkt, got)
    return int(p[3:]), got


def main():
    run = "smoke-%d" % int(time.time() * 1000)
    tx_a, tx_b, tx_c = run + "-a", run + "-b", run + "-c"
    assert kofi(tx_a, "5.00", "¡Ánimo! " + CODE) == 200
    assert kofi(tx_a, "5.00", "¡Ánimo! " + CODE) == 200, "repetido"
    assert kofi(run + "-x", "5.00", CODE, token="malo") == 401, "token malo"

    g, gi = login_and_enter(LOGIN_HOST, LOGIN_PORT, LOGIN_HOST, account="sl1", password="sl1",
                            char_id=MULLY, name="mully")
    entry = g.as_burst + gi
    eyc = [p for p in entry if p.startswith("EYC")]
    assert eyc and eyc[0].startswith("EYC" + CODE + "|"), "sin EYC: %s" % eyc
    eyd = [p for p in entry if p.startswith("EYD")]
    # Lo que llegó estando fuera va junto: 500 de este aviso más lo que quedara sin ver.
    assert eyd and int(eyd[0][3:].split("|")[0]) >= 500, "sin EYD al entrar: %s" % eyd
    start = int(eyd[0].split("|")[1])
    g.drain(1)
    ok = ["webhook", "repetido", "token", "aviso al entrar"]

    assert kofi(tx_b, "2.00", "sin código") == 200
    time.sleep(0.5)
    g.send("BM*|.apoyo %s|" % tx_b)
    p, got = wait_for(g, lambda x: x.startswith("EYD"), 4)
    assert p == "EYD200|%d" % (start + 200), "reclamar: %s %s" % (p, got)
    g.drain(1)  # EYP y el mensaje de la consola
    ok.append("pendiente reclamada")

    time.sleep(0.6)
    bal, got = balance_after(g, "BM*|.boutique|")
    assert any(x == "ECK20|1" for x in got), "sin ECK20: %s" % got
    ey = [x for x in got if x.startswith("EY") and x[2:3].isdigit()]
    assert ey, "sin EY: %s" % got
    ids = {int(e.split(";")[0]) for e in ey[0][2:].split("|") if e}
    assert HAT in ids and PET not in ids, "lista de la tienda: %s" % sorted(ids)
    assert bal == start + 200, "saldo en la tienda %d" % bal
    ok.append("tienda solo apariencia")

    g.send("EB%d|1" % PET)
    p, got = wait_for(g, lambda x: x.startswith("EB"), 4)
    assert p == "EBE", "mascota: %s" % got
    bal, got = balance_after(g, "EB%d|1" % HAT)
    assert "EBK" in got and bal == start + 200 - HAT_PRICE, "compra: %d %s" % (bal, got)
    ok.append("compra")

    g.send("EV")
    g.drain(1)
    bal, got = balance_after(g, "BM*|.donacion devolver %s|" % tx_a)
    assert bal == start + 200 - HAT_PRICE - 500, "devolución: %d" % bal
    ok.append("devolución")
    if bal < HAT_PRICE:
        time.sleep(0.6)  # antiflood del chat
        balance_after(g, "BM*|.boutique|")
        g.send("EB%d|1" % HAT)
        p, got = wait_for(g, lambda x: x.startswith("EB"), 4)
        assert p == "EBE", "compra sin saldo: %s" % got
        g.send("EV")
        g.drain(1)
        ok.append("compra sin saldo")

    # Deja el saldo como antes del aviso A: +500 +200 -400 -500 +200 = 0 (start ya incluye A).
    assert kofi(tx_c, "2.00", CODE) == 200
    p, got = wait_for(g, lambda x: x.startswith("EYD"), 4)
    assert p == "EYD200|%d" % (start - 500), "saldo final: %s" % got
    print("OK donaciones: " + ", ".join(ok))


if __name__ == "__main__":
    main()
