#!/usr/bin/env bash
# Restaura una copia de backup.sh (sprint 43, T5), en bases nuevas con un prefijo o en las mismas.
#
#   restore.sh COPIA.sql.gz --prefix tmp_ [--verify]   # crea tmp_demonis_login, tmp_demonis_game...
#   restore.sh COPIA.sql.gz --in-place --yes           # SOBRESCRIBE demonis_login, demonis_game...
#   restore.sh --drop-prefix tmp_                      # borra las bases restauradas con ese prefijo
#
# --verify compara el número de filas de las tablas principales (VERIFY_TABLES, por defecto
# accounts, players y world.entity.objects de demonis_login) entre las bases de verdad y las
# restauradas. Con --prefix las bases originales no se tocan. --in-place pide --yes porque
# reemplaza las tablas actuales por las de la copia: el juego (login y game) tiene que
# estar parado.
#
# Variables: DB_CONTAINER (demonis-mariadb), DOCKER (docker, o podman), VERIFY_TABLES.
set -euo pipefail

DOCKER="${DOCKER:-docker}"
DB_CONTAINER="${DB_CONTAINER:-demonis-mariadb}"
VERIFY_TABLES="${VERIFY_TABLES:-demonis_login.accounts demonis_login.players demonis_login.world.entity.objects}"

log() { printf '[restore %s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }
usage() { sed -n '2,14p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-1}"; }

file="" prefix="" in_place=0 yes=0 verify=0 drop_prefix=""
while [ $# -gt 0 ]; do
  case "$1" in
    --prefix) prefix="${2:?falta el prefijo}"; shift 2 ;;
    --in-place) in_place=1; shift ;;
    --yes) yes=1; shift ;;
    --verify) verify=1; shift ;;
    --drop-prefix) drop_prefix="${2:?falta el prefijo}"; shift 2 ;;
    -h|--help) usage 0 ;;
    -*) die "opción desconocida: $1" ;;
    *) [ -z "$file" ] || die "solo una copia"; file="$1"; shift ;;
  esac
done

in_db() { "$DOCKER" exec -i "$DB_CONTAINER" sh -c "$1"; }
if in_db 'command -v mariadb >/dev/null'; then SQL=mariadb; else SQL=mysql; fi
# Cliente SQL dentro del contenedor, con la contraseña de root del propio contenedor.
sql() { in_db "$SQL -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -h127.0.0.1 -P\${MARIADB_PORT:-3307} $1"; }

if [ -n "$drop_prefix" ]; then
  [[ "$drop_prefix" =~ ^[A-Za-z0-9_]+$ ]] || die "prefijo no válido"
  [ -z "$file" ] || die "--drop-prefix no lleva copia"
  dbs="$(sql "-N -B -e \"SHOW DATABASES LIKE '${drop_prefix//_/\\\\_}demonis\\\\_%'\"")"
  [ -n "$dbs" ] || { log "no hay bases con el prefijo $drop_prefix"; exit 0; }
  for d in $dbs; do
    case "$d" in "$drop_prefix"demonis_*) ;; *) die "no se borra $d" ;; esac
    log "borrando $d"
    sql "-e \"DROP DATABASE \\\`$d\\\`\""
  done
  exit 0
fi

[ -n "$file" ] || usage
[ -r "$file" ] || die "no se lee $file"
if [ -n "$prefix" ] && [ "$in_place" = 1 ]; then die "--prefix y --in-place no van juntos"; fi
if [ -z "$prefix" ] && [ "$in_place" = 0 ]; then die "elige --prefix PREFIJO (bases nuevas) o --in-place --yes (las mismas)"; fi
if [ "$in_place" = 1 ] && [ "$yes" = 0 ]; then die "--in-place sobrescribe las bases actuales: añade --yes si es lo que quieres"; fi
[ -z "$prefix" ] || [[ "$prefix" =~ ^[A-Za-z0-9_]+$ ]] || die "prefijo no válido (letras, cifras y _)"

if [ -r "$file.sha256" ]; then
  ( cd "$(dirname "$file")" && sha256sum -c "$(basename "$file").sha256" >/dev/null ) || die "la suma sha256 de $file no coincide"
fi
gzip -t "$file" || die "$file está dañado"

if [ -n "$prefix" ]; then
  log "restaurando $file en bases ${prefix}demonis_*"
  # El volcado empieza cada base con CREATE DATABASE y USE: se les antepone el prefijo.
  zcat "$file" \
    | sed -E "s/^(CREATE DATABASE [^\`]*\`)(demonis_[A-Za-z0-9_]+\`)/\1${prefix}\2/; s/^(USE \`)(demonis_[A-Za-z0-9_]+\`)/\1${prefix}\2/" \
    | in_db "$SQL -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -h127.0.0.1 -P\${MARIADB_PORT:-3307}"
else
  log "restaurando $file sobre las bases actuales"
  zcat "$file" | in_db "$SQL -uroot -p\"\$MARIADB_ROOT_PASSWORD\" -h127.0.0.1 -P\${MARIADB_PORT:-3307}"
fi
log "restauración terminada"

if [ "$verify" = 1 ]; then
  [ -n "$prefix" ] || die "--verify compara contra las bases de verdad: úsalo con --prefix"
  bad=0
  for t in $VERIFY_TABLES; do
    db="${t%%.*}"; table="${t#*.}"
    a="$(sql "-N -B -e \"SELECT COUNT(*) FROM \\\`$db\\\`.\\\`$table\\\`\"")"
    b="$(sql "-N -B -e \"SELECT COUNT(*) FROM \\\`$prefix$db\\\`.\\\`$table\\\`\"")"
    if [ "$a" = "$b" ]; then log "OK    $t: $a filas en el original, $b en la restauración"
    else log "DIFF  $t: $a filas en el original, $b en la restauración"; bad=1; fi
  done
  [ "$bad" = 0 ] || die "los recuentos no coinciden (¿escribió el juego entre la copia y la prueba?)"
  log "verificación correcta"
fi
