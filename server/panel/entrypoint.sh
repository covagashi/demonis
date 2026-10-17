#!/bin/sh
# Arranque del panel (S06): estructura /demonis que esperan el PHP y los scripts de ops, usuario de
# Apache con el UID de los servidores (para escribir en management-control) y acceso al socket de Docker.
set -eu

UPSTREAM=/upstream/04-Management
DATA=/panel-data
MGMT=/demonis/04-Management
mkdir -p "$MGMT" "$DATA/Logs" "$DATA/Runtime" "$DATA/Backups"

# 04-Management: lo de upstream en solo lectura y Logs, Runtime y Backups escribibles.
for entry in "$UPSTREAM"/*; do
    name=$(basename "$entry")
    case "$name" in Logs|Runtime|Backups|Web) continue ;; esac
    ln -sfn "$entry" "$MGMT/$name"
done
for name in Logs Runtime Backups; do ln -sfn "$DATA/$name" "$MGMT/$name"; done
for file in "$UPSTREAM"/Runtime/*; do
    [ -e "$file" ] && [ ! -e "$DATA/Runtime/$(basename "$file")" ] && cp "$file" "$DATA/Runtime/" || true
done
mkdir -p "$MGMT/Web" && ln -sfn /var/www/html "$MGMT/Web/public"

# Apache con el UID/GID de los contenedores del servidor.
uid="${DEMONIS_UID:-1000}"; gid="${DEMONIS_GID:-1000}"
getent group demonis >/dev/null || groupadd -o -g "$gid" demonis
id demonis >/dev/null 2>&1 || useradd -o -u "$uid" -g "$gid" -M -d /var/www demonis
if [ -S /var/run/docker.sock ]; then
    sock_gid=$(stat -c %g /var/run/docker.sock)
    getent group dockerhost >/dev/null || groupadd -o -g "$sock_gid" dockerhost
    usermod -aG dockerhost demonis
fi
chown -R demonis:demonis "$DATA"
export APACHE_RUN_USER=demonis APACHE_RUN_GROUP=demonis

exec docker-php-entrypoint "$@"
