#!/usr/bin/env bash
# Demonis Kotlin smoke suite — run from tools/smoke/.
#
# Order matters: the exchange test needs both chars free on map 4, and the
# fight test needs Mully adjacent to map 4's fixed mob group.
#
# For a full green run, position both chars before the server boots:
#   UPDATE demonis_login.players SET map=4, cell=281 WHERE id=30;  -- Mully
#   UPDATE demonis_login.players SET map=4, cell=282 WHERE id=36;  -- Ougi
# (players stay cached in World after disconnect — a DB UPDATE only takes
# effect on a fresh boot).
#
# Positional misses report SKIP, not FAIL.
cd "$(dirname "$0")"
pass=0; skip=0; fail=0
# npc runs twice: early pass is usually a positional SKIP, but the post-fight
# pass lands on respawn map 7411 (the fight smoke surrenders at the end),
# which carries real NPCs.
for t in demonis_smoke.py demonis_move_smoke.py demonis_npc_smoke.py \
         demonis_heroes_smoke.py demonis_quest_smoke.py demonis_friend_smoke.py \
         demonis_misc_smoke.py demonis_exchange_smoke.py demonis_party_smoke.py \
         demonis_items_smoke.py demonis_guild_smoke.py demonis_fight_smoke.py \
         demonis_npc_smoke.py demonis_zaap_smoke.py demonis_basics_smoke.py \
         demonis_panels_smoke.py demonis_tutorial_smoke.py \
         demonis_exchange_edge_smoke.py demonis_switch_smoke.py demonis_hdv_smoke.py; do
  echo "=== $t"
  out=$(python3 "$t" 2>&1 | tail -3)
  echo "$out"
  if echo "$out" | grep -q "^PASS"; then pass=$((pass+1));
  elif echo "$out" | grep -q "^SKIP"; then skip=$((skip+1));
  else fail=$((fail+1)); fi
done
echo "===> pass=$pass skip=$skip fail=$fail"
[ "$fail" -eq 0 ]
