#!/usr/bin/env bash
# Traslados del sprint S05, en orden. Partiendo de GameClient.kt en 7f74fde y sin game/handler/,
# reproduce el reparto: git checkout 7f74fde -- game/src/game/GameClient.kt && rm -rf game/src/game/handler
set -eu
cd "$(dirname "$0")/../../.."
M="python3 tools/audit/s05/move-methods.py"
$M MountPackets mountPackets parseMountPacket buyMountPark dataMount killMount renameMount rideMount sellMountPark setXpMount castrateMount removeObjectInMountPark
$M ChannelPackets channelPackets parseChanelPacket subscribeChannels
$M QuestPackets questPackets parseQuestData
$M DocumentPackets documentPackets parseDocumentPacket
$M WaypointPackets waypointPackets parseWaypointPacket waypointUse zaapiUse prismUse waypointLeave zaapiLeave
$M JobPackets jobPackets parseJobOption
$M EnemyPackets enemyPackets parseEnemyPacket addEnemy removeEnemy
$M EnvironmentPackets environmentPackets parseEnvironementPacket setDirection useEmote
$M SpellPackets spellPackets parseSpellPacket boostSpell downgradeSpell forgetSpell moveToUsed removeFromUsed
$M TrollFairPackets trollFairPackets parseFoireTroll
$M FightPackets fightPackets parseFightPacket
$M HousePackets housePackets parseHousePacket parseHouseKodePacket sendKey
$M ConquestPackets conquestPackets parseConquestPacket requestBalance getAlignedBonus worldInfos prismInfos prismFight
$M FriendPackets friendPackets parseFrienDDacket addFriend removeFriend joinWife
$M PartyPackets partyPackets parseGroupPacket acceptInvitation followMember followAllMember inviteParty refuseInvitation leaveParty whereIsParty
$M AccountPackets accountPackets parseAccountPacket addCharacter boostStats deleteCharacter getQueuePosition getGifts attributeGiftToCharacter sendIdentity getCharacters retry setCharacter sendTicket requestRegionalVersion
$M DialogPackets dialogPackets parseDialogPacket create response
$M GuildPackets guildPackets parseGuildPacket boostCaracteristique boostSpellGuild createGuild teleportToGuildFarm removeTaxCollector teleportToGuildHouse placeTaxCollector editGuildText getInfos invitationGuild banToGuild changeMemberProfil joinOrLeaveTaxCollector leavePanelGuildCreate
$M PanelPackets panelPackets parsePanel createTonique parsePanelMorph
$M MapPackets mapPackets parseMapPacket showMerchant setTitre newTitreifKamas sendTitre createSet deleteSet DemonisService showMonsterLoc showMonsterInfo bestiaireUse searchByMonster searchByDrops fightCell fightCellcancel
$M DemonisPackets demonisPackets hasPendingWorldMovementAction parseDemonisClientPacket sendDemonisDualClassState sendDemonisEdgeState
$M RapidStuffPackets rapidStuffPackets refreshHeroQuickSetSpellBonuses parseNativeRapidStuff
$M ObjectPackets objectPackets LinkItem parseObjectPacket inventoryShortcut destroyObject dropObject quickSendObject sendObject useObject dissociateObvi feedObvi setSkinObvi
$M GamePackets gamePackets parseGamePacket echangePlayerPosition sendActions getControlledInvocationForCurrentTurn getNextGameActionId gameParseDeplacementPacket gameCheckSign gameTryCastSpell gameTryCac gameAction houseAction gameAskDuel gameAcceptDuel gameCancelDuel gameJoinFight gameAggro gameCollector gamePrism showMonsterTarget setFlag getExtraInformations sendExtraInformations actionAck setPlayerPosition leaveFight readyFight distPecheur
$M BasicsPackets basicsPackets parseBasicsPacket authorisedCommand tchat whoIs chooseState goToMap tryDirectMapTeleport
$M ExchangePackets exchangePackets parseExchangePacket accept buy bigStore ready replayCraft movementItemOrKamas movementItemOrKamasDons askOfflineExchange offlineExchange putInInventory putInMountPark request sell bookOfArtisant setPublicMode
# Estado que solo usa una familia: pasa a su manejador.
S="python3 tools/audit/s05/own-state.py"
$S BasicsPackets adminUser timeLastTradeMsg timeLastRecrutmentMsg timeLastAlignMsg timeLastChatMsg timeLastIncarnamMsg
$S GamePackets nextActionSequence lastEntityRequestTime lastEntityRequestMapId
$S ExchangePackets hdvBrowseCategory
python3 tools/audit/s05/tidy.py
