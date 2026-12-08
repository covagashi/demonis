#!/usr/bin/env bash
# Traslados del sprint S05b, en orden. Partiendo de e517ef3 reproduce el reparto de Player:
#   git checkout e517ef3 -- game/src game/test && rm -f game/src/client/Player?*.kt && tools/audit/s05b/moves.sh
set -eu
cd "$(dirname "$0")/../../.."
M="python3 tools/audit/s05b/to-extension.py"
$M PlayerBank getBankCost openBank setBankKamas parseBankPacket addInBank getSimilarBankItem removeFromBank
$M PlayerStore getStoreItemsIDSplitByChar parseStoreItemsList parseStoreItemsListPods parseStoreItemstoBD addInStore \
    getSimilarStoreItem removeFromStore storeAllBuy parseToMerchant
$M PlayerMount toogleOnMount openMountPark parsecolortomount
$M PlayerJobs learnJob getPosByJob getJobs doJobAction finishJobAction parseJobData totalJobBasic totalJobFM \
    getMetierBySkill getMetierByID startActionOnCell finishActionOnCell refreshCraftSecure
$M PlayerAlignment modifAlignement toggleWings addHonor remHonor leaveEnnemyFaction leaveEnnemyFactionAndPay \
    leaveFaction getAlignMap getGrade
$M PlayerTravel teleportD teleportLaby teleport warpToSavePos refreshMapAfterFight parseZaapList parsePrismesList \
    openZaapMenu verifAndAddZaap openPrismeMenu travelFollowers teleportWithFollowers useZaap useZaapInternal \
    usePrisme usePrismeInternal parseZaaps parsePrisme stopZaaping Zaapi_close Prisme_close Zaapi_use \
    useZaapiInternal teleportWithoutBlocked teleportFaction isInAreaNotSubscribe isInPrison
$M PlayerSpells setSpells getModernSourcePersistedRankR47 appendPersistedSpellR47 appendLockedModernSourceSpellsR47 \
    parseSpellToDB parseSpells setSpellsPlace learnSpell unlearnSpell removeSpellsAndRefund boostSpell \
    downgradeSpell boostSpellIncarnation forgetSpell parseSpellList set_SpellPlace remove_SpellPlace \
    replace_SpellInBook getSortStatBySortIfHas refreshModernSpellRanks NerfSpell addSpellPoint stringListeSorts \
    addObjectClassSpell removeObjectClassSpell refreshObjectsClass getValueOfClassObject removeItemClasseSpell \
    refreshItemClasseSpell addItemClasseSpell removeSpellEffectofObject
$M PlayerMorph modifStatByInvocator setControlledInvocationAppearance snapshotGladia applyGladia restoreGladia \
    parseSpellsFullMorph parseSpellsFullMorphGladia demorph setFullMorph unsetMorph unsetFullMorph newStatsMorph \
    setTonique setToniqueEquilibrage removeAllsToniques removeTonique generateStatsTonique getAllToniqueID
$M PlayerInventory parseInventoryShortcutsToDB parseInventoryShortcuts parseInventoryShortcutsListPacket \
    parseObjetsToDB addObjet addObject parseItemToASK parseItemEquippedToASK getItemsIDSplitByChar sellItem \
    removeItem deleteItem getObjetByPos getObjetByPos2 getObjetByPos3 addKamas getSimilarItem \
    getSimilarInventoryItem unequipedObjet verifEquiped hasEquipedExcept getPosItem getNumbEquipedItemOfPanoplie \
    removeByTemplateID checkDoubleStuff hasItemTemplate hasItemType getItemTemplate getNbItemTemplate \
    VerifAndChangeItemPlace getEquippedObjects getFragmentObject getParcheminMetierObject SetsPacket \
    addObjetSimiler getPodUsed getMaxPod getCAC
$M PlayerStats parseStatsParcho setRoleplayBuff setBenediction setMalediction setMascotte setCandy calculTurnCandy \
    getStuffStats getBuffsStats getInitiative getTotalStats getDonsStats getTotalStatsWithoutFightBuffs \
    refreshLife get_pdvper boostStatFixedCount refreshStats levelUp addXp levelUpIncarnations addXpIncarnations \
    Restat_Stats boostStat boostStats2 restat
$M PlayerPackets parseALK sendGameCreate parseToGM getGMStuffString getAsPacket stringStatsComplemento stringStats \
    stringStats2 stringStatsComplement xpString parseToPM parseToFriendList parseToEnemyList getWrPacket \
    getQuestGmPacket getStringVar parseEmoteToDB showFightCells
$M PlayerLifecycle OnJoinGame checkVote resetVars die revive setFuneral setGhost setAlive disconnectInFight \
    banAccount DialogTimer castEndFightAction
$M PlayerLook SwapClasse changeClasse changeColor setColors changePlayerName refreshToMap useSmiley addStaticEmote
$M PlayerSocial haveTitrebyID setAllTitle get_wife_friendlist parse_towife meetWife Divorce addChanel \
    getQuestPersoByQuest getQuestPersoByQuestId
