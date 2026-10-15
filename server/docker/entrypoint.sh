#!/bin/bash
# /app es el directorio del servicio montado desde el host (server/login o server/game):
# ahí leen config.properties, escriben Logs/ y management-control/, igual que `./gradlew :game:runGame`.
set -e
cd /app
if [ ! -f config.properties ]; then
  host="${DEMONIS_SERVER_HOST:-127.0.0.1}"
  sed "s/__SERVER_HOST__/${host}/" /embedded/config.properties > config.properties
  echo "[entrypoint] config.properties creado desde la plantilla (server.host=${host})"
fi
mkdir -p Logs
exec "$@"
