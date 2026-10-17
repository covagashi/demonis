/*
Versión: 1.0.67
Author: Demonis contributor
Script/File: CommandPlayer.java
Descripción: Procesa los commandes jugador, cuyos commandes dépendantes de Azuriom y los commandes multi-cuenta existantes.
Ejecutar como: Servidor Game Demonis
Contexto: Java 11 / Dofus Retro 1.43.7 / servidor 64 bits
*/
package command;

import area.map.GameMap;
import client.Player;
import client.other.Party;
import common.SocketManager;
import database.Database;
import event.EventManager;
import exchange.ExchangeClient;
import feature.bot.WorldBotManager;
import feature.dualclass.DualClassManager;
import feature.modernclass.ModernClassRegistry;
import feature.navigation.AutopilotManager;
import feature.navigation.WorldNavigation;
import fight.Fight;
import fight.Fighter;
import fight.arena.FightManager;
import fight.arena.TeamMatch;
import fight.spells.EffectConstant;
import game.GameClient;
import game.GameServer;
import game.action.ExchangeAction;
import game.world.World;
import hdv.Hdv;
import kernel.Boutique;
import kernel.Config;
import kernel.Constant;
import kernel.Logging;
import `object`.GameObject;
import `object`.ObjectTemplate;
import `object`.entity.Fragment;
import org.apache.commons.lang3.ArrayUtils;
import util.TimerWaiter;
import util.lang.Lang;

import java.text.SimpleDateFormat;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.slf4j.LoggerFactory
import client.addInBank
import client.openBank
import client.isInPrison
import client.openZaapMenu
import client.teleport
import client.addObjet
import client.getEquippedObjects
import client.getFragmentObject
import client.removeByTemplateID
import client.removeItem
import fight.endTurn
import fight.getFighterByOrdreJeu

private val log = LoggerFactory.getLogger("command.CommandPlayer")

class CommandPlayer {

    companion object {

        const val canal: String = "Demonis"
        @JvmField
        var canalMute: Boolean = false

        @JvmStatic
        fun analyse(player: Player, msg: String): Boolean {
            if (".fouiller".equals(msg.trim(), ignoreCase = true)) {
                feature.frigost.quests.FrigostQuestRuntime.search(player)
                return true
            }
            // Keep the achievements command ahead of the legacy command dispatcher.
            // Otherwise .succes falls through to the generic command help mensaje.
            if (feature.achievements.AchievementRuntime.command(player, msg))
                return true

            if (msg[0] == '.' && msg[1] != '.') {
                if (command(msg, "autopilot")) {
                    val argument = getCommandArgument(msg, "autopilot")
                    if (argument.isEmpty()) {
                        player.sendMessage("<b>Autopilot :</b> utilisez .autopilot <mapId> ou .autopilot cancel.")
                        return true
                    }

                    if ("cancel".equals(argument, ignoreCase = true) || "annuler".equals(argument, ignoreCase = true)) {
                        AutopilotManager.cancel(player, true)
                        return true
                    }

                    val mapText = argument.split(Regex("\\s+"), 2)[0]
                    try {
                        val destinationMapId = mapText.toInt()

                        if (destinationMapId < Short.MIN_VALUE || destinationMapId > Short.MAX_VALUE) {
                            player.sendMessage("<b>Autopilot :</b> ID de map hors plage : $destinationMapId.")
                            return true
                        }

                        val destinationMap = destinationMapId.toShort()
                        if (World.world.getMap(destinationMap) == null) {
                            player.sendMessage("<b>Autopilot :</b> mapa $destinationMapId no encontrado en el servidor.")
                            return true
                        }

                        AutopilotManager.start(player, destinationMap)
                    } catch (e: NumberFormatException) {
                        player.sendMessage("<b>Autopilot :</b> identificador de mapa inválido : $mapText.")
                    }
                    return true
                } else if (command(msg, "edge")) {
                    val argument = getCommandArgument(msg, "edge")
                    if (argument.isEmpty()) {
                        player.sendMessage("<b>Navigation :</b> utilisez .edge gauche|droite|haut|bas.")
                        return true
                    }

                    AutopilotManager.startEdge(player, argument.split(Regex("\\s+"), 2)[0])
                    return true
                } else if (command(msg, "navinfo")) {
                    if (player.getCurMap() == null || player.getCurCell() == null) {
                        player.sendMessage("<b>Navegación :</b> posición del jugador no disponible.")
                        return true
                    }

                    player.sendMessage(WorldNavigation.describeMap(
                            player.getCurMap(),
                            player.getCurCell()!!.getId()
                    ))
                    return true
                } else if (command(msg, "botinfo")) {
                    if (player.getCurMap() == null) {
                        player.sendMessage("<b>Bots monde vivant :</b> map courante indisponible.")
                        return true
                    }

                    player.sendMessage(WorldBotManager.INSTANCE.getDiagnostics(player.getCurMap().getId()))
                    return true
                } else if (command(msg, "dualclass")) {
                    val argument = getCommandArgument(msg, "dualclass")
                    if (argument.isEmpty()) {
                        player.sendMessage("<b>Double classe :</b> principale=" + player.getClasse() + ", secondaire=" + player.getSecondaryClass() + ".")
                        return true
                    }

                    val classText = argument.split(Regex("\\s+"), 2)[0]
                    try {
                        val secondaryClass = classText.toInt()
                        DualClassManager.INSTANCE.chooseSecondaryClass(player, secondaryClass)
                    } catch (e: NumberFormatException) {
                        player.sendMessage("<b>Doble clase :</b> ID esperado entre 1 y 12 o entre 21 y 27.")
                    }
                    return true
                } else if (command(msg, "all") && msg.length > 5) {
                    if (player.isInPrison())
                        return true
                    if (canalMute && player.getGroupe() == null) {
                        player.sendMessage("El canal no está disponible por tiempo indeterminado.")
                        return true
                    }
                    if (player.noall) {
                        player.sendMessage(Lang.get(player, 0))
                        return true
                    }
                    if (player.getGroupe() == null && System.currentTimeMillis() - player.getGameClient().timeLastTaverne < 10000) {
                        player.sendMessage(Lang.get(player, 2).replace("#1", (10 - ((System.currentTimeMillis() - player.getGameClient().timeLastTaverne) / 1000)).toString()))
                        return true
                    }

                    player.getGameClient().timeLastTaverne = System.currentTimeMillis()

                    val prefix = "<font color='#C35617'>[" + (SimpleDateFormat("HH:mm").format(Date(System.currentTimeMillis()))) + "] (" + canal + ") (" + (if (Config.INSTANCE.SERVER_NAME!!.isEmpty()) getNameServerById(Config.INSTANCE.SERVER_ID) else Config.INSTANCE.SERVER_NAME) + ") <b><a href='asfunction:onHref,ShowPlayerPopupMenu," + player.getName() + "'>" + player.getName() + "</a></b>"

                    Logging.getInstance().write("AllMessage", "[" + (SimpleDateFormat("HH:mm").format(Date(System.currentTimeMillis()))) + "] : " + player.getName() + " : " + msg.substring(5, msg.length - 1))

                    val message = "Im116;" + prefix + "~" + msg.substring(5, msg.length - 1).replace(";", ":").replace("~", "").replace("|", "").replace("<", "").replace(">", "") + "</font>"

                    World.world.getOnlinePlayers().stream().filter { p -> !p.noall }.forEach { p -> p.send(message) }
                    ExchangeClient.INSTANCE!!.send("DM" + player.getName() + "|" + getNameServerById(Config.INSTANCE.SERVER_ID) + "|" + msg.substring(5, msg.length - 1).replace("\n", "").replace("\r", "").replace(";", ":").replace("~", "").replace("|", "").replace("<", "").replace(">", "") + "|")
                    return true
                } else if (command(msg, "commandemulti")) {
                    SocketManager.GAME_SEND_MESSAGE(player, Lang.get(player, 18))
                    return true
                } else if (command(msg, "commandevip")) {
                    SocketManager.GAME_SEND_MESSAGE(player, Lang.get(player, 19))
                    return true
                } else if (command(msg, "multi")) {
                    if (player.getFight() != null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable en combate")
                        return true
                    }

                    //Creación del grupo
                    for (z in World.world.getOnlinePlayers()) {
                        if (z !== player) {
                            if (player.getAccount().currentIp.toString().equals(z.getAccount().currentIp.toString(), ignoreCase = true)) {

                                if (!z.isOnline()) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "n" + z.getName())
                                    continue
                                }
                                if ((z.getParty() != null || player.getParty() != null) && (z.getParty() === player.getParty())) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "a" + z.getName())
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning)</b> " + z.getName() + " no puede unirse a ti porque ya está en tu grupo")
                                    continue
                                }
                                if (z.getParty() != null) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "a" + z.getName())
                                    SocketManager.GAME_SEND_MESSAGE(z, "<b>(Aviso)</b> No puedes unirte al grupo de " + player.getName() + " porque ya tienes un grupo")
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning)</b> " + z.getName() + " no puede unirse a ti porque ya está en un grupo")

