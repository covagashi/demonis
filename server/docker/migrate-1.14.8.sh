#!/usr/bin/env bash
# Migra una base del Docker importada de los dumps 1.8.102 a los datos de mapas de la 1.14.8 (sprint S08, T3),
# sin tocar personajes, cuentas ni objetos.
#
# Entre los dumps 1.8.102 y 1.14.8 la única tabla estática que cambia es `maps`: 850 mapas corregidos (clave,
# fecha y mapData de los SWF nuevos, las 65 salas de Frigost y Sakaï con su geometría nueva, grupos de
# monstruos) y 440 mapas nuevos de la Torre y de las dimensiones, que Pippop no usa y no se importan. El resto
# de cambios del dump son de HDV, de la Torre (`demonis_tower_*`) y objetos de juego, que tampoco se traen.
# El cliente necesita los mapas nuevos en `client/assets-out` (etapa `data-maps` del pipeline con la 1.14.8).
#
# Solo se reemplazan los mapas que ya existen en la base y cuya fila difiere de la del dump; se puede repetir.
# Una base nueva no lo necesita: db-init ya importa los dumps 1.14.8.
#   sg docker -c docker/migrate-1.14.8.sh      (desde server/, con demonis-mariadb arriba y el game parado)
set -euo pipefail
cd "$(dirname "$0")/.."
DUMPS="${DEMONIS_DUMPS_DIR:-../Demonis/00-kit/db-1.43.7}"
MARIADB="${DEMONIS_MARIADB:-demonis-mariadb}"
GAME="${DEMONIS_GAME:-demonis-game}"
sql() { docker exec -i "$MARIADB" sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" "$@"' -- "$@"; }

if docker ps --format '{{.Names}}' | grep -qx "$GAME"; then
  echo "Para antes el game ($GAME): al parar guarda lo que tiene en memoria." >&2; exit 1
fi
[ -f "$DUMPS/demonis_game.sql" ] || { echo "Falta $DUMPS/demonis_game.sql (dumps 1.14.8)." >&2; exit 1; }
grep -q "modern_tour_31990" "$DUMPS/demonis_game.sql" || { echo "$DUMPS no es el dump 1.14.8 (no tiene el mapa 31990)." >&2; exit 1; }

# Bloque CREATE + INSERT de `maps` del dump, renombrado a `maps_1148`.
extract_maps() {
  python3 - "$1" <<'PY'
import re, sys
keep = False
with open(sys.argv[1], encoding="utf-8", errors="replace") as fh:
    for line in fh:
        m = re.match(r"(?:DROP TABLE IF EXISTS|CREATE TABLE|INSERT INTO|LOCK TABLES|/\*!40000 ALTER TABLE) `([^`]+)`", line)
        if m:
            keep = m.group(1) == "maps"
            if keep and line.startswith(("LOCK TABLES", "/*!40000")):
                continue
        elif line.startswith(("UNLOCK TABLES", "--")):
            keep = False
            continue
        if keep:
            sys.stdout.write(re.sub(r"^((?:DROP TABLE IF EXISTS|CREATE TABLE|INSERT INTO) )`maps`", r"\1`maps_1148`", line))
PY
}

echo "== mapas del dump 1.14.8 a maps_1148"
extract_maps "$DUMPS/demonis_game.sql" | sql demonis_game

COLS='`id`,`date`,`width`,`heigth`,`places`,`key`,`mapData`,`monsters`,`capabilities`,`mappos`,`numgroup`,`minSize`,`fixSize`,`maxSize`,`forbidden`,`sniffed`,`musicID`,`ambianceID`,`bgID`,`outDoor`,`maxMerchant`'
TCOLS="t.$(echo "$COLS" | sed 's/,/,t./g')"
DIFFERS="NOT (m.\`date\` <=> t.\`date\` AND m.\`width\` <=> t.\`width\` AND m.\`heigth\` <=> t.\`heigth\` AND m.\`places\` <=> t.\`places\`
  AND m.\`key\` <=> t.\`key\` AND m.\`mapData\` <=> t.\`mapData\` AND m.\`monsters\` <=> t.\`monsters\`
  AND m.\`capabilities\` <=> t.\`capabilities\` AND m.\`mappos\` <=> t.\`mappos\` AND m.\`numgroup\` <=> t.\`numgroup\`
  AND m.\`minSize\` <=> t.\`minSize\` AND m.\`fixSize\` <=> t.\`fixSize\` AND m.\`maxSize\` <=> t.\`maxSize\`
  AND m.\`forbidden\` <=> t.\`forbidden\` AND m.\`sniffed\` <=> t.\`sniffed\` AND m.\`musicID\` <=> t.\`musicID\`
  AND m.\`ambianceID\` <=> t.\`ambianceID\` AND m.\`bgID\` <=> t.\`bgID\` AND m.\`outDoor\` <=> t.\`outDoor\`
  AND m.\`maxMerchant\` <=> t.\`maxMerchant\`)"

echo "== mapas existentes que cambian"
sql demonis_game -N <<SQL
SELECT CONCAT('a reemplazar: ', COUNT(*)) FROM maps_1148 t JOIN maps m ON m.id = t.id WHERE $DIFFERS;
SELECT CONCAT('nuevos de la Torre y las dimensiones, sin importar: ', COUNT(*)) FROM maps_1148 t LEFT JOIN maps m ON m.id = t.id WHERE m.id IS NULL;
REPLACE INTO maps ($COLS) SELECT $TCOLS FROM maps_1148 t JOIN maps m ON m.id = t.id WHERE $DIFFERS;
SELECT CONCAT('distintos tras migrar: ', COUNT(*)) FROM maps_1148 t JOIN maps m ON m.id = t.id WHERE $DIFFERS;
DROP TABLE maps_1148;
SQL
echo "migración 1.14.8 aplicada"
