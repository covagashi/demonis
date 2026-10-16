#!/usr/bin/env bash
# Cobertura de líneas del game bajo la suite de smokes (sprint S04b).
#
#   sg docker -c tools/smoke/coverage.sh            # suite completa y comparación con la línea base
#   sg docker -c "tools/smoke/coverage.sh --update" # además reescribe coverage-baseline.tsv
#
# Recrea el contenedor del game con docker/coverage.compose.yml (clases del installDist del host +
# agente JaCoCo), corre run_all_demonis.sh, para el game para que se escriba el .exec y vuelve a
# dejar el contenedor con la configuración normal, parado. Informe en
# game/build/reports/smoke-coverage/html/index.html.
set -u
cd "$(dirname "$0")/../.."
SERVER=$PWD
EXEC=game/build/jacoco/smoke.exec
COMPOSE=(docker compose -f docker-compose.yml -f docker/coverage.compose.yml)

./gradlew -q :game:installDist :game:jacocoAgentJar || exit 2
rm -f "$EXEC"
"${COMPOSE[@]}" up -d --no-build --force-recreate game || exit 2
tools/smoke/run_all_demonis.sh; suite=$?
docker stop -t 180 demonis-game > /dev/null
docker compose up --no-start --no-build --force-recreate game 2> /dev/null
[ -s "$EXEC" ] || { echo "no hay $EXEC: la JVM no llegó a escribirlo"; exit 2; }
./gradlew -q :game:smokeCoverageReport || exit 2
python3 tools/smoke/coverage_summary.py game/build/reports/smoke-coverage/coverage.csv \
  tools/smoke/coverage-baseline.tsv "$@"
cov=$?
exit $(( suite != 0 ? suite : cov ))
