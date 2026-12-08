#!/bin/bash
ROOT="$(cd "$(dirname "$0")/../../../../.." && pwd)"
# Extrae las variantes de tinte de todos los sprites de personaje (12 clases + 7 modernas, chico y chica).
FF="$ROOT/client/tools/pipeline/vendor/ffdec/ffdec.jar"
S=$ROOT/Demonis/03-retro/resources/app/retroclient/clips/sprites
G="10 11 20 21 30 31 40 41 50 51 60 61 70 71 80 81 90 91 100 101 110 111 120 121 31405 31407 31437 31438 31663 31664 33179 33180 33285 33286 33498 33499 33221 33633"
printf '%s\n' $G | xargs -P 3 -I{} sh -c "uv run python -I tools/tint.py '$FF' $S/{}.swf act/{} staticS,staticR,staticL,staticF,staticB > act-{}.log 2>&1; tail -1 act-{}.log"
echo FIN
