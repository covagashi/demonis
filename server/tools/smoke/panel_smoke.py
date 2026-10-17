"""Smoke del panel PHP de upstream en Docker (sprint S06), por su propia API como lo hace app.js.

Requiere el Docker de server/ con MariaDB, login y game arriba y el panel:
    docker compose --profile panel up -d --build panel

Comprueba: index.php y su token CSRF; status (los cinco puntos y el canal de control del game);
save y hdvBotStatus por el canal management-control; log del game (exportado del contenedor);
backup (zip en panel/data/Backups); y, con --cycle, stopGame y startGame (parada ordenada y
vuelta a arrancar). Variable: DPANEL_URL (http://127.0.0.1:8088).
"""
import http.cookiejar
import json
import os
import re
import sys
import urllib.parse
import urllib.request

BASE = os.environ.get("DPANEL_URL", "http://127.0.0.1:8088").rstrip("/")
jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def get(path, timeout=30):
    with opener.open(BASE + "/" + path, timeout=timeout) as r:
        return r.read().decode("utf-8")


def api(action, csrf=None, timeout=60, **params):
    if csrf is None:
        url = BASE + "/api.php?" + urllib.parse.urlencode({"action": action, **params})
        req = urllib.request.Request(url)
    else:
        body = urllib.parse.urlencode({"action": action, "csrf": csrf}).encode()
        req = urllib.request.Request(BASE + "/api.php", data=body)
    try:
        with opener.open(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode("utf-8") or "{}")


def status():
    data = api("status")
    assert data.get("ok"), "status: %s" % data
    return {e["name"]: e for e in data["status"]["endpoints"]}, data["status"]


def main():
    html = get("index.php")
    m = re.search(r'data-csrf="([0-9a-f]{64})"', html)
    assert m, "index.php sin token CSRF"
    csrf = m.group(1)

    endpoints, st = status()
    for name in ("MariaDB", "Login", "Exchange", "Game", "Apache HTTP"):
        assert endpoints[name]["open"], "%s cerrado: %s" % (name, endpoints[name])
    assert st["management"]["gameControlReady"], "canal de control del game no listo"
    print("status: %s" % ", ".join("%s:%s" % (n, e["port"]) for n, e in endpoints.items()))

    save = api("save", csrf, timeout=180)
    assert save.get("ok") and "Sauvegarde" in save.get("output", ""), "save: %s" % save
    print("save:", save["output"])

    hdv = api("hdvBotStatus")
    assert hdv.get("ok") and isinstance(hdv.get("count"), int), "hdvBotStatus: %s" % hdv
    print("hdvBotStatus: %d ofertas" % hdv["count"])

    log = api("log", type="game")
    assert log.get("ok") and log.get("path") and "game" in log.get("content", "").lower(), "log: %s" % str(log)[:200]
    print("log del game: %s (%d caracteres)" % (log["path"], len(log["content"])))

    backup = api("backup", csrf, timeout=600)
    assert backup.get("ok") and "Backup terminé" in backup.get("output", ""), "backup: %s" % backup
    _, st = status()
    latest = st["management"]["latestBackup"]
    assert latest and latest["sizeBytes"] > 0, "sin backup tras backup"
    print("backup: %s (%.1f MB)" % (latest["path"], latest["sizeBytes"] / 1048576))

    if "--cycle" in sys.argv:
        stop = api("stopGame", csrf, timeout=900)
        assert stop.get("ok"), "stopGame: %s" % stop
        endpoints, _ = status()
        assert not endpoints["Game"]["open"], "Game sigue abierto tras stopGame"
        print("stopGame:", stop["output"].splitlines()[-1])
        start = api("startGame", csrf, timeout=900)
        assert start.get("ok"), "startGame: %s" % start
        endpoints, _ = status()
        assert endpoints["Game"]["open"], "Game cerrado tras startGame"
        print("startGame:", start["output"].splitlines()[-1])

    print("PASS: panel (status, save, hdv, log, backup%s)" % (", stop/start game" if "--cycle" in sys.argv else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
