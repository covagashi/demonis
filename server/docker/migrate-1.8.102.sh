#!/usr/bin/env bash
# Migra una base del Docker importada de los dumps 1.8.60 a lo que espera el game 1.8.102 (sprint S07),
# sin tocar personajes, cuentas ni objetos (los usan los smokes):
#   1. esquema: docker/db-init/20-migrations.sql (idempotente);
#   2. datos estáticos del mundo: recarga, desde el dump 1.8.102, las tablas que cambiaron entre los dumps
#      (plantillas, drops, mapas, PNJ, celdas con script, subáreas, zaaps...).
# Una base nueva no lo necesita: db-init ya importa los dumps 1.8.102.
#   sg docker -c docker/migrate-1.8.102.sh      (desde server/, con demonis-mariadb arriba y el game parado)
set -euo pipefail
cd "$(dirname "$0")/.."
DUMPS="${DEMONIS_DUMPS_DIR:-../Demonis/00-kit/db-1.43.7}"
MARIADB="${DEMONIS_MARIADB:-demonis-mariadb}"
GAME="${DEMONIS_GAME:-demonis-game}"
sql() { docker exec -i "$MARIADB" sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" "$@"' -- "$@"; }

if docker ps --format '{{.Names}}' | grep -qx "$GAME"; then
  echo "Para antes el game ($GAME): al parar guarda lo que tiene en memoria." >&2; exit 1
fi
[ -f "$DUMPS/demonis_game.sql" ] || { echo "Falta $DUMPS/demonis_game.sql (dumps 1.8.102)." >&2; exit 1; }
grep -q "Bouclier Runique" "$DUMPS/demonis_game.sql" || { echo "$DUMPS no es el dump 1.8.102 (no tiene la plantilla 19000)." >&2; exit 1; }

echo "== esquema (20-migrations.sql)"
sql < docker/db-init/20-migrations.sql

# Tablas estáticas que cambian entre los dumps 1.8.60 y 1.8.102 (las dinámicas, de juego, no se tocan).
GAME_TABLES="item_template drops maps npc_template npcs npc_questions npc_reponses_actions objectsactions scripted_cells subarea_data mobgroups_fix endfight_action zaaps"
LOGIN_TABLES="subarea_data"
extract() { # dump tabla...: bloques DROP/CREATE/INSERT de esas tablas
  python3 - "$@" <<'PY'
import re, sys
path, wanted = sys.argv[1], set(sys.argv[2:])
keep = False
with open(path, encoding="utf-8", errors="replace") as fh:
    for line in fh:
        m = re.match(r"(?:DROP TABLE IF EXISTS|CREATE TABLE|INSERT INTO|LOCK TABLES|/\*!40000 ALTER TABLE) `([^`]+)`", line)
        if m:
            keep = m.group(1) in wanted
        elif line.startswith(("UNLOCK TABLES", "--")):
            if keep and line.startswith("UNLOCK"):
                sys.stdout.write(line)
            keep = False
            continue
        if keep:
            sys.stdout.write(line)
PY
}
echo "== datos estáticos de demonis_game: $GAME_TABLES"
{ echo "SET FOREIGN_KEY_CHECKS=0;"; extract "$DUMPS/demonis_game.sql" $GAME_TABLES; } | sql demonis_game
echo "== datos estáticos de demonis_login: $LOGIN_TABLES"
{ echo "SET FOREIGN_KEY_CHECKS=0;"; extract "$DUMPS/demonis_login.sql" $LOGIN_TABLES; } | sql demonis_login
sql -N -e "SELECT CONCAT('plantilla 19000: ', COUNT(*)) FROM demonis_game.item_template WHERE id=19000;
           SELECT CONCAT('drops del bouclier: ', COUNT(*)) FROM demonis_game.drops WHERE objectId=19000;
           SELECT CONCAT('mapas: ', COUNT(*)) FROM demonis_game.maps;"
echo "migración 1.8.102 aplicada"
