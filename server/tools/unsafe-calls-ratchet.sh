#!/usr/bin/env bash
# Ratchet de `!!` (sprint S01): cuenta las llamadas `!!` por módulo y falla si superan el
# presupuesto de config/unsafe-calls.budget. Al reducirlas (S03), se baja el presupuesto:
#   tools/unsafe-calls-ratchet.sh --update
# detekt no las ve sin resolución de tipos, y detektMain revienta con CommandAdmin.kt.
set -u
cd "$(dirname "$0")/.."
BUDGET=config/unsafe-calls.budget
count() { grep -rho '!!' --include='*.kt' "$1/src" | wc -l; }
if [ "${1:-}" = "--update" ]; then
  { for m in game login; do echo "$m $(count $m)"; done; } > "$BUDGET"
  echo "presupuesto actualizado:"; cat "$BUDGET"; exit 0
fi
fail=0
for m in game login; do
  now=$(count $m)
  max=$(awk -v m="$m" '$1==m {print $2}' "$BUDGET")
  if [ -z "$max" ]; then echo "$m: sin presupuesto en $BUDGET"; fail=1; continue; fi
  if [ "$now" -gt "$max" ]; then
    echo "$m: $now llamadas '!!', presupuesto $max. Quita las nuevas (o justifica y sube el presupuesto)."
    fail=1
  else
    echo "$m: $now llamadas '!!' (presupuesto $max)"
  fi
done
exit $fail
