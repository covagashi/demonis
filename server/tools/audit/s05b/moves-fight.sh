#!/usr/bin/env bash
# Traslados del sprint S05c (Fight), en orden. Partiendo de 1a341ac reproduce el reparto:
#   git checkout 1a341ac -- game/src game/test && rm -f game/src/fight/Fight[A-Z]*.kt && tools/audit/s05b/moves-fight.sh
set -eu
cd "$(dirname "$0")/../../.."
M="python3 tools/audit/s05b/to-extension.py --class Fight"
$M FightPlacement startFightOnce initOneWindow ResetOneWindow joinFight joinCollectorFight joinPrismFight \
    joinAsSpectator toggleLockTeam toggleLockSpec toggleOnlyGroup toggleHelp showCaseToTeam showCaseToAll \
    initOrderPlaying getSpecificCell getRandomCell exchangePlace exchangePlace2 moveControlledPreparation \
    addChevalier verifIfAllReady scheduleTimer
$M FightTurns initControlInvoc startTurn endTurn newTurn playerPass resetRoublabotControl \
    resetMandatoryInvocationControl removeRoublabotAfterTurn ResetControl restoreControllableInvocationOwner \
    getFighterByOrdreJeu getOrderPlayingSize
$M FightActions tryCaC tryCastSpell sendSupplementalSpellVisuals canCastSpell1 getEnnemiesAroundPlayerCac \
    onFighterDeplace onFighterDie deplace cast getAllTrapsinAera removeTraped isCurAction demorph
$M FightEnd leftFight endFight verifyStillInFight verifIfTeamIsDead verifIfTeamAllDead onPlayerWin onPlayerLoose \
    onGK getAlignementOfTraquer LvlMoyenJoueurs LvlMaxJoueurs
$M FightRewards getGE
$M FightConnection playerDisconnect playerReconnect
$M FightPackets getGTL parseFightInfos
# Lo que el traslado deja sin uso en Fight.kt: su logger (todo lo que registraba se fue a las extensiones).
python3 - <<'PY'
import re
from pathlib import Path
p = Path("game/src/fight/Fight.kt")
s = p.read_text(encoding="utf-8")
if not re.search(r"\blog\.", s):
    s = s.replace('private val log = LoggerFactory.getLogger("fight.Fight")\n\n', "", 1)
    if "LoggerFactory" not in s.replace("import org.slf4j.LoggerFactory\n", ""):
        s = s.replace("import org.slf4j.LoggerFactory\n", "", 1)
    p.write_text(s, encoding="utf-8")
PY