                                    continue
                                }
                                if (player.getParty() != null && player.getParty()!!.getPlayers().size >= 8) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "f")
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Aviso)</b> No puedes añadir más jugadores a tu grupo")
                                    continue
                                }


                                var party = player.getParty()
                                if (party == null) {
                                    party = Party(player, z)
                                    SocketManager.GAME_SEND_GROUP_CREATE(player.getGameClient(), party)
                                    SocketManager.GAME_SEND_PL_PACKET(player.getGameClient(), party)
                                    SocketManager.GAME_SEND_GROUP_CREATE(z.getGameClient(), party)
                                    SocketManager.GAME_SEND_PL_PACKET(z.getGameClient(), party)
                                    player.setParty(party)
                                    SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(player.getGameClient(), party)
                                } else {
                                    SocketManager.GAME_SEND_GROUP_CREATE(z.getGameClient(), party)
                                    SocketManager.GAME_SEND_PL_PACKET(z.getGameClient(), party)
                                    SocketManager.GAME_SEND_PM_ADD_PACKET_TO_GROUP(party, z)
                                    party.addPlayer(z)
                                }
                                z.setParty(party)
                                SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(z.getGameClient(), party)
                                SocketManager.GAME_SEND_PR_PACKET(player)


                            }
                        }
                    }

                    //TP sobria la mismo mapa
                    if (player.getParty() != null) {
                        val Players = player.getParty()!!.getPlayers()
                        for (groupPlayer in Players) {
                            if (groupPlayer.getName() == player.getName()) {
                            } else if (groupPlayer.getFight() != null) {
                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable por personajes en combate")
                                return true
                            } else {
                                val mappid = player.getCurMap().getId()
                                val cellid = player.getCurCell()!!.getId()
                                if (player.getAccount().currentIp.toString().equals(groupPlayer.getAccount().currentIp.toString(), ignoreCase = true)) {
                                    //SocketManager.GAME_SEND_MESSAGE(player, message2);

                                    if (groupPlayer.getCurMap().getId() == player.getCurMap().getId()) {

                                    } else {
                                        var cantp = true
                                        if (player.cantTP()) {
                                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> No puedes teletransportar a <b>" + groupPlayer.getName() + "</b>")
                                            cantp = false
                                        }
                                        if (GameMap.IsInDj(player.getCurMap()) || player.getCurMap().isDungeon()) {
                                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> No puedes teletransportar a <b>" + groupPlayer.getName() + "</b> en este mapa")
                                            cantp = false
                                        }
                                        if (groupPlayer.cantTP()) {
                                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + groupPlayer.getName() + "</b> no puede ser teletransportado")
                                            cantp = false
                                        }

                                        if (cantp) {
                                            groupPlayer.teleport(mappid, cellid)
                                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Information) " + groupPlayer.getName() + " </b> ha sido teletransportado a ti !")
                                        }
                                    }
                                } else {
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + groupPlayer.getName() + " </b> no tiene la misma IP !")
                                }
                            }
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable sin grupo")
                        return true
                    }

                    // Maestro
                    if (player.getSlaveLeader() != null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Un esclavo no puede volverse maestro")
                        return true
                    }

                    for (p in player.getParty()!!.getPlayers()) {
                        if (p == null) {
                            continue
                        }
                        if (p.getAccount().currentIp != player.getAccount().currentIp) {
                            continue
                        }
                        if (p.getCurMap() !== player.getCurMap()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> no está en tu mapa !")
                            continue
                        }
                        if (p.getFight() != null) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> está en combate !")
                            continue
                        }

                        if (p.getId() == player.getId()) {
                            continue
                        }
                        if (!p.isOnline()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> no parece localizable !")
                            continue
                        }
                        if (p.getAccount().gameClient == null) {
                            continue
                        }
                        try {
                            if (p.getSlaveLeader() != null) {

                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> ya tenía un maestro :" + p.getSlaveLeader()!!.getName() + " - Será reemplazado")
                                p.setSlaveLeader(null)
                                //continue;
                            }
                            p.setSlaveLeader(player)
                            // El jugador principal me convierto el jefe para los esclavos  !
                            if (player.PlayerList1.contains(p)) {
                                SocketManager.GAME_SEND_MESSAGE(p, "<b>(Information) " + player.getName() + " </b> ya es tu maestro !")
                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Information) " + p.getName() + " </b> ya es tu esclavo !")
                                continue
                            } else {
                                player.PlayerList1.add(p)
                            }
                            p.teleport(player.getCurMap().getId(), player.getCurCell()!!.getId())
                            //Se envía el mensaje a el esclavo
                            SocketManager.GAME_SEND_MESSAGE(p, "<b>(Information) " + player.getName() + " </b> ahora es tu maestro !")
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Information) " + p.getName() + " </b> te seguirá & entrará en tus combates !")
                        } catch (e: Exception) {

                            log.error("Error en analyse", e)
                        }

                    }

                    //One Windows
                    if (player.PlayerList1.isNotEmpty()) {
                        if (player.oneWindows) {
                            //player.oneWindows = false;
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Ya tienes activado el modo one windows")
                        } else {
                            player.oneWindows = true
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has activado el modo one windows")
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Debes ser maestro de un grupo para usar este comando")
                    }

                    return true
                } else if (command(msg, "commandebuy")) {
                    SocketManager.GAME_SEND_MESSAGE(player, Lang.get(player, 20))
                    return true
                } else if (command(msg, "commande")) {
                    SocketManager.GAME_SEND_MESSAGE(player, Lang.get(player, 17))
                    return true
                } else if (command(msg, "fightdeblo")) {//180min
                    if (player.getFight() == null) {
                        player.sendMessage("No estás en combate")
                        return true
                    } else {

                        val playerFight = player.getFight()
                        val fighter = playerFight.getFighterByPerso(player)
                        val lol2 = playerFight.getFighterByOrdreJeu()!!.getTeam()

                        if (lol2 == fighter!!.getTeam()) {
                            if (playerFight.getFighterByOrdreJeu()!!.getPlayer() != null) {
                                player.sendMessage("Has pasado el turno de " + playerFight.getFighterByOrdreJeu()!!.getPlayer()!!.getName() + " para desbloquear el combate")
                            } else {
                                player.sendMessage("Has pasado el turno de " + playerFight.getFighterByOrdreJeu()!!.getMob()!!.template.getName() + " para desbloquear el combate")
                            }

                            playerFight.setCurAction("")
                            playerFight.endTurn(false, playerFight.getFighterByOrdreJeu()!!)
                        } else {
                            if (playerFight.startedTimerPass) {
                                player.sendMessage("Un pasa-turno ya ha sido activado")
                                return true
                            }
                            player.sendMessage("El turno pasará automáticamente si el adversario sigue jugando en 30 sec")
                            val monstrequijoue = playerFight.getFighterByOrdreJeu()
                            val Turn = playerFight.getTurnTotal()
                            playerFight.startedTimerPass = true

                            TimerWaiter.addNext(Runnable {
                                if (monstrequijoue === playerFight.getFighterByOrdreJeu() && Turn == playerFight.getTurnTotal()) {
                                    if (playerFight.getFighterByOrdreJeu()!!.getMob() != null) {
                                        player.sendMessage("El monstruo " + playerFight.getFighterByOrdreJeu()!!.getMob()!!.template.getName() + " pasa su turno")
                                    } else if (playerFight.getFighterByOrdreJeu()!!.getCollector() != null) {
                                        player.sendMessage("Le Percepteur " + playerFight.getFighterByOrdreJeu()!!.getCollector()!!.getFullName() + " pasa su turno")
                                    }
                                    if (monstrequijoue!!.getPlayer() != null) {
                                        monstrequijoue.getPlayer()!!.sendMessage("$player ha pasado turno porque parecía bugueado, si es un abuso publica este mensaje en discord")
                                    }
                                    playerFight.setCurAction("")
                                    playerFight.endTurn(false, monstrequijoue)
                                } else {
                                    player.sendMessage("El combate no estaba bloqueado " + Turn + "/" + playerFight.getTurnTotal())

                                }
                                playerFight.setStartedTimerPass(false)
                            }, 32L, TimeUnit.SECONDS)
                        }
                        return true
                    }
                } else if (command(msg, "demorph")) {
                    if (player.getGfxId() != ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe())) {
                        player.setGfxId(ModernClassRegistry.getPlayerGfxId(player.getClasse(), player.getSexe()))
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "Ya tienes el skin correcto.")
                    }
                } else if (command(msg, "sellitem")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if ((player.getGroupe()?.id ?: 0) <= 0) { // CommandPlayer.java: NPE sin grupo; mismo efecto, sin excepción
                        player.sendMessage("Comando desactivado")
                        return false
                    }

                    if (player.getItems() == null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "Tu Inventario está vacío")
                        return false
                    } else if (player.getItems().size < 1) {
                        SocketManager.GAME_SEND_MESSAGE(player, "Tu Inventario está vacío")
                        return false
                    }
                    val EquipedObject = player.getEquippedObjects()
                    var kamastoGive = 0
                    val ObjectToKill: MutableMap<GameObject, Int> = HashMap()
                    for (`object` in player.getItems().values) {
                        if (!`object`.isAttach() && !EquipedObject.contains(`object`) && Constant.ITEM_TYPE_TO_SELL.contains(`object`.getTemplate().getType())) {
                            kamastoGive += (`object`.getTemplate().getPrice() / 10) * `object`.getQuantity()
                            ObjectToKill[`object`] = `object`.getQuantity()
                            /*player.removeByTemplateID(object.getTemplate().getId(), object.getQuantity());
                        SocketManager.GAME_SEND_Ow_PACKET(player);
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;"
                                + -object.getQuantity() + "~" + object.getTemplate().getId());*/
                        }
                    }
                    for (entry in ObjectToKill.entries) {
                        player.removeByTemplateID(entry.key.getTemplate().getId(), entry.value)
                        SocketManager.GAME_SEND_Ow_PACKET(player)
                        SocketManager.GAME_SEND_Im_PACKET(player, "022;" +
                                (-entry.value).toString() + "~" + entry.key.getTemplate().getId())
                    }
                    player.setKamas(player.getKamas() + kamastoGive)
                    Database.getStatics().playerData.update(player)
                    SocketManager.GAME_SEND_STATS_PACKET(player)
                    SocketManager.GAME_SEND_MESSAGE(player, "¡Tu inventario ha sido vaciado! ¡Has ganado $kamastoGive kamas!")

                    return true
                } else if (command(msg, "noall")) {
                    if (player.noall) {
                        player.noall = false
                        player.sendMessage(Lang.get(player, 3))
                    } else {
                        player.noall = true
                        player.sendMessage(Lang.get(player, 4))
                    }
                    return true
                } else if (command(msg, "noxp")) {
                    if (player.noxp) {
                        player.noxp = false
                        player.sendMessage("A partir de ahora volverás a ganar xp")
                    } else {
                        player.noxp = true
                        player.sendMessage("A partir de ahora no ganarás más xp")
                    }
                    return true
                } else if (command(msg, "openfragment") || command(msg, "ofrag")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.getExchangeAction() != null) GameClient.leaveExchange(player)

                    val fragments = player.getFragmentObject()

                    if (fragments != null) {
                        for (fragment in fragments) {
                            for (couple in (fragment as Fragment).getRunes()) {
                                val objectTemplate = World.world.getObjTemplate(couple.first)

                                if (objectTemplate == null)
                                    continue

                                val newGameObject = objectTemplate.createNewItem(couple.second, true, 0)

                                if (newGameObject == null)
                                    continue

                                val test = player.addObjet(newGameObject, true)
                                World.world.addGameObject(newGameObject, test)

                                /*if (!player.addObjetSimiler(newGameObject, true, -1)) {
                                World.world.addGameObject(newGameObject, true);
                                player.addObjet(newGameObject);
                            }*/
                            }
                            if (fragment.getGuid() != -1L) {
                                SocketManager.GAME_SEND_Im_PACKET(player, "022;" + 1 + "~" + World.world.getGameObject(fragment.getGuid())!!.getTemplate().getId())
                                if (World.world.getGameObject(fragment.getGuid()) != null) {
                                    player.removeItem(fragment.getGuid(), 1, true, true)
                                }
                            }
                        }

                    }
                    return true
                } else if (command(msg, "difficulty0") || command(msg, "diff0")) {
                    if (player.difficulty != 0) {
                        player.difficulty = 0
                        player.sendMessage("A partir de ahora lanzarás los combates en dificultad : Normal")
                    } else {

                        player.sendMessage("Ya en dificultad normal")
                    }
                    return true
                } else if (command(msg, "difficulty1") || command(msg, "diff1")) {

                    if (player.difficulty != 1) {
                        player.difficulty = 1
                        player.sendMessage("A partir de ahora lanzarás los combates en dificultad : Difícil")
                    } else {

                        player.sendMessage("Ya en dificultad difícil")
                    }
                    return true
                } else if (command(msg, "difficulty2") || command(msg, "diff2")) {
                    if (player.difficulty != 2) {
                        player.difficulty = 2
                        player.sendMessage("A partir de ahora lanzarás los combates en dificultad : Muy difícil")
                    } else {

                        player.sendMessage("Ya en dificultad monstruosa")
                    }
                    return true
                } else if (command(msg, "difficulty3") || command(msg, "diff3")) {
                    if (player.difficulty != 3) {
                        player.difficulty = 3
                        player.sendMessage("A partir de ahora lanzarás los combates en dificultad : Monstruosa")
                    } else {

                        player.sendMessage("Ya en dificultad monstruosa")
                    }
                    return true
                } else if (command(msg, "staff")) {
                    var message = Lang.get(player, 5)
                    var vide = true
                    for (target in World.world.getOnlinePlayers()) {
                        if (target == null)
                            continue
                        if (target.getGroupe() == null || target.isInvisible())
                            continue

                        message += "\n- <b><a href='asfunction:onHref,ShowPlayerPopupMenu," + target.getName() + "'>[" + target.getGroupe()?.name + "] " + target.getName() + "</a></b>"
                        vide = false
                    }
                    if (vide)
                        message = Lang.get(player, 6)
                    player.sendMessage(message)
                    return true
                } else if (command(msg, "shop") || command(msg, "boutique")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }

                    if (player.isInPrison()) {
                        return true
                    }
                    // FAILLE : Corrección faille dupplication kamas a cambio
                    if (player.getExchangeAction() != null) {
                        player.sendMessage("Imposible usar este comando, ya estás en un intercambio")
                        return true
                    }

                    Boutique.open(player)

                    return true
                } else if (command(msg, "parcho")) {
                    val prix = 100
                    if (player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM) {
                        val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                        player.sendMessage(mess)
                        return true
                    }
                    var points = 0
                    if (Config.INSTANCE.AZURIOM) {
                        points = player.getAccount().webAccount!!.getPoints()
                    } else {
                        points = player.getAccount().oldpoints
                    }

                    if (player.getisParcho() != 1) {
                        if (points < prix) {
                            player.sendMessage("Te faltan <b>" + (prix - points) + "</b> puntos de tienda para realizar esta compra")
                            return true
                        } else {


                            if (player.getFight() == null) {

                                val `val` = player.getStats().get(124)
                                val val1 = player.getStats().get(125)
                                val val2 = player.getStats().get(118)
                                val val3 = player.getStats().get(126)
                                val val4 = player.getStats().get(119)
                                val val5 = player.getStats().get(123)

                                if (`val` + val1 + val2 + val3 + val4 + val5 + val5 != 0) {
                                    player.sendMessage("Debes restat tus stats antes de parcharte")
                                    return true
                                }

                                player.getStatsParcho().getMap().clear()
                                player.getStatsParcho().getEffects().clear()
                                player.getStats().addOneStat(125, 101)
                                player.getStats().addOneStat(124, 101)
                                player.getStats().addOneStat(118, 101)
                                player.getStats().addOneStat(126, 101)
                                player.getStats().addOneStat(119, 101)
                                player.getStats().addOneStat(123, 101)
                                player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_VITA, 101)
                                player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_SAGE, 101)
                                player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_FORC, 101)
                                player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_INTE, 101)
                                player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_CHAN, 101)
                                player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_AGIL, 101)
                            }

                            SocketManager.GAME_SEND_STATS_PACKET(player)
                            if (Config.INSTANCE.AZURIOM) {
                                player.getAccount().webAccount!!.setPoints(points - prix)
                            } else {
                                player.getAccount().oldpoints = points - prix
                            }

                            player.sendMessage("Te quedan <b>" + (points - prix) + "</b> tras esta compra")
                            player.setisParcho(1)
                        }
                    } else {
                        if (player.getFight() == null) {

                            val `val` = player.getStats().get(124)
                            val val1 = player.getStats().get(125)
                            val val2 = player.getStats().get(118)
                            val val3 = player.getStats().get(126)
                            val val4 = player.getStats().get(119)
                            val val5 = player.getStats().get(123)

                            if (`val` + val1 + val2 + val3 + val4 + val5 + val5 != 0) {
                                player.sendMessage("Debes restat tus stats antes de parcharte")
                                return true
                            }
                            player.getStatsParcho().getMap().clear()
                            player.getStatsParcho().getEffects().clear()
                            player.getStats().addOneStat(125, 101)
                            player.getStats().addOneStat(124, 101)
                            player.getStats().addOneStat(118, 101)
                            player.getStats().addOneStat(126, 101)
                            player.getStats().addOneStat(119, 101)
                            player.getStats().addOneStat(123, 101)
                            player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_VITA, 101)
                            player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_SAGE, 101)
                            player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_FORC, 101)
                            player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_INTE, 101)
                            player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_CHAN, 101)
                            player.getStatsParcho().addOneStat(EffectConstant.STATS_ADD_AGIL, 101)
                        }

                        SocketManager.GAME_SEND_STATS_PACKET(player)
                        player.sendMessage("Estás parchoteado de nuevo")
                    }
                    return true
                } else if (command(msg, "mapXP")) {
                    if (player.isInPrison())
                        return true
                    if (player.cantTP())
                        return true
                    if (player.getFight() != null)
                        return true
                    if (player.getLevel() >= 150) {
                        player.sendMessage("Eres de nivel demasiado alto para ir a este mapa")
                        return true
                    }
                    player.teleport(13000.toShort(), 222)
                    return true
                } else if (command(msg, "hdv")) {
                    if (player.getExchangeAction() != null) GameClient.leaveExchange(player)

                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }

                    if (player.getDeshonor() >= 5) {
                        SocketManager.GAME_SEND_Im_PACKET(player, "183")
                        return true
                    }

                    val hdv = World.world.getHdv(-1)
                    if (hdv != null) {
                        val info = "1,10,100;" + hdv.getStrCategory() + ";" + hdv.parseTaxe() + ";" + hdv.lvlMax + ";" + hdv.maxAccountItem + ";-1;" + hdv.getSellTime()
                        SocketManager.GAME_SEND_ECK_PACKET(player, 11, info)
                        val exchangeAction = ExchangeAction<Int>(ExchangeAction.AUCTION_HOUSE_BUYING, -player.getCurMap().getId()) //Récupére el ID del mapa y rend esta valor négative
                        player.setExchangeAction(exchangeAction)
                    }
                    return true
                } else if (command(msg, "points")) {
                    if (player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM) {
                        val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                        player.sendMessage(mess)
                        return true
                    }

                    var points = 0
                    if (Config.INSTANCE.AZURIOM) {
                        points = player.getAccount().webAccount!!.getPoints()
                    } else {
                        points = player.getAccount().oldpoints
                    }
                    player.sendMessage("Tienes <b>$points</b> puntos de tienda")
                    return true
                } else if (command(msg, "transfertpoints")) {
                    if (!Config.INSTANCE.AZURIOM) {
                        player.sendMessage("La transferencia hacia una cuenta Web no está disponible porque Azuriom está desactivado.")
                        return true
                    }
                    if (player.getAccount().webAccount == null) {
                        val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                        player.sendMessage(mess)
                        return true
                    }
                    val points = player.getAccount().oldpoints
                    if (points > 0) {
                        player.sendMessage("Tenías <b>$points</b> puntos de tienda en tu cuenta de juego")

                        val points2 = player.getAccount().webAccount!!.getPoints()
                        player.getAccount().oldpoints = 0
                        player.getAccount().webAccount!!.setPoints(points2 + points)
                        player.sendMessage("Ahora tienes <b>" + (points2 + points) + "</b> puntos de tienda en tu cuenta web")
                    }


                    return true
                } else if (command(msg, "ipdrop")) {
                    if (player.PlayerList1.isNotEmpty()) {
                        if (player.ipdrop) {
                            player.ipdrop = false
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Ya no recogerás los drops de tus esclavos")
                        } else {
                            player.ipdrop = true
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> A partir de ahora recoges los drops de tus esclavos")
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Debes ser maestro de un grupo para usar este comando")
                    }
                    return true
                } else if (command(msg, "oneWindows")) {
                    if (player.getFight() != null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Activa o desactiva .onewindows fuera de combate para conservar el control y las barras de hechizos.")
                        return true
                    }
                    if (player.PlayerList1.isNotEmpty()) {
                        if (player.oneWindows) {
                            player.oneWindows = false
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has desactivado el modo one windows")
                        } else {
                            player.oneWindows = true
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has activado el modo one windows")
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Debes ser maestro de un grupo para usar este comando")
                    }
                    return true
                } else if (command(msg, "noitems")) {
                    if (player.PlayerList1.isNotEmpty() || player.getSlaveLeader() == null) {
                        if (!player.noitems) {
                            player.noitems = true
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tú y tus esclavos ya no dropearéis objetos")
                        } else {
                            player.noitems = false
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tú y tus esclavos volvéis a dropear objetos")
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Debes ser maestro de un grupo o ir solo para usar este comando")
                    }
                    return true
                } else if (command(msg, "noblackitems")) {
                    if (player.PlayerList1.isNotEmpty() || player.getSlaveLeader() == null) {
                        if (!player.noblackitems) {
                            player.noblackitems = true
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tú y tus esclavos ya no dropearéis objetos fuera de sets")
                        } else {
                            player.noblackitems = false
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tú y tus esclavos volvéis a dropear objetos fuera de sets")
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Debes ser maestro de un grupo o ir solo para usar este comando")
                    }
                    return true
                } else if (command(msg, "getmaster")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.PlayerList1.isNotEmpty()) {
                        player.disposeSlavery()
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tu lista de seguidores ha sido reiniciada, si quieres recrearla usa .maitre")
                    }
                    return true
                } else if (command(msg, "getslave")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.PlayerList1.isNotEmpty()) {
                        player.disposeSlavery()
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tu lista de seguidores ha sido reiniciada, si quieres recrearla usa .maitre")
                    }
                    return true
                } else if (command(msg, "resetmaitre")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.PlayerList1.isNotEmpty()) {
                        player.disposeSlavery()
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Tu lista de seguidores ha sido reiniciada, si quieres recrearla usa .maitre")
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Solo un maestro puede liberar a sus esclavos")
                    }
                    return true
                } else if (command(msg, "deblo")) {
                    if (player.cantTP())
                        return true
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate, Usa .fightdeblo")
                        return true
                    }
                    if (player.getCurCell()!!.isWalkable(true)) {
                        player.sendMessage(Lang.get(player, 7))
                        return true
                    }
                    player.teleport(player.getCurMap().getId(), player.getCurMap().getRandomFreeCellId())
                    return true
                } else if (command(msg, "astrub")) {
                    if (player.isInPrison())
                        return true
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }

                    player.teleport(7411.toShort(), 311)
                    return true
                } else if (command(msg, "xpoffi")) {
                    if (player.isXpOffilike) {
                        player.isXpOffilike = false
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has desactivado el modo xp offilike")
                    } else {
                        player.isXpOffilike = true
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has activado el modo xp offilike")
                    }

                    if (player.PlayerList1.isNotEmpty()) {
                        for (p in player.PlayerList1) {
                            if (p.isXpOffilike) {
                                p.isXpOffilike = false
                                SocketManager.GAME_SEND_MESSAGE(p, "<b>(Información)</b> Tu maestro ha desactivado el modo xp offilike")
                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has desactivado el modo xp offilike de <b>" + p.getName() + "</b>")
                            } else {
                                p.isXpOffilike = true
                                SocketManager.GAME_SEND_MESSAGE(p, "<b>(Información)</b> Tu maestro ha activado el modo xp offilike")
                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Has activado el modo xp offilike de <b>" + p.getName() + "</b>")
                            }
                        }
                    }
                    return true
                } else if (command(msg, "incarnam")) {
                    if (player.isInPrison())
                        return true
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }

                    player.teleport(10295.toShort(), 340)
                    return true
                } else if (command(msg, "save")) {
                    Database.getStatics().playerData.update(player)
                    val message = "Guardado del inventario terminado"
                    SocketManager.GAME_SEND_MESSAGE(player, message)
                    return true
                } else if (command(msg, "infos")) {
                    var uptime = System.currentTimeMillis() -
                            Config.INSTANCE.startTime
                    val jour = (uptime / (1000 * 3600 * 24)).toInt()
                    uptime %= (1000 * 3600 * 24)
                    val hour = (uptime / (1000 * 3600)).toInt()
                    uptime %= (1000 * 3600)
                    val min = (uptime / (1000 * 60)).toInt()
                    uptime %= (1000 * 60)
                    val sec = (uptime / (1000)).toInt()
                    val nbPlayer = GameServer.getClients().size
                    val nbPlayerIp = GameServer.getPlayersNumberByIp()

                    var mess = Lang.get(player, 8).replace("#1", jour.toString()).replace("#2", hour.toString()).replace("#3", min.toString()).replace("#4", sec.toString())
                    if (nbPlayer > 0)
                        mess += Lang.get(player, 9).replace("#1", nbPlayer.toString())
                    if (nbPlayerIp > 0)
                        mess += Lang.get(player, 10).replace("#1", nbPlayerIp.toString())
                    player.sendMessage(mess)
                    return true
                } else if (command(msg, "groupe")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    for (z in World.world.getOnlinePlayers()) {
                        if (z !== player) {

                            if (player.getAccount().currentIp.toString().equals(z.getAccount().currentIp.toString(), ignoreCase = true)) {

                                if (!z.isOnline()) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "n" + z.getName())
                                    continue
                                }
                                if ((z.getParty() != null || player.getParty() != null) && (z.getParty() === player.getParty())) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "a" + z.getName())
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning)</b> " + z.getName() + " no puede unirse a ti porque ya está en tu grupo")
                                    continue
                                }
                                if (z.getParty() != null) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "a" + z.getName())
                                    SocketManager.GAME_SEND_MESSAGE(z, "<b>(Aviso)</b> No puedes unirte al grupo de " + player.getName() + " porque ya tienes un grupo")
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning)</b> " + z.getName() + " no puede unirse a ti porque ya está en un grupo")

                                    continue
                                }
                                if (player.getParty() != null && player.getParty()!!.getPlayers().size >= 8) {
                                    SocketManager.GAME_SEND_GROUP_INVITATION_ERROR(player.getGameClient(), "f")
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Aviso)</b> No puedes añadir más jugadores a tu grupo")
                                    continue
                                }


                                var party = player.getParty()
                                if (party == null) {
                                    party = Party(player, z)
                                    SocketManager.GAME_SEND_GROUP_CREATE(player.getGameClient(), party)
                                    SocketManager.GAME_SEND_PL_PACKET(player.getGameClient(), party)
                                    SocketManager.GAME_SEND_GROUP_CREATE(z.getGameClient(), party)
                                    SocketManager.GAME_SEND_PL_PACKET(z.getGameClient(), party)
                                    player.setParty(party)
                                    SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(player.getGameClient(), party)
                                } else {
                                    SocketManager.GAME_SEND_GROUP_CREATE(z.getGameClient(), party)
                                    SocketManager.GAME_SEND_PL_PACKET(z.getGameClient(), party)
                                    SocketManager.GAME_SEND_PM_ADD_PACKET_TO_GROUP(party, z)
                                    party.addPlayer(z)
                                }
                                z.setParty(party)
                                SocketManager.GAME_SEND_ALL_PM_ADD_PACKET(z.getGameClient(), party)
                                SocketManager.GAME_SEND_PR_PACKET(player)


                            }
                        }
                    }
                    //player.sendMessage("El grupo ha sido creado con " + player.getAccount().getName() + " como jefe");
                    return true
                } else if (command(msg, "tp")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.getParty() != null) {
                        val Players = player.getParty()!!.getPlayers()
                        if (player.cantTP()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> No puedes teletransportar a tu equipo a este mapa")
                            return true
                        }
                        if (GameMap.IsInDj(player.getCurMap()) || player.getCurMap().isDungeon()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> No puedes teletransportar a tu equipo a este mapa")
                            return true
                        }

                        for (groupPlayer in Players) {
                            if (groupPlayer.getName() == player.getName()) {
                            } else if (groupPlayer.getFight() != null) {
                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable por personajes en combate")
                                return true
                            } else {
                                val mappid = player.getCurMap().getId()
                                val cellid = player.getCurCell()!!.getId()
                                if (player.getAccount().currentIp.toString().equals(groupPlayer.getAccount().currentIp.toString(), ignoreCase = true)) {
                                    //SocketManager.GAME_SEND_MESSAGE(player, message2);
                                    if (groupPlayer.cantTP()) {
                                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + groupPlayer.getName() + " no puede ser teletransportado al mapa actual")
                                        return true
                                    }
                                    groupPlayer.teleport(mappid, cellid)
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Information) " + groupPlayer.getName() + " </b> ha sido teletransportado a ti !")
                                } else {
                                    SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + groupPlayer.getName() + " </b> no tiene la misma IP !")
                                }
                            }
                        }
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable sin grupo")
                    }
                    return true
                } else if (command(msg, "banque")) {

                    val cost = 0
                    if (player.getExchangeAction() != null) {
                        player.sendMessage("No puedes abrir tu banco durante un intercambio/fabricación.")
                        return true
                    }
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }

                    player.openBank()
                    return true
                } else if (command(msg, "refreshMobs") || command(msg, "rmobs")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.getAccount().vip == 1) {
                        if (ArrayUtils.contains(Constant.HOTOMANI_MAPID, player.getCurMap().getId().toInt())) {
                            player.sendMessage("No puedes refrescar los monstruos de este mapa.")
                            return true
                        }
                        if (ArrayUtils.contains(Constant.HOTOMANIDJ_MAPID, player.getCurMap().getId().toInt())) {
                            player.sendMessage("No puedes refrescar los monstruos de este mapa.")
                            return true
                        }
                        if (Constant.isInGladiatorDonjon(player.getCurMap().getId().toInt())) {
                            player.sendMessage("No puedes refrescar los monstruos de este mapa.")
                            return true
                        }
                        if (player.getCurMap().haveMobFix() || ArrayUtils.contains(Constant.ARENA_MAPID, player.getCurMap().getId().toInt())) {
                            player.sendMessage("No puedes refrescar los monstruos de este mapa.")
                        } else {
                            player.getCurMap().refreshSpawnsWithMaxStars()
                            player.sendMessage("Los monstruos del mapa han sido refrescados.")
                        }
                    } else {
                        player.sendMessage("Hay que ser VIP para usar este comando.")
                    }
                    return true
                } else if (command(msg, "zaap")) {
                    if (player.getFight() != null) {
                        player.sendMessage("Imposible usar este comando en combate")
                        return true
                    }
                    if (player.isInPrison())
                        return true

                    if (player.getAccount().vip == 1) {
                        player.openZaapMenu()
                    } else {
                        player.sendMessage("Hay que ser VIP para usar este comando.")
                    }


                    //player.getGameClient().removeAction();
                    return true
                } else if (command(msg, "spellboost")) {
                    val prix = 50
                    if (player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM) {
                        val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                        player.sendMessage(mess)
                        return true
                    }

                    var points = 0
                    if (Config.INSTANCE.AZURIOM) {
                        points = player.getAccount().webAccount!!.getPoints()
                    } else {
                        points = player.getAccount().oldpoints
                    }

                    if (points < prix) {
                        player.sendMessage("Te faltan <b>" + (prix - points) + "</b> puntos de tienda para realizar esta compra")
                        return true
                    } else {
                        player.set_spellPts(player.get_spellPts() + 15)
                        SocketManager.GAME_SEND_STATS_PACKET(player)
                        if (Config.INSTANCE.AZURIOM) {
                            player.getAccount().webAccount!!.setPoints(points - prix)
                        } else {
                            player.getAccount().oldpoints = points - prix
                        }
                        player.sendMessage("Te quedan <b>" + (points - prix) + "</b> tras esta compra")
                    }
                    return true
                } else if (command(msg, "vip")) {
                    if (player.getAccount().vip == 0) {
                        val prix = 400
                        if (player.getAccount().webAccount == null && Config.INSTANCE.AZURIOM) {
                            val mess = "No puedes cargar tus puntos de tienda porque no has vinculado tu cuenta a una cuenta web."
                            player.sendMessage(mess)
                            return true
                        }
                        var points = 0
                        if (Config.INSTANCE.AZURIOM) {
                            points = player.getAccount().webAccount!!.getPoints()
                        } else {
                            points = player.getAccount().oldpoints
                        }
                        points = points - prix
                        if (points < 0) {
                            if (Config.INSTANCE.AZURIOM) {
                                player.sendMessage("Te faltan <b>" + (prix - player.getAccount().webAccount!!.getPoints()) + "</b> puntos de tienda para realizar esta compra")
                            } else {
                                player.sendMessage("Te faltan <b>" + (prix - player.getAccount().oldpoints) + "</b> puntos de tienda para realizar esta compra")
                            }
                            return true
                        } else {
                            player.getAccount().vip = 1
                            if (Config.INSTANCE.AZURIOM) {
                                player.getAccount().webAccount!!.setPoints(points)
                            } else {
                                player.getAccount().oldpoints = points
                            }
                            Database.getStatics().accountData.update(player.getAccount())
                            player.sendMessage("¡Ahora eres VIP! Te quedan <b>" + player.getAccount().webAccount!!.getPoints() + "</b> tras esta compra")
                        }
                    } else {
                        player.sendMessage("Ya eres VIP")
                    }
                    return true
                } else if (command(msg, "transfert")) {
                    if (player.getAccount().vip == 0) {
                        player.sendMessage("No eres VIP.")
                        return true
                    }
                    if (player.isInPrison() || player.getFight() != null)
                        return true
                    if (player.getExchangeAction() == null || player.getExchangeAction().type != ExchangeAction.IN_BANK) {
                        player.sendMessage("No estás en tu banco.")
                        return true
                    }

                    player.sendTypeMessage("Bank", "Espera unos instantes..")
                    var count = 0

                    for (`object` in ArrayList(player.getItems().values)) {
                        if (`object` == null || `object`.getTemplate() == null || !`object`.getTemplate().getStrTemplate().isEmpty())
                            continue
                        when (`object`.getTemplate().getType()) {
                            Constant.ITEM_TYPE_OBJET_VIVANT, Constant.ITEM_TYPE_PRISME,
                            Constant.ITEM_TYPE_FILET_CAPTURE, Constant.ITEM_TYPE_CERTIF_MONTURE,
                            Constant.ITEM_TYPE_OBJET_UTILISABLE, Constant.ITEM_TYPE_OBJET_ELEVAGE,
                            Constant.ITEM_TYPE_CADEAUX, Constant.ITEM_TYPE_PARCHO_RECHERCHE,
                            Constant.ITEM_TYPE_PIERRE_AME, Constant.ITEM_TYPE_BOUCLIER,
                            Constant.ITEM_TYPE_SAC_DOS, Constant.ITEM_TYPE_OBJET_MISSION,
                            Constant.ITEM_TYPE_BOISSON, Constant.ITEM_TYPE_CERTIFICAT_CHANIL,
                            Constant.ITEM_TYPE_FEE_ARTIFICE, Constant.ITEM_TYPE_MAITRISE,
                            Constant.ITEM_TYPE_POTION_SORT, Constant.ITEM_TYPE_POTION_METIER,
                            Constant.ITEM_TYPE_POTION_OUBLIE, Constant.ITEM_TYPE_BONBON,
                            Constant.ITEM_TYPE_PERSO_SUIVEUR, Constant.ITEM_TYPE_RP_BUFF,
                            Constant.ITEM_TYPE_MALEDICTION, Constant.ITEM_TYPE_BENEDICTION,
                            Constant.ITEM_TYPE_TRANSFORM, Constant.ITEM_TYPE_DOCUMENT,
                            Constant.ITEM_TYPE_QUETES -> {
                            }

                            else -> {
                                count++
                                player.addInBank(`object`.getGuid(), `object`.getQuantity())
                            }
                        }
                    }

                    player.sendTypeMessage("Bank", "La transferencia ha sido efectuada, $count objeto(s) han sido movidos.")
                    return true
                } else if (Config.INSTANCE.TEAM_MATCH && command(msg, "kolizeum")) {
                    if (player.kolizeum != null) {
                        if (player.getParty() != null) {
                            if (player.getParty()!!.isChief(player.getId())) {
                                player.kolizeum!!.unsubscribe(player.getParty()!!)
                                return true
                            }
                            player.kolizeum!!.unsubscribe(player)
                            player.sendMessage("Acabas de darte de baja de la cola.")
                        } else {
                            player.kolizeum!!.unsubscribe(player)
                            player.sendMessage("Acabas de darte de baja de la cola.")
                        }
                        return true
                    } else {
                        if (player.getParty() != null) {
                            if (player.getParty()!!.getPlayers().size < 2) {
                                player.setParty(null)
                                SocketManager.GAME_SEND_PV_PACKET(player.getGameClient(), "")
                                analyse(player, ".kolizeum")
                                return true
                            }
                            if (!player.getParty()!!.isChief(player.getId())) {
                                player.sendMessage("No puedes inscribir a tu grupo, no eres su jefe.")
                                return true
                            } else if (player.getParty()!!.getPlayers().size != TeamMatch.PER_TEAM.toInt()) {
                                player.sendMessage("Para inscribirte, debes ser exactamente " + TeamMatch.PER_TEAM +
                                        " jugadores en tu grupo.")
                                return true
                            }
                            FightManager.subscribeKolizeum(player, true)
                        } else {
                            FightManager.subscribeKolizeum(player, false)
                        }
                    }
                    return true
                } else if (Config.INSTANCE.DEATH_MATCH && command(msg, "deathmatch")) {
                    if (player.cantTP()) return true
                    if (player.deathMatch != null) {
                        FightManager.removeDeathMatch(player.deathMatch!!)
                        player.deathMatch = null
                        player.sendMessage("Acabas de darte de baja de la cola.")
                    } else {
                        if (player.getEquippedObjects().size == 0) {
                            player.sendMessage("Debes tener objetos equipados.")
                        } else {
                            FightManager.subscribeDeathMatch(player)
                        }
                    }
                    return true
                } else if (command(msg, "maitre")) {
                    if (player.getFight() != null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable en combate")
                        return true
                    }
                    if (player.getParty() == null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Comando no utilizable sin grupo")
                        return true
                    }
                    if (player.getSlaveLeader() != null) {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Error)</b> Un esclavo no puede volverse maestro")
                        return true
                    }
                    for (p in player.getParty()!!.getPlayers()) {
                        if (p == null) {
                            continue
                        }
                        if (p.getAccount().currentIp != player.getAccount().currentIp) {
                            continue
                        }
                        if (p.getCurMap() !== player.getCurMap()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> no está en tu mapa !")
                            continue
                        }
                        if (p.getFight() != null) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> está en combate !")
                            continue
                        }

                        if (p.getId() == player.getId()) {
                            continue
                        }
                        if (!p.isOnline()) {
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> no parece localizable !")
                            continue
                        }
                        if (p.getAccount().gameClient == null) {
                            continue
                        }
                        try {
                            if (p.getSlaveLeader() != null) {

                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Warning) " + p.getName() + " </b> ya tiene un maestro :" + p.getSlaveLeader()!!.getName())
                                p.setSlaveLeader(null)
                                //continue;
                            }
                            p.setSlaveLeader(player)
                            // El jugador principal me convierto el jefe para los esclavos  !
                            if (player.PlayerList1.contains(p)) {
                                SocketManager.GAME_SEND_MESSAGE(p, "<b>(Information) " + player.getName() + " </b> ya es tu maestro !")
                                SocketManager.GAME_SEND_MESSAGE(player, "<b>(Information) " + p.getName() + " </b> ya es tu esclavo !")
                                continue
                            } else {
                                player.PlayerList1.add(p)
                            }
                            p.teleport(player.getCurMap().getId(), player.getCurCell()!!.getId())
                            //Se envía el mensaje a el esclavo
                            SocketManager.GAME_SEND_MESSAGE(p, "<b>(Information) " + player.getName() + " </b> ahora es tu maestro !")
                            SocketManager.GAME_SEND_MESSAGE(player, "<b>(Information) " + p.getName() + " </b> te seguirá & entrará en tus combates !")
                        } catch (e: Exception) {

                            log.error("Error en analyse", e)
                        }

                    }

                    return true
                } else if (command(msg, "pass")) {
                    if (player.passturn) {
                        player.passturn = false
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Ya no pasarás tus turnos automáticamente")
                    } else {
                        player.passturn = true
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Pasarás tus turnos automáticamente")
                    }
                    return true
                } else if (command(msg, "controlinvo")) {
                    if (player.controleinvo) {
                        player.controleinvo = false
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Ya no controlas tus invocaciones")
                    } else {
                        player.controleinvo = true
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> Controlas tus invocaciones")
                    }
                    return true
                } else if (command(msg, "slavepass")) {
                    if (player.getSlaveLeader() == null) {
                        for (p in player.PlayerList1) {
                            if (p.passturn) {
                                p.passturn = false
                                SocketManager.GAME_SEND_MESSAGE(p, "<b>(Información)</b> Ya no pasarás tus turnos automáticamente")
                            } else {
                                p.passturn = true
                                SocketManager.GAME_SEND_MESSAGE(p, "<b>(Información)</b> Pasarás tus turnos automáticamente")
                            }
                        }
                        return true
                    } else {
                        SocketManager.GAME_SEND_MESSAGE(player, "<b>(Información)</b> No eres el maestro.")
                        return true
                    }
                } else if (command(msg, "event")) {
                    if (player.cantTP()) return true
                    return EventManager.getInstance().subscribe(player).toInt() == 1
                } else {
                    SocketManager.GAME_SEND_MESSAGE(player, Lang.get(player, 16))
                    return true
                }
            }
            return false
        }

        private fun command(msg: String, command: String): Boolean {
            return msg.length > command.length && msg.substring(1, command.length + 1).equals(command, ignoreCase = true)
        }

        private fun getCommandArgument(msg: String?, command: String): String {
            if (msg == null) {
                return ""
            }

            val start = Math.min(msg.length, command.length + 1)
            var argument = msg.substring(start)
                    .replace(' ', ' ')
                    .trim()

            val protocolSeparator = argument.indexOf('|')
            if (protocolSeparator >= 0) {
                argument = argument.substring(0, protocolSeparator).trim()
            }

            return argument
        }

        private fun getNameServerById(id: Int): String {
            when (id) {
                2, 1 -> return "Demonis"
                13 -> return "Silouate"
                19 -> return "Allister"
                22 -> return "Oto Mustam"
                37 -> return "Nostalgy"
                4001 -> return "Alma"
                4002 -> return "Aguabrial"
            }
            return "Unknown"
        }
    }
}
