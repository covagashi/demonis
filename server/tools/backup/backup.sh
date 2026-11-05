#!/usr/bin/env bash
# Copia de seguridad de las bases de Demonis (sprint 43, T5): un volcado comprimido y con fecha de
# todas las bases `demonis_*` del contenedor de MariaDB, con rotación.
#
#   server/tools/backup/backup.sh                 # copia en $BACKUP_DIR y rota las viejas
#   BACKUP_DIR=/srv/backups BACKUP_KEEP_DAYS=30 server/tools/backup/backup.sh
#
# Variables (todas opcionales):
#   BACKUP_DIR        destino (por defecto ~/pippop-backups)
#   BACKUP_KEEP_DAYS  días que se conservan las copias (por defecto 14; 0 no borra nada)
#   BACKUP_DATABASES  bases a volcar, separadas por espacios (por defecto todas las demonis_*)
#   BACKUP_LOCK       1 = bloquea todas las tablas durante el volcado (copia consistente también en
#                     las MyISAM, pero el juego no puede escribir esos segundos); por defecto 0 usa
#                     --single-transaction, consistente en InnoDB (accounts y players son MyISAM:
#                     una copia sin bloqueo puede tener unos milisegundos de desfase entre tablas)
#   DB_CONTAINER      contenedor de MariaDB (por defecto demonis-mariadb)
#   DOCKER            motor de contenedores (por defecto docker; vale podman)
#
# La contraseña de root se lee dentro del contenedor (MARIADB_ROOT_PASSWORD): no sale a la línea de
# órdenes ni hace falta en el repo. Sale con código distinto de 0 si algo falla y entonces no rota.
set -euo pipefail

DOCKER="${DOCKER:-docker}"
DB_CONTAINER="${DB_CONTAINER:-demonis-mariadb}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/pippop-backups}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
BACKUP_LOCK="${BACKUP_LOCK:-0}"

log() { printf '[backup %s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

[[ "$BACKUP_KEEP_DAYS" =~ ^[0-9]+$ ]] || die "BACKUP_KEEP_DAYS tiene que ser un número de días"
mkdir -p "$BACKUP_DIR"
[ -w "$BACKUP_DIR" ] || die "no se puede escribir en $BACKUP_DIR"

# Código SQL de MariaDB dentro del contenedor: mariadb-dump (10.5+) o mysqldump.
in_db() { "$DOCKER" exec -i "$DB_CONTAINER" sh -c "$1"; }
CLIENT='H=127.0.0.1; P=${MARIADB_PORT:-3307}'
if in_db 'command -v mariadb-dump >/dev/null'; then DUMP=mariadb-dump; SQL=mariadb; else DUMP=mysqldump; SQL=mysql; fi

if [ -n "${BACKUP_DATABASES:-}" ]; then
  DATABASES="$BACKUP_DATABASES"
else
  DATABASES="$(in_db "$CLIENT; $SQL -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -h\$H -P\$P -N -B -e \"SHOW DATABASES LIKE 'demonis\\_%'\"" | tr '\n' ' ')"
fi
DATABASES="${DATABASES% }"
[ -n "$DATABASES" ] || die "no hay bases demonis_* en $DB_CONTAINER"
for d in $DATABASES; do [[ "$d" =~ ^[A-Za-z0-9_]+$ ]] || die "nombre de base no válido: $d"; done

if [ "$BACKUP_LOCK" = 1 ]; then MODE='--lock-all-tables'; else MODE='--single-transaction'; fi
stamp="$(date +%Y%m%d-%H%M%S)"
final="$BACKUP_DIR/pippop-$stamp.sql.gz"
tmp="$final.part"
trap 'rm -f "$tmp"' EXIT

log "volcando: $DATABASES ($MODE) en $final"
in_db "$CLIENT; $DUMP -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -h\$H -P\$P $MODE --quick --routines --triggers --events --hex-blob --default-character-set=utf8mb4 --databases $DATABASES" \
  | gzip -6 > "$tmp"

# Un volcado entero acaba con «-- Dump completed»; si no, se cortó a medias.
gzip -t "$tmp" || die "el archivo comprimido está dañado"
zcat "$tmp" | tail -n 3 | grep -q -- '-- Dump completed' || die "el volcado no está completo"
mv "$tmp" "$final"
trap - EXIT
( cd "$BACKUP_DIR" && sha256sum "$(basename "$final")" > "$(basename "$final").sha256" )
log "copia lista: $(du -h "$final" | cut -f1) $final"

if [ "$BACKUP_KEEP_DAYS" -gt 0 ]; then
  # Solo copias nuestras (pippop-AAAAMMDD-HHMMSS.sql.gz y su .sha256), nunca otros archivos del directorio.
  old="$(find "$BACKUP_DIR" -maxdepth 1 -type f \( -name 'pippop-????????-??????.sql.gz' -o -name 'pippop-????????-??????.sql.gz.sha256' \) -mtime "+$BACKUP_KEEP_DAYS" -print -delete | wc -l)"
  log "rotación: $old archivos de más de $BACKUP_KEEP_DAYS días borrados"
fi
