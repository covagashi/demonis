#!/bin/bash
# Lo ejecuta (source) el entrypoint de la imagen mariadb la PRIMERA vez que el volumen está vacío.
# Importa los tres dumps de referencia montados en /dumps (Demonis/00-kit/db-1.43.7).
set -e
DUMPS=/dumps
for db in demonis_login demonis_game demonis_web; do
  if [ ! -f "$DUMPS/$db.sql" ]; then
    echo "ERROR: falta $DUMPS/$db.sql. Monta Demonis/00-kit/db-1.43.7 (variable DEMONIS_DUMPS_DIR en server/.env)." >&2
    exit 1
  fi
done
docker_process_sql <<-EOSQL
  CREATE DATABASE IF NOT EXISTS demonis_login CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
  CREATE DATABASE IF NOT EXISTS demonis_game  CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
  CREATE DATABASE IF NOT EXISTS demonis_web   CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
  GRANT ALL PRIVILEGES ON demonis_login.* TO '${MARIADB_USER}'@'%';
  GRANT ALL PRIVILEGES ON demonis_game.*  TO '${MARIADB_USER}'@'%';
  GRANT ALL PRIVILEGES ON demonis_web.*   TO '${MARIADB_USER}'@'%';
  FLUSH PRIVILEGES;
EOSQL
for db in demonis_login demonis_game demonis_web; do
  echo "[db-init] importando $db ($(du -h "$DUMPS/$db.sql" | cut -f1))"
  docker_process_sql --database="$db" < "$DUMPS/$db.sql"
done
echo "[db-init] dumps importados"
