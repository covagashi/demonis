#!/usr/bin/env bash
# Smoke suite del servidor Demonis Kotlin contra el Docker de server/ (docker compose up -d).
#
#   tools/smoke/run_all_demonis.sh            # recoloca a Mully y Ougi, reinicia el game y corre todo
#   tools/smoke/run_all_demonis.sh --no-reset # solo corre los smokes
#
# Orden: el smoke de intercambio necesita a los dos personajes libres en el mapa 4 y el de
# combate necesita a Mully junto al grupo fijo de monstruos del mapa 4. Los jugadores se
# cachean en memoria, así que el UPDATE solo cuenta tras reiniciar el contenedor del game.
# Un fallo posicional cuenta como SKIP, no como FAIL.
#
# Variables: DLOGIN_HOST (127.0.0.1), DLOGIN_PORT (1135), DGAME_PORT (15555),
#            DEMONIS_MARIADB (demonis-mariadb), DEMONIS_GAME (demonis-game).
set -u
cd "$(dirname "$0")"
export DLOGIN_HOST="${DLOGIN_HOST:-127.0.0.1}" DLOGIN_PORT="${DLOGIN_PORT:-1135}"
GAME_PORT="${DGAME_PORT:-15555}"
MARIADB="${DEMONIS_MARIADB:-demonis-mariadb}"
GAME="${DEMONIS_GAME:-demonis-game}"

wait_port() { # host puerto segundos
  local i
  for ((i = 0; i < $3; i++)); do
    (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null && return 0
    sleep 1
  done
  return 1
}

if [ "${1:-}" != "--no-reset" ]; then
  echo "=== reset: Mully (30) y Ougi (36) al mapa 4, reinicio de $GAME"
  # Primero se para el game: al pararse guarda lo que tiene en memoria y pisaría el SQL de abajo.
  docker stop -t 180 "$GAME" > /dev/null || { echo "no se pudo parar $GAME"; exit 2; }
  docker exec -i "$MARIADB" sh -c 'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" demonis_login' <<'SQL' || { echo "no se pudo recolocar (¿está $MARIADB arriba?)"; exit 2; }
UPDATE players SET map=4, cell=281, logged=0 WHERE id=30;
UPDATE players SET map=4, cell=282, logged=0 WHERE id=36;
UPDATE players SET groupe=-1 WHERE id=37;
UPDATE accounts SET logged=0 WHERE account IN ('sl1','sl2');
-- Arma y botas de Mully: demonis_items_smoke equipa otra cosa en el hueco 5 y la quita.
UPDATE `world.entity.objects` SET position=1 WHERE id=187032;
UPDATE `world.entity.objects` SET position=5 WHERE id=241551;
-- El botín de los smokes de combate se acumula en Mully (50 a 170 pods por pasada) hasta pasar su
-- peso máximo y bloquear oficios y forjamagia ("inventario demasiado cargado"). Ningún smoke
-- necesita más de 100 unidades de un mismo montón.
UPDATE `world.entity.objects` o JOIN players p ON p.id=30 AND FIND_IN_SET(o.id, REPLACE(p.objets,'|',','))
  SET o.quantity=100 WHERE o.quantity>100;
SQL
  docker start "$GAME" > /dev/null || { echo "no se pudo arrancar $GAME"; exit 2; }
  echo -n "esperando a $DLOGIN_HOST:$GAME_PORT "
  wait_port "$DLOGIN_HOST" "$GAME_PORT" 300 || { echo "el game no abre el puerto $GAME_PORT en 300 s"; exit 2; }
  sleep 5
  echo "listo"
  # Log del game de esta pasada: un reinicio o una parada a mitad de suite queda registrado aunque
  # coverage.sh recree el contenedor al final.
  mkdir -p ../../build/smoke-logs
  GAME_LOG="../../build/smoke-logs/game-$(date -u +%Y%m%dT%H%M%SZ).log"
  docker logs -f --timestamps "$GAME" > "$GAME_LOG" 2>&1 &
  LOG_PID=$!
  trap 'kill $LOG_PID 2>/dev/null' EXIT
  echo "log del game en server/build/smoke-logs/$(basename "$GAME_LOG")"
  # Guarda del primer guardado tras arrancar: debe durar un segundo. Si tarda (todos los objetos
  # marcados como modificados, ver smoke_presave.py) deja el login en AXEd y tumbaría la suite.
  python3 smoke_presave.py | tail -1
fi

pass=0; skip=0; fail=0; failed=()
# Los ocho del S04b y los dos del S05 (chat, tienda) se colocan solos con comandos de administración (TP, SPAWN, ITEM...) y
# dejan a Mully vivo y con energía (smoke_fight.ensure_alive); no dependen de la posición.
# npc corre dos veces: la primera suele ser un SKIP posicional; tras el combate (que se rinde al
# final) el personaje reaparece en el mapa 7411, que sí tiene PNJ.
for t in demonis_smoke.py demonis_move_smoke.py demonis_npc_smoke.py \
         demonis_heroes_smoke.py demonis_quest_smoke.py demonis_friend_smoke.py \
         demonis_misc_smoke.py demonis_exchange_smoke.py demonis_party_smoke.py \
         demonis_items_smoke.py demonis_guild_smoke.py demonis_fight_smoke.py \
         demonis_npc_smoke.py demonis_zaap_smoke.py demonis_basics_smoke.py \
         demonis_panels_smoke.py demonis_tutorial_smoke.py \
         demonis_exchange_edge_smoke.py demonis_switch_smoke.py demonis_hdv_smoke.py \
         demonis_bank_smoke.py demonis_mount_smoke.py demonis_job_smoke.py demonis_fm_smoke.py \
         demonis_fight_end_smoke.py demonis_fight_lose_smoke.py demonis_fight_team_smoke.py \
         demonis_dungeon_smoke.py demonis_chat_smoke.py demonis_shop_smoke.py \
         demonis_runeshield_smoke.py; do
  echo "=== $t"
  out=$(python3 "$t" 2>&1 | tail -3)
  echo "$out"
  if echo "$out" | grep -q "^PASS"; then pass=$((pass+1));
  elif echo "$out" | grep -q "^SKIP"; then skip=$((skip+1));
  else fail=$((fail+1)); failed+=("$t"); fi
done
echo "===> pass=$pass skip=$skip fail=$fail"
[ "$fail" -eq 0 ] || { echo "fallidos: ${failed[*]}"; exit 1; }
